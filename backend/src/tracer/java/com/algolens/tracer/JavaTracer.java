package com.algolens.tracer;

import com.sun.jdi.*;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.connect.LaunchingConnector;
import com.sun.jdi.event.*;
import com.sun.jdi.request.*;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * AlgoScope Java Debugger Tracer
 * ============================================================================
 * Uses the standard Java Debug Interface (JDI / jdk.jdi) to launch and trace
 * target Java programs step-by-step. Records executed source lines, stack frames,
 * local variables, arrays, return values, and exceptions into a bounded JSON trace.
 */
public class JavaTracer {
    private static final int DEFAULT_MAX_STEPS = 500;
    private static final int HARD_MAX_STEPS = 2000;
    private static final int MAX_COLLECTION_ELEMENTS = 50;
    private static final int MAX_STRING_LENGTH = 256;
    private static final int MAX_STACK_DEPTH = 15;
    private static final int MAX_OUTPUT_BYTES = 64 * 1024; // 64 KB limit for stdout/stderr

    public static void main(String[] args) {
        String classPath = ".";
        String mainClass = "Solution";
        int maxSteps = DEFAULT_MAX_STEPS;
        int timeoutMs = 10_000;

        for (int i = 0; i < args.length; i++) {
            if ("-cp".equals(args[i]) && i + 1 < args.length) {
                classPath = args[++i];
            } else if ("-main".equals(args[i]) && i + 1 < args.length) {
                mainClass = args[++i];
            } else if ("-maxSteps".equals(args[i]) && i + 1 < args.length) {
                try {
                    maxSteps = Integer.parseInt(args[++i]);
                } catch (NumberFormatException ignored) {}
            } else if ("-timeoutMs".equals(args[i]) && i + 1 < args.length) {
                timeoutMs = Integer.parseInt(args[++i]);
            }
        }

        // Enforce hard ceiling on maxSteps
        maxSteps = Math.min(Math.max(1, maxSteps), HARD_MAX_STEPS);

        JavaTracer tracer = new JavaTracer(classPath, mainClass, maxSteps);
        tracer.run(Math.min(Math.max(1, timeoutMs), 15_000));
    }

    private final String classPath;
    private final String mainClass;
    private final int maxSteps;
    private final List<Map<String, Object>> events = new ArrayList<>();
    private final StringBuilder targetStdout = new StringBuilder();
    private final StringBuilder targetStderr = new StringBuilder();
    private boolean truncated = false;
    private String executionError = null;
    private int seq = 0;

    public JavaTracer(String classPath, String mainClass, int maxSteps) {
        this.classPath = classPath;
        this.mainClass = mainClass;
        this.maxSteps = maxSteps;
    }

    private static final byte[] JDWP_HANDSHAKE_BYTES =
        "JDWP-Handshake".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    private static final long JDWP_ACCEPT_DEADLINE_MS = 12_000L;
    private static final int JDWP_SOCKET_HANDSHAKE_TIMEOUT_MS = 1_500;

    /**
     * Launch the target JVM directly over a loopback-only (127.0.0.1) JDWP socket and
     * validate the exact 14-byte JDWP handshake on each incoming connection. Any non-JDWP
     * peer (such as a container port probe sending HTTP/random bytes) is rejected cleanly
     * while the server socket continues waiting for the real child JVM.
     */
    private VirtualMachine launchTargetVmWithLoopbackHandshake() throws Exception {
        java.net.InetAddress loopback = java.net.InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 });
        java.net.ServerSocket serverSocket = new java.net.ServerSocket();
        Process process = null;
        try {
            serverSocket.setReuseAddress(false);
            serverSocket.bind(new java.net.InetSocketAddress(loopback, 0), 16);
            serverSocket.setSoTimeout(150);
            int port = serverSocket.getLocalPort();

            String javaHome = System.getProperty("java.home", "");
            boolean isWindows = System.getProperty("os.name", "")
                .toLowerCase(Locale.ROOT)
                .contains("win");
            java.nio.file.Path javaBin = java.nio.file.Paths.get(
                javaHome,
                "bin",
                isWindows ? "java.exe" : "java"
            );
            String javaExec = java.nio.file.Files.exists(javaBin) ? javaBin.toString() : "java";

            List<String> command = new ArrayList<>();
            command.add(javaExec);
            command.add("-Xmx64m");
            command.add("-XX:+UseSerialGC");
            command.add("-XX:TieredStopAtLevel=1");
            command.add("-XX:MaxRAM=128m");
            command.add("-Dfile.encoding=UTF-8");
            command.add("-agentlib:jdwp=transport=dt_socket,server=n,suspend=y,address=127.0.0.1:" + port);
            command.add("-cp");
            command.add(classPath);
            command.add(mainClass);

            ProcessBuilder pb = new ProcessBuilder(command);
            Map<String, String> env = pb.environment();
            env.remove("JAVA_TOOL_OPTIONS");
            env.remove("_JAVA_OPTIONS");
            env.remove("JDK_JAVA_OPTIONS");

            process = pb.start();

            long deadline = System.currentTimeMillis() + JDWP_ACCEPT_DEADLINE_MS;
            String lastRejectedNote = null;

            while (true) {
                if (System.currentTimeMillis() > deadline) {
                    throw new IOException(
                        "Timed out waiting for target VM JDWP handshake on 127.0.0.1:" + port
                        + (lastRejectedNote != null ? " (" + lastRejectedNote + ")" : "")
                    );
                }

                java.net.Socket client = null;
                try {
                    client = serverSocket.accept();
                } catch (java.net.SocketTimeoutException timeout) {
                    if (!process.isAlive()) {
                        String processOutput = drainStartupProcessOutput(process);
                        throw new IOException(
                            "Target VM exited before JDWP handshake (exit=" + process.exitValue() + ")"
                            + (processOutput.isEmpty() ? "" : ": " + processOutput)
                            + (lastRejectedNote != null ? " [" + lastRejectedNote + "]" : "")
                        );
                    }
                    continue;
                }

                try {
                    performJdwpHandshake(client);
                    client.setSoTimeout(0);
                } catch (IOException rejected) {
                    lastRejectedNote = "rejected non-JDWP peer " + client.getRemoteSocketAddress()
                        + ": " + rejected.getMessage();
                    closeSocketQuietly(client);
                    continue;
                }

                com.sun.jdi.connect.spi.Connection connection = new LoopbackSocketConnection(client);
                try {
                    VirtualMachine attachedVm = Bootstrap.virtualMachineManager()
                        .createVirtualMachine(connection, process);
                    process = null;
                    return attachedVm;
                } catch (IOException | RuntimeException attachErr) {
                    closeConnectionQuietly(connection);
                    throw attachErr;
                }
            }
        } finally {
            closeServerSocketQuietly(serverSocket);
            if (process != null) {
                destroyProcessTreeQuietly(process);
            }
        }
    }

    private void performJdwpHandshake(java.net.Socket client) throws IOException {
        client.setTcpNoDelay(true);
        client.setSoTimeout(JDWP_SOCKET_HANDSHAKE_TIMEOUT_MS);

        OutputStream out = client.getOutputStream();
        out.write(JDWP_HANDSHAKE_BYTES);
        out.flush();

        InputStream in = client.getInputStream();
        byte[] received = new byte[JDWP_HANDSHAKE_BYTES.length];
        int offset = 0;
        while (offset < JDWP_HANDSHAKE_BYTES.length) {
            int n = in.read(received, offset, JDWP_HANDSHAKE_BYTES.length - offset);
            if (n < 0) {
                throw new IOException("premature EOF after " + offset + " bytes");
            }
            offset += n;
        }

        if (!Arrays.equals(received, JDWP_HANDSHAKE_BYTES)) {
            throw new IOException("unexpected handshake bytes: " + sanitizeJdwpPreview(received));
        }
    }

    private static String sanitizeJdwpPreview(byte[] data) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < data.length; i++) {
            int b = data[i] & 0xFF;
            if (b >= 32 && b <= 126) {
                sb.append((char) b);
            } else {
                sb.append(String.format("\\x%02x", b));
            }
        }
        return sb.toString();
    }

    private static String drainStartupProcessOutput(Process process) {
        StringBuilder sb = new StringBuilder();
        try (InputStream err = process.getErrorStream();
             InputStream out = process.getInputStream()) {
            byte[] buf = new byte[1024];
            int total = 0;
            int n;
            while (total < 2048 && (n = err.read(buf, 0, Math.min(buf.length, 2048 - total))) > 0) {
                sb.append(new String(buf, 0, n, java.nio.charset.StandardCharsets.UTF_8));
                total += n;
            }
            while (total < 2048 && (n = out.read(buf, 0, Math.min(buf.length, 2048 - total))) > 0) {
                sb.append(new String(buf, 0, n, java.nio.charset.StandardCharsets.UTF_8));
                total += n;
            }
        } catch (IOException ignored) {}
        return sb.toString().trim();
    }

    private static void closeSocketQuietly(java.net.Socket socket) {
        if (socket != null) {
            try { socket.close(); } catch (IOException ignored) {}
        }
    }

    private static void closeServerSocketQuietly(java.net.ServerSocket serverSocket) {
        if (serverSocket != null) {
            try { serverSocket.close(); } catch (IOException ignored) {}
        }
    }

    private static void closeConnectionQuietly(com.sun.jdi.connect.spi.Connection connection) {
        if (connection != null) {
            try { connection.close(); } catch (IOException ignored) {}
        }
    }

    private static void destroyProcessTreeQuietly(Process process) {
        try {
            process.descendants().forEach(ProcessHandle::destroyForcibly);
        } catch (Exception ignored) {}
        try {
            process.destroyForcibly();
        } catch (Exception ignored) {}
    }

    private static final class LoopbackSocketConnection extends com.sun.jdi.connect.spi.Connection {
        private final java.net.Socket socket;
        private final InputStream socketInput;
        private final OutputStream socketOutput;
        private final Object receiveLock = new Object();
        private final Object sendLock = new Object();
        private final Object closeLock = new Object();
        private boolean closed = false;

        LoopbackSocketConnection(java.net.Socket socket) throws IOException {
            this.socket = socket;
            this.socket.setTcpNoDelay(true);
            this.socketInput = socket.getInputStream();
            this.socketOutput = socket.getOutputStream();
        }

        @Override
        public void close() throws IOException {
            synchronized (closeLock) {
                if (closed) {
                    return;
                }
                closed = true;
                try { socketOutput.close(); } catch (IOException ignored) {}
                try { socketInput.close(); } catch (IOException ignored) {}
                socket.close();
            }
        }

        @Override
        public boolean isOpen() {
            synchronized (closeLock) {
                return !closed;
            }
        }

        @Override
        public byte[] readPacket() throws IOException {
            if (!isOpen()) {
                throw new com.sun.jdi.connect.spi.ClosedConnectionException("connection is closed");
            }
            synchronized (receiveLock) {
                int b1, b2, b3, b4;
                try {
                    b1 = socketInput.read();
                    if (b1 < 0) {
                        return new byte[0];
                    }
                    b2 = socketInput.read();
                    b3 = socketInput.read();
                    b4 = socketInput.read();
                } catch (IOException ioe) {
                    if (!isOpen()) {
                        throw new com.sun.jdi.connect.spi.ClosedConnectionException("connection is closed");
                    }
                    throw ioe;
                }
                if (b2 < 0 || b3 < 0 || b4 < 0) {
                    throw new IOException("protocol error - premature EOF");
                }

                int len = ((b1 & 0xFF) << 24)
                    | ((b2 & 0xFF) << 16)
                    | ((b3 & 0xFF) << 8)
                    | (b4 & 0xFF);
                if (len < 0) {
                    throw new IOException("protocol error - invalid length");
                }

                byte[] pkt = new byte[len];
                pkt[0] = (byte) b1;
                pkt[1] = (byte) b2;
                pkt[2] = (byte) b3;
                pkt[3] = (byte) b4;

                int off = 4;
                while (off < len) {
                    int n;
                    try {
                        n = socketInput.read(pkt, off, len - off);
                    } catch (IOException ioe) {
                        if (!isOpen()) {
                            throw new com.sun.jdi.connect.spi.ClosedConnectionException("connection is closed");
                        }
                        throw ioe;
                    }
                    if (n < 0) {
                        throw new IOException("protocol error - premature EOF");
                    }
                    off += n;
                }
                return pkt;
            }
        }

        @Override
        public void writePacket(byte[] pkt) throws IOException {
            if (!isOpen()) {
                throw new com.sun.jdi.connect.spi.ClosedConnectionException("connection is closed");
            }
            if (pkt.length < 11) {
                throw new IllegalArgumentException("packet is insufficient size");
            }
            int len = ((pkt[0] & 0xFF) << 24)
                | ((pkt[1] & 0xFF) << 16)
                | ((pkt[2] & 0xFF) << 8)
                | (pkt[3] & 0xFF);
            if (len < 11) {
                throw new IllegalArgumentException("packet is insufficient size");
            }
            if (len > pkt.length) {
                throw new IllegalArgumentException("length mismatch");
            }
            synchronized (sendLock) {
                try {
                    socketOutput.write(pkt, 0, len);
                } catch (IOException ioe) {
                    if (!isOpen()) {
                        throw new com.sun.jdi.connect.spi.ClosedConnectionException("connection is closed");
                    }
                    throw ioe;
                }
            }
        }
    }

    public void run(int timeoutMs) {
        Process process = null;
        AtomicBoolean timedOut = new AtomicBoolean();
        ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor();
        try {
            VirtualMachine vm = launchTargetVmWithLoopbackHandshake();
            Process target = vm.process();
            process = target;
            ScheduledFuture<?> deadline = watchdog.schedule(() -> {
                timedOut.set(true);
                destroyProcessTreeQuietly(target);
            }, timeoutMs, TimeUnit.MILLISECONDS);

            // Asynchronously capture child process stdout and stderr
            Thread stdoutReader = startStreamReader(process.getInputStream(), targetStdout);
            Thread stderrReader = startStreamReader(process.getErrorStream(), targetStderr);

            EventRequestManager erm = vm.eventRequestManager();

            // Listen for user class prepare to register stepping
            ClassPrepareRequest cpr = erm.createClassPrepareRequest();
            cpr.addClassFilter(mainClass + "*");
            cpr.enable();

            // Listen for uncaught exceptions
            ExceptionRequest er = erm.createExceptionRequest(null, false, true);
            er.addClassFilter(mainClass + "*");
            er.enable();

            EventQueue queue = vm.eventQueue();
            boolean connected = true;

            while (connected) {
                EventSet eventSet = queue.remove(2000); // 2 second timeout check
                if (eventSet == null) {
                    // Check if target process has terminated
                    if (!process.isAlive()) {
                        break;
                    }
                    continue;
                }

                for (Event event : eventSet) {
                    if (event instanceof VMDisconnectEvent || event instanceof VMDeathEvent) {
                        connected = false;
                        break;
                    }

                    if (event instanceof ClassPrepareEvent) {
                        ClassPrepareEvent cpe = (ClassPrepareEvent) event;
                        ReferenceType refType = cpe.referenceType();
                        if (refType.name().startsWith(mainClass)) {
                            registerStepping(erm, cpe.thread());
                        }
                    } else if (event instanceof StepEvent) {
                        handleStepEvent((StepEvent) event);
                        if (events.size() >= maxSteps) {
                            truncated = true;
                            connected = false;
                            break;
                        }
                    } else if (event instanceof MethodExitEvent) {
                        handleMethodExitEvent((MethodExitEvent) event);
                    } else if (event instanceof ExceptionEvent) {
                        handleExceptionEvent((ExceptionEvent) event);
                    }
                }

                if (connected) {
                    eventSet.resume();
                }
            }

            deadline.cancel(false);
            destroyProcessTreeQuietly(target);

            stdoutReader.join(1000);
            stderrReader.join(1000);

        } catch (Exception e) {
            this.executionError = e.getMessage() != null ? e.getMessage() : e.toString();
        } finally {
            watchdog.shutdownNow();
            if (process != null) destroyProcessTreeQuietly(process);
            if (timedOut.get()) this.executionError = "Execution timed out after " + timeoutMs + "ms.";
        }
        emitResult();
    }

    private void registerStepping(EventRequestManager erm, ThreadReference thread) {
        // Step line by line within user classes
        StepRequest sr = erm.createStepRequest(thread, StepRequest.STEP_LINE, StepRequest.STEP_INTO);
        sr.addClassFilter(mainClass + "*");
        sr.setSuspendPolicy(EventRequest.SUSPEND_ALL);
        sr.enable();

        // Method exit request to record function return values
        MethodExitRequest mer = erm.createMethodExitRequest();
        mer.addClassFilter(mainClass + "*");
        mer.setSuspendPolicy(EventRequest.SUSPEND_ALL);
        mer.enable();
    }

    private void captureFramesAndLocals(ThreadReference thread, Map<String, Object> eventMap) {
        List<Map<String, Object>> framesList = new ArrayList<>();
        Map<String, Object> variablesMap = new LinkedHashMap<>();

        try {
            List<StackFrame> frames = thread.frames();
            for (int i = 0; i < Math.min(frames.size(), MAX_STACK_DEPTH); i++) {
                StackFrame f = frames.get(i);
                Location fLoc = f.location();
                if (fLoc.declaringType().name().startsWith(mainClass)) {
                    Map<String, Object> fMap = new LinkedHashMap<>();
                    fMap.put("depth", i);
                    fMap.put("functionName", fLoc.method().name());
                    fMap.put("fileName", fLoc.sourceName());
                    fMap.put("line", fLoc.lineNumber());

                    Map<String, Object> frameVars = new LinkedHashMap<>();
                    try {
                        List<LocalVariable> visible = f.visibleVariables();
                        for (LocalVariable var : visible) {
                            Value val = f.getValue(var);
                            frameVars.put(var.name(), serializeValue(var.name(), var.typeName(), val, 0));
                        }
                    } catch (Exception ignored) {}

                    fMap.put("localVariables", frameVars);
                    framesList.add(fMap);

                    if (framesList.size() == 1) {
                        variablesMap = frameVars;
                    }
                }
            }
        } catch (Exception ignored) {}

        eventMap.put("stackFrames", framesList);
        eventMap.put("variables", variablesMap);
    }

    private void handleStepEvent(StepEvent event) {
        Location loc = event.location();
        if (loc.lineNumber() <= 0) return; // Skip synthesized/unknown lines

        Map<String, Object> eventMap = new LinkedHashMap<>();
        eventMap.put("seq", ++seq);
        eventMap.put("type", "LINE");
        eventMap.put("line", loc.lineNumber());
        eventMap.put("functionName", loc.method().name());

        captureFramesAndLocals(event.thread(), eventMap);
        events.add(eventMap);
    }

    private void handleMethodExitEvent(MethodExitEvent event) {
        Location loc = event.location();
        Value returnVal = event.returnValue();

        Map<String, Object> eventMap = new LinkedHashMap<>();
        eventMap.put("seq", ++seq);
        eventMap.put("type", "RETURN");
        eventMap.put("line", loc.lineNumber() > 0 ? loc.lineNumber() : 1);
        eventMap.put("functionName", loc.method().name());

        captureFramesAndLocals(event.thread(), eventMap);

        if (returnVal != null) {
            String typeName = event.method().returnTypeName();
            eventMap.put("returnValue", serializeValue("return", typeName, returnVal, 0));
            eventMap.put("explanation", "Method " + loc.method().name() + " returned " + formatValueRepr(returnVal));
        }

        events.add(eventMap);
    }

    private void handleExceptionEvent(ExceptionEvent event) {
        ObjectReference ex = event.exception();
        Location loc = event.location();

        Map<String, Object> eventMap = new LinkedHashMap<>();
        eventMap.put("seq", ++seq);
        eventMap.put("type", "EXCEPTION");
        eventMap.put("line", loc.lineNumber() > 0 ? loc.lineNumber() : 1);
        eventMap.put("functionName", loc.method().name());

        captureFramesAndLocals(event.thread(), eventMap);

        Map<String, Object> exMap = new LinkedHashMap<>();
        exMap.put("type", ex.referenceType().name());
        exMap.put("line", loc.lineNumber());

        String message = "";
        try {
            Field msgField = ex.referenceType().fieldByName("detailMessage");
            if (msgField != null) {
                Value msgVal = ex.getValue(msgField);
                if (msgVal instanceof StringReference) {
                    message = ((StringReference) msgVal).value();
                }
            }
        } catch (Exception ignored) {}

        exMap.put("message", message);
        eventMap.put("exception", exMap);
        eventMap.put("explanation", "Exception thrown: " + ex.referenceType().name() + (message.isEmpty() ? "" : ": " + message));
        events.add(eventMap);
    }

    private Map<String, Object> serializeValue(String name, String declaredType, Value val, int depth) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("name", name);
        map.put("type", declaredType);

        if (val == null) {
            map.put("value", null);
            map.put("repr", "null");
            return map;
        }

        if (val instanceof PrimitiveValue) {
            if (val instanceof BooleanValue) {
                boolean b = ((BooleanValue) val).value();
                map.put("value", b);
                map.put("repr", String.valueOf(b));
            } else if (val instanceof IntegerValue) {
                int i = ((IntegerValue) val).value();
                map.put("value", i);
                map.put("repr", String.valueOf(i));
            } else if (val instanceof LongValue) {
                long l = ((LongValue) val).value();
                map.put("value", l);
                map.put("repr", String.valueOf(l));
            } else if (val instanceof DoubleValue) {
                double d = ((DoubleValue) val).value();
                map.put("value", d);
                map.put("repr", String.valueOf(d));
            } else if (val instanceof FloatValue) {
                float f = ((FloatValue) val).value();
                map.put("value", f);
                map.put("repr", String.valueOf(f));
            } else if (val instanceof CharValue) {
                char c = ((CharValue) val).value();
                map.put("value", String.valueOf(c));
                map.put("repr", "'" + c + "'");
            } else {
                map.put("value", val.toString());
                map.put("repr", val.toString());
            }
            return map;
        }

        if (val instanceof StringReference) {
            String s = ((StringReference) val).value();
            if (s.length() > MAX_STRING_LENGTH) {
                s = s.substring(0, MAX_STRING_LENGTH) + "...";
                map.put("truncated", true);
            }
            map.put("value", s);
            map.put("repr", "\"" + s + "\"");
            return map;
        }

        if (val instanceof ArrayReference) {
            ArrayReference arr = (ArrayReference) val;
            int length = arr.length();
            map.put("isArray", true);
            map.put("length", length);

            List<Object> elements = new ArrayList<>();
            int fetchCount = Math.min(length, MAX_COLLECTION_ELEMENTS);
            List<Value> rawVals = arr.getValues(0, fetchCount);
            StringBuilder repr = new StringBuilder("[");

            for (int i = 0; i < fetchCount; i++) {
                Value elem = rawVals.get(i);
                Object serialized = elem instanceof PrimitiveValue ? ((PrimitiveValue) elem).toString() : formatValueRepr(elem);
                elements.add(serialized);
                repr.append(serialized);
                if (i < length - 1) repr.append(", ");
            }

            if (length > MAX_COLLECTION_ELEMENTS) {
                map.put("truncated", true);
                repr.append("... +").append(length - MAX_COLLECTION_ELEMENTS).append(" more");
            }
            repr.append("]");

            map.put("elements", elements);
            map.put("value", elements);
            map.put("repr", repr.toString());
            return map;
        }

        // Generic Object Reference
        if (val instanceof ObjectReference) {
            ObjectReference obj = (ObjectReference) val;
            String typeName = obj.referenceType().name();
            map.put("type", typeName);
            map.put("repr", typeName + "@" + Integer.toHexString(System.identityHashCode(obj)));

            if (depth < 2) {
                Map<String, Object> props = new LinkedHashMap<>();
                try {
                    for (Field field : obj.referenceType().visibleFields()) {
                        if (!field.isStatic()) {
                            Value fieldVal = obj.getValue(field);
                            props.put(field.name(), serializeValue(field.name(), field.typeName(), fieldVal, depth + 1));
                        }
                    }
                } catch (Exception ignored) {}
                map.put("properties", props);
            }
            return map;
        }

        map.put("value", val.toString());
        map.put("repr", val.toString());
        return map;
    }

    private String formatValueRepr(Value val) {
        if (val == null) return "null";
        if (val instanceof StringReference) return "\"" + ((StringReference) val).value() + "\"";
        if (val instanceof ArrayReference) {
            ArrayReference arr = (ArrayReference) val;
            int len = arr.length();
            if (len == 0) return "[]";
            StringBuilder sb = new StringBuilder("[");
            int fetch = Math.min(len, 6);
            List<Value> list = arr.getValues(0, fetch);
            for (int i = 0; i < fetch; i++) {
                sb.append(list.get(i) != null ? list.get(i).toString() : "null");
                if (i < len - 1) sb.append(", ");
            }
            if (len > 6) sb.append("...");
            sb.append("]");
            return sb.toString();
        }
        return val.toString();
    }

    private LaunchingConnector findLaunchingConnector() {
        for (Connector connector : Bootstrap.virtualMachineManager().allConnectors()) {
            if ("com.sun.jdi.CommandLineLaunch".equals(connector.name())) {
                return (LaunchingConnector) connector;
            }
        }
        return null;
    }

    private Thread startStreamReader(InputStream is, StringBuilder target) {
        Thread t = new Thread(() -> {
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                char[] buf = new char[1024];
                int n;
                while ((n = reader.read(buf)) != -1) {
                    synchronized (target) {
                        if (target.length() < MAX_OUTPUT_BYTES) {
                            int toAppend = Math.min(n, MAX_OUTPUT_BYTES - target.length());
                            target.append(buf, 0, toAppend);
                            if (target.length() >= MAX_OUTPUT_BYTES) {
                                target.append("\n[AlgoScope Tracer: Output truncated at 64KB limit]\n");
                            }
                        }
                    }
                }
            } catch (IOException ignored) {}
        });
        t.setDaemon(true);
        t.start();
        return t;
    }

    private void emitResult() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", executionError == null);
        result.put("language", "java");
        result.put("events", events);
        result.put("truncated", truncated);
        result.put("totalEvents", events.size());
        if (executionError != null) result.put("error", executionError);
        result.put("stdout", targetStdout.toString());
        result.put("stderr", targetStderr.toString());
        result.put("limitations", Arrays.asList(
            "Captured up to " + maxSteps + " source line and return events",
            "Arrays serialized up to " + MAX_COLLECTION_ELEMENTS + " elements",
            "Strings truncated at " + MAX_STRING_LENGTH + " characters"
        ));

        System.out.println(toJson(result));
    }

    private void emitError(String message) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", false);
        result.put("language", "java");
        result.put("events", Collections.emptyList());
        result.put("truncated", false);
        result.put("totalEvents", 0);
        result.put("error", message);
        result.put("stdout", "");
        result.put("stderr", message);
        result.put("limitations", Collections.emptyList());
        System.out.println(toJson(result));
    }

    // Lightweight, zero-dependency JSON serializer for JDI stdout emission
    private static String toJson(Object obj) {
        if (obj == null) return "null";
        if (obj instanceof String) {
            return "\"" + escapeJson((String) obj) + "\"";
        }
        if (obj instanceof Number || obj instanceof Boolean) {
            return obj.toString();
        }
        if (obj instanceof Map) {
            StringBuilder sb = new StringBuilder("{");
            boolean first = true;
            for (Map.Entry<?, ?> entry : ((Map<?, ?>) obj).entrySet()) {
                if (!first) sb.append(",");
                first = false;
                sb.append("\"").append(escapeJson(String.valueOf(entry.getKey()))).append("\":");
                sb.append(toJson(entry.getValue()));
            }
            sb.append("}");
            return sb.toString();
        }
        if (obj instanceof Collection) {
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (Object item : (Collection<?>) obj) {
                if (!first) sb.append(",");
                first = false;
                sb.append(toJson(item));
            }
            sb.append("]");
            return sb.toString();
        }
        return "\"" + escapeJson(obj.toString()) + "\"";
    }

    private static String escapeJson(String s) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"':  sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < ' ') {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        return sb.toString();
    }
}

import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Link, useLocation } from "react-router-dom";
import { Navigation } from "@/components/Navigation/Navigation";
import { MatrixBackground } from "@/components/MatrixBackground/MatrixBackground";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AuthModal } from "@/components/Auth/AuthModal";
import { AppErrorBoundary } from "@/components/common/AppErrorBoundary";
import { useAuthStore } from "@/store/useAuthStore";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

import Home from "@/pages/Home";
const Explorer = lazy(() => import("@/pages/Explorer"));
const VisualizerPage = lazy(() => import("@/pages/Visualizer"));
const Playground = lazy(() => import("@/pages/Playground"));
const GraphBuilder = lazy(() => import("@/pages/GraphBuilder"));
const Login = lazy(() => import("@/pages/Login"));
const Register = lazy(() => import("@/pages/Register"));
const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
const Profile = lazy(() => import("@/pages/Profile"));
const AlgorithmRace = lazy(() => import("@/features/comparison/AlgorithmRace"));

export default function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <BrowserRouter>
      <div className="min-h-screen text-[#131B2E] relative" style={{ background: "#FAF8FF" }}>
        {/* Fixed Atmospheric Pastel Ambient Blooms behind frosted glass panels */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
          <div
            className="absolute -top-32 left-[8%] w-[44rem] h-[44rem] rounded-full blur-[110px]"
            style={{ background: "rgba(99, 102, 241, 0.16)" }}
          />
          <div
            className="absolute top-[18%] -right-24 w-[40rem] h-[40rem] rounded-full blur-[120px]"
            style={{ background: "rgba(56, 189, 248, 0.15)" }}
          />
          <div
            className="absolute -bottom-32 left-[24%] w-[42rem] h-[42rem] rounded-full blur-[120px]"
            style={{ background: "rgba(16, 185, 129, 0.10)" }}
          />
        </div>
        <MatrixBackground />
        <Navigation />
        <AuthModal />
        <main className="relative z-10">
          <RoutedContent />
        </main>
      </div>
    </BrowserRouter>
  );
}

function RoutedContent() {
  const location = useLocation();
  return (
    <AppErrorBoundary resetKey={`${location.pathname}${location.search}`}>
      <Suspense fallback={<p role="status" className="py-12 text-center text-slate-500">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<Explorer />} />
          <Route path="/explorer" element={<Explorer />} />
          <Route path="/visualizer" element={<VisualizerPage />} />
          <Route path="/visualizer/:id" element={<VisualizerPage />} />
          <Route path="/playground" element={<Playground />} />
          <Route path="/race" element={<AlgorithmRace />} />
          <Route path="/builder" element={<GraphBuilder />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  );
}

function NotFound() {
  useDocumentMeta({
    title: "404 — Page Not Found | AlgoScope",
    description: "The requested page does not exist on AlgoScope.",
    canonicalPath: "/",
    noIndex: true,
  });

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <div className="glass-surface rounded-3xl px-10 py-12 max-w-md flex flex-col items-center gap-4">
        <h1 className="text-6xl font-bold text-slate-900">404</h1>
        <p className="text-slate-500 text-sm">The page you are looking for could not be found.</p>
        <Link
          to="/explore"
          className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-500/25 transition-all"
        >
          Browse Algorithms
        </Link>
      </div>
    </div>
  );
}

const configuredOrigin = process.env.BACKEND_ORIGIN;
if (!configuredOrigin) {
  throw new Error("Set BACKEND_ORIGIN to the HTTPS origin of the AlgoScope API.");
}

const backend = new URL(configuredOrigin);
if (backend.protocol !== "https:" || backend.username || backend.password ||
    backend.pathname !== "/" || backend.search || backend.hash) {
  throw new Error("BACKEND_ORIGIN must be an HTTPS origin without credentials or a path.");
}

export const config = {
  headers: [
    {
      source: "/assets/customCodeWorker-:hash.js",
      headers: [{
        key: "Content-Security-Policy",
        value: "default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; worker-src 'none'",
      }],
    },
    {
      source: "/((?!api/).*)",
      headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" }],
    },
  ],
  rewrites: [
    ...["/api/:path*", "/sitemap.xml", "/robots.txt"].map((source) => ({
      source,
      destination: backend.origin + source,
    })),
    { source: "/(.*)", destination: "/index.html" },
  ],
};

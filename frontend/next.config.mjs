// Where the FastAPI backend runs. The browser never calls it directly: requests to
// /backend/* are proxied by Next.js, so one tunnel (e.g. ngrok) serves page and API.
const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

// Extra hostnames (e.g. an ngrok tunnel) allowed to load dev-only resources such as
// hot reload. Add more with DEV_ORIGINS="a.example.com,b.example.com".
const DEV_ORIGINS = [
  "stiffly-spirited-gesture.ngrok-free.dev",
  ...(process.env.DEV_ORIGINS || "").split(",").map((h) => h.trim()).filter(Boolean),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: DEV_ORIGINS,
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
  experimental: {
    agentFeedback: true,
    // A full scan can take 10-20 s on CPU; the proxy's default timeout is 30 s.
    proxyTimeout: 120_000,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

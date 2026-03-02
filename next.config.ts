import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [
      {
        // Aplica cabeceras de seguridad a todas las rutas de la API v1
        source: "/api/v1/:path*",
        headers: [
          // No cachear respuestas de la API (contienen datos sensibles)
          { key: "Cache-Control",             value: "no-store, no-cache, must-revalidate" },
          // Evitar MIME sniffing
          { key: "X-Content-Type-Options",    value: "nosniff" },
          // No incrustar en iframes
          { key: "X-Frame-Options",           value: "DENY" },
          // No filtrar el referrer
          { key: "Referrer-Policy",           value: "no-referrer" },
          // Política de permisos mínimos
          { key: "Permissions-Policy",        value: "geolocation=(), camera=(), microphone=()" },
          // CORS: solo acepta peticiones del dominio de la app y del sistema externo
          // Para llamadas server-to-server esto no aplica, pero protege llamadas desde browser
          { key: "Access-Control-Allow-Origin",  value: "https://hydra1-0.vercel.app" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, X-Api-Key, Authorization" },
        ],
      },
    ];
  },
};

export default nextConfig;

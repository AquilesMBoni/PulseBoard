// Proxy transparente para o Spring Boot: mesmo domínio (sem CORS e cookies httpOnly funcionam nativamente).
const isDev = process.env.NODE_ENV !== "production";

// Política de segurança de conteúdo: só recursos do próprio site. O Next injeta scripts e estilos inline,
// por isso 'unsafe-inline'; em desenvolvimento o recarregamento rápido também precisa de 'unsafe-eval'.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

export default {
  poweredByHeader: false,
  // "standalone": gera .next/standalone com um server.js e só as dependências usadas.
  // É o que a imagem Docker e o app Electron empacotam.
  output: "standalone",
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_URL ?? "http://localhost:8080"}/api/:path*`,
      },
    ];
  },
};

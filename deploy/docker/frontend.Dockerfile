# syntax=docker/dockerfile:1
# Front-end do PulseBoard (Next.js em modo standalone). Contexto de build: raiz do repositório.
#   docker build -f deploy/docker/frontend.Dockerfile --build-arg API_URL=http://pulseboard-backend:8080 -t pulseboard-frontend:4.2 .
#
# ATENÇÃO: o Next resolve os rewrites (/api -> API_URL) durante o BUILD, então API_URL é
# build-arg, não variável de runtime. Para apontar para outra API, gere outra imagem.
# O build também baixa as fontes (next/font/google): a máquina de build precisa de internet.

FROM node:22-alpine AS deps
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /app
ARG API_URL=http://pulseboard-backend:8080
ENV API_URL=$API_URL NEXT_TELEMETRY_DISABLED=1 NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=4s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/login > /dev/null || exit 1
CMD ["node", "server.js"]

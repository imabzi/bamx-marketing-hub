# syntax=docker/dockerfile:1
# BAMX Publications Hub — production image.
# Debian (glibc) base: @napi-rs/canvas ships prebuilt glibc binaries.

FROM node:22-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# ── Dependencies (postinstall generates the Prisma client and copies PDF.js assets)
FROM base AS deps
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
RUN npm ci

# ── Build. This stage also serves as the "tools" image for migrations/seeding
#    (it has the Prisma CLI and tsx): see docker-compose.yml → service "migrate".
FROM deps AS builder
COPY . .
RUN npm run build

# ── Runtime: only the standalone server, static assets and public files.
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    STORAGE_LOCAL_DIR=/app/storage
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
# Only used when STORAGE_PROVIDER=local — mount a persistent volume here.
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]

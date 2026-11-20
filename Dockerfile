# QuantSocial — Shared ATProto PDS, QuantWave, QuantGram, QuanTube, QuantMax & QuantAds
FROM node:24-alpine AS builder
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml tsconfig.json ./
RUN pnpm install --frozen-lockfile
COPY src ./src
RUN pnpm run build

FROM node:24-alpine AS runtime
WORKDIR /app
RUN addgroup -S quant && adduser -S quant -G quant
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json
USER quant
ENV NODE_ENV=production PORT=4270 HOST=0.0.0.0
EXPOSE 4270
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4270/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "dist/src/server.js"]

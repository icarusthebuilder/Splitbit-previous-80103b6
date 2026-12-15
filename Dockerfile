# One image, one process: the Nuxt app (SPA + /api/v1 Nitro routes + optional data jobs).
# Build from the repository root: docker build -t splitbit .
FROM node:26-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY apps/app/package.json apps/app/package.json
RUN npm ci --ignore-scripts

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/app ./apps/app
RUN npm run build -w @splitbit/app

FROM node:26-slim

WORKDIR /app
# The built server, plus node_modules for the share-card fonts and the native PNG renderer.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/app/.output ./apps/app/.output
COPY --from=build /app/apps/app/drizzle ./apps/app/drizzle

ENV NODE_ENV=production \
    APP_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    TRUST_PROXY=true

RUN mkdir -p /app/apps/app/data && chown node:node /app/apps/app/data
USER node
WORKDIR /app/apps/app
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/v1/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Migrations run at start (from ./drizzle).
CMD ["node", ".output/server/index.mjs"]

# syntax=docker/dockerfile:1
#
# WrapAnything: one image that serves the API (NestJS) and the web app (Angular build).
#   /api/*  and /s/*  -> NestJS
#   everything else   -> Angular SPA (index.html fallback)
#
# Build:  docker build -t wrapanything .
# Run:    docker run -p 3000:3000 -e DATABASE_URL=... -e PUBLIC_URL=... -e WEB_ORIGIN=... wrapanything
# Migrations (run before each deploy): npx prisma migrate deploy --config prisma.config.ts
#
# HEADLESS_ENABLED=true needs Chromium in the runtime image: build with
#   --build-arg WITH_CHROMIUM=true   (adds ~300 MB)

ARG NODE_IMAGE=node:26-slim

# --------------------------------------------------------------------- build
FROM ${NODE_IMAGE} AS build
WORKDIR /repo
ENV CI=true NX_DAEMON=false NX_NO_CLOUD=true NX_SKIP_NX_CACHE=true

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npx prisma generate --config apps/api/prisma.config.ts \
 && npx nx run-many -t build -p web api --configuration=production --output-style=static \
 && node -p "const l=require('./package-lock.json').packages; ['prisma','@prisma/client','pg'].map(n=>n+'@'+l['node_modules/'+n].version).join(' ')" > dist/runtime-extra-deps.txt

# ------------------------------------------------------------------- runtime
FROM ${NODE_IMAGE} AS runtime
ARG WITH_CHROMIUM=false
WORKDIR /app
ENV NODE_ENV=production \
    WEB_DIST_DIR=/app/web \
    PORT=3000

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && if [ "$WITH_CHROMIUM" = "true" ]; then apt-get install -y --no-install-recommends chromium; fi \
 && rm -rf /var/lib/apt/lists/*
ENV CHROMIUM_PATH=/usr/bin/chromium

COPY --from=build /repo/dist/apps/api/package.json /repo/dist/apps/api/package-lock.json /repo/dist/runtime-extra-deps.txt ./
# `npm install` (not `ci`): Nx's pruned lockfile can miss nested versions (e.g. linkedom's
# entities@4); install keeps every pinned version from the lock and fills those gaps.
RUN npm install --omit=dev --no-audit --no-fund --ignore-scripts \
 && npm install --no-save --no-audit --no-fund $(cat runtime-extra-deps.txt) \
 && npm cache clean --force

COPY --from=build /repo/dist/apps/api/main.js ./main.js
COPY --from=build /repo/dist/apps/api/assets ./assets
COPY --from=build /repo/dist/apps/web/browser ./web
COPY apps/api/prisma ./prisma
COPY apps/api/prisma.config.ts ./prisma.config.ts

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "main.js"]

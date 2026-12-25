# syntax=docker/dockerfile:1

# ---- Dependencies: production only ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# ---- Runtime ----
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=4000
# The app runs on node alone. Package managers only add size and attack surface.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
    /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack
WORKDIR /app

# Owned by root and read-only to the app user, which runs it.
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
# The sample reading copy that every book opens.
COPY assets ./assets

USER node
EXPOSE 4000

# Ready only once MongoDB answers. fetch is built into Node, so no curl is needed.
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# Exec form, so Node receives SIGTERM directly and runs its graceful shutdown.
CMD ["node", "src/server.js"]

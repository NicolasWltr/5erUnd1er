# ---- Build-Stage: Monorepo bauen (shared -> client -> server) ----
FROM node:24-alpine AS build
WORKDIR /app

# Erst nur die Manifeste (nutzt den Docker-Layer-Cache für npm ci)
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY client/package.json client/
COPY server/package.json server/
# --ignore-scripts: prepare-Builds laufen erst, wenn die Quellen da sind
RUN npm ci --ignore-scripts

# Quellen & Builds (shared/dist entsteht per build, client/dist per Vite)
COPY . .
RUN npm run build -w shared \
 && npm run build -w client \
 && npm run build -w server

# ---- Runtime-Stage: schlank, nur Produktions-Abhängigkeiten ----
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY client/package.json client/
COPY server/package.json server/
# --ignore-scripts: shared/prepare (Build) ist in der Runtime nicht nötig
RUN npm ci --omit=dev --ignore-scripts

COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/client/dist client/dist
COPY --from=build /app/server/dist server/dist

USER node
EXPOSE 3000
CMD ["node", "server/dist/main.js"]

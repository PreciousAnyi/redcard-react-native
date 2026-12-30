# syntax=docker/dockerfile:1
# Build from the project folder: docker build -f server/Dockerfile .
FROM node:24-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --legacy-peer-deps
COPY . .
ENV EXPO_NO_TELEMETRY=1 CI=1
RUN npx expo export --platform web --output-dir /web

FROM node:24-slim
WORKDIR /app/server
ENV NODE_ENV=production PORT=4200 WEB_DIR=/app/web
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server/src ./src
COPY shared ../shared
COPY --from=web /web ../web
USER node
EXPOSE 4200
CMD ["node", "src/main.ts"]

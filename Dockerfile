FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY local-file-diff-workbench/package.json local-file-diff-workbench/package-lock.json* ./
COPY local-file-diff-workbench/server/package.json server/package.json
COPY local-file-diff-workbench/client/package.json client/package.json
RUN npm install

COPY local-file-diff-workbench/ ./
RUN npm run build


FROM node:24-bookworm-slim AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    p7zip-full \
    libarchive-tools \
    tar \
    gzip \
    bzip2 \
    xz-utils \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV DATA_DIR=/data
ENV CLIENT_DIST=/app/client/dist
ENV ARCHIVE_EXTRACTOR_PATH=7z

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/client/dist ./client/dist

EXPOSE 4000

CMD ["node", "server/dist/app.js"]

FROM node:26-alpine

LABEL org.opencontainers.image.source="https://github.com/Doxmen966/unlimited-scroller"

WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public

# 99:100 ist auf Unraid "nobody:users", der übliche Besitzer von appdata.
RUN mkdir /data && chown 99:100 /data
USER 99:100

ARG APP_VERSION=dev
ENV NODE_ENV=production DATA_DIR=/data PORT=8080 APP_VERSION=$APP_VERSION

VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -q -O /dev/null "http://127.0.0.1:$PORT/api/health" || exit 1

CMD ["node", "src/index.js"]

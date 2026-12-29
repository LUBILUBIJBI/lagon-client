FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=47821 \
    LAGON_SOCIAL_DATA=/data/lagon-social-data.json

COPY server/lagon-social-server.js /app/server/lagon-social-server.js
COPY launcher/src/main/socialServer.js /app/launcher/src/main/socialServer.js

RUN mkdir -p /data

EXPOSE 47821
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1

CMD ["node", "server/lagon-social-server.js"]

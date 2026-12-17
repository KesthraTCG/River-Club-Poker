FROM node:24-alpine
WORKDIR /app
COPY package.json server.mjs firebase-auth.mjs ./
COPY worker ./worker
COPY drizzle ./drizzle
ENV PORT=3000 POKER_DB=/data/poker.sqlite
RUN mkdir -p /data && chown -R node:node /app /data
USER node
VOLUME ["/data"]
EXPOSE 3000
CMD ["node","server.mjs"]

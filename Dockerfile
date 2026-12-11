# Optional: for Docker hosts (Railway, Fly.io, a VPS…). Not needed for Render, cPanel or your desktop.
FROM node:22-alpine
WORKDIR /app
COPY . .
ENV DATA_DIR=/data PORT=3000
VOLUME /data
EXPOSE 3000
CMD ["node", "server.js"]

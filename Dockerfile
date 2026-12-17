FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY ui.js landing.js ./
COPY public ./public
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public ./public
COPY comparison.js payroll.js certificate.js app.js core.js server.js verify.js package.json ./
RUN mkdir /data && chown node:node /data
USER node
ENV BIND_ADDRESS=0.0.0.0 RECON_DB=/data/recon.sqlite PUBLIC_ORIGIN=http://127.0.0.1:4173
HEALTHCHECK --interval=30s CMD node -e "fetch('http://127.0.0.1:4173/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server.js"]

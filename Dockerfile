FROM node:24-bookworm-slim
WORKDIR /srv
COPY package*.json ./
COPY apps/web/package.json apps/web/
COPY packages/game/package.json packages/game/
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm test && npm run build
ENV NODE_ENV=production PORT=3000
USER node
EXPOSE 3000
CMD ["npm","start"]


# Jeden obraz dla Render: zbudowany frontend + API w jednym kontenerze.
# Lokalnie nadal używaj docker-compose.yml (osobne kontenery backend/frontend).
FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

FROM node:20-alpine
# Czcionka z polskimi znakami do generowania PDF
RUN apk add --no-cache font-dejavu
WORKDIR /app
COPY backend/package.json ./
RUN npm install --omit=dev
COPY backend/src ./src
COPY db/init.sql ./db/init.sql
COPY --from=web /web/dist ./public
ENV NODE_ENV=production
EXPOSE 10000
CMD ["node", "src/index.js"]

FROM node:20-alpine
# Czcionka z polskimi znakami do generowania PDF
RUN apk add --no-cache font-dejavu
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY src ./src
ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "src/index.js"]

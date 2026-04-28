# ── Dockerfile — BackEndWeb3LeoBanks (Node.js / Express) ─────────────────────
FROM node:20-alpine

WORKDIR /app

# Copia package.json e instala dependências primeiro (cache layer)
COPY package*.json ./
RUN npm install --omit=dev

# Copia o restante do código
COPY . .

EXPOSE 8083

CMD ["node", "index.js"]

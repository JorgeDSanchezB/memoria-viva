FROM node:20-slim

WORKDIR /app

COPY . .

RUN npm ci --no-audit --no-fund

ARG API_PROXY_TARGET=http://api:3001
ENV API_PROXY_TARGET=$API_PROXY_TARGET

RUN npm run build -w @memoria-viva/shared \
  && npm run build -w @memoria-viva/web

EXPOSE 3000

CMD ["npm", "run", "start", "-w", "@memoria-viva/web"]

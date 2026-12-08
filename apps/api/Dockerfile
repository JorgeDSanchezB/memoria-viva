FROM node:20-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY . .

RUN npm ci --no-audit --no-fund

RUN npm run build -w @memoria-viva/shared \
  && npm run build -w @memoria-viva/api

EXPOSE 3001

CMD ["sh", "-c", "npx prisma migrate deploy --schema apps/api/prisma/schema.prisma && if [ \"$IA_MODE\" = \"demo\" ]; then npm run db:seed -w @memoria-viva-api; fi && node apps/api/dist/server.js"]

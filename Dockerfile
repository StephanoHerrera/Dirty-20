# Mesa del DM — imagen para correr la mesa en un servidor o en Docker Desktop.
#   docker build -t mesa-dm .
#   docker run -d -p 3000:3000 -v mesa-datos:/app/data --env-file .env --name mesa mesa-dm
FROM node:24-slim AS construccion
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data
COPY package.json package-lock.json ./
# Solo dependencias de producción (incluye tsx para correr el servidor TypeScript).
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=construccion /app/dist ./dist
COPY src ./src
COPY content ./content
COPY tsconfig.json ./
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
VOLUME /app/data
EXPOSE 3000
CMD ["node", "--import", "tsx", "src/server/index.ts"]

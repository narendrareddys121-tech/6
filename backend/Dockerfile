FROM node:22-alpine
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
COPY prisma prisma
RUN npm ci
COPY backend backend
RUN npx prisma generate && npm run build --workspace backend
WORKDIR /workspace/backend
EXPOSE 4000
CMD ["npm","start"]

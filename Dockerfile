# syntax=docker/dockerfile:1

# ---- Builder stage: compile TypeScript to dist/ ----
FROM node:24-alpine AS builder

WORKDIR /usr/src/app

COPY package.json package-lock.json* ./
COPY tsconfig.json ./
RUN npm ci

COPY src/ ./src/
RUN npm run build

# ---- Runtime stage: lean image with prod deps (no Playwright needed) ----
FROM node:24-alpine AS runtime

WORKDIR /usr/src/app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /usr/src/app/dist ./dist

USER node

CMD ["node", "dist/sqsConsumer.js"]
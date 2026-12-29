# Base Image
FROM node:26-alpine AS base
WORKDIR /app

RUN npm install -g pnpm@12
COPY pnpm-lock.yaml pnpm-workspace.yaml ./

# Build Stage
FROM base AS build
RUN pnpm fetch

COPY . .
RUN pnpm install --offline && \
    pnpm build

# Dependencies Stage
FROM base AS dependencies
RUN pnpm fetch --prod

COPY package.json .
RUN pnpm install --offline --prod

# Deploy Stage
FROM node:26-alpine
WORKDIR /app

COPY package.json .
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/build ./build

EXPOSE 3000
ENV BODY_SIZE_LIMIT=Infinity
CMD ["node", "./build/index.js"]

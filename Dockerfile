# Build Stage
FROM node:26-alpine AS build
WORKDIR /app

RUN npm install -g pnpm@12
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

COPY . .
RUN pnpm install --offline && \
    pnpm build && \
    pnpm prune --prod

# Deploy Stage
FROM node:26-alpine
WORKDIR /app

COPY package.json .
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/build ./build

EXPOSE 3000
ENV BODY_SIZE_LIMIT=Infinity
CMD ["node", "./build/index.js"]

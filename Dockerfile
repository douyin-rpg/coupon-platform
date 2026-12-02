# ---------- 基础镜像 ----------
FROM node:22-bookworm-slim AS base
ARG NPM_REGISTRY=https://registry.npmmirror.com
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NEXT_TELEMETRY_DISABLED=1
ENV NPM_CONFIG_REGISTRY=$NPM_REGISTRY
RUN npm config set registry "$NPM_REGISTRY" \
  && npm install -g pnpm@9.0.0 \
  && pnpm --version
WORKDIR /app

# ---------- 安装依赖 ----------
FROM base AS deps
ARG NPM_REGISTRY=https://registry.npmmirror.com
ENV NPM_CONFIG_REGISTRY=$NPM_REGISTRY
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm config set registry "$NPM_REGISTRY" \
  && pnpm install --frozen-lockfile

# ---------- 构建 ----------
FROM deps AS builder
ARG NPM_REGISTRY=https://registry.npmmirror.com
ENV NPM_CONFIG_REGISTRY=$NPM_REGISTRY
COPY . .
RUN pnpm config set registry "$NPM_REGISTRY" \
  && pnpm build

# ---------- 运行 ----------
FROM base AS runner
ENV NODE_ENV=production
ENV COZE_PROJECT_ENV=PROD
ENV PORT=3000

RUN groupadd -r app && useradd -r -g app app
WORKDIR /app
RUN mkdir -p /app/.next/cache && chown -R app:app /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/.next ./.next
COPY --from=builder --chown=app:app /app/dist ./dist
COPY --from=builder --chown=app:app /app/public ./public
COPY --from=builder --chown=app:app /app/package.json ./package.json
COPY --from=builder --chown=app:app /app/next.config.ts ./next.config.ts

USER app
EXPOSE 3000

CMD ["node", "dist/server.js"]

# The shop and its backend in one package, so their versions always match. GitHub builds it for each
# version of main (.github/workflows/ci.yml), and the server runs it (deploy/veraah-deploy).
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY backend/package.json backend/package-lock.json backend/
RUN npm --prefix backend ci --omit=dev
COPY . .
# Built into the pages. They are public.
ARG PUBLIC_SITE_URL PUBLIC_API_URL PUBLIC_ALLOW_INDEXING=false
RUN npm run build && npm prune --omit=dev

FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY --from=build /app/src src
COPY --from=build /app/backend backend
ARG VERSION=unknown
# veraah-deploy cleans up old packages with this label, and no others.
LABEL in.veraah.shop=1 org.opencontainers.image.revision=$VERSION org.opencontainers.image.source=https://github.com/Ashmit-Aryan/Veraah
ENV NODE_ENV=production
USER 10001:10001
CMD ["node", "dist/server/entry.mjs"]

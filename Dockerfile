# syntax=docker/dockerfile:1

# ---- builder: full toolchain, compiles TypeScript to dist/ ----
# Pinned by digest for reproducibility; Dependabot bumps the digest.
FROM node:25-bookworm-slim@sha256:81db02c4b671288a03915da9534dbd54f96d0e7c24d80ccc54f5b36b2e684370 AS builder
WORKDIR /app

# Install dependencies against the lockfile first (better layer caching).
# --ignore-scripts blocks install-time lifecycle scripts as defense-in-depth;
# no dependency needs one (esbuild ships its binary as an optional dep).
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

# Build the server, then drop dev dependencies so only runtime deps are copied.
COPY tsconfig.json ./
COPY src ./src
RUN npm run build \
 && npm prune --omit=dev --ignore-scripts

# ---- runtime: distroless, non-root, no shell ----
# Pinned by digest for reproducibility; Dependabot bumps the digest.
FROM gcr.io/distroless/nodejs24-debian12:nonroot@sha256:14d42e2511532589a7c7e01a753667a74fcc96266e137e8125006b87b0c32d0a
WORKDIR /app

# Copy only what the server needs to run.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY package.json ./

# The distroless nodejs image's entrypoint is already `node`; pass the script.
# Configuration is supplied entirely via environment variables at `docker run`
# time (SEARCH_BASE_URL, SEARCH_API_KEY, SEARCH_MODEL, SEARCH_SYSTEM_PROMPT) —
# no secret is ever baked into an image layer.
CMD ["dist/index.js"]

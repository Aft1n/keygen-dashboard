# ── Build stage ────────────────────────────────────────────────────────────
# Note: the repo's bun.lock is newer than the Bun version in this image, so
# remove it and resolve from package.json with the image's Bun.
# This keeps deploys reproducible without committing a second lockfile.
FROM oven/bun:1.3.14 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN rm -f bun.lock && bun install --production

COPY . .
RUN bun run build

# ── Runtime stage ──────────────────────────────────────────────────────────
# Self-contained binary: no Bun on the host. Needs glibc (debian-slim).
FROM debian:bookworm-slim AS runtime
WORKDIR /app

COPY --from=build /app/dist/keygen-dashboard /app/keygen-dashboard

# Sessions/2FA secrets are written to data/ when env secrets are absent.
# Mount a volume here (Coolify persistent storage) or set SESSION_SECRET +
# ADMIN_2FA_SECRET explicitly (recommended).
RUN mkdir -p /app/data && chown -R nobody:nogroup /app
USER nobody

ENV NODE_ENV=production \
    PORT=3000
EXPOSE 3000

CMD ["/app/keygen-dashboard"]

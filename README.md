# Keygen Dashboard

A minimal, self-hosted admin dashboard for [Keygen.sh](https://keygen.sh) — manage products, policies, and licenses through a clean UI. Ships with a built-in **MCP server** so AI agents can drive the same account over the Model Context Protocol.

Built with [ElysiaJS 2.0](https://github.com/elysiajs/elysia/tree/kiana), Tailwind CSS, [Datastar](https://data-star.dev/), and the official [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk).

## Dashboard preview

![Keygen Dashboard overview](docs/dashboard-overview.png)

_Keygen Dashboard overview._

## Setup

1. Copy the env file and fill in your Keygen.sh credentials:

```bash
cp .env.example .env
```

2. Install dependencies:

```bash
bun install
```

3. Start the server:

```bash
bun run src/index.ts
```

The dashboard will be at `http://localhost:3000`.

## Environment Variables

| Variable | Description |
|---|---|
| `KEYGEN_BASE_URL` | Keygen API URL (default: `https://api.keygen.sh`) |
| `KEYGEN_ACCOUNT_ID` | Your Keygen account ID |
| `KEYGEN_ACCOUNT_EMAIL` | Admin email for authentication |
| `KEYGEN_ACCOUNT_PASSWORD` | Admin password for authentication |
| `KEYGEN_ACCOUNT_TOKEN` | Preferred: long-lived admin token (higher rate limits) |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Dashboard login (falls back to Keygen credentials) |
| `SESSION_SECRET` | Session signing secret (auto-generated into `data/session.secret` if unset) |
| `SESSION_TTL_HOURS` | Full-login session length (default 8h) |
| `ADMIN_2FA_ENABLED` / `ADMIN_2FA_SECRET` | TOTP two-factor auth for the dashboard |
| `RATE_LIMIT_TRUST_PROXY` | Use the first `X-Forwarded-For` address for rate-limit keys; enable only when a trusted proxy overwrites that header (default: `false`) |
| `KEYGEN_MAX_CONCURRENT` / `KEYGEN_MIN_SPACING_MS` | Outbound Keygen throttling (dashboard) |
| `KEYGEN_CACHE_TTL_MS` | GET cache TTL (default 8s) |
| `MCP_TOKENS` | Enable MCP: comma-separated `label:token` pairs |
| `MCP_MAX_CONCURRENT` / `MCP_MIN_SPACING_MS` | Outbound Keygen request concurrency/spacing for MCP calls; independent of inbound HTTP abuse limits |
| `PORT` | Server port (default: `3000`) |

## Features

- Browse products, policies, and licenses
- Create products and licensing policies
- Generate and delete license keys
- Copy IDs and license keys with one click
- Dark/light theme toggle
- Optional password + 2FA login
- Minimal memory footprint — no local database, talks directly to your Keygen.sh instance

## MCP Server (agents)

The app exposes a Model Context Protocol server at **`/mcp`** using the Streamable HTTP transport, so any MCP client (Claude Code, Cursor, custom agents) can manage the account with full admin tooling.

### Enable

Set `MCP_TOKENS` to one or more bearer tokens, each with an optional label used in audit logs:

```bash
MCP_TOKENS=prod-agent:change-me-1,readonly:change-me-2
```

Unset / empty disables the endpoint (returns 404).

### Connect

```bash
# Point your MCP client at:
URL:   http://localhost:3000/mcp
AUTH:  Authorization: Bearer change-me-1
```

Clients must send `Accept: application/json, text/event-stream` (the SDK does this automatically).

### Tools (74)

Everything the dashboard can do, exposed as typed tools:

- **Products** — `list_products`, `get_product`, `create_product`, `update_product`, `delete_product`
- **Policies** — `list_policies`, `get_policy`, `create_policy`, `update_policy`, `delete_policy`
- **Licenses** — `list_licenses`, `get_license`, `create_license`, `update_license`, `delete_license`, `suspend_license`, `reinstate_license`, `renew_license`, `validate_license`, usage (`reset` / `increment` / `decrement`), `generate_activation_token`, machines/entitlements/users attach & detach, `change_license_policy` / `_owner` / `_group`
- **Users** — `list_users`, `get_user`, `create_user`, `update_user`, `delete_user`, `ban_user`, `unban_user`
- **Entitlements** — `list_entitlements`, `get_entitlement`, `create_entitlement`, `update_entitlement`, `delete_entitlement`
- **Webhooks** — `list_webhooks`, `get_webhook`, `create_webhook`, `update_webhook`, `delete_webhook`, `test_webhook`
- **Environments** — `list_environments`, `get_environment`, `create_environment`, `delete_environment`
- **Releases** — `list_releases`, `get_release`, `create_release`, `publish_release`, `yank_release`, `delete_release`
- **Machines** — `list_machines`, `get_machine`, `activate_machine`, `deactivate_machine`
- **Groups** — `list_groups`, `get_group`, `create_group`, `delete_group`
- **Account** — `get_account`, `get_account_plan`, `list_tokens`, `create_admin_token`, `delete_token`, `list_event_logs`

### Safety

- **Auth**: every request requires a valid `MCP_TOKENS` bearer token (timing-safe compare). No token → 401.
- **Abuse limits**: login attempts are limited to 10 per 5 minutes per client, 2FA attempts to 5 per 5 minutes, and MCP requests to 60 per minute. Invalid MCP bearer credentials are limited to 10 per 5 minutes.
- **Deployment scope**: these limits are process-local and protect a single running instance. For multiple replicas, use a shared limiter (for example Redis) or enforce limits at the reverse proxy. Put a WAF/CDN or other edge protection in front of the service for volumetric DDoS attacks.
- **Proxy addresses**: the limiter uses Bun's direct peer address by default. Set `RATE_LIMIT_TRUST_PROXY=true` only when the service is behind a trusted proxy that overwrites `X-Forwarded-For`; enabling it without that guarantee lets clients spoof the address used for rate-limit keys.
- **Destructive-op guard**: irreversible tools (`delete_*`, `ban_user`, `yank_release`, `deactivate_machine`) require `"confirm": true` in the tool arguments — the server rejects the call with a validation error otherwise. This protects agents from acting on their own mistakes.
- **Rate isolation**: MCP calls use their own concurrency/spacing budget (`MCP_MAX_CONCURRENT`, `MCP_MIN_SPACING_MS`), so agent traffic can't starve the dashboard or blow the account's Keygen API quota.
- **Audit trail**: every tool call is logged to stdout as `[mcp:<token-label>] <tool> ok|FAILED in <ms>`, plus Keygen's own event logs are queryable via `list_event_logs`.

## Architecture

A thin UI proxy. All data lives in your Keygen.sh server. The admin dashboard authenticates via email/password (optionally 2FA), caches a bearer token for 24 hours, and proxies API calls to the Keygen.sh JSON:API. The MCP server is a second entry point into the same `src/keygen.ts` client layer — same throttling, caching, and token handling — wrapped as MCP tools with bearer-token auth of its own.

## Build & Deploy

Production builds use Bun's native bundler and standalone compiler. The Elysia AOT plugin is available as an opt-in experiment, but the current Elysia 2 beta AOT output has incorrect lifecycle behavior when bundled or compiled, so it is not used by the production Docker build.

```bash
# Bundle only (dist/index.js) — for running under `bun dist/index.js`
bun run build:bundle

# Experimental Elysia AOT bundle (not for production)
bun run build:aot

# Standalone Bun binary (dist/keygen-dashboard) — no Bun install needed on the host
bun run build

# Run the binary
./dist/keygen-dashboard
```

The binary is a self-contained executable (compiled Bun runtime + bundle). Deploy it to any Linux/macOS host, set the env vars, done. `dist/` is gitignored — build on deploy (CI) or ship the binary as an artifact.

### Coolify / Docker Compose

For production, build this repository with its `Dockerfile`. Do not mount a volume at `/app`: that hides the binary copied into the image. Mount only the persistent data directory:

```yaml
services:
  keygen-admin:
    build:
      context: .
      dockerfile: Dockerfile
    # keep the existing depends_on, environment, and expose settings
    # remove: image: oven/bun:1-alpine
    # remove: command: ...
    volumes:
      - keygen_admin_data:/app/data

volumes:
  keygen_admin_data: null
```

If the Compose file lives outside this repository, configure the dashboard as a separate Coolify Git application pointing at this repository and select `Dockerfile` as its build pack. A Compose `build: .` only works when the build context contains this repository's Dockerfile.

If the existing clone-on-start service must be kept temporarily, update the checkout on every container start instead of cloning only when `package.json` is missing:

```sh
if [ ! -d /app/.git ]; then
  find /app -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  git clone --depth=1 --branch main https://github.com/Aft1n/keygen-dashboard.git /app
else
  git -C /app fetch --depth=1 origin main
  git -C /app reset --hard origin/main
fi
```

This fallback keeps the source-volume approach current, but it still runs `bun run src/index.ts`; the Dockerfile path is the one that ships the AOT binary.

## License

MIT

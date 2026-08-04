import { Elysia } from "elysia";
import { pages } from "./routes/pages";
import { views } from "./routes/views";
import { features } from "./routes/features";
import { authRoutes } from "./routes/auth";
import { isAuthEnabled, verifyBasicHeader } from "./auth/credentials";
import {
  getSessionFromCookie,
  sessionCookieHeader,
  maybeRefreshSessionCookie,
  sessionTtlOkSeconds,
} from "./auth/session";
import { is2faEnabled } from "./auth/twofa";
import { handleMcpRequest } from "./mcp";

const port = Number(process.env.PORT) || 3000;

const configured = !!(
  process.env.KEYGEN_ACCOUNT_ID &&
  process.env.KEYGEN_ACCOUNT_EMAIL &&
  process.env.KEYGEN_ACCOUNT_PASSWORD
);

function isSecure(headers: Record<string, string | undefined>): boolean {
  return (headers["x-forwarded-proto"] || "") === "https";
}


function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/api/login" ||
    pathname === "/api/logout" ||
    pathname === "/v/2fa" ||
    pathname === "/api/2fa/verify"
  );
}


function isPendingAllowed(pathname: string): boolean {
  return (
    pathname === "/v/2fa" ||
    pathname === "/api/2fa/verify" ||
    pathname === "/api/logout" ||
    pathname === "/login"
  );
}

function wantsHtml(headers: Record<string, string | undefined>): boolean {
  const accept = headers["accept"] || "";
  return accept.includes("text/html") || !accept.includes("application/json");
}

export function buildApp() {
  return new Elysia()
    .get("/api/health", () => ({ status: "ok", uptime: process.uptime() }))
    .get("/api/version", async () => {
      const pkg = await Bun.file(import.meta.dir + "/../package.json").json();
      return { version: pkg.version ?? "0.0.0" };
    })
    .all("/mcp", ({ request, server }) => handleMcpRequest(request, server))
    .beforeHandle(({ request, headers, set }) => {
      const url = new URL(request.url);
      if (url.pathname === "/view" || url.pathname.startsWith("/view/")) {
        const next = url.pathname.replace(/^\/view/, "/v") + url.search;
        return new Response(null, { status: 302, headers: { Location: next || "/v/" } });
      }
      const pathname = url.pathname;
      const authOn = isAuthEnabled();
      const twoFaOn = is2faEnabled();
      const secure = isSecure(headers as Record<string, string | undefined>);

      if (!authOn) return;

      if (isPublicPath(pathname)) return;

      const session = getSessionFromCookie(headers.cookie);

      if (session === "ok") {
        const refresh = maybeRefreshSessionCookie(headers.cookie, secure);
        if (refresh) set.headers["Set-Cookie"] = refresh;
        return;
      }

      if (session === "pending" && twoFaOn) {
        if (isPendingAllowed(pathname)) return;
        return new Response(null, {
          status: 302,
          headers: { Location: "/v/2fa" },
        });
      }

      if (!headers.cookie?.includes("kg_session=") && verifyBasicHeader(headers.authorization)) {
        if (twoFaOn) {
          set.headers["Set-Cookie"] = sessionCookieHeader("pending", secure);
          if (isPendingAllowed(pathname)) return;
          return new Response(null, {
            status: 302,
            headers: { Location: "/v/2fa" },
          });
        }
        set.headers["Set-Cookie"] = sessionCookieHeader("ok", secure);
        return;
      }

      if (wantsHtml(headers as Record<string, string | undefined>) || headers["datastar-request"]) {
        return new Response(null, {
          status: 302,
          headers: { Location: "/login" },
        });
      }

      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    })
    .use(authRoutes)
    .use(pages)
    .use(views)
    .use(features);
}

const app = buildApp();

if (import.meta.main) {
  app.listen(port);

  if (!configured) {
    console.warn(
      "\x1b[33m[WARN] Missing env vars: KEYGEN_ACCOUNT_ID, KEYGEN_ACCOUNT_EMAIL, KEYGEN_ACCOUNT_PASSWORD\x1b[0m"
    );
    console.warn("       Copy .env.example to .env and fill in your Keygen.sh credentials.\n");
  }
  if (isAuthEnabled()) {
    const hours = (sessionTtlOkSeconds() / 3600).toFixed(1);
    console.log(`Auth: login page (session lasts ~${hours}h; set SESSION_TTL_HOURS to change)`);
    if (is2faEnabled()) {
      console.log("Auth: 2FA ON (password → /v/2fa once per session)");
    } else {
      console.log("Auth: 2FA OFF (set ADMIN_2FA_ENABLED=true + ADMIN_2FA_SECRET to enable)");
    }
  } else {
    console.warn(
      "\x1b[33m[WARN] No auth configured — dashboard is open. Set ADMIN_USERNAME + ADMIN_PASSWORD.\x1b[0m\n"
    );
  }
  if (process.env.MCP_TOKENS) {
    console.log(
      `MCP: enabled (${String(process.env.MCP_TOKENS).split(",").length} token(s)) — endpoint /mcp (Bearer auth)`
    );
  } else {
    console.warn("\x1b[33m[WARN] MCP disabled — set MCP_TOKENS to enable the /mcp agent endpoint.\x1b[0m");
  }
  console.log(`Keygen Dashboard running at http://localhost:${app.server?.port}`);
}

export { app };

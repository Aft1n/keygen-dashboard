
import { Elysia } from "elysia";
import { verifyPassword, isAuthEnabled, getAuthUser } from "../auth/credentials";
import {
  sessionCookieHeader,
  clearSessionCookie,
  getSessionFromCookie,
} from "../auth/session";
import {
  is2faEnabled,
  is2faEnabledByEnv,
  verify2fa,
  generate2faSecret,
  enroll2faSecret,
  disableLocal2fa,
  qrImageUrl,
} from "../auth/twofa";
import {
  checkRateLimit,
  clearRateLimit,
  getClientRateLimitKey,
  rateLimitResponse,
} from "../auth/rate-limit";
import { APP_FONT_LINK, APP_THEME } from "../ui/theme";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isSecure(headers: Record<string, string | undefined>): boolean {
  return (headers["x-forwarded-proto"] || "") === "https";
}

function loginPageHtml(error?: string): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark h-full">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sign in — Keygen Dashboard</title>
  ${APP_FONT_LINK}
  <script src="https://cdn.tailwindcss.com"></script>
  <script>tailwind.config={darkMode:'class'};if(localStorage.getItem('kg-theme')==='light')document.documentElement.classList.remove('dark');</script>
  <style>${APP_THEME}</style>
</head>
<body class="kg-auth bg-gray-50 dark:bg-gray-950 h-full text-gray-900 dark:text-gray-100 flex items-center justify-center p-5">
  <div class="kg-auth-wrap w-full max-w-sm">
    <div class="kg-auth-head text-center mb-8">
      <div class="kg-auth-brand">
      <div class="kg-brand-mark w-12 h-12 rounded-xl bg-gray-900 dark:bg-white flex items-center justify-center">
        <svg class="w-6 h-6 text-white dark:text-gray-900" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"/></svg>
      </div>
      <div>
        <h1 class="text-xl font-semibold">Keygen Dashboard</h1>
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">License operations, securely managed.</p>
      </div>
      </div>
    </div>
    <form method="POST" action="/api/login" class="kg-auth-panel bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-6 shadow-sm space-y-4">
      ${
        error
          ? `<div class="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2">${esc(error)}</div>`
          : ""
      }
      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5" for="username">Username</label>
        <input id="username" name="username" type="text" required autocomplete="username" autofocus
          class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none"
          value="${esc(getAuthUser() && process.env.ADMIN_USERNAME ? "" : "")}"
          placeholder="admin">
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5" for="password">Password</label>
        <input id="password" name="password" type="password" required autocomplete="current-password"
          class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none"
          placeholder="••••••••">
      </div>
      <button type="submit" class="w-full px-4 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">
        Sign in
      </button>
    </form>
    ${
      is2faEnabled()
        ? `<p class="text-xs text-center text-gray-500 mt-4">After password, you will enter a 2FA code from your authenticator app.</p>`
        : ""
    }
  </div>
</body>
</html>`;
}

function twoFaPageHtml(error?: string): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark h-full">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>2FA — Keygen Dashboard</title>
  ${APP_FONT_LINK}
  <script src="https://cdn.tailwindcss.com"></script>
  <script>tailwind.config={darkMode:'class'};if(localStorage.getItem('kg-theme')==='light')document.documentElement.classList.remove('dark');</script>
  <style>${APP_THEME}</style>
</head>
<body class="kg-auth bg-gray-50 dark:bg-gray-950 h-full text-gray-900 dark:text-gray-100 flex items-center justify-center p-5">
  <div class="kg-auth-wrap w-full max-w-sm">
    <div class="kg-auth-panel bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-6 sm:p-8 shadow-sm">
      <div class="w-12 h-12 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center mx-auto mb-4">
        <svg class="w-6 h-6 text-indigo-600 dark:text-indigo-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
      </div>
      <h1 class="text-lg font-semibold text-center mb-1">Two-factor authentication</h1>
      <p class="text-sm text-gray-500 text-center mb-6">Enter the 6-digit code from Google Authenticator</p>
      ${
        error
          ? `<div class="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2 mb-4">${esc(error)}</div>`
          : ""
      }
      <form method="POST" action="/api/2fa/verify" class="space-y-4">
        <input type="text" name="code" inputmode="numeric" pattern="[0-9 ]{6,8}" maxlength="8" required autofocus
          autocomplete="one-time-code"
          class="w-full text-center text-2xl tracking-[0.35em] font-mono px-3 py-3 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-indigo-500 outline-none"
          placeholder="000000">
        <button type="submit" class="w-full px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700">Verify</button>
      </form>
      <form method="POST" action="/api/logout" class="mt-4 text-center">
        <button type="submit" class="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 underline">Sign out</button>
      </form>
    </div>
  </div>
</body>
</html>`;
}

function wrap(inner: string): Response {
  return new Response(`<div id="content">${inner}</div>`, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

function successPage(title: string, subtitle: string, href: string, label: string): Response {
  return wrap(`
    <div class="flex items-center justify-center h-full p-8">
      <div class="max-w-sm w-full text-center">
        <h3 class="text-lg font-semibold mb-2">${esc(title)}</h3>
        <p class="text-sm text-gray-500 mb-6">${esc(subtitle)}</p>
        <a href="${esc(href)}" class="inline-block px-4 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">${esc(label)}</a>
      </div>
    </div>`);
}

export const authRoutes = new Elysia()
  .get("/login", ({ request, headers }) => {
    const session = getSessionFromCookie(headers.cookie);
    if (session === "ok" || (!isAuthEnabled() && !is2faEnabled())) {
      return new Response(null, { status: 302, headers: { Location: "/v/" } });
    }
    if (session === "pending" && is2faEnabled()) {
      return new Response(null, { status: 302, headers: { Location: "/v/2fa" } });
    }
    const url = new URL(request.url);
    const err = url.searchParams.get("error");
    return new Response(loginPageHtml(err || undefined), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  })

  .post("/api/login", async ({ request, headers, set, server }) => {
    const loginKey = `login:${getClientRateLimitKey(request, server)}`;
    const loginLimit = checkRateLimit(loginKey, 10, 5 * 60 * 1000);
    if (!loginLimit.allowed) return rateLimitResponse(loginLimit, "Too many login attempts");

    let username = "";
    let password = "";
    const ct = headers["content-type"] || "";
    if (ct.includes("application/json")) {
      const body = (await request.json()) as { username?: string; password?: string };
      username = body.username || "";
      password = body.password || "";
    } else {
      const form = await request.formData();
      username = String(form.get("username") || "");
      password = String(form.get("password") || "");
    }

    if (!verifyPassword(username, password)) {
      return new Response(null, {
        status: 302,
        headers: { Location: "/login?error=" + encodeURIComponent("Invalid username or password") },
      });
    }

    clearRateLimit(loginKey);
    const secure = isSecure(headers as Record<string, string | undefined>);
    if (is2faEnabled()) {
      set.headers["Set-Cookie"] = sessionCookieHeader("pending", secure);
      return new Response(null, { status: 302, headers: { Location: "/v/2fa" } });
    }

    set.headers["Set-Cookie"] = sessionCookieHeader("ok", secure);
    return new Response(null, { status: 302, headers: { Location: "/v/" } });
  })

  .get("/v/2fa", ({ headers, request }) => {
    if (!is2faEnabled()) {
      return new Response(null, { status: 302, headers: { Location: "/v/" } });
    }
    const session = getSessionFromCookie(headers.cookie);
    if (session === "ok") {
      return new Response(null, { status: 302, headers: { Location: "/v/" } });
    }
    if (session !== "pending") {
      return new Response(null, { status: 302, headers: { Location: "/login" } });
    }
    const url = new URL(request.url);
    const err = url.searchParams.get("error");
    if (!headers["datastar-request"]) {
      return new Response(twoFaPageHtml(err || undefined), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    return wrap(`
      <div class="flex items-center justify-center min-h-full p-8">
        <div class="max-w-sm w-full text-center">
          <h2 class="text-lg font-semibold mb-2">Two-factor authentication</h2>
          <p class="text-sm text-gray-500 mb-4">Enter your authenticator code</p>
          ${err ? `<p class="text-sm text-red-500 mb-3">${esc(err)}</p>` : ""}
          <form method="POST" action="/api/2fa/verify" class="space-y-3">
            <input name="code" required maxlength="8" class="w-full text-center text-xl font-mono tracking-widest px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700" placeholder="000000">
            <button type="submit" class="w-full py-2 bg-indigo-600 text-white rounded-lg text-sm">Verify</button>
          </form>
        </div>
      </div>`);
  })

  .post("/api/2fa/verify", async ({ request, headers, set, server }) => {
    if (!is2faEnabled()) {
      return new Response(null, { status: 302, headers: { Location: "/v/" } });
    }
    const session = getSessionFromCookie(headers.cookie);
    if (session !== "pending" && session !== "ok") {
      return new Response(null, { status: 302, headers: { Location: "/login" } });
    }

    const twoFaKey = `2fa:${getClientRateLimitKey(request, server)}`;
    const twoFaLimit = checkRateLimit(twoFaKey, 5, 5 * 60 * 1000);
    if (!twoFaLimit.allowed) {
      return rateLimitResponse(twoFaLimit, "Too many 2FA attempts");
    }

    let code = "";
    const ct = headers["content-type"] || "";
    if (ct.includes("application/json")) {
      const body = (await request.json()) as { code?: string };
      code = body.code || "";
    } else {
      const form = await request.formData();
      code = String(form.get("code") || "");
    }

    if (!verify2fa(code)) {
      return new Response(null, {
        status: 302,
        headers: { Location: "/v/2fa?error=" + encodeURIComponent("Invalid code. Try again.") },
      });
    }
    clearRateLimit(twoFaKey);
    const secure = isSecure(headers as Record<string, string | undefined>);
    set.headers["Set-Cookie"] = sessionCookieHeader("ok", secure);
    return new Response(null, { status: 302, headers: { Location: "/v/" } });
  })

  .post("/api/logout", ({ set }) => {
    set.headers["Set-Cookie"] = clearSessionCookie();
    return new Response(null, { status: 302, headers: { Location: "/login" } });
  })

  .get("/api/logout", ({ set }) => {
    set.headers["Set-Cookie"] = clearSessionCookie();
    return new Response(null, { status: 302, headers: { Location: "/login" } });
  })

  .post("/api/2fa/enroll-start", ({ headers }) => {
    if (getSessionFromCookie(headers.cookie) !== "ok") {
      return new Response(null, { status: 302, headers: { Location: "/login" } });
    }
    if (!is2faEnabledByEnv()) {
      return wrap(`<div class="p-8 text-center text-sm text-red-500">2FA is off. Set ADMIN_2FA_ENABLED=true in the environment.</div>`);
    }
    if (process.env.ADMIN_2FA_SECRET) {
      return wrap(`<div class="p-8 text-center text-sm">Secret is set via ADMIN_2FA_SECRET. Toggle 2FA with ADMIN_2FA_ENABLED=true|false.</div>`);
    }
    const { secret, uri } = generate2faSecret();
    return wrap(`
      <div class="min-h-full"><div class="max-w-md mx-auto px-4 py-10">
        <h2 class="text-lg font-semibold mb-2">Set up 2FA</h2>
        <p class="text-sm text-gray-500 mb-4">Scan with Google Authenticator (or any authenticator app), then enter a code to confirm.</p>
        <div class="bg-white p-4 rounded-xl border mb-4 flex justify-center">
          <img src="${esc(qrImageUrl(uri))}" width="200" height="200" alt="QR" class="rounded"/>
        </div>
        <p class="text-xs text-gray-500 mb-1">Manual key:</p>
        <code class="block text-xs font-mono break-all bg-gray-100 dark:bg-gray-800 px-2 py-1.5 rounded mb-6">${esc(secret)}</code>
        <form method="POST" action="/api/2fa/enroll-confirm" class="space-y-4">
          <input type="hidden" name="secret" value="${esc(secret)}">
          <input name="code" required maxlength="8" placeholder="000000"
            class="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 text-center font-mono tracking-widest">
          <button type="submit" class="px-5 py-2.5 bg-indigo-600 text-white text-sm rounded-lg">Confirm & enable 2FA</button>
          <a href="/v/settings" class="ml-2 text-sm text-gray-500">Cancel</a>
        </form>
      </div></div>`);
  })

  .post("/api/2fa/enroll-confirm", async ({ request, headers, set }) => {
    if (getSessionFromCookie(headers.cookie) !== "ok") {
      return new Response(null, { status: 302, headers: { Location: "/login" } });
    }
    const form = await request.formData();
    const secret = String(form.get("secret") || "");
    const code = String(form.get("code") || "");
    if (!verify2fa(code, secret)) {
      return wrap(`<div class="p-8 text-center"><p class="text-red-500 text-sm mb-4">Invalid code. Setup cancelled.</p>
        <a href="/v/settings" class="text-blue-600 underline text-sm">Back to settings</a></div>`);
    }
    enroll2faSecret(secret);
    const secure = isSecure(headers as Record<string, string | undefined>);
    set.headers["Set-Cookie"] = sessionCookieHeader("ok", secure);
    return successPage("2FA enabled", "2FA will be required after password on next login.", "/v/settings", "Settings");
  })

  .post("/api/2fa/disable", async ({ request, headers }) => {
    if (getSessionFromCookie(headers.cookie) !== "ok") {
      return new Response(null, { status: 302, headers: { Location: "/login" } });
    }
    if (process.env.ADMIN_2FA_SECRET) {
      return wrap(`<div class="p-8 text-center text-sm">Secret is in ADMIN_2FA_SECRET. To turn 2FA off, set ADMIN_2FA_ENABLED=false (you can keep the secret).</div>`);
    }
    const form = await request.formData();
    const code = String(form.get("code") || "");
    if (!verify2fa(code)) {
      return wrap(`<div class="p-8 text-center"><p class="text-red-500 text-sm">Invalid code.</p>
        <a href="/v/settings" class="text-blue-600 underline text-sm">Back</a></div>`);
    }
    disableLocal2fa();
    return successPage("2FA disabled", "Password-only sign-in is restored.", "/v/settings", "Settings");
  });


import { Elysia, t } from "elysia";
import { shell } from "./pages";
import type { KgResource } from "../keygen";
import {
  getMachines, getMachine, activateMachine, deactivateMachine, pingMachine, resetMachineHeartbeat,
  getGroups, getGroup, createGroup, updateGroup, deleteGroup, getGroupUsers, getGroupLicenses,
  addGroupUser, removeGroupUser, addGroupLicense, removeGroupLicense,
  getLicenses, generateActivationToken, attachLicenseUsers, detachLicenseUsers,
  attachLicenseEntitlements, detachLicenseEntitlements,
  changeLicensePolicy, changeLicenseOwner, changeLicenseGroup,
  resetLicenseUsage,
  getProducts, getPolicies,
  getUsers, banUser, unbanUser,
  updateEntitlement, getEntitlement,
  attachPolicyEntitlements, detachPolicyEntitlements,
  getWebhook, updateWebhook, testWebhook, WEBHOOK_EVENTS,
  getWebhookEvents, getWebhookEvent, retryWebhookEvent,
  getRequestLogs, getEventLogs,
  parseResource,
  readString, readNumber, readBool, readStringArray, readRelId, readNested,
} from "../keygen";

const configured = !!(process.env.KEYGEN_ACCOUNT_ID && process.env.KEYGEN_ACCOUNT_EMAIL && process.env.KEYGEN_ACCOUNT_PASSWORD);

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function wrap(inner: string, _url?: string): Response {
  return new Response(`<div id="content">${inner}</div>`, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
function err(msg: string): Response {
  return wrap(`
    <div class="flex items-center justify-center h-full p-4 sm:p-8">
      <div class="max-w-md w-full text-center">
        <div class="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6 sm:p-8">
          <p class="text-red-700 dark:text-red-400 text-sm">${esc(msg)}</p>
          <button data-on:click="history.back()" class="mt-4 text-sm text-red-600 dark:text-red-400 underline">Go back</button>
        </div>
      </div>
    </div>`);
}
function success(title: string, subtitle: string, backUrl: string, label = "Continue"): Response {
  return wrap(`
    <div class="flex items-center justify-center h-full p-4 sm:p-8">
      <div class="max-w-sm w-full text-center">
        <svg class="w-14 h-14 text-emerald-500 mx-auto mb-4" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        <h3 class="text-lg font-semibold mb-2">${esc(title)}</h3>
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-6">${esc(subtitle)}</p>
        <button data-on:click="@get('${backUrl}')" class="px-4 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">${esc(label)}</button>
      </div>
    </div>`);
}
function statusBadge(status: string): string {
  const s = (status || "").toUpperCase();
  const m: Record<string, string> = {
    ACTIVE: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400",
    ALIVE: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400",
    DEAD: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
    "NOT-STARTED": "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
    "NOT_STARTED": "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
    INACTIVE: "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
    EXPIRING: "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400",
    EXPIRED: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
    SUSPENDED: "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400",
    BANNED: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
  };
  return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${m[s] || m.INACTIVE}">${esc(s)}</span>`;
}
function fmtDt(iso: string | null): string {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); }
  catch { return iso; }
}
function fmt(iso: string | null): string {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
  catch { return iso; }
}
function copyBtn(text: string, title = "Copy"): string {
  return `<button data-on:click="navigator.clipboard.writeText('${esc(text)}');window.showToast&&showToast('Copied')" class="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded" title="${title}"><svg class="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg></button>`;
}
function btn(href: string, text: string): string {
  return `<button data-on:click="@get('${href}')" class="px-3.5 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100">${esc(text)}</button>`;
}
function ghostBtn(href: string, text: string): string {
  return `<button type="button" data-on:click="@get('${href}')" class="px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-700 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800">${esc(text)}</button>`;
}
function input(label: string, name: string, opts: { type?: string; placeholder?: string; required?: boolean; value?: string; rows?: number; hint?: string } = {}): string {
  const { type = "text", placeholder = "", required = false, value = "", rows, hint } = opts;
  const cls = "w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none";
  const field = rows
    ? `<textarea name="${name}" rows="${rows}" ${required ? "required" : ""} class="${cls}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
    : `<input type="${type}" name="${name}" ${required ? "required" : ""} value="${esc(value)}" class="${cls}" placeholder="${esc(placeholder)}">`;
  return `<div><label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">${esc(label)}${required ? ' <span class="text-red-500">*</span>' : ""}</label>${field}${hint ? `<p class="text-xs text-gray-500 mt-1">${esc(hint)}</p>` : ""}</div>`;
}
function formPage(back: string, title: string, subtitle: string, body: string): string {
  return `<div class="min-h-full"><div class="max-w-lg mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
    <button data-on:click="@get('${back}')" class="flex items-center gap-1 text-sm text-gray-400 hover:text-gray-600 mb-6">← Back</button>
    <h2 class="text-lg sm:text-xl font-semibold mb-2">${esc(title)}</h2>
    ${subtitle ? `<p class="text-sm text-gray-500 mb-6">${esc(subtitle)}</p>` : '<div class="mb-6"></div>'}
    ${body}
  </div></div>`;
}
function pageShell(title: string, subtitle: string, actions: string, back: string, body: string): string {
  return `<div class="min-h-full"><div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
    <button data-on:click="@get('${back}')" class="flex items-center gap-1 text-sm text-gray-400 hover:text-gray-600 mb-6">← Back</button>
    <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-8">
      <div><h2 class="text-lg sm:text-xl font-semibold">${esc(title)}</h2>
      ${subtitle ? `<p class="text-sm text-gray-500 mt-1">${esc(subtitle)}</p>` : ""}</div>
      ${actions ? `<div class="flex flex-wrap gap-2">${actions}</div>` : ""}
    </div>${body}
  </div></div>`;
}
function row(label: string, value: string): string {
  return `<div class="flex justify-between items-start gap-4 py-2.5 border-b border-gray-100 dark:border-gray-800 last:border-0"><span class="text-sm text-gray-500 flex-shrink-0">${label}</span><span class="text-sm font-medium text-right break-all">${value}</span></div>`;
}
function sectionHeading(text: string): string {
  return `<h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">${esc(text)}</h3>`;
}
function statCard(label: string, count: number, _color: string, href: string, subtitle = ""): string {
  return `<a href="${href}" data-on:click="@get('${href}')" class="kg-metric bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 transition-colors">
    <div class="kg-metric-dot" aria-hidden="true"></div>
    <p class="text-xs text-gray-500 mb-2">${esc(label)}</p>
    <p class="text-2xl font-semibold tabular-nums">${count}</p>
    ${subtitle ? `<p class="text-xs text-gray-400 mt-1">${esc(subtitle)}</p>` : ""}
  </a>`;
}
function deleteConfirm(entityType: string, entityId: string, entityLabel: string, deleteUrl: string): string {
  return `<div class="bg-white dark:bg-gray-900 rounded-xl border border-red-200 dark:border-red-900/50 p-5 sm:p-6 mt-10">
    <h3 class="text-sm font-semibold text-red-600 mb-2">Delete ${esc(entityType)}</h3>
    <p class="text-sm text-gray-600 dark:text-gray-400 mb-3">Paste ID to confirm: <code class="text-xs font-mono">${esc(entityId)}</code> ${copyBtn(entityId)}</p>
    <input type="text" oninput="this.parentElement.querySelector('[data-confirm-btn]').disabled = this.value !== '${entityId}'"
      class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm font-mono mb-3" placeholder="Paste ID">
    <button data-confirm-btn data-on:click="@delete('${deleteUrl}')" disabled
      class="px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg disabled:opacity-40">Delete ${esc(entityLabel)}</button>
  </div>`;
}

function heartbeatBadge(status: string): string {
  const s = (status || "not-started").toLowerCase().replace("_", "-");
  if (s === "alive") return statusBadge("ALIVE");
  if (s === "dead") return statusBadge("DEAD");
  return statusBadge("NOT-STARTED");
}


function eeUnavailable(e: any, title: string, detail: string): Response {
  const msg: string = e?.message || String(e);
  const isNotFound =
    msg.toLowerCase().includes("not found") ||
    msg.toLowerCase().includes("endpoint was not found") ||
    msg.includes("NOT_FOUND");
  if (!isNotFound) return err(msg);
  return wrap(`
    <div class="flex items-center justify-center h-full p-4 sm:p-8">
      <div class="max-w-md w-full text-center">
        <div class="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-6 sm:p-8">
          <svg class="w-10 h-10 text-amber-400 mx-auto mb-3" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"/></svg>
          <h3 class="text-lg font-semibold mb-2">${esc(title)}</h3>
          <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">${esc(detail)}</p>
          <p class="text-xs text-gray-400 mb-4">Your Keygen instance is running the Community Edition (CE). This feature requires Keygen Enterprise (EE).</p>
          <button data-on:click="history.back()" class="mt-2 text-sm text-amber-600 dark:text-amber-400 underline hover:no-underline">Go back</button>
        </div>
      </div>
    </div>`);
}

export const features = new Elysia()
  .beforeHandle(async ({ request, headers }) => {
    const url = new URL(request.url);
    if (
      url.pathname.startsWith("/v/") &&
      !headers["datastar-request"] &&
      (url.pathname.startsWith("/v/machines") ||
        url.pathname.startsWith("/v/groups") ||
        url.pathname.startsWith("/v/policies") ||
        url.pathname.startsWith("/v/accounts") ||
        url.pathname.startsWith("/v/webhook") ||
        url.pathname.startsWith("/v/webhook-events") ||
        url.pathname.startsWith("/v/request-logs") ||
        url.pathname.startsWith("/v/event-logs") ||
        url.pathname.startsWith("/v/edit-webhook") ||
        url.pathname.startsWith("/v/edit-entitlement") ||
        url.pathname.startsWith("/v/activate-machine") ||
        url.pathname.startsWith("/v/create-group") ||
        url.pathname.startsWith("/v/edit-group") ||
        url.pathname.startsWith("/v/environments") ||
        url.pathname.startsWith("/v/create-environment") ||
        url.pathname.startsWith("/v/edit-environment") ||
        url.pathname.startsWith("/v/artifact") ||
        url.pathname.startsWith("/v/create-artifact") ||
        url.pathname.startsWith("/v/package") ||
        url.pathname.startsWith("/v/edit-package") ||
        url.pathname.startsWith("/v/edit-release") ||
        url.pathname.startsWith("/v/upgrade-release") ||
        url.pathname.startsWith("/v/create-package") ||
        url.pathname.startsWith("/v/create-environment"))
    ) {
      const products = await getProducts().catch(() => [] as KgResource[]);
      return new Response(shell(url.pathname + url.search, products), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
  })

  .get("/v/machines", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const q = typeof query.q === "string" ? query.q : "";
      const status = typeof query.status === "string" ? query.status : "";
      const productId = typeof query.product === "string" ? query.product : "";
      const machines = await getMachines({ limit: 100, productId: productId || undefined });
      let filtered = machines;
      if (q) {
        const ql = q.toLowerCase();
        filtered = filtered.filter((m) =>
          readString(m, "fingerprint").toLowerCase().includes(ql) ||
          readString(m, "name").toLowerCase().includes(ql) ||
          readString(m, "hostname").toLowerCase().includes(ql) ||
          readString(m, "ip").toLowerCase().includes(ql)
        );
      }
      if (status) {
        filtered = filtered.filter((m) => {
          const hb = (readString(m, "heartbeatStatus") || "not-started").toLowerCase();
          if (status === "alive") return hb === "alive";
          if (status === "dead") return hb === "dead";
          if (status === "not-started") return hb === "not-started" || hb === "not_started" || !hb;
          return true;
        });
      }
      const alive = machines.filter((m) => readString(m, "heartbeatStatus") === "ALIVE" || readString(m, "heartbeatStatus") === "alive").length;
      const dead = machines.filter((m) => {
        const s = readString(m, "heartbeatStatus").toLowerCase();
        return s === "dead";
      }).length;
      const notStarted = machines.length - alive - dead;

      return wrap(`
        <div class="min-h-full"><div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6">
            <div>
              <h2 class="text-lg sm:text-xl font-semibold">Machines</h2>
              <p class="text-sm text-gray-500 mt-1">Device activations and heartbeat status</p>
            </div>
            ${btn("/v/activate-machine", "+ Activate Machine")}
          </div>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            ${statCard("Total", machines.length, "bg-blue-500", "/v/machines")}
            ${statCard("Alive", alive, "bg-emerald-500", "/v/machines?status=alive")}
            ${statCard("Dead", dead, "bg-red-500", "/v/machines?status=dead")}
            ${statCard("Not started", notStarted, "bg-gray-400", "/v/machines?status=not-started")}
          </div>
          <div class="flex flex-wrap gap-3 mb-6">
            <input name="q" value="${esc(q)}" placeholder="Search fingerprint, name, IP…"
              data-on:keydown.enter="@get('/v/machines?q='+encodeURIComponent(event.target.value)+'&status=${esc(status)}')"
              class="flex-1 min-w-[180px] px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
            <select data-on:change="@get('/v/machines?status='+encodeURIComponent(event.target.value)+'&q=${esc(q)}')"
              class="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <option value="" ${!status ? "selected" : ""}>All status</option>
              <option value="alive" ${status === "alive" ? "selected" : ""}>Alive</option>
              <option value="dead" ${status === "dead" ? "selected" : ""}>Dead</option>
              <option value="not-started" ${status === "not-started" ? "selected" : ""}>Not started</option>
            </select>
          </div>
          ${filtered.length === 0
            ? `<div class="text-center py-16 text-gray-400 text-sm">No machines found.</div>`
            : `<div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-x-auto">
              <table class="w-full text-sm">
                <thead><tr class="text-left text-xs text-gray-500 border-b border-gray-200 dark:border-gray-800">
                  <th class="px-4 py-3">Fingerprint</th><th class="px-4 py-3">Name</th><th class="px-4 py-3">Status</th>
                  <th class="px-4 py-3">IP</th><th class="px-4 py-3">Hostname</th><th class="px-4 py-3">Last heartbeat</th><th class="px-4 py-3"></th>
                </tr></thead>
                <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                  ${filtered.map((m) => {
                    const fp = readString(m, "fingerprint");
                    const name = readString(m, "name");
                    const hb = readString(m, "heartbeatStatus") || "not-started";
                    const ip = readString(m, "ip");
                    const host = readString(m, "hostname");
                    const last = readString(m, "lastHeartbeat");
                    return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <td class="px-4 py-3 font-mono text-xs"><span class="inline-flex items-center gap-1">${esc(fp.slice(0, 16))}… ${copyBtn(fp)}</span></td>
                      <td class="px-4 py-3">${esc(name || "—")}</td>
                      <td class="px-4 py-3">${heartbeatBadge(hb)}</td>
                      <td class="px-4 py-3 text-xs">${esc(ip || "—")}</td>
                      <td class="px-4 py-3 text-xs">${esc(host || "—")}</td>
                      <td class="px-4 py-3 text-xs text-gray-500">${last ? fmtDt(last) : "Never"}</td>
                      <td class="px-4 py-3 text-right"><a href="/v/machines/${m.id}" class="text-blue-600 dark:text-blue-400 hover:underline text-xs">View</a></td>
                    </tr>`;
                  }).join("")}
                </tbody>
              </table>
            </div>`}
        </div></div>`, "/v/machines");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/machines/:id", async ({ params: { id } }) => {
    try {
      const m = await getMachine(id);
      if (!m) return err("Machine not found.");
      const fp = readString(m, "fingerprint");
      const name = readString(m, "name");
      const hb = readString(m, "heartbeatStatus") || "not-started";
      const licenseId = readRelId(m, "license");
      const actions = `
        <button data-on:click="@post('/api/machines/${id}/ping')" class="px-3 py-1.5 text-xs font-medium bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 rounded-md">Ping</button>
        <button data-on:click="@post('/api/machines/${id}/reset')" class="px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 rounded-md">Reset heartbeat</button>`;
      return wrap(pageShell(name || "Machine", fp.slice(0, 24) + "…", actions, "/v/machines", `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          ${row("Fingerprint", `<code class="text-xs font-mono">${esc(fp)}</code> ${copyBtn(fp)}`)}
          ${row("Status", heartbeatBadge(hb))}
          ${row("Platform", esc(readString(m, "platform") || "—"))}
          ${row("Hostname", esc(readString(m, "hostname") || "—"))}
          ${row("IP", esc(readString(m, "ip") || "—"))}
          ${row("Cores", String(readNumber(m, "cores") ?? "—"))}
          ${row("Last heartbeat", fmtDt(readString(m, "lastHeartbeat")))}
          ${row("Created", fmtDt(readString(m, "created")))}
          ${row("License", licenseId ? `<a href="/v/license/${licenseId}" class="text-blue-600 hover:underline">${esc(licenseId.slice(0, 8))}…</a>` : "—")}
          ${row("ID", `<code class="text-xs font-mono">${esc(id)}</code> ${copyBtn(id)}`)}
        </div>
        ${deleteConfirm("machine", id, name || fp.slice(0, 12), `/api/machines/${id}`)}
      `), `/v/machines/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/activate-machine", async () => {
    try {
      const licenses = await getLicenses({ limit: 100 });
      return wrap(formPage("/v/machines", "Activate Machine", "Register a device fingerprint against a license.", `
        <form data-on:submit="@post('/api/machines')" class="space-y-5">
          <div>
            <label class="block text-sm font-medium mb-1.5">License <span class="text-red-500">*</span></label>
            <select name="licenseId" required class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <option value="">Select license…</option>
              ${licenses.map((l) => `<option value="${l.id}">${esc(readString(l, "key") || l.id)} ${readString(l, "name") ? "(" + esc(readString(l, "name")) + ")" : ""}</option>`).join("")}
            </select>
          </div>
          ${input("Fingerprint", "fingerprint", { required: true, placeholder: "unique-device-id" })}
          ${input("Name", "name", { placeholder: "Optional machine name" })}
          ${input("Platform", "platform", { placeholder: "darwin, linux, windows…" })}
          ${input("Hostname", "hostname", { placeholder: "host.local" })}
          ${input("Cores", "cores", { type: "number", placeholder: "8" })}
          <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">Activate</button>
        </form>`), "/v/activate-machine");
    } catch (e: any) { return err(e.message); }
  })

  .post("/api/machines", {
    body: t.Object({
      licenseId: t.String(), fingerprint: t.String(), name: t.Optional(t.String()),
      platform: t.Optional(t.String()), hostname: t.Optional(t.String()), cores: t.Optional(t.String()),
    }),
  }, async ({ body }) => {
    try {
      await activateMachine({
        licenseId: body.licenseId,
        fingerprint: body.fingerprint,
        name: body.name,
        platform: body.platform,
        hostname: body.hostname,
        cores: body.cores ? parseInt(body.cores, 10) : undefined,
      });
    } catch (e: any) { return err(e.message); }
    return success("Machine Activated", "Device is now registered.", "/v/machines", "View Machines");
  })

  .post("/api/machines/:id/ping", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await pingMachine(id); } catch (e: any) { return err(e.message); }
    return success("Pinged", "Heartbeat ping sent.", `/v/machines/${id}`, "View Machine");
  })
  .post("/api/machines/:id/reset", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await resetMachineHeartbeat(id); } catch (e: any) { return err(e.message); }
    return success("Reset", "Heartbeat reset.", `/v/machines/${id}`, "View Machine");
  })
  .delete("/api/machines/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deactivateMachine(id); } catch (e: any) { return err(e.message); }
    return success("Deactivated", "Machine removed.", "/v/machines", "View Machines");
  })

  .get("/v/groups", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const groups = await getGroups();
      return wrap(`
        <div class="min-h-full"><div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <div class="flex flex-col sm:flex-row sm:justify-between gap-3 mb-6">
            <div><h2 class="text-lg sm:text-xl font-semibold">Groups</h2>
            <p class="text-sm text-gray-500 mt-1">Organize users and licenses with resource limits</p></div>
            ${btn("/v/create-group", "+ New Group")}
          </div>
          ${groups.length === 0
            ? `<div class="text-center py-16 text-gray-400 text-sm">No groups yet.</div>`
            : `<div class="space-y-2.5">${groups.map((g) => {
                const name = readString(g, "name");
                const maxL = readNumber(g, "maxLicenses");
                const maxM = readNumber(g, "maxMachines");
                const maxU = readNumber(g, "maxUsers");
                return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 py-3.5 hover:border-gray-300 cursor-pointer" data-on:click="@get('/v/groups/${g.id}')">
                  <div class="flex items-center gap-3">
                    <div class="w-9 h-9 rounded-lg bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center flex-shrink-0">
                      <svg class="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z"/></svg>
                    </div>
                    <div class="min-w-0 flex-1">
                      <h4 class="font-medium text-sm truncate">${esc(name)}</h4>
                      <p class="text-xs text-gray-500 mt-0.5">
                        Max L: ${maxL ?? "∞"} · M: ${maxM ?? "∞"} · U: ${maxU ?? "∞"}
                      </p>
                    </div>
                    <code class="text-xs font-mono text-gray-400 hidden sm:inline">${g.id.slice(0, 8)}…</code>
                  </div>
                </div>`;
              }).join("")}</div>`}
        </div></div>`, "/v/groups");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/groups/:id", async ({ params: { id } }) => {
    try {
      const [group, users, licenses] = await Promise.all([
        getGroup(id), getGroupUsers(id), getGroupLicenses(id),
      ]);
      if (!group) return err("Group not found.");
      const name = readString(group, "name");
      const allUsers = await getUsers({ limit: 100 });
      const allLicenses = await getLicenses({ limit: 100 });
      const memberUserIds = new Set(users.map((u) => u.id));
      const memberLicIds = new Set(licenses.map((l) => l.id));
      return wrap(pageShell(name, "Group", `${ghostBtn(`/v/edit-group/${id}`, "Edit")}`, "/v/groups", `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 mb-8">
          ${row("Max licenses", String(readNumber(group, "maxLicenses") ?? "Unlimited"))}
          ${row("Max machines", String(readNumber(group, "maxMachines") ?? "Unlimited"))}
          ${row("Max users", String(readNumber(group, "maxUsers") ?? "Unlimited"))}
          ${row("ID", `<code class="text-xs font-mono">${esc(id)}</code> ${copyBtn(id)}`)}
        </div>
        ${sectionHeading("Users")}
        <div class="space-y-2 mb-6">
          ${users.length ? users.map((u) => `<div class="flex items-center justify-between bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg px-3 py-2">
            <a href="/v/users/${u.id}" class="text-sm hover:underline">${esc(readString(u, "email") || u.id)}</a>
            <button data-on:click="@delete('/api/groups/${id}/users/${u.id}')" class="text-xs text-red-500 hover:underline">Remove</button>
          </div>`).join("") : `<p class="text-sm text-gray-400">No users in group.</p>`}
        </div>
        <form data-on:submit="@post('/api/groups/${id}/users')" class="flex gap-2 mb-10">
          <select name="userId" required class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
            <option value="">Add user…</option>
            ${allUsers.filter((u) => !memberUserIds.has(u.id)).map((u) =>
              `<option value="${u.id}">${esc(readString(u, "email") || u.id)}</option>`).join("")}
          </select>
          <button type="submit" class="px-3 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm rounded-lg">Add</button>
        </form>
        ${sectionHeading("Licenses")}
        <div class="space-y-2 mb-6">
          ${licenses.length ? licenses.map((l) => `<div class="flex items-center justify-between bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg px-3 py-2">
            <a href="/v/license/${l.id}" class="text-sm font-mono hover:underline">${esc((readString(l, "key") || l.id).slice(0, 20))}…</a>
            <button data-on:click="@delete('/api/groups/${id}/licenses/${l.id}')" class="text-xs text-red-500 hover:underline">Remove</button>
          </div>`).join("") : `<p class="text-sm text-gray-400">No licenses in group.</p>`}
        </div>
        <form data-on:submit="@post('/api/groups/${id}/licenses')" class="flex gap-2 mb-10">
          <select name="licenseId" required class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
            <option value="">Add license…</option>
            ${allLicenses.filter((l) => !memberLicIds.has(l.id)).map((l) =>
              `<option value="${l.id}">${esc(readString(l, "key") || l.id)}</option>`).join("")}
          </select>
          <button type="submit" class="px-3 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm rounded-lg">Add</button>
        </form>
        ${deleteConfirm("group", id, name, `/api/groups/${id}`)}
      `), `/v/groups/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-group", () => {
    return wrap(formPage("/v/groups", "New Group", "Create an organizational group with optional limits.", `
      <form data-on:submit="@post('/api/groups')" class="space-y-5">
        ${input("Name", "name", { required: true, placeholder: "Enterprise Customers" })}
        ${input("Max licenses", "maxLicenses", { type: "number", placeholder: "Unlimited" })}
        ${input("Max machines", "maxMachines", { type: "number", placeholder: "Unlimited" })}
        ${input("Max users", "maxUsers", { type: "number", placeholder: "Unlimited" })}
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">Create Group</button>
      </form>`), "/v/create-group");
  })

  .get("/v/edit-group/:id", async ({ params: { id } }) => {
    try {
      const g = await getGroup(id);
      if (!g) return err("Group not found.");
      return wrap(formPage(`/v/groups/${id}`, "Edit Group", "", `
        <form data-on:submit="@patch('/api/groups/${id}')" class="space-y-5">
          ${input("Name", "name", { required: true, value: readString(g, "name") })}
          ${input("Max licenses", "maxLicenses", { type: "number", value: readNumber(g, "maxLicenses") != null ? String(readNumber(g, "maxLicenses")) : "" })}
          ${input("Max machines", "maxMachines", { type: "number", value: readNumber(g, "maxMachines") != null ? String(readNumber(g, "maxMachines")) : "" })}
          ${input("Max users", "maxUsers", { type: "number", value: readNumber(g, "maxUsers") != null ? String(readNumber(g, "maxUsers")) : "" })}
          <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">Save</button>
        </form>`), `/v/edit-group/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .post("/api/groups", {
    body: t.Object({
      name: t.String(), maxLicenses: t.Optional(t.String()),
      maxMachines: t.Optional(t.String()), maxUsers: t.Optional(t.String()),
    }),
  }, async ({ body }) => {
    try {
      await createGroup({
        name: body.name,
        maxLicenses: body.maxLicenses ? parseInt(body.maxLicenses, 10) : undefined,
        maxMachines: body.maxMachines ? parseInt(body.maxMachines, 10) : undefined,
        maxUsers: body.maxUsers ? parseInt(body.maxUsers, 10) : undefined,
      });
    } catch (e: any) { return err(e.message); }
    return success("Group Created", body.name, "/v/groups", "View Groups");
  })
  .patch("/api/groups/:id", {
    params: t.Object({ id: t.String() }),
    body: t.Object({
      name: t.String(), maxLicenses: t.Optional(t.String()),
      maxMachines: t.Optional(t.String()), maxUsers: t.Optional(t.String()),
    }),
  }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, unknown> = { name: body.name };
      if (body.maxLicenses) attrs.maxLicenses = parseInt(body.maxLicenses, 10);
      if (body.maxMachines) attrs.maxMachines = parseInt(body.maxMachines, 10);
      if (body.maxUsers) attrs.maxUsers = parseInt(body.maxUsers, 10);
      await updateGroup(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Group Updated", "Saved.", `/v/groups/${id}`, "View Group");
  })
  .delete("/api/groups/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deleteGroup(id); } catch (e: any) { return err(e.message); }
    return success("Group Deleted", "Removed.", "/v/groups", "View Groups");
  })
  .post("/api/groups/:id/users", { params: t.Object({ id: t.String() }), body: t.Object({ userId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await addGroupUser(id, body.userId); } catch (e: any) { return err(e.message); }
    return success("User Added", "Member added to group.", `/v/groups/${id}`, "Back");
  })
  .delete("/api/groups/:id/users/:userId", { params: t.Object({ id: t.String(), userId: t.String() }) }, async ({ params }) => {
    try { await removeGroupUser(params.id, params.userId); } catch (e: any) { return err(e.message); }
    return success("User Removed", "Member removed.", `/v/groups/${params.id}`, "Back");
  })
  .post("/api/groups/:id/licenses", { params: t.Object({ id: t.String() }), body: t.Object({ licenseId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await addGroupLicense(id, body.licenseId); } catch (e: any) { return err(e.message); }
    return success("License Added", "License linked to group.", `/v/groups/${id}`, "Back");
  })
  .delete("/api/groups/:id/licenses/:licenseId", { params: t.Object({ id: t.String(), licenseId: t.String() }) }, async ({ params }) => {
    try { await removeGroupLicense(params.id, params.licenseId); } catch (e: any) { return err(e.message); }
    return success("License Removed", "Unlinked.", `/v/groups/${params.id}`, "Back");
  })

  .get("/v/policies", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const productId = typeof query.product === "string" ? query.product : "";
      const [policies, products] = await Promise.all([getPolicies(productId || undefined), getProducts()]);
      const prodName = (id: string) => {
        const p = products.find((x) => x.id === id);
        return p ? readString(p, "name") : id.slice(0, 8);
      };
      return wrap(`
        <div class="min-h-full"><div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <div class="flex flex-col sm:flex-row sm:justify-between gap-3 mb-6">
            <div><h2 class="text-lg sm:text-xl font-semibold">Policies</h2>
            <p class="text-sm text-gray-500 mt-1">${policies.length} licensing policies</p></div>
          </div>
          <div class="mb-4">
            <select data-on:change="@get('/v/policies?product='+encodeURIComponent(event.target.value))"
              class="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <option value="">All products</option>
              ${products.map((p) => `<option value="${p.id}" ${productId === p.id ? "selected" : ""}>${esc(readString(p, "name"))}</option>`).join("")}
            </select>
          </div>
          <div class="space-y-2.5">
            ${policies.length ? policies.map((p) => {
              const dur = readNumber(p, "duration");
              const days = dur ? Math.round(dur / 86400) + "d" : "∞";
              return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 py-3.5 cursor-pointer hover:border-gray-300" data-on:click="@get('/v/policy/${p.id}')">
                <div class="flex items-center gap-3">
                  <div class="min-w-0 flex-1">
                    <h4 class="font-medium text-sm">${esc(readString(p, "name"))}</h4>
                    <p class="text-xs text-gray-500 mt-0.5">${esc(prodName(readRelId(p, "product")))} · ${days} · max ${readNumber(p, "maxMachines") ?? "∞"} machines
                      ${readBool(p, "floating") ? " · floating" : ""}${readBool(p, "strict") ? " · strict" : ""}</p>
                  </div>
                </div>
              </div>`;
            }).join("") : `<div class="text-center py-16 text-gray-400 text-sm">No policies.</div>`}
          </div>
        </div></div>`, "/v/policies");
    } catch (e: any) { return err(e.message); }
  })

  .post("/api/licenses/:id/activation-token", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try {
      const res = parseResource(await generateActivationToken(id));
      const token = res ? readString(res, "token") : "";
      if (!token) return err("No token returned.");
      return wrap(`
        <div class="flex items-center justify-center h-full p-4">
          <div class="max-w-lg w-full text-center">
            <h3 class="text-lg font-semibold mb-2">Activation Token</h3>
            <p class="text-sm text-gray-500 mb-4">Copy now — it may not be shown again.</p>
            <div class="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 mb-4 text-left">
              <code class="text-xs font-mono break-all select-all">${esc(token)}</code>
            </div>
            <button data-on:click="navigator.clipboard.writeText('${esc(token)}')" class="px-4 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm rounded-lg mr-2">Copy</button>
            <button data-on:click="@get('/v/license/${id}')" class="px-4 py-2 text-sm border border-gray-300 dark:border-gray-700 rounded-lg">Back</button>
          </div>
        </div>`);
    } catch (e: any) { return err(e.message); }
  })
  .post("/api/licenses/:id/reset-usage", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await resetLicenseUsage(id); } catch (e: any) { return err(e.message); }
    return success("Usage Reset", "License usage counter cleared.", `/v/license/${id}`, "View License");
  })
  .post("/api/licenses/:id/users", { params: t.Object({ id: t.String() }), body: t.Object({ userId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await attachLicenseUsers(id, [body.userId]); } catch (e: any) { return err(e.message); }
    return success("User Attached", "User linked to license.", `/v/license/${id}`, "Back");
  })
  .delete("/api/licenses/:id/users/:userId", { params: t.Object({ id: t.String(), userId: t.String() }) }, async ({ params }) => {
    try { await detachLicenseUsers(params.id, [params.userId]); } catch (e: any) { return err(e.message); }
    return success("User Detached", "Removed.", `/v/license/${params.id}`, "Back");
  })
  .post("/api/licenses/:id/entitlements", { params: t.Object({ id: t.String() }), body: t.Object({ entitlementId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await attachLicenseEntitlements(id, [body.entitlementId]); } catch (e: any) { return err(e.message); }
    return success("Entitlement Attached", "Linked.", `/v/license/${id}`, "Back");
  })
  .delete("/api/licenses/:id/entitlements/:eid", { params: t.Object({ id: t.String(), eid: t.String() }) }, async ({ params }) => {
    try { await detachLicenseEntitlements(params.id, [params.eid]); } catch (e: any) { return err(e.message); }
    return success("Entitlement Detached", "Removed.", `/v/license/${params.id}`, "Back");
  })
  .post("/api/policies/:id/entitlements", { params: t.Object({ id: t.String() }), body: t.Object({ entitlementId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await attachPolicyEntitlements(id, [body.entitlementId]); } catch (e: any) { return err(e.message); }
    return success("Entitlement Attached", "Linked to policy. New licenses inherit it.", `/v/policy/${id}`, "Back");
  })
  .delete("/api/policies/:id/entitlements/:eid", { params: t.Object({ id: t.String(), eid: t.String() }) }, async ({ params }) => {
    try { await detachPolicyEntitlements(params.id, [params.eid]); } catch (e: any) { return err(e.message); }
    return success("Entitlement Detached", "Removed from policy.", `/v/policy/${params.id}`, "Back");
  })
  .post("/api/licenses/:id/change-owner", { params: t.Object({ id: t.String() }), body: t.Object({ userId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await changeLicenseOwner(id, body.userId || null); } catch (e: any) { return err(e.message); }
    return success("Owner Changed", "License owner updated.", `/v/license/${id}`, "Back");
  })
  .post("/api/licenses/:id/change-policy", { params: t.Object({ id: t.String() }), body: t.Object({ policyId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await changeLicensePolicy(id, body.policyId); } catch (e: any) { return err(e.message); }
    return success("Policy Changed", "License policy updated.", `/v/license/${id}`, "Back");
  })
  .post("/api/licenses/:id/change-group", { params: t.Object({ id: t.String() }), body: t.Object({ groupId: t.String() }) }, async ({ params: { id }, body }) => {
    try { await changeLicenseGroup(id, body.groupId || null); } catch (e: any) { return err(e.message); }
    return success("Group Changed", "License group updated.", `/v/license/${id}`, "Back");
  })

  .get("/v/accounts", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const q = typeof query.q === "string" ? query.q : "";
      const role = typeof query.role === "string" ? query.role : "";
      const status = typeof query.status === "string" ? query.status : "";
      const productId = typeof query.product === "string" ? query.product : "";
      let users = await getUsers({ limit: 100, q: q || undefined, productId: productId || undefined });
      if (role) {
        users = users.filter((u) => (readString(u, "role") || "user").toLowerCase() === role.toLowerCase());
      }
      if (status === "banned") {
        users = users.filter((u) => readBool(u, "banned") === true);
      } else if (status === "active") {
        users = users.filter((u) => readBool(u, "banned") !== true);
      }
      const total = users.length;
      const banned = users.filter((u) => readBool(u, "banned") === true).length;
      const admins = users.filter((u) => (readString(u, "role") || "").toLowerCase() === "admin").length;

      return wrap(`
        <div class="min-h-full min-w-0">
          <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Users</h2>
                <p class="text-sm text-gray-500 mt-1">Keygen account users (licensees &amp; admins)</p>
              </div>
              ${btn("/v/create-user", "+ New User")}
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              ${statCard("Total", total, "bg-blue-500", "/v/accounts")}
              ${statCard("Active", total - banned, "bg-emerald-500", "/v/accounts?status=active")}
              ${statCard("Banned", banned, "bg-red-500", "/v/accounts?status=banned")}
              ${statCard("Admins", admins, "bg-indigo-500", "/v/accounts?role=admin")}
            </div>
            <div class="flex flex-wrap gap-3 mb-6">
              <input value="${esc(q)}" placeholder="Search name, email, id…"
                data-on:keydown.enter="@get('/v/accounts?q='+encodeURIComponent(event.target.value)+'&role=${esc(role)}&status=${esc(status)}')"
                class="flex-1 min-w-[160px] px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <select data-on:change="@get('/v/accounts?role='+encodeURIComponent(event.target.value)+'&status=${esc(status)}&q=${esc(q)}')"
                class="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
                <option value="" ${!role ? "selected" : ""}>All roles</option>
                <option value="admin" ${role === "admin" ? "selected" : ""}>Admin</option>
                <option value="developer" ${role === "developer" ? "selected" : ""}>Developer</option>
                <option value="sales-agent" ${role === "sales-agent" ? "selected" : ""}>Sales agent</option>
                <option value="support-agent" ${role === "support-agent" ? "selected" : ""}>Support agent</option>
                <option value="user" ${role === "user" ? "selected" : ""}>User</option>
              </select>
              <select data-on:change="@get('/v/accounts?status='+encodeURIComponent(event.target.value)+'&role=${esc(role)}&q=${esc(q)}')"
                class="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
                <option value="" ${!status ? "selected" : ""}>All status</option>
                <option value="active" ${status === "active" ? "selected" : ""}>Active</option>
                <option value="banned" ${status === "banned" ? "selected" : ""}>Banned</option>
              </select>
            </div>
            ${users.length === 0
              ? `<div class="text-center py-16 text-gray-400 text-sm">No users found.</div>`
              : `<div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-x-auto">
                <table class="w-full text-sm">
                  <thead><tr class="text-left text-xs text-gray-500 border-b border-gray-200 dark:border-gray-800">
                    <th class="px-4 py-3">User</th>
                    <th class="px-4 py-3">Email</th>
                    <th class="px-4 py-3">Role</th>
                    <th class="px-4 py-3">Status</th>
                    <th class="px-4 py-3">Created</th>
                    <th class="px-4 py-3"></th>
                  </tr></thead>
                  <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                    ${users.map((u) => {
                      const email = readString(u, "email");
                      const first = readString(u, "firstName");
                      const last = readString(u, "lastName");
                      const name = [first, last].filter(Boolean).join(" ") || email || "Unnamed";
                      const r = readString(u, "role") || "user";
                      const banned = readBool(u, "banned") === true;
                      const created = readString(u, "created");
                      const initial = (first || email || "?").charAt(0).toUpperCase();
                      return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                        <td class="px-4 py-3">
                          <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-8 h-8 rounded-full bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center flex-shrink-0">
                              <span class="text-xs font-semibold text-gray-600 dark:text-gray-300">${esc(initial)}</span>
                            </div>
                            <span class="font-medium truncate">${esc(name)}</span>
                          </div>
                        </td>
                        <td class="px-4 py-3 text-gray-600 dark:text-gray-400 truncate max-w-[200px]">${esc(email)}</td>
                        <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-xs font-medium ${r === "admin" ? "bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300" : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"}">${esc(r)}</span></td>
                        <td class="px-4 py-3">${banned ? statusBadge("BANNED") : statusBadge("ACTIVE")}</td>
                        <td class="px-4 py-3 text-xs text-gray-500">${fmt(created)}</td>
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          <a href="/v/users/${u.id}" class="text-blue-600 dark:text-blue-400 hover:underline text-xs mr-2">View</a>
                          ${banned
                            ? `<button data-on:click="@post('/api/users/${u.id}/unban')" class="text-xs text-emerald-600 hover:underline">Unban</button>`
                            : `<button data-on:click="@post('/api/users/${u.id}/ban')" class="text-xs text-orange-600 hover:underline">Ban</button>`}
                        </td>
                      </tr>`;
                    }).join("")}
                  </tbody>
                </table>
              </div>`}
          </div>
        </div>`, "/v/accounts");
    } catch (e: any) { return err(e.message); }
  })

  .post("/api/users/:id/ban", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await banUser(id); } catch (e: any) { return err(e.message); }
    return success("User Banned", "User can no longer authenticate.", `/v/accounts`, "View Users");
  })
  .post("/api/users/:id/unban", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await unbanUser(id); } catch (e: any) { return err(e.message); }
    return success("User Unbanned", "User restored.", `/v/accounts`, "View Users");
  })

  .get("/v/edit-entitlement/:id", async ({ params: { id } }) => {
    try {
      const e = parseResource(await getEntitlement(id));
      if (!e) return err("Not found.");
      return wrap(formPage("/v/entitlements", "Edit Entitlement", "", `
        <form data-on:submit="@patch('/api/entitlements/${id}')" class="space-y-5">
          ${input("Name", "name", { required: true, value: readString(e, "name") })}
          ${input("Code", "code", { required: true, value: readString(e, "code") })}
          ${input("Description", "description", { rows: 2, value: readString(e, "metadata.description") })}
          <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">Save</button>
        </form>`), `/v/edit-entitlement/${id}`);
    } catch (e: any) { return err(e.message); }
  })
  .patch("/api/entitlements/:id", {
    params: t.Object({ id: t.String() }),
    body: t.Object({ name: t.String(), code: t.String(), description: t.Optional(t.String()) }),
  }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, unknown> = { name: body.name, code: body.code };
      if (body.description) attrs.metadata = { description: body.description };
      await updateEntitlement(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Entitlement Updated", "Saved.", "/v/entitlements", "View Entitlements");
  })

  .get("/v/webhook/:id", async ({ params: { id } }) => {
    try {
      const w = await getWebhook(id);
      if (!w) return err("Webhook not found.");
      const url = readString(w, "url");
      const events = readStringArray(w, "events").length
        ? readStringArray(w, "events")
        : readStringArray(w, "subscriptions");
      const enabled = readBool(w, "enabled");
      return wrap(pageShell("Webhook", url, `
        ${ghostBtn(`/v/edit-webhook/${id}`, "Edit")}
        <button data-on:click="@post('/api/webhooks/${id}/test')" class="px-3 py-1.5 text-sm bg-indigo-600 text-white rounded-md">Test</button>
        <button data-on:click="@post('/api/webhooks/${id}/toggle')" class="px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-700 rounded-md">${enabled === false ? "Enable" : "Disable"}</button>
      `, "/v/webhooks", `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 mb-8">
          ${row("URL", `<code class="text-xs break-all">${esc(url)}</code>`)}
          ${row("Enabled", enabled === false ? "No" : "Yes")}
          ${row("ID", `<code class="text-xs font-mono">${esc(id)}</code>`)}
        </div>
        ${sectionHeading("Events")}
        <div class="flex flex-wrap gap-1.5 mb-8">
          ${events.map((ev) => `<span class="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono">${esc(ev)}</span>`).join("") || "<span class='text-sm text-gray-400'>None</span>"}
        </div>
        ${deleteConfirm("webhook", id, url, `/api/webhooks/${id}`)}
      `), `/v/webhook/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/edit-webhook/:id", async ({ params: { id } }) => {
    try {
      const w = await getWebhook(id);
      if (!w) return err("Not found.");
      const url = readString(w, "url");
      const selected = new Set(
        readStringArray(w, "events").length ? readStringArray(w, "events") : readStringArray(w, "subscriptions")
      );
      const byCat: Record<string, string[]> = {};
      for (const ev of WEBHOOK_EVENTS) {
        const cat = ev.split(".")[0];
        (byCat[cat] ||= []).push(ev);
      }
      return wrap(formPage(`/v/webhook/${id}`, "Edit Webhook", "", `
        <form data-on:submit="@patch('/api/webhooks/${id}')" class="space-y-5">
          ${input("URL", "url", { type: "url", required: true, value: url })}
          <div>
            <label class="block text-sm font-medium mb-2">Events</label>
            <div class="space-y-4 border border-gray-200 dark:border-gray-700 rounded-lg p-3 max-h-80 overflow-y-auto">
              ${Object.entries(byCat).map(([cat, evs]) => `
                <div>
                  <p class="text-xs font-semibold text-gray-400 uppercase mb-1.5">${esc(cat)}</p>
                  <div class="space-y-1">
                    ${evs.map((e) => `<label class="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="events" value="${e}" ${selected.has(e) ? "checked" : ""} class="rounded">
                      <code class="text-xs font-mono">${e}</code>
                    </label>`).join("")}
                  </div>
                </div>`).join("")}
            </div>
          </div>
          <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">Save</button>
        </form>`), `/v/edit-webhook/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .patch("/api/webhooks/:id", { params: t.Object({ id: t.String() }), body: t.Object({ url: t.String() }) }, async ({ params: { id }, body, request }) => {
    try {
      const text = await request.clone().text().catch(() => "");
      let events: string[] = [];
      try {
        const params = new URLSearchParams(text.includes("=") ? text : "");
        events = params.getAll("events");
      } catch {  }
      const attrs: Record<string, unknown> = { url: body.url };
      if (events.length) {
        attrs.events = events;
        attrs.subscriptions = events;
      }
      await updateWebhook(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Webhook Updated", "Saved.", `/v/webhook/${id}`, "View Webhook");
  })
  .post("/api/webhooks/:id/test", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await testWebhook(id); } catch (e: any) { return err(e.message); }
    return success("Test Sent", "A test event was dispatched to the endpoint.", `/v/webhook/${id}`, "Back");
  })
  .post("/api/webhooks/:id/toggle", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try {
      const w = await getWebhook(id);
      const enabled = readBool(w!, "enabled");
      await updateWebhook(id, { enabled: enabled === false });
    } catch (e: any) { return err(e.message); }
    return success("Updated", "Webhook status toggled.", `/v/webhook/${id}`, "Back");
  })

  .get("/v/webhook-events", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const status = typeof query.status === "string" ? query.status : "";
      let events = await getWebhookEvents(100);
      if (status) {
        events = events.filter((e) => (readString(e, "status") || "").toUpperCase() === status.toUpperCase());
      }
      const statuses = ["DELIVERING", "DELIVERED", "FAILING", "FAILED"];
      const counts: Record<string, number> = {};
      for (const s of statuses) counts[s] = 0;
      for (const e of events) counts[(readString(e, "status") || "DELIVERED").toUpperCase()] += 1;
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Webhook Events</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Recent delivery attempts (stored up to 90 days)</p>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              ${["DELIVERED", "FAILED", "FAILING", "DELIVERING"].map((s) => `
                <a href="/v/webhook-events?status=${s}" class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 hover:border-gray-300 transition-colors">
                  <p class="text-xs text-gray-500 mb-1">${s}</p>
                  <p class="text-xl font-bold ${s === "FAILED" || s === "FAILING" ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-gray-100"}">${counts[s] ?? 0}</p>
                </a>`).join("")}
            </div>
            <div class="mb-4">
              <select data-on:change="@get('/v/webhook-events?status='+encodeURIComponent(event.target.value))" class="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
                <option value="" ${!status ? "selected" : ""}>All statuses</option>
                ${statuses.map((s) => `<option value="${s}" ${status.toUpperCase() === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </div>
            ${events.length === 0
              ? `<div class="text-center py-16 text-gray-400 text-sm">No webhook events found.</div>`
              : `<div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-x-auto">
                  <table class="w-full text-sm">
                    <thead><tr class="text-left text-xs text-gray-500 border-b border-gray-200 dark:border-gray-800">
                      <th class="px-4 py-3">Event</th><th class="px-4 py-3">Endpoint</th><th class="px-4 py-3">Status</th><th class="px-4 py-3">Response</th><th class="px-4 py-3">Created</th><th class="px-4 py-3"></th>
                    </tr></thead>
                    <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                      ${events.map((e) => {
                        const ev = readString(e, "event");
                        const endpoint = readString(e, "endpoint");
                        const st = (readString(e, "status") || "DELIVERED").toUpperCase();
                        const code = readNumber(e, "lastResponseCode");
                        const created = readString(e, "created");
                        const stClass = st === "DELIVERED" ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700" : st === "FAILED" || st === "FAILING" ? "bg-red-100 dark:bg-red-900/30 text-red-700" : "bg-gray-100 dark:bg-gray-800 text-gray-600";
                        return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                          <td class="px-4 py-3 font-mono text-xs">${esc(ev)}</td>
                          <td class="px-4 py-3 text-xs text-gray-500 max-w-[220px] truncate">${esc(endpoint)}</td>
                          <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-xs font-medium ${stClass}">${esc(st)}</span></td>
                          <td class="px-4 py-3 text-xs">${code != null ? esc(String(code)) : "—"}</td>
                          <td class="px-4 py-3 text-xs text-gray-500">${created ? fmtDt(created) : "—"}</td>
                          <td class="px-4 py-3 text-right whitespace-nowrap">
                            <a href="/v/webhook-event/${e.id}" class="text-blue-600 dark:text-blue-400 hover:underline text-xs mr-2">View</a>
                            ${st === "FAILED" || st === "FAILING" ? `<button data-on:click="@post('/api/webhook-events/${e.id}/retry')" class="text-xs text-indigo-600 hover:underline">Retry</button>` : ""}
                          </td>
                        </tr>`;
                      }).join("")}
                    </tbody>
                  </table>
                </div>`}
          </div>
        </div>`, "/v/webhook-events");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/webhook-event/:id", async ({ params: { id } }) => {
    try {
      const e = await getWebhookEvent(id);
      if (!e) return err("Event not found.");
      const ev = readString(e, "event");
      const endpoint = readString(e, "endpoint");
      const st = (readString(e, "status") || "DELIVERED").toUpperCase();
      const payload = readString(e, "payload");
      const lastCode = readNumber(e, "lastResponseCode");
      const lastBody = readString(e, "lastResponseBody");
      const created = readString(e, "created");
      const updated = readString(e, "updated");
      let parsedPayload = payload;
      try { parsedPayload = JSON.stringify(JSON.parse(payload), null, 2); } catch {}
      return wrap(pageShell(ev, `Webhook event`, st === "FAILED" || st === "FAILING" ? `<button data-on:click="@post('/api/webhook-events/${id}/retry')" class="px-3.5 py-1.5 bg-indigo-600 text-white text-sm font-medium rounded-md">Retry</button>` : "", "/v/webhook-events", `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <div class="space-y-0">
            ${row("Event", `<code class="text-xs font-mono">${esc(ev)}</code>`)}
            ${row("Endpoint", `<code class="text-xs break-all">${esc(endpoint)}</code>`)}
            ${row("Status", esc(st))}
            ${row("Last response code", lastCode != null ? String(lastCode) : "—")}
            ${row("Created", fmtDt(created))}
            ${row("Updated", fmtDt(updated))}
            ${row("ID", `<code class="text-xs font-mono">${esc(id)}</code> ${copyBtn(id)}`)}
          </div>
        </div>
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-8">
          <div class="px-5 py-4 border-b border-gray-200 dark:border-gray-800"><h3 class="text-sm font-semibold">Payload</h3></div>
          <pre class="p-5 text-xs font-mono overflow-x-auto max-h-96">${esc(parsedPayload)}</pre>
        </div>
        ${lastBody ? `<div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
          <div class="px-5 py-4 border-b border-gray-200 dark:border-gray-800"><h3 class="text-sm font-semibold">Last response body</h3></div>
          <pre class="p-5 text-xs font-mono overflow-x-auto max-h-64">${esc(lastBody)}</pre>
        </div>` : ""}
      `), `/v/webhook-event/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .post("/api/webhook-events/:id/retry", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await retryWebhookEvent(id); } catch (e: any) { return err(e.message); }
    return success("Retry Scheduled", "A retry event was queued.", "/v/webhook-events", "View Events");
  })

  .get("/v/request-logs", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const logs = await getRequestLogs(100);
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="mb-6">
              <h2 class="text-lg sm:text-xl font-semibold">Request Logs</h2>
              <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Beta — API request history (kept up to 2 weeks)</p>
            </div>
            ${logs.length === 0
              ? `<div class="text-center py-16 text-gray-400 text-sm">No request logs available (beta feature).</div>`
              : `<div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-x-auto">
                  <table class="w-full text-sm">
                    <thead><tr class="text-left text-xs text-gray-500 border-b border-gray-200 dark:border-gray-800">
                      <th class="px-4 py-3">Method</th><th class="px-4 py-3">URL</th><th class="px-4 py-3">Status</th><th class="px-4 py-3">IP</th><th class="px-4 py-3">Created</th>
                    </tr></thead>
                    <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
                      ${logs.map((l) => {
                        const method = readString(l, "method");
                        const reqUrl = readString(l, "url");
                        const st = readString(l, "status");
                        const ip = readString(l, "ip");
                        const created = readString(l, "created");
                        const stClass = st.startsWith("2") ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700" : st.startsWith("4") || st.startsWith("5") ? "bg-red-100 dark:bg-red-900/30 text-red-700" : "bg-gray-100 dark:bg-gray-800 text-gray-600";
                        return `<tr class="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                          <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-xs font-mono font-medium ${method === "GET" ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700" : "bg-gray-100 dark:bg-gray-800 text-gray-600"}">${esc(method)}</span></td>
                          <td class="px-4 py-3 text-xs font-mono text-gray-600 dark:text-gray-400 max-w-[280px] truncate">${esc(reqUrl)}</td>
                          <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-xs font-medium ${stClass}">${esc(st)}</span></td>
                          <td class="px-4 py-3 text-xs text-gray-500">${esc(ip || "—")}</td>
                          <td class="px-4 py-3 text-xs text-gray-500">${created ? fmtDt(created) : "—"}</td>
                        </tr>`;
                      }).join("")}
                    </tbody>
                  </table>
                </div>`}
          </div>
        </div>`, "/v/request-logs");
    } catch (e: any) { return eeUnavailable(e, "Request Logs", "Request logs are a Keygen Enterprise (EE) feature."); }
  })

  .get("/v/event-logs", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const logs = await getEventLogs(100);
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="mb-6">
              <h2 class="text-lg sm:text-xl font-semibold">Event Logs</h2>
              <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Beta — key events across your account (retention depends on tier)</p>
            </div>
            ${logs.length === 0
              ? `<div class="text-center py-16 text-gray-400 text-sm">No event logs available (beta feature).</div>`
              : `<div class="space-y-2">
                  ${logs.map((l) => {
                    const ev = readString(l, "event");
                    const created = readString(l, "created");
                    const meta = readNested(l, "metadata");
                    return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 py-3">
                      <div class="flex items-center justify-between gap-3">
                        <code class="text-xs font-mono font-medium">${esc(ev)}</code>
                        <span class="text-xs text-gray-500 flex-shrink-0">${created ? fmtDt(created) : ""}</span>
                      </div>
                      ${meta && typeof meta === "object" && Object.keys(meta).length > 0 ? `<pre class="mt-2 text-xs font-mono text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 rounded p-2 overflow-x-auto max-h-32">${esc(JSON.stringify(meta, null, 2))}</pre>` : ""}
                    </div>`;
                  }).join("")}
                </div>`}
          </div>
        </div>`, "/v/event-logs");
    } catch (e: any) { return eeUnavailable(e, "Event Logs", "Event logs are a Keygen Enterprise (EE) feature."); }
  });

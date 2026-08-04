import { Elysia, t } from "elysia";
import { shell } from "./pages";
import {
  getProducts, getProduct, getLicenses, getLicense, getPolicy, getPolicies,
  createProduct, createPolicy, createLicense,
  updateProduct, updatePolicy, updateLicense,
  deleteProduct, deletePolicy, deleteLicense,
  suspendLicense, reinstateLicense, renewLicense, validateLicense,
  checkOutLicense, checkInLicense, incrementLicenseUsage, decrementLicenseUsage,
  getUsers, getUser, createUser, updateUser, deleteUser,
  getEntitlements, createEntitlement, deleteEntitlement,
  getWebhooks, createWebhook, deleteWebhook,
  getWebhookEvents, getWebhookEvent, retryWebhookEvent,
  getRequestLogs, getEventLogs,
  getEnvironments, getEnvironment, createEnvironment, updateEnvironment, deleteEnvironment,
  getTokens, createAdminToken, regenerateToken, deleteToken,
  getReleases, getRelease, createRelease, updateRelease, deleteRelease,
  publishRelease, yankRelease, upgradeRelease,
  getArtifacts, getArtifact, createArtifact, createArtifactWithUpload, updateArtifact, deleteArtifact, uploadArtifactFile, artifactDownloadUrl,
  getPackages, getPackage, createPackage, updatePackage, deletePackage,
  getAccount, getMachines, getLicenseMachines, getLicenseEntitlements, getGroups,
  getPolicyEntitlements, attachPolicyEntitlements, detachPolicyEntitlements,
} from "../keygen";
import type { KgResource } from "../keygen";
import { parseResource, parseCollection, isObject, readString, readStringOr, readNumber, readBool, readStringArray, readNested, readAttr, readRelId, readRelIds, readUserIds, readRelCount } from "../keygen";
import { apexDonut, apexBar, apexArea, monthlyBuckets, CHART_COLORS } from "../ui/charts";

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
          <svg class="w-10 h-10 text-red-400 mx-auto mb-3" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/></svg>
          <p class="text-red-700 dark:text-red-400 text-sm">${esc(msg)}</p>
          <button data-on:click="history.back()" class="mt-4 text-sm text-red-600 dark:text-red-400 underline hover:no-underline">Go back</button>
        </div>
      </div>
    </div>`);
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
function success(title: string, subtitle: string, backUrl: string, label = "Continue"): Response {
  return wrap(`
    <div class="flex items-center justify-center h-full p-4 sm:p-8">
      <div class="max-w-sm w-full text-center">
        <svg class="w-14 h-14 text-emerald-500 mx-auto mb-4" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        <h3 class="text-lg font-semibold mb-2">${esc(title)}</h3>
        <p class="text-sm text-gray-500 dark:text-gray-400 mb-6">${esc(subtitle)}</p>
        <button data-on:click="${'@'}get('${backUrl}')" class="px-4 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">${esc(label)}</button>
      </div>
    </div>`);
}

function statusBadge(status: string): string {
  const s = (status || "").toUpperCase();
  const m: Record<string, string> = {
    ACTIVE: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400",
    INACTIVE: "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
    EXPIRING: "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400",
    EXPIRED: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
    SUSPENDED: "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400",
    BANNED: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
  };
  return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${m[s] || m.INACTIVE}">${esc(s)}</span>`;
}
function fmt(iso: string | null): string {
  if (!iso) return "\u2014";
  try { return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
  catch { return iso; }
}
function fmtDuration(seconds: number | null | undefined): string {
  if (!seconds) return "Unlimited";
  const days = Math.round(seconds / 86400);
  return `${days} day${days !== 1 ? "s" : ""}`;
}
function fmtDt(iso: string | null): string {
  if (!iso) return "\u2014";
  try { return new Date(iso).toLocaleString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); }
  catch { return iso; }
}
function copyBtn(text: string, title = "Copy"): string {
  return `<button data-on:click="navigator.clipboard.writeText('${esc(text)}')" class="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded transition-colors flex-shrink-0" title="${title}"><svg class="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg></button>`;
}
function copyBlock(id: string, label = "ID"): string {
  return `<div class="flex items-center gap-2 min-w-0">
    <code class="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400 truncate min-w-0 flex-1">${esc(id)}</code>
    ${copyBtn(id, `Copy ${label}`)}
  </div>`;
}
function statCard(label: string, count: number, iconPath: string, _color: string, href: string): string {
  return `<a href="${href}" data-on:click="${'@'}get('${href}')" class="kg-stat group">
    <div class="kg-stat-top">
      <p class="kg-stat-label">${esc(label)}</p>
      <span class="kg-stat-icon transition-transform">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${iconPath}"/></svg>
      </span>
    </div>
    <p class="kg-stat-value">${count}</p>
  </a>`;
}
function releaseStatusBadge(status: string): string {
  const s = (status || "DRAFT").toUpperCase();
  const m: Record<string, string> = {
    DRAFT: "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400",
    PUBLISHED: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400",
    YANKED: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
  };
  return m[s] || m.DRAFT;
}
function actionBtn(href: string, iconPath: string, label: string, title: string): string {
  return `<a href="#" data-on:click="${'@'}get('${href}')" class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors group" title="${esc(title)}">
    <svg class="w-5 h-5 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 flex-shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${iconPath}"/></svg>
    <span>${esc(label)}</span>
  </a>`;
}
function row(label: string, value: string): string {
  return `<div class="flex justify-between items-start gap-4 py-2.5 border-b border-gray-100 dark:border-gray-800 last:border-0"><span class="text-sm text-gray-500 dark:text-gray-400 flex-shrink-0">${label}</span><span class="text-sm font-medium text-gray-900 dark:text-gray-100 text-right break-all">${value}</span></div>`;
}

function pageShell(title: string, subtitle: string, actions: string, back: string, body: string): string {
  return `<div class="min-h-full">
      <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <div class="flex items-center justify-between mb-6 sm:mb-8">
          <button data-on:click="${'@'}get('${back}')" class="flex items-center gap-1 text-sm text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
            Back
          </button>
        </div>
        <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-8 sm:mb-10">
          <div class="min-w-0 flex-1">
            <h2 class="text-lg sm:text-xl font-semibold">${esc(title)}</h2>
            ${subtitle ? `<p class="text-sm text-gray-500 dark:text-gray-400 mt-1">${esc(subtitle)}</p>` : ""}
          </div>
          ${actions ? `<div class="flex flex-wrap gap-2 flex-shrink-0">${actions}</div>` : ""}
        </div>
        ${body}
      </div>
    </div>`;
}
function formPage(back: string, title: string, subtitle: string, body: string): string {
  return `<div class="min-h-full">
      <div class="max-w-lg mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <button data-on:click="${'@'}get('${back}')" class="flex items-center gap-1 text-sm text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 mb-6 sm:mb-8 transition-colors">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
          Back
        </button>
        <h2 class="text-lg sm:text-xl font-semibold mb-2">${esc(title)}</h2>
        ${subtitle ? `<p class="text-sm text-gray-500 dark:text-gray-400 mb-6 sm:mb-8">${esc(subtitle)}</p>` : '<div class="mb-6 sm:mb-8"></div>'}
        ${body}
      </div>
    </div>`;
}
function input(label: string, name: string, opts: { type?: string; placeholder?: string; required?: boolean; value?: string; rows?: number; hint?: string; min?: string } = {}): string {
  const { type = "text", placeholder = "", required = false, value = "", rows, hint, min } = opts;
  const cls = "w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white focus:border-transparent outline-none";
  const tooltipAttr = hint ? ` data-tooltip="${esc(hint)}"` : '';
  const minAttr = min ? ` min="${esc(min)}"` : '';
  const field = rows
    ? `<textarea name="${name}" rows="${rows}" ${required ? "required" : ""} class="${cls}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
    : `<input type="${type}" name="${name}" ${required ? "required" : ""} value="${esc(value)}" class="${cls}" placeholder="${esc(placeholder)}"${minAttr}>`;
  const tag = required
    ? `<span class="text-red-500 dark:text-red-400 font-medium"> *</span>`
    : `<span class="text-gray-400 dark:text-gray-500 text-xs font-normal ml-1">(optional)</span>`;
  const infoIcon = hint ? `<svg class="inline-block w-3.5 h-3.5 text-gray-400 dark:text-gray-500 ml-1 -mt-0.5 cursor-help" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"/></svg>` : '';
  return `<div><label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"${tooltipAttr}>${esc(label)}${tag}${infoIcon}</label>${field}</div>`;
}
function sectionHeading(text: string): string {
  return `<h3 class="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">${esc(text)}</h3>`;
}
function btn(href: string, text: string): string {
  return `<button data-on:click="${'@'}get('${href}')" class="px-3.5 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">${esc(text)}</button>`;
}
function boolSelect(label: string, name: string, value?: string, hint?: string): string {
  const tooltipAttr = hint ? ` data-tooltip="${esc(hint)}"` : '';
  const infoIcon = hint ? `<svg class="inline-block w-3.5 h-3.5 text-gray-400 dark:text-gray-500 ml-1 -mt-0.5 cursor-help" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"/></svg>` : '';
  return `<div><label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5"${tooltipAttr}>${esc(label)}<span class="text-gray-400 dark:text-gray-500 text-xs font-normal ml-1">(optional)</span>${infoIcon}</label>
    <select name="${name}" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white focus:border-transparent outline-none">
      <option value="" ${!value ? 'selected' : ''}>Default</option>
      <option value="true" ${value === 'true' ? 'selected' : ''}>Yes</option>
      <option value="false" ${value === 'false' ? 'selected' : ''}>No</option>
    </select></div>`;
}
function ghostBtn(href: string, text: string): string {
  return `<button type="button" data-on:click="${'@'}get('${href}')" class="px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-700 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">${esc(text)}</button>`;
}
function deleteConfirm(entityType: string, entityId: string, entityLabel: string, deleteUrl: string, backUrl: string): string {
  const sig = `confirmDelete_${entityId.replace(/[^a-zA-Z0-9]/g, "_")}`;
  return `
    <div class="bg-white dark:bg-gray-900 rounded-xl border border-red-200 dark:border-red-900/50 overflow-hidden mt-10 sm:mt-12">
      <div class="p-5 sm:p-6">
        <h3 class="text-sm font-semibold text-red-600 dark:text-red-400 flex items-center gap-2">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/></svg>
          Delete ${esc(entityType)}
        </h3>
        <p class="text-sm text-gray-600 dark:text-gray-400 mt-2 mb-4">
          This action <strong>cannot be undone</strong>. This will permanently delete
          <code class="px-1.5 py-0.5 bg-red-50 dark:bg-red-900/20 rounded text-xs font-mono text-red-700 dark:text-red-400 break-all">${esc(entityLabel)}</code>
          ${entityType === "product" ? " and all of its associated policies and licenses." : "."}
        </p>
        <p class="text-sm text-gray-600 dark:text-gray-400 mb-3">
          Copy the ID below, paste it back here, and confirm:
        </p>
        <div class="flex items-center gap-2 mb-3">
          <code class="px-2.5 py-1 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400 break-all flex-1 min-w-0">${esc(entityId)}</code>
          ${copyBtn(entityId, "Copy ID")}
        </div>
        <input type="text"
          oninput="this.parentElement.querySelector('[data-confirm-btn]').disabled = this.value !== '${entityId}'"
          class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm font-mono focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none"
          placeholder="Paste the ${esc(entityType)} ID here">
        <button
          data-confirm-btn
          data-on:click="${'@'}delete('${deleteUrl}')"
          disabled
          class="mt-4 px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
          I understand, delete this ${esc(entityType)}
        </button>
      </div>
    </div>`;
}


function productCard(p: KgResource): string {
  const name = readString(p, "name");
  const desc = readString(p, "metadata.description") || "No description";
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors cursor-pointer fade-in" data-on:click="${'@'}get('/v/product/${p.id}')">
    <div class="flex items-center gap-3 sm:gap-4">
      <div class="min-w-0 flex-1">
        <h3 class="font-medium truncate text-sm sm:text-base">${esc(name)}</h3>
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5 truncate">${esc(desc)}</p>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${p.id.substring(0, 8)}\u2026</code>
        ${copyBtn(p.id, "Copy ID")}
      </div>
    </div>
  </div>`;
}

function policyCard(p: KgResource): string {
  const name = readString(p, "name");
  const duration = readNumber(p, "duration");
  const max = readNumber(p, "maxMachines");
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors cursor-pointer fade-in" data-on:click="${'@'}get('/v/policy/${p.id}')">
    <div class="flex items-center gap-3 sm:gap-4">
      <div class="min-w-0 flex-1">
        <h4 class="font-medium text-sm sm:text-base truncate">${esc(name)}</h4>
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5 truncate">${fmtDuration(duration)}${max != null ? ` \u00b7 ${max} machines` : ""}</p>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${p.id.substring(0, 8)}\u2026</code>
        ${copyBtn(p.id, "Copy ID")}
      </div>
    </div>
  </div>`;
}

function userCard(u: KgResource, productLabel?: string): string {
  const firstName = readString(u, "firstName");
  const lastName = readString(u, "lastName");
  const email = readString(u, "email");
  const fullName = [firstName, lastName].filter((s) => s !== "").join(" ");
  const initialSource = firstName || email || "?";
  const initial = initialSource[0]?.toUpperCase() ?? "?";
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors fade-in flex items-center gap-3 sm:gap-4">
    <a href="/v/users/${u.id}" class="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
      <div class="w-9 h-9 rounded-full bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:from-gray-800 flex items-center justify-center flex-shrink-0">
        <span class="text-sm font-semibold text-gray-600 dark:text-gray-300">${esc(initial)}</span>
      </div>
      <div class="min-w-0 flex-1">
        <h4 class="font-medium text-sm sm:text-base truncate">${esc(fullName || email || "Unnamed")}</h4>
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5 truncate">${esc(email)}</p>
        ${productLabel ? `<p class="text-xs text-gray-400 mt-0.5 truncate">${esc(productLabel)}</p>` : ""}
      </div>
    </a>
    <div class="flex items-center gap-1.5 flex-shrink-0">
      <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${u.id.substring(0, 8)}\u2026</code>
      ${copyBtn(u.id, "Copy ID")}
    </div>
  </div>`;
}

function entitlementCard(e: KgResource): string {
  const name = readString(e, "name");
  const code = readString(e, "code");
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 fade-in">
    <div class="flex items-center gap-3 sm:gap-4">
      <div class="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0">
        <svg class="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <h4 class="font-medium text-sm sm:text-base truncate">${esc(name || code)}</h4>
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5 truncate">${esc(code)}</p>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${e.id.substring(0, 8)}\u2026</code>
        ${copyBtn(e.id, "Copy ID")}
      </div>
    </div>
  </div>`;
}

function tokenCard(t: KgResource): string {
  const name = readString(t, "name");
  const kind = readString(t, "kind");
  const created = readString(t, "created");
  const expiry = readString(t, "expiry");
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors cursor-pointer fade-in" data-on:click="${'@'}get('/v/token/${t.id}')">
    <div class="flex items-center gap-3 sm:gap-4">
      <div class="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
        <svg class="w-4 h-4 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-sm font-medium">${esc(name || "Unnamed")}</span>
          <span class="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 rounded text-xs">${esc(kind || "token")}</span>
        </div>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Created ${fmtDt(created)}${expiry ? ` \u00b7 Expires ${fmt(expiry)}` : " \u00b7 No expiry"}</p>
      </div>
      <div class="flex items-center gap-1 flex-shrink-0">
        ${copyBtn(t.id, "Copy ID")}
      </div>
    </div>
  </div>`;
}

function webhookCard(w: KgResource): string {
  const url = readString(w, "url");
  const events = readStringArray(w, "events");
  const shown = events.slice(0, 3);
  const more = events.length - shown.length;
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors fade-in">
    <div class="flex items-start gap-3 sm:gap-4">
      <div class="w-9 h-9 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center flex-shrink-0">
        <svg class="w-4 h-4 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <h4 class="font-medium text-sm truncate">${esc(url)}</h4>
        <div class="flex flex-wrap gap-1 mt-1.5">
          ${shown.map((ev) => `<span class="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded text-xs">${esc(ev)}</span>`).join("")}
          ${more > 0 ? `<span class="px-1.5 py-0.5 text-gray-500 text-xs">+${more} more</span>` : ""}
        </div>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${w.id.substring(0, 8)}\u2026</code>
        ${copyBtn(w.id, "Copy ID")}
      </div>
    </div>
  </div>`;
}

function licenseCard(l: KgResource): string {
  const key = readString(l, "key");
  const status = readString(l, "status");
  const expiry = readString(l, "expiry");
  const uses = readNumber(l, "uses") ?? 0;
  const maxUses = readNumber(l, "maxUses");
  const name = readString(l, "name");
  const machineCount = readRelCount(l, "machines");
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors fade-in">
    <div class="flex items-start gap-3 sm:gap-4">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 flex-wrap">
          <code class="text-sm font-mono text-gray-900 dark:text-gray-100 break-all">${esc(key || l.id.substring(0, 12) + "\u2026")}</code>
          ${statusBadge(status || "UNKNOWN")}
        </div>
        ${name ? `<p class="text-sm text-gray-600 dark:text-gray-400 mt-0.5">${esc(name)}</p>` : ""}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-gray-500 dark:text-gray-400">
          <span>Expires: ${fmt(expiry)}</span>
          <span>${machineCount} machine${machineCount !== 1 ? "s" : ""}</span>
          <span>${uses}${maxUses != null ? `/${maxUses}` : ""} uses</span>
        </div>
      </div>
      <div class="flex items-center gap-1 flex-shrink-0">
        ${copyBtn(key, "Copy Key")}
        ${copyBtn(l.id, "Copy ID")}
        <a href="/v/license/${l.id}" class="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded transition-colors" title="Details">
          <svg class="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
        </a>
      </div>
    </div>
  </div>`;
}
function releaseCard(r: KgResource): string {
  const id = r.id;
  const name = readStringOr(r, "name", "Unnamed Release");
  const version = readStringOr(r, "version", "0.0.0");
  const channel = readStringOr(r, "channel", "stable");
  const status = readStringOr(r, "status", "DRAFT");
  const description = readStringOr(r, "description", "");
  const created = readString(r, "created");
  const statusClass = status === "PUBLISHED" ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
    : status === "YANKED" ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
    : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400";
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors fade-in" data-on:click="${'@'}get('/v/release/${id}')">
    <div class="flex items-start gap-3 sm:gap-4">
      <div class="w-9 h-9 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center flex-shrink-0">
        <svg class="w-4 h-4 text-purple-600 dark:text-purple-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.44-1.106-1.863 0-3.182s2.3-.879 3.182 0l.878.658z"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-medium text-sm truncate">${esc(name)}</span>
          <span class="px-2 py-0.5 text-xs font-medium rounded ${statusClass}">${esc(status)}</span>
          <span class="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">${esc(channel)}</span>
          <span class="font-mono text-xs text-gray-500 dark:text-gray-400">v${esc(version)}</span>
        </div>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-1 truncate">${esc(description) || "No description"}</p>
        <p class="text-xs text-gray-400 dark:text-gray-500 mt-1">${created ? `Created ${fmtDt(created)}` : ""}</p>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${id.substring(0, 8)}\u2026</code>
        ${copyBtn(id, "Copy ID")}
      </div>
    </div>
  </div>`;
}

function artifactCard(a: KgResource): string {
  const id = a.id;
  const filename = readStringOr(a, "filename", "unnamed");
  const filetype = readStringOr(a, "filetype", "");
  const filesize = readNumber(a, "filesize") ?? 0;
  const platform = readStringOr(a, "platform", "");
  const arch = readStringOr(a, "arch", "");
  const status = readStringOr(a, "status", "WAITING");
  const checksum = readStringOr(a, "checksum", "");
  const created = readString(a, "created");
  const fmtSize = filesize < 1024 ? `${filesize}B` : filesize < 1024*1024 ? `${(filesize/1024).toFixed(1)}KB` : `${(filesize/1024/1024).toFixed(2)}MB`;
  const statusClass = status === "UPLOADED" ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
    : status === "FAILED" ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
    : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400";
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors fade-in" data-on:click="${'@'}get('/v/artifact/${id}')">
    <div class="flex items-start gap-3 sm:gap-4">
      <div class="w-9 h-9 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
        <svg class="w-4 h-4 text-blue-600 dark:text-blue-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-medium text-sm truncate">${esc(filename)}</span>
          <span class="px-2 py-0.5 text-xs font-medium rounded ${statusClass}">${esc(status)}</span>
          ${filetype ? `<span class="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">${esc(filetype)}</span>` : ""}
        </div>
        <div class="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-1 flex-wrap">
          ${fmtSize ? `<span>${fmtSize}</span>` : ""}
          ${platform ? `<span>${esc(platform)}</span>` : ""}
          ${arch ? `<span>${esc(arch)}</span>` : ""}
        </div>
        ${checksum ? `<p class="text-xs text-gray-400 dark:text-gray-500 mt-1 font-mono truncate">SHA-512: ${esc(checksum.slice(0, 32))}...</p>` : ""}
        <p class="text-xs text-gray-400 dark:text-gray-500 mt-1">${created ? `Uploaded ${fmtDt(created)}` : ""}</p>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${id.substring(0, 8)}\u2026</code>
        ${copyBtn(id, "Copy ID")}
      </div>
    </div>
  </div>`;
}
function packageCard(p: KgResource): string {
  const id = p.id;
  const name = readStringOr(p, "name", "Unnamed Package");
  const key = readStringOr(p, "key", "");
  const engine = readStringOr(p, "engine", "");
  const created = readString(p, "created");
  const prodId = readRelId(p, "product");
  return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 sm:px-5 py-3.5 sm:py-4 hover:border-gray-300 dark:hover:border-gray-700 transition-colors fade-in" data-on:click="${'@'}get('/v/package/${id}')">
    <div class="flex items-start gap-3 sm:gap-4">
      <div class="w-9 h-9 rounded-lg bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center flex-shrink-0">
        <svg class="w-4 h-4 text-orange-600 dark:text-orange-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-medium text-sm truncate">${esc(name)}</span>
          <span class="font-mono text-xs px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-gray-500 dark:text-gray-400">${esc(key)}</span>
          ${engine ? `<span class="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">${esc(engine)}</span>` : ""}
        </div>
        <p class="text-xs text-gray-400 dark:text-gray-500 mt-1">Product: <code class="font-mono">${esc(prodId.substring(0, 8))}...</code> • ${created ? `Created ${fmtDt(created)}` : ""}</p>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <code class="hidden sm:inline px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500 dark:text-gray-400">${id.substring(0, 8)}\u2026</code>
        ${copyBtn(id, "Copy ID")}
      </div>
    </div>
  </div>`;
}

export const views = new Elysia()
  .beforeHandle(async ({ request, headers }) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/v/") && !headers["datastar-request"]) {
      const products = await getProducts().catch(() => [] as KgResource[]);
      return new Response(shell(url.pathname + url.search, products), { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
  })
  .get("/v/", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const productId = typeof query.product === "string" ? query.product : "";
      const [products, licenses, releases, users, machines, groups] = await Promise.all([
        getProducts(),
        getLicenses({ limit: 100, productId: productId || undefined }),
        getReleases(productId || undefined),
        getUsers({ limit: 100, productId: productId || undefined }),
        getMachines({ limit: 100, productId: productId || undefined }).catch(() => [] as KgResource[]),
        getGroups().catch(() => [] as KgResource[]),
      ]);
      const productCount = products.length;
      const licenseCount = licenses.length;
      const releaseCount = releases.length;
      const userCount = users.length;
      const machineCount = machines.length;
      const groupCount = groups.length;
      const statusOf = (l: KgResource) => (readString(l, "status") || "").toUpperCase();
      const activeLicenses = licenses.filter((l) => statusOf(l) === "ACTIVE").length;
      const suspendedLicenses = licenses.filter((l) => statusOf(l) === "SUSPENDED").length;
      const expiredLicenses = licenses.filter((l) => statusOf(l) === "EXPIRED").length;
      const inactiveLicenses = licenses.filter((l) => statusOf(l) === "INACTIVE").length;
      const publishedReleases = releases.filter((r) => readString(r, "status") === "PUBLISHED").length;
      const draftReleases = releases.filter((r) => (readString(r, "status") || "DRAFT") === "DRAFT").length;
      const yankedReleases = releases.filter((r) => readString(r, "status") === "YANKED").length;
      const hb = (m: KgResource) => (readString(m, "heartbeatStatus") || "not-started").toLowerCase();
      const alive = machines.filter((m) => hb(m) === "alive").length;
      const dead = machines.filter((m) => hb(m) === "dead").length;
      const notStarted = machineCount - alive - dead;
      const channelCounts: Record<string, number> = {};
      for (const r of releases) {
        const ch = readString(r, "channel") || "stable";
        channelCounts[ch] = (channelCounts[ch] || 0) + 1;
      }
      const latestReleases = releases.slice(0, 5);
      const expiringSoon = licenses
        .filter((l) => {
          const exp = readString(l, "expiry");
          if (!exp) return false;
          const t = new Date(exp).getTime();
          const now = Date.now();
          return t > now && t < now + 30 * 86400000;
        })
        .slice(0, 5);
      const deadMachines = machines.filter((m) => hb(m) === "dead").slice(0, 5);
      const licenseMonthly = monthlyBuckets(licenses.map((l) => readString(l, "created")), 6);
      const channelSegs = Object.entries(channelCounts).map(([label, value], i) => ({
        label,
        value,
        color: [CHART_COLORS.blue, CHART_COLORS.purple, CHART_COLORS.amber, CHART_COLORS.cyan, CHART_COLORS.orange][i % 5],
      }));
      if (channelSegs.length === 0) channelSegs.push({ label: "none", value: 0, color: CHART_COLORS.gray });

      return wrap(`
        <div class="min-h-full min-w-0 max-w-full overflow-x-hidden">
          <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 min-w-0">
            <div class="kg-dashboard-head flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-8">
              <div class="min-w-0">
                <h2 class="text-xl sm:text-2xl font-semibold">Licensing overview</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-2">Account activity, license health, and software distribution in one view.</p>
              </div>
            </div>

            <div class="kg-stat-grid mb-8 min-w-0">
              ${statCard("Products", productCount, "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4", "bg-blue-500", "/v/products")}
              ${statCard("Licenses", licenseCount, "M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z", "bg-emerald-500", "/v/users")}
              ${statCard("Active", activeLicenses, "M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z", "bg-amber-500", "/v/users?status=ACTIVE")}
              ${statCard("Machines", machineCount, "M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z", "bg-cyan-500", "/v/machines")}
              ${statCard("Releases", releaseCount, "M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.44-1.106-1.863 0-3.182s2.3-.879 3.182 0l.878.658z", "bg-purple-500", "/v/releases")}
              ${statCard("Groups", groupCount, "M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0z", "bg-indigo-500", "/v/groups")}
            </div>

            <div class="kg-chart-grid grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 min-w-0">
              ${apexDonut("License status", [
                { label: "Active", value: activeLicenses, color: CHART_COLORS.emerald },
                { label: "Suspended", value: suspendedLicenses, color: CHART_COLORS.orange },
                { label: "Expired", value: expiredLicenses, color: CHART_COLORS.red },
                { label: "Inactive", value: inactiveLicenses, color: CHART_COLORS.gray },
              ])}
              ${apexBar("Machine heartbeats", [
                { label: "Alive", value: alive, color: CHART_COLORS.emerald },
                { label: "Dead", value: dead, color: CHART_COLORS.red },
                { label: "Not started", value: notStarted, color: CHART_COLORS.gray },
              ])}
              ${apexBar("Releases by channel", channelSegs)}
              ${apexArea("Licenses created (6 mo)", licenseMonthly.categories, licenseMonthly.values, CHART_COLORS.emerald)}
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div class="lg:col-span-2 space-y-6">
                <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
                  <div class="px-5 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                    <h3 class="text-sm font-semibold">Recent Releases</h3>
                    <button data-on:click="@get('/v/releases')" class="text-sm text-blue-600 dark:text-blue-400 hover:underline">View all</button>
                  </div>
                  <div class="divide-y divide-gray-200 dark:divide-gray-800">
                    ${latestReleases.length > 0
                      ? latestReleases.map(r => `
                        <div class="px-5 py-4 hover:bg-gray-50 dark:hover:bg-gray-800/50 flex items-center justify-between gap-4">
                          <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="font-medium text-sm truncate">${esc(readStringOr(r, "name", "Unnamed Release"))}</span>
                              <span class="px-2 py-0.5 text-xs font-medium rounded ${releaseStatusBadge(readStringOr(r, "status", "DRAFT"))}">${esc(readStringOr(r, "status", "DRAFT"))}</span>
                              <span class="font-mono text-xs text-gray-500">v${esc(readStringOr(r, "version", "0.0.0"))}</span>
                            </div>
                          </div>
                          <button data-on:click="@get('/v/release/${r.id}')" class="text-sm text-blue-600 dark:text-blue-400 hover:underline">View</button>
                        </div>
                      `).join("")
                      : `<div class="px-5 py-12 text-center text-gray-400 text-sm">No releases yet.</div>`
                    }
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div class="px-5 py-3 border-b border-gray-200 dark:border-gray-800"><h3 class="text-sm font-semibold">Expiring soon (30d)</h3></div>
                    <div class="divide-y divide-gray-100 dark:divide-gray-800">
                      ${expiringSoon.length
                        ? expiringSoon.map((l) => `<button data-on:click="@get('/v/license/${l.id}')" class="w-full text-left px-5 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                            <div class="text-xs font-mono truncate">${esc(readString(l, "key").slice(0, 20))}…</div>
                            <div class="text-xs text-amber-600 mt-0.5">${fmt(readString(l, "expiry"))}</div>
                          </button>`).join("")
                        : `<p class="px-5 py-8 text-center text-xs text-gray-400">None in the next 30 days</p>`}
                    </div>
                  </div>
                  <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div class="px-5 py-3 border-b border-gray-200 dark:border-gray-800"><h3 class="text-sm font-semibold">Dead heartbeats</h3></div>
                    <div class="divide-y divide-gray-100 dark:divide-gray-800">
                      ${deadMachines.length
                        ? deadMachines.map((m) => `<button data-on:click="@get('/v/machines/${m.id}')" class="w-full text-left px-5 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                            <div class="text-xs font-mono truncate">${esc(readString(m, "fingerprint").slice(0, 20))}…</div>
                            <div class="text-xs text-red-500 mt-0.5">${esc(readString(m, "name") || "Unnamed")}</div>
                          </button>`).join("")
                        : `<p class="px-5 py-8 text-center text-xs text-gray-400">All clear</p>`}
                    </div>
                  </div>
                </div>
              </div>

              <div class="space-y-4">
                <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                  <h3 class="text-sm font-semibold mb-4">Quick Actions</h3>
                  <div class="space-y-2">
                    ${actionBtn("/v/create-product", "M12 4.5v15m7.5-7.5h-15", "New Product", "Create a new product")}
                    ${actionBtn("/v/create-release", "M12 4.5v15m7.5-7.5h-15", "New Release", "Create a new release")}
                    ${actionBtn("/v/activate-machine", "M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25", "Activate Machine", "Register a device")}
                    ${actionBtn("/v/create-group", "M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72", "New Group", "Create a group")}
                    ${actionBtn("/v/create-user", "M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z", "New User", "Add a new user")}
                    ${actionBtn("/v/create-webhook", "M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0", "New Webhook", "Configure webhook")}
                  </div>
                </div>
                <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                  <h3 class="text-sm font-semibold mb-3">Snapshot</h3>
                  <div class="space-y-2 text-sm text-gray-600 dark:text-gray-400">
                    <div class="flex justify-between"><span>Users</span><span class="font-medium text-gray-900 dark:text-gray-100">${userCount}</span></div>
                    <div class="flex justify-between"><span>Published releases</span><span class="font-medium">${publishedReleases}</span></div>
                    <div class="flex justify-between"><span>Draft / Yanked</span><span class="font-medium">${draftReleases} / ${yankedReleases}</span></div>
                    <div class="flex justify-between"><span>Alive machines</span><span class="font-medium text-emerald-600">${alive}</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>`, "/v/");
    } catch (e: any) { return err(e.message); }
  })
  .get("/v/products", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const data = await getProducts();
      const items = Array.isArray(data) ? data : [];
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Products</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage your software products</p>
              </div>
              ${btn("/v/create-product", "+ New Product")}
            </div>
            ${items.length > 0
              ? `<div class="space-y-2.5">${items.map(productCard).join("")}</div>`
              : `<div class="text-center py-16 sm:py-24 text-gray-400"><p class="text-sm">No products yet.</p></div>`}
          </div>
        </div>`, "/v/products");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-product", () => {
    return wrap(formPage("/v/products", "New Product", "Create a new product to manage licenses for.", `
      <form data-on:submit="${'@'}post('/api/products')" class="space-y-5">
        ${input("Name", "name", { required: true, placeholder: "My Software" })}
        ${input("Description", "description", { rows: 3, placeholder: "Optional description (stored in metadata)" })}
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create Product</button>
      </form>`), "/v/create-product");
  })

  .get("/v/edit-product/:id", async ({ params: { id } }) => {
    try {
      const p = await getProduct(id);
      if (!p) return err("Product not found.");
      const name = readString(p, "name");
      const desc = readString(p, "metadata.description");
      return wrap(formPage(`/v/product/${id}`, "Edit Product", "Update product details.", `
        <form data-on:submit="${'@'}patch('/api/products/${id}')" class="space-y-5">
        ${input("Name", "name", { required: true, value: name })}
        ${input("Description", "description", { rows: 3, value: desc })}
        <div class="flex flex-wrap gap-3">
          <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Save Changes</button>
          ${ghostBtn(`/v/product/${id}`, "Cancel")}
        </div>
      </form>`), `/v/edit-product/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/product/:id", async ({ params: { id } }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const [product, pArr, lArr] = await Promise.all([
        getProduct(id), getPolicies(id), getLicenses({ productId: id }),
      ]);
      if (!product) return err("Product not found.");
      const name = readString(product, "name");
      const desc = readString(product, "metadata.description");
      const actions = `${btn(`/v/create-policy/${id}`, "+ New Policy")} ${btn(`/v/generate-license/${id}`, "+ License")} ${ghostBtn(`/v/edit-product/${id}`, "Edit")}`;
      return wrap(pageShell(name || "Product", desc, actions, "/v/products", `
        <div class="mb-8 sm:mb-10">${copyBlock(id, "Product ID")}</div>

        ${sectionHeading("Policies")}
        <div class="space-y-2.5 mb-10 sm:mb-12">
          ${pArr.length > 0 ? pArr.map(policyCard).join("") : `<div class="text-center py-10 text-gray-400 text-sm">No policies yet.</div>`}
        </div>

        ${sectionHeading("Licenses")}
        <div class="space-y-2.5">
          ${lArr.length > 0 ? lArr.map(licenseCard).join("") : `<div class="text-center py-10 text-gray-400 text-sm">No licenses yet.</div>`}
        </div>

        ${deleteConfirm("product", id, name || id, `/api/products/${id}`, "/v/products")}
      `), `/v/product/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/policy/:id", async ({ params: { id } }) => {
    try {
      const policy = await getPolicy(id);
      if (!policy) return err("Policy not found.");
      const name = readString(policy, "name");
      const duration = readNumber(policy, "duration");
      const max = readNumber(policy, "maxMachines");
      const floating = readBool(policy, "floating");
      const strict = readBool(policy, "strict");
      const created = readString(policy, "created");
      const updated = readString(policy, "updated");
      const productId = readRelId(policy, "product");
      const [policyEnts, allEnts] = await Promise.all([
        getPolicyEntitlements(id).catch(() => [] as KgResource[]),
        getEntitlements().catch(() => [] as KgResource[]),
      ]);
      const polEntItems = Array.isArray(policyEnts) ? policyEnts : [];
      const allEntItems = Array.isArray(allEnts) ? allEnts : [];
      const polEntIds = new Set(polEntItems.map((e) => e.id));
      const attachableEnts = allEntItems.filter((e) => !polEntIds.has(e.id));
      const actions = `${ghostBtn(`/v/edit-policy/${id}`, "Edit")}`;
      return wrap(pageShell(name || "Policy", `${fmtDuration(duration)}${max != null ? ` \u00b7 ${max} max machines` : ""}`, actions, `/v/product/${productId}`, `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <div class="space-y-0">
            ${row("Name", esc(name))}
            ${row("Duration", fmtDuration(duration))}
            ${row("Max Machines", max != null ? String(max) : "Unlimited")}
            ${row("Floating", floating ? "Yes" : "No")}
            ${row("Strict", strict ? "Yes" : "No")}
            ${row("Created", fmtDt(created))}
            ${row("Updated", fmtDt(updated))}
          </div>
          <div class="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">${copyBlock(id, "Policy ID")}</div>
        </div>

        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          ${sectionHeading("Entitlements")}
          ${polEntItems.length > 0 ? `
          <div class="flex flex-wrap gap-1.5 mb-3">
            ${polEntItems.map((e) => `
              <span class="inline-flex items-center gap-1.5 px-2 py-1 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded text-xs font-medium text-emerald-700 dark:text-emerald-400">
                ${esc(readString(e, "name") || readString(e, "code") || e.id)}
                <button data-on:click="${'@'}delete('/api/policies/${id}/entitlements/${e.id}')" class="hover:text-red-500" title="Detach">✕</button>
              </span>`).join("")}
          </div>` : `<p class="text-sm text-gray-400 mb-3">No entitlements attached. New licenses under this policy inherit these entitlements.</p>`}
          ${attachableEnts.length > 0 ? `
          <form data-on:submit="${'@'}post('/api/policies/${id}/entitlements')" class="flex gap-2">
            <select name="entitlementId" required class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <option value="">Attach entitlement…</option>
              ${attachableEnts.map((e) => `<option value="${e.id}">${esc(readString(e, "name") || readString(e, "code") || e.id)}</option>`).join("")}
            </select>
            <button type="submit" class="px-3 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm rounded-lg">Attach</button>
          </form>` : ""}
        </div>
        ${deleteConfirm("policy", id, name || id, `/api/policies/${id}`, `/v/product/${productId}`)}
      `), `/v/policy/${id}`);
    } catch (e: any) { return err(e.message); }
  })
  .get("/v/edit-policy/:id", async ({ params: { id } }) => {
    try {
      const policy = await getPolicy(id);
      if (!policy) return err("Policy not found.");
      const productId = readRelId(policy, "product");
      const name = readString(policy, "name");
      const duration = readNumber(policy, "duration");
      const maxMachines = readNumber(policy, "maxMachines");
      const maxUses = readNumber(policy, "maxUses");
      const maxUsers = readNumber(policy, "maxUsers");
      const maxCores = readNumber(policy, "maxCores");
      const floating = readBool(policy, "floating");
      const strict = readBool(policy, "strict");
      const requireCheckIn = readBool(policy, "requireCheckIn");
      const requireHeartbeat = readBool(policy, "requireHeartbeat");
      const protectedVal = readBool(policy, "protected");
      const scheme = readString(policy, "scheme");
      const desc = readString(policy, "metadata.description");
      const boolVal = (v: boolean | null | undefined) => v === true ? 'true' : v === false ? 'false' : '';
      return wrap(formPage(`/v/policy/${id}`, "Edit Policy", "Update policy details.", `
        <form data-on:submit="${'@'}patch('/api/policies/${id}')" class="space-y-5">
          ${input("Name", "name", { required: true, value: name, hint: "A display name for this policy, such as 'Annual License' or '30-Day Trial'." })}
          ${input("Duration", "duration", { type: "number", value: duration ? String(Math.round(duration / 86400)) : "", placeholder: "365", hint: "License validity period in days. Minimum is 1 day. Leave blank for no expiration." })}
          ${input("Max machines", "maxMachines", { type: "number", value: maxMachines ? String(maxMachines) : "", placeholder: "1", hint: "Maximum number of machines a license can activate on. For non-floating policies, this must be 1 (the default). Set Floating to Yes to allow more." })}
          ${input("Max uses", "maxUses", { type: "number", value: maxUses ? String(maxUses) : "", placeholder: "1000", hint: "Maximum number of times a license can be used. Leave blank for unlimited." })}
          ${input("Max users", "maxUsers", { type: "number", value: maxUsers ? String(maxUsers) : "", placeholder: "10", hint: "Maximum number of users that can be associated with a license. Leave blank for unlimited." })}
          ${input("Max cores", "maxCores", { type: "number", value: maxCores ? String(maxCores) : "", placeholder: "8", hint: "Maximum total CPU cores across all machines. Leave blank for unlimited." })}
          ${boolSelect("Floating", "floating", boolVal(floating), "When enabled, a license can be used across multiple machines simultaneously.")}
          ${boolSelect("Strict", "strict", boolVal(strict), "When enabled, licenses must have at least 1 machine and cannot exceed their machine/core limits.")}
          ${boolSelect("Require check-in", "requireCheckIn", boolVal(requireCheckIn), "When enabled, licenses must check in at defined intervals to remain valid.")}
          ${boolSelect("Require heartbeat", "requireHeartbeat", boolVal(requireHeartbeat), "When enabled, machines must send periodic heartbeat pings to stay activated.")}
          ${boolSelect("Protected", "protected", boolVal(protectedVal), "When enabled, users cannot create or manage licenses under this policy themselves.")}
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5" data-tooltip="Cryptographic signing scheme for license keys. Used for offline license verification.">Scheme<span class="text-gray-400 dark:text-gray-500 text-xs font-normal ml-1">(optional)</span></label>
            <select name="scheme" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white focus:border-transparent outline-none">
              <option value="" ${!scheme ? 'selected' : ''}>Default (none)</option>
              <option value="ED25519_SIGN" ${scheme === 'ED25519_SIGN' ? 'selected' : ''}>Ed25519 Sign</option>
              <option value="RSA_2048_PKCS1_PSS_SIGN_V2" ${scheme === 'RSA_2048_PKCS1_PSS_SIGN_V2' ? 'selected' : ''}>RSA 2048 PKCS1 PSS Sign</option>
              <option value="RSA_2048_PKCS1_SIGN_V2" ${scheme === 'RSA_2048_PKCS1_SIGN_V2' ? 'selected' : ''}>RSA 2048 PKCS1 Sign</option>
              <option value="RSA_2048_JWT_RS256" ${scheme === 'RSA_2048_JWT_RS256' ? 'selected' : ''}>RSA 2048 JWT RS256</option>
            </select>
          </div>
          ${input("Description", "description", { rows: 2, value: desc, hint: "Internal notes about this policy. Stored in metadata and not exposed to end-users." })}
          <div class="flex flex-wrap gap-3">
            <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Save Changes</button>
            ${ghostBtn(`/v/policy/${id}`, "Cancel")}
          </div>
        </form>`), `/v/edit-policy/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/license/:id", async ({ params: { id } }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const license = await getLicense(id);
      if (!license) return err("License not found.");
      const key = readString(license, "key");
      const name = readString(license, "name");
      const status = readString(license, "status");
      const expiry = readString(license, "expiry");
      const created = readString(license, "created");
      const updated = readString(license, "updated");
      const lastValidated = readString(license, "lastValidated");
      const lastCheckIn = readString(license, "lastCheckIn");
      const nextCheckIn = readString(license, "nextCheckIn");
      const uses = readNumber(license, "uses") ?? 0;
      const maxUses = readNumber(license, "maxUses");
      const maxMachines = readNumber(license, "maxMachines");
      const maxCores = readNumber(license, "maxCores");
      const maxUsers = readNumber(license, "maxUsers");
      const floating = readBool(license, "floating");
      const strict = readBool(license, "strict");
      const protectedAttr = readBool(license, "protected");
      const requireHeartbeat = readBool(license, "requireHeartbeat");
      const requireCheckIn = readBool(license, "requireCheckIn");
      const suspended = readBool(license, "suspended");
      const version = readString(license, "version");
      const scheme = readString(license, "scheme");
      const metadata = readNested(license, "metadata");
      const productId = readRelId(license, "product");
      const policyId = readRelId(license, "policy");
      const machineCount = readRelCount(license, "machines");
      const userIds = readUserIds(license);
      const userRecords = await Promise.all(userIds.map((uid) => getUser(uid)));
      const owners = userRecords
        .map((u, i) => u ? { id: u.id, email: readString(u, "email"), firstName: readString(u, "firstName"), lastName: readString(u, "lastName") } : null)
        .filter((u): u is { id: string; email: string; firstName: string; lastName: string } => u !== null);
      const productName = productId ? readStringOr(await getProduct(productId), "name", "") : "";
      const policyName = policyId ? readStringOr(await getPolicy(policyId), "name", "") : "";
      const [licenseEnts, allEnts] = await Promise.all([
        getLicenseEntitlements(id).catch(() => [] as KgResource[]),
        getEntitlements().catch(() => [] as KgResource[]),
      ]);
      const licEntItems = Array.isArray(licenseEnts) ? licenseEnts : [];
      const allEntItems = Array.isArray(allEnts) ? allEnts : [];
      const licEntIds = new Set(licEntItems.map((e) => e.id));
      const attachableEnts = allEntItems.filter((e) => !licEntIds.has(e.id));
      const actions = `${ghostBtn(`/v/edit-license/${id}`, "Edit")} ${suspended
        ? `<button data-on:click="${'@'}post('/api/licenses/${id}/reinstate')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-md hover:bg-emerald-200 dark:hover:bg-emerald-900/50 transition-colors">Reinstate</button>`
        : `<button data-on:click="${'@'}post('/api/licenses/${id}/suspend')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 rounded-md hover:bg-orange-200 dark:hover:bg-orange-900/50 transition-colors">Suspend</button>`}
        <button data-on:click="${'@'}post('/api/licenses/${id}/renew')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">Renew</button>
        <button data-on:click="${'@'}post('/api/licenses/${id}/validate')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">Validate</button>
        <button data-on:click="${'@'}post('/api/licenses/${id}/check-out')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 rounded-md hover:bg-indigo-200 dark:hover:bg-indigo-900/50 transition-colors">Check-out</button>
        <button data-on:click="${'@'}post('/api/licenses/${id}/check-in')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-400 rounded-md hover:bg-cyan-200 dark:hover:bg-cyan-900/50 transition-colors">Check-in</button>
        <button data-on:click="${'@'}post('/api/licenses/${id}/increment-usage')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">+1 Use</button>
        <button data-on:click="${'@'}post('/api/licenses/${id}/decrement-usage')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">-1 Use</button>`;
      return wrap(pageShell("License Details", name, actions, `/v/product/${productId}`, `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-8">
          <div class="p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800">
            <div class="flex items-center gap-2 flex-wrap mb-3">
              <code class="text-sm sm:text-base font-mono font-medium text-gray-900 dark:text-gray-100 break-all">${esc(key || id)}</code>
              ${statusBadge(status || "UNKNOWN")}
              ${suspended ? '<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400">Suspended</span>' : ""}
            </div>
            <div class="flex flex-wrap gap-2">
              <button data-on:click="navigator.clipboard.writeText('${esc(key)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
                Copy Key
              </button>
              <button data-on:click="navigator.clipboard.writeText('${esc(id)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
                Copy ID
              </button>
            </div>
          </div>

          ${owners.length > 0 ? `
          <div class="p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800">
            ${sectionHeading("Assigned Users")}
            <div class="space-y-2">
              ${owners.map((o) => `<a href="/v/users/${esc(o.id)}" class="flex items-center gap-3 p-2.5 -mx-2.5 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                <div class="w-8 h-8 rounded-full bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center flex-shrink-0">
                  <span class="text-xs font-semibold text-gray-600 dark:text-gray-300">${esc((o.firstName || o.email || "?")[0]?.toUpperCase() ?? "?")}</span>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="text-sm font-medium truncate">${esc([o.firstName, o.lastName].filter((s) => s).join(" ") || o.email || "Unnamed")}</div>
                  <div class="text-xs text-gray-500 dark:text-gray-400 truncate">${esc(o.email)}</div>
                </div>
                <code class="hidden sm:inline text-xs font-mono text-gray-400">${esc(o.id.substring(0, 8))}\u2026</code>
              </a>`).join("")}
            </div>
          </div>` : ""}

          <div class="p-5 sm:p-6 space-y-0">
            ${sectionHeading("Details")}
            ${row("Status", statusBadge(status || "UNKNOWN"))}
            ${row("Expiry", fmt(expiry))}
            ${row("Created", fmtDt(created))}
            ${row("Updated", fmtDt(updated))}
            ${row("Last Validated", fmtDt(lastValidated))}
            ${lastCheckIn ? row("Last Check-in", fmtDt(lastCheckIn)) : ""}
            ${nextCheckIn ? row("Next Check-in", fmtDt(nextCheckIn)) : ""}
          </div>

          <div class="p-5 sm:p-6 pt-0 space-y-0">
            ${sectionHeading("Limits")}
            ${row("Machines", `${machineCount}${maxMachines != null ? ` / ${maxMachines}` : ""}`)}
            ${row("Uses", `${uses}${maxUses != null ? ` / ${maxUses}` : ""}`)}
            ${maxCores != null ? row("Max Cores", String(maxCores)) : ""}
            ${maxUsers != null ? row("Max Users", String(maxUsers)) : ""}
            ${row("Floating", floating ? "Yes" : "No")}
            ${row("Strict", strict ? "Yes" : "No")}
            ${row("Protected", protectedAttr ? "Yes" : "No")}
            ${row("Require Heartbeat", requireHeartbeat ? "Yes" : "No")}
            ${row("Require Check-in", requireCheckIn ? "Yes" : "No")}
          </div>

          <div class="p-5 sm:p-6 pt-0">
            ${sectionHeading("Entitlements")}
            ${licEntItems.length > 0 ? `
            <div class="flex flex-wrap gap-1.5 mb-3">
              ${licEntItems.map((e) => `
                <span class="inline-flex items-center gap-1.5 px-2 py-1 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  ${esc(readString(e, "name") || readString(e, "code") || e.id)}
                  <button data-on:click="${'@'}delete('/api/licenses/${id}/entitlements/${e.id}')" class="hover:text-red-500" title="Detach">✕</button>
                </span>`).join("")}
            </div>` : `<p class="text-sm text-gray-400 mb-3">No entitlements attached.</p>`}
            ${attachableEnts.length > 0 ? `
            <form data-on:submit="${'@'}post('/api/licenses/${id}/entitlements')" class="flex gap-2">
              <select name="entitlementId" required class="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
                <option value="">Attach entitlement…</option>
                ${attachableEnts.map((e) => `<option value="${e.id}">${esc(readString(e, "name") || readString(e, "code") || e.id)}</option>`).join("")}
              </select>
              <button type="submit" class="px-3 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm rounded-lg">Attach</button>
            </form>` : ""}
          </div>

          ${isObject(metadata) && Object.keys(metadata).length > 0 ? `
          <div class="p-5 sm:p-6 pt-0">
            ${sectionHeading("Metadata")}
            <pre class="text-xs font-mono text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 rounded-lg p-4 overflow-x-auto">${esc(JSON.stringify(metadata, null, 2))}</pre>
          </div>` : ""}

          <div class="p-5 sm:p-6 pt-0 space-y-0">
            ${sectionHeading("Identifiers")}
            ${row("ID", `<code class="text-xs font-mono">${esc(id)}</code>`)}
            ${version ? row("Version", esc(version)) : ""}
            ${scheme ? row("Scheme", esc(scheme)) : ""}
            ${row("Product", productId ? `<a href="/v/product/${esc(productId)}" class="text-blue-600 dark:text-blue-400 hover:underline">${esc(productName || productId)}</a>` : "\u2014")}
            ${row("Policy", policyId ? `<a href="/v/policy/${esc(policyId)}" class="text-blue-600 dark:text-blue-400 hover:underline">${esc(policyName || policyId)}</a>` : "\u2014")}
            ${row("Users", String(owners.length))}
            ${row("Machines", String(machineCount))}
      `), `/v/license/${id}`);
    } catch (e: any) { return err(e.message); }
  })
  .get("/v/edit-license/:id", async ({ params: { id } }) => {
    try {
      const license = await getLicense(id);
      if (!license) return err("License not found.");
      const name = readString(license, "name");
      const desc = readString(license, "metadata.description") || readString(license, "description");
      const expiry = readString(license, "expiry");
      const maxMachines = readNumber(license, "maxMachines");
      const maxUses = readNumber(license, "maxUses");
      const maxUsers = readNumber(license, "maxUsers");
      const maxCores = readNumber(license, "maxCores");
      const floating = readBool(license, "floating");
      const strict = readBool(license, "strict");
      const protectedVal = readBool(license, "protected");
      const requireHeartbeat = readBool(license, "requireHeartbeat");
      const requireCheckIn = readBool(license, "requireCheckIn");
      const scheme = readString(license, "scheme");
      const meta = readNested(license, "metadata");
      const privacyPolicy = isObject(meta) && "privacyPolicy" in meta ? String(meta.privacyPolicy) : "";
      const termsOfService = isObject(meta) && "termsOfService" in meta ? String(meta.termsOfService) : "";
      return wrap(formPage(`/v/license/${id}`, "Edit License", "Update license details.", `
        <form data-on:submit="${'@'}patch('/api/licenses/${id}')" class="space-y-5">
          ${input("Name", "name", { value: name, placeholder: "Optional display name" })}
          ${input("Notes", "description", { rows: 2, value: desc, placeholder: "Internal notes" })}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${input("Expiry (ISO)", "expiry", { type: "datetime-local", value: expiry ? expiry.replace("Z", "").replace("T", "T") : "", placeholder: "2026-12-31T23:59" })}
            ${input("Max Machines", "maxMachines", { type: "number", value: maxMachines !== null && maxMachines !== undefined ? String(maxMachines) : "", placeholder: "1", min: "0" })}
            ${input("Max Uses", "maxUses", { type: "number", value: maxUses !== null && maxUses !== undefined ? String(maxUses) : "", placeholder: "0 = unlimited", min: "0" })}
            ${input("Max Users", "maxUsers", { type: "number", value: maxUsers !== null && maxUsers !== undefined ? String(maxUsers) : "", placeholder: "0 = unlimited", min: "0" })}
            ${input("Max Cores", "maxCores", { type: "number", value: maxCores !== null && maxCores !== undefined ? String(maxCores) : "", placeholder: "0 = unlimited", min: "0" })}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${boolSelect("Floating", "floating", floating ? "true" : "false", "Allow multiple concurrent machines")}
            ${boolSelect("Strict", "strict", strict ? "true" : "false", "Enforce machine/core limits strictly")}
            ${boolSelect("Protected", "protected", protectedVal ? "true" : "false", "Prevent user license management")}
            ${boolSelect("Require Heartbeat", "requireHeartbeat", requireHeartbeat ? "true" : "false", "Machines must send periodic heartbeats")}
            ${boolSelect("Require Check-in", "requireCheckIn", requireCheckIn ? "true" : "false", "Licenses must check in periodically")}
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Scheme</label>
            <select name="scheme" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white focus:border-transparent outline-none">
              <option value="" ${!scheme ? "selected" : ""}>Default (none)</option>
              <option value="ED25519_SIGN" ${scheme === "ED25519_SIGN" ? "selected" : ""}>Ed25519 Sign</option>
              <option value="RSA_2048_PKCS1_PSS_SIGN_V2" ${scheme === "RSA_2048_PKCS1_PSS_SIGN_V2" ? "selected" : ""}>RSA 2048 PKCS1 PSS Sign</option>
              <option value="RSA_2048_PKCS1_SIGN_V2" ${scheme === "RSA_2048_PKCS1_SIGN_V2" ? "selected" : ""}>RSA 2048 PKCS1 Sign</option>
              <option value="RSA_2048_JWT_RS256" ${scheme === "RSA_2048_JWT_RS256" ? "selected" : ""}>RSA 2048 JWT RS256</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Privacy Policy URL</label>
            <input name="privacyPolicy" value="${privacyPolicy || ""}" placeholder="https://..." class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Terms of Service URL</label>
            <input name="termsOfService" value="${termsOfService || ""}" placeholder="https://..." class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none" />
          </div>
          <div class="flex flex-wrap gap-3">
            <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Save Changes</button>
            ${ghostBtn(`/v/license/${id}`, "Cancel")}
          </div>
        </form>`), `/v/edit-license/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/users", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const product = typeof query.product === "string" ? query.product : "";
      const status = typeof query.status === "string" ? query.status : "";
      const q = typeof query.q === "string" ? query.q : "";
      const [products, policies, licenses] = await Promise.all([
        getProducts(),
        getPolicies(),
        getLicenses({
          productId: product || undefined,
          status: status || undefined,
          q: q || undefined,
          include: "product,policy",
        }),
      ]);
      const prodName = (id: string) => {
        const p = products.find((x) => x.id === id);
        return p ? readString(p, "name") : id;
      };
      const polName = (id: string) => {
        const p = policies.find((x) => x.id === id);
        return p ? readString(p, "name") : id;
      };
      const opt = (val: string, label: string, sel: string) =>
        `<option value="${esc(val)}" ${val === sel ? "selected" : ""}>${esc(label)}</option>`;
      const filters = `
        <form data-on:submit.prevent="@get('/v/users?' + new URLSearchParams(new FormData(event.currentTarget)).toString())" class="flex flex-wrap items-end gap-3 mb-6 sm:mb-8">
          <div>
            <label class="block text-xs font-medium text-gray-500 mb-1">Product</label>
            <select name="product" data-on:change="@get('/v/users?product=' + encodeURIComponent(event.target.value))" class="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <option value="">All products</option>
              ${products.map((p) => opt(p.id, readString(p, "name"), product))}
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium text-gray-500 mb-1">Status</label>
            <select name="status" data-on:change="@get('/v/users?status=' + encodeURIComponent(event.target.value))" class="px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <option value="">All statuses</option>
              ${opt("ACTIVE", "Active", status)}
              ${opt("SUSPENDED", "Suspended", status)}
              ${opt("EXPIRED", "Expired", status)}
              ${opt("INACTIVE", "Inactive", status)}
            </select>
          </div>
          <div class="flex-1 min-w-[180px]">
            <label class="block text-xs font-medium text-gray-500 mb-1">Search</label>
            <input name="q" value="${esc(q)}" placeholder="key, email, id" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white outline-none" />
          </div>
          <a href="#" data-on:click="@get('/v/users')" class="px-3 py-2 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">Clear</a>
        </form>`;
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Licenses</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">${licenses.length} license${licenses.length !== 1 ? "s" : ""}${product || status || q ? " \u00b7 filtered" : ""}</p>
              </div>
              ${btn("/v/create-license", "+ New License")}
            </div>
            ${filters}
            ${licenses.length > 0 ? `
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="text-left text-xs font-medium text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-800">
                      <th class="pb-3 px-4">Email</th>
                      <th class="pb-3 px-4">License Key</th>
                      <th class="pb-3 px-4">Product</th>
                      <th class="pb-3 px-4">Policy</th>
                      <th class="pb-3 px-4">Status</th>
                      <th class="pb-3 px-4">Privacy / Terms</th>
                      <th class="pb-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200 dark:divide-gray-800">
                    ${licenses.map((lic) => {
                      const meta = readNested(lic, "metadata");
                      const email = readString(lic, "email") || (meta && typeof meta === "object" && "email" in meta ? String(meta.email) : "");
                      const key = readString(lic, "key");
                      const status = readString(lic, "status");
                      const pid = readRelId(lic, "product");
                      const polId = readRelId(lic, "policy");
                      const privacy = meta && typeof meta === "object" && "privacyPolicy" in meta ? String(meta.privacyPolicy) : "";
                      const terms = meta && typeof meta === "object" && "termsOfService" in meta ? String(meta.termsOfService) : "";
                      return `
                        <tr class="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                          <td class="py-3 px-4">${esc(email)}</td>
                          <td class="py-3 px-4 font-mono text-xs">${esc(key)}</td>
                          <td class="py-3 px-4">${esc(prodName(pid))}</td>
                          <td class="py-3 px-4">${esc(polName(polId))}</td>
                          <td class="py-3 px-4">${statusBadge(status)}</td>
                          <td class="py-3 px-4 text-xs text-gray-500 dark:text-gray-400 max-w-xs truncate">${esc([privacy, terms].filter(Boolean).join(" · ")) || "—"}</td>
                          <td class="py-3 px-4 text-right">
                            <a href="/v/license/${lic.id}" class="text-blue-600 dark:text-blue-400 hover:underline text-sm">View</a>
                          </td>
                        </tr>`;
                    }).join("")}
                  </tbody>
                </table>
              </div>
            ` : `<div class="text-center py-16 text-gray-400"><p class="text-sm">No licenses found.</p></div>`}
          </div>
        </div>`, "/v/users");
    } catch (e: any) { return err(e.message); }
  })


  .get("/v/users/:id", async ({ params: { id } }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const user = await getUser(id);
      if (!user) return err("User not found.");
      const email = readString(user, "email");
      const firstName = readString(user, "firstName");
      const lastName = readString(user, "lastName");
      const role = readString(user, "role") || "user";
      const banned = readBool(user, "banned") === true;
      const created = readString(user, "created");
      const name = [firstName, lastName].filter((s) => s !== "").join(" ") || email || "Unnamed";
      const licenses = await getLicenses({ userId: id });
      const actions = `${ghostBtn(`/v/edit-user/${id}`, "Edit")} ${banned
        ? `<button data-on:click="@post('/api/users/${id}/unban')" class="px-3 py-1.5 text-xs font-medium bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 rounded-md">Unban</button>`
        : `<button data-on:click="@post('/api/users/${id}/ban')" class="px-3 py-1.5 text-xs font-medium bg-orange-100 dark:bg-orange-900/30 text-orange-700 rounded-md">Ban</button>`}`;
      return wrap(pageShell(name, email, actions, "/v/accounts", `
        <div class="mb-8 sm:mb-10">${copyBlock(id, "User ID")}</div>
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <div class="space-y-0">
            ${row("Email", `<a href="mailto:${esc(email)}" class="text-blue-600 dark:text-blue-400 hover:underline">${esc(email)}</a>`)}
            ${row("First name", esc(firstName || "—"))}
            ${row("Last name", esc(lastName || "—"))}
            ${row("Role", esc(role))}
            ${row("Status", banned ? statusBadge("BANNED") : statusBadge("ACTIVE"))}
            ${row("Created", fmtDt(created))}
          </div>
        </div>
        ${sectionHeading("Licenses")}
        <div class="space-y-2.5">
          ${licenses.length > 0 ? licenses.map(licenseCard).join("") : `<div class="text-center py-10 text-gray-400 text-sm">No licenses assigned.</div>`}
        </div>
        ${deleteConfirm("user", id, email || id, `/api/users/${id}`, "/v/accounts")}
      `), `/v/users/${id}`);
    } catch (e: any) { return err(e.message); }
  })
  .get("/v/create-user", () => {
    return wrap(formPage("/v/accounts", "New User", "Create a new Keygen end user.", `
      <form data-on:submit="${'@'}post('/api/users')" class="space-y-5">
        ${input("Email", "email", { type: "email", required: true, placeholder: "user@example.com" })}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          ${input("First name", "firstName", { placeholder: "John" })}
          ${input("Last name", "lastName", { placeholder: "Doe" })}
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Role</label>
          <select name="role" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
            <option value="user">User</option>
            <option value="admin">Admin</option>
            <option value="developer">Developer</option>
            <option value="sales-agent">Sales agent</option>
            <option value="support-agent">Support agent</option>
          </select>
        </div>
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create User</button>
      </form>`), "/v/create-user");
  })

  .get("/v/edit-user/:id", async ({ params: { id } }) => {
    try {
      const u = await getUser(id);
      if (!u) return err("User not found.");
      const email = readString(u, "email");
      const firstName = readString(u, "firstName");
      const lastName = readString(u, "lastName");
      const role = readString(u, "role") || "user";
      return wrap(formPage(`/v/users/${id}`, "Edit User", "Update user details.", `
        <form data-on:submit="${'@'}patch('/api/users/${id}')" class="space-y-5">
          ${input("Email", "email", { type: "email", required: true, value: email })}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${input("First name", "firstName", { value: firstName })}
            ${input("Last name", "lastName", { value: lastName })}
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Role</label>
            <select name="role" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              ${["user", "admin", "developer", "sales-agent", "support-agent"].map((r) =>
                `<option value="${r}" ${role === r ? "selected" : ""}>${r}</option>`).join("")}
            </select>
          </div>
          ${input("New password", "password", { type: "password", placeholder: "Leave blank to keep current password", hint: "Admin-set password (protected attribute). Resets the user's tokens." })}
          <div class="flex flex-wrap gap-3">
            <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Save Changes</button>
            ${ghostBtn(`/v/users/${id}`, "Cancel")}
          </div>
        </form>`), `/v/edit-user/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/entitlements", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const data = await getEntitlements();
      const items = Array.isArray(data) ? data : [];
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Entitlements</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Features that can be attached to policies and licenses</p>
              </div>
              ${btn("/v/create-entitlement", "+ New Entitlement")}
            </div>
            ${items.length > 0
              ? `<div class="space-y-2.5">${items.map(entitlementCard).join("")}</div>`
              : `<div class="text-center py-16 text-gray-400"><p class="text-sm">No entitlements yet.</p></div>`}
          </div>
        </div>`, "/v/entitlements");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-entitlement", () => {
    return wrap(formPage("/v/entitlements", "New Entitlement", "Define a feature that can be attached to policies or licenses.", `
      <form data-on:submit="${'@'}post('/api/entitlements')" class="space-y-5">
        ${input("Name", "name", { required: true, placeholder: "Pro Features" })}
        ${input("Code", "code", { required: true, placeholder: "PRO_FEATURES", hint: "Unique uppercase identifier, e.g. PRO_FEATURES" })}
        ${input("Description", "description", { rows: 2, placeholder: "Optional description (stored in metadata)" })}
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create Entitlement</button>
      </form>`), "/v/create-entitlement");
  })

  .get("/v/webhooks", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const data = await getWebhooks();
      const items = Array.isArray(data) ? data : [];
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Webhooks</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Receive event notifications via HTTP callbacks</p>
              </div>
              ${btn("/v/create-webhook", "+ New Webhook")}
            </div>
            ${items.length > 0
              ? `<div class="space-y-2.5">${items.map(webhookCard).join("")}</div>`
              : `<div class="text-center py-16 text-gray-400"><p class="text-sm">No webhooks configured.</p></div>`}
          </div>
        </div>`, "/v/webhooks");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-webhook", () => {
    const commonEvents = ["license.created", "license.updated", "license.deleted", "machine.created", "machine.deleted", "user.created", "user.updated"];
    return wrap(formPage("/v/webhooks", "New Webhook", "Configure an HTTP endpoint to receive event notifications.", `
      <form data-on:submit="${'@'}post('/api/webhooks')" class="space-y-5">
        ${input("URL", "url", { type: "url", required: true, placeholder: "https://example.com/webhook" })}
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Events</label>
          <div class="space-y-2 border border-gray-200 dark:border-gray-700 rounded-lg p-3 max-h-64 overflow-y-auto">
            ${commonEvents.map(e => `
              <label class="flex items-center gap-2 text-sm">
                <input type="checkbox" name="events" value="${e}" class="rounded border-gray-300 dark:border-gray-600">
                <code class="text-xs font-mono">${e}</code>
              </label>
            `).join("")}
          </div>
          <p class="text-xs text-gray-500 mt-1">Select one or more events to subscribe to</p>
        </div>
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create Webhook</button>
      </form>`), "/v/create-webhook");
  })

  .get("/v/tokens", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const items = await getTokens();
      const adminTokens = items.filter((t) => readString(t, "kind") === "admin-token");
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Admin Tokens</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage API tokens for server-to-server authentication</p>
              </div>
              ${btn("/v/create-token", "+ New Token")}
            </div>
            ${adminTokens.length > 0
              ? `<div class="space-y-2.5">${adminTokens.map(tokenCard).join("")}</div>`
              : `<div class="text-center py-16 text-gray-400"><p class="text-sm">No admin tokens yet.</p></div>`}
          </div>
        </div>`, "/v/tokens");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/token/:id", async ({ params: { id } }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const items = await getTokens();
      const token = items.find((t) => t.id === id);
      if (!token) return err("Token not found.");
      const name = readString(token, "name");
      const kind = readString(token, "kind");
      const created = readString(token, "created");
      const expiry = readString(token, "expiry");
      const actions = `<button data-on:click="${'@'}post('/api/tokens/${id}/regenerate')" class="px-3.5 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Regenerate</button>`;
      return wrap(pageShell(name || "Admin Token", kind, actions, "/v/tokens", `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <div class="space-y-0">
            ${row("Name", esc(name))}
            ${row("Kind", esc(kind))}
            ${row("Created", fmtDt(created))}
            ${row("Expires", expiry ? fmt(expiry) : "Never")}
          </div>
          <div class="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">${copyBlock(id, "Token ID")}</div>
        </div>
        ${deleteConfirm("token", id, name || id, `/api/tokens/${id}`, `/v/tokens`)}
      `), `/v/token/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-token", () => {
    return wrap(formPage("/v/tokens", "New Admin Token", "Generate a new admin API token. The token value will be shown only once.", `
      <form data-on:submit="${'@'}post('/api/tokens')" class="space-y-5">
        ${input("Name", "name", { required: true, placeholder: "e.g. Production Server" })}
        <div class="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 text-sm text-amber-700 dark:text-amber-400">
          <strong>Important:</strong> After creation, copy the token immediately. Keygen will not show it again.
        </div>
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Generate Token</button>
      </form>`), "/v/create-token");
  })

  .get("/v/settings", async () => {
    let envArr: KgResource[] = [];
    try {
      const envs = await getEnvironments();
      envArr = Array.isArray(envs) ? envs : [];
    } catch {}
    const { is2faEnabled, is2faEnabledByEnv } = await import("../auth/twofa");
    const twoFaFlag = is2faEnabledByEnv();
    const twoFaActive = is2faEnabled();
    const secretSet = !!process.env.ADMIN_2FA_SECRET;
    const actions = [
      { url: "/v/products", title: "Products", desc: "Manage products, policies, and licenses" },
      { url: "/v/accounts", title: "Users", desc: "Manage end users" },
      { url: "/v/entitlements", title: "Entitlements", desc: "Manage feature entitlements" },
      { url: "/v/webhooks", title: "Webhooks", desc: "Manage event notification endpoints" },
      { url: "/v/tokens", title: "Admin Tokens", desc: "Manage API tokens for authentication" },
    ];
    return wrap(`
      <div class="min-h-full">
        <div class="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <div class="mb-6 sm:mb-10">
            <h2 class="text-lg sm:text-xl font-semibold">Settings</h2>
            <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Keygen.sh account and server configuration</p>
          </div>

          <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-6">
            <div class="px-5 py-4 border-b border-gray-100 dark:border-gray-800">${sectionHeading("Account")}</div>
            <div class="px-5 py-2">
              ${row("Account ID", `<code class="text-xs font-mono">${esc(process.env.KEYGEN_ACCOUNT_ID || "\u2014")}</code>`)}
              ${row("Admin user", esc(process.env.KEYGEN_ACCOUNT_EMAIL || "\u2014"))}
            </div>
          </div>

          <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-6">
            <div class="px-5 py-4 border-b border-gray-100 dark:border-gray-800">${sectionHeading("Two-factor auth (2FA)")}</div>
            <div class="px-5 py-2">
              ${row("ADMIN_2FA_ENABLED", twoFaFlag ? `<span class="text-emerald-600 font-medium">true</span>` : `<span class="text-gray-500">false</span>`)}
              ${row("2FA active", twoFaActive ? `<span class="text-emerald-600 font-medium">Yes — password then 2FA code</span>` : `<span class="text-gray-500">No</span>`)}
              ${row("Secret", secretSet ? "Set via ADMIN_2FA_SECRET" : (twoFaFlag ? "Missing — set ADMIN_2FA_SECRET" : "—"))}
            </div>
            <div class="px-5 py-4 text-xs text-gray-500 border-t border-gray-100 dark:border-gray-800 space-y-1">
              <p>Toggle in <code class="bg-gray-100 dark:bg-gray-800 px-1 rounded">.env</code> then restart:</p>
              <pre class="bg-gray-50 dark:bg-gray-800/50 rounded-lg p-3 font-mono text-xs overflow-x-auto">ADMIN_2FA_ENABLED=true
ADMIN_2FA_SECRET=your-base32-secret</pre>
              <p>Set <code class="bg-gray-100 dark:bg-gray-800 px-1 rounded">ADMIN_2FA_ENABLED=false</code> to turn 2FA off (secret can stay in env).</p>
            </div>
          </div>

          <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-6">
            <div class="px-5 py-4 border-b border-gray-100 dark:border-gray-800">${sectionHeading("Environments")}</div>
            <div class="divide-y divide-gray-100 dark:divide-gray-800">
              ${envArr.length > 0
                ? envArr.map((e) => {
                    const name = readString(e, "name");
                    const platform = readString(e, "platform");
                    return `<div class="px-5 py-3 flex items-center gap-3">
                      <div class="w-2 h-2 rounded-full ${e.id === process.env.KEYGEN_ACCOUNT_ID ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600'}"></div>
                      <div class="flex-1 min-w-0">
                        <div class="text-sm font-medium">${esc(name || e.id)}</div>
                        <div class="text-xs text-gray-500 font-mono truncate">${esc(e.id)}</div>
                      </div>
                      <span class="text-xs text-gray-500">${esc(platform)}</span>
                    </div>`;
                  }).join("")
                : `<div class="px-5 py-6 text-center text-sm text-gray-400">No environments found</div>`}
            </div>
          </div>

          <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-6">
            <div class="px-5 py-4 border-b border-gray-100 dark:border-gray-800">${sectionHeading("Connection")}</div>
            <div class="px-5 py-2">
              ${row("API URL", `<code class="text-xs">${esc(process.env.KEYGEN_BASE_URL || "https://api.keygen.sh")}</code>`)}
              ${row("Auth", "HTTP Basic (env-gated)")}
            </div>
          </div>

          <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
            <div class="px-5 py-4 border-b border-gray-100 dark:border-gray-800">${sectionHeading("Quick Actions")}</div>
            <div class="p-3">
              ${actions.map(a => `<a href="#" data-on:click="${'@'}get('${a.url}')" class="block p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-md transition-colors">
                <div class="text-sm font-medium">${esc(a.title)}</div>
                <div class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">${esc(a.desc)}</div>
              </a>`).join("")}
            </div>
          </div>
        </div>
      </div>`, "/v/settings");
  })
  .get("/v/environments", async () => {
    if (!configured) return err("Server is not configured.");
    try {
      const data = await getEnvironments();
      const items = Array.isArray(data) ? data : [];
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">Environments</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Isolated namespaces within your account</p>
              </div>
              ${btn("/v/create-environment", "+ New Environment")}
            </div>
            ${items.length > 0
              ? `<div class="space-y-2.5">
                  ${items.map((e) => {
                    const name = readString(e, "name");
                    const code = readString(e, "code");
                    const strategy = readString(e, "isolationStrategy");
                    return `<div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 px-4 py-3.5 flex items-center gap-3">
                      <div class="w-9 h-9 rounded-lg bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center flex-shrink-0">
                        <svg class="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"/></svg>
                      </div>
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="font-medium text-sm">${esc(name)}</span>
                          <code class="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500">${esc(code)}</code>
                          ${strategy ? `<span class="px-1.5 py-0.5 rounded text-xs ${strategy === "SHARED" ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700" : "bg-gray-100 dark:bg-gray-800 text-gray-600"}">${esc(strategy)}</span>` : ""}
                        </div>
                        <p class="text-xs text-gray-400 font-mono mt-0.5 truncate">${esc(e.id)}</p>
                      </div>
                      <div class="flex items-center gap-1.5 flex-shrink-0">
                        ${ghostBtn(`/v/edit-environment/${e.id}`, "Edit")}
                        ${copyBtn(e.id, "Copy ID")}
                      </div>
                    </div>`;
                  }).join("")}
                </div>`
              : `<div class="text-center py-16 text-gray-400"><p class="text-sm">No environments yet.</p></div>`}
          </div>
        </div>`, "/v/environments");
    } catch (e: any) { return eeUnavailable(e, "Environments", "Environments are a Keygen Enterprise (EE) feature."); }
  })

  .get("/v/create-environment", () => {
    return wrap(formPage("/v/environments", "New Environment", "Create an isolated namespace for resources.", `
      <form data-on:submit="${'@'}post('/api/environments')" class="space-y-5">
        ${input("Name", "name", { required: true, placeholder: "Production" })}
        ${input("Code", "code", { required: true, placeholder: "prod", hint: "Unique lowercase code used in the Keygen-Environment header" })}
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Isolation strategy</label>
          <select name="isolationStrategy" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
            <option value="ISOLATED">Isolated (default)</option>
            <option value="SHARED">Shared</option>
          </select>
        </div>
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create Environment</button>
      </form>`), "/v/create-environment");
  })

  .get("/v/edit-environment/:id", async ({ params: { id } }) => {
    try {
      const env = parseResource(await getEnvironment(id));
      if (!env) return err("Not found.");
      const name = readString(env, "name");
      const code = readString(env, "code");
      const strategy = readString(env, "isolationStrategy");
      return wrap(formPage(`/v/environments`, "Edit Environment", "", `
        <form data-on:submit="${'@'}patch('/api/environments/${id}')" class="space-y-5">
          ${input("Name", "name", { required: true, value: name })}
          ${input("Code", "code", { required: true, value: code })}
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Isolation strategy</label>
            <select name="isolationStrategy" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm">
              <option value="ISOLATED" ${strategy === "ISOLATED" ? "selected" : ""}>Isolated</option>
              <option value="SHARED" ${strategy === "SHARED" ? "selected" : ""}>Shared</option>
            </select>
          </div>
          <div class="flex flex-wrap gap-3">
            <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg">Save</button>
            ${ghostBtn("/v/environments", "Cancel")}
          </div>
        </form>
        ${deleteConfirm("environment", id, name || id, `/api/environments/${id}`, "/v/environments")}
      `), `/v/edit-environment/${id}`);
    } catch (e: any) { return eeUnavailable(e, "Environments", "Environments are a Keygen Enterprise (EE) feature."); }
  })
  .get("/v/releases", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    const productId = query.product as string | undefined;
    try {
      const [products, releases] = await Promise.all([
        getProducts(),
        getReleases(productId),
      ]);
      const productItems = Array.isArray(products) ? products : [];
      const releaseItems = Array.isArray(releases) ? releases : [];
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">${productId ? "Releases" : "All Releases"}</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">${productId ? "Manage releases for this product" : "Manage all releases across products"}</p>
              </div>
              ${btn(productId ? `/v/create-release?product=${productId}` : "/v/create-release", "+ New Release")}
            </div>

            ${productItems.length > 1 && !productId ? `
            <div class="mb-4 flex flex-wrap gap-2">
              ${productItems.map(p => `
                <a href="/v/releases?product=${p.id}" class="px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${productId === p.id ? "bg-blue-600 text-white" : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"}">
                  ${esc(readString(p, "name"))}
                </a>
              `).join("")}
            </div>` : ""}

            ${releaseItems.length > 0
              ? `<div class="space-y-2.5">${releaseItems.map(releaseCard).join("")}</div>`
              : `<div class="text-center py-16 text-gray-400"><p class="text-sm">No releases yet. <a href="${productId ? `/v/create-release?product=${productId}` : "/v/create-release"}" class="text-blue-600 dark:text-blue-400 hover:underline">Create one</a></p></div>`}
          </div>
        </div>`, "/v/releases");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/release/:id", async ({ params: { id }, query }) => {
    if (!configured) return err("Server is not configured.");
    const productId = query.product as string | undefined;
    try {
      const [release, artifacts] = await Promise.all([
        getRelease(id, productId),
        getArtifacts(id),
      ]);
      if (!release) return err("Release not found.");
      const artifactItems = Array.isArray(artifacts) ? artifacts : [];
      const name = readStringOr(release, "name", "Unnamed Release");
      const version = readStringOr(release, "version", "0.0.0");
      const status = readStringOr(release, "status", "DRAFT");
      const channel = readStringOr(release, "channel", "stable");
      const tag = readStringOr(release, "tag", "");
      const description = readStringOr(release, "description", "");
      const created = readString(release, "created");
      const updated = readString(release, "updated");
      const backdated = readString(release, "backdated");
      const yanked = readString(release, "yanked");
      const semver = readAttr(release, "semver");
      const metadata = readAttr(release, "metadata");
      const prodId = readRelId(release, "product");
      const pkgId = readRelId(release, "package");
      const canUpgrade = status === "PUBLISHED";

      return wrap(pageShell(`${name} v${version}`, `Channel: ${channel} • ${status}`, "", `/v/releases${productId ? `?product=${productId}` : ""}`, `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6">
            <div>
              <h3 class="text-lg font-semibold">${esc(name)}</h3>
              <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">Version ${esc(version)} • Channel: ${esc(channel)}</p>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 text-xs font-medium rounded ${releaseStatusBadge(status)}">${esc(status)}</span>
              <span class="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">${esc(channel)}</span>
              ${tag ? `<span class="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">Tag: ${esc(tag)}</span>` : ""}
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            ${row("Product ID", `<code class="text-xs font-mono text-gray-500 dark:text-gray-400 break-all">${esc(prodId)}</code>`)}
            ${row("Package ID", `<code class="text-xs font-mono text-gray-500 dark:text-gray-400 break-all">${esc(pkgId || "—")}</code>`)}
            ${row("Created", fmtDt(created))}
            ${row("Updated", fmtDt(updated))}
          </div>
          ${description ? `<div class="mt-4"><h4 class="text-sm font-medium mb-2">Description</h4><p class="text-sm text-gray-600 dark:text-gray-400 whitespace-pre-wrap">${esc(description)}</p></div>` : ""}
          ${semver ? `<div class="mt-4"><h4 class="text-sm font-medium mb-2">SemVer</h4><pre class="bg-gray-50 dark:bg-gray-800 p-3 rounded text-xs overflow-x-auto"><code>${esc(JSON.stringify(semver, null, 2))}</code></pre></div>` : ""}
          ${backdated ? `<div class="mt-2 text-sm text-gray-500 dark:text-gray-400">Backdated: ${fmt(backdated)}</div>` : ""}
          ${yanked ? `<div class="mt-2 text-sm text-red-500 dark:text-red-400">Yanked: ${fmtDt(yanked)}</div>` : ""}
        </div>

        <!-- Actions -->
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <h3 class="text-sm font-semibold mb-4">Actions</h3>
          <div class="flex flex-wrap gap-2">
            ${status === "DRAFT" ? `<button data-on:click="@post('/api/releases/${id}/publish')" class="px-3.5 py-1.5 bg-emerald-600 text-white text-sm font-medium rounded-md hover:bg-emerald-700 transition-colors">Publish</button>` : ""}
            ${status === "PUBLISHED" ? `<button data-on:click="@post('/api/releases/${id}/yank')" class="px-3.5 py-1.5 bg-amber-600 text-white text-sm font-medium rounded-md hover:bg-amber-700 transition-colors">Yank</button>` : ""}
            ${status === "YANKED" ? `<button data-on:click="@post('/api/releases/${id}/publish')" class="px-3.5 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 transition-colors">Republish</button>` : ""}
            ${canUpgrade ? `<a href="/v/upgrade-release/${id}" class="px-3.5 py-1.5 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700 transition-colors">Upgrade</a>` : ""}
            <a href="/v/edit-release/${id}" class="px-3.5 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Edit</a>
            ${deleteConfirm("release", id, name, `/api/releases/${id}`, `/v/releases${productId ? `?product=${productId}` : ""}`)}
          </div>
        </div>

        <!-- Artifacts -->
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6">
          <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-4">
            <h3 class="text-sm font-semibold">Artifacts (${artifactItems.length})</h3>
            <a href="/v/create-artifact?releaseId=${id}" class="px-3 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">+ Upload Artifact</a>
          </div>
          ${artifactItems.length > 0
            ? `<div class="space-y-2.5">${artifactItems.map(a => artifactCard(a)).join("")}</div>`
            : `<div class="text-center py-8 text-gray-400"><p class="text-sm">No artifacts uploaded yet. <a href="/v/create-artifact?releaseId=${id}" class="text-blue-600 dark:text-blue-400 hover:underline">Upload one</a></p></div>`
          }
        </div>
      `), `/v/release/${id}${productId ? `?product=${productId}` : ""}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/artifact/:id", async ({ params: { id } }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const artifact = await getArtifact(id);
      if (!artifact) return err("Artifact not found.");
      const filename = readStringOr(artifact, "filename", "unnamed");
      const filetype = readStringOr(artifact, "filetype", "");
      const filesize = readNumber(artifact, "filesize") ?? 0;
      const platform = readStringOr(artifact, "platform", "");
      const arch = readStringOr(artifact, "arch", "");
      const status = readStringOr(artifact, "status", "WAITING");
      const checksum = readStringOr(artifact, "checksum", "");
      const signature = readStringOr(artifact, "signature", "");
      const created = readString(artifact, "created");
      const updated = readString(artifact, "updated");
      const releaseId = readRelId(artifact, "release");
      const releaseName = releaseId ? readStringOr(await getRelease(releaseId).catch(() => null), "version", "") : "";
      const fmtSize = filesize < 1024 ? `${filesize}B` : filesize < 1024 * 1024 ? `${(filesize / 1024).toFixed(1)}KB` : `${(filesize / 1024 / 1024).toFixed(2)}MB`;
      const statusClass = status === "UPLOADED" ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400"
        : status === "FAILED" ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
        : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400";
      const actions = status === "UPLOADED"
        ? `<a href="${artifactDownloadUrl(id)}" target="_blank" rel="noopener" class="px-3.5 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Download</a>`
        : "";
      return wrap(pageShell(filename, `Artifact ${releaseName ? `v${releaseName} · ` : ""}${releaseId ? `<a href="/v/release/${esc(releaseId)}" class="text-blue-600 dark:text-blue-400 hover:underline">Release</a>` : ""}`, actions, releaseId ? `/v/release/${releaseId}` : "/v/releases", `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <div class="flex items-center gap-2 flex-wrap mb-4">
            <span class="text-lg font-semibold">${esc(filename)}</span>
            <span class="px-2 py-0.5 text-xs font-medium rounded ${statusClass}">${esc(status)}</span>
          </div>
          <div class="space-y-0">
            ${row("Status", `<span class="px-2 py-0.5 text-xs font-medium rounded ${statusClass}">${esc(status)}</span>`)}
            ${row("Filetype", esc(filetype || "—"))}
            ${row("Size", fmtSize || "—")}
            ${row("Platform", esc(platform || "—"))}
            ${row("Arch", esc(arch || "—"))}
            ${row("Created", fmtDt(created))}
            ${row("Updated", fmtDt(updated))}
            ${row("Release", releaseId ? `<a href="/v/release/${esc(releaseId)}" class="text-blue-600 dark:text-blue-400 hover:underline">${esc(releaseName ? `v${releaseName}` : releaseId)}</a>` : "—")}
            ${row("ID", `<code class="text-xs font-mono">${esc(id)}</code> ${copyBtn(id)}`)}
          </div>
          ${checksum ? `<div class="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800"><div class="text-xs text-gray-500 mb-1">SHA-512 checksum</div><code class="text-xs font-mono break-all">${esc(checksum)}</code></div>` : ""}
          ${signature ? `<div class="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800"><div class="text-xs text-gray-500 mb-1">Signature</div><code class="text-xs font-mono break-all">${esc(signature)}</code></div>` : ""}
        </div>
        ${deleteConfirm("artifact", id, filename, `/api/artifacts/${id}`, releaseId ? `/v/release/${releaseId}` : "/v/releases")}
      `), `/v/artifact/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-artifact", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    const releaseId = query.releaseId as string | undefined;
    const release = releaseId ? await getRelease(releaseId).catch(() => null) : null;
    const version = release ? readStringOr(release, "version", "") : "";
    const productId = release ? readRelId(release, "product") : (query.product as string | undefined);
    return wrap(formPage(productId ? `/v/release/${releaseId}` : "/v/releases", "Upload Artifact", releaseId ? `Release v${version}` : "Attach a binary to a release.", `
      <form id="artifact-form" data-on:submit="${'@'}post('/api/artifacts')" class="space-y-5">
        ${releaseId
          ? `<input type="hidden" name="releaseId" value="${esc(releaseId)}">`
          : `<div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Release <span class="text-red-500">*</span></label>
              <select name="releaseId" required class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm">
                <option value="">Select a release…</option>
                ${(await getReleases()).map((r) => `<option value="${r.id}" ${releaseId === r.id ? "selected" : ""}>${esc(readStringOr(r, "name", "Unnamed"))} v${esc(readStringOr(r, "version", ""))} (${esc(readStringOr(r, "channel", "stable"))})</option>`).join("")}
              </select>
            </div>`}
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">File <span class="text-red-500">*</span></label>
          <input id="artifact-file" type="file" name="file" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm" data-on:change="document.getElementById('artifact-filename').value = event.target.files[0] ? event.target.files[0].name : ''">
          <p class="text-xs text-gray-500 mt-1">Choose a file — filename, size, and type are read automatically.</p>
        </div>
        <input type="hidden" id="artifact-filename" name="filename" required>
        ${input("Platform", "platform", { placeholder: "darwin, linux, windows…", hint: "Optional target platform" })}
        ${input("Arch", "arch", { placeholder: "amd64, arm64…", hint: "Optional target architecture" })}
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Upload Artifact</button>
      </form>
      <script>
        (function () {
          var form = document.getElementById('artifact-form');
          if (!form) return;
          form.addEventListener('submit', async function (ev) {
            var fileInput = document.getElementById('artifact-file');
            var file = fileInput && fileInput.files && fileInput.files[0];
            if (!file) {
              window.showToast && showToast('Choose a file to upload first', 'error');
              ev.preventDefault();
              ev.stopPropagation();
              return;
            }
            ev.preventDefault();
            ev.stopPropagation();
            try {
              var fd = new FormData(form);
              var data = {
                releaseId: fd.get('releaseId'),
                filename: fd.get('filename'),
                platform: fd.get('platform') || undefined,
                arch: fd.get('arch') || undefined,
                filetype: (file.name.split('.').pop() || 'bin'),
                filesize: file.size
              };
              var res = await fetch('/api/artifacts/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
              });
              var out = await res.json();
              if (!res.ok || !out.uploadUrl) {
                window.showToast && showToast(out.error || 'Upload failed', 'error');
                return;
              }
              var put = await fetch(out.uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': file.type || 'application/octet-stream' },
                body: file
              });
              if (!put.ok) {
                window.showToast && showToast('File upload failed (S3): ' + put.status, 'error');
                return;
              }
              window.location.href = '/v/release/' + encodeURIComponent(fd.get('releaseId'));
            } catch (e) {
              window.showToast && showToast(String(e && e.message || e), 'error');
            }
          });
        })();
      </script>`), "/v/create-artifact");
  })

  .get("/v/create-release", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    const productId = query.product as string | undefined;
    const products = await getProducts();
    const productItems = Array.isArray(products) ? products : [];
    const selectedProduct = productId ? productItems.find(p => p.id === productId) : null;
    return wrap(formPage("/v/releases", "New Release", "Create a new release to distribute artifacts.", `
      <form data-on:submit="${'@'}post('/api/releases')" class="space-y-5">
        ${productItems.length === 1
          ? `<input type="hidden" name="productId" value="${productItems[0].id}">`
          : `<div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Product <span class="text-red-500">*</span></label>
              <select name="productId" required class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                <option value="">Select a product</option>
                ${productItems.map(p => `<option value="${p.id}" ${selectedProduct && selectedProduct.id === p.id ? "selected" : ""}>${esc(readString(p, "name"))}</option>`).join("")}
              </select>
            </div>`}
        ${input("Version", "version", { required: true, placeholder: "1.0.0", hint: "Semantic version (e.g. 1.0.0, 2.0.0-beta.1)" })}
        ${input("Name", "name", { placeholder: "Optional display name", hint: "Human-readable name (optional)" })}
        ${input("Description", "description", { rows: 3, placeholder: "Release notes, changelog...", hint: "Markdown supported" })}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Channel <span class="text-red-500">*</span></label>
            <select name="channel" required class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent">
              <option value="stable">Stable</option>
              <option value="rc">Release Candidate</option>
              <option value="beta">Beta</option>
              <option value="alpha">Alpha</option>
              <option value="dev">Development</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Tag</label>
            <input type="text" name="tag" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent" placeholder="e.g. latest">
            <p class="text-xs text-gray-500 mt-1">Optional tag for lookups (e.g. latest, stable)</p>
          </div>
        </div>
        <div class="flex gap-3">
          <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create Release (Draft)</button>
          <button type="button" data-on:click="@post('/api/releases/publish-after-create')" data-product-id="${productId || ""}" class="px-5 py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 transition-colors">Create & Publish</button>
        </div>
      </form>`), "/v/create-release");
  })

  .get("/v/edit-release/:id", async ({ params: { id }, query }) => {
    if (!configured) return err("Server is not configured.");
    const productId = query.product as string | undefined;
    try {
      const release = await getRelease(id, productId);
      if (!release) return err("Release not found.");
      const name = readStringOr(release, "name", "");
      const version = readStringOr(release, "version", "");
      const channel = readStringOr(release, "channel", "stable");
      const tag = readStringOr(release, "tag", "");
      const description = readStringOr(release, "description", "");
      const status = readStringOr(release, "status", "DRAFT");
      const backdated = readString(release, "backdated");
      return wrap(formPage(`/v/release/${id}${productId ? `?product=${productId}` : ""}`, `Edit ${name} v${version}`, "Update release details.", `
        <form data-on:submit="${'@'}patch('/api/releases/${id}')" class="space-y-5">
          ${input("Version", "version", { value: version, required: true, hint: "Semantic version (cannot be changed after publish)" })}
          ${input("Name", "name", { value: name, placeholder: "Optional display name" })}
          ${input("Description", "description", { value: description, rows: 3, placeholder: "Release notes, changelog..." })}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Channel</label>
              <select name="channel" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                <option value="stable" ${channel === "stable" ? "selected" : ""}>Stable</option>
                <option value="rc" ${channel === "rc" ? "selected" : ""}>Release Candidate</option>
                <option value="beta" ${channel === "beta" ? "selected" : ""}>Beta</option>
                <option value="alpha" ${channel === "alpha" ? "selected" : ""}>Alpha</option>
                <option value="dev" ${channel === "dev" ? "selected" : ""}>Development</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Tag</label>
              <input type="text" name="tag" value="${esc(tag)}" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent" placeholder="e.g. latest">
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Backdated</label>
            <input type="datetime-local" name="backdated" value="${backdated ? backdated.slice(0, 16) : ""}" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent">
            <p class="text-xs text-gray-500 mt-1">Allow expired licenses to access this patch release (ISO 8601)</p>
          </div>
          <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Save Changes</button>
        </form>`), `/v/edit-release/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/upgrade-release/:id", async ({ params: { id }, query }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const release = await getRelease(id, query.product as string | undefined);
      if (!release) return err("Release not found.");
      const name = readStringOr(release, "name", "Unnamed Release");
      const version = readStringOr(release, "version", "0.0.0");
      const prodId = readRelId(release, "product");
      const pkgId = readRelId(release, "package");
      const channel = readStringOr(release, "channel", "stable");
      return wrap(formPage(`/v/release/${id}`, `Upgrade v${version}`, "Find the latest eligible release for this product/package.", `
        <form data-on:submit="${'@'}post('/api/releases/${id}/upgrade')" class="space-y-5">
          ${input("Constraint", "constraint", { placeholder: "e.g. >= 1.2.0, < 2.0.0", hint: "SemVer constraint (optional)" })}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${input("Channel", "channel", { value: channel, placeholder: "stable", hint: "Defaults to the release's own channel" })}
            ${input("Package ID", "package", { value: pkgId || "", placeholder: "package-id", hint: "Scope to a package (optional)" })}
          </div>
          <input type="hidden" name="product" value="${esc(prodId)}">
          <button type="submit" class="px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors">Find Upgrade</button>
        </form>`), `/v/upgrade-release/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-policy/:productId", ({ params: { productId } }) => {
    return wrap(formPage(`/v/product/${productId}`, "New Policy", "Create a licensing policy for this product.", `
      <form data-on:submit="${'@'}post('/api/policies')" class="space-y-5">
        <input type="hidden" name="productId" value="${productId}">
        ${input("Name", "name", { required: true, placeholder: "e.g. Perpetual, Annual License", hint: "A display name for this policy, such as 'Annual License' or '30-Day Trial'." })}
        ${input("Duration", "duration", { type: "number", placeholder: "365", hint: "License validity period in days. Minimum is 1 day. Leave blank for no expiration." })}
        ${input("Max machines", "maxMachines", { type: "number", placeholder: "1", hint: "Maximum number of machines a license can activate on. For non-floating policies, this must be 1 (the default). Set Floating to Yes to allow more." })}
        ${input("Max uses", "maxUses", { type: "number", placeholder: "1000", hint: "Maximum number of times a license can be used. Leave blank for unlimited." })}
        ${input("Max users", "maxUsers", { type: "number", placeholder: "10", hint: "Maximum number of users that can be associated with a license. Leave blank for unlimited." })}
        ${input("Max cores", "maxCores", { type: "number", placeholder: "8", hint: "Maximum total CPU cores across all machines. Leave blank for unlimited." })}
        ${boolSelect("Floating", "floating", undefined, "When enabled, a license can be used across multiple machines simultaneously.")}
        ${boolSelect("Strict", "strict", undefined, "When enabled, licenses must have at least 1 machine and cannot exceed their machine/core limits.")}
        ${boolSelect("Require check-in", "requireCheckIn", undefined, "When enabled, licenses must check in at defined intervals to remain valid.")}
        ${boolSelect("Require heartbeat", "requireHeartbeat", undefined, "When enabled, machines must send periodic heartbeat pings to stay activated.")}
        ${boolSelect("Protected", "protected", undefined, "When enabled, users cannot create or manage licenses under this policy themselves.")}
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5" data-tooltip="Cryptographic signing scheme for license keys. Used for offline license verification.">Scheme<span class="text-gray-400 dark:text-gray-500 text-xs font-normal ml-1">(optional)</span></label>
          <select name="scheme" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white focus:border-transparent outline-none">
            <option value="">Default (none)</option>
            <option value="ED25519_SIGN">Ed25519 Sign</option>
            <option value="RSA_2048_PKCS1_PSS_SIGN_V2">RSA 2048 PKCS1 PSS Sign</option>
            <option value="RSA_2048_PKCS1_SIGN_V2">RSA 2048 PKCS1 Sign</option>
            <option value="RSA_2048_JWT_RS256">RSA 2048 JWT RS256</option>
          </select>
        </div>          ${input("Description", "description", { rows: 2, placeholder: "e.g. Standard annual subscription", hint: "Internal notes about this policy. Stored in metadata and not exposed to end-users." })}
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create Policy</button>
      </form>`), `/v/create-policy/${productId}`);
  })

  .get("/v/generate-license/:productId", async ({ params: { productId } }) => {
    try {
      const policies = await getPolicies(productId);
      const pArr = policies;
      if (pArr.length === 0) return err("No policies found. Create a policy first.");
      return wrap(formPage(`/v/product/${productId}`, "Generate License", "Create a new license key from one of the available policies.", `
        <form data-on:submit="${'@'}post('/api/licenses')" class="space-y-5">
          <input type="hidden" name="productId" value="${productId}">
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Policy</label>
            <select name="policyId" required class="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-gray-900 dark:focus:ring-white focus:border-transparent outline-none">
              ${pArr.map((p) => `<option value="${p.id}">${esc(readString(p, "name") || p.id)}</option>`).join("")}
            </select>
          </div>
          ${input("Name", "name", { placeholder: "Optional display name for this license" })}          ${input("Notes", "description", { rows: 2, placeholder: "Optional notes (stored in metadata)" })}
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Generate License</button>
      </form>`), `/v/generate-license/${productId}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/packages", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    const productId = query.product as string | undefined;
    try {
      const [products, packages] = await Promise.all([
        getProducts(),
        getPackages(productId),
      ]);
      const productItems = Array.isArray(products) ? products : [];
      const packageItems = Array.isArray(packages) ? packages : [];
      return wrap(`
        <div class="min-h-full">
          <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
            <div class="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-6 sm:mb-10">
              <div>
                <h2 class="text-lg sm:text-xl font-semibold">${productId ? "Packages" : "All Packages"}</h2>
                <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">${productId ? "Manage packages for this product" : "Manage all packages across products"}</p>
              </div>
              ${btn(productId ? `/v/create-package?product=${productId}` : "/v/create-package", "+ New Package")}
            </div>

            ${productItems.length > 1 && !productId ? `
            <div class="mb-4 flex flex-wrap gap-2">
              ${productItems.map(p => `
                <a href="/v/packages?product=${p.id}" class="px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${productId === p.id ? "bg-blue-600 text-white" : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"}">
                  ${esc(readString(p, "name"))}
                </a>
              `).join("")}
            </div>` : ""}

            ${packageItems.length > 0
              ? `<div class="space-y-2.5">${packageItems.map(packageCard).join("")}</div>`
              : `<div class="text-center py-16 text-gray-400"><p class="text-sm">No packages yet. <a href="${productId ? `/v/create-package?product=${productId}` : "/v/create-package"}" class="text-blue-600 dark:text-blue-400 hover:underline">Create one</a></p></div>`}
          </div>
        </div>`, "/v/packages");
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/package/:id", async ({ params: { id } }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const pkg = await getPackage(id);
      if (!pkg) return err("Package not found.");
      const name = readStringOr(pkg, "name", "Unnamed Package");
      const key = readStringOr(pkg, "key", "");
      const engine = readStringOr(pkg, "engine", "");
      const description = readStringOr(pkg, "description", "");
      const created = readString(pkg, "created");
      const updated = readString(pkg, "updated");
      const prodId = readRelId(pkg, "product");
      const releases = await getReleases(prodId || undefined).catch(() => [] as KgResource[]);
      const pkgReleases = releases.filter((r) => readRelId(r, "package") === id);
      const actions = `<a href="/v/edit-package/${id}" class="px-3.5 py-1.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-md hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Edit</a>`;
      return wrap(pageShell(name, key ? `Key: ${key}` : "", actions, `/v/packages${prodId ? `?product=${prodId}` : ""}`, `
        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 mb-8">
          <div class="flex items-center gap-2 flex-wrap mb-4">
            <span class="text-lg font-semibold">${esc(name)}</span>
            <code class="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono text-gray-500">${esc(key)}</code>
            ${engine ? `<span class="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">${esc(engine)}</span>` : ""}
          </div>
          <div class="space-y-0">
            ${row("Key", `<code class="text-xs font-mono">${esc(key)}</code>`)}
            ${row("Engine", esc(engine || "—"))}
            ${row("Description", esc(description || "—"))}
            ${row("Created", fmtDt(created))}
            ${row("Updated", fmtDt(updated))}
            ${row("Product", prodId ? `<a href="/v/product/${esc(prodId)}" class="text-blue-600 dark:text-blue-400 hover:underline">${esc(prodId.slice(0, 8))}…</a>` : "—")}
            ${row("ID", `<code class="text-xs font-mono">${esc(id)}</code> ${copyBtn(id)}`)}
          </div>
        </div>

        <div class="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-8">
          <div class="px-5 py-4 border-b border-gray-200 dark:border-gray-800"><h3 class="text-sm font-semibold">Releases (${pkgReleases.length})</h3></div>
          <div class="divide-y divide-gray-100 dark:divide-gray-800">
            ${pkgReleases.length > 0
              ? pkgReleases.map((r) => `
                <button data-on:click="@get('/v/release/${r.id}')" class="w-full text-left px-5 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                  <div class="text-sm font-medium">${esc(readStringOr(r, "name", "Unnamed"))} <span class="font-mono text-xs text-gray-500">v${esc(readStringOr(r, "version", ""))}</span></div>
                  <div class="text-xs text-gray-500 mt-0.5">${esc(readStringOr(r, "channel", "stable"))} · ${esc(readStringOr(r, "status", "DRAFT"))}</div>
                </button>`).join("")
              : `<div class="px-5 py-8 text-center text-sm text-gray-400">No releases in this package.</div>`}
          </div>
        </div>
        ${deleteConfirm("package", id, name, `/api/packages/${id}`, `/v/packages${prodId ? `?product=${prodId}` : ""}`)}
      `), `/v/package/${id}`);
    } catch (e: any) { return err(e.message); }
  })

  .get("/v/create-package", async ({ query }) => {
    if (!configured) return err("Server is not configured.");
    const productId = query.product as string | undefined;
    const products = await getProducts();
    const productItems = Array.isArray(products) ? products : [];
    return wrap(formPage("/v/packages", "New Package", "Create a package to group releases (e.g. by platform, architecture, or engine).", `
      <form data-on:submit="${'@'}post('/api/packages')" class="space-y-5">
        ${productItems.length === 1
          ? `<input type="hidden" name="productId" value="${productItems[0].id}">`
          : `<div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Product <span class="text-red-500">*</span></label>
              <select name="productId" required class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                <option value="">Select a product</option>
                ${productItems.map(p => `<option value="${p.id}" ${productId && productId === p.id ? "selected" : ""}>${esc(readString(p, "name"))}</option>`).join("")}
              </select>
            </div>`}
        ${input("Name", "name", { required: true, placeholder: "e.g. CLI, Desktop App, Python Library" })}
        ${input("Key", "key", { required: true, placeholder: "e.g. cli, desktop, pypi", hint: "Unique identifier for the package (lowercase, no spaces)" })}
        ${input("Engine", "engine", { placeholder: "e.g. npm, pypi, cargo, docker, go", hint: "Package engine type (optional)" })}
        ${input("Description", "description", { rows: 2, placeholder: "Optional description" })}
        <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Create Package</button>
      </form>`), "/v/create-package");
  })

  .get("/v/edit-package/:id", async ({ params: { id } }) => {
    if (!configured) return err("Server is not configured.");
    try {
      const pkg = await getPackage(id);
      if (!pkg) return err("Package not found.");
      const name = readStringOr(pkg, "name", "");
      const key = readStringOr(pkg, "key", "");
      const engine = readStringOr(pkg, "engine", "");
      const description = readStringOr(pkg, "description", "");
      return wrap(formPage(`/v/package/${id}`, "Edit Package", "Update package details.", `
        <form data-on:submit="${'@'}patch('/api/packages/${id}')" class="space-y-5">
          ${input("Name", "name", { required: true, value: name })}
          ${input("Key", "key", { required: true, value: key, hint: "Unique identifier for the package (lowercase, no spaces)" })}
          ${input("Engine", "engine", { value: engine, placeholder: "e.g. npm, pypi, cargo, docker, go" })}
          ${input("Description", "description", { rows: 2, value: description })}
          <div class="flex flex-wrap gap-3">
            <button type="submit" class="px-5 py-2.5 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors">Save Changes</button>
            ${ghostBtn(`/v/package/${id}`, "Cancel")}
          </div>
        </form>`), `/v/edit-package/${id}`);
    } catch (e: any) { return err(e.message); }
  })


  .post("/api/products", { body: t.Object({ name: t.String(), description: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const code = body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const metadata: Record<string, any> = {};
      if (body.description) metadata.description = body.description;
      await createProduct(body.name, code, { metadata });
    } catch (e: any) { return err(e.message); }
    return success("Product Created", "\"" + body.name + "\" has been added.", "/v/products", "View Products");
  })

  .patch("/api/products/:id", { params: t.Object({ id: t.String() }), body: t.Object({ name: t.String(), description: t.Optional(t.String()) }) }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, any> = { name: body.name };
      if (body.description) attrs.metadata = { description: body.description };
      else attrs.metadata = { description: null };
      await updateProduct(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Product Updated", "Your changes have been saved.", `/v/product/${id}`, "View Product");
  })

  .delete("/api/products/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deleteProduct(id); } catch (e: any) { return err(e.message); }
    return success("Product Deleted", "The product and all associated data have been removed.", "/v/products", "Back to Products");
  })

  .post("/api/policies", { body: t.Object({ productId: t.String(), name: t.String(), duration: t.Optional(t.String()), maxMachines: t.Optional(t.String()), maxUses: t.Optional(t.String()), maxUsers: t.Optional(t.String()), maxCores: t.Optional(t.String()), floating: t.Optional(t.String()), strict: t.Optional(t.String()), requireCheckIn: t.Optional(t.String()), requireHeartbeat: t.Optional(t.String()), protected: t.Optional(t.String()), scheme: t.Optional(t.String()), description: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const attrs: Record<string, any> = { name: body.name };
      if (body.duration) attrs.duration = parseInt(body.duration, 10) * 86400;
      const isFloating = body.floating === 'true';
      if (body.maxMachines) attrs.maxMachines = parseInt(body.maxMachines, 10);
      else if (!isFloating) attrs.maxMachines = 1;
      if (body.maxUses) attrs.maxUses = parseInt(body.maxUses, 10);
      if (body.maxUsers) attrs.maxUsers = parseInt(body.maxUsers, 10);
      if (body.maxCores) attrs.maxCores = parseInt(body.maxCores, 10);
      if (body.floating) attrs.floating = isFloating;
      if (body.strict) attrs.strict = body.strict === 'true';
      if (body.requireCheckIn) attrs.requireCheckIn = body.requireCheckIn === 'true';
      if (body.requireHeartbeat) attrs.requireHeartbeat = body.requireHeartbeat === 'true';
      if (body.protected) attrs.protected = body.protected === 'true';
      if (body.scheme) attrs.scheme = body.scheme;
      if (body.description) attrs.metadata = { description: body.description };
      await createPolicy(body.productId, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Policy Created", "\"" + body.name + "\" has been added.", `/v/product/${body.productId}`, "View Product");
  })

  .patch("/api/policies/:id", { params: t.Object({ id: t.String() }), body: t.Object({ name: t.String(), duration: t.Optional(t.String()), maxMachines: t.Optional(t.String()), maxUses: t.Optional(t.String()), maxUsers: t.Optional(t.String()), maxCores: t.Optional(t.String()), floating: t.Optional(t.String()), strict: t.Optional(t.String()), requireCheckIn: t.Optional(t.String()), requireHeartbeat: t.Optional(t.String()), protected: t.Optional(t.String()), scheme: t.Optional(t.String()), description: t.Optional(t.String()) }) }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, any> = { name: body.name };
      if (body.duration) attrs.duration = parseInt(body.duration, 10) * 86400;
      const isFloating = body.floating === 'true';
      if (body.maxMachines) attrs.maxMachines = parseInt(body.maxMachines, 10);
      else if (!isFloating) attrs.maxMachines = 1;
      if (body.maxUses) attrs.maxUses = parseInt(body.maxUses, 10);
      if (body.maxUsers) attrs.maxUsers = parseInt(body.maxUsers, 10);
      if (body.maxCores) attrs.maxCores = parseInt(body.maxCores, 10);
      if (body.floating) attrs.floating = isFloating;
      else if (body.floating === '') attrs.floating = null;
      if (body.strict) attrs.strict = body.strict === 'true';
      else if (body.strict === '') attrs.strict = null;
      if (body.requireCheckIn) attrs.requireCheckIn = body.requireCheckIn === 'true';
      else if (body.requireCheckIn === '') attrs.requireCheckIn = null;
      if (body.requireHeartbeat) attrs.requireHeartbeat = body.requireHeartbeat === 'true';
      else if (body.requireHeartbeat === '') attrs.requireHeartbeat = null;
      if (body.protected) attrs.protected = body.protected === 'true';
      else if (body.protected === '') attrs.protected = null;
      if (body.scheme) attrs.scheme = body.scheme;
      const meta: Record<string, any> = {};
      if (body.description) meta.description = body.description;
      attrs.metadata = meta;
      await updatePolicy(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Policy Updated", "Your changes have been saved.", `/v/policy/${id}`, "View Policy");
  })

  .delete("/api/policies/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    let productId = "";
    try {
      const policy = await getPolicy(id);
      productId = policy ? readRelId(policy, "product") : "";
      await deletePolicy(id);
    } catch (e: any) { return err(e.message); }
    return success("Policy Deleted", "The policy has been removed.", productId ? `/v/product/${productId}` : "/v/products", "Back");
  })

  .post("/api/licenses", { body: t.Object({ policyId: t.String(), productId: t.String(), name: t.Optional(t.String()), description: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const metadata: Record<string, any> = {};
      if (body.description) metadata.description = body.description;
      await createLicense(body.policyId, { name: body.name, metadata });
    } catch (e: any) { return err(e.message); }
    return success("License Generated", "A new license key has been created.", `/v/product/${body.productId}`, "View Product");
  })

  .patch("/api/licenses/:id", { params: t.Object({ id: t.String() }), body: t.Object({ name: t.Optional(t.String()), description: t.Optional(t.String()), expiry: t.Optional(t.String()), maxMachines: t.Optional(t.Number()), maxUses: t.Optional(t.Number()), maxUsers: t.Optional(t.Number()), maxCores: t.Optional(t.Number()), floating: t.Optional(t.Boolean()), strict: t.Optional(t.Boolean()), protected: t.Optional(t.Boolean()), requireHeartbeat: t.Optional(t.Boolean()), requireCheckIn: t.Optional(t.Boolean()), scheme: t.Optional(t.String()), privacyPolicy: t.Optional(t.String()), termsOfService: t.Optional(t.String()) }) }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, unknown> = { name: body.name || null };
      const meta: Record<string, unknown> = {};
      if (body.description) meta.description = body.description;
      if (body.expiry) attrs.expiry = body.expiry;
      if (body.maxMachines !== undefined && body.maxMachines !== null) attrs.maxMachines = body.maxMachines;
      if (body.maxUses !== undefined && body.maxUses !== null) attrs.maxUses = body.maxUses;
      if (body.maxUsers !== undefined && body.maxUsers !== null) attrs.maxUsers = body.maxUsers;
      if (body.maxCores !== undefined && body.maxCores !== null) attrs.maxCores = body.maxCores;
      if (body.floating !== undefined) attrs.floating = body.floating;
      if (body.strict !== undefined) attrs.strict = body.strict;
      if (body.protected !== undefined) attrs.protected = body.protected;
      if (body.requireHeartbeat !== undefined) attrs.requireHeartbeat = body.requireHeartbeat;
      if (body.requireCheckIn !== undefined) attrs.requireCheckIn = body.requireCheckIn;
      if (body.scheme) attrs.scheme = body.scheme;
      if (body.privacyPolicy) meta.privacyPolicy = body.privacyPolicy;
      if (body.termsOfService) meta.termsOfService = body.termsOfService;
      attrs.metadata = meta;
      await updateLicense(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("License Updated", "Your changes have been saved.", `/v/license/${id}`, "View License");
  })

  .delete("/api/licenses/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    let productId = "";
    try {
      const license = await getLicense(id);
      productId = license ? readRelId(license, "product") : "";
      await deleteLicense(id);
    } catch (e: any) { return err(e.message); }
    return success("License Deleted", "The license has been permanently removed.", productId ? `/v/product/${productId}` : "/v/products", "Back");
  })

  .post("/api/licenses/:id/suspend", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await suspendLicense(id); } catch (e: any) { return err(e.message); }
    return success("License Suspended", "The license has been suspended.", `/v/license/${id}`, "View License");
  })

  .post("/api/licenses/:id/reinstate", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await reinstateLicense(id); } catch (e: any) { return err(e.message); }
    return success("License Reinstated", "The license is now active again.", `/v/license/${id}`, "View License");
  })

  .post("/api/licenses/:id/renew", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await renewLicense(id); } catch (e: any) { return err(e.message); }
    return success("License Renewed", "Expiry has been extended.", `/v/license/${id}`, "View License");
  })

  .post("/api/licenses/:id/validate", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await validateLicense(id); } catch (e: any) { return err(e.message); }
    return success("License Validated", "Validation check completed successfully.", `/v/license/${id}`, "View License");
  })

  .post("/api/licenses/:id/check-out", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await checkOutLicense(id); } catch (e: any) { return err(e.message); }
    return success("Checked Out", "License checked out. Use count incremented.", `/v/license/${id}`, "View License");
  })

  .post("/api/licenses/:id/check-in", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await checkInLicense(id); } catch (e: any) { return err(e.message); }
    return success("Checked In", "License checked in. Use count decremented.", `/v/license/${id}`, "View License");
  })

  .post("/api/licenses/:id/increment-usage", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await incrementLicenseUsage(id); } catch (e: any) { return err(e.message); }
    return success("Usage Incremented", "License use count incremented by 1.", `/v/license/${id}`, "View License");
  })

  .post("/api/licenses/:id/decrement-usage", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await decrementLicenseUsage(id); } catch (e: any) { return err(e.message); }
    return success("Usage Decremented", "License use count decremented by 1.", `/v/license/${id}`, "View License");
  })

  .post("/api/users", { body: t.Object({ email: t.String(), firstName: t.Optional(t.String()), lastName: t.Optional(t.String()), role: t.Optional(t.String()) }) }, async ({ body }) => {
    try { await createUser(body.email, { firstName: body.firstName, lastName: body.lastName, role: body.role }); } catch (e: any) { return err(e.message); }
    return success("User Created", body.email + " has been added.", "/v/accounts", "View Users");
  })

  .patch("/api/users/:id", { params: t.Object({ id: t.String() }), body: t.Object({ email: t.Optional(t.String()), firstName: t.Optional(t.String()), lastName: t.Optional(t.String()), role: t.Optional(t.String()), password: t.Optional(t.String()) }) }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, any> = {};
      if (body.email !== undefined) attrs.email = body.email;
      if (body.firstName !== undefined) attrs.firstName = body.firstName;
      if (body.lastName !== undefined) attrs.lastName = body.lastName;
      if (body.role !== undefined) attrs.role = body.role;
      if (body.password) attrs.password = body.password;
      await updateUser(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("User Updated", "Your changes have been saved.", `/v/users/${id}`, "View User");
  })

  .delete("/api/users/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deleteUser(id); } catch (e: any) { return err(e.message); }
    return success("User Deleted", "The user has been removed.", "/v/accounts", "View Users");
  })

  .post("/api/entitlements", { body: t.Object({ name: t.String(), code: t.String(), description: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const metadata: Record<string, any> = {};
      if (body.description) metadata.description = body.description;
      await createEntitlement(body.name, body.code, metadata);
    } catch (e: any) { return err(e.message); }
    return success("Entitlement Created", body.name + " has been added.", "/v/entitlements", "View Entitlements");
  })

  .delete("/api/entitlements/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deleteEntitlement(id); } catch (e: any) { return err(e.message); }
    return success("Entitlement Deleted", "The entitlement has been removed.", "/v/entitlements", "View Entitlements");
  })

  .post("/api/webhooks", { body: t.Object({ url: t.String() }) }, async ({ body, request }) => {
    try {
      const text = await request.text();
      const params = new URLSearchParams(text);
      const events = params.getAll("events");
      await createWebhook(body.url, events);
    } catch (e: any) { return err(e.message); }
    return success("Webhook Created", "Webhook endpoint has been registered.", "/v/webhooks", "View Webhooks");
  })

  .delete("/api/webhooks/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deleteWebhook(id); } catch (e: any) { return err(e.message); }
    return success("Webhook Deleted", "The webhook has been removed.", "/v/webhooks", "View Webhooks");
  })

  .post("/api/tokens", { body: t.Object({ name: t.String() }) }, async ({ body }) => {
    try {
      const tokenRes = parseResource(await createAdminToken(body.name));
      const tokenVal = readStringOr(tokenRes, "token", "");
      return wrap(`
        <div class="flex items-center justify-center h-full p-4 sm:p-8">
          <div class="max-w-lg w-full text-center">
            <svg class="w-14 h-14 text-emerald-500 mx-auto mb-4" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <h3 class="text-lg font-semibold mb-2">Token Generated</h3>
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">Copy the token below now. It will not be shown again.</p>
            <div class="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 mb-6 text-left">
              <code class="text-xs font-mono break-all select-all">${esc(tokenVal)}</code>
            </div>
            <button data-on:click="navigator.clipboard.writeText('${esc(tokenVal)}')" class="px-4 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors mr-3">Copy Token</button>
            <button data-on:click="${'@'}get('/v/tokens')" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-700 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">Back to Tokens</button>
          </div>
        </div>`);
    } catch (e: any) { return err(e.message); }
  })

  .delete("/api/tokens/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    let tokenData: KgResource | null = null;
    try {
      const tokens = await getTokens();
      tokenData = tokens.find((t) => t.id === id) ?? null;
    } catch {}
    const tokenName = readStringOr(tokenData, "name", id);
    try { await deleteToken(id); } catch (e: any) { return err(e.message); }
    return success("Token Revoked", `The admin token "${tokenName}" has been revoked.`, "/v/tokens", "View Tokens");
  })

  .post("/api/tokens/:id/regenerate", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try {
      const tokenRes = parseResource(await regenerateToken(id));
      const tokenVal = readStringOr(tokenRes, "token", "");
      if (!tokenVal) return err("No token returned.");
      return wrap(`
        <div class="flex items-center justify-center h-full p-4 sm:p-8">
          <div class="max-w-lg w-full text-center">
            <svg class="w-14 h-14 text-emerald-500 mx-auto mb-4" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
            <h3 class="text-lg font-semibold mb-2">Token Regenerated</h3>
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">The old token is invalid. Copy the new token now — it will not be shown again.</p>
            <div class="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 mb-6 text-left">
              <code class="text-xs font-mono break-all select-all">${esc(tokenVal)}</code>
            </div>
            <button data-on:click="navigator.clipboard.writeText('${esc(tokenVal)}')" class="px-4 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-medium rounded-lg hover:bg-gray-800 dark:hover:bg-gray-100 transition-colors mr-3">Copy Token</button>
            <button data-on:click="${'@'}get('/v/tokens')" class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-700 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">Back to Tokens</button>
          </div>
        </div>`);
    } catch (e: any) { return err(e.message); }
  })

  .post("/api/releases", { body: t.Object({ productId: t.String(), version: t.String(), name: t.Optional(t.String()), description: t.Optional(t.String()), channel: t.String(), tag: t.Optional(t.String()), backdated: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const attrs: Record<string, unknown> = {
        version: body.version,
        channel: body.channel,
        status: "DRAFT",
      };
      if (body.name) attrs.name = body.name;
      if (body.description) attrs.description = body.description;
      if (body.tag) attrs.tag = body.tag;
      if (body.backdated) attrs.backdated = body.backdated;
      await createRelease(body.productId, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Release Created", "Draft release has been created.", "/v/releases", "View Releases");
  })

  .patch("/api/releases/:id", { params: t.Object({ id: t.String() }), body: t.Object({ version: t.String(), name: t.Optional(t.String()), description: t.Optional(t.String()), channel: t.String(), tag: t.Optional(t.String()), backdated: t.Optional(t.String()) }) }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, unknown> = {
        version: body.version,
        channel: body.channel,
      };
      if (body.name) attrs.name = body.name;
      if (body.description) attrs.description = body.description;
      if (body.tag) attrs.tag = body.tag;
      if (body.backdated) attrs.backdated = body.backdated;
      await updateRelease(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Release Updated", "Your changes have been saved.", `/v/release/${id}`, "View Release");
  })

  .delete("/api/releases/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deleteRelease(id); } catch (e: any) { return err(e.message); }
    return success("Release Deleted", "The release has been permanently removed.", "/v/releases", "View Releases");
  })

  .post("/api/releases/:id/publish", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await publishRelease(id); } catch (e: any) { return err(e.message); }
    return success("Release Published", "The release is now published and available for download.", `/v/release/${id}`, "View Release");
  })

  .post("/api/releases/:id/yank", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await yankRelease(id); } catch (e: any) { return err(e.message); }
    return success("Release Yanked", "The release has been yanked and is no longer listed.", `/v/release/${id}`, "View Release");
  })

  .post("/api/releases/:id/upgrade", { params: t.Object({ id: t.String() }), body: t.Object({ constraint: t.Optional(t.String()), channel: t.Optional(t.String()), package: t.Optional(t.String()), product: t.Optional(t.String()) }) }, async ({ params: { id }, body, request }) => {
    try {
      const text = await request.clone().text().catch(() => "");
      let constraint = body.constraint, channel = body.channel, pkg = body.package, product = body.product;
      if (text.includes("=")) {
        const params = new URLSearchParams(text);
        constraint = constraint || params.get("constraint") || undefined;
        channel = channel || params.get("channel") || undefined;
        pkg = pkg || params.get("package") || undefined;
        product = product || params.get("product") || undefined;
      }
      const upgraded = await upgradeRelease(id, constraint, product, pkg, channel);
      if (!upgraded) return err("No upgrade available.");
      const newVersion = readString(upgraded, "version");
      const newName = readStringOr(upgraded, "name", "Release");
      return success("Upgrade Found", `Latest eligible release is v${newVersion}`, `/v/release/${upgraded.id}`, `View v${newVersion}`);
    } catch (e: any) { return err(e.message); }
  })
  .post("/api/artifacts", { body: t.Object({ releaseId: t.String(), filename: t.String(), filetype: t.Optional(t.String()), filesize: t.Optional(t.Number()), platform: t.Optional(t.String()), arch: t.Optional(t.String()), checksum: t.Optional(t.String()), signature: t.Optional(t.String()), metadata: t.Optional(t.Object({})) }) }, async ({ body }) => {
    try {
      const { releaseId, ...attrs } = body;
      await createArtifact(releaseId, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Artifact Created", "Artifact metadata created. Upload the file to complete.", `/v/release/${body.releaseId}`, "View Release");
  })

  .post("/api/artifacts/upload", { body: t.Object({ releaseId: t.String(), filename: t.String(), filetype: t.Optional(t.String()), filesize: t.Optional(t.Number()), platform: t.Optional(t.String()), arch: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const { releaseId, ...attrs } = body;
      const { uploadUrl } = await createArtifactWithUpload(releaseId, attrs);
      return new Response(JSON.stringify({ uploadUrl }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  })

  .delete("/api/artifacts/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    let releaseId = "";
    try {
      const artifact = await getArtifact(id);
      releaseId = artifact ? readRelId(artifact, "release") : "";
      await deleteArtifact(id);
    } catch (e: any) { return err(e.message); }
    return success("Artifact Deleted", "The artifact has been removed.", releaseId ? `/v/release/${releaseId}` : "/v/releases", "View Releases");
  })

  .post("/api/packages", { body: t.Object({ productId: t.String(), name: t.String(), key: t.String(), engine: t.Optional(t.String()), description: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const attrs: Record<string, unknown> = { name: body.name, key: body.key };
      if (body.engine) attrs.engine = body.engine;
      if (body.description) attrs.description = body.description;
      await createPackage(body.productId, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Package Created", "\"" + body.name + "\" has been added.", "/v/packages", "View Packages");
  })

  .patch("/api/packages/:id", { params: t.Object({ id: t.String() }), body: t.Object({ name: t.String(), key: t.String(), engine: t.Optional(t.String()), description: t.Optional(t.String()) }) }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, unknown> = { name: body.name, key: body.key };
      if (body.engine) attrs.engine = body.engine;
      if (body.description) attrs.description = body.description;
      await updatePackage(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Package Updated", "Your changes have been saved.", `/v/package/${id}`, "View Package");
  })

  .delete("/api/packages/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deletePackage(id); } catch (e: any) { return err(e.message); }
    return success("Package Deleted", "The package has been permanently removed.", "/v/packages", "View Packages");
  })

  .post("/api/environments", { body: t.Object({ name: t.String(), code: t.String(), isolationStrategy: t.Optional(t.String()) }) }, async ({ body }) => {
    try {
      const attrs: Record<string, unknown> = {};
      if (body.isolationStrategy) attrs.isolationStrategy = body.isolationStrategy;
      await createEnvironment(body.name, body.code, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Environment Created", "\"" + body.name + "\" has been added.", "/v/environments", "View Environments");
  })

  .patch("/api/environments/:id", { params: t.Object({ id: t.String() }), body: t.Object({ name: t.String(), code: t.String(), isolationStrategy: t.Optional(t.String()) }) }, async ({ params: { id }, body }) => {
    try {
      const attrs: Record<string, unknown> = { name: body.name, code: body.code };
      if (body.isolationStrategy) attrs.isolationStrategy = body.isolationStrategy;
      await updateEnvironment(id, attrs);
    } catch (e: any) { return err(e.message); }
    return success("Environment Updated", "Saved.", "/v/environments", "View Environments");
  })

  .delete("/api/environments/:id", { params: t.Object({ id: t.String() }) }, async ({ params: { id } }) => {
    try { await deleteEnvironment(id); } catch (e: any) { return err(e.message); }
    return success("Environment Deleted", "The environment has been removed.", "/v/environments", "View Environments");
  });

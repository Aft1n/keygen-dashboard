function baseUrl(): string {
  return process.env.KEYGEN_BASE_URL || "https://api.keygen.sh";
}
function accountId(): string {
  return process.env.KEYGEN_ACCOUNT_ID || "";
}

function maxConcurrent(): number {
  return Math.max(1, Number(process.env.KEYGEN_MAX_CONCURRENT || 3));
}
function minSpacingMs(): number {
  return Math.max(0, Number(process.env.KEYGEN_MIN_SPACING_MS || 80));
}
function getCacheTtlMs(): number {
  return Math.max(0, Number(process.env.KEYGEN_CACHE_TTL_MS || 8_000));
}
function maxRetries429(): number {
  return Math.max(0, Number(process.env.KEYGEN_MAX_RETRIES_429 || 3));
}

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

let tokenInflight: Promise<string> | null = null;

const getCache = new Map<string, { at: number; value: unknown }>();
const inflightGets = new Map<string, Promise<unknown>>();

function cacheKey(endpoint: string): string {
  return endpoint.replace(/([?&])_t=\d+/g, "$1").replace(/[?&]$/, "");
}

function getCached(endpoint: string): unknown | undefined {
  if (getCacheTtlMs() <= 0) return undefined;
  const key = cacheKey(endpoint);
  const hit = getCache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > getCacheTtlMs()) {
    getCache.delete(key);
    return undefined;
  }
  return hit.value;
}

function setCache(endpoint: string, value: unknown): void {
  if (getCacheTtlMs() <= 0) return;
  getCache.set(cacheKey(endpoint), { at: Date.now(), value });
  if (getCache.size > 200) {
    const first = getCache.keys().next().value;
    if (first) getCache.delete(first);
  }
}


export function invalidateKeygenCache(prefix?: string): void {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const k of getCache.keys()) {
    if (k.startsWith(prefix) || k.includes(prefix)) getCache.delete(k);
  }
}

let active = 0;
let lastStart = 0;
const waitQueue: Array<() => void> = [];

function scheduleSlot(): Promise<void> {
  return new Promise((resolve) => {
    const tryRun = () => {
      if (active >= maxConcurrent()) {
        waitQueue.push(tryRun);
        return;
      }
      const wait = Math.max(0, minSpacingMs() - (Date.now() - lastStart));
      if (wait > 0) {
        setTimeout(() => {
          if (active >= maxConcurrent()) {
            waitQueue.push(tryRun);
            return;
          }
          active += 1;
          lastStart = Date.now();
          resolve();
        }, wait);
        return;
      }
      active += 1;
      lastStart = Date.now();
      resolve();
    };
    tryRun();
  });
}

function releaseSlot(): void {
  active = Math.max(0, active - 1);
  const next = waitQueue.shift();
  if (next) next();
}

function staticToken(): string {
  return (process.env.KEYGEN_ACCOUNT_TOKEN || process.env.KEYGEN_ADMIN_TOKEN || "").trim();
}
function accountEmail(): string {
  return process.env.KEYGEN_ACCOUNT_EMAIL || "";
}
function accountPassword(): string {
  return process.env.KEYGEN_ACCOUNT_PASSWORD || "";
}

async function mintTokenDirect(): Promise<string> {
  if (!accountEmail() || !accountPassword()) {
    throw new Error(
      "Set KEYGEN_ACCOUNT_TOKEN (recommended) or KEYGEN_ACCOUNT_EMAIL + KEYGEN_ACCOUNT_PASSWORD"
    );
  }
  const credentials = Buffer.from(`${accountEmail()}:${accountPassword()}`).toString("base64");
  const res = await fetch(url("tokens"), {
    method: "POST",
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: `Basic ${credentials}`,
      "User-Agent": "keygen-dashboard/1.0 (self-hosted dashboard)",
    },
    body: JSON.stringify({ data: { type: "tokens", attributes: {} } }),
  });
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("Retry-After") || 5);
    throw new Error(
      `Too many requests: rate limited while creating API token. Wait ${retryAfter}s and retry. Prefer KEYGEN_ACCOUNT_TOKEN to avoid minting tokens on every restart.`
    );
  }
  const raw: unknown = await res.json();
  if (!isObject(raw)) throw new Error("Invalid token response from Keygen");
  if (Array.isArray(raw.errors) && raw.errors.length > 0) {
    const e = raw.errors[0];
    const title = isObject(e) && typeof e.title === "string" ? e.title : "Error";
    const detail = isObject(e) && typeof e.detail === "string" ? e.detail : "";
    throw new Error(`${title}: ${detail}`);
  }
  const data = "data" in raw ? raw.data : raw;
  const parsed = parseResource(data);
  const token = parsed ? readString(parsed, "token") : "";
  if (!token) throw new Error("Keygen token response missing attributes.token");
  return token;
}

async function getToken(): Promise<string> {
  const st = staticToken();
  if (st) {
    cachedToken = st;
    tokenExpiresAt = Number.POSITIVE_INFINITY;
    return st;
  }
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  if (!tokenInflight) {
    tokenInflight = (async () => {
      try {
        const token = await mintTokenDirect();
        cachedToken = token;
        tokenExpiresAt = Date.now() + 24 * 60 * 60 * 1000;
        return token;
      } finally {
        tokenInflight = null;
      }
    })();
  }
  return tokenInflight;
}

function url(path: string): string {
  return `${baseUrl()}/v1/accounts/${accountId()}/${path}`;
}

interface FetchOpts {
  auth?: string;
  body?: any;
  method?: string;
  authScheme?: string;
  skipCache?: boolean;
  _queued?: boolean;
}

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function rawFetchUncached(endpoint: string, opts: FetchOpts = {}): Promise<unknown> {
  const { auth, body, method = "GET", authScheme = "Bearer", skipCache = false } = opts;

  if (method === "GET" && !skipCache) {
    const cached = getCached(endpoint);
    if (cached !== undefined) return cached;
  }

  if (!opts._queued) {
    await scheduleSlot();
  }

  try {
    const token = auth || (await getToken());
    const headers: Record<string, string> = {
      Accept: "application/vnd.api+json",
      Authorization: `${authScheme} ${token}`,
      "User-Agent": "keygen-dashboard/1.0 (self-hosted dashboard)",
    };
    if (body) headers["Content-Type"] = "application/vnd.api+json";

    let attempt = 0;
    while (true) {
      const res = await fetch(url(endpoint), {
        method,
        headers,
        body: body && method !== "GET" ? JSON.stringify(body) : undefined,
      });

      if (res.status === 429 && attempt < maxRetries429()) {
        const retryAfter = Number(res.headers.get("Retry-After") || 0);
        let waitMs = 1000 * (attempt + 1);
        if (retryAfter > 0) waitMs = Math.min(retryAfter * 1000, 15_000);
        waitMs = Math.min(Math.max(waitMs, 500), 15_000);
        attempt += 1;
        console.warn(`[keygen] 429 rate limited — retry ${attempt}/${maxRetries429()} after ${waitMs}ms (${endpoint})`);
        await sleep(waitMs);
        continue;
      }

      if (res.status === 204) {
        if (method !== "GET") invalidateKeygenCache();
        return null;
      }

      const raw: unknown = await res.json();
      if (!isObject(raw)) return null;
      if (Array.isArray(raw.errors) && raw.errors.length > 0) {
        const e = raw.errors[0];
        const title = isObject(e) && typeof e.title === "string" ? e.title : "Error";
        const detail = isObject(e) && typeof e.detail === "string" ? e.detail : "";
        const remaining = res.headers.get("X-RateLimit-Remaining");
        const limit = res.headers.get("X-RateLimit-Limit");
        const extra =
          res.status === 429 && remaining != null
            ? ` (limit ${limit}, remaining ${remaining})`
            : "";
        throw new Error(`${title}: ${detail}${extra}`);
      }

      let result: unknown = null;
      if ("data" in raw) result = raw.data;
      else if ("meta" in raw && isObject(raw.meta) && Object.keys(raw.meta).length > 0) result = raw.meta;

      if (method === "GET" && !skipCache) setCache(endpoint, result);
      if (method !== "GET") invalidateKeygenCache();

      return result;
    }
  } finally {
    if (!opts._queued) releaseSlot();
  }
}

async function rawFetch(endpoint: string, opts: FetchOpts = {}): Promise<unknown> {
  const method = opts.method || "GET";
  const skipCache = opts.skipCache === true;
  if (method === "GET" && !skipCache) {
    const cached = getCached(endpoint);
    if (cached !== undefined) return cached;

    if (!opts._queued && getCacheTtlMs() > 0) {
      const key = cacheKey(endpoint);
      const existing = inflightGets.get(key);
      if (existing) return existing;

      const request = rawFetchUncached(endpoint, opts);
      const tracked = request.finally(() => {
        if (inflightGets.get(key) === tracked) inflightGets.delete(key);
      });
      inflightGets.set(key, tracked);
      return tracked;
    }
  }
  return rawFetchUncached(endpoint, opts);
}

async function apiFetch(endpoint: string, opts: FetchOpts = {}): Promise<unknown> {
  return rawFetch(endpoint, opts);
}

export interface KgResource {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
  relationships?: Record<string, { data?: unknown; meta?: { count?: number } }>;
}

export function parseResource(v: unknown): KgResource | null {
  if (!isObject(v) || typeof v.id !== "string" || typeof v.type !== "string") return null;
  return v as unknown as KgResource;
}

export function parseCollection(v: unknown): KgResource[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((item) => {
    const r = parseResource(item);
    return r ? [r] : [];
  });
}

export function readAttr(r: KgResource, key: string): unknown {
  return r.attributes?.[key];
}
export function readString(r: KgResource, key: string): string {
  const v = key.includes(".") ? readNested(r, key) : readAttr(r, key);
  return typeof v === "string" ? v : "";
}
export function readStringOr(r: KgResource | null, key: string, fallback: string): string {
  return r ? readString(r, key) : fallback;
}
export function readStringArray(r: KgResource, key: string): string[] {
  const v = readAttr(r, key);
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string");
}
export function readBool(r: KgResource, key: string): boolean | null {
  const v = readAttr(r, key);
  return typeof v === "boolean" ? v : null;
}
export function readNumber(r: KgResource, key: string): number | null {
  const v = readAttr(r, key);
  return typeof v === "number" ? v : null;
}
export function readNested(r: KgResource, path: string): unknown {
  if (!isObject(r.attributes)) return undefined;
  const parts = path.split(".");
  let cur: unknown = r.attributes;
  for (const part of parts) {
    if (!isObject(cur) || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}
export function readRelId(r: KgResource, name: string): string {
  const rel = r.relationships?.[name];
  const data = rel?.data;
  if (isObject(data) && typeof data.id === "string") return data.id;
  if (Array.isArray(data) && data.length > 0) {
    const first = data[0];
    if (isObject(first) && typeof first.id === "string") return first.id;
  }
  return "";
}
export function readRelIds(r: KgResource, name: string): string[] {
  const rel = r.relationships?.[name];
  const data = rel?.data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => (isObject(item) && typeof item.id === "string" ? [item.id] : []));
}
export function readUserIds(r: KgResource): string[] {
  const owner = readRelId(r, "user");
  const assignees = readRelIds(r, "users");
  const set = new Set<string>();
  if (owner) set.add(owner);
  for (const id of assignees) set.add(id);
  return [...set];
}
export function readRelCount(r: KgResource, name: string): number {
  const rel = r.relationships?.[name];
  return typeof rel?.meta?.count === "number" ? rel.meta.count : 0;
}

export async function getProducts(): Promise<KgResource[]> { return parseCollection(await apiFetch(`products?limit=100`)); }
export async function getProduct(id: string): Promise<KgResource | null> { return parseResource(await apiFetch(`products/${id}`)); }
export async function createProduct(
  name: string,
  code: string,
  opts?: {
    metadata?: Record<string, unknown>;
    url?: string;
    distributionStrategy?: string;
    platforms?: string[];
  }
) {
  const attrs: Record<string, unknown> = { name, code };
  if (opts?.metadata) attrs.metadata = opts.metadata;
  if (opts?.url) attrs.url = opts.url;
  if (opts?.distributionStrategy) attrs.distributionStrategy = opts.distributionStrategy;
  if (opts?.platforms?.length) attrs.platforms = opts.platforms;
  return apiFetch("products", { method: "POST", body: { data: { type: "products", attributes: attrs } } });
}
export async function updateProduct(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`products/${id}`, { method: "PATCH", body: { data: { type: "products", attributes: attrs } } });
}
export async function deleteProduct(id: string) { return apiFetch(`products/${id}`, { method: "DELETE" }); }

export async function getPolicies(productId?: string): Promise<KgResource[]> {
  const q = productId ? `product=${productId}&` : "";
  return parseCollection(await apiFetch(`policies?${q}limit=100`));
}
export async function getPolicy(id: string): Promise<KgResource | null> {
  return parseResource(await apiFetch(`policies/${id}`));
}
export async function createPolicy(productId: string, attributes: Record<string, unknown>) {
  return apiFetch("policies", {
    method: "POST",
    body: { data: { type: "policies", attributes, relationships: { product: { data: { type: "products", id: productId } } } } },
  });
}
export async function updatePolicy(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`policies/${id}`, { method: "PATCH", body: { data: { type: "policies", attributes: attrs } } });
}
export async function deletePolicy(id: string) { return apiFetch(`policies/${id}`, { method: "DELETE" }); }
export interface LicenseQuery {
  productId?: string;
  policyId?: string;
  status?: string;
  userId?: string;
  groupId?: string;
  q?: string;
  limit?: number;
  page?: number;
  include?: string;
}
export async function getLicenses(q: LicenseQuery = {}): Promise<KgResource[]> {
  const params = new URLSearchParams();
  const limit = q.limit ?? 100;
  params.set("limit", String(limit));
  if (q.page) {
    params.set("page[size]", String(limit));
    params.set("page[number]", String(q.page));
  }
  if (q.productId) params.set("product", q.productId);
  if (q.policyId) params.set("policy", q.policyId);
  if (q.status) params.set("status", q.status);
  if (q.userId) params.set("user", q.userId);
  if (q.groupId) params.set("group", q.groupId);
  if (q.include) params.set("include", q.include);
  if (q.q) {
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(q.q)) params.set("email", q.q);
    else if (q.q.length >= 8 && /^[0-9a-f-]{8,}$/i.test(q.q)) params.set("id", q.q);
    else params.set("key", q.q);
  }
  return parseCollection(await apiFetch(`licenses?${params.toString()}`));
}
export async function getLicense(id: string): Promise<KgResource | null> {
  return parseResource(await apiFetch(`licenses/${id}`));
}
export async function createLicense(
  policyId: string,
  opts: {
    name?: string;
    metadata?: Record<string, unknown>;
    userId?: string;
    groupId?: string;
    key?: string;
    expiry?: string;
    maxUses?: number;
    protected?: boolean;
  } = {}
) {
  const attrs: Record<string, unknown> = {};
  if (opts.name) attrs.name = opts.name;
  if (opts.metadata && Object.keys(opts.metadata).length > 0) attrs.metadata = opts.metadata;
  if (opts.key) attrs.key = opts.key;
  if (opts.expiry) attrs.expiry = opts.expiry;
  if (opts.maxUses != null) attrs.maxUses = opts.maxUses;
  if (opts.protected != null) attrs.protected = opts.protected;
  const relationships: Record<string, unknown> = {
    policy: { data: { type: "policies", id: policyId } },
  };
  if (opts.userId) relationships.owner = { data: { type: "users", id: opts.userId } };
  if (opts.groupId) relationships.group = { data: { type: "groups", id: opts.groupId } };
  return apiFetch("licenses", {
    method: "POST",
    body: { data: { type: "licenses", attributes: attrs, relationships } },
  });
}
export async function updateLicense(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`licenses/${id}`, { method: "PATCH", body: { data: { type: "licenses", attributes: attrs } } });
}
export async function deleteLicense(id: string) { return apiFetch(`licenses/${id}`, { method: "DELETE" }); }
export async function suspendLicense(id: string) { return apiFetch(`licenses/${id}/actions/suspend`, { method: "POST" }); }
export async function reinstateLicense(id: string) { return apiFetch(`licenses/${id}/actions/reinstate`, { method: "POST" }); }
export async function renewLicense(id: string) { return apiFetch(`licenses/${id}/actions/renew`, { method: "POST" }); }
export async function validateLicense(id: string) { return apiFetch(`licenses/${id}/actions/validate`, { method: "POST" }); }
export async function resetLicenseUsage(id: string) {
  return apiFetch(`licenses/${id}/actions/reset-usage`, { method: "POST" });
}
export async function incrementLicenseUsage(id: string, increment = 1) {
  return apiFetch(`licenses/${id}/actions/increment-usage`, {
    method: "POST",
    body: { meta: { increment } },
  });
}
export async function decrementLicenseUsage(id: string, decrement = 1) {
  return apiFetch(`licenses/${id}/actions/decrement-usage`, {
    method: "POST",
    body: { meta: { decrement } },
  });
}
export async function checkOutLicense(id: string) {
  return apiFetch(`licenses/${id}/actions/check-out`, { method: "POST" });
}
export async function checkInLicense(id: string) {
  return apiFetch(`licenses/${id}/actions/check-in`, { method: "POST" });
}
export async function generateActivationToken(id: string, ttlSeconds = 3600) {
  return apiFetch(`licenses/${id}/tokens`, {
    method: "POST",
    body: {
      data: {
        type: "tokens",
        attributes: { expiry: new Date(Date.now() + ttlSeconds * 1000).toISOString() },
      },
    },
  });
}
export async function getLicenseMachines(id: string): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`licenses/${id}/machines?limit=100`));
}
export async function getLicenseEntitlements(id: string): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`licenses/${id}/entitlements?limit=100`));
}
export async function attachLicenseUsers(id: string, userIds: string[]) {
  return apiFetch(`licenses/${id}/relationships/users`, {
    method: "POST",
    body: { data: userIds.map((uid) => ({ type: "users", id: uid })) },
  });
}
export async function detachLicenseUsers(id: string, userIds: string[]) {
  return apiFetch(`licenses/${id}/relationships/users`, {
    method: "DELETE",
    body: { data: userIds.map((uid) => ({ type: "users", id: uid })) },
  });
}
export async function attachLicenseEntitlements(id: string, entitlementIds: string[]) {
  return apiFetch(`licenses/${id}/relationships/entitlements`, {
    method: "POST",
    body: { data: entitlementIds.map((eid) => ({ type: "entitlements", id: eid })) },
  });
}
export async function detachLicenseEntitlements(id: string, entitlementIds: string[]) {
  return apiFetch(`licenses/${id}/relationships/entitlements`, {
    method: "DELETE",
    body: { data: entitlementIds.map((eid) => ({ type: "entitlements", id: eid })) },
  });
}
export async function changeLicensePolicy(id: string, policyId: string) {
  return apiFetch(`licenses/${id}/policy`, {
    method: "PUT",
    body: { data: { type: "policies", id: policyId } },
  });
}
export async function changeLicenseOwner(id: string, userId: string | null) {
  return apiFetch(`licenses/${id}/owner`, {
    method: "PUT",
    body: { data: userId ? { type: "users", id: userId } : null },
  });
}
export async function changeLicenseGroup(id: string, groupId: string | null) {
  return apiFetch(`licenses/${id}/group`, {
    method: "PUT",
    body: { data: groupId ? { type: "groups", id: groupId } : null },
  });
}

export async function getUsers(q: LicenseQuery = {}): Promise<KgResource[]> {
  const params = new URLSearchParams();
  params.set("limit", String(q.limit ?? 100));
  if (q.productId) params.set("product", q.productId);
  if (q.q) {
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(q.q)) params.set("email", q.q);
    else if (q.q.length >= 8) params.set("id", q.q);
    else params.set("name", q.q);
  }
  return parseCollection(await apiFetch(`users?${params.toString()}`));
}

export async function getUser(id: string): Promise<KgResource | null> { return parseResource(await apiFetch(`users/${id}`)); }
export async function createUser(
  email: string,
  opts?: { firstName?: string; lastName?: string; role?: string; password?: string }
) {
  const attrs: Record<string, string> = { email };
  if (opts?.firstName) attrs.firstName = opts.firstName;
  if (opts?.lastName) attrs.lastName = opts.lastName;
  if (opts?.role) attrs.role = opts.role;
  if (opts?.password) attrs.password = opts.password;
  return apiFetch("users", { method: "POST", body: { data: { type: "users", attributes: attrs } } });
}
export async function updateUser(id: string, attrs: Record<string, any>) {
  return apiFetch(`users/${id}`, { method: "PATCH", body: { data: { type: "users", attributes: attrs } } });
}
export async function deleteUser(id: string) { return apiFetch(`users/${id}`, { method: "DELETE" }); }
export async function banUser(id: string) { return apiFetch(`users/${id}/actions/ban`, { method: "POST" }); }
export async function unbanUser(id: string) { return apiFetch(`users/${id}/actions/unban`, { method: "POST" }); }

export async function getEntitlements(): Promise<KgResource[]> { return parseCollection(await apiFetch(`entitlements?limit=100&_t=${Date.now()}`)); }
export async function getEntitlement(id: string): Promise<KgResource | null> { return parseResource(await apiFetch(`entitlements/${id}`)); }
export async function createEntitlement(name: string, code: string, metadata?: Record<string, any>) {
  const attrs: Record<string, any> = { name, code };
  if (metadata && Object.keys(metadata).length > 0) attrs.metadata = metadata;
  return apiFetch("entitlements", { method: "POST", body: { data: { type: "entitlements", attributes: attrs } } });
}
export async function updateEntitlement(id: string, attrs: Record<string, any>) {
  return apiFetch(`entitlements/${id}`, { method: "PATCH", body: { data: { type: "entitlements", attributes: attrs } } });
}
export async function deleteEntitlement(id: string) { return apiFetch(`entitlements/${id}`, { method: "DELETE" }); }

export const WEBHOOK_EVENTS = [
  "account.updated",
  "license.created", "license.updated", "license.deleted", "license.suspended", "license.reinstated", "license.renewed", "license.expired",
  "machine.created", "machine.updated", "machine.deleted", "machine.heartbeat.ping", "machine.heartbeat.dead", "machine.heartbeat.resurrected",
  "product.created", "product.updated", "product.deleted",
  "policy.created", "policy.updated", "policy.deleted",
  "user.created", "user.updated", "user.deleted", "user.banned", "user.unbanned",
  "group.created", "group.updated", "group.deleted",
  "entitlement.created", "entitlement.updated", "entitlement.deleted",
  "release.created", "release.updated", "release.deleted", "release.published", "release.yanked",
] as const;

export async function getWebhooks() { return parseCollection(await apiFetch(`webhook-endpoints?limit=100&_t=${Date.now()}`)); }
export async function getWebhook(id: string) { return parseResource(await apiFetch(`webhook-endpoints/${id}`)); }
export async function createWebhook(url: string, events: string[], enabled = true) {
  return apiFetch("webhook-endpoints", {
    method: "POST",
    body: { data: { type: "webhook-endpoints", attributes: { url, subscriptions: events, events, enabled } } },
  });
}
export async function updateWebhook(id: string, attrs: Record<string, any>) {
  return apiFetch(`webhook-endpoints/${id}`, { method: "PATCH", body: { data: { type: "webhook-endpoints", attributes: attrs } } });
}
export async function deleteWebhook(id: string) { return apiFetch(`webhook-endpoints/${id}`, { method: "DELETE" }); }
export async function testWebhook(id: string) {
  return apiFetch(`webhook-endpoints/${id}/actions/test`, {
    method: "POST",
    body: { data: { type: "webhook-events", attributes: { event: "webhook.test" } } },
  });
}

export async function getEnvironments(): Promise<KgResource[]> { return parseCollection(await apiFetch(`environments?limit=100&_t=${Date.now()}`)); }
export async function getEnvironment(id: string): Promise<KgResource | null> { return parseResource(await apiFetch(`environments/${id}`)); }
export async function createEnvironment(name: string, code: string, attrs: Record<string, unknown> = {}) {
  return apiFetch("environments", {
    method: "POST",
    body: { data: { type: "environments", attributes: { name, code, ...attrs } } },
  });
}
export async function updateEnvironment(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`environments/${id}`, { method: "PATCH", body: { data: { type: "environments", attributes: attrs } } });
}
export async function deleteEnvironment(id: string) { return apiFetch(`environments/${id}`, { method: "DELETE" }); }

export async function getTokens(): Promise<KgResource[]> { return parseCollection(await apiFetch(`tokens?limit=100&_t=${Date.now()}`)); }
export async function createAdminToken(name: string) {
  return apiFetch("tokens", { method: "POST", body: { data: { type: "tokens", attributes: { name, kind: "admin-token" } } } });
}
export async function regenerateToken(id: string) {
  return apiFetch(`tokens/${id}/actions/regenerate`, { method: "POST" });
}
export async function deleteToken(id: string) { return apiFetch(`tokens/${id}`, { method: "DELETE" }); }

export async function getWebhookEvents(limit = 100): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`webhook-events?limit=${limit}&_t=${Date.now()}`));
}
export async function getWebhookEvent(id: string): Promise<KgResource | null> {
  return parseResource(await apiFetch(`webhook-events/${id}`));
}
export async function retryWebhookEvent(id: string) {
  return apiFetch(`webhook-events/${id}/actions/retry`, { method: "POST" });
}

export async function getRequestLogs(limit = 100): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`request-logs?limit=${limit}&_t=${Date.now()}`));
}
export async function getEventLogs(limit = 100): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`event-logs?limit=${limit}&_t=${Date.now()}`));
}

export async function getAccount(): Promise<KgResource | null> { return parseResource(await apiFetch("/", { method: "GET" })); }
export async function getAccountPlan(): Promise<KgResource | null> { return parseResource(await apiFetch("plan")); }
export async function getReleases(productId?: string, query?: Record<string, string>): Promise<KgResource[]> {
  const params = new URLSearchParams({ limit: "100", _t: Date.now().toString() });
  if (productId) params.set("product", productId);
  if (query) for (const [k, v] of Object.entries(query)) params.set(k, v);
  return parseCollection(await apiFetch(`releases?${params.toString()}`));
}

export async function getRelease(id: string, productId?: string): Promise<KgResource | null> {
  const params = new URLSearchParams({ _t: Date.now().toString() });
  if (productId) params.set("product", productId);
  return parseResource(await apiFetch(`releases/${id}?${params.toString()}`));
}

export async function createRelease(productId: string, attrs: Record<string, unknown>) {
  return apiFetch("releases", {
    method: "POST",
    body: { data: { type: "releases", attributes: attrs, relationships: { product: { data: { type: "products", id: productId } } } } },
  });
}

export async function updateRelease(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`releases/${id}`, { method: "PATCH", body: { data: { type: "releases", attributes: attrs } } });
}

export async function deleteRelease(id: string) { return apiFetch(`releases/${id}`, { method: "DELETE" }); }

export async function publishRelease(id: string) {
  return apiFetch(`releases/${id}/actions/publish`, { method: "POST" });
}

export async function yankRelease(id: string) {
  return apiFetch(`releases/${id}/actions/yank`, { method: "POST" });
}

export async function upgradeRelease(id: string, constraint?: string, productId?: string, pkg?: string, channel?: string) {
  const params = new URLSearchParams({ _t: Date.now().toString() });
  if (constraint) params.set("constraint", constraint);
  if (productId) params.set("product", productId);
  if (pkg) params.set("package", pkg);
  if (channel) params.set("channel", channel);
  return parseResource(await apiFetch(`releases/${id}/upgrade?${params.toString()}`));
}

export async function getArtifacts(releaseId: string): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`releases/${releaseId}/artifacts?limit=100&_t=${Date.now()}`));
}

export async function getArtifact(id: string): Promise<KgResource | null> {
  return parseResource(await apiFetch(`artifacts/${id}?_t=${Date.now()}`));
}

export async function createArtifact(releaseId: string, attrs: Record<string, unknown>) {
  return apiFetch("artifacts", {
    method: "POST",
    body: { data: { type: "artifacts", attributes: attrs, relationships: { release: { data: { type: "releases", id: releaseId } } } } },
  });
}


export async function createArtifactWithUpload(releaseId: string, attrs: Record<string, unknown>): Promise<{ uploadUrl: string }> {
  const token = await getToken();
  const res = await fetch(url("artifacts"), {
    method: "POST",
    redirect: "manual",
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "keygen-dashboard/1.0 (self-hosted dashboard)",
    },
    body: JSON.stringify({
      data: {
        type: "artifacts",
        attributes: attrs,
        relationships: { release: { data: { type: "releases", id: releaseId } } },
      },
    }),
  });
  if (res.status === 204) invalidateKeygenCache();
  if (res.status !== 307) {
    let msg = `Unexpected status ${res.status} from Keygen`;
    try {
      const raw: unknown = await res.json();
      if (isObject(raw) && Array.isArray(raw.errors) && raw.errors.length > 0) {
        const e = raw.errors[0];
        const title = isObject(e) && typeof e.title === "string" ? e.title : "Error";
        const detail = isObject(e) && typeof e.detail === "string" ? e.detail : "";
        msg = `${title}: ${detail}`;
      }
    } catch {  }
    throw new Error(msg);
  }
  const uploadUrl = res.headers.get("location") || "";
  if (!uploadUrl) throw new Error("Keygen did not return an upload URL");
  invalidateKeygenCache();
  return { uploadUrl };
}

export async function updateArtifact(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`artifacts/${id}`, { method: "PATCH", body: { data: { type: "artifacts", attributes: attrs } } });
}

export async function deleteArtifact(id: string) { return apiFetch(`artifacts/${id}`, { method: "DELETE" }); }

export async function uploadArtifactFile(uploadUrl: string, file: File) {
  return fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type || "application/octet-stream" } });
}


export function artifactDownloadUrl(id: string): string {
  return `${baseUrl()}/v1/accounts/${accountId()}/artifacts/${id}`;
}

export async function getPolicyEntitlements(id: string): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`policies/${id}/entitlements?limit=100&_t=${Date.now()}`));
}
export async function attachPolicyEntitlements(id: string, entitlementIds: string[]) {
  return apiFetch(`policies/${id}/relationships/entitlements`, {
    method: "POST",
    body: { data: entitlementIds.map((eid) => ({ type: "entitlements", id: eid })) },
  });
}
export async function detachPolicyEntitlements(id: string, entitlementIds: string[]) {
  return apiFetch(`policies/${id}/relationships/entitlements`, {
    method: "DELETE",
    body: { data: entitlementIds.map((eid) => ({ type: "entitlements", id: eid })) },
  });
}

export async function updateUserPassword(id: string, password: string) {
  return apiFetch(`users/${id}/actions/update-password`, {
    method: "POST",
    body: { data: { type: "passwords", attributes: { password } } },
  });
}
export async function resetUserPassword(id: string) {
  return apiFetch(`users/${id}/actions/reset-password`, { method: "POST" });
}

export async function getPackages(productId?: string): Promise<KgResource[]> {
  const params = new URLSearchParams({ limit: "100", _t: Date.now().toString() });
  if (productId) params.set("product", productId);
  return parseCollection(await apiFetch(`packages?${params.toString()}`));
}

export async function getPackage(id: string): Promise<KgResource | null> {
  return parseResource(await apiFetch(`packages/${id}?_t=${Date.now()}`));
}

export async function createPackage(productId: string, attrs: Record<string, unknown>) {
  return apiFetch("packages", {
    method: "POST",
    body: { data: { type: "packages", attributes: attrs, relationships: { product: { data: { type: "products", id: productId } } } } },
  });
}

export async function updatePackage(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`packages/${id}`, { method: "PATCH", body: { data: { type: "packages", attributes: attrs } } });
}

export async function deletePackage(id: string) { return apiFetch(`packages/${id}`, { method: "DELETE" }); }

export interface MachineQuery {
  licenseId?: string;
  productId?: string;
  userId?: string;
  groupId?: string;
  fingerprint?: string;
  limit?: number;
}
export async function getMachines(q: MachineQuery = {}): Promise<KgResource[]> {
  const params = new URLSearchParams({ limit: String(q.limit ?? 100) });
  if (q.licenseId) params.set("license", q.licenseId);
  if (q.productId) params.set("product", q.productId);
  if (q.userId) params.set("user", q.userId);
  if (q.groupId) params.set("group", q.groupId);
  if (q.fingerprint) params.set("fingerprint", q.fingerprint);
  return parseCollection(await apiFetch(`machines?${params.toString()}`));
}
export async function getMachine(id: string): Promise<KgResource | null> {
  return parseResource(await apiFetch(`machines/${id}`));
}
export async function activateMachine(data: {
  fingerprint: string;
  licenseId: string;
  name?: string;
  platform?: string;
  hostname?: string;
  cores?: number;
  ip?: string;
}) {
  const attrs: Record<string, unknown> = { fingerprint: data.fingerprint };
  if (data.name) attrs.name = data.name;
  if (data.platform) attrs.platform = data.platform;
  if (data.hostname) attrs.hostname = data.hostname;
  if (data.cores != null) attrs.cores = data.cores;
  if (data.ip) attrs.ip = data.ip;
  return apiFetch("machines", {
    method: "POST",
    body: {
      data: {
        type: "machines",
        attributes: attrs,
        relationships: { license: { data: { type: "licenses", id: data.licenseId } } },
      },
    },
  });
}
export async function updateMachine(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`machines/${id}`, { method: "PATCH", body: { data: { type: "machines", attributes: attrs } } });
}
export async function deactivateMachine(id: string) {
  return apiFetch(`machines/${id}`, { method: "DELETE" });
}
export async function pingMachine(id: string) {
  return apiFetch(`machines/${id}/actions/ping`, { method: "POST" });
}
export async function resetMachineHeartbeat(id: string) {
  return apiFetch(`machines/${id}/actions/reset`, { method: "POST" });
}

export async function getGroups(): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`groups?limit=100&_t=${Date.now()}`));
}
export async function getGroup(id: string): Promise<KgResource | null> {
  return parseResource(await apiFetch(`groups/${id}`));
}
export async function createGroup(attrs: {
  name: string;
  maxLicenses?: number;
  maxMachines?: number;
  maxUsers?: number;
}) {
  return apiFetch("groups", {
    method: "POST",
    body: { data: { type: "groups", attributes: attrs } },
  });
}
export async function updateGroup(id: string, attrs: Record<string, unknown>) {
  return apiFetch(`groups/${id}`, { method: "PATCH", body: { data: { type: "groups", attributes: attrs } } });
}
export async function deleteGroup(id: string) {
  return apiFetch(`groups/${id}`, { method: "DELETE" });
}
export async function getGroupUsers(id: string): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`groups/${id}/users?limit=100`));
}
export async function getGroupLicenses(id: string): Promise<KgResource[]> {
  return parseCollection(await apiFetch(`groups/${id}/licenses?limit=100`));
}
export async function addGroupUser(groupId: string, userId: string) {
  return apiFetch(`groups/${groupId}/relationships/users`, {
    method: "POST",
    body: { data: [{ type: "users", id: userId }] },
  });
}
export async function removeGroupUser(groupId: string, userId: string) {
  return apiFetch(`groups/${groupId}/relationships/users`, {
    method: "DELETE",
    body: { data: [{ type: "users", id: userId }] },
  });
}
export async function addGroupLicense(groupId: string, licenseId: string) {
  return apiFetch(`groups/${groupId}/relationships/licenses`, {
    method: "POST",
    body: { data: [{ type: "licenses", id: licenseId }] },
  });
}
export async function removeGroupLicense(groupId: string, licenseId: string) {
  return apiFetch(`groups/${groupId}/relationships/licenses`, {
    method: "DELETE",
    body: { data: [{ type: "licenses", id: licenseId }] },
  });
}

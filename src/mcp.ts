
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import * as kg from "./keygen";
import {
  checkRateLimit,
  getClientRateLimitKey,
  rateLimitResponse,
  type RequestIpServer,
} from "./auth/rate-limit";

const TOKENS = new Map<string, string>();
let loadedTokenValue: string | null = null;
function loadTokens(): void {
  TOKENS.clear();
  const raw = process.env.MCP_TOKENS?.trim() || "";
  loadedTokenValue = raw;
  for (const part of raw.split(",")) {
    const t = part.trim();
    if (!t) continue;
    if (t.includes(":")) {
      const [label, token] = t.split(":");
      TOKENS.set(token.trim(), label.trim());
    } else {
      TOKENS.set(t, "mcp");
    }
  }
}

function ensureTokensLoaded(): void {
  const raw = process.env.MCP_TOKENS?.trim() || "";
  if (raw !== loadedTokenValue) loadTokens();
}

function isMcpEnabled(): boolean {
  ensureTokensLoaded();
  return TOKENS.size > 0;
}

const MAX_CONCURRENT = Math.max(1, Number(process.env.MCP_MAX_CONCURRENT || 2));
const MIN_SPACING_MS = Math.max(0, Number(process.env.MCP_MIN_SPACING_MS || 250));
let mcpActive = 0;
let mcpLastStart = 0;
const mcpWaitQueue: Array<() => void> = [];

function mcpScheduleSlot(): Promise<void> {
  return new Promise((resolve) => {
    const tryRun = () => {
      const now = Date.now();
      const wait = mcpLastStart + MIN_SPACING_MS - now;
      if (mcpActive < MAX_CONCURRENT && wait <= 0) {
        mcpActive += 1;
        mcpLastStart = now;
        resolve();
      } else {
        mcpWaitQueue.push(() => tryRun());
        if (wait > 0) setTimeout(tryRun, wait);
      }
    };
    tryRun();
  });
}
function mcpReleaseSlot(): void {
  mcpActive = Math.max(0, mcpActive - 1);
  const next = mcpWaitQueue.shift();
  if (next) next();
}

type Args = Record<string, unknown>;
type ToolFn = (args: Args) => Promise<unknown>;

const DESTRUCTIVE = new Set([
  "delete_product", "delete_policy", "delete_license", "delete_user", "delete_entitlement",
  "delete_webhook", "delete_environment", "delete_token", "delete_release", "delete_artifact",
  "delete_package", "deactivate_machine", "delete_group", "ban_user", "yank_release",
]);


function wrap(name: string, description: string, schema: Record<string, z.ZodTypeAny>, fn: ToolFn, opts: { destructive?: boolean; requireConfirm?: boolean } = {}): void {
  const destructive = opts.destructive || (opts.requireConfirm !== false && DESTRUCTIVE.has(name));
  const inputSchema: Record<string, z.ZodTypeAny> = { ...schema };
  if (destructive) inputSchema.confirm = z.literal(true).describe("MUST be true to confirm this destructive action");
  const hasConfirm = destructive;

  mcp.registerTool(name, {
    title: name,
    description,
    inputSchema,
  }, async (args) => {
    const started = Date.now();
    if (hasConfirm && args.confirm !== true) {
      return {
        content: [{ type: "text", text: `Destructive action requires confirm: true. Call again with "confirm": true to proceed.` }],
        isError: true,
      };
    }
    try {
      await mcpScheduleSlot();
      const result = await fn(args as Args);
      const text = typeof result === "string" ? result : JSON.stringify(result, null, 2);
      console.log(`[mcp:${currentTokenLabel()}] ${name} ok in ${Date.now() - started}ms`);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`[mcp:${currentTokenLabel()}] ${name} FAILED: ${msg}`);
      return {
        content: [{ type: "text", text: `Error: ${msg}` }],
        isError: true,
      };
    } finally {
      mcpReleaseSlot();
    }
  });
}


function res(r: unknown): string {
  if (r === null || r === undefined) return "null";
  return JSON.stringify(r, null, 2);
}

let mcp: McpServer;

function registerTools(): void {
  wrap("list_products", "List products (first 100).", {}, async () => res(await kg.getProducts()));
  wrap("get_product", "Get a product by ID.", { id: z.string() }, async ({ id }) => res(await kg.getProduct(id as string)));
  wrap("create_product", "Create a product. code is the unique product code.",
    { name: z.string(), code: z.string(), metadata: z.record(z.string(), z.unknown()).optional(), url: z.string().optional(), distributionStrategy: z.string().optional(), platforms: z.array(z.string()).optional() },
    async (a) => res(await kg.createProduct(a.name as string, a.code as string, {
      metadata: a.metadata as Record<string, unknown> | undefined,
      url: a.url as string | undefined,
      distributionStrategy: a.distributionStrategy as string | undefined,
      platforms: a.platforms as string[] | undefined,
    })));
  wrap("update_product", "Update a product's attributes.", { id: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ id, attributes }) => res(await kg.updateProduct(id as string, attributes as Record<string, unknown>)));
  wrap("delete_product", "Delete a product. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteProduct(id as string)), { destructive: true });

  wrap("list_policies", "List policies, optionally filtered by product.", { productId: z.string().optional() }, async ({ productId }) => res(await kg.getPolicies(productId as string | undefined)));
  wrap("get_policy", "Get a policy by ID.", { id: z.string() }, async ({ id }) => res(await kg.getPolicy(id as string)));
  wrap("create_policy", "Create a policy for a product. Pass attributes per Keygen policy schema (e.g. duration, maxMachines, scheme).",
    { productId: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ productId, attributes }) => res(await kg.createPolicy(productId as string, attributes as Record<string, unknown>)));
  wrap("update_policy", "Update a policy's attributes.", { id: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ id, attributes }) => res(await kg.updatePolicy(id as string, attributes as Record<string, unknown>)));
  wrap("delete_policy", "Delete a policy. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deletePolicy(id as string)), { destructive: true });

  wrap("list_licenses", "List licenses, optionally filtered (productId, policyId, status, limit).",
    { productId: z.string().optional(), policyId: z.string().optional(), status: z.string().optional(), limit: z.number().int().positive().max(1000).optional() },
    async ({ productId, policyId, status, limit }) => res(await kg.getLicenses({ productId: productId as string | undefined, policyId: policyId as string | undefined, status: status as string | undefined, limit: limit as number | undefined })));
  wrap("get_license", "Get a license by ID.", { id: z.string() }, async ({ id }) => res(await kg.getLicense(id as string)));
  wrap("create_license", "Create a license for a policy. key optional (auto-generated if omitted; immutable once set).",
    { policyId: z.string(), name: z.string().optional(), key: z.string().optional(), expiry: z.string().optional(), maxUses: z.number().int().nonnegative().optional(), protected: z.boolean().optional(), userId: z.string().optional(), groupId: z.string().optional(), metadata: z.record(z.string(), z.unknown()).optional() },
    async (a) => res(await kg.createLicense(a.policyId as string, {
      name: a.name as string | undefined, key: a.key as string | undefined, expiry: a.expiry as string | undefined,
      maxUses: a.maxUses as number | undefined, protected: a.protected as boolean | undefined,
      userId: a.userId as string | undefined, groupId: a.groupId as string | undefined,
      metadata: a.metadata as Record<string, unknown> | undefined,
    })));
  wrap("update_license", "Update a license's attributes (name, expiry, metadata, maxUses, ...).", { id: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ id, attributes }) => res(await kg.updateLicense(id as string, attributes as Record<string, unknown>)));
  wrap("delete_license", "Delete a license. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteLicense(id as string)), { destructive: true });
  wrap("suspend_license", "Suspend a license — it will always fail validation.", { id: z.string() }, async ({ id }) => res(await kg.suspendLicense(id as string)));
  wrap("reinstate_license", "Reinstate a suspended license.", { id: z.string() }, async ({ id }) => res(await kg.reinstateLicense(id as string)));
  wrap("renew_license", "Renew a license (resets expiry per policy duration).", { id: z.string() }, async ({ id }) => res(await kg.renewLicense(id as string)));
  wrap("validate_license", "Validate a license (returns validity + details).", { id: z.string() }, async ({ id }) => res(await kg.validateLicense(id as string)));
  wrap("reset_license_usage", "Reset a license's usage counter.", { id: z.string() }, async ({ id }) => res(await kg.resetLicenseUsage(id as string)));
  wrap("increment_license_usage", "Increment a license's usage count.", { id: z.string(), increment: z.number().int().positive().default(1) }, async ({ id, increment }) => res(await kg.incrementLicenseUsage(id as string, increment as number)));
  wrap("decrement_license_usage", "Decrement a license's usage count.", { id: z.string(), decrement: z.number().int().positive().default(1) }, async ({ id, decrement }) => res(await kg.decrementLicenseUsage(id as string, decrement as number)));
  wrap("generate_activation_token", "Generate an activation token for a license (default TTL 3600s).", { id: z.string(), ttlSeconds: z.number().int().positive().optional() }, async ({ id, ttlSeconds }) => res(await kg.generateActivationToken(id as string, ttlSeconds as number | undefined)));
  wrap("list_license_machines", "List machines for a license.", { id: z.string() }, async ({ id }) => res(await kg.getLicenseMachines(id as string)));
  wrap("list_license_entitlements", "List entitlements for a license.", { id: z.string() }, async ({ id }) => res(await kg.getLicenseEntitlements(id as string)));
  wrap("attach_license_entitlements", "Attach entitlements to a license.", { id: z.string(), entitlementIds: z.array(z.string()) }, async ({ id, entitlementIds }) => res(await kg.attachLicenseEntitlements(id as string, entitlementIds as string[])));
  wrap("detach_license_entitlements", "Detach entitlements from a license.", { id: z.string(), entitlementIds: z.array(z.string()) }, async ({ id, entitlementIds }) => res(await kg.detachLicenseEntitlements(id as string, entitlementIds as string[])));
  wrap("attach_license_users", "Attach users to a license.", { id: z.string(), userIds: z.array(z.string()) }, async ({ id, userIds }) => res(await kg.attachLicenseUsers(id as string, userIds as string[])));
  wrap("detach_license_users", "Detach users from a license.", { id: z.string(), userIds: z.array(z.string()) }, async ({ id, userIds }) => res(await kg.detachLicenseUsers(id as string, userIds as string[])));
  wrap("change_license_policy", "Move a license to a different policy.", { id: z.string(), policyId: z.string() }, async ({ id, policyId }) => res(await kg.changeLicensePolicy(id as string, policyId as string)));
  wrap("change_license_owner", "Change a license's owner. Pass null to clear.", { id: z.string(), userId: z.string().nullable() }, async ({ id, userId }) => res(await kg.changeLicenseOwner(id as string, userId as string | null)));
  wrap("change_license_group", "Change a license's group. Pass null to clear.", { id: z.string(), groupId: z.string().nullable() }, async ({ id, groupId }) => res(await kg.changeLicenseGroup(id as string, groupId as string | null)));

  wrap("list_users", "List users, optionally filtered (productId, limit).", { productId: z.string().optional(), limit: z.number().int().positive().max(1000).optional() }, async ({ productId, limit }) => res(await kg.getUsers({ productId: productId as string | undefined, limit: limit as number | undefined })));
  wrap("get_user", "Get a user by ID.", { id: z.string() }, async ({ id }) => res(await kg.getUser(id as string)));
  wrap("create_user", "Create a user (email required).", { email: z.string().email(), firstName: z.string().optional(), lastName: z.string().optional(), role: z.string().optional(), password: z.string().optional() }, async (a) => res(await kg.createUser(a.email as string, { firstName: a.firstName as string | undefined, lastName: a.lastName as string | undefined, role: a.role as string | undefined, password: a.password as string | undefined })));
  wrap("update_user", "Update a user's attributes.", { id: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ id, attributes }) => res(await kg.updateUser(id as string, attributes as Record<string, unknown>)));
  wrap("delete_user", "Delete a user. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteUser(id as string)), { destructive: true });
  wrap("ban_user", "Ban a user — they can no longer authenticate.", { id: z.string() }, async ({ id }) => res(await kg.banUser(id as string)), { destructive: true });
  wrap("unban_user", "Unban a user.", { id: z.string() }, async ({ id }) => res(await kg.unbanUser(id as string)));

  wrap("list_entitlements", "List all entitlements.", {}, async () => res(await kg.getEntitlements()));
  wrap("get_entitlement", "Get an entitlement by ID.", { id: z.string() }, async ({ id }) => res(await kg.getEntitlement(id as string)));
  wrap("create_entitlement", "Create an entitlement (code is the unique code).", { name: z.string(), code: z.string(), metadata: z.record(z.string(), z.unknown()).optional() }, async (a) => res(await kg.createEntitlement(a.name as string, a.code as string, a.metadata as Record<string, unknown> | undefined)));
  wrap("update_entitlement", "Update an entitlement's attributes.", { id: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ id, attributes }) => res(await kg.updateEntitlement(id as string, attributes as Record<string, unknown>)));
  wrap("delete_entitlement", "Delete an entitlement. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteEntitlement(id as string)), { destructive: true });

  wrap("list_webhooks", "List webhook endpoints.", {}, async () => res(await kg.getWebhooks()));
  wrap("get_webhook", "Get a webhook endpoint by ID.", { id: z.string() }, async ({ id }) => res(await kg.getWebhook(id as string)));
  wrap("create_webhook", "Create a webhook endpoint (url + event subscriptions).", { url: z.string().url(), events: z.array(z.string()), enabled: z.boolean().optional() }, async (a) => res(await kg.createWebhook(a.url as string, a.events as string[], (a.enabled as boolean | undefined) ?? true)));
  wrap("update_webhook", "Update a webhook endpoint.", { id: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ id, attributes }) => res(await kg.updateWebhook(id as string, attributes as Record<string, unknown>)));
  wrap("delete_webhook", "Delete a webhook endpoint. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteWebhook(id as string)), { destructive: true });
  wrap("test_webhook", "Send a test event to a webhook endpoint.", { id: z.string() }, async ({ id }) => res(await kg.testWebhook(id as string)));

  wrap("list_environments", "List Keygen environments.", {}, async () => res(await kg.getEnvironments()));
  wrap("get_environment", "Get an environment by ID.", { id: z.string() }, async ({ id }) => res(await kg.getEnvironment(id as string)));
  wrap("create_environment", "Create a Keygen environment (e.g. sandbox / staging).", { name: z.string(), code: z.string(), isolationStrategy: z.enum(["ISOLATED", "SHARED"]).optional() }, async (a) => res(await kg.createEnvironment(a.name as string, a.code as string, { isolationStrategy: a.isolationStrategy as string | undefined })));
  wrap("delete_environment", "Delete an environment and all resources in it. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteEnvironment(id as string)), { destructive: true });

  wrap("list_releases", "List releases, optionally filtered by product.", { productId: z.string().optional() }, async ({ productId }) => res(await kg.getReleases(productId as string | undefined)));
  wrap("get_release", "Get a release by ID.", { id: z.string() }, async ({ id }) => res(await kg.getRelease(id as string)));
  wrap("create_release", "Create a release for a product.", { productId: z.string(), attributes: z.record(z.string(), z.unknown()) }, async ({ productId, attributes }) => res(await kg.createRelease(productId as string, attributes as Record<string, unknown>)));
  wrap("publish_release", "Publish a release.", { id: z.string() }, async ({ id }) => res(await kg.publishRelease(id as string)));
  wrap("yank_release", "Yank a release (unpublish). Reversible via re-publish.", { id: z.string() }, async ({ id }) => res(await kg.yankRelease(id as string)), { destructive: true });
  wrap("delete_release", "Delete a release. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteRelease(id as string)), { destructive: true });

  wrap("list_machines", "List machines, optionally filtered (licenseId, productId, userId).", { licenseId: z.string().optional(), productId: z.string().optional(), userId: z.string().optional(), limit: z.number().int().positive().max(1000).optional() }, async ({ licenseId, productId, userId, limit }) => res(await kg.getMachines({ licenseId: licenseId as string | undefined, productId: productId as string | undefined, userId: userId as string | undefined, limit: limit as number | undefined })));
  wrap("get_machine", "Get a machine by ID.", { id: z.string() }, async ({ id }) => res(await kg.getMachine(id as string)));
  wrap("activate_machine", "Activate a machine for a license.", { licenseId: z.string(), fingerprint: z.string(), name: z.string().optional(), platform: z.string().optional(), hostname: z.string().optional(), cores: z.number().int().nonnegative().optional(), ip: z.string().optional() }, async (a) => res(await kg.activateMachine({ licenseId: a.licenseId as string, fingerprint: a.fingerprint as string, name: a.name as string | undefined, platform: a.platform as string | undefined, hostname: a.hostname as string | undefined, cores: a.cores as number | undefined, ip: a.ip as string | undefined })));
  wrap("deactivate_machine", "Deactivate (delete) a machine. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deactivateMachine(id as string)), { destructive: true });

  wrap("list_groups", "List groups.", {}, async () => res(await kg.getGroups()));
  wrap("get_group", "Get a group by ID.", { id: z.string() }, async ({ id }) => res(await kg.getGroup(id as string)));
  wrap("create_group", "Create a group.", { name: z.string(), maxLicenses: z.number().int().nonnegative().optional(), maxMachines: z.number().int().nonnegative().optional(), maxUsers: z.number().int().nonnegative().optional() }, async (a) => res(await kg.createGroup({ name: a.name as string, maxLicenses: a.maxLicenses as number | undefined, maxMachines: a.maxMachines as number | undefined, maxUsers: a.maxUsers as number | undefined })));
  wrap("delete_group", "Delete a group. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteGroup(id as string)), { destructive: true });

  wrap("get_account", "Get account details.", {}, async () => res(await kg.getAccount()));
  wrap("get_account_plan", "Get the account's plan.", {}, async () => res(await kg.getAccountPlan()));
  wrap("list_tokens", "List API tokens.", {}, async () => res(await kg.getTokens()));
  wrap("create_admin_token", "Create an admin token.", { name: z.string() }, async ({ name }) => res(await kg.createAdminToken(name as string)));
  wrap("delete_token", "Delete an API token. Irreversible.", { id: z.string() }, async ({ id }) => res(await kg.deleteToken(id as string)), { destructive: true });
  wrap("list_event_logs", "List account event logs (audit trail).", { limit: z.number().int().positive().max(1000).optional() }, async ({ limit }) => res(await kg.getEventLogs(limit as number | undefined)));
}

let currentToken = "unknown";
function currentTokenLabel(): string {
  return currentToken;
}

function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}


export function verifyMcpToken(authHeader: string | null | undefined): string | null {
  if (!isMcpEnabled()) return null;
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  for (const [known, label] of TOKENS) {
    if (safeCompare(known, token)) return label;
  }
  return null;
}

export async function handleMcpRequest(
  request: Request,
  server?: RequestIpServer | null
): Promise<Response> {
  if (!isMcpEnabled()) {
    return new Response(JSON.stringify({ error: "MCP not enabled" }), { status: 404, headers: { "Content-Type": "application/json" } });
  }

  const clientKey = getClientRateLimitKey(request, server);
  const requestLimit = checkRateLimit(`mcp:request:${clientKey}`, 60, 60 * 1000);
  if (!requestLimit.allowed) return rateLimitResponse(requestLimit, "Too many MCP requests");

  const label = verifyMcpToken(request.headers.get("authorization"));
  if (!label) {
    const authLimit = checkRateLimit(`mcp:auth:${clientKey}`, 10, 5 * 60 * 1000);
    if (!authLimit.allowed) return rateLimitResponse(authLimit, "Too many invalid MCP credentials");
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
  }
  currentToken = label;
  if (!mcp) buildMcpServer();

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await mcp.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await transport.close();
  }
}

export function buildMcpServer(): McpServer {
  mcp = new McpServer({ name: "keygen-dashboard-mcp", version: "1.0.0" }, {
    capabilities: { tools: {} },
    instructions: "Manage Keygen products, policies, licenses, entitlements, users, machines, groups, webhooks, releases and environments. Destructive actions require confirm: true.",
  });
  registerTools();
  return mcp;
}

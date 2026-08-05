/**
 * JSONPlaceholder test API — https://jsonplaceholder.typicode.com
 * Used by tool execute() handlers to return real HTTP response data.
 */

import { ApiResult, CompletionResult } from "../../npl";


const BASE_URL =
  process.env.JSONPLACEHOLDER_BASE_URL ||
  "https://jsonplaceholder.typicode.com";

interface JpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

/** Minimal fetch response — avoids global `Response` / `RequestInit` conflicts. */
interface HttpFetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

async function jpRequest(
  path: string,
  options: JpRequestOptions = {},
): Promise<unknown> {
  const method = options.method || "GET";
  const url = `${BASE_URL}${path}`;
  console.log(`[jsonplaceholder] ${method} ${url}`);

  const res = (await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...options.headers },
    body: options.body,
  })) as HttpFetchResponse;

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error(
      `[jsonplaceholder] ${method} ${path} failed:`,
      res.status,
      text,
    );
    throw new Error(`JSONPlaceholder ${res.status} ${path}: ${text}`);
  }

  const data = await res.json();
  console.log(`[jsonplaceholder] ${method} ${path} response:`, data);
  return data;
}

/** Stable fake post id from campaign name (1–100). */
function campaignPostId(campaign: unknown): number {
  let hash = 0;
  for (const c of String(campaign || "")) {
    hash = (hash + c.charCodeAt(0)) % 10000;
  }
  return (hash % 100) + 1;
}

/**
 * Recharge → POST /posts (simulated transaction record).
 */
export async function recharge({
  amount,
  network,
  phone,
  sessionId,
}: {
  amount?: unknown;
  network?: unknown;
  phone?: unknown;
  sessionId?: string;
}): Promise<ApiResult> {
  const body = JSON.stringify({
    amount,
    network,
    phone,
    sessionId,
    type: "recharge",
  });
  const data = await jpRequest("/posts", {
    method: "POST",
    body: JSON.stringify({
      title: `Recharge ₦${amount} ${network}`,
      body,
      userId: 1,
    }),
  });
  console.log("[recharge] data", data);
  return {
    method: "POST",
    endpoint: "/posts",
    data,
  };
}

/**
 * Create campaign → POST /posts
 */
export async function createCampaign({
  title,
  goal,
  category,
  sessionId,
}: {
  title?: unknown;
  goal?: unknown;
  category?: unknown;
  sessionId?: string;
}): Promise<ApiResult> {
  const data = await jpRequest("/posts", {
    method: "POST",
    body: JSON.stringify({
      title,
      body: goal,
      userId: 1,
      meta: { sessionId, type: "campaign", category },
    }),
  });
  return { method: "POST", endpoint: "/posts", data };
}

/**
 * Support campaign → POST /comments (donation note).
 */
export async function supportCampaign({
  campaign,
  amount,
  sessionId,
}: {
  campaign?: unknown;
  amount?: unknown;
  sessionId?: string;
}): Promise<ApiResult> {
  const postId = campaignPostId(campaign);
  const data = await jpRequest("/comments", {
    method: "POST",
    body: JSON.stringify({
      postId,
      name: campaign,
      email: "donor@example.com",
      body: `Donation: ₦${amount} (session: ${sessionId})`,
    }),
  });
  return { method: "POST", endpoint: "/comments", data, postId };
}

/**
 * Manage campaign → GET or PATCH /posts/:id
 */
export async function manageCampaign({
  campaign,
  action,
  sessionId,
}: {
  campaign?: unknown;
  action?: unknown;
  sessionId?: string;
}): Promise<ApiResult> {
  const postId = campaignPostId(campaign);
  const readActions = new Set(["view", "check", "monitor"]);

  if (readActions.has(String(action))) {
    const data = await jpRequest(`/posts/${postId}`, { method: "GET" });
    return { method: "GET", endpoint: `/posts/${postId}`, data };
  }

  const data = await jpRequest(`/posts/${postId}`, {
    method: "PATCH",
    body: JSON.stringify({
      title: campaign,
      body: `Action: ${action} (session: ${sessionId})`,
    }),
  });
  return { method: "PATCH", endpoint: `/posts/${postId}`, data };
}

/**
 * Create community → POST /albums + POST /posts for description
 */
export async function createCommunity({
  name,
  description,
  sessionId,
  category,
}: {
  name?: unknown;
  description?: unknown;
  sessionId?: string;
  category?: unknown;
}): Promise<ApiResult> {
  const album = (await jpRequest("/albums", {
    method: "POST",
    body: JSON.stringify({
      title: name,
      userId: 1,
    }),
  })) as { id?: number };

  const post = await jpRequest("/posts", {
    method: "POST",
    body: JSON.stringify({
      title: name,
      body: description,
      userId: 1,
      meta: { sessionId, type: "community", albumId: album.id, category },
    }),
  });

  return {
    method: "POST",
    endpoint: "/albums + /posts",
    data: { album, post },
  };
}

/** GET /albums — used as category list for demos */
export async function listCategories() {
  const albums = (await jpRequest("/albums", { method: "GET" })) as Array<{
    id: number;
    title: string;
  }>;
  return (Array.isArray(albums) ? albums : []).slice(0, 8).map((a) => ({
    value: String(a.id),
    label: a.title,
  }));
}

/** GET /posts — used as campaign list for demos */
export async function listCampaigns() {
  const posts = (await jpRequest("/posts", { method: "GET" })) as Array<{
    title: string;
  }>;
  return (Array.isArray(posts) ? posts : []).slice(0, 10).map((p) => ({
    value: p.title,
    label: p.title,
  }));
}

/** Human-readable API result appended to the chat response. */
export function formatApiResponse(completion: CompletionResult | null): string {
  if (!completion) return "";

  if (!completion.ok) {
    const failMsg = completion.returnMessage || completion.error || "unknown error";
    return `\n\n${failMsg}`;
  }

  if (completion.returnMessage) {
    return `\n\n${completion.returnMessage}`;
  }

  const api = completion.api;
  if (!api?.data) return "";

  return [
    "",
    `API response (${api.method} ${api.endpoint}):`,
    JSON.stringify(api.data, null, 2),
  ].join("\n");
}

export { BASE_URL, jpRequest };

/**
 * HTTP helpers for fetchOptions and execute.
 * Uses API_BASE_URL or JSONPLACEHOLDER_BASE_URL from env.
 */

import type { ExecuteHandler, ParamOption } from "../../types";
import { renderObject } from "./template";

export const BASE_URL =
  process.env.API_BASE_URL ||
  process.env.JSONPLACEHOLDER_BASE_URL ||
  "https://jsonplaceholder.typicode.com";

interface HttpRequestOptions {
  method?: string;
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
}

/** Minimal fetch response shape — avoids global `Response` type conflicts (e.g. Express). */
interface HttpFetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

interface ListConfig {
  method?: string;
  path: string;
  map?: { value: string; label: string };
  limit?: number;
}

interface WhatsAppListConfig {
  method?: string;
  path: string;
  map?: { id: string; title: string; description?: string };
  limit?: number;
}

export function mapToOptions(
  items: unknown,
  map: { value: string; label: string },
  limit?: number,
): ParamOption[] {
  const list = Array.isArray(items) ? items : [];
  const sliced = limit ? list.slice(0, limit) : list;
  return sliced.map((item: Record<string, unknown>) => ({
    value: String(item[map.value] ?? item.id ?? ""),
    label: String(item[map.label] ?? item.title ?? item.name ?? ""),
  }));
}

function resolveListConfig(spec: Record<string, unknown>): ListConfig {
  return {
    method: (spec.method as string) || "GET",
    path: (spec.path as string) || (spec.get as string),
    map: (spec.map as { value: string; label: string }) || {
      value: "id",
      label: "title",
    },
    limit: spec.limit as number | undefined,
  };
}

export async function httpRequest({
  method = "GET",
  path,
  body,
  headers = {},
}: HttpRequestOptions): Promise<unknown> {
  const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
  console.log(`[http] ${method} ${url}`);

  const res = (await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body != null ? JSON.stringify(body) : undefined,
  })) as HttpFetchResponse;

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} ${path}: ${text}`);
  }

  const data = await res.json();
  console.log(`[http] ${method} ${path} ok`);
  return data;
}

/**
 * Optional helper — call inside your fetchOptions function.
 */
export async function fetchListFromApi(
  config: ListConfig,
): Promise<ParamOption[]> {
  const map = config.map || { value: "id", label: "title" };
  const data = await httpRequest({ method: config.method, path: config.path });
  return mapToOptions(data, map, config.limit);
}

function resolveWhatsAppListConfig(
  spec: Record<string, unknown>,
): WhatsAppListConfig {
  return {
    method: (spec.method as string) || "GET",
    path: (spec.path as string) || (spec.get as string),
    map: (spec.map as WhatsAppListConfig["map"]) || {
      id: "id",
      title: "title",
      description: "description",
    },
    limit: spec.limit as number | undefined,
  };
}

export function mapToWhatsAppItems(
  items: unknown,
  map: { id: string; title: string; description?: string },
  limit?: number,
): import("../../types").WhatsAppInteractiveItem[] {
  const list = Array.isArray(items) ? items : [];
  const sliced = limit ? list.slice(0, limit) : list;
  return sliced.map((item: Record<string, unknown>) => {
    const row: import("../../types").WhatsAppInteractiveItem = {
      id: String(item[map.id] ?? item.id ?? ""),
      title: String(item[map.title] ?? item.title ?? item.name ?? ""),
    };
    if (map.description) {
      const desc = item[map.description];
      if (desc != null && desc !== "") row.description = String(desc);
    }
    return row;
  });
}

/** Call inside fetchItems or use as HTTP shorthand in intent config */
export async function fetchWhatsAppItemsFromApi(
  config: WhatsAppListConfig,
): Promise<import("../../types").WhatsAppInteractiveItem[]> {
  const map = config.map || { id: "id", title: "title" };
  const data = await httpRequest({ method: config.method, path: config.path });
  return mapToWhatsAppItems(data, map, config.limit);
}

export function buildFetchWhatsAppItems(
  spec: Record<string, unknown>,
): () => Promise<import("../../types").WhatsAppInteractiveItem[]> {
  return async () => fetchWhatsAppItemsFromApi(resolveWhatsAppListConfig(spec));
}

/**
 * Shorthand: object config → fetchOptions function (optional; prefer writing your own function).
 */
export function buildFetchOptions(
  spec: Record<string, unknown>,
): () => Promise<ParamOption[]> {
  return async () => fetchListFromApi(resolveListConfig(spec));
}

/**
 * Build execute(ctx) from declarative HTTP config.
 */
export function buildHttpExecute(
  httpConfig: { method?: string; path: string; body?: Record<string, unknown> },
  action: string,
): ExecuteHandler {
  return async (ctx) => {
    const data = {
      ...ctx.payload,
      sessionId: ctx.sessionId,
      userNumber: ctx.userNumber,
    };
    const body = httpConfig.body
      ? renderObject(httpConfig.body, data)
      : renderObject(ctx.payload, data);

    const response = await httpRequest({
      method: httpConfig.method || "POST",
      path: renderObject(httpConfig.path, data) as string,
      body,
    });

    return {
      ok: true,
      action,
      source: "http",
      api: {
        method: httpConfig.method || "POST",
        endpoint: httpConfig.path,
        data: response,
      },
      data: { ...ctx.payload, ...(response as Record<string, unknown>) },
    };
  };
}

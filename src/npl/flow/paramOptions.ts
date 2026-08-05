/**
 * Optional dynamic options for tool parameters (fetchOptions).
 * Params may define fetchOptions(ctx) → strings or { value, label }[].
 */

import type { ParamOption, ParamOptionsCtx, ResolvedParameter } from "../types";

export function normalizeOptions(
  raw: unknown,
): ParamOption[] {
  if (!raw) return [];
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item) => {
      if (item == null) return null;
      if (typeof item === "string") {
        return { value: item, label: item };
      }
      if (typeof item === "object" && (item as ParamOption).value != null) {
        const opt = item as ParamOption;
        return {
          value: String(opt.value),
          label: String(opt.label ?? opt.value),
          slug: opt.slug ? String(opt.slug) : undefined,
        };
      }
      return null;
    })
    .filter((item): item is ParamOption => item != null);
}

/**
 * Load options from param.fetchOptions or static param.enum.
 */
export async function resolveParamOptions(
  param: ResolvedParameter,
  ctx: ParamOptionsCtx,
  cache: Record<string, ParamOption[]> = {},
  slotKey = "",
): Promise<ParamOption[]> {
  if (slotKey && cache[slotKey]?.length) {
    return cache[slotKey];
  }

  if (typeof param.fetchOptions === "function") {
    let raw: unknown;
    try {
      raw = await param.fetchOptions(ctx);
    } catch (err) {
      console.warn(
        `[npl] fetchOptions failed for a parameter (falling back to static options): ${
          (err as Error)?.message ?? err
        }`,
      );
      raw = null;
    }
    const options = normalizeOptions(raw);
    if (options.length) return options;
  }

  if (Array.isArray(param.enum) && param.enum.length) {
    return normalizeOptions(param.enum);
  }

  return [];
}

export function formatOptionsList(options: ParamOption[]): string {
  if (!options?.length) return "";
  const lines = options.map((o, i) => `${i + 1}. ${o.label}`);
  return ["Pick one:", ...lines].join("\n");
}

/**
 * Match user text to an option by index ("1"), value, or label (case-insensitive).
 */
export function matchOptionValue(
  input: unknown,
  options: ParamOption[],
): string | null {
  if (!input || !options?.length) return null;
  const text = String(input).trim();
  if (!text) return null;

  const asIndex = Number(text);
  if (Number.isInteger(asIndex) && asIndex >= 1 && asIndex <= options.length) {
    return options[asIndex - 1].value;
  }

  const lower = text.toLowerCase();
  const exact = options.find((o) => {
    const valueLower = o.value.toLowerCase();
    const labelLower = o.label.toLowerCase();
    const slugLower = o.slug?.toLowerCase();
    return (
      valueLower === lower ||
      labelLower === lower ||
      slugLower === lower
    );
  });
  if (exact) return exact.value;

  const partial = options.find((o) => {
    const labelLower = o.label.toLowerCase();
    const slugLower = o.slug?.toLowerCase() ?? "";
    return (
      labelLower.includes(lower) ||
      lower.includes(labelLower) ||
      (slugLower &&
        (slugLower.includes(lower) || lower.includes(slugLower)))
    );
  });
  return partial?.value ?? null;
}

/**
 * Map label/slug inputs in payload to canonical option values (e.g. provider id).
 */
export async function coercePayloadOptionValues(
  intent: string,
  payload: Record<string, unknown>,
  ctx: ParamOptionsCtx,
  cache: Record<string, ParamOption[]> = {},
): Promise<Record<string, unknown>> {
  const { getTool } = await import("./tools");
  const tool = getTool(intent);
  if (!tool) return payload;

  const next = { ...payload };
  for (const [key, param] of Object.entries(tool.parameters)) {
    if (isEmpty(next[key]) || typeof param.fetchOptions !== "function") continue;
    const options = await resolveParamOptions(
      param,
      { ...ctx, intent, payload: next },
      cache,
      key,
    );
    const canonical = matchOptionValue(next[key], options);
    if (canonical) next[key] = canonical;
  }
  return next;
}

/**
 * Validate a value against static enum and/or dynamic options.
 */
export async function validateParamValue(
  param: ResolvedParameter,
  value: unknown,
  ctx: ParamOptionsCtx,
  cache: Record<string, ParamOption[]>,
  slotKey: string,
): Promise<string | null> {
  if (isEmpty(value)) return "Value is required";

  if (typeof param.validate === "function") {
    const err = param.validate(value);
    if (err) return err;
  }

  const hasDynamic = typeof param.fetchOptions === "function";
  const hasEnum = Array.isArray(param.enum) && param.enum.length;

  if (!hasDynamic && !hasEnum) return null;

  const options = await resolveParamOptions(param, ctx, cache, slotKey);
  if (!options.length) return null;

  if (matchOptionValue(value, options)) return null;

  // Raw text fields can still accept values not in the fetched list
  if (param.fill === "raw") return null;

  return `Choose from:\n${formatOptionsList(options)}`;
}

function isEmpty(value: unknown): boolean {
  return value == null || value === "";
}

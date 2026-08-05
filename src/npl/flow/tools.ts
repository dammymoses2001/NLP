/**
 * Tool runtime — schemas are compiled from the injected intent dataset.
 * Add a new intent in src/config/intents/, register in index.ts, then npm run train.
 *
 * Parameter presets: preset: "phone" | "amount" | "network" | "text" | ...
 * Dynamic lists: fetchOptions: async (ctx) => [{ value, label }, ...]
 * Execute: execute: { handler: "name" } | { http: { method, path, body } }
 */

import type {
  CompletionResult,
  ParamOption,
  ParamOptionsCtx,
  ToolDefinition,
  ToolExecuteCtx,
} from "../types";
import { getTools } from "../config/loadIntents";
import { AMOUNT_REGEX, coerceBoolean } from "../validation";
import { getConfirmFooter } from "./editPayload";
import {
  buildCollectedPrefix,
  buildProgressLine,
  formatValidationError,
} from "../conversation/polish";
import {
  resolveParamOptions,
  formatOptionsList,
  matchOptionValue,
  validateParamValue,
} from "./paramOptions";
import { isFlowControlMessage, blocksSlotFill } from "./flowControl";
import { getMenuIntro, getMenuFooter, getPersona } from "../config/configStore";

function tools(): Record<string, ToolDefinition> {
  return getTools();
}

export function getTool(intent: string): ToolDefinition | null {
  return tools()[intent] || null;
}

export function listTools() {
  return Object.values(tools()).map((t) => ({
    name: t.name,
    description: t.description,
    confirm: Boolean(t.confirm),
    hasExecute: typeof t.execute === "function",
    parameters: Object.fromEntries(
      Object.entries(t.parameters).map(([key, p]) => [
        key,
        {
          type: p.type,
          required: Boolean(p.required),
          description: p.description,
          enum: p.enum,
          ask: p.ask,
          hasFetchOptions: typeof p.fetchOptions === "function",
        },
      ]),
    ),
  }));
}

/** Required parameter names for an intent (derived from schema). */
export function getRequiredKeys(intent: string): string[] {
  const tool = getTool(intent);
  if (!tool) return [];
  return Object.entries(tool.parameters)
    .filter(([, p]) => p.required)
    .map(([key]) => key);
}

/** Backward-compatible map: intent → required keys[] (resolved at call time). */
export function getFlowSchemas(): Record<string, string[]> {
  return Object.fromEntries(
    Object.keys(tools()).map((name) => [name, getRequiredKeys(name)]),
  );
}

/** True when intent has a compiled tool schema (flow intent). */
export function isFlowIntent(intent: string): boolean {
  return Boolean(getTool(intent));
}

/** @deprecated Use getFlowSchemas() — kept for existing imports */
export const FLOW_SCHEMAS = new Proxy({} as Record<string, string[]>, {
  get(_target, prop: string) {
    return getFlowSchemas()[prop];
  },
  ownKeys() {
    return Reflect.ownKeys(getFlowSchemas());
  },
  getOwnPropertyDescriptor(_target, prop) {
    const schemas = getFlowSchemas();
    if (prop in schemas) {
      return { configurable: true, enumerable: true, value: schemas[prop as string] };
    }
    return undefined;
  },
  has(_target, prop) {
    return prop in getFlowSchemas();
  },
});

function isEmpty(value: unknown): boolean {
  return value == null || value === "";
}

export function getPayloadKeys(intent: string): string[] {
  const tool = getTool(intent);
  return tool ? Object.keys(tool.parameters) : [];
}

function isSkippedValue(value: unknown): boolean {
  return value === "__skipped__";
}

export function sanitizePayload(
  payload: Record<string, unknown> | null | undefined,
  intentOrKeys: string | string[],
): Record<string, unknown> {
  const keys = Array.isArray(intentOrKeys)
    ? intentOrKeys
    : getPayloadKeys(intentOrKeys);
  const clean: Record<string, unknown> = {};
  if (!payload) return clean;
  for (const key of keys) {
    if (!isEmpty(payload[key]) && !isSkippedValue(payload[key])) {
      clean[key] = payload[key];
    }
  }
  return clean;
}

export async function getMissing(
  intent: string,
  payload: Record<string, unknown>,
  ctx: ParamOptionsCtx = {},
  optionCache: Record<string, ParamOption[]> = {},
): Promise<string[]> {
  const tool = getTool(intent);
  if (!tool) return [];

  const missing: string[] = [];

  for (const [key, param] of Object.entries(tool.parameters)) {
    if (!param.required) continue;
    if (isEmpty(payload?.[key]) || isSkippedValue(payload?.[key])) {
      missing.push(key);
      continue;
    }
    const err = await validateParamValue(
      param,
      payload[key],
      { ...ctx, intent, payload },
      optionCache,
      key,
    );
    if (err) missing.push(key);
  }

  if (missing.length === 0) {
    for (const [key, param] of Object.entries(tool.parameters)) {
      if (param.required) continue;
      if (!param.ask) continue;
      if (!isEmpty(payload?.[key]) || isSkippedValue(payload?.[key])) continue;
      missing.push(key);
      break;
    }
  }

  return missing;
}

/** Sync missing check without async validation (legacy callers). */
export function getMissingSync(
  intent: string,
  payload: Record<string, unknown>,
): string[] {
  const tool = getTool(intent);
  if (!tool) return [];
  const missing: string[] = [];
  for (const [key, param] of Object.entries(tool.parameters)) {
    if (!param.required) continue;
    if (isEmpty(payload?.[key])) missing.push(key);
    else if (
      typeof param.validate === "function" &&
      param.validate(payload[key])
    ) {
      missing.push(key);
    }
  }
  return missing;
}

export function extractWithTool(
  intent: string,
  message: string,
): Record<string, unknown> {
  const tool = getTool(intent);
  if (!tool) return {};
  const out: Record<string, unknown> = {};
  for (const [key, param] of Object.entries(tool.parameters)) {
    // Only auto-extract structured fields (numbers, network, enums).
    // Raw text fields are filled turn-by-turn from the user's next message.
    if (param.fill === "raw") continue;
    if (typeof param.extract === "function") {
      const value = param.extract(message);
      if (!isEmpty(value)) out[key] = value;
    }
  }
  return out;
}

/**
 * Map the user's reply onto the next missing required field.
 */
export async function fillNextMissing(
  intent: string,
  message: string,
  payload: Record<string, unknown>,
  missing: string[],
  ctx: ParamOptionsCtx = {},
  optionCache: Record<string, ParamOption[]> = {},
): Promise<{ payload: Record<string, unknown>; validationError?: string; invalidSlot?: string }> {
  if (!missing.length) return { payload };
  const tool = getTool(intent);
  if (!tool) return { payload };

  const next = { ...payload };
  const slot = missing[0];
  const param = tool.parameters[slot];
  if (!param || (!isEmpty(next[slot]) && !isSkippedValue(next[slot]))) {
    return { payload: next };
  }

  const text = message.trim();
  if (!text || blocksSlotFill(text, param)) return { payload };

  if (!param.required && /^skip$/i.test(text)) {
    next[slot] = "__skipped__";
    return { payload: next };
  }

  let value: unknown = null;

  const options =
    optionCache[slot] ||
    (await resolveParamOptions(
      param,
      { ...ctx, intent, payload: next },
      optionCache,
      slot,
    ));
  if (options.length) {
    optionCache[slot] = options;
    value = matchOptionValue(text, options);
    if (param.type === "boolean" && !isEmpty(value)) {
      const coerced = coerceBoolean(value);
      if (coerced !== null) value = coerced;
    }
  }

  if (isEmpty(value)) {
    if (param.fill === "raw" || (param.type === "string" && !param.extract)) {
      value = text;
    } else if (typeof param.extract === "function") {
      value = param.extract(message);
    }
  }

  if (param.type === "number" && isEmpty(value)) {
    const m = text.match(AMOUNT_REGEX);
    if (m) value = Number(m[0]);
  }

  if (param.type === "boolean" && isEmpty(value)) {
    value = coerceBoolean(text);
  }

  if (!isEmpty(value)) {
    const err = await validateParamValue(
      param,
      value,
      { ...ctx, intent, payload: next },
      optionCache,
      slot,
    );
    if (err) {
      return {
        payload: next,
        validationError: formatValidationError(err),
        invalidSlot: slot,
      };
    }
    next[slot] = value;
    return { payload: next };
  }

  const err = await validateParamValue(
    param,
    text,
    { ...ctx, intent, payload: next },
    optionCache,
    slot,
  );
  if (err) {
    return {
      payload: next,
      validationError: formatValidationError(err),
      invalidSlot: slot,
    };
  }

  return { payload: next };
}

export async function buildToolResponse(
  intent: string,
  payload: Record<string, unknown>,
  missing: string[],
  ctx: ParamOptionsCtx = {},
  optionCache: Record<string, ParamOption[]> = {},
): Promise<string> {
  const tool = getTool(intent);
  if (!tool) return "";

  const slotsComplete = missing.length === 0;
  if (slotsComplete) {
    const summary = tool.confirmPrompt
      ? tool.confirmPrompt(sanitizePayload(payload, intent))
      : "All set. Should I go ahead?";
    return `${summary}\n\n${getConfirmFooter()}`;
  }

  const have = Object.entries(payload || {})
    .filter(
      ([k, v]) =>
        !isEmpty(v) && !isSkippedValue(v) && tool.parameters[k],
    )
    .map(([k, v]) => {
      const param = tool.parameters[k];
      const display =
        optionCache[k]?.find((o) => o.value === v)?.label ?? v;
      return typeof param.label === "function"
        ? param.label(display)
        : `${k}: ${display}`;
    });

  const requiredTotal = Object.values(tool.parameters).filter(
    (p) => p.required,
  ).length;
  const progress = buildProgressLine(have.length, requiredTotal);
  const prefix = buildCollectedPrefix(have, progress);
  const next = missing.find((k) => tool.parameters[k]);
  const param = next ? tool.parameters[next] : null;
  let ask = param?.ask || "What else do you need?";

  if (param) {
    const options = await resolveParamOptions(
      param,
      { ...ctx, intent, payload },
      optionCache,
      next!,
    );
    if (options.length) {
      optionCache[next!] = options;
      const optionsText = formatOptionsList(options);
      ask = param.required
        ? `${ask}\n\n${optionsText}`
        : `${ask}\n\n${optionsText}\n\nOr send "skip" to leave this blank.`;
    } else if (param.enum?.length) {
      ask = `${ask}\n\nOptions: ${param.enum.join(", ")}`;
    }
  }

  return `${prefix}${ask}`;
}

/** Validation retry — no progress prefix or duplicate next-slot prompt. */
export async function buildSlotRetryPrompt(
  intent: string,
  slot: string,
  validationError: string,
  ctx: ParamOptionsCtx = {},
  optionCache: Record<string, ParamOption[]> = {},
): Promise<string> {
  const tool = getTool(intent);
  const param = tool?.parameters[slot];
  if (!param) return validationError;

  let ask = param.ask || "Please try again.";

  const options = await resolveParamOptions(
    param,
    { ...ctx, intent, payload: {} },
    optionCache,
    slot,
  );
  if (options.length) {
    optionCache[slot] = options;
    ask = `${ask}\n\n${formatOptionsList(options)}`;
  } else if (param.enum?.length) {
    ask = `${ask}\n\nOptions: ${param.enum.join(", ")}`;
  } else if (!param.required) {
    ask = `${ask}\n\nOr send "skip" to leave this blank.`;
  }

  return `${validationError}\n\n${ask}`;
}

/** @deprecated sync wrapper — prefer buildToolResponse (async) */
export function buildToolResponseSync(
  intent: string,
  payload: Record<string, unknown>,
  missing: string[],
): string {
  const tool = getTool(intent);
  if (!tool || missing.length) {
    const next = missing[0];
    const ask = tool?.parameters[next]?.ask || "What else do you need?";
    return ask;
  }
  return tool?.confirmPrompt?.(payload) || "All set.";
}

export async function responseFromPayload(
  intent: string,
  payload: Record<string, unknown> = {},
  ctx: ParamOptionsCtx = {},
  optionCache: Record<string, ParamOption[]> = {},
) {
  if (!getTool(intent)) {
    return {
      answer: null,
      payload: null,
      missing: [] as string[],
      complete: false,
      optionCache,
    };
  }

  const clean = sanitizePayload(payload, intent);
  const missing = await getMissing(intent, clean, ctx, optionCache);
  const complete = missing.length === 0;
  return {
    answer: await buildToolResponse(intent, clean, missing, ctx, optionCache),
    payload: { ...clean, missing, complete },
    missing,
    complete,
    optionCache,
  };
}

export function buildMenuText(): string {
  const tools = listTools();
  const lines = tools.map((t, i) => {
    const required = Object.entries(t.parameters || {})
      .filter(([, p]) => p.required)
      .map(([k]) => k)
      .join(", ");
    return `${i + 1}. ${t.name} — ${t.description}${
      required ? ` (needs: ${required})` : ""
    }`;
  });

  return [
    getMenuIntro(),
    ...lines,
    "",
    getMenuFooter(),
  ].join("\n");
}

export function buildDonePrompt(
  intent: string,
  payload: Record<string, unknown>,
): string {
  const tool = getTool(intent);
  if (tool?.donePrompt) return tool.donePrompt(payload);
  return getPersona().confirmFooter.includes("cancel")
    ? "Confirmed. I've completed that for you."
    : "Confirmed. I've completed that for you.";
}

export function toolRequiresConfirm(intent: string): boolean {
  return Boolean(getTool(intent)?.confirm);
}

/**
 * Call the tool's `execute` when flow reaches done.
 */
export async function runToolExecute(
  ctx: ToolExecuteCtx,
): Promise<CompletionResult> {
  const tool = getTool(ctx.intent);
  if (!tool || typeof tool.execute !== "function") {
    return { ok: false, action: null, skipped: true };
  }

  try {
    const result = await tool.execute(ctx);
    return result || { ok: true, action: ctx.intent };
  } catch (err) {
    console.error(`[tool:${ctx.intent}:execute] failed:`, err);
    return {
      ok: false,
      action: ctx.intent,
      error:
        err instanceof Error ? err.message : String(err) || "Tool execute failed",
    };
  }
}

/** @deprecated use runToolExecute */
export async function runIntentComplete(
  ctx: ToolExecuteCtx,
): Promise<CompletionResult> {
  return runToolExecute(ctx);
}

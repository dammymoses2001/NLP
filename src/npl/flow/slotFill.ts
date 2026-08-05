/**
 * Centralized slot filling for multi-turn flows.
 *
 * Active flows fill the current missing slot first — no broad extract() merge
 * that steals values (e.g. amount from "500" while network is expected).
 * Fresh turns may extract multiple slots, then only surface validation errors
 * when nothing usable was captured from the message.
 */

import type { ParamOption, ParamOptionsCtx } from "../types";
import {
  extractWithTool,
  fillNextMissing,
  getMissing,
  getTool,
} from "./tools";
import {
  coercePayloadOptionValues,
  validateParamValue,
} from "./paramOptions";
import { blocksSlotFill } from "./flowControl";

function isEmpty(value: unknown): boolean {
  return value == null || value === "";
}

function mergePayload(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...existing };
  for (const [key, value] of Object.entries(incoming)) {
    if (!isEmpty(value)) next[key] = value;
  }
  return next;
}

function countNewlyFilled(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): number {
  return Object.keys(after).filter(
    (key) => isEmpty(before[key]) && !isEmpty(after[key]),
  ).length;
}

function slotWasFilled(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  slot: string,
): boolean {
  return isEmpty(before[slot]) && !isEmpty(after[slot]);
}

/** Merge extract() results only into slots that are still missing. */
export async function mergeExtractedForMissingSlots(
  intent: string,
  message: string,
  payload: Record<string, unknown>,
  missing: string[],
  ctx: ParamOptionsCtx,
  optionCache: Record<string, ParamOption[]>,
): Promise<Record<string, unknown>> {
  const tool = getTool(intent);
  if (!tool || !missing.length) return payload;

  const extracted = extractWithTool(intent, message);
  const next = { ...payload };

  for (const key of missing) {
    if (!isEmpty(next[key])) continue;
    const value = extracted[key];
    if (isEmpty(value)) continue;

    const param = tool.parameters[key];
    if (!param) continue;

    const err = await validateParamValue(
      param,
      value,
      { ...ctx, intent, payload: next },
      optionCache,
      key,
    );
    if (!err) next[key] = value;
  }

  return next;
}

async function harvestRemainingSlots(
  intent: string,
  message: string,
  payload: Record<string, unknown>,
  ctx: ParamOptionsCtx,
  optionCache: Record<string, ParamOption[]>,
): Promise<Record<string, unknown>> {
  let next = { ...payload };
  let missing = await getMissing(intent, next, ctx, optionCache);
  if (!missing.length) return next;

  next = await mergeExtractedForMissingSlots(
    intent,
    message,
    next,
    missing,
    ctx,
    optionCache,
  );
  missing = await getMissing(intent, next, ctx, optionCache);
  if (!missing.length) return next;

  const secondary = await fillNextMissing(
    intent,
    message,
    next,
    missing,
    ctx,
    optionCache,
  );
  if (!secondary.validationError) {
    next = secondary.payload;
  }

  return next;
}

export interface SlotFillResult {
  payload: Record<string, unknown>;
  validationError?: string;
  invalidSlot?: string;
}

/**
 * Map one user message onto payload slots during an active flow.
 */
export async function applyContinuingSlotFill(
  intent: string,
  message: string,
  saved: Record<string, unknown>,
  ctx: ParamOptionsCtx,
  optionCache: Record<string, ParamOption[]>,
): Promise<SlotFillResult> {
  const savedSnapshot = { ...saved };
  let missing = await getMissing(intent, savedSnapshot, ctx, optionCache);
  if (!missing.length) return { payload: savedSnapshot };

  const tool = getTool(intent);
  const currentParam = tool?.parameters[missing[0]];
  const text = message.trim();
  if (!text || blocksSlotFill(text, currentParam)) {
    return { payload: { ...saved } };
  }

  const currentSlot = missing[0];
  const primary = await fillNextMissing(
    intent,
    text,
    savedSnapshot,
    missing,
    ctx,
    optionCache,
  );

  if (primary.validationError) {
    return {
      payload: savedSnapshot,
      validationError: primary.validationError,
      invalidSlot: primary.invalidSlot ?? currentSlot,
    };
  }

  let payload = primary.payload;

  // One value per turn — do not attempt later slots with the same message.
  return { payload };
}

/**
 * Map one user message when starting or resuming a flow without strict slot lock.
 */
export async function applyFreshSlotFill(
  intent: string,
  message: string,
  saved: Record<string, unknown>,
  ctx: ParamOptionsCtx,
  optionCache: Record<string, ParamOption[]>,
): Promise<SlotFillResult> {
  const text = message.trim();
  let payload = mergePayload(saved, extractWithTool(intent, message));
  payload = await coercePayloadOptionValues(intent, payload, ctx, optionCache);

  let missing = await getMissing(intent, payload, ctx, optionCache);
  const tool = getTool(intent);
  const currentParam = tool?.parameters[missing[0]];

  if (!text || blocksSlotFill(text, currentParam)) {
    return { payload };
  }

  if (!missing.length) return { payload };

  const beforeFill = { ...payload };
  const primary = await fillNextMissing(
    intent,
    text,
    payload,
    missing,
    ctx,
    optionCache,
  );

  if (primary.validationError) {
    const extractedBeforeFill = countNewlyFilled(saved, beforeFill);
    const filledOnPrimary = countNewlyFilled(beforeFill, primary.payload);

    if (extractedBeforeFill > 0 || filledOnPrimary > 0) {
      let next = primary.validationError ? beforeFill : primary.payload;
      if (filledOnPrimary > 0) next = primary.payload;
      next = await harvestRemainingSlots(intent, text, next, ctx, optionCache);
      return { payload: next };
    }

    return {
      payload: beforeFill,
      validationError: primary.validationError,
      invalidSlot: primary.invalidSlot ?? missing[0],
    };
  }

  payload = primary.payload;
  if (slotWasFilled(beforeFill, payload, missing[0])) {
    payload = await harvestRemainingSlots(intent, text, payload, ctx, optionCache);
  }

  return { payload };
}

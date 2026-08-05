/**
 * In-flow slot corrections — regex only (0 tokens).
 */

import type { ParamOptionsCtx, ResolvedParameter } from "../types";
import { getTool } from "./tools";
import { validateParamValue } from "./paramOptions";
import { formatValidationError } from "../conversation/polish";

export interface FlowCorrectionResult {
  applied: boolean;
  payload: Record<string, unknown>;
  field?: string;
  value?: unknown;
  source?: "regex";
  validationError?: string;
}

function paramKeys(intent: string): string[] {
  const tool = getTool(intent);
  return tool ? Object.keys(tool.parameters) : [];
}

function fieldAliases(key: string): string[] {
  const aliases: Record<string, string[]> = {
    title: ["title", "name", "campaign name"],
    phone: ["phone", "number", "mobile"],
    amount: ["amount", "price", "sum", "donation"],
    goal: ["goal", "description", "purpose"],
    category: ["category", "type"],
    campaign: ["campaign"],
    action: ["action"],
    hospital: ["hospital", "clinic"],
    date: ["date", "day"],
    name: ["name", "community name"],
    description: ["description", "about"],
  };
  return aliases[key] || [key];
}

export { fieldAliases };

export function looksLikeSlotCorrection(message: string): boolean {
  return /\b(change|update|correct|fix|edit|wrong|should be|should say|instead of|not right|mistake)\b/i.test(
    message,
  );
}

function tryRegexCorrection(
  message: string,
  keys: string[],
): { field: string; value: string } | null {
  const text = message.trim();

  for (const key of keys) {
    for (const alias of fieldAliases(key)) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const patterns = [
        new RegExp(
          `(?:change|update|correct|fix|edit|set)\\s+(?:the\\s+)?${escaped}\\s+(?:to|as|should be)\\s+(.+)`,
          "i",
        ),
        new RegExp(
          `(?:the\\s+)?${escaped}\\s+should\\s+(?:be|say)\\s+(.+)`,
          "i",
        ),
        new RegExp(`wrong\\s+${escaped}[,.]?\\s*(?:use|make it|change to)\\s+(.+)`, "i"),
      ];

      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match?.[1]) {
          return { field: key, value: match[1].trim().replace(/[.!?]+$/, "") };
        }
      }
    }
  }

  return null;
}

async function applyFieldValue(
  intent: string,
  field: string,
  value: unknown,
  payload: Record<string, unknown>,
  ctx: ParamOptionsCtx,
  optionCache: Record<string, import("../../types").ParamOption[]>,
  param: ResolvedParameter,
): Promise<FlowCorrectionResult> {
  const err = await validateParamValue(
    param,
    value,
    { ...ctx, intent, payload },
    optionCache,
    field,
  );
  if (err) {
    return {
      applied: false,
      payload,
      field,
      validationError: formatValidationError(err),
    };
  }

  return {
    applied: true,
    payload: { ...payload, [field]: value },
    field,
    value,
    source: "regex",
  };
}

export async function tryFlowCorrection(
  intent: string,
  message: string,
  payload: Record<string, unknown>,
  _missing: string[],
  ctx: ParamOptionsCtx = {},
  optionCache: Record<string, import("../../types").ParamOption[]> = {},
): Promise<FlowCorrectionResult> {
  const tool = getTool(intent);
  if (!tool) return { applied: false, payload };

  const hit = tryRegexCorrection(message, paramKeys(intent));
  if (!hit) return { applied: false, payload };

  const param = tool.parameters[hit.field];
  if (!param) return { applied: false, payload };

  return applyFieldValue(
    intent,
    hit.field,
    hit.value,
    payload,
    ctx,
    optionCache,
    param,
  );
}

export function buildCorrectionAck(
  _intent: string,
  field: string,
  value: unknown,
): string {
  return `Updated ${field} to "${String(value)}".`;
}

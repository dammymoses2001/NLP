/**
 * Edit collected payload before confirm/pay — WhatsApp-friendly numbered menu.
 */

import type { ParamOptionsCtx, ResolvedParameter } from "../types";
import { getTool } from "./tools";
import { validateParamValue } from "./paramOptions";
import { formatValidationError } from "../conversation/polish";
import { fieldAliases } from "./corrections";
import { getPersona } from "../config/configStore";

/** Reads from config store at runtime — kept as a getter for backward compat */
export function getConfirmFooter(): string {
  return getPersona().confirmFooter;
}

/** @deprecated Use getConfirmFooter() — kept for existing imports */
export const CONFIRM_FOOTER = getPersona().confirmFooter;

const EDIT_MENU_RE =
  /^(edit|change|modify|update|fix|correct)(\s+details|\s+info)?$/i;

const EDIT_FIELD_RE =
  /^(?:edit|change|update|fix|correct)\s+(?:the\s+)?(.+)$/i;

export function isEditMenuRequest(message: string): boolean {
  const t = message.trim();
  return EDIT_MENU_RE.test(t);
}

export function isEditPickStep(step: string | null | undefined): boolean {
  return step === "edit_pick";
}

export interface EditableField {
  key: string;
  label: string;
  display: string;
}

export function listEditableFields(
  intent: string,
  payload: Record<string, unknown>,
  optionCache: Record<string, import("../../types").ParamOption[]> = {},
): EditableField[] {
  const tool = getTool(intent);
  if (!tool) return [];

  return Object.entries(tool.parameters)
    .filter(([key, param]) => {
      const value = payload[key];
      return (
        param.required &&
        value != null &&
        value !== "" &&
        value !== "__skipped__"
      );
    })
    .map(([key, param]) => {
      const value = payload[key];
      const display =
        optionCache[key]?.find((o) => o.value === value)?.label ?? value;
      const label =
        typeof param.label === "function"
          ? param.label(display)
          : String(display);
      return { key, label, display: String(display) };
    });
}

export function buildEditMenu(
  intent: string,
  payload: Record<string, unknown>,
  optionCache: Record<string, import("../../types").ParamOption[]> = {},
): string {
  const fields = listEditableFields(intent, payload, optionCache);
  if (!fields.length) {
    return "Nothing to edit yet. Tell me what you'd like to change.";
  }

  const lines = fields.map(
    (f, i) => `${i + 1}. ${f.label}`,
  );

  return [
    "What would you like to change?",
    ...lines,
    "",
    "Reply with the number or name (e.g. *edit phone*).",
  ].join("\n");
}

function matchesFieldAlias(text: string, key: string): boolean {
  const lower = text.toLowerCase().trim();
  if (lower === key) return true;
  return fieldAliases(key).some(
    (alias) => lower === alias || lower.includes(alias),
  );
}

export function parseEditFieldChoice(
  message: string,
  intent: string,
  payload: Record<string, unknown>,
  optionCache: Record<string, import("../../types").ParamOption[]> = {},
  { allowNumbered = false } = {},
): string | null {
  const text = message.trim();
  if (!text) return null;

  const fields = listEditableFields(intent, payload, optionCache);
  if (!fields.length) return null;

  const numbered = text.match(/^(\d{1,2})$/);
  if (numbered && allowNumbered) {
    const idx = Number(numbered[1]) - 1;
    if (idx >= 0 && idx < fields.length) return fields[idx].key;
    return null;
  }

  const editField = text.match(EDIT_FIELD_RE);
  const candidate = (editField?.[1] || text).trim();
  if (!candidate) return null;

  for (const field of fields) {
    if (matchesFieldAlias(candidate, field.key)) return field.key;
  }

  return null;
}

export function buildFieldEditPrompt(
  intent: string,
  field: string,
): string {
  const tool = getTool(intent);
  const param = tool?.parameters[field];
  return param?.ask || `What should ${field} be?`;
}

export function clearFieldForEdit(
  payload: Record<string, unknown>,
  field: string,
): Record<string, unknown> {
  const next = { ...payload };
  delete next[field];
  return next;
}

export interface DirectFieldUpdateResult {
  applied: boolean;
  payload: Record<string, unknown>;
  field?: string;
  value?: unknown;
  error?: string;
}

export async function tryDirectFieldUpdate(
  intent: string,
  message: string,
  payload: Record<string, unknown>,
  ctx: ParamOptionsCtx,
  optionCache: Record<string, import("../../types").ParamOption[]> = {},
): Promise<DirectFieldUpdateResult> {
  const tool = getTool(intent);
  if (!tool) return { applied: false, payload };

  const text = message.trim();
  if (!text || isEditMenuRequest(text)) {
    return { applied: false, payload };
  }

  const updates: Array<{ key: string; value: unknown; param: ResolvedParameter }> =
    [];

  for (const [key, param] of Object.entries(tool.parameters)) {
    if (!param.required) continue;
    if (payload[key] == null || payload[key] === "") continue;

    let value: unknown = null;
    if (typeof param.extract === "function") {
      value = param.extract(message);
    } else if (param.fill === "raw") {
      value = text;
    }

    if (value == null || value === "") continue;
    if (String(value) === String(payload[key])) continue;

    updates.push({ key, value, param });
  }

  if (updates.length !== 1) {
    return { applied: false, payload };
  }

  const { key, value, param } = updates[0];
  const err = await validateParamValue(
    param,
    value,
    { ...ctx, intent, payload },
    optionCache,
    key,
  );
  if (err) return { applied: false, payload, field: key, error: formatValidationError(err) };

  return {
    applied: true,
    payload: { ...payload, [key]: value },
    field: key,
    value,
  };
}

export function buildDirectUpdateAck(
  field: string,
  value: unknown,
): string {
  return `Updated ${field} to "${String(value)}".`;
}

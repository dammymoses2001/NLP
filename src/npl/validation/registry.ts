/**
 * Config-driven Zod validation — use `zod: "phone"` | `zod: "amount"` on any parameter.
 * Users can register custom presets via registerValidationPreset().
 */

import type { ParamSpec } from "../types";
import {
  validatePhone,
  validateAmount,
  validatePin,
  extractPhoneDigits,
  extractAmountDigits,
  extractPinDigits,
} from "./schemas";
import { getConfig } from "../config/configStore";

export interface ZodFieldSpec {
  validate: NonNullable<ParamSpec["validate"]>;
  extract?: ParamSpec["extract"];
  type?: ParamSpec["type"];
  fill?: ParamSpec["fill"];
  description?: string;
  required?: boolean;
}

/** Built-in presets — merged with user-registered ones at runtime */
const BUILTIN_ZOD_REGISTRY: Record<string, ZodFieldSpec> = {
  phone: {
    type: "string",
    fill: "extract",
    description: "Phone number (digits only)",
    validate: validatePhone,
    extract: extractPhoneDigits,
  },
  amount: {
    type: "number",
    fill: "extract",
    description: "Amount in Naira (1–4 digits)",
    validate: validateAmount,
    extract: extractAmountDigits,
  },
  donation: {
    type: "number",
    fill: "extract",
    description: "Donation amount (1–4 digits)",
    validate: validateAmount,
    extract: extractAmountDigits,
  },
  userPin: {
    type: "string",
    fill: "extract",
    description: "4-digit transaction PIN",
    validate: validatePin,
    extract: extractPinDigits,
  },
  pin: {
    type: "string",
    fill: "extract",
    description: "4-digit transaction PIN",
    validate: validatePin,
    extract: extractPinDigits,
  },
};

/** Merged registry: builtins + user-registered from config.validation */
function getZodRegistry(): Record<string, ZodFieldSpec> {
  const userValidation = getConfig().validation;
  const merged: Record<string, ZodFieldSpec> = { ...BUILTIN_ZOD_REGISTRY };
  for (const [key, spec] of Object.entries(userValidation)) {
    merged[key] = {
      type: spec.type as ZodFieldSpec["type"],
      fill: spec.fill as ZodFieldSpec["fill"],
      description: spec.description,
      validate: spec.validate,
      extract: spec.extract,
    };
  }
  return merged;
}

/** @deprecated Use getZodRegistry() — kept for backward compat */
export const ZOD_REGISTRY: Record<string, ZodFieldSpec> = BUILTIN_ZOD_REGISTRY;

/** Apply `zod: "phone"` (or amount, donation) onto a ParamSpec before build. */
export function applyZodToParamSpec(spec: ParamSpec): ParamSpec {
  if (!spec.zod) return spec;

  const registry = getZodRegistry();
  const zod = registry[spec.zod];
  if (!zod) {
    console.warn(`[validation] unknown zod preset "${spec.zod}"`);
    return spec;
  }

  return {
    ...zod,
    ...spec,
    type: spec.type ?? zod.type,
    fill: spec.fill ?? zod.fill,
    description: spec.description ?? zod.description,
    validate: spec.validate ?? zod.validate,
    extract: spec.extract ?? zod.extract,
    required: spec.required ?? zod.required ?? true,
  };
}

export function listZodPresets(): string[] {
  return Object.keys(getZodRegistry());
}

/**
 * Built-in parameter presets — use preset: "phone" instead of writing extract/validate.
 * Users can register custom presets via registerPreset().
 */

import type { ParamSpec } from "../types";
import { CANONICAL_NETWORKS, getNetwork, isCanonicalNetwork } from "../presets/networks";
import {
  validatePhone,
  validateAmount,
  validatePin,
  extractPhoneDigits,
  extractAmountDigits,
  extractPinDigits,
} from "../validation";

const NETWORKS = new Set<string>(CANONICAL_NETWORKS);

/** Built-in presets — immutable */
const BUILTIN_PRESETS: Record<string, ParamSpec> = {
  text: {
    type: "string",
    required: true,
    fill: "raw",
    label: (v) => String(v),
  },

  phone: {
    type: "string",
    required: true,
    fill: "extract",
    description: "Phone number (digits only)",
    ask: "Which phone number? (e.g. 08012345678)",
    label: (v) => `number ${v}`,
    validate: validatePhone,
    extract: (message) => extractPhoneDigits(message),
  },

  amount: {
    type: "number",
    required: true,
    fill: "extract",
    description: "Amount in Naira (1–4 digits)",
    ask: "How much? (numbers only, max 4 digits)",
    label: (v) => `amount ₦${v}`,
    validate: validateAmount,
    extract: (message) => extractAmountDigits(message),
  },

  donation: {
    type: "number",
    required: true,
    fill: "extract",
    description: "Donation amount (1–4 digits)",
    ask: "How much would you like to donate? (numbers only, max 4 digits)",
    label: (v) => `amount ₦${v}`,
    validate: validateAmount,
    extract: (message) => extractAmountDigits(message),
  },

  userPin: {
    type: "string",
    required: true,
    fill: "extract",
    description: "4-digit transaction PIN",
    ask: "Enter your 4-digit PIN",
    label: () => "PIN entered",
    validate: validatePin,
    extract: (message) => extractPinDigits(message),
  },

  pin: {
    type: "string",
    required: true,
    fill: "extract",
    description: "4-digit transaction PIN",
    ask: "Enter your 4-digit PIN",
    label: () => "PIN entered",
    validate: validatePin,
    extract: (message) => extractPinDigits(message),
  },

  network: {
    type: "string",
    required: true,
    fill: "extract",
    description: "Mobile network",
    enum: ["MTN", "GLO", "Airtel", "9mobile"],
    ask: "Which network (MTN, Glo, Airtel, or 9mobile)?",
    label: (v) => `network ${v}`,
    validate: (v) =>
      isCanonicalNetwork(v) || NETWORKS.has(String(v))
        ? null
        : "Network must be MTN, Glo, Airtel, or 9mobile",
    extract: (message) => getNetwork(message),
  },

  campaign_action: {
    type: "string",
    required: true,
    fill: "extract",
    description: "Management action",
    enum: [
      "edit",
      "update",
      "pause",
      "close",
      "end",
      "view",
      "check",
      "monitor",
    ],
    ask: "What do you want to do (edit, pause, close, or view)?",
    label: (v) => `action: ${v}`,
    extract: (message) => {
      const m = message.match(
        /\b(edit|update|pause|close|end|view|check|monitor)\b/i,
      );
      return m ? m[1].toLowerCase() : null;
    },
  },
};

/** User-registered presets — mutable, populated via registerPreset() */
const userPresets: Record<string, ParamSpec> = {};

/** Get all presets (builtins + user-registered) */
function getAllPresets(): Record<string, ParamSpec> {
  return { ...BUILTIN_PRESETS, ...userPresets };
}

export function getPreset(name: string): ParamSpec | null {
  const all = getAllPresets();
  return all[name] ? { ...all[name] } : null;
}

export function listPresets(): string[] {
  return Object.keys(getAllPresets());
}

/** @deprecated Direct access — use getPreset() for runtime-safe access */
export const PRESETS: Record<string, ParamSpec> = BUILTIN_PRESETS;

/**
 * Register a custom parameter preset.
 * Overwrites if the name already exists.
 */
export function registerPreset(name: string, spec: ParamSpec): void {
  userPresets[name] = spec;
}

/**
 * Register multiple custom presets at once.
 */
export function registerPresets(presets: Record<string, ParamSpec>): void {
  Object.assign(userPresets, presets);
}

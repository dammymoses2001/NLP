/**
 * Built-in parameter presets — use preset: "phone" instead of writing extract/validate.
 */

import type { ParamSpec } from "../../types";
import { getNetwork } from "../train/network";
import {
  validatePhone,
  validateAmount,
  extractPhoneDigits,
  extractAmountDigits,
} from "../validation";

const NETWORKS = new Set(["MTN", "GLO", "Airtel", "9mobile"]);

export const PRESETS: Record<string, ParamSpec> = {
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

  network: {
    type: "string",
    required: true,
    fill: "extract",
    description: "Mobile network",
    enum: ["MTN", "GLO", "Airtel", "9mobile"],
    ask: "Which network (MTN, Glo, Airtel, or 9mobile)?",
    label: (v) => `network ${v}`,
    validate: (v) =>
      NETWORKS.has(String(v))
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

export function getPreset(name: string): ParamSpec | null {
  return PRESETS[name] ? { ...PRESETS[name] } : null;
}

export function listPresets(): string[] {
  return Object.keys(PRESETS);
}

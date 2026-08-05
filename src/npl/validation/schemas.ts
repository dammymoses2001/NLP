import { z } from "zod";

/** Nigerian mobile: 11 digits starting with 0, or +234 + 10 digits */
export const PHONE_REGEX = /^(?:\+?234|0)\d{10}$/;

/** 1–4 digit whole number (max 9999) */
export const AMOUNT_REGEX = /^\d{1,4}$/;

/** Exactly 4 digits (transaction PIN) */
export const PIN_REGEX = /^\d{4}$/;

export const phoneSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\+?\d+$/.test(v), "Phone must contain digits only")
  .refine(
    (v) => PHONE_REGEX.test(v),
    "Enter a valid Nigerian phone number (e.g. 08012345678)",
  );

export const amountSchema = z.coerce
  .number({ error: "Amount must be a number" })
  .int("Amount must be a whole number")
  .positive("Amount must be greater than 0")
  .max(9999, "Amount must be at most 4 digits (max 9999)");

export const pinSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => PIN_REGEX.test(v), "PIN must be exactly 4 digits");

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid value";
}

export function validatePhone(value: unknown): string | null {
  const result = phoneSchema.safeParse(value);
  return result.success ? null : firstIssue(result.error);
}

export function validateAmount(value: unknown): string | null {
  const result = amountSchema.safeParse(value);
  return result.success ? null : firstIssue(result.error);
}

export function validatePin(value: unknown): string | null {
  const result = pinSchema.safeParse(value);
  return result.success ? null : firstIssue(result.error);
}

export function parseAmount(value: unknown): number | null {
  const result = amountSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function extractPhoneDigits(message: string): string | null {
  const m = message.match(/(?:\+?234|0)\d{10}\b/);
  return m && validatePhone(m[0]) === null ? m[0] : null;
}

export function extractAmountDigits(message: string): number | null {
  const phone = (message.match(/(?:\+?234|0)\d{10}\b/) || [])[0];
  const re = /(?:₦|naira|ngn)?\s*(\d{1,4})(?:\s*(?:naira|ngn))?\b/gi;
  let match: RegExpExecArray | null;
  const candidates: number[] = [];
  while ((match = re.exec(message)) !== null) {
    const value = match[1];
    if (phone && phone.includes(value)) continue;
    const parsed = parseAmount(value);
    if (parsed != null) candidates.push(parsed);
  }
  if (candidates.length) return candidates[0];

  const bare = message.trim().match(/^(\d{1,4})$/);
  if (bare) return parseAmount(bare[1]);

  return null;
}

export function extractPinDigits(message: string): string | null {
  const text = message.trim();
  if (PIN_REGEX.test(text)) return text;

  const phone = (message.match(/(?:\+?234|0)\d{10}\b/) || [])[0];
  const matches = [...text.matchAll(/\b(\d{4})\b/g)].map((m) => m[1]);
  const candidates = matches.filter((d) => !phone || !phone.includes(d));
  if (candidates.length === 1) return validatePin(candidates[0]) === null ? candidates[0] : null;

  return null;
}

const YES_PATTERN = /^(yes|y|true|1)$/i;
const NO_PATTERN = /^(no|n|false|0)$/i;

export function coerceBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  const text = String(value).trim();
  if (!text) return null;
  if (YES_PATTERN.test(text)) return true;
  if (NO_PATTERN.test(text)) return false;
  return null;
}

export const booleanSchema = z.preprocess(
  (v) => coerceBoolean(v) ?? v,
  z.boolean({ error: "Answer yes or no" }),
);

export function validateBoolean(value: unknown): string | null {
  const result = booleanSchema.safeParse(value);
  return result.success ? null : firstIssue(result.error);
}

export function extractBoolean(message: string): boolean | null {
  return coerceBoolean(message.trim());
}

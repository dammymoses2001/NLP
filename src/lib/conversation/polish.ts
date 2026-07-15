/**
 * Template-based response polish — varied, natural phrasing without an LLM.
 */

import {
  ASSISTANT,
  ACK_PREFIXES,
  NONE_FALLBACK_HINTS,
  SLOT_SAVED,
  VALIDATION_INTROS,
} from "../../config/assistant";
import { listTools } from "../flow/tools";

export function pickOne<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function emoji(text: string): string {
  if (!ASSISTANT.useEmoji) return text;
  return text;
}

export function formatValidationError(err: string): string {
  return `${pickOne(VALIDATION_INTROS)} ${err}`;
}

export function formatCorrectionAck(field: string, value: unknown): string {
  return `${pickOne(ACK_PREFIXES)} ${field} is now *${String(value)}*.`;
}

export function formatDirectUpdateAck(field: string, value: unknown): string {
  return formatCorrectionAck(field, value);
}

export function buildProgressLine(
  collected: number,
  total: number,
): string | null {
  if (total <= 1 || collected <= 0) return null;
  if (collected >= total) return emoji("Almost there — just need your OK.");
  return emoji(`${collected}/${total} details saved.`);
}

export function buildCollectedPrefix(
  labels: string[],
  progress?: string | null,
): string {
  if (!labels.length) return progress ? `${progress}\n\n` : "";

  const joined =
    labels.length === 1
      ? labels[0]
      : labels.length === 2
        ? `${labels[0]} and ${labels[1]}`
        : `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;

  const lines = [
    progress,
    `${pickOne(ACK_PREFIXES)} ${pickOne(SLOT_SAVED)} So far: ${joined}.`,
  ].filter(Boolean);

  return `${lines.join("\n")}\n\n`;
}

function suggestIntentFromMessage(message: string): string | null {
  const m = message.toLowerCase();
  if (/\b(airtime|recharge|top up|buy data|vend|wallet)\b/.test(m)) {
    return "buy airtime";
  }
  if (/\b(campaign|fundrais|raise|donat)\b/.test(m)) {
    return /\b(donat|support)\b/.test(m) ? "support a campaign" : "create a campaign";
  }
  if (/\b(community|group)\b/.test(m)) {
    return "create a community";
  }
  if (/\b(manage|edit|pause|close)\b/.test(m) && /\bcampaign\b/.test(m)) {
    return "manage a campaign";
  }
  if (/\b(appointment|book|hospital|clinic)\b/.test(m)) {
    return "book an appointment";
  }
  return null;
}

export function buildNoneFallback(message: string): string {
  const suggestion = suggestIntentFromMessage(message);
  const intro = pickOne(NONE_FALLBACK_HINTS);
  const tools = listTools()
    .slice(0, 4)
    .map((t) => t.name.replace(/_/g, " "))
    .join(", ");

  if (suggestion) {
    return [
      intro,
      `It sounds like you might want to *${suggestion}*.`,
      `Try: "I want to ${suggestion}" — or say *menu* to see everything I can do.`,
    ].join("\n");
  }

  return [
    intro,
    `I can help with things like ${tools}.`,
    'Say *menu* for the full list, or start with e.g. "I want to buy airtime".',
  ].join("\n");
}

export function softenAsk(ask: string, isFirstSlot: boolean): string {
  if (isFirstSlot) return ask;
  return ask;
}

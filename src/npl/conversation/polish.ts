/**
 * Template-based response polish — varied, natural phrasing without an LLM.
 * Reads persona from config store at runtime.
 */

import {
  getAckPrefixes,
  getSlotSaved,
  getNoneFallbackHints,
  getValidationIntros,
} from "./assistant";
import type { NplUser } from "../adapters";
import { listTools } from "../flow/tools";
import { getConfig } from "../config/configStore";

const GENERIC_GREETING_RE =
  /^(hey there|hi|hello|good morning|morning|good evening|good afternoon)[!,]?\s*/i;

export function pickOne<T>(items: readonly T[] | T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function emoji(text: string): string {
  if (!getConfig().persona.useEmoji) return text;
  return text;
}

export function formatValidationError(err: string): string {
  return `${pickOne(getValidationIntros())} ${err}`;
}

export function formatCorrectionAck(field: string, value: unknown): string {
  return `${pickOne(getAckPrefixes())} ${field} is now *${String(value)}*.`;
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
    `${pickOne(getAckPrefixes())} ${pickOne(getSlotSaved())} So far: ${joined}.`,
  ].filter(Boolean);

  return `${lines.join("\n")}\n\n`;
}

function suggestIntentFromMessage(message: string): string | null {
  const { domainHints } = getConfig();
  for (const hint of domainHints) {
    if (hint.pattern.test(message)) return hint.suggestion;
  }
  return null;
}

export function buildNoneFallback(message: string): string {
  const suggestion = suggestIntentFromMessage(message);
  const intro = pickOne(getNoneFallbackHints());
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

export function greetingName(user?: NplUser | null): string | null {
  if (!user?.fullName?.trim()) return null;
  return user.fullName.trim().split(/\s+/)[0] || null;
}

export function buildGreetingPrefix(
  greetingIntent: string,
  user?: NplUser | null,
): string {
  const name = greetingName(user);
  if (greetingIntent === "greetings.morning") {
    return name ? `Good morning, ${name}!` : "Good morning!";
  }
  if (greetingIntent === "greetings.bye") {
    return name ? `Before you go, ${name} —` : "Before you go —";
  }
  return name ? `Hi ${name}!` : "Hi!";
}

export function personalizeGreeting(
  answer: string,
  user?: NplUser | null,
  intent?: string,
): string {
  const name = greetingName(user);
  if (!name || !answer?.trim()) return answer;

  if (answer.toLowerCase().includes(name.toLowerCase())) return answer;

  const rest = answer.replace(GENERIC_GREETING_RE, "").trim();

  if (intent === "greetings.morning") {
    return rest
      ? `Good morning, ${name}! ${rest}`
      : `Good morning, ${name}! How can I help you today?`;
  }
  if (intent === "greetings.bye") {
    return rest
      ? `Take care, ${name}! ${rest}`
      : `Take care, ${name}! Come back anytime.`;
  }

  return rest ? `Hi ${name}! ${rest}` : `Hi ${name}! How can I help you today?`;
}

export function isGreetingIntent(intent: string): boolean {
  return (
    intent === "greetings.hello" ||
    intent === "greetings.morning" ||
    intent === "greetings.bye"
  );
}

/**
 * Central config store — all user-overridable settings live here.
 * Users call configureNpl() which populates this store once at startup.
 */

import type { ParamSpec, ToolExecuteCtx, CompletionResult } from "../types";

// ── Persona ──────────────────────────────────────────────────────────
export interface PersonaConfig {
  name: string;
  useEmoji: boolean;
  ackPrefixes: string[];
  slotSaved: string[];
  validationIntros: string[];
  noneFallbackHints: string[];
  confirmFooter: string;
  menuIntro: string;
  menuFooter: string;
  cancelReply: string;
  denyReply: string;
}

// ── Phrases ──────────────────────────────────────────────────────────
export interface PhrasesConfig {
  affirm: string[];
  deny: string[];
  cancel: string[];
  restart: string[];
  restartPrefix: RegExp[];
}

// ── Validation ───────────────────────────────────────────────────────
export interface ValidationRegistry {
  [key: string]: {
    validate: (value: unknown) => string | null;
    extract?: (message: string) => unknown;
    type?: "string" | "number" | "boolean";
    fill?: "raw" | "extract";
    description?: string;
  };
}

// ── Session ──────────────────────────────────────────────────────────
export interface SessionStore {
  get(sessionId: string): Promise<import("../types").SessionRecord | null>;
  set(session: import("../types").SessionRecord): Promise<void>;
  delete(sessionId: string): Promise<void>;
  getByUserNumber(userNumber: string): Promise<import("../types").SessionRecord | null>;
  linkUser(userNumber: string, sessionId: string): Promise<void>;
  getOpenFlow(userNumber: string | null): Promise<import("../types").SessionRecord | null>;
  setOpenFlow(userNumber: string | null, sessionId: string): Promise<void>;
  clearOpenFlow(userNumber: string | null, sessionId: string): Promise<void>;
  acquireLock(sessionId: string): Promise<() => Promise<void>>;
}

// ── Channel ──────────────────────────────────────────────────────────
export type ChannelType = "whatsapp" | "sms" | "web" | "telegram" | string;

// ── NLP Engine ───────────────────────────────────────────────────────
export interface NlpEngineConfig {
  language: string;
  threshold: number;
  forceNER: boolean;
  /** Model file path. Defaults to <cwd>/model.nlp when omitted. */
  modelPath?: string;
}

// ── Domain hints (for None fallback suggestions) ─────────────────────
export interface DomainHint {
  pattern: RegExp;
  suggestion: string;
}

// ── Master config ────────────────────────────────────────────────────
export interface NplRuntimeConfig {
  persona: PersonaConfig;
  phrases: PhrasesConfig;
  validation: ValidationRegistry;
  session: SessionStore | null;
  channel: ChannelType;
  nlp: NlpEngineConfig;
  domainHints: DomainHint[];
  switchScore: number;
  menuMinScore: number;
}

/** User overrides — nested nlp/validation fields may be partial. */
export type ConfigOverrides = Partial<
  Omit<NplRuntimeConfig, "nlp" | "validation">
> & {
  nlp?: Partial<NlpEngineConfig>;
  validation?: Record<string, ValidationRegistry[string]>;
};

const DEFAULT_PERSONA: PersonaConfig = {
  name: "Xel",
  useEmoji: true,
  ackPrefixes: ["Got it —", "Perfect —", "Thanks —", "Noted —", "Alright —"],
  slotSaved: ["I've saved that.", "That's recorded.", "All good so far."],
  validationIntros: [
    "Hmm, that doesn't look right.",
    "I couldn't use that value.",
    "That didn't pass validation.",
  ],
  noneFallbackHints: [
    "I'm not sure I understood that.",
    "I didn't quite catch that.",
    "I'm not sure what you mean yet.",
  ],
  confirmFooter: 'Reply *yes* to confirm, *no* to cancel, or *edit* to change details.',
  menuIntro: "Here's what I can help you with:",
  menuFooter:
    'Say one of these to start, for example: "I want to buy airtime" or "create a campaign".\nSay cancel anytime to leave the current flow. Say menu to see this list again.',
  cancelReply: "Okay, I've cancelled the current flow. What would you like to do next?",
  denyReply:
    'Okay, I cancelled that. Say something like "buy airtime" when you want to try again.',
};

const DEFAULT_PHRASES: PhrasesConfig = {
  affirm: [
    "yes", "y", "yeah", "yep", "yup", "ok", "okay", "sure",
    "confirm", "confirmed", "proceed", "go ahead", "go for it",
    "do it", "please proceed", "yes please", "alright",
  ],
  deny: [
    "no", "n", "nope", "nah", "don't", "do not", "not now", "decline",
  ],
  cancel: [
    "cancel", "never mind", "nevermind", "stop", "forget it",
    "abort", "quit", "exit",
  ],
  restart: [
    "start again", "start over", "begin again", "from scratch",
    "redo", "restart", "start fresh", "go back to the start", "try again",
  ],
  restartPrefix: [
    /^(can we|could we|let's|lets|i want to|please)\s+start\s+(again|over)/i,
  ],
};

const DEFAULT_NLP: NlpEngineConfig = {
  language: "en",
  threshold: 0.5,
  forceNER: true,
};

const DEFAULT_DOMAIN_HINTS: DomainHint[] = [
  { pattern: /\b(airtime|recharge|top up|buy data|vend|wallet)\b/i, suggestion: "buy airtime" },
  { pattern: /\b(campaign|fundrais|raise)\b.*\b(donat|support)\b/i, suggestion: "support a campaign" },
  { pattern: /\b(campaign|fundrais)\b/i, suggestion: "create a campaign" },
  { pattern: /\b(community|group)\b/i, suggestion: "create a community" },
  { pattern: /\b(manage|edit|pause|close)\b.*\bcampaign\b/i, suggestion: "manage a campaign" },
  { pattern: /\b(appointment|book|hospital|clinic)\b/i, suggestion: "book an appointment" },
];

let config: NplRuntimeConfig = {
  persona: { ...DEFAULT_PERSONA },
  phrases: { ...DEFAULT_PHRASES },
  validation: {},
  session: null,
  channel: "whatsapp",
  nlp: { ...DEFAULT_NLP },
  domainHints: [...DEFAULT_DOMAIN_HINTS],
  switchScore: 0.75,
  menuMinScore: 0.85,
};

export function getConfig(): NplRuntimeConfig {
  return config;
}

export function getPersona(): PersonaConfig {
  return config.persona;
}

export function getPhrases(): PhrasesConfig {
  return config.phrases;
}

export function getMenuIntro(): string {
  return config.persona.menuIntro;
}

export function getMenuFooter(): string {
  return config.persona.menuFooter;
}

export function setConfig(partial: ConfigOverrides): void {
  if (partial.persona) {
    config.persona = { ...DEFAULT_PERSONA, ...partial.persona };
  }
  if (partial.phrases) {
    config.phrases = { ...DEFAULT_PHRASES, ...partial.phrases };
  }
  if (partial.validation) {
    config.validation = { ...config.validation, ...partial.validation };
  }
  if (partial.session !== undefined) {
    config.session = partial.session;
  }
  if (partial.channel) {
    config.channel = partial.channel;
  }
  if (partial.nlp) {
    config.nlp = { ...DEFAULT_NLP, ...partial.nlp };
  }
  if (partial.domainHints) {
    config.domainHints = partial.domainHints;
  }
  if (partial.switchScore !== undefined) {
    config.switchScore = partial.switchScore;
  }
  if (partial.menuMinScore !== undefined) {
    config.menuMinScore = partial.menuMinScore;
  }
}

export function resetConfig(): void {
  config = {
    persona: { ...DEFAULT_PERSONA },
    phrases: { ...DEFAULT_PHRASES },
    validation: {},
    session: null,
    channel: "whatsapp",
    nlp: { ...DEFAULT_NLP },
    domainHints: [...DEFAULT_DOMAIN_HINTS],
    switchScore: 0.75,
    menuMinScore: 0.85,
  };
}

/** Merge user overrides on top of defaults — the main entry used by configureNpl. */
export function mergeConfig(overrides: ConfigOverrides): void {
  setConfig(overrides);
}

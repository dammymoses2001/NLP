/**
 * Assistant persona — reads from config store.
 * Users override via configureNpl({ persona: { ... } }).
 */

import { getPersona, type PersonaConfig } from "../config/configStore";

/** @deprecated Use getPersona() instead — kept for backward compat */
export const ASSISTANT = {
  get name() { return getPersona().name; },
  get useEmoji() { return getPersona().useEmoji; },
};

export function getAckPrefixes(): string[] {
  return getPersona().ackPrefixes;
}

export function getSlotSaved(): string[] {
  return getPersona().slotSaved;
}

export function getValidationIntros(): string[] {
  return getPersona().validationIntros;
}

export function getNoneFallbackHints(): string[] {
  return getPersona().noneFallbackHints;
}

export function getConfirmFooter(): string {
  return getPersona().confirmFooter;
}

export function getMenuIntro(): string {
  return getPersona().menuIntro;
}

export function getMenuFooter(): string {
  return getPersona().menuFooter;
}

export function getCancelReply(): string {
  return getPersona().cancelReply;
}

export function getDenyReply(): string {
  return getPersona().denyReply;
}

/** @deprecated Static arrays — use getAckPrefixes() etc. for runtime config */
export const ACK_PREFIXES: readonly string[] = ["Got it —", "Perfect —", "Thanks —", "Noted —", "Alright —"];
export const SLOT_SAVED: readonly string[] = ["I've saved that.", "That's recorded.", "All good so far."];
export const VALIDATION_INTROS: readonly string[] = [
  "Hmm, that doesn't look right.",
  "I couldn't use that value.",
  "That didn't pass validation.",
];
export const NONE_FALLBACK_HINTS: readonly string[] = [
  "I'm not sure I understood that.",
  "I didn't quite catch that.",
  "I'm not sure what you mean yet.",
];

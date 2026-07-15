/**
 * Assistant persona — tune tone without an LLM.
 * Edit name / templates here to match your WhatsApp brand voice.
 */

export const ASSISTANT = {
  name: "Xel",
  /** Light emoji on WhatsApp; set false for a more formal bot */
  useEmoji: true,
} as const;

export const ACK_PREFIXES = [
  "Got it —",
  "Perfect —",
  "Thanks —",
  "Noted —",
  "Alright —",
];

export const SLOT_SAVED = [
  "I've saved that.",
  "That's recorded.",
  "All good so far.",
];

export const VALIDATION_INTROS = [
  "Hmm, that doesn't look right.",
  "I couldn't use that value.",
  "That didn't pass validation.",
];

export const NONE_FALLBACK_HINTS = [
  "I'm not sure I understood that.",
  "I didn't quite catch that.",
  "I'm not sure what you mean yet.",
];

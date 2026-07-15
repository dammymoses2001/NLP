import type { SystemIntentConfig } from "../types";

/**
 * System intents — greetings and menu (no tool / slot flow).
 * Edit utterances here; flow intents live in src/config/intents/*.ts
 */

export const SYSTEM_INTENTS: SystemIntentConfig[] = [
  {
    name: "greetings.hello",
    utterances: [
      "hello",
      "hi",
      "hey",
      "howdy",
      "hi there",
      "hello there",
      "hey there",
      "good afternoon",
      "good evening",
      "greetings",
      "what's up",
      "yo",
      "hiya",
    ],
    openerReplies: [
      "Hey there! How can I help you today? Say menu to see options.",
      "Hi! I can help with recharge, campaigns, or communities — say menu for the full list.",
      "Hello! Tell me what you'd like to do, or say menu.",
    ],
  },
  {
    name: "greetings.bye",
    utterances: [
      "bye",
      "goodbye",
      "goodbye for now",
      "bye bye",
      "bye bye take care",
      "see you",
      "see you later",
      "okay see you later",
      "bye for now",
      "i must go",
      "talk later",
      "catch you later",
      "have a good one",
      "take care",
    ],
    openerReplies: [
      "Bye for now — come back anytime!",
      "See you soon!",
      "Take care. I'm here whenever you need me.",
    ],
  },
  {
    name: "greetings.morning",
    utterances: [
      "morning",
      "good morning",
      "morning there",
      "gm",
      "top of the morning",
      "have a great morning",
    ],
    openerReplies: [
      "Good morning! Ready to get started?",
      "Morning! What would you like to do today?",
      "Good morning — how can I help?",
    ],
  },
  {
    name: "menu",
    utterances: [
      "menu",
      "show menu",
      "show the menu",
      "open menu",
      "help",
      "help me",
      "what can you do",
      "what can i do",
      "show options",
      "options",
      "list options",
      "list intents",
      "show intents",
      "available commands",
      "commands",
      "features",
      "what are my options",
      "show me what you can do",
    ],
    openerReplies: ["Here's what I can help with. Pick one to continue."],
  },
];

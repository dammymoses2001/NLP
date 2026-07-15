import type { IntentConfig, ParamOptionsCtx } from "../../types";
import { fetchWhatsAppItemsFromApi } from "../../lib/config/httpAdapter";

/** Demo: load saved numbers from API — replace with your real endpoint */
async function fetchSavedPhones(_ctx: ParamOptionsCtx) {
  return fetchWhatsAppItemsFromApi({
    path: "/users",
    limit: 5,
    map: { id: "phone", title: "name", description: "email" },
  });
}

export default {
  name: "recharge",
  description: "Buy airtime / top up a phone wallet",
  confirm: true,

  utterances: [
    "recharge",
    "I want to recharge",
    "recharge my account",
    "recharge my wallet",
    "top up my wallet",
    "top up my account",
    "add money to my wallet",
    "fund my wallet",
    "fund my account",
    "I need to fund my account",
    "how do I recharge",
    "help me recharge",
    "buy airtime",
    "buy data",
    "vend airtime",
    "I want to buy airtime",
    "recharge airtime for me",
    "top up airtime",
    "load my balance",
    "add credit to my account",
  ],

  openerReplies: [
    "Sure — I can help you recharge. How much would you like to add, and which wallet or number should I fund?",
    "Let's top up your account. Share the amount and the phone number or wallet to recharge.",
    "Got it. Tell me the amount and destination, and I'll guide you through the recharge.",
  ],

  parameters: {
    amount: {
      preset: "amount",
      ask: "How much airtime do you want?",
      whatsapp: {
        buttonText: "Pick amount",
        sectionTitle: "Quick amounts",
        items: ["500", "1000", "2000"],
      },
    },
    network: { preset: "network" },
    phone: {
      preset: "phone",
      ask: "Which phone number should I recharge?",
      whatsapp: {
        buttonText: "Pick number",
        sectionTitle: "Saved numbers",
        fetchItems: fetchSavedPhones,
      },
    },
  },

  whatsapp: {
    confirm: {
      items: [
        { id: "yes", title: "Pay now" },
        { id: "edit", title: "Edit" },
        { id: "no", title: "Cancel" },
      ],
    },
  },

  confirmPrompt:
    "Got it — I'll recharge ₦{{amount}} {{network}} airtime for {{phone}}. Should I go ahead?",
  donePrompt:
    "Done — recharging ₦{{amount}} {{network}} airtime for {{phone}}.",

  execute: { handler: "recharge" },
} satisfies IntentConfig;

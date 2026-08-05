import { fetchListFromApi } from "../../npl/config/httpAdapter";
import type { IntentConfig, ParamOptionsCtx } from "../../npl/types";

/** Demo: load categories from your API — replace path/map with your real endpoint */
async function fetchCategories(_ctx: ParamOptionsCtx) {
  return fetchListFromApi({
    path: "/albums",
    map: { value: "id", label: "title" },
    limit: 8,
  });
}

export default {
  name: "create_campaign",
  description: "Create a fundraising campaign",
  confirm: true,

  utterances: [
    "create campaign",
    "create a campaign",
    "I want to create a campaign",
    "start a new campaign",
    "launch a campaign",
    "set up a campaign",
    "make a new campaign",
    "how do I create a campaign",
    "help me create a campaign",
    "I need to create a fundraising campaign",
    "start fundraising",
    "create a fundraiser",
    "open a new campaign",
    "begin a campaign",
    "new campaign",
  ],

  openerReplies: [
    "Great — let's create a campaign.",
    "I can set up a new campaign for you.",
    "Ready to launch a new campaign.",
  ],

  parameters: {
    title: {
      preset: "text",
      ask: "What should we call the campaign? (send the title)",
      label: "title: {{value}}",
    },
    category: {
      preset: "text",
      ask: "Which category fits this campaign?",
      label: "category: {{value}}",
      fetchOptions: fetchCategories,
    },
    amount: {
      preset: "amount",
      ask: "How much are you raising? (numbers only, max 4 digits)",
      label: "amount: {{value}}",
    },
    goal: {
      preset: "text",
      ask: "What is the fundraising goal or purpose? (send the description)",
      label: "goal: {{value}}",
    },
  },

  confirmPrompt:
    'Campaign ready: "{{title}}" [{{category}}] — goal: {{goal}}. Shall I create it?',
  donePrompt: 'Created campaign "{{title}}".',

  execute: { handler: "create_campaign" },
} satisfies IntentConfig;

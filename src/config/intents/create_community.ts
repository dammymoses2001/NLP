import type { IntentConfig, ParamOptionsCtx } from "../../types";
import { fetchListFromApi } from "../../lib/config/httpAdapter";

/** Demo: load categories from your API — replace path/map with your real endpoint */
async function fetchCategories(_ctx: ParamOptionsCtx) {
  return fetchListFromApi({
    path: "/albums",
    map: { value: "id", label: "title" },
    limit: 8,
  });
}

export default {
  name: "create_community",
  description: "Create a community or group",
  confirm: true,

  utterances: [
    "create community",
    "create a community",
    "I want to create a community",
    "start a community",
    "set up a community",
    "make a new community",
    "how do I create a community",
    "help me create a community",
    "open a community",
    "build a community",
    "new community",
    "start a group",
    "create a group",
    "form a community",
    "launch a community",
  ],

  openerReplies: [
    "Let's create a community. What should it be called, and who is it for?",
    "I can set up a new community for you. Share a name and a short description to begin.",
    "Ready when you are — give me the community name and what members will do there.",
  ],

  parameters: {
    name: {
      preset: "text",
      ask: "What should the community be called? (send the name)",
      label: "name: {{value}}",
    },
    category: {
      preset: "text",
      required: false,
      ask: 'Pick a category (optional — send "skip" to leave blank)',
      label: "category: {{value}}",
      fetchOptions: fetchCategories,
    },
    description: {
      preset: "text",
      ask: "Send a short description of who it is for",
      label: "description: {{value}}",
    },
  },

  confirmPrompt: 'Community "{{name}}" — {{description}}. Create it?',
  donePrompt: 'Community "{{name}}" created.',

  execute: { handler: "create_community" },
} satisfies IntentConfig;

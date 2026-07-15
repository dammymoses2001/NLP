import type { IntentConfig, ParamOptionsCtx } from "../../types";
import { fetchListFromApi } from "../../lib/config/httpAdapter";

/** Demo: load campaigns from your API — replace path/map with your real endpoint */
async function fetchCampaigns(_ctx: ParamOptionsCtx) {
  return fetchListFromApi({
    path: "/posts",
    map: { value: "id", label: "title" },
    limit: 10,
  });
}

export default {
  name: "manage_campaign",
  description: "Edit, pause, close, or view a campaign",
  confirm: true,

  utterances: [
    "manage campaign",
    "manage my campaign",
    "I want to manage my campaign",
    "edit my campaign",
    "update my campaign",
    "view my campaign",
    "check my campaign",
    "campaign dashboard",
    "how do I manage my campaign",
    "change my campaign details",
    "pause my campaign",
    "end my campaign",
    "close my campaign",
    "monitor my campaign",
    "see campaign progress",
    "manage fundraiser",
  ],

  openerReplies: [
    "I can help you manage your campaign. Do you want to edit details, check progress, pause, or close it?",
    "Open your campaign dashboard — tell me the campaign name and what you'd like to change.",
    "Sure. Share which campaign you're managing and whether you want to update, pause, or review it.",
  ],

  parameters: {
    campaign: {
      preset: "text",
      ask: "Which campaign do you want to manage?",
      label: "campaign: {{value}}",
      fetchOptions: fetchCampaigns,
    },
    action: { preset: "campaign_action" },
  },

  confirmPrompt: 'I\'ll {{action}} campaign "{{campaign}}". Confirm?',
  donePrompt: 'Campaign "{{campaign}}" — {{action}} applied.',

  execute: { handler: "manage_campaign" },
} satisfies IntentConfig;

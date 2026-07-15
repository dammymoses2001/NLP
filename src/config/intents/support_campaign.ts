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
  name: "support_campaign",
  description: "Donate or support a campaign",
  confirm: true,

  utterances: [
    "support campaign",
    "support a campaign",
    "I want to support a campaign",
    "donate to a campaign",
    "contribute to a campaign",
    "back a campaign",
    "help a campaign",
    "how do I support a campaign",
    "I want to donate",
    "make a donation",
    "give to a campaign",
    "fund a campaign",
    "support this fundraiser",
    "pledge to a campaign",
    "I want to help fund this campaign",
  ],

  openerReplies: [
    "Happy to help you support a campaign. Which campaign do you want to donate to, and how much?",
    "You can contribute now. Share the campaign name or link and the amount you'd like to give.",
    "Thanks for giving back. Tell me the campaign and donation amount to continue.",
  ],

  parameters: {
    campaign: {
      preset: "text",
      ask: "Which campaign do you want to support?",
      label: "campaign: {{value}}",
      fetchOptions: fetchCampaigns,
    },
    amount: { preset: "donation" },
  },

  confirmPrompt:
    'Support ready: ₦{{amount}} to "{{campaign}}". Should I proceed?',
  donePrompt: 'Donation of ₦{{amount}} to "{{campaign}}" confirmed.',

  execute: { handler: "support_campaign" },
} satisfies IntentConfig;

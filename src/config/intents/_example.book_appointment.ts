/**
 * EXAMPLE — copy, rename to my_intent.ts, edit, then register in ./index.ts
 * Files starting with _ are templates only (not in the registry).
 */
import type { IntentConfig, ParamOptionsCtx } from "../../types";
import { fetchListFromApi } from "../../lib/config/httpAdapter";

/** Replace with your real hospitals endpoint */
async function fetchHospitals(_ctx: ParamOptionsCtx) {
  return fetchListFromApi({
    path: "/users",
    map: { value: "id", label: "name" },
    limit: 5,
  });
}

export default {
  name: "book_appointment",
  description: "Book a medical appointment",
  confirm: true,

  utterances: [
    "book appointment",
    "I want to book an appointment",
    "schedule a visit",
  ],

  openerReplies: ["Sure — let's book an appointment."],

  parameters: {
    hospital: {
      preset: "text",
      ask: "Which hospital?",
      fetchOptions: fetchHospitals,
    },
    date: {
      preset: "text",
      ask: "What date? (e.g. 2026-07-20)",
    },
  },

  confirmPrompt: "Book at {{hospital}} on {{date}}?",
  donePrompt: "Appointment booked.",

  execute: {
    http: {
      method: "POST",
      path: "/appointments",
      body: {
        hospital: "{{hospital}}",
        date: "{{date}}",
        sessionId: "{{sessionId}}",
      },
    },
  },
} satisfies IntentConfig;

import type { IntentConfig } from "../../types";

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

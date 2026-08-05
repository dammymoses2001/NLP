import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { configureNpl } from "../bootstrap";
import { handleMessage } from "./handle";

const MODEL = path.join(os.tmpdir(), `npl-handle-test-${process.pid}.nlp`);

test("completes a single-slot confirm flow", async () => {
  configureNpl({
    intents: [
      {
        name: "order",
        description: "Order a drink",
        confirm: true,
        utterances: ["order coffee", "order a drink", "i want to order"],
        openerReplies: ["Sure, let's order."],
        parameters: {
          drink: { type: "string", ask: "What do you want to order?" },
        },
        confirmPrompt: "Your order: {{drink}}. Confirm?",
        donePrompt: "Ordered {{drink}}.",
        execute: { handler: "order" },
      },
    ],
    handlers: {
      order: async () => ({ ok: true, action: "order" }),
    },
    config: { nlp: { modelPath: MODEL } },
  });

  const r1 = await handleMessage("order coffee", {
    userNumber: "+2348000000001",
  });
  assert.equal(r1.intent, "order");
  assert.equal(r1.complete, false);
  assert.match(r1.reply ?? "", /Your order:/);

  const r2 = await handleMessage("yes", {
    sessionId: r1.sessionId,
    userNumber: "+2348000000001",
  });
  assert.equal(r2.complete, true);
  assert.match(r2.reply ?? "", /Ordered/);
});

test("newChat clears an open flow", async () => {
  configureNpl({
    intents: [
      {
        name: "order",
        description: "Order a drink",
        confirm: true,
        utterances: ["order coffee", "order a drink"],
        parameters: {
          drink: { type: "string", ask: "What do you want to order?" },
        },
        confirmPrompt: "Your order: {{drink}}. Confirm?",
        donePrompt: "Ordered {{drink}}.",
        execute: { handler: "order" },
      },
    ],
    handlers: {
      order: async () => ({ ok: true, action: "order" }),
    },
    config: { nlp: { modelPath: MODEL } },
  });

  const r1 = await handleMessage("order coffee", { userNumber: "+2348000000002" });
  assert.equal(r1.intent, "order");

  const r2 = await handleMessage("cancel", {
    sessionId: r1.sessionId,
    userNumber: "+2348000000002",
  });
  assert.match(r2.reply ?? "", /cancel/i);
});

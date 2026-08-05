import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { configureNpl } from "../bootstrap";
import { ensureTrained } from "../train/model";

const MODEL = path.join(os.tmpdir(), `npl-model-test-${process.pid}.nlp`);

function intent(name: string) {
  return {
    name,
    description: name,
    utterances: [`utterance for ${name}`],
    parameters: {},
  };
}

test("auto-retrains when the dataset signature changes", async () => {
  configureNpl({
    intents: [intent("alpha")],
    config: { nlp: { modelPath: MODEL } },
  });
  await ensureTrained();
  const first = JSON.parse(
    fs.readFileSync(`${MODEL}.meta.json`, "utf8"),
  ) as { signature: string };

  configureNpl({
    intents: [intent("alpha"), intent("beta")],
    config: { nlp: { modelPath: MODEL } },
  });
  await ensureTrained();
  const second = JSON.parse(
    fs.readFileSync(`${MODEL}.meta.json`, "utf8"),
  ) as { signature: string };

  assert.notEqual(second.signature, first.signature);
});

test("reuses the model when the dataset is unchanged", async () => {
  configureNpl({
    intents: [intent("alpha"), intent("beta")],
    config: { nlp: { modelPath: MODEL } },
  });
  await ensureTrained();
  const before = fs.statSync(MODEL).mtimeMs;

  await ensureTrained();
  const after = fs.statSync(MODEL).mtimeMs;

  assert.equal(after, before);
});

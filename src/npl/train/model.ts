/**
 * NLP model lifecycle — create, train, load, and run node-nlp against model.nlp.
 *
 * Training is automatic: ensureTrained() compares a signature of the registered
 * dataset (intent names + utterances) against the saved meta file and only
 * retrains when the data actually changed. No manual `npm run train` needed.
 */

import fs from "fs";
import path from "path";
import { NlpManager } from "node-nlp";
import type { NlpProcessResult } from "../types";
import { addTrainingData } from "./trainingData";
import { trainingSignature } from "../config/loadIntents";
import { getConfig } from "../config/configStore";

let manager: any = null;
let ready: Promise<any> | null = null;

/** Resolve the model file path — configurable, defaults to <cwd>/model.nlp. */
export function getModelPath(): string {
  return getConfig().nlp.modelPath ?? path.join(process.cwd(), "model.nlp");
}

function metaPath(): string {
  return `${getModelPath()}.meta.json`;
}

async function readSavedSignature(): Promise<string | null> {
  try {
    const raw = await fs.promises.readFile(metaPath(), "utf8");
    const parsed = JSON.parse(raw) as { signature?: unknown };
    return typeof parsed.signature === "string" ? parsed.signature : null;
  } catch {
    return null;
  }
}

async function writeSignatureMeta(signature: string): Promise<void> {
  await fs.promises.writeFile(
    metaPath(),
    JSON.stringify(
      { signature, trainedAt: new Date().toISOString() },
      null,
      2,
    ),
  );
}

function createManager(): any {
  return new NlpManager({
    languages: ["en"],
    forceNER: true,
    modelFileName: getModelPath(),
  });
}

/**
 * Train from the current dataset and persist to the model file.
 */
export async function trainAndSave(): Promise<any> {
  manager = createManager();
  addTrainingData(manager);
  await manager.train();
  await manager.save(getModelPath());
  await writeSignatureMeta(trainingSignature());
  return manager;
}

/**
 * Load the saved model, or train automatically if it's missing or the
 * registered utterances changed since it was trained.
 */
export async function ensureTrained({
  force = false,
}: { force?: boolean } = {}): Promise<any> {
  if (ready && !force) return ready;

  ready = (async () => {
    const model = getModelPath();
    const signature = trainingSignature();

    if (!force && fs.existsSync(model)) {
      const saved = await readSavedSignature();
      if (saved === signature) {
        manager = createManager();
        await manager.load(model);
        return manager;
      }
      console.log("[npl] training data changed — retraining model");
    }

    return trainAndSave();
  })();

  return ready;
}

/** Drop the cached model so the next classify uses the current dataset. */
export function resetNlpModel(): void {
  ready = null;
  manager = null;
}

/**
 * Classify one English utterance. Ensures the model is loaded first.
 */
export async function processMessage(
  message: string,
): Promise<NlpProcessResult> {
  await ensureTrained();
  return manager.process("en", message);
}

/**
 * NLP model lifecycle — create, train, load, and run node-nlp against model.nlp.
 */

import fs from "fs";
import path from "path";
import { NlpManager } from "node-nlp";
import type { NlpProcessResult } from "../../types";
import { addTrainingData } from "./trainingData";

export const MODEL_PATH = path.join(__dirname, "../../../model.nlp");

let manager: any = null;
let ready: Promise<any> | null = null;

function createManager(): any {
  return new NlpManager({
    languages: ["en"],
    forceNER: true,
    modelFileName: MODEL_PATH,
  });
}

/**
 * Train from scratch and persist to model.nlp.
 */
export async function trainAndSave(): Promise<any> {
  manager = createManager();
  addTrainingData(manager);
  await manager.train();
  await manager.save(MODEL_PATH);
  return manager;
}

/**
 * Load saved model.nlp, or train if the file is missing.
 */
export async function ensureTrained({
  force = false,
}: { force?: boolean } = {}): Promise<any> {
  if (ready && !force) return ready;

  ready = (async () => {
    if (!force && fs.existsSync(MODEL_PATH)) {
      manager = createManager();
      await manager.load(MODEL_PATH);
      return manager;
    }
    return trainAndSave();
  })();

  return ready;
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

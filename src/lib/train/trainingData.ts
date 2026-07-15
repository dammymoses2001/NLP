/**
 * NLP training — loaded from src/config/systemIntents.ts + src/config/intents/*.ts
 * Run `npm run train` after adding or editing intent configs.
 */

import { registerTrainingData } from "../config/loadIntents";

export function addTrainingData(manager: any): void {
  registerTrainingData(manager);
}

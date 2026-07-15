/**
 * Train module — public entry point.
 *
 * Add flow intents: src/config/intents/*.ts  →  npm run train
 * System intents:  src/config/systemIntents.ts
 * Runtime:         classify.ts (NLP + Redis flow + tool execute)
 */

export { INTENTS } from "./intents";
export { ensureTrained, trainAndSave } from "./model";
export { classifyIntent, trainOurModel } from "./classify";

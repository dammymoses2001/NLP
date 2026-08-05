/**
 * Intent name constants — auto-built from config files.
 * Flow intents: src/config/intents/*.ts
 * System intents: src/config/systemIntents.ts
 */

import { getIntentsMap } from "../config/loadIntents";

export const INTENTS = getIntentsMap();

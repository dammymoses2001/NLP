import type { ExecuteHandler, IntentConfig, SystemIntentConfig } from "./types";
import type { NplAdapters } from "./adapters";
import { setNplAdapters } from "./adapters";
import type { NplRegistry } from "./registry";
import { registerNplDataset } from "./registry";
import { reloadIntents } from "./config/loadIntents";
import {
  mergeConfig,
  type ConfigOverrides,
} from "./config/configStore";
import { resetNlpModel } from "./train/model";

export interface ConfigureNplOptions {
  /** Existing registry shape (backward compat). Prefer the flat fields below. */
  dataset?: NplRegistry;
  /** Flow intent definitions (dataset layer). */
  intents?: IntentConfig[];
  /** System intents (greetings, menu). Defaults to built-ins. */
  systemIntents?: SystemIntentConfig[];
  /** Named execute handlers referenced by intent `execute.handler`. */
  handlers?: Record<string, ExecuteHandler>;
  /** Optional app adapters (auth user, WhatsApp, completion formatting). */
  adapters?: NplAdapters;
  /**
   * Runtime configuration — persona, phrases, validation, session, channel, NLP engine.
   * All fields are optional; omitted values keep their defaults.
   */
  config?: ConfigOverrides;
}

let configured = false;

/**
 * Wire the NLP runtime to app-specific dataset, adapters, and config.
 * Call once at app startup before handling requests.
 *
 * The package does the rest: it compiles tools, resets the cached model so
 * the next classify retrains if your utterances changed, and uses a memory
 * session store unless you pass a config.session.
 */
export function configureNpl(options: ConfigureNplOptions): void {
  const dataset: NplRegistry = options.dataset ?? {
    intents: options.intents ?? [],
    systemIntents: options.systemIntents ?? [],
    handlers: options.handlers ?? {},
  };
  registerNplDataset(dataset);
  reloadIntents();
  resetNlpModel();
  if (options.adapters) {
    setNplAdapters(options.adapters);
  }
  if (options.config) {
    mergeConfig(options.config);
  }
  configured = true;
}

export function isNplConfigured(): boolean {
  return configured;
}

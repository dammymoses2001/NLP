import type { NplAdapters } from "./adapters";
import { setNplAdapters } from "./adapters";
import type { NplRegistry } from "./registry";
import { registerNplDataset } from "./registry";
import { reloadIntents } from "./config/loadIntents";
import { mergeConfig, type NplRuntimeConfig } from "./config/configStore";

export interface ConfigureNplOptions {
  /** Flow + system intent definitions (dataset layer) */
  dataset: NplRegistry;
  /** Optional app adapters (auth user, WhatsApp, completion formatting) */
  adapters?: NplAdapters;
  /**
   * Runtime configuration — persona, phrases, validation, session, channel, NLP engine.
   * All fields are optional; omitted values keep their defaults.
   */
  config?: Partial<Omit<NplRuntimeConfig, "validation"> & { validation: Record<string, import("./config/configStore").ValidationRegistry[string]> }>;
}

let configured = false;

/**
 * Wire the NLP runtime to app-specific dataset, adapters, and config.
 * Call once at app startup before handling requests.
 */
export function configureNpl(options: ConfigureNplOptions): void {
  registerNplDataset(options.dataset);
  reloadIntents();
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

import type { ExecuteHandler, IntentConfig, SystemIntentConfig } from "./types";

let intentConfigs: IntentConfig[] = [];
let systemIntents: SystemIntentConfig[] = [];
let executeHandlers: Record<string, ExecuteHandler> = {};

export interface NplRegistry {
  intents: IntentConfig[];
  systemIntents: SystemIntentConfig[];
  handlers?: Record<string, ExecuteHandler>;
}

export function registerNplDataset(registry: NplRegistry): void {
  intentConfigs = registry.intents;
  systemIntents = registry.systemIntents;
  executeHandlers = registry.handlers ?? {};
}

export function getRegisteredIntents(): IntentConfig[] {
  return intentConfigs;
}

export function getRegisteredSystemIntents(): SystemIntentConfig[] {
  return systemIntents;
}

export function getRegisteredHandler(name: string): ExecuteHandler | null {
  return executeHandlers[name] || null;
}

export function registerExecuteHandler(
  name: string,
  handler: ExecuteHandler,
): void {
  executeHandlers[name] = handler;
}

export function registerExecuteHandlers(
  handlers: Record<string, ExecuteHandler>,
): void {
  executeHandlers = { ...executeHandlers, ...handlers };
}

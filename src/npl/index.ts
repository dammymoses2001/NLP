/**
 * @npl-xel/core — centralized NLP runtime (package-ready).
 *
 * Dataset (utterances + intent configs) is injected at startup via configureNpl().
 * Runtime config (persona, phrases, validation, session, channel) is also injected there.
 */

export { configureNpl, isNplConfigured } from "./bootstrap";
export type { ConfigureNplOptions } from "./bootstrap";

export {
  registerNplDataset,
  getRegisteredIntents,
  getRegisteredSystemIntents,
  getRegisteredHandler,
  registerExecuteHandler,
  registerExecuteHandlers,
} from "./registry";
export type { NplRegistry } from "./registry";

export {
  getNplAdapters,
  setNplAdapters,
} from "./adapters";
export type { NplAdapters, NplUser, ChannelResolveCtx } from "./adapters";

export * from "./types";

export * from "./presets";

export * from "./validation";

export {
  getTools,
  getIntentConfigs,
  getIntentDetail,
  getAllIntentNames,
  getFlowIntentNames,
  getSystemIntentNames,
  reloadIntents,
  registerTrainingData,
  buildTool,
} from "./config/loadIntents";

export { getTool, listTools } from "./flow/tools";

export { getPreset, listPresets, registerPreset, registerPresets } from "./config/paramPresets";
export { renderTemplate } from "./config/template";
export { buildFetchOptions, buildHttpExecute } from "./config/httpAdapter";

export { classifyIntent, trainOurModel } from "./runtime/classify";
export type { ClassifyIntentOptions } from "./runtime/classify";

export { handleMessage } from "./runtime/handle";
export type { HandleMessageOptions, HandleMessageResult } from "./runtime/handle";

export { ensureTrained, trainAndSave } from "./train/model";
export { INTENTS } from "./train/intents";
export { addTrainingData } from "./train/trainingData";

export {
  advanceFlow,
  resolveSlots,
  FLOW_SCHEMAS,
  isAwaitingConfirm,
  isFlowContinueMessage,
  isAffirmMessage,
  isDenyMessage,
  isMenuMessage,
  isSlotFillMessage,
} from "./flow/engine";

export {
  runToolExecute,
  responseFromPayload,
  buildMenuText,
  buildDonePrompt,
  extractWithTool,
  getMissing,
  sanitizePayload,
  getFlowSchemas,
  isFlowIntent,
} from "./flow/tools";

export {
  buildWhatsAppInteractive,
  resolveWhatsAppInteractive,
  normalizeWhatsAppItems,
  resolveWhatsAppItems,
} from "./channels/whatsapp";

export {
  personalizeGreeting,
  buildGreetingPrefix,
  buildNoneFallback,
  formatValidationError,
  isGreetingIntent,
} from "./conversation/polish";

export {
  ASSISTANT,
  ACK_PREFIXES,
  getAckPrefixes,
  getSlotSaved,
  getValidationIntros,
  getNoneFallbackHints,
  getConfirmFooter,
  getMenuIntro,
  getMenuFooter,
  getCancelReply,
  getDenyReply,
} from "./conversation/assistant";

export { containsApproxKeyword, isCloseWord } from "./text/fuzzy";

// ── Config store (new API) ───────────────────────────────────────────
export {
  getConfig,
  getPersona,
  getPhrases,
  setConfig,
  resetConfig,
  mergeConfig,
} from "./config/configStore";
export type {
  NplRuntimeConfig,
  PersonaConfig,
  PhrasesConfig,
  ValidationRegistry,
  SessionStore,
  ChannelType,
  NlpEngineConfig,
  DomainHint,
} from "./config/configStore";

// ── Session store adapters (new API) ─────────────────────────────────
export {
  createMemorySessionStore,
  createRedisSessionStore,
} from "./session";
export type { RedisSessionStoreOptions } from "./session";

// ── Default namespace — the "package does everything" entry point ─────
import { configureNpl, isNplConfigured } from "./bootstrap";
import { handleMessage } from "./runtime/handle";
import { ensureTrained } from "./train/model";
import { buildMenuText } from "./flow/tools";

const npl = {
  configure: configureNpl,
  isConfigured: isNplConfigured,
  handleMessage,
  train: () => ensureTrained({ force: true }),
  getMenu: buildMenuText,
};

export default npl;

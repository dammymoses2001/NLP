/** Shared types for NPL-Xel */

export type ParamFill = "raw" | "extract";
export type ParamType = "string" | "number" | "boolean";

export interface ParamOption {
  value: string;
  label: string;
  /** Optional slug alias (e.g. mtn, airtel) for matching user text */
  slug?: string;
}

/** One row/button in a WhatsApp interactive message */
export interface WhatsAppInteractiveItem {
  /** Sent back as the user's message when tapped */
  id: string;
  title: string;
  description?: string;
}

/**
 * WhatsApp Cloud API–friendly interactive payload.
 * Your webhook maps `type` to buttons (≤3) or list (>3).
 */
export interface WhatsAppInteractive {
  type: "button" | "list";
  body: string;
  items: WhatsAppInteractiveItem[];
  /** List-only: label on the row that opens the list */
  buttonText?: string;
  /** List-only: section heading */
  sectionTitle?: string;
  /** What this UI is for — helps the webhook route taps */
  action?: "confirm" | "edit_pick" | "options" | "menu";
  intent?: string;
  slot?: string;
  step?: string;
}

export interface ParamOptionsCtx {
  sessionId?: string;
  userNumber?: string | null;
  intent?: string;
  payload?: Record<string, unknown>;
}

export type LabelFn = (value: unknown) => string;
export type ValidateFn = (value: unknown) => string | null;
export type ExtractFn = (message: string) => unknown;
export type FetchOptionsFn = (
  ctx: ParamOptionsCtx,
) => Promise<Array<string | ParamOption>>;
export type FetchWhatsAppItemsFn = (
  ctx: ParamOptionsCtx,
) => Promise<Array<WhatsAppInteractiveItem | string | ParamOption>>;
export type PromptFn = (payload: Record<string, unknown>) => string;

/**
 * Custom WhatsApp buttons/list for a flow step.
 * Add on each parameter in src/config/intents/*.ts
 */
export interface WhatsAppItemsConfig {
  /** Static list — use this OR fetchItems */
  items?: Array<WhatsAppInteractiveItem | string>;
  /** Async function or HTTP config object — loads items from your API */
  fetchItems?: FetchWhatsAppItemsFn | Record<string, unknown>;
  buttonText?: string;
  sectionTitle?: string;
  /** Override response text used as the interactive body */
  body?: string;
  /** Force button or list; default picks from item count (≤3 button, else list) */
  type?: "button" | "list";
}

export interface ResolvedWhatsAppItemsConfig
  extends Omit<WhatsAppItemsConfig, "fetchItems"> {
  fetchItems?: FetchWhatsAppItemsFn;
}

/** Intent-level WhatsApp UI (confirm / edit steps) */
export interface IntentWhatsAppConfig {
  confirm?: WhatsAppItemsConfig;
  edit?: WhatsAppItemsConfig;
}

export interface ParamSpec {
  type?: ParamType;
  required?: boolean;
  fill?: ParamFill;
  description?: string;
  ask?: string;
  enum?: string[];
  preset?: string;
  label?: string | LabelFn;
  validate?: ValidateFn;
  extract?: ExtractFn;
  fetchOptions?: FetchOptionsFn | string[] | Record<string, unknown>;
  /** Custom WhatsApp list/buttons when this slot is being collected */
  whatsapp?: WhatsAppItemsConfig;
  /** Shorthand — wires Zod validate + extract from src/lib/validation/registry.ts */
  zod?: string;
  /** Known formats with special parsing (e.g. Nigerian phone) */
  format?: "phone";
  /** Number range (type: number) */
  min?: number;
  max?: number;
  /** String length (type: string) */
  minLength?: number;
  maxLength?: number;
  length?: number;
  /** String must be digits only */
  digits?: boolean;
}

export interface ResolvedParameter extends ParamSpec {
  label?: LabelFn;
  fetchOptions?: FetchOptionsFn;
  whatsapp?: ResolvedWhatsAppItemsConfig;
}

export interface HttpExecuteConfig {
  method?: string;
  path: string;
  body?: Record<string, unknown>;
}

export interface ExecuteConfig {
  handler?: string;
  http?: HttpExecuteConfig;
}

export interface IntentConfig {
  name: string;
  description: string;
  confirm?: boolean;
  utterances: string[];
  openerReplies?: string[];
  parameters: Record<string, ParamSpec>;
  confirmPrompt?: string | PromptFn;
  donePrompt?: string | PromptFn;
  /** Message shown in API output after execute (supports {{placeholders}}) */
  returnMessage?: string | PromptFn;
  /** Custom WhatsApp UI for confirm / edit steps */
  whatsapp?: IntentWhatsAppConfig;
  execute?: ExecuteConfig | ExecuteHandler;
}

export type ExecuteHandler = (ctx: ToolExecuteCtx) => Promise<CompletionResult>;

export interface ToolExecuteCtx {
  sessionId: string;
  intent: string;
  payload: Record<string, unknown>;
  flow?: FlowState | null;
  utterance?: string;
  userNumber?: string | null;
}

export interface ApiResult {
  method: string;
  endpoint: string;
  data: unknown;
  postId?: number;
}

export interface CompletionResult {
  ok: boolean;
  action: string | null;
  source?: string;
  api?: ApiResult;
  data?: Record<string, unknown>;
  error?: string;
  skipped?: boolean;
  /** User-facing result message (from API or intent template) */
  returnMessage?: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  confirm: boolean;
  parameters: Record<string, ResolvedParameter>;
  confirmPrompt: PromptFn;
  donePrompt: PromptFn;
  whatsapp?: {
    confirm?: ResolvedWhatsAppItemsConfig;
    edit?: ResolvedWhatsAppItemsConfig;
  };
  execute: ExecuteHandler | null;
}

export interface FlowState {
  intent?: string;
  activeIntent?: string | null;
  complete?: boolean;
  switched?: boolean;
  stayed?: boolean;
  step?: string | null;
  missing?: string[];
  awaitingConfirm?: boolean;
  editingField?: string | null;
  menu?: boolean;
  validation?: FlowValidation | null;
}

export interface FlowValidation {
  slot: string;
  message: string;
}

export interface SessionRecord {
  id: string;
  userNumber: string | null;
  activeIntent: string | null;
  payload: Record<string, unknown>;
  complete: boolean;
  awaitingConfirm: boolean;
  flow: FlowState | null;
  optionCache: Record<string, ParamOption[]>;
  whatsappCache: Record<string, WhatsAppInteractiveItem[]>;
  updatedAt: number;
}

export interface ClassifyResult {
  intent: string;
  score: number;
  utterance: string;
  classifications: unknown[];
  answer: string | null;
  payload: Record<string, unknown> | null;
  sessionId: string;
  userNumber: string | null;
  flow: FlowState | null;
  completion: CompletionResult | null;
  apiResponse?: ApiResult | null;
  whatsapp?: WhatsAppInteractive | null;
  validation?: FlowValidation | null;
  intentDetail?: IntentDetail | null;
  returnMessage?: string | null;
  metrics?: {
    totalMs: number;
    nlpMs: number;
    flowMs: number;
    nlpSkipped: boolean;
    hadActiveFlow: boolean;
    resumedOpenFlow: boolean;
    detectedIntent: string;
    score: number;
    switched: boolean;
    stayed: boolean;
  };
}

export interface SystemIntentConfig {
  name: string;
  utterances: string[];
  openerReplies?: string[];
}

/** Serializable intent definition returned in API responses */
export interface IntentDetail {
  name: string;
  type: "system" | "flow" | "runtime";
  description?: string;
  utterances?: string[];
  openerReplies?: string[];
  confirm?: boolean;
  confirmPrompt?: string;
  donePrompt?: string;
  returnMessage?: string;
  whatsapp?: IntentWhatsAppConfig;
  parameters?: Record<
    string,
    {
      type?: ParamType;
      required?: boolean;
      preset?: string;
      ask?: string;
      description?: string;
      enum?: string[];
      hasFetchOptions?: boolean;
      whatsapp?: WhatsAppItemsConfig;
      hasFetchWhatsAppItems?: boolean;
    }
  >;
  execute?: ExecuteConfig;
}

export interface NlpProcessResult {
  intent?: string;
  score?: number;
  utterance?: string;
  answer?: string;
  classifications?: unknown[];
}

export interface AdvanceFlowResult {
  intent: string;
  answer: string | null;
  payload: Record<string, unknown> | null;
  flow?: FlowState;
  clear?: boolean;
  sessionPatch?: Partial<SessionRecord>;
}

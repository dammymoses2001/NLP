import type {
  ClassifyResult,
  CompletionResult,
  WhatsAppInteractive,
} from "./types";

/** Minimal user profile for greeting personalization (app supplies richer types). */
export interface NplUser {
  fullName?: string | null;
}

export interface ChannelResolveCtx {
  intent: string;
  flow: ClassifyResult["flow"];
  payload: Record<string, unknown> | null;
  optionCache: Record<string, import("./types").ParamOption[]>;
  whatsappCache: Record<string, import("./types").WhatsAppInteractiveItem[]>;
  sessionId: string;
  userNumber: string | null;
  response: string | null;
}

export interface NplAdapters {
  /** Resolve signed-in user for personalized greetings */
  resolveUser?: () => Promise<NplUser | null>;
  /** Append API/completion details to the text response */
  formatCompletion?: (completion: CompletionResult) => string;
  /** Build channel-specific interactive payload (e.g. WhatsApp buttons) */
  resolveChannel?: (
    ctx: ChannelResolveCtx,
  ) => Promise<WhatsAppInteractive | null | undefined>;
}

let adapters: NplAdapters = {};

export function getNplAdapters(): NplAdapters {
  return adapters;
}

export function setNplAdapters(next: NplAdapters): void {
  adapters = { ...adapters, ...next };
}

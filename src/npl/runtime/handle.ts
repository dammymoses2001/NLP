/**
 * High-level facade — the one function app developers call per user turn.
 * Wraps classifyIntent and projects a simple, channel-agnostic result.
 *
 *   const { reply, whatsapp, complete } = await handleMessage(text, {
 *     userNumber: "+234...",
 *   });
 */

import type { NplUser } from "../adapters";
import type { ClassifyResult } from "../types";
import { classifyIntent } from "./classify";

export interface HandleMessageOptions {
  /** Resume an existing conversation. Auto-resolved via userNumber when omitted. */
  sessionId?: string;
  /** Per-user identity used for session isolation + personalization. */
  userNumber?: string;
  /** Clear any open flow and start fresh. */
  newChat?: boolean;
  /** Signed-in user profile for personalized greetings. */
  user?: NplUser | null;
}

export interface HandleMessageResult {
  /** User-facing reply (may be null on empty input). */
  reply: string | null;
  /** Channel-specific interactive payload (e.g. WhatsApp buttons/list). */
  whatsapp: ClassifyResult["whatsapp"];
  /** Session id — send it back (or the same userNumber) to continue the turn. */
  sessionId: string;
  userNumber: string | null;
  /** Resolved intent (flow name, system intent, or "None"). */
  intent: string;
  /** True when a confirmed flow finished and its execute ran. */
  complete: boolean;
  payload: ClassifyResult["payload"];
  returnMessage: string | null;
  validation: ClassifyResult["validation"];
  flow: ClassifyResult["flow"];
  metrics: ClassifyResult["metrics"];
  classifications: ClassifyResult["classifications"];
  apiResponse: ClassifyResult["apiResponse"];
}

export async function handleMessage(
  message: string,
  options: HandleMessageOptions = {},
): Promise<HandleMessageResult> {
  const result = await classifyIntent(message, options);

  return {
    reply: result.answer,
    whatsapp: result.whatsapp,
    sessionId: result.sessionId,
    userNumber: result.userNumber,
    intent: result.intent,
    complete: Boolean(result.flow?.complete),
    payload: result.payload,
    returnMessage: result.returnMessage ?? null,
    validation: result.validation,
    flow: result.flow,
    metrics: result.metrics,
    classifications: result.classifications,
    apiResponse: result.apiResponse,
  };
}

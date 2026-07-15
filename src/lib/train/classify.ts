/**
 * Runtime intent classification — ties NLP, Redis sessions, multi-turn flow, and tool execution.
 */

import type { ClassifyResult } from "../../types";
import {
  getOrCreateSession,
  resolveSessionForMessage,
  getOpenFlowSession,
  updateSession,
  clearFlow,
  withFlowLock,
  normalizeUserNumber,
} from "../flow/sessionStore";
import {
  advanceFlow,
  FLOW_SCHEMAS,
  isFlowContinueMessage,
  isAwaitingConfirm,
} from "../flow/engine";
import { runToolExecute, responseFromPayload } from "../flow/tools";
import { formatApiResponse } from "../api/jsonplaceholder";
import { processMessage } from "./model";
import { resolveWhatsAppInteractive } from "../whatsapp";

/**
 * Classify a user message and return intent, answer, payload, and flow state.
 */
export async function classifyIntent(
  message: string,
  {
    sessionId,
    userNumber: rawUserNumber,
    newChat = false,
  }: {
    sessionId?: string;
    userNumber?: string;
    newChat?: boolean;
  } = {},
): Promise<ClassifyResult> {
  if (!message || typeof message !== "string") {
    return {
      intent: "None",
      score: 0,
      utterance: message || "",
      answer: null,
      payload: null,
      sessionId: sessionId || "",
      userNumber: null,
      flow: null,
      completion: null,
      classifications: [],
    };
  }

  const trimmed = message.trim();
  const userNumber = normalizeUserNumber(rawUserNumber);

  const looksLikeOpener =
    /\b(i want|i need|help me|how do i|create a|start a|buy |donate|support a|manage my|manage a)\b/i.test(
      trimmed,
    );
  const openFlow =
    !newChat && !sessionId ? await getOpenFlowSession(userNumber) : null;
  const resumeOpenFlow =
    !newChat &&
    !looksLikeOpener &&
    (isFlowContinueMessage(trimmed) || Boolean(openFlow));
  const boot = await resolveSessionForMessage(sessionId, {
    resumeOpenFlow,
    userNumber,
    newChat,
  });

  return withFlowLock(boot.id, async () => {
    if (newChat) {
      await clearFlow(boot.id);
    }

    const session = await getOrCreateSession(boot.id);

    const response = await processMessage(trimmed);
    const detectedIntent = response.intent || "None";
    const score = response.score ?? 0;

    // Fresh start when user explicitly opens a flow (e.g. "I want to create a campaign")
    if (looksLikeOpener && FLOW_SCHEMAS[detectedIntent]) {
      await clearFlow(session.id);
    }

    const advanced = await advanceFlow({
      session: await getOrCreateSession(session.id),
      detectedIntent,
      score,
      message: trimmed,
      nlpAnswer: response.answer || null,
    });

    if ("clear" in advanced && advanced.clear) {
      await clearFlow(session.id);
    } else if ("sessionPatch" in advanced && advanced.sessionPatch) {
      await updateSession(session.id, advanced.sessionPatch);
    }

    const fresh = await getOrCreateSession(session.id);
    let answer = advanced.answer;
    let payload = advanced.payload;
    const intent = advanced.intent;
    const flowCtx = {
      sessionId: session.id,
      userNumber: fresh.userNumber || userNumber,
      intent,
    };

    if (FLOW_SCHEMAS[intent] && !("clear" in advanced && advanced.clear)) {
      const fromRedis = await responseFromPayload(
        intent,
        fresh.payload || {},
        flowCtx,
        fresh.optionCache ||
          ("sessionPatch" in advanced
            ? advanced.sessionPatch?.optionCache
            : undefined) ||
          {},
      );
      const awaiting = Boolean(
        advanced.flow?.awaitingConfirm ||
          advanced.flow?.step === "confirm" ||
          isAwaitingConfirm(fresh),
      );
      const confirmed = Boolean(
        advanced.flow?.complete && advanced.flow?.step === "done",
      );

      payload = {
        ...fromRedis.payload,
        complete: fromRedis.complete,
      };

      if (awaiting && !confirmed) {
        answer = advanced.answer || fromRedis.answer;
      } else if (confirmed) {
        answer = advanced.answer;
      } else {
        answer = fromRedis.answer;
      }

      const flow = {
        intent,
        activeIntent: confirmed ? null : intent,
        complete: confirmed,
        switched: Boolean(advanced.flow?.switched),
        stayed: Boolean(advanced.flow?.stayed),
        step: confirmed
          ? "done"
          : awaiting
            ? "confirm"
            : fromRedis.missing[0] || advanced.flow?.step || "collect",
        missing: fromRedis.missing,
        awaitingConfirm: awaiting && !confirmed,
      };

      const cleanPayload = Object.fromEntries(
        Object.entries(fromRedis.payload || {}).filter(
          ([k]) => !["missing", "complete"].includes(k),
        ),
      );

      await updateSession(session.id, {
        activeIntent: flow.activeIntent,
        payload: cleanPayload,
        complete: confirmed,
        awaitingConfirm: flow.awaitingConfirm,
        flow,
        optionCache: fromRedis.optionCache || fresh.optionCache || {},
        whatsappCache: fresh.whatsappCache || {},
      });
    }

    const saved = await getOrCreateSession(session.id);
    const whatsappCache = { ...(saved.whatsappCache || {}) };

    const result: ClassifyResult = {
      intent,
      score,
      utterance: response.utterance || message,
      classifications: (response.classifications || []).slice(0, 5),
      answer,
      payload:
        payload ??
        (saved.payload
          ? (
              await responseFromPayload(
                saved.activeIntent || intent,
                saved.payload,
                flowCtx,
                saved.optionCache || {},
              )
            ).payload
          : null),
      sessionId: session.id,
      userNumber: saved.userNumber || userNumber || null,
      flow: saved.flow || advanced.flow || null,
      completion: null,
    };

    const justFinished =
      result.flow?.step === "done" &&
      result.flow?.complete === true &&
      FLOW_SCHEMAS[intent];

    if (justFinished) {
      console.log(`[flow:done] executing tool for intent="${intent}"`);
      result.completion = await runToolExecute({
        sessionId: session.id,
        intent,
        payload: (result.payload as Record<string, unknown>) || {},
        flow: result.flow,
        utterance: trimmed,
      });

      if (result.completion) {
        result.answer = (result.answer || "") + formatApiResponse(result.completion);
        result.apiResponse = result.completion.api || null;
      }

      // Wipe Redis slots so the next flow starts clean (same sessionId / number)
      await clearFlow(session.id);
    }

    result.whatsapp = await resolveWhatsAppInteractive({
      intent: result.intent,
      flow: result.flow,
      payload: result.payload as Record<string, unknown> | null,
      optionCache: saved.optionCache || {},
      whatsappCache,
      sessionId: session.id,
      userNumber: saved.userNumber || userNumber || null,
      response: result.answer,
    });

    if (Object.keys(whatsappCache).length) {
      await updateSession(session.id, { whatsappCache });
    }

    return result;
  });
}

/** @deprecated Prefer classifyIntent */
export async function trainOurModel({
  message,
  sessionId,
}: {
  message: string;
  sessionId?: string;
}): Promise<ClassifyResult> {
  return classifyIntent(message, { sessionId });
}

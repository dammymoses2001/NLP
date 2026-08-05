/**
 * Runtime intent classification — ties NLP, sessions, multi-turn flow, and tool execution.
 */

import type { ClassifyResult } from "../types";
import type { NplUser } from "../adapters";
import { getNplAdapters } from "../adapters";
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
  isFlowContinueMessage,
  isAwaitingConfirm,
} from "../flow/engine";
import {
  runToolExecute,
  responseFromPayload,
  isFlowIntent,
} from "../flow/tools";
import { processMessage } from "../train/model";
import { containsApproxKeyword } from "../text/fuzzy";

export interface ClassifyIntentOptions {
  sessionId?: string;
  userNumber?: string;
  newChat?: boolean;
  user?: NplUser | null;
}

/**
 * Classify a user message and return intent, answer, payload, and flow state.
 */
export async function classifyIntent(
  message: string,
  {
    sessionId,
    userNumber: rawUserNumber,
    newChat = false,
    user: userInput,
  }: ClassifyIntentOptions = {},
): Promise<ClassifyResult> {
  const turnStart = Date.now();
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
  const { resolveUser, formatCompletion, resolveChannel } = getNplAdapters();

  const looksLikeOpener =
    /\b(i want|i need|help me|how do i|create a|start a|buy |donate|support a|manage my|manage a)\b/i.test(
      trimmed,
    ) ||
    /\b(create campaign|new campaign|create a campaign)\b/i.test(trimmed) ||
    containsApproxKeyword(trimmed, [
      "recharge",
      "airtime",
      "campaign",
      "support",
      "donate",
      "manage",
      "create",
      "community",
      "buy",
    ]);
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
    const user = userInput ?? (await resolveUser?.()) ?? null;

    const hasActiveFlow = Boolean(session.activeIntent) && !session.complete;
    const shouldSkipNlp =
      hasActiveFlow &&
      !looksLikeOpener &&
      isFlowContinueMessage(trimmed) &&
      Boolean(session.activeIntent);

    let nlpMs = 0;
    let response: {
      intent?: string;
      score?: number;
      utterance?: string;
      answer?: string;
      classifications?: unknown[];
    } | null = null;

    let detectedIntent = "None";
    let score = 0;

    if (shouldSkipNlp) {
      detectedIntent = session.activeIntent || "None";
      score = 1;
    } else {
      const nlpStart = Date.now();
      response = await processMessage(trimmed);
      nlpMs = Date.now() - nlpStart;
      detectedIntent = response.intent || "None";
      score = response.score ?? 0;
    }

    if (looksLikeOpener && isFlowIntent(detectedIntent)) {
      await clearFlow(session.id);
    }

    const flowStart = Date.now();
    const advanced = await advanceFlow({
      session: await getOrCreateSession(session.id),
      detectedIntent,
      score,
      message: trimmed,
      nlpAnswer: response?.answer || null,
      user,
    });
    const flowMs = Date.now() - flowStart;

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

    if (isFlowIntent(intent) && !("clear" in advanced && advanced.clear)) {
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

      const cleanPayload = Object.fromEntries(
        Object.entries(fromRedis.payload || {}).filter(
          ([k]) => !["missing", "complete"].includes(k),
        ),
      );
      const isNewFlowTurn =
        Boolean(advanced.flow?.switched) ||
        Object.keys(cleanPayload).length === 0;

      payload = {
        ...fromRedis.payload,
        complete: fromRedis.complete,
      };

      if (advanced.flow?.validation) {
        answer = advanced.answer ?? answer;
        payload = {
          ...(advanced.payload as Record<string, unknown> | null),
          complete: fromRedis.complete,
        };
      } else if (isNewFlowTurn) {
        // One parameter at a time — use slot prompt, not NLP opener text
        answer = advanced.answer || fromRedis.answer;
      } else if (awaiting && !confirmed) {
        answer = advanced.answer || fromRedis.answer;
      } else if (confirmed) {
        answer = advanced.answer;
      } else {
        answer = fromRedis.answer ?? advanced.answer;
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
        validation: advanced.flow?.validation ?? null,
      };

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
      utterance: response?.utterance || message,
      classifications: (response?.classifications || []).slice(0, 5),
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
      validation: advanced.flow?.validation ?? null,
      metrics: {
        totalMs: Date.now() - turnStart,
        nlpMs,
        flowMs,
        nlpSkipped: shouldSkipNlp,
        hadActiveFlow: hasActiveFlow,
        resumedOpenFlow: resumeOpenFlow,
        detectedIntent,
        score,
        switched: Boolean(saved.flow?.switched ?? advanced.flow?.switched),
        stayed: Boolean(saved.flow?.stayed ?? advanced.flow?.stayed),
      },
    };

    const justFinished =
      result.flow?.step === "done" &&
      result.flow?.complete === true &&
      isFlowIntent(intent);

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
        const suffix = formatCompletion?.(result.completion) ?? "";
        result.answer = (result.answer || "") + suffix;
        result.apiResponse = result.completion.api || null;

        // Surface API error in returnMessage for debugging
        const apiData = result.completion.api?.data as
          | Record<string, unknown>
          | undefined;
        const apiError =
          apiData && apiData.success === false
            ? String(apiData.message || apiData.error || "")
            : "";
        const completionError = result.completion.error || "";
        result.returnMessage =
          result.completion.returnMessage ??
          (apiError || completionError || null);

        // Append API response + error to payload for debugging
        const debugPayload = {
          ...(result.payload as Record<string, unknown>),
        } as Record<string, unknown>;
        if (result.completion.api) {
          debugPayload._api = result.completion.api;
        }
        if (result.completion.error) {
          debugPayload._error = result.completion.error;
        }
        if (apiData && apiData.success === false) {
          debugPayload._apiError = {
            message: apiData.message,
            name: (apiData.data as Record<string, unknown>)?.name,
            code: (apiData.data as Record<string, unknown>)?.code,
          };
        }
        result.payload = debugPayload;
      }

      await clearFlow(session.id);
    }

    result.whatsapp =
      (await resolveChannel?.({
        intent: result.intent,
        flow: result.flow,
        payload: result.payload as Record<string, unknown> | null,
        optionCache: saved.optionCache || {},
        whatsappCache,
        sessionId: session.id,
        userNumber: saved.userNumber || userNumber || null,
        response: result.answer,
      })) ?? null;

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

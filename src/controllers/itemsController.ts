import type { Request, Response } from "express";
import type { IntentDetail } from "../npl";
import { classifyIntent, getAllIntentNames, getIntentDetail, listTools } from "../npl";
import { ensureGlobbAuth } from "../lib/services/globb";

export interface IntentMatch extends IntentDetail {
  score: number;
  response?: string | null;
}

function buildIntentMatch(name: string, score: number): IntentMatch {
  const detail = getIntentDetail(name);
  if (detail) return { ...detail, score };
  return { name, score, type: "runtime" };
}

function enrichClassifications(classifications: unknown[]): IntentMatch[] {
  return classifications
    .filter((c): c is { intent: string; score: number } => {
      if (!c || typeof c !== "object") return false;
      const row = c as { intent?: unknown; score?: unknown };
      return typeof row.intent === "string";
    })
    .map((c) => buildIntentMatch(c.intent, Number(c.score ?? 0)));
}

export const getItems = (_req: Request, res: Response) => {
  return res.json({
    success: true,
    message:
      "POST { message, number?, sessionId?, newChat? } — add intents in src/config/intents/. Response includes `whatsapp` for buttons/lists.",
    intents: getAllIntentNames(),
    tools: listTools(),
  });
};

export const createItem = async (req: Request, res: Response) => {
  try {
    const globbAuth = await ensureGlobbAuth();

    const message = req.body?.message;
    const sessionId =
      req.body?.sessionId || req.headers["x-session-id"] || undefined;
    const userNumber =
      req.body?.number || req.headers["x-user-number"] || undefined;
    const newChat = Boolean(req.body?.newChat);

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        success: false,
        message: 'Request body must include a string "message"',
      });
    }

    const result = await classifyIntent(message, {
      sessionId: sessionId as string | undefined,
      userNumber: userNumber as string | undefined,
      newChat,
      user: globbAuth.user,
    });

    return res.json({
      success: true,
      response: result.answer,
      returnMessage: result.returnMessage ?? null,
      message,
      whatsapp: result.whatsapp ?? null,
      sessionId: result.sessionId,
      userNumber: result.userNumber ?? null,
      // globbUser: globbAuth.user,
      
      validation: result.validation ?? null,
      // intent: {
      //   ...buildIntentMatch(result.intent, result.score),
      //   response: result.answer,
      // },
      payload: result.payload,
      metrics: result.metrics ?? null,
      // flow: result.flow,
      // completion: result.completion,
      apiResponse: result.apiResponse ?? null,
      // utterance: result.utterance,
      // classifications: enrichClassifications(result.classifications),
    });
  } catch (err: unknown) {
    console.error("Intent classification failed:", err);
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : undefined;
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("Globb login")) {
      return res.status(502).json({
        success: false,
        message,
        code: "GLOBB_AUTH_FAILED",
      });
    }
    if (code === "FLOW_LOCKED") {
      return res.status(409).json({
        success: false,
        message,
        code: "FLOW_LOCKED",
      });
    }
    if (code === "SESSION_USER_MISMATCH") {
      return res.status(403).json({
        success: false,
        message,
        code: "SESSION_USER_MISMATCH",
      });
    }
    return res.status(500).json({
      success: false,
      message: "Failed to classify intent",
    });
  }
};

import type { Request, Response } from "express";
import type { IntentDetail } from "../npl";
import {
  handleMessage,
  getAllIntentNames,
  getIntentDetail,
  listTools,
} from "../npl";

export interface IntentMatch extends IntentDetail {
  score: number;
  response?: string | null;
}

function buildIntentMatch(name: string, score: number): IntentMatch {
  const detail = getIntentDetail(name);
  if (detail) return { ...detail, score };
  return { name, score, type: "runtime" };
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

    const result = await handleMessage(message, {
      sessionId: sessionId as string | undefined,
      userNumber: userNumber as string | undefined,
      newChat,
    });

    return res.json({
      success: true,
      response: result.reply,
      returnMessage: result.returnMessage,
      message,
      whatsapp: result.whatsapp,
      sessionId: result.sessionId,
      userNumber: result.userNumber,
      intent: buildIntentMatch(result.intent, result.metrics?.score ?? 0),
      complete: result.complete,
      validation: result.validation,
      payload: result.payload,
      metrics: result.metrics,
      apiResponse: result.apiResponse,
    });
  } catch (err: unknown) {
    console.error("Intent classification failed:", err);
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: string }).code)
        : undefined;
    if (code === "FLOW_LOCKED") {
      return res.status(409).json({
        success: false,
        message: err instanceof Error ? err.message : String(err),
        code: "FLOW_LOCKED",
      });
    }
    if (code === "SESSION_USER_MISMATCH") {
      return res.status(403).json({
        success: false,
        message: err instanceof Error ? err.message : String(err),
        code: "SESSION_USER_MISMATCH",
      });
    }
    return res.status(500).json({
      success: false,
      message: "Failed to classify intent",
    });
  }
};

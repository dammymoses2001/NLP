import type { AdvanceFlowResult, FlowState, FlowValidation, SessionRecord } from "../types";
import {
  FLOW_SCHEMAS,
  getTool,
  getMissing,
  sanitizePayload,
  extractWithTool,
  buildToolResponse,
  buildSlotRetryPrompt,
  buildDonePrompt,
  buildMenuText,
  toolRequiresConfirm,
  responseFromPayload,
  isFlowIntent as hasFlowTool,
} from "./tools";
import {
  applyContinuingSlotFill,
  applyFreshSlotFill,
} from "./slotFill";
import { tryFlowCorrection, looksLikeSlotCorrection } from "./corrections";
import {
  CONFIRM_FOOTER,
  isEditMenuRequest,
  isEditPickStep,
  buildEditMenu,
  parseEditFieldChoice,
  buildFieldEditPrompt,
  clearFieldForEdit,
  tryDirectFieldUpdate,
} from "./editPayload";
import {
  buildNoneFallback,
  formatCorrectionAck as polishCorrectionAck,
  buildGreetingPrefix,
  personalizeGreeting,
  isGreetingIntent,
} from "../conversation/polish";
import type { NplUser } from "../adapters";
import { coercePayloadOptionValues } from "./paramOptions";
import {
  isFlowControlMessage,
  blocksSlotFill,
  isCancelFlowMessage,
  isRestartFlowMessage,
} from "./flowControl";
import { containsApproxKeyword } from "../text/fuzzy";
import { getConfig, getPhrases, getPersona } from "../config/configStore";
import { AMOUNT_REGEX } from "../validation";

function getSwitchScore(): number {
  return getConfig().switchScore;
}

function getMenuScore(): number {
  return getConfig().menuMinScore;
}

const PHONE_ONLY = /^(?:\+?234|0)\d{10}$/;
const AMOUNT_ONLY = AMOUNT_REGEX;
const NETWORK_ONLY = /^(mtn|glo|globacom|airtel|9mobile|etisalat)$/i;

export { FLOW_SCHEMAS, responseFromPayload, sanitizePayload, hasFlowTool as isFlowIntent };

async function buildRestartFlowResult(
  session: SessionRecord,
  intent: string,
): Promise<AdvanceFlowResult> {
  const flowCtx = {
    sessionId: session.id,
    userNumber: session.userNumber,
    intent,
  };
  const optionCache: Record<string, import("../../types").ParamOption[]> = {};
  const missing = await getMissing(intent, {}, flowCtx, optionCache);
  const answer = await buildToolResponse(
    intent,
    {},
    missing,
    flowCtx,
    optionCache,
  );

  return finishFlowResult({
    intent,
    answer: `Sure — let's start over.\n${answer}`,
    payload: {},
    missing,
    complete: false,
    decision: { switched: false, stayed: true },
    step: missing[0] || "collect",
    awaitingConfirm: false,
    optionCache,
  });
}

function normalizeReply(message: string): string {
  return message
    .toLowerCase()
    .trim()
    .replace(/[.!]+$/g, "");
}

export function isAffirmMessage(message: string): boolean {
  const lower = normalizeReply(message);
  const phrases = getPhrases().affirm;
  return phrases.some((p) => lower === p || lower.startsWith(`${p} `));
}

export function isDenyMessage(message: string): boolean {
  const lower = normalizeReply(message);
  const phrases = getPhrases().deny;
  return phrases.some((p) => lower === p || lower.startsWith(`${p} `));
}

/** True when the message looks like a slot value (phone / amount / network). */
export function isSlotFillMessage(message: string): boolean {
  const t = message.trim();
  if (PHONE_ONLY.test(t)) return true;
  if (AMOUNT_ONLY.test(t)) return true;
  if (NETWORK_ONLY.test(t)) return true;
  return false;
}

/** Slot fill or yes/no confirmation — resume open Redis flow without sessionId. */
export function isFlowContinueMessage(message: string): boolean {
  return (
    isSlotFillMessage(message) ||
    isAffirmMessage(message) ||
    isDenyMessage(message)
  );
}

export function isMenuMessage(message: string): boolean {
  const t = message.trim().toLowerCase();
  return (
    /^(menu|help|options|commands|features)$/i.test(t) ||
    containsApproxKeyword(t, ["menu", "help", "options", "commands", "features"]) ||
    /\b(show menu|open menu|show options|what can you do|what can i do|list (options|intents|commands))\b/i.test(
      t,
    )
  );
}

function getGreetingIntents(): Set<string> {
  return new Set(["greetings.hello", "greetings.bye", "greetings.morning"]);
}

export function isAwaitingConfirm(session: SessionRecord | null): boolean {
  return Boolean(
    session?.awaitingConfirm ||
    session?.flow?.step === "confirm" ||
    session?.flow?.step === "edit_pick" ||
    (session?.flow?.awaitingConfirm && !session?.flow?.complete),
  );
}

function buildConfirmAnswer(
  tool: ReturnType<typeof getTool>,
  payload: Record<string, unknown>,
): string {
  const summary = tool?.confirmPrompt
    ? tool.confirmPrompt(payload)
    : "Please confirm to proceed.";
  return `${summary}\n\n${CONFIRM_FOOTER}`;
}

async function beginFieldEdit(
  intent: string,
  field: string,
  payload: Record<string, unknown>,
  flowCtx: Record<string, unknown>,
  optionCache: Record<string, import("../../types").ParamOption[]>,
): Promise<AdvanceFlowResult> {
  const nextPayload = clearFieldForEdit(payload, field);
  const ask = buildFieldEditPrompt(intent, field);

  return finishFlowResult({
    intent,
    answer: ask,
    payload: nextPayload,
    missing: [field],
    complete: false,
    decision: { switched: false, stayed: true },
    step: field,
    awaitingConfirm: false,
    optionCache,
    editingField: field,
  });
}

function hasAnyToolSlot(message: string, intent = "recharge"): boolean {
  const extracted = extractWithTool(intent, message);
  return Object.values(extracted).some((v) => v != null && v !== "");
}

function mergePayload(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const next = { ...existing };
  for (const [key, value] of Object.entries(incoming || {})) {
    if (value != null && value !== "") next[key] = value;
  }
  return next;
}

/**
 * Build slot state from Redis (source of truth) + this message,
 * using the tool schema for required fields / extraction.
 */
export async function resolveSlots(
  session: SessionRecord,
  intent: string,
  message: string,
  {
    switched = false,
    flowCtx = {},
  }: {
    switched?: boolean;
    flowCtx?: Record<string, unknown>;
  } = {},
) {
  if (!getTool(intent)) {
    return {
      payload: {},
      missing: [] as string[],
      complete: false,
      optionCache: {} as Record<string, import("../../types").ParamOption[]>,
    };
  }

  const continuing =
    !switched && session.activeIntent === intent && !session.complete;

  const saved = switched ? {} : sanitizePayload(session.payload, intent);
  const extracted = continuing ? {} : extractWithTool(intent, message);
  let payload = { ...saved };
  const optionCache = { ...(session.optionCache || {}) };
  const slotCtx = flowCtx as import("../../types").ParamOptionsCtx;
  let missing = await getMissing(intent, payload, flowCtx, optionCache);
  let correctionAck: string | undefined;
  let validationError: string | undefined;
  let invalidSlot: string | undefined;

  if (continuing) {
    let correctionApplied = false;

    if (looksLikeSlotCorrection(message)) {
      const correction = await tryFlowCorrection(
        intent,
        message,
        payload,
        missing,
        flowCtx,
        optionCache,
      );
      if (correction.applied && correction.field != null) {
        payload = correction.payload;
        correctionApplied = true;
        correctionAck = polishCorrectionAck(correction.field, correction.value);
        missing = await getMissing(intent, payload, flowCtx, optionCache);
      } else if (correction.validationError) {
        validationError = correction.validationError;
        invalidSlot = correction.field;
      }
    }

    if (!correctionApplied && !blocksSlotFill(message, getTool(intent)?.parameters[missing[0]])) {
      const filled = await applyContinuingSlotFill(
        intent,
        message,
        payload,
        slotCtx,
        optionCache,
      );
      payload = filled.payload;
      validationError = filled.validationError;
      invalidSlot = filled.invalidSlot;
      missing = await getMissing(intent, payload, flowCtx, optionCache);
    }
  } else if (!blocksSlotFill(message, getTool(intent)?.parameters[missing[0]])) {
    const filled = await applyFreshSlotFill(
      intent,
      message,
      saved,
      slotCtx,
      optionCache,
    );
    payload = filled.payload;
    validationError = filled.validationError;
    invalidSlot = filled.invalidSlot;
    missing = await getMissing(intent, payload, flowCtx, optionCache);
  } else {
    payload = mergePayload(saved, extracted);
    payload = await coercePayloadOptionValues(intent, payload, slotCtx, optionCache);
    missing = await getMissing(intent, payload, flowCtx, optionCache);
  }

  return {
    payload,
    missing,
    complete: missing.length === 0,
    saved,
    extracted,
    optionCache,
    correctionAck,
    validationError,
    invalidSlot,
  };
}

export function extractSlots(
  intent: string,
  message: string,
): Record<string, unknown> {
  return extractWithTool(intent, message);
}

function buildFlowResponse(
  intent: string,
  payload: Record<string, unknown>,
  missing: string[],
  ctx: Record<string, unknown>,
  optionCache: Record<string, import("../../types").ParamOption[]>,
) {
  return buildToolResponse(intent, payload, missing, ctx, optionCache);
}

/**
 * Decide whether to stay in the current flow or switch to a newly detected intent.
 */
function looksLikeIntentSwitch(message: string): boolean {
  const trimmed = message.trim();
  return (
    /\b(i want|i need|help me|how do i|create a|start a|buy |donate|support a|manage my|manage a|recharge|top up|fund my|vend )\b/i.test(
      trimmed,
    ) ||
    /\b(create campaign|new campaign|create a campaign|support campaign|manage campaign)\b/i.test(
      trimmed,
    ) ||
    containsApproxKeyword(trimmed, [
      "recharge",
      "airtime",
      "campaign",
      "support",
      "donate",
      "manage",
      "create",
      "community",
      "fundraiser",
      "buy",
    ])
  );
}

export function resolveIntent({
  activeIntent,
  activeComplete,
  detectedIntent,
  score,
  message,
}: {
  activeIntent: string | null;
  activeComplete: boolean;
  detectedIntent: string;
  score: number;
  message: string;
}) {
  const hasFlow = Boolean(activeIntent) && !activeComplete;
  const detectedIsFlow = hasFlowTool(detectedIntent);
  const GREETING_INTENTS = getGreetingIntents();
  const isGreeting = GREETING_INTENTS.has(detectedIntent);
  const slotFill = isSlotFillMessage(message);
  const rechargeBits = hasAnyToolSlot(message, "recharge");
  const explicitSwitch = looksLikeIntentSwitch(message);
  const switchScore = getSwitchScore();

  // Locked in a flow: only leave via cancel (handled earlier) or explicit new intent
  if (hasFlow) {
    if (
      explicitSwitch &&
      detectedIsFlow &&
      detectedIntent !== activeIntent &&
      !slotFill &&
      score >= switchScore
    ) {
      return { intent: detectedIntent, switched: true, stayed: false };
    }

    // Explicit switch phrase but NLP unsure — still try mapped keywords
    if (explicitSwitch && !slotFill) {
      const forced = detectIntentFromSwitchPhrase(message);
      if (forced && forced !== activeIntent) {
        return { intent: forced, switched: true, stayed: false };
      }
    }

    if (
      isGreeting &&
      !slotFill &&
      /^(hi|hello|hey|good morning|gm|morning)\b/i.test(message.trim())
    ) {
      return {
        intent: activeIntent!,
        switched: false,
        stayed: true,
        greeting: detectedIntent,
      };
    }

    return { intent: activeIntent!, switched: false, stayed: true };
  }

  if (detectedIsFlow || isGreeting) {
    return { intent: detectedIntent, switched: false, stayed: false };
  }
  if (slotFill || rechargeBits) {
    return { intent: "recharge", switched: false, stayed: false };
  }
  return { intent: detectedIntent, switched: false, stayed: false };
}

function detectIntentFromSwitchPhrase(message: string): string | null {
  const m = message.toLowerCase();
  const has = (...keywords: string[]) => containsApproxKeyword(m, keywords);
  const hasCampaign = has("campaign", "fundraiser");
  if (/\b(airtime|recharge|top up|buy data|vend)\b/.test(m)) return "recharge";
  if (has("airtime", "recharge", "topup", "vend")) return "recharge";
  if (/\bcreate (a )?campaign\b|\bnew campaign\b|\bfundraiser\b|\bcreate campaign\b/.test(m))
    return "create_campaign";
  if (hasCampaign && has("create", "start", "new")) return "create_campaign";
  if (/\b(support|donate|donation)\b/.test(m)) return "support_campaign";
  if (hasCampaign && has("support", "donate", "donation")) return "support_campaign";
  if (/\bmanage (my |a )?campaign\b/.test(m)) return "manage_campaign";
  if (hasCampaign && has("manage", "edit", "pause", "close")) return "manage_campaign";
  if (/\bcreate (a )?community\b|\bnew community\b|\bstart a group\b/.test(m))
    return "create_community";
  if (has("community", "group") && has("create", "start", "new")) return "create_community";
  return null;
}

function toFlowValidation(
  slot: string | undefined,
  message: string | undefined,
  fallbackSlot?: string,
): FlowValidation | null {
  const resolvedSlot = slot || fallbackSlot;
  if (!resolvedSlot || !message) return null;
  return { slot: resolvedSlot, message };
}

function finishFlowResult({
  intent,
  answer,
  payload,
  missing,
  complete,
  decision,
  step = null,
  awaitingConfirm = false,
  optionCache = {},
  editingField = null,
  validation = null,
}: {
  intent: string;
  answer: string | null;
  payload: Record<string, unknown>;
  missing: string[];
  complete: boolean;
  decision?: { switched?: boolean; stayed?: boolean; greeting?: string };
  step?: string | null;
  awaitingConfirm?: boolean;
  optionCache?: Record<string, import("../../types").ParamOption[]>;
  editingField?: string | null;
  validation?: FlowValidation | null;
}): AdvanceFlowResult {
  const slotsComplete = missing.length === 0;
  // Slots filled → wait for yes/no when the tool schema says confirm: true
  const needsConfirm =
    toolRequiresConfirm(intent) &&
    slotsComplete &&
    !complete &&
    (awaitingConfirm ||
      step === "confirm" ||
      step === "edit_pick" ||
      step == null);

  const flowStep = complete
    ? "done"
    : step === "edit_pick"
      ? "edit_pick"
      : needsConfirm
        ? "confirm"
        : step || missing[0] || "collect";

  const flow: FlowState = {
    intent,
    activeIntent: complete ? null : intent,
    complete,
    switched: Boolean(decision?.switched),
    stayed: Boolean(decision?.stayed),
    step: flowStep,
    missing,
    awaitingConfirm: needsConfirm,
    editingField: editingField ?? null,
    validation: decision?.switched ? (validation ?? null) : validation,
  };

  return {
    intent,
    answer,
    payload: {
      ...payload,
      missing,
      complete: slotsComplete,
    },
    flow,
    sessionPatch: {
      activeIntent: complete ? null : intent,
      payload,
      complete: toolRequiresConfirm(intent)
        ? complete
        : slotsComplete && complete,
      awaitingConfirm: needsConfirm,
      flow,
      optionCache,
    },
  };
}

type AdvanceFlowClearResult = {
  clear: true;
  intent: string;
  answer: string;
  payload: null;
  flow: FlowState;
};

type AdvanceFlowInput = {
  session: SessionRecord;
  detectedIntent: string;
  score: number;
  message: string;
  nlpAnswer: string | null;
  user?: NplUser | null;
};

/**
 * Advance a multi-turn flow for one user turn.
 */
export async function advanceFlow({
  session,
  detectedIntent,
  score,
  message,
  nlpAnswer,
  user = null,
}: AdvanceFlowInput): Promise<AdvanceFlowResult | AdvanceFlowClearResult> {
  const hasActiveFlow = Boolean(session.activeIntent) && !session.complete;

  if (isCancelFlowMessage(message)) {
    return {
      clear: true,
      intent: "flow.cancel",
      answer: getPersona().cancelReply,
      payload: null,
      flow: {
        activeIntent: null,
        complete: false,
        switched: false,
        stayed: false,
        awaitingConfirm: false,
      },
    };
  }

  if (hasActiveFlow && isRestartFlowMessage(message)) {
    return buildRestartFlowResult(session, session.activeIntent!);
  }

  // Menu — during an active flow, require explicit menu phrases (ignore weak NLP "menu")
  const menuScore = getMenuScore();
  const showMenu =
    isMenuMessage(message) ||
    (detectedIntent === "menu" && !hasActiveFlow && score >= menuScore);

  if (showMenu) {
    const menu = buildMenuText();
    return {
      intent: "menu",
      answer: hasActiveFlow
        ? `${menu}\n\nYou're still in "${session.activeIntent}". Continue that, or say cancel to leave.`
        : menu,
      payload: hasActiveFlow ? session.payload || null : null,
      flow: {
        intent: "menu",
        activeIntent: hasActiveFlow ? session.activeIntent : null,
        complete: false,
        switched: false,
        stayed: hasActiveFlow,
        step: session.flow?.step || null,
        missing: session.flow?.missing || [],
        awaitingConfirm: Boolean(session.awaitingConfirm),
        menu: true,
      },
    };
  }

  // Waiting for yes/no after slots are filled
  if (isAwaitingConfirm(session)) {
    const intent = session.activeIntent || session.flow?.intent || "recharge";
    let payload = sanitizePayload(session.payload, intent);
    const tool = getTool(intent);
    const flowCtx = {
      sessionId: session.id,
      userNumber: session.userNumber,
      intent,
    };
    const optionCache = { ...(session.optionCache || {}) };

    if (isRestartFlowMessage(message)) {
      return buildRestartFlowResult(session, intent);
    }

    if (isEditPickStep(session.flow?.step)) {
      const field = parseEditFieldChoice(
        message,
        intent,
        payload,
        optionCache,
        { allowNumbered: true },
      );
      if (field) {
        return beginFieldEdit(intent, field, payload, flowCtx, optionCache);
      }
      return finishFlowResult({
        intent,
        answer: `I didn't catch that.\n\n${buildEditMenu(intent, payload, optionCache)}`,
        payload,
        missing: [],
        complete: false,
        decision: { switched: false, stayed: true },
        step: "edit_pick",
        awaitingConfirm: true,
        optionCache,
      });
    }

    if (isEditMenuRequest(message)) {
      return finishFlowResult({
        intent,
        answer: buildEditMenu(intent, payload, optionCache),
        payload,
        missing: [],
        complete: false,
        decision: { switched: false, stayed: true },
        step: "edit_pick",
        awaitingConfirm: true,
        optionCache,
      });
    }

    const editField = parseEditFieldChoice(
      message,
      intent,
      payload,
      optionCache,
    );
    if (editField) {
      return beginFieldEdit(intent, editField, payload, flowCtx, optionCache);
    }

    const directUpdate = await tryDirectFieldUpdate(
      intent,
      message,
      payload,
      flowCtx,
      optionCache,
    );
    if (directUpdate.error) {
      const validation = toFlowValidation(
        directUpdate.field,
        directUpdate.error,
      );
      return finishFlowResult({
        intent,
        answer: `${directUpdate.error}\n\n${buildConfirmAnswer(tool, payload)}`,
        payload,
        missing: [],
        complete: false,
        decision: { switched: false, stayed: true },
        step: "confirm",
        awaitingConfirm: true,
        optionCache,
        validation,
      });
    }
    if (directUpdate.applied && directUpdate.field != null) {
      payload = directUpdate.payload;
      const ack = polishCorrectionAck(directUpdate.field, directUpdate.value);
      return finishFlowResult({
        intent,
        answer: `${ack}\n\n${buildConfirmAnswer(tool, payload)}`,
        payload,
        missing: [],
        complete: false,
        decision: { switched: false, stayed: true },
        step: "confirm",
        awaitingConfirm: true,
        optionCache,
      });
    }

    if (looksLikeSlotCorrection(message)) {
      const missing = await getMissing(intent, payload, flowCtx, optionCache);
      const correction = await tryFlowCorrection(
        intent,
        message,
        payload,
        missing,
        flowCtx,
        optionCache,
      );
      if (correction.applied && correction.field != null) {
        payload = correction.payload;
        const ack = polishCorrectionAck(correction.field, correction.value);
        const stillMissing = await getMissing(
          intent,
          payload,
          flowCtx,
          optionCache,
        );
        if (stillMissing.length > 0) {
          const next = await buildToolResponse(
            intent,
            payload,
            stillMissing,
            flowCtx,
            optionCache,
          );
          return finishFlowResult({
            intent,
            answer: `${ack} ${next}`,
            payload,
            missing: stillMissing,
            complete: false,
            decision: { switched: false, stayed: true },
            step: stillMissing[0],
            awaitingConfirm: false,
            optionCache,
          });
        }
        const confirmPrompt = buildConfirmAnswer(tool, payload);
        return finishFlowResult({
          intent,
          answer: `${ack} ${confirmPrompt}`,
          payload,
          missing: [],
          complete: false,
          decision: { switched: false, stayed: true },
          step: "confirm",
          awaitingConfirm: true,
          optionCache,
        });
      }
    }

    if (isAffirmMessage(message)) {
      return finishFlowResult({
        intent,
        answer: buildDonePrompt(intent, payload),
        payload,
        missing: [],
        complete: true,
        decision: { switched: false, stayed: true },
        step: "done",
        awaitingConfirm: false,
      });
    }

    if (isDenyMessage(message)) {
      return {
        clear: true,
        intent: "flow.cancel",
        answer: getPersona().denyReply,
        payload: null,
        flow: {
          activeIntent: null,
          complete: false,
          switched: false,
          stayed: true,
          awaitingConfirm: false,
        },
      };
    }

    return finishFlowResult({
      intent,
      answer: buildConfirmAnswer(tool, payload),
      payload,
      missing: [],
      complete: false,
      decision: { switched: false, stayed: true },
      step: "confirm",
      awaitingConfirm: true,
      optionCache,
    });
  }

  // Explicit goodbye ends the current flow (real bye phrases only)
  const isByePhrase =
    /^(bye|goodbye|see you|take care|talk later|catch you later|i must go)\b/i.test(
      message.trim(),
    );
  if (
    detectedIntent === "greetings.bye" &&
    score >= getSwitchScore() &&
    isByePhrase &&
    !isSlotFillMessage(message) &&
    !isAffirmMessage(message)
  ) {
    return {
      clear: true,
      intent: "greetings.bye",
      answer: personalizeGreeting(
        nlpAnswer || "Bye for now — come back anytime!",
        user,
        "greetings.bye",
      ),
      payload: null,
      flow: {
        activeIntent: null,
        complete: false,
        switched: false,
        stayed: false,
        awaitingConfirm: false,
      },
    };
  }

  const decision = resolveIntent({
    activeIntent: session.activeIntent,
    activeComplete: session.complete,
    detectedIntent,
    score,
    message,
  });

  const intent = decision.intent;
  const flowCtx = {
    sessionId: session.id,
    userNumber: session.userNumber,
    intent,
  };

  // Non-flow intents (greetings / None) when nothing to slot-fill
  if (!hasFlowTool(intent)) {
    let hint =
      intent === "None" && isSlotFillMessage(message)
        ? 'I see a value, but there\'s no active flow. Start with e.g. "I want to buy airtime", then send this again with the same sessionId.'
        : intent === "None" && isAffirmMessage(message)
          ? "There's nothing waiting for confirmation. Start a recharge first."
          : intent === "None"
            ? buildNoneFallback(message)
            : nlpAnswer;

    if (hint && isGreetingIntent(intent)) {
      hint = personalizeGreeting(hint, user, intent);
    }

    return {
      intent,
      answer: hint,
      payload: null,
      flow: {
        activeIntent:
          session.activeIntent && !session.complete
            ? session.activeIntent
            : null,
        complete: session.complete,
        switched: false,
        stayed: false,
      },
    };
  }

  const {
    payload,
    missing,
    complete: slotsComplete,
    optionCache,
    correctionAck,
    validationError,
    invalidSlot,
  } = await resolveSlots(session, intent, message, {
    switched: decision.switched,
    flowCtx,
  });

  // Tool schema complete → ask for confirmation when required
  if (slotsComplete && toolRequiresConfirm(intent)) {
    return finishFlowResult({
      intent,
      answer: await buildToolResponse(
        intent,
        payload,
        [],
        flowCtx,
        optionCache,
      ),
      payload,
      missing: [],
      complete: false,
      decision,
      step: "confirm",
      awaitingConfirm: true,
      optionCache,
    });
  }

  let answer = await buildFlowResponse(
    intent,
    payload,
    missing,
    flowCtx,
    optionCache,
  );

  if (validationError && invalidSlot) {
    answer = await buildSlotRetryPrompt(
      intent,
      invalidSlot,
      validationError,
      flowCtx,
      optionCache,
    );
  } else if (validationError) {
    answer = `${validationError}\n\n${answer}`;
  }

  if (correctionAck) {
    answer = `${correctionAck} ${answer}`;
  }

  if (decision.greeting && !slotsComplete) {
    const greetBit = buildGreetingPrefix(decision.greeting, user);
    answer = `${greetBit} ${answer}`;
  }

  return finishFlowResult({
    intent,
    answer,
    payload,
    missing,
    complete: slotsComplete,
    decision,
    optionCache,
    validation: toFlowValidation(
      invalidSlot,
      validationError,
      missing[0],
    ),
  });
}

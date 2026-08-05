/**
 * In-flow control phrases — reads from config store.
 * Restart = same intent, cleared slots. Cancel = leave the flow.
 */
import type { ResolvedParameter } from "../types";
import { containsApproxKeyword } from "../text/fuzzy";
import { getPhrases } from "../config/configStore";

export type FlowControlAction = "restart" | "cancel" | "none";

function buildCancelPattern(): RegExp {
  const words = getPhrases().cancel.join("|");
  return new RegExp(`\\b(${words})\\b`, "i");
}

function buildRestartPattern(): RegExp {
  const words = getPhrases().restart.join("|");
  return new RegExp(`\\b(${words})\\b`, "i");
}

function getRestartPrefixPatterns(): RegExp[] {
  return getPhrases().restartPrefix;
}

export function isCancelFlowMessage(message: string): boolean {
  const t = message.trim();
  if (!t) return false;
  const CANCEL_RE = buildCancelPattern();
  const RESTART_RE = buildRestartPattern();
  const RESTART_PREFIX_RE = getRestartPrefixPatterns();
  if (RESTART_RE.test(t) || RESTART_PREFIX_RE.some((r) => r.test(t))) return false;
  return CANCEL_RE.test(t) || containsApproxKeyword(t, getPhrases().cancel);
}

export function isRestartFlowMessage(message: string): boolean {
  const t = message.trim();
  if (!t) return false;
  const RESTART_RE = buildRestartPattern();
  const RESTART_PREFIX_RE = getRestartPrefixPatterns();
  return (
    RESTART_RE.test(t) ||
    RESTART_PREFIX_RE.some((r) => r.test(t)) ||
    (containsApproxKeyword(t, ["start", "again", "over", "restart", "redo"]) &&
      containsApproxKeyword(t, ["start", "restart", "redo"]))
  );
}

export function looksLikeFlowControl(message: string): boolean {
  return (
    isRestartFlowMessage(message) ||
    isCancelFlowMessage(message) ||
    /\b(change|update|correct|fix|edit|wrong|should be|go back|previous|mistake)\b/i.test(
      message,
    )
  );
}

function isYesNoShortcut(message: string): boolean {
  const t = message.trim();
  return (
    /^(yes|no|y|n|ok|okay|true|false|1|0)$/i.test(t) ||
    containsApproxKeyword(t, ["yes", "no", "okay"])
  );
}

/**
 * Block slot fill for navigation/control phrases.
 * Yes/no are allowed when the current slot is boolean (e.g. addToFavorite).
 */
export function blocksSlotFill(
  message: string,
  param?: Pick<ResolvedParameter, "type"> | null,
): boolean {
  const t = message.trim();
  if (!t) return true;
  if (param?.type === "boolean" && isYesNoShortcut(t)) {
    return false;
  }
  return isFlowControlMessage(message);
}

/** Block slot fill for control / navigation phrases */
export function isFlowControlMessage(message: string): boolean {
  const t = message.trim();
  if (!t) return true;
  if (
    /^(yes|no|y|n|ok|okay)$/i.test(t) ||
    containsApproxKeyword(t, ["yes", "no", "okay"])
  )
    return true;
  if (isRestartFlowMessage(t) || isCancelFlowMessage(t)) return true;
  if (
    /^(menu|help|options|commands)$/i.test(t) ||
    containsApproxKeyword(t, ["menu", "help", "options", "commands"])
  )
    return true;
  if (/\b(show menu|what can you do)\b/i.test(t)) return true;
  if (
    /\b(i want|i need|help me|how do i|create a|start a|buy |donate|support a|manage my|manage a|recharge|top up|fund my|vend )\b/i.test(
      t,
    )
  ) {
    return true;
  }
  return false;
}

export function detectFlowControl(message: string): FlowControlAction {
  if (isRestartFlowMessage(message)) return "restart";
  if (isCancelFlowMessage(message)) return "cancel";
  return "none";
}

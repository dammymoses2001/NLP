/**
 * In-flow control phrases — regex only (0 tokens).
 * Restart = same intent, cleared slots. Cancel = leave the flow.
 */

export type FlowControlAction = "restart" | "cancel" | "none";

const CANCEL_RE =
  /\b(cancel|never mind|nevermind|stop|forget it|abort|quit|exit)\b/i;

const RESTART_RE =
  /\b(start again|start over|begin again|from scratch|redo|restart|start fresh|go back to the start|try again)\b/i;

const RESTART_PREFIX_RE =
  /^(can we|could we|let's|lets|i want to|please)\s+start\s+(again|over)/i;

export function isCancelFlowMessage(message: string): boolean {
  const t = message.trim();
  if (!t) return false;
  if (RESTART_RE.test(t) || RESTART_PREFIX_RE.test(t)) return false;
  return CANCEL_RE.test(t);
}

export function isRestartFlowMessage(message: string): boolean {
  const t = message.trim();
  if (!t) return false;
  return RESTART_RE.test(t) || RESTART_PREFIX_RE.test(t);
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

/** Block slot fill for control / navigation phrases */
export function isFlowControlMessage(message: string): boolean {
  const t = message.trim();
  if (!t) return true;
  if (/^(yes|no|y|n|ok|okay)$/i.test(t)) return true;
  if (isRestartFlowMessage(t) || isCancelFlowMessage(t)) return true;
  if (/^(menu|help|options|commands)$/i.test(t)) return true;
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

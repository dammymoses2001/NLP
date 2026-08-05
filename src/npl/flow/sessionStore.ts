/**
 * Session store — delegates to the configured SessionStore adapter.
 * Falls back to Redis for backward compatibility when no adapter is set.
 */

import crypto from "crypto";
import type { FlowState, SessionRecord } from "../types";
import { getConfig } from "../config/configStore";
import { createMemorySessionStore } from "../session/memoryStore";

const SESSION_TTL_SEC = Number(process.env.SESSION_TTL_SEC || 30 * 60);

function newSessionId(): string {
  return `sess_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
}

function emptySession(id: string, userNumber: string | null = null): SessionRecord {
  return {
    id,
    userNumber,
    activeIntent: null,
    payload: {},
    complete: false,
    awaitingConfirm: false,
    flow: null,
    optionCache: {},
    whatsappCache: {},
    updatedAt: Date.now(),
  };
}

function assertSessionUser(
  session: SessionRecord,
  userNumber: string | null,
): void {
  if (!userNumber || !session?.userNumber) return;
  if (session.userNumber !== userNumber) {
    const err = new Error(
      "This session belongs to a different user number.",
    ) as Error & { code: string };
    err.code = "SESSION_USER_MISMATCH";
    throw err;
  }
}

/**
 * Get the active session store — from config or an in-memory default.
 * Redis is opt-in: pass config.session = createRedisSessionStore() in configureNpl.
 */
let defaultStore: import("../config/configStore").SessionStore | null = null;
function getStore() {
  const store = getConfig().session;
  if (store) return store;
  if (!defaultStore) defaultStore = createMemorySessionStore();
  return defaultStore;
}

/** Normalize phone/user id from req.body.number */
export function normalizeUserNumber(
  number: unknown,
): string | null {
  if (number == null || number === "") return null;
  const raw = String(number).trim();
  if (!raw) return null;
  return raw.replace(/\s+/g, "");
}

export async function getSession(
  sessionId: string | null | undefined,
): Promise<SessionRecord | null> {
  if (!sessionId) return null;
  return getStore().get(sessionId);
}

export async function getSessionByUserNumber(
  userNumber: string,
): Promise<SessionRecord | null> {
  if (!userNumber) return null;
  return getStore().getByUserNumber(userNumber);
}

export async function createSession(
  id = newSessionId(),
  userNumber: string | null = null,
): Promise<SessionRecord> {
  const session = emptySession(id, userNumber);
  await getStore().set(session);
  return session;
}

export async function getOrCreateSession(
  sessionId: string,
  userNumber: string | null = null,
): Promise<SessionRecord> {
  if (sessionId) {
    const existing = await getStore().get(sessionId);
    if (existing) {
      assertSessionUser(existing, userNumber);
      if (userNumber && !existing.userNumber) {
        existing.userNumber = userNumber;
      }
      await getStore().set(existing);
      return existing;
    }
    return createSession(sessionId, userNumber);
  }
  return createSession(undefined, userNumber);
}

/**
 * Prefer explicit sessionId; else resume by user number; else open flow; else new session.
 */
export async function resolveSessionForMessage(
  sessionId: string | null | undefined,
  {
    resumeOpenFlow = false,
    userNumber = null,
    newChat = false,
  }: {
    resumeOpenFlow?: boolean;
    userNumber?: string | null;
    newChat?: boolean;
  } = {},
): Promise<SessionRecord> {
  const store = getStore();

  if (sessionId) {
    return getOrCreateSession(sessionId, userNumber);
  }

  if (userNumber && !newChat) {
    const byUser = await store.getByUserNumber(userNumber);
    if (byUser) {
      assertSessionUser(byUser, userNumber);
      await store.set(byUser);
      return byUser;
    }
  }

  if (resumeOpenFlow) {
    const open = await store.getOpenFlow(userNumber);
    if (open) {
      if (userNumber) assertSessionUser(open, userNumber);
      return open;
    }
  }

  return createSession(undefined, userNumber);
}

export async function updateSession(
  sessionId: string,
  patch: Partial<SessionRecord>,
): Promise<SessionRecord> {
  const session = await getOrCreateSession(sessionId);
  Object.assign(session, patch, { updatedAt: Date.now() });
  await getStore().set(session);
  return session;
}

export async function clearFlow(
  sessionId: string,
): Promise<SessionRecord | null> {
  const store = getStore();
  const session = await store.get(sessionId);
  if (!session) return null;
  session.activeIntent = null;
  session.payload = {};
  session.complete = false;
  session.awaitingConfirm = false;
  session.flow = null;
  session.optionCache = {};
  session.whatsappCache = {};
  await store.set(session);
  return session;
}

export async function getOpenFlowSession(
  userNumber: string | null = null,
): Promise<SessionRecord | null> {
  return getStore().getOpenFlow(userNumber);
}

export async function acquireFlowLock(
  sessionId: string,
): Promise<() => Promise<void>> {
  return getStore().acquireLock(sessionId);
}

export async function withFlowLock<T>(
  sessionId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const release = await acquireFlowLock(sessionId);
  try {
    return await fn();
  } finally {
    await release();
  }
}

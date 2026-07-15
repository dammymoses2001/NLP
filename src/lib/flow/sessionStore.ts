/**
 * Redis-backed conversation sessions + flow locks.
 * Keys:
 *   nplxel:session:{id}       → JSON session (includes userNumber when set)
 *   nplxel:user:{number}      → sessionId for that user (resume without sessionId)
 *   nplxel:open_flow:{number} → latest incomplete flow per user
 *   nplxel:open_flow          → global fallback when no user number
 *   nplxel:lock:{id}          → short-lived lock while a turn is processed
 */

import crypto from "crypto";
import type { FlowState, SessionRecord } from "../../types";
import { connectRedis } from "../redis";

const SESSION_PREFIX = "nplxel:session:";
const USER_PREFIX = "nplxel:user:";
const LOCK_PREFIX = "nplxel:lock:";
const OPEN_FLOW_KEY = "nplxel:open_flow";
const OPEN_FLOW_PREFIX = "nplxel:open_flow:";
export const SESSION_TTL_SEC = Number(process.env.SESSION_TTL_SEC || 30 * 60);
const LOCK_TTL_SEC = Number(process.env.FLOW_LOCK_TTL_SEC || 10);
const LOCK_WAIT_MS = Number(process.env.FLOW_LOCK_WAIT_MS || 2000);
const LOCK_RETRY_MS = 50;

const RELEASE_LOCK_SCRIPT = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  else
    return 0
  end
`;

function sessionKey(id: string): string {
  return `${SESSION_PREFIX}${id}`;
}

function lockKey(id: string): string {
  return `${LOCK_PREFIX}${id}`;
}

function userSessionKey(userNumber: string): string {
  return `${USER_PREFIX}${userNumber}`;
}

function openFlowKey(userNumber: string | null): string {
  return userNumber ? `${OPEN_FLOW_PREFIX}${userNumber}` : OPEN_FLOW_KEY;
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

function newSessionId(): string {
  return `sess_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
}

function emptySession(id: string): SessionRecord {
  return {
    id,
    userNumber: null,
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

export async function getSession(sessionId: string | null | undefined): Promise<SessionRecord | null> {
  if (!sessionId) return null;
  const redis = await connectRedis();
  const raw = await redis.get(sessionKey(sessionId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionRecord;
  } catch {
    return null;
  }
}

async function linkUserToSession(
  userNumber: string,
  sessionId: string,
): Promise<void> {
  if (!userNumber || !sessionId) return;
  const redis = await connectRedis();
  await redis.set(userSessionKey(userNumber), sessionId, "EX", SESSION_TTL_SEC);
}

export async function getSessionByUserNumber(
  userNumber: string,
): Promise<SessionRecord | null> {
  if (!userNumber) return null;
  const redis = await connectRedis();
  const id = await redis.get(userSessionKey(userNumber));
  if (!id) return null;
  return getSession(id);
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

async function markOpenFlow(session: SessionRecord | null): Promise<void> {
  const redis = await connectRedis();
  const incomplete =
    session &&
    session.activeIntent &&
    (!session.complete || session.awaitingConfirm);

  const key = openFlowKey(session?.userNumber ?? null);

  if (incomplete) {
    await redis.set(key, session!.id, "EX", SESSION_TTL_SEC);
  } else {
    const current = await redis.get(key);
    if (current === session?.id) {
      await redis.del(key);
    }
  }
}

export async function getOpenFlowSession(
  userNumber: string | null = null,
): Promise<SessionRecord | null> {
  const redis = await connectRedis();
  const id = await redis.get(openFlowKey(userNumber));
  if (!id) return null;
  const session = await getSession(id);
  const open =
    session &&
    session.activeIntent &&
    (!session.complete ||
      session.awaitingConfirm ||
      session.flow?.step === "confirm" ||
      session.flow?.step === "edit_pick");
  if (!open) {
    await redis.del(openFlowKey(userNumber));
    return null;
  }
  return session;
}

async function saveSession(session: SessionRecord): Promise<SessionRecord> {
  const redis = await connectRedis();
  session.updatedAt = Date.now();
  await redis.set(
    sessionKey(session.id),
    JSON.stringify(session),
    "EX",
    SESSION_TTL_SEC,
  );
  if (session.userNumber) {
    await linkUserToSession(session.userNumber, session.id);
  }
  await markOpenFlow(session);
  return session;
}

async function createSession(
  id = newSessionId(),
  userNumber: string | null = null,
): Promise<SessionRecord> {
  const session = emptySession(id);
  if (userNumber) session.userNumber = userNumber;
  return saveSession(session);
}

export async function getOrCreateSession(
  sessionId: string,
  userNumber: string | null = null,
): Promise<SessionRecord> {
  if (sessionId) {
    const existing = await getSession(sessionId);
    if (existing) {
      assertSessionUser(existing, userNumber);
      if (userNumber && !existing.userNumber) {
        existing.userNumber = userNumber;
      }
      await saveSession(existing);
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
  if (sessionId) {
    return getOrCreateSession(sessionId, userNumber);
  }

  if (userNumber && !newChat) {
    const byUser = await getSessionByUserNumber(userNumber);
    if (byUser) {
      assertSessionUser(byUser, userNumber);
      await saveSession(byUser);
      return byUser;
    }
  }

  if (resumeOpenFlow) {
    const open = await getOpenFlowSession(userNumber);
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
  return saveSession(session);
}

export async function clearFlow(
  sessionId: string,
): Promise<SessionRecord | null> {
  const session = await getSession(sessionId);
  if (!session) return null;
  session.activeIntent = null;
  session.payload = {};
  session.complete = false;
  session.awaitingConfirm = false;
  session.flow = null;
  session.optionCache = {};
  session.whatsappCache = {};
  return saveSession(session);
}

export async function acquireFlowLock(
  sessionId: string,
): Promise<() => Promise<void>> {
  const redis = await connectRedis();
  const key = lockKey(sessionId);
  const token = crypto.randomBytes(16).toString("hex");
  const deadline = Date.now() + LOCK_WAIT_MS;

  while (Date.now() < deadline) {
    const ok = await redis.set(key, token, "EX", LOCK_TTL_SEC, "NX");
    if (ok) {
      return async function releaseFlowLock() {
        await redis.eval(RELEASE_LOCK_SCRIPT, 1, key, token);
      };
    }
    await new Promise((r) => setTimeout(r, LOCK_RETRY_MS));
  }

  const err = new Error(
    "This conversation flow is locked. Retry in a moment.",
  ) as Error & { code: string };
  err.code = "FLOW_LOCKED";
  throw err;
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

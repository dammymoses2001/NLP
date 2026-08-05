/**
 * In-memory session store — zero config, great for dev / testing.
 */

import crypto from "crypto";
import type { SessionRecord } from "../types";
import type { SessionStore } from "../config/configStore";

export function createMemorySessionStore(): SessionStore {
  const sessions = new Map<string, SessionRecord>();
  const userIndex = new Map<string, string>();
  const openFlows = new Map<string, string>();
  const locks = new Map<string, { token: string; timer: ReturnType<typeof setTimeout> }>();

  const SESSION_TTL_MS = 30 * 60 * 1000;
  const LOCK_TTL_MS = 10_000;
  const LOCK_WAIT_MS = 2_000;
  const LOCK_RETRY_MS = 50;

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

  return {
    async get(sessionId: string): Promise<SessionRecord | null> {
      return sessions.get(sessionId) ?? null;
    },

    async set(session: SessionRecord): Promise<void> {
      session.updatedAt = Date.now();
      sessions.set(session.id, { ...session });
      if (session.userNumber) {
        userIndex.set(session.userNumber, session.id);
      }
    },

    async delete(sessionId: string): Promise<void> {
      const session = sessions.get(sessionId);
      if (session?.userNumber) {
        const current = userIndex.get(session.userNumber);
        if (current === sessionId) userIndex.delete(session.userNumber);
      }
      sessions.delete(sessionId);
    },

    async getByUserNumber(userNumber: string): Promise<SessionRecord | null> {
      const id = userIndex.get(userNumber);
      if (!id) return null;
      return sessions.get(id) ?? null;
    },

    async linkUser(userNumber: string, sessionId: string): Promise<void> {
      userIndex.set(userNumber, sessionId);
    },

    async getOpenFlow(userNumber: string | null): Promise<SessionRecord | null> {
      const key = userNumber ?? "__global__";
      const id = openFlows.get(key);
      if (!id) return null;
      const session = sessions.get(id);
      if (
        session &&
        session.activeIntent &&
        (!session.complete ||
          session.awaitingConfirm ||
          session.flow?.step === "confirm" ||
          session.flow?.step === "edit_pick")
      ) {
        return session;
      }
      openFlows.delete(key);
      return null;
    },

    async setOpenFlow(userNumber: string | null, sessionId: string): Promise<void> {
      const key = userNumber ?? "__global__";
      openFlows.set(key, sessionId);
    },

    async clearOpenFlow(userNumber: string | null, sessionId: string): Promise<void> {
      const key = userNumber ?? "__global__";
      if (openFlows.get(key) === sessionId) {
        openFlows.delete(key);
      }
    },

    async acquireLock(sessionId: string): Promise<() => Promise<void>> {
      const deadline = Date.now() + LOCK_WAIT_MS;
      const token = crypto.randomBytes(16).toString("hex");

      while (Date.now() < deadline) {
        const existing = locks.get(sessionId);
        if (!existing) {
          const timer = setTimeout(() => locks.delete(sessionId), LOCK_TTL_MS);
          locks.set(sessionId, { token, timer });
          return async () => {
            const current = locks.get(sessionId);
            if (current?.token === token) {
              clearTimeout(current.timer);
              locks.delete(sessionId);
            }
          };
        }
        await new Promise((r) => setTimeout(r, LOCK_RETRY_MS));
      }

      const err = new Error(
        "This conversation flow is locked. Retry in a moment.",
      ) as Error & { code: string };
      err.code = "FLOW_LOCKED";
      throw err;
    },
  };
}

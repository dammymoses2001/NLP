/**
 * Redis-backed session store — production-ready, same behavior as the original.
 */

import crypto from "crypto";
import type { SessionRecord } from "../types";
import type { SessionStore } from "../config/configStore";

const SESSION_PREFIX = "nplxel:session:";
const USER_PREFIX = "nplxel:user:";
const LOCK_PREFIX = "nplxel:lock:";
const OPEN_FLOW_KEY = "nplxel:open_flow";
const OPEN_FLOW_PREFIX = "nplxel:open_flow:";

const RELEASE_LOCK_SCRIPT = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  else
    return 0
  end
`;

export interface RedisSessionStoreOptions {
  redisUrl?: string;
  sessionTtlSec?: number;
  lockTtlSec?: number;
  lockWaitMs?: number;
}

export function createRedisSessionStore(
  options: RedisSessionStoreOptions = {},
): SessionStore {
  const {
    redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379",
    sessionTtlSec = Number(process.env.SESSION_TTL_SEC || 30 * 60),
    lockTtlSec = Number(process.env.FLOW_LOCK_TTL_SEC || 10),
    lockWaitMs = Number(process.env.FLOW_LOCK_WAIT_MS || 2000),
  } = options;

  const LOCK_RETRY_MS = 50;
  let redisClient: any = null;

  async function getRedis() {
    if (redisClient) return redisClient;
    const Redis = (await import("ioredis")).default;
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      connectTimeout: 1500,
      retryStrategy: (times) => (times > 2 ? null : times * 100),
    });
    redisClient.on("error", (err: unknown) => {
      console.error("[redis]", err instanceof Error ? err.message : String(err));
    });
    if (redisClient.status === "wait" || redisClient.status === "end") {
      await redisClient.connect();
    }
    return redisClient;
  }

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

  return {
    async get(sessionId: string): Promise<SessionRecord | null> {
      if (!sessionId) return null;
      const redis = await getRedis();
      const raw = await redis.get(sessionKey(sessionId));
      if (!raw) return null;
      try {
        return JSON.parse(raw) as SessionRecord;
      } catch {
        return null;
      }
    },

    async set(session: SessionRecord): Promise<void> {
      const redis = await getRedis();
      session.updatedAt = Date.now();
      await redis.set(
        sessionKey(session.id),
        JSON.stringify(session),
        "EX",
        sessionTtlSec,
      );
      if (session.userNumber) {
        await redis.set(
          userSessionKey(session.userNumber),
          session.id,
          "EX",
          sessionTtlSec,
        );
      }
      // Mark open flow
      const incomplete =
        session.activeIntent &&
        (!session.complete || session.awaitingConfirm);
      const ofKey = openFlowKey(session.userNumber ?? null);
      if (incomplete) {
        await redis.set(ofKey, session.id, "EX", sessionTtlSec);
      } else {
        const current = await redis.get(ofKey);
        if (current === session.id) {
          await redis.del(ofKey);
        }
      }
    },

    async delete(sessionId: string): Promise<void> {
      const redis = await getRedis();
      const session = await this.get(sessionId);
      if (session?.userNumber) {
        const current = await redis.get(userSessionKey(session.userNumber));
        if (current === sessionId) {
          await redis.del(userSessionKey(session.userNumber));
        }
      }
      await redis.del(sessionKey(sessionId));
    },

    async getByUserNumber(userNumber: string): Promise<SessionRecord | null> {
      if (!userNumber) return null;
      const redis = await getRedis();
      const id = await redis.get(userSessionKey(userNumber));
      if (!id) return null;
      return this.get(id);
    },

    async linkUser(userNumber: string, sessionId: string): Promise<void> {
      const redis = await getRedis();
      await redis.set(userSessionKey(userNumber), sessionId, "EX", sessionTtlSec);
    },

    async getOpenFlow(userNumber: string | null): Promise<SessionRecord | null> {
      const redis = await getRedis();
      const id = await redis.get(openFlowKey(userNumber));
      if (!id) return null;
      const session = await this.get(id);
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
    },

    async setOpenFlow(userNumber: string | null, sessionId: string): Promise<void> {
      const redis = await getRedis();
      await redis.set(openFlowKey(userNumber), sessionId, "EX", sessionTtlSec);
    },

    async clearOpenFlow(userNumber: string | null, sessionId: string): Promise<void> {
      const redis = await getRedis();
      const current = await redis.get(openFlowKey(userNumber));
      if (current === sessionId) {
        await redis.del(openFlowKey(userNumber));
      }
    },

    async acquireLock(sessionId: string): Promise<() => Promise<void>> {
      const redis = await getRedis();
      const key = lockKey(sessionId);
      const token = crypto.randomBytes(16).toString("hex");
      const deadline = Date.now() + lockWaitMs;

      while (Date.now() < deadline) {
        const ok = await redis.set(key, token, "EX", lockTtlSec, "NX");
        if (ok) {
          return async function releaseLock() {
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
    },
  };
}

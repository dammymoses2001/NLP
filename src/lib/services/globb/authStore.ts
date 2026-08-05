import type { GlobbAuthSession, GlobbUser } from "./types";
import { connectRedis } from "../../redis";

const AUTH_KEY = "nplxel:globb:auth";
const AUTH_TTL_SEC = 60 * 60 * 4;

function sanitizeUser(user: GlobbUser & { password?: string; securityPin?: string }): GlobbUser {
  const { password: _p, securityPin: _s, ...safe } = user;
  return safe;
}

export async function getAuthSession(): Promise<GlobbAuthSession | null> {
  const redis = await connectRedis();
  const raw = await redis.get(AUTH_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as GlobbAuthSession;
  } catch {
    return null;
  }
}

export async function saveAuthSession(
  session: Omit<GlobbAuthSession, "savedAt"> & { user: GlobbUser & { password?: string; securityPin?: string } },
): Promise<GlobbAuthSession> {
  const redis = await connectRedis();
  const stored: GlobbAuthSession = {
    accessToken: session.accessToken,
    sessionToken: session.sessionToken,
    user: sanitizeUser(session.user),
    savedAt: Date.now(),
  };

  await redis.set(AUTH_KEY, JSON.stringify(stored), "EX", AUTH_TTL_SEC);
  return stored;
}

export async function clearAuthSession(): Promise<void> {
  const redis = await connectRedis();
  await redis.del(AUTH_KEY);
}

export async function getAccessToken(): Promise<string | null> {
  const session = await getAuthSession();
  return session?.accessToken ?? null;
}

import type { GlobbAuthSession, GlobbLoginResponse } from "./types";
import { clearAuthSession, getAuthSession, saveAuthSession } from "./authStore";
import { globbAuthClient } from "./client";

const HARDCODED_LOGIN = {
  phoneNumber: process.env.GLOBB_PHONE || "08134097345",
  password: process.env.GLOBB_PASSWORD || "Password@1",
  strategy: "local" as const,
};

export async function login(): Promise<GlobbAuthSession> {
  const { data } = await globbAuthClient.post<GlobbLoginResponse>(
    "/authentication",
    HARDCODED_LOGIN,
  );

  if (!data?.accessToken || !data?.user) {
    throw new Error("Globb login response missing accessToken or user");
  }

  return saveAuthSession({
    accessToken: data.accessToken,
    sessionToken: data.sessionToken,
    user: data.user,
  });
}

export async function ensureGlobbAuth(): Promise<GlobbAuthSession> {
  const existing = await getAuthSession();
  if (existing?.accessToken) {
    return existing;
  }

  return login();
}

export async function refreshGlobbAuth(): Promise<GlobbAuthSession> {
  await clearAuthSession();
  return login();
}

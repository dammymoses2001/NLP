import type { GlobbAuthSession, GlobbLoginResponse } from "./types";
import { clearAuthSession, getAuthSession, saveAuthSession } from "./authStore";
import { globbAuthClient } from "./client";

const HARDCODED_LOGIN = {
  phoneNumber: process.env.GLOBB_PHONE || "",
  password: process.env.GLOBB_PASSWORD || "",
  strategy: "local" as const,
};

export async function login(): Promise<GlobbAuthSession> {
  if (!HARDCODED_LOGIN.phoneNumber || !HARDCODED_LOGIN.password) {
    throw new Error(
      "Globb credentials missing — set GLOBB_PHONE and GLOBB_PASSWORD in .env",
    );
  }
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

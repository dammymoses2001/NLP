/**
 * In-memory intent sessions — pass intent key + payload; fields are stored as-is.
 */

const SKIP_KEYS = new Set(["missing", "complete"]);

const store = new Map<string, Set<Record<string, unknown>>>();

/** Save payload under an intent key (e.g. "recharge"). Optional keys whitelist. */
export function saveIntentSession(
  intent: string,
  payload: Record<string, unknown>,
  keys?: string[],
): void {
  const data = keys
    ? Object.fromEntries(
        keys
          .filter((k) => payload[k] != null && payload[k] !== "")
          .map((k) => [k, payload[k]]),
      )
    : Object.fromEntries(
        Object.entries(payload).filter(
          ([k, v]) => !SKIP_KEYS.has(k) && v != null && v !== "",
        ),
      );

  if (!Object.keys(data).length) return;

  if (!store.has(intent)) store.set(intent, new Set());
  store.get(intent)!.add(data);
}

export function getIntentSessions(intent: string): Record<string, unknown>[] {
  return [...(store.get(intent) || [])];
}

export function getIntentSessionsByField(
  intent: string,
  field: string,
  value: unknown,
): Record<string, unknown>[] {
  return getIntentSessions(intent).filter((s) => s[field] === value);
}

/** @deprecated use saveIntentSession("recharge", payload) */
export const addDataAirtimeSession = (session: Record<string, unknown>) =>
  saveIntentSession("recharge", session);

export const getDataAirtimeSessionsByPhoneNumber = (phoneNumber: string) =>
  getIntentSessionsByField("recharge", "phone", phoneNumber).concat(
    getIntentSessionsByField("recharge", "phoneNumber", phoneNumber),
  );

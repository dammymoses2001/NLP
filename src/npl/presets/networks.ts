/**
 * Canonical Nigerian mobile network names — single source of truth.
 */

export const CANONICAL_NETWORKS = ["MTN", "GLO", "Airtel", "9mobile"] as const;
export type CanonicalNetwork = (typeof CANONICAL_NETWORKS)[number];

/** Lowercase alias → display / canonical name */
export const NETWORK_ALIASES: Record<string, CanonicalNetwork> = {
  mtn: "MTN",
  glo: "GLO",
  globacom: "GLO",
  airtel: "Airtel",
  "9mobile": "9mobile",
  etisalat: "9mobile",
};

const KNOWN_LABELS: Record<string, CanonicalNetwork> = {
  AIRTEL: "Airtel",
  "9MOBILE": "9mobile",
  GLO: "GLO",
  MTN: "MTN",
};

export function normalizeProviderName(productName: string): string {
  const known = KNOWN_LABELS[productName.toUpperCase()];
  return known ?? productName;
}

export function getNetwork(text: string | null | undefined): string | null {
  if (!text || typeof text !== "string") return null;

  const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const word of words) {
    if (NETWORK_ALIASES[word]) return NETWORK_ALIASES[word];
  }
  return null;
}

export function isCanonicalNetwork(value: unknown): value is CanonicalNetwork {
  return CANONICAL_NETWORKS.includes(String(value) as CanonicalNetwork);
}

export const NETWORKS: Record<string, string> = {
  mtn: "MTN",
  glo: "GLO",
  globacom: "GLO",
  airtel: "Airtel",
  "9mobile": "9mobile",
  etisalat: "9mobile",
};

export function getNetwork(text: string | null | undefined): string | null {
  if (!text || typeof text !== "string") return null;

  const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const word of words) {
    if (NETWORKS[word]) return NETWORKS[word];
  }
  return null;
}

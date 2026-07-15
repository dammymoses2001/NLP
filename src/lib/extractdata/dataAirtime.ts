import { getNetwork } from "../train/network";
import { addDataAirtimeSession } from "../saveData/dataAirtimeSession";
import { extractPhoneDigits, extractAmountDigits } from "../validation";

/**
 * Extract recharge entities: amount, network, phone.
 */
export function extractRechargeEntities(message: string | null | undefined) {
  if (!message || typeof message !== "string") {
    return {
      amount: null,
      network: null,
      phone: null,
      missing: ["amount", "network", "phone"],
      complete: false,
    };
  }

  const phone = extractPhoneDigits(message);
  const network = getNetwork(message);
  const amount = extractAmountDigits(message);

  const missing: string[] = [];
  if (amount == null) missing.push("amount");
  if (!network) missing.push("network");
  if (!phone) missing.push("phone");

  return {
    amount,
    network,
    phone,
    missing,
    complete: missing.length === 0,
  };
}

/**
 * Build a smart reply from extracted recharge entities.
 */
export function buildRechargeResponse(entities: {
  amount: number | null;
  network: string | null;
  phone: string | null;
  missing: string[];
  complete: boolean;
}) {
  const { amount, network, phone, missing, complete } = entities;

  if (complete) {
    return `Got it — I'll recharge ₦${amount} ${network} airtime for ${phone}. Should I go ahead?`;
  }

  const parts: string[] = [];
  if (amount != null) parts.push(`amount ₦${amount}`);
  if (network) parts.push(`network ${network}`);
  if (phone) parts.push(`number ${phone}`);

  const have = parts.length ? `I have ${parts.join(", ")}. ` : "";

  const prompts: Record<string, string> = {
    amount: "How much airtime do you want?",
    network: "Which network (MTN, Glo, Airtel, or 9mobile)?",
    phone: "Which phone number should I recharge?",
  };

  const next = (missing || []).find((key) => {
    if (key === "amount") return amount == null;
    if (key === "network") return !network;
    if (key === "phone") return !phone;
    return true;
  });

  if (!next || !prompts[next]) {
    return `${have}What else do you need for this recharge?`;
  }

  return `${have}${prompts[next]}`;
}

/**
 * Extract entities, optionally save a complete session, and return a smart response.
 */
export function extractAirtimeData(message: string) {
  const entities = extractRechargeEntities(message);

  if (entities.complete) {
    addDataAirtimeSession({
      phone: entities.phone ?? undefined,
      amount: entities.amount ?? undefined,
      network: entities.network ?? undefined,
    });
  }

  return {
    entities: {
      amount: entities.amount,
      network: entities.network,
      phone: entities.phone,
    },
    missing: entities.missing,
    complete: entities.complete,
    response: buildRechargeResponse(entities),
  };
}

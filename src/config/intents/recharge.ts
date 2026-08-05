import type {
  CompletionResult,
  IntentConfig,
  ParamOptionsCtx,
  ToolExecuteCtx,
} from "../../npl/types";
import { fetchWhatsAppItemsFromApi } from "../../npl/config/httpAdapter";
import { renderTemplate } from "../../npl/config/template";
import { saveIntentSession } from "../../lib/saveData/dataAirtimeSession";
import { fetchNetworks, globbApi } from "../../lib/services/globb";

/** Demo: load saved numbers from API — replace with your real endpoint */
async function fetchSavedPhones(_ctx: ParamOptionsCtx) {
  return fetchWhatsAppItemsFromApi({
    path: "/users",
    limit: 5,
    map: { id: "phone", title: "name", description: "email" },
  });
}

/**
 * Final API call — edit path + body mapping here when Globb contract changes.
 * Uses authenticated globbApi (Bearer token from Redis).
 */
const RECHARGE_API = {
  method: "POST" as const,
  path: process.env.GLOBB_RECHARGE_PATH || "/airtime/buy-airtime",
};

/** Shown in `returnMessage` on success — API `message` overrides when present */
const RETURN_MESSAGE =
  "Success — ₦{{amount}} {{network}} airtime sent to {{phone}}.";

function resolveReturnMessage(
  apiData: unknown,
  payload: Record<string, unknown>,
  fallback: string,
): string {
  if (apiData && typeof apiData === "object" && apiData !== null) {
    const msg = (apiData as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  return renderTemplate(fallback, payload);
}

async function executeRecharge(ctx: ToolExecuteCtx): Promise<CompletionResult> {
  saveIntentSession(ctx.intent, ctx.payload);

  const { amount, network, phone, userPin, addToFavorite } = ctx.payload;


  const payload = {
    addToFavorite: addToFavorite,
    amount: Number(amount),
    phoneNumber: String(phone),
    couponCode: "",
    dataCode: "",
    dayOfWeek: null,
    dayOfMonth: null,
    frequency: null,
    name: "",
    paymentMethod: "wallet",
    paymentReference: null,
    productId: Number(network),
    saveBeneficiary: false,
    scheduleBill: false,
    userPin: String(userPin),
    platform: "mobile",
    productDetails: {},
  };

  console.log(payload);

  try {
    const { data } = await globbApi.request({
      method: RECHARGE_API.method,
      url: RECHARGE_API.path,
      data: payload,
    });

    return {
      ok: true,
      action: "recharge",
      source: "globb",
      returnMessage: resolveReturnMessage(data, ctx.payload, RETURN_MESSAGE),
      api: {
        method: RECHARGE_API.method,
        endpoint: RECHARGE_API.path,
        data,
      },
      data: {
        amount,
        network,
        phone,
        ...(typeof data === "object" && data != null
          ? (data as Record<string, unknown>)
          : {}),
      },
    };
  } catch (err: unknown) {
    const axiosData =
      err &&
      typeof err === "object" &&
      "response" in err &&
      (err as { response?: { data?: unknown } }).response?.data;

    const message =
      typeof axiosData === "string"
        ? axiosData
        : axiosData && typeof axiosData === "object" && "message" in axiosData
          ? String((axiosData as { message: unknown }).message)
          : err instanceof Error
            ? err.message
            : "Recharge failed";

    return {
      ok: false,
      action: "recharge",
      source: "globb",
      error: message,
      returnMessage: message,
      api: {
        method: RECHARGE_API.method,
        endpoint: RECHARGE_API.path,
        data: axiosData ?? null,
      },
    };
  }
}

export default {
  name: "recharge",
  description: "Buy airtime / top up a phone wallet",
  confirm: true,

  utterances: [
    "recharge",
    "I want to recharge",
    "recharge my account",
    "recharge my wallet",
    "top up my wallet",
    "top up my account",
    "add money to my wallet",
    "fund my wallet",
    "fund my account",
    "I need to fund my account",
    "how do I recharge",
    "help me recharge",
    "buy airtime",
    "buy data",
    "vend airtime",
    "I want to buy airtime",
    "recharge airtime for me",
    "top up airtime",
    "load my balance",
    "add credit to my account",
  ],

  openerReplies: [
    "Sure — I can help you recharge. How much would you like to add, and which wallet or number should I fund?",
    "Let's top up your account. Share the amount and the phone number or wallet to recharge.",
    "Got it. Tell me the amount and destination, and I'll guide you through the recharge.",
  ],

  parameters: {
    amount: {
      type: "number",
      min: 1,
      max: 9999,
      ask: "How much airtime do you want?",
      whatsapp: {
        buttonText: "Pick amount",
        sectionTitle: "Quick amounts",
        items: ["500", "1000", "2000"],
      },
    },
    network: {
      preset: "network",
      ask: "Which network should I recharge?",
      extract: () => null,
      fetchOptions: fetchNetworks,
      whatsapp: {
        buttonText: "Pick network",
        sectionTitle: "Available networks",
        fetchItems: fetchNetworks,
      },
    },
    phone: {
      type: "string",
      format: "phone",
      ask: "Which phone number should I recharge?",
      whatsapp: {
        buttonText: "Pick number",
        sectionTitle: "Saved numbers",
        fetchItems: fetchSavedPhones,
      },
    },
    userPin: {
      type: "string",
      length: 4,
      digits: true,
      ask: "Enter your 4-digit PIN",
    },
    addToFavorite: {
      type: "boolean",
      ask: "Do you want to add this number to your favorites?",
      whatsapp: {
        buttonText: "Add to favorites",
        sectionTitle: "Add to favorites",
        items: [
          { id: "true", title: "Yes" },
          { id: "false", title: "No" },
        ],
      },
    },
  },

  whatsapp: {
    confirm: {
      items: [
        { id: "yes", title: "Pay now" },
        { id: "edit", title: "Edit" },
        { id: "no", title: "Cancel" },
      ],
    },
  },

  confirmPrompt:
    "Got it — I'll recharge ₦{{amount}} {{network}} airtime for {{phone}}. Should I go ahead?",
  donePrompt:
    "Done — recharging ₦{{amount}} {{network}} airtime for {{phone}}.",
  returnMessage: RETURN_MESSAGE,

  execute: executeRecharge,
} satisfies IntentConfig;

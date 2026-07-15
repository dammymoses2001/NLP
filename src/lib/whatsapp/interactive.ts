/**
 * WhatsApp interactive message metadata for webhooks.
 * ≤3 options → buttons; >3 → list (WhatsApp Cloud API shape).
 *
 * Custom lists: set `whatsapp` on each parameter or on the intent in
 * src/config/intents/*.ts — static `items` or `fetchItems` from your API.
 */

import type {
  FlowState,
  ParamOption,
  ParamOptionsCtx,
  ResolvedWhatsAppItemsConfig,
  WhatsAppInteractive,
  WhatsAppInteractiveItem,
} from "../../types";
import { getTool, listTools, sanitizePayload } from "../flow/tools";
import { resolveParamOptions } from "../flow/paramOptions";
import { listEditableFields } from "../flow/editPayload";
import { resolveWhatsAppItems } from "./resolveItems";

const BUTTON_MAX = 3;
const LIST_ROW_MAX = 10;
const TITLE_MAX = 24;
const DESC_MAX = 72;

function clip(text: string, max: number): string {
  const t = String(text).trim();
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

export function normalizeWhatsAppItems(
  raw: Array<WhatsAppInteractiveItem | string>,
): WhatsAppInteractiveItem[] {
  return raw.map((item) => {
    if (typeof item === "string") {
      return { id: item, title: clip(item, TITLE_MAX) };
    }
    return {
      id: item.id,
      title: clip(item.title, TITLE_MAX),
      description: item.description
        ? clip(item.description, DESC_MAX)
        : undefined,
    };
  });
}

function optionToItem(opt: ParamOption): WhatsAppInteractiveItem {
  return {
    id: opt.value,
    title: clip(opt.label, TITLE_MAX),
    description: opt.label !== opt.value ? clip(opt.value, DESC_MAX) : undefined,
  };
}

function fieldToItem(field: {
  key: string;
  label: string;
}): WhatsAppInteractiveItem {
  return {
    id: field.key,
    title: clip(field.label, TITLE_MAX),
    description: clip(`Change ${field.key}`, DESC_MAX),
  };
}

export function buildWhatsAppInteractive(
  body: string,
  items: WhatsAppInteractiveItem[],
  meta: Omit<WhatsAppInteractive, "type" | "body" | "items"> = {},
): WhatsAppInteractive | null {
  if (!items.length) return null;

  const trimmed = items.slice(0, LIST_ROW_MAX);

  if (trimmed.length <= BUTTON_MAX) {
    return {
      type: "button",
      body,
      items: trimmed,
      ...meta,
    };
  }

  return {
    type: "list",
    body,
    buttonText: meta.buttonText || "Choose",
    sectionTitle: meta.sectionTitle || "Options",
    items: trimmed,
    ...meta,
  };
}

async function fromItemsConfig(
  body: string,
  config: ResolvedWhatsAppItemsConfig | undefined,
  ctx: ParamOptionsCtx,
  cache: Record<string, WhatsAppInteractiveItem[]>,
  cacheKey: string,
  meta: Omit<WhatsAppInteractive, "type" | "body" | "items">,
): Promise<WhatsAppInteractive | null> {
  const items = await resolveWhatsAppItems(config, ctx, cache, cacheKey);
  if (!items.length) return null;

  const interactiveBody = config?.body?.trim() || body;

  if (config?.type === "button" || config?.type === "list") {
    return {
      type: config.type,
      body: interactiveBody,
      items: items.slice(0, LIST_ROW_MAX),
      buttonText: config.buttonText,
      sectionTitle: config.sectionTitle,
      ...meta,
    };
  }

  return buildWhatsAppInteractive(interactiveBody, items, {
    buttonText: config?.buttonText,
    sectionTitle: config?.sectionTitle,
    ...meta,
  });
}

const DEFAULT_CONFIRM_ITEMS: WhatsAppInteractiveItem[] = [
  { id: "yes", title: "Yes, confirm" },
  { id: "edit", title: "Edit details" },
  { id: "no", title: "Cancel" },
];

export async function resolveWhatsAppInteractive({
  intent,
  flow,
  payload,
  optionCache = {},
  whatsappCache = {},
  sessionId,
  userNumber,
  response,
}: {
  intent: string;
  flow: FlowState | null;
  payload: Record<string, unknown> | null;
  optionCache?: Record<string, ParamOption[]>;
  whatsappCache?: Record<string, WhatsAppInteractiveItem[]>;
  sessionId?: string;
  userNumber?: string | null;
  response: string | null;
}): Promise<WhatsAppInteractive | null> {
  const body = (response || "").trim();
  if (!body) return null;

  if (flow?.menu || intent === "menu") {
    const items = listTools().map((tool) => ({
      id: tool.name,
      title: clip(tool.name.replace(/_/g, " "), TITLE_MAX),
      description: clip(tool.description, DESC_MAX),
    }));
    return buildWhatsAppInteractive(body, items, {
      action: "menu",
      intent: "menu",
    });
  }

  const activeIntent = flow?.activeIntent || intent;
  const tool = getTool(activeIntent);
  const cleanPayload = sanitizePayload(
    payload || {},
    FLOW_ACTIVE_INTENT(activeIntent) ? activeIntent : intent,
  );
  const ctx: ParamOptionsCtx = {
    sessionId,
    userNumber,
    intent: activeIntent,
    payload: cleanPayload,
  };

  if (
    flow?.step === "edit_pick" ||
    (flow?.awaitingConfirm && flow?.step === "edit_pick")
  ) {
    const custom = await fromItemsConfig(
      body,
      tool?.whatsapp?.edit,
      ctx,
      whatsappCache,
      `${activeIntent}:edit`,
      {
        action: "edit_pick",
        intent: activeIntent,
        step: "edit_pick",
      },
    );
    if (custom) return custom;

    const fields = listEditableFields(activeIntent, cleanPayload, optionCache);
    const items = fields.map(fieldToItem);
    return buildWhatsAppInteractive(body, items, {
      action: "edit_pick",
      intent: activeIntent,
      step: "edit_pick",
    });
  }

  if (flow?.awaitingConfirm || flow?.step === "confirm") {
    const custom = await fromItemsConfig(
      body,
      tool?.whatsapp?.confirm,
      ctx,
      whatsappCache,
      `${activeIntent}:confirm`,
      {
        action: "confirm",
        intent: activeIntent,
        step: "confirm",
      },
    );
    if (custom) return custom;

    return buildWhatsAppInteractive(body, DEFAULT_CONFIRM_ITEMS, {
      action: "confirm",
      intent: activeIntent,
      step: "confirm",
    });
  }

  const missing = flow?.missing || [];
  const slot = missing[0];
  if (!slot || !tool) return null;

  const param = tool.parameters[slot];
  if (!param) return null;

  const custom = await fromItemsConfig(
    body,
    param.whatsapp,
    { ...ctx, intent: activeIntent },
    whatsappCache,
    `${activeIntent}:${slot}`,
    {
      action: "options",
      intent: activeIntent,
      slot,
      step: slot,
    },
  );
  if (custom) return custom;

  const options = await resolveParamOptions(
    param,
    { ...ctx, intent: activeIntent, payload: cleanPayload },
    optionCache,
    slot,
  );

  if (!options.length) return null;

  const items = options.map(optionToItem);
  return buildWhatsAppInteractive(body, items, {
    action: "options",
    intent: activeIntent,
    slot,
    step: slot,
  });
}

function FLOW_ACTIVE_INTENT(name: string | null | undefined): boolean {
  return Boolean(name && getTool(name));
}

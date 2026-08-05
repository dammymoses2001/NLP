/**
 * Resolve static or API-driven WhatsApp list items.
 */

import type {
  ParamOption,
  ParamOptionsCtx,
  ResolvedWhatsAppItemsConfig,
  WhatsAppInteractiveItem,
} from "../../types";
import { normalizeWhatsAppItems } from "./interactive";

function optionToWhatsAppItem(opt: ParamOption): WhatsAppInteractiveItem {
  return {
    id: opt.value,
    title: opt.label,
    description: opt.slug ?? undefined,
  };
}

function normalizeRawItems(
  raw: Array<WhatsAppInteractiveItem | string | ParamOption>,
): WhatsAppInteractiveItem[] {
  const mapped = raw.map((item) => {
    if (typeof item === "string") return item;
    if (
      typeof item === "object" &&
      item != null &&
      "value" in item &&
      "label" in item
    ) {
      return optionToWhatsAppItem(item as ParamOption);
    }
    return item as WhatsAppInteractiveItem;
  });
  return normalizeWhatsAppItems(mapped);
}

export async function resolveWhatsAppItems(
  config: ResolvedWhatsAppItemsConfig | undefined,
  ctx: ParamOptionsCtx,
  cache: Record<string, WhatsAppInteractiveItem[]> = {},
  cacheKey = "",
): Promise<WhatsAppInteractiveItem[]> {
  if (!config) return [];

  if (cacheKey && cache[cacheKey]?.length) {
    return cache[cacheKey];
  }

  let items: WhatsAppInteractiveItem[] = [];

  if (typeof config.fetchItems === "function") {
    try {
      const raw = await config.fetchItems(ctx);
      items = normalizeRawItems(raw);
    } catch (err) {
      console.warn(
        `[npl] fetchItems failed (falling back to static items): ${
          (err as Error)?.message ?? err
        }`,
      );
      if (config.items?.length) items = normalizeWhatsAppItems(config.items);
    }
  } else if (config.items?.length) {
    items = normalizeWhatsAppItems(config.items);
  }

  if (cacheKey && items.length) {
    cache[cacheKey] = items;
  }

  return items;
}

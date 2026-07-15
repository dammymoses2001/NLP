/**
 * Named execute handlers for intents that need custom API logic.
 * In intent config: execute: { handler: "recharge" }
 */

import type { ExecuteHandler } from "../../types";
import * as jsonPlaceholder from "../api/jsonplaceholder";
import { addDataAirtimeSession } from "../saveData/dataAirtimeSession";

export const HANDLERS: Record<string, ExecuteHandler> = {
  async recharge(ctx) {
    const { amount, network, phone } = ctx.payload || {};
    addDataAirtimeSession({ amount: amount as number, network: network as string, phone: phone as string });
    const api = await jsonPlaceholder.recharge({
      amount,
      network,
      phone,
      sessionId: ctx.sessionId,
    });
    return {
      ok: true,
      action: "recharge",
      source: "jsonplaceholder",
      api,
      data: {
        amount,
        network,
        phone,
        ...(api.data as Record<string, unknown>),
      },
    };
  },

  async create_campaign(ctx) {
    const { title, goal, category } = ctx.payload || {};
    const api = await jsonPlaceholder.createCampaign({
      title,
      goal,
      category,
      sessionId: ctx.sessionId,
    });
    return {
      ok: true,
      action: "create_campaign",
      source: "jsonplaceholder",
      api,
      data: {
        title,
        goal,
        category,
        ...(api.data as Record<string, unknown>),
      },
    };
  },

  async support_campaign(ctx) {
    const { campaign, amount } = ctx.payload || {};
    const api = await jsonPlaceholder.supportCampaign({
      campaign,
      amount,
      sessionId: ctx.sessionId,
    });
    return {
      ok: true,
      action: "support_campaign",
      source: "jsonplaceholder",
      api,
      data: {
        campaign,
        amount,
        ...(api.data as Record<string, unknown>),
      },
    };
  },

  async manage_campaign(ctx) {
    const { campaign, action } = ctx.payload || {};
    const api = await jsonPlaceholder.manageCampaign({
      campaign,
      action,
      sessionId: ctx.sessionId,
    });
    return {
      ok: true,
      action: "manage_campaign",
      source: "jsonplaceholder",
      api,
      data: {
        campaign,
        manageAction: action,
        ...(api.data as Record<string, unknown>),
      },
    };
  },

  async create_community(ctx) {
    const { name, description, category } = ctx.payload || {};
    const api = await jsonPlaceholder.createCommunity({
      name,
      description,
      category,
      sessionId: ctx.sessionId,
    });
    return {
      ok: true,
      action: "create_community",
      source: "jsonplaceholder",
      api,
      data: {
        name,
        description,
        category,
        ...(api.data as Record<string, unknown>),
      },
    };
  },
};

export function getHandler(name: string): ExecuteHandler | null {
  return HANDLERS[name] || null;
}

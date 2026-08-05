import type { ExecuteHandler } from "../npl/types";
import * as jsonPlaceholder from "../lib/api/jsonplaceholder";

export const APP_HANDLERS: Record<string, ExecuteHandler> = {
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

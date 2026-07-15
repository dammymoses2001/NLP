/**
 * Intent registry — import new intent configs here when you add a file.
 * Files starting with _ (e.g. _example.*) are templates only and not loaded.
 */

import type { IntentConfig } from "../../types";
import bookAppointment from "./book_appointment";
import createCampaign from "./create_campaign";
import createCommunity from "./create_community";
import manageCampaign from "./manage_campaign";
import recharge from "./recharge";
import supportCampaign from "./support_campaign";

export const INTENT_CONFIGS: IntentConfig[] = [
  recharge,
  createCampaign,
  supportCampaign,
  manageCampaign,
  createCommunity,
  bookAppointment,
];

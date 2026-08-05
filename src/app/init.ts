import { configureNpl } from "../npl/bootstrap";
import { INTENT_CONFIGS } from "../config/intents";
import { SYSTEM_INTENTS } from "../config/systemIntents";
import { APP_HANDLERS } from "./handlers";
import { formatApiResponse } from "../lib/api/jsonplaceholder";
import { getAuthSession } from "../lib/services/globb";
import { resolveWhatsAppInteractive } from "../npl/channels/whatsapp";

/**
 * Wire app dataset + adapters into the NLP runtime.
 * Imported as the first module in server.ts so tools compile before routes load.
 */
configureNpl({
  dataset: {
    intents: INTENT_CONFIGS,
    systemIntents: SYSTEM_INTENTS,
    handlers: APP_HANDLERS,
  },
  adapters: {
    resolveUser: async () => {
      try {
        return (await getAuthSession())?.user ?? null;
      } catch {
        return null;
      }
    },
    formatCompletion: formatApiResponse,
    resolveChannel: resolveWhatsAppInteractive,
  },
});

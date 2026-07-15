# Adding a new intent

## Quick checklist

1. **Copy the example**
   ```bash
   cp src/config/intents/_example.book_appointment.ts src/config/intents/my_intent.ts
   ```

2. **Edit your config** — set `name`, `utterances`, `parameters`, prompts, and `execute`

3. **Register it** in `src/config/intents/index.ts`:
   ```ts
   import myIntent from "./my_intent";
   // add myIntent to INTENT_CONFIGS array
   ```

4. **Set `.env`**
   ```
   REDIS_URL=redis://127.0.0.1:6379
   API_BASE_URL=https://your-api.com
   ```

5. **Retrain NLP**
   ```bash
   pnpm run train
   ```

6. **Restart dev** (if server is running)
   ```bash
   pnpm run dev
   ```

7. **Test**
   ```bash
   curl -X POST http://localhost:3000/api/items \
     -H "Content-Type: application/json" \
     -d '{"message":"book appointment","number":"08011111111","newChat":true}'
   ```

You do **not** need to edit: `tools.ts`, `engine.ts`, `classify.ts`, or `itemsController.ts`.

---

## Config reference

### Minimal intent (`src/config/intents/my_intent.ts`)

```ts
import type { IntentConfig } from "../../types";

const config: IntentConfig = {
  name: "my_intent",
  description: "What this does",
  confirm: true,
  utterances: ["start my intent", "I want my intent"],
  openerReplies: ["Sure, let's go."],
  parameters: {
    fieldName: {
      preset: "text",
      ask: "What is the field?",
    },
  },
  confirmPrompt: "Confirm {{fieldName}}?",
  donePrompt: "Done.",
  execute: {
    http: {
      method: "POST",
      path: "/my-endpoint",
      body: { field: "{{fieldName}}", sessionId: "{{sessionId}}" },
    },
  },
};

export default config;
```

### Parameter presets

| Preset | Use for |
|--------|---------|
| `text` | Free text (title, name, description) |
| `phone` | Nigerian phone numbers |
| `amount` | Airtime amounts (₦50–₦100,000) |
| `donation` | Donation amounts |
| `network` | MTN, GLO, Airtel, 9mobile |
| `campaign_action` | edit, pause, close, view, … |

### Dynamic lists (`fetchOptions`)

Write your own async function — you control the API call and mapping:

```ts
import type { ParamOptionsCtx } from "../../types";
import { fetchListFromApi, httpRequest, mapToOptions } from "../../lib/config/httpAdapter";

// Option A: helper for a simple GET list
async function fetchHospitals(_ctx: ParamOptionsCtx) {
  return fetchListFromApi({
    path: "/hospitals",
    map: { value: "id", label: "name" },
    limit: 10,
  });
}

// Option B: full control with httpRequest
async function fetchCategories(ctx: ParamOptionsCtx) {
  const data = await httpRequest({ path: "/albums" });
  return mapToOptions(data, { value: "id", label: "title" }, 8);
}

// In parameters:
hospital: { preset: "text", ask: "Which hospital?", fetchOptions: fetchHospitals }

// Shorthand (optional): object → function via buildFetchOptions
fetchOptions: { get: "/hospitals", map: { value: "id", label: "name" }, limit: 10 }

// Static list (no API)
fetchOptions: ["Option A", "Option B"]
```

### Execute options

```ts
// Generic HTTP (uses API_BASE_URL)
execute: {
  http: { method: "POST", path: "/orders", body: { ... } },
}

// Named handler (see src/lib/config/handlers.ts)
execute: { handler: "recharge" }
```

### Optional parameters

```ts
category: {
  preset: "text",
  required: false,
  ask: 'Pick a category or send "skip"',
  fetchOptions: fetchCategories, // your async function
}
```

---

## Files you might edit

| File | When |
|------|------|
| `src/config/intents/*.ts` | New flow intent config |
| `src/config/intents/index.ts` | Register new intent |
| `src/config/systemIntents.ts` | Greetings / menu phrases only |
| `src/lib/config/handlers.ts` | Custom execute logic (not plain HTTP) |
| `src/lib/config/paramPresets.ts` | New reusable field types |
| `.env` | Redis URL, API base URL |

---

## Scripts (TypeScript)

| Command | Purpose |
|---------|---------|
| `pnpm run dev` | Dev server (`tsx src/server.ts`) |
| `pnpm run build` | Compile to `dist/` |
| `pnpm start` | Run compiled `dist/server.js` |
| `pnpm run train` | Retrain `model.nlp` |

---

## Request body

| Field | Required | Purpose |
|-------|----------|---------|
| `message` | yes | User text |
| `number` | recommended | Per-user Redis isolation |
| `sessionId` | no | Resume a session (auto-resolved via `number`) |
| `newChat` | no | Clear flow and start fresh |

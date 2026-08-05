# NPL Core (`src/npl`)

Package-ready NLP runtime for multi-turn intent flows.

## What lives here

| Module | Purpose |
|--------|---------|
| `bootstrap.ts` | `configureNpl()` — wire dataset + adapters at startup |
| `registry.ts` | Injected intent configs, system intents, execute handlers |
| `adapters.ts` | App hooks: user profile, completion formatting, WhatsApp UI |
| `types/` | All shared types |
| `presets/` | Parameter presets + canonical network names |
| `validation/` | Zod schemas, declarative param rules |
| `config/` | Intent compiler (`loadIntents`), templates, HTTP adapter |
| `flow/` | Session store, slot engine, corrections, confirm/edit |
| `train/` | node-nlp model + training CLI |
| `runtime/` | `classifyIntent()` orchestrator |
| `conversation/` | Response polish + assistant persona copy |
| `channels/whatsapp/` | Interactive button/list builder |
| `text/` | Fuzzy keyword matching |

## What stays outside (app / dataset)

| Path | Purpose |
|------|---------|
| `src/config/intents/` | **Dataset** — utterances, parameters, per-intent execute |
| `src/config/systemIntents.ts` | **Dataset** — greetings, menu |
| `src/app/bootstrap.ts` | Wires dataset + Globb + WhatsApp into `configureNpl()` |
| `src/lib/services/globb/` | App API client |
| `src/server.ts` | Express entry |

## Usage

```ts
import { configureNpl, classifyIntent } from "./npl";

// At startup (see src/app/bootstrap.ts)
configureNpl({
  dataset: { intents, systemIntents, handlers },
  adapters: { resolveUser, formatCompletion, resolveChannel },
});

// Per request
const result = await classifyIntent(message, { sessionId, userNumber });
```

## Adding an intent

1. Create `src/config/intents/my_intent.ts` (dataset only)
2. Register in `src/config/intents/index.ts`
3. Run `npm run train`

## Future package

Move `src/npl/` to `packages/npl-core/` and publish. Consumers supply dataset via `configureNpl()`.

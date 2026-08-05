/**
 * Compiles registered intent configs into runtime tools + training data.
 * Dataset is injected via configureNpl() — not imported from the app layer.
 */

import type {
  ExecuteHandler,
  IntentConfig,
  IntentDetail,
  LabelFn,
  ParamSpec,
  PromptFn,
  ResolvedParameter,
  ResolvedWhatsAppItemsConfig,
  SystemIntentConfig,
  ToolDefinition,
  WhatsAppItemsConfig,
} from "../types";
import {
  getRegisteredIntents,
  getRegisteredSystemIntents,
} from "../registry";
import { getPreset } from "./paramPresets";
import { renderTemplate } from "./template";
import {
  buildFetchOptions,
  buildFetchWhatsAppItems,
  buildHttpExecute,
} from "./httpAdapter";
import crypto from "crypto";
import { getHandler } from "./handlers";
import { applyZodToParamSpec } from "../validation/registry";
import { applyParamRules } from "../validation/buildRules";

function loadIntentConfigs(): IntentConfig[] {
  return getRegisteredIntents();
}

function loadSystemIntents(): SystemIntentConfig[] {
  return getRegisteredSystemIntents();
}

function buildLabel(spec: LabelFn | string | undefined): LabelFn {
  if (typeof spec === "function") return spec;
  if (typeof spec === "string") {
    return (v) => spec.replace(/\{\{value\}\}/g, String(v));
  }
  return (v) => String(v);
}

function buildPrompt(spec: string | PromptFn | undefined): PromptFn {
  if (typeof spec === "function") return spec;
  if (typeof spec === "string")
    return (payload) => renderTemplate(spec, payload);
  return () => "";
}

function buildFetchOptionsFn(
  spec: ParamSpec["fetchOptions"],
): ResolvedParameter["fetchOptions"] {
  if (typeof spec === "function") return spec;
  if (Array.isArray(spec)) return async () => spec;
  if (spec != null && typeof spec === "object" && !Array.isArray(spec)) {
    return buildFetchOptions(spec as Record<string, unknown>);
  }
  return undefined;
}

function buildWhatsAppItemsConfig(
  spec: WhatsAppItemsConfig | undefined,
): ResolvedWhatsAppItemsConfig | undefined {
  if (!spec) return undefined;

  const resolved: ResolvedWhatsAppItemsConfig = {
    items: spec.items,
    buttonText: spec.buttonText,
    sectionTitle: spec.sectionTitle,
    body: spec.body,
    type: spec.type,
  };

  if (typeof spec.fetchItems === "function") {
    resolved.fetchItems = spec.fetchItems;
  } else if (
    spec.fetchItems != null &&
    typeof spec.fetchItems === "object" &&
    !Array.isArray(spec.fetchItems)
  ) {
    const fn = buildFetchWhatsAppItems(
      spec.fetchItems as Record<string, unknown>,
    );
    resolved.fetchItems = async (ctx) => fn();
  }

  return resolved;
}

function buildIntentWhatsApp(
  spec: IntentConfig["whatsapp"],
): ToolDefinition["whatsapp"] {
  if (!spec) return undefined;
  return {
    confirm: buildWhatsAppItemsConfig(spec.confirm),
    edit: buildWhatsAppItemsConfig(spec.edit),
  };
}

function buildParameter(_key: string, spec: ParamSpec): ResolvedParameter {
  const withRules = applyParamRules(spec);
  const withZod = applyZodToParamSpec(withRules);
  const preset = withZod.preset ? getPreset(withZod.preset) || {} : {};
  const merged = { ...preset, ...withZod } as ResolvedParameter & ParamSpec;
  delete merged.preset;

  if (merged.required === undefined && preset.required !== undefined) {
    merged.required = preset.required;
  }
  if (merged.fill === undefined && preset.fill) merged.fill = preset.fill;
  if (merged.type === undefined && preset.type) merged.type = preset.type;

  if (merged.label != null) {
    merged.label = buildLabel(merged.label as LabelFn | string);
  } else if (preset.label) {
    merged.label = preset.label as LabelFn;
  }

  if (merged.fetchOptions != null) {
    merged.fetchOptions = buildFetchOptionsFn(merged.fetchOptions);
    delete merged.enum;
    delete merged.validate;
  }

  if (merged.whatsapp != null) {
    merged.whatsapp = buildWhatsAppItemsConfig(merged.whatsapp);
  }

  return merged;
}

function buildExecute(
  intentName: string,
  executeSpec: IntentConfig["execute"],
): ExecuteHandler | null {
  if (!executeSpec) return null;
  if (typeof executeSpec === "function") return executeSpec;

  if (executeSpec.handler) {
    const fn = getHandler(executeSpec.handler);
    if (!fn) {
      throw new Error(
        `Intent "${intentName}": unknown execute.handler "${executeSpec.handler}"`,
      );
    }
    return fn;
  }

  if (executeSpec.http) {
    return buildHttpExecute(executeSpec.http, intentName);
  }

  return null;
}

export function buildTool(config: IntentConfig): ToolDefinition {
  const parameters = Object.fromEntries(
    Object.entries(config.parameters || {}).map(([key, spec]) => [
      key,
      buildParameter(key, spec),
    ]),
  );

  return {
    name: config.name,
    description: config.description,
    confirm: config.confirm !== false,
    parameters,
    confirmPrompt: buildPrompt(config.confirmPrompt),
    donePrompt: buildPrompt(config.donePrompt),
    whatsapp: buildIntentWhatsApp(config.whatsapp),
    execute: buildExecute(config.name, config.execute),
  };
}

let _tools: Record<string, ToolDefinition> | null = null;
let _configs: IntentConfig[] | null = null;

export function getIntentConfigs(): IntentConfig[] {
  if (!_configs) _configs = loadIntentConfigs();
  return _configs;
}

export function getTools(): Record<string, ToolDefinition> {
  _tools = Object.fromEntries(
    getIntentConfigs().map((cfg) => [cfg.name, buildTool(cfg)]),
  );
  return _tools;
}

export function getFlowIntentNames(): string[] {
  return getIntentConfigs().map((c) => c.name);
}

export function getSystemIntentNames(): string[] {
  return loadSystemIntents().map((c) => c.name);
}

export function getAllIntentNames(): string[] {
  return [...getSystemIntentNames(), ...getFlowIntentNames()];
}

export function getIntentsMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const s of loadSystemIntents()) {
    const key = s.name.replace(/\./g, "_").toUpperCase();
    map[key] = s.name;
  }
  for (const c of getIntentConfigs()) {
    const key = c.name.replace(/\./g, "_").toUpperCase();
    map[key] = c.name;
  }
  return map;
}

export function registerTrainingData(manager: any): void {
  const addDocuments = (utterances: string[], intent: string) => {
    utterances.forEach((u) => manager.addDocument("en", u, intent));
  };
  const addAnswers = (intent: string, answers: string[]) => {
    answers.forEach((a) => manager.addAnswer("en", intent, a));
  };

  for (const sys of loadSystemIntents()) {
    addDocuments(sys.utterances, sys.name);
    if (sys.openerReplies?.length) {
      addAnswers(sys.name, sys.openerReplies);
    }
  }

  for (const cfg of getIntentConfigs()) {
    addDocuments(cfg.utterances, cfg.name);
    if (cfg.openerReplies?.length) {
      addAnswers(cfg.name, cfg.openerReplies);
    }
  }
}

/** Clear cached tools (restart dev server after adding intents to index.ts) */
export function reloadIntents(): void {
  _tools = null;
  _configs = null;
}

/**
 * Stable hash of the training-relevant dataset (intent names + utterances).
 * Used by the model layer to auto-retrain only when the data actually changes.
 */
export function trainingSignature(): string {
  const parts: string[] = [];

  for (const sys of loadSystemIntents()) {
    parts.push(`${sys.name}:${sys.utterances.join("|")}`);
  }

  for (const cfg of getIntentConfigs()) {
    parts.push(`${cfg.name}:${cfg.utterances.join("|")}`);
  }

  return crypto.createHash("sha256").update(parts.join("\n")).digest("hex");
}

function serializeParamSpec(spec: ParamSpec) {
  return {
    type: spec.type,
    required: spec.required,
    preset: spec.preset,
    zod: spec.zod,
    format: spec.format,
    min: spec.min,
    max: spec.max,
    minLength: spec.minLength,
    maxLength: spec.maxLength,
    length: spec.length,
    digits: spec.digits,
    ask: spec.ask,
    description: spec.description,
    enum: spec.enum,
    hasFetchOptions: spec.fetchOptions != null,
    whatsapp: spec.whatsapp,
    hasFetchWhatsAppItems:
      typeof spec.whatsapp?.fetchItems === "function" ||
      (spec.whatsapp?.fetchItems != null &&
        typeof spec.whatsapp.fetchItems === "object"),
  };
}

function serializeExecute(
  execute: IntentConfig["execute"],
): IntentDetail["execute"] | undefined {
  if (!execute) return undefined;
  if (typeof execute === "function") return { handler: "(custom)" };
  if (execute.handler) return { handler: execute.handler };
  if (execute.http) return { http: execute.http };
  return undefined;
}

function serializeFlowIntent(cfg: IntentConfig): IntentDetail {
  return {
    name: cfg.name,
    type: "flow",
    description: cfg.description,
    utterances: cfg.utterances,
    openerReplies: cfg.openerReplies,
    confirm: cfg.confirm !== false,
    confirmPrompt:
      typeof cfg.confirmPrompt === "string" ? cfg.confirmPrompt : undefined,
    donePrompt: typeof cfg.donePrompt === "string" ? cfg.donePrompt : undefined,
    returnMessage:
      typeof cfg.returnMessage === "string" ? cfg.returnMessage : undefined,
    whatsapp: cfg.whatsapp,
    parameters: Object.fromEntries(
      Object.entries(cfg.parameters || {}).map(([key, spec]) => [
        key,
        serializeParamSpec(spec),
      ]),
    ),
    execute: serializeExecute(cfg.execute),
  };
}

const RUNTIME_INTENTS: Record<string, IntentDetail> = {
  menu: {
    name: "menu",
    type: "runtime",
    description: "Show available commands",
    utterances: loadSystemIntents().find((s) => s.name === "menu")?.utterances,
    openerReplies: loadSystemIntents().find((s) => s.name === "menu")
      ?.openerReplies,
  },
  "flow.cancel": {
    name: "flow.cancel",
    type: "runtime",
    description: "User cancelled the active flow",
  },
  None: {
    name: "None",
    type: "runtime",
    description: "No confident intent match from NLP",
  },
};

/** Full serializable intent config for API responses */
export function getIntentDetail(name: string): IntentDetail | null {
  const system = loadSystemIntents().find((s) => s.name === name);
  if (system) {
    return {
      name: system.name,
      type: "system",
      utterances: system.utterances,
      openerReplies: system.openerReplies,
    };
  }

  const flow = getIntentConfigs().find((c) => c.name === name);
  if (flow) return serializeFlowIntent(flow);

  return RUNTIME_INTENTS[name] ?? null;
}

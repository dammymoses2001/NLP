/**
 * Build validate + extract from declarative fields on ParamSpec.
 * Intent authors only set type, min/max, length, digits, format, and ask — no registry entries.
 */

import { z } from "zod";
import type { ExtractFn, ParamSpec, ValidateFn } from "../types";
import {
  extractPhoneDigits,
  extractPinDigits,
  validatePhone,
  phoneSchema,
  validateBoolean,
  extractBoolean,
} from "./schemas";

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid value";
}

function hasRuleConstraints(spec: ParamSpec): boolean {
  return (
    spec.format != null ||
    spec.min != null ||
    spec.max != null ||
    spec.minLength != null ||
    spec.maxLength != null ||
    spec.length != null ||
    spec.digits === true
  );
}

function buildZodSchema(spec: ParamSpec): z.ZodType {
  if (spec.format === "phone") return phoneSchema;

  const type = spec.type ?? "string";

  if (type === "number") {
    let schema = z.coerce.number({ error: "Must be a number" }).int("Must be a whole number");
    if (spec.min != null) {
      schema = schema.min(spec.min, `Must be at least ${spec.min}`);
    }
    if (spec.max != null) {
      schema = schema.max(spec.max, `Must be at most ${spec.max}`);
    }
    return schema;
  }

  let schema: z.ZodTypeAny = z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim());

  if (spec.digits) {
    schema = schema.refine(
      (v) => /^\d+$/.test(String(v)),
      "Must contain digits only",
    );
  }
  if (spec.length != null) {
    schema = schema.refine(
      (v) => String(v).length === spec.length,
      `Must be exactly ${spec.length} digits`,
    );
  }
  if (spec.minLength != null) {
    schema = schema.refine(
      (v) => String(v).length >= spec.minLength!,
      `Must be at least ${spec.minLength} characters`,
    );
  }
  if (spec.maxLength != null) {
    schema = schema.refine(
      (v) => String(v).length <= spec.maxLength!,
      `Must be at most ${spec.maxLength} characters`,
    );
  }

  return schema;
}

function buildValidateFn(spec: ParamSpec): ValidateFn {
  if (spec.format === "phone") return validatePhone;

  const schema = buildZodSchema(spec);
  return (value: unknown) => {
    const result = schema.safeParse(value);
    return result.success ? null : firstIssue(result.error);
  };
}

function buildNumberExtract(spec: ParamSpec): ExtractFn {
  const validate = buildValidateFn(spec);
  const maxDigits =
    spec.max != null
      ? String(Math.trunc(spec.max)).length
      : spec.length ?? 12;

  return (message: string) => {
    const phone = (message.match(/(?:\+?234|0)\d{10}\b/) || [])[0];
    const re = new RegExp(`\\b(\\d{1,${maxDigits}})\\b`, "g");
    let match: RegExpExecArray | null;
    const candidates: number[] = [];

    while ((match = re.exec(message)) !== null) {
      const raw = match[1];
      if (phone && phone.includes(raw)) continue;
      const parsed = Number(raw);
      if (validate(parsed) === null) candidates.push(parsed);
    }

    if (candidates.length) return candidates[0];

    const bare = message.trim().match(new RegExp(`^(\\d{1,${maxDigits}})$`));
    if (bare) {
      const parsed = Number(bare[1]);
      if (validate(parsed) === null) return parsed;
    }

    return null;
  };
}

function buildStringExtract(spec: ParamSpec): ExtractFn {
  const validate = buildValidateFn(spec);

  if (spec.format === "phone") {
    return (message) => extractPhoneDigits(message);
  }

  if (spec.digits && spec.length === 4) {
    return (message) => extractPinDigits(message);
  }

  return (message: string) => {
    const text = message.trim();
    if (validate(text) === null) return text;

    if (spec.digits && spec.length != null) {
      const re = new RegExp(`\\b(\\d{${spec.length}})\\b`, "g");
      const matches = [...text.matchAll(re)].map((m) => m[1]);
      const phone = (message.match(/(?:\+?234|0)\d{10}\b/) || [])[0];
      const candidates = matches.filter((d) => !phone || !phone.includes(d));
      if (candidates.length === 1 && validate(candidates[0]) === null) {
        return candidates[0];
      }
    }

    return null;
  };
}

function buildBooleanExtract(): ExtractFn {
  return (message) => extractBoolean(message);
}

function buildBooleanValidate(): ValidateFn {
  return validateBoolean;
}

function buildExtractFn(spec: ParamSpec): ExtractFn | undefined {
  if (spec.format === "phone") return extractPhoneDigits;
  const type = spec.type ?? "string";
  if (type === "boolean") return buildBooleanExtract();
  return type === "number" ? buildNumberExtract(spec) : buildStringExtract(spec);
}

/** Wire validate + extract when type/constraints are set on the parameter. */
export function applyParamRules(spec: ParamSpec): ParamSpec {
  if (spec.type === "boolean") {
    return {
      ...spec,
      fill: spec.fill ?? "extract",
      required: spec.required ?? true,
      validate: spec.validate ?? buildBooleanValidate(),
      extract: spec.extract ?? buildBooleanExtract(),
    };
  }

  if (!hasRuleConstraints(spec)) return spec;

  const validate = spec.validate ?? buildValidateFn(spec);
  const extract = spec.extract ?? buildExtractFn(spec);
  const type = spec.type ?? (spec.format === "phone" ? "string" : spec.min != null || spec.max != null ? "number" : "string");

  return {
    ...spec,
    type,
    fill: spec.fill ?? "extract",
    required: spec.required ?? true,
    validate,
    extract,
  };
}

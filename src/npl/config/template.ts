/**
 * Simple {{key}} template rendering for prompts and HTTP bodies.
 */

export function renderTemplate(
  template: unknown,
  data: Record<string, unknown> = {},
): string {
  if (template == null) return "";
  if (typeof template !== "string") return String(template);

  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const val = data[key];
    return val == null ? "" : String(val);
  });
}

export function renderObject(
  obj: unknown,
  data: Record<string, unknown> = {},
): unknown {
  if (obj == null) return obj;
  if (typeof obj === "string") return renderTemplate(obj, data);
  if (Array.isArray(obj)) return obj.map((item) => renderObject(item, data));
  if (typeof obj === "object") {
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) => [k, renderObject(v, data)]),
    );
  }
  return obj;
}

import type { ExecuteHandler } from "../types";
import { getRegisteredHandler } from "../registry";

export function getHandler(name: string): ExecuteHandler | null {
  return getRegisteredHandler(name);
}

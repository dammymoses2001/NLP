/**
 * @deprecated Completion now lives on each tool as `execute` in ./tools.ts.
 * Kept as a thin re-export for older imports.
 */
export { runToolExecute, runIntentComplete, getTool } from "./tools";

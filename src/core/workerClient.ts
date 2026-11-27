import type { CsvAnalysis, DataIssue } from "../types/analysis";
import type { ColumnRule, Cleanup, Change } from "./rules";
export type Result = { analysis: CsvAnalysis; ruleIssues: DataIssue[]; cleanedIssues: DataIssue[]; risk: number; changes: Change[]; trimmed: number; removed: number; outputCount: number; exportRows?: string[][] };
export type Request = { file?: File; rules?: ColumnRule[]; cleanup?: Cleanup; export?: boolean };
export function createAnalyzer() {
  const worker = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
  let nextId = 0;
  return {
    run(request: Request): Promise<Result> {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const cleanup = () => { worker.removeEventListener("message", message); worker.removeEventListener("error", error); };
        const message = (event: MessageEvent<{ id: number; result?: Result; error?: string }>) => {
          if (event.data.id !== id) return;
          cleanup();
          if (event.data.result) resolve(event.data.result);
          else reject(new Error(event.data.error || "Analysis failed."));
        };
        const error = () => { cleanup(); reject(new Error("Analysis worker failed.")); };
        worker.addEventListener("message", message);
        worker.addEventListener("error", error);
        worker.postMessage({ id, ...request });
      });
    },
    close() { worker.terminate(); },
  };
}

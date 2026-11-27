import { parseCsvFile } from "./csv";
import { analyzeCsv } from "./analyzer";
import { checkRules, planCleanup, formulaRisk } from "./rules";
import type { CsvAnalysis } from "../types/analysis";
import type { ColumnRule, Cleanup } from "./rules";

let analysis: CsvAnalysis | undefined;
self.onmessage = async (event: MessageEvent<{ id: number; file?: File; rules?: ColumnRule[]; cleanup?: Cleanup; export?: boolean }>) => {
  const { id, file, rules = [], cleanup = { trim: true, deduplicate: true } } = event.data;
  try {
    if (file) analysis = await parseCsvFile(file);
    if (!analysis) throw new Error("Choose a file first.");
    const plan = planCleanup(analysis, cleanup);
    const originalRules = checkRules(analysis, rules);
    const cleaned = analyzeCsv({ fileName: analysis.fileName, fileSize: analysis.fileSize, delimiter: analysis.delimiter, rawRows: [analysis.headers, ...plan.rows] });
    const cleanedRules = checkRules(cleaned, rules);
    const { rows: _rows, normalizedRows: _normalized, ...summary } = analysis;
    self.postMessage({ id, result: {
      analysis: { ...summary, rows: analysis.rows.slice(0, 8), normalizedRows: analysis.normalizedRows.slice(0, 8) },
      ruleIssues: originalRules, cleanedIssues: cleanedRules, risk: formulaRisk([analysis.headers, ...plan.rows]),
      changes: plan.changes, trimmed: plan.trimmed, removed: plan.removed, outputCount: plan.rows.length,
      exportRows: event.data.export ? [analysis.headers, ...plan.rows] : undefined,
    } });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : "Could not analyze the file." });
  }
};

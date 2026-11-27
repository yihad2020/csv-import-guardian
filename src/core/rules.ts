import type { CsvAnalysis, DataIssue, InferredType } from "../types/analysis";
import { matchesType } from "./analyzer";

export type ColumnRule = { column: string; required: boolean; unique: boolean; type: InferredType };
export type Profile = { name: string; rules: ColumnRule[] };
export type Cleanup = { trim: boolean; deduplicate: boolean };
export type Change = { row: number; action: "trim" | "remove duplicate"; before: string[]; after?: string[] };

export function checkRules(analysis: CsvAnalysis, rules: ColumnRule[]): DataIssue[] {
  const issues: DataIssue[] = [];
  for (const [index, rule] of rules.entries()) {
    const matches = analysis.headers.flatMap((h, i) => h === rule.column ? [i] : []);
    const add = (key: string, title: string, count?: number) => issues.push({
      id: "rule-" + index + "-" + key, severity: "critical", title, detail: "Import profile: " + rule.column, column: rule.column, count,
    });
    if (matches.length !== 1) { add("column", "Missing or ambiguous column: " + rule.column); continue; }
    const values = analysis.rows.map(row => (row[matches[0]] ?? "").trim());
    const populated = values.filter(Boolean);
    if (rule.required && populated.length < values.length) add("required", "Required values missing", values.length - populated.length);
    const invalid = populated.filter(value => !matchesType(value, rule.type)).length;
    if (invalid) add("type", "Expected " + rule.type + " values", invalid);
    if (rule.unique && new Set(populated).size < populated.length) add("unique", "Repeated unique values", populated.length - new Set(populated).size);
  }
  return issues;
}
export function planCleanup(analysis: CsvAnalysis, options: Cleanup) {
  const seen = new Set<string>();
  const rows: string[][] = [];
  const changes: Change[] = [];
  let trimmed = 0, removed = 0;
  analysis.rows.forEach((row, index) => {
    const next = options.trim ? row.map(value => value.trim()) : row.slice();
    const key = JSON.stringify(next);
    if (options.deduplicate && seen.has(key)) {
      removed++;
      if (changes.length < 20) changes.push({ row: index + 2, action: "remove duplicate", before: row });
      return;
    }
    seen.add(key);
    if (next.some((value, i) => value !== row[i])) {
      trimmed++;
      if (changes.length < 20) changes.push({ row: index + 2, action: "trim", before: row, after: next });
    }
    rows.push(next);
  });
  return { rows, changes, trimmed, removed };
}
export function formulaRisk(rows: string[][]) {
  return rows.reduce((count, row) => count + row.filter(value => /^[\s]*[=+@-]/.test(value) && !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())).length, 0);
}

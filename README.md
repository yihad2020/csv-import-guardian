# CSV Import Guardian

Validate CSV files before importing them into a CRM, ERP or database. The parser and validation engine run in a browser Web Worker; files are never uploaded.

## Usage

```bash
npm install
npm run dev
```

Upload a CSV (up to 15 MB) or try the included sample. Inspect structural issues and inferred types, configure required, unique and typed columns, and save reusable import profiles in local storage. Apply settings to review changes before downloading a cleaned CSV or a JSON report.

Cleanup trims whitespace and removes duplicate rows when selected. It does not coerce values or discard extra columns. Exports are blocked by malformed rows, invalid headers, unresolved profile rules or potential spreadsheet formulas. Type inference and formula detection are heuristic.

## Implementation

React, TypeScript and Vite. The worker retains the full dataset while the dashboard receives summaries and limited previews. Import profiles store column rules, not CSV contents. Reports omit raw rows and example values but include file and column names.

```bash
npm test
npm run build
```

See [LICENSE](LICENSE).

import { useEffect, useRef, useState } from "react";
import FileDrop from "./components/FileDrop";
import ScoreCard from "./components/ScoreCard";
import IssueList from "./components/IssueList";
import ColumnTable from "./components/ColumnTable";
import PreviewTable from "./components/PreviewTable";
import { downloadFile, serializeCsv } from "./core/csv";
import { createAnalyzer } from "./core/workerClient";
import type { Result, Request } from "./core/workerClient";
import type { Cleanup, ColumnRule, Profile } from "./core/rules";
import type { InferredType } from "./types/analysis";
import "./styles.css";

const STORAGE = "csv-import-profiles-v1";
function savedProfiles(): Profile[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) || "[]");
    return Array.isArray(value) ? value.filter(p => typeof p?.name === "string" && Array.isArray(p.rules) && p.rules.every((r: ColumnRule) => typeof r.column === "string" && typeof r.required === "boolean" && typeof r.unique === "boolean" && ["string","number","date","email","boolean"].includes(r.type))) : [];
  } catch { return []; }
}
export default function App() {
  const worker = useRef<ReturnType<typeof createAnalyzer> | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rules, setRules] = useState<ColumnRule[]>([]);
  const [cleanup, setCleanup] = useState<Cleanup>({trim: true, deduplicate: true});
  const [profiles, setProfiles] = useState(savedProfiles);
  const [profileName, setProfileName] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { worker.current = createAnalyzer(); return () => { worker.current?.close(); worker.current = null; }; }, []);

  async function run(request: Request) {
    if (!worker.current) throw new Error("Analysis worker is not ready.");
    return worker.current.run({ rules, cleanup, ...request });
  }
  async function analyze(file?: File) {
    setBusy(true); setError("");
    try { setResult(await run({file})); setDirty(false); }
    catch (e) { setError(e instanceof Error ? e.message : "Analysis failed."); }
    finally { setBusy(false); }
  }
  async function sample() {
    setBusy(true); setError("");
    try {
      const response = await fetch(import.meta.env.BASE_URL + "examples/customer-import.csv");
      if (!response.ok) throw new Error("Sample file unavailable.");
      await analyze(new File([await response.blob()], "customer-import.csv"));
    } catch (e) { setError(e instanceof Error ? e.message : "Sample unavailable."); setBusy(false); }
  }
  function updateRules(next: ColumnRule[]) { setRules(next); setDirty(true); }
  function saveProfile() {
    const name = profileName.trim();
    if (!name) { setError("Enter a profile name."); return; }
    const next = [...profiles.filter(p => p.name !== name), {name, rules}];
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); setProfiles(next); setError(""); }
    catch { setError("Could not save the profile in this browser."); }
  }
  function removeProfile(name: string) {
    const next = profiles.filter(p => p.name !== name);
    try { localStorage.setItem(STORAGE, JSON.stringify(next)); setProfiles(next); }
    catch { setError("Could not remove the profile."); }
  }
  const a = result?.analysis;
  const blocked = !result || dirty || busy || !!a?.malformedRows || !!a?.duplicateHeaders.length || !!result.cleanedIssues.length || !!result.risk;
  async function exportCsv() {
    if (!result || blocked) return;
    setBusy(true);
    try {
      const next = await run({ export: true });
      if (!next.exportRows || next.analysis.malformedRows || next.analysis.duplicateHeaders.length || next.cleanedIssues.length || next.risk) throw new Error("Resolve export blockers first.");
      downloadFile(serializeCsv(next.exportRows, a?.delimiter), a!.fileName.replace(/\.csv$/i,"") + "-cleaned.csv", "text/csv;charset=utf-8");
    } catch (e) { setError(e instanceof Error ? e.message : "Export failed."); }
    finally { setBusy(false); }
  }
  function report() {
    if (!result || !a || dirty) return;
    const { rows: _rows, normalizedRows: _normalized, columns, ...summary } = a;
    downloadFile(JSON.stringify({ ...summary, columns: columns.map(({examples: _examples, ...column}) => column), rules, ruleIssues: result.ruleIssues, cleanedRuleIssues: result.cleanedIssues, cleanup, trimmedRows: result.trimmed, removedRows: result.removed, outputRows: result.outputCount, formulaRisk: result.risk }, null, 2), a.fileName.replace(/\.csv$/i,"") + "-report.json", "application/json");
  }
  return <main className="app-shell">
    <header className="site-header"><div className="brand"><span className="brand__mark" aria-hidden="true">CSV</span><div><strong>Import Guardian</strong><small>CSV validation</small></div></div><a href="https://github.com/yihad2020/csv-import-guardian" target="_blank" rel="noreferrer">Source code</a></header>
    {error && <p className="error-message" role="alert">{error}</p>}
    {!a || !result ? <section className="landing">
      <div className="landing__copy"><h1>Check your CSV before importing.</h1><p>Find duplicate records, malformed rows, missing values and inconsistent formats. Define rules for your import, then review a cleaned copy.</p><div className="privacy-note"><strong>Files stay in your browser</strong><span>No uploads. Saved profiles contain column rules, not CSV records.</span></div></div>
      <div className="landing__drop"><FileDrop onFile={analyze} disabled={busy}/><button className="sample-button" disabled={busy} onClick={sample}>{busy ? "Analyzing…" : "Try sample file"}</button></div>
    </section> : <section className="results">
      <div className="results__topbar"><div><h1>{a.fileName}</h1><p>{a.rowCount.toLocaleString()} rows · {a.columnCount} columns · {Math.round(a.fileSize / 1024)} KB</p></div><div className="results__actions"><button disabled={busy || dirty} onClick={report}>Download report</button><button className="button-secondary" disabled={busy} onClick={() => {setResult(null);setError("");}}>New file</button></div></div>
      <div className="summary-grid"><ScoreCard score={a.score}/>{[["Malformed rows",a.malformedRows],["Duplicate rows",a.duplicateRows],["Empty cells",a.emptyCells]].map(([label,value]) => <article className="metric-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
      <section className="panel"><div className="panel__header"><h2>Import rules</h2><small>{rules.length} rules</small></div>
        <fieldset disabled={busy} className="settings"><div className="profile-row"><select aria-label="Load saved profile" value="" onChange={e => { const p=profiles.find(p=>p.name===e.target.value); if(p){updateRules(p.rules);setProfileName(p.name);} }}><option value="">Load saved profile</option>{profiles.map(p=><option key={p.name}>{p.name}</option>)}</select><input aria-label="Profile name" placeholder="Profile name" maxLength={60} value={profileName} onChange={e=>setProfileName(e.target.value)}/><button onClick={saveProfile}>Save profile</button><button disabled={!profiles.some(p=>p.name===profileName)} onClick={()=>removeProfile(profileName)}>Delete</button></div>
        <div className="rule-list">{rules.map((rule,i)=><div className="rule-row" key={i}><select aria-label={"Column "+(i+1)} value={rule.column} onChange={e=>updateRules(rules.map((r,j)=>j===i?{...r,column:e.target.value}:r))}>{!a.headers.includes(rule.column)&&<option>{rule.column}</option>}{[...new Set(a.headers)].map(h=><option key={h}>{h}</option>)}</select><select aria-label="Expected type" value={rule.type} onChange={e=>updateRules(rules.map((r,j)=>j===i?{...r,type:e.target.value as InferredType}:r))}>{["string","number","date","email","boolean"].map(t=><option key={t}>{t}</option>)}</select><label><input type="checkbox" checked={rule.required} onChange={e=>updateRules(rules.map((r,j)=>j===i?{...r,required:e.target.checked}:r))}/> Required</label><label><input type="checkbox" checked={rule.unique} onChange={e=>updateRules(rules.map((r,j)=>j===i?{...r,unique:e.target.checked}:r))}/> Unique</label><button onClick={()=>updateRules(rules.filter((_,j)=>j!==i))}>Remove</button></div>)}</div><button onClick={()=>updateRules([...rules,{column:a.headers[0],type:"string",required:false,unique:false}])}>Add rule</button></fieldset>
      </section>
      <IssueList issues={[...a.issues.filter(i=>i.id!=="clean" || !result.ruleIssues.length),...result.ruleIssues]}/>
      <section className="panel"><div className="panel__header"><h2>Review cleanup</h2><small>{result.outputCount.toLocaleString()} output rows</small></div><fieldset className="settings" disabled={busy}><div className="profile-row"><label><input type="checkbox" checked={cleanup.trim} onChange={e=>{setCleanup({...cleanup,trim:e.target.checked});setDirty(true);}}/> Trim whitespace</label><label><input type="checkbox" checked={cleanup.deduplicate} onChange={e=>{setCleanup({...cleanup,deduplicate:e.target.checked});setDirty(true);}}/> Remove duplicate rows</label><button onClick={()=>analyze()}>{busy?"Analyzing…":"Apply settings"}</button></div><p>{dirty?"Apply settings to refresh the analysis.":result.trimmed+" rows trimmed · "+result.removed+" duplicates removed"}</p>
      {result.changes.length>0 && <div className="table-scroll"><table><thead><tr><th>Record</th><th>Change</th><th>Before</th><th>After</th></tr></thead><tbody>{result.changes.map(change=><tr key={change.row}><td>{change.row}</td><td>{change.action}</td><td className="change-cell">{JSON.stringify(change.before)}</td><td className="change-cell">{change.after?JSON.stringify(change.after):"Removed"}</td></tr>)}</tbody></table></div>}
      {!!(a.malformedRows || a.duplicateHeaders.length) && <p role="status">Fix malformed rows or invalid headers in the source file before exporting.</p>}
      {!!result.cleanedIssues.length && <p>Unresolved import rules: {result.cleanedIssues.map(i=>i.title+" ("+i.column+")").join("; ")}</p>}
      {!!result.risk && <p>{result.risk} potentially unsafe spreadsheet formula cells. Review the source before export.</p>}
      <button disabled={blocked} onClick={exportCsv}>Download cleaned CSV</button></fieldset></section>
      <ColumnTable columns={a.columns}/><PreviewTable analysis={a}/>
    </section>}
  </main>;
}

import React, { useState, useRef } from "react";
import { Upload, Download, Users, Package, BookOpen } from "lucide-react";
import * as XLSX from "xlsx";
import * as api from "./data";
import { IMPORT_TYPES, analyzeImport, buildTemplate } from "./importer";
import { emptyLedger } from "./LedgerForm";
import { emptyItem } from "./ItemForm";
import { mergeGroups, safeFileName } from "./calc";

const ICONS = { ledgers: Users, products: Package, entries: BookOpen };
const PREFIX = { journal: "JV-", receipt: "RCT-", payment: "PMT-" };

/** Reads the Data sheet of an uploaded Excel / CSV file (or the first sheet). */
export async function readImportFile(file) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const name = wb.SheetNames.find((n) => n.toLowerCase() === "data") || wb.SheetNames[0];
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "", blankrows: false });
}

export default function ImportScreen({ businessId, ledgers, items, vouchers, business, reload, showToast }) {
  const [type, setType] = useState(null);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const fileRef = useRef(null);
  const spec = type ? IMPORT_TYPES[type] : null;
  const reset = () => { setResult(null); setOutcome(null); setFileName(""); setProgress(null); };

  const download = () => {
    const sheets = buildTemplate(type, { ledgers, items });
    const wb = XLSX.utils.book_new(); Object.entries(sheets).forEach(([n, aoa]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n));
    XLSX.writeFile(wb, `${safeFileName("OONE import template", spec.title)}.xlsx`);
  };
  const onFile = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { setOutcome(null); setFileName(f.name); setResult(analyzeImport(type, await readImportFile(f), { ledgers, items, vouchers })); }
    catch (x) { setResult(null); showToast(`That file could not be read: ${x.message}`); }
  };

  const importOne = async (d) => {
    if (type === "ledgers") return api.saveLedger({ ...emptyLedger(d.kind), ...d, id: null, business_id: businessId });
    if (type === "products") return api.saveItem({ ...emptyItem(), ...d, id: null, business_id: businessId });
    const no = d.voucher_no || (await api.nextVoucherNumber(businessId, d.vtype, PREFIX[d.vtype], business?.settings?.numbering?.[d.vtype], d.vdate));
    const voucher = { business_id: businessId, vtype: d.vtype, voucher_no: no, vdate: d.vdate, party_ledger_id: d.party_ledger_id, cash_bank_ledger_id: d.cash_bank_ledger_id, narration: d.narration || null, total: d.total, meta: { imported: true, import_key: d.key, import_ref: d.ref } };
    return api.saveVoucher(voucher, [], d.lines);
  };
  const run = async () => {
    const ready = result.items.filter((x) => x.status === "ok"); if (!ready.length) return;
    setBusy(true); const failed = []; let created = 0;
    try {
      if (type === "products") {                                   // groups that are new are created first (quietly: products still save without the groups table)
        let have = []; try { have = await api.fetchItemGroups(businessId); } catch { /* ignore */ }
        const known = new Set(mergeGroups(have, items).map((g) => g.name.toLowerCase())); const wanted = [...new Set(ready.map((x) => x.data.group_name).filter(Boolean))];
        for (const g of wanted) if (!known.has(g.toLowerCase())) { try { await api.createItemGroup(businessId, g); known.add(g.toLowerCase()); } catch { /* the group is still on the product */ } }
      }
      for (let i = 0; i < ready.length; i++) {
        setProgress({ done: i, total: ready.length });
        try { await importOne(ready[i].data); created++; } catch (e) { failed.push({ label: ready[i].label, message: /duplicate|unique/i.test(e.message) ? "It already exists (the same mobile number, name or code)." : e.message }); }
      }
      await reload();
    } finally { setBusy(false); setProgress(null); }
    setOutcome({ created, failed, skipped: result.summary.duplicates, errors: result.summary.errors });
    setResult(null);
    if (created) showToast(`${created} imported`);
  };

  const S = result?.summary;
  const Chip = ({ n, label, tone }) => <div className={`rounded-lg px-4 py-3 ${tone}`}><div className="font-display text-2xl tabnum" aria-label={label}>{n}</div><div className="text-[11px]">{label}</div></div>;
  return (
    <div className="max-w-4xl">
      <h2 className="font-display text-xl mb-1">Import from Excel</h2>
      <p className="text-sm text-gray-500 mb-5">Add many entries at once. OONE checks every row first and shows what to fix, and nothing is added twice if you upload a file again.</p>
      <div className="grid sm:grid-cols-3 gap-3 mb-6">
        {Object.entries(IMPORT_TYPES).map(([k, t]) => { const Icon = ICONS[k]; return (
          <button key={k} aria-pressed={type === k} aria-label={t.title} onClick={() => { setType(k); reset(); }} className={`text-left rounded-lg border p-4 transition-colors ${type === k ? "border-black bg-gray-50" : "border-gray-200 hover:border-black bg-white"}`}>
            <Icon size={20} className="mb-2 text-gray-500" /><div className="font-display text-base">{t.title}</div><div className="text-xs text-gray-500 mt-1">{t.blurb}</div>
          </button>); })}
      </div>

      {spec && (
        <div className="space-y-5">
          <div className="border border-gray-200 rounded-lg p-4 bg-white">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div><div className="text-sm font-medium">Step 1 — Download the template</div><div className="text-xs text-gray-500">It has instructions, an empty Data sheet with the right headings, and lists of names to copy from.</div></div>
              <button onClick={download} className="border border-gray-300 rounded px-4 py-2 text-sm flex items-center gap-1.5 hover:border-black"><Download size={14} /> Download template</button>
            </div>
          </div>
          <div className="border border-gray-200 rounded-lg p-4 bg-white">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div><div className="text-sm font-medium">Step 2 — Upload the filled file</div><div className="text-xs text-gray-500">Excel (.xlsx, .xls) or CSV. Up to 2,000 rows at a time.{fileName ? ` Checked: ${fileName}` : ""}</div></div>
              <div><input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" aria-label="Excel file" className="hidden" onChange={onFile} />
                <button disabled={busy} onClick={() => fileRef.current?.click()} className="bg-black text-white rounded px-4 py-2 text-sm font-medium flex items-center gap-1.5 disabled:opacity-50"><Upload size={14} /> {result || outcome ? "Upload another file" : "Choose file"}</button></div>
            </div>
          </div>

          {result?.error && <div role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-lg p-4 text-sm">{result.error}</div>}

          {result && !result.error && (
            <div className="border border-gray-200 rounded-lg p-4 bg-white" aria-label="Review">
              <div className="text-sm font-medium mb-3">Step 3 — Check, then import</div>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <Chip n={S.ready} label="Ready to import" tone="bg-green-50 text-green-800" /><Chip n={S.duplicates} label="Already there (skipped)" tone="bg-gray-50 text-gray-700" /><Chip n={S.errors} label="Need fixing" tone={S.errors ? "bg-red-50 text-red-800" : "bg-gray-50 text-gray-700"} />
              </div>
              {result.errors.length > 0 && (
                <div className="mb-4">
                  <div className="text-sm font-medium mb-1 text-red-800">What to fix ({result.errors.length})</div>
                  <div className="overflow-x-auto max-h-72 overflow-y-auto border border-red-100 rounded"><table className="w-full text-sm" aria-label="Problems"><thead><tr className="text-left text-xs text-gray-500 bg-red-50"><th className="py-1.5 px-2">Row</th><th className="py-1.5 px-2">Column</th><th className="py-1.5 px-2">What is wrong</th></tr></thead>
                    <tbody>{result.errors.slice(0, 200).map((e, i) => <tr key={i} className="border-t border-red-50"><td className="py-1.5 px-2 tabnum">{e.row}</td><td className="py-1.5 px-2 whitespace-nowrap">{e.column}</td><td className="py-1.5 px-2">{e.message}</td></tr>)}</tbody></table></div>
                  {result.errors.length > 200 && <p className="text-xs text-gray-500 mt-1">…and {result.errors.length - 200} more. Fix these first, then upload again.</p>}
                  <p className="text-xs text-gray-500 mt-2">Correct these in your file and upload it again. Rows that are already imported are skipped, so nothing is added twice.</p>
                </div>
              )}
              {S.ready > 0 && (
                <details className="mb-4" open={S.ready <= 8}><summary className="text-sm cursor-pointer">Ready to import ({S.ready})</summary>
                  <ul className="mt-2 text-sm divide-y divide-gray-100 border border-gray-100 rounded" aria-label="Ready rows">{result.items.filter((x) => x.status === "ok").slice(0, 25).map((x, i) => <li key={i} className="px-3 py-1.5 flex justify-between gap-3"><span>{x.label}</span><span className="text-xs text-gray-500">{x.detail}</span></li>)}</ul>
                  {S.ready > 25 && <p className="text-xs text-gray-500 mt-1">…and {S.ready - 25} more.</p>}</details>
              )}
              {S.duplicates > 0 && <details className="mb-4"><summary className="text-sm cursor-pointer text-gray-600">Already there, skipped ({S.duplicates})</summary><ul className="mt-2 text-sm text-gray-600" aria-label="Skipped rows">{result.items.filter((x) => x.status === "duplicate").slice(0, 25).map((x, i) => <li key={i}>{x.label} <span className="text-xs text-gray-400">— {x.note}</span></li>)}</ul></details>}
              <div className="flex items-center gap-3 flex-wrap">
                <button disabled={busy || S.ready === 0} onClick={run} className="bg-black text-white rounded px-5 py-2.5 text-sm font-medium disabled:opacity-40">{busy ? `Importing ${progress ? `${progress.done + 1} of ${progress.total}` : "…"}` : S.ready ? `Import ${S.ready}` : "Nothing to import"}</button>
                {S.errors > 0 && S.ready > 0 && <span className="text-xs text-gray-500">The {S.errors} row{S.errors === 1 ? "" : "s"} that need fixing will not be imported.</span>}
              </div>
            </div>
          )}

          {outcome && (
            <div className="border border-green-200 bg-green-50 rounded-lg p-4" aria-label="Import result">
              <div className="text-sm font-medium text-green-900">{outcome.created} imported{outcome.skipped ? `, ${outcome.skipped} already there and skipped` : ""}{outcome.errors ? `, ${outcome.errors} need fixing in your file` : ""}.</div>
              {outcome.failed.length > 0 && <div className="mt-2" role="alert"><div className="text-sm font-medium text-red-800">{outcome.failed.length} could not be saved:</div><ul className="text-sm text-red-800 list-disc ml-5">{outcome.failed.map((f, i) => <li key={i}>{f.label}: {f.message}</li>)}</ul></div>}
              <p className="text-xs text-gray-600 mt-2">Upload the corrected file again whenever you like: what is already in OONE is skipped.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

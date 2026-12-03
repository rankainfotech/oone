import React, { useState, useMemo } from "react";
import { ChevronRight, ChevronDown, Printer, Download } from "lucide-react";
import * as XLSX from "xlsx";
import { todayISO, inputCls } from "../../shared";
import { buildStatements, statementStock, fyStartYear, shiftYear, safeFileName } from "./calc";
import { plRows, bsRows, schedules, statementHtml, buildStatementSheets, money, periodText } from "./statementOutput";
import { printHtml } from "./Invoice";

function Cells({ cur, prev, bold, showPrev }) {
  return (<><td className={`py-1.5 pr-2 text-right tabnum whitespace-nowrap ${bold ? "font-semibold" : ""}`}>{cur ? money(cur) : ""}</td>{showPrev && <td className={`py-1.5 pr-2 text-right tabnum whitespace-nowrap text-gray-500 ${bold ? "font-semibold" : ""}`}>{prev ? money(prev) : ""}</td>}</>);
}

function StatementTable({ list, ariaLabel, showPrev, curLabel, prevLabel, open, toggle }) {
  return (
    <table className="w-full text-sm" aria-label={ariaLabel}>
      <thead><tr className="text-left text-xs text-gray-400 border-b border-gray-300"><th className="py-2 pr-2">Particulars</th><th className="py-2 pr-2 w-10">Sch.</th><th className="py-2 pr-2 text-right">{curLabel}</th>{showPrev && <th className="py-2 pr-2 text-right">{prevLabel}</th>}</tr></thead>
      <tbody>
        {list.map((r, i) => {
          if (r.type === "heading") return <tr key={i}><td colSpan={showPrev ? 4 : 3} className="pt-4 pb-1 text-xs uppercase tracking-wide text-gray-400">{r.label}</td></tr>;
          if (r.type === "line") return <tr key={i} className={r.total ? "border-t-2 border-b-2 border-black" : r.bold ? "bg-gray-50" : ""}><td className={`py-1.5 pr-2 ${r.total || r.bold ? "font-semibold" : ""} ${r.reserve ? "pl-6 text-gray-600" : ""}`}>{r.label}</td><td /><Cells cur={r.cur} prev={r.prev} bold={r.total || r.bold} showPrev={showPrev} /></tr>;
          const grp = r.group; const isOpen = open.has(grp.key);
          return (
            <React.Fragment key={i}>
              <tr className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer" onClick={() => toggle(grp.key)} aria-expanded={isOpen}>
                <td className="py-1.5 pr-2 font-medium"><button type="button" aria-label={`${isOpen ? "Collapse" : "Expand"} ${grp.name}`} className="inline-flex items-center gap-1 text-left">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{grp.name}</button></td>
                <td className="py-1.5 pr-2 text-xs text-gray-400">{grp.note}</td><Cells cur={grp.cur} prev={grp.prev} bold showPrev={showPrev} />
              </tr>
              {isOpen && grp.ledgers.map((l) => <tr key={l.id} className="border-b border-gray-50 text-gray-600"><td className="py-1 pl-8 pr-2">{l.name}</td><td /><Cells cur={l.cur} prev={l.prev} showPrev={showPrev} /></tr>)}
            </React.Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

/** Profit & Loss Account and Balance Sheet: expandable groups, previous year, vertical or horizontal, print and Excel. */
export default function Statements({ kind, ledgers, lines, vouchers, business, items = [], voucherItems = [] }) {
  const today = todayISO(); const curFY = fyStartYear(today);
  const earliest = useMemo(() => vouchers.reduce((m, v) => (v.vdate && v.vdate < m ? v.vdate : m), today), [vouchers, today]);
  const firstFY = Math.max(fyStartYear(earliest), curFY - 15);
  const fyList = []; for (let y = curFY; y >= Math.min(firstFY, curFY - 1); y--) fyList.push(y);
  const [fy, setFy] = useState(curFY);
  const endOf = (y) => `${y + 1}-03-31`;
  const [upTo, setUpTo] = useState(today < endOf(curFY) ? today : endOf(curFY));
  const [compare, setCompare] = useState(false);
  const [layout, setLayout] = useState("vertical");
  const [prevMode, setPrevMode] = useState("full");
  const [open, setOpen] = useState(() => new Set());
  const from = `${fy}-04-01`;
  const prevFrom = shiftYear(from, -1), prevTo = prevMode === "full" ? `${fy}-03-31` : shiftYear(upTo, -1);   // the whole previous financial year, or the same days a year earlier
  const stock = useMemo(() => statementStock(items, voucherItems, vouchers, from, upTo, prevFrom, prevTo), [items, voucherItems, vouchers, from, upTo, prevFrom, prevTo]);
  const st = useMemo(() => buildStatements({ ledgers, lines, vouchers, from, to: upTo, prevFrom, prevTo, entityType: business?.entity_type, stock }), [ledgers, lines, vouchers, from, upTo, prevFrom, prevTo, business?.entity_type, stock]);
  const showPrev = compare && st.hasPrev;
  const title = kind === "bs" ? "Balance Sheet" : st.entity.plTitle;
  const rows = kind === "bs" ? bsRows(st, layout) : plRows(st, layout);
  const toggle = (k) => setOpen((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const pickFy = (y) => { setFy(y); setUpTo(today >= `${y}-04-01` && today < endOf(y) ? today : endOf(y)); };
  const balanced = kind === "bs" ? st.bs.balanced.cur : true;

  const curLabel = kind === "bs" ? upTo.split("-").reverse().join("-") : periodText(st, "cur");
  const prevLabel = kind === "bs" ? st.periods.prev.to.split("-").reverse().join("-") : periodText(st, "prev");
  const print = () => printHtml(statementHtml(st, { kind, layout, compare: showPrev, businessName: business?.name || "" }), safeFileName(title, curLabel));
  const download = () => { const wb = XLSX.utils.book_new(); Object.entries(buildStatementSheets(st, { businessName: business?.name || "" })).forEach(([n, aoa]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n.slice(0, 31))); XLSX.writeFile(wb, `${safeFileName(business?.name || "OONE", title, curLabel)}.xlsx`); };

  return (
    <div>
      <div className="flex items-end gap-3 flex-wrap mb-4">
        <label className="text-xs text-gray-500">Financial year<select aria-label="Financial year" className={inputCls + " !w-auto block"} value={fy} onChange={(e) => pickFy(Number(e.target.value))}>{fyList.map((y) => <option key={y} value={y}>{`${y}-${String(y + 1).slice(-2)}`}</option>)}</select></label>
        <label className="text-xs text-gray-500">{kind === "bs" ? "As at" : "Up to"}<input type="date" aria-label="Up to date" className={inputCls + " !w-auto block"} value={upTo} min={from} max={endOf(fy)} onChange={(e) => e.target.value && setUpTo(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" aria-label="Compare with previous year" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Compare with previous year</label>
        <label className="text-xs text-gray-500">Previous year shows<select aria-label="Previous year shows" className={inputCls + " !w-auto block"} value={prevMode} onChange={(e) => setPrevMode(e.target.value)}><option value="full">The full financial year</option><option value="same">The same period last year</option></select></label>
        <div className="flex gap-1 pb-1" role="group" aria-label="Layout">{["vertical", "horizontal"].map((k) => <button key={k} aria-pressed={layout === k} onClick={() => setLayout(k)} className={`text-xs rounded px-3 py-1.5 border capitalize ${layout === k ? "bg-black text-white border-black" : "border-gray-300 text-gray-600 hover:border-black"}`}>{k}</button>)}</div>
        <div className="flex gap-2 pb-1 ml-auto">
          <button onClick={() => setOpen(new Set(schedules(st).map((g) => g.key)))} className="text-xs border border-gray-300 rounded px-3 py-1.5 hover:border-black">Expand all</button>
          <button onClick={() => setOpen(new Set())} className="text-xs border border-gray-300 rounded px-3 py-1.5 hover:border-black">Collapse all</button>
          <button onClick={print} className="text-sm border border-gray-300 rounded px-3 py-1.5 flex items-center gap-1.5 hover:border-black"><Printer size={14} /> Print</button>
          <button onClick={download} className="text-sm border border-gray-300 rounded px-3 py-1.5 flex items-center gap-1.5 hover:border-black"><Download size={14} /> Excel</button>
        </div>
      </div>
      <div className="text-center mb-4"><div className="font-display text-lg">{business?.name}</div><div className="text-sm font-semibold" aria-label="Statement title">{title}</div><div className="text-xs text-gray-500">{kind === "bs" ? `As at ${curLabel}` : `For the period ${curLabel}`}</div></div>
      {kind === "bs" && <p className={`text-xs mb-3 ${balanced ? "text-green-700" : "text-red-700"}`} aria-label="Balance check">{balanced ? "✓ Balanced — assets equal liabilities and capital" : `Not balanced: liabilities ${money(st.bs.totals.liabilities.cur)} vs assets ${money(st.bs.totals.assets.cur)}. Please tell support.`}</p>}
      {layout === "horizontal" ? (
        <div className="grid md:grid-cols-2 gap-6">
          <div><h3 className="font-display text-base mb-1">{rows.leftTitle}</h3><StatementTable list={rows.left} ariaLabel={rows.leftTitle} showPrev={showPrev} curLabel={curLabel} prevLabel={prevLabel} open={open} toggle={toggle} /></div>
          <div><h3 className="font-display text-base mb-1">{rows.rightTitle}</h3><StatementTable list={rows.right} ariaLabel={rows.rightTitle} showPrev={showPrev} curLabel={curLabel} prevLabel={prevLabel} open={open} toggle={toggle} /></div>
        </div>
      ) : <StatementTable list={rows} ariaLabel={title} showPrev={showPrev} curLabel={curLabel} prevLabel={prevLabel} open={open} toggle={toggle} />}
      <p className="text-[11px] text-gray-400 mt-4">Click a group to see its ledgers. The printed and Excel versions show each group with a schedule number and the ledger-wise breakup in the schedules that follow, with the previous financial year beside it. The result of earlier years is shown as “brought forward”. Closing stock is valued from your products (weighted average cost): opening stock goes on the cost side and closing stock on the income side, and the stock is also shown under Stock-in-hand with its item-wise schedule. The stock your products started with appears as its own line under capital, so it is not counted as profit.</p>
    </div>
  );
}

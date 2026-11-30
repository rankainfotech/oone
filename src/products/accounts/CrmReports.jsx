import React, { useState, useMemo } from "react";
import { todayISO, inr, inputCls } from "../../shared";
import { PeriodBar, initialPeriod, periodLabel } from "./PeriodBar";
import { exportAoa, ExcelButton } from "./ReportsExtra";
import { crmProfiles, inactiveCustomers, topCustomers, customerSegments, decliningCustomers, customerHistory } from "./calc";

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (s) => (s ? s.split("-").reverse().join("-") : "");
const Th = ({ children, right }) => <th className={`py-2 pr-2 ${right ? "text-right" : ""}`}>{children}</th>;

/** A WhatsApp link with a friendly message ready to send (opens WhatsApp; nothing is sent automatically). */
function Reach({ name, mobile, business, text }) {
  const digits = String(mobile || "").replace(/\D/g, ""); if (digits.length < 10) return <span className="text-gray-300 text-xs">no mobile</span>;
  const num = digits.length === 10 ? `91${digits}` : digits;
  const msg = text || `Hello ${name}, it has been a while since we last saw you at ${business || "our shop"}. We would love to serve you again. Thank you!`;
  return <a href={`https://wa.me/${num}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="text-xs text-green-700 underline" aria-label={`WhatsApp ${name}`}>WhatsApp</a>;
}
const Sel = ({ label, value, onChange, options }) => <label className="text-xs text-gray-500">{label}<select aria-label={label} className={inputCls + " !w-auto block"} value={value} onChange={(e) => onChange(Number(e.target.value))}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
const AsAt = ({ value, onChange }) => <label className="text-xs text-gray-500">As at<input type="date" aria-label="As at" className={inputCls + " !w-auto block"} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} /></label>;

const SEG = { regular: ["Regular", "bg-green-100 text-green-800"], repeat: ["Repeat", "bg-blue-100 text-blue-800"], occasional: ["Occasional", "bg-gray-100 text-gray-700"], "one-time": ["One-time", "bg-yellow-100 text-yellow-800"], inactive: ["Inactive", "bg-red-100 text-red-800"] };

export default function CrmReport({ kind, vouchers, ledgers, business }) {
  const [asOf, setAsOf] = useState(todayISO());
  const [months, setMonths] = useState(6);
  const [threshold, setThreshold] = useState(30);
  const [topN, setTopN] = useState(10);
  const [period, setPeriod] = useState(initialPeriod());
  const [seg, setSeg] = useState("all");
  const [partyId, setPartyId] = useState("");
  const profiles = useMemo(() => crmProfiles(vouchers, ledgers, asOf), [vouchers, ledgers, asOf]);
  const bn = business?.name;

  if (kind === "crm_inactive") {
    const rows = inactiveCustomers(profiles, asOf, months);
    const dl = () => exportAoa(["Inactive customers", dmy(asOf)], "Inactive", [["Inactive customers", `no purchase in ${months} months, as at ${dmy(asOf)}`], [], ["Customer", "Mobile", "Last purchase", "Days since", "Bills", "Lifetime sales"], ...rows.map((r) => [r.name, r.mobile, dmy(r.last), r.daysSince, r.invoices, r.lifetime])]);
    return (
      <div>
        <div className="flex items-end justify-between gap-3 flex-wrap mb-4"><div className="flex items-end gap-3 flex-wrap"><AsAt value={asOf} onChange={setAsOf} /><Sel label="Not bought for" value={months} onChange={setMonths} options={[[3, "3 months"], [6, "6 months"], [9, "9 months"], [12, "12 months"]]} /></div><ExcelButton onClick={dl} /></div>
        <p className="text-sm text-gray-600 mb-3" aria-label="Summary">{rows.length ? `${rows.length} customer${rows.length === 1 ? " has" : "s have"} not bought in the last ${months} months. Together they bought ₹${fmt(rows.reduce((s, r) => s + r.lifetime, 0))} from you.` : `Every customer has bought within the last ${months} months.`}</p>
        {rows.length > 0 && <div className="overflow-x-auto"><table className="w-full text-sm min-w-[620px]" aria-label="Inactive customers"><thead><tr className="text-left text-xs text-gray-400 border-b border-gray-200"><Th>Customer</Th><Th>Last purchase</Th><Th right>Days since</Th><Th right>Bills</Th><Th right>Lifetime sales</Th><Th>Reach out</Th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-gray-100"><td className="py-2 pr-2 font-medium">{r.name}</td><td className="py-2 pr-2 whitespace-nowrap">{dmy(r.last)}</td><td className="py-2 pr-2 text-right tabnum">{r.daysSince}</td><td className="py-2 pr-2 text-right tabnum">{r.invoices}</td><td className="py-2 pr-2 text-right tabnum">{fmt(r.lifetime)}</td><td className="py-2"><Reach name={r.name} mobile={r.mobile} business={bn} /></td></tr>)}</tbody></table></div>}
        <p className="text-[11px] text-gray-400 mt-4">Counts final sales bills only (drafts and proformas are left out). Sales are net of credit notes. Biggest customers first, so you can win back the most valuable ones first. WhatsApp opens a ready message; nothing is sent until you press send.</p>
      </div>
    );
  }
  if (kind === "crm_top") {
    const t = useMemo(() => topCustomers(vouchers, ledgers, period.from, period.to, topN), [vouchers, ledgers, period, topN]);
    const dl = () => exportAoa(["Top customers", periodLabel(period)], "Top customers", [["Top customers", periodLabel(period)], [], ["Customer", "Bills", "Net sales", "Share %", "Running share %", "Last purchase"], ...t.rows.map((r) => [r.name, r.invoices, r.sales, r.share, r.cumulative, dmy(r.last)]), ["Total (all customers)", "", t.total]]);
    return (
      <div>
        <div className="flex items-start justify-between gap-3 flex-wrap mb-4"><div className="flex items-end gap-3 flex-wrap"><PeriodBar value={period} onChange={setPeriod} /><Sel label="Show top" value={topN} onChange={setTopN} options={[[5, "5"], [10, "10"], [25, "25"], [50, "50"]]} /></div><ExcelButton onClick={dl} /></div>
        {t.rows.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">No sales in this period.</p> : <div className="overflow-x-auto"><table className="w-full text-sm min-w-[560px]" aria-label="Top customers"><thead><tr className="text-left text-xs text-gray-400 border-b border-gray-200"><Th>#</Th><Th>Customer</Th><Th right>Bills</Th><Th right>Net sales</Th><Th right>Share</Th><Th right>Running share</Th></tr></thead>
          <tbody>{t.rows.map((r, i) => <tr key={r.id} className="border-b border-gray-100"><td className="py-2 pr-2 text-gray-400">{i + 1}</td><td className="py-2 pr-2 font-medium">{r.name}</td><td className="py-2 pr-2 text-right tabnum">{r.invoices}</td><td className="py-2 pr-2 text-right tabnum">{fmt(r.sales)}</td><td className="py-2 pr-2 text-right tabnum">{r.share}%</td><td className="py-2 text-right tabnum text-gray-500">{r.cumulative}%</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold border-t-2 border-black"><td className="py-2" colSpan={3}>All {t.customers} customers</td><td className="py-2 pr-2 text-right tabnum" aria-label="Total net sales">{fmt(t.total)}</td><td colSpan={2} /></tr></tfoot></table></div>}
        <p className="text-[11px] text-gray-400 mt-4">Net sales are before GST and after credit notes. “Running share” shows how much of your sales the customers down to that line bring in together.</p>
      </div>
    );
  }
  if (kind === "crm_segments") {
    const s = useMemo(() => customerSegments(profiles, asOf, 6), [profiles, asOf]);
    const shown = s.rows.filter((r) => seg === "all" || r.segment === seg);
    const dl = () => exportAoa(["Regular and repeat customers", dmy(asOf)], "Segments", [["Customer segments", `as at ${dmy(asOf)}`], [], ["Customer", "Segment", "Bills", "Months bought in (last 6)", "Last purchase", "Lifetime sales"], ...shown.map((r) => [r.name, SEG[r.segment][0], r.invoices, r.monthsBought, dmy(r.last), r.lifetime])]);
    return (
      <div>
        <div className="flex items-end justify-between gap-3 flex-wrap mb-4"><AsAt value={asOf} onChange={setAsOf} /><ExcelButton onClick={dl} /></div>
        <div className="flex gap-2 flex-wrap mb-4" aria-label="Segment counts">
          <button aria-pressed={seg === "all"} onClick={() => setSeg("all")} className={`text-xs rounded px-3 py-1.5 border ${seg === "all" ? "bg-black text-white border-black" : "border-gray-300"}`}>All ({s.rows.length})</button>
          {Object.entries(SEG).map(([k, [l]]) => <button key={k} aria-pressed={seg === k} onClick={() => setSeg(k)} className={`text-xs rounded px-3 py-1.5 border ${seg === k ? "bg-black text-white border-black" : "border-gray-300"}`}>{l} ({s.counts[k]})</button>)}
        </div>
        {shown.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">No customers here.</p> : <div className="overflow-x-auto"><table className="w-full text-sm min-w-[560px]" aria-label="Customer segments"><thead><tr className="text-left text-xs text-gray-400 border-b border-gray-200"><Th>Customer</Th><Th>Segment</Th><Th right>Bills</Th><Th right>Months bought in (last 6)</Th><Th>Last purchase</Th><Th right>Lifetime sales</Th></tr></thead>
          <tbody>{shown.map((r) => <tr key={r.id} className="border-b border-gray-100"><td className="py-2 pr-2 font-medium">{r.name}</td><td className="py-2 pr-2"><span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${SEG[r.segment][1]}`}>{SEG[r.segment][0]}</span></td><td className="py-2 pr-2 text-right tabnum">{r.invoices}</td><td className="py-2 pr-2 text-right tabnum">{r.monthsBought}</td><td className="py-2 pr-2 whitespace-nowrap">{dmy(r.last)}</td><td className="py-2 text-right tabnum">{fmt(r.lifetime)}</td></tr>)}</tbody></table></div>}
        <p className="text-[11px] text-gray-400 mt-4">Regular = bought in 3 or more of the last 6 months. Repeat = 2 or more bills in the last 12 months. One-time = a single bill. Inactive = nothing in the last 6 months.</p>
      </div>
    );
  }
  if (kind === "crm_declining") {
    const rows = useMemo(() => decliningCustomers(vouchers, ledgers, asOf, months, threshold), [vouchers, ledgers, asOf, months, threshold]);
    const dl = () => exportAoa(["Declining customers", dmy(asOf)], "Declining", [["Declining customers", `last ${months} months against the ${months} before, as at ${dmy(asOf)}`], [], ["Customer", "Earlier period", "Last period", "Change %", "Sales lost", "Stopped buying"], ...rows.map((r) => [r.name, r.prev, r.recent, r.changePct, r.lost, r.stopped ? "Yes" : "No"])]);
    return (
      <div>
        <div className="flex items-end justify-between gap-3 flex-wrap mb-4"><div className="flex items-end gap-3 flex-wrap"><AsAt value={asOf} onChange={setAsOf} /><Sel label="Compare last" value={months} onChange={setMonths} options={[[3, "3 months"], [6, "6 months"], [12, "12 months"]]} /><Sel label="Down by at least" value={threshold} onChange={setThreshold} options={[[20, "20%"], [30, "30%"], [50, "50%"], [75, "75%"]]} /></div><ExcelButton onClick={dl} /></div>
        {rows.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">No customer is buying noticeably less.</p> : <div className="overflow-x-auto"><table className="w-full text-sm min-w-[600px]" aria-label="Declining customers"><thead><tr className="text-left text-xs text-gray-400 border-b border-gray-200"><Th>Customer</Th><Th right>Earlier {months} months</Th><Th right>Last {months} months</Th><Th right>Change</Th><Th right>Sales lost</Th><Th>Reach out</Th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-gray-100"><td className="py-2 pr-2 font-medium">{r.name}{r.stopped && <span className="ml-2 text-[10px] bg-red-100 text-red-800 px-1.5 py-0.5 rounded-full">stopped buying</span>}</td><td className="py-2 pr-2 text-right tabnum">{fmt(r.prev)}</td><td className="py-2 pr-2 text-right tabnum">{fmt(r.recent)}</td><td className="py-2 pr-2 text-right tabnum text-red-700">{r.changePct}%</td><td className="py-2 pr-2 text-right tabnum">{fmt(r.lost)}</td><td className="py-2"><Reach name={r.name} mobile={r.mobile} business={bn} text={`Hello ${r.name}, we noticed we have not seen you much lately at ${bn || "our shop"}. Is there anything we can help you with? Thank you!`} /></td></tr>)}</tbody></table></div>}
        <p className="text-[11px] text-gray-400 mt-4">Compares each customer's net sales (before GST, after credit notes) in the last {months} months with the {months} months before. Most money lost first.</p>
      </div>
    );
  }
  // crm_history
  const buyers = [...profiles].sort((a, b) => a.name.localeCompare(b.name));
  const h = partyId ? customerHistory(vouchers, ledgers, partyId, asOf) : null;
  const p = h?.profile;
  return (
    <div>
      <div className="flex items-end gap-3 flex-wrap mb-4"><AsAt value={asOf} onChange={setAsOf} /><label className="text-xs text-gray-500">Customer<select aria-label="Customer" className={inputCls + " !w-auto block min-w-[14rem]"} value={partyId} onChange={(e) => setPartyId(e.target.value)}><option value="">Choose a customer…</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label></div>
      {!h ? <p className="text-sm text-gray-400 text-center py-10">Choose a customer to see their purchase history and what they contribute to your business.</p> : !p ? <p className="text-sm text-gray-400">This customer has not bought anything yet.</p> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5" aria-label="Customer summary">
            {[["Lifetime sales", `₹${fmt(p.lifetime)}`], ["Contribution", `${h.contribution}% of all sales`], ["Bills", `${p.invoices} (avg ₹${fmt(p.avgOrder)})`], ["Buys about every", p.avgGapDays ? `${p.avgGapDays} days` : "—"], ["First purchase", dmy(p.first)], ["Last purchase", `${dmy(p.last)} (${p.daysSince} days ago)`], ["Returns (credit notes)", `₹${fmt(p.returns)}`], ["Reach out", ""]].map(([k, v]) => <div key={k} className="bg-gray-50 rounded-lg p-3"><div className="text-[11px] text-gray-500">{k}</div><div className="text-sm font-medium tabnum">{k === "Reach out" ? <Reach name={p.name} mobile={p.mobile} business={bn} /> : v}</div></div>)}
          </div>
          <h3 className="font-display text-base mb-2">Last 12 months</h3>
          <table className="w-full text-xs mb-5 max-w-md" aria-label="Customer monthly sales"><tbody>{h.series.map((m) => <tr key={m.month} className="border-b border-gray-100"><td className="py-1">{m.label}</td><td className="py-1 text-right tabnum">{m.amount ? fmt(m.amount) : "—"}</td></tr>)}</tbody></table>
          <h3 className="font-display text-base mb-2">Bills</h3>
          <table className="w-full text-sm" aria-label="Customer bills"><thead><tr className="text-left text-xs text-gray-400 border-b border-gray-200"><Th>Date</Th><Th>No.</Th><Th>Type</Th><Th right>Net amount</Th><Th right>Total with GST</Th></tr></thead>
            <tbody>{h.bills.map((b) => <tr key={b.id} className="border-b border-gray-100"><td className="py-1.5 pr-2 whitespace-nowrap">{dmy(b.date)}</td><td className="py-1.5 pr-2">{b.no}</td><td className="py-1.5 pr-2">{b.type}</td><td className="py-1.5 pr-2 text-right tabnum">{fmt(b.amount)}</td><td className="py-1.5 text-right tabnum">{fmt(b.total)}</td></tr>)}</tbody></table>
        </>
      )}
    </div>
  );
}

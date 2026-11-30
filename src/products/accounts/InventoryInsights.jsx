import React, { useState, useMemo } from "react";
import { todayISO, inputCls } from "../../shared";
import { exportAoa, ExcelButton } from "./ReportsExtra";
import { inventoryInsights } from "./calc";

const fmt = (n) => (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const BADGE = { "Fast mover": "bg-green-100 text-green-800", "Slow mover": "bg-yellow-100 text-yellow-800", "Dead stock": "bg-red-100 text-red-800", "Never sold": "bg-red-100 text-red-800", "Low stock": "bg-orange-100 text-orange-800", "Out of stock": "bg-orange-100 text-orange-800" };
const FILTERS = [["buy", "Buy now"], ["Fast mover", "Fast movers"], ["Slow mover", "Slow movers"], ["dead", "Dead stock"], ["low", "Low stock"], ["all", "All"]];
const Num = ({ label, value, onChange }) => <label className="text-xs text-gray-500">{label}<input type="number" min="1" aria-label={label} className={inputCls + " !w-24 block"} value={value} onChange={(e) => onChange(Math.max(1, Number(e.target.value) || 1))} /></label>;

/** Which products to buy more of, which to stop buying, and why. Suggestions only: nothing is ordered or posted. */
export default function InventoryInsights({ items, voucherItems, vouchers }) {
  const [asOf, setAsOf] = useState(todayISO());
  const [lead, setLead] = useState(15); const [cover, setCover] = useState(45); const [win, setWin] = useState(90); const [dead, setDead] = useState(180);
  const [filter, setFilter] = useState("buy");
  const r = useMemo(() => inventoryInsights({ items, voucherItems, vouchers, asOf, leadDays: lead, coverDays: cover, windowDays: win, deadDays: dead }), [items, voucherItems, vouchers, asOf, lead, cover, win, dead]);
  const match = (x) => filter === "all" || (filter === "buy" && x.suggest > 0) || (filter === "dead" && (x.status.includes("Dead stock") || x.status.includes("Never sold"))) || (filter === "low" && (x.status.includes("Low stock") || x.status.includes("Out of stock"))) || x.status.includes(filter);
  const rows = r.rows.filter(match);
  const dl = () => exportAoa(["Purchase suggestions", asOf], "Suggestions", [["Smart inventory and purchase suggestions", `as at ${asOf}`], [], ["Item", "In stock", `Sold last ${win} days`, "Sold per day", "Stock lasts (days)", "Status", "Suggested purchase", "Why"], ...r.rows.map((x) => [x.name, x.qty, x.sold, x.velocity, x.cover ?? "", x.status.join(", "), x.suggest, x.reason])]);
  const C = ({ label, value, tone }) => <div className={`rounded-lg p-3 ${tone}`}><div className="text-[11px] opacity-70">{label}</div><div className="font-display text-xl tabnum" aria-label={label}>{value}</div></div>;
  return (
    <div>
      <div className="flex items-end justify-between gap-3 flex-wrap mb-4">
        <div className="flex items-end gap-3 flex-wrap"><label className="text-xs text-gray-500">As at<input type="date" aria-label="As at" className={inputCls + " !w-auto block"} value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} /></label>
          <Num label="Days to get stock" value={lead} onChange={setLead} /><Num label="Days of stock to hold" value={cover} onChange={setCover} /><Num label="Look at sales of (days)" value={win} onChange={setWin} /><Num label="Dead if unsold (days)" value={dead} onChange={setDead} /></div>
        <ExcelButton onClick={dl} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <C label="To buy now" value={r.summary.buyNow} tone="bg-blue-50" /><C label="Fast movers" value={r.summary.fast} tone="bg-green-50" /><C label="Slow movers" value={r.summary.slow} tone="bg-yellow-50" /><C label="Dead stock items" value={r.summary.dead} tone="bg-red-50" /><C label="Money tied in dead stock" value={`₹${fmt(r.summary.deadValue)}`} tone="bg-red-50" />
      </div>
      <div className="flex gap-2 flex-wrap mb-4">{FILTERS.map(([k, l]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)} className={`text-xs rounded px-3 py-1.5 border ${filter === k ? "bg-black text-white border-black" : "border-gray-300 text-gray-600 hover:border-black"}`}>{l}</button>)}</div>
      {r.rows.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">{r.untracked ? "No product is set to track stock. Tick “Affects inventory” on a product (with its opening quantity) and its stock will be analysed here." : "No products yet."}</p> : rows.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">Nothing in this list.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-sm min-w-[820px]" aria-label="Inventory insights">
          <thead><tr className="text-left text-xs text-gray-400 border-b border-gray-200"><th className="py-2 pr-2">Product</th><th className="py-2 pr-2 text-right">In stock</th><th className="py-2 pr-2 text-right">Sold ({win} days)</th><th className="py-2 pr-2 text-right">Lasts (days)</th><th className="py-2 pr-2">Status</th><th className="py-2 pr-2 text-right">Suggested buy</th><th className="py-2">Why</th></tr></thead>
          <tbody>{rows.map((x) => (
            <tr key={x.itemId} className="border-b border-gray-100 align-top"><td className="py-2.5 pr-2 font-medium">{x.name}</td><td className="py-2.5 pr-2 text-right tabnum">{x.qty} {x.unit}</td><td className="py-2.5 pr-2 text-right tabnum">{x.sold}</td><td className="py-2.5 pr-2 text-right tabnum">{x.cover ?? "—"}</td>
              <td className="py-2.5 pr-2"><div className="flex gap-1 flex-wrap">{x.status.map((s) => <span key={s} className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${BADGE[s]}`}>{s}</span>)}</div></td>
              <td className="py-2.5 pr-2 text-right tabnum font-semibold">{x.suggest > 0 ? `${x.suggest} ${x.unit}` : "—"}</td><td className="py-2.5 text-xs text-gray-600">{x.reason}</td></tr>))}</tbody></table></div>
      )}
      <p className="text-[11px] text-gray-400 mt-4">Based on your final sales bills (net of credit notes) and your stock register. Suggested quantity = (daily sales × (days to get stock + days of stock to hold)) − stock now. Fast mover = sells at 1.5 times the typical pace; slow mover = stock would last over 180 days; dead = nothing sold for the number of days above. These are suggestions to help you decide; nothing is ordered or posted.</p>
    </div>
  );
}

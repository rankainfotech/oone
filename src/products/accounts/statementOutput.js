// Turns the statements into rows (for the screen), printable HTML and Excel sheets. No React in here, so it can be tested.

export const money = (n) => { const v = Number(n) || 0; const t = Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return v < 0 ? `(${t})` : t; };
const blank = (n) => (Number(n) ? money(n) : "");
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const g = (group, extra = {}) => ({ type: "group", group, ...extra });
const line = (label, cur, prev, extra = {}) => ({ type: "line", label, cur, prev, ...extra });

/** Rows of the Profit & Loss. layout: "vertical" (one column) or "horizontal" (expenses | income). */
export function plRows(st, layout = "vertical") {
  const { sections: S, totals: T } = st.pl; const e = st.entity;
  const result = (neg) => line(neg ? (T.netResult.cur < 0 || T.netResult.prev < 0 ? e.loss : e.loss) : e.profit, 0, 0);
  if (layout === "horizontal") {
    const np = { cur: Math.max(T.netResult.cur, 0), prev: Math.max(T.netResult.prev, 0) }, nl = { cur: Math.max(-T.netResult.cur, 0), prev: Math.max(-T.netResult.prev, 0) };
    const left = [...S.cost.map((x) => g(x)), ...S.indirectExp.map((x) => g(x)), line(e.profit, np.cur, np.prev, { bold: true })];
    const right = [...S.sales.map((x) => g(x)), ...S.indirectIncome.map((x) => g(x)), line(e.loss, nl.cur, nl.prev, { bold: true })];
    const sum = (rows, f) => Math.round(rows.reduce((s, r) => s + (r.type === "group" ? r.group[f] : r[f]), 0) * 100) / 100;
    left.push(line("Total", sum(left, "cur"), sum(left, "prev"), { total: true })); right.push(line("Total", sum(right, "cur"), sum(right, "prev"), { total: true }));
    return { left, right, leftTitle: "Expenses", rightTitle: "Income" };
  }
  return [
    { type: "heading", label: e.plTitle === "Income & Expenditure Account" ? "Income" : st.hasStock ? "Revenue and closing stock" : "Revenue" }, ...S.sales.map((x) => g(x)), line(st.hasStock ? "Total income (with closing stock)" : "Total income", T.sales.cur, T.sales.prev, { total: true }),
    { type: "heading", label: st.hasStock ? "Less: opening stock, purchases and direct expenses" : "Less: direct expenses / purchases" }, ...S.cost.map((x) => g(x)), line(st.hasStock ? "Total cost" : "Total direct expenses", T.cost.cur, T.cost.prev, { total: true }),
    line(T.grossProfit.cur < 0 ? "Gross loss" : "Gross profit", T.grossProfit.cur, T.grossProfit.prev, { bold: true }),
    ...(S.indirectIncome.length ? [{ type: "heading", label: "Add: indirect income" }, ...S.indirectIncome.map((x) => g(x))] : []),
    ...(S.indirectExp.length ? [{ type: "heading", label: "Less: indirect expenses" }, ...S.indirectExp.map((x) => g(x))] : []),
    line(T.netResult.cur < 0 ? e.loss : e.profit, T.netResult.cur, T.netResult.prev, { bold: true, total: true }),
  ];
}

/** Rows of the Balance Sheet. */
export function bsRows(st, layout = "vertical") {
  const { bs, entity: e } = st;
  const liab = []; for (const x of bs.liabilities) { liab.push(g(x)); if (x.key === "capital_account") { /* result lines follow capital */ liab.push(...resultLines()); } }
  function resultLines() {
    const o = bs.opening0 || { cur: 0, prev: 0 };
    return [line(e.bf, bs.bf.cur, bs.bf.prev, { reserve: true }), ...(o.cur || o.prev ? [line("Stock brought in at the start (as per products)", o.cur, o.prev, { reserve: true })] : []), line(bs.year.cur < 0 ? e.yearLoss : e.yearProfit, bs.year.cur, bs.year.prev, { reserve: true })];
  }
  if (!bs.liabilities.some((x) => x.key === "capital_account")) liab.unshift(...resultLines());
  const assets = bs.assets.map((x) => g(x));
  const lt = line("Total liabilities & capital", bs.totals.liabilities.cur, bs.totals.liabilities.prev, { total: true }), at = line("Total assets", bs.totals.assets.cur, bs.totals.assets.prev, { total: true });
  if (layout === "horizontal") return { left: [...liab, lt], right: [...assets, at], leftTitle: "Liabilities & Capital", rightTitle: "Assets" };
  return [{ type: "heading", label: "Liabilities & Capital" }, ...liab, lt, { type: "heading", label: "Assets" }, ...assets, at];
}

/** Every group with its ledger-wise breakup, in note order (the schedules). */
export function schedules(st) {
  return [...st.bs.liabilities, ...st.bs.assets, ...Object.values(st.pl.sections).flat()].sort((a, b) => a.note - b.note);
}

const label = (st, which) => { const p = st.periods[which]; return p ? (which === "cur" ? `${dm(p.from)} to ${dm(p.to)}` : `${dm(p.from)} to ${dm(p.to)}`) : ""; };
const dm = (s) => s.split("-").reverse().join("-");
export const periodText = label;

/** Excel: the two statements with note numbers, then the schedules. Both years side by side when a previous year exists. */
export function buildStatementSheets(st, { businessName = "" } = {}) {
  const e = st.entity; const cols = st.hasPrev ? 2 : 1;
  const head = (title, kind) => [[businessName], [title], [kind === "bs" ? `As at ${dm(st.periods.cur.to)}` : `For the period ${label(st, "cur")}`], [],
    ["Particulars", "Schedule", st.hasPrev ? `${kind === "bs" ? "As at " : ""}${kind === "bs" ? dm(st.periods.cur.to) : label(st, "cur")}` : "Amount", ...(st.hasPrev ? [kind === "bs" ? `As at ${dm(st.periods.prev.to)}` : label(st, "prev")] : [])]];
  const vals = (c, p) => (st.hasPrev ? [c, p] : [c]);
  const toAoa = (rows) => rows.flatMap((r) => r.type === "heading" ? [[r.label, "", ...vals("", "")]] : r.type === "group" ? [[r.group.name, r.group.note, ...vals(r.group.cur, r.group.prev)]] : [[r.label, "", ...vals(r.cur, r.prev)]]);
  const pl = [...head(e.plTitle, "pl"), ...toAoa(plRows(st))];
  const bs = [...head("Balance Sheet", "bs"), ...toAoa(bsRows(st))];
  const sch = [[businessName], ["Schedules to the financial statements"], []];
  for (const grp of schedules(st)) {
    sch.push([`Schedule ${grp.note} — ${grp.name}`], ["Ledger", "", ...(st.hasPrev ? ["Current", "Previous"] : ["Amount"])]);
    grp.ledgers.forEach((l) => sch.push([l.name, "", ...vals(l.cur, l.prev)]));
    sch.push(["Total", "", ...vals(grp.cur, grp.prev)], []);
  }
  return { [e.plTitle.slice(0, 31)]: pl, "Balance Sheet": bs, Schedules: sch };
}

const css = `body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;margin:0}h1{font-size:16px;margin:0}h2{font-size:13px;margin:10px 0 4px}table{width:100%;border-collapse:collapse;margin-bottom:10px}td,th{padding:3px 5px;border-bottom:1px solid #ddd;vertical-align:top}th{text-align:left;border-bottom:1.5px solid #111;font-size:10px}td.n{text-align:right;white-space:nowrap}tr.g td{font-weight:600}tr.h td{font-weight:700;padding-top:8px;border-bottom:none}tr.t td{font-weight:700;border-top:1.5px solid #111;border-bottom:1.5px solid #111}tr.b td{font-weight:700}td.i{padding-left:22px;color:#444}.cols{display:flex;gap:12px}.cols>div{flex:1}.pb{page-break-before:always}@page{size:A4;margin:12mm}`;
/** Printable statements: main groups with schedule numbers, then the schedules. */
export function statementHtml(st, { kind, layout = "vertical", compare = true, businessName = "" }) {
  const e = st.entity; const showPrev = compare && st.hasPrev;
  const th = (first) => `<tr><th>${first}</th><th>Sch.</th><th class="n">${showPrev ? esc(kind === "bs" ? dm(st.periods.cur.to) : label(st, "cur")) : "Amount"}</th>${showPrev ? `<th class="n">${esc(kind === "bs" ? dm(st.periods.prev.to) : label(st, "prev"))}</th>` : ""}</tr>`;
  const cells = (c, p) => `<td class="n">${blank(c)}</td>${showPrev ? `<td class="n">${blank(p)}</td>` : ""}`;
  const rowHtml = (r) => r.type === "heading" ? `<tr class="h"><td colspan="${showPrev ? 4 : 3}">${esc(r.label)}</td></tr>`
    : r.type === "group" ? `<tr class="g"><td>${esc(r.group.name)}</td><td>${r.group.note}</td>${cells(r.group.cur, r.group.prev)}</tr>`
    : `<tr class="${r.total ? "t" : r.bold ? "b" : ""}"><td class="${r.reserve ? "i" : ""}">${esc(r.label)}</td><td></td>${cells(r.cur, r.prev)}</tr>`;
  const table = (rows, first) => `<table>${th(first)}${rows.map(rowHtml).join("")}</table>`;
  const rows = kind === "bs" ? bsRows(st, layout) : plRows(st, layout);
  const title = kind === "bs" ? "Balance Sheet" : e.plTitle;
  const period = kind === "bs" ? `As at ${dm(st.periods.cur.to)}` : `For the period ${label(st, "cur")}`;
  const body = layout === "horizontal" ? `<div class="cols"><div><h2>${esc(rows.leftTitle)}</h2>${table(rows.left, "Particulars")}</div><div><h2>${esc(rows.rightTitle)}</h2>${table(rows.right, "Particulars")}</div></div>` : table(rows, "Particulars");
  const sch = schedules(st).map((grp) => `<h2>Schedule ${grp.note} — ${esc(grp.name)}</h2><table><tr><th>Ledger</th><th class="n">${showPrev ? "Current" : "Amount"}</th>${showPrev ? '<th class="n">Previous</th>' : ""}</tr>${grp.ledgers.map((l) => `<tr><td>${esc(l.name)}</td>${cells(l.cur, l.prev)}</tr>`).join("")}<tr class="t"><td>Total</td>${cells(grp.cur, grp.prev)}</tr></table>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body><h1>${esc(businessName)}</h1><div style="font-size:13px;font-weight:700;margin-top:2px">${esc(title)}</div><div style="color:#555;margin-bottom:8px">${esc(period)}</div>${body}<div class="pb"><h1>${esc(businessName)}</h1><div style="color:#555;margin-bottom:6px">Schedules to the ${esc(title)}</div>${sch}</div></body></html>`;
}

// Excel import: templates, reading, row-by-row checks and repeat detection. Pure code (no screens, no database) so it can be tested.
import { parseLooseDate, parseMoney, validateGstin, LEDGER_GROUPS, INDIAN_STATES, groupInfo, round2, rankOptions, UNITS } from "./calc.js";

export const MAX_ROWS = 2000;
const nz = (s) => String(s ?? "").trim().replace(/\s+/g, " ");
const lc = (s) => nz(s).toLowerCase();
const labelKey = (s) => lc(String(s ?? "").replace(/\(.*?\)/g, "").replace(/\*/g, "")).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const CASHBANK = ["cash_in_hand", "bank_accounts"];

export const IMPORT_TYPES = {
  ledgers: { title: "Customers, vendors & other ledgers", blurb: "Add many customers, vendors and ledgers at once, with their opening balances.", columns: [
    { key: "name", label: "Name", required: true, help: "The name of the customer, vendor or ledger.", aliases: ["ledger name", "party name", "customer name", "vendor name"] },
    { key: "type", label: "Type", required: true, help: "Customer, Vendor or Other.", aliases: ["kind", "ledger type"] },
    { key: "group", label: "Group", help: "Only for Type = Other: the account group, for example Bank Accounts or Indirect Expenses (see the Lists sheet).", aliases: ["ledger group", "account group"] },
    { key: "mobile", label: "Mobile", help: "Required for Customer and Vendor, and must not be used by another party.", aliases: ["mobile no", "mobile number", "phone", "contact no"] },
    { key: "email", label: "Email", help: "Optional." },
    { key: "gstin", label: "GSTIN", help: "Optional. Checked for typing mistakes." },
    { key: "pan", label: "PAN", help: "Optional, for example ABCDE1234F." },
    { key: "state", label: "State", help: "Optional. It decides IGST or CGST + SGST (see the Lists sheet)." },
    { key: "city", label: "City", help: "Optional." },
    { key: "opening_balance", label: "Opening balance", help: "Optional. A number, no minus sign.", aliases: ["opening", "opening amount"] },
    { key: "opening_side", label: "Dr/Cr", help: "Dr or Cr. Customers default to Dr and vendors to Cr.", aliases: ["side", "opening side", "dr cr", "debit credit"] },
  ], examples: [["Ravi Traders", "Customer", "", "9876500001", "ravi@example.com", "", "", "Maharashtra", "Pune", 5000, "Dr"], ["HDFC Current Account", "Other", "Bank Accounts", "", "", "", "", "", "", 100000, "Dr"]] },
  products: { title: "Products & services", blurb: "Add many products and services at once, with their group, code, rates and opening stock.", columns: [
    { key: "name", label: "Name", required: true, help: "Product or service name.", aliases: ["product name", "item name", "item", "product"] },
    { key: "type", label: "Type", help: "Product or Service. Blank means Product.", aliases: ["item type", "kind"] },
    { key: "group", label: "Group", help: "For example Electronics or Gold Ornaments. Created if new.", aliases: ["product group", "category", "item group"] },
    { key: "item_code", label: "Item code", help: "Optional. Must be different for every product.", aliases: ["code", "item no", "item number", "sku"] },
    { key: "unit", label: "Unit", help: "For example Pcs, Kg, Ltr (see the Lists sheet).", aliases: ["uom", "unit of measurement"] },
    { key: "hsn_sac", label: "HSN/SAC", help: "Optional. 4 to 8 digits.", aliases: ["hsn", "sac", "hsn code", "sac code", "hsn sac"] },
    { key: "sale_rate", label: "Sale rate", help: "Optional, before GST.", aliases: ["selling rate", "sales rate", "sell rate", "mrp"] },
    { key: "purchase_rate", label: "Purchase rate", help: "Optional, before GST.", aliases: ["buying rate", "cost", "cost rate"] },
    { key: "gst_rate", label: "GST %", help: "Optional. For example 0, 5, 12, 18, 28.", aliases: ["gst", "gst rate", "tax rate"] },
    { key: "track_stock", label: "Track stock", help: "Yes or No. Services cannot track stock.", aliases: ["affects inventory", "inventory", "stock"] },
    { key: "opening_qty", label: "Opening quantity", help: "Only with Track stock = Yes.", aliases: ["opening qty", "qty"] },
    { key: "opening_amount", label: "Opening amount", help: "Only with Track stock = Yes. The value of the opening quantity.", aliases: ["opening value", "opening balance"] },
  ], examples: [["Television 43 inch", "Product", "Electronics", "TV43", "Pcs", "8528", 28000, 24000, 18, "Yes", 5, 120000], ["Repair service", "Service", "Services", "", "Job", "9987", 500, "", 18, "No", "", ""]] },
  entries: { title: "Accounting entries", blurb: "Add many journal entries, receipts and payments at once. One entry can have several lines.", columns: [
    { key: "ref", label: "Ref", required: true, help: "Any label. Lines with the same Ref belong to one entry.", aliases: ["reference", "entry no", "entry ref", "voucher ref", "entry"] },
    { key: "date", label: "Date", required: true, help: "For example 31-03-2027.", aliases: ["entry date", "txn date", "voucher date"] },
    { key: "type", label: "Type", help: "Journal, Receipt or Payment. Blank means Journal.", aliases: ["voucher type", "entry type"] },
    { key: "voucher_no", label: "Voucher no", help: "Optional. Blank means it is numbered automatically.", aliases: ["voucher number", "number"] },
    { key: "ledger", label: "Ledger", required: true, help: "The exact name of an existing ledger (see the Lists sheet).", aliases: ["ledger name", "account", "account name"] },
    { key: "debit", label: "Debit", help: "An amount, or leave blank.", aliases: ["dr", "debit amount"] },
    { key: "credit", label: "Credit", help: "An amount, or leave blank.", aliases: ["cr", "credit amount"] },
    { key: "narration", label: "Narration", help: "Optional.", aliases: ["remarks", "description", "particulars", "note"] },
  ], examples: [["E1", "31-03-2027", "Journal", "", "Shop Rent", 5000, "", "Rent for March"], ["E1", "31-03-2027", "Journal", "", "Cash", "", 5000, "Rent for March"], ["R1", "02-04-2027", "Receipt", "", "Cash", 2000, "", "Received from Ravi"], ["R1", "02-04-2027", "Receipt", "", "Ravi Traders", "", 2000, "Received from Ravi"]] },
};

/** Finds the heading row and the column of every field. Returns the data rows with their Excel row numbers. */
export function parseSheet(typeKey, aoa) {
  const spec = IMPORT_TYPES[typeKey]; const rows = (aoa || []).map((r) => (Array.isArray(r) ? r : []));
  let h = -1, map = {};
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const cells = rows[i].map(labelKey); const m = {};
    for (const c of spec.columns) { const names = [labelKey(c.label), c.key.replace(/_/g, " "), ...(c.aliases || []).map(labelKey)]; const idx = cells.findIndex((x) => x && names.includes(x)); if (idx >= 0) m[c.key] = idx; }
    if (spec.columns.filter((c) => c.required).every((c) => m[c.key] !== undefined)) { h = i; map = m; break; }
  }
  if (h < 0) return { rows: [], error: `Could not find the column headings. The first rows must contain: ${spec.columns.filter((c) => c.required).map((c) => c.label).join(", ")}. Use the downloaded template.` };
  const out = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i]; if (!r.some((c) => nz(c) !== "")) continue;
    const cells = {}; for (const [k, idx] of Object.entries(map)) cells[k] = r[idx];
    out.push({ rowNo: i + 1, cells });
  }
  if (out.length > MAX_ROWS) return { rows: [], error: `This file has ${out.length} rows. Please upload at most ${MAX_ROWS} at a time.` };
  if (!out.length) return { rows: [], error: "The file has the headings but no rows under them." };
  return { rows: out, error: null };
}

const lev = (a, b) => { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let prev = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } return prev[n]; };
/** "Did you mean…": a name that starts with or contains what was typed, otherwise the nearest spelling (a typo or two away). */
const suggest = (value, list) => {
  const v = lc(value); if (!v) return null;
  const r = rankOptions(list.map((x) => ({ id: x, label: x })), value, 1); if (r.length) return r[0].label;
  let best = null, bd = Infinity; for (const x of list) { const d = lev(v, lc(x)); if (d < bd) { bd = d; best = x; } }
  return best !== null && bd <= Math.max(2, Math.floor(v.length * 0.34)) ? best : null;
};
const num = (v) => { if (nz(v) === "") return { empty: true, value: 0 }; const m = parseMoney(v); const t = String(v).replace(/[₹,\s]|rs\.?/gi, ""); return { value: m.value, bad: Number.isNaN(parseFloat(t.replace(/^\(|\)$/g, "").replace(/^-/, ""))), neg: !!m.neg || /^-/.test(t) }; };
const yes = (v) => ["yes", "y", "true", "1"].includes(lc(v)); const no = (v) => ["no", "n", "false", "0", ""].includes(lc(v));
const finish = (items, errors) => ({ items, errors: errors.sort((a, b) => a.row - b.row), summary: { total: items.length, ready: items.filter((x) => x.status === "ok").length, duplicates: items.filter((x) => x.status === "duplicate").length, errors: items.filter((x) => x.status === "error").length } });

const GROUPS_FOR_OTHER = LEDGER_GROUPS.filter((g) => !["sundry_debtors", "sundry_creditors"].includes(g.key));
function validateLedgers(rows, ctx) {
  const errors = [], items = []; const err = (row, column, message, list) => { errors.push({ row, column, message }); list.push(message); };
  const existing = new Map(ctx.ledgers.map((l) => [lc(l.name), l]));
  const mobiles = new Map(ctx.ledgers.filter((l) => (l.kind === "customer" || l.kind === "vendor") && l.mobile).map((l) => [String(l.mobile).replace(/\D/g, ""), l]));
  const seenName = new Map(), seenMobile = new Map();
  for (const { rowNo, cells: c } of rows) {
    const e = []; const name = nz(c.name);
    if (!name) err(rowNo, "Name", "Name is missing.", e); else if (name.length > 120) err(rowNo, "Name", "Name is too long (120 letters at most).", e);
    const t = lc(c.type); const kind = ["customer", "debtor", "client", "buyer"].includes(t) ? "customer" : ["vendor", "supplier", "creditor", "seller"].includes(t) ? "vendor" : ["other", "ledger", "account"].includes(t) ? "other" : null;
    if (!nz(c.type)) err(rowNo, "Type", "Type is missing. Write Customer, Vendor or Other.", e); else if (!kind) err(rowNo, "Type", `Type must be Customer, Vendor or Other (found "${nz(c.type)}").`, e);
    let group_key = kind === "customer" ? "sundry_debtors" : kind === "vendor" ? "sundry_creditors" : "";
    if (kind === "other") {
      const g = lc(c.group);
      if (!g) err(rowNo, "Group", "Group is needed for an Other ledger, for example Bank Accounts or Indirect Expenses.", e);
      else { const f = GROUPS_FOR_OTHER.find((x) => lc(x.name) === g || x.key === g.replace(/ /g, "_")); if (f) group_key = f.key; else if (["sundry debtors", "sundry creditors", "sundry_debtors", "sundry_creditors"].includes(g)) err(rowNo, "Group", "Use Type = Customer or Vendor for debtors and creditors.", e); else { const s = suggest(nz(c.group), GROUPS_FOR_OTHER.map((x) => x.name)); err(rowNo, "Group", `"${nz(c.group)}" is not an account group.${s ? ` Did you mean "${s}"?` : ""}`, e); } }
    }
    const mobile = String(c.mobile ?? "").replace(/\D/g, "");
    if (kind === "customer" || kind === "vendor") {
      if (!mobile) err(rowNo, "Mobile", "Mobile is needed for customers and vendors.", e);
      else if (mobile.length < 10 || mobile.length > 13) err(rowNo, "Mobile", `Mobile "${nz(c.mobile)}" should have 10 digits.`, e);
      else if (mobiles.has(mobile) && lc(mobiles.get(mobile).name) !== lc(name)) err(rowNo, "Mobile", `This mobile number is already used by ${mobiles.get(mobile).name}.`, e);
      else if (seenMobile.has(mobile)) err(rowNo, "Mobile", `This mobile number is also on row ${seenMobile.get(mobile)} of this file.`, e);
    }
    const email = nz(c.email); if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) err(rowNo, "Email", `"${email}" does not look like an email address.`, e);
    const gstin = nz(c.gstin).toUpperCase(); let gv = null; if (gstin) { gv = validateGstin(gstin); if (!gv.valid) err(rowNo, "GSTIN", `GSTIN ${gv.reason}`, e); }
    const pan = nz(c.pan).toUpperCase(); if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) err(rowNo, "PAN", `PAN "${pan}" should look like ABCDE1234F.`, e);
    let state = nz(c.state); if (state) { const f = INDIAN_STATES.find((s) => lc(s) === lc(state)); if (f) state = f; else { const s = suggest(state, INDIAN_STATES); err(rowNo, "State", `"${state}" is not a state name.${s ? ` Did you mean "${s}"?` : ""}`, e); } } else if (gv && gv.valid) state = gv.state;
    const ob = num(c.opening_balance); if (!ob.empty && (ob.bad || ob.neg)) err(rowNo, "Opening balance", ob.neg ? "Opening balance cannot be negative. Use the Dr/Cr column." : `Opening balance "${nz(c.opening_balance)}" is not a number.`, e);
    let side = lc(c.opening_side); side = ["dr", "debit", "d"].includes(side) ? "Dr" : ["cr", "credit", "c"].includes(side) ? "Cr" : "";
    if (nz(c.opening_side) && !side) err(rowNo, "Dr/Cr", `Dr/Cr must be Dr or Cr (found "${nz(c.opening_side)}").`, e);
    if (!side) side = kind === "customer" ? "Dr" : kind === "vendor" ? "Cr" : "";
    if (!ob.empty && !ob.bad && ob.value > 0 && !side) err(rowNo, "Dr/Cr", "Say whether the opening balance is Dr or Cr.", e);
    let status = "ok", note = "";
    if (name && seenName.has(lc(name))) err(rowNo, "Name", `"${name}" is also on row ${seenName.get(lc(name))} of this file.`, e);
    if (e.length) status = "error"; else if (existing.has(lc(name))) { status = "duplicate"; note = "Already in OONE, so it is skipped."; }
    if (name && !seenName.has(lc(name))) seenName.set(lc(name), rowNo); if (mobile && !seenMobile.has(mobile)) seenMobile.set(mobile, rowNo);
    items.push({ rowNos: [rowNo], status, note, errors: e, label: name || `Row ${rowNo}`, detail: [kind === "customer" ? "Customer" : kind === "vendor" ? "Vendor" : group_key ? groupInfo(group_key).name : "", state].filter(Boolean).join(" · "),
      data: status === "error" ? null : { name, kind, group_key, mobile, email, gstin, pan, state, city: nz(c.city), opening_balance: ob.empty ? 0 : round2(ob.value), opening_side: side || "Dr", gst_type: gstin ? "registered" : "unregistered", country: "India" } });
  }
  return finish(items, errors);
}

function validateProducts(rows, ctx) {
  const errors = [], items = []; const err = (row, column, message, list) => { errors.push({ row, column, message }); list.push(message); };
  const byName = new Map(ctx.items.map((i) => [lc(i.name), i])); const byCode = new Map(ctx.items.filter((i) => nz(i.item_code)).map((i) => [lc(i.item_code), i]));
  const seenName = new Map(), seenCode = new Map();
  for (const { rowNo, cells: c } of rows) {
    const e = []; const name = nz(c.name); if (!name) err(rowNo, "Name", "Name is missing.", e);
    const t = lc(c.type); const item_type = !t || ["product", "goods", "item"].includes(t) ? "product" : ["service", "services"].includes(t) ? "service" : null; if (!item_type) err(rowNo, "Type", `Type must be Product or Service (found "${nz(c.type)}").`, e);
    const code = nz(c.item_code);
    if (code && byCode.has(lc(code)) && lc(byCode.get(lc(code)).name) !== lc(name)) err(rowNo, "Item code", `Item code "${code}" is already used by ${byCode.get(lc(code)).name}.`, e);
    else if (code && seenCode.has(lc(code))) err(rowNo, "Item code", `Item code "${code}" is also on row ${seenCode.get(lc(code))} of this file.`, e);
    const hsn = String(c.hsn_sac ?? "").replace(/\s/g, ""); if (hsn && !/^\d{4,8}$/.test(hsn)) err(rowNo, "HSN/SAC", `HSN/SAC "${hsn}" should be 4 to 8 digits.`, e);
    const money = (key, label) => { const n = num(c[key]); if (!n.empty && (n.bad || n.neg)) { err(rowNo, label, n.neg ? `${label} cannot be negative.` : `${label} "${nz(c[key])}" is not a number.`, e); return 0; } return n.empty ? 0 : round2(n.value); };
    const sale = money("sale_rate", "Sale rate"), purchase = money("purchase_rate", "Purchase rate"), qty = money("opening_qty", "Opening quantity"), amount = money("opening_amount", "Opening amount");
    const g = num(c.gst_rate); let gst = 0; if (!g.empty) { if (g.bad || g.neg || g.value > 100) err(rowNo, "GST %", `GST % "${nz(c.gst_rate)}" should be a number between 0 and 100.`, e); else gst = g.value; }
    const trackWord = lc(c.track_stock); let track = false; if (yes(trackWord)) track = true; else if (!no(trackWord)) err(rowNo, "Track stock", `Track stock must be Yes or No (found "${nz(c.track_stock)}").`, e);
    if (track && item_type === "service") err(rowNo, "Track stock", "A service cannot track stock. Set Track stock to No.", e);
    if (!track && (qty > 0 || amount > 0)) err(rowNo, "Opening quantity", "Set Track stock to Yes to give an opening quantity or amount.", e);
    if (name && seenName.has(lc(name))) err(rowNo, "Name", `"${name}" is also on row ${seenName.get(lc(name))} of this file.`, e);
    let status = "ok", note = ""; if (e.length) status = "error"; else if (byName.has(lc(name))) { status = "duplicate"; note = "Already in OONE, so it is skipped."; }
    if (name && !seenName.has(lc(name))) seenName.set(lc(name), rowNo); if (code && !seenCode.has(lc(code))) seenCode.set(lc(code), rowNo);
    items.push({ rowNos: [rowNo], status, note, errors: e, label: name || `Row ${rowNo}`, detail: [item_type === "service" ? "Service" : "Product", nz(c.group), code ? `#${code}` : ""].filter(Boolean).join(" · "),
      data: status === "error" ? null : { name, item_type, group_name: nz(c.group) || null, item_code: code, unit: nz(c.unit), hsn_sac: hsn, sale_rate: sale, purchase_rate: purchase, gst_rate: gst, affects_inventory: track, opening_qty: track ? qty : 0, opening_amount: track ? amount : 0 } });
  }
  return finish(items, errors);
}

export const entryKey = (e) => `${e.ref}|${e.vdate ?? e.date}|${e.vtype}|${e.lines.map((l) => `${l.ledgerId}:${l.debit}:${l.credit}`).sort().join(",")}|${lc(e.narration)}`;
function validateEntries(rows, ctx) {
  const errors = [], items = []; const err = (row, column, message, list) => { errors.push({ row, column, message }); list.push({ row, message }); };
  const byName = new Map(); const dupNames = new Set();
  for (const l of ctx.ledgers) { const k = lc(l.name); if (byName.has(k)) dupNames.add(k); byName.set(k, l); }
  const names = ctx.ledgers.map((l) => l.name);
  const existingKeys = new Set(ctx.vouchers.map((v) => v.meta?.import_key).filter(Boolean));
  const existingNos = new Set(ctx.vouchers.map((v) => `${v.vtype}|${lc(v.voucher_no)}`));
  const groups = new Map(); const order = [];
  for (const r of rows) { const ref = nz(r.cells.ref); const k = ref || `__noref_${r.rowNo}`; if (!groups.has(k)) { groups.set(k, []); order.push(k); } groups.get(k).push(r); }
  const seenNos = new Map();
  for (const k of order) {
    const list = groups.get(k); const e = []; const ref = k.startsWith("__noref_") ? "" : k;
    if (!ref) err(list[0].rowNo, "Ref", "Ref is missing. Lines of one entry must share the same Ref.", e);
    const lines = []; let date = null, vtype = null, voucherNo = "", narration = "";
    for (const { rowNo, cells: c } of list) {
      const d = parseLooseDate(c.date);
      if (nz(c.date) === "") err(rowNo, "Date", "Date is missing.", e); else if (!d) err(rowNo, "Date", `Date "${nz(c.date)}" is not a valid date. Write it like 31-03-2027.`, e);
      else if (date && d !== date) err(rowNo, "Date", `All lines of entry ${ref} must have the same date (the first line has ${date.split("-").reverse().join("-")}).`, e); else date = d;
      const tw = lc(c.type); const vt = !tw || tw === "journal" ? "journal" : tw === "receipt" ? "receipt" : tw === "payment" ? "payment" : null;
      if (!vt) err(rowNo, "Type", `Type must be Journal, Receipt or Payment (found "${nz(c.type)}").`, e); else if (vtype && vt !== vtype) err(rowNo, "Type", `All lines of entry ${ref} must have the same Type.`, e); else vtype = vt;
      const vn = nz(c.voucher_no); if (vn) { if (voucherNo && vn !== voucherNo) err(rowNo, "Voucher no", `All lines of entry ${ref} must have the same Voucher no.`, e); else voucherNo = vn; }
      if (nz(c.narration) && !narration) narration = nz(c.narration);
      const ln = lc(c.ledger); let ledger = null;
      if (!ln) err(rowNo, "Ledger", "Ledger is missing.", e);
      else if (dupNames.has(ln)) err(rowNo, "Ledger", `More than one ledger is called "${nz(c.ledger)}". Rename one of them first.`, e);
      else if (!byName.has(ln)) { const s = suggest(nz(c.ledger), names); err(rowNo, "Ledger", `There is no ledger called "${nz(c.ledger)}".${s ? ` Did you mean "${s}"?` : ""}`, e); } else ledger = byName.get(ln);
      const dr = num(c.debit), cr = num(c.credit); let bad = false;
      for (const [n, label, raw] of [[dr, "Debit", c.debit], [cr, "Credit", c.credit]]) if (!n.empty && (n.bad || n.neg)) { err(rowNo, label, n.neg ? `${label} cannot be negative.` : `${label} "${nz(raw)}" is not a number.`, e); bad = true; }
      if (!bad) {
        if (dr.value > 0 && cr.value > 0) err(rowNo, "Debit", "A line is either a debit or a credit, not both.", e);
        else if (!(dr.value > 0) && !(cr.value > 0)) err(rowNo, "Debit", "Enter a Debit or a Credit amount.", e);
        else if (ledger) lines.push({ ledgerId: ledger.id, ledger, debit: round2(dr.value), credit: round2(cr.value), narration: nz(c.narration) || null, rowNo });
      }
    }
    const sumD = round2(lines.reduce((s, l) => s + l.debit, 0)), sumC = round2(lines.reduce((s, l) => s + l.credit, 0));
    if (!e.length) {
      if (lines.length < 2) err(list[0].rowNo, "Ref", `Entry ${ref} needs at least two lines.`, e);
      else if (Math.abs(sumD - sumC) > 0.005) err(list[0].rowNo, "Debit", `Entry ${ref} does not balance: debits ${sumD}, credits ${sumC} (difference ${round2(Math.abs(sumD - sumC))}).`, e);
      else if (vtype === "receipt" || vtype === "payment") {
        const dl = lines.filter((l) => l.debit > 0), cl = lines.filter((l) => l.credit > 0);
        const cb = (l) => CASHBANK.includes(l.ledger.group_key);
        const okShape = lines.length === 2 && dl.length === 1 && cl.length === 1 && (vtype === "receipt" ? cb(dl[0]) && !cb(cl[0]) : cb(cl[0]) && !cb(dl[0]));
        if (!okShape) err(list[0].rowNo, "Type", vtype === "receipt" ? `A Receipt needs exactly two lines: Debit a Cash or Bank ledger and Credit the party (entry ${ref}).` : `A Payment needs exactly two lines: Debit the party and Credit a Cash or Bank ledger (entry ${ref}).`, e);
      }
    }
    if (!e.length && voucherNo) {
      const nk = `${vtype}|${lc(voucherNo)}`;
      if (existingNos.has(nk)) err(list[0].rowNo, "Voucher no", `Voucher no ${voucherNo} is already used.`, e); else if (seenNos.has(nk)) err(list[0].rowNo, "Voucher no", `Voucher no ${voucherNo} is also used by entry ${seenNos.get(nk)} in this file.`, e);
    }
    let status = "ok", note = "", data = null;
    if (e.length) status = "error";
    else {
      data = { ref, vtype, vdate: date, voucher_no: voucherNo, narration, total: sumD, lines: lines.map(({ ledgerId, debit, credit, narration: n }) => ({ ledgerId, debit, credit, narration: n })), party_ledger_id: vtype === "receipt" ? lines.find((l) => l.credit > 0).ledgerId : vtype === "payment" ? lines.find((l) => l.debit > 0).ledgerId : null, cash_bank_ledger_id: vtype === "receipt" ? lines.find((l) => l.debit > 0).ledgerId : vtype === "payment" ? lines.find((l) => l.credit > 0).ledgerId : null };
      data.key = entryKey(data);
      if (existingKeys.has(data.key)) { status = "duplicate"; note = "Already imported earlier, so it is skipped."; }
      if (voucherNo) seenNos.set(`${vtype}|${lc(voucherNo)}`, ref);
    }
    items.push({ rowNos: list.map((x) => x.rowNo), status, note, errors: e.map((x) => x.message), label: ref ? `${ref} · ${date ? date.split("-").reverse().join("-") : ""} · ${vtype ? vtype[0].toUpperCase() + vtype.slice(1) : ""}` : `Row ${list[0].rowNo}`, detail: `${lines.length} line${lines.length === 1 ? "" : "s"} · ₹${sumD}`, data });
  }
  return finish(items, errors);
}

/** Reads the rows of an uploaded sheet and checks every one. ctx = { ledgers, items, vouchers }. */
export function analyzeImport(typeKey, aoa, ctx) {
  const parsed = parseSheet(typeKey, aoa); if (parsed.error) return { error: parsed.error, items: [], errors: [], summary: { total: 0, ready: 0, duplicates: 0, errors: 0 } };
  const c = { ledgers: ctx.ledgers || [], items: ctx.items || [], vouchers: ctx.vouchers || [] };
  const r = typeKey === "ledgers" ? validateLedgers(parsed.rows, c) : typeKey === "products" ? validateProducts(parsed.rows, c) : validateEntries(parsed.rows, c);
  return { ...r, error: null };
}

/** The downloadable template: Instructions, an empty Data sheet with the headings, and Lists to copy names from. */
export function buildTemplate(typeKey, ctx = {}) {
  const spec = IMPORT_TYPES[typeKey]; const star = (c) => (c.required ? `${c.label} *` : c.label);
  const instructions = [[`${spec.title} — import template`], [], ["How to use"], ["1. Fill in the Data sheet, one row per line, under the headings. Columns marked * are required."], ["2. Do not change the headings. You can delete the columns you do not need, except the required ones."], ["3. Save the file, then upload it in OONE (Import). OONE checks every row and shows what to fix before anything is saved."], ["4. If some rows have errors, correct them and upload again. Rows that were already imported are skipped, so nothing is added twice."], [],
    ["Column", "Required?", "What to enter"], ...spec.columns.map((c) => [c.label, c.required ? "Yes" : "No", c.help]), [], ["Example rows (do not copy these into Data unless you want them)"], spec.columns.map((c) => c.label), ...spec.examples];
  const lists = [];
  if (typeKey === "ledgers") { lists.push(["Account groups (for Type = Other)", "", "States"]); const gl = GROUPS_FOR_OTHER.map((x) => x.name); const n = Math.max(gl.length, INDIAN_STATES.length); for (let i = 0; i < n; i++) lists.push([gl[i] || "", "", INDIAN_STATES[i] || ""]); }
  if (typeKey === "products") { lists.push(["Units", "", "Existing groups"]); const gs = [...new Set((ctx.items || []).map((i) => i.group_name).filter(Boolean))].sort(); const n = Math.max(UNITS.length, gs.length); for (let i = 0; i < n; i++) lists.push([UNITS[i] || "", "", gs[i] || ""]); }
  if (typeKey === "entries") { lists.push(["Ledger name", "Group"]); [...(ctx.ledgers || [])].sort((a, b) => a.name.localeCompare(b.name)).forEach((l) => lists.push([l.name, l.kind === "customer" ? "Customer" : l.kind === "vendor" ? "Vendor" : groupInfo(l.group_key).name])); lists.push([], ["Types: Journal, Receipt, Payment"]); }
  return { Instructions: instructions, Data: [spec.columns.map(star)], Lists: lists };
}

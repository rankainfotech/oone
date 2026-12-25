// Who may do what. Pure code, shared by the Users screen, the menu and the buttons. The database enforces the same rules.
export const ACTIONS = ["view", "create", "edit", "delete"];
const VCED = ACTIONS;
export const MODULES = [
  { key: "dashboard", label: "Dashboard", note: "Shows the whole business, so it also lets the person read everything", actions: ["view"] },
  { key: "sales", label: "Sales", note: "Invoices, credit notes, other income", actions: VCED },
  { key: "purchases", label: "Purchases", note: "Purchase bills, debit notes, expenses", actions: VCED },
  { key: "payments", label: "Payments & Receipts", note: "Money received and paid", actions: VCED },
  { key: "ledgers", label: "Ledgers", note: "Customers, vendors and accounts (shows bank and capital balances)", actions: VCED },
  { key: "inventory", label: "Products & stock", note: "Products, services and groups", actions: VCED },
  { key: "journal", label: "Journal", note: "Journal entries", actions: VCED },
  { key: "banking", label: "Banking", note: "Bank statements and matching", actions: VCED },
  { key: "timesheets", label: "Timesheets", note: "Time logs", actions: VCED },
  { key: "reports", label: "Reports", note: "All reports including Profit & Loss and the Balance Sheet. Shows the whole business, so it lets the person read everything", actions: ["view"] },
  { key: "import", label: "Import", note: "Bulk import from Excel", actions: ["create"] },
];
export const OWNER_ONLY = ["settings", "profile", "users"];
/** Which permission each menu item needs. */
export const MENU_MODULE = { dashboard: "dashboard", sales: "sales", paymentsReceipts: "payments", purchases: "purchases", ledgers: ["ledgers", "inventory"], journal: "journal", banking: "banking", timesheets: "timesheets", import: "import", reports: "reports" };   // the Ledgers screen also holds Products

/** Same tidying as the database: known modules and actions only; create / edit / delete always include view. */
export function cleanPermissions(p) {
  const out = {};
  for (const m of MODULES) {
    const given = Array.isArray(p?.[m.key]) ? p[m.key] : null; if (!given) continue;
    let acts = ACTIONS.filter((a) => given.includes(a) && m.actions.includes(a));
    if (acts.length && m.key !== "import" && !acts.includes("view")) acts = ["view", ...acts];
    if (acts.length) out[m.key] = acts;
  }
  return out;
}
export function togglePermission(perms, module, action, on) {
  const m = MODULES.find((x) => x.key === module); if (!m || !m.actions.includes(action)) return perms;
  let acts = new Set(perms[module] || []);
  if (on) { acts.add(action); if (action !== "view" && module !== "import") acts.add("view"); }
  else { acts.delete(action); if (action === "view") acts = new Set(); }
  const next = { ...perms }; if (acts.size) next[module] = ACTIONS.filter((a) => acts.has(a)); else delete next[module];
  return next;
}
const all = (actions) => Object.fromEntries(MODULES.map((m) => [m.key, m.actions.filter((a) => actions.includes(a))]).filter(([, a]) => a.length));
export const PRESETS = [
  { key: "sales", name: "Sales staff", note: "Makes sales and takes payments", perms: { sales: ["view", "create", "edit"], payments: ["view", "create"], ledgers: ["view", "create"], inventory: ["view"] } },
  { key: "purchase", name: "Purchase staff", note: "Enters purchases and pays vendors", perms: { purchases: ["view", "create", "edit"], payments: ["view", "create"], ledgers: ["view", "create"], inventory: ["view"] } },
  { key: "inventory", name: "Inventory staff", note: "Looks after products and stock", perms: { inventory: ["view", "create", "edit"], sales: ["view"], purchases: ["view"] } },
  { key: "accountant", name: "Accountant", note: "Everything except deleting and the owner's settings", perms: all(["view", "create", "edit"]) },
  { key: "viewer", name: "View only", note: "Can look at everything, change nothing", perms: all(["view"]) },
];
export const hasModule = (access, module) => !!access && (access.owner || (Array.isArray(access.permissions?.[module]) && access.permissions[module].length > 0));
export const canDo = (access, module, action) => !!access && (access.owner || (Array.isArray(access.permissions?.[module]) && access.permissions[module].includes(action)));
export function summarizePermissions(perms) {
  const parts = MODULES.filter((m) => perms?.[m.key]?.length).map((m) => `${m.label} (${perms[m.key].join(", ")})`);
  return parts.length ? parts.join(" · ") : "Nothing";
}
/** The first menu item a person may open (the dashboard if allowed). */
/** May this person open this menu item? (owner-only items are for the owner; the rest need any permission on one of their areas) */
export const menuAllowed = (access, id) => (OWNER_ONLY.includes(id) ? !!access?.owner : [].concat(MENU_MODULE[id] || []).some((m) => hasModule(access, m)));
export function firstAllowedScreen(access, items) {
  const ok = items.filter((id) => menuAllowed(access, id));
  return ok.includes("dashboard") ? "dashboard" : ok[0] || null;
}
export const STATUS_TEXT = { invited: "Invited — waiting for them to sign in", active: "Active", pending_approval: "Waiting for Super Admin approval", rejected: "Not approved by Super Admin", disabled: "Switched off" };

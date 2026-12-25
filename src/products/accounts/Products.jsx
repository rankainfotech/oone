import React, { useState, useMemo } from "react";
import { Plus, Pencil, Trash2, Package, Search, Check, X } from "lucide-react";
import * as api from "./data";
import { inputCls } from "../../shared";
import { useAccess } from "./AccessContext";
import { mergeGroups, searchItems } from "./calc";

/** Manage groups: create one before it has any product, rename it (its products follow), delete it when it is empty. */
function GroupManager({ groups, businessId, showToast, onChanged }) {
  const [name, setName] = useState(""); const [renaming, setRenaming] = useState(null); const [value, setValue] = useState("");
  const run = async (fn, ok) => { try { await fn(); await onChanged(); if (ok) showToast(ok); return true; } catch (e) { showToast(e.message); return false; } };
  return (
    <div className="border border-gray-200 rounded-lg p-4 mb-5 bg-white" aria-label="Manage groups">
      <h3 className="font-display text-base mb-3">Product &amp; service groups</h3>
      <div className="flex gap-2 mb-3"><input aria-label="New group name" className={inputCls} placeholder="New group, e.g. Electronics" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && run(() => api.createItemGroup(businessId, name), "Group created").then((ok) => ok && setName(""))} />
        <button disabled={!name.trim()} onClick={() => run(() => api.createItemGroup(businessId, name), "Group created").then((ok) => ok && setName(""))} className="bg-black text-white rounded px-4 text-sm font-medium disabled:opacity-40 whitespace-nowrap">Add group</button></div>
      {groups.length === 0 ? <p className="text-sm text-gray-400">No groups yet.</p> : (
        <div className="divide-y divide-gray-100">
          {groups.map((g) => (
            <div key={g.name} className="py-2 flex items-center gap-2 text-sm">
              {renaming === g.name ? (
                <><input autoFocus aria-label={`New name for ${g.name}`} className={inputCls + " !py-1"} value={value} onChange={(e) => setValue(e.target.value)} />
                  <button aria-label="Save new name" onClick={() => run(() => api.renameItemGroup(businessId, g.name, value), "Renamed").then((ok) => ok && setRenaming(null))} className="text-green-700"><Check size={16} /></button>
                  <button aria-label="Cancel rename" onClick={() => setRenaming(null)} className="text-gray-400"><X size={16} /></button></>
              ) : (
                <><span className="flex-1 font-medium">{g.name}</span><span className="text-xs text-gray-400">{g.count} item{g.count === 1 ? "" : "s"}</span>
                  <button aria-label={`Rename ${g.name}`} onClick={() => { setRenaming(g.name); setValue(g.name); }}><Pencil size={13} className="text-gray-400" /></button>
                  <button aria-label={`Delete group ${g.name}`} disabled={g.count > 0} title={g.count > 0 ? "Move or delete its products first" : "Delete this group"} onClick={() => window.confirm(`Delete the group "${g.name}"?`) && run(() => api.deleteItemGroup(businessId, g.name), "Group deleted")} className="disabled:opacity-30"><Trash2 size={13} className="text-gray-400" /></button></>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-gray-400 mt-3">A product belongs to one group. Renaming a group renames it on all its products. A group can be deleted only when no product is in it.</p>
    </div>
  );
}

/** Products & services: search by name, item code or group, filter by group, and manage the groups. */
export default function ProductsTab({ items, groupNames, businessId, showToast, onOpenLightbox, onAdd, onEdit, onDelete, onGroupsChanged }) {
  const { can } = useAccess(); const canAdd = can("inventory", "create"), canEdit = can("inventory", "edit"), canDel = can("inventory", "delete");
  const [q, setQ] = useState(""); const [chip, setChip] = useState("all"); const [managing, setManaging] = useState(false);
  const groups = useMemo(() => mergeGroups(groupNames, items), [groupNames, items]);
  const canon = (n) => groups.find((g) => g.name.toLowerCase() === String(n || "").trim().toLowerCase())?.name || "";
  const matched = useMemo(() => searchItems(items, q), [items, q]);
  const visible = matched.filter((it) => chip === "all" || (chip === "__none" ? !canon(it.group_name) : canon(it.group_name) === chip));
  const ungroupedCount = items.filter((it) => !canon(it.group_name)).length;
  const sections = [...groups.map((g) => g.name), "__none"].map((name) => ({ name, items: visible.filter((it) => (name === "__none" ? !canon(it.group_name) : canon(it.group_name) === name)) }))
    .filter((sec) => sec.items.length > 0 || (!q.trim() && chip === "all" && sec.name !== "__none"));
  const card = (it) => (
    <div key={it.id} className="bg-white rounded-lg border border-gray-200 p-4 flex gap-3">
      {it.image ? <img src={it.image} onClick={() => onOpenLightbox(it.image)} className="w-12 h-12 rounded object-cover cursor-zoom-in" /> : <Package size={28} className="text-gray-300" />}
      <div className="flex-1 min-w-0">
        <div className="flex justify-between"><span className="font-medium text-sm truncate">{it.name}</span><div className="flex gap-2 shrink-0">{canEdit && <button aria-label={`Edit ${it.name}`} onClick={() => onEdit(it)}><Pencil size={13} className="text-gray-400" /></button>}{canDel && <button aria-label={`Delete ${it.name}`} onClick={() => onDelete(it.id)}><Trash2 size={13} className="text-gray-400" /></button>}</div></div>
        <div className="text-xs text-gray-400">{it.item_code ? `#${it.item_code} · ` : ""}{it.item_type} · {it.hsn_sac || "no HSN/SAC"} · GST {it.gst_rate}%{Array.isArray(it.other_taxes) && it.other_taxes.length ? ` + ${it.other_taxes.map((t) => `${t.name} ${t.rate}%`).join(", ")}` : ""}</div>
        {Array.isArray(it.attributes) && it.attributes.length > 0 && <div className="text-xs text-gray-600 mt-0.5">{it.attributes.map((a) => `${a.label}: ${a.value}${a.show ? "" : " (not on bill)"}`).join(" · ")}</div>}
        {it.rfid && <div className="text-xs text-gray-400">RFID: {it.rfid}</div>}
        {it.affects_inventory && <div className="text-xs text-gray-400">Stock: {it.opening_qty} {it.unit}</div>}
      </div>
    </div>
  );
  return (
    <div>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <div className="relative flex-1 min-w-[12rem]"><Search size={15} className="absolute left-3 top-3 text-gray-400" /><input aria-label="Search products" className={inputCls + " !pl-9"} placeholder="Search by name, item code or group…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {canAdd && <button onClick={() => setManaging((m) => !m)} aria-pressed={managing} className="border border-gray-300 rounded px-3 py-2 text-sm hover:border-black">Manage groups</button>}
        {canAdd && <button onClick={onAdd} className="bg-black text-white rounded px-3.5 py-2 text-sm font-medium flex items-center gap-1.5"><Plus size={15} /> Add</button>}
      </div>
      {managing && <GroupManager groups={groups} businessId={businessId} showToast={showToast} onChanged={onGroupsChanged} />}
      {(groups.length > 0 || items.length > 0) && (
        <div className="flex gap-2 flex-wrap mb-4" aria-label="Group filter">
          <button aria-pressed={chip === "all"} onClick={() => setChip("all")} className={`text-xs rounded px-3 py-1.5 border ${chip === "all" ? "bg-black text-white border-black" : "border-gray-300 text-gray-600 hover:border-black"}`}>All ({items.length})</button>
          {groups.map((g) => <button key={g.name} aria-pressed={chip === g.name} onClick={() => setChip(g.name)} className={`text-xs rounded px-3 py-1.5 border ${chip === g.name ? "bg-black text-white border-black" : "border-gray-300 text-gray-600 hover:border-black"}`}>{g.name} ({g.count})</button>)}
          {ungroupedCount > 0 && <button aria-pressed={chip === "__none"} onClick={() => setChip("__none")} className={`text-xs rounded px-3 py-1.5 border ${chip === "__none" ? "bg-black text-white border-black" : "border-gray-300 text-gray-600 hover:border-black"}`}>Ungrouped ({ungroupedCount})</button>}
        </div>
      )}
      {items.length === 0 && groups.length === 0 ? <p className="text-sm text-gray-400 text-center py-10">No products or services yet.</p>
        : visible.length === 0 && (q.trim() || chip !== "all") ? <p className="text-sm text-gray-400 text-center py-10">No product matches{q.trim() ? ` “${q.trim()}”` : ""}.</p> : (
        <div className="space-y-6">
          {sections.map((sec) => (
            <div key={sec.name} aria-label={`Group ${sec.name === "__none" ? "Ungrouped" : sec.name}`}>
              <h3 className="font-display text-base mb-2 flex items-center gap-2">{sec.name === "__none" ? "Ungrouped" : sec.name} <span className="text-xs font-body text-gray-400">{sec.items.length} item{sec.items.length === 1 ? "" : "s"}</span></h3>
              {sec.items.length === 0 ? <p className="text-xs text-gray-400">No products in this group yet.</p> : <div className="grid sm:grid-cols-2 gap-3">{sec.items.map(card)}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

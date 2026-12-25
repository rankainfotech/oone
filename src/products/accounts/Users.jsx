import React, { useState, useEffect } from "react";
import { Trash2, Pencil } from "lucide-react";
import * as api from "./data";
import { inputCls, Field } from "../../shared";
import { Modal } from "./invoiceParts";
import { MODULES, ACTIONS, PRESETS, togglePermission, cleanPermissions, summarizePermissions, STATUS_TEXT } from "./access";

const ACTION_LABEL = { view: "View", create: "Create", edit: "Edit", delete: "Delete" };
/** The grid of what a person may do, module by module. */
export function PermissionGrid({ value, onChange }) {
  return (
    <div className="overflow-x-auto border border-gray-200 rounded-lg">
      <table className="w-full text-sm min-w-[420px]" aria-label="Permissions">
        <thead><tr className="text-left text-xs text-gray-500 bg-gray-50"><th className="py-2 px-3">Area</th>{ACTIONS.map((a) => <th key={a} className="py-2 px-2 text-center">{ACTION_LABEL[a]}</th>)}</tr></thead>
        <tbody>{MODULES.map((m) => (
          <tr key={m.key} className="border-t border-gray-100">
            <td className="py-2 px-3"><div className="font-medium">{m.label}</div><div className="text-[11px] text-gray-400">{m.note}</div></td>
            {ACTIONS.map((a) => <td key={a} className="text-center">{m.actions.includes(a) ? <input type="checkbox" aria-label={`${m.label} ${ACTION_LABEL[a]}`} checked={(value[m.key] || []).includes(a)} onChange={(e) => onChange(togglePermission(value, m.key, a, e.target.checked))} /> : <span className="text-gray-200">—</span>}</td>)}
          </tr>))}</tbody>
      </table>
    </div>
  );
}
function PresetBar({ onPick }) {
  return <div className="flex gap-2 flex-wrap mb-3" aria-label="Quick roles">{PRESETS.map((p) => <button key={p.key} type="button" title={p.note} onClick={() => onPick(p.perms)} className="text-xs border border-gray-300 rounded px-3 py-1.5 hover:border-black">{p.name}</button>)}</div>;
}

/** The owner's list of people with access to this business: invite, change what they may do, switch off, remove. */
export default function UsersScreen({ business, showToast }) {
  const [members, setMembers] = useState(null); const [problem, setProblem] = useState("");
  const [email, setEmail] = useState(""); const [name, setName] = useState(""); const [perms, setPerms] = useState({}); const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const load = async () => { try { setProblem(""); setMembers(await api.fetchMembers(business.id)); } catch (e) { setProblem(e.message); setMembers([]); } };
  useEffect(() => { load(); }, [business.id]);

  const invite = async () => {
    setBusy(true);
    try {
      const status = await api.inviteMember(business.id, email, name, cleanPermissions(perms));
      showToast(status === "pending_approval" ? "Added. Your account already has two users, so the Super Admin must approve this person before they can sign in." : status === "active" ? "Added. They already have an OONE login and can use it now." : `Invited. Ask them to sign up or log in to OONE with ${email.trim().toLowerCase()}.`);
      setEmail(""); setName(""); setPerms({}); await load();
    } catch (e) { showToast(e.message); } finally { setBusy(false); }
  };
  const act = async (fn, ok) => { try { await fn(); if (ok) showToast(ok); await load(); } catch (e) { showToast(e.message); } };
  const saveEdit = () => act(async () => { await api.updateMember(editing.id, cleanPermissions(editing.perms), null); setEditing(null); }, "Saved");

  return (
    <div className="max-w-3xl">
      <h2 className="font-display text-xl mb-1">Users</h2>
      <p className="text-sm text-gray-500 mb-5">People you give access to {business.name}. Each account can have you and one more person. A further person needs the Super Admin's approval. You decide what each person can view, create, edit and delete, and it is enforced in the database, not only hidden on screen.</p>
      {problem && <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-sm mb-4">{problem}</div>}

      <div className="border border-gray-200 rounded-lg p-4 bg-white mb-6" aria-label="Invite a person">
        <h3 className="font-display text-base mb-3">Invite a person</h3>
        <div className="grid sm:grid-cols-2 gap-3 mb-3">
          <Field label="Their e-mail *"><input aria-label="Person e-mail" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></Field>
          <Field label="Their name"><input aria-label="Person name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        </div>
        <div className="text-xs font-medium text-gray-500 mb-1.5">What may they do?</div>
        <PresetBar onPick={setPerms} />
        <PermissionGrid value={perms} onChange={setPerms} />
        <p className="text-[11px] text-gray-400 mt-2">The person signs up or logs in to OONE with this e-mail (it must be confirmed) and then sees only what you allow. Dashboard and Reports show the whole business, so give them carefully.</p>
        <button disabled={busy || !email.trim() || !Object.keys(cleanPermissions(perms)).length} onClick={invite} className="mt-3 bg-black text-white rounded px-5 py-2 text-sm font-medium disabled:opacity-40">{busy ? "Inviting…" : "Invite"}</button>
      </div>

      <h3 className="font-display text-base mb-2">People with access</h3>
      {members === null ? <p className="text-sm text-gray-400">Loading…</p> : members.length === 0 ? <p className="text-sm text-gray-400">Nobody yet. It is just you.</p> : (
        <div className="space-y-2" aria-label="People">
          {members.map((m) => (
            <div key={m.id} className="bg-white border border-gray-200 rounded-lg p-3" data-testid={`member-${m.email}`}>
              <div className="flex justify-between gap-2 flex-wrap">
                <div className="min-w-0"><div className="text-sm font-medium">{m.full_name || m.email}</div><div className="text-xs text-gray-400">{m.full_name ? m.email : ""}</div></div>
                <div className="flex items-center gap-3">
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${m.status === "active" ? "bg-green-100 text-green-800" : m.status === "pending_approval" ? "bg-amber-100 text-amber-800" : m.status === "invited" ? "bg-blue-100 text-blue-800" : "bg-gray-100 text-gray-600"}`}>{STATUS_TEXT[m.status]}</span>
                  <button aria-label={`Change permissions of ${m.email}`} onClick={() => setEditing({ id: m.id, email: m.email, perms: m.permissions || {} })}><Pencil size={14} className="text-gray-400" /></button>
                  {(m.status === "invited" || m.status === "active") && <button className="text-xs text-gray-500 underline" onClick={() => act(() => api.updateMember(m.id, null, false), "Switched off")}>Switch off</button>}
                  {m.status === "disabled" && <button className="text-xs text-blue-700 underline" onClick={() => act(() => api.updateMember(m.id, null, true), "Switched on")}>Switch on</button>}
                  <button aria-label={`Remove ${m.email}`} onClick={() => window.confirm(`Remove ${m.email}? They will lose all access.`) && act(() => api.removeMember(m.id), "Removed")}><Trash2 size={14} className="text-gray-400" /></button>
                </div>
              </div>
              <div className="text-xs text-gray-600 mt-1.5">{summarizePermissions(m.permissions)}</div>
            </div>))}
        </div>)}

      {editing && (
        <Modal title={`What may ${editing.email} do?`} onClose={() => setEditing(null)} wide>
          <PresetBar onPick={(p) => setEditing({ ...editing, perms: p })} />
          <PermissionGrid value={editing.perms} onChange={(p) => setEditing({ ...editing, perms: p })} />
          <button disabled={!Object.keys(cleanPermissions(editing.perms)).length} onClick={saveEdit} className="mt-3 w-full bg-black text-white rounded py-2.5 text-sm font-medium disabled:opacity-40">Save permissions</button>
        </Modal>
      )}
    </div>
  );
}

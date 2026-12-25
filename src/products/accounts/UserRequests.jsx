import React, { useState, useEffect } from "react";
import * as api from "./data";
import { summarizePermissions } from "./access";

/** Super Admin: extra people requested beyond the two a company is allowed. */
export default function UserRequests() {
  const [rows, setRows] = useState(null); const [msg, setMsg] = useState("");
  const load = async () => { try { setRows(await api.fetchPendingMemberRequests()); } catch (e) { setMsg(e.message); setRows([]); } };
  useEffect(() => { load(); }, []);
  const decide = async (id, ok) => { try { await api.decideMember(id, ok); setMsg(ok ? "Approved" : "Rejected"); await load(); } catch (e) { setMsg(e.message); } };
  return (
    <div className="mt-8" aria-label="User requests">
      <h3 className="text-sm font-semibold mb-1">MyAccountsBook: extra user requests</h3>
      <p className="text-xs text-gray-500 mb-3">A company can have the owner and one more person. Anyone beyond that waits here for your decision.</p>
      {msg && <p role="status" className="text-xs text-gray-600 mb-2">{msg}</p>}
      {rows === null ? <p className="text-xs text-gray-400">Loading…</p> : rows.length === 0 ? <p className="text-xs text-gray-400">No requests waiting.</p> : (
        <div className="space-y-2">{rows.map((r) => (
          <div key={r.id} className="border border-gray-200 rounded-lg p-3 flex justify-between gap-3 flex-wrap">
            <div><div className="text-sm"><b>{r.full_name || r.email}</b> <span className="text-gray-500">({r.email})</span></div><div className="text-xs text-gray-500">for {r.acc_businesses?.name || "a business"} · {summarizePermissions(r.permissions)}</div></div>
            <div className="flex gap-2"><button onClick={() => decide(r.id, true)} className="text-xs bg-black text-white rounded px-3 py-1.5">Approve</button><button onClick={() => decide(r.id, false)} className="text-xs border border-gray-300 rounded px-3 py-1.5">Reject</button></div>
          </div>))}</div>)}
    </div>
  );
}

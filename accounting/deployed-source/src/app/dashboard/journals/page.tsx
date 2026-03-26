"use client";

import React, { useState } from "react";
import type { Account, JournalEntry, JournalLine } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { ExportMenu } from "@/components/ui/export-menu";
import { AttachmentPanel } from "@/components/ui/attachment-panel";
import { validateForm } from "@/lib/validate-form";
import { createJournalSchema } from "@/lib/schemas";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, apiPatch, apiGet, type ApiError } from "@/hooks/use-api-client";
import { getTodayISO } from "@/lib/dates";
import { FormField } from "@/components/ui/form-field";

const emptyLine = (): JournalLine => ({ accountCode: "", accountName: "", debit: 0, credit: 0 });

export default function JournalsPage() {
  const { data: entries, setData: setEntries, loading: loadEntries } = useFetch<JournalEntry[]>("/api/journals", []);
  const { data: accounts, loading: loadAccounts } = useFetch<Account[]>("/api/accounts", []);
  const loading = loadEntries || loadAccounts;
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    date: getTodayISO(),
    description: "",
    status: "Draft" as "Draft" | "PendingApproval" | "Posted",
  });
  const [lines, setLines] = useState<JournalLine[]>([emptyLine(), emptyLine()]);

  const totalDebit = lines.reduce((s, l) => s + (l.debit || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + (l.credit || 0), 0);
  const balanced = Math.abs(totalDebit - totalCredit) < 0.005 && totalDebit > 0;

  const updateLine = (idx: number, field: keyof JournalLine, value: string | number) => {
    setLines((prev) => {
      const next = [...prev];
      if (field === "accountCode") {
        const acct = accounts.find((a) => a.code === value);
        next[idx] = { ...next[idx], accountCode: value as string, accountName: acct?.name || "" };
      } else {
        next[idx] = { ...next[idx], [field]: value };
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanced) { setError("Debits must equal Credits"); return; }
    setSaving(true);
    setError("");
    const payload = { ...form, lines };
    const validation = validateForm(createJournalSchema, payload);
    if (!validation.success) {
      setError(Object.values(validation.errors).join("; "));
      setSaving(false);
      return;
    }
    try {
      const newEntry = await apiPost<JournalEntry>("/api/journals", payload);
      setEntries((prev) => [newEntry, ...prev]);
      setShowForm(false);
      setForm({ date: getTodayISO(), description: "", status: "Draft" as "Draft" | "PendingApproval" | "Posted" });
      setLines([emptyLine(), emptyLine()]);
    } catch (err) {
      setError((err as ApiError).message || "Failed to create");
    } finally {
      setSaving(false);
    }
  };

  const postEntry = async (id: string) => {
    await apiPatch(`/api/journals/${id}`, { status: "Posted" });
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, status: "Posted" } : e)));
  };

  const submitForApproval = async (id: string) => {
    try {
      await apiPatch(`/api/journals/${id}`, { status: "PendingApproval" });
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, status: "PendingApproval" } : e)));
    } catch (err) {
      alert((err as ApiError).message || "Failed to submit for approval");
    }
  };

  const approveEntry = async (id: string) => {
    try {
      await apiPatch(`/api/journals/${id}`, { status: "Posted" });
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, status: "Posted" } : e)));
    } catch (err) {
      alert((err as ApiError).message || "Approval failed");
    }
  };

  const rejectEntry = async (id: string) => {
    try {
      await apiPatch(`/api/journals/${id}`, { status: "Draft" });
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, status: "Draft" } : e)));
    } catch (err) {
      alert((err as ApiError).message || "Rejection failed");
    }
  };

  const reverseEntry = async (id: string) => {
    if (!confirm("Create a reversing entry for this posted journal?")) return;
    try {
      const reversed = await apiPost<JournalEntry>(`/api/journals/${id}/reverse`, {});
      setEntries((prev) => [reversed, ...prev.map((e): JournalEntry => e.id === id ? { ...e, status: "Reversed" } : e)]);
    } catch (err) {
      alert((err as ApiError).message || "Reverse failed");
    }
  };

  const loadTemplate = async () => {
    try {
      const templates = await apiGet<{ name: string; description?: string; lines: JournalLine[] }[]>("/api/journal-templates");
      if (templates.length === 0) { alert("No templates saved yet."); return; }
      const name = prompt("Enter template name:\n\nAvailable: " + templates.map((t) => t.name).join(", "));
      if (!name) return;
      const tpl = templates.find((t) => t.name.toLowerCase() === name.toLowerCase());
      if (!tpl) { alert("Template not found."); return; }
      setLines(tpl.lines.map((l: JournalLine) => ({ ...l })));
      setForm({ ...form, description: tpl.description || "" });
      setShowForm(true);
    } catch { /* ignore */ }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Journal Entries</h1>
        <div className="flex items-center gap-2">
          <ExportMenu
            headers={["Date", "Reference", "Description", "Debit (RM)", "Credit (RM)", "Status"]}
            rows={entries.map(je => [je.date, je.reference || "", je.description, je.totalDebit?.toFixed(2) || "0.00", je.totalCredit?.toFixed(2) || "0.00", je.status])}
            filename="journal-entries"
            title="Journal Entries"
          />
          <button
            onClick={loadTemplate}
            className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors"
          >
            From Template
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors"
          >
            {showForm ? "Cancel" : "New Entry"}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-medium text-gray-900">New Journal Entry (Double-Entry)</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Date" type="date" required value={form.date}
              onChange={(v) => setForm({ ...form, date: v })} />
            <div className="sm:col-span-2">
              <FormField label="Description" required value={form.description}
                onChange={(v) => setForm({ ...form, description: v })}
                placeholder="e.g. Monthly rent payment" />
            </div>
          </div>

          {/* Lines */}
          <div className="space-y-2">
            <div className="grid grid-cols-12 gap-2 text-xs font-medium text-gray-600 px-1">
              <div className="col-span-5">Account</div>
              <div className="col-span-3 text-right">Debit (RM)</div>
              <div className="col-span-3 text-right">Credit (RM)</div>
              <div className="col-span-1"></div>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <div className="col-span-5 relative">
                  <input
                    list={`acct-list-${idx}`}
                    value={line.accountCode ? `${line.accountCode} — ${line.accountName}` : ""}
                    onChange={(e) => {
                      const code = e.target.value.split(" — ")[0]?.trim() || "";
                      updateLine(idx, "accountCode", code);
                    }}
                    placeholder="Type account code or name..."
                    className="w-full border border-gray-300 rounded px-2 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400"
                  />
                  <datalist id={`acct-list-${idx}`}>
                    {accounts.map((a) => (
                      <option key={a.code} value={`${a.code} — ${a.name}`} />
                    ))}
                  </datalist>
                </div>
                <input type="number" step="0.01" min="0" value={line.debit || ""}
                  onChange={(e) => updateLine(idx, "debit", parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="col-span-3 border border-gray-300 rounded px-2 py-2 text-sm text-right tabular-nums focus:outline-none focus:ring-1 focus:ring-gray-400" />
                <input type="number" step="0.01" min="0" value={line.credit || ""}
                  onChange={(e) => updateLine(idx, "credit", parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="col-span-3 border border-gray-300 rounded px-2 py-2 text-sm text-right tabular-nums focus:outline-none focus:ring-1 focus:ring-gray-400" />
                <button type="button" onClick={() => lines.length > 2 && setLines(lines.filter((_, i) => i !== idx))}
                  className="col-span-1 text-gray-400 hover:text-red-500 text-center" title="Remove line">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setLines([...lines, emptyLine()])}
              className="text-sm text-gray-600 hover:text-gray-900 underline">+ Add line</button>
          </div>

          {/* Totals */}
          <div className="flex items-center justify-between text-sm border-t border-gray-200 pt-3">
            <div className="flex gap-6">
              <span>Debit: <strong className="tabular-nums">RM {totalDebit.toFixed(2)}</strong></span>
              <span>Credit: <strong className="tabular-nums">RM {totalCredit.toFixed(2)}</strong></span>
              <span className={balanced ? "text-green-600 font-medium" : "text-red-600 font-medium"}>
                {balanced ? "✓ Balanced" : "✗ Not balanced"}
              </span>
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={saving || !balanced}
                onClick={() => setForm({ ...form, status: "Draft" })}
                className="px-4 py-2 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50">
                Save Draft
              </button>
              <button type="submit" disabled={saving || !balanced}
                onClick={() => setForm({ ...form, status: "PendingApproval" })}
                className="px-4 py-2 text-sm border border-amber-300 text-amber-700 rounded hover:bg-amber-50 disabled:opacity-50">
                Submit for Approval
              </button>
              <button type="submit" disabled={saving || !balanced}
                onClick={() => setForm({ ...form, status: "Posted" })}
                className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50">
                {saving ? "Saving..." : "Post"}
              </button>
            </div>
          </div>
        </form>
      )}

      {loading ? <TableSkeleton cols={7} /> : entries.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center text-gray-400">No journal entries yet. Click &quot;New Entry&quot; to create one.</div>
      ) : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Date</Th>
              <Th>Reference</Th>
              <Th>Description</Th>
              <Th align="right">Debit (RM)</Th>
              <Th align="right">Credit (RM)</Th>
              <Th>Status</Th>
              <Th></Th>
            </tr>
          </Thead>
          <Tbody>
            {entries.map((je) => (
              <React.Fragment key={je.id}>
                <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => setExpandedId(expandedId === je.id ? null : je.id ?? null)}>
                  <Td>{je.date}</Td>
                  <Td mono>{je.reference}</Td>
                  <Td>{je.description}</Td>
                  <Td align="right" mono>{je.totalDebit?.toFixed(2)}</Td>
                  <Td align="right" mono>{je.totalCredit?.toFixed(2)}</Td>
                  <Td><StatusBadge status={je.status} /></Td>
                  <Td>
                    <div className="flex gap-2">
                      {je.status === "Draft" && (
                        <>
                          <button onClick={(e) => { e.stopPropagation(); je.id && submitForApproval(je.id); }}
                            className="text-xs text-amber-600 hover:text-amber-800 underline">Submit</button>
                          <button onClick={(e) => { e.stopPropagation(); je.id && postEntry(je.id); }}
                            className="text-xs text-gray-600 hover:text-gray-900 underline">Post</button>
                        </>
                      )}
                      {je.status === "PendingApproval" && (
                        <>
                          <button onClick={(e) => { e.stopPropagation(); je.id && approveEntry(je.id); }}
                            className="text-xs text-green-600 hover:text-green-800 underline">Approve</button>
                          <button onClick={(e) => { e.stopPropagation(); je.id && rejectEntry(je.id); }}
                            className="text-xs text-red-600 hover:text-red-800 underline">Reject</button>
                        </>
                      )}
                      {je.status === "Posted" && (
                        <button onClick={(e) => { e.stopPropagation(); je.id && reverseEntry(je.id); }}
                          className="text-xs text-red-600 hover:text-red-800 underline">Reverse</button>
                      )}
                      <button onClick={(e) => { e.stopPropagation(); setExpandedId(expandedId === je.id ? null : je.id ?? null); }}
                        className="text-xs" title="Attachments">📎</button>
                    </div>
                  </Td>
                </tr>
                {expandedId === je.id && je.id && (
                  <tr><td colSpan={7} className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <AttachmentPanel entityType="journal" entityId={je.id} />
                  </td></tr>
                )}
              </React.Fragment>
            ))}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

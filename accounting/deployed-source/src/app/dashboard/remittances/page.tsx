"use client";

import { useState } from "react";
import type { Remittance, PrincipalId } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, apiPatch, type ApiError } from "@/hooks/use-api-client";
import { getTodayISO } from "@/lib/dates";
import { FormField, FormSelect } from "@/components/ui/form-field";

const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];

export default function RemittancesPage() {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [filterPrincipal, setFilterPrincipal] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchUrl = `/api/remittances?${new URLSearchParams({
    ...(filterPrincipal && { principal: filterPrincipal }),
    ...(filterStatus && { status: filterStatus }),
  }).toString()}`;
  const { data: remittances, setData: setRemittances, loading } = useFetch<Remittance[]>(fetchUrl, [], [filterPrincipal, filterStatus]);

  const [form, setForm] = useState({
    principalId: "" as PrincipalId | "",
    date: getTodayISO(),
    paymentReference: "",
    notes: "",
    items: [] as { debitNoteId: string; policyNumber: string; client: string; grossPremium: number; commissionOffset: number; stampDuty: number; netAmount: number }[],
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.principalId || !form.items.length) {
      setError("Select a principal and add items");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const rem = await apiPost<Remittance>("/api/remittances", form);
      setRemittances((prev) => [rem, ...prev]);
      setShowForm(false);
      setForm({ principalId: "", date: getTodayISO(), paymentReference: "", notes: "", items: [] });
    } catch (err) {
      setError((err as ApiError).message || "Failed to create");
    } finally {
      setSaving(false);
    }
  };

  const totalRemitted = remittances.reduce((s, r) => s + (r.totalNet || 0), 0);
  const prepared = remittances.filter((r) => r.status === "Prepared").length;
  const sent = remittances.filter((r) => r.status === "Sent").length;
  const acknowledged = remittances.filter((r) => r.status === "Acknowledged").length;

  const handleExport = () => {
    exportToCSV(
      ["Reference", "Principal", "Date", "Policies", "Gross", "Commission Offset", "Net", "Status"],
      remittances.map((r) => [r.remittanceNumber, r.principalId, r.date, r.items?.length || 0, r.totalGross || 0, r.totalCommissionOffset || 0, r.totalNet || 0, r.status]),
      "remittances"
    );
  };

  const handleStatusAction = async (id: string, action: "send" | "acknowledge") => {
    setActionLoading(id);
    setError("");
    try {
      const updated = await apiPatch<Remittance>("/api/remittances", { id, action });
      setRemittances((prev) => prev.map((r) => r.id === id ? { ...r, status: updated.status } : r));
    } catch (err) {
      setError((err as ApiError).message || "Action failed");
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Remittances</h1>
        <div className="flex gap-2" data-print-hide>
          <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors">Export CSV</button>
          <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors">
            {showForm ? "Cancel" : "New Remittance"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KpiCard label="Total Remittances" value={remittances.length} />
            <KpiCard label="Prepared" value={prepared} accent="warning" />
            <KpiCard label="Sent" value={sent} accent="default" />
            <KpiCard label="Total Remitted" value={formatCurrency(totalRemitted)} accent="success" />
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-3 items-center" data-print-hide>
        <select value={filterPrincipal} onChange={(e) => setFilterPrincipal(e.target.value)}
          className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400">
          <option value="">All Principals</option>
          {PRINCIPALS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
          className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400">
          <option value="">All Status</option>
          <option value="Prepared">Prepared</option>
          <option value="Sent">Sent</option>
          <option value="Acknowledged">Acknowledged</option>
        </select>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-medium text-gray-900">New Remittance</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormSelect label="Principal" required value={form.principalId}
              onChange={(v) => setForm({ ...form, principalId: v as PrincipalId })}
              options={PRINCIPALS.map((p) => ({ value: p, label: p }))}
              placeholder="Select principal" />
            <FormField label="Date" type="date" required value={form.date}
              onChange={(v) => setForm({ ...form, date: v })} />
            <FormField label="Payment Reference" value={form.paymentReference}
              onChange={(v) => setForm({ ...form, paymentReference: v })}
              placeholder="Bank transfer ref" />
          </div>
          <p className="text-xs text-gray-500">Items: Add debit notes for this remittance via the API. This form creates a remittance header.</p>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50">
              {saving ? "Creating..." : "Create Remittance"}
            </button>
          </div>
        </form>
      )}

      {loading ? <TableSkeleton cols={8} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Reference</Th>
              <Th>Principal</Th>
              <Th>Date</Th>
              <Th align="right">Policies</Th>
              <Th align="right">Gross (RM)</Th>
              <Th align="right">Net (RM)</Th>
              <Th>Status</Th>
              <Th>Action</Th>
            </tr>
          </Thead>
          <Tbody>
            {remittances.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">No remittances yet.</td></tr>
            ) : (
              remittances.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                  <Td className="font-mono">{r.remittanceNumber}</Td>
                  <Td>{r.principalId}</Td>
                  <Td>{r.date}</Td>
                  <Td align="right" mono>{r.items?.length || 0}</Td>
                  <Td align="right" mono>{formatCurrency(r.totalGross)}</Td>
                  <Td align="right" mono>{formatCurrency(r.totalNet)}</Td>
                  <Td><StatusBadge status={r.status} /></Td>
                  <Td>
                    {r.status === "Prepared" && (
                      <button onClick={() => handleStatusAction(r.id!, "send")}
                        disabled={actionLoading === r.id}
                        className="text-xs text-gray-600 hover:text-gray-900 underline disabled:opacity-50">
                        {actionLoading === r.id ? "..." : "Mark Sent"}
                      </button>
                    )}
                    {r.status === "Sent" && (
                      <button onClick={() => handleStatusAction(r.id!, "acknowledge")}
                        disabled={actionLoading === r.id}
                        className="text-xs text-gray-600 hover:text-gray-900 underline disabled:opacity-50">
                        {actionLoading === r.id ? "..." : "Acknowledge"}
                      </button>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

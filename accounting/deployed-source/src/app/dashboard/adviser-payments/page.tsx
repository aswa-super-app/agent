"use client";

import { useState } from "react";
import type { AdviserPayment, AdviserRole, BankCode, PaymentMethod } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, type ApiError } from "@/hooks/use-api-client";
import { getTodayISO } from "@/lib/dates";
import { FormField, FormSelect } from "@/components/ui/form-field";

export default function AdviserPaymentsPage() {
  const { data: payments, setData: setPayments, loading } = useFetch<AdviserPayment[]>("/api/adviser-payments", []);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    adviserName: "",
    adviserRole: "AA" as AdviserRole,
    date: getTodayISO(),
    bankCode: "MBB" as BankCode,
    method: "BankTransfer" as PaymentMethod,
    totalAmount: 0,
    notes: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.adviserName || form.totalAmount <= 0) {
      setError("Adviser name and amount required");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const pay = await apiPost<AdviserPayment>("/api/adviser-payments", {
        ...form,
        items: [{ submissionId: "manual", submissionDate: form.date, principalId: "ASWA", commissionAmount: form.totalAmount }],
      });
      setPayments((prev) => [pay, ...prev]);
      setShowForm(false);
      setForm({ adviserName: "", adviserRole: "AA", date: getTodayISO(), bankCode: "MBB", method: "BankTransfer", totalAmount: 0, notes: "" });
    } catch (err) {
      setError((err as ApiError).message || "Failed to create");
    } finally {
      setSaving(false);
    }
  };

  const totalPaid = payments.reduce((s, p) => s + (p.totalAmount || 0), 0);
  const completed = payments.filter((p) => p.status === "Completed").length;
  const pending = payments.filter((p) => p.status === "Pending").length;

  const handleExport = () => {
    exportToCSV(
      ["Reference", "Adviser", "Role", "Date", "Amount", "Bank", "Status"],
      payments.map((p) => [p.reference, p.adviserName, p.adviserRole, p.date, p.totalAmount || 0, p.bankCode || "MBB", p.status]),
      "adviser-payments"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Adviser Payments</h1>
        <div className="flex gap-2" data-print-hide>
          <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors">Export CSV</button>
          <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors">
            {showForm ? "Cancel" : "New Payment"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KpiCard label="Total Payments" value={payments.length} />
            <KpiCard label="Completed" value={completed} accent="success" />
            <KpiCard label="Pending" value={pending} accent="warning" />
            <KpiCard label="Total Paid" value={formatCurrency(totalPaid)} />
          </>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-medium text-gray-900">New Adviser Payment</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Adviser Name" required value={form.adviserName}
              onChange={(v) => setForm({ ...form, adviserName: v })} />
            <FormSelect label="Role" value={form.adviserRole}
              onChange={(v) => setForm({ ...form, adviserRole: v as AdviserRole })}
              options={[{ value: "AA", label: "AA" }, { value: "FAR", label: "FAR" }]} />
            <FormField label="Date" type="date" required value={form.date}
              onChange={(v) => setForm({ ...form, date: v })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormSelect label="Bank" value={form.bankCode}
              onChange={(v) => setForm({ ...form, bankCode: v as BankCode })}
              options={[{ value: "MBB", label: "MBB Operations" }, { value: "RHB", label: "RHB Client Trust" }]} />
            <FormSelect label="Method" value={form.method}
              onChange={(v) => setForm({ ...form, method: v as PaymentMethod })}
              options={[{ value: "BankTransfer", label: "Bank Transfer" }, { value: "Cheque", label: "Cheque" }, { value: "Cash", label: "Cash" }]} />
            <FormField label="Amount (RM)" type="number" step="0.01" min="0" required
              value={form.totalAmount || ""}
              onChange={(v) => setForm({ ...form, totalAmount: parseFloat(v) || 0 })}
              inputClassName="text-right tabular-nums" />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50">
              {saving ? "Creating..." : "Create Payment"}
            </button>
          </div>
        </form>
      )}

      {loading ? <TableSkeleton cols={7} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Reference</Th>
              <Th>Adviser</Th>
              <Th>Role</Th>
              <Th>Date</Th>
              <Th align="right">Amount (RM)</Th>
              <Th>Bank</Th>
              <Th>Status</Th>
            </tr>
          </Thead>
          <Tbody>
            {payments.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-400">No adviser payments yet.</td></tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                  <Td className="font-mono">{p.reference}</Td>
                  <Td className="text-gray-900">{p.adviserName}</Td>
                  <Td>{p.adviserRole}</Td>
                  <Td>{p.date}</Td>
                  <Td align="right" mono>{formatCurrency(p.totalAmount)}</Td>
                  <Td>{p.bankCode || "MBB"}</Td>
                  <Td><StatusBadge status={p.status} /></Td>
                </tr>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

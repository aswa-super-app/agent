"use client";

import React, { useState } from "react";
import type { Payment, Invoice, PaymentMethod, BankCode } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { getTodayISO } from "@/lib/dates";
import { ExportMenu } from "@/components/ui/export-menu";
import { AttachmentPanel } from "@/components/ui/attachment-panel";
import { validateForm } from "@/lib/validate-form";
import { createPaymentSchema } from "@/lib/schemas";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, type ApiError } from "@/hooks/use-api-client";
import { FormField, FormSelect } from "@/components/ui/form-field";

const METHODS: PaymentMethod[] = ["BankTransfer", "Cash", "Cheque", "Online"];
const METHOD_LABELS: Record<string, string> = { BankTransfer: "Bank Transfer", Cash: "Cash", Cheque: "Cheque", Online: "Online" };
const BANKS: { value: BankCode; label: string }[] = [
  { value: "MBB", label: "MBB — Operations" },
  { value: "RHB", label: "RHB — Client Trust" },
];
const CATEGORIES = ["operating", "premium", "claims"] as const;
type PaymentCategory = typeof CATEGORIES[number];

export default function PaymentsPage() {
  const { data: payments, setData: setPayments, loading: loadPay } = useFetch<Payment[]>("/api/payments", []);
  const { data: invoices, setData: setInvoices, loading: loadInv } = useFetch<Invoice[]>("/api/invoices", []);
  const loading = loadPay || loadInv;
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    date: getTodayISO(),
    fromTo: "",
    method: "BankTransfer" as PaymentMethod,
    amount: 0,
    invoiceId: "",
    notes: "",
    bankCode: "MBB" as BankCode,
    paymentCategory: "operating" as PaymentCategory,
  });

  // Only show outstanding invoices for linking
  const openInvoices = invoices.filter((i) => i.status === "Outstanding" || i.status === "Partial");

  const handleInvoiceSelect = (invoiceId: string) => {
    const inv = invoices.find((i) => i.id === invoiceId);
    if (inv) {
      const remaining = inv.total - (inv.amountPaid || 0);
      setForm({ ...form, invoiceId, fromTo: inv.client, amount: Math.round(remaining * 100) / 100 });
    } else {
      setForm({ ...form, invoiceId: "" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const validation = validateForm(createPaymentSchema, form);
    if (!validation.success) {
      setError(Object.values(validation.errors).join("; "));
      setSaving(false);
      return;
    }
    try {
      const pay = await apiPost<Payment>("/api/payments", form);
      setPayments((prev) => [pay, ...prev]);
      if (form.invoiceId) {
        setInvoices((prev) =>
          prev.map((inv) => {
            if (inv.id === form.invoiceId) {
              const newPaid = (inv.amountPaid || 0) + form.amount;
              return { ...inv, amountPaid: newPaid, status: newPaid >= inv.total ? "Paid" : "Partial" };
            }
            return inv;
          })
        );
      }
      setShowForm(false);
      setForm({ date: getTodayISO(), fromTo: "", method: "BankTransfer", amount: 0, invoiceId: "", notes: "", bankCode: "MBB", paymentCategory: "operating" });
    } catch (err) {
      setError((err as ApiError).message || "Failed to record payment");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Payments</h1>
        <div className="flex gap-2" data-print-hide>
          <ExportMenu
            headers={["Date", "Reference", "From/To", "Method", "Amount", "Invoice", "Status"]}
            rows={payments.map((p) => [p.date, p.reference, p.fromTo, METHOD_LABELS[p.method] || p.method, p.amount || 0, p.invoiceNumber || "", p.status])}
            filename="payments"
            title="Payments"
          />
          <button onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors">
            {showForm ? "Cancel" : "Record Payment"}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-medium text-gray-900">Record Payment</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <FormSelect label="Bank Account" value={form.bankCode}
              onChange={(v) => setForm({ ...form, bankCode: v as BankCode })}
              options={BANKS} />
            <FormSelect label="Category" value={form.paymentCategory}
              onChange={(v) => setForm({ ...form, paymentCategory: v as PaymentCategory })}
              options={CATEGORIES.map((c) => ({ value: c, label: c.charAt(0).toUpperCase() + c.slice(1) }))} />
            <FormSelect label="Link to Invoice (optional)" value={form.invoiceId}
              onChange={handleInvoiceSelect}
              options={[
                { value: "", label: "No linked invoice" },
                ...openInvoices.map((inv) => ({
                  value: inv.id!,
                  label: `${inv.invoiceNumber} — ${inv.client} — RM ${(inv.total - (inv.amountPaid || 0)).toFixed(2)} due`,
                })),
              ]} />
            <FormField label="Date" type="date" required value={form.date}
              onChange={(v) => setForm({ ...form, date: v })} />
            <FormField label="From / To" required value={form.fromTo}
              onChange={(v) => setForm({ ...form, fromTo: v })}
              placeholder="Client or vendor name" />
            <FormSelect label="Method" value={form.method}
              onChange={(v) => setForm({ ...form, method: v as PaymentMethod })}
              options={METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] || m }))} />
            <FormField label="Amount (RM)" type="number" step="0.01" min="0.01" required
              value={form.amount || ""}
              onChange={(v) => setForm({ ...form, amount: parseFloat(v) || 0 })}
              inputClassName="text-right tabular-nums" />
            <FormField label="Notes (optional)" value={form.notes}
              onChange={(v) => setForm({ ...form, notes: v })} />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving || form.amount <= 0}
              className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50">
              {saving ? "Recording..." : "Record Payment"}
            </button>
          </div>
        </form>
      )}

      {loading ? <TableSkeleton cols={7} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Date</Th>
              <Th>Reference</Th>
              <Th>From / To</Th>
              <Th>Bank</Th>
              <Th>Category</Th>
              <Th>Method</Th>
              <Th align="right">Amount (RM)</Th>
              <Th>Invoice</Th>
              <Th>Status</Th>
            </tr>
          </Thead>
          <Tbody>
            {payments.length === 0 ? (
              <tr><td colSpan={9} className="px-4 py-12 text-center text-gray-400">No payments recorded yet.</td></tr>
            ) : (
              payments.map((pay) => (
                <React.Fragment key={pay.id}>
                  <tr className="hover:bg-gray-50 transition-colors cursor-pointer" onClick={() => setExpandedId(expandedId === pay.id ? null : pay.id ?? null)}>
                    <Td>{pay.date}</Td>
                    <Td className="font-mono">{pay.reference}</Td>
                    <Td className="text-gray-900">{pay.fromTo}</Td>
                    <Td><span className="text-xs font-mono">{pay.bankCode || "MBB"}</span></Td>
                    <Td><span className="text-xs capitalize">{pay.paymentCategory || "operating"}</span></Td>
                    <Td className="text-gray-600">{METHOD_LABELS[pay.method] || pay.method}</Td>
                    <Td align="right" mono>{formatCurrency(pay.amount)}</Td>
                    <Td className="font-mono text-xs text-gray-500">{pay.invoiceNumber || "\u2014"}</Td>
                    <Td>
                      <div className="flex gap-2 items-center">
                        <StatusBadge status={pay.status} />
                        <button onClick={(e) => { e.stopPropagation(); setExpandedId(expandedId === pay.id ? null : pay.id ?? null); }}
                          className="text-xs" title="Attachments">📎</button>
                      </div>
                    </Td>
                  </tr>
                  {expandedId === pay.id && pay.id && (
                    <tr><td colSpan={9} className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                      <AttachmentPanel entityType="payment" entityId={pay.id} />
                    </td></tr>
                  )}
                </React.Fragment>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import type { Bill, BillItem, BillStatus, PrincipalId } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { getTodayISO } from "@/lib/dates";
import { ExportMenu } from "@/components/ui/export-menu";
import { AttachmentPanel } from "@/components/ui/attachment-panel";
import { validateForm } from "@/lib/validate-form";
import { createBillSchema } from "@/lib/schemas";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, type ApiError } from "@/hooks/use-api-client";
import { FormField, FormSelect } from "@/components/ui/form-field";

const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];

const emptyItem = (): BillItem => ({ description: "", quantity: 1, unitPrice: 0, amount: 0 });

export default function BillsPage() {
  const { data: bills, setData: setBills, loading } = useFetch<Bill[]>("/api/bills", []);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    vendor: "",
    date: getTodayISO(),
    dueDate: "",
    notes: "",
    tax: 0,
    principalId: "" as PrincipalId | "",
    expenseCode: "5400",
  });
  const [items, setItems] = useState<BillItem[]>([emptyItem()]);
  const [payBill, setPayBill] = useState<Bill | null>(null);
  const [payForm, setPayForm] = useState({ amount: 0, date: getTodayISO(), bankCode: "MBB", method: "BankTransfer", notes: "" });
  const [payingSaving, setPayingSaving] = useState(false);

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const total = subtotal + (form.tax || 0);

  const updateItem = (idx: number, field: keyof BillItem, value: string | number) => {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      next[idx].amount = next[idx].quantity * next[idx].unitPrice;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = { ...form, items, principalId: form.principalId || undefined };
    const validation = validateForm(createBillSchema, payload);
    if (!validation.success) {
      setError(Object.values(validation.errors).join("; "));
      setSaving(false);
      return;
    }
    try {
      const bill = await apiPost<Bill>("/api/bills", payload);
      setBills((prev) => [bill, ...prev]);
      setShowForm(false);
      setForm({ vendor: "", date: getTodayISO(), dueDate: "", notes: "", tax: 0, principalId: "", expenseCode: "5400" });
      setItems([emptyItem()]);
    } catch (err) {
      setError((err as ApiError).message || "Failed to create");
    } finally {
      setSaving(false);
    }
  };

  const outstanding = bills.filter((b) => b.status === "Outstanding" || b.status === "Partial").length;
  const overdue = bills.filter((b) => b.status === "Overdue").length;
  const paid = bills.filter((b) => b.status === "Paid").length;
  const totalAmt = bills.reduce((s, b) => s + (b.total || 0), 0);

  const exportHeaders = ["Bill #", "Vendor", "Date", "Due Date", "Amount", "Paid", "Status", "Expense Code"];
  const exportRows = bills.map((b) => [b.billNumber, b.vendor, b.date, b.dueDate, b.total || 0, b.amountPaid || 0, b.status, b.expenseCode || "5400"] as (string | number)[]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payBill) return;
    setPayingSaving(true);
    setError("");
    try {
      const result = await apiPost<{ newAmountPaid: number; status: BillStatus }>(`/api/bills/${payBill.id}/pay`, payForm);
      setBills((prev) => prev.map((b): Bill => b.id === payBill.id ? { ...b, amountPaid: result.newAmountPaid, status: result.status } : b));
      setPayBill(null);
    } catch (err) {
      setError((err as ApiError).message || "Payment failed");
    } finally {
      setPayingSaving(false);
    }
  };

  const openPayModal = (bill: Bill) => {
    const outstanding = Math.round((bill.total - (bill.amountPaid || 0)) * 100) / 100;
    setPayForm({ amount: outstanding, date: getTodayISO(), bankCode: "MBB", method: "BankTransfer", notes: "" });
    setPayBill(bill);
    setError("");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Bills</h1>
        <div className="flex gap-2" data-print-hide>
          <ExportMenu headers={exportHeaders} rows={exportRows} filename="bills" title="Bills" />
          <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors">
            {showForm ? "Cancel" : "New Bill"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KpiCard label="Outstanding" value={outstanding} accent="warning" />
            <KpiCard label="Overdue" value={overdue} accent={overdue > 0 ? "danger" : "default"} />
            <KpiCard label="Paid" value={paid} accent="success" />
            <KpiCard label="Total" value={formatCurrency(totalAmt)} />
          </>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-medium text-gray-900">New Bill</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Vendor" required value={form.vendor}
              onChange={(v) => setForm({ ...form, vendor: v })} />
            <FormField label="Bill Date" type="date" required value={form.date}
              onChange={(v) => setForm({ ...form, date: v })} />
            <FormField label="Due Date" type="date" required value={form.dueDate}
              onChange={(v) => setForm({ ...form, dueDate: v })} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormSelect label="Principal (optional, for insurer bills)" value={form.principalId}
              onChange={(v) => setForm({ ...form, principalId: v as PrincipalId })}
              options={[
                { value: "", label: "None (operating expense)" },
                ...PRINCIPALS.map((p) => ({ value: p, label: p })),
              ]} />
            <FormSelect label="Expense GL Code" value={form.expenseCode}
              onChange={(v) => setForm({ ...form, expenseCode: v })}
              options={[
                { value: "5100", label: "5100 - Rent & Utilities" },
                { value: "5200", label: "5200 - Office Supplies" },
                { value: "5300", label: "5300 - Professional Fees" },
                { value: "5400", label: "5400 - General & Administrative" },
                { value: "5500", label: "5500 - Insurance" },
                { value: "5600", label: "5600 - Depreciation" },
              ]} />
          </div>

          {/* Line items */}
          <div className="space-y-2">
            <div className="grid grid-cols-12 gap-2 text-xs font-medium text-gray-600 px-1">
              <div className="col-span-5">Description</div>
              <div className="col-span-2 text-right">Qty</div>
              <div className="col-span-2 text-right">Unit Price</div>
              <div className="col-span-2 text-right">Amount</div>
              <div className="col-span-1"></div>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input value={item.description} onChange={(e) => updateItem(idx, "description", e.target.value)}
                  placeholder="Description"
                  className="col-span-5 border border-gray-300 rounded px-2 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
                <input type="number" min="1" value={item.quantity}
                  onChange={(e) => updateItem(idx, "quantity", parseInt(e.target.value) || 1)}
                  className="col-span-2 border border-gray-300 rounded px-2 py-2 text-sm text-right tabular-nums focus:outline-none focus:ring-1 focus:ring-gray-400" />
                <input type="number" step="0.01" min="0" value={item.unitPrice || ""}
                  onChange={(e) => updateItem(idx, "unitPrice", parseFloat(e.target.value) || 0)}
                  placeholder="0.00"
                  className="col-span-2 border border-gray-300 rounded px-2 py-2 text-sm text-right tabular-nums focus:outline-none focus:ring-1 focus:ring-gray-400" />
                <div className="col-span-2 flex items-center justify-end text-sm tabular-nums text-gray-700">
                  {(item.quantity * item.unitPrice).toFixed(2)}
                </div>
                <button type="button" onClick={() => items.length > 1 && setItems(items.filter((_, i) => i !== idx))}
                  className="col-span-1 text-gray-400 hover:text-red-500 text-center" title="Remove">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setItems([...items, emptyItem()])}
              className="text-sm text-gray-600 hover:text-gray-900 underline">+ Add line</button>
          </div>

          <div className="flex justify-end space-y-1 text-sm">
            <div className="w-64 space-y-1">
              <div className="flex justify-between"><span className="text-gray-600">Subtotal</span><span className="tabular-nums">RM {subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between items-center">
                <span className="text-gray-600">Tax (RM)</span>
                <input type="number" step="0.01" min="0" value={form.tax || ""}
                  onChange={(e) => setForm({ ...form, tax: parseFloat(e.target.value) || 0 })}
                  className="w-24 border border-gray-300 rounded px-2 py-1 text-sm text-right tabular-nums focus:outline-none focus:ring-1 focus:ring-gray-400" />
              </div>
              <div className="flex justify-between font-semibold border-t border-gray-200 pt-1">
                <span>Total</span><span className="tabular-nums">RM {total.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving || total <= 0}
              className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50">
              {saving ? "Creating..." : "Create Bill"}
            </button>
          </div>
        </form>
      )}

      {loading ? <TableSkeleton cols={8} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Bill #</Th>
              <Th>Vendor</Th>
              <Th>Date</Th>
              <Th>Due Date</Th>
              <Th align="right">Amount (RM)</Th>
              <Th align="right">Paid (RM)</Th>
              <Th>Status</Th>
              <Th>Action</Th>
            </tr>
          </Thead>
          <Tbody>
            {bills.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">No bills yet.</td></tr>
            ) : (
              bills.map((b) => (
                <React.Fragment key={b.id}>
                  <tr className="hover:bg-gray-50 transition-colors cursor-pointer" onClick={() => setExpandedId(expandedId === b.id ? null : b.id ?? null)}>
                    <Td className="font-mono">{b.billNumber}</Td>
                    <Td className="text-gray-900">{b.vendor}</Td>
                    <Td>{b.date}</Td>
                    <Td>{b.dueDate}</Td>
                    <Td align="right" mono>{formatCurrency(b.total)}</Td>
                    <Td align="right" mono>{formatCurrency(b.amountPaid || 0)}</Td>
                    <Td><StatusBadge status={b.status} /></Td>
                    <Td>
                      <div className="flex gap-2">
                        {b.status !== "Paid" && (
                          <button onClick={(e) => { e.stopPropagation(); openPayModal(b); }}
                            className="text-xs text-gray-600 hover:text-gray-900 underline">Pay</button>
                        )}
                        <button onClick={(e) => { e.stopPropagation(); setExpandedId(expandedId === b.id ? null : b.id ?? null); }}
                          className="text-xs" title="Attachments">📎</button>
                      </div>
                    </Td>
                  </tr>
                  {expandedId === b.id && b.id && (
                    <tr><td colSpan={8} className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                      <AttachmentPanel entityType="bill" entityId={b.id} />
                    </td></tr>
                  )}
                </React.Fragment>
              ))
            )}
          </Tbody>
        </DataTable>
      )}

      {/* Pay Bill Modal */}
      {payBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <form onSubmit={handlePay} className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md space-y-4">
            <h2 className="text-sm font-medium text-gray-900">Pay {payBill.billNumber}</h2>
            <p className="text-xs text-gray-500">Outstanding: RM {((payBill.total || 0) - (payBill.amountPaid || 0)).toFixed(2)}</p>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <FormField label="Amount (RM)" type="number" step="0.01" min="0.01" required
              value={payForm.amount || ""}
              onChange={(v) => setPayForm({ ...payForm, amount: parseFloat(v) || 0 })}
              inputClassName="tabular-nums" />
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Date" type="date" required value={payForm.date}
                onChange={(v) => setPayForm({ ...payForm, date: v })} />
              <FormSelect label="Bank" value={payForm.bankCode}
                onChange={(v) => setPayForm({ ...payForm, bankCode: v })}
                options={[
                  { value: "MBB", label: "MBB Operations" },
                  { value: "RHB", label: "RHB Client Trust" },
                ]} />
            </div>
            <FormSelect label="Method" value={payForm.method}
              onChange={(v) => setPayForm({ ...payForm, method: v })}
              options={[
                { value: "BankTransfer", label: "Bank Transfer" },
                { value: "Cheque", label: "Cheque" },
                { value: "Cash", label: "Cash" },
              ]} />
            <FormField label="Notes (optional)" value={payForm.notes}
              onChange={(v) => setPayForm({ ...payForm, notes: v })} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayBill(null)}
                className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={payingSaving || payForm.amount <= 0}
                className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50">
                {payingSaving ? "Processing..." : "Record Payment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import type { Invoice, InvoiceItem, DocumentType, PrincipalId } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { getTodayISO } from "@/lib/dates";
import { ExportMenu } from "@/components/ui/export-menu";
import { validateForm } from "@/lib/validate-form";
import { createInvoiceSchema } from "@/lib/schemas";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { AttachmentPanel } from "@/components/ui/attachment-panel";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, type ApiError } from "@/hooks/use-api-client";
import { FormField, FormSelect } from "@/components/ui/form-field";

const emptyItem = (): InvoiceItem => ({ description: "", quantity: 1, unitPrice: 0, amount: 0 });
const DOC_TYPES: { value: DocumentType; label: string }[] = [
  { value: "Invoice", label: "Advisory Invoice" },
  { value: "DebitNote", label: "Debit Note" },
];
const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];

export default function InvoicesPage() {
  const { data: invoices, setData: setInvoices, loading } = useFetch<Invoice[]>("/api/invoices", []);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [typeFilter, setTypeFilter] = useState<DocumentType | "">("");
  const [creditNoteTarget, setCreditNoteTarget] = useState<Invoice | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    client: "",
    date: getTodayISO(),
    dueDate: "",
    notes: "",
    tax: 0,
    documentType: "Invoice" as DocumentType,
    principalId: "" as string,
    policyNumber: "",
    classOfBusiness: "",
    inceptionDate: "",
    expiryDate: "",
    stampDuty: 0,
  });
  const [items, setItems] = useState<InvoiceItem[]>([emptyItem()]);

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const total = subtotal + (form.tax || 0);

  const updateItem = (idx: number, field: keyof InvoiceItem, value: string | number) => {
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
    const body: Record<string, unknown> = { ...form, items };
    if (form.documentType !== "DebitNote") {
      delete body.principalId;
      delete body.policyNumber;
      delete body.classOfBusiness;
      delete body.inceptionDate;
      delete body.expiryDate;
      delete body.stampDuty;
    }
    const validation = validateForm(createInvoiceSchema, body);
    if (!validation.success) {
      setError(Object.values(validation.errors).join("; "));
      setSaving(false);
      return;
    }
    try {
      const inv = await apiPost<Invoice>("/api/invoices", body);
      setInvoices((prev) => [inv, ...prev]);
      setShowForm(false);
      setForm({ client: "", date: getTodayISO(), dueDate: "", notes: "", tax: 0, documentType: "Invoice", principalId: "", policyNumber: "", classOfBusiness: "", inceptionDate: "", expiryDate: "", stampDuty: 0 });
      setItems([emptyItem()]);
    } catch (err) {
      setError((err as ApiError).message || "Failed to create");
    } finally {
      setSaving(false);
    }
  };

  const handleCreditNote = async (original: Invoice) => {
    setSaving(true);
    setError("");
    try {
      const cn = await apiPost<Invoice>("/api/invoices", {
        documentType: "CreditNote",
        originalDocumentId: original.id,
        client: original.client,
        date: getTodayISO(),
        dueDate: original.dueDate,
        items: (original.items || []).map((i) => ({ ...i })),
        tax: original.tax || 0,
        notes: `Credit note for ${original.invoiceNumber}`,
      });
      setInvoices((prev) => [cn, ...prev]);
      setCreditNoteTarget(null);
    } catch (err) {
      setError((err as ApiError).message || "Failed to create credit note");
    } finally {
      setSaving(false);
    }
  };

  // Filter by type
  const filtered = typeFilter ? invoices.filter((i) => (i.documentType || "Invoice") === typeFilter) : invoices;

  // Compute stats
  const premiumOutstanding = filtered.filter((i) => (i.documentType === "DebitNote") && (i.status === "Outstanding" || i.status === "Partial")).reduce((s, i) => s + ((i.total || 0) - (i.amountPaid || 0)), 0);
  const feeOutstanding = filtered.filter((i) => (i.documentType || "Invoice") === "Invoice" && (i.status === "Outstanding" || i.status === "Partial")).reduce((s, i) => s + ((i.total || 0) - (i.amountPaid || 0)), 0);
  const overdue = filtered.filter((i) => i.status === "Overdue").length;
  const paid = filtered.filter((i) => i.status === "Paid").length;
  const totalAmt = filtered.reduce((s, i) => s + (i.total || 0), 0);

  const exportHeaders = ["Invoice #", "Type", "Client", "Date", "Due Date", "Amount", "Status"];
  const exportRows = filtered.map((inv) => [inv.invoiceNumber, inv.documentType || "Invoice", inv.client, inv.date, inv.dueDate, inv.total || 0, inv.status] as (string | number)[]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Invoices</h1>
        <div className="flex gap-2" data-print-hide>
          <ExportMenu headers={exportHeaders} rows={exportRows} filename="invoices" title="Invoices" />
          <button onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors">
            {showForm ? "Cancel" : "New Invoice"}
          </button>
        </div>
      </div>

      {/* Type filter */}
      <div className="flex gap-2 items-center" data-print-hide>
        <label className="text-xs text-gray-500">Type:</label>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as DocumentType | "")}
          className="border border-gray-200 rounded px-3 py-1.5 text-sm bg-white">
          <option value="">All Types</option>
          <option value="Invoice">Advisory Invoice</option>
          <option value="DebitNote">Debit Note</option>
          <option value="CreditNote">Credit Note</option>
        </select>
      </div>

      {/* Status summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard label="Premium O/S" value={formatCurrency(premiumOutstanding)} accent="warning" />
            <KpiCard label="Fee O/S" value={formatCurrency(feeOutstanding)} accent="warning" />
            <KpiCard label="Overdue" value={overdue} accent={overdue > 0 ? "danger" : "default"} />
            <KpiCard label="Paid" value={paid} accent="success" />
            <KpiCard label="Total" value={formatCurrency(totalAmt)} />
          </>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-medium text-gray-900">New Document</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}

          {/* Document type selector */}
          <div className="flex gap-2">
            {DOC_TYPES.map((dt) => (
              <button key={dt.value} type="button"
                onClick={() => setForm({ ...form, documentType: dt.value })}
                className={`px-3 py-1.5 text-sm rounded border transition-colors ${form.documentType === dt.value ? "bg-gray-900 text-white border-gray-900" : "border-gray-300 text-gray-600 hover:bg-gray-50"}`}>
                {dt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Client" required value={form.client}
              onChange={(v) => setForm({ ...form, client: v })} />
            <FormField label="Invoice Date" type="date" required value={form.date}
              onChange={(v) => setForm({ ...form, date: v })} />
            <FormField label="Due Date" type="date" required value={form.dueDate}
              onChange={(v) => setForm({ ...form, dueDate: v })} />
          </div>

          {/* DebitNote-specific fields */}
          {form.documentType === "DebitNote" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-gray-100 pt-4">
              <FormSelect label="Principal" required value={form.principalId}
                onChange={(v) => setForm({ ...form, principalId: v })}
                options={PRINCIPALS.map((p) => ({ value: p, label: p }))}
                placeholder="Select..." />
              <FormField label="Policy Number" required value={form.policyNumber}
                onChange={(v) => setForm({ ...form, policyNumber: v })} />
              <FormField label="Class of Business" value={form.classOfBusiness}
                onChange={(v) => setForm({ ...form, classOfBusiness: v })}
                placeholder="e.g. Fire, Motor, Life" />
              <FormField label="Inception Date" type="date" value={form.inceptionDate}
                onChange={(v) => setForm({ ...form, inceptionDate: v })} />
              <FormField label="Expiry Date" type="date" value={form.expiryDate}
                onChange={(v) => setForm({ ...form, expiryDate: v })} />
              <FormField label="Stamp Duty (RM)" type="number" step="0.01" min="0"
                value={form.stampDuty || ""}
                onChange={(v) => setForm({ ...form, stampDuty: parseFloat(v) || 0 })}
                inputClassName="text-right tabular-nums" />
            </div>
          )}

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
                  placeholder="Service description"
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
              {saving ? "Creating..." : "Create Invoice"}
            </button>
          </div>
        </form>
      )}

      {/* Credit Note confirmation */}
      {creditNoteTarget && (
        <div className="bg-white border border-amber-200 rounded-lg p-6 space-y-3">
          <h2 className="text-sm font-medium text-gray-900">Issue Credit Note for {creditNoteTarget.invoiceNumber}</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <p className="text-sm text-gray-600">This will create a reversing credit note for the full amount of {formatCurrency(creditNoteTarget.total)}.</p>
          <div className="flex gap-2">
            <button onClick={() => handleCreditNote(creditNoteTarget)} disabled={saving}
              className="px-4 py-2 text-sm bg-amber-600 text-white rounded hover:bg-amber-700 disabled:opacity-50">
              {saving ? "Creating..." : "Confirm Credit Note"}
            </button>
            <button onClick={() => setCreditNoteTarget(null)} className="px-4 py-2 text-sm border border-gray-300 rounded hover:bg-gray-50">Cancel</button>
          </div>
        </div>
      )}

      {loading ? <TableSkeleton cols={8} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Invoice #</Th>
              <Th>Type</Th>
              <Th>Client</Th>
              <Th>Date</Th>
              <Th>Due Date</Th>
              <Th align="right">Amount (RM)</Th>
              <Th>Status</Th>
              <Th></Th>
            </tr>
          </Thead>
          <Tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">No invoices yet.</td></tr>
            ) : (
              filtered.map((inv) => (
                <React.Fragment key={inv.id}>
                <tr className="hover:bg-gray-50 transition-colors cursor-pointer" onClick={() => setExpandedId(expandedId === inv.id ? null : inv.id ?? null)}>
                  <Td className="font-mono">{inv.invoiceNumber}</Td>
                  <Td><StatusBadge status={inv.documentType || "Invoice"} /></Td>
                  <Td className="text-gray-900">{inv.client}</Td>
                  <Td>{inv.date}</Td>
                  <Td>{inv.dueDate}</Td>
                  <Td align="right" mono className={(inv.documentType === "CreditNote") ? "text-red-600" : ""}>{(inv.documentType === "CreditNote" ? "-" : "")}{formatCurrency(inv.total)}</Td>
                  <Td><StatusBadge status={inv.status} /></Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      {inv.documentType !== "CreditNote" && (inv.status === "Outstanding" || inv.status === "Partial" || inv.status === "Paid") && (
                        <button onClick={(e) => { e.stopPropagation(); setCreditNoteTarget(inv); }} className="text-xs text-amber-600 hover:text-amber-800 underline" data-print-hide>Credit Note</button>
                      )}
                      <button onClick={(e) => { e.stopPropagation(); setExpandedId(expandedId === inv.id ? null : inv.id ?? null); }} className="text-gray-400 hover:text-gray-600 text-sm" data-print-hide title="Attachments">📎</button>
                    </div>
                  </Td>
                </tr>
                {expandedId === inv.id && (
                  <tr><td colSpan={8} className="px-4 py-3 bg-gray-50 border-b border-gray-100"><AttachmentPanel entityType="invoice" entityId={inv.id} /></td></tr>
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

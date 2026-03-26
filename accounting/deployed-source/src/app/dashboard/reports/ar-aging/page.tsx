"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { DataTable, Thead, Th, Td, Tbody, Tfoot } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ExportMenu } from "@/components/ui/export-menu";

type ARStream = "all" | "premium" | "commission" | "fee";
const STREAMS: { value: ARStream; label: string }[] = [
  { value: "all", label: "All" },
  { value: "premium", label: "Premium" },
  { value: "commission", label: "Commission" },
  { value: "fee", label: "Fee" },
];

interface AgingInvoice {
  id: string;
  invoiceNumber: string;
  client: string;
  date: string;
  dueDate: string;
  total: number;
  amountPaid: number;
  outstanding: number;
  daysOverdue: number;
  bucket: string;
  documentType?: string;
  principalId?: string;
}

interface AgingBucket {
  label: string;
  invoices: AgingInvoice[];
  total: number;
}

export default function ARAgingPage() {
  const [stream, setStream] = useState<ARStream>("all");
  const { data: agingData, loading } = useFetch<{ buckets: AgingBucket[]; totalOutstanding: number }>(`/api/reports/ar-aging?stream=${stream}`, { buckets: [], totalOutstanding: 0 });
  const buckets = agingData.buckets;
  const totalOutstanding = agingData.totalOutstanding;

  const fmt = (n: number) => formatCurrency(n);

  const barColor = (label: string) => {
    if (label === "Current") return "bg-green-500";
    if (label.includes("1")) return "bg-yellow-500";
    if (label.includes("31")) return "bg-orange-500";
    if (label.includes("61")) return "bg-red-400";
    return "bg-red-600";
  };

  const exportHeaders = ["Bucket", "Reference", "Client", "Due Date", "Outstanding", "Days Overdue"];
  const exportRows = buckets.flatMap(b => (b.invoices || []).map((i: AgingInvoice) => [b.label, i.invoiceNumber, i.client, i.dueDate, i.outstanding, i.daysOverdue] as (string | number)[]));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Accounts Receivable Aging</h1>
          <p className="text-sm text-gray-500">Outstanding receivables by aging period</p>
        </div>
        <ExportMenu headers={exportHeaders} rows={exportRows} filename="ar-aging" title="AR Aging" />
      </div>

      {/* Stream tabs */}
      <div className="border-b border-gray-200" data-print-hide>
        <nav className="flex gap-4">
          {STREAMS.map((s) => (
            <button key={s.value} onClick={() => setStream(s.value)}
              className={`pb-2 text-sm border-b-2 transition-colors ${stream === s.value ? "border-gray-900 text-gray-900 font-medium" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
              {s.label}
            </button>
          ))}
        </nav>
      </div>

      {loading ? (
        <TableSkeleton cols={8} />
      ) : totalOutstanding === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center text-sm text-gray-400">
          No outstanding receivables.
        </div>
      ) : (
        <>
          {/* Summary bar */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <div className="flex justify-between items-center mb-4">
              <span className="text-sm font-medium text-gray-900">Total Outstanding</span>
              <span className="text-lg font-semibold text-gray-900 tabular-nums">{fmt(totalOutstanding)}</span>
            </div>
            <div className="flex h-4 rounded-full overflow-hidden bg-gray-100">
              {buckets.map((b) =>
                b.total > 0 ? (
                  <div
                    key={b.label}
                    className={`${barColor(b.label)} transition-all`}
                    style={{ width: `${(b.total / totalOutstanding) * 100}%` }}
                    title={`${b.label}: ${fmt(b.total)}`}
                  />
                ) : null
              )}
            </div>
            <div className="grid grid-cols-5 gap-2 mt-3">
              {buckets.map((b) => (
                <div key={b.label} className="text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${barColor(b.label)}`} />
                    <span className="text-xs text-gray-500">{b.label}</span>
                  </div>
                  <span className="text-sm font-medium text-gray-900 tabular-nums">{fmt(b.total)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Detail table */}
          <DataTable>
            <Thead>
              <tr>
                <Th>Invoice</Th>
                <Th>Client</Th>
                <Th>Due Date</Th>
                <Th align="right">Total (RM)</Th>
                <Th align="right">Paid (RM)</Th>
                <Th align="right">Outstanding (RM)</Th>
                <Th align="center">Days</Th>
                <Th>Bucket</Th>
              </tr>
            </Thead>
            <Tbody>
              {buckets.flatMap((b) =>
                b.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <Td mono>{inv.invoiceNumber}</Td>
                    <Td>{inv.client}</Td>
                    <Td>{inv.dueDate}</Td>
                    <Td align="right" mono>{fmt(inv.total)}</Td>
                    <Td align="right" mono>{fmt(inv.amountPaid)}</Td>
                    <Td align="right" mono><span className="font-medium">{fmt(inv.outstanding)}</span></Td>
                    <Td align="center" mono>{inv.daysOverdue}</Td>
                    <Td>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                        <span className={`w-2 h-2 rounded-full ${barColor(inv.bucket)}`} />
                        {inv.bucket}
                      </span>
                    </Td>
                  </tr>
                ))
              )}
            </Tbody>
            <Tfoot>
              <tr>
                <Td colSpan={5} className="font-semibold">Total Outstanding</Td>
                <Td align="right" mono className="font-semibold">{fmt(totalOutstanding)}</Td>
                <Td colSpan={2} />
              </tr>
            </Tfoot>
          </DataTable>
        </>
      )}
    </div>
  );
}

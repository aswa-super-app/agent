"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { DataTable, Thead, Th, Td, Tbody, Tfoot } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ExportMenu } from "@/components/ui/export-menu";

type APStream = "all" | "premium" | "commission" | "operating";
const STREAMS: { value: APStream; label: string }[] = [
  { value: "all", label: "All" },
  { value: "premium", label: "Premium" },
  { value: "commission", label: "Commission" },
  { value: "operating", label: "Operating" },
];

interface AgingBill {
  id: string;
  billNumber: string;
  vendor: string;
  date: string;
  dueDate: string;
  total: number;
  amountPaid: number;
  outstanding: number;
  daysOverdue: number;
  bucket: string;
}

interface Bucket {
  label: string;
  bills: AgingBill[];
  total: number;
}

interface APAgingData {
  buckets: Bucket[];
  totalOutstanding: number;
}

export default function APAgingPage() {
  const [stream, setStream] = useState<APStream>("all");
  const { data, loading } = useFetch<APAgingData | null>(`/api/reports/ap-aging?stream=${stream}`, null);

  const fmt = (n: number) => formatCurrency(n);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-gray-900">Accounts Payable Aging</h1>
        <TableSkeleton cols={9} />
      </div>
    );
  }

  const bucketColors = ["bg-green-500", "bg-yellow-400", "bg-orange-400", "bg-red-400", "bg-red-600"];
  const hasData = data && data.totalOutstanding > 0;

  const exportHeaders = ["Bucket", "Reference", "Vendor", "Due Date", "Outstanding", "Days Overdue"];
  const exportRows = data ? (data.buckets || []).flatMap((b: Bucket) => (b.bills || []).map((i: AgingBill) => [b.label, i.billNumber, i.vendor, i.dueDate, i.outstanding, i.daysOverdue] as (string | number)[])) : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Accounts Payable Aging</h1>
          <p className="text-sm text-gray-500 mt-1">Outstanding payables by age — as at {new Date().toLocaleDateString("en-MY")}</p>
        </div>
        <ExportMenu headers={exportHeaders} rows={exportRows} filename="ap-aging" title="AP Aging" />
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

      {/* Total outstanding */}
      <div className="bg-white border border-gray-200 rounded-lg p-5">
        <div className="text-xs text-gray-500">Total Outstanding Payables</div>
        <div className="text-2xl font-semibold text-gray-900 tabular-nums mt-1">
          {fmt(data?.totalOutstanding || 0)}
        </div>
      </div>

      {!hasData ? (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-sm text-gray-400">
          No outstanding bills. All payables are settled.
        </div>
      ) : (
        <>
          {/* Aging bar */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="text-sm font-medium text-gray-700 mb-3">Aging Distribution</h2>
            <div className="flex rounded-lg overflow-hidden h-8">
              {data!.buckets.map((b, i) => {
                const pct = data!.totalOutstanding > 0 ? (b.total / data!.totalOutstanding) * 100 : 0;
                if (pct === 0) return null;
                return (
                  <div
                    key={b.label}
                    className={`${bucketColors[i]} flex items-center justify-center text-xs font-medium text-white`}
                    style={{ width: `${Math.max(pct, 8)}%` }}
                    title={`${b.label}: ${fmt(b.total)}`}
                  >
                    {pct > 12 ? b.label : ""}
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between mt-2">
              {data!.buckets.map((b, i) => (
                <div key={b.label} className="text-center text-xs">
                  <div className={`inline-block w-2 h-2 rounded-full ${bucketColors[i]} mr-1`} />
                  <span className="text-gray-500">{b.label}</span>
                  <div className="text-gray-700 tabular-nums font-medium">{fmt(b.total)}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Detail table */}
          <DataTable>
            <Thead>
              <tr>
                <Th>Bill #</Th>
                <Th>Vendor</Th>
                <Th>Date</Th>
                <Th>Due Date</Th>
                <Th align="right">Total</Th>
                <Th align="right">Paid</Th>
                <Th align="right">Outstanding</Th>
                <Th align="right">Days</Th>
                <Th>Bucket</Th>
              </tr>
            </Thead>
            <Tbody>
              {data!.buckets.flatMap((b) =>
                b.bills.map((bill) => (
                  <tr key={bill.id}>
                    <Td mono>{bill.billNumber}</Td>
                    <Td>{bill.vendor}</Td>
                    <Td>{bill.date}</Td>
                    <Td>{bill.dueDate}</Td>
                    <Td align="right" mono>{fmt(bill.total)}</Td>
                    <Td align="right" mono>{fmt(bill.amountPaid)}</Td>
                    <Td align="right" mono><span className="font-medium text-red-700">{fmt(bill.outstanding)}</span></Td>
                    <Td align="right" mono>{bill.daysOverdue}</Td>
                    <Td>
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        bill.daysOverdue === 0 ? "bg-green-50 text-green-700" :
                        bill.daysOverdue <= 30 ? "bg-yellow-50 text-yellow-700" :
                        bill.daysOverdue <= 60 ? "bg-orange-50 text-orange-700" :
                        "bg-red-50 text-red-700"
                      }`}>
                        {bill.bucket}
                      </span>
                    </Td>
                  </tr>
                ))
              )}
            </Tbody>
            <Tfoot>
              <tr>
                <Td colSpan={6} className="font-semibold">Total Outstanding</Td>
                <Td align="right" mono className="font-semibold text-red-700">{fmt(data!.totalOutstanding)}</Td>
                <Td colSpan={2} />
              </tr>
            </Tfoot>
          </DataTable>
        </>
      )}
    </div>
  );
}

"use client";

import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";

interface EquityRow {
  label: string;
  shareCapital: number;
  retainedEarnings: number;
  totalEquity: number;
}

interface EquityData {
  period: string;
  rows: EquityRow[];
  summary: { totalRevenue: number; totalExpenses: number; netIncome: number };
}

export default function EquityChangesPage() {
  const { data, loading } = useFetch<EquityData | null>("/api/reports/equity-changes", null);

  const fmt = (n: number) => formatCurrency(n);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-gray-900">Statement of Changes in Equity</h1>
        <TableSkeleton cols={4} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-gray-900">Statement of Changes in Equity</h1>
        <div className="text-sm text-red-600">Failed to load data.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Statement of Changes in Equity</h1>
          <p className="text-sm text-gray-500 mt-1">ASWA Advisory Sdn Bhd — {data.period}</p>
          <p className="text-xs text-gray-400 mt-0.5">Prepared in accordance with MPERS Section 6</p>
        </div>
        <button onClick={() => exportToCSV(["Label", "Share Capital", "Retained Earnings", "Total Equity"], data.rows.map(r => [r.label, r.shareCapital, r.retainedEarnings, r.totalEquity]), "equity-changes")} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" data-print-hide>Export CSV</button>
      </div>

      {/* Matrix table */}
      <DataTable>
        <Thead>
          <tr>
            <Th className="w-1/3">Description</Th>
            <Th align="right">Share Capital</Th>
            <Th align="right">Retained Earnings</Th>
            <Th align="right">Total Equity</Th>
          </tr>
        </Thead>
        <Tbody>
          {data.rows.map((row, i) => {
            const isClosing = row.label === "Closing Balance";
            const isOpening = row.label === "Opening Balance";
            return (
              <tr
                key={i}
                className={`${isClosing ? "bg-gray-50 font-semibold" : ""} ${isOpening ? "font-medium" : ""}`}
              >
                <Td>{row.label}</Td>
                <Td align="right" mono>
                  {row.shareCapital !== 0 ? fmt(row.shareCapital) : "—"}
                </Td>
                <Td align="right" mono>
                  {row.retainedEarnings !== 0 ? fmt(row.retainedEarnings) : "—"}
                </Td>
                <Td align="right" mono>
                  {row.totalEquity !== 0 ? fmt(row.totalEquity) : "—"}
                </Td>
              </tr>
            );
          })}
        </Tbody>
      </DataTable>

      {/* P&L Summary */}
      <div className="bg-white border border-gray-200 rounded-lg p-5">
        <h2 className="text-sm font-medium text-gray-700 mb-3">Period P&L Summary</h2>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <div className="text-gray-500">Total Revenue</div>
            <div className="font-medium text-gray-900 tabular-nums mt-1">{fmt(data.summary.totalRevenue)}</div>
          </div>
          <div>
            <div className="text-gray-500">Total Expenses</div>
            <div className="font-medium text-gray-900 tabular-nums mt-1">{fmt(data.summary.totalExpenses)}</div>
          </div>
          <div>
            <div className="text-gray-500">Net Income</div>
            <div className={`font-medium tabular-nums mt-1 ${data.summary.netIncome >= 0 ? "text-green-700" : "text-red-700"}`}>
              {fmt(data.summary.netIncome)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

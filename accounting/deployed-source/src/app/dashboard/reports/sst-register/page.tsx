"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

interface PeriodSummary {
  period: string;
  sstOutput: number;
  sstInput: number;
  netPayable: number;
}

interface DetailRow {
  date: string;
  reference: string;
  description: string;
  sourceType: string;
  account: string;
  debit: number;
  credit: number;
}

interface SSTData {
  from: string;
  to: string;
  summary: { totalOutput: number; totalInput: number; totalNetPayable: number };
  periods: PeriodSummary[];
  details: DetailRow[];
}

export default function SSTRegisterPage() {
  const now = new Date();
  const [from, setFrom] = useState(`${now.getFullYear()}-01`);
  const [to, setTo] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [view, setView] = useState<"summary" | "detail">("summary");
  const { data, loading } = useFetch<SSTData | null>(`/api/reports/sst-register?from=${from}&to=${to}`, null);

  const handleExport = () => {
    if (!data) return;
    if (view === "summary") {
      exportToCSV(
        ["Period", "SST Output (Collected)", "SST Input (Paid)", "Net Payable"],
        data.periods.map((p) => [p.period, p.sstOutput, p.sstInput, p.netPayable]),
        "sst-register-summary"
      );
    } else {
      exportToCSV(
        ["Date", "Reference", "Description", "Source", "Account", "Debit", "Credit"],
        data.details.map((d) => [d.date, d.reference, d.description, d.sourceType, d.account, d.debit, d.credit]),
        "sst-register-detail"
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">SST Register</h1>
        <div className="flex gap-2" data-print-hide>
          <input type="month" value={from} onChange={(e) => setFrom(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
          <span className="text-sm text-gray-500 self-center">to</span>
          <input type="month" value={to} onChange={(e) => setTo(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
          <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors">Export CSV</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {loading ? Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />) : data ? (
          <>
            <KpiCard label="SST Output (Collected)" value={formatCurrency(data.summary.totalOutput)} />
            <KpiCard label="SST Input (Paid)" value={formatCurrency(data.summary.totalInput)} />
            <KpiCard label="Net SST Payable" value={formatCurrency(data.summary.totalNetPayable)}
              accent={data.summary.totalNetPayable > 0 ? "danger" : "success"} />
          </>
        ) : null}
      </div>

      <div className="flex gap-2" data-print-hide>
        <button onClick={() => setView("summary")}
          className={`px-3 py-1.5 text-sm rounded ${view === "summary" ? "bg-gray-900 text-white" : "border border-gray-300 text-gray-700 hover:bg-gray-50"}`}>
          Period Summary
        </button>
        <button onClick={() => setView("detail")}
          className={`px-3 py-1.5 text-sm rounded ${view === "detail" ? "bg-gray-900 text-white" : "border border-gray-300 text-gray-700 hover:bg-gray-50"}`}>
          Transaction Detail
        </button>
      </div>

      {loading ? <TableSkeleton cols={4} /> : data ? (
        view === "summary" ? (
          <DataTable>
            <Thead>
              <tr>
                <Th>Period</Th>
                <Th align="right">SST Output (RM)</Th>
                <Th align="right">SST Input (RM)</Th>
                <Th align="right">Net Payable (RM)</Th>
              </tr>
            </Thead>
            <Tbody>
              {data.periods.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-12 text-center text-gray-400">No SST transactions in this period.</td></tr>
              ) : (
                <>
                  {data.periods.map((p) => (
                    <tr key={p.period} className="hover:bg-gray-50">
                      <Td className="font-medium">{p.period}</Td>
                      <Td align="right" mono>{formatCurrency(p.sstOutput)}</Td>
                      <Td align="right" mono>{formatCurrency(p.sstInput)}</Td>
                      <Td align="right" mono className={p.netPayable > 0 ? "text-red-600" : "text-green-600"}>
                        {formatCurrency(p.netPayable)}
                      </Td>
                    </tr>
                  ))}
                  <tr className="font-semibold border-t-2 border-gray-300">
                    <Td>Total</Td>
                    <Td align="right" mono>{formatCurrency(data.summary.totalOutput)}</Td>
                    <Td align="right" mono>{formatCurrency(data.summary.totalInput)}</Td>
                    <Td align="right" mono className={data.summary.totalNetPayable > 0 ? "text-red-600" : "text-green-600"}>
                      {formatCurrency(data.summary.totalNetPayable)}
                    </Td>
                  </tr>
                </>
              )}
            </Tbody>
          </DataTable>
        ) : (
          <DataTable>
            <Thead>
              <tr>
                <Th>Date</Th>
                <Th>Reference</Th>
                <Th>Description</Th>
                <Th>Account</Th>
                <Th align="right">Debit (RM)</Th>
                <Th align="right">Credit (RM)</Th>
              </tr>
            </Thead>
            <Tbody>
              {data.details.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-gray-400">No SST transactions in this period.</td></tr>
              ) : (
                data.details.map((d, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <Td>{d.date}</Td>
                    <Td className="font-mono text-xs">{d.reference}</Td>
                    <Td className="max-w-xs truncate">{d.description}</Td>
                    <Td>{d.account}</Td>
                    <Td align="right" mono>{d.debit > 0 ? formatCurrency(d.debit) : ""}</Td>
                    <Td align="right" mono>{d.credit > 0 ? formatCurrency(d.credit) : ""}</Td>
                  </tr>
                ))
              )}
            </Tbody>
          </DataTable>
        )
      ) : null}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

interface AccountSummary {
  code: string;
  name: string;
  opening: number;
  movement: number;
  closing: number;
}

interface MovementRow {
  date: string;
  reference: string;
  description: string;
  sourceType: string;
  trustDebit: number;
  trustCredit: number;
  creditorDebit: number;
  creditorCredit: number;
}

interface TrustFundData {
  from: string;
  to: string;
  trustAccount: AccountSummary;
  creditorAccount: AccountSummary;
  trustSurplus: number;
  movements: MovementRow[];
}

export default function TrustFundPage() {
  const now = new Date();
  const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const lastDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-31`;
  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(lastDay);
  const { data, loading } = useFetch<TrustFundData | null>(`/api/reports/trust-fund?from=${from}&to=${to}`, null);

  const handleExport = () => {
    if (!data) return;
    exportToCSV(
      ["Date", "Reference", "Description", "Source", "Trust DR", "Trust CR", "Creditor DR", "Creditor CR"],
      data.movements.map((m) => [m.date, m.reference, m.description, m.sourceType, m.trustDebit, m.trustCredit, m.creditorDebit, m.creditorCredit]),
      "trust-fund-summary"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Trust Fund Summary</h1>
        <div className="flex gap-2" data-print-hide>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
          <span className="text-sm text-gray-500 self-center">to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
          <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors">Export CSV</button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard label="Trust Cash (1050)" value={formatCurrency(data.trustAccount.closing)} accent="default" />
            <KpiCard label="Trust Creditors (2300)" value={formatCurrency(Math.abs(data.creditorAccount.closing))} accent="warning" />
            <KpiCard label="Trust Surplus / (Deficit)" value={formatCurrency(data.trustSurplus)}
              accent={data.trustSurplus >= 0 ? "success" : "danger"} />
          </div>

          {/* Account summaries */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <h2 className="text-sm font-semibold text-gray-900 mb-4">{data.trustAccount.name} ({data.trustAccount.code})</h2>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-100">
                  <tr><td className="py-2 text-gray-600">Opening balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.trustAccount.opening)}</td></tr>
                  <tr><td className="py-2 text-gray-600">Period movement</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.trustAccount.movement)}</td></tr>
                  <tr className="font-semibold"><td className="py-2">Closing balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.trustAccount.closing)}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <h2 className="text-sm font-semibold text-gray-900 mb-4">{data.creditorAccount.name} ({data.creditorAccount.code})</h2>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-100">
                  <tr><td className="py-2 text-gray-600">Opening balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.creditorAccount.opening)}</td></tr>
                  <tr><td className="py-2 text-gray-600">Period movement</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.creditorAccount.movement)}</td></tr>
                  <tr className="font-semibold"><td className="py-2">Closing balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.creditorAccount.closing)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Movement detail */}
          <DataTable>
            <Thead>
              <tr>
                <Th>Date</Th>
                <Th>Reference</Th>
                <Th>Description</Th>
                <Th>Source</Th>
                <Th align="right">Trust DR</Th>
                <Th align="right">Trust CR</Th>
                <Th align="right">Creditor DR</Th>
                <Th align="right">Creditor CR</Th>
              </tr>
            </Thead>
            <Tbody>
              {data.movements.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">No trust fund movements in this period.</td></tr>
              ) : (
                data.movements.map((m, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <Td>{m.date}</Td>
                    <Td className="font-mono text-xs">{m.reference}</Td>
                    <Td className="max-w-xs truncate">{m.description}</Td>
                    <Td>{m.sourceType}</Td>
                    <Td align="right" mono>{m.trustDebit > 0 ? formatCurrency(m.trustDebit) : ""}</Td>
                    <Td align="right" mono>{m.trustCredit > 0 ? formatCurrency(m.trustCredit) : ""}</Td>
                    <Td align="right" mono>{m.creditorDebit > 0 ? formatCurrency(m.creditorDebit) : ""}</Td>
                    <Td align="right" mono>{m.creditorCredit > 0 ? formatCurrency(m.creditorCredit) : ""}</Td>
                  </tr>
                ))
              )}
            </Tbody>
          </DataTable>
        </>
      ) : (
        <p className="text-sm text-gray-500">No data available.</p>
      )}
    </div>
  );
}

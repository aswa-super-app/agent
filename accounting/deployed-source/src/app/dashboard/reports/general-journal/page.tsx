"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { StatusBadge } from "@/components/ui/status-badge";
import { KpiCard } from "@/components/ui/kpi-card";
import { DataTable, Thead, Th, Td, Tbody, Tfoot } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { exportToCSV } from "@/lib/export";

interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  description?: string;
}

interface JournalEntry {
  id: string;
  date: string;
  reference: string;
  description: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  status: string;
  createdAt: string;
}

interface JournalData {
  entries: JournalEntry[];
  count: number;
  totalDebit: number;
  totalCredit: number;
}

export default function GeneralJournalPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const gjParams = new URLSearchParams();
  if (statusFilter !== "all") gjParams.set("status", statusFilter);
  if (dateFrom) gjParams.set("from", dateFrom);
  if (dateTo) gjParams.set("to", dateTo);
  const { data, loading } = useFetch<JournalData | null>(`/api/reports/general-journal?${gjParams}`, null);

  const fmt = (n: number) => formatCurrency(n);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">General Journal</h1>
          <p className="text-sm text-gray-500 mt-1">Complete listing of all journal entries</p>
        </div>
        <button onClick={() => { if (!data) return; const rows = data.entries.flatMap(je => je.lines.map(l => [je.date, je.reference, je.description, je.status, l.accountCode, l.accountName, l.debit, l.credit])); exportToCSV(["Date", "Reference", "Description", "Status", "Account", "Account Name", "Debit", "Credit"], rows, "general-journal"); }} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" data-print-hide>Export CSV</button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-gray-200 rounded px-3 py-1.5 text-sm"
          >
            <option value="all">All</option>
            <option value="Posted">Posted</option>
            <option value="Draft">Draft</option>
            <option value="Reversed">Reversed</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="border border-gray-200 rounded px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="border border-gray-200 rounded px-3 py-1.5 text-sm"
          />
        </div>
        <div className="text-sm text-gray-500">
          {data ? `${data.count} entries` : ""}
        </div>
      </div>

      {/* Summary */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <KpiCard label="Total Debits" value={fmt(data.totalDebit)} />
          <KpiCard label="Total Credits" value={fmt(data.totalCredit)} />
        </div>
      )}

      {loading ? (
        <TableSkeleton cols={3} />
      ) : !data || data.entries.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-sm text-gray-400">
          No journal entries found.
        </div>
      ) : (
        <div className="space-y-4">
          {data.entries.map((je) => (
            <div key={je.id} className="bg-white border border-gray-200 rounded-lg overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm text-gray-700">{je.reference}</span>
                  <StatusBadge status={je.status} />
                </div>
                <span className="text-sm text-gray-500">{je.date}</span>
              </div>
              {/* Description */}
              <div className="px-4 py-2 text-sm text-gray-600 border-b border-gray-100">
                {je.description}
              </div>
              {/* Lines */}
              <DataTable className="border-0 rounded-none">
                <Thead>
                  <tr className="text-xs">
                    <Th>Account</Th>
                    <Th align="right" className="w-28">Debit</Th>
                    <Th align="right" className="w-28">Credit</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {je.lines.map((line, i) => (
                    <tr key={i}>
                      <Td className={line.credit > 0 ? "pl-8" : ""}>
                        {line.accountCode} — {line.accountName}
                      </Td>
                      <Td align="right" mono>
                        {line.debit > 0 ? fmt(line.debit) : ""}
                      </Td>
                      <Td align="right" mono>
                        {line.credit > 0 ? fmt(line.credit) : ""}
                      </Td>
                    </tr>
                  ))}
                </Tbody>
                <Tfoot>
                  <tr>
                    <Td className="font-medium">Total</Td>
                    <Td align="right" mono className="font-medium">{fmt(je.totalDebit)}</Td>
                    <Td align="right" mono className="font-medium">{fmt(je.totalCredit)}</Td>
                  </tr>
                </Tfoot>
              </DataTable>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

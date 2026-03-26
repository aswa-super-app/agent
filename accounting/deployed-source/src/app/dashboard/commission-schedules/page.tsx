"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import type { ProductCommissionSchedule, PrincipalId } from "@/lib/types";
import { formatPercentage } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];

export default function CommissionSchedulesPage() {
  const [filterPrincipal, setFilterPrincipal] = useState("");
  const csUrl = `/api/commission-schedules${filterPrincipal ? `?principal=${filterPrincipal}` : ""}`;
  const { data: schedules, loading } = useFetch<ProductCommissionSchedule[]>(csUrl, []);

  const bscCount = schedules.filter((s) => s.hasBSC).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Commission Schedules</h1>
        <p className="text-sm text-gray-500">Product commission rate tables by principal</p>
      </div>

      {/* KPI + Filter */}
      <div className="flex items-center justify-between" data-print-hide>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {loading ? <><CardSkeleton /><CardSkeleton /></> : (
            <>
              <KpiCard label="Total Schedules" value={schedules.length} />
              <KpiCard label="BSC Products" value={bscCount} accent={bscCount > 0 ? "warning" : "default"} />
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportToCSV(
              ["Principal", "Code", "Product", "Type", "Freq", "BSC", "Y1", "Y2", "Y3", "Y4", "Y5", "Y6", "Lines"],
              schedules.map(s => [s.principalId, s.productCode, s.productName, s.lineType, s.coverageFrequency, s.hasBSC ? "Yes" : "", fmtPct(s.commY1), fmtPct(s.commY2), fmtPct(s.commY3), fmtPct(s.commY4), fmtPct(s.commY5), fmtPct(s.commY6), String(s.submissionCount)]),
              "commission-schedules"
            )}
            className="px-3 py-1.5 text-xs border border-gray-200 rounded hover:bg-gray-50"
          >
            Export CSV
          </button>
          <select
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
            value={filterPrincipal}
            onChange={(e) => setFilterPrincipal(e.target.value)}
          >
            <option value="">All Principals</option>
            {PRINCIPALS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      {loading ? <TableSkeleton cols={13} /> : schedules.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-400 text-sm">No schedules found.</div>
      ) : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Principal</Th>
              <Th>Code</Th>
              <Th>Product</Th>
              <Th>Type</Th>
              <Th>Freq</Th>
              <Th align="center">BSC</Th>
              <Th align="right">Y1</Th>
              <Th align="right">Y2</Th>
              <Th align="right">Y3</Th>
              <Th align="right">Y4</Th>
              <Th align="right">Y5</Th>
              <Th align="right">Y6</Th>
              <Th align="right">Lines</Th>
            </tr>
          </Thead>
          <Tbody>
            {schedules.map((s) => (
              <tr key={s.id} className="hover:bg-gray-50">
                <Td mono>{s.principalId}</Td>
                <Td mono>{s.productCode}</Td>
                <Td><span className="max-w-52 truncate block text-gray-900">{s.productName}</span></Td>
                <Td><span className="text-xs text-gray-600">{s.lineType}</span></Td>
                <Td><span className="text-xs text-gray-600">{s.coverageFrequency}</span></Td>
                <Td align="center">{s.hasBSC && <StatusBadge status="Held" />}</Td>
                <Td align="right" mono>{fmtPct(s.commY1)}</Td>
                <Td align="right" mono>{fmtPct(s.commY2)}</Td>
                <Td align="right" mono>{fmtPct(s.commY3)}</Td>
                <Td align="right" mono>{fmtPct(s.commY4)}</Td>
                <Td align="right" mono>{fmtPct(s.commY5)}</Td>
                <Td align="right" mono>{fmtPct(s.commY6)}</Td>
                <Td align="right" mono><span className="text-gray-500">{s.submissionCount}</span></Td>
              </tr>
            ))}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

function fmtPct(v: number): string {
  if (!v) return "—";
  return `${(v * 100).toFixed(v >= 0.01 ? 0 : 1)}%`;
}

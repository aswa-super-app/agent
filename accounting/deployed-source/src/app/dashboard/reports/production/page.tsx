"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import type { PrincipalId } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];

interface ProductionRow {
  principalId: string;
  transactionType: string;
  sellingAdviserName: string;
  count: number;
  totalContribution: number;
  totalCommission: number;
  avgCommissionRate: number;
}

interface Summary {
  totalCount: number;
  totalContribution: number;
  totalCommission: number;
  avgCommissionRate: number;
}

interface ProductionData {
  rows: ProductionRow[];
  summary: Summary;
  topAdvisers: { name: string; count: number; contribution: number; commission: number }[];
  topPrincipals: { principalId: string; count: number; contribution: number; commission: number }[];
}

export default function ProductionPage() {
  const [principal, setPrincipal] = useState("");
  const [adviser, setAdviser] = useState("");
  const prodParams = new URLSearchParams();
  if (principal) prodParams.set("principal", principal);
  if (adviser) prodParams.set("adviser", adviser);
  const defaultProd: ProductionData = { rows: [], summary: { totalCount: 0, totalContribution: 0, totalCommission: 0, avgCommissionRate: 0 }, topAdvisers: [], topPrincipals: [] };
  const { data: prodData, loading } = useFetch<ProductionData>(`/api/reports/production?${prodParams}`, defaultProd);
  const { rows, summary, topAdvisers, topPrincipals } = prodData;

  const handleExport = () => {
    exportToCSV(
      ["Principal", "Transaction Type", "Adviser", "Count", "Contribution (RM)", "Commission (RM)", "Avg Rate (%)"],
      rows.map((r) => [r.principalId, r.transactionType, r.sellingAdviserName, r.count, r.totalContribution, r.totalCommission, r.avgCommissionRate]),
      "production-report"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Production Report</h1>
        <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" data-print-hide>Export CSV</button>
      </div>

      <div className="flex gap-3 flex-wrap items-end" data-print-hide>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Principal</label>
          <select value={principal} onChange={(e) => setPrincipal(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400">
            <option value="">All</option>
            {PRINCIPALS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Adviser</label>
          <input value={adviser} onChange={(e) => setAdviser(e.target.value)} placeholder="Adviser name"
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KpiCard label="Total Submissions" value={summary.totalCount} />
            <KpiCard label="Total Contribution" value={formatCurrency(summary.totalContribution)} />
            <KpiCard label="Total Commission" value={formatCurrency(summary.totalCommission)} accent="success" />
            <KpiCard label="Avg Commission Rate" value={`${summary.avgCommissionRate}%`} />
          </>
        )}
      </div>

      {/* Top Advisers & Principals */}
      {!loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">Top Advisers by Contribution</h2>
            <div className="space-y-2">
              {topAdvisers.slice(0, 5).map((a, i) => (
                <div key={i} className="flex justify-between text-sm">
                  <span className="text-gray-700">{a.name}</span>
                  <span className="tabular-nums text-gray-900">{formatCurrency(a.contribution)}</span>
                </div>
              ))}
              {topAdvisers.length === 0 && <p className="text-gray-400 text-sm">No data.</p>}
            </div>
          </div>
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <h2 className="text-sm font-semibold text-gray-900 mb-3">Top Principals by Contribution</h2>
            <div className="space-y-2">
              {topPrincipals.slice(0, 5).map((p, i) => (
                <div key={i} className="flex justify-between text-sm">
                  <span className="text-gray-700">{p.principalId}</span>
                  <span className="tabular-nums text-gray-900">{formatCurrency(p.contribution)}</span>
                </div>
              ))}
              {topPrincipals.length === 0 && <p className="text-gray-400 text-sm">No data.</p>}
            </div>
          </div>
        </div>
      )}

      {loading ? <TableSkeleton cols={7} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Principal</Th>
              <Th>Transaction Type</Th>
              <Th>Adviser</Th>
              <Th align="right">Count</Th>
              <Th align="right">Contribution (RM)</Th>
              <Th align="right">Commission (RM)</Th>
              <Th align="right">Rate (%)</Th>
            </tr>
          </Thead>
          <Tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-gray-400">No production data.</td></tr>
            ) : (
              rows.map((r, i) => (
                <tr key={i} className="hover:bg-gray-50 transition-colors">
                  <Td>{r.principalId}</Td>
                  <Td>{r.transactionType}</Td>
                  <Td>{r.sellingAdviserName}</Td>
                  <Td align="right" mono>{r.count}</Td>
                  <Td align="right" mono>{formatCurrency(r.totalContribution)}</Td>
                  <Td align="right" mono>{formatCurrency(r.totalCommission)}</Td>
                  <Td align="right" mono>{r.avgCommissionRate}%</Td>
                </tr>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

"use client";

import { useFetch } from "@/hooks/use-fetch";
import type { Principal } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

export default function PrincipalsPage() {
  const { data: principals, loading } = useFetch<Principal[]>("/api/principals", []);

  const totalContrib = principals.reduce((s, p) => s + (p.totalContribution || 0), 0);
  const totalSubs = principals.reduce((s, p) => s + (p.submissionCount || 0), 0);

  const handleExport = () => {
    exportToCSV(
      ["Code", "Legal Name", "License Types", "Categories", "Submissions", "Contribution", "Status"],
      principals.map((p) => [p.code, p.legalName, (p.bnmLicenseType || []).join("; "), (p.productCategories || []).join("; "), p.submissionCount || 0, p.totalContribution || 0, p.isActive ? "Active" : "Inactive"]),
      "principals"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Principals</h1>
          <p className="text-sm text-gray-500">Takaful operators and insurance companies</p>
        </div>
        <button onClick={handleExport} data-print-hide className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" aria-label="Export to CSV">
          Export CSV
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard label="Total Principals" value={principals.length} />
            <KpiCard label="Total Submissions" value={totalSubs.toLocaleString()} />
            <KpiCard label="Total Contribution" value={formatCurrency(totalContrib)} />
          </>
        )}
      </div>

      {/* Table */}
      {loading ? <TableSkeleton cols={7} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Code</Th>
              <Th>Legal Name</Th>
              <Th>License Type</Th>
              <Th>Categories</Th>
              <Th align="right">Submissions</Th>
              <Th align="right">Contribution</Th>
              <Th align="center">Status</Th>
            </tr>
          </Thead>
          <Tbody>
            {principals.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No principals found. Run Extract Masters first.</td></tr>
            ) : (
              principals.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <Td className="font-mono text-xs font-medium text-gray-900">{p.code}</Td>
                  <Td className="text-gray-900">{p.legalName}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {(p.bnmLicenseType || []).map((t) => (
                        <span key={t} className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{t}</span>
                      ))}
                    </div>
                  </Td>
                  <Td className="text-xs text-gray-500 max-w-48 truncate">{(p.productCategories || []).join(", ")}</Td>
                  <Td align="right" mono>{(p.submissionCount || 0).toLocaleString()}</Td>
                  <Td align="right" mono>{formatCurrency(p.totalContribution)}</Td>
                  <Td align="center"><StatusBadge status={p.isActive ? "Active" : "Inactive"} /></Td>
                </tr>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

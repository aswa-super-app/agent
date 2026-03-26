"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, type ApiError } from "@/hooks/use-api-client";
import type { BSCHoldback, PrincipalId, BSCStatus } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { Pagination, paginate } from "@/components/ui/pagination";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];
const STATUSES: BSCStatus[] = ["Held", "Released", "Forfeited"];
const PAGE_SIZE = 50;

export default function BSCHoldbacksPage() {
  const [filterStatus, setFilterStatus] = useState("");
  const [filterPrincipal, setFilterPrincipal] = useState("");
  const [page, setPage] = useState(1);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const bscParams = new URLSearchParams();
  if (filterStatus) bscParams.set("status", filterStatus);
  if (filterPrincipal) bscParams.set("principal", filterPrincipal);
  const { data: holdbacks, setData: setHoldbacks, loading } = useFetch<BSCHoldback[]>(`/api/bsc-holdbacks?${bscParams}`, []);

  const totalHeld = holdbacks.filter((h) => h.status === "Held").reduce((s, h) => s + (h.holdbackAmount || 0), 0);
  const totalReleased = holdbacks.filter((h) => h.status === "Released").reduce((s, h) => s + (h.holdbackAmount || 0), 0);
  const heldCount = holdbacks.filter((h) => h.status === "Held").length;
  const dueForRelease = holdbacks.filter((h) => h.status === "Held" && h.expectedReleaseDate <= new Date().toISOString().slice(0, 10)).length;

  const paged = paginate(holdbacks, page, PAGE_SIZE);

  const handleExport = () => {
    exportToCSV(
      ["Submission", "Date", "Client", "Principal", "Product", "Contribution", "Holdback", "Release Date", "Adviser", "Status"],
      holdbacks.map((h) => [h.submissionId, h.submissionDate, h.clientName, h.principalId, h.productName, h.lineItemContribution || 0, h.holdbackAmount || 0, h.expectedReleaseDate, h.sellingAdviserName, h.status]),
      "bsc-holdbacks"
    );
  };

  const handleRelease = async (h: BSCHoldback) => {
    if (!confirm(`Release holdback for ${h.submissionId}? Amount: RM ${(h.holdbackAmount || 0).toFixed(2)}`)) return;
    setActionLoading(h.id!);
    try {
      await apiPost(`/api/bsc-holdbacks/${h.id}/release`, {});
      setHoldbacks((prev) => prev.map((x) => x.id === h.id ? { ...x, status: "Released" as BSCStatus } : x));
    } catch (e: unknown) {
      alert((e as ApiError).message || "Release failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleForfeit = async (h: BSCHoldback) => {
    if (!confirm(`Forfeit holdback for ${h.submissionId}? This records the amount as other income.`)) return;
    setActionLoading(h.id!);
    try {
      await apiPost(`/api/bsc-holdbacks/${h.id}/forfeit`, {});
      setHoldbacks((prev) => prev.map((x) => x.id === h.id ? { ...x, status: "Forfeited" as BSCStatus } : x));
    } catch (e: unknown) {
      alert((e as ApiError).message || "Forfeit failed");
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">BSC Holdbacks</h1>
          <p className="text-sm text-gray-500">Basic Service Commission holdback tracker (25% of adviser share held 1 year)</p>
        </div>
        <button onClick={handleExport} data-print-hide className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" aria-label="Export to CSV">
          Export CSV
        </button>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard label="Total Entries" value={holdbacks.length} />
            <KpiCard label="Currently Held" value={heldCount} accent="warning" subtitle={formatCurrency(totalHeld)} />
            <KpiCard label="Due for Release" value={dueForRelease} accent={dueForRelease > 0 ? "danger" : "default"} />
            <KpiCard label="Total Released" value={formatCurrency(totalReleased)} accent="success" />
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-3" data-print-hide>
        <select
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
          value={filterPrincipal}
          onChange={(e) => setFilterPrincipal(e.target.value)}
        >
          <option value="">All Principals</option>
          {PRINCIPALS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      {/* Table */}
      {loading ? <TableSkeleton cols={10} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Submission</Th>
              <Th>Date</Th>
              <Th>Client</Th>
              <Th>Principal</Th>
              <Th>Product</Th>
              <Th align="right">Contribution</Th>
              <Th align="right">Holdback</Th>
              <Th>Release Date</Th>
              <Th>Adviser</Th>
              <Th align="center">Status</Th>
              <Th>Actions</Th>
            </tr>
          </Thead>
          <Tbody>
            {holdbacks.length === 0 ? (
              <tr><td colSpan={11} className="px-4 py-8 text-center text-gray-400">No BSC holdbacks found.</td></tr>
            ) : (
              paged.map((h) => (
                <tr key={h.id} className="hover:bg-gray-50">
                  <Td className="font-mono text-xs">{h.submissionId}</Td>
                  <Td className="text-xs" mono>{h.submissionDate}</Td>
                  <Td className="text-gray-900 max-w-40 truncate">{h.clientName}</Td>
                  <Td className="font-mono text-xs">{h.principalId}</Td>
                  <Td className="text-xs text-gray-600 max-w-40 truncate">{h.productName}</Td>
                  <Td align="right" mono>{formatCurrency(h.lineItemContribution)}</Td>
                  <Td align="right" mono className="font-medium">{formatCurrency(h.holdbackAmount)}</Td>
                  <Td className="text-xs" mono>{h.expectedReleaseDate}</Td>
                  <Td className="text-xs text-gray-600 max-w-32 truncate">{h.sellingAdviserName}</Td>
                  <Td align="center"><StatusBadge status={h.status} /></Td>
                  <Td>
                    {h.status === "Held" && (
                      <div className="flex gap-2">
                        <button onClick={() => handleRelease(h)} disabled={actionLoading === h.id}
                          className="text-xs text-green-600 hover:text-green-800 underline disabled:opacity-50">Release</button>
                        <button onClick={() => handleForfeit(h)} disabled={actionLoading === h.id}
                          className="text-xs text-amber-600 hover:text-amber-800 underline disabled:opacity-50">Forfeit</button>
                      </div>
                    )}
                  </Td>
                </tr>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
      <Pagination total={holdbacks.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
}

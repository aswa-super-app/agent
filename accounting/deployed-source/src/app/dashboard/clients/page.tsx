"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import type { Client, PrincipalId, ClientCategory } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { Pagination, paginate } from "@/components/ui/pagination";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];
const CATEGORIES: ClientCategory[] = ["Individual", "CorporateOrganization", "RetailOrganization"];
const CATEGORY_LABELS: Record<string, string> = { CorporateOrganization: "Corporate Organization", RetailOrganization: "Retail Organization", Individual: "Individual" };
const PAGE_SIZE = 50;

export default function ClientsPage() {
  const [filterPrincipal, setFilterPrincipal] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const clientParams = new URLSearchParams();
  if (filterPrincipal) clientParams.set("principal", filterPrincipal);
  if (filterCategory) clientParams.set("category", filterCategory);
  const { data: clients, loading } = useFetch<Client[]>(`/api/clients?${clientParams}`, []);

  const filtered = search
    ? clients.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()) || c.referenceNo?.toLowerCase().includes(search.toLowerCase()))
    : clients;

  const paged = paginate(filtered, page, PAGE_SIZE);

  const totalContrib = clients.reduce((s, c) => s + (c.totalContribution || 0), 0);
  const corpCount = clients.filter((c) => c.category === "CorporateOrganization").length;
  const indivCount = clients.filter((c) => c.category === "Individual").length;

  const handleExport = () => {
    exportToCSV(
      ["Client Name", "Reference No", "Category", "Principals", "Policies", "Contribution"],
      filtered.map((c) => [c.name, c.referenceNo || "", CATEGORY_LABELS[c.category] || c.category, (c.principalIds || []).join("; "), c.totalPolicies || 0, c.totalContribution || 0]),
      "clients"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Clients</h1>
          <p className="text-sm text-gray-500">Policyholders extracted from submission data</p>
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
            <KpiCard label="Total Clients" value={clients.length.toLocaleString()} />
            <KpiCard label="Corporate" value={corpCount.toLocaleString()} />
            <KpiCard label="Individual" value={indivCount.toLocaleString()} />
            <KpiCard label="Total Contribution" value={formatCurrency(totalContrib)} />
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-3" data-print-hide>
        <input
          type="text"
          placeholder="Search by name or reference..."
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm flex-1 bg-white"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
        <select
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
          value={filterPrincipal}
          onChange={(e) => { setFilterPrincipal(e.target.value); setPage(1); }}
        >
          <option value="">All Principals</option>
          {PRINCIPALS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
          value={filterCategory}
          onChange={(e) => { setFilterCategory(e.target.value); setPage(1); }}
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c] || c}</option>)}
        </select>
      </div>

      {/* Table */}
      {loading ? <TableSkeleton cols={6} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Client Name</Th>
              <Th>Reference No</Th>
              <Th>Category</Th>
              <Th>Principals</Th>
              <Th align="right">Policies</Th>
              <Th align="right">Contribution</Th>
            </tr>
          </Thead>
          <Tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No clients found.</td></tr>
            ) : (
              paged.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <Td className="text-gray-900 font-medium">{c.name}</Td>
                  <Td className="font-mono text-xs text-gray-500">{c.referenceNo}</Td>
                  <Td><StatusBadge status={c.category} /></Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {(c.principalIds || []).map((p) => (
                        <span key={p} className="text-xs px-1 py-0.5 rounded bg-gray-100 text-gray-600 font-mono">{p}</span>
                      ))}
                    </div>
                  </Td>
                  <Td align="right" mono>{c.totalPolicies}</Td>
                  <Td align="right" mono>{formatCurrency(c.totalContribution)}</Td>
                </tr>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
      <Pagination total={filtered.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
}

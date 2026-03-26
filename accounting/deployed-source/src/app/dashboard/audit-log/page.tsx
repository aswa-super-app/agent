"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import type { AuditEntry } from "@/lib/types";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { exportToCSV } from "@/lib/export";

const COLLECTIONS = [
  "", "journals", "invoices", "payments", "bills", "remittances",
  "accounts", "periods", "reconciliations", "principals", "clients",
  "advisers", "commission-schedules", "bank-statements", "submissions",
  "bsc-holdbacks", "adviser-payments", "commission-transfers",
];

const ACTIONS = ["", "create", "update", "delete", "statusChange"];

export default function AuditLogPage() {
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const limit = 50;

  // Filters
  const [collection, setCollection] = useState("");
  const [action, setAction] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const alParams = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (collection) alParams.set("collection", collection);
  if (action) alParams.set("action", action);
  if (dateFrom) alParams.set("dateFrom", dateFrom);
  if (dateTo) alParams.set("dateTo", dateTo);
  const { data: logData, loading } = useFetch<{ logs: AuditEntry[]; total: number }>(`/api/audit-logs?${alParams}`, { logs: [], total: 0 });
  const logs = logData.logs;
  const total = logData.total;

  const totalPages = Math.ceil(total / limit);

  const formatTimestamp = (ts: string) => {
    const d = new Date(ts);
    return d.toLocaleDateString("en-MY") + " " + d.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit" });
  };

  const handleExport = () => {
    exportToCSV(
      ["Timestamp", "Collection", "Document ID", "Action", "User", "Email"],
      logs.map((l) => [
        formatTimestamp(l.timestamp), l.collection, l.documentId,
        l.action, l.userId, l.userEmail || "",
      ]),
      "audit-log"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Audit Log</h1>
        <button onClick={handleExport}
          className="px-3 py-1.5 text-xs border border-gray-200 rounded hover:bg-gray-50">
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Collection</label>
            <select value={collection} onChange={(e) => { setCollection(e.target.value); setPage(1); }}
              className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm">
              <option value="">All</option>
              {COLLECTIONS.filter(Boolean).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Action</label>
            <select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}
              className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm">
              <option value="">All</option>
              {ACTIONS.filter(Boolean).map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">From</label>
            <input type="date" value={dateFrom}
              onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
              className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">To</label>
            <input type="date" value={dateTo}
              onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
              className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm" />
          </div>
        </div>
      </div>

      {/* Results */}
      <p className="text-xs text-gray-500">{total.toLocaleString()} record{total !== 1 ? "s" : ""} found</p>

      {loading ? <TableSkeleton cols={6} /> : logs.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center text-gray-400">
          No audit records found for current filters.
        </div>
      ) : (
        <>
          <DataTable>
            <Thead>
              <tr>
                <Th>Timestamp</Th>
                <Th>Collection</Th>
                <Th>Document</Th>
                <Th>Action</Th>
                <Th>User</Th>
                <Th></Th>
              </tr>
            </Thead>
            <Tbody>
              {logs.map((entry) => (
                <>
                  <tr key={entry.id} className="hover:bg-gray-50">
                    <Td mono>{formatTimestamp(entry.timestamp)}</Td>
                    <Td>{entry.collection}</Td>
                    <Td mono>{entry.documentId}</Td>
                    <Td>
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                        entry.action === "create" ? "bg-green-50 text-green-700" :
                        entry.action === "delete" ? "bg-red-50 text-red-700" :
                        entry.action === "statusChange" ? "bg-blue-50 text-blue-700" :
                        "bg-gray-100 text-gray-700"
                      }`}>{entry.action}</span>
                    </Td>
                    <Td>{entry.userEmail || entry.userId}</Td>
                    <Td>
                      {(entry.before || entry.after) && (
                        <button
                          onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}
                          className="text-xs text-gray-500 hover:text-gray-900 underline"
                        >
                          {expanded === entry.id ? "Hide" : "Details"}
                        </button>
                      )}
                    </Td>
                  </tr>
                  {expanded === entry.id && (
                    <tr key={`${entry.id}-detail`}>
                      <td colSpan={6} className="px-4 py-3 bg-gray-50 border-t border-gray-100">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          {entry.before && (
                            <div>
                              <p className="font-medium text-gray-600 mb-1">Before</p>
                              <pre className="bg-white border border-gray-200 rounded p-2 overflow-auto max-h-40 text-[11px]">
                                {JSON.stringify(entry.before, null, 2)}
                              </pre>
                            </div>
                          )}
                          {entry.after && (
                            <div>
                              <p className="font-medium text-gray-600 mb-1">After</p>
                              <pre className="bg-white border border-gray-200 rounded p-2 overflow-auto max-h-40 text-[11px]">
                                {JSON.stringify(entry.after, null, 2)}
                              </pre>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </Tbody>
          </DataTable>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">Page {page} of {totalPages}</span>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)}
                  className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-40 hover:bg-gray-50">
                  Previous
                </button>
                <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}
                  className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-40 hover:bg-gray-50">
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

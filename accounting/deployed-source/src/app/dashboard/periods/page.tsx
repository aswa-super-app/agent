"use client";

import { useState } from "react";
import type { AccountingPeriod } from "@/lib/types";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, type ApiError } from "@/hooks/use-api-client";

const MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function PeriodsPage() {
  const { data: periods, setData: setPeriods, loading, refetch } = useFetch<AccountingPeriod[]>("/api/periods", []);
  const [acting, setActing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [showFYConfirm, setShowFYConfirm] = useState(false);

  const handleAction = async (year: number, month: number, action: "close" | "lock" | "reopen") => {
    const periodId = `${year}-${String(month).padStart(2, "0")}`;
    setActing(periodId);
    setError(""); setSuccess("");
    try {
      const updated = await apiPost<AccountingPeriod>("/api/periods", { year, month, action });
      setPeriods((prev) => {
        const existing = prev.findIndex((p) => p.id === periodId || (p.year === year && p.month === month));
        if (existing >= 0) {
          const next = [...prev];
          next[existing] = updated;
          return next;
        }
        return [updated, ...prev];
      });
    } catch (err) {
      setError((err as ApiError).message || "Action failed");
    } finally {
      setActing(null);
    }
  };

  const handleFiscalYearClose = async () => {
    setShowFYConfirm(false);
    setActing("fy-close");
    setError(""); setSuccess("");
    try {
      const data = await apiPost<{ netIncome?: number; monthsLocked: number }>("/api/periods", { year: selectedYear, month: 12, action: "fiscal-year-close" });
      setSuccess(`FY${selectedYear} closed. Net income RM ${(data.netIncome ?? 0).toLocaleString("en-MY", { minimumFractionDigits: 2 })} transferred to Retained Earnings. ${data.monthsLocked} months locked.`);
      refetch();
    } catch (err) {
      setError((err as ApiError).message || "Fiscal year close failed");
    } finally {
      setActing(null);
    }
  };

  // Generate 12-month range for selected year
  const ensureMonths = (yr: number) => {
    const months: AccountingPeriod[] = [];
    for (let m = 1; m <= 12; m++) {
      const existing = periods.find((p) => p.year === yr && p.month === m);
      if (existing) {
        months.push(existing);
      } else {
        months.push({
          id: `${yr}-${String(m).padStart(2, "0")}`,
          year: yr,
          month: m,
          status: "Open",
          mbbReconciled: false,
          rhbReconciled: false,
        });
      }
    }
    return months.sort((a, b) => a.month - b.month);
  };

  const displayPeriods = ensureMonths(selectedYear);
  const allClosedOrLocked = displayPeriods.every((p) => p.status === "Closed" || p.status === "Locked");
  const allLocked = displayPeriods.every((p) => p.status === "Locked");
  const availableYears = Array.from(new Set([...periods.map((p) => p.year), new Date().getFullYear()])).sort((a, b) => b - a);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Period Management</h1>
        <div className="flex items-center gap-3">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>FY {yr}</option>
            ))}
          </select>
          {allClosedOrLocked && !allLocked && (
            <button
              onClick={() => setShowFYConfirm(true)}
              disabled={acting === "fy-close"}
              className="px-3 py-1.5 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50"
            >
              {acting === "fy-close" ? "Closing…" : `Close FY ${selectedYear}`}
            </button>
          )}
          {allLocked && (
            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">FY {selectedYear} Locked</span>
          )}
        </div>
      </div>

      {/* Fiscal Year Close Confirmation */}
      {showFYConfirm && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm font-medium text-amber-800">Confirm Fiscal Year Close — FY {selectedYear}</p>
          <p className="text-xs text-amber-700 mt-1">This will create a closing journal entry transferring net income to Retained Earnings and lock all 12 periods. This action cannot be easily undone.</p>
          <div className="flex gap-2 mt-3">
            <button onClick={handleFiscalYearClose} className="px-3 py-1.5 text-xs bg-amber-600 text-white rounded hover:bg-amber-700">Confirm Close</button>
            <button onClick={() => setShowFYConfirm(false)} className="px-3 py-1.5 text-xs border border-gray-300 rounded hover:bg-gray-50">Cancel</button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>}
      {success && <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">{success}</p>}

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Open</p>
          <p className="text-2xl font-semibold tabular-nums text-gray-900 mt-1">
            {displayPeriods.filter((p) => p.status === "Open").length}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Closed</p>
          <p className="text-2xl font-semibold tabular-nums text-gray-900 mt-1">
            {displayPeriods.filter((p) => p.status === "Closed").length}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Locked</p>
          <p className="text-2xl font-semibold tabular-nums text-gray-900 mt-1">
            {displayPeriods.filter((p) => p.status === "Locked").length}
          </p>
        </div>
      </div>

      {loading ? <TableSkeleton cols={6} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Period</Th>
              <Th>Status</Th>
              <Th>MBB Reconciled</Th>
              <Th>RHB Reconciled</Th>
              <Th>Closed At</Th>
              <Th>Actions</Th>
            </tr>
          </Thead>
          <Tbody>
            {displayPeriods.map((p) => (
              <tr key={p.id || `${p.year}-${p.month}`} className="hover:bg-gray-50 transition-colors">
                <Td className="font-medium">{MONTH_NAMES[p.month]} {p.year}</Td>
                <Td><StatusBadge status={p.status} /></Td>
                <Td>{p.mbbReconciled ? <span className="text-green-600">Yes</span> : <span className="text-gray-400">No</span>}</Td>
                <Td>{p.rhbReconciled ? <span className="text-green-600">Yes</span> : <span className="text-gray-400">No</span>}</Td>
                <Td className="text-gray-500 text-xs">{p.closedAt ? new Date(p.closedAt).toLocaleDateString() : "—"}</Td>
                <Td>
                  <div className="flex gap-1" data-print-hide>
                    {p.status === "Open" && (
                      <button onClick={() => handleAction(p.year, p.month, "close")}
                        disabled={acting === p.id}
                        className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50">
                        Close
                      </button>
                    )}
                    {p.status === "Closed" && (
                      <>
                        <button onClick={() => handleAction(p.year, p.month, "lock")}
                          disabled={acting === p.id}
                          className="px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50">
                          Lock
                        </button>
                        <button onClick={() => handleAction(p.year, p.month, "reopen")}
                          disabled={acting === p.id}
                          className="px-2 py-1 text-xs border border-amber-300 text-amber-700 rounded hover:bg-amber-50 disabled:opacity-50">
                          Reopen
                        </button>
                      </>
                    )}
                    {p.status === "Locked" && (
                      <button onClick={() => handleAction(p.year, p.month, "reopen")}
                        disabled={acting === p.id}
                        className="px-2 py-1 text-xs border border-amber-300 text-amber-700 rounded hover:bg-amber-50 disabled:opacity-50">
                        Reopen
                      </button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/format";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, apiPatch, type ApiError } from "@/hooks/use-api-client";

interface GLEntry {
  date: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  amount: number;
}

interface BankItem {
  date: string;
  description: string;
  reference: string;
  deposit: number;
  withdrawal: number;
}

interface ReconData {
  bank: string;
  glCode: string;
  glBalance: number;
  bankBalance: number;
  adjustedBankBalance: number;
  adjustedGLBalance: number;
  difference: number;
  outstandingDeposits: GLEntry[];
  outstandingWithdrawals: GLEntry[];
  bankOnlyItems: BankItem[];
  glEntryCount: number;
  bankLineCount: number;
  matchedCount: number;
}

export default function BankReconciliationPage() {
  const [bank, setBank] = useState("MBB");
  const [saving, setSaving] = useState(false);

  const { data, loading: loadRecon } = useFetch<ReconData | null>(`/api/reports/bank-reconciliation?bank=${bank}`, null);
  const { data: savedRecons, setData: setSavedRecons, loading: loadRecons } = useFetch<{ id: string; bankCode: string; periodYear: number; periodMonth: number; status: string; difference: number }[]>(`/api/reconciliations?bank=${bank}`, []);
  const loading = loadRecon || loadRecons;

  const handleSaveSnapshot = async () => {
    if (!data) return;
    const now = new Date();
    setSaving(true);
    try {
      const saved = await apiPost<{ id: string; bankCode: string; periodYear: number; periodMonth: number; status: string; difference: number }>("/api/reconciliations", {
        bankCode: bank,
        periodYear: now.getFullYear(),
        periodMonth: now.getMonth() + 1,
        glBalance: data.glBalance,
        bankBalance: data.bankBalance,
        adjustedGLBalance: data.adjustedGLBalance,
        adjustedBankBalance: data.adjustedBankBalance,
        difference: data.difference,
        outstandingDeposits: data.outstandingDeposits,
        outstandingWithdrawals: data.outstandingWithdrawals,
        bankOnlyItems: data.bankOnlyItems,
        glEntryCount: data.glEntryCount,
        bankLineCount: data.bankLineCount,
        matchedCount: data.matchedCount,
      });
      setSavedRecons((prev) => [saved, ...prev]);
    } catch (err) {
      alert((err as ApiError).message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await apiPatch("/api/reconciliations", { id });
      setSavedRecons((prev) => prev.map((r) => r.id === id ? { ...r, status: "Approved" } : r));
    } catch (err) {
      alert((err as ApiError).message || "Approve failed");
    }
  };

  const fmt = (n: number) => formatCurrency(n);

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold text-gray-900">Bank Reconciliation</h1>
        <div className="text-sm text-gray-500">Loading…</div>
      </div>
    );
  }

  const reconciled = data && Math.abs(data.difference) < 0.01;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Bank Reconciliation</h1>
          <p className="text-sm text-gray-500 mt-1">
            GL {data?.glCode || "1000"} ({bank === "MBB" ? "MBB Operations" : "RHB Client Trust"}) vs bank statement — as at {new Date().toLocaleDateString("en-MY")}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <button onClick={handleSaveSnapshot} disabled={saving || !data}
            className="px-3 py-1.5 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50" data-print-hide>
            {saving ? "Saving..." : "Save Reconciliation"}
          </button>
          <select
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            className="text-sm border border-gray-200 rounded px-3 py-1.5"
          >
            <option value="MBB">MBB — Operations (GL 1000)</option>
            <option value="RHB">RHB — Client Trust (GL 1050)</option>
          </select>
        </div>
      </div>

      {/* Status banner */}
      <div className={`rounded-lg p-4 border ${reconciled ? "bg-green-50 border-green-200" : "bg-amber-50 border-amber-200"}`}>
        <div className="flex items-center gap-2">
          <span className={`text-lg ${reconciled ? "text-green-600" : "text-amber-600"}`}>
            {reconciled ? "✓" : "!"}
          </span>
          <div>
            <div className={`font-medium text-sm ${reconciled ? "text-green-800" : "text-amber-800"}`}>
              {reconciled ? "Accounts Reconciled" : "Reconciliation Difference Exists"}
            </div>
            {!reconciled && data && (
              <div className="text-xs text-amber-700 mt-0.5">
                Difference: {fmt(data.difference)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Balance comparison */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-4">GL Cash Balance (Per Books)</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Balance per GL (1000)</span>
              <span className="tabular-nums text-gray-900 font-medium">{fmt(data?.glBalance || 0)}</span>
            </div>
            {data?.bankOnlyItems && data.bankOnlyItems.length > 0 && (
              <>
                <div className="text-xs text-gray-500 pt-2 border-t border-gray-100">Add: Bank-only items not yet in GL</div>
                {data.bankOnlyItems.map((item, i) => (
                  <div key={i} className="flex justify-between pl-3 text-gray-500">
                    <span className="truncate max-w-[200px]">{item.description}</span>
                    <span className="tabular-nums">{fmt(item.deposit - item.withdrawal)}</span>
                  </div>
                ))}
              </>
            )}
            <div className="flex justify-between pt-2 border-t border-gray-200 font-medium">
              <span className="text-gray-900">Adjusted GL Balance</span>
              <span className="tabular-nums text-gray-900">{fmt(data?.adjustedGLBalance || 0)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-4">Bank Statement Balance</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Balance per bank statement</span>
              <span className="tabular-nums text-gray-900 font-medium">{fmt(data?.bankBalance || 0)}</span>
            </div>
            {data?.outstandingDeposits && data.outstandingDeposits.length > 0 && (
              <>
                <div className="text-xs text-gray-500 pt-2 border-t border-gray-100">Add: Deposits in transit</div>
                {data.outstandingDeposits.map((item, i) => (
                  <div key={i} className="flex justify-between pl-3 text-gray-500">
                    <span className="truncate max-w-[200px]">{item.reference}</span>
                    <span className="tabular-nums">{fmt(item.amount)}</span>
                  </div>
                ))}
              </>
            )}
            {data?.outstandingWithdrawals && data.outstandingWithdrawals.length > 0 && (
              <>
                <div className="text-xs text-gray-500 pt-2 border-t border-gray-100">Less: Outstanding cheques</div>
                {data.outstandingWithdrawals.map((item, i) => (
                  <div key={i} className="flex justify-between pl-3 text-gray-500">
                    <span className="truncate max-w-[200px]">{item.reference}</span>
                    <span className="tabular-nums text-red-600">({fmt(item.amount)})</span>
                  </div>
                ))}
              </>
            )}
            <div className="flex justify-between pt-2 border-t border-gray-200 font-medium">
              <span className="text-gray-900">Adjusted Bank Balance</span>
              <span className="tabular-nums text-gray-900">{fmt(data?.adjustedBankBalance || 0)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="text-xs text-gray-500">GL Entries (Cash)</div>
          <div className="text-lg font-medium text-gray-900 mt-1">{data?.glEntryCount || 0}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="text-xs text-gray-500">Bank Statement Lines</div>
          <div className="text-lg font-medium text-gray-900 mt-1">{data?.bankLineCount || 0}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="text-xs text-gray-500">Matched Items</div>
          <div className="text-lg font-medium text-green-700 mt-1">{data?.matchedCount || 0}</div>
        </div>
      </div>

      {/* Saved reconciliations history */}
      {savedRecons.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-lg p-5">
          <h2 className="text-sm font-medium text-gray-700 mb-3">Saved Reconciliations</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-gray-500 border-b border-gray-100">
              <th className="text-left py-2 px-2">Period</th>
              <th className="text-left py-2 px-2">Bank</th>
              <th className="text-right py-2 px-2">Difference</th>
              <th className="text-center py-2 px-2">Status</th>
              <th className="text-right py-2 px-2">Action</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {savedRecons.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 px-2 tabular-nums">{r.periodYear}-{String(r.periodMonth).padStart(2, "0")}</td>
                  <td className="py-2 px-2 font-mono text-xs">{r.bankCode}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{fmt(r.difference)}</td>
                  <td className="py-2 px-2 text-center">
                    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${r.status === "Approved" ? "bg-green-50 text-green-700" : "bg-gray-50 text-gray-600"}`}>{r.status}</span>
                  </td>
                  <td className="py-2 px-2 text-right">
                    {r.status === "Draft" && (
                      <button onClick={() => handleApprove(r.id)} className="text-xs text-green-600 hover:text-green-800 underline" data-print-hide>Approve</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Guidance */}
      <div className="bg-white border border-gray-200 rounded-lg p-5">
        <h2 className="text-sm font-medium text-gray-700 mb-2">How to Reconcile</h2>
        <ol className="text-sm text-gray-600 space-y-1 list-decimal pl-5">
          <li>Import or enter bank statement lines via <span className="font-mono text-xs">API: POST /api/bank-statements</span></li>
          <li>Ensure each bank line has a <span className="font-medium">reference</span> matching the GL journal reference for auto-matching</li>
          <li>Unmatched items appear as outstanding deposits, outstanding cheques, or bank-only items</li>
          <li>Investigate and resolve any remaining difference to achieve full reconciliation</li>
        </ol>
      </div>
    </div>
  );
}

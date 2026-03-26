"use client";

import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { ExportMenu } from "@/components/ui/export-menu";

interface AcctRow { accountCode: string; accountName: string; type: string; net: number }

export default function PnLPage() {
  const { data: reportData, loading } = useFetch<{ accounts: AcctRow[] }>("/api/reports", { accounts: [] });
  const accounts = reportData.accounts || [];

  const revenue = accounts.filter((a) => a.type === "Revenue");
  const expenses = accounts.filter((a) => a.type === "Expense");
  const totalRevenue = revenue.reduce((s, a) => s + a.net, 0);
  const totalExpenses = expenses.reduce((s, a) => s + a.net, 0);
  const netIncome = totalRevenue - totalExpenses;

  const fmt = (n: number) => formatCurrency(n);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Profit &amp; Loss Statement</h1>
          <p className="text-sm text-gray-500">For the period ended</p>
        </div>
        <ExportMenu headers={["Code", "Account", "Type", "Net"]} rows={[...revenue, ...expenses].map(a => [a.accountCode, a.accountName, a.type, a.net])} filename="profit-loss" title="Profit & Loss Statement" />
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-6">
        {loading ? (
          <div className="text-sm text-gray-400">Loading...</div>
        ) : (
          <>
            <section>
              <h2 className="text-sm font-medium text-gray-900 uppercase tracking-wide mb-3">Revenue</h2>
              {revenue.length === 0 ? (
                <div className="text-sm text-gray-400 pl-4">No revenue entries yet.</div>
              ) : (
                <div className="space-y-1 pl-4">
                  {revenue.map((a) => (
                    <div key={a.accountCode} className="flex justify-between text-sm">
                      <span className="text-gray-700">{a.accountCode} — {a.accountName}</span>
                      <span className="tabular-nums text-gray-900">{fmt(a.net)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-medium border-t border-gray-100 pt-1 mt-2">
                    <span>Total Revenue</span><span className="tabular-nums">{fmt(totalRevenue)}</span>
                  </div>
                </div>
              )}
            </section>

            <hr className="border-gray-200" />

            <section>
              <h2 className="text-sm font-medium text-gray-900 uppercase tracking-wide mb-3">Expenses</h2>
              {expenses.length === 0 ? (
                <div className="text-sm text-gray-400 pl-4">No expense entries yet.</div>
              ) : (
                <div className="space-y-1 pl-4">
                  {expenses.map((a) => (
                    <div key={a.accountCode} className="flex justify-between text-sm">
                      <span className="text-gray-700">{a.accountCode} — {a.accountName}</span>
                      <span className="tabular-nums text-gray-900">{fmt(a.net)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-medium border-t border-gray-100 pt-1 mt-2">
                    <span>Total Expenses</span><span className="tabular-nums">{fmt(totalExpenses)}</span>
                  </div>
                </div>
              )}
            </section>

            <hr className="border-gray-300" />

            <div className="flex justify-between items-center font-semibold text-gray-900">
              <span>Net Income</span>
              <span className={`tabular-nums ${netIncome >= 0 ? "text-green-700" : "text-red-700"}`}>{fmt(netIncome)}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

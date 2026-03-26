"use client";

import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { ExportMenu } from "@/components/ui/export-menu";

interface AcctRow { accountCode: string; accountName: string; type: string; net: number }

export default function BalanceSheetPage() {
  const { data: reportData, loading } = useFetch<{ accounts: AcctRow[]; summary: { totalAssets: number; totalLiabilities: number; totalEquity: number; netIncome: number } | null }>("/api/reports", { accounts: [], summary: null });
  const accounts = reportData.accounts || [];
  const summary = reportData.summary ?? null;

  const assets = accounts.filter((a) => a.type === "Asset");
  const liabilities = accounts.filter((a) => a.type === "Liability");
  const equity = accounts.filter((a) => a.type === "Equity");

  const fmt = (n: number) => formatCurrency(n);

  const Section = ({ title, items, total }: { title: string; items: AcctRow[]; total: number }) => (
    <section>
      <h2 className="text-sm font-medium text-gray-900 uppercase tracking-wide mb-3">{title}</h2>
      {items.length === 0 ? (
        <div className="text-sm text-gray-400 pl-4">No {title.toLowerCase()} balances.</div>
      ) : (
        <div className="space-y-1 pl-4">
          {items.map((a) => (
            <div key={a.accountCode} className="flex justify-between text-sm">
              <span className="text-gray-700">{a.accountCode} — {a.accountName}</span>
              <span className="tabular-nums text-gray-900">{fmt(a.net)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-between mt-3 pt-2 border-t border-gray-100 font-medium text-gray-900 text-sm">
        <span>Total {title}</span>
        <span className="tabular-nums">{fmt(total)}</span>
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Balance Sheet</h1>
          <p className="text-sm text-gray-500">As at period end</p>
        </div>
        <ExportMenu headers={["Code", "Account", "Type", "Net"]} rows={accounts.map(a => [a.accountCode, a.accountName, a.type, a.net])} filename="balance-sheet" title="Balance Sheet" />
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-6">
        {loading ? (
          <div className="text-sm text-gray-400">Loading...</div>
        ) : (
          <>
            <Section title="Assets" items={assets} total={summary?.totalAssets || 0} />
            <hr className="border-gray-200" />
            <Section title="Liabilities" items={liabilities} total={summary?.totalLiabilities || 0} />
            <hr className="border-gray-200" />
            <Section title="Equity" items={equity} total={summary?.totalEquity || 0} />

            {summary && summary.netIncome !== 0 && (
              <div className="flex justify-between text-sm pl-4">
                <span className="text-gray-700">Current Period Net Income</span>
                <span className="tabular-nums text-gray-900">{fmt(summary.netIncome)}</span>
              </div>
            )}

            <hr className="border-gray-300" />

            <div className="flex justify-between items-center font-semibold text-gray-900">
              <span>Total Liabilities + Equity</span>
              <span className="tabular-nums">{fmt((summary?.totalLiabilities || 0) + (summary?.totalEquity || 0) + (summary?.netIncome || 0))}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

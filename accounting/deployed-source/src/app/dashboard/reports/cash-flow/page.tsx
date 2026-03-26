"use client";

import { useFetch } from "@/hooks/use-fetch";
import { formatCurrencyAccounting } from "@/lib/format";

interface CashFlowData {
  operating: { label: string; amount: number }[];
  investing: { label: string; amount: number }[];
  financing: { label: string; amount: number }[];
  totalOperating: number;
  totalInvesting: number;
  totalFinancing: number;
  netChange: number;
  openingCash: number;
  closingCash: number;
}

export default function CashFlowPage() {
  const { data, loading } = useFetch<CashFlowData | null>("/api/reports/cash-flow", null);

  const fmt = (n: number) => formatCurrencyAccounting(n);

  const Section = ({
    title,
    items,
    total,
  }: {
    title: string;
    items: { label: string; amount: number }[];
    total: number;
  }) => (
    <section>
      <h2 className="text-sm font-medium text-gray-900 uppercase tracking-wide mb-3">{title}</h2>
      {items.length === 0 ? (
        <div className="text-sm text-gray-400 pl-4">No activity.</div>
      ) : (
        <div className="space-y-1 pl-4">
          {items.map((item, i) => (
            <div key={i} className="flex justify-between text-sm">
              <span className="text-gray-700">{item.label}</span>
              <span className={`tabular-nums ${item.amount >= 0 ? "text-gray-900" : "text-red-700"}`}>
                {fmt(item.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-between mt-3 pt-2 border-t border-gray-100 font-medium text-sm">
        <span className="text-gray-900">Net {title}</span>
        <span className={`tabular-nums ${total >= 0 ? "text-gray-900" : "text-red-700"}`}>{fmt(total)}</span>
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Cash Flow Statement</h1>
        <p className="text-sm text-gray-500">Cash inflows and outflows — Indirect method</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-6">
        {loading ? (
          <div className="text-sm text-gray-400 text-center py-12">Loading...</div>
        ) : !data || (data.operating.length === 0 && data.investing.length === 0 && data.financing.length === 0) ? (
          <div className="text-sm text-gray-400 text-center py-12">
            No cash transactions posted yet. Record payments to see cash flow.
          </div>
        ) : (
          <>
            <Section title="Operating Activities" items={data.operating} total={data.totalOperating} />
            <hr className="border-gray-200" />
            <Section title="Investing Activities" items={data.investing} total={data.totalInvesting} />
            <hr className="border-gray-200" />
            <Section title="Financing Activities" items={data.financing} total={data.totalFinancing} />
            <hr className="border-gray-300" />

            <div className="flex justify-between items-center font-semibold text-gray-900">
              <span>Net Change in Cash</span>
              <span className={`tabular-nums ${data.netChange >= 0 ? "text-green-700" : "text-red-700"}`}>
                {fmt(data.netChange)}
              </span>
            </div>

            {(data.openingCash != null || data.closingCash != null) && (
              <div className="space-y-1 pt-2 border-t border-gray-200">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Opening Cash Balance</span>
                  <span className="tabular-nums">{fmt(data.openingCash || 0)}</span>
                </div>
                <div className="flex justify-between text-sm font-medium text-gray-900">
                  <span>Closing Cash Balance</span>
                  <span className="tabular-nums">{fmt(data.closingCash || 0)}</span>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { KpiCard } from "@/components/ui/kpi-card";
import { CardSkeleton } from "@/components/ui/skeleton";

interface TrustData {
  period: { year: number; month: number };
  trustLiability: {
    opening: number;
    premiumsReceived: number;
    premiumsRemitted: number;
    commissionTransferred: number;
    closing: number;
  };
  trustCash: {
    opening: number;
    receipts: number;
    disbursements: number;
    closing: number;
  };
  difference: number;
  isReconciled: boolean;
}

const MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function TrustReconciliationPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const { data, loading } = useFetch<TrustData | null>(`/api/reports/trust-reconciliation?year=${year}&month=${month}`, null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Trust Reconciliation</h1>
        <div className="flex gap-2" data-print-hide>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>{MONTH_NAMES[m]}</option>
            ))}
          </select>
          <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} min={2020} max={2030}
            className="w-20 border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Trust Liability (GL 2300)" value={formatCurrency(data.trustLiability.closing)} />
            <KpiCard label="Trust Cash (GL 1050)" value={formatCurrency(data.trustCash.closing)} />
            <KpiCard label="Difference" value={formatCurrency(data.difference)} accent={data.isReconciled ? "success" : "danger"} />
            <KpiCard label="Status" value={data.isReconciled ? "Reconciled" : "Unreconciled"} accent={data.isReconciled ? "success" : "danger"} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Trust Liability Movement */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <h2 className="text-sm font-semibold text-gray-900 mb-4">Trust Liability (GL 2300)</h2>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-100">
                  <tr><td className="py-2 text-gray-600">Opening balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.trustLiability.opening)}</td></tr>
                  <tr><td className="py-2 text-gray-600">(+) Premiums received from clients</td><td className="py-2 text-right tabular-nums text-green-600">{formatCurrency(data.trustLiability.premiumsReceived)}</td></tr>
                  <tr><td className="py-2 text-gray-600">(-) Premiums remitted to insurers</td><td className="py-2 text-right tabular-nums text-red-600">({formatCurrency(data.trustLiability.premiumsRemitted)})</td></tr>
                  <tr><td className="py-2 text-gray-600">(-) Commission transferred to operating</td><td className="py-2 text-right tabular-nums text-red-600">({formatCurrency(data.trustLiability.commissionTransferred)})</td></tr>
                  <tr className="font-semibold border-t border-gray-300"><td className="py-2">Closing balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.trustLiability.closing)}</td></tr>
                </tbody>
              </table>
            </div>

            {/* Trust Cash Movement */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <h2 className="text-sm font-semibold text-gray-900 mb-4">Trust Cash (GL 1050 — RHB)</h2>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-100">
                  <tr><td className="py-2 text-gray-600">Opening balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.trustCash.opening)}</td></tr>
                  <tr><td className="py-2 text-gray-600">(+) Receipts into trust</td><td className="py-2 text-right tabular-nums text-green-600">{formatCurrency(data.trustCash.receipts)}</td></tr>
                  <tr><td className="py-2 text-gray-600">(-) Disbursements from trust</td><td className="py-2 text-right tabular-nums text-red-600">({formatCurrency(data.trustCash.disbursements)})</td></tr>
                  <tr className="font-semibold border-t border-gray-300"><td className="py-2">Closing balance</td><td className="py-2 text-right tabular-nums">{formatCurrency(data.trustCash.closing)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className={`p-4 rounded-lg border ${data.isReconciled ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"}`}>
            <p className={`text-sm font-medium ${data.isReconciled ? "text-green-800" : "text-red-800"}`}>
              {data.isReconciled
                ? `Trust account reconciled for ${MONTH_NAMES[month]} ${year}. Liability equals cash.`
                : `Unreconciled difference of ${formatCurrency(data.difference)} for ${MONTH_NAMES[month]} ${year}. Investigate outstanding items.`}
            </p>
          </div>
        </>
      ) : (
        <p className="text-gray-400 text-center py-12">No data available.</p>
      )}
    </div>
  );
}

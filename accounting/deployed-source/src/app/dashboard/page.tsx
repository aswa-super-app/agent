"use client";

import { useFetch } from "@/hooks/use-fetch";
import Link from "next/link";
import { formatCurrency } from "@/lib/format";
import { KpiCard } from "@/components/ui/kpi-card";
import { CardSkeleton } from "@/components/ui/skeleton";

interface Summary {
  totalAssets: number;
  totalLiabilities: number;
  totalRevenue: number;
  totalExpenses: number;
  netIncome: number;
}

interface Alert {
  label: string;
  count: number;
  severity: "red" | "amber" | "blue";
  href: string;
}

const severityStyles: Record<string, string> = {
  red: "bg-red-50 border-red-200 text-red-800",
  amber: "bg-amber-50 border-amber-200 text-amber-800",
  blue: "bg-blue-50 border-blue-200 text-blue-800",
};

const severityDot: Record<string, string> = {
  red: "bg-red-500",
  amber: "bg-amber-500",
  blue: "bg-blue-500",
};

export default function DashboardPage() {
  const { data: reportData } = useFetch<{ summary: Summary | null }>("/api/reports", { summary: null });
  const { data: alertData } = useFetch<{ alerts: Alert[] }>("/api/dashboard/alerts", { alerts: [] });
  const summary = reportData.summary ?? null;
  const alerts = alertData.alerts ?? [];

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>

      {/* Alerts */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-medium text-gray-600">Action Required</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {alerts.map((a) => (
              <Link key={a.label} href={a.href}
                className={`flex items-center gap-3 px-4 py-3 border rounded-lg text-sm transition-colors hover:opacity-80 ${severityStyles[a.severity]}`}>
                <span className={`w-2 h-2 rounded-full shrink-0 ${severityDot[a.severity]}`} />
                <span className="font-medium tabular-nums">{a.count}</span>
                <span>{a.label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summary ? (
          <>
            <KpiCard label="Total Assets" value={formatCurrency(summary.totalAssets)} />
            <KpiCard label="Total Liabilities" value={formatCurrency(summary.totalLiabilities)} />
            <KpiCard label="Revenue (YTD)" value={formatCurrency(summary.totalRevenue)} />
            <KpiCard label="Net Income (YTD)" value={formatCurrency(summary.netIncome)} />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        )}
      </div>

      {/* Quick actions */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h2 className="text-sm font-medium text-gray-900 mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <a
            href="/dashboard/journals"
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors"
          >
            New Journal Entry
          </a>
          <a
            href="/dashboard/invoices"
            className="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors"
          >
            New Invoice
          </a>
          <a
            href="/dashboard/payments"
            className="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors"
          >
            Record Payment
          </a>
          <a
            href="/dashboard/reports"
            className="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors"
          >
            View Reports
          </a>
        </div>
      </div>
    </div>
  );
}

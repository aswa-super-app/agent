"use client";

import Link from "next/link";
import { useFetch } from "@/hooks/use-fetch";
import { TABLE_CONFIGS, CATEGORY_META, type TableCategory } from "@/lib/table-configs";
import { KpiCard } from "@/components/ui/kpi-card";
import { CardSkeleton } from "@/components/ui/skeleton";

interface TableCount {
  table: string;
  count: number;
}

export default function TablesOverviewPage() {
  const { data: counts, loading } = useFetch<TableCount[]>("/api/tables", []);

  const countMap = new Map(counts.map((c) => [c.table, c.count]));
  const totalRows = counts.reduce((s, c) => s + c.count, 0);
  const totalTables = TABLE_CONFIGS.length;

  // Group configs by category
  const grouped = new Map<TableCategory, typeof TABLE_CONFIGS>();
  for (const t of TABLE_CONFIGS) {
    const arr = grouped.get(t.category) || [];
    arr.push(t);
    grouped.set(t.category, arr);
  }

  const categories = Object.entries(CATEGORY_META) as [TableCategory, (typeof CATEGORY_META)[TableCategory]][];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Database Tables</h1>
        <p className="text-sm text-gray-500">
          Browse all {totalTables} tables in the system
        </p>
      </div>

      {/* Global KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard label="Total Tables" value={totalTables} />
            <KpiCard label="Total Rows" value={totalRows.toLocaleString()} />
            <KpiCard label="Categories" value={categories.length} />
            <KpiCard
              label="Largest Table"
              value={
                counts.length
                  ? `${counts.reduce((a, b) => (a.count > b.count ? a : b)).table} (${counts.reduce((a, b) => (a.count > b.count ? a : b)).count.toLocaleString()})`
                  : "—"
              }
            />
          </>
        )}
      </div>

      {/* Category sections */}
      {categories.map(([catKey, catMeta]) => {
        const tables = grouped.get(catKey) || [];
        if (tables.length === 0) return null;

        return (
          <div key={catKey}>
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-gray-900">{catMeta.label}</h2>
              <p className="text-xs text-gray-500">{catMeta.description}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {tables.map((t) => {
                const rowCount = countMap.get(t.name);
                return (
                  <Link
                    key={t.name}
                    href={`/dashboard/tables/${t.name}`}
                    className="block bg-white border border-gray-200 rounded-lg p-4 hover:border-gray-300 hover:shadow-sm transition-all group"
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-xl">{t.icon}</span>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-medium text-gray-900 group-hover:text-blue-600 transition-colors truncate">
                          {t.displayName}
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                          {t.description}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-xs font-medium tabular-nums text-gray-700">
                            {loading ? "…" : (rowCount?.toLocaleString() ?? "0")} rows
                          </span>
                          <span className="text-xs text-gray-400">·</span>
                          <span className="text-xs text-gray-400">
                            {t.columns.length} cols
                          </span>
                        </div>
                      </div>
                      <svg
                        className="w-4 h-4 text-gray-300 group-hover:text-gray-500 mt-0.5 flex-shrink-0 transition-colors"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 5l7 7-7 7"
                        />
                      </svg>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

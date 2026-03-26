"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useFetch } from "@/hooks/use-fetch";
import { getTableConfig } from "@/lib/table-configs";
import { GenericDataTable } from "@/components/tables/generic-data-table";
import { TablePagination } from "@/components/tables/table-pagination";
import { TableFilters } from "@/components/tables/table-filters";
import { ExportButton } from "@/components/tables/export-button";
import { KpiCard } from "@/components/ui/kpi-card";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

interface TableResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const EMPTY_RESPONSE: TableResponse = { data: [], total: 0, page: 1, pageSize: 50, totalPages: 0 };

export default function DynamicTablePage() {
  const params = useParams();
  const tableName = params.table as string;
  const config = getTableConfig(tableName);

  // State
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [sortField, setSortField] = useState(config?.defaultSort.field || "id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(config?.defaultSort.direction || "desc");
  const [search, setSearch] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [visibleCols, setVisibleCols] = useState<Set<string>>(
    () => new Set(config?.columns.filter((c) => c.defaultVisible).map((c) => c.key) || [])
  );

  // Debounced search
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    timerRef.current = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timerRef.current);
  }, [search]);

  // Reset to page 1 when search/filters change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filterValues]);

  // Build API URL
  const buildUrl = useCallback(() => {
    const p = new URLSearchParams();
    p.set("page", String(page));
    p.set("pageSize", String(pageSize));
    p.set("sort", sortField);
    p.set("dir", sortDir);
    if (debouncedSearch) p.set("search", debouncedSearch);
    for (const [k, v] of Object.entries(filterValues)) {
      if (v) p.set(`filter_${k}`, v);
    }
    return `/api/tables/${tableName}?${p.toString()}`;
  }, [tableName, page, pageSize, sortField, sortDir, debouncedSearch, filterValues]);

  const { data: response, loading, error } = useFetch<TableResponse>(buildUrl(), EMPTY_RESPONSE);

  // Handlers
  const handleSort = useCallback(
    (field: string) => {
      if (field === sortField) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      } else {
        setSortField(field);
        setSortDir("asc");
      }
      setPage(1);
    },
    [sortField]
  );

  const handlePageChange = useCallback((p: number) => setPage(p), []);

  const handlePageSizeChange = useCallback((s: number) => {
    setPageSize(s);
    setPage(1);
  }, []);

  const handleToggleColumn = useCallback((key: string) => {
    setVisibleCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleFilterChange = useCallback((key: string, value: string) => {
    setFilterValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
  }, []);

  // Unknown table guard
  if (!config) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-center">
          <h2 className="text-lg font-semibold text-red-800">Table Not Found</h2>
          <p className="text-sm text-red-600 mt-1">
            No configuration found for table &ldquo;{tableName}&rdquo;.
          </p>
          <Link
            href="/dashboard/tables"
            className="mt-3 inline-block text-sm text-blue-600 hover:underline"
          >
            ← Back to all tables
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
            <Link href="/dashboard/tables" className="hover:text-gray-700">
              Tables
            </Link>
            <span>/</span>
            <span className="text-gray-700">{config.displayName}</span>
          </div>
          <h1 className="text-lg font-semibold text-gray-900">
            {config.icon} {config.displayName}
          </h1>
          <p className="text-sm text-gray-500">{config.description}</p>
        </div>
        <ExportButton
          columns={config.columns}
          visibleCols={visibleCols}
          rows={response.data}
          filename={tableName}
        />
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {loading && !response.total ? (
          Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard label="Total Records" value={response.total.toLocaleString()} />
            <KpiCard label="Columns" value={config.columns.length} />
            <KpiCard
              label="Showing"
              value={`${response.data.length} of ${response.total.toLocaleString()}`}
            />
          </>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <strong>Failed to load data:</strong> {error}
        </div>
      )}

      {/* Filters and search */}
      <TableFilters
        columns={config.columns}
        visibleCols={visibleCols}
        onToggleColumn={handleToggleColumn}
        searchValue={search}
        onSearchChange={handleSearchChange}
        searchPlaceholder={`Search ${config.displayName.toLowerCase()}…`}
        filters={config.filters}
        filterValues={filterValues}
        onFilterChange={handleFilterChange}
      />

      {/* Table */}
      {loading ? (
        <TableSkeleton />
      ) : (
        <GenericDataTable
          columns={config.columns}
          rows={response.data}
          visibleCols={visibleCols}
          sortField={sortField}
          sortDir={sortDir}
          onSort={handleSort}
          emptyMessage={`No ${config.displayName.toLowerCase()} found.`}
        />
      )}

      {/* Pagination */}
      {response.totalPages > 1 && (
        <TablePagination
          page={response.page}
          totalPages={response.totalPages}
          total={response.total}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
        />
      )}
    </div>
  );
}

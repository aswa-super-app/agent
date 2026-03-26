"use client";

import { useState, useCallback } from "react";
import type { ColumnConfig, FilterOption } from "@/lib/table-configs";

interface TableFiltersProps {
  columns: ColumnConfig[];
  visibleCols: Set<string>;
  onToggleColumn: (key: string) => void;
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: FilterOption[];
  filterValues: Record<string, string>;
  onFilterChange: (key: string, value: string) => void;
}

export function TableFilters({
  columns,
  visibleCols,
  onToggleColumn,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search…",
  filters,
  filterValues,
  onFilterChange,
}: TableFiltersProps) {
  const [showColPicker, setShowColPicker] = useState(false);
  const activeCount = columns.filter((c) => visibleCols.has(c.key)).length;

  const handleSearchInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onSearchChange(e.target.value);
    },
    [onSearchChange]
  );

  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3" data-print-hide>
      {/* Search */}
      <div className="relative flex-1 min-w-[200px]">
        <input
          type="text"
          value={searchValue}
          onChange={handleSearchInput}
          placeholder={searchPlaceholder}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white pl-8"
          aria-label="Search"
        />
        <svg
          className="absolute left-2.5 top-2.5 w-4 h-4 text-gray-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
      </div>

      {/* Filters */}
      {filters?.map((f) => (
        <div key={f.key}>
          {f.type === "select" && f.options ? (
            <select
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              value={filterValues[f.key] || ""}
              onChange={(e) => onFilterChange(f.key, e.target.value)}
              aria-label={f.label}
            >
              <option value="">All {f.label}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : f.type === "boolean" ? (
            <select
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              value={filterValues[f.key] || ""}
              onChange={(e) => onFilterChange(f.key, e.target.value)}
              aria-label={f.label}
            >
              <option value="">All</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          ) : (
            <input
              type="text"
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
              placeholder={f.label}
              value={filterValues[f.key] || ""}
              onChange={(e) => onFilterChange(f.key, e.target.value)}
              aria-label={f.label}
            />
          )}
        </div>
      ))}

      {/* Column picker */}
      <div className="relative">
        <button
          onClick={() => setShowColPicker((v) => !v)}
          className="px-3 py-2 text-sm border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
          aria-label="Toggle columns"
        >
          Columns ({activeCount})
        </button>
        {showColPicker && (
          <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-lg shadow-lg p-3 w-56 max-h-80 overflow-y-auto">
            {columns.map((c) => (
              <label
                key={c.key}
                className="flex items-center gap-2 py-1 text-sm text-gray-700 cursor-pointer hover:text-gray-900"
              >
                <input
                  type="checkbox"
                  checked={visibleCols.has(c.key)}
                  onChange={() => onToggleColumn(c.key)}
                  className="rounded border-gray-300"
                />
                {c.label}
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

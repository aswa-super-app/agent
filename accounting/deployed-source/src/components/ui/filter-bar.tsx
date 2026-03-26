"use client";

import React from "react";
import { ExportMenu } from "@/components/ui/export-menu";

export interface FilterBarExport {
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  title?: string;
}

export interface FilterBarProps {
  /** Search input value. */
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  /** Optional status / category filter. */
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  filterOptions?: { value: string; label: string }[];
  filterPlaceholder?: string;
  /** Export data — passed through to ExportMenu. */
  exportData?: FilterBarExport;
  /** Extra elements rendered on the right (e.g. "New Invoice" button). */
  children?: React.ReactNode;
}

/**
 * Reusable toolbar for table pages: search bar + optional filter dropdown
 * + optional export menu + slot for action buttons.
 */
export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Search…",
  filterValue,
  onFilterChange,
  filterOptions,
  filterPlaceholder = "All",
  exportData,
  children,
}: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {/* Search */}
      <input
        type="text"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder}
        className="border border-gray-300 rounded px-3 py-2 text-sm w-64 focus:outline-none focus:ring-1 focus:ring-gray-400"
      />

      {/* Optional filter dropdown */}
      {filterOptions && onFilterChange && (
        <select
          value={filterValue ?? ""}
          onChange={(e) => onFilterChange(e.target.value)}
          className="border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400"
        >
          <option value="">{filterPlaceholder}</option>
          {filterOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}

      {/* Export */}
      {exportData && (
        <ExportMenu
          headers={exportData.headers}
          rows={exportData.rows}
          filename={exportData.filename}
          title={exportData.title}
        />
      )}

      {/* Slot for primary action buttons */}
      {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
    </div>
  );
}

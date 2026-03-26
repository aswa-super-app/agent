// Shared table primitives: sticky header, sortable columns, right-aligned numbers

import { ReactNode } from "react";

/* ─── Container ─── */
interface DataTableProps {
  children: ReactNode;
  className?: string;
}

export function DataTable({ children, className = "" }: DataTableProps) {
  return (
    <div className={`bg-white border border-gray-200 rounded-lg overflow-hidden ${className}`}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">{children}</table>
      </div>
    </div>
  );
}

/* ─── Head ─── */
export function Thead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 bg-gray-50 z-10">{children}</thead>;
}

/* ─── Header cell ─── */
type SortDir = "asc" | "desc" | null;

interface ThProps {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  sortDir?: SortDir;
  onSort?: () => void;
  className?: string;
}

export function Th({ children, align = "left", sortDir, onSort, className = "" }: ThProps) {
  const alignCls = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  const sortable = !!onSort;

  return (
    <th
      className={`px-3 py-2 text-xs font-medium text-gray-500 uppercase tracking-wide ${alignCls} ${sortable ? "cursor-pointer select-none hover:text-gray-700" : ""} ${className}`}
      onClick={onSort}
      aria-sort={sortDir === "asc" ? "ascending" : sortDir === "desc" ? "descending" : undefined}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {sortDir === "asc" && <span aria-hidden>↑</span>}
        {sortDir === "desc" && <span aria-hidden>↓</span>}
      </span>
    </th>
  );
}

/* ─── Data cell ─── */
interface TdProps {
  children?: ReactNode;
  align?: "left" | "right" | "center";
  mono?: boolean;
  className?: string;
  colSpan?: number;
}

export function Td({ children, align = "left", mono, className = "", colSpan }: TdProps) {
  const alignCls = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  return (
    <td colSpan={colSpan} className={`px-3 py-2 text-gray-700 ${alignCls} ${mono ? "tabular-nums" : ""} ${className}`}>
      {children}
    </td>
  );
}

/* ─── Body ─── */
export function Tbody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-gray-100">{children}</tbody>;
}

/* ─── Footer ─── */
export function Tfoot({ children }: { children: ReactNode }) {
  return <tfoot className="border-t-2 border-gray-300 bg-gray-50 font-semibold">{children}</tfoot>;
}

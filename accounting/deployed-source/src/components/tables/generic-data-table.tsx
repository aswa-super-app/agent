"use client";

import { formatCurrency, formatDateShort, formatNumber } from "@/lib/format";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  DataTable as DataTableContainer,
  Thead,
  Th,
  Td,
  Tbody,
} from "@/components/ui/data-table";
import type { ColumnConfig } from "@/lib/table-configs";

interface GenericDataTableProps {
  columns: ColumnConfig[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rows: Record<string, any>[];
  visibleCols: Set<string>;
  sortField: string;
  sortDir: "asc" | "desc";
  onSort: (field: string) => void;
  emptyMessage?: string;
}

/** Format a cell value according to the column type */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatCell(value: any, type: ColumnConfig["type"]): React.ReactNode {
  if (value === null || value === undefined) return "—";

  switch (type) {
    case "currency":
      return typeof value === "number" ? formatCurrency(value) : String(value);
    case "date":
      return formatDateShort(String(value));
    case "number":
      return typeof value === "number" ? formatNumber(value, value % 1 === 0 ? 0 : 2) : String(value);
    case "boolean":
      return (
        <span
          className={`text-xs px-1.5 py-0.5 rounded ${
            value ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-400"
          }`}
        >
          {value ? "Yes" : "No"}
        </span>
      );
    case "status":
      return <StatusBadge status={String(value)} />;
    case "array":
      if (Array.isArray(value)) {
        return (
          <div className="flex flex-wrap gap-1">
            {value.map((v, i) => (
              <span
                key={i}
                className="text-xs px-1 py-0.5 rounded bg-gray-100 text-gray-600 font-mono"
              >
                {String(v)}
              </span>
            ))}
          </div>
        );
      }
      return String(value);
    case "id":
      return (
        <span className="font-mono text-xs text-gray-500">
          {String(value).slice(0, 8)}…
        </span>
      );
    default:
      return String(value);
  }
}

export function GenericDataTable({
  columns,
  rows,
  visibleCols,
  sortField,
  sortDir,
  onSort,
  emptyMessage = "No records found.",
}: GenericDataTableProps) {
  const visibleColumns = columns.filter((c) => visibleCols.has(c.key));

  return (
    <div className="overflow-x-auto">
      <DataTableContainer>
        <Thead>
          <tr>
            {visibleColumns.map((col) => (
              <Th
                key={col.key}
                align={col.align}
                sortable={col.sortable}
                sorted={sortField === col.key ? sortDir : undefined}
                onSort={col.sortable ? () => onSort(col.key) : undefined}
              >
                {col.label}
              </Th>
            ))}
          </tr>
        </Thead>
        <Tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={visibleColumns.length}
                className="px-4 py-8 text-center text-gray-400"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr key={row.id ?? idx} className="hover:bg-gray-50">
                {visibleColumns.map((col) => (
                  <Td
                    key={col.key}
                    align={col.align}
                    mono={col.type === "currency" || col.type === "number"}
                  >
                    {formatCell(row[col.key], col.type)}
                  </Td>
                ))}
              </tr>
            ))
          )}
        </Tbody>
      </DataTableContainer>
    </div>
  );
}

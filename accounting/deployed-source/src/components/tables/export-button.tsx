"use client";

import { exportToCSV, exportToExcel, exportToPDF } from "@/lib/export";
import { useState } from "react";
import type { ColumnConfig } from "@/lib/table-configs";

interface ExportButtonProps {
  columns: ColumnConfig[];
  visibleCols: Set<string>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rows: Record<string, any>[];
  filename: string;
}

export function ExportButton({
  columns,
  visibleCols,
  rows,
  filename,
}: ExportButtonProps) {
  const [open, setOpen] = useState(false);

  const getExportData = () => {
    const visibleColumns = columns.filter((c) => visibleCols.has(c.key));
    const headers = visibleColumns.map((c) => c.label);
    const dataRows = rows.map((row) =>
      visibleColumns.map((c) => {
        const v = row[c.key];
        if (v === null || v === undefined) return "";
        if (Array.isArray(v)) return v.join("; ");
        if (typeof v === "boolean") return v ? "Yes" : "No";
        return v;
      })
    );
    return { headers, dataRows };
  };

  const handleCSV = () => {
    const { headers, dataRows } = getExportData();
    exportToCSV(headers, dataRows, filename);
    setOpen(false);
  };

  const handleExcel = async () => {
    const { headers, dataRows } = getExportData();
    await exportToExcel(headers, dataRows, filename);
    setOpen(false);
  };

  const handlePDF = async () => {
    const { headers, dataRows } = getExportData();
    await exportToPDF(headers, dataRows, filename, filename);
    setOpen(false);
  };

  return (
    <div className="relative" data-print-hide>
      <button
        onClick={() => setOpen((v) => !v)}
        className="px-3 py-2 text-sm border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
        aria-label="Export data"
      >
        Export ▾
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-lg shadow-lg py-1 w-36">
          <button
            onClick={handleCSV}
            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
          >
            CSV
          </button>
          <button
            onClick={handleExcel}
            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
          >
            Excel (.xlsx)
          </button>
          <button
            onClick={handlePDF}
            className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
          >
            PDF
          </button>
        </div>
      )}
    </div>
  );
}

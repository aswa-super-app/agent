"use client";

import { useState, useRef, useEffect } from "react";
import { exportToCSV, exportToExcel, exportToPDF } from "@/lib/export";

interface ExportMenuProps {
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  title?: string;
}

export function ExportMenu({ headers, rows, filename, title }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors inline-flex items-center gap-1"
        aria-label="Export data"
      >
        Export
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-36 bg-white border border-gray-200 rounded-lg shadow-lg z-20 py-1">
          <button
            onClick={() => { exportToCSV(headers, rows, filename); setOpen(false); }}
            className="w-full text-left px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            CSV (.csv)
          </button>
          <button
            onClick={() => { exportToExcel(headers, rows, filename); setOpen(false); }}
            className="w-full text-left px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Excel (.xlsx)
          </button>
          <button
            onClick={() => { exportToPDF(headers, rows, filename, title); setOpen(false); }}
            className="w-full text-left px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            PDF (.pdf)
          </button>
        </div>
      )}
    </div>
  );
}

// CSV, Excel, PDF export and print utilities

/** Generate and download a CSV file from headers + rows */
export function exportToCSV(
  headers: string[],
  rows: (string | number)[][],
  filename: string
) {
  const escape = (v: string | number) => {
    const s = String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const csv = [
    headers.map(escape).join(","),
    ...rows.map((row) => row.map(escape).join(",")),
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Generate and download an Excel (.xlsx) file from headers + rows */
export async function exportToExcel(
  headers: string[],
  rows: (string | number)[][],
  filename: string,
  sheetName = "Sheet1"
) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

  // Auto-size columns based on max content width
  ws["!cols"] = headers.map((h, i) => {
    let max = h.length;
    for (const row of rows) {
      const len = String(row[i] ?? "").length;
      if (len > max) max = len;
    }
    return { wch: Math.min(max + 2, 40) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

/** Generate and download a PDF file from headers + rows using jsPDF */
export async function exportToPDF(
  headers: string[],
  rows: (string | number)[][],
  filename: string,
  title?: string
) {
  const { default: jsPDF } = await import("jspdf");
  await import("jspdf-autotable");

  const doc = new jsPDF({
    orientation: headers.length > 6 ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });

  // Title
  if (title) {
    doc.setFontSize(14);
    doc.text(title, 14, 15);
  }

  // Generated date
  doc.setFontSize(8);
  doc.setTextColor(130);
  doc.text(`Generated: ${new Date().toLocaleDateString("en-MY")}`, 14, title ? 22 : 12);
  doc.setTextColor(0);

  // Table
  (doc as unknown as { autoTable: (opts: Record<string, unknown>) => void }).autoTable({
    head: [headers],
    body: rows.map((r) => r.map(String)),
    startY: title ? 26 : 16,
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [55, 65, 81], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [249, 250, 251] },
  });

  doc.save(`${filename}.pdf`);
}

/** Trigger browser print dialog */
export function printView() {
  window.print();
}

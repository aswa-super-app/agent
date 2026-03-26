"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import type { BankStatementLine as StatementLine, BankStatementDocument as UploadedDoc, BankStatementImportResult as ImportResult } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Pagination, paginate } from "@/components/ui/pagination";
import { useFetch } from "@/hooks/use-fetch";
import { apiDelete } from "@/hooks/use-api-client";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const BANKS = [
  { code: "MBB", name: "Maybank — Operations Account", glCode: "1000" },
  { code: "RHB", name: "RHB Bank — Client Trust Account", glCode: "1050" },
];

export default function BankStatementsPage() {
  const [tab, setTab] = useState<"transactions" | "documents" | "import">("transactions");
  const [bankFilter, setBankFilter] = useState<string>("ALL");
  const [docs, setDocs] = useState<UploadedDoc[]>([]);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const csvRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const [pdfBank, setPdfBank] = useState("MBB");
  const [pdfMonth, setPdfMonth] = useState(1);
  const [pdfYear, setPdfYear] = useState(2025);

  // Fetch transaction lines
  const txnUrl = bankFilter === "ALL" ? "/api/bank-statements" : `/api/bank-statements?bank=${bankFilter}`;
  const { data: lines, setData: setLines, loading } = useFetch<StatementLine[]>(txnUrl, [], [tab]);

  // Fetch uploaded PDF documents
  useEffect(() => {
    if (tab === "documents") {
      fetch("/api/bank-statements/upload")
        .then((r) => r.json())
        .then((d) => setDocs(Array.isArray(d) ? d : []))
        .catch(() => {});
    }
  }, [tab]);

  const fmt = (n: number) => formatCurrency(n);

  const handleCSVImport = async () => {
    const file = csvRef.current?.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);

    const formData = new FormData();
    formData.append("file", file);
    if (bankFilter !== "ALL") {
      formData.append("bank", bankFilter);
    }

    const res = await fetch("/api/bank-statements/import", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    setImportResult(data);
    setImporting(false);
    if (csvRef.current) csvRef.current.value = "";
  };

  const handlePDFUpload = async () => {
    const file = pdfRef.current?.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadMsg(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("bank", pdfBank);
    formData.append("year", String(pdfYear));
    formData.append("month", String(pdfMonth));

    const res = await fetch("/api/bank-statements/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();

    if (res.ok) {
      setUploadMsg(`Uploaded: ${data.fileName} → ${data.gcsPath}`);
      // Refresh docs list
      fetch("/api/bank-statements/upload")
        .then((r) => r.json())
        .then((d) => setDocs(Array.isArray(d) ? d : []));
    } else {
      setUploadMsg(`Error: ${data.error}`);
    }
    setUploading(false);
    if (pdfRef.current) pdfRef.current.value = "";
  };

  const handleClearStatements = async () => {
    const bank = bankFilter === "ALL" ? "" : bankFilter;
    const label = bank || "ALL banks";
    if (!confirm(`Clear all imported statement lines for ${label}? This cannot be undone.`))
      return;

    const url = bank
      ? `/api/bank-statements?bank=${bank}`
      : "/api/bank-statements";
    const data = await apiDelete<{ deleted: number }>(url);
    alert(`Deleted ${data.deleted} statement lines.`);
    setLines([]);
  };

  const mbbLines = lines.filter(
    (l) => !l.bank || l.bank === "MBB"
  );
  const rhbLines = lines.filter((l) => l.bank === "RHB");
  const displayLines = bankFilter === "ALL" ? lines : bankFilter === "MBB" ? mbbLines : rhbLines;

  const totalDeposits = displayLines.reduce((s, l) => s + (l.deposit || 0), 0);
  const totalWithdrawals = displayLines.reduce((s, l) => s + (l.withdrawal || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Bank Statements</h1>
          <p className="text-sm text-gray-500 mt-1">
            Import, manage, and reconcile bank statement data — FY2025
          </p>
        </div>
        <Link
          href="/dashboard/reports/bank-reconciliation"
          className="px-3 py-1.5 text-sm bg-gray-900 text-white rounded hover:bg-gray-800"
        >
          Bank Reconciliation →
        </Link>
      </div>

      {/* Bank accounts info */}
      <div className="grid grid-cols-2 gap-4">
        {BANKS.map((b) => (
          <div
            key={b.code}
            className={`border rounded-lg p-4 cursor-pointer transition-colors ${
              bankFilter === b.code
                ? "border-gray-900 bg-white"
                : "border-gray-200 bg-white hover:border-gray-300"
            }`}
            onClick={() => setBankFilter(bankFilter === b.code ? "ALL" : b.code)}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-gray-900">{b.code}</div>
                <div className="text-xs text-gray-500">{b.name}</div>
              </div>
              <div className="text-xs text-gray-400">GL {b.glCode}</div>
            </div>
            <div className="mt-3 text-xs text-gray-500">
              {b.code === "MBB"
                ? "Full year 2025 (Jan–Dec)"
                : "Client Trust from Jul 2025 (prior: single MBB account)"}
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-4">
          {[
            { key: "transactions" as const, label: `Transactions (${displayLines.length})` },
            { key: "documents" as const, label: `PDF Originals (${docs.length})` },
            { key: "import" as const, label: "Import / Upload" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`pb-2 text-sm border-b-2 transition-colors ${
                tab === t.key
                  ? "border-gray-900 text-gray-900 font-medium"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {/* === TRANSACTIONS TAB === */}
      {tab === "transactions" && (
        <div className="space-y-4">
          {/* Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {loading ? <><CardSkeleton /><CardSkeleton /><CardSkeleton /></> : (
              <>
                <KpiCard label="Total Deposits" value={fmt(totalDeposits)} accent="success" />
                <KpiCard label="Total Withdrawals" value={fmt(totalWithdrawals)} accent="danger" />
                <KpiCard label="Net Movement" value={fmt(totalDeposits - totalWithdrawals)} />
              </>
            )}
          </div>

          {loading ? (
            <TableSkeleton cols={8} />
          ) : displayLines.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-lg p-8 text-center">
              <div className="text-gray-400 text-sm">No bank statement lines imported yet</div>
              <button
                onClick={() => setTab("import")}
                className="mt-3 text-sm text-gray-900 underline"
              >
                Import CSV →
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div className="text-sm text-gray-500">
                  Showing {displayLines.length} transactions
                  {bankFilter !== "ALL" && ` for ${bankFilter}`}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => exportToCSV(
                      ["Date", "Bank", "Payee", "Description", "Reference", "Deposit", "Withdrawal", "Balance"],
                      displayLines.map(l => [l.date, l.bank || "MBB", l.payee, l.description, l.reference, l.deposit > 0 ? l.deposit.toFixed(2) : "", l.withdrawal > 0 ? l.withdrawal.toFixed(2) : "", l.balance.toFixed(2)]),
                      `bank-statements-${bankFilter.toLowerCase()}`
                    )}
                    className="px-3 py-1.5 text-xs border border-gray-200 rounded hover:bg-gray-50"
                  >
                    Export CSV
                  </button>
                  <button
                    onClick={handleClearStatements}
                    className="text-xs text-red-600 hover:text-red-800"
                  >
                    Clear {bankFilter === "ALL" ? "all" : bankFilter} data
                  </button>
                </div>
              </div>
              <DataTable>
                <Thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Bank</Th>
                    <Th>Payee</Th>
                    <Th>Description</Th>
                    <Th>Reference</Th>
                    <Th align="right">Deposit</Th>
                    <Th align="right">Withdrawal</Th>
                    <Th align="right">Balance</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {displayLines.slice(0, 200).map((line) => (
                    <tr key={line.id} className="hover:bg-gray-50">
                      <Td mono>{line.date}</Td>
                      <Td><StatusBadge status={line.bank || "MBB"} /></Td>
                      <Td><span className="max-w-[160px] truncate block">{line.payee}</span></Td>
                      <Td><span className="text-gray-500 max-w-[200px] truncate block">{line.description}</span></Td>
                      <Td><span className="text-gray-500 text-xs">{line.reference}</span></Td>
                      <Td align="right" mono><span className="text-green-700">{line.deposit > 0 ? fmt(line.deposit) : ""}</span></Td>
                      <Td align="right" mono><span className="text-red-600">{line.withdrawal > 0 ? fmt(line.withdrawal) : ""}</span></Td>
                      <Td align="right" mono><span className="font-medium">{fmt(line.balance)}</span></Td>
                    </tr>
                  ))}
                </Tbody>
              </DataTable>
              {displayLines.length > 200 && (
                <div className="text-xs text-gray-500 text-center py-2">
                  Showing first 200 of {displayLines.length} rows
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* === DOCUMENTS TAB === */}
      {tab === "documents" && (
        <div className="space-y-4">
          <p className="text-sm text-gray-500">
            Original PDF bank statements stored in Google Cloud Storage for audit trail (ISA 500/230).
            Each file is SHA-256 hashed for integrity verification.
          </p>

          {docs.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-lg p-8 text-center">
              <div className="text-gray-400 text-sm">No PDF documents uploaded yet</div>
              <button
                onClick={() => setTab("import")}
                className="mt-3 text-sm text-gray-900 underline"
              >
                Upload PDFs →
              </button>
            </div>
          ) : (
            <DataTable>
              <Thead>
                <tr>
                  <Th>Bank</Th>
                  <Th>Period</Th>
                  <Th>File Name</Th>
                  <Th align="right">Size</Th>
                  <Th>SHA-256</Th>
                  <Th>Uploaded</Th>
                </tr>
              </Thead>
              <Tbody>
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-gray-50">
                    <Td><StatusBadge status={doc.bank} /></Td>
                    <Td>{MONTHS[(doc.month || 1) - 1]} {doc.year}</Td>
                    <Td>{doc.fileName}</Td>
                    <Td align="right" mono>{(doc.sizeBytes / 1024).toFixed(0)} KB</Td>
                    <Td mono><span className="text-xs text-gray-400 max-w-[120px] truncate block">{doc.sha256Hash?.slice(0, 16)}…</span></Td>
                    <Td><span className="text-xs text-gray-500">{new Date(doc.uploadedAt).toLocaleDateString("en-MY")}</span></Td>
                  </tr>
                ))}
              </Tbody>
            </DataTable>
          )}
        </div>
      )}

      {/* === IMPORT / UPLOAD TAB === */}
      {tab === "import" && (
        <div className="space-y-6">
          {/* CSV Import Section */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="text-sm font-medium text-gray-900 mb-1">Import CSV Bank Statements</h2>
            <p className="text-xs text-gray-500 mb-4">
              Upload a CSV file with columns: Transaction Date, Transaction Type, Amount, Balance, Payee, Description,
              Reference, Bank. Dates must be DD/MM/YYYY format. The Bank column determines which account (MBB or RHB).
            </p>

            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs text-gray-600 mb-1">CSV File</label>
                <input
                  ref={csvRef}
                  type="file"
                  accept=".csv"
                  className="block w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-sm file:font-medium file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">Default Bank (if no Bank column)</label>
                <select
                  value={bankFilter === "ALL" ? "MBB" : bankFilter}
                  onChange={(e) => setBankFilter(e.target.value)}
                  className="text-sm border border-gray-200 rounded px-2 py-1.5"
                >
                  <option value="MBB">MBB (Maybank)</option>
                  <option value="RHB">RHB (Trust)</option>
                </select>
              </div>
              <button
                onClick={handleCSVImport}
                disabled={importing}
                className="px-4 py-1.5 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50"
              >
                {importing ? "Importing…" : "Import CSV"}
              </button>
            </div>

            {importResult && (
              <div
                className={`mt-4 p-3 rounded text-sm ${
                  importResult.errors > 0
                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                    : "bg-green-50 text-green-800 border border-green-200"
                }`}
              >
                <div className="font-medium">
                  Imported {importResult.imported} of {importResult.totalCSVRows} rows
                  {importResult.errors > 0 && ` (${importResult.errors} errors)`}
                </div>
                {importResult.errorDetails?.length > 0 && (
                  <ul className="mt-1 text-xs space-y-0.5">
                    {importResult.errorDetails.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* PDF Upload Section */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="text-sm font-medium text-gray-900 mb-1">Upload PDF Bank Statements</h2>
            <p className="text-xs text-gray-500 mb-4">
              Upload original PDF bank statements for audit trail. Files are stored in Google Cloud Storage
              with SHA-256 integrity hash (ISA 500 compliance). Max 10MB per file.
            </p>

            <div className="flex items-end gap-3 flex-wrap">
              <div>
                <label className="block text-xs text-gray-600 mb-1">Bank</label>
                <select
                  value={pdfBank}
                  onChange={(e) => setPdfBank(e.target.value)}
                  className="text-sm border border-gray-200 rounded px-2 py-1.5"
                >
                  <option value="MBB">MBB (Maybank)</option>
                  <option value="RHB">RHB (Trust)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">Year</label>
                <input
                  type="number"
                  value={pdfYear}
                  onChange={(e) => setPdfYear(parseInt(e.target.value) || 2025)}
                  className="text-sm border border-gray-200 rounded px-2 py-1.5 w-20"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">Month</label>
                <select
                  value={pdfMonth}
                  onChange={(e) => setPdfMonth(parseInt(e.target.value))}
                  className="text-sm border border-gray-200 rounded px-2 py-1.5"
                >
                  {MONTHS.map((m, i) => (
                    <option key={i + 1} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-600 mb-1">PDF File</label>
                <input
                  ref={pdfRef}
                  type="file"
                  accept=".pdf"
                  className="block w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-sm file:font-medium file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200"
                />
              </div>
              <button
                onClick={handlePDFUpload}
                disabled={uploading}
                className="px-4 py-1.5 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 disabled:opacity-50"
              >
                {uploading ? "Uploading…" : "Upload PDF"}
              </button>
            </div>

            {uploadMsg && (
              <div
                className={`mt-4 p-3 rounded text-sm ${
                  uploadMsg.startsWith("Error")
                    ? "bg-red-50 text-red-800 border border-red-200"
                    : "bg-green-50 text-green-800 border border-green-200"
                }`}
              >
                {uploadMsg}
              </div>
            )}
          </div>

          {/* Quick reference */}
          <div className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="text-sm font-medium text-gray-700 mb-2">Reference: Bank Account Mapping</h2>
            <table className="text-sm w-full">
              <thead>
                <tr className="text-left text-xs text-gray-500">
                  <th className="pb-2">Bank</th>
                  <th className="pb-2">Type</th>
                  <th className="pb-2">GL Code</th>
                  <th className="pb-2">Period</th>
                </tr>
              </thead>
              <tbody className="text-gray-700">
                <tr>
                  <td className="py-1 font-medium">Maybank (MBB)</td>
                  <td className="py-1">Operations Account</td>
                  <td className="py-1 font-mono text-xs">1000</td>
                  <td className="py-1">Full year 2025</td>
                </tr>
                <tr>
                  <td className="py-1 font-medium">RHB Bank</td>
                  <td className="py-1">Client Trust Account</td>
                  <td className="py-1 font-mono text-xs">1050</td>
                  <td className="py-1">Jul 2025 onwards (FSA 2013 s84-86)</td>
                </tr>
                <tr>
                  <td className="py-1 text-xs text-gray-400" colSpan={4}>
                    Note: Prior to July 2025, both operations and trust funds were in the Maybank account due to a bank-side clerical error.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

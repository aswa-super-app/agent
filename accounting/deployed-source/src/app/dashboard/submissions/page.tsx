"use client";

import { useState, useRef } from "react";
import type { Submission, SubmissionImportResult as ImportResult } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody, Tfoot } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, apiDelete, type ApiError } from "@/hooks/use-api-client";

const PRINCIPALS = [
  "ALL", "EGTB", "TIGB", "HLMT", "STMAB", "ZGTB",
  "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB",
];

export default function SubmissionsPage() {
  const [tab, setTab] = useState<"register" | "summary" | "import">("register");
  const [principalFilter, setPrincipalFilter] = useState("ALL");
  const [yearFilter, setYearFilter] = useState("2025");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [fiscalYear, setFiscalYear] = useState("2025");
  const csvRef = useRef<HTMLInputElement>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState<Record<string, number> | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [actionLoading, setActionLoading] = useState(false);

  // Expanded row
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [freqFilter, setFreqFilter] = useState("ALL");

  // Fetch submissions
  const fetchUrl = `/api/submissions?${new URLSearchParams({
    ...(principalFilter !== "ALL" && { principal: principalFilter }),
    ...(yearFilter && { year: yearFilter }),
    ...(freqFilter !== "ALL" && { frequency: freqFilter }),
  }).toString()}`;
  const { data: subs, setData: setSubs, loading } = useFetch<Submission[]>(fetchUrl, [], [tab]);

  const fmt = (n: number) => formatCurrency(n);

  const handleImport = async () => {
    const file = csvRef.current?.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("fiscalYear", fiscalYear);

    const res = await fetch("/api/submissions/import", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (res.ok) {
      setImportResult(data);
    } else {
      setImportResult({ imported: 0, journalsCreated: 0, totalCSVRows: 0, uniqueSubmissions: 0, fiscalYear: parseInt(fiscalYear), totalCommissionReceivable: 0, errors: 1, errorDetails: [data.error] });
    }
    setImporting(false);
    if (csvRef.current) csvRef.current.value = "";
  };

  const handleClear = async () => {
    if (!confirm("Clear ALL imported submissions and their auto-generated commission journal entries? This cannot be undone."))
      return;
    const data = await apiDelete<{ deleted: number; journalsDeleted?: number }>("/api/submissions");
    alert(`Deleted ${data.deleted} submissions and ${data.journalsDeleted || 0} commission journal entries.`);
    setSubs([]);
  };

  const handleExtractMasters = async () => {
    setExtracting(true);
    setExtractResult(null);
    try {
      const data = await apiPost<{ extracted: Record<string, number> }>("/api/masters/extract", {});
      setExtractResult(data.extracted);
    } catch (err) {
      alert((err as ApiError).message || "Extract failed");
    } finally {
      setExtracting(false);
    }
  };

  const handleConfirmSelected = async () => {
    if (selected.size === 0) return;
    setActionLoading(true);
    try {
      const data = await apiPost<{ confirmed: number }>("/api/submissions/confirm", { submissionIds: Array.from(selected) });
      setSubs((prev) => prev.map((s) => selected.has(s.id!) ? { ...s, commissionStatus: "Confirmed" } : s));
      setSelected(new Set());
      alert(`Confirmed ${data.confirmed} submissions.`);
    } catch (err) {
      alert((err as ApiError).message || "Confirm failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReverse = async (sub: Submission) => {
    if (!confirm(`Reverse commission for ${sub.submissionId}?`)) return;
    setActionLoading(true);
    try {
      await apiPost("/api/submissions/reverse", { submissionId: sub.id });
      setSubs((prev) => prev.map((s) => s.id === sub.id ? { ...s, commissionStatus: "Reversed" } : s));
    } catch (err) {
      alert((err as ApiError).message || "Reverse failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleClawback = async (sub: Submission) => {
    if (!confirm(`Clawback commission for ${sub.submissionId}? This will claw back proportional amounts.`)) return;
    setActionLoading(true);
    try {
      await apiPost("/api/submissions/clawback", { submissionId: sub.id });
      setSubs((prev) => prev.map((s) => s.id === sub.id ? { ...s, commissionStatus: "Reversed" } : s));
      alert("Clawback completed.");
    } catch (err) {
      alert((err as ApiError).message || "Clawback failed");
    } finally {
      setActionLoading(false);
    }
  };

  // Aggregates
  const totalContrib = subs.reduce((s, sub) => s + sub.totalContribution, 0);
  const totalComm = subs.reduce((s, sub) => s + sub.totalCommissionReceivable, 0);
  const totalAA = totalComm * 0.65; // approximate — actual per-line varies with BSC
  const totalFAR = totalComm * 0.05;

  // By principal
  const byPrincipal = subs.reduce<Record<string, { count: number; contrib: number; comm: number }>>((acc, sub) => {
    const key = sub.principalId;
    if (!acc[key]) acc[key] = { count: 0, contrib: 0, comm: 0 };
    acc[key].count++;
    acc[key].contrib += sub.totalContribution;
    acc[key].comm += sub.totalCommissionReceivable;
    return acc;
  }, {});

  // By coverage frequency
  const byFrequency = subs.reduce<Record<string, { count: number; contrib: number; comm: number }>>((acc, sub) => {
    const key = sub.coverageFrequency || "Unknown";
    if (!acc[key]) acc[key] = { count: 0, contrib: 0, comm: 0 };
    acc[key].count++;
    acc[key].contrib += sub.totalContribution;
    acc[key].comm += sub.totalCommissionReceivable;
    return acc;
  }, {});

  // By commission year
  const byCommYear = subs.reduce<Record<string, { count: number; comm: number }>>((acc, sub) => {
    const key = `Y${sub.commissionYear}`;
    if (!acc[key]) acc[key] = { count: 0, comm: 0 };
    acc[key].count++;
    acc[key].comm += sub.totalCommissionReceivable;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Submissions</h1>
          <p className="text-sm text-gray-500 mt-1">
            Takaful submission listings — commission source data
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? <><CardSkeleton /><CardSkeleton /><CardSkeleton /><CardSkeleton /></> : (
          <>
            <KpiCard label="Submissions" value={subs.length.toLocaleString()} />
            <KpiCard label="Total Contribution" value={fmt(totalContrib)} />
            <KpiCard label="Commission Receivable" value={fmt(totalComm)} accent="success" />
            <KpiCard label="Commission Revenue (30%)" value={fmt(totalComm * 0.30)} />
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">Year:</label>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="border border-gray-200 rounded px-2 py-1 text-sm"
          >
            <option value="2025">2025</option>
            <option value="2024">2024</option>
            <option value="2023">2023</option>
            <option value="2022">2022</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">Frequency:</label>
          <select
            value={freqFilter}
            onChange={(e) => setFreqFilter(e.target.value)}
            className="border border-gray-200 rounded px-2 py-1 text-sm"
          >
            <option value="ALL">ALL</option>
            <option value="OneTime">One Time</option>
            <option value="Monthly">Monthly</option>
            <option value="Yearly">Yearly</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">Principal:</label>
          <select
            value={principalFilter}
            onChange={(e) => setPrincipalFilter(e.target.value)}
            className="border border-gray-200 rounded px-2 py-1 text-sm"
          >
            {PRINCIPALS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-4">
          {[
            { key: "register" as const, label: `Register (${subs.length})` },
            { key: "summary" as const, label: "Commission Summary" },
            { key: "import" as const, label: "Import CSV" },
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

      {/* === REGISTER TAB === */}
      {tab === "register" && (
        <div className="space-y-4">
          {loading ? (
            <TableSkeleton cols={12} />
          ) : subs.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-lg p-8 text-center">
              <div className="text-gray-400 text-sm">No submissions imported yet</div>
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
                  Showing {Math.min(subs.length, 300)} of {subs.length} submissions
                </div>
                <div className="flex items-center gap-2">
                  {selected.size > 0 && (
                    <button onClick={handleConfirmSelected} disabled={actionLoading}
                      className="px-3 py-1.5 text-xs bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50">
                      Confirm Selected ({selected.size})
                    </button>
                  )}
                  <button
                    onClick={() => exportToCSV(
                      ["Date", "Sub ID", "Principal", "Client", "Selling Adviser", "Rank", "Freq", "Type", "Contribution", "Commission", "CY", "JE Ref"],
                      subs.map(s => [s.submissionDate, s.submissionId, s.principalId, s.clientName, s.sellingAdviserName, s.sellingAdviserRank, s.coverageFrequency, s.transactionType, s.totalContribution.toFixed(2), s.totalCommissionReceivable.toFixed(2), `Y${s.commissionYear}`, s.journalRef || ""]),
                      "submissions"
                    )}
                    className="px-3 py-1.5 text-xs border border-gray-200 rounded hover:bg-gray-50"
                  >
                    Export CSV
                  </button>
                  <button
                    onClick={handleClear}
                    className="text-xs text-red-600 hover:text-red-800"
                  >
                    Clear all submissions
                  </button>
                </div>
              </div>
              <DataTable>
                <Thead>
                  <tr>
                    <Th><input type="checkbox" onChange={(e) => {
                      if (e.target.checked) setSelected(new Set(subs.filter(s => s.commissionStatus === "Accrued").map(s => s.id!)));
                      else setSelected(new Set());
                    }} /></Th>
                    <Th>Date</Th>
                    <Th>Sub ID</Th>
                    <Th>Principal</Th>
                    <Th>Client</Th>
                    <Th>Selling Adviser</Th>
                    <Th>Rank</Th>
                    <Th>Freq</Th>
                    <Th>Type</Th>
                    <Th align="right">Contribution</Th>
                    <Th align="right">Commission</Th>
                    <Th align="center">CY</Th>
                    <Th>Comm Status</Th>
                    <Th>JE Ref</Th>
                    <Th>Actions</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {subs.slice(0, 300).map((sub) => (
                        <>
                          <tr
                            key={sub.id}
                            className="hover:bg-gray-50 cursor-pointer"
                            onClick={() => setExpandedId(expandedId === sub.id ? null : sub.id ?? null)}
                          >
                            <Td><input type="checkbox" checked={selected.has(sub.id!)} onClick={(e) => e.stopPropagation()}
                              onChange={(e) => { const next = new Set(selected); e.target.checked ? next.add(sub.id!) : next.delete(sub.id!); setSelected(next); }} /></Td>
                            <Td mono>{sub.submissionDate}</Td>
                            <Td mono>{sub.submissionId}</Td>
                            <Td><StatusBadge status={sub.principalId} /></Td>
                            <Td><span className="max-w-[160px] truncate block">{sub.clientName}</span></Td>
                            <Td><span className="max-w-[140px] truncate block">{sub.sellingAdviserName}</span></Td>
                            <Td><StatusBadge status={sub.sellingAdviserRank} /></Td>
                            <Td>
                              <span className={`inline-block px-1.5 py-0.5 rounded text-xs font-medium ${
                                sub.coverageFrequency === "Monthly"
                                  ? "bg-purple-50 text-purple-700"
                                  : sub.coverageFrequency === "Yearly"
                                  ? "bg-teal-50 text-teal-700"
                                  : "bg-gray-50 text-gray-600"
                              }`}>
                                {sub.coverageFrequency === "OneTime" ? "1\u00d7" : sub.coverageFrequency === "Monthly" ? "M" : "Y"}
                              </span>
                            </Td>
                            <Td><span className="text-xs text-gray-500 max-w-[100px] truncate block">{sub.transactionType}</span></Td>
                            <Td align="right" mono>{fmt(sub.totalContribution)}</Td>
                            <Td align="right" mono>
                              <span className="text-green-700 font-medium">
                                {sub.totalCommissionReceivable > 0 ? fmt(sub.totalCommissionReceivable) : "—"}
                              </span>
                            </Td>
                            <Td align="center"><span className="text-xs text-gray-500">Y{sub.commissionYear}</span></Td>
                            <Td><StatusBadge status={sub.commissionStatus || "Accrued"} /></Td>
                            <Td mono><span className="text-xs text-gray-400">{sub.journalRef || "—"}</span></Td>
                            <Td>
                              <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                                {(sub.commissionStatus === "Accrued" || !sub.commissionStatus) && (
                                  <button onClick={() => handleReverse(sub)} disabled={actionLoading} className="text-xs text-red-600 hover:text-red-800 underline">Reverse</button>
                                )}
                                {sub.commissionStatus === "Confirmed" && (
                                  <button onClick={() => handleClawback(sub)} disabled={actionLoading} className="text-xs text-amber-600 hover:text-amber-800 underline">Clawback</button>
                                )}
                              </div>
                            </Td>
                          </tr>
                          {/* Expanded line detail */}
                          {expandedId === sub.id && (
                            <tr key={`${sub.id}-detail`}>
                              <td colSpan={15} className="bg-gray-50 px-6 py-3">
                                <div className="text-xs space-y-1">
                                  <div className="flex gap-8 text-gray-500 mb-2">
                                    <span>FAR: <span className="text-gray-700">{sub.farAdviserName}</span></span>
                                    <span>AA: <span className="text-gray-700">{sub.aaAdviserName}</span></span>
                                    <span>Frequency: <span className="text-gray-700">{sub.coverageFrequency === "OneTime" ? "One Time" : sub.coverageFrequency === "HalfYearly" ? "Half Yearly" : sub.coverageFrequency}</span></span>
                                  </div>
                                  <table className="w-full">
                                    <thead>
                                      <tr className="text-gray-500">
                                        <th className="text-left py-1">Line</th>
                                        <th className="text-left py-1">Product</th>
                                        <th className="text-right py-1">Contribution</th>
                                        <th className="text-center py-1">BSC</th>
                                        <th className="text-right py-1">Y1</th>
                                        <th className="text-right py-1">Y2</th>
                                        <th className="text-right py-1">Y3</th>
                                        <th className="text-right py-1">Y4</th>
                                        <th className="text-right py-1">Y5</th>
                                        <th className="text-right py-1">Y6</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {sub.lines.map((line, idx) => (
                                        <tr key={idx} className="text-gray-700">
                                          <td className="py-1">{line.lineType}</td>
                                          <td className="py-1">{line.productName || line.productCode}</td>
                                          <td className="py-1 text-right tabular-nums">{fmt(line.lineItemContribution)}</td>
                                          <td className="py-1 text-center">{line.productBSC ? "Yes" : "—"}</td>
                                          <td className="py-1 text-right tabular-nums">{line.commY1}</td>
                                          <td className="py-1 text-right tabular-nums">{line.commY2}</td>
                                          <td className="py-1 text-right tabular-nums">{line.commY3}</td>
                                          <td className="py-1 text-right tabular-nums">{line.commY4}</td>
                                          <td className="py-1 text-right tabular-nums">{line.commY5}</td>
                                          <td className="py-1 text-right tabular-nums">{line.commY6}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      ))}
                </Tbody>
              </DataTable>
              {subs.length > 300 && (
                <div className="text-xs text-gray-500 text-center py-2">
                  Showing first 300 of {subs.length} submissions
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* === COMMISSION SUMMARY TAB === */}
      {tab === "summary" && (
        <div className="space-y-6">
          {/* P&L preview */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h2 className="text-sm font-medium text-gray-900 mb-4">Commission P&L Preview — FY{yearFilter}</h2>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-700">Commission Income (Gross Revenue)</span>
                <span className="text-gray-900 tabular-nums font-medium">{fmt(totalComm)}</span>
              </div>
              <div className="border-t border-gray-100" />
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 pl-4">Less: Commission Expense — AA (65%)</span>
                <span className="text-red-600 tabular-nums">({fmt(totalAA)})</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-500 pl-4">Less: Commission Expense — FAR (5%)</span>
                <span className="text-red-600 tabular-nums">({fmt(totalFAR)})</span>
              </div>
              <div className="border-t border-gray-200" />
              <div className="flex justify-between text-sm font-medium">
                <span className="text-gray-900">ASWA Gross Margin (30%)</span>
                <span className="text-gray-900 tabular-nums">{fmt(totalComm * 0.30)}</span>
              </div>
            </div>
          </div>

          {/* By Principal */}
          <DataTable>
            <Thead>
              <tr>
                <Th>Principal</Th>
                <Th align="right">Submissions</Th>
                <Th align="right">Total Contribution</Th>
                <Th align="right">Commission Receivable</Th>
                <Th align="right">ASWA Revenue (30%)</Th>
              </tr>
            </Thead>
            <Tbody>
              {Object.entries(byPrincipal)
                .sort(([, a], [, b]) => b.comm - a.comm)
                .map(([principal, data]) => (
                  <tr key={principal} className="hover:bg-gray-50">
                    <Td><span className="font-medium">{principal}</span></Td>
                    <Td align="right" mono>{data.count}</Td>
                    <Td align="right" mono>{fmt(data.contrib)}</Td>
                    <Td align="right" mono><span className="text-green-700 font-medium">{fmt(data.comm)}</span></Td>
                    <Td align="right" mono>{fmt(data.comm * 0.30)}</Td>
                  </tr>
                ))}
            </Tbody>
            <Tfoot>
              <tr>
                <Td>Total</Td>
                <Td align="right" mono>{subs.length}</Td>
                <Td align="right" mono>{fmt(totalContrib)}</Td>
                <Td align="right" mono><span className="text-green-700">{fmt(totalComm)}</span></Td>
                <Td align="right" mono>{fmt(totalComm * 0.30)}</Td>
              </tr>
            </Tfoot>
          </DataTable>

          {/* By Coverage Frequency */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200">
                <h2 className="text-sm font-medium text-gray-900">Commission by Coverage Frequency</h2>
                <p className="text-xs text-gray-400 mt-0.5">Frequency determines commission cash flow pattern from Principal</p>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-4 py-2 text-xs font-medium text-gray-500">Frequency</th>
                    <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Subs</th>
                    <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Contribution</th>
                    <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Commission</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {Object.entries(byFrequency)
                    .sort(([, a], [, b]) => b.comm - a.comm)
                    .map(([freq, data]) => (
                      <tr key={freq} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-900 font-medium">
                          {freq}
                          <span className="text-xs text-gray-400 ml-1.5">
                            {freq === "Monthly" ? "(12×/yr)" : freq === "Yearly" ? "(1×/yr)" : "(single)"}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-gray-700">{data.count}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-gray-700">{fmt(data.contrib)}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-green-700 font-medium">{fmt(data.comm)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {/* By Commission Year (Trail) */}
            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200">
                <h2 className="text-sm font-medium text-gray-900">Commission by Trail Year</h2>
                <p className="text-xs text-gray-400 mt-0.5">6-year commission entitlement from original submission date</p>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-4 py-2 text-xs font-medium text-gray-500">Comm Year</th>
                    <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Subs</th>
                    <th className="text-right px-4 py-2 text-xs font-medium text-gray-500">Commission</th>
                    <th className="text-left px-4 py-2 text-xs font-medium text-gray-500">Meaning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {Object.entries(byCommYear)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([year, data]) => (
                      <tr key={year} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-900 font-medium">{year}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-gray-700">{data.count}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-green-700 font-medium">{fmt(data.comm)}</td>
                        <td className="px-4 py-2 text-xs text-gray-500">
                          {year === "Y0" ? "Beyond trail / future-dated" :
                           year === "Y1" ? "Current year (new submissions)" :
                           year === "Y2" ? "2nd year renewal trail" :
                           year === "Y3" ? "3rd year renewal trail" :
                           year === "Y4" ? "4th year renewal trail" :
                           year === "Y5" ? "5th year renewal trail" :
                           year === "Y6" ? "6th year (final trail)" : ""}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* === IMPORT TAB === */}
      {tab === "import" && (
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-lg">
            <h2 className="text-sm font-medium text-gray-900 mb-4">Import Submission Listings CSV</h2>
            <p className="text-xs text-gray-500 mb-4">
              Upload the submission listing CSV exported from ASWA operations.
              The import will parse all submissions, compute commission for the specified fiscal year,
              and auto-generate balanced journal entries (DR Receivable / CR Revenue + DR Expense / CR Payable).
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Fiscal Year for Commission Calculation</label>
                <select
                  value={fiscalYear}
                  onChange={(e) => setFiscalYear(e.target.value)}
                  className="border border-gray-200 rounded px-3 py-1.5 text-sm w-32"
                >
                  <option value="2025">FY2025</option>
                  <option value="2024">FY2024</option>
                  <option value="2023">FY2023</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">CSV File</label>
                <input
                  ref={csvRef}
                  type="file"
                  accept=".csv"
                  className="block text-sm text-gray-700"
                />
              </div>
              <button
                onClick={handleImport}
                disabled={importing}
                className="px-4 py-2 bg-gray-900 text-white text-sm rounded hover:bg-gray-800 disabled:opacity-50"
              >
                {importing ? "Importing…" : "Import & Generate JEs"}
              </button>
            </div>
          </div>

          {importResult && (
            <div className={`border rounded-lg p-4 ${importResult.errors > 0 && importResult.imported === 0 ? "bg-red-50 border-red-200" : "bg-green-50 border-green-200"}`}>
              <div className="text-sm font-medium mb-2">
                {importResult.imported > 0 ? "Import Complete" : "Import Failed"}
              </div>
              <div className="text-xs space-y-1">
                <div>CSV rows parsed: {importResult.totalCSVRows}</div>
                <div>Unique submissions: {importResult.uniqueSubmissions}</div>
                <div>Submissions imported: {importResult.imported}</div>
                <div>Journal entries created: {importResult.journalsCreated}</div>
                <div>Fiscal year: FY{importResult.fiscalYear}</div>
                <div>Total commission receivable: {fmt(importResult.totalCommissionReceivable)}</div>
                {importResult.byFrequency && (
                  <div className="mt-2 pt-2 border-t border-gray-200">
                    <div className="font-medium text-gray-700 mb-1">By Coverage Frequency:</div>
                    {Object.entries(importResult.byFrequency).map(([freq, data]) => (
                      <div key={freq} className="ml-2">
                        {freq}: {data.count} subs — {fmt(data.comm)}
                        {freq === "Monthly" && <span className="text-gray-400 ml-1">(per-period, 12×/yr)</span>}
                      </div>
                    ))}
                  </div>
                )}
                {importResult.byCommYear && (
                  <div className="mt-2 pt-2 border-t border-gray-200">
                    <div className="font-medium text-gray-700 mb-1">By Commission Trail Year:</div>
                    {Object.entries(importResult.byCommYear)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([year, data]) => (
                        <div key={year} className="ml-2">
                          {year}: {data.count} subs — {fmt(data.comm)}
                        </div>
                      ))}
                  </div>
                )}
                {importResult.warnings && importResult.warnings.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-amber-200 text-amber-700">
                    <div className="font-medium mb-1">Warnings ({importResult.warnings.length}):</div>
                    {importResult.warnings.map((w, i) => (
                      <div key={i} className="ml-2">{w}</div>
                    ))}
                  </div>
                )}
                {importResult.errors > 0 && (
                  <div className="mt-2 text-red-700">
                    <div>Errors: {importResult.errors}</div>
                    {importResult.errorDetails.map((e, i) => (
                      <div key={i} className="text-xs">{e}</div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="text-xs text-gray-400">
            <p className="font-medium mb-1">Expected CSV columns:</p>
            <p>submissionDate, submissionId, uniqueSubmissionId, faAdviserName, farAdviserName,
              aaAdviserName, sellingAdviserName, sellingAdviserRankOnSubmission, referenceOrCertificateNo,
              clientContactCategory, clientName, transactionType, principalId, businessCode,
              CoverageStartDate, CoverageEndDate, coveragePeriod, coverageFrequency, productCategory,
              basicriderTpaSstFeeOthers, productCode, productName, productDetails, lineItemContribution,
              totalContribution, productBSC, commY1, commY2, commY3, CommY4, commY5, commY6</p>
          </div>

          {/* Extract Masters */}
          <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-lg">
            <h2 className="text-sm font-medium text-gray-900 mb-2">Extract Master Data</h2>
            <p className="text-xs text-gray-500 mb-4">
              Auto-extract Principals, Commission Schedules, Clients, Advisers, and BSC Holdbacks
              from imported submissions. This replaces any existing master data.
            </p>
            <button
              onClick={handleExtractMasters}
              disabled={extracting || subs.length === 0}
              className="px-4 py-2 bg-gray-900 text-white text-sm rounded hover:bg-gray-800 disabled:opacity-50"
            >
              {extracting ? "Extracting…" : "Extract Masters from Submissions"}
            </button>
            {extractResult && (
              <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded text-xs space-y-1">
                <div className="font-medium text-green-800">Extraction Complete</div>
                <div>Principals: {extractResult.principals}</div>
                <div>Commission Schedules: {extractResult.commissionSchedules}</div>
                <div>Clients: {extractResult.clients}</div>
                <div>Advisers: {extractResult.advisers}</div>
                <div>BSC Holdbacks: {extractResult.bscHoldbacks}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

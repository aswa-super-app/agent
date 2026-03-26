"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import type { Adviser } from "@/lib/types";
import { formatNumber, formatDateShort, formatPercentage } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

/** Compute years of tenure from an ISO appointment date string */
function tenureYears(date: string | null | undefined): string {
  if (!date) return "—";
  const ms = Date.now() - new Date(date).getTime();
  if (ms < 0) return "—";
  return (Math.floor((ms / (365.25 * 24 * 60 * 60 * 1000)) * 10) / 10).toFixed(1);
}

/** Format a Decimal rate (0–1) as a percentage display */
function pctDisplay(n: number | null | undefined): string {
  if (n == null) return "—";
  return formatPercentage(n * 100, 2);
}

const ALL_COLUMNS = [
  { key: "name", label: "Name", default: true },
  { key: "currentRank", label: "Rank", default: true },
  { key: "roles", label: "Roles", default: true },
  { key: "aaLicensed", label: "AA Licensed", default: true },
  { key: "farLicensed", label: "FAR Licensed", default: true },
  { key: "aaSplit", label: "AA Split %", default: true },
  { key: "farSplit", label: "FAR Split %", default: true },
  { key: "totalSplit", label: "Total Split %", default: true },
  { key: "retention", label: "Retention %", default: true },
  { key: "overrideRole", label: "Override Role", default: true },
  { key: "introducer", label: "Introducer", default: true },
  { key: "aaAppointed", label: "AA Appointed", default: true },
  { key: "farAppointed", label: "FAR Appointed", default: true },
  { key: "aaTenure", label: "AA Tenure", default: true },
  { key: "farTenure", label: "FAR Tenure", default: true },
  { key: "principals", label: "Principals", default: false },
  { key: "totalSales", label: "Total Sales", default: false },
  { key: "status", label: "Status", default: true },
] as const;

type ColKey = (typeof ALL_COLUMNS)[number]["key"];

export default function AdvisersPage() {
  const [filterRole, setFilterRole] = useState("");
  const [showColPicker, setShowColPicker] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Set<ColKey>>(
    () => new Set(ALL_COLUMNS.filter((c) => c.default).map((c) => c.key))
  );

  const advUrl = `/api/advisers${filterRole ? `?rank=${filterRole}` : ""}`;
  const { data: advisers, loading, error } = useFetch<Adviser[]>(advUrl, []);

  const farCount = advisers.filter((a) => a.currentRank === "FAR").length;
  const aaCount = advisers.filter((a) => a.currentRank === "AA").length;
  const totalSales = advisers.reduce((s, a) => s + (a.totalSales || 0), 0);

  const toggleCol = (key: ColKey) => {
    setVisibleCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const vis = (k: ColKey) => visibleCols.has(k);

  const handleExport = () => {
    const headers: string[] = [];
    const getters: ((a: Adviser) => string | number)[] = [];

    if (vis("name"))         { headers.push("Name");          getters.push((a) => a.name); }
    if (vis("currentRank"))  { headers.push("Rank");          getters.push((a) => a.currentRank || ""); }
    if (vis("roles"))        { headers.push("Roles");         getters.push((a) => (a.roles || []).join("; ")); }
    if (vis("aaLicensed"))   { headers.push("AA Licensed");   getters.push((a) => a.aaLicensed ? "Yes" : "No"); }
    if (vis("farLicensed"))  { headers.push("FAR Licensed");  getters.push((a) => a.farLicensed ? "Yes" : "No"); }
    if (vis("aaSplit"))      { headers.push("AA Split %");    getters.push((a) => pctDisplay(a.aaCommissionSplitPct)); }
    if (vis("farSplit"))     { headers.push("FAR Split %");   getters.push((a) => pctDisplay(a.farCommissionSplitPct)); }
    if (vis("totalSplit"))   { headers.push("Total Split %"); getters.push((a) => pctDisplay((a.aaCommissionSplitPct ?? 0) + (a.farCommissionSplitPct ?? 0))); }
    if (vis("retention"))    { headers.push("Retention %");   getters.push((a) => pctDisplay(a.faAswaRetentionPct)); }
    if (vis("overrideRole")) { headers.push("Override Role"); getters.push((a) => a.overrideRole || "—"); }
    if (vis("introducer"))   { headers.push("Introducer");    getters.push((a) => a.introducer?.name || "—"); }
    if (vis("aaAppointed"))  { headers.push("AA Appointed");  getters.push((a) => formatDateShort(a.aaAppointmentDate)); }
    if (vis("farAppointed")) { headers.push("FAR Appointed"); getters.push((a) => formatDateShort(a.farAppointmentDate)); }
    if (vis("aaTenure"))     { headers.push("AA Tenure (yrs)"); getters.push((a) => tenureYears(a.aaAppointmentDate)); }
    if (vis("farTenure"))    { headers.push("FAR Tenure (yrs)"); getters.push((a) => tenureYears(a.farAppointmentDate)); }
    if (vis("principals"))   { headers.push("Principals");    getters.push((a) => (a.principalIds || []).join("; ")); }
    if (vis("totalSales"))   { headers.push("Total Sales");   getters.push((a) => a.totalSales || 0); }
    if (vis("status"))       { headers.push("Status");        getters.push((a) => a.isActive ? "Active" : "Inactive"); }

    exportToCSV(headers, advisers.map((a) => getters.map((g) => g(a))), "advisers");
  };

  const activeColCount = ALL_COLUMNS.filter((c) => vis(c.key)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Advisers</h1>
          <p className="text-sm text-gray-500">Financial advisers and agency associates</p>
        </div>
        <div className="flex gap-2" data-print-hide>
          <div className="relative">
            <button
              onClick={() => setShowColPicker((v) => !v)}
              className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors"
              aria-label="Toggle columns"
            >
              Columns ({activeColCount})
            </button>
            {showColPicker && (
              <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-lg shadow-lg p-3 w-56 max-h-80 overflow-y-auto">
                {ALL_COLUMNS.map((c) => (
                  <label key={c.key} className="flex items-center gap-2 py-1 text-sm text-gray-700 cursor-pointer hover:text-gray-900">
                    <input type="checkbox" checked={vis(c.key)} onChange={() => toggleCol(c.key)} className="rounded border-gray-300" />
                    {c.label}
                  </label>
                ))}
              </div>
            )}
          </div>
          <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" aria-label="Export to CSV">
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard label="Total Advisers" value={advisers.length} />
            <KpiCard label="FAR Advisers" value={farCount} />
            <KpiCard label="AA Advisers" value={aaCount} />
            <KpiCard label="Total Sales" value={formatNumber(totalSales)} />
          </>
        )}
      </div>

      {/* Error banner */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <strong>Failed to load advisers:</strong> {error}
        </div>
      )}

      {/* Filter */}
      <div className="flex gap-3" data-print-hide>
        <select
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
          value={filterRole}
          onChange={(e) => setFilterRole(e.target.value)}
          aria-label="Filter by role"
        >
          <option value="">All Roles</option>
          <option value="FAR">FAR (Financial Adviser Representative)</option>
          <option value="AA">AA (Agency Associate)</option>
          <option value="FA">FA (Financial Adviser)</option>
          <option value="Selling">Selling Adviser</option>
        </select>
      </div>

      {/* Table */}
      {loading ? <TableSkeleton cols={activeColCount} /> : (
        <div className="overflow-x-auto">
          <DataTable>
            <Thead>
              <tr>
                {vis("name") && <Th>Name</Th>}
                {vis("currentRank") && <Th>Rank</Th>}
                {vis("roles") && <Th>Roles</Th>}
                {vis("aaLicensed") && <Th align="center">AA Lic.</Th>}
                {vis("farLicensed") && <Th align="center">FAR Lic.</Th>}
                {vis("aaSplit") && <Th align="right">AA Split</Th>}
                {vis("farSplit") && <Th align="right">FAR Split</Th>}
                {vis("totalSplit") && <Th align="right">Total Split</Th>}
                {vis("retention") && <Th align="right">Retention</Th>}
                {vis("overrideRole") && <Th>Override</Th>}
                {vis("introducer") && <Th>Introducer</Th>}
                {vis("aaAppointed") && <Th>AA Appt.</Th>}
                {vis("farAppointed") && <Th>FAR Appt.</Th>}
                {vis("aaTenure") && <Th align="right">AA Tenure</Th>}
                {vis("farTenure") && <Th align="right">FAR Tenure</Th>}
                {vis("principals") && <Th>Principals</Th>}
                {vis("totalSales") && <Th align="right">Total Sales</Th>}
                {vis("status") && <Th align="center">Status</Th>}
              </tr>
            </Thead>
            <Tbody>
              {advisers.length === 0 ? (
                <tr><td colSpan={activeColCount} className="px-4 py-8 text-center text-gray-400">No advisers found.</td></tr>
              ) : (
                advisers.map((a) => {
                  const computedTotalSplit = (a.aaCommissionSplitPct ?? 0) + (a.farCommissionSplitPct ?? 0);
                  return (
                    <tr key={a.id} className="hover:bg-gray-50">
                      {vis("name") && <Td className="text-gray-900 font-medium whitespace-nowrap">{a.name}</Td>}
                      {vis("currentRank") && <Td><StatusBadge status={a.currentRank || "—"} /></Td>}
                      {vis("roles") && (
                        <Td>
                          <div className="flex flex-wrap gap-1">
                            {(a.roles || []).map((r) => (
                              <span key={r} className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{r}</span>
                            ))}
                          </div>
                        </Td>
                      )}
                      {vis("aaLicensed") && (
                        <Td align="center">
                          <span className={`text-xs px-1.5 py-0.5 rounded ${a.aaLicensed ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-400"}`}>
                            {a.aaLicensed ? "Yes" : "No"}
                          </span>
                        </Td>
                      )}
                      {vis("farLicensed") && (
                        <Td align="center">
                          <span className={`text-xs px-1.5 py-0.5 rounded ${a.farLicensed ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-400"}`}>
                            {a.farLicensed ? "Yes" : "No"}
                          </span>
                        </Td>
                      )}
                      {vis("aaSplit") && <Td align="right" mono>{pctDisplay(a.aaCommissionSplitPct)}</Td>}
                      {vis("farSplit") && <Td align="right" mono>{pctDisplay(a.farCommissionSplitPct)}</Td>}
                      {vis("totalSplit") && <Td align="right" mono>{pctDisplay(computedTotalSplit)}</Td>}
                      {vis("retention") && <Td align="right" mono>{pctDisplay(a.faAswaRetentionPct)}</Td>}
                      {vis("overrideRole") && (
                        <Td>
                          {a.overrideRole ? (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">{a.overrideRole.replace("_", " ")}</span>
                          ) : "—"}
                        </Td>
                      )}
                      {vis("introducer") && <Td className="whitespace-nowrap">{a.introducer?.name || "—"}</Td>}
                      {vis("aaAppointed") && <Td className="whitespace-nowrap">{formatDateShort(a.aaAppointmentDate)}</Td>}
                      {vis("farAppointed") && <Td className="whitespace-nowrap">{formatDateShort(a.farAppointmentDate)}</Td>}
                      {vis("aaTenure") && <Td align="right" mono>{tenureYears(a.aaAppointmentDate)}</Td>}
                      {vis("farTenure") && <Td align="right" mono>{tenureYears(a.farAppointmentDate)}</Td>}
                      {vis("principals") && (
                        <Td>
                          <div className="flex flex-wrap gap-1">
                            {(a.principalIds || []).map((p) => (
                              <span key={p} className="text-xs px-1 py-0.5 rounded bg-gray-100 text-gray-600 font-mono">{p}</span>
                            ))}
                          </div>
                        </Td>
                      )}
                      {vis("totalSales") && <Td align="right" mono>{(a.totalSales || 0).toLocaleString()}</Td>}
                      {vis("status") && <Td align="center"><StatusBadge status={a.isActive ? "Active" : "Inactive"} /></Td>}
                    </tr>
                  );
                })
              )}
            </Tbody>
          </DataTable>
        </div>
      )}
    </div>
  );
}

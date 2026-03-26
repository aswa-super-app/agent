"use client";

import { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

interface AdviserStatement {
  adviserName: string;
  earned: { submissionId: string; date: string; principalId: string; clientName: string; totalContribution: number; commissionEarned: number; commissionStatus: string }[];
  payments: { reference: string; date: string; amount: number; method: string }[];
  totalEarned: number;
  totalPaid: number;
  outstanding: number;
}

interface SummaryData {
  statements: AdviserStatement[];
  summary: { adviserCount: number; totalEarned: number; totalPaid: number; totalOutstanding: number };
}

export default function AdviserStatementPage() {
  const [data, setData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [adviser, setAdviser] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (adviser) params.set("adviser", adviser);
    setLoading(true);
    fetch(`/api/reports/adviser-statement?${params}`)
      .then((r) => r.json())
      .then((d) => {
        if (adviser && d.adviserName) {
          // Single adviser response
          setData({ statements: [d], summary: { adviserCount: 1, totalEarned: d.totalEarned, totalPaid: d.totalPaid, totalOutstanding: d.outstanding } });
        } else {
          setData(d);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [adviser]);

  const handleExport = () => {
    if (!data) return;
    exportToCSV(
      ["Adviser", "Total Earned (RM)", "Total Paid (RM)", "Outstanding (RM)"],
      data.statements.map((s) => [s.adviserName, s.totalEarned, s.totalPaid, s.outstanding]),
      "adviser-statements"
    );
  };

  const summary = data?.summary || { adviserCount: 0, totalEarned: 0, totalPaid: 0, totalOutstanding: 0 };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Adviser Statements</h1>
        <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" data-print-hide>Export CSV</button>
      </div>

      <div className="flex gap-3 items-end" data-print-hide>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Adviser Name</label>
          <input value={adviser} onChange={(e) => setAdviser(e.target.value)} placeholder="Filter by name"
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KpiCard label="Advisers" value={summary.adviserCount} />
            <KpiCard label="Total Earned" value={formatCurrency(summary.totalEarned)} />
            <KpiCard label="Total Paid" value={formatCurrency(summary.totalPaid)} accent="success" />
            <KpiCard label="Outstanding" value={formatCurrency(summary.totalOutstanding)} accent={summary.totalOutstanding > 0 ? "warning" : "default"} />
          </>
        )}
      </div>

      {loading ? <TableSkeleton cols={5} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Adviser</Th>
              <Th align="right">Earned (RM)</Th>
              <Th align="right">Paid (RM)</Th>
              <Th align="right">Outstanding (RM)</Th>
              <Th>Details</Th>
            </tr>
          </Thead>
          <Tbody>
            {(!data?.statements || data.statements.length === 0) ? (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-gray-400">No adviser data.</td></tr>
            ) : (
              data.statements.map((s) => (
                <>
                  <tr key={s.adviserName} className="hover:bg-gray-50 transition-colors">
                    <Td className="font-medium text-gray-900">{s.adviserName}</Td>
                    <Td align="right" mono>{formatCurrency(s.totalEarned)}</Td>
                    <Td align="right" mono>{formatCurrency(s.totalPaid)}</Td>
                    <Td align="right" mono className={s.outstanding > 0 ? "text-amber-600" : ""}>{formatCurrency(s.outstanding)}</Td>
                    <Td>
                      <button onClick={() => setExpanded(expanded === s.adviserName ? null : s.adviserName)}
                        className="text-xs text-gray-500 hover:text-gray-900 underline" data-print-hide>
                        {expanded === s.adviserName ? "Hide" : "Show"}
                      </button>
                    </Td>
                  </tr>
                  {expanded === s.adviserName && s.earned.length > 0 && (
                    <tr key={`${s.adviserName}-detail`}>
                      <td colSpan={5} className="px-6 py-3 bg-gray-50">
                        <p className="text-xs font-medium text-gray-700 mb-2">Commissions Earned</p>
                        <div className="space-y-1">
                          {s.earned.slice(0, 20).map((e, i) => (
                            <div key={i} className="flex justify-between text-xs text-gray-600">
                              <span>{e.date} — {e.principalId} — {e.clientName}</span>
                              <span className="tabular-nums">{formatCurrency(e.commissionEarned)}</span>
                            </div>
                          ))}
                          {s.earned.length > 20 && <p className="text-xs text-gray-400">...and {s.earned.length - 20} more</p>}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import type { PrincipalId } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { exportToCSV } from "@/lib/export";
import { KpiCard } from "@/components/ui/kpi-card";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";

const PRINCIPALS: PrincipalId[] = ["EGTB", "TIGB", "HLMT", "STMAB", "ZGTB", "GETB", "AIA", "ASWA", "EFTB", "PruBSN", "ZFTB"];

interface BordereauxRow {
  id: string;
  invoiceNumber: string;
  principalId: string;
  policyNumber: string;
  client: string;
  date: string;
  inceptionDate: string;
  expiryDate: string;
  classOfBusiness: string;
  grossPremium: number;
  stampDuty: number;
  sst: number;
  totalPremium: number;
  commission: number;
  netRemittable: number;
  remittanceStatus: string;
}

interface BordereauxData {
  rows: BordereauxRow[];
  summary: { count: number; totalGross: number; totalStampDuty: number; totalSST: number; totalPremium: number; totalCommission: number; totalNet: number };
}

export default function BordereauxPage() {
  const [principal, setPrincipal] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const bxParams = new URLSearchParams();
  if (principal) bxParams.set("principal", principal);
  if (dateFrom) bxParams.set("dateFrom", dateFrom);
  if (dateTo) bxParams.set("dateTo", dateTo);
  const defaultBx: BordereauxData = { rows: [], summary: { count: 0, totalGross: 0, totalStampDuty: 0, totalSST: 0, totalPremium: 0, totalCommission: 0, totalNet: 0 } };
  const { data: bxData, loading } = useFetch<BordereauxData>(`/api/reports/bordereaux?${bxParams}`, defaultBx);
  const rows = bxData.rows || [];
  const summary = bxData.summary;

  const handleExport = () => {
    exportToCSV(
      ["Reference", "Principal", "Policy #", "Client", "Date", "Inception", "Expiry", "Class", "Gross", "Stamp Duty", "SST", "Total", "Commission", "Net", "Status"],
      rows.map((r) => [r.invoiceNumber, r.principalId, r.policyNumber, r.client, r.date, r.inceptionDate, r.expiryDate, r.classOfBusiness, r.grossPremium, r.stampDuty, r.sst, r.totalPremium, r.commission, r.netRemittable, r.remittanceStatus]),
      "bordereaux"
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Bordereaux Report</h1>
        <button onClick={handleExport} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" data-print-hide>Export CSV</button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap items-end" data-print-hide>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Principal</label>
          <select value={principal} onChange={(e) => setPrincipal(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400">
            <option value="">All</option>
            {PRINCIPALS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">From</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">To</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)}
            className="border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400" />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {loading ? Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />) : (
          <>
            <KpiCard label="Policies" value={summary.count} />
            <KpiCard label="Gross Premium" value={formatCurrency(summary.totalGross)} />
            <KpiCard label="Stamp Duty" value={formatCurrency(summary.totalStampDuty)} />
            <KpiCard label="SST" value={formatCurrency(summary.totalSST)} />
            <KpiCard label="Commission" value={formatCurrency(summary.totalCommission)} />
            <KpiCard label="Net Remittable" value={formatCurrency(summary.totalNet)} accent="success" />
          </>
        )}
      </div>

      {loading ? <TableSkeleton cols={8} /> : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Ref</Th>
              <Th>Principal</Th>
              <Th>Policy #</Th>
              <Th>Client</Th>
              <Th>Date</Th>
              <Th align="right">Gross (RM)</Th>
              <Th align="right">Net (RM)</Th>
              <Th>Status</Th>
            </tr>
          </Thead>
          <Tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-400">No debit notes found.</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                  <Td className="font-mono text-xs">{r.invoiceNumber}</Td>
                  <Td>{r.principalId}</Td>
                  <Td className="font-mono text-xs">{r.policyNumber || "—"}</Td>
                  <Td>{r.client}</Td>
                  <Td>{r.date}</Td>
                  <Td align="right" mono>{formatCurrency(r.grossPremium)}</Td>
                  <Td align="right" mono>{formatCurrency(r.netRemittable)}</Td>
                  <Td><span className={`text-xs font-medium ${r.remittanceStatus === "Remitted" ? "text-green-600" : r.remittanceStatus === "PartialRemit" ? "text-amber-600" : "text-gray-500"}`}>{r.remittanceStatus === "PendingRemit" ? "Pending" : r.remittanceStatus === "PartialRemit" ? "Partial" : r.remittanceStatus}</span></Td>
                </tr>
              ))
            )}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

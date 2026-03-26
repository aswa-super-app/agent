"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { DataTable, Thead, Th, Td, Tbody, Tfoot } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { exportToCSV } from "@/lib/export";

interface GLLine {
  date: string;
  reference: string;
  description: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

interface GLAccount {
  accountCode: string;
  accountName: string;
  lines: GLLine[];
  totalDebit: number;
  totalCredit: number;
}

export default function GeneralLedgerPage() {
  const [filter, setFilter] = useState("");
  const glUrl = `/api/reports/general-ledger${filter ? `?account=${filter}` : ""}`;
  const { data: glData, loading } = useFetch<{ accounts: GLAccount[]; accountList: { code: string; name: string }[] }>(glUrl, { accounts: [], accountList: [] });
  const accounts = glData.accounts || [];
  const accountList = glData.accountList || [];

  const fmt = (n: number) => n > 0 ? formatCurrency(n) : "";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">General Ledger</h1>
          <p className="text-sm text-gray-500">Transaction detail by account</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => exportToCSV(["Account", "Name", "Date", "Reference", "Description", "Debit", "Credit"], accounts.flatMap(a => a.lines.map(l => [a.accountCode, a.accountName, l.date, l.reference, l.description, l.debit, l.credit])), "general-ledger")} className="px-3 py-1.5 text-sm border border-gray-300 text-gray-700 rounded hover:bg-gray-50 transition-colors" data-print-hide>Export CSV</button>
          <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="border border-gray-300 rounded-md px-3 py-2 text-sm text-gray-700 bg-white"
        >
          <option value="">All Accounts</option>
          {accountList.map((a) => (
            <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
          ))}
        </select>
        </div>
      </div>

      {loading ? (
        <TableSkeleton cols={6} />
      ) : accounts.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center text-sm text-gray-400">
          No posted transactions found.
        </div>
      ) : (
        accounts.map((acct) => {
          const isDebitNormal = parseInt(acct.accountCode) < 2000 || parseInt(acct.accountCode) >= 5000;
          let running = 0;

          return (
            <div key={acct.accountCode}>
              <div className="bg-gray-50 px-4 py-3 border border-gray-200 rounded-t-lg flex justify-between items-center">
                <span className="font-medium text-gray-900 text-sm">
                  <span className="font-mono mr-2">{acct.accountCode}</span>
                  {acct.accountName}
                </span>
                <span className="text-xs text-gray-500">
                  {acct.lines.length} transaction{acct.lines.length !== 1 ? "s" : ""}
                </span>
              </div>
              <DataTable>
                <Thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Reference</Th>
                    <Th>Description</Th>
                    <Th align="right">Debit (RM)</Th>
                    <Th align="right">Credit (RM)</Th>
                    <Th align="right">Balance (RM)</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {acct.lines.map((line, i) => {
                    if (isDebitNormal) {
                      running += line.debit - line.credit;
                    } else {
                      running += line.credit - line.debit;
                    }
                    return (
                      <tr key={i}>
                        <Td>{line.date}</Td>
                        <Td mono>{line.reference}</Td>
                        <Td>{line.description}</Td>
                        <Td align="right" mono>{fmt(line.debit)}</Td>
                        <Td align="right" mono>{fmt(line.credit)}</Td>
                        <Td align="right" mono><span className="font-medium">{formatCurrency(running)}</span></Td>
                      </tr>
                    );
                  })}
                </Tbody>
                <Tfoot>
                  <tr>
                    <Td>Account Totals</Td>
                    <Td></Td>
                    <Td></Td>
                    <Td align="right" mono>{formatCurrency(acct.totalDebit)}</Td>
                    <Td align="right" mono>{formatCurrency(acct.totalCredit)}</Td>
                    <Td align="right" mono><span className="font-semibold">{formatCurrency(running)}</span></Td>
                  </tr>
                </Tfoot>
              </DataTable>
            </div>
          );
        })
      )}
    </div>
  );
}

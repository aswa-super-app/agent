"use client";

import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { ExportMenu } from "@/components/ui/export-menu";
import { DataTable, Thead, Th, Td, Tbody, Tfoot } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";

interface TBRow { accountCode: string; accountName: string; debit: number; credit: number }

export default function TrialBalancePage() {
  const { data: reportData, loading } = useFetch<{ trialBalance: TBRow[] }>("/api/reports", { trialBalance: [] });
  const rows = reportData.trialBalance || [];

  const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = rows.reduce((s, r) => s + r.credit, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Trial Balance</h1>
          <p className="text-sm text-gray-500">As at period end — FY2025</p>
        </div>
        <ExportMenu
          headers={["Code", "Account", "Debit (RM)", "Credit (RM)"]}
          rows={rows.map(r => [r.accountCode, r.accountName, r.debit > 0 ? r.debit.toFixed(2) : "", r.credit > 0 ? r.credit.toFixed(2) : ""])}
          filename="trial-balance"
          title="Trial Balance"
        />
      </div>

      {loading ? <TableSkeleton cols={4} /> : rows.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center text-gray-400">No transactions posted yet.</div>
      ) : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Code</Th>
              <Th>Account</Th>
              <Th align="right">Debit (RM)</Th>
              <Th align="right">Credit (RM)</Th>
            </tr>
          </Thead>
          <Tbody>
            {rows.map((r) => (
              <tr key={r.accountCode}>
                <Td mono>{r.accountCode}</Td>
                <Td>{r.accountName}</Td>
                <Td align="right" mono>{r.debit > 0 ? formatCurrency(r.debit) : ""}</Td>
                <Td align="right" mono>{r.credit > 0 ? formatCurrency(r.credit) : ""}</Td>
              </tr>
            ))}
          </Tbody>
          <Tfoot>
            <tr>
              <Td>Total</Td>
              <Td></Td>
              <Td align="right" mono>{formatCurrency(totalDebit)}</Td>
              <Td align="right" mono>{formatCurrency(totalCredit)}</Td>
            </tr>
          </Tfoot>
        </DataTable>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useFetch } from "@/hooks/use-fetch";
import { formatCurrency } from "@/lib/format";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { TableSkeleton } from "@/components/ui/skeleton";

interface Transaction {
  date: string;
  type: "Invoice" | "Payment";
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

interface StatementData {
  clientList: string[];
  client?: string;
  transactions: Transaction[];
  summary: { totalInvoiced: number; totalPaid: number; balance: number } | null;
}

export default function CustomerStatementPage() {
  const [selectedClient, setSelectedClient] = useState("");
  const csStatUrl = `/api/reports/customer-statement${selectedClient ? `?client=${encodeURIComponent(selectedClient)}` : ""}`;
  const { data, loading } = useFetch<StatementData | null>(csStatUrl, null);

  const fmt = (n: number) => formatCurrency(n);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Customer Statement</h1>
        <p className="text-sm text-gray-500 mt-1">Invoice and payment history per client</p>
      </div>

      {/* Client selector */}
      <div>
        <label className="block text-xs text-gray-500 mb-1">Select Client</label>
        <select
          value={selectedClient}
          onChange={(e) => setSelectedClient(e.target.value)}
          className="border border-gray-200 rounded px-3 py-2 text-sm w-full max-w-sm"
        >
          <option value="">— Choose a client —</option>
          {(data?.clientList || []).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {!selectedClient ? (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-sm text-gray-400">
          Select a client to view their statement.
        </div>
      ) : loading ? (
        <TableSkeleton cols={7} />
      ) : (
        <>
          {/* Summary cards */}
          {data?.summary && (
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <div className="text-xs text-gray-500">Total Invoiced</div>
                <div className="text-lg font-medium text-gray-900 tabular-nums mt-1">{fmt(data.summary.totalInvoiced)}</div>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <div className="text-xs text-gray-500">Total Paid</div>
                <div className="text-lg font-medium text-green-700 tabular-nums mt-1">{fmt(data.summary.totalPaid)}</div>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg p-4">
                <div className="text-xs text-gray-500">Balance Due</div>
                <div className={`text-lg font-medium tabular-nums mt-1 ${data.summary.balance > 0 ? "text-red-700" : "text-gray-900"}`}>
                  {fmt(data.summary.balance)}
                </div>
              </div>
            </div>
          )}

          {/* Statement header */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex justify-between text-sm">
              <div>
                <div className="font-medium text-gray-900">ASWA Advisory Sdn Bhd</div>
                <div className="text-gray-500 mt-1">Statement for: <span className="text-gray-900 font-medium">{selectedClient}</span></div>
              </div>
              <div className="text-right text-gray-500">
                <div>As at: {new Date().toLocaleDateString("en-MY")}</div>
                <div>Currency: MYR (RM)</div>
              </div>
            </div>
          </div>

          {/* Transaction table */}
          {data?.transactions.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-sm text-gray-400">
              No transactions found for this client.
            </div>
          ) : (
            <DataTable>
              <Thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Type</Th>
                  <Th>Reference</Th>
                  <Th>Description</Th>
                  <Th align="right">Charges</Th>
                  <Th align="right">Payments</Th>
                  <Th align="right">Balance</Th>
                </tr>
              </Thead>
              <Tbody>
                {data?.transactions.map((t, i) => (
                  <tr key={i}>
                    <Td>{t.date}</Td>
                    <Td><StatusBadge status={t.type} /></Td>
                    <Td mono>{t.reference}</Td>
                    <Td>{t.description}</Td>
                    <Td align="right" mono>
                      {t.debit > 0 ? fmt(t.debit) : ""}
                    </Td>
                    <Td align="right" mono className="text-green-700">
                      {t.credit > 0 ? fmt(t.credit) : ""}
                    </Td>
                    <Td align="right" mono className={`font-medium ${t.balance > 0 ? "text-red-700" : ""}`}>
                      {fmt(t.balance)}
                    </Td>
                  </tr>
                ))}
              </Tbody>
            </DataTable>
          )}
        </>
      )}
    </div>
  );
}

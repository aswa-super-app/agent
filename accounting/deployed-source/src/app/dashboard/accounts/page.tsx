"use client";

import { useState } from "react";
import type { Account, AccountType } from "@/lib/types";
import { exportToCSV } from "@/lib/export";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, type ApiError } from "@/hooks/use-api-client";
import { FormField, FormSelect } from "@/components/ui/form-field";

const ACCOUNT_TYPES: AccountType[] = ["Asset", "Liability", "Equity", "Revenue", "Expense"];

const SUBTYPES: Record<AccountType, string[]> = {
  Asset: ["Current Asset", "Non-Current Asset"],
  Liability: ["Current Liability", "Non-Current Liability"],
  Equity: ["Equity"],
  Revenue: ["Operating Revenue", "Non-Operating Revenue"],
  Expense: ["Operating Expense", "Tax"],
};

export default function AccountsPage() {
  const { data: accounts, setData: setAccounts, loading } = useFetch<Account[]>("/api/accounts", []);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", type: "Asset" as AccountType, subtype: "Current Asset", description: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const newAcct = await apiPost<Account>("/api/accounts", form);
      setAccounts((prev) => [...prev, newAcct].sort((a, b) => a.code.localeCompare(b.code)));
      setShowForm(false);
      setForm({ code: "", name: "", type: "Asset", subtype: "Current Asset", description: "" });
    } catch (err) {
      setError((err as ApiError).message || "Failed to create account");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Chart of Accounts</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportToCSV(
              ["Code", "Account Name", "Type", "Sub-type"],
              accounts.map(a => [a.code, a.name, a.type, a.subtype || ""]),
              "chart-of-accounts"
            )}
            className="px-3 py-1.5 text-xs border border-gray-200 rounded hover:bg-gray-50"
          >
            Export CSV
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors"
          >
            {showForm ? "Cancel" : "Add Account"}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Account Code" required value={form.code}
              onChange={(v) => setForm({ ...form, code: v })} placeholder="e.g. 1300" />
            <FormField label="Account Name" required value={form.name}
              onChange={(v) => setForm({ ...form, name: v })} placeholder="e.g. Inventory" />
            <FormSelect label="Type" value={form.type}
              onChange={(v) => { const t = v as AccountType; setForm({ ...form, type: t, subtype: SUBTYPES[t][0] }); }}
              options={ACCOUNT_TYPES.map((t) => ({ value: t, label: t }))} />
            <FormSelect label="Sub-type" value={form.subtype}
              onChange={(v) => setForm({ ...form, subtype: v })}
              options={SUBTYPES[form.type].map((s) => ({ value: s, label: s }))} />
          </div>
          <FormField label="Description (optional)" value={form.description}
            onChange={(v) => setForm({ ...form, description: v })} />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Account"}
          </button>
        </form>
      )}

      {loading ? <TableSkeleton cols={4} /> : accounts.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center text-gray-400">No accounts found.</div>
      ) : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Code</Th>
              <Th>Account Name</Th>
              <Th>Type</Th>
              <Th>Sub-type</Th>
            </tr>
          </Thead>
          <Tbody>
            {accounts.map((acct) => (
              <tr key={acct.id || acct.code} className="hover:bg-gray-50">
                <Td mono>{acct.code}</Td>
                <Td>{acct.name}</Td>
                <Td><StatusBadge status={acct.type} /></Td>
                <Td><span className="text-gray-500">{acct.subtype}</span></Td>
              </tr>
            ))}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}

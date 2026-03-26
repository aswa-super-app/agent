"use client";

import { useState } from "react";
import type { SystemUser, SystemRole } from "@/lib/types";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost, apiPatch } from "@/hooks/use-api-client";
import { FormField, FormSelect } from "@/components/ui/form-field";

const ROLES: SystemRole[] = ["admin", "accountant", "clerk", "viewer"];

export default function UsersPage() {
  const { data: users, loading, refetch } = useFetch<SystemUser[]>("/api/users", []);
  const [showAdd, setShowAdd] = useState(false);

  // New user form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<SystemRole>("viewer");
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    if (!email || !password || !role) return;
    setSaving(true);
    try {
      await apiPost("/api/users", { email, password, displayName, role });
      setShowAdd(false);
      setEmail("");
      setPassword("");
      setDisplayName("");
      setRole("viewer");
      refetch();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (user: SystemUser) => {
    await apiPatch("/api/users", { id: user.id, isActive: !user.isActive });
    refetch();
  };

  const handleRoleChange = async (user: SystemUser, newRole: SystemRole) => {
    await apiPatch("/api/users", { id: user.id, role: newRole });
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">User Management</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage system access and role assignments
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          {showAdd ? "Cancel" : "Add User"}
        </button>
      </div>

      {loading ? (
        <>
          <CardSkeleton />
          <TableSkeleton />
        </>
      ) : (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Total Users</p>
              <p className="mt-1 text-xl font-semibold">{users.length}</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Active</p>
              <p className="mt-1 text-xl font-semibold">
                {users.filter((u) => u.isActive).length}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Admins</p>
              <p className="mt-1 text-xl font-semibold">
                {users.filter((u) => u.role === "admin").length}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Accountants</p>
              <p className="mt-1 text-xl font-semibold">
                {users.filter((u) => u.role === "accountant").length}
              </p>
            </div>
          </div>

          {/* Add User Form */}
          {showAdd && (
            <div className="rounded-lg border border-gray-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-gray-900">
                Add System User
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="Email" type="email" value={email}
                  onChange={setEmail} placeholder="user@aswa.com.my" />
                <FormField label="Password" type="password" value={password}
                  onChange={setPassword} placeholder="Initial password" />
                <FormField label="Display Name" value={displayName}
                  onChange={setDisplayName} placeholder="Full Name" />
                <FormSelect label="Role" value={role}
                  onChange={(v) => setRole(v as SystemRole)}
                  options={ROLES.map((r) => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) }))} />
              </div>
              <div className="mt-4">
                <button
                  onClick={handleAdd}
                  disabled={saving || !email || !password}
                  className="rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? "Saving\u2026" : "Save User"}
                </button>
              </div>
            </div>
          )}

          {/* Users Table */}
          <DataTable>
            <Thead>
              <tr>
                <Th>Email</Th>
                <Th>Display Name</Th>
                <Th>Role</Th>
                <Th>Status</Th>
                <Th>Created</Th>
                <Th>Actions</Th>
              </tr>
            </Thead>
            <Tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <Td className="font-medium">{u.email}</Td>
                  <Td>{u.displayName}</Td>
                  <Td>
                    <select
                      value={u.role}
                      onChange={(e) =>
                        handleRoleChange(u, e.target.value as SystemRole)
                      }
                      className="rounded border border-gray-300 px-2 py-1 text-xs"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r.charAt(0).toUpperCase() + r.slice(1)}
                        </option>
                      ))}
                    </select>
                  </Td>
                  <Td>
                    <StatusBadge
                      status={u.isActive ? "Active" : "Inactive"}
                    />
                  </Td>
                  <Td className="text-xs text-gray-500">
                    {u.createdAt?.slice(0, 10)}
                  </Td>
                  <Td>
                    <button
                      onClick={() => handleToggleActive(u)}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      {u.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </Td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <Td colSpan={6} className="text-center text-gray-400">
                    No users configured. Add the first admin user above.
                  </Td>
                </tr>
              )}
            </Tbody>
          </DataTable>
        </>
      )}
    </div>
  );
}

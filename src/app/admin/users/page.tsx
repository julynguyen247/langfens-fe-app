"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apisAuth } from "@/utils/api.customize";
import { getStoredAdminUser } from "@/app/admin/_lib/adminAuth";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  AdminToast,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface UserSummary {
  id: string;
  email: string;
  emailConfirmed: boolean;
  roles: string[];
}

const ASSIGNABLE_ROLES = ["USER", "CONTENT_REVIEWER", "ADMIN"] as const;

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");

  const [editingUser, setEditingUser] = useState<UserSummary | null>(null);
  const [draftRoles, setDraftRoles] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);

  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCurrentUserId(getStoredAdminUser()?.id || "");
    try {
      const res = await apisAuth.get<{ data?: UserSummary[] }>("/auth/users");
      setUsers(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setError(extractApiError(err, "Failed to load users from auth-service"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchesQ = !q || u.email.toLowerCase().includes(q) || u.id.toLowerCase().includes(q);
      const matchesRole =
        roleFilter === "ALL" ||
        u.roles.some((r) => r.toUpperCase() === roleFilter);
      return matchesQ && matchesRole;
    });
  }, [users, search, roleFilter]);

  const handleSaveRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (draftRoles.length === 0) {
      showToast("Select at least one role", "error");
      return;
    }
    setSavingRoles(true);
    try {
      await apisAuth.put(`/auth/users/${editingUser.id}/roles`, { roles: draftRoles });
      showToast(`Updated roles for ${editingUser.email}`, "success");
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      showToast(extractApiError(err, "Failed to update user roles"), "error");
    } finally {
      setSavingRoles(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Admin • Identity & RBAC"
        title="Users & Role Assignment"
        description="Manage platform accounts and assign USER, CONTENT_REVIEWER, and ADMIN roles with security audit logging."
        actions={
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
          >
            Refresh Users
          </button>
        }
      />

      <div className="duo-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by email or user UUID..."
          className="duo-input h-10 w-full sm:w-96 px-3.5 text-sm"
        />
        <div className="flex items-center gap-1.5 flex-wrap">
          {["ALL", ...ASSIGNABLE_ROLES].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`h-8 px-3 rounded-full text-xs font-bold border-2 cursor-pointer ${
                roleFilter === r
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6]"
                  : "bg-white text-[#334155] border-[#E2E8F0]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <AdminLoadingState label="Loading users..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadUsers()} />
      ) : filtered.length === 0 ? (
        <AdminEmptyState title="No users match filter" description="Adjust search query or role filter." />
      ) : (
        <>
          <div className="hidden md:block duo-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">User ID</th>
                  <th className="px-5 py-3">Verified</th>
                  <th className="px-5 py-3">Assigned Roles</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5 font-bold text-[#0F172A]">
                      {u.email}
                      {u.id === currentUserId && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                          You
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-[#64748B]">{u.id}</td>
                    <td className="px-5 py-3.5">
                      <span className={u.emailConfirmed ? "text-[#15803D] font-bold" : "text-[#B45309] font-bold"}>
                        {u.emailConfirmed ? "Confirmed" : "Pending"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {(u.roles || []).map((r) => (
                          <span
                            key={r}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              r.toUpperCase() === "ADMIN"
                                ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]"
                                : r.toUpperCase() === "CONTENT_REVIEWER"
                                ? "bg-[#F5F3FF] text-[#7C3AED] border-[#C4B5FD]"
                                : "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]"
                            }`}
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUser(u);
                          setDraftRoles(u.roles.length > 0 ? [...u.roles] : ["USER"]);
                        }}
                        className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
                      >
                        Edit Roles
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {filtered.map((u) => (
              <div key={u.id} className="duo-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#0F172A] break-all flex flex-wrap items-center gap-1.5">
                      <span>{u.email}</span>
                      {u.id === currentUserId && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                          You
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-bold ${
                      u.emailConfirmed ? "text-[#15803D]" : "text-[#B45309]"
                    }`}
                  >
                    {u.emailConfirmed ? "Confirmed" : "Pending"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(u.roles || []).map((r) => (
                    <span
                      key={r}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        r.toUpperCase() === "ADMIN"
                          ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]"
                          : r.toUpperCase() === "CONTENT_REVIEWER"
                          ? "bg-[#F5F3FF] text-[#7C3AED] border-[#C4B5FD]"
                          : "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]"
                      }`}
                    >
                      {r}
                    </span>
                  ))}
                </div>

                <div className="text-[11px] font-mono text-[#64748B] break-all">
                  <span className="font-sans font-semibold text-[#475569] mr-1">ID:</span>
                  {u.id}
                </div>

                <div className="flex justify-end pt-2 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUser(u);
                      setDraftRoles(u.roles.length > 0 ? [...u.roles] : ["USER"]);
                    }}
                    className="duo-btn-secondary min-h-9 px-3.5 text-xs cursor-pointer"
                  >
                    Edit Roles
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">Edit Roles • {editingUser.email}</h2>
            <form onSubmit={handleSaveRoles} className="space-y-3">
              <div className="space-y-2">
                {ASSIGNABLE_ROLES.map((role) => {
                  const checked = draftRoles.some((r) => r.toUpperCase() === role);
                  return (
                    <label
                      key={role}
                      className="flex items-center gap-3 p-3 rounded-[12px] border-2 border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setDraftRoles((prev) =>
                            checked
                              ? prev.filter((r) => r.toUpperCase() !== role)
                              : [...prev, role]
                          );
                        }}
                      />
                      <div>
                        <div className="text-xs font-bold text-[#0F172A]">{role}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {role === "ADMIN"
                            ? "Full platform administration, RBAC, telemetry, audit logs, and publication."
                            : role === "CONTENT_REVIEWER"
                            ? "Editorial access: dashboard, AI workbench, exams, writing, speaking, questions, KB."
                            : "Standard learner access."}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setEditingUser(null)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={savingRoles} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">
                  {savingRoles ? "Updating..." : "Save Roles"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AdminToast toast={toast} />
    </div>
  );
}

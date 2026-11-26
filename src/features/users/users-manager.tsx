"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UserRole } from "@prisma/client";
import {
  apiFetch,
  ApiClientError,
  type PaginatedResponse,
} from "@/lib/api-client";
import { formatDate } from "@/lib/formatters";
import { uiStrings } from "@/lib/i18n/en";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

interface StaffUserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export function UsersManager({
  currentUserId,
  demoRestricted,
}: {
  currentUserId: string;
  demoRestricted: boolean;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [showCreate, setShowCreate] = React.useState(false);
  const [resetTarget, setResetTarget] = React.useState<StaffUserRow | null>(null);
  const [resetPw, setResetPw] = React.useState("");
  const [feedback, setFeedback] = React.useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newRole, setNewRole] = React.useState<UserRole>("CASHIER");
  const [newPassword, setNewPassword] = React.useState("");

  const usersQuery = useQuery({
    queryKey: ["users", search],
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", pageSize: "50" });
      if (search.trim()) params.set("q", search.trim());
      return apiFetch<PaginatedResponse<StaffUserRow>>(
        `/api/v1/users?${params.toString()}`,
      );
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      email: string;
      role: UserRole;
      password: string;
    }) =>
      apiFetch<{ data: StaffUserRow }>("/api/v1/users", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setShowCreate(false);
      setNewName("");
      setNewEmail("");
      setNewRole("CASHIER");
      setNewPassword("");
      setFeedback({ type: "success", text: "User created." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: { role?: UserRole; isActive?: boolean };
    }) =>
      apiFetch<{ data: StaffUserRow }>(`/api/v1/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setFeedback({ type: "success", text: "User updated." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      });
    },
  });

  const resetMutation = useMutation({
    mutationFn: ({ id, pw }: { id: string; pw: string }) =>
      apiFetch(`/api/v1/users/${id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword: pw }),
      }),
    onSuccess: () => {
      setResetTarget(null);
      setResetPw("");
      setFeedback({ type: "success", text: "Password reset and sessions revoked." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {uiStrings.users.title}
          </h1>
          <p className="text-sm text-slate-600">{uiStrings.users.subtitle}</p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setFeedback(null);
            setShowCreate((prev) => !prev);
          }}
          disabled={demoRestricted}
        >
          {uiStrings.users.addUser}
        </Button>
      </div>

      {demoRestricted ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {uiStrings.auth.demoRestrictedNote}
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className={
            feedback.type === "error"
              ? "rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          }
        >
          {feedback.text}
        </div>
      ) : null}

      {showCreate ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {uiStrings.users.createUserTitle}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid grid-cols-1 gap-4 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate({
                  name: newName,
                  email: newEmail,
                  role: newRole,
                  password: newPassword,
                });
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="u-name">{uiStrings.users.nameLabel}</Label>
                <Input
                  id="u-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="u-email">{uiStrings.users.emailLabel}</Label>
                <Input
                  id="u-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="u-role">{uiStrings.users.roleLabel}</Label>
                <Select
                  id="u-role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                >
                  <option value="CASHIER">Cashier</option>
                  <option value="MANAGER">Manager</option>
                  <option value="ADMIN">Admin</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="u-pw">{uiStrings.users.passwordLabel}</Label>
                <Input
                  id="u-pw"
                  type="password"
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="flex gap-2 md:col-span-2">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending
                    ? uiStrings.common.saving
                    : uiStrings.common.save}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreate(false)}
                >
                  {uiStrings.common.cancel}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <Input
            aria-label={uiStrings.common.search}
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-sm"
          />
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <div className="space-y-2">
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
            </div>
          ) : usersQuery.isError ? (
            <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
              {usersQuery.error instanceof Error
                ? usersQuery.error.message
                : uiStrings.errors.generic}
            </div>
          ) : (usersQuery.data?.data.length ?? 0) === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              {uiStrings.users.emptyState}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Last login</th>
                    <th className="py-2 text-right">{uiStrings.common.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {usersQuery.data?.data.map((u) => {
                    const isSelf = u.id === currentUserId;
                    return (
                      <tr key={u.id} className="border-b border-slate-100">
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {u.name}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                        <td className="py-3 pr-4">
                          <Select
                            aria-label={`Role for ${u.name}`}
                            value={u.role}
                            disabled={demoRestricted || isSelf}
                            onChange={(e) =>
                              updateMutation.mutate({
                                id: u.id,
                                patch: { role: e.target.value as UserRole },
                              })
                            }
                            className="h-9 w-32"
                          >
                            <option value="CASHIER">Cashier</option>
                            <option value="MANAGER">Manager</option>
                            <option value="ADMIN">Admin</option>
                          </Select>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={u.isActive ? "ok" : "danger"}>
                            {u.isActive
                              ? uiStrings.users.statusActive
                              : uiStrings.users.statusInactive}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {u.lastLoginAt ? formatDate(u.lastLoginAt) : "Never"}
                        </td>
                        <td className="py-3 text-right space-x-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={demoRestricted}
                            onClick={() => {
                              setResetTarget(u);
                              setResetPw("");
                            }}
                          >
                            {uiStrings.users.resetPassword}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={u.isActive ? "outline" : "default"}
                            disabled={demoRestricted || isSelf}
                            onClick={() =>
                              updateMutation.mutate({
                                id: u.id,
                                patch: { isActive: !u.isActive },
                              })
                            }
                          >
                            {u.isActive
                              ? uiStrings.users.deactivate
                              : uiStrings.users.activate}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {resetTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">
              {uiStrings.users.resetPasswordTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{resetTarget.email}</p>
            <form
              className="mt-4 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                resetMutation.mutate({ id: resetTarget.id, pw: resetPw });
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="reset-pw">
                  {uiStrings.users.passwordLabel}
                </Label>
                <Input
                  id="reset-pw"
                  type="password"
                  minLength={10}
                  value={resetPw}
                  onChange={(e) => setResetPw(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setResetTarget(null)}
                >
                  {uiStrings.common.cancel}
                </Button>
                <Button type="submit" disabled={resetMutation.isPending}>
                  {resetMutation.isPending
                    ? uiStrings.common.saving
                    : uiStrings.common.confirm}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

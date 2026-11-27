"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiClientError, type PaginatedResponse } from "@/lib/api-client";
import { formatDate } from "@/lib/formatters";
import { uiStrings } from "@/lib/i18n/en";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface SupplierRow {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  createdAt: string;
}

export function SuppliersManager() {
  const queryClient = useQueryClient();
  const [q, setQ] = React.useState("");
  const [active, setActive] = React.useState("all");
  const [showCreate, setShowCreate] = React.useState(false);
  const [editSupplier, setEditSupplier] = React.useState<SupplierRow | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: "error" | "success"; text: string } | null>(null);

  // Form states
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [address, setAddress] = React.useState("");

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", q, active],
    queryFn: () => {
      const params = new URLSearchParams({ page: "1", pageSize: "50", active });
      if (q.trim()) params.set("q", q.trim());
      return apiFetch<PaginatedResponse<SupplierRow>>(`/api/v1/suppliers?${params.toString()}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; phone?: string; address?: string }) =>
      apiFetch<{ data: SupplierRow }>("/api/v1/suppliers", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setShowCreate(false);
      setName("");
      setPhone("");
      setAddress("");
      setFeedback({ type: "success", text: "Supplier added successfully." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<SupplierRow> }) =>
      apiFetch<{ data: SupplierRow }>(`/api/v1/suppliers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setEditSupplier(null);
      setFeedback({ type: "success", text: "Supplier updated successfully." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      });
    },
  });

  const rows = suppliersQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Suppliers</h1>
          <p className="text-sm text-slate-600">
            Manage medicine manufacturers and wholesale pharmaceutical distributors.
          </p>
        </div>
        <Button onClick={() => setShowCreate(true)}>Add Supplier</Button>
      </div>

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-lg border p-4 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Search supplier by name..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="max-w-xs"
            />
            <select
              value={active}
              onChange={(e) => setActive(e.target.value)}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="all">All statuses</option>
              <option value="true">Active only</option>
              <option value="false">Inactive only</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      {suppliersQuery.isLoading ? "Loading suppliers..." : "No suppliers found."}
                    </td>
                  </tr>
                ) : (
                  rows.map((supplier) => (
                    <tr key={supplier.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{supplier.name}</td>
                      <td className="py-3 px-4 text-slate-600">{supplier.phone || "—"}</td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                        {supplier.address || "—"}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={supplier.isActive ? "ok" : "outline"}>
                          {supplier.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-slate-500">{formatDate(supplier.createdAt)}</td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditSupplier(supplier);
                            setName(supplier.name);
                            setPhone(supplier.phone || "");
                            setAddress(supplier.address || "");
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            updateMutation.mutate({
                              id: supplier.id,
                              payload: { isActive: !supplier.isActive },
                            })
                          }
                        >
                          {supplier.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Create / Edit Dialog Modal */}
      {showCreate || editSupplier ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">
              {editSupplier ? "Edit Supplier" : "Add Supplier"}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editSupplier) {
                  updateMutation.mutate({
                    id: editSupplier.id,
                    payload: { name, phone: phone || null, address: address || null },
                  });
                } else {
                  createMutation.mutate({
                    name,
                    phone: phone || undefined,
                    address: address || undefined,
                  });
                }
              }}
              className="mt-4 space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="s-name">Supplier Name *</Label>
                <Input
                  id="s-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-phone">Phone Number</Label>
                <Input
                  id="s-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-address">Address</Label>
                <Input
                  id="s-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowCreate(false);
                    setEditSupplier(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {createMutation.isPending || updateMutation.isPending ? "Saving..." : "Save"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

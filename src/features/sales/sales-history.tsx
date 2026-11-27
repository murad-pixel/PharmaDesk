"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SaleStatus, UserRole } from "@prisma/client";
import { apiFetch, ApiClientError, type PaginatedResponse } from "@/lib/api-client";
import { formatDate, formatDateTime, formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Ban, Eye, Printer } from "lucide-react";

interface SaleRow {
  id: string;
  invoiceNo: string;
  subtotal: string;
  discountAmount: string;
  vatAmount: string;
  total: string;
  paymentMethod: string;
  status: SaleStatus;
  soldAt: string;
  soldByUser: { id: string; name: string };
  voidedByUser: { id: string; name: string } | null;
  _count: { items: number };
}

export function SalesHistory({ userRole }: { userRole: UserRole }) {
  const queryClient = useQueryClient();
  const canVoid = userRole === "ADMIN" || userRole === "MANAGER";

  const [q, setQ] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [status, setStatus] = React.useState<string>("");
  const [page, setPage] = React.useState(1);

  const [voidTarget, setVoidTarget] = React.useState<SaleRow | null>(null);
  const [voidReason, setVoidReason] = React.useState("");
  const [feedback, setFeedback] = React.useState<{ type: "error" | "success"; text: string } | null>(null);

  const salesQuery = useQuery({
    queryKey: ["sales-history", q, from, to, status, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (q.trim()) params.set("q", q.trim());
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (status) params.set("status", status);
      return apiFetch<PaginatedResponse<SaleRow>>(`/api/v1/sales?${params.toString()}`);
    },
  });

  const voidMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiFetch(`/api/v1/sales/${id}/void`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sales-history"] });
      queryClient.invalidateQueries({ queryKey: ["batches"] });
      setVoidTarget(null);
      setVoidReason("");
      setFeedback({ type: "success", text: "Sale has been voided and stock restored to original batches." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to void sale.",
      });
    },
  });

  const rows = salesQuery.data?.data ?? [];
  const meta = salesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales History</h1>
          <p className="text-sm text-slate-600">
            View completed transactions, reprint receipts, and process voids.
          </p>
        </div>
        <Link href="/pos" className={buttonVariants()}>
          Go to POS
        </Link>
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
              placeholder="Search invoice number (e.g. INV-2026-000001)..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              className="max-w-xs"
            />
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600">From:</label>
              <Input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                className="w-36 h-9"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600">To:</label>
              <Input
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                className="w-36 h-9"
              />
            </div>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">All Statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="VOIDED">Voided</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4">Cashier</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {salesQuery.isLoading ? "Loading sales..." : "No sales found."}
                    </td>
                  </tr>
                ) : (
                  rows.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-slate-600 text-xs">
                        {formatDateTime(sale.soldAt)}
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-slate-900">
                        {sale.invoiceNo}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{sale._count.items} lines</td>
                      <td className="py-3 px-4">
                        <Badge variant="outline">{sale.paymentMethod}</Badge>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatMoney(sale.total)}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{sale.soldByUser.name}</td>
                      <td className="py-3 px-4">
                        <Badge variant={sale.status === "COMPLETED" ? "ok" : "danger"}>
                          {sale.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <Link
                          href={`/sales/${sale.id}`}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          <Eye className="h-4 w-4 mr-1" /> View / Print
                        </Link>
                        {canVoid && sale.status === "COMPLETED" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-red-700 hover:bg-red-50"
                            onClick={() => {
                              setVoidTarget(sale);
                              setVoidReason("");
                            }}
                          >
                            <Ban className="h-4 w-4 mr-1" /> Void
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {meta && meta.total > 20 ? (
            <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600">
              <span>
                Page {meta.page} of {Math.ceil(meta.total / meta.pageSize)} ({meta.total} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page * meta.pageSize >= meta.total}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Void Confirmation Modal */}
      {voidTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-red-900">Void Sale: {voidTarget.invoiceNo}</h2>
            <p className="mt-1 text-xs text-slate-600">
              Voiding this sale will cancel the total amount of {formatMoney(voidTarget.total)} and
              restore all deducted stock back to the original batches.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                voidMutation.mutate({ id: voidTarget.id, reason: voidReason });
              }}
              className="mt-4 space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="v-reason">Mandatory Void Reason (min 5 chars) *</Label>
                <Input
                  id="v-reason"
                  placeholder="e.g. Customer returned items / Wrong barcode scanned"
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  minLength={5}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setVoidTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={voidMutation.isPending}>
                  {voidMutation.isPending ? "Voiding..." : "Confirm Void"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

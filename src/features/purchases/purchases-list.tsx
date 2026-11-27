"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type PaginatedResponse } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface PurchaseRow {
  id: string;
  supplierInvoiceNo: string | null;
  purchaseDate: string;
  totalAmount: string;
  paidAmount: string;
  supplier: { id: string; name: string };
  createdByUser: { id: string; name: string } | null;
  _count: { items: number };
}

export function PurchasesList() {
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [page, setPage] = React.useState(1);

  const purchasesQuery = useQuery({
    queryKey: ["purchases", from, to, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      return apiFetch<PaginatedResponse<PurchaseRow>>(`/api/v1/purchases?${params.toString()}`);
    },
  });

  const rows = purchasesQuery.data?.data ?? [];
  const meta = purchasesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Purchases & Receiving</h1>
          <p className="text-sm text-slate-600">
            View stock receipts from suppliers and manage batch inventory.
          </p>
        </div>
        <Link href="/purchases/new" className={buttonVariants()}>
          Receive New Stock
        </Link>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">From:</label>
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-40"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">To:</label>
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-40"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Paid</th>
                  <th className="py-3 px-4">Received By</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {purchasesQuery.isLoading ? "Loading purchases..." : "No purchases recorded."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {formatDate(row.purchaseDate)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{row.supplierInvoiceNo || "—"}</td>
                      <td className="py-3 px-4 font-medium text-slate-800">{row.supplier.name}</td>
                      <td className="py-3 px-4 text-slate-600">{row._count.items} batches</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {formatMoney(row.totalAmount)}
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            Number(row.paidAmount) >= Number(row.totalAmount)
                              ? "ok"
                              : "warning"
                          }
                        >
                          {formatMoney(row.paidAmount)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {row.createdByUser?.name || "Staff"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          href={`/purchases/${row.id}`}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                        >
                          View
                        </Link>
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
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch, type PaginatedResponse } from "@/lib/api-client";
import { formatDate, formatDateTime, formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { History, ShieldAlert, SlidersHorizontal } from "lucide-react";

interface BatchRow {
  id: string;
  batchNo: string;
  expiryDate: string;
  purchasePrice: string;
  salePrice: string;
  quantity: number;
  medicine: {
    id: string;
    brandName: string;
    genericName: string;
    strength: string | null;
    dosageForm: string;
    barcode: string | null;
    reorderLevel: number;
  };
}

interface BatchMovementsData {
  batch: BatchRow;
  movements: Array<{
    id: string;
    type: string;
    quantityChange: number;
    reason: string | null;
    referenceType: string | null;
    referenceId: string | null;
    createdAt: string;
    user: { id: string; name: string; email: string } | null;
  }>;
}

export function BatchesList() {
  const [q, setQ] = React.useState("");
  const [expiry, setExpiry] = React.useState("");
  const [inStock, setInStock] = React.useState("true");
  const [page, setPage] = React.useState(1);
  const [selectedBatchId, setSelectedBatchId] = React.useState<string | null>(null);

  const batchesQuery = useQuery({
    queryKey: ["batches", q, expiry, inStock, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "25",
        inStock,
      });
      if (q.trim()) params.set("q", q.trim());
      if (expiry) params.set("expiry", expiry);
      return apiFetch<PaginatedResponse<BatchRow>>(`/api/v1/batches?${params.toString()}`);
    },
  });

  const movementsQuery = useQuery({
    queryKey: ["batch-movements", selectedBatchId],
    queryFn: () =>
      apiFetch<{ data: BatchMovementsData }>(`/api/v1/batches/${selectedBatchId}/movements`),
    enabled: Boolean(selectedBatchId),
  });

  const rows = batchesQuery.data?.data ?? [];
  const meta = batchesQuery.data?.meta;

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  function getExpiryBadge(expiryDate: string) {
    if (expiryDate < todayStr) {
      return <Badge variant="danger">Expired</Badge>;
    }
    const daysLeft = Math.ceil(
      (new Date(expiryDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (daysLeft <= 30) {
      return <Badge variant="warning">{daysLeft}d left</Badge>;
    }
    return <span className="text-xs text-slate-600">{formatDate(expiryDate)}</span>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Batch Inventory</h1>
          <p className="text-sm text-slate-600">
            Track medicine quantities, expiry dates, and inspect immutable audit ledgers.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/inventory/adjust" className={buttonVariants({ variant: "outline" })}>
            <SlidersHorizontal className="h-4 w-4 mr-1.5" /> Adjust Stock
          </Link>
          <Link href="/inventory/expiry" className={buttonVariants({ variant: "destructive" })}>
            <ShieldAlert className="h-4 w-4 mr-1.5" /> Expiry Center
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Search by brand, generic, batch #, barcode..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              className="max-w-sm"
            />
            <select
              value={expiry}
              onChange={(e) => {
                setExpiry(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">All Expiry Dates</option>
              <option value="expired">Expired Batches</option>
              <option value="30">Expiring in 30 days</option>
              <option value="60">Expiring in 60 days</option>
              <option value="90">Expiring in 90 days</option>
            </select>
            <select
              value={inStock}
              onChange={(e) => {
                setInStock(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="true">In Stock Only (&gt; 0)</option>
              <option value="false">Include Zero Stock</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Batch #</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-4 text-right">Quantity</th>
                  <th className="py-3 px-4 text-right">Cost Price</th>
                  <th className="py-3 px-4 text-right">Sale Price</th>
                  <th className="py-3 px-4 text-right">Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      {batchesQuery.isLoading ? "Loading inventory..." : "No batches found."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <Link
                          href={`/medicines/${row.medicine.id}`}
                          className="font-medium text-teal-900 hover:underline"
                        >
                          {row.medicine.brandName}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {row.medicine.genericName} • {row.medicine.strength || ""} ({row.medicine.dosageForm})
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{row.batchNo}</td>
                      <td className="py-3 px-4">{getExpiryBadge(row.expiryDate)}</td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {row.quantity} pcs
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600">
                        {formatMoney(row.purchasePrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-teal-800">
                        {formatMoney(row.salePrice)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedBatchId(row.id)}
                          className="text-slate-600 hover:text-slate-900"
                        >
                          <History className="h-4 w-4 mr-1" /> Ledger
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {meta && meta.total > 25 ? (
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

      {/* Movements Ledger Modal */}
      {selectedBatchId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Stock Ledger: Batch {movementsQuery.data?.data.batch.batchNo}
                </h2>
                <p className="text-xs text-slate-500">
                  {movementsQuery.data?.data.batch.medicine.brandName} • Current Quantity:{" "}
                  <span className="font-semibold text-slate-900">
                    {movementsQuery.data?.data.batch.quantity} pcs
                  </span>
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedBatchId(null)}>
                Close
              </Button>
            </div>

            <div className="mt-4 max-h-[60vh] overflow-y-auto">
              {movementsQuery.isLoading ? (
                <div className="py-8 text-center text-slate-500">Loading ledger movements...</div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                    <tr>
                      <th className="py-2 px-3">Date & Time</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3 text-right">Quantity Delta</th>
                      <th className="py-2 px-3">Reason / Ref</th>
                      <th className="py-2 px-3">User</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {movementsQuery.data?.data.movements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-slate-600">{formatDateTime(m.createdAt)}</td>
                        <td className="py-2 px-3">
                          <Badge variant="outline">{m.type}</Badge>
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-bold ${
                            m.quantityChange > 0 ? "text-emerald-700" : "text-red-700"
                          }`}
                        >
                          {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {m.reason || (m.referenceType ? `${m.referenceType} ref` : "—")}
                        </td>
                        <td className="py-2 px-3 text-slate-500">{m.user?.name || "System"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

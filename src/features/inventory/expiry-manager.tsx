"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiClientError, type PaginatedResponse } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Trash2 } from "lucide-react";

interface BatchItem {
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
  };
}

export function ExpiryManager() {
  const queryClient = useQueryClient();
  const [expiryTab, setExpiryTab] = React.useState<"expired" | "30" | "60" | "90">("expired");
  const [selectedBatchIds, setSelectedBatchIds] = React.useState<string[]>([]);
  const [showWriteOffModal, setShowWriteOffModal] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [feedback, setFeedback] = React.useState<{ type: "error" | "success"; text: string } | null>(null);

  const summaryQuery = useQuery({
    queryKey: ["alerts-summary"],
    queryFn: () =>
      apiFetch<{
        data: {
          expired: number;
          expiring30: number;
          expiring60: number;
          expiring90: number;
          lowStock: number;
          outOfStock: number;
        };
      }>("/api/v1/inventory/alerts/summary"),
  });

  const batchesQuery = useQuery({
    queryKey: ["expiry-batches", expiryTab],
    queryFn: () =>
      apiFetch<PaginatedResponse<BatchItem>>(
        `/api/v1/batches?expiry=${expiryTab}&inStock=true&pageSize=100`,
      ),
  });

  const writeOffMutation = useMutation({
    mutationFn: (payload: { batchIds: string[]; reason: string }) =>
      apiFetch("/api/v1/inventory/writeoff-expired", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expiry-batches"] });
      queryClient.invalidateQueries({ queryKey: ["alerts-summary"] });
      queryClient.invalidateQueries({ queryKey: ["batches"] });
      setSelectedBatchIds([]);
      setShowWriteOffModal(false);
      setReason("");
      setFeedback({ type: "success", text: "Selected expired stock written off successfully." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to write off expired stock.",
      });
    },
  });

  const summary = summaryQuery.data?.data;
  const rows = batchesQuery.data?.data ?? [];

  function toggleSelectAll() {
    if (selectedBatchIds.length === rows.length) {
      setSelectedBatchIds([]);
    } else {
      setSelectedBatchIds(rows.map((r) => r.id));
    }
  }

  function toggleSelect(id: string) {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expiry Management Center</h1>
          <p className="text-sm text-slate-600">
            Monitor approaching expiry dates and dispose of expired batches safely with audit logging.
          </p>
        </div>
        {expiryTab === "expired" && rows.length > 0 ? (
          <Button
            variant="destructive"
            disabled={selectedBatchIds.length === 0}
            onClick={() => {
              setReason("Expired stock disposed under supervision.");
              setShowWriteOffModal(true);
            }}
          >
            <Trash2 className="h-4 w-4 mr-1.5" /> Write Off Selected ({selectedBatchIds.length})
          </Button>
        ) : null}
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

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setExpiryTab("expired")}
          className={`p-4 rounded-xl border text-left transition-all ${
            expiryTab === "expired"
              ? "border-red-600 bg-red-50 ring-2 ring-red-600/20"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <span className="text-xs font-semibold text-red-700 uppercase tracking-wider">
            Expired (Unsellable)
          </span>
          <p className="text-2xl font-bold text-red-900 mt-1">{summary?.expired ?? 0}</p>
        </button>

        <button
          type="button"
          onClick={() => setExpiryTab("30")}
          className={`p-4 rounded-xl border text-left transition-all ${
            expiryTab === "30"
              ? "border-amber-600 bg-amber-50 ring-2 ring-amber-600/20"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <span className="text-xs font-semibold text-amber-700 uppercase tracking-wider">
            Expiring in 30 Days
          </span>
          <p className="text-2xl font-bold text-amber-900 mt-1">{summary?.expiring30 ?? 0}</p>
        </button>

        <button
          type="button"
          onClick={() => setExpiryTab("60")}
          className={`p-4 rounded-xl border text-left transition-all ${
            expiryTab === "60"
              ? "border-yellow-600 bg-yellow-50 ring-2 yellow-600/20"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <span className="text-xs font-semibold text-yellow-700 uppercase tracking-wider">
            Expiring in 60 Days
          </span>
          <p className="text-2xl font-bold text-yellow-900 mt-1">{summary?.expiring60 ?? 0}</p>
        </button>

        <button
          type="button"
          onClick={() => setExpiryTab("90")}
          className={`p-4 rounded-xl border text-left transition-all ${
            expiryTab === "90"
              ? "border-blue-600 bg-blue-50 ring-2 ring-blue-600/20"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider">
            Expiring in 90 Days
          </span>
          <p className="text-2xl font-bold text-blue-900 mt-1">{summary?.expiring90 ?? 0}</p>
        </button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            {expiryTab === "expired"
              ? "Expired Batches (Blocked from POS checkout)"
              : `Batches Expiring within ${expiryTab} days`}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  {expiryTab === "expired" ? (
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={rows.length > 0 && selectedBatchIds.length === rows.length}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300"
                      />
                    </th>
                  ) : null}
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Batch #</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4 text-right">In Stock</th>
                  <th className="py-3 px-4 text-right">Purchase Cost</th>
                  <th className="py-3 px-4 text-right">Potential Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={expiryTab === "expired" ? 7 : 6}
                      className="py-8 text-center text-slate-500"
                    >
                      {batchesQuery.isLoading ? "Loading..." : "No batches in this range."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      {expiryTab === "expired" ? (
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={selectedBatchIds.includes(row.id)}
                            onChange={() => toggleSelect(row.id)}
                            className="rounded border-slate-300"
                          />
                        </td>
                      ) : null}
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{row.medicine.brandName}</p>
                        <p className="text-xs text-slate-500">
                          {row.medicine.genericName} • {row.medicine.strength || ""}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{row.batchNo}</td>
                      <td className="py-3 px-4 font-semibold text-red-700">
                        {formatDate(row.expiryDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {row.quantity} pcs
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600">
                        {formatMoney(row.purchasePrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-red-700">
                        {formatMoney(Number(row.purchasePrice) * row.quantity)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Write-off confirmation modal */}
      {showWriteOffModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Confirm Expired Stock Write-off</h2>
            <p className="mt-1 text-xs text-slate-500">
              This action will permanently deduct stock to zero and write an immutable write-off entry
              in the inventory ledger.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                writeOffMutation.mutate({ batchIds: selectedBatchIds, reason });
              }}
              className="mt-4 space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="wo-reason">Mandatory Audit Reason (min 5 characters) *</Label>
                <Input
                  id="wo-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  minLength={5}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowWriteOffModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={writeOffMutation.isPending}>
                  {writeOffMutation.isPending ? "Writing off..." : "Confirm Write-Off"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

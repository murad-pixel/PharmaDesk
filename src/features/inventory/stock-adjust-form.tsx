"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch, ApiClientError, type PaginatedResponse } from "@/lib/api-client";
import { formatDate } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface BatchOption {
  id: string;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  medicine: {
    id: string;
    brandName: string;
    genericName: string;
    strength: string | null;
  };
}

export function StockAdjustForm() {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [selectedBatchId, setSelectedBatchId] = React.useState("");
  const [delta, setDelta] = React.useState<number>(0);
  const [reason, setReason] = React.useState("");
  const [feedback, setFeedback] = React.useState<{ type: "error" | "success"; text: string } | null>(null);

  const batchesQuery = useQuery({
    queryKey: ["batches-adjust-search", search],
    queryFn: () => {
      const params = new URLSearchParams({ pageSize: "20" });
      if (search.trim()) params.set("q", search.trim());
      return apiFetch<PaginatedResponse<BatchOption>>(`/api/v1/batches?${params.toString()}`);
    },
  });

  const batches = batchesQuery.data?.data ?? [];
  const selectedBatch = batches.find((b) => b.id === selectedBatchId);

  const adjustMutation = useMutation({
    mutationFn: (payload: { batchId: string; quantityChange: number; reason: string }) =>
      apiFetch("/api/v1/inventory/adjustments", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setFeedback({ type: "success", text: "Batch stock adjusted successfully." });
      setReason("");
      setDelta(0);
      setTimeout(() => router.push("/inventory"), 1000);
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to adjust stock.",
      });
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBatchId) {
      setFeedback({ type: "error", text: "Please select a batch." });
      return;
    }
    if (delta === 0) {
      setFeedback({ type: "error", text: "Quantity change cannot be zero." });
      return;
    }
    if (selectedBatch && selectedBatch.quantity + delta < 0) {
      setFeedback({
        type: "error",
        text: `Stock cannot become negative. Maximum deduction is -${selectedBatch.quantity}`,
      });
      return;
    }
    adjustMutation.mutate({
      batchId: selectedBatchId,
      quantityChange: delta,
      reason,
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Stock Adjustment</h1>
        <p className="text-sm text-slate-600">
          Correct physical count discrepancies or write off damaged units. An immutable movement record is logged.
        </p>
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
        <CardHeader>
          <CardTitle className="text-base">Batch Selection & Quantity Delta</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="b-search">Search Medicine / Batch</Label>
              <Input
                id="b-search"
                placeholder="Type brand name or batch number..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-select">Select Target Batch *</Label>
              <select
                id="batch-select"
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                required
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">Select batch...</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.medicine.brandName} ({b.medicine.strength || ""}) — Batch {b.batchNo} (Qty: {b.quantity}, Exp: {formatDate(b.expiryDate)})
                  </option>
                ))}
              </select>
            </div>

            {selectedBatch ? (
              <div className="rounded-lg bg-slate-50 p-4 text-sm space-y-1 border border-slate-200">
                <p className="text-slate-600">
                  Current Stock: <span className="font-bold text-slate-900">{selectedBatch.quantity} pcs</span>
                </p>
                <p className="text-slate-600">
                  Expiry Date: <span className="font-medium text-slate-900">{formatDate(selectedBatch.expiryDate)}</span>
                </p>
                <p className="text-slate-600">
                  Projected New Stock:{" "}
                  <span
                    className={`font-bold ${
                      selectedBatch.quantity + delta < 0 ? "text-red-600" : "text-teal-700"
                    }`}
                  >
                    {selectedBatch.quantity + delta} pcs
                  </span>
                </p>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="qty-delta">
                Quantity Change (+ for increase, - for decrease) *
              </Label>
              <Input
                id="qty-delta"
                type="number"
                value={delta}
                onChange={(e) => setDelta(parseInt(e.target.value) || 0)}
                required
              />
              <p className="text-xs text-slate-500">
                Example: -5 for damage or broken bottles; +10 for received uncounted units.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-reason">Mandatory Reason (min 5 characters) *</Label>
              <Input
                id="adj-reason"
                placeholder="e.g. Broken packaging during shelf restocking"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                minLength={5}
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
              <Button type="submit" disabled={adjustMutation.isPending || delta === 0}>
                {adjustMutation.isPending ? "Applying..." : "Apply Adjustment"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

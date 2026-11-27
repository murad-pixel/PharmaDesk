"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft } from "lucide-react";

interface PurchaseDetailData {
  id: string;
  supplierInvoiceNo: string | null;
  purchaseDate: string;
  totalAmount: string;
  paidAmount: string;
  createdAt: string;
  supplier: { id: string; name: string; phone: string | null; address: string | null };
  createdByUser: { id: string; name: string; email: string } | null;
  items: Array<{
    id: string;
    quantity: number;
    unitCost: string;
    batch: {
      id: string;
      batchNo: string;
      expiryDate: string;
      salePrice: string;
      quantity: number;
      medicine: {
        id: string;
        brandName: string;
        genericName: string;
        strength: string | null;
        dosageForm: string;
      };
    };
  }>;
}

export function PurchaseDetail({ purchaseId }: { purchaseId: string }) {
  const queryClient = useQueryClient();
  const [showPayModal, setShowPayModal] = React.useState(false);
  const [newPaidAmount, setNewPaidAmount] = React.useState("");
  const [feedback, setFeedback] = React.useState<{ type: "error" | "success"; text: string } | null>(null);

  const purchaseQuery = useQuery({
    queryKey: ["purchase", purchaseId],
    queryFn: () => apiFetch<{ data: PurchaseDetailData }>(`/api/v1/purchases/${purchaseId}`),
  });

  const updatePaymentMutation = useMutation({
    mutationFn: (paidAmount: string) =>
      apiFetch(`/api/v1/purchases/${purchaseId}/payment`, {
        method: "PATCH",
        body: JSON.stringify({ paidAmount }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["purchase", purchaseId] });
      setShowPayModal(false);
      setFeedback({ type: "success", text: "Paid amount updated successfully." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to update payment.",
      });
    },
  });

  const purchase = purchaseQuery.data?.data;

  if (purchaseQuery.isLoading) {
    return <div className="py-12 text-center text-slate-500">Loading purchase record...</div>;
  }

  if (!purchase) {
    return (
      <div className="py-12 text-center text-slate-500">
        Purchase not found.{" "}
        <Link href="/purchases" className="text-teal-700 underline">
          Back to purchases
        </Link>
      </div>
    );
  }

  const isFullyPaid = Number(purchase.paidAmount) >= Number(purchase.totalAmount);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/purchases" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Purchase: {purchase.supplierInvoiceNo || purchase.id.slice(0, 8)}
            </h1>
            <p className="text-sm text-slate-600">
              Received on {formatDate(purchase.purchaseDate)}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => {
          setNewPaidAmount(purchase.paidAmount);
          setShowPayModal(true);
        }}>
          Update Payment
        </Button>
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

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-600">Supplier Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="font-semibold text-slate-900">{purchase.supplier.name}</p>
            <p className="text-slate-600">{purchase.supplier.phone || "No phone recorded"}</p>
            <p className="text-slate-500 text-xs">{purchase.supplier.address || "No address"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-600">Financial Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Total Bill:</span>
              <span className="font-semibold text-slate-900">{formatMoney(purchase.totalAmount)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600">Paid Amount:</span>
              <Badge variant={isFullyPaid ? "ok" : "warning"}>
                {formatMoney(purchase.paidAmount)}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Due Amount:</span>
              <span className="font-medium text-red-700">
                {formatMoney(Math.max(0, Number(purchase.totalAmount) - Number(purchase.paidAmount)))}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-600">Audit & Reception</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="text-slate-600">
              Received By: <span className="font-medium text-slate-900">{purchase.createdByUser?.name || "Staff"}</span>
            </p>
            <p className="text-slate-500 text-xs">
              System Log: {formatDate(purchase.createdAt)}
            </p>
            <p className="text-slate-500 text-xs">
              Items: {purchase.items.length} batches received
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Received Batches</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Batch #</th>
                  <th className="py-3 px-4">Expiry Date</th>
                  <th className="py-3 px-4 text-right">Qty Received</th>
                  <th className="py-3 px-4 text-right">Unit Cost</th>
                  <th className="py-3 px-4 text-right">Sale Price</th>
                  <th className="py-3 px-4 text-right">Line Total</th>
                  <th className="py-3 px-4 text-right">Current Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchase.items.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{it.batch.medicine.brandName}</p>
                      <p className="text-xs text-slate-500">
                        {it.batch.medicine.genericName} • {it.batch.medicine.strength || ""}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">{it.batch.batchNo}</td>
                    <td className="py-3 px-4 text-slate-600">{formatDate(it.batch.expiryDate)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">{it.quantity}</td>
                    <td className="py-3 px-4 text-right text-slate-700">{formatMoney(it.unitCost)}</td>
                    <td className="py-3 px-4 text-right text-slate-700">{formatMoney(it.batch.salePrice)}</td>
                    <td className="py-3 px-4 text-right font-medium text-slate-900">
                      {formatMoney(Number(it.unitCost) * it.quantity)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Badge variant="outline">{it.batch.quantity} pcs</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pay Modal */}
      {showPayModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Update Paid Amount</h2>
            <p className="mt-1 text-xs text-slate-500">
              Total bill is {formatMoney(purchase.totalAmount)}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updatePaymentMutation.mutate(newPaidAmount);
              }}
              className="mt-4 space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="m-paid">Paid Amount (৳)</Label>
                <Input
                  id="m-paid"
                  type="number"
                  step="0.01"
                  min="0"
                  max={purchase.totalAmount}
                  value={newPaidAmount}
                  onChange={(e) => setNewPaidAmount(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowPayModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={updatePaymentMutation.isPending}>
                  {updatePaymentMutation.isPending ? "Updating..." : "Save Payment"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

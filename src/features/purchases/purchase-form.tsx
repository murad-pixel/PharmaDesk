"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch, ApiClientError, type PaginatedResponse } from "@/lib/api-client";
import { formatMoney } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2 } from "lucide-react";

interface SupplierItem {
  id: string;
  name: string;
}

interface MedicineItem {
  id: string;
  brandName: string;
  genericName: string;
  strength: string | null;
  dosageForm: string;
}

interface PurchaseLineItem {
  medicineId: string;
  batchNo: string;
  expiryDate: string;
  quantity: number;
  unitCost: string;
  salePrice: string;
}

export function PurchaseForm() {
  const router = useRouter();
  const [supplierId, setSupplierId] = React.useState("");
  const [supplierInvoiceNo, setSupplierInvoiceNo] = React.useState("");
  const [purchaseDate, setPurchaseDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  );
  const [paidAmount, setPaidAmount] = React.useState("0.00");
  const [items, setItems] = React.useState<PurchaseLineItem[]>([
    {
      medicineId: "",
      batchNo: "",
      expiryDate: "",
      quantity: 100,
      unitCost: "1.00",
      salePrice: "1.50",
    },
  ]);
  const [error, setError] = React.useState<string | null>(null);

  const suppliersQuery = useQuery({
    queryKey: ["suppliers-active"],
    queryFn: () =>
      apiFetch<PaginatedResponse<SupplierItem>>("/api/v1/suppliers?pageSize=100&active=true"),
  });

  const medicinesQuery = useQuery({
    queryKey: ["medicines-all"],
    queryFn: () =>
      apiFetch<PaginatedResponse<MedicineItem>>("/api/v1/medicines?pageSize=100&active=true"),
  });

  const suppliers = suppliersQuery.data?.data ?? [];
  const medicines = medicinesQuery.data?.data ?? [];

  const totalAmount = React.useMemo(() => {
    return items.reduce((sum, item) => {
      const line = Number(item.unitCost || 0) * Number(item.quantity || 0);
      return sum + line;
    }, 0);
  }, [items]);

  const submitMutation = useMutation({
    mutationFn: (payload: {
      supplierId: string;
      supplierInvoiceNo?: string;
      purchaseDate: string;
      paidAmount: string;
      items: PurchaseLineItem[];
    }) =>
      apiFetch<{ data: { id: string } }>("/api/v1/purchases", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      router.push(`/purchases/${res.data.id}`);
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Failed to record purchase.");
    },
  });

  function addItem() {
    setItems((prev) => [
      ...prev,
      {
        medicineId: "",
        batchNo: "",
        expiryDate: "",
        quantity: 50,
        unitCost: "1.00",
        salePrice: "1.50",
      },
    ]);
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function updateItem(index: number, patch: Partial<PurchaseLineItem>) {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!supplierId) {
      setError("Please select a supplier.");
      return;
    }

    if (items.some((it) => !it.medicineId || !it.batchNo || !it.expiryDate)) {
      setError("Please fill out medicine, batch number, and expiry date for all items.");
      return;
    }

    submitMutation.mutate({
      supplierId,
      supplierInvoiceNo: supplierInvoiceNo || undefined,
      purchaseDate,
      paidAmount,
      items,
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Receive Stock from Supplier</h1>
        <p className="text-sm text-slate-600">
          Create batches and record incoming stock in the immutable inventory ledger.
        </p>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Purchase Information</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="supplier-select">Supplier *</Label>
              <select
                id="supplier-select"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                required
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">Select supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inv-no">Supplier Invoice / Challan #</Label>
              <Input
                id="inv-no"
                placeholder="e.g. INV-99231"
                value={supplierInvoiceNo}
                onChange={(e) => setSupplierInvoiceNo(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pur-date">Purchase Date *</Label>
              <Input
                id="pur-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="paid-amt">Paid Amount (৳)</Label>
              <Input
                id="paid-amt"
                type="number"
                step="0.01"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Batch Line Items</CardTitle>
            <Button type="button" variant="outline" size="sm" onClick={addItem}>
              <Plus className="h-4 w-4 mr-1" /> Add Batch Line
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 min-w-[220px]">Medicine *</th>
                    <th className="py-2.5 px-3 min-w-[130px]">Batch No *</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Expiry Date *</th>
                    <th className="py-2.5 px-3 w-28">Quantity *</th>
                    <th className="py-2.5 px-3 w-32">Unit Cost (৳) *</th>
                    <th className="py-2.5 px-3 w-32">Sale Price (৳) *</th>
                    <th className="py-2.5 px-3 text-right">Line Total</th>
                    <th className="py-2.5 px-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <tr key={idx} className="align-middle">
                      <td className="py-2 px-3">
                        <select
                          value={item.medicineId}
                          onChange={(e) => updateItem(idx, { medicineId: e.target.value })}
                          required
                          className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                        >
                          <option value="">Select medicine...</option>
                          {medicines.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.brandName} ({m.strength || ""}) - {m.dosageForm}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          placeholder="e.g. B2401"
                          value={item.batchNo}
                          onChange={(e) => updateItem(idx, { batchNo: e.target.value })}
                          required
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          type="date"
                          value={item.expiryDate}
                          onChange={(e) => updateItem(idx, { expiryDate: e.target.value })}
                          required
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => updateItem(idx, { quantity: parseInt(e.target.value) || 0 })}
                          required
                          className="h-8 text-xs text-right"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.unitCost}
                          onChange={(e) => updateItem(idx, { unitCost: e.target.value })}
                          required
                          className="h-8 text-xs text-right"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.salePrice}
                          onChange={(e) => updateItem(idx, { salePrice: e.target.value })}
                          required
                          className="h-8 text-xs text-right"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-medium text-slate-800 text-xs">
                        {formatMoney((Number(item.unitCost) || 0) * (item.quantity || 0))}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {items.length > 1 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeItem(idx)}
                            className="text-red-600 hover:text-red-700 h-8 w-8 p-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between border-t border-slate-200 pt-4 gap-4">
              <div className="text-sm text-slate-600">
                Total items: <span className="font-semibold text-slate-900">{items.length}</span>
              </div>
              <div className="text-right">
                <span className="text-sm text-slate-600 mr-3">Grand Total:</span>
                <span className="text-xl font-bold text-teal-800">{formatMoney(totalAmount)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitMutation.isPending}>
            {submitMutation.isPending ? "Receiving Stock..." : "Confirm & Receive Stock"}
          </Button>
        </div>
      </form>
    </div>
  );
}

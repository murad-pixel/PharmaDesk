"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { PaymentMethod, UserRole } from "@prisma/client";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BarcodeScannerDialog } from "./barcode-scanner-dialog";
import { Camera, CheckCircle2, Minus, Plus, Printer, RefreshCw, ShoppingCart, Trash2 } from "lucide-react";

interface MedicineSearchResult {
  id: string;
  brandName: string;
  genericName: string;
  strength: string | null;
  dosageForm: string;
  barcode: string | null;
  sellableStock: number;
  nextExpiry: string | null;
  unitPrice: string | null;
}

interface CartItem {
  medicineId: string;
  brandName: string;
  genericName: string;
  strength: string | null;
  dosageForm: string;
  availableStock: number;
  unitPrice: number;
  quantity: number;
}

interface CompletedSaleData {
  id: string;
  invoiceNo: string;
  subtotal: string;
  discountAmount: string;
  vatAmount: string;
  total: string;
  amountReceived: string | null;
  change: string;
  paymentMethod: PaymentMethod;
  soldAt: string;
  items: Array<{
    medicineId: string;
    batchNo: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }>;
}

export function PosTerminal({ userRole }: { userRole: UserRole }) {
  const [search, setSearch] = React.useState("");
  const [scannerOpen, setScannerOpen] = React.useState(false);
  const [cart, setCart] = React.useState<CartItem[]>([]);
  const [discountType, setDiscountType] = React.useState<"PERCENT" | "FIXED">("PERCENT");
  const [discountValue, setDiscountValue] = React.useState<string>("0");
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("CASH");
  const [amountReceived, setAmountReceived] = React.useState<string>("");
  const [completedSale, setCompletedSale] = React.useState<CompletedSaleData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // Search query
  const searchQuery = useQuery({
    queryKey: ["pos-search", search],
    queryFn: () => {
      const trimmed = search.trim();
      if (!trimmed) return { data: [] as MedicineSearchResult[] };
      const param = trimmed.match(/^\d+$/) ? `barcode=${trimmed}` : `q=${encodeURIComponent(trimmed)}`;
      return apiFetch<{ data: MedicineSearchResult[] }>(`/api/v1/medicines/search?${param}`);
    },
    enabled: search.trim().length > 0,
  });

  const searchResults = searchQuery.data?.data ?? [];

  function addToCart(med: MedicineSearchResult) {
    if (med.sellableStock <= 0) {
      setError(`"${med.brandName}" is out of stock.`);
      return;
    }

    const price = Number(med.unitPrice || 0);

    setCart((prev) => {
      const existing = prev.find((item) => item.medicineId === med.id);
      if (existing) {
        if (existing.quantity >= med.sellableStock) {
          setError(`Cannot add more than available stock (${med.sellableStock} pcs).`);
          return prev;
        }
        return prev.map((item) =>
          item.medicineId === med.id ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      return [
        ...prev,
        {
          medicineId: med.id,
          brandName: med.brandName,
          genericName: med.genericName,
          strength: med.strength,
          dosageForm: med.dosageForm,
          availableStock: med.sellableStock,
          unitPrice: price,
          quantity: 1,
        },
      ];
    });

    setSearch("");
    setError(null);
  }

  function updateQuantity(medicineId: string, qty: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.medicineId === medicineId) {
            const newQty = Math.max(0, Math.min(item.availableStock, qty));
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter((item) => item.quantity > 0),
    );
  }

  function removeFromCart(medicineId: string) {
    setCart((prev) => prev.filter((item) => item.medicineId !== medicineId));
  }

  function clearCart() {
    setCart([]);
    setDiscountValue("0");
    setAmountReceived("");
    setError(null);
  }

  // Calculate totals
  const subtotal = React.useMemo(() => {
    return cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  }, [cart]);

  const discountAmount = React.useMemo(() => {
    const val = Number(discountValue) || 0;
    if (discountType === "PERCENT") {
      return (subtotal * Math.min(100, Math.max(0, val))) / 100;
    }
    return Math.min(subtotal, Math.max(0, val));
  }, [subtotal, discountType, discountValue]);

  const total = Math.max(0, subtotal - discountAmount);

  const change = React.useMemo(() => {
    if (paymentMethod !== "CASH" || !amountReceived) return 0;
    const rec = Number(amountReceived) || 0;
    return Math.max(0, rec - total);
  }, [paymentMethod, amountReceived, total]);

  const checkoutMutation = useMutation({
    mutationFn: (payload: any) =>
      apiFetch<{ data: CompletedSaleData }>("/api/v1/sales", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setCompletedSale(res.data);
      clearCart();
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Checkout failed. Please try again.");
    },
  });

  function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (cart.length === 0) {
      setError("Please add at least one medicine to the cart.");
      return;
    }

    if (paymentMethod === "CASH" && amountReceived && Number(amountReceived) < total) {
      setError("Amount received cannot be less than the total bill.");
      return;
    }

    checkoutMutation.mutate({
      items: cart.map((it) => ({
        medicineId: it.medicineId,
        quantity: it.quantity,
      })),
      discount:
        Number(discountValue) > 0
          ? {
              type: discountType,
              value: Number(discountValue).toFixed(2),
            }
          : undefined,
      paymentMethod,
      amountReceived: paymentMethod === "CASH" && amountReceived ? Number(amountReceived).toFixed(2) : undefined,
      clientRequestId: crypto.randomUUID(),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Point of Sale (POS)</h1>
          <p className="text-sm text-slate-600">
            Fast counter checkout with automatic FEFO (first-expire-first-out) batch allocation.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setScannerOpen(true)}>
          <Camera className="h-4 w-4 mr-1.5" /> Barcode Camera Scanner
        </Button>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Side: Product Search & Cart Table */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardContent className="pt-6">
              <div className="relative">
                <Input
                  ref={searchInputRef}
                  placeholder="Scan barcode or type medicine brand / generic name (e.g. Napa, Seclo)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-11 text-base pl-4"
                  autoFocus
                />
                {searchQuery.isFetching ? (
                  <div className="absolute right-3 top-3 text-xs text-slate-400">Searching...</div>
                ) : null}
              </div>

              {/* Search dropdown results */}
              {searchResults.length > 0 ? (
                <div className="mt-2 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                  {searchResults.map((med) => (
                    <button
                      key={med.id}
                      type="button"
                      onClick={() => addToCart(med)}
                      className="flex w-full items-center justify-between p-3 text-left hover:bg-teal-50/60 transition-colors"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{med.brandName}</p>
                        <p className="text-xs text-slate-500">
                          {med.genericName} • {med.strength || ""} ({med.dosageForm})
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-teal-800">{formatMoney(med.unitPrice || 0)}</p>
                        <p className="text-xs text-slate-500">{med.sellableStock} pcs in stock</p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : search.trim().length > 1 && !searchQuery.isFetching ? (
                <div className="mt-2 p-3 text-center text-xs text-slate-500 rounded-lg border border-dashed border-slate-200">
                  No medicines found matching &ldquo;{search}&rdquo;.
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Cart Table */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <ShoppingCart className="h-4 w-4" /> Cart Items ({cart.length})
              </CardTitle>
              {cart.length > 0 ? (
                <Button variant="ghost" size="sm" onClick={clearCart} className="text-red-600 hover:text-red-700">
                  Clear Cart
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {cart.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <ShoppingCart className="mx-auto h-8 w-8 mb-2 opacity-50" />
                  Your cart is empty. Scan barcode or search above to add medicines.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                      <tr>
                        <th className="py-2.5 px-3">Medicine</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-3 text-center">Qty</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                        <th className="py-2.5 px-3 text-right w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cart.map((item) => (
                        <tr key={item.medicineId} className="hover:bg-slate-50">
                          <td className="py-3 px-3">
                            <p className="font-medium text-slate-900">{item.brandName}</p>
                            <p className="text-xs text-slate-500">
                              {item.genericName} • {item.strength || ""}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-medium text-slate-700">
                            {formatMoney(item.unitPrice)}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center justify-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateQuantity(item.medicineId, item.quantity - 1)}
                              >
                                <Minus className="h-3 w-3" />
                              </Button>
                              <Input
                                type="number"
                                min="1"
                                max={item.availableStock}
                                value={item.quantity}
                                onChange={(e) =>
                                  updateQuantity(item.medicineId, parseInt(e.target.value) || 0)
                                }
                                className="h-7 w-14 text-center text-xs p-1"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => updateQuantity(item.medicineId, item.quantity + 1)}
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-900">
                            {formatMoney(item.unitPrice * item.quantity)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-red-600 hover:text-red-700"
                              onClick={() => removeFromCart(item.medicineId)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Side: Payment & Bill Summary */}
        <div className="lg:col-span-4">
          <Card className="sticky top-6">
            <CardHeader>
              <CardTitle className="text-base">Order & Payment</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCheckout} className="space-y-4">
                <div className="space-y-2 border-b border-slate-200 pb-3 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal:</span>
                    <span className="font-semibold text-slate-900">{formatMoney(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Discount:</span>
                    <span className="font-medium text-emerald-700">-{formatMoney(discountAmount)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-100">
                    <span>Net Total:</span>
                    <span className="text-teal-800 text-lg">{formatMoney(total)}</span>
                  </div>
                </div>

                {/* Discount Inputs */}
                <div className="space-y-2">
                  <Label className="text-xs">Discount</Label>
                  <div className="flex gap-2">
                    <select
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value as "PERCENT" | "FIXED")}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                    >
                      <option value="PERCENT">% Off</option>
                      <option value="FIXED">Fixed (৳)</option>
                    </select>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      className="h-8 text-xs text-right"
                    />
                  </div>
                  {userRole === "CASHIER" ? (
                    <p className="text-[11px] text-slate-400">Cashier max discount: 10%</p>
                  ) : null}
                </div>

                {/* Payment Method */}
                <div className="space-y-2">
                  <Label className="text-xs">Payment Method</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["CASH", "BKASH", "NAGAD", "CARD"] as PaymentMethod[]).map((method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-all ${
                          paymentMethod === method
                            ? "border-teal-700 bg-teal-50 text-teal-900 ring-2 ring-teal-700/20"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cash received & change */}
                {paymentMethod === "CASH" ? (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <Label htmlFor="amt-rec" className="text-xs">Cash Received (৳)</Label>
                    <Input
                      id="amt-rec"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={total > 0 ? total.toFixed(2) : "0.00"}
                      value={amountReceived}
                      onChange={(e) => setAmountReceived(e.target.value)}
                      className="h-9 text-right font-medium"
                    />
                    <div className="flex justify-between text-xs font-bold pt-1">
                      <span className="text-slate-600">Change Due:</span>
                      <span className="text-emerald-700 text-sm">{formatMoney(change)}</span>
                    </div>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full mt-4"
                  disabled={cart.length === 0 || checkoutMutation.isPending}
                >
                  {checkoutMutation.isPending ? "Processing..." : `Complete Sale (${formatMoney(total)})`}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Barcode Camera Scanner Modal */}
      <BarcodeScannerDialog
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => {
          setSearch(code);
        }}
      />

      {/* Post-Sale Completed Invoice Modal */}
      {completedSale ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="text-center space-y-2">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h2 className="text-xl font-bold text-slate-900">Sale Completed!</h2>
              <p className="text-xs text-slate-500">
                Invoice Number: <span className="font-mono font-bold text-slate-800">{completedSale.invoiceNo}</span>
              </p>
            </div>

            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-xs space-y-2 border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Bill:</span>
                <span className="font-bold text-slate-900">{formatMoney(completedSale.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Payment:</span>
                <span className="font-semibold text-slate-800">{completedSale.paymentMethod}</span>
              </div>
              {completedSale.amountReceived ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Cash Received:</span>
                    <span className="font-medium">{formatMoney(completedSale.amountReceived)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-700">
                    <span>Change:</span>
                    <span>{formatMoney(completedSale.change)}</span>
                  </div>
                </>
              ) : null}
            </div>

            <div className="mt-6 flex flex-col gap-2">
              <Link
                href={`/sales/${completedSale.id}`}
                target="_blank"
                className="flex items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900"
              >
                <Printer className="h-4 w-4" /> Print Invoice
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCompletedSale(null);
                  if (searchInputRef.current) {
                    searchInputRef.current.focus();
                  }
                }}
              >
                <RefreshCw className="h-4 w-4 mr-1.5" /> Start New Sale
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

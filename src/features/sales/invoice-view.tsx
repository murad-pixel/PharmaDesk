"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { formatDateTime, formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowLeft, Printer } from "lucide-react";

interface InvoiceData {
  id: string;
  invoiceNo: string;
  subtotal: string;
  discountAmount: string;
  vatAmount: string;
  total: string;
  amountReceived: string | null;
  change: string;
  paymentMethod: string;
  status: string;
  soldAt: string;
  voidReason?: string | null;
  soldByUser: { name: string; email: string };
  voidedByUser?: { name: string } | null;
  pharmacy: {
    name: string;
    address: string | null;
    phone: string | null;
    vatPercent: string;
  };
  items: Array<{
    id: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
    batchNo: string;
    expiryDate: string | null;
    medicine: {
      brandName: string;
      genericName: string;
      strength: string | null;
      dosageForm: string;
    };
  }>;
}

export function InvoiceView({ saleId }: { saleId: string }) {
  const saleQuery = useQuery({
    queryKey: ["sale-invoice", saleId],
    queryFn: () => apiFetch<{ data: InvoiceData }>(`/api/v1/sales/${saleId}`),
  });

  const sale = saleQuery.data?.data;

  if (saleQuery.isLoading) {
    return <div className="py-12 text-center text-slate-500">Loading invoice...</div>;
  }

  if (!sale) {
    return (
      <div className="py-12 text-center text-slate-500">
        Invoice not found.{" "}
        <Link href="/sales" className="text-teal-700 underline">
          Back to sales
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/sales" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back to Sales
        </Link>
        <Button onClick={() => window.print()} className="gap-2">
          <Printer className="h-4 w-4" /> Print Receipt
        </Button>
      </div>

      {/* Printable Receipt Layout */}
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:border-none print:shadow-none print:p-0">
        {/* Header */}
        <div className="text-center border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {sale.pharmacy.name}
          </h1>
          <p className="text-xs text-slate-500 mt-1">{sale.pharmacy.address || "Dhaka, Bangladesh"}</p>
          <p className="text-xs text-slate-500">{sale.pharmacy.phone || "Tel: +880-1700-000000"}</p>
          <div className="mt-3 inline-block">
            <span className="rounded bg-slate-100 px-3 py-1 font-mono text-sm font-bold text-slate-800">
              {sale.invoiceNo}
            </span>
          </div>
          {sale.status === "VOIDED" ? (
            <div className="mt-2 text-sm font-bold text-red-600">
              *** VOIDED INVOICE ***
              {sale.voidReason ? <p className="text-xs font-normal">Reason: {sale.voidReason}</p> : null}
            </div>
          ) : null}
        </div>

        {/* Invoice Meta */}
        <div className="grid grid-cols-2 gap-4 py-4 text-xs border-b border-slate-200 text-slate-600">
          <div>
            <p>Date: <span className="font-medium text-slate-900">{formatDateTime(sale.soldAt)}</span></p>
            <p>Cashier: <span className="font-medium text-slate-900">{sale.soldByUser.name}</span></p>
          </div>
          <div className="text-right">
            <p>Payment: <span className="font-medium text-slate-900">{sale.paymentMethod}</span></p>
            <p>Status: <span className="font-semibold text-slate-900">{sale.status}</span></p>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="py-4">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 font-semibold text-slate-700">
              <tr>
                <th className="py-2">Item</th>
                <th className="py-2">Batch</th>
                <th className="py-2 text-center">Qty</th>
                <th className="py-2 text-right">Price</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sale.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-2.5">
                    <p className="font-medium text-slate-900">{it.medicine.brandName}</p>
                    <p className="text-[10px] text-slate-500">
                      {it.medicine.genericName} • {it.medicine.strength || ""}
                    </p>
                  </td>
                  <td className="py-2.5 font-mono text-[11px] text-slate-600">{it.batchNo}</td>
                  <td className="py-2.5 text-center font-medium">{it.quantity}</td>
                  <td className="py-2.5 text-right">{formatMoney(it.unitPrice)}</td>
                  <td className="py-2.5 text-right font-medium">{formatMoney(it.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Summary calculation */}
        <div className="border-t border-slate-200 pt-4 space-y-1.5 text-xs text-slate-600">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>{formatMoney(sale.subtotal)}</span>
          </div>
          {Number(sale.discountAmount) > 0 ? (
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>Discount:</span>
              <span>-{formatMoney(sale.discountAmount)}</span>
            </div>
          ) : null}
          {Number(sale.vatAmount) > 0 ? (
            <div className="flex justify-between">
              <span>VAT:</span>
              <span>{formatMoney(sale.vatAmount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
            <span>Grand Total:</span>
            <span>{formatMoney(sale.total)}</span>
          </div>
          {sale.amountReceived ? (
            <>
              <div className="flex justify-between pt-1">
                <span>Cash Paid:</span>
                <span>{formatMoney(sale.amountReceived)}</span>
              </div>
              <div className="flex justify-between font-semibold text-emerald-700">
                <span>Change:</span>
                <span>{formatMoney(sale.change)}</span>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="mt-8 border-t border-slate-200 pt-4 text-center text-[11px] text-slate-400">
          Thank you for choosing {sale.pharmacy.name}.
          <br />
          Please consult your physician before taking any prescription medicine.
        </div>
      </div>
    </div>
  );
}

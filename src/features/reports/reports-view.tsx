"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BarChart3, Download, DollarSign, Package, TrendingUp, AlertOctagon } from "lucide-react";

type ReportTab = "sales" | "profit" | "valuation" | "top" | "wastage";

export function ReportsView() {
  const [tab, setTab] = React.useState<ReportTab>("sales");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");

  const buildQueryString = () => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return params.toString();
  };

  const queryString = buildQueryString();

  // Queries
  const salesQuery = useQuery({
    queryKey: ["report-sales", queryString],
    queryFn: () => apiFetch<{ data: any }>(`/api/v1/reports/sales-summary?${queryString}`),
    enabled: tab === "sales",
  });

  const profitQuery = useQuery({
    queryKey: ["report-profit", queryString],
    queryFn: () => apiFetch<{ data: any }>(`/api/v1/reports/profit?${queryString}`),
    enabled: tab === "profit",
  });

  const valuationQuery = useQuery({
    queryKey: ["report-valuation"],
    queryFn: () => apiFetch<{ data: any }>("/api/v1/reports/stock-valuation"),
    enabled: tab === "valuation",
  });

  const topQuery = useQuery({
    queryKey: ["report-top", queryString],
    queryFn: () => apiFetch<{ data: any }>(`/api/v1/reports/top-medicines?limit=25&${queryString}`),
    enabled: tab === "top",
  });

  const wastageQuery = useQuery({
    queryKey: ["report-wastage", queryString],
    queryFn: () => apiFetch<{ data: any }>(`/api/v1/reports/wastage?${queryString}`),
    enabled: tab === "wastage",
  });

  function downloadCsv(endpoint: string, filename: string) {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("format", "csv");
    window.location.href = `/api/v1/reports/${endpoint}?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports & Analytics</h1>
          <p className="text-sm text-slate-600">
            Generate financial summaries, profit margins, inventory valuation, and loss audits.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <Button
          variant={tab === "sales" ? "default" : "ghost"}
          size="sm"
          onClick={() => setTab("sales")}
        >
          <BarChart3 className="h-4 w-4 mr-1.5" /> Sales Summary
        </Button>
        <Button
          variant={tab === "profit" ? "default" : "ghost"}
          size="sm"
          onClick={() => setTab("profit")}
        >
          <DollarSign className="h-4 w-4 mr-1.5" /> Profit Estimate
        </Button>
        <Button
          variant={tab === "valuation" ? "default" : "ghost"}
          size="sm"
          onClick={() => setTab("valuation")}
        >
          <Package className="h-4 w-4 mr-1.5" /> Stock Valuation
        </Button>
        <Button
          variant={tab === "top" ? "default" : "ghost"}
          size="sm"
          onClick={() => setTab("top")}
        >
          <TrendingUp className="h-4 w-4 mr-1.5" /> Top Sellers
        </Button>
        <Button
          variant={tab === "wastage" ? "default" : "ghost"}
          size="sm"
          onClick={() => setTab("wastage")}
        >
          <AlertOctagon className="h-4 w-4 mr-1.5" /> Wastage & Loss
        </Button>
      </div>

      {/* Date Filter Bar & CSV Export Button */}
      {tab !== "valuation" ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-700">Filter Range:</span>
            <div className="flex items-center gap-1.5">
              <label className="text-xs text-slate-500">From:</label>
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-36 h-8 text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label className="text-xs text-slate-500">To:</label>
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-36 h-8 text-xs"
              />
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (tab === "sales") downloadCsv("sales-summary", "sales-summary.csv");
              if (tab === "profit") downloadCsv("profit", "profit-report.csv");
              if (tab === "top") downloadCsv("top-medicines", "top-medicines.csv");
              if (tab === "wastage") downloadCsv("wastage", "wastage-report.csv");
            }}
          >
            <Download className="h-4 w-4 mr-1.5" /> Export CSV
          </Button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadCsv("stock-valuation", "stock-valuation.csv")}
          >
            <Download className="h-4 w-4 mr-1.5" /> Export Valuation CSV
          </Button>
        </div>
      )}

      {/* Tab 1: Sales Summary */}
      {tab === "sales" ? (
        <div className="space-y-4">
          {salesQuery.data?.data?.summary ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Total Invoices</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold">{salesQuery.data.data.summary.totalInvoices}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Subtotal</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold">{formatMoney(salesQuery.data.data.summary.subtotal)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Discounts Given</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-emerald-700">
                    {formatMoney(salesQuery.data.data.summary.discount)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Net Revenue</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-teal-800">
                    {formatMoney(salesQuery.data.data.summary.total)}
                  </p>
                </CardContent>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardContent className="pt-4">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-center">Invoices</th>
                    <th className="py-2.5 px-4 text-right">Subtotal</th>
                    <th className="py-2.5 px-4 text-right">Discount</th>
                    <th className="py-2.5 px-4 text-right">VAT</th>
                    <th className="py-2.5 px-4 text-right">Net Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesQuery.data?.data?.items?.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        {salesQuery.isLoading ? "Loading report..." : "No sales in selected range."}
                      </td>
                    </tr>
                  ) : (
                    salesQuery.data?.data?.items?.map((row: any) => (
                      <tr key={row.date} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-medium text-slate-900">{formatDate(row.date)}</td>
                        <td className="py-2.5 px-4 text-center text-slate-700">{row.invoiceCount}</td>
                        <td className="py-2.5 px-4 text-right text-slate-600">{formatMoney(row.subtotal)}</td>
                        <td className="py-2.5 px-4 text-right text-emerald-700">{formatMoney(row.discount)}</td>
                        <td className="py-2.5 px-4 text-right text-slate-600">{formatMoney(row.vat)}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-teal-900">{formatMoney(row.total)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Tab 2: Profit Report */}
      {tab === "profit" ? (
        <div className="space-y-4">
          {profitQuery.data?.data?.summary ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Gross Sales Revenue</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold">{formatMoney(profitQuery.data.data.summary.totalRevenue)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Cost of Goods Sold (COGS)</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-slate-700">{formatMoney(profitQuery.data.data.summary.totalCost)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Gross Profit</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-teal-700">{formatMoney(profitQuery.data.data.summary.totalProfit)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Profit Margin</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-teal-800">{profitQuery.data.data.summary.marginPercent}%</p>
                </CardContent>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardContent className="pt-4">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Medicine</th>
                    <th className="py-2.5 px-4 text-center">Qty Sold</th>
                    <th className="py-2.5 px-4 text-right">Revenue</th>
                    <th className="py-2.5 px-4 text-right">Cost</th>
                    <th className="py-2.5 px-4 text-right">Profit</th>
                    <th className="py-2.5 px-4 text-right">Margin %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profitQuery.data?.data?.items?.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        {profitQuery.isLoading ? "Loading..." : "No profit data for selected range."}
                      </td>
                    </tr>
                  ) : (
                    profitQuery.data?.data?.items?.map((it: any) => (
                      <tr key={it.medicineName} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-medium text-slate-900">{it.medicineName}</td>
                        <td className="py-2.5 px-4 text-center font-semibold">{it.quantity}</td>
                        <td className="py-2.5 px-4 text-right">{formatMoney(it.revenue)}</td>
                        <td className="py-2.5 px-4 text-right text-slate-600">{formatMoney(it.cost)}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-teal-800">{formatMoney(it.profit)}</td>
                        <td className="py-2.5 px-4 text-right">
                          <Badge variant="ok">{it.marginPercent}%</Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Tab 3: Stock Valuation */}
      {tab === "valuation" ? (
        <div className="space-y-4">
          {valuationQuery.data?.data?.summary ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Active Batches</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold">{valuationQuery.data.data.summary.totalBatches}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Total Stock (pieces)</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold">{valuationQuery.data.data.summary.totalPieces} pcs</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Valuation at Cost</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-slate-800">
                    {formatMoney(valuationQuery.data.data.summary.totalCostValuation)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Valuation at Retail</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-teal-800">
                    {formatMoney(valuationQuery.data.data.summary.totalSaleValuation)}
                  </p>
                </CardContent>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardContent className="pt-4">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Medicine</th>
                    <th className="py-2.5 px-4 font-mono text-xs">Batch</th>
                    <th className="py-2.5 px-4">Expiry</th>
                    <th className="py-2.5 px-4 text-right">In Stock</th>
                    <th className="py-2.5 px-4 text-right">Cost Price</th>
                    <th className="py-2.5 px-4 text-right">Sale Price</th>
                    <th className="py-2.5 px-4 text-right">Cost Valuation</th>
                    <th className="py-2.5 px-4 text-right">Retail Valuation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {valuationQuery.data?.data?.items?.map((b: any) => (
                    <tr key={b.batchId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{b.medicineName}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{b.batchNo}</td>
                      <td className="py-2.5 px-4 text-slate-600">{formatDate(b.expiryDate)}</td>
                      <td className="py-2.5 px-4 text-right font-bold">{b.quantity}</td>
                      <td className="py-2.5 px-4 text-right text-slate-600">{formatMoney(b.purchasePrice)}</td>
                      <td className="py-2.5 px-4 text-right text-slate-600">{formatMoney(b.salePrice)}</td>
                      <td className="py-2.5 px-4 text-right font-medium">{formatMoney(b.costValuation)}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-teal-900">{formatMoney(b.saleValuation)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Tab 4: Top Sellers */}
      {tab === "top" ? (
        <Card>
          <CardContent className="pt-4">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="py-2.5 px-4">Rank</th>
                  <th className="py-2.5 px-4">Medicine Brand</th>
                  <th className="py-2.5 px-4">Generic Name</th>
                  <th className="py-2.5 px-4">Dosage Form</th>
                  <th className="py-2.5 px-4 text-center">Units Sold</th>
                  <th className="py-2.5 px-4 text-right">Total Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topQuery.data?.data?.items?.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No sales recorded in selected range.
                    </td>
                  </tr>
                ) : (
                  topQuery.data?.data?.items?.map((it: any, idx: number) => (
                    <tr key={it.medicineId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-bold text-slate-400">#{idx + 1}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{it.brandName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{it.genericName}</td>
                      <td className="py-2.5 px-4">
                        <Badge variant="outline">{it.dosageForm}</Badge>
                      </td>
                      <td className="py-2.5 px-4 text-center font-bold text-slate-800">{it.quantitySold}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-teal-800">{formatMoney(it.revenue)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}

      {/* Tab 5: Wastage Report */}
      {tab === "wastage" ? (
        <div className="space-y-4">
          {wastageQuery.data?.data?.summary ? (
            <div className="grid grid-cols-2 gap-4 max-w-md">
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Total Lost Units</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-red-700">
                    {wastageQuery.data.data.summary.totalLossQuantity} pcs
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs text-slate-500">Estimated Cost Loss</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xl font-bold text-red-800">
                    {formatMoney(wastageQuery.data.data.summary.totalLossValue)}
                  </p>
                </CardContent>
              </Card>
            </div>
          ) : null}

          <Card>
            <CardContent className="pt-4">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Medicine</th>
                    <th className="py-2.5 px-4">Batch #</th>
                    <th className="py-2.5 px-4 text-right">Lost Qty</th>
                    <th className="py-2.5 px-4 text-right">Unit Cost</th>
                    <th className="py-2.5 px-4 text-right">Loss Amount</th>
                    <th className="py-2.5 px-4">Reason</th>
                    <th className="py-2.5 px-4">Logged By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wastageQuery.data?.data?.items?.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        No wastage or write-offs logged in selected range.
                      </td>
                    </tr>
                  ) : (
                    wastageQuery.data?.data?.items?.map((w: any) => (
                      <tr key={w.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 text-slate-600">{formatDate(w.date)}</td>
                        <td className="py-2.5 px-4">
                          <Badge variant="danger">{w.type}</Badge>
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{w.medicineName}</td>
                        <td className="py-2.5 px-4 font-mono text-xs">{w.batchNo}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-red-700">{w.quantityLost}</td>
                        <td className="py-2.5 px-4 text-right text-slate-600">{formatMoney(w.unitCost)}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-red-800">{formatMoney(w.lossValue)}</td>
                        <td className="py-2.5 px-4 text-slate-600 text-xs max-w-xs truncate">{w.reason}</td>
                        <td className="py-2.5 px-4 text-slate-500 text-xs">{w.userName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

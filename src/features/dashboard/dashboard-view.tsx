"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { UserRole } from "@prisma/client";
import { apiFetch } from "@/lib/api-client";
import { formatDate, formatDateTime, formatMoney } from "@/lib/formatters";
import { uiStrings } from "@/lib/i18n/en";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  Calendar,
  DollarSign,
  PackageCheck,
  Receipt,
  ShoppingCart,
  TrendingUp,
  Truck,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface DashboardData {
  todaySales: string;
  todayInvoices: number;
  lowStock: number;
  expiredBatches: number;
  sevenDayTrend: Array<{ date: string; sales: number; count: number }>;
  recentSales: Array<{
    id: string;
    invoiceNo: string;
    total: string;
    soldBy: string;
    soldAt: string;
    paymentMethod: string;
  }>;
}

export function DashboardView({
  userName,
  userRole,
}: {
  userName: string;
  userRole: UserRole;
}) {
  const isCashier = userRole === "CASHIER";

  const dashboardQuery = useQuery({
    queryKey: ["dashboard-data"],
    queryFn: () => apiFetch<{ data: DashboardData }>("/api/v1/dashboard"),
  });

  const data = dashboardQuery.data?.data;

  return (
    <div className="space-y-6">
      {/* Welcome banner & primary action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {uiStrings.nav.dashboard}
          </h1>
          <p className="text-sm text-slate-600">
            Welcome back, {userName} •{" "}
            <span className="font-medium text-teal-800">{uiStrings.auth.roles[userRole]}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/pos" className={buttonVariants({ size: "lg" })}>
            <ShoppingCart className="h-5 w-5 mr-2" /> Open POS Terminal
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-teal-100 bg-teal-50/40">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-teal-800">
              Today&apos;s Revenue
            </CardTitle>
            <DollarSign className="h-4 w-4 text-teal-700" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-teal-950">
              {data ? formatMoney(data.todaySales) : "৳0.00"}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {isCashier ? "Your sales today" : "Pharmacy total today"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Today&apos;s Invoices
            </CardTitle>
            <Receipt className="h-4 w-4 text-slate-500" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">
              {data?.todayInvoices ?? 0}
            </p>
            <p className="text-xs text-slate-500 mt-1">Completed transactions</p>
          </CardContent>
        </Card>

        <Card className={data && data.lowStock > 0 ? "border-amber-200 bg-amber-50/30" : ""}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Low Stock Alerts
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-950">{data?.lowStock ?? 0}</p>
            <Link
              href="/inventory"
              className="text-xs font-medium text-amber-800 hover:underline mt-1 inline-block"
            >
              View medicines ≤ reorder level →
            </Link>
          </CardContent>
        </Card>

        <Card className={data && data.expiredBatches > 0 ? "border-red-200 bg-red-50/30" : ""}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-red-800">
              Expired Batches
            </CardTitle>
            <PackageCheck className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-red-950">{data?.expiredBatches ?? 0}</p>
            <Link
              href="/inventory/expiry"
              className="text-xs font-medium text-red-700 hover:underline mt-1 inline-block"
            >
              Open Expiry Center →
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Quick Access Tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link
          href="/pos"
          className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center hover:bg-slate-50 hover:border-teal-300 transition-all shadow-sm"
        >
          <ShoppingCart className="h-6 w-6 text-teal-700 mb-1" />
          <span className="text-xs font-bold text-slate-900">New POS Sale</span>
          <span className="text-[10px] text-slate-500">Scan & sell medicines</span>
        </Link>

        <Link
          href="/purchases/new"
          className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center hover:bg-slate-50 hover:border-teal-300 transition-all shadow-sm"
        >
          <Truck className="h-6 w-6 text-blue-700 mb-1" />
          <span className="text-xs font-bold text-slate-900">Receive Stock</span>
          <span className="text-[10px] text-slate-500">Record supplier invoice</span>
        </Link>

        <Link
          href="/inventory"
          className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center hover:bg-slate-50 hover:border-teal-300 transition-all shadow-sm"
        >
          <Boxes className="h-6 w-6 text-indigo-700 mb-1" />
          <span className="text-xs font-bold text-slate-900">Batches & Stock</span>
          <span className="text-[10px] text-slate-500">Inspect ledger & expiry</span>
        </Link>

        <Link
          href="/reports"
          className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center hover:bg-slate-50 hover:border-teal-300 transition-all shadow-sm"
        >
          <BarChart3 className="h-6 w-6 text-purple-700 mb-1" />
          <span className="text-xs font-bold text-slate-900">Analytics & Reports</span>
          <span className="text-[10px] text-slate-500">Profit, valuation & CSV</span>
        </Link>
      </div>

      {/* 7-day revenue chart and recent sales for Manager/Admin */}
      {!isCashier ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Revenue Chart */}
          <div className="lg:col-span-7">
            <Card className="h-full">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-teal-700" />
                  7-Day Revenue Trend
                </CardTitle>
                <Link
                  href="/reports"
                  className="text-xs font-medium text-teal-800 hover:underline flex items-center"
                >
                  Full report <ArrowRight className="h-3 w-3 ml-0.5" />
                </Link>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full pt-4">
                  {data && data.sevenDayTrend && data.sevenDayTrend.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.sevenDayTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(val) => val.slice(5)}
                          tick={{ fontSize: 11, fill: "#64748B" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#64748B" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(value) => [formatMoney(Number(value) || 0), "Revenue"]}
                          labelFormatter={(label) => formatDate(String(label))}
                          contentStyle={{ borderRadius: 8, fontSize: 12, border: "1px solid #E2E8F0" }}
                        />
                        <Bar dataKey="sales" fill="#0f766e" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      No sales data available for trend chart.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Sales List */}
          <div className="lg:col-span-5">
            <Card className="h-full">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-teal-700" />
                  Recent Sales
                </CardTitle>
                <Link
                  href="/sales"
                  className="text-xs font-medium text-teal-800 hover:underline flex items-center"
                >
                  View all <ArrowRight className="h-3 w-3 ml-0.5" />
                </Link>
              </CardHeader>
              <CardContent>
                {data && data.recentSales && data.recentSales.length > 0 ? (
                  <div className="divide-y divide-slate-100 text-xs">
                    {data.recentSales.map((sale) => (
                      <div key={sale.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <Link
                            href={`/sales/${sale.id}`}
                            className="font-mono font-medium text-teal-900 hover:underline"
                          >
                            {sale.invoiceNo}
                          </Link>
                          <p className="text-slate-500 text-[11px]">
                            {sale.soldBy} • {formatDateTime(sale.soldAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-slate-900">{formatMoney(sale.total)}</p>
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            {sale.paymentMethod}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No recent transactions.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}

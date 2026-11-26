"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { DosageForm, UserRole } from "@prisma/client";
import { apiFetch, type PaginatedResponse } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/formatters";
import { uiStrings } from "@/lib/i18n/en";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface CategoryItem {
  id: string;
  name: string;
}

interface MedicineRow {
  id: string;
  brandName: string;
  genericName: string;
  manufacturer: string | null;
  strength: string | null;
  dosageForm: DosageForm;
  barcode: string | null;
  packSize: number;
  reorderLevel: number;
  isActive: boolean;
  categoryName: string | null;
  sellableStock: number;
  nextExpiry: string | null;
  unitPrice: string | null;
}

function getStockBadge(stock: number, reorderLevel: number) {
  if (stock <= 0) {
    return <Badge variant="danger">{uiStrings.common.statusOutOfStock}</Badge>;
  }
  if (stock <= reorderLevel) {
    return <Badge variant="warning">{uiStrings.common.statusLowStock}</Badge>;
  }
  return <Badge variant="ok">{uiStrings.common.statusOk}</Badge>;
}

export function MedicinesList({ userRole }: { userRole: UserRole }) {
  const canWrite = userRole === "ADMIN" || userRole === "MANAGER";
  const [q, setQ] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [dosageForm, setDosageForm] = React.useState("");
  const [active, setActive] = React.useState("true");
  const [page, setPage] = React.useState(1);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiFetch<{ data: CategoryItem[] }>("/api/v1/categories"),
  });

  const medicinesQuery = useQuery({
    queryKey: ["medicines", q, categoryId, dosageForm, active, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        active,
      });
      if (q.trim()) params.set("q", q.trim());
      if (categoryId) params.set("categoryId", categoryId);
      if (dosageForm) params.set("dosageForm", dosageForm);
      return apiFetch<PaginatedResponse<MedicineRow>>(
        `/api/v1/medicines?${params.toString()}`,
      );
    },
  });

  const rows = medicinesQuery.data?.data ?? [];
  const meta = medicinesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {uiStrings.nav.medicines}
          </h1>
          <p className="text-sm text-slate-600">
            Catalog, sellable stock, and earliest expiry dates.
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/medicines/import"
              className={buttonVariants({ variant: "outline" })}
            >
              Import Excel
            </Link>
            <Link href="/medicines/new" className={buttonVariants()}>
              Add medicine
            </Link>
          </div>
        ) : null}
      </div>

      <Card>
        <CardHeader className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            aria-label="Search medicines"
            placeholder="Brand, generic, or barcode..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Filter by category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {(categoriesQuery.data?.data ?? []).map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by dosage form"
            value={dosageForm}
            onChange={(e) => {
              setDosageForm(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All dosage forms</option>
            <option value="TABLET">Tablet</option>
            <option value="CAPSULE">Capsule</option>
            <option value="SYRUP">Syrup</option>
            <option value="INJECTION">Injection</option>
            <option value="OINTMENT">Ointment</option>
            <option value="DROP">Drop</option>
            <option value="OTHER">Other</option>
          </Select>
          <Select
            aria-label="Filter by active status"
            value={active}
            onChange={(e) => {
              setActive(e.target.value);
              setPage(1);
            }}
          >
            <option value="true">Active only</option>
            <option value="false">Inactive only</option>
            <option value="all">All</option>
          </Select>
        </CardHeader>

        <CardContent>
          {medicinesQuery.isLoading ? (
            <div className="space-y-2">
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
              <div className="h-10 animate-pulse rounded bg-slate-100" />
            </div>
          ) : medicinesQuery.isError ? (
            <p className="rounded-md bg-red-50 p-4 text-sm text-red-700">
              {medicinesQuery.error instanceof Error
                ? medicinesQuery.error.message
                : uiStrings.errors.generic}
            </p>
          ) : rows.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No medicines found — add a medicine or import from Excel.
              </p>
              {canWrite ? (
                <Link
                  href="/medicines/import"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Import Excel
                </Link>
              ) : null}
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2 pr-4">Medicine</th>
                      <th className="py-2 pr-4">Generic</th>
                      <th className="py-2 pr-4">Form</th>
                      <th className="py-2 pr-4">Stock</th>
                      <th className="py-2 pr-4">Next expiry</th>
                      <th className="py-2 pr-4">Unit price</th>
                      {canWrite ? (
                        <th className="py-2 text-right">Actions</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((med) => (
                      <tr key={med.id} className="border-b border-slate-100">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">
                            {med.brandName}{" "}
                            {med.strength ? (
                              <span className="text-slate-500">
                                {med.strength}
                              </span>
                            ) : null}
                          </div>
                          {med.categoryName ? (
                            <div className="text-xs text-slate-500">
                              {med.categoryName}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">
                          {med.genericName}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {med.dosageForm}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {med.sellableStock}
                            </span>
                            {getStockBadge(med.sellableStock, med.reorderLevel)}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {med.nextExpiry ? formatDate(med.nextExpiry) : "—"}
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {med.unitPrice ? formatMoney(med.unitPrice) : "—"}
                        </td>
                        {canWrite ? (
                          <td className="py-3 text-right">
                            <Link
                              href={`/medicines/${med.id}`}
                              className={buttonVariants({
                                variant: "outline",
                                size: "sm",
                              })}
                            >
                              Edit
                            </Link>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <div className="space-y-3 md:hidden">
                {rows.map((med) => (
                  <div
                    key={med.id}
                    className="rounded-lg border border-slate-200 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-900">
                          {med.brandName} {med.strength ?? ""}
                        </p>
                        <p className="text-xs text-slate-600">
                          {med.genericName} · {med.dosageForm}
                        </p>
                      </div>
                      {getStockBadge(med.sellableStock, med.reorderLevel)}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Stock: {med.sellableStock}</span>
                      <span>
                        Price: {med.unitPrice ? formatMoney(med.unitPrice) : "—"}
                      </span>
                    </div>
                    {canWrite ? (
                      <Link
                        href={`/medicines/${med.id}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "w-full",
                        })}
                      >
                        Edit
                      </Link>
                    ) : null}
                  </div>
                ))}
              </div>

              {meta && meta.total > meta.pageSize ? (
                <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
                  <span>
                    Page {meta.page} of {Math.ceil(meta.total / meta.pageSize)} (
                    {meta.total} total)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                      disabled={page * meta.pageSize >= meta.total}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { DosageForm } from "@prisma/client";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { uiStrings } from "@/lib/i18n/en";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

interface CategoryItem {
  id: string;
  name: string;
}

export interface MedicineInitialData {
  id: string;
  brandName: string;
  genericName: string;
  manufacturer: string | null;
  categoryId: string | null;
  strength: string | null;
  dosageForm: DosageForm;
  barcode: string | null;
  packSize: number;
  reorderLevel: number;
  isControlled: boolean;
  isActive: boolean;
}

export function MedicineForm({
  initial,
}: {
  initial?: MedicineInitialData;
}) {
  const router = useRouter();
  const isEdit = Boolean(initial);

  const [brandName, setBrandName] = React.useState(initial?.brandName ?? "");
  const [genericName, setGenericName] = React.useState(
    initial?.genericName ?? "",
  );
  const [manufacturer, setManufacturer] = React.useState(
    initial?.manufacturer ?? "",
  );
  const [categoryId, setCategoryId] = React.useState(
    initial?.categoryId ?? "",
  );
  const [strength, setStrength] = React.useState(initial?.strength ?? "");
  const [dosageForm, setDosageForm] = React.useState<DosageForm>(
    initial?.dosageForm ?? "TABLET",
  );
  const [barcode, setBarcode] = React.useState(initial?.barcode ?? "");
  const [packSize, setPackSize] = React.useState(
    String(initial?.packSize ?? 10),
  );
  const [reorderLevel, setReorderLevel] = React.useState(
    String(initial?.reorderLevel ?? 10),
  );
  const [isControlled, setIsControlled] = React.useState(
    initial?.isControlled ?? false,
  );
  const [isActive, setIsActive] = React.useState(initial?.isActive ?? true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiFetch<{ data: CategoryItem[] }>("/api/v1/categories"),
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        brandName,
        genericName,
        manufacturer: manufacturer.trim() || null,
        categoryId: categoryId || null,
        strength: strength.trim() || null,
        dosageForm,
        barcode: barcode.trim() || null,
        packSize: Number(packSize),
        reorderLevel: Number(reorderLevel),
        isControlled,
        ...(isEdit ? { isActive } : {}),
      };

      if (isEdit && initial) {
        await apiFetch(`/api/v1/medicines/${initial.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/v1/medicines", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      router.push("/medicines");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>{isEdit ? "Edit medicine" : "Add medicine"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {error ? (
            <div
              role="alert"
              className="sm:col-span-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="m-brand">Brand name</Label>
            <Input
              id="m-brand"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-generic">Generic name</Label>
            <Input
              id="m-generic"
              value={genericName}
              onChange={(e) => setGenericName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-manufacturer">Manufacturer</Label>
            <Input
              id="m-manufacturer"
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-category">Category</Label>
            <Select
              id="m-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Uncategorized</option>
              {(categoriesQuery.data?.data ?? []).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-strength">Strength</Label>
            <Input
              id="m-strength"
              placeholder="e.g. 500 mg"
              value={strength}
              onChange={(e) => setStrength(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-form">Dosage form</Label>
            <Select
              id="m-form"
              value={dosageForm}
              onChange={(e) => setDosageForm(e.target.value as DosageForm)}
            >
              <option value="TABLET">Tablet</option>
              <option value="CAPSULE">Capsule</option>
              <option value="SYRUP">Syrup</option>
              <option value="INJECTION">Injection</option>
              <option value="OINTMENT">Ointment</option>
              <option value="DROP">Drop</option>
              <option value="OTHER">Other</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-barcode">Barcode</Label>
            <Input
              id="m-barcode"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-pack">Pack size (pieces)</Label>
            <Input
              id="m-pack"
              type="number"
              inputMode="numeric"
              min={1}
              value={packSize}
              onChange={(e) => setPackSize(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-reorder">Reorder level (pieces)</Label>
            <Input
              id="m-reorder"
              type="number"
              inputMode="numeric"
              min={0}
              value={reorderLevel}
              onChange={(e) => setReorderLevel(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center gap-6 pt-6">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isControlled}
                onChange={(e) => setIsControlled(e.target.checked)}
              />
              Controlled drug
            </label>
            {isEdit ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Active
              </label>
            ) : null}
          </div>

          <div className="flex gap-2 sm:col-span-2 pt-2">
            <Button type="submit" disabled={saving}>
              {saving ? uiStrings.common.saving : uiStrings.common.save}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/medicines")}
            >
              {uiStrings.common.cancel}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

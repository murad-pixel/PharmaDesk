"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PharmacySettings {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  vatPercent: string;
  cashierMaxDiscountPercent: string;
  lowStockDefault: number;
  currency: string;
}

export function SettingsManager() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = React.useState<{ type: "error" | "success"; text: string } | null>(null);

  const [name, setName] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [vatPercent, setVatPercent] = React.useState("0.00");
  const [cashierMaxDiscountPercent, setCashierMaxDiscountPercent] = React.useState("10.00");
  const [lowStockDefault, setLowStockDefault] = React.useState(10);

  const settingsQuery = useQuery({
    queryKey: ["pharmacy-settings"],
    queryFn: async () => {
      const res = await apiFetch<{ data: PharmacySettings }>("/api/v1/settings");
      const d = res.data;
      setName(d.name);
      setAddress(d.address || "");
      setPhone(d.phone || "");
      setVatPercent(d.vatPercent);
      setCashierMaxDiscountPercent(d.cashierMaxDiscountPercent);
      setLowStockDefault(d.lowStockDefault);
      return res;
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: any) =>
      apiFetch<{ data: PharmacySettings }>("/api/v1/settings", {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pharmacy-settings"] });
      setFeedback({ type: "success", text: "Pharmacy settings saved successfully." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof ApiClientError ? err.message : "Failed to update settings.",
      });
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    updateMutation.mutate({
      name,
      address: address || null,
      phone: phone || null,
      vatPercent,
      cashierMaxDiscountPercent,
      lowStockDefault,
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pharmacy Configuration</h1>
        <p className="text-sm text-slate-600">
          Configure business details, tax rates, and discount guardrails for staff.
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
          <CardTitle className="text-base">Business & Invoice Header</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ph-name">Pharmacy Name *</Label>
              <Input
                id="ph-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ph-phone">Contact Phone</Label>
              <Input
                id="ph-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ph-address">Street Address</Label>
              <Input
                id="ph-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <Label htmlFor="ph-vat">VAT Rate (%)</Label>
                <Input
                  id="ph-vat"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={vatPercent}
                  onChange={(e) => setVatPercent(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ph-disc">Cashier Max Discount (%)</Label>
                <Input
                  id="ph-disc"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={cashierMaxDiscountPercent}
                  onChange={(e) => setCashierMaxDiscountPercent(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ph-reorder">Low Stock Alert Threshold</Label>
                <Input
                  id="ph-reorder"
                  type="number"
                  min="1"
                  value={lowStockDefault}
                  onChange={(e) => setLowStockDefault(parseInt(e.target.value) || 10)}
                  required
                />
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Saving..." : "Save Settings"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

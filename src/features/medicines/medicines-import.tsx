"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { uiStrings } from "@/lib/i18n/en";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface PreviewResponse {
  data: {
    importToken: string;
    expiresInSeconds: number;
    summary: {
      rows: number;
      valid: number;
      duplicates: number;
      invalid: number;
    };
    errors: Array<{ row: number; field: string; issue: string }>;
  };
}

export function MedicinesImport() {
  const router = useRouter();
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<PreviewResponse["data"] | null>(
    null,
  );
  const [error, setError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [committing, setCommitting] = React.useState(false);
  const [commitResult, setCommitResult] = React.useState<{
    inserted: number;
    skippedDuplicates: number;
  } | null>(null);

  async function handlePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError(null);
    setCommitResult(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiFetch<PreviewResponse>(
        "/api/v1/medicines/import/preview",
        { method: "POST", body: formData },
      );
      setPreview(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleCommit() {
    if (!preview) return;
    setError(null);
    setCommitting(true);
    try {
      const res = await apiFetch<{
        data: { inserted: number; skippedDuplicates: number };
      }>("/api/v1/medicines/import/commit", {
        method: "POST",
        body: JSON.stringify({ importToken: preview.importToken }),
      });
      setCommitResult(res.data);
      setPreview(null);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : uiStrings.errors.generic,
      );
    } finally {
      setCommitting(false);
    }
  }

  async function handleDownloadTemplate() {
    setError(null);
    const res = await fetch("/api/v1/medicines/import/template", {
      credentials: "same-origin",
    });
    if (!res.ok) {
      setError("Failed to download template");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "pharmadesk-medicines-template.xlsx";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Import medicines</h1>
        <p className="text-sm text-slate-600">
          Upload an .xlsx spreadsheet (max 2 MB, max 5,000 rows). Duplicates are
          reported and never overwritten.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {commitResult ? (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="pt-6 space-y-3">
            <p className="font-medium text-emerald-900">
              Import complete: {commitResult.inserted} medicines inserted,{" "}
              {commitResult.skippedDuplicates} duplicates skipped.
            </p>
            <Button type="button" onClick={() => router.push("/medicines")}>
              View medicines
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Step 1 — Download template
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadTemplate}
          >
            Download .xlsx template
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Step 2 — Upload .xlsx for validation preview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePreview} className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-sm"
            />
            <Button type="submit" disabled={!file || uploading}>
              {uploading ? "Validating..." : "Preview import"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {preview ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Step 3 — Validation summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="neutral">Rows: {preview.summary.rows}</Badge>
              <Badge variant="ok">Valid: {preview.summary.valid}</Badge>
              <Badge variant="warning">
                Duplicates (skipped): {preview.summary.duplicates}
              </Badge>
              <Badge variant="danger">Invalid: {preview.summary.invalid}</Badge>
            </div>

            {preview.errors.length > 0 ? (
              <div className="max-h-64 overflow-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-2">Row</th>
                      <th className="p-2">Field</th>
                      <th className="p-2">Issue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.errors.map((err, idx) => (
                      <tr key={idx} className="border-t border-slate-100">
                        <td className="p-2 font-mono">{err.row}</td>
                        <td className="p-2 font-mono">{err.field}</td>
                        <td className="p-2 text-red-700">{err.issue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="flex gap-2">
              <Button
                type="button"
                disabled={preview.summary.valid === 0 || committing}
                onClick={handleCommit}
              >
                {committing
                  ? "Importing..."
                  : `Step 4 — Confirm import (${preview.summary.valid} valid)`}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPreview(null)}
              >
                {uiStrings.common.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

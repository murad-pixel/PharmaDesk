"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch, type PaginatedResponse } from "@/lib/api-client";
import { formatDateTime } from "@/lib/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CheckCircle2, ShieldCheck, Wrench, X } from "lucide-react";

interface AuditLogRow {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: any;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
}

export function AuditLogsView() {
  const [action, setAction] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [inspectTarget, setInspectTarget] = React.useState<AuditLogRow | null>(null);

  const [consistencyResult, setConsistencyResult] = React.useState<any | null>(null);

  const logsQuery = useQuery({
    queryKey: ["audit-logs", action, from, to, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: "25" });
      if (action) params.set("action", action);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      return apiFetch<PaginatedResponse<AuditLogRow>>(`/api/v1/audit-logs?${params.toString()}`);
    },
  });

  const checkMutation = useMutation({
    mutationFn: () => apiFetch<{ data: any }>("/api/v1/inventory/consistency-check"),
    onSuccess: (res) => {
      setConsistencyResult(res.data);
    },
  });

  const rows = logsQuery.data?.data ?? [];
  const meta = logsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Security & Audit Log</h1>
          <p className="text-sm text-slate-600">
            Immutable chronological record of logins, transactions, stock adjustments, and administrative mutations.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => checkMutation.mutate()}
          disabled={checkMutation.isPending}
        >
          <Wrench className="h-4 w-4 mr-1.5" />
          {checkMutation.isPending ? "Checking Ledger..." : "Run Stock Consistency Check"}
        </Button>
      </div>

      {/* Consistency check banner */}
      {consistencyResult ? (
        <div
          className={`rounded-xl border p-4 text-sm flex items-start justify-between ${
            consistencyResult.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold">
              {consistencyResult.ok ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <span>Ledger Verification PASSED: 100% Data Integrity</span>
                </>
              ) : (
                <span>Ledger Verification FAILED: Discrepancies detected</span>
              )}
            </div>
            <p className="text-xs">
              Checked {consistencyResult.checkedBatches} active batches across the pharmacy.
              {consistencyResult.ok
                ? " Every batch quantity exactly equals the sum of its immutable stock movements."
                : ` Found ${consistencyResult.discrepancies.length} batches with discrepancies.`}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setConsistencyResult(null)}>
            Dismiss
          </Button>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Filter by action (e.g. LOGIN, SALE, ADJUST)..."
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
              className="max-w-xs"
            />
            <div className="flex items-center gap-1.5">
              <label className="text-xs text-slate-500">From:</label>
              <Input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
                className="w-36 h-9"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label className="text-xs text-slate-500">To:</label>
              <Input
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                className="w-36 h-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                <tr>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Entity</th>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      {logsQuery.isLoading ? "Loading logs..." : "No audit entries recorded."}
                    </td>
                  </tr>
                ) : (
                  rows.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 text-xs text-slate-500">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-4">
                        <Badge variant="outline" className="font-mono text-xs">
                          {log.action}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        {log.entityType ? `${log.entityType} (${log.entityId?.slice(0, 8)})` : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-800">
                        {log.user ? `${log.user.name} (${log.user.role})` : "System"}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {log.metadata ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setInspectTarget(log)}
                            className="text-xs"
                          >
                            Inspect
                          </Button>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {meta && meta.total > 25 ? (
            <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600">
              <span>
                Page {meta.page} of {Math.ceil(meta.total / meta.pageSize)} ({meta.total} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page * meta.pageSize >= meta.total}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Metadata Inspect Modal */}
      {inspectTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Audit Metadata: {inspectTarget.action}
                </h3>
                <p className="text-xs text-slate-500">{formatDateTime(inspectTarget.createdAt)}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setInspectTarget(null)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <pre className="mt-4 max-h-72 overflow-y-auto rounded-lg bg-slate-900 p-4 text-xs font-mono text-emerald-400">
              {JSON.stringify(inspectTarget.metadata, null, 2)}
            </pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}

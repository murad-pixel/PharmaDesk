import { NextResponse } from "next/server";

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  let str = String(value);

  // CSV Formula Injection mitigation:
  // If the cell begins with =, +, -, @, \t, or \r, prepend a single quote '
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // If the string contains comma, quote, or newline, wrap in double quotes and escape quotes
  if (/[",\n\r]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function toCsvString(
  headers: string[],
  rows: Array<Record<string, unknown> | unknown[]>,
): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => {
    if (Array.isArray(row)) {
      return row.map(escapeCsvCell).join(",");
    }
    return headers.map((h) => escapeCsvCell(row[h])).join(",");
  });

  return [headerLine, ...dataLines].join("\r\n");
}

export function csvResponse(filename: string, csvContent: string): NextResponse {
  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

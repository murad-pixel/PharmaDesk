import fs from "node:fs";
import path from "node:path";

// Load .env for local Vitest runs when env vars are not already injected (e.g., CI).
const envPath = path.resolve(__dirname, "../.env");
if (!process.env.DATABASE_URL && fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawVal = trimmed.slice(eqIndex + 1).trim();
    const val = rawVal.replace(/^"(.*)"$/, "$1");
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

// Keep local dev DB separate from local test DB.
if (!process.env.CI && process.env.DATABASE_URL?.includes("/pharmadesk?")) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace(
    "/pharmadesk?",
    "/pharmadesk_test?",
  );
}
if (!process.env.CI && process.env.DIRECT_URL?.includes("/pharmadesk?")) {
  process.env.DIRECT_URL = process.env.DIRECT_URL.replace(
    "/pharmadesk?",
    "/pharmadesk_test?",
  );
}

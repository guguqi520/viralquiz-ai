import { type Dimension, MAX_REPORT_BYTES, MAX_REPORT_ROWS, type Metric, PACKAGE, type ReportRow, validMonth } from "./model.ts";

// Exact Google exports. Installed base and total installs are snapshots, never DAU.
export const COLUMN_METRICS: Record<string, Metric> = {
  "Daily User Installs": "downloads",
  "Daily Device Installs": "device_downloads",
  "Daily Device Upgrades": "updates",
  "Daily Device Uninstalls": "uninstalls",
  "Current User Installs": "current_user_installs",
  "Current Device Installs": "current_device_installs",
  "Total User Installs": "total_user_installs",
  "Installs on active devices": "active_device_installs",
  "Active Device Installs": "active_device_installs",
  "Install events": "install_events",
  "Update events": "update_events",
  "Uninstall events": "uninstall_events",
};
function decode(bytes: Uint8Array): string {
  if (bytes.length > MAX_REPORT_BYTES) throw Error("report_too_large");
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le", { fatal: true }).decode(bytes.subarray(2));
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be", { fatal: true }).decode(bytes.subarray(2));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch { throw Error("invalid_report"); }
}
/** Small RFC4180 reader; quoted commas/newlines and escaped quotes are supported. */
function csv(text: string): string[][] {
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text)) throw Error("invalid_report");
  const rows: string[][] = []; let row: string[] = [], value = "", quoted = false, closed = false;
  const cell = () => { row.push(value); value = ""; closed = false; if (row.length > 64) throw Error("invalid_report"); };
  const line = () => { cell(); if (row.some(v => v.trim() !== "")) rows.push(row); row = []; if (rows.length > MAX_REPORT_ROWS + 1) throw Error("report_too_large"); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { value += '"'; i++; } else { quoted = false; closed = true; } }
      else value += c;
    } else if (c === '"') { if (value !== "" || closed) throw Error("invalid_report"); quoted = true; }
    else if (c === ",") cell();
    else if (c === "\r" || c === "\n") { if (c === "\r" && text[i + 1] === "\n") i++; line(); }
    else { if (closed) throw Error("invalid_report"); value += c; }
    if (value.length > 2048) throw Error("invalid_report");
  }
  if (quoted) throw Error("invalid_report");
  if (value || closed || row.length) line();
  return rows;
}
function number(value: string): number | null {
  const v = value.trim();
  if (["", "-", "--", "N/A", "NA", "null"].includes(v)) return null;
  // Suppression and inequalities are unknown, not zero or their visible bound.
  if (/^<\s*\d+$/.test(v)) return null;
  if (!/^\d+$/.test(v)) throw Error("invalid_report");
  const result = Number(v);
  if (!Number.isSafeInteger(result) || result > 1e12) throw Error("invalid_report");
  return result;
}
export function parseReport(bytes: Uint8Array, month: string, dimension: Dimension, now = Date.now()): ReportRow[] {
  if (!validMonth(month)) throw Error("invalid_report");
  const records = csv(decode(bytes));
  if (!records.length) throw Error("invalid_report");
  const header = records.shift()!.map(v => v.trim());
  if (new Set(header).size !== header.length || header.some(v => !v)) throw Error("invalid_report");
  const dateIndex = header.indexOf("Date");
  const packageColumns = header.flatMap((name, index) => ["Package Name", "Package name"].includes(name) ? [index] : []);
  const packageIndex = packageColumns.length === 1 ? packageColumns[0] : -1;
  const dimensionColumn = ({ total: null, country: "Country", language: "Language", app_version: "App Version Code" } as const)[dimension];
  const dimensionIndex = dimensionColumn ? header.indexOf(dimensionColumn) : -1;
  const metricColumns = header.flatMap((name, index) => COLUMN_METRICS[name] ? [{ metric: COLUMN_METRICS[name], index }] : []);
  if (dateIndex < 0 || packageIndex < 0 || (dimensionColumn && dimensionIndex < 0) ||
      new Set(metricColumns.map(c => c.metric)).size !== metricColumns.length ||
      !metricColumns.some(c => c.metric === "downloads" || c.metric === "install_events")) throw Error("invalid_report");
  const seen = new Set<string>(); const rows: ReportRow[] = [];
  const latest = new Date(now + 86400000).toISOString().slice(0, 10);
  for (const cells of records) {
    if (cells.length !== header.length || cells[packageIndex].trim() !== PACKAGE) throw Error("invalid_report");
    const date = cells[dateIndex].trim(), sourceKey = dimension === "total" ? "all" : cells[dimensionIndex].trim();
    // Google can emit an empty language dimension. Preserve as explicitly not reported; never infer a locale.
    const missingLanguage = dimension === "language" && sourceKey === "";
    if (sourceKey === "__not_reported__") throw Error("invalid_report");
    const key = missingLanguage ? "__not_reported__" : sourceKey;
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || date.replaceAll("-", "").slice(0, 6) !== month || date > latest ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
      key.length < 1 || key.length > 100 || /[\x00-\x1f\x7f]/.test(key)) throw Error("invalid_report");
    const natural = date + "\0" + key;
    if (seen.has(natural)) throw Error("invalid_report"); seen.add(natural);
    const values: ReportRow["values"] = {};
    for (const column of metricColumns) values[column.metric] = number(cells[column.index]);
    rows.push({ date, key, values });
  }
  return rows;
}

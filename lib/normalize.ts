import { BoardColumn, Dataset, Row } from "./types";

export function norm(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function numberValue(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const cleaned = String(value).replace(/[\u20B9,\s]/g, "").replace(/[^\d.-]/g, "");
  if (!cleaned || cleaned === "." || cleaned === "-" || cleaned === "-.") return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export function parseProbability(value: unknown): number | null {
  const text = norm(value); if (!text) return null;
  const number = Number(text.replace("%", ""));
  if (Number.isFinite(number)) return number > 1 ? number / 100 : number;
  const labels: Record<string, number> = { high: 0.75, medium: 0.5, low: 0.25 };
  return labels[text] ?? null;
}

export function parseDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value).trim();
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const date = slash ? new Date(Number(slash[3]), Number(slash[2]) - 1, Number(slash[1])) : new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function canonicalSector(value: unknown): string { return norm(value); }
export function findColumn(dataset: Dataset, candidates: string[]): BoardColumn | undefined {
  const wanted = candidates.map(norm); return dataset.columns.find(column => wanted.includes(norm(column.title)));
}
export function getValue(row: Row, column?: BoardColumn): unknown { return column ? row[column.id] : undefined; }

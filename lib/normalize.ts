import { BoardColumn, Dataset, DealsMapping, Row, WorkOrdersMapping } from "./types";

export function norm(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function numberValue(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const cleaned = String(value)
    .replace(/[\u20B9,\s$]/g, "")
    .replace(/[^\d.-]/g, "");
  if (!cleaned || cleaned === "." || cleaned === "-" || cleaned === "-.") return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export function parseProbability(value: unknown): number | null {
  const text = norm(value);
  if (!text) return null;
  if (text === "high") return 0.75;
  if (text === "medium") return 0.50;
  if (text === "low") return 0.25;
  const cleaned = text.replace("%", "").trim();
  const number = Number(cleaned);
  if (Number.isFinite(number)) {
    return number > 1 ? number / 100 : number;
  }
  return null;
}

export function parseDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value).trim();
  if (!text || text === "null" || text === "undefined") return null;

  // DD/MM/YYYY or MM/DD/YYYY
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const d = new Date(Number(slash[3]), Number(slash[2]) - 1, Number(slash[1]));
    if (!Number.isNaN(d.getTime())) return d;
  }

  // YYYY-MM-DD
  const iso = new Date(text);
  return Number.isNaN(iso.getTime()) ? null : iso;
}

export const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

export function formatMoney(amount: number): string {
  if (!Number.isFinite(amount)) return "₹0";
  const abs = Math.abs(amount);
  if (abs >= 10000000) {
    const cr = (amount / 10000000).toFixed(2);
    return `₹${cr} Cr (${inrFormatter.format(amount)})`;
  }
  if (abs >= 100000) {
    const l = (amount / 100000).toFixed(2);
    return `₹${l} L (${inrFormatter.format(amount)})`;
  }
  return inrFormatter.format(amount);
}

export function formatShortMoney(amount: number): string {
  if (!Number.isFinite(amount)) return "₹0";
  const abs = Math.abs(amount);
  if (abs >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return inrFormatter.format(amount);
}

export function canonicalSector(value: unknown): string {
  const s = norm(value);
  if (!s || s === "unknown" || s === "null") return "Unknown";
  if (s.includes("powerline") || s.includes("power line") || s.includes("transmission")) return "Powerline";
  if (s.includes("renewab") || s.includes("solar") || s.includes("wind")) return "Renewables";
  if (s.includes("energy") || s.includes("power")) return "Energy";
  if (s.includes("mining") || s.includes("mine")) return "Mining";
  if (s.includes("rail")) return "Railways";
  if (s.includes("construct") || s.includes("infra")) return "Construction";
  if (s.includes("secur")) return "Security and Surveillance";
  if (s.includes("tender")) return "Tender";
  if (s.includes("dsp")) return "DSP";
  if (s.includes("aviat")) return "Aviation";
  if (s.includes("manuf")) return "Manufacturing";
  return String(value).trim();
}

export function findColumn(dataset: Dataset, candidates: string[]): BoardColumn | undefined {
  const wanted = candidates.map(norm);
  return dataset.columns.find(column => wanted.includes(norm(column.title)));
}

export function getValue(row: Row, column?: BoardColumn): unknown {
  return column ? row[column.id] : undefined;
}

export function discoverDealsMapping(ds: Dataset): DealsMapping {
  const cols = ds.columns;
  const rows = ds.rows;

  const findByTitle = (candidates: string[]) => {
    const wanted = candidates.map(norm);
    return cols.find(c => wanted.includes(norm(c.title)));
  };

  // 1. Amount
  let amount = findByTitle([
    "masked deal value",
    "deal value",
    "amount",
    "value",
    "deal_value",
    "489360"
  ]);
  if (!amount) {
    amount = cols.find(c => c.type === "numbers" && rows.some(r => (numberValue(r[c.id]) || 0) > 10000));
  }

  // 2. Close Date (Actual)
  const closeActual = findByTitle([
    "close date (a)",
    "close date",
    "actual close date",
    "date"
  ]);

  // 3. Tentative Close Date
  let closeTentative = findByTitle([
    "tentative close date",
    "expected close date",
    "target date",
    "2026-02-26"
  ]);
  if (!closeTentative) {
    const dateCols = cols.filter(c => c.type === "date" && c.id !== closeActual?.id);
    if (dateCols.length > 0) closeTentative = dateCols[0];
  }

  // 4. Closure Probability
  let probability = findByTitle([
    "closure probability",
    "probability",
    "high",
    "closure_probability"
  ]);
  if (!probability) {
    probability = cols.find(c => rows.some(r => ["high", "medium", "low"].includes(norm(r[c.id]))));
  }

  // 5. Sector
  let sector = findByTitle([
    "sector/service",
    "sector",
    "sector / service",
    "industry",
    "mining"
  ]);
  if (!sector) {
    sector = cols.find(c => rows.some(r => ["mining", "powerline", "renewables", "construction"].includes(norm(r[c.id]))));
  }

  // 6. Status
  let status = findByTitle([
    "deal status",
    "status",
    "open",
    "deal_status"
  ]);
  if (!status) {
    status = cols.find(c => rows.some(r => ["open", "won", "lost", "dead", "on hold"].includes(norm(r[c.id]))));
  }

  // 7. Stage
  let stage = findByTitle([
    "deal stage",
    "stage",
    "deal_stage",
    "b. sales qualified leads"
  ]);
  if (!stage) {
    stage = cols.find(c => rows.some(r => norm(r[c.id]).includes("qualified") || norm(r[c.id]).includes("proposal")));
  }

  // 8. Owner
  const owner = findByTitle(["owner code", "owner", "owner_001"]);

  // 9. Client
  const client = findByTitle(["client code", "client", "company089", "customer"]);

  return { amount, closeActual, closeTentative, probability, sector, status, stage, owner, client };
}

export function discoverWorkOrdersMapping(ds: Dataset): WorkOrdersMapping {
  const cols = ds.columns;
  const rows = ds.rows;

  const findByTitle = (candidates: string[]) => {
    const wanted = candidates.map(norm);
    return cols.find(c => wanted.includes(norm(c.title)));
  };

  // 1. Sector
  let sector = findByTitle([
    "sector",
    "sector/service",
    "sector / service",
    "industry",
    "mining"
  ]);
  if (!sector) {
    sector = cols.find(c => rows.some(r => ["powerline", "mining", "renewables", "railways", "construction"].includes(norm(r[c.id]))));
  }

  // 2. Status (Execution status)
  let status = findByTitle([
    "execution status",
    "work order status",
    "status",
    "completed"
  ]);
  if (!status) {
    status = cols.find(c => rows.some(r => ["completed", "not started", "ongoing", "pause / struck"].includes(norm(r[c.id]))));
  }

  // 3. Amount
  let amount = findByTitle([
    "amount in rupees (incl of gst) (masked)",
    "amount in rupees (excl of gst) (masked)",
    "311989.7344",
    "264398.08",
    "amount"
  ]);
  if (!amount) {
    amount = cols.find(c => c.type === "numbers" && rows.some(r => (numberValue(r[c.id]) || 0) > 10000));
  }

  // 4. Deal ID
  const dealId = findByTitle(["deal name masked", "deal id", "deal", "sdpldeal-075"]);

  // 5. Nature of work
  const natureOfWork = findByTitle(["nature of work", "type", "one time project"]);

  // 6. Customer
  const customer = findByTitle(["customer name code", "customer", "wocompany_002"]);

  // 7. Dates
  const projectStartDate = findByTitle(["project start date", "start date", "2025-09-27"]);
  const projectEndDate = findByTitle(["project end date", "end date", "2025-10-29"]);
  const typeOfWork = findByTitle(["type of work", "purchase order"]);

  return { sector, status, amount, dealId, natureOfWork, customer, projectStartDate, projectEndDate, typeOfWork };
}


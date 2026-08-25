import { BoardColumn, BusinessData, Dataset } from "./types";
import { canonicalSector, findColumn, getValue, norm, numberValue, parseDate, parseProbability } from "./normalize";

export type Analysis = { answer: string; insights: string[]; dataQuality: string[]; metrics: { label: string; value: string }[]; };
type DealsMapping = { amount?: BoardColumn; close?: BoardColumn; probability?: BoardColumn; sector?: BoardColumn; status?: BoardColumn; stage?: BoardColumn; };
type WorkOrdersMapping = { sector?: BoardColumn; status?: BoardColumn; amount?: BoardColumn };
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const fieldTitle = (column?: BoardColumn) => column ? `${column.title} (${column.id})` : "not found";

export function discoverDealsMapping(ds: Dataset): DealsMapping {
  return { amount: findColumn(ds, ["Masked Deal value", "Deal Value", "Deal value", "Amount"]), close: findColumn(ds, ["Close Date (A)", "Close Date"]), probability: findColumn(ds, ["Closure Probability", "Probability"]), sector: findColumn(ds, ["Sector/service", "Sector", "Sector / Service", "Industry"]), status: findColumn(ds, ["Deal Status", "Status"]), stage: findColumn(ds, ["Deal Stage", "Stage"]) };
}
export function discoverWorkOrdersMapping(ds: Dataset): WorkOrdersMapping {
  return { sector: findColumn(ds, ["Sector", "Sector/service", "Sector / Service", "Industry"]), status: findColumn(ds, ["Execution Status", "Work Order Status", "Status"]), amount: findColumn(ds, ["Amount in Rupees (Incl of GST) (Masked)", "Amount in Rupees (Excl of GST) (Masked)", "Amount"]) };
}
export function dealsSchemaIssues(ds: Dataset, required: Array<keyof DealsMapping> = ["amount"]): string[] {
  const mapping = discoverDealsMapping(ds);
  const labels: Record<keyof DealsMapping, string> = { amount: "Masked Deal value", close: "Close Date (A)", probability: "Closure Probability", sector: "Sector/service", status: "Deal Status", stage: "Deal Stage" };
  return required.filter(key => !mapping[key]).map(key => labels[key]);
}
function configurationError(ds: Dataset, missing: string[]): Analysis {
  return { answer: `Deals board configuration does not match the expected schema. Missing: ${missing.join(", ")}. Please recreate or reconfigure the Deals board with the original Excel column headers; no values were guessed.`, insights: ["Monday columns are matched only by their live titles, never by position or row data."], dataQuality: [`Discovered Deals columns: ${ds.columns.map(c => `${c.title} (${c.type})`).join(", ")}.`], metrics: [{ label: "Deals", value: String(ds.rows.length) }] };
}
function dealQuality(ds: Dataset, mapping: DealsMapping) {
  const quality: string[] = [];
  if (mapping.amount) { const invalid = ds.rows.filter(row => numberValue(getValue(row, mapping.amount)) === null).length; if (invalid) quality.push(`${invalid}/${ds.rows.length} deals have missing or unparseable deal values.`); }
  if (mapping.close) { const missing = ds.rows.filter(row => !parseDate(getValue(row, mapping.close))).length; if (missing) quality.push(`${missing}/${ds.rows.length} deals are missing or have invalid Close Date values.`); }
  if (mapping.probability) { const missing = ds.rows.filter(row => parseProbability(getValue(row, mapping.probability)) === null).length; if (missing) quality.push(`${missing}/${ds.rows.length} deals have missing or unrecognized Closure Probability values.`); }
  return quality;
}
function quarterRange(now = new Date()) { const quarter = Math.floor(now.getMonth() / 3); return { start: new Date(now.getFullYear(), quarter * 3, 1), end: new Date(now.getFullYear(), quarter * 3 + 3, 0, 23, 59, 59), label: `Q${quarter + 1} ${now.getFullYear()}` }; }

function pipeline(data: BusinessData, sector?: string, quarter = false): Analysis {
  const ds = data.deals; const needed: Array<keyof DealsMapping> = ["amount", ...(sector ? ["sector" as const] : []), ...(quarter ? ["close" as const] : [])]; const missing = dealsSchemaIssues(ds, needed);
  if (missing.length) return configurationError(ds, missing);
  const mapping = discoverDealsMapping(ds); let rows = ds.rows; const requestedSector = sector ? canonicalSector(sector) : "";
  if (requestedSector && mapping.sector) rows = rows.filter(row => canonicalSector(getValue(row, mapping.sector)) === requestedSector);
  const beforeQuarter = rows.length;
  if (quarter && mapping.close) { const range = quarterRange(); rows = rows.filter(row => { const date = parseDate(getValue(row, mapping.close)); return !!date && date >= range.start && date <= range.end; }); }
  const amounts = rows.map(row => numberValue(getValue(row, mapping.amount))).filter((amount): amount is number => amount !== null); const total = amounts.reduce((sum, amount) => sum + amount, 0); const quality = dealQuality(ds, mapping);
  if (requestedSector && beforeQuarter === 0) quality.push(`No matching ${sector} records were found in the live ${mapping.sector?.title} column.`);
  const range = quarterRange(); const answer = quarter ? `For ${range.label}, ${rows.length} of ${beforeQuarter} matching deals have usable Close Dates in the quarter. Their parseable pipeline is ${money.format(total)}. Quarter-specific analysis is limited by missing or invalid Close Dates.` : requestedSector ? `The ${sector} pipeline is ${money.format(total)} across ${rows.length} matching deals, with ${amounts.length} parseable values.` : `The current pipeline is ${money.format(total)} across ${rows.length} deals, with ${amounts.length} deals having parseable amounts.`;
  return { answer, insights: [requestedSector ? `Sector filter: ${sector}.` : "No sector filter applied.", `Amount mapping: ${fieldTitle(mapping.amount)}.`], dataQuality: quality, metrics: [{ label: "Pipeline", value: money.format(total) }, { label: "Deals", value: String(rows.length) }, { label: "Parseable values", value: `${amounts.length}/${rows.length}` }] };
}
function expectedRevenue(data: BusinessData): Analysis {
  const ds = data.deals; const missing = dealsSchemaIssues(ds, ["amount", "probability"]); if (missing.length) return configurationError(ds, missing); const mapping = discoverDealsMapping(ds); let total = 0, expected = 0, amountCount = 0, probabilityCount = 0, weightedCount = 0;
  for (const row of ds.rows) { const amount = numberValue(getValue(row, mapping.amount)); const probability = parseProbability(getValue(row, mapping.probability)); if (amount !== null) { total += amount; amountCount++; } if (probability !== null) probabilityCount++; if (amount !== null && probability !== null) { expected += amount * probability; weightedCount++; } }
  return { answer: `Expected revenue is ${money.format(expected)} from ${weightedCount} deals with both a valid amount and Closure Probability. The total parseable pipeline is ${money.format(total)}.`, insights: [`Probability mapping: ${fieldTitle(mapping.probability)}. High = 75%, Medium = 50%, and Low = 25% only when those labels occur in the live source.`, `${probabilityCount}/${ds.rows.length} deals have recognized probability values.`], dataQuality: dealQuality(ds, mapping), metrics: [{ label: "Total pipeline", value: money.format(total) }, { label: "Expected revenue", value: money.format(expected) }, { label: "Valid amounts", value: `${amountCount}/${ds.rows.length}` }, { label: "Weighted deals", value: `${weightedCount}/${ds.rows.length}` }] };
}
function overall(data: BusinessData): Analysis {
  const base = pipeline(data); const work = data.workOrders; const mapping = discoverWorkOrdersMapping(work); const counts = new Map<string, number>();
  if (mapping.status) for (const row of work.rows) { const status = String(getValue(row, mapping.status) ?? "").trim() || "Unknown"; counts.set(status, (counts.get(status) ?? 0) + 1); }
  const totalMatching = (pattern: RegExp) => [...counts.entries()].filter(([status]) => pattern.test(status)).reduce((sum, [, count]) => sum + count, 0); const completed = totalMatching(/complete|closed|done/i), ongoing = totalMatching(/ongoing|progress|active/i), paused = totalMatching(/pause|hold|not started/i);
  const summary = mapping.status ? `Operationally, ${completed} work orders are completed, ${ongoing} are ongoing, and ${paused} are paused or not started.` : "No Execution Status column was found on the Work Orders board.";
  return { answer: `${base.answer} ${summary}`, insights: [`Work-order status mapping: ${fieldTitle(mapping.status)}.`, mapping.sector ? `Work-order sector mapping: ${fieldTitle(mapping.sector)}.` : "No Work Orders sector column was discovered."], dataQuality: base.dataQuality, metrics: [...base.metrics.slice(0, 1), { label: "Work orders", value: String(work.rows.length) }, ...(mapping.status ? [{ label: "Execution statuses", value: String(counts.size) }] : [])] };
}
function crossBoard(data: BusinessData): Analysis {
  const dealMissing = dealsSchemaIssues(data.deals, ["amount", "sector"]); if (dealMissing.length) return configurationError(data.deals, dealMissing); const workMapping = discoverWorkOrdersMapping(data.workOrders);
  if (!workMapping.sector || !workMapping.status) return { answer: "Work Orders board configuration does not match the required cross-board schema. Missing: Sector and/or Execution Status.", insights: [], dataQuality: [], metrics: [] };
  const deals = discoverDealsMapping(data.deals); const bySector = new Map<string, { pipeline: number; deals: number; work: number; weak: number }>();
  for (const row of data.deals.rows) { const sector = canonicalSector(getValue(row, deals.sector)); const amount = numberValue(getValue(row, deals.amount)); if (!sector) continue; const item = bySector.get(sector) ?? { pipeline: 0, deals: 0, work: 0, weak: 0 }; item.deals++; if (amount !== null) item.pipeline += amount; bySector.set(sector, item); }
  for (const row of data.workOrders.rows) { const sector = canonicalSector(getValue(row, workMapping.sector)); if (!sector) continue; const item = bySector.get(sector) ?? { pipeline: 0, deals: 0, work: 0, weak: 0 }; const status = String(getValue(row, workMapping.status) ?? ""); item.work++; if (!/complete|closed|done/i.test(status)) item.weak++; bySector.set(sector, item); }
  const ranked = [...bySector.entries()].filter(([, value]) => value.pipeline > 0).sort((a, b) => b[1].pipeline - a[1].pipeline).slice(0, 5); const summary = ranked.map(([sector, value]) => `${sector}: ${money.format(value.pipeline)} pipeline, ${value.weak}/${value.work} work orders not completed`).join("; ");
  return { answer: ranked.length ? `Highest-pipeline sectors and their execution exposure: ${summary}.` : "No sectors with parseable deal pipeline were found.", insights: ["A work order is treated as execution exposure unless its live status contains Completed, Closed, or Done."], dataQuality: [], metrics: ranked.map(([sector, value]) => ({ label: sector, value: money.format(value.pipeline) })) };
}
export function deterministicAnalysis(data: BusinessData, question: string): Analysis | null {
  const q = norm(question); if (!q) return null; if (/strong sales pipeline.*weak execution|weak execution.*pipeline/.test(q)) return crossBoard(data); if (/leadership update/.test(q)) return pipeline(data, undefined, true); if (/how (are|is) (we|our) doing|overall business|business health|overall health/.test(q)) return overall(data); if (/revenue.*(reasonably|expect)|expected revenue|weighted revenue|reasonable revenue/.test(q)) return expectedRevenue(data);
  const hasQuarter = /this quarter|current quarter|this q(?:uarter)?|q[1-4]\s*\d{4}/.test(q); const sectorMatch = q.match(/(?:for|in|within) (?:the )?([a-z][a-z &-]{1,40}?)(?: sector)?(?: this quarter| this q(?:uarter)?)?$/); const sector = /energy/.test(q) ? "Energy" : (sectorMatch && /pipeline/.test(q) ? sectorMatch[1].trim() : undefined); if (/pipeline/.test(q)) return pipeline(data, sector, hasQuarter); return null;
}

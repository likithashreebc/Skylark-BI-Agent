import { NextResponse } from "next/server";
import { dealsSchemaIssues, discoverDealsMapping, discoverWorkOrdersMapping } from "@/lib/analytics";
import { fetchBusinessData } from "@/lib/monday";
import { Dataset } from "@/lib/types";

export const dynamic = "force-dynamic";

function diagnostic(dataset: Dataset, mapping: Record<string, { id: string; title: string; type: string } | undefined>) {
  return {
    connected: true,
    boardId: dataset.boardId,
    boardName: dataset.boardName,
    records: dataset.rows.length,
    columns: dataset.columns,
    mapping: Object.fromEntries(Object.entries(mapping).map(([field, column]) => [field, column ? { id: column.id, title: column.title, type: column.type } : null]))
  };
}

export async function GET() {
  try {
    const required = ["MONDAY_API_TOKEN", "DEALS_BOARD_ID", "WORK_ORDERS_BOARD_ID"];
    const missing = required.filter(key => !process.env[key]);
    if (missing.length) return NextResponse.json({ ok: false, missing }, { status: 500 });
    const data = await fetchBusinessData();
    return NextResponse.json({
      ok: true,
      deals: { ...diagnostic(data.deals, discoverDealsMapping(data.deals)), schemaIssues: dealsSchemaIssues(data.deals, ["amount", "close", "probability", "sector"]) },
      workOrders: diagnostic(data.workOrders, discoverWorkOrdersMapping(data.workOrders))
    });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Unable to query Monday.com." }, { status: 500 });
  }
}

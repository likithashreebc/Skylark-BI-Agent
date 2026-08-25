import { NextResponse } from "next/server";
import { discoverDealsMapping, discoverWorkOrdersMapping } from "@/lib/normalize";
import { fetchBusinessData } from "@/lib/monday";
import { Dataset } from "@/lib/types";

export const dynamic = "force-dynamic";

function diagnostic(dataset: Dataset, mapping: Record<string, { id: string; title: string; type: string } | undefined>) {
  return {
    connected: true,
    boardId: dataset.boardId,
    boardName: dataset.boardName,
    records: dataset.rows.length,
    columnsCount: dataset.columns.length,
    columns: dataset.columns.map(c => ({ id: c.id, title: c.title, type: c.type })),
    mappedFields: Object.fromEntries(
      Object.entries(mapping).map(([field, column]) => [
        field,
        column ? { id: column.id, title: column.title, type: column.type } : null
      ])
    )
  };
}

export async function GET() {
  try {
    const requiredEnv = ["MONDAY_API_TOKEN", "DEALS_BOARD_ID", "WORK_ORDERS_BOARD_ID"];
    const missing = requiredEnv.filter(key => !process.env[key]);
    if (missing.length) {
      return NextResponse.json({ ok: false, missingEnv: missing }, { status: 500 });
    }

    const data = await fetchBusinessData();
    const dealsMapping = discoverDealsMapping(data.deals);
    const woMapping = discoverWorkOrdersMapping(data.workOrders);

    return NextResponse.json({
      ok: true,
      status: "healthy",
      timestamp: new Date().toISOString(),
      deals: diagnostic(data.deals, dealsMapping as Record<string, { id: string; title: string; type: string } | undefined>),
      workOrders: diagnostic(data.workOrders, woMapping as Record<string, { id: string; title: string; type: string } | undefined>)
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        status: "error",
        error: error instanceof Error ? error.message : "Unable to query Monday.com"
      },
      { status: 500 }
    );
  }
}


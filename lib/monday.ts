import { BoardColumn, BusinessData, Dataset, Row } from "./types";

const ENDPOINT = "https://api.monday.com/v2";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

async function monday<T>(query: string, variables: Record<string, unknown>) {
  const token = required("MONDAY_API_TOKEN");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store"
  });
  const body = await res.json();
  if (!res.ok || body.errors) {
    throw new Error(body.errors?.map((e: any) => e.message).join("; ") || `Monday API error ${res.status}`);
  }
  return body.data as T;
}

type ItemsPage = {
  boards: Array<{
    name: string;
    columns: Array<{ id: string; title: string; type: string }>;
    items_page: { cursor: string | null; items: Array<{ name: string; column_values: Array<{ id: string; text: string; value: string }> }> };
  }>;
};

const QUERY = `
query GetBoard($boardId: ID!, $cursor: String) {
  boards(ids: [$boardId]) {
    name
    columns { id title type }
    items_page(limit: 500, cursor: $cursor) {
      cursor
      items {
        name
        column_values { id text value }
      }
    }
  }
}`;

async function fetchBoard(boardId: string, label: "Deals" | "Work Orders"): Promise<Dataset> {
  let cursor: string | null = null;
  const rows: Row[] = [];
  let columns: BoardColumn[] = [];
  let boardName = "";

  do {
    const data: ItemsPage = await monday<ItemsPage>(QUERY, { boardId, cursor });
    const board = data.boards[0];
    if (!board) throw new Error(`Monday board ${boardId} was not found or is inaccessible.`);

    columns = board.columns;
    boardName = board.name;
    for (const item of board.items_page.items) {
      const row: Row = { name: item.name };
      for (const cv of item.column_values) {
        if (board.columns.some(c => c.id === cv.id)) row[cv.id] = cv.text ?? "";
      }
      rows.push(row);
    }
    cursor = data.boards[0].items_page.cursor;
  } while (cursor);

  if (process.env.MONDAY_SCHEMA_DEBUG === "true") {
    console.info(`${label} board diagnostic`, {
      boardId,
      columns,
      sampleRows: rows.slice(0, 3)
    });
  }
  return { boardId, boardName, rows, columns };
}

export async function fetchBusinessData(): Promise<BusinessData> {
  const dealsId = required("DEALS_BOARD_ID");
  const workOrdersId = required("WORK_ORDERS_BOARD_ID");
  const [deals, workOrders] = await Promise.all([fetchBoard(dealsId, "Deals"), fetchBoard(workOrdersId, "Work Orders")]);
  return { deals, workOrders };
}

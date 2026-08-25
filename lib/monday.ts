import { BoardColumn, BusinessData, Dataset, Row } from "./types";

const ENDPOINT = "https://api.monday.com/v2";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}. Please check your .env.local configuration.`);
  return value.trim();
}

async function mondayQuery<T>(query: string, variables: Record<string, unknown>): Promise<T> {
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
    const errorMsg = body.errors?.map((e: { message: string }) => e.message).join("; ") || `Monday.com API error (HTTP ${res.status})`;
    throw new Error(errorMsg);
  }
  return body.data as T;
}

type ItemsPage = {
  boards: Array<{
    id: string;
    name: string;
    columns: Array<{ id: string; title: string; type: string }>;
    items_page: {
      cursor: string | null;
      items: Array<{
        name: string;
        column_values: Array<{ id: string; text: string; value: string }>;
      }>;
    };
  }>;
};

const QUERY = `
query GetBoard($boardId: ID!, $cursor: String) {
  boards(ids: [$boardId]) {
    id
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
    const data: ItemsPage = await mondayQuery<ItemsPage>(QUERY, { boardId, cursor });
    const board = data.boards[0];
    if (!board) throw new Error(`Monday.com ${label} board (${boardId}) was not found or is inaccessible with the provided API token.`);

    columns = board.columns;
    boardName = board.name;
    for (const item of board.items_page.items) {
      const row: Row = { name: item.name };
      for (const cv of item.column_values) {
        if (board.columns.some(c => c.id === cv.id)) {
          row[cv.id] = cv.text ?? "";
        }
      }
      rows.push(row);
    }
    cursor = board.items_page.cursor;
  } while (cursor);

  return { boardId, boardName, rows, columns };
}

// In-memory short-TTL cache (15 seconds) to avoid rate limits during rapid back-and-forth chat
let cachedData: { timestamp: number; data: BusinessData } | null = null;
const CACHE_TTL_MS = 15 * 1000;

export async function fetchBusinessData(forceRefresh = false): Promise<BusinessData> {
  const now = Date.now();
  if (!forceRefresh && cachedData && now - cachedData.timestamp < CACHE_TTL_MS) {
    return cachedData.data;
  }

  const dealsId = required("DEALS_BOARD_ID");
  const workOrdersId = required("WORK_ORDERS_BOARD_ID");

  const [deals, workOrders] = await Promise.all([
    fetchBoard(dealsId, "Deals"),
    fetchBoard(workOrdersId, "Work Orders")
  ]);

  const data: BusinessData = { deals, workOrders };
  cachedData = { timestamp: now, data };
  return data;
}


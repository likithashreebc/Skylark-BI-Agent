export type Row = Record<string, string | number | null>;

export type BoardColumn = {
  id: string;
  title: string;
  type: string;
};

export type Dataset = {
  rows: Row[];
  columns: BoardColumn[];
  boardId: string;
  boardName: string;
};

export type BusinessData = {
  deals: Dataset;
  workOrders: Dataset;
};

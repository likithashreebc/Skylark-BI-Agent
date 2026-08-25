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

export type DealsMapping = {
  amount?: BoardColumn;
  closeActual?: BoardColumn;
  closeTentative?: BoardColumn;
  probability?: BoardColumn;
  sector?: BoardColumn;
  status?: BoardColumn;
  stage?: BoardColumn;
  owner?: BoardColumn;
  client?: BoardColumn;
};

export type WorkOrdersMapping = {
  sector?: BoardColumn;
  status?: BoardColumn;
  amount?: BoardColumn;
  dealId?: BoardColumn;
  natureOfWork?: BoardColumn;
  customer?: BoardColumn;
  projectStartDate?: BoardColumn;
  projectEndDate?: BoardColumn;
  typeOfWork?: BoardColumn;
};

export type MetricItem = {
  label: string;
  value: string;
  subtext?: string;
};

export type AnalysisResult = {
  answer: string;
  insights: string[];
  dataQuality: string[];
  metrics: MetricItem[];
  followUps?: string[];
  source?: {
    deals: number;
    workOrders: number;
  };
};


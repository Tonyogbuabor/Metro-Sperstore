export interface RawSalesRow {
  transactionId?: string;
  date?: string;
  product?: string;
  category?: string;
  quantity?: number;
  unitPrice?: number;
  discountRate?: number;
  grossSales?: number;
  discountAmount?: number;
  salesAmount?: number;
  store?: string;
  province?: string;
  salesChannel?: string;
  paymentMethod?: string;
  salesperson?: string;
  orderId?: string;
}

export interface CleanSalesRow {
  date: string;
  ym: string;
  product: string;
  category: string;
  quantity: number;
  discountRate: number;
  grossSales: number;
  discountAmount: number;
  salesAmount: number;
  store: string;
  province: string;
  salesperson: string;
  orderId: string;
}

export interface SalesMeta {
  spreadsheetName?: string;
  sheetName?: string;
  rowCount?: number;
  lastRefreshed?: string;
}

export interface SalesApiResponse {
  ok: boolean;
  meta?: SalesMeta;
  data?: RawSalesRow[];
  error?: string;
  upstreamStatus?: string;
  endpoint?: string;
}

export type DatePreset = 'thisMonth' | 'last3Months' | 'thisYear' | 'all' | 'custom';
export type TrendMode = 'salesQty' | 'sales' | 'quantity' | 'orders';
export type ProductMode = 'top' | 'bottom';
export type DimensionKey = 'stores' | 'categories' | 'salespeople';

export interface FilterState {
  dateFrom: string;
  dateTo: string;
  preset: DatePreset;
  // null = "All" selected (new items after refresh automatically included)
  stores: Set<string> | null;
  categories: Set<string> | null;
  salespeople: Set<string> | null;
}

export interface DimensionsIndex {
  stores: string[];
  categories: string[];
  salespeople: string[];
  productCount: number;
}

export interface DataQualityInfo {
  rowCount: number;
  mismatchCount: number;
}

export interface KpiMetrics {
  totalSales: number;
  totalQty: number;
  orders: number;
  aov: number;
  totalDiscount: number;
  totalGross: number;
  discountPct: number;
}

export interface MonthlyPoint {
  ym: string;
  label: string;
  sales: number;
  quantity: number;
  orders: number;
}

export interface CategorySummary {
  category: string;
  sales: number;
  quantity: number;
}

export interface ProductSummary {
  product: string;
  sales: number;
  quantity: number;
  orders: number;
}

export interface StoreSummary {
  store: string;
  province: string;
  netSales: number;
  grossSales: number;
  discountAmount: number;
  discountPct: number;
  quantity: number;
  pctOfAvg: number;
  isUnderperforming: boolean;
}

export interface DiscountBucket {
  label: string;
  sales: number;
  discount: number;
  count: number;
}

export interface SalespersonSummary {
  salesperson: string;
  totalSales: number;
  quantity: number;
  orders: number;
  aov: number;
  share: number;
  salesRank: number;
}

export interface AggregatedDashboardData {
  kpis: KpiMetrics;
  monthly: MonthlyPoint[];
  categories: CategorySummary[];
  products: ProductSummary[];
  stores: StoreSummary[];
  avgStoreSales: number;
  underThreshold: number;
  discountBuckets: DiscountBucket[];
  salespeople: SalespersonSummary[];
}

export interface SortConfig<K extends string> {
  key: K;
  dir: 'asc' | 'desc';
}

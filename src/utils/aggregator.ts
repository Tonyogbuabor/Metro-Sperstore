import type {
  AggregatedDashboardData,
  CleanSalesRow,
  DataQualityInfo,
  DatePreset,
  DimensionsIndex,
  DiscountBucket,
  FilterState,
  KpiMetrics,
  MonthlyPoint,
  RawSalesRow,
  SalespersonSummary,
  StoreSummary,
} from '../types/sales';
import {
  addDaysYMD,
  buildMonthSequence,
  dateToDayNum,
  formatMonthLabel,
  formatYMD,
  parseYMD,
} from './formatters';

export interface IngestedDataset {
  rows: CleanSalesRow[];
  minDate: string;
  maxDate: string;
  dimensions: DimensionsIndex;
  quality: DataQualityInfo;
}

export function ingestDataset(rawRows: RawSalesRow[]): IngestedDataset {
  const cleanRows: CleanSalesRow[] = new Array(rawRows.length);
  const storeSet = new Set<string>();
  const catSet = new Set<string>();
  const spSet = new Set<string>();
  const prodSet = new Set<string>();

  let minDate = '';
  let maxDate = '';
  let mismatchCount = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i] || {};
    const parsed = parseYMD(r.date);
    const dateStr = parsed ? parsed.ymd : String(r.date || '').trim();
    const ymStr = parsed ? parsed.ym : dateStr.length >= 7 ? dateStr.slice(0, 7) : '';

    const store = String(r.store || '').trim() || 'Unknown';
    const category = String(r.category || '').trim() || 'Uncategorized';
    const product = String(r.product || '').trim() || 'Unknown Product';
    const salesperson = String(r.salesperson || '').trim() || 'Unassigned';
    const orderId = String(r.orderId || '').trim();

    const quantity = Number(r.quantity) || 0;
    const grossSales = Number(r.grossSales) || 0;
    const discountAmount = Number(r.discountAmount) || 0;
    const salesAmount = Number(r.salesAmount) || 0;
    const discountRate = Number(r.discountRate) || 0;

    if (Math.abs(grossSales - discountAmount - salesAmount) > 0.01) {
      mismatchCount += 1;
    }

    if (dateStr) {
      if (!minDate || dateStr < minDate) minDate = dateStr;
      if (!maxDate || dateStr > maxDate) maxDate = dateStr;
    }

    storeSet.add(store);
    catSet.add(category);
    spSet.add(salesperson);
    prodSet.add(product);

    cleanRows[i] = {
      date: dateStr,
      ym: ymStr,
      product,
      category,
      quantity,
      discountRate,
      grossSales,
      discountAmount,
      salesAmount,
      store,
      province: String(r.province || '').trim(),
      salesperson,
      orderId,
    };
  }

  return {
    rows: cleanRows,
    minDate,
    maxDate,
    dimensions: {
      stores: Array.from(storeSet).sort((a, b) => a.localeCompare(b)),
      categories: Array.from(catSet).sort((a, b) => a.localeCompare(b)),
      salespeople: Array.from(spSet).sort((a, b) => a.localeCompare(b)),
      productCount: prodSet.size,
    },
    quality: {
      rowCount: cleanRows.length,
      mismatchCount,
    },
  };
}

export function computePresetRange(
  preset: DatePreset,
  minDate: string,
  maxDate: string,
): {from: string; to: string} {
  if (!minDate || !maxDate) return {from: '', to: ''};
  const pMax = parseYMD(maxDate);
  if (!pMax) return {from: minDate, to: maxDate};

  let from = minDate;
  if (preset === 'thisMonth') {
    from = formatYMD(pMax.y, pMax.m, 1);
  } else if (preset === 'last3Months') {
    const dt = new Date(pMax.y, pMax.m - 3, 1);
    from = formatYMD(dt.getFullYear(), dt.getMonth() + 1, 1);
  } else if (preset === 'thisYear') {
    from = formatYMD(pMax.y, 1, 1);
  } else {
    from = minDate;
  }

  if (from < minDate) from = minDate;
  if (from > maxDate) from = maxDate;
  return {from, to: maxDate};
}

export function filterRows(
  rows: CleanSalesRow[],
  dateFrom: string,
  dateTo: string,
  stores: Set<string> | null,
  categories: Set<string> | null,
  salespeople: Set<string> | null,
): CleanSalesRow[] {
  const out: CleanSalesRow[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (dateFrom && r.date && r.date < dateFrom) continue;
    if (dateTo && r.date && r.date > dateTo) continue;
    if (stores !== null && !stores.has(r.store)) continue;
    if (categories !== null && !categories.has(r.category)) continue;
    if (salespeople !== null && !salespeople.has(r.salesperson)) continue;
    out.push(r);
  }
  return out;
}

export function computeKpisOnly(rows: CleanSalesRow[]): KpiMetrics {
  let totalSales = 0;
  let totalQty = 0;
  let totalGross = 0;
  let totalDiscount = 0;
  const orderSet = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    totalSales += r.salesAmount;
    totalQty += r.quantity;
    totalGross += r.grossSales;
    totalDiscount += r.discountAmount;
    if (r.orderId) orderSet.add(r.orderId);
  }

  const orders = orderSet.size;
  return {
    totalSales,
    totalQty,
    orders,
    aov: orders > 0 ? totalSales / orders : 0,
    totalDiscount,
    totalGross,
    discountPct: totalGross > 0 ? totalDiscount / totalGross : 0,
  };
}

export function computePreviousPeriodKpis(
  rawRows: CleanSalesRow[],
  filters: FilterState,
  dataMinDate: string,
): {from: string; to: string; kpis: KpiMetrics} | null {
  const {dateFrom, dateTo, stores, categories, salespeople} = filters;
  if (!dateFrom || !dateTo || !dataMinDate || dateFrom <= dataMinDate) return null;

  const dFrom = dateToDayNum(dateFrom);
  const dTo = dateToDayNum(dateTo);
  if (dFrom === null || dTo === null || dTo < dFrom) return null;

  const spanDays = dTo - dFrom + 1;
  const prevTo = addDaysYMD(dateFrom, -1);
  const prevFrom = addDaysYMD(dateFrom, -spanDays);
  if (!prevFrom || !prevTo || prevFrom < dataMinDate) return null;

  const prevRows = filterRows(rawRows, prevFrom, prevTo, stores, categories, salespeople);
  return {
    from: prevFrom,
    to: prevTo,
    kpis: computeKpisOnly(prevRows),
  };
}

function buildDiscountBuckets(
  rawRateMap: Map<number, {pctTimes10: number; sales: number; discount: number; count: number}>,
): DiscountBucket[] {
  const entries = Array.from(rawRateMap.values()).sort((a, b) => a.pctTimes10 - b.pctTimes10);
  const under20: typeof entries = [];
  const over20: DiscountBucket = {label: '20%+', sales: 0, discount: 0, count: 0};

  for (const e of entries) {
    if (e.pctTimes10 >= 200) {
      over20.sales += e.sales;
      over20.discount += e.discount;
      over20.count += e.count;
    } else {
      under20.push(e);
    }
  }

  const buckets: DiscountBucket[] = [];
  if (under20.length <= 10) {
    for (const item of under20) {
      const pctNum = item.pctTimes10 / 10;
      const lbl = `${pctNum % 1 === 0 ? pctNum.toFixed(0) : pctNum.toFixed(1)}%`;
      buckets.push({
        label: lbl,
        sales: item.sales,
        discount: item.discount,
        count: item.count,
      });
    }
  } else {
    const bands = [
      {label: '0%', min: -Infinity, max: 0, sales: 0, discount: 0, count: 0},
      {label: '1%–5%', min: 0.0001, max: 50, sales: 0, discount: 0, count: 0},
      {label: '6%–10%', min: 50.0001, max: 100, sales: 0, discount: 0, count: 0},
      {label: '11%–15%', min: 100.0001, max: 150, sales: 0, discount: 0, count: 0},
      {label: '16%–19%', min: 150.0001, max: 199.9999, sales: 0, discount: 0, count: 0},
    ];
    for (const u of under20) {
      for (const b of bands) {
        if (u.pctTimes10 >= b.min && u.pctTimes10 <= b.max) {
          b.sales += u.sales;
          b.discount += u.discount;
          b.count += u.count;
          break;
        }
      }
    }
    for (const b of bands) {
      if (b.count > 0) buckets.push({label: b.label, sales: b.sales, discount: b.discount, count: b.count});
    }
  }

  if (over20.count > 0) buckets.push(over20);
  return buckets;
}

export function aggregateRows(rows: CleanSalesRow[]): AggregatedDashboardData {
  let totalSales = 0;
  let totalQty = 0;
  let totalGross = 0;
  let totalDiscount = 0;
  const orderSet = new Set<string>();

  const monthMap = new Map<string, {sales: number; quantity: number; orders: Set<string>}>();
  const catMap = new Map<string, {category: string; sales: number; quantity: number}>();
  const prodMap = new Map<string, {product: string; sales: number; quantity: number; orders: Set<string>}>();
  const storeMap = new Map<
    string,
    {store: string; province: string; netSales: number; grossSales: number; discountAmount: number; quantity: number}
  >();
  const spMap = new Map<
    string,
    {salesperson: string; totalSales: number; quantity: number; orders: Set<string>}
  >();
  const rawRateMap = new Map<
    number,
    {pctTimes10: number; sales: number; discount: number; count: number}
  >();

  let minYM = '';
  let maxYM = '';

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    totalSales += r.salesAmount;
    totalQty += r.quantity;
    totalGross += r.grossSales;
    totalDiscount += r.discountAmount;
    if (r.orderId) orderSet.add(r.orderId);

    if (r.ym) {
      if (!minYM || r.ym < minYM) minYM = r.ym;
      if (!maxYM || r.ym > maxYM) maxYM = r.ym;

      let mEntry = monthMap.get(r.ym);
      if (!mEntry) {
        mEntry = {sales: 0, quantity: 0, orders: new Set<string>()};
        monthMap.set(r.ym, mEntry);
      }
      mEntry.sales += r.salesAmount;
      mEntry.quantity += r.quantity;
      if (r.orderId) mEntry.orders.add(r.orderId);
    }

    let cEntry = catMap.get(r.category);
    if (!cEntry) {
      cEntry = {category: r.category, sales: 0, quantity: 0};
      catMap.set(r.category, cEntry);
    }
    cEntry.sales += r.salesAmount;
    cEntry.quantity += r.quantity;

    let pEntry = prodMap.get(r.product);
    if (!pEntry) {
      pEntry = {product: r.product, sales: 0, quantity: 0, orders: new Set<string>()};
      prodMap.set(r.product, pEntry);
    }
    pEntry.sales += r.salesAmount;
    pEntry.quantity += r.quantity;
    if (r.orderId) pEntry.orders.add(r.orderId);

    let sEntry = storeMap.get(r.store);
    if (!sEntry) {
      sEntry = {
        store: r.store,
        province: r.province,
        netSales: 0,
        grossSales: 0,
        discountAmount: 0,
        quantity: 0,
      };
      storeMap.set(r.store, sEntry);
    }
    sEntry.netSales += r.salesAmount;
    sEntry.grossSales += r.grossSales;
    sEntry.discountAmount += r.discountAmount;
    sEntry.quantity += r.quantity;

    let spEntry = spMap.get(r.salesperson);
    if (!spEntry) {
      spEntry = {salesperson: r.salesperson, totalSales: 0, quantity: 0, orders: new Set<string>()};
      spMap.set(r.salesperson, spEntry);
    }
    spEntry.totalSales += r.salesAmount;
    spEntry.quantity += r.quantity;
    if (r.orderId) spEntry.orders.add(r.orderId);

    const pctTimes10 = Math.round(r.discountRate * 1000);
    let dEntry = rawRateMap.get(pctTimes10);
    if (!dEntry) {
      dEntry = {pctTimes10, sales: 0, discount: 0, count: 0};
      rawRateMap.set(pctTimes10, dEntry);
    }
    dEntry.sales += r.salesAmount;
    dEntry.discount += r.discountAmount;
    dEntry.count += 1;
  }

  const ordersCount = orderSet.size;
  const kpis: KpiMetrics = {
    totalSales,
    totalQty,
    orders: ordersCount,
    aov: ordersCount > 0 ? totalSales / ordersCount : 0,
    totalDiscount,
    totalGross,
    discountPct: totalGross > 0 ? totalDiscount / totalGross : 0,
  };

  const monthly: MonthlyPoint[] = [];
  if (minYM && maxYM) {
    for (const ym of buildMonthSequence(minYM, maxYM)) {
      const found = monthMap.get(ym);
      monthly.push({
        ym,
        label: formatMonthLabel(ym),
        sales: found ? found.sales : 0,
        quantity: found ? found.quantity : 0,
        orders: found ? found.orders.size : 0,
      });
    }
  }

  const categories = Array.from(catMap.values()).sort((a, b) => b.sales - a.sales);
  const products = Array.from(prodMap.values())
    .map((p) => ({
      product: p.product,
      sales: p.sales,
      quantity: p.quantity,
      orders: p.orders.size,
    }))
    .sort((a, b) => b.sales - a.sales);

  const storesRaw = Array.from(storeMap.values()).sort((a, b) => b.netSales - a.netSales);
  const storeSum = storesRaw.reduce((acc, s) => acc + s.netSales, 0);
  const avgStoreSales = storesRaw.length > 0 ? storeSum / storesRaw.length : 0;
  const underThreshold = avgStoreSales * 0.8;

  const stores: StoreSummary[] = storesRaw.map((s) => {
    const pctOfAvg = avgStoreSales > 0 ? s.netSales / avgStoreSales : 1;
    return {
      store: s.store,
      province: s.province,
      netSales: s.netSales,
      grossSales: s.grossSales,
      discountAmount: s.discountAmount,
      discountPct: s.grossSales > 0 ? s.discountAmount / s.grossSales : 0,
      quantity: s.quantity,
      pctOfAvg,
      isUnderperforming: storesRaw.length > 1 && avgStoreSales > 0 && s.netSales < underThreshold,
    };
  });

  const discountBuckets = buildDiscountBuckets(rawRateMap);

  const salespeople: SalespersonSummary[] = Array.from(spMap.values())
    .map((sp) => {
      const ord = sp.orders.size;
      return {
        salesperson: sp.salesperson,
        totalSales: sp.totalSales,
        quantity: sp.quantity,
        orders: ord,
        aov: ord > 0 ? sp.totalSales / ord : 0,
        share: totalSales > 0 ? sp.totalSales / totalSales : 0,
        salesRank: 0,
      };
    })
    .sort((a, b) => b.totalSales - a.totalSales)
    .map((sp, idx) => ({...sp, salesRank: idx + 1}));

  return {
    kpis,
    monthly,
    categories,
    products,
    stores,
    avgStoreSales,
    underThreshold,
    discountBuckets,
    salespeople,
  };
}

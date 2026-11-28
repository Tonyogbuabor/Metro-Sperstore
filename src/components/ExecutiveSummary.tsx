import {ArrowRight, Printer} from 'lucide-react';
import {useMemo} from 'react';
import type {
  AggregatedDashboardData,
  CleanSalesRow,
  DataQualityInfo,
  DimensionKey,
  DimensionsIndex,
  FilterState,
  KpiMetrics,
} from '../types/sales';
import {
  formatCurrencyCompact,
  formatCurrencyFull,
  formatDisplayDate,
  formatInt,
  formatPct,
} from '../utils/formatters';

interface ExecutiveSummaryProps {
  agg: AggregatedDashboardData;
  filteredRows: CleanSalesRow[];
  prevKpis: KpiMetrics | null;
  filters: FilterState;
  quality: DataQualityInfo;
  dimensions: DimensionsIndex;
  dataMinDate: string;
  dataMaxDate: string;
  onNavigateToDashboard: () => void;
  onFocusStoreFilter: (dim: DimensionKey, value: string) => void;
}

interface Recommendation {
  id: string;
  priority: 'High' | 'Medium' | 'Low';
  area: string;
  owner: string;
  title: string;
  finding: string;
  action: string;
  impact: string;
  filterTarget?: {dim: DimensionKey; value: string};
}

export function ExecutiveSummary({
  agg,
  filteredRows,
  prevKpis,
  filters,
  quality,
  dimensions,
  dataMinDate,
  dataMaxDate,
  onNavigateToDashboard,
  onFocusStoreFilter,
}: ExecutiveSummaryProps) {
  const analysis = useMemo(() => {
    const {kpis, monthly, categories, products, stores, avgStoreSales, underThreshold, discountBuckets, salespeople} = agg;

    // Monthly momentum: peak vs trough & latest vs prior month
    const nonZeroMonths = monthly.filter((m) => m.sales > 0);
    const peakMonth = nonZeroMonths.reduce(
      (best, m) => (m.sales > best.sales ? m : best),
      nonZeroMonths[0] ?? {ym: '', label: '—', sales: 0, quantity: 0, orders: 0},
    );
    const troughMonth = nonZeroMonths.reduce(
      (low, m) => (m.sales < low.sales ? m : low),
      nonZeroMonths[0] ?? {ym: '', label: '—', sales: 0, quantity: 0, orders: 0},
    );

    const latestMonth = monthly.length > 0 ? monthly[monthly.length - 1] : null;
    const prevMonth = monthly.length > 1 ? monthly[monthly.length - 2] : null;
    const momChange =
      latestMonth && prevMonth && prevMonth.sales > 0
        ? (latestMonth.sales - prevMonth.sales) / prevMonth.sales
        : null;

    // Store insights
    const topStore = stores[0] ?? null;
    const bottomStore = stores.length > 0 ? stores[stores.length - 1] : null;
    const underperforming = stores.filter((s) => s.isUnderperforming);
    const gapTo80Pct = underperforming.reduce(
      (sum, s) => sum + Math.max(0, underThreshold - s.netSales),
      0,
    );

    // Discount insights
    const highestDiscStore = stores.reduce(
      (max, s) => (s.discountPct > max.discountPct ? s : max),
      stores[0] ?? {
        store: '—',
        province: '',
        netSales: 0,
        grossSales: 0,
        discountAmount: 0,
        discountPct: 0,
        quantity: 0,
        pctOfAvg: 1,
        isUnderperforming: false,
      },
    );

    let fullPriceSales = 0;
    let discountedSales = 0;
    let discountedTxCount = 0;
    for (let i = 0; i < filteredRows.length; i++) {
      const r = filteredRows[i];
      if (r.discountRate > 0 || r.discountAmount > 0) {
        discountedSales += r.salesAmount;
        discountedTxCount += 1;
      } else {
        fullPriceSales += r.salesAmount;
      }
    }
    const discountedTxShare = filteredRows.length > 0 ? discountedTxCount / filteredRows.length : 0;
    const onePctGrossSavings = kpis.totalGross * 0.01;

    // Category & Product insights
    const topCat = categories[0] ?? null;
    const topCatShare = topCat && kpis.totalSales > 0 ? topCat.sales / kpis.totalSales : 0;
    const top2CatSales = (categories[0]?.sales ?? 0) + (categories[1]?.sales ?? 0);
    const top2CatShare = kpis.totalSales > 0 ? top2CatSales / kpis.totalSales : 0;

    const topProduct = products[0] ?? null;
    const bottom10Products = products.slice(-10);
    const bottom10Sales = bottom10Products.reduce((sum, p) => sum + p.sales, 0);
    const bottom10Share = kpis.totalSales > 0 ? bottom10Sales / kpis.totalSales : 0;

    // Salesperson insights
    const topRep = salespeople[0] ?? null;
    const bottomRep = salespeople.length > 1 ? salespeople[salespeople.length - 1] : null;
    const avgRepSales = salespeople.length > 0 ? kpis.totalSales / salespeople.length : 0;
    const highestAovRep = salespeople.reduce(
      (best, sp) => (sp.aov > best.aov ? sp : best),
      salespeople[0] ?? {
        salesperson: '—',
        totalSales: 0,
        quantity: 0,
        orders: 0,
        aov: 0,
        share: 0,
        salesRank: 1,
      },
    );

    // High-discount bucket (15% or 20%+)
    const heavyDiscountBucket = discountBuckets.find((b) => b.label.startsWith('20%')) ??
      discountBuckets[discountBuckets.length - 1] ?? null;

    // Build data-driven actionable recommendations
    const recs: Recommendation[] = [];

    // 1. Store turnaround or benchmark lift
    if (underperforming.length > 0) {
      const names = underperforming.map((s) => `${s.store} (${formatPct(s.pctOfAvg, 0)})`).join(', ');
      recs.push({
        id: 'store-underperforming',
        priority: 'High',
        area: 'Store Network',
        owner: 'Regional Store Operations',
        title: `Launch targeted turnaround plan for ${underperforming.length} underperforming ${underperforming.length === 1 ? 'store' : 'stores'}`,
        finding: `${names} ${underperforming.length === 1 ? 'is' : 'are'} trailing below the 80% network threshold (${formatCurrencyFull(underThreshold)} vs store average ${formatCurrencyFull(avgStoreSales)}).`,
        action: `Audit store-level foot traffic, stock availability on top-10 products, and local promotions at ${underperforming[0].store}; pair store managers with ${topStore ? topStore.store : 'top-performing'} leadership for weekly operational reviews.`,
        impact: `Closing the gap to the 80% benchmark unlocks ${formatCurrencyFull(gapTo80Pct)} in incremental net sales.`,
        filterTarget: {dim: 'stores', value: underperforming[0].store},
      });
    } else if (stores.length > 1 && topStore && bottomStore) {
      recs.push({
        id: 'store-benchmark',
        priority: 'Low',
        area: 'Store Network',
        owner: 'Regional Store Operations',
        title: `Lift lowest-volume store (${bottomStore.store}) toward top-quartile pace`,
        finding: `All ${stores.length} stores in the current filter meet or exceed 80% of the store average (${formatCurrencyFull(avgStoreSales)}), though ${bottomStore.store} (${formatCurrencyFull(bottomStore.netSales)}) trails ${topStore.store} (${formatCurrencyFull(topStore.netSales)}).`,
        action: `Replicate ${topStore.store}'s top category assortment and merchandising cadence at ${bottomStore.store} to narrow the regional performance spread.`,
        impact: `Lifting ${bottomStore.store} to the network average adds ${formatCurrencyFull(Math.max(0, avgStoreSales - bottomStore.netSales))} in net sales.`,
        filterTarget: {dim: 'stores', value: bottomStore.store},
      });
    }

    // 2. Discount governance
    if (kpis.discountPct >= 0.06 || highestDiscStore.discountPct >= 0.08) {
      const bucketNote =
        heavyDiscountBucket && heavyDiscountBucket.discount > 0
          ? ` The "${heavyDiscountBucket.label}" tier alone accounts for ${formatCurrencyFull(heavyDiscountBucket.discount)} in discounts across ${formatInt(heavyDiscountBucket.count)} transactions.`
          : '';
      recs.push({
        id: 'discount-governance',
        priority: kpis.discountPct >= 0.08 || highestDiscStore.discountPct >= 0.1 ? 'High' : 'Medium',
        area: 'Pricing & Margin',
        owner: 'Merchandising & Pricing Lead',
        title: `Tighten discount guardrails, starting with ${highestDiscStore.store}`,
        finding: `Discounts reduced gross revenue by ${formatCurrencyFull(kpis.totalDiscount)} (${formatPct(kpis.discountPct, 2)} of gross), affecting ${formatPct(discountedTxShare, 1)} of transactions. ${highestDiscStore.store} shows the highest discount rate at ${formatPct(highestDiscStore.discountPct, 2)} (${formatCurrencyFull(highestDiscStore.discountAmount)}).${bucketNote}`,
        action: `Require manager approval for discounts of 15%+ on core high-demand categories and shift blanket markdowns toward volume-bundle thresholds to protect order value.`,
        impact: `Each 1.0 percentage-point reduction in overall discount rate preserves ${formatCurrencyFull(onePctGrossSavings)} in net revenue.`,
        filterTarget: {dim: 'stores', value: highestDiscStore.store},
      });
    } else {
      recs.push({
        id: 'discount-leverage',
        priority: 'Low',
        area: 'Pricing & Margin',
        owner: 'Merchandising & Pricing Lead',
        title: 'Preserve disciplined discounting while deploying targeted basket builders',
        finding: `Overall discounting is controlled at ${formatPct(kpis.discountPct, 2)} of gross (${formatCurrencyFull(kpis.totalDiscount)}), with ${formatCurrencyFull(fullPriceSales)} sold at full price.`,
        action: `Maintain current markdown caps and reserve promotional tiers strictly for slow-moving SKUs and multi-unit bundles.`,
        impact: `Protects net margin while keeping ${formatCurrencyFull(onePctGrossSavings)} per 1% gross margin point intact.`,
      });
    }

    // 3. Category & SKU optimization
    if (topCat && products.length >= 10) {
      recs.push({
        id: 'category-sku-mix',
        priority: top2CatShare >= 0.55 ? 'Medium' : 'Low',
        area: 'Assortment & Inventory',
        owner: 'Category Management',
        title: `Diversify beyond ${topCat.category} and rationalize bottom-tail SKUs`,
        finding: `${topCat.category} drives ${formatPct(topCatShare, 1)} of net sales (${formatCurrencyFull(topCat.sales)}), and the top 2 categories account for ${formatPct(top2CatShare, 1)}. Meanwhile, the bottom 10 products contribute only ${formatPct(bottom10Share, 1)} (${formatCurrencyFull(bottom10Sales)}).`,
        action: `Run cross-sell bundles pairing ${topProduct ? topProduct.product : 'top-selling items'} with under-indexed categories, and review the bottom 10 SKUs for clearance or shelf reallocation.`,
        impact: `Frees working capital from low-turn inventory while increasing multi-category basket size above ${formatCurrencyFull(kpis.aov)} AOV.`,
        filterTarget: {dim: 'categories', value: topCat.category},
      });
    }

    // 4. Salesperson coaching & AOV uplift
    if (topRep && bottomRep && salespeople.length > 1) {
      const aovGap = highestAovRep.aov - kpis.aov;
      recs.push({
        id: 'salesperson-enablement',
        priority: topRep.totalSales > avgRepSales * 1.35 ? 'High' : 'Medium',
        area: 'Sales Force Effectiveness',
        owner: 'Sales & Store Leadership',
        title: `Close the sales & AOV gap between ${topRep.salesperson} and team average`,
        finding: `${topRep.salesperson} leads with ${formatCurrencyFull(topRep.totalSales)} (${formatPct(topRep.share, 1)} of total sales across ${formatInt(topRep.orders)} orders), whereas ${bottomRep.salesperson} generated ${formatCurrencyFull(bottomRep.totalSales)}. ${highestAovRep.salesperson} achieves the highest AOV at ${formatCurrencyFull(highestAovRep.aov)} (${formatCurrencyFull(aovGap)} above overall AOV).`,
        action: `Standardize add-on attachment scripts used by ${highestAovRep.salesperson} and set bi-weekly coaching milestones for reps trailing the ${formatCurrencyFull(avgRepSales)} per-rep sales average.`,
        impact: `Raising team AOV by 5% across ${formatInt(kpis.orders)} orders adds ${formatCurrencyFull(kpis.totalSales * 0.05)} in net revenue.`,
        filterTarget: {dim: 'salespeople', value: bottomRep.salesperson},
      });
    }

    // 5. Seasonality & demand planning
    if (nonZeroMonths.length >= 2 && peakMonth.sales > 0) {
      const swingRatio = troughMonth.sales > 0 ? peakMonth.sales / troughMonth.sales : 0;
      const momText =
        momChange !== null && latestMonth && prevMonth
          ? ` Latest month (${latestMonth.label}) is ${momChange >= 0 ? '+' : ''}${formatPct(momChange, 1)} vs ${prevMonth.label}.`
          : '';
      recs.push({
        id: 'seasonality-planning',
        priority: swingRatio >= 1.5 ? 'Medium' : 'Low',
        area: 'Demand Planning',
        owner: 'Supply Chain & Marketing',
        title: `Align staffing and campaigns around ${peakMonth.label} peak vs ${troughMonth.label} trough`,
        finding: `Monthly net sales peaked in ${peakMonth.label} (${formatCurrencyFull(peakMonth.sales)}) and dipped in ${troughMonth.label} (${formatCurrencyFull(troughMonth.sales)})${swingRatio > 0 ? ` — a ${swingRatio.toFixed(1)}x spread` : ''}.${momText}`,
        action: `Pre-stage inventory and labour ahead of peak-month surges and schedule targeted loyalty or bundle offers during historically softer months to smooth cash flow.`,
        impact: `Lifting trough-month volume by 15% recovers ${formatCurrencyFull(troughMonth.sales * 0.15)} per soft month.`,
      });
    }

    // 6. Data quality audit if discrepancies exist
    if (quality.mismatchCount > 0) {
      recs.push({
        id: 'data-reconciliation',
        priority: 'High',
        area: 'Data Governance',
        owner: 'Finance & Systems',
        title: `Resolve ${formatInt(quality.mismatchCount)} transaction pricing discrepancies in source sheet`,
        finding: `${formatInt(quality.mismatchCount)} row(s) show grossSales − discountAmount differing from salesAmount by more than $0.01.`,
        action: `Audit POS export formulas in the Sales_Transactions tab for rounding or manual price overrides so financial reporting reconciles cleanly.`,
        impact: `Eliminates reconciliation variance across ${formatInt(quality.rowCount)} total ledger records.`,
      });
    }

    return {
      peakMonth,
      troughMonth,
      latestMonth,
      momChange,
      topStore,
      bottomStore,
      underperforming,
      gapTo80Pct,
      highestDiscStore,
      fullPriceSales,
      discountedSales,
      discountedTxShare,
      onePctGrossSavings,
      topCat,
      topCatShare,
      top2CatShare,
      topProduct,
      bottom10Sales,
      bottom10Share,
      topRep,
      bottomRep,
      avgRepSales,
      highestAovRep,
      recs,
    };
  }, [agg, filteredRows, quality.mismatchCount, quality.rowCount]);

  const activePeriodLabel =
    filters.dateFrom && filters.dateTo
      ? `${formatDisplayDate(filters.dateFrom)} – ${formatDisplayDate(filters.dateTo)}`
      : `${formatDisplayDate(dataMinDate)} – ${formatDisplayDate(dataMaxDate)}`;

  const isFiltered =
    filters.dateFrom !== dataMinDate ||
    filters.dateTo !== dataMaxDate ||
    filters.stores !== null ||
    filters.categories !== null ||
    filters.salespeople !== null;

  const priorityOrder = {High: 0, Medium: 1, Low: 2};
  const sortedRecs = useMemo(
    () => [...analysis.recs].sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]),
    [analysis.recs],
  );

  return (
    <div className="space-y-5">
      {/* Executive Report Header Banner */}
      <section className="rounded-[14px] border border-green-200 bg-gradient-to-b from-green-50/70 to-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>Executive Report</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{activePeriodLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {isFiltered ? 'Filtered Scope' : 'Full Dataset Scope'} ({formatInt(filteredRows.length)}{' '}
                transactions)
              </span>
            </div>
            <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
              Overall Business Performance &amp; Strategic Brief
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Across <strong className="tabular-nums">{formatInt(agg.kpis.orders)}</strong> distinct
              orders and <strong className="tabular-nums">{formatInt(agg.kpis.totalQty)}</strong>{' '}
              units sold, Metro Superstore generated{' '}
              <strong className="tabular-nums text-green-800">
                {formatCurrencyFull(agg.kpis.totalSales)}
              </strong>{' '}
              in net sales (AOV <strong className="tabular-nums">{formatCurrencyFull(agg.kpis.aov)}</strong>)
              after{' '}
              <strong className="tabular-nums">
                {formatCurrencyFull(agg.kpis.totalDiscount)}
              </strong>{' '}
              in customer discounts ({formatPct(agg.kpis.discountPct, 2)} of{' '}
              {formatCurrencyFull(agg.kpis.totalGross)} gross revenue).
              {prevKpis && prevKpis.totalSales > 0 && (
                <>
                  {' '}
                  Net sales are{' '}
                  <strong className="tabular-nums">
                    {agg.kpis.totalSales >= prevKpis.totalSales ? '+' : ''}
                    {formatPct((agg.kpis.totalSales - prevKpis.totalSales) / prevKpis.totalSales, 1)}
                  </strong>{' '}
                  compared to the prior equal-length period.
                </>
              )}
              {analysis.underperforming.length > 0
                ? ` ${analysis.underperforming.length} ${
                    analysis.underperforming.length === 1 ? 'store is' : 'stores are'
                  } currently performing below 80% of the network store average, representing ${formatCurrencyFull(
                    analysis.gapTo80Pct,
                  )} in recoverable sales.`
                : ' All active stores are performing at or above 80% of the network average.'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-green-200 hover:bg-green-50 hover:text-green-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Brief
            </button>
            <button
              type="button"
              onClick={onNavigateToDashboard}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-green-700 px-3.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-green-800"
            >
              <span>Explore Charts</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* High-level Snapshot Strip */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-green-200/80 pt-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <div className="text-[11.5px] font-medium text-slate-500">Net Sales</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-green-800">
              {formatCurrencyCompact(agg.kpis.totalSales)}
            </div>
            <div className="tabular-nums text-[11px] text-slate-500">
              {formatCurrencyFull(agg.kpis.totalSales)}
            </div>
          </div>
          <div>
            <div className="text-[11.5px] font-medium text-slate-500">Orders &amp; Units</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-slate-900">
              {formatInt(agg.kpis.orders)}
            </div>
            <div className="tabular-nums text-[11px] text-slate-500">
              {formatInt(agg.kpis.totalQty)} units sold
            </div>
          </div>
          <div>
            <div className="text-[11.5px] font-medium text-slate-500">Avg Order Value</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-slate-900">
              {formatCurrencyFull(agg.kpis.aov)}
            </div>
            <div className="text-[11px] text-slate-500">Net per distinct order</div>
          </div>
          <div>
            <div className="text-[11.5px] font-medium text-slate-500">Discount Rate</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-slate-900">
              {formatPct(agg.kpis.discountPct, 2)}
            </div>
            <div className="tabular-nums text-[11px] text-slate-500">
              {formatCurrencyFull(agg.kpis.totalDiscount)} total
            </div>
          </div>
          <div>
            <div className="text-[11.5px] font-medium text-slate-500">Top Store</div>
            <div className="mt-0.5 truncate text-lg font-bold text-slate-900">
              {analysis.topStore?.store ?? '—'}
            </div>
            <div className="tabular-nums text-[11px] text-slate-500">
              {analysis.topStore ? formatCurrencyFull(analysis.topStore.netSales) : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11.5px] font-medium text-slate-500">Top Salesperson</div>
            <div className="mt-0.5 truncate text-lg font-bold text-slate-900">
              {analysis.topRep?.salesperson ?? '—'}
            </div>
            <div className="tabular-nums text-[11px] text-slate-500">
              {analysis.topRep ? formatCurrencyFull(analysis.topRep.totalSales) : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* 4 Diagnostic Pillars */}
      <section aria-label="Report summary pillars" className="grid grid-cols-12 gap-4">
        {/* Store Network Health */}
        <article className="col-span-12 flex flex-col justify-between rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs md:col-span-6 xl:col-span-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Store Network Health</h3>
            <p className="mt-1 text-xs text-slate-500">
              {agg.stores.length} active {agg.stores.length === 1 ? 'store' : 'stores'} · avg{' '}
              <span className="tabular-nums font-medium text-slate-700">
                {formatCurrencyFull(agg.avgStoreSales)}
              </span>
            </p>
            <dl className="mt-3.5 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">On Target (&ge;80% avg)</dt>
                <dd className="tabular-nums font-semibold text-green-700">
                  {agg.stores.length - analysis.underperforming.length} stores
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Underperforming (&lt;80%)</dt>
                <dd
                  className={`tabular-nums font-semibold ${
                    analysis.underperforming.length > 0 ? 'text-red-600' : 'text-slate-700'
                  }`}
                >
                  {analysis.underperforming.length} stores
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Gap to 80% Benchmark</dt>
                <dd className="tabular-nums font-semibold text-slate-900">
                  {formatCurrencyFull(analysis.gapTo80Pct)}
                </dd>
              </div>
            </dl>
          </div>
        </article>

        {/* Discount & Margin Impact */}
        <article className="col-span-12 flex flex-col justify-between rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs md:col-span-6 xl:col-span-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Discount &amp; Margin Impact</h3>
            <p className="mt-1 text-xs text-slate-500">
              <span className="tabular-nums font-medium text-slate-700">
                {formatPct(analysis.discountedTxShare, 1)}
              </span>{' '}
              of orders included a discount
            </p>
            <dl className="mt-3.5 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Full-Price Net Sales</dt>
                <dd className="tabular-nums font-semibold text-slate-900">
                  {formatCurrencyFull(analysis.fullPriceSales)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Discounted Net Sales</dt>
                <dd className="tabular-nums font-semibold text-slate-900">
                  {formatCurrencyFull(analysis.discountedSales)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Highest Disc. Store</dt>
                <dd className="tabular-nums font-semibold text-amber-700">
                  {analysis.highestDiscStore.store} ({formatPct(analysis.highestDiscStore.discountPct, 1)})
                </dd>
              </div>
            </dl>
          </div>
        </article>

        {/* Category & Product Mix */}
        <article className="col-span-12 flex flex-col justify-between rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs md:col-span-6 xl:col-span-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Category &amp; Product Mix</h3>
            <p className="mt-1 text-xs text-slate-500">
              {agg.categories.length} categories · {agg.products.length} active products
            </p>
            <dl className="mt-3.5 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Leading Category</dt>
                <dd className="tabular-nums truncate font-semibold text-slate-900">
                  {analysis.topCat?.category ?? '—'} ({formatPct(analysis.topCatShare, 1)})
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Top 2 Concentration</dt>
                <dd className="tabular-nums font-semibold text-slate-900">
                  {formatPct(analysis.top2CatShare, 1)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">#1 Product</dt>
                <dd className="truncate font-semibold text-green-700" title={analysis.topProduct?.product}>
                  {analysis.topProduct?.product ?? '—'}
                </dd>
              </div>
            </dl>
          </div>
        </article>

        {/* Team & Seasonality */}
        <article className="col-span-12 flex flex-col justify-between rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs md:col-span-6 xl:col-span-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Sales Team &amp; Cadence</h3>
            <p className="mt-1 text-xs text-slate-500">
              {agg.salespeople.length} salespeople · avg{' '}
              <span className="tabular-nums font-medium text-slate-700">
                {formatCurrencyFull(analysis.avgRepSales)}
              </span>
            </p>
            <dl className="mt-3.5 space-y-2 border-t border-slate-100 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Highest AOV Rep</dt>
                <dd className="tabular-nums truncate font-semibold text-slate-900">
                  {analysis.highestAovRep.salesperson} ({formatCurrencyFull(analysis.highestAovRep.aov)})
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Peak Month</dt>
                <dd className="tabular-nums font-semibold text-green-700">
                  {analysis.peakMonth.label} ({formatCurrencyCompact(analysis.peakMonth.sales)})
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Lowest Month</dt>
                <dd className="tabular-nums font-semibold text-slate-700">
                  {analysis.troughMonth.label} ({formatCurrencyCompact(analysis.troughMonth.sales)})
                </dd>
              </div>
            </dl>
          </div>
        </article>
      </section>

      {/* Actionable Stakeholder Recommendations */}
      <section className="rounded-[14px] border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Actionable Recommendations for Stakeholders
            </h2>
            <p className="text-xs text-slate-500">
              Prioritized initiatives derived directly from the active dataset ({dimensions.stores.length} stores,{' '}
              {dimensions.categories.length} categories, {dimensions.salespeople.length} salespeople)
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {sortedRecs.map((rec, idx) => {
            const priorityStyle =
              rec.priority === 'High'
                ? 'text-red-700 bg-red-50 border-red-200'
                : rec.priority === 'Medium'
                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                  : 'text-green-800 bg-green-50 border-green-200';

            return (
              <div key={rec.id} className="py-4 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityStyle}`}
                      >
                        {rec.priority} Priority
                      </span>
                      <span className="font-semibold text-slate-700">{rec.area}</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-500">Owner: {rec.owner}</span>
                    </div>
                    <h3 className="mt-1.5 text-[14.5px] font-semibold text-slate-900">
                      0{idx + 1}. {rec.title}
                    </h3>
                  </div>

                  {rec.filterTarget && (
                    <button
                      type="button"
                      onClick={() => {
                        onFocusStoreFilter(rec.filterTarget!.dim, rec.filterTarget!.value);
                        onNavigateToDashboard();
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-green-700 whitespace-nowrap transition-colors hover:border-green-200 hover:bg-green-50 print:hidden"
                    >
                      <span>Inspect {rec.filterTarget.value}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-3 text-[13px] leading-relaxed md:grid-cols-3">
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-500">
                      Evidence
                    </div>
                    <p className="mt-0.5 text-slate-700">{rec.finding}</p>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-500">
                      Recommended Action
                    </div>
                    <p className="mt-0.5 text-slate-800">{rec.action}</p>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-500">
                      Quantified Impact
                    </div>
                    <p className="mt-0.5 font-medium text-green-800">{rec.impact}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

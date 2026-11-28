import Chart from 'chart.js/auto';
import {useEffect, useMemo, useRef, useState} from 'react';
import type {
  AggregatedDashboardData,
  DataQualityInfo,
  DimensionKey,
  DimensionsIndex,
  ProductMode,
  SortConfig,
  TrendMode,
} from '../types/sales';
import {
  formatCompactNum,
  formatCurrencyCompact,
  formatCurrencyFull,
  formatDisplayDate,
  formatInt,
  formatPct,
} from '../utils/formatters';

interface ChartsGridProps {
  agg: AggregatedDashboardData;
  activeStores: Set<string> | null;
  activeSalespeople: Set<string> | null;
  quality: DataQualityInfo;
  dimensions: DimensionsIndex;
  dataMinDate: string;
  dataMaxDate: string;
  onToggleCrossFilter: (dim: DimensionKey, value: string) => void;
}

const CHART_PALETTE = [
  '#15803d',
  '#22c55e',
  '#0d9488',
  '#84cc16',
  '#10b981',
  '#0284c7',
  '#f59e0b',
  '#65a30d',
  '#14b8a6',
  '#4ade80',
];

type StoreSortKey = 'store' | 'grossSales' | 'discountAmount' | 'discountPct' | 'netSales';
type SpSortKey = 'salesperson' | 'totalSales' | 'quantity' | 'orders' | 'aov' | 'share';

function sortList<T>(items: T[], sort: SortConfig<keyof T & string>): T[] {
  const mult = sort.dir === 'asc' ? 1 : -1;
  return items.slice().sort((a, b) => {
    const va = a[sort.key];
    const vb = b[sort.key];
    if (typeof va === 'string' && typeof vb === 'string') {
      return va.localeCompare(vb) * mult;
    }
    return ((Number(va) || 0) - (Number(vb) || 0)) * mult;
  });
}

export function ChartsGrid({
  agg,
  activeStores,
  activeSalespeople,
  quality,
  dimensions,
  dataMinDate,
  dataMaxDate,
  onToggleCrossFilter,
}: ChartsGridProps) {
  const [trendMode, setTrendMode] = useState<TrendMode>('salesQty');
  const [productMode, setProductMode] = useState<ProductMode>('top');
  const [discountSort, setDiscountSort] = useState<SortConfig<StoreSortKey>>({
    key: 'discountPct',
    dir: 'desc',
  });
  const [spSort, setSpSort] = useState<SortConfig<SpSortKey>>({
    key: 'totalSales',
    dir: 'desc',
  });

  const trendCanvasRef = useRef<HTMLCanvasElement>(null);
  const categoryCanvasRef = useRef<HTMLCanvasElement>(null);
  const storeCanvasRef = useRef<HTMLCanvasElement>(null);
  const productCanvasRef = useRef<HTMLCanvasElement>(null);
  const discountCanvasRef = useRef<HTMLCanvasElement>(null);

  const crossFilterRef = useRef(onToggleCrossFilter);
  crossFilterRef.current = onToggleCrossFilter;

  // 1. Sales Trend by Month Chart
  useEffect(() => {
    const canvas = trendCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
    Chart.defaults.color = '#64748b';

    const monthly = agg.monthly;
    const labels = monthly.map((m) => m.label);
    const datasets: Chart['data']['datasets'] = [];
    const scales: Record<string, unknown> = {
      x: {
        grid: {display: false},
        ticks: {maxRotation: 0, autoSkip: true, maxTicksLimit: 12, font: {size: 11}},
      },
    };

    if (trendMode === 'salesQty') {
      datasets.push({
        label: 'Total Sales (CAD)',
        data: monthly.map((m) => m.sales),
        borderColor: '#15803d',
        backgroundColor: 'rgba(22, 163, 74, 0.12)',
        fill: true,
        tension: 0.25,
        borderWidth: 2.2,
        pointRadius: monthly.length > 24 ? 2 : 3.5,
        pointHoverRadius: 5,
        yAxisID: 'y',
      });
      datasets.push({
        label: 'Quantity',
        data: monthly.map((m) => m.quantity),
        borderColor: '#0d9488',
        backgroundColor: 'transparent',
        borderDash: [5, 4],
        fill: false,
        tension: 0.25,
        borderWidth: 2,
        pointRadius: monthly.length > 24 ? 1.5 : 3,
        pointHoverRadius: 5,
        yAxisID: 'y1',
      });
      scales.y = {
        type: 'linear',
        position: 'left',
        beginAtZero: true,
        grid: {color: '#f1f5f9'},
        ticks: {font: {size: 11}, callback: (v: number | string) => formatCurrencyCompact(Number(v))},
      };
      scales.y1 = {
        type: 'linear',
        position: 'right',
        beginAtZero: true,
        grid: {drawOnChartArea: false},
        ticks: {font: {size: 11}, callback: (v: number | string) => formatCompactNum(Number(v))},
      };
    } else if (trendMode === 'sales') {
      datasets.push({
        label: 'Total Sales (CAD)',
        data: monthly.map((m) => m.sales),
        borderColor: '#15803d',
        backgroundColor: 'rgba(22, 163, 74, 0.14)',
        fill: true,
        tension: 0.25,
        borderWidth: 2.2,
        pointRadius: 3.5,
      });
      scales.y = {
        beginAtZero: true,
        grid: {color: '#f1f5f9'},
        ticks: {font: {size: 11}, callback: (v: number | string) => formatCurrencyCompact(Number(v))},
      };
    } else if (trendMode === 'quantity') {
      datasets.push({
        label: 'Total Quantity',
        data: monthly.map((m) => m.quantity),
        borderColor: '#0d9488',
        backgroundColor: 'rgba(13, 148, 136, 0.12)',
        fill: true,
        tension: 0.25,
        borderWidth: 2.2,
        pointRadius: 3.5,
      });
      scales.y = {
        beginAtZero: true,
        grid: {color: '#f1f5f9'},
        ticks: {font: {size: 11}, callback: (v: number | string) => formatCompactNum(Number(v))},
      };
    } else {
      datasets.push({
        label: 'Orders',
        data: monthly.map((m) => m.orders),
        borderColor: '#65a30d',
        backgroundColor: 'rgba(101, 163, 13, 0.12)',
        fill: true,
        tension: 0.25,
        borderWidth: 2.2,
        pointRadius: 3.5,
      });
      scales.y = {
        beginAtZero: true,
        grid: {color: '#f1f5f9'},
        ticks: {font: {size: 11}, precision: 0},
      };
    }

    const chart = new Chart(ctx, {
      type: 'line',
      data: {labels, datasets},
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {mode: 'index', intersect: false},
        plugins: {
          legend: {
            display: trendMode === 'salesQty',
            position: 'top',
            align: 'end',
            labels: {boxWidth: 12, font: {size: 11.5}},
          },
          tooltip: {
            callbacks: {
              label: () => '',
              afterBody: (items) => {
                if (!items.length) return [];
                const m = monthly[items[0].dataIndex];
                if (!m) return [];
                return [
                  `Full Sales: ${formatCurrencyFull(m.sales)}`,
                  `Quantity: ${formatInt(m.quantity)}`,
                  `Orders: ${formatInt(m.orders)}`,
                ];
              },
            },
          },
        },
        scales: scales as Chart['options']['scales'],
      },
    });

    return () => chart.destroy();
  }, [agg.monthly, trendMode]);

  // 2. Sales by Category Doughnut
  useEffect(() => {
    const canvas = categoryCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cats = agg.categories;
    const colors = cats.map((_, idx) => CHART_PALETTE[idx % CHART_PALETTE.length]);

    const chart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: cats.map((c) => c.category),
        datasets: [
          {
            data: cats.map((c) => c.sales),
            backgroundColor: colors,
            borderColor: '#ffffff',
            borderWidth: 2,
            hoverOffset: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        onClick: (_evt, elements) => {
          if (elements.length > 0) {
            const c = cats[elements[0].index];
            if (c) crossFilterRef.current('categories', c.category);
          }
        },
        onHover: (evt, elements) => {
          const target = evt.native?.target as HTMLElement | null;
          if (target) target.style.cursor = elements.length ? 'pointer' : 'default';
        },
        plugins: {
          legend: {display: false},
          tooltip: {
            callbacks: {
              label: (item) => {
                const c = cats[item.dataIndex];
                const share = agg.kpis.totalSales > 0 ? c.sales / agg.kpis.totalSales : 0;
                return `${c.category}: ${formatCurrencyFull(c.sales)} (${formatPct(share, 1)})`;
              },
            },
          },
        },
      },
    });

    return () => chart.destroy();
  }, [agg.categories, agg.kpis.totalSales]);

  // 3. Sales by Store (with <80% threshold plugin)
  useEffect(() => {
    const canvas = storeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stores = agg.stores;
    const underThreshold = agg.underThreshold;

    const barColors = stores.map((s) => {
      if (!s.isUnderperforming) return '#16a34a';
      return s.pctOfAvg < 0.65 ? '#dc2626' : '#f59e0b';
    });

    const thresholdPlugin = {
      id: 'storeThresholdLine',
      afterDatasetsDraw: (chart: Chart) => {
        if (stores.length <= 1 || !underThreshold) return;
        const xScale = chart.scales.x;
        const yScale = chart.scales.y;
        if (!xScale || !yScale) return;
        const xPos = xScale.getPixelForValue(underThreshold);
        if (xPos < xScale.left || xPos > xScale.right) return;

        const c = chart.ctx;
        c.save();
        c.beginPath();
        c.setLineDash([4, 4]);
        c.strokeStyle = '#dc2626';
        c.lineWidth = 1.5;
        c.moveTo(xPos, yScale.top);
        c.lineTo(xPos, yScale.bottom);
        c.stroke();
        c.fillStyle = '#dc2626';
        c.font = '600 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
        c.textAlign = 'left';
        c.fillText('80% avg', Math.min(xPos + 4, xScale.right - 46), yScale.top + 11);
        c.restore();
      },
    };

    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: stores.map((s) => s.store),
        datasets: [
          {
            label: 'Net Sales',
            data: stores.map((s) => s.netSales),
            backgroundColor: barColors,
            borderRadius: 5,
            barPercentage: 0.72,
          },
        ],
      },
      plugins: [thresholdPlugin],
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_evt, elements) => {
          if (elements.length > 0) {
            const s = stores[elements[0].index];
            if (s) crossFilterRef.current('stores', s.store);
          }
        },
        onHover: (evt, elements) => {
          const target = evt.native?.target as HTMLElement | null;
          if (target) target.style.cursor = elements.length ? 'pointer' : 'default';
        },
        plugins: {
          legend: {display: false},
          tooltip: {
            callbacks: {
              label: (item) => {
                const s = stores[item.dataIndex];
                const vsAvg = `${formatPct(s.pctOfAvg, 1)} of store avg`;
                return [
                  `Net Sales: ${formatCurrencyFull(s.netSales)}`,
                  `${vsAvg}${s.isUnderperforming ? ' (Underperforming)' : ''}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: {color: '#f1f5f9'},
            ticks: {
              font: {size: 11},
              callback: (v: number | string) => formatCurrencyCompact(Number(v)),
            },
          },
          y: {
            grid: {display: false},
            ticks: {font: {size: 11.5}},
          },
        },
      },
    });

    return () => chart.destroy();
  }, [agg.stores, agg.underThreshold]);

  // 4. Sales by Product (Top 10 / Bottom 10)
  useEffect(() => {
    const canvas = productCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isBottom = productMode === 'bottom';
    const slice = isBottom ? agg.products.slice(-10).reverse() : agg.products.slice(0, 10);

    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: slice.map((p) => (p.product.length > 26 ? `${p.product.slice(0, 24)}…` : p.product)),
        datasets: [
          {
            label: 'Net Sales',
            data: slice.map((p) => p.sales),
            backgroundColor: isBottom ? '#0d9488' : '#15803d',
            borderRadius: 5,
            barPercentage: 0.72,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {display: false},
          tooltip: {
            callbacks: {
              title: (items) => {
                const p = slice[items[0].dataIndex];
                return p ? p.product : '';
              },
              label: (item) => {
                const p = slice[item.dataIndex];
                return [
                  `Net Sales: ${formatCurrencyFull(p.sales)}`,
                  `Quantity: ${formatInt(p.quantity)}`,
                  `Orders: ${formatInt(p.orders)}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: {color: '#f1f5f9'},
            ticks: {
              font: {size: 11},
              callback: (v: number | string) => formatCurrencyCompact(Number(v)),
            },
          },
          y: {
            grid: {display: false},
            ticks: {font: {size: 11.5}},
          },
        },
      },
    });

    return () => chart.destroy();
  }, [agg.products, productMode]);

  // 5. Discount Impact Chart
  useEffect(() => {
    const canvas = discountCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buckets = agg.discountBuckets;
    const chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: buckets.map((b) => b.label),
        datasets: [
          {
            label: 'Net Sales (CAD)',
            data: buckets.map((b) => b.sales),
            backgroundColor: '#16a34a',
            borderRadius: 5,
          },
          {
            label: 'Discount Amount (CAD)',
            data: buckets.map((b) => b.discount),
            backgroundColor: '#f59e0b',
            borderRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {mode: 'index', intersect: false},
        plugins: {
          legend: {position: 'top', align: 'end', labels: {boxWidth: 12, font: {size: 11.5}}},
          tooltip: {
            callbacks: {
              label: (item) => `${item.dataset.label}: ${formatCurrencyFull(Number(item.parsed.y))}`,
              afterBody: (items) => {
                if (!items.length) return '';
                const b = buckets[items[0].dataIndex];
                return b ? `Transactions: ${formatInt(b.count)}` : '';
              },
            },
          },
        },
        scales: {
          x: {grid: {display: false}},
          y: {
            beginAtZero: true,
            grid: {color: '#f1f5f9'},
            ticks: {
              font: {size: 11},
              callback: (v: number | string) => formatCurrencyCompact(Number(v)),
            },
          },
        },
      },
    });

    return () => chart.destroy();
  }, [agg.discountBuckets]);

  const underperformingStores = useMemo(
    () => agg.stores.filter((s) => s.isUnderperforming),
    [agg.stores],
  );

  const sortedStoreDiscounts = useMemo(
    () => sortList(agg.stores, discountSort),
    [agg.stores, discountSort],
  );

  const sortedSalespeople = useMemo(
    () => sortList(agg.salespeople, spSort),
    [agg.salespeople, spSort],
  );

  function toggleStoreSort(key: StoreSortKey) {
    setDiscountSort((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc',
    }));
  }

  function toggleSpSort(key: SpSortKey) {
    setSpSort((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc',
    }));
  }

  const rangeStr =
    dataMinDate && dataMaxDate
      ? `${formatDisplayDate(dataMinDate)} – ${formatDisplayDate(dataMaxDate)}`
      : '—';

  return (
    <>
      <section aria-label="Sales analytics charts and tables" className="grid grid-cols-12 gap-4">
        {/* Monthly Trend */}
        <article className="col-span-12 flex flex-col rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">Sales Trend by Month</h2>
              <p className="text-xs text-slate-500">
                Chronological monthly performance including zero-sales months
              </p>
            </div>
            <div
              role="group"
              aria-label="Trend metric selector"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            >
              {(
                [
                  {id: 'salesQty', label: 'Sales & Qty'},
                  {id: 'sales', label: 'Sales'},
                  {id: 'quantity', label: 'Quantity'},
                  {id: 'orders', label: 'Orders'},
                ] as {id: TrendMode; label: string}[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setTrendMode(m.id)}
                  className={`rounded-md px-2.5 py-1 text-xs whitespace-nowrap transition-colors ${
                    trendMode === m.id
                      ? 'bg-white font-semibold text-green-700 shadow-xs'
                      : 'font-medium text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <div className="relative h-[290px] w-full">
            <canvas ref={trendCanvasRef} />
          </div>
        </article>

        {/* Sales by Category */}
        <article className="col-span-12 flex flex-col rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs lg:col-span-4">
          <div className="mb-3.5">
            <h2 className="text-[15px] font-semibold text-slate-900">Sales by Category</h2>
            <p className="text-xs text-slate-500">Click a slice or row to cross-filter</p>
          </div>
          <div className="relative h-[220px] w-full">
            <canvas ref={categoryCanvasRef} />
          </div>
          <div className="mt-3 flex max-h-32 flex-col gap-1 overflow-y-auto">
            {agg.categories.map((c, idx) => {
              const share = agg.kpis.totalSales > 0 ? c.sales / agg.kpis.totalSales : 0;
              return (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => onToggleCrossFilter('categories', c.category)}
                  title={`Click to toggle filter for ${c.category}`}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-green-50"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                      style={{backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length]}}
                    />
                    <span className="truncate font-medium text-slate-800">{c.category}</span>
                  </span>
                  <span className="tabular-nums shrink-0 text-slate-500">
                    {formatCurrencyFull(c.sales)} ({formatPct(share, 1)})
                  </span>
                </button>
              );
            })}
          </div>
        </article>

        {/* Sales by Store */}
        <article className="col-span-12 flex flex-col rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="mb-2.5">
            <h2 className="text-[15px] font-semibold text-slate-900">Sales by Store</h2>
            <p className="text-xs text-slate-500">Click any bar to cross-filter by store</p>
          </div>
          <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-green-600" />
              On Target (&ge; 80% of store avg)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-red-600" />
              Underperforming (&lt; 80% of store avg)
            </span>
            <span className="tabular-nums">
              Store avg: {formatCurrencyFull(agg.avgStoreSales)} (80% cutoff:{' '}
              {formatCurrencyFull(agg.underThreshold)})
            </span>
          </div>
          <div className="relative h-[310px] w-full">
            <canvas ref={storeCanvasRef} />
          </div>

          <div className="mt-4 border-t border-slate-200 pt-3">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-800">
              <span>Underperforming Stores (&lt; 80% of current filter average)</span>
              <span className="tabular-nums font-medium text-slate-500">
                {underperformingStores.length}{' '}
                {underperformingStores.length === 1 ? 'store' : 'stores'}
              </span>
            </div>

            {agg.stores.length <= 1 ? (
              <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
                Select multiple stores to compare store performance against the filter average.
              </div>
            ) : underperformingStores.length === 0 ? (
              <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
                All stores in the current filter are performing at or above 80% of the store
                average.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {underperformingStores.map((s) => {
                  const isSevere = s.pctOfAvg < 0.65;
                  const diffPct = `${((s.pctOfAvg - 1) * 100).toFixed(1)}%`;
                  return (
                    <button
                      key={s.store}
                      type="button"
                      onClick={() => onToggleCrossFilter('stores', s.store)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        isSevere
                          ? 'border-red-200 bg-red-50 hover:bg-red-100/70'
                          : 'border-amber-200 bg-amber-50 hover:bg-amber-100/70'
                      }`}
                    >
                      <span className="truncate font-semibold text-slate-900">{s.store}</span>
                      <span className="tabular-nums shrink-0 text-right">
                        <span className="block font-medium text-slate-800">
                          {formatCurrencyFull(s.netSales)}
                        </span>
                        <span
                          className={`block font-semibold ${
                            isSevere ? 'text-red-700' : 'text-amber-800'
                          }`}
                        >
                          {formatPct(s.pctOfAvg, 1)} of avg ({diffPct})
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </article>

        {/* Sales by Product */}
        <article className="col-span-12 flex flex-col rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">Sales by Product</h2>
              <p className="text-xs text-slate-500">
                {productMode === 'bottom'
                  ? 'Bottom 10 products by net sales'
                  : 'Top 10 products by net sales'}
              </p>
            </div>
            <div
              role="group"
              aria-label="Product ranking view"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            >
              {(
                [
                  {id: 'top', label: 'Top 10'},
                  {id: 'bottom', label: 'Bottom 10'},
                ] as {id: ProductMode; label: string}[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setProductMode(m.id)}
                  className={`rounded-md px-2.5 py-1 text-xs whitespace-nowrap transition-colors ${
                    productMode === m.id
                      ? 'bg-white font-semibold text-green-700 shadow-xs'
                      : 'font-medium text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
          <div className="relative h-[380px] w-full">
            <canvas ref={productCanvasRef} />
          </div>
        </article>

        {/* Discount Impact Chart */}
        <article className="col-span-12 flex flex-col rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="mb-3.5">
            <h2 className="text-[15px] font-semibold text-slate-900">
              Discount Impact by Rate Bucket
            </h2>
            <p className="text-xs text-slate-500">
              Net sales and discount dollars across observed discount tiers
            </p>
          </div>
          <div className="relative h-[290px] w-full">
            <canvas ref={discountCanvasRef} />
          </div>
        </article>

        {/* Store Discount Breakdown Table */}
        <article className="col-span-12 flex flex-col rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="mb-3.5">
            <h2 className="text-[15px] font-semibold text-slate-900">Store Discount Breakdown</h2>
            <p className="text-xs text-slate-500">
              Click column headers to sort; click a store row to filter
            </p>
          </div>
          <div className="max-h-[300px] w-full overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-slate-50 text-xs font-semibold text-slate-500">
                  {(
                    [
                      {key: 'store', label: 'Store', align: 'left'},
                      {key: 'grossSales', label: 'Gross Sales', align: 'right'},
                      {key: 'discountAmount', label: 'Discount', align: 'right'},
                      {key: 'discountPct', label: 'Discount %', align: 'right'},
                      {key: 'netSales', label: 'Net Sales', align: 'right'},
                    ] as {key: StoreSortKey; label: string; align: 'left' | 'right'}[]
                  ).map((col) => (
                    <th
                      key={col.key}
                      onClick={() => toggleStoreSort(col.key)}
                      className={`sticky top-0 cursor-pointer border-b border-slate-200 bg-slate-50 px-2.5 py-2 whitespace-nowrap select-none hover:bg-slate-100 hover:text-slate-900 ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.label}
                      {discountSort.key === col.key && (
                        <span className="ml-1 text-[10px] text-green-700">
                          {discountSort.dir === 'asc' ? '▲' : '▼'}
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedStoreDiscounts.map((s) => {
                  const selected = activeStores?.has(s.store) ?? false;
                  const highDisc = s.discountPct >= 0.1;
                  return (
                    <tr
                      key={s.store}
                      onClick={() => onToggleCrossFilter('stores', s.store)}
                      title={`Click to toggle filter for ${s.store}`}
                      className={`cursor-pointer border-b border-slate-100 transition-colors hover:bg-green-50 ${
                        selected ? 'bg-green-100/70' : ''
                      }`}
                    >
                      <td className="px-2.5 py-2 font-semibold whitespace-nowrap text-slate-900">
                        {s.store}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right whitespace-nowrap text-slate-700">
                        {formatCurrencyFull(s.grossSales)}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right whitespace-nowrap text-slate-700">
                        {formatCurrencyFull(s.discountAmount)}
                      </td>
                      <td
                        className={`tabular-nums px-2.5 py-2 text-right whitespace-nowrap ${
                          highDisc ? 'font-semibold text-red-600' : 'text-slate-700'
                        }`}
                      >
                        {formatPct(s.discountPct, 2)}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right font-semibold whitespace-nowrap text-slate-900">
                        {formatCurrencyFull(s.netSales)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        {/* Salesperson Performance Leaderboard */}
        <article className="col-span-12 flex flex-col rounded-[14px] border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3.5">
            <h2 className="text-[15px] font-semibold text-slate-900">
              Salesperson Performance Leaderboard
            </h2>
            <p className="text-xs text-slate-500">
              Ranked by net sales; click column headers to sort or click a row to cross-filter
            </p>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="w-16 border-b border-slate-200 px-2.5 py-2 text-left whitespace-nowrap">
                    Rank
                  </th>
                  {(
                    [
                      {key: 'salesperson', label: 'Salesperson', align: 'left'},
                      {key: 'totalSales', label: 'Total Sales', align: 'right'},
                      {key: 'quantity', label: 'Quantity', align: 'right'},
                      {key: 'orders', label: 'Orders', align: 'right'},
                      {key: 'aov', label: 'AOV', align: 'right'},
                      {key: 'share', label: 'Sales Share', align: 'left'},
                    ] as {key: SpSortKey; label: string; align: 'left' | 'right'}[]
                  ).map((col) => (
                    <th
                      key={col.key}
                      onClick={() => toggleSpSort(col.key)}
                      className={`cursor-pointer border-b border-slate-200 px-2.5 py-2 whitespace-nowrap select-none hover:bg-slate-100 hover:text-slate-900 ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.label}
                      {spSort.key === col.key && (
                        <span className="ml-1 text-[10px] text-green-700">
                          {spSort.dir === 'asc' ? '▲' : '▼'}
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedSalespeople.map((sp) => {
                  const selected = activeSalespeople?.has(sp.salesperson) ?? false;
                  const badgeStyle =
                    sp.salesRank === 1
                      ? 'border-amber-300 bg-amber-100 text-amber-900'
                      : sp.salesRank === 2
                        ? 'border-slate-300 bg-slate-100 text-slate-700'
                        : sp.salesRank === 3
                          ? 'border-orange-300 bg-orange-100 text-orange-900'
                          : 'border-transparent bg-slate-100 text-slate-500';
                  const barWidth = Math.max(2, Math.min(100, sp.share * 100)).toFixed(1);

                  return (
                    <tr
                      key={sp.salesperson}
                      onClick={() => onToggleCrossFilter('salespeople', sp.salesperson)}
                      title={`Click to toggle filter for ${sp.salesperson}`}
                      className={`cursor-pointer border-b border-slate-100 transition-colors hover:bg-green-50 ${
                        selected ? 'bg-green-100/70' : ''
                      }`}
                    >
                      <td className="px-2.5 py-2 whitespace-nowrap">
                        <span
                          className={`tabular-nums inline-flex h-5.5 min-w-6 items-center justify-center rounded-md border px-1.5 text-[11.5px] font-bold ${badgeStyle}`}
                        >
                          #{sp.salesRank}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 font-semibold whitespace-nowrap text-slate-900">
                        {sp.salesperson}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right font-semibold whitespace-nowrap text-slate-900">
                        {formatCurrencyFull(sp.totalSales)}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right whitespace-nowrap text-slate-700">
                        {formatInt(sp.quantity)}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right whitespace-nowrap text-slate-700">
                        {formatInt(sp.orders)}
                      </td>
                      <td className="tabular-nums px-2.5 py-2 text-right whitespace-nowrap text-slate-700">
                        {formatCurrencyFull(sp.aov)}
                      </td>
                      <td className="min-w-[170px] px-2.5 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-green-600"
                              style={{width: `${barWidth}%`}}
                            />
                          </div>
                          <span className="tabular-nums w-11 text-right text-xs text-slate-500">
                            {formatPct(sp.share, 1)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      {/* Collapsible Data Quality Strip */}
      <details className="mt-5 overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-xs">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2.5 px-4.5 py-3 text-[13px] font-semibold text-slate-900 select-none">
          <span>Data Quality &amp; Coverage</span>
          <span className="tabular-nums flex flex-wrap items-center gap-2 text-xs font-normal text-slate-500">
            <span>
              {formatInt(quality.rowCount)} rows loaded · {rangeStr}
            </span>
            {quality.mismatchCount > 0 ? (
              <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
                {formatInt(quality.mismatchCount)} reconciliation discrepancy row(s)
              </span>
            ) : (
              <span className="font-medium text-green-800">All rows reconcile within $0.01</span>
            )}
          </span>
        </summary>
        <div className="grid grid-cols-2 gap-3 border-t border-slate-200 px-4.5 py-3.5 text-xs sm:grid-cols-5">
          <div>
            <div className="text-[11px] text-slate-500">Rows Loaded</div>
            <div className="tabular-nums font-semibold text-slate-900">
              {formatInt(quality.rowCount)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Date Range Covered</div>
            <div className="tabular-nums font-semibold text-slate-900">{rangeStr}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Stores</div>
            <div className="tabular-nums font-semibold text-slate-900">
              {formatInt(dimensions.stores.length)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Categories / Products</div>
            <div className="tabular-nums font-semibold text-slate-900">
              {formatInt(dimensions.categories.length)} / {formatInt(dimensions.productCount)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Salespeople</div>
            <div className="tabular-nums font-semibold text-slate-900">
              {formatInt(dimensions.salespeople.length)}
            </div>
          </div>
          <div
            className={`col-span-2 rounded-lg border px-3 py-2 sm:col-span-5 ${
              quality.mismatchCount > 0
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-green-200 bg-green-50 text-green-800'
            }`}
          >
            {quality.mismatchCount > 0
              ? `Warning: ${formatInt(quality.mismatchCount)} row(s) have grossSales − discountAmount differing from salesAmount by more than $0.01. All dashboard metrics use salesAmount as the source of truth.`
              : `All ${formatInt(quality.rowCount)} rows satisfy |grossSales − discountAmount − salesAmount| <= $0.01. All dashboard metrics use salesAmount as the source of truth.`}
          </div>
        </div>
      </details>
    </>
  );
}

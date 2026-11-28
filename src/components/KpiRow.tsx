import type {KpiMetrics} from '../types/sales';
import {formatCurrencyCompact, formatCurrencyFull, formatInt, formatPct} from '../utils/formatters';

interface KpiRowProps {
  kpis: KpiMetrics;
  prevKpis: KpiMetrics | null;
}

function DeltaBadge({
  curr,
  prev,
  invertColor,
}: {
  curr: number;
  prev: number;
  invertColor?: boolean;
}) {
  if (prev === 0) {
    return <span className="font-medium text-slate-500">No prior period activity</span>;
  }
  const diff = (curr - prev) / Math.abs(prev);
  const pctStr = `${diff >= 0 ? '+' : ''}${(diff * 100).toFixed(1)}%`;
  const isPos = diff > 0.0005;
  const isNeg = diff < -0.0005;

  let colorClass = 'text-slate-500';
  if (isPos) colorClass = invertColor ? 'text-red-600' : 'text-green-700';
  if (isNeg) colorClass = invertColor ? 'text-green-700' : 'text-red-600';

  const arrow = isPos ? '▲ ' : isNeg ? '▼ ' : '';

  return (
    <span>
      <span className={`font-semibold ${colorClass}`}>
        {arrow}
        {pctStr}
      </span>{' '}
      vs prior period
    </span>
  );
}

export function KpiRow({kpis, prevKpis}: KpiRowProps) {
  const discDiffPts = prevKpis ? (kpis.discountPct - prevKpis.discountPct) * 100 : 0;

  return (
    <section
      aria-label="Key performance indicators"
      className="mb-4 grid grid-cols-12 gap-4"
    >
      {/* Total Sales */}
      <article className="col-span-12 flex flex-col justify-between gap-1.5 rounded-[14px] border border-green-200 bg-gradient-to-b from-green-50/80 to-white px-4.5 py-4 shadow-xs sm:col-span-6 lg:col-span-4 xl:col-span-2">
        <span className="text-xs font-semibold text-slate-500">Total Sales</span>
        <div
          className="tabular-nums text-2xl font-bold tracking-tight text-green-800"
          title={formatCurrencyFull(kpis.totalSales)}
        >
          {formatCurrencyCompact(kpis.totalSales)}
        </div>
        <div className="tabular-nums min-h-[17px] text-[11.5px] text-slate-500">
          {prevKpis ? (
            <DeltaBadge curr={kpis.totalSales} prev={prevKpis.totalSales} />
          ) : (
            formatCurrencyFull(kpis.totalSales)
          )}
        </div>
      </article>

      {/* Total Quantity */}
      <article className="col-span-12 flex flex-col justify-between gap-1.5 rounded-[14px] border border-slate-200 bg-white px-4.5 py-4 shadow-xs sm:col-span-6 lg:col-span-4 xl:col-span-2">
        <span className="text-xs font-semibold text-slate-500">Total Quantity</span>
        <div className="tabular-nums text-2xl font-bold tracking-tight text-slate-900">
          {formatInt(kpis.totalQty)}
        </div>
        <div className="tabular-nums min-h-[17px] text-[11.5px] text-slate-500">
          {prevKpis ? (
            <DeltaBadge curr={kpis.totalQty} prev={prevKpis.totalQty} />
          ) : (
            'Units sold in filtered orders'
          )}
        </div>
      </article>

      {/* Average Order Value */}
      <article className="col-span-12 flex flex-col justify-between gap-1.5 rounded-[14px] border border-slate-200 bg-white px-4.5 py-4 shadow-xs sm:col-span-6 lg:col-span-4 xl:col-span-2">
        <span className="text-xs font-semibold text-slate-500">Average Order Value</span>
        <div className="tabular-nums text-2xl font-bold tracking-tight text-slate-900">
          {formatCurrencyFull(kpis.aov)}
        </div>
        <div className="tabular-nums min-h-[17px] text-[11.5px] text-slate-500">
          {prevKpis ? (
            <DeltaBadge curr={kpis.aov} prev={prevKpis.aov} />
          ) : (
            'Net sales ÷ distinct orders'
          )}
        </div>
      </article>

      {/* Orders */}
      <article className="col-span-12 flex flex-col justify-between gap-1.5 rounded-[14px] border border-slate-200 bg-white px-4.5 py-4 shadow-xs sm:col-span-6 lg:col-span-4 xl:col-span-2">
        <span className="text-xs font-semibold text-slate-500">Orders</span>
        <div className="tabular-nums text-2xl font-bold tracking-tight text-slate-900">
          {formatInt(kpis.orders)}
        </div>
        <div className="tabular-nums min-h-[17px] text-[11.5px] text-slate-500">
          {prevKpis ? (
            <DeltaBadge curr={kpis.orders} prev={prevKpis.orders} />
          ) : (
            'Distinct order IDs'
          )}
        </div>
      </article>

      {/* Total Discount */}
      <article className="col-span-12 flex flex-col justify-between gap-1.5 rounded-[14px] border border-slate-200 bg-white px-4.5 py-4 shadow-xs sm:col-span-6 lg:col-span-4 xl:col-span-2">
        <span className="text-xs font-semibold text-slate-500">Total Discount</span>
        <div
          className="tabular-nums text-2xl font-bold tracking-tight text-slate-900"
          title={formatCurrencyFull(kpis.totalDiscount)}
        >
          {formatCurrencyCompact(kpis.totalDiscount)}
        </div>
        <div className="tabular-nums min-h-[17px] text-[11.5px] text-slate-500">
          {prevKpis ? (
            <DeltaBadge curr={kpis.totalDiscount} prev={prevKpis.totalDiscount} invertColor />
          ) : (
            formatCurrencyFull(kpis.totalDiscount)
          )}
        </div>
      </article>

      {/* Discount % of Gross */}
      <article className="col-span-12 flex flex-col justify-between gap-1.5 rounded-[14px] border border-slate-200 bg-white px-4.5 py-4 shadow-xs sm:col-span-6 lg:col-span-4 xl:col-span-2">
        <span className="text-xs font-semibold text-slate-500">Discount % of Gross</span>
        <div className="tabular-nums text-2xl font-bold tracking-tight text-slate-900">
          {formatPct(kpis.discountPct, 2)}
        </div>
        <div className="tabular-nums min-h-[17px] text-[11.5px] text-slate-500">
          {prevKpis ? (
            <span>
              <span
                className={`font-semibold ${
                  discDiffPts > 0.05
                    ? 'text-red-600'
                    : discDiffPts < -0.05
                      ? 'text-green-700'
                      : 'text-slate-500'
                }`}
              >
                {discDiffPts > 0.05 ? '▲ ' : discDiffPts < -0.05 ? '▼ ' : ''}
                {discDiffPts >= 0 ? '+' : ''}
                {discDiffPts.toFixed(2)} pts
              </span>{' '}
              vs prior
            </span>
          ) : (
            `Of ${formatCurrencyCompact(kpis.totalGross)} gross`
          )}
        </div>
      </article>
    </section>
  );
}

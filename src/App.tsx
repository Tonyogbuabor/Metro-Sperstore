import {AlertCircle, RefreshCw} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChartsGrid} from './components/ChartsGrid';
import {ExecutiveSummary} from './components/ExecutiveSummary';
import {KpiRow} from './components/KpiRow';
import {SlicerBar} from './components/SlicerBar';
import type {
  CleanSalesRow,
  DataQualityInfo,
  DatePreset,
  DimensionKey,
  DimensionsIndex,
  FilterState,
  SalesApiResponse,
  SalesMeta,
} from './types/sales';
import {
  aggregateRows,
  computePresetRange,
  computePreviousPeriodKpis,
  filterRows,
  ingestDataset,
} from './utils/aggregator';
import {formatInt} from './utils/formatters';

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
  withRetry?: boolean;
}

function intersectSelection(prev: Set<string> | null, validList: string[]): Set<string> | null {
  if (prev === null) return null;
  const validSet = new Set(validList);
  const next = new Set<string>();
  prev.forEach((v) => {
    if (validSet.has(v)) next.add(v);
  });
  return next;
}

export default function App() {
  const [rawRows, setRawRows] = useState<CleanSalesRow[]>([]);
  const [meta, setMeta] = useState<SalesMeta | null>(null);
  const [dataMinDate, setDataMinDate] = useState('');
  const [dataMaxDate, setDataMaxDate] = useState('');
  const [dimensions, setDimensions] = useState<DimensionsIndex>({
    stores: [],
    categories: [],
    salespeople: [],
    productCount: 0,
  });
  const [quality, setQuality] = useState<DataQualityInfo>({rowCount: 0, mismatchCount: 0});

  const [filters, setFilters] = useState<FilterState>({
    dateFrom: '',
    dateTo: '',
    preset: 'all',
    stores: null,
    categories: null,
    salespeople: null,
  });

  const [activePage, setActivePage] = useState<'dashboard' | 'executive'>('dashboard');
  const [fallbackUrl, setFallbackUrl] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const pushToast = useCallback(
    (message: string, type: 'success' | 'error', withRetry = false) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, {id, message, type, withRetry}]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, withRetry ? 7000 : 4000);
    },
    [],
  );

  const loadData = useCallback(
    async (overrideUrl?: string) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setIsLoading(true);

      const customUrl = (overrideUrl !== undefined ? overrideUrl : fallbackUrl).trim();
      const endpoint = customUrl
        ? `/api/sales?url=${encodeURIComponent(customUrl)}`
        : '/api/sales';

      try {
        const res = await fetch(endpoint, {cache: 'no-store'});
        const payload = (await res.json()) as SalesApiResponse;

        if (!payload || payload.ok !== true || !Array.isArray(payload.data)) {
          const msg = payload?.error || `Request failed with HTTP ${res.status}`;
          if (!hasLoadedRef.current) {
            setErrorMessage(msg);
          } else {
            pushToast(`Refresh failed: ${msg}`, 'error', true);
          }
          return;
        }

        const ingested = ingestDataset(payload.data);
        const prevFilters = filtersRef.current;

        setRawRows(ingested.rows);
        setMeta(payload.meta || {});
        setDataMinDate(ingested.minDate);
        setDataMaxDate(ingested.maxDate);
        setDimensions(ingested.dimensions);
        setQuality(ingested.quality);
        setErrorMessage(null);

        if (!hasLoadedRef.current) {
          hasLoadedRef.current = true;
          setFilters({
            dateFrom: ingested.minDate,
            dateTo: ingested.maxDate,
            preset: 'all',
            stores: null,
            categories: null,
            salespeople: null,
          });
        } else {
          let nextFrom = ingested.minDate;
          let nextTo = ingested.maxDate;
          let nextPreset: DatePreset = prevFilters.preset;

          if (prevFilters.preset !== 'custom') {
            const range = computePresetRange(prevFilters.preset, ingested.minDate, ingested.maxDate);
            nextFrom = range.from;
            nextTo = range.to;
          } else {
            nextFrom = prevFilters.dateFrom || ingested.minDate;
            nextTo = prevFilters.dateTo || ingested.maxDate;
            if (nextFrom < ingested.minDate) nextFrom = ingested.minDate;
            if (nextTo > ingested.maxDate) nextTo = ingested.maxDate;
            if (nextFrom > nextTo) {
              nextFrom = ingested.minDate;
              nextTo = ingested.maxDate;
            }
            nextPreset = 'custom';
          }

          setFilters({
            dateFrom: nextFrom,
            dateTo: nextTo,
            preset: nextPreset,
            stores: intersectSelection(prevFilters.stores, ingested.dimensions.stores),
            categories: intersectSelection(prevFilters.categories, ingested.dimensions.categories),
            salespeople: intersectSelection(prevFilters.salespeople, ingested.dimensions.salespeople),
          });
        }

        pushToast(`Data refreshed, ${formatInt(ingested.rows.length)} transactions`, 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach /api/sales.';
        if (!hasLoadedRef.current) {
          setErrorMessage(msg);
        } else {
          pushToast(`Refresh failed: ${msg}`, 'error', true);
        }
      } finally {
        inFlightRef.current = false;
        setIsLoading(false);
      }
    },
    [fallbackUrl, pushToast],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredRows = useMemo(
    () =>
      filterRows(
        rawRows,
        filters.dateFrom,
        filters.dateTo,
        filters.stores,
        filters.categories,
        filters.salespeople,
      ),
    [rawRows, filters],
  );

  const aggregated = useMemo(() => {
    if (filteredRows.length === 0) return null;
    return aggregateRows(filteredRows);
  }, [filteredRows]);

  const prevPeriod = useMemo(() => {
    if (filteredRows.length === 0 || !dataMinDate) return null;
    return computePreviousPeriodKpis(rawRows, filters, dataMinDate);
  }, [rawRows, filteredRows.length, filters, dataMinDate]);

  function handleDateChange(from: string, to: string) {
    setFilters((prev) => ({
      ...prev,
      dateFrom: from,
      dateTo: to,
      preset: 'custom',
    }));
  }

  function handlePresetSelect(preset: DatePreset) {
    const range = computePresetRange(preset, dataMinDate, dataMaxDate);
    setFilters((prev) => ({
      ...prev,
      preset,
      dateFrom: range.from,
      dateTo: range.to,
    }));
  }

  function handleDimensionChange(key: DimensionKey, next: Set<string> | null) {
    setFilters((prev) => ({...prev, [key]: next}));
  }

  function handleToggleCrossFilter(key: DimensionKey, value: string) {
    const allOpts = dimensions[key];
    if (!allOpts.length) return;
    setFilters((prev) => {
      const curr = prev[key];
      let next: Set<string> | null;
      if (curr === null) {
        next = new Set([value]);
      } else if (curr.size === 1 && curr.has(value)) {
        next = null;
      } else {
        const copy = new Set(curr);
        if (copy.has(value)) copy.delete(value);
        else copy.add(value);
        next = copy.size === allOpts.length ? null : copy;
      }
      return {...prev, [key]: next};
    });
  }

  function handleResetFilters() {
    setFilters({
      dateFrom: dataMinDate,
      dateTo: dataMaxDate,
      preset: 'all',
      stores: null,
      categories: null,
      salespeople: null,
    });
  }

  function handleFocusDimension(key: DimensionKey, value: string) {
    setFilters((prev) => ({
      ...prev,
      stores: key === 'stores' ? new Set([value]) : prev.stores,
      categories: key === 'categories' ? new Set([value]) : prev.categories,
      salespeople: key === 'salespeople' ? new Set([value]) : prev.salespeople,
    }));
  }

  const sheetSubtitle = meta
    ? `Connected to ${meta.spreadsheetName || 'Metro Superstore'} / ${
        meta.sheetName || 'Sales_Transactions'
      } · ${formatInt(typeof meta.rowCount === 'number' ? meta.rowCount : rawRows.length)} rows`
    : errorMessage
      ? 'Apps Script connector requires setup'
      : 'Connecting to Google Sheet via Apps Script...';

  const lastRefreshedLabel = useMemo(() => {
    if (!meta?.lastRefreshed && rawRows.length === 0) return 'Last refreshed: —';
    const dt = meta?.lastRefreshed ? new Date(meta.lastRefreshed) : new Date();
    if (Number.isNaN(dt.getTime())) return 'Last refreshed: —';
    return `Last refreshed: ${dt.toLocaleString('en-CA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })}`;
  }, [meta, rawRows.length]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-5 pb-10 sm:px-6">
      {/* Header */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
            Metro Superstore Sales Dashboard
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-500">{sheetSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3.5">
          {rawRows.length > 0 && (
            <nav
              aria-label="Report views"
              className="inline-flex h-9.5 items-center rounded-[10px] border border-slate-200 bg-white p-1 shadow-2xs print:hidden"
            >
              <button
                type="button"
                onClick={() => setActivePage('dashboard')}
                aria-current={activePage === 'dashboard' ? 'page' : undefined}
                className={`h-7.5 rounded-[7px] px-3 text-[12.5px] whitespace-nowrap transition-colors ${
                  activePage === 'dashboard'
                    ? 'bg-green-700 font-semibold text-white'
                    : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
              >
                Sales Dashboard
              </button>
              <button
                type="button"
                onClick={() => setActivePage('executive')}
                aria-current={activePage === 'executive' ? 'page' : undefined}
                className={`h-7.5 rounded-[7px] px-3 text-[12.5px] whitespace-nowrap transition-colors ${
                  activePage === 'executive'
                    ? 'bg-green-700 font-semibold text-white'
                    : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
              >
                Executive Summary
              </button>
            </nav>
          )}

          <span aria-live="polite" className="text-[12.5px] text-slate-500">
            {lastRefreshedLabel}
          </span>
          <button
            type="button"
            onClick={() => loadData()}
            disabled={isLoading}
            className="inline-flex h-9.5 items-center justify-center gap-2 rounded-[10px] bg-green-700 px-4 text-[13px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60 print:hidden"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Refreshing...' : 'Refresh Data'}</span>
          </button>
        </div>
      </header>

      {/* Sticky Slicers (shown once data is loaded) */}
      {rawRows.length > 0 && (
        <SlicerBar
          filters={filters}
          dimensions={dimensions}
          dataMinDate={dataMinDate}
          dataMaxDate={dataMaxDate}
          filteredCount={filteredRows.length}
          totalCount={rawRows.length}
          onDateChange={handleDateChange}
          onPresetSelect={handlePresetSelect}
          onDimensionChange={handleDimensionChange}
          onToggleCrossFilter={handleToggleCrossFilter}
          onResetFilters={handleResetFilters}
        />
      )}

      {/* Initial Loading Skeleton */}
      {isLoading && rawRows.length === 0 && (
        <div aria-busy="true" aria-label="Loading dashboard data" className="grid grid-cols-12 gap-4">
          {Array.from({length: 6}).map((_, i) => (
            <div
              key={i}
              className="col-span-6 h-27 animate-pulse rounded-[14px] border border-slate-200 bg-slate-100 lg:col-span-2"
            />
          ))}
          <div className="col-span-12 h-80 animate-pulse rounded-[14px] border border-slate-200 bg-slate-100 lg:col-span-8" />
          <div className="col-span-12 h-80 animate-pulse rounded-[14px] border border-slate-200 bg-slate-100 lg:col-span-4" />
        </div>
      )}

      {/* Connection / Apps Script Error State */}
      {!isLoading && errorMessage && rawRows.length === 0 && (
        <section
          role="alert"
          className="mx-auto my-6 max-w-2xl rounded-[14px] border border-red-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-red-700">
                Unable to load sales data from Google Apps Script
              </h2>
              <p className="mt-1 text-sm text-slate-700">{errorMessage}</p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadData()}
                  className="inline-flex h-9.5 items-center gap-2 rounded-[10px] bg-green-700 px-4 text-[13px] font-semibold text-white whitespace-nowrap hover:bg-green-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </button>
              </div>

              <div className="mt-4 border-t border-slate-200 pt-4">
                <label htmlFor="connectorUrlInput" className="block text-xs font-semibold text-slate-700">
                  Fallback Apps Script Web App URL (optional override)
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <input
                    id="connectorUrlInput"
                    type="url"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="h-9.5 min-w-[240px] flex-1 rounded-[10px] border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-green-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = urlDraft.trim();
                      setFallbackUrl(next);
                      loadData(next);
                    }}
                    className="inline-flex h-9.5 items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-700 whitespace-nowrap hover:border-green-200 hover:bg-green-50 hover:text-green-800"
                  >
                    Connect URL
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Empty Filter Result */}
      {!isLoading && !errorMessage && rawRows.length > 0 && filteredRows.length === 0 && (
        <section
          role="status"
          className="my-4 rounded-[14px] border border-slate-200 bg-white px-6 py-10 text-center shadow-xs"
        >
          <h2 className="text-base font-semibold text-slate-900">
            No data for the selected filters
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            Try widening the date range or clearing one or more store, category, or salesperson
            filters.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 h-9 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-700 hover:border-green-200 hover:bg-green-50 hover:text-green-800"
          >
            Reset Filters
          </button>
        </section>
      )}

      {/* Main Content */}
      {rawRows.length > 0 && aggregated && (
        <main>
          {activePage === 'executive' ? (
            <ExecutiveSummary
              agg={aggregated}
              filteredRows={filteredRows}
              prevKpis={prevPeriod?.kpis ?? null}
              filters={filters}
              quality={quality}
              dimensions={dimensions}
              dataMinDate={dataMinDate}
              dataMaxDate={dataMaxDate}
              onNavigateToDashboard={() => setActivePage('dashboard')}
              onFocusStoreFilter={handleFocusDimension}
            />
          ) : (
            <>
              <KpiRow kpis={aggregated.kpis} prevKpis={prevPeriod?.kpis ?? null} />
              <ChartsGrid
                agg={aggregated}
                activeStores={filters.stores}
                activeSalespeople={filters.salespeople}
                quality={quality}
                dimensions={dimensions}
                dataMinDate={dataMinDate}
                dataMaxDate={dataMaxDate}
                onToggleCrossFilter={handleToggleCrossFilter}
              />
            </>
          )}
        </main>
      )}

      {/* Toast Notifications */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed right-5 bottom-5 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center justify-between gap-3 rounded-[10px] px-3.5 py-2.5 text-[13px] text-white shadow-lg ${
              t.type === 'error' ? 'bg-red-600' : 'bg-green-800'
            }`}
          >
            <span>{t.message}</span>
            {t.withRetry && (
              <button
                type="button"
                onClick={() => {
                  setToasts((prev) => prev.filter((item) => item.id !== t.id));
                  loadData();
                }}
                className="rounded bg-white/20 px-2.5 py-1 text-xs font-semibold whitespace-nowrap hover:bg-white/30"
              >
                Retry
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

import {SlidersHorizontal, X} from 'lucide-react';
import {useState} from 'react';
import type {DatePreset, DimensionKey, DimensionsIndex, FilterState} from '../types/sales';
import {formatDisplayDate, formatInt} from '../utils/formatters';
import {MultiSelect} from './MultiSelect';

interface SlicerBarProps {
  filters: FilterState;
  dimensions: DimensionsIndex;
  dataMinDate: string;
  dataMaxDate: string;
  filteredCount: number;
  totalCount: number;
  onDateChange: (from: string, to: string) => void;
  onPresetSelect: (preset: DatePreset) => void;
  onDimensionChange: (key: DimensionKey, next: Set<string> | null) => void;
  onToggleCrossFilter: (key: DimensionKey, value: string) => void;
  onResetFilters: () => void;
}

const PRESETS: {id: DatePreset; label: string}[] = [
  {id: 'thisMonth', label: 'This Month'},
  {id: 'last3Months', label: 'Last 3 Months'},
  {id: 'thisYear', label: 'This Year'},
  {id: 'all', label: 'All Time'},
];

export function SlicerBar({
  filters,
  dimensions,
  dataMinDate,
  dataMaxDate,
  filteredCount,
  totalCount,
  onDateChange,
  onPresetSelect,
  onDimensionChange,
  onToggleCrossFilter,
  onResetFilters,
}: SlicerBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const counterText = `Showing ${formatInt(filteredCount)} of ${formatInt(totalCount)} transactions`;

  // Build active filter chips
  const chips: {id: string; label: string; onRemove: () => void}[] = [];

  if (
    filters.dateFrom &&
    filters.dateTo &&
    (filters.dateFrom !== dataMinDate || filters.dateTo !== dataMaxDate)
  ) {
    chips.push({
      id: 'date-range',
      label: `Date: ${formatDisplayDate(filters.dateFrom)} – ${formatDisplayDate(filters.dateTo)}`,
      onRemove: () => onPresetSelect('all'),
    });
  }

  const dimChips: {key: DimensionKey; prefix: string}[] = [
    {key: 'stores', prefix: 'Store'},
    {key: 'categories', prefix: 'Category'},
    {key: 'salespeople', prefix: 'Salesperson'},
  ];

  for (const dc of dimChips) {
    const sel = filters[dc.key];
    const allOpts = dimensions[dc.key];
    if (sel === null || sel.size === allOpts.length) continue;

    if (sel.size === 0) {
      chips.push({
        id: `${dc.key}-none`,
        label: `${dc.prefix}: None`,
        onRemove: () => onDimensionChange(dc.key, null),
      });
    } else if (sel.size <= 3) {
      sel.forEach((val) => {
        chips.push({
          id: `${dc.key}-${val}`,
          label: `${dc.prefix}: ${val}`,
          onRemove: () => onToggleCrossFilter(dc.key, val),
        });
      });
    } else {
      chips.push({
        id: `${dc.key}-multi`,
        label: `${dc.prefix}: ${sel.size} selected`,
        onRemove: () => onDimensionChange(dc.key, null),
      });
    }
  }

  return (
    <section
      aria-label="Dashboard filters"
      className="sticky top-0 z-30 mb-5 rounded-[14px] border border-slate-200 bg-white/95 px-4 py-3.5 shadow-xs backdrop-blur-md print:hidden"
    >
      {/* Mobile Compact Header */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <span className="tabular-nums text-xs font-medium text-slate-500">{counterText}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetFilters}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-green-50 hover:text-green-800"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-green-50 hover:text-green-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
          </button>
        </div>
      </div>

      {/* Filter Controls Body */}
      <div className={`${mobileOpen ? 'mt-3 flex border-t border-slate-200 pt-3' : 'hidden'} flex-col gap-3 md:mt-0 md:flex md:border-t-0 md:pt-0`}>
        <div className="flex flex-wrap items-end gap-3">
          {/* Date Range */}
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-500">Date Range</span>
            <div className="flex items-center gap-1.5">
              <label htmlFor="dateFrom" className="sr-only">
                From date
              </label>
              <input
                id="dateFrom"
                type="date"
                min={dataMinDate}
                max={dataMaxDate}
                value={filters.dateFrom}
                onChange={(e) => {
                  const val = e.target.value;
                  const nextTo = val && filters.dateTo && val > filters.dateTo ? val : filters.dateTo;
                  onDateChange(val, nextTo);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-900 focus:border-green-600 focus:outline-none"
              />
              <span className="text-xs text-slate-400">to</span>
              <label htmlFor="dateTo" className="sr-only">
                To date
              </label>
              <input
                id="dateTo"
                type="date"
                min={dataMinDate}
                max={dataMaxDate}
                value={filters.dateTo}
                onChange={(e) => {
                  const val = e.target.value;
                  const nextFrom = val && filters.dateFrom && val < filters.dateFrom ? val : filters.dateFrom;
                  onDateChange(nextFrom, val);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-900 focus:border-green-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Quick Period Presets */}
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-500">Quick Period</span>
            <div
              role="group"
              aria-label="Date range presets"
              className="inline-flex h-9 items-center gap-0.5 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            >
              {PRESETS.map((p) => {
                const active = filters.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onPresetSelect(p.id)}
                    className={`h-7.5 shrink-0 rounded-md px-2.5 text-xs whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-green-700 font-semibold text-white'
                        : 'font-medium text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-selects */}
          <MultiSelect
            label="Store"
            allLabel="All Stores"
            options={dimensions.stores}
            selected={filters.stores}
            onChange={(next) => onDimensionChange('stores', next)}
          />
          <MultiSelect
            label="Category"
            allLabel="All Categories"
            options={dimensions.categories}
            selected={filters.categories}
            onChange={(next) => onDimensionChange('categories', next)}
          />
          <MultiSelect
            label="Salesperson"
            allLabel="All Salespeople"
            options={dimensions.salespeople}
            selected={filters.salespeople}
            onChange={(next) => onDimensionChange('salespeople', next)}
          />

          <div className="ml-auto flex items-center">
            <button
              type="button"
              onClick={onResetFilters}
              className="h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 text-[13px] font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-green-200 hover:bg-green-50 hover:text-green-800"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* Active Chips & Row Counter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {chips.length === 0 ? (
              <span className="text-xs text-slate-400">No active filters</span>
            ) : (
              chips.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-800"
                >
                  <span>{c.label}</span>
                  <button
                    type="button"
                    onClick={c.onRemove}
                    aria-label={`Remove filter ${c.label}`}
                    className="rounded p-0.5 text-green-700 hover:bg-green-100 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))
            )}
          </div>
          <div className="tabular-nums hidden text-[12.5px] font-medium text-slate-500 md:block">
            {counterText}
          </div>
        </div>
      </div>
    </section>
  );
}

import {ChevronDown} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';

interface MultiSelectProps {
  label: string;
  allLabel: string;
  options: string[];
  selected: Set<string> | null;
  onChange: (next: Set<string> | null) => void;
}

export function MultiSelect({label, allLabel, options, selected, onChange}: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (open) {
      searchRef.current?.focus();
    }
  }, [open]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query]);

  const effectiveSelected = useMemo(() => {
    return selected === null ? new Set(options) : selected;
  }, [selected, options]);

  const isFiltered = selected !== null && selected.size < options.length;

  let triggerText = allLabel;
  if (selected !== null) {
    if (selected.size === 0) {
      triggerText = 'None selected';
    } else if (selected.size === 1) {
      triggerText = Array.from(selected)[0];
    } else if (selected.size < options.length) {
      triggerText = `${selected.size} of ${options.length} selected`;
    }
  }

  function handleToggleOption(opt: string) {
    const next = new Set(effectiveSelected);
    if (next.has(opt)) {
      next.delete(opt);
    } else {
      next.add(opt);
    }
    onChange(next.size === options.length ? null : next);
  }

  return (
    <div ref={rootRef} className="relative flex min-w-[175px] flex-1 flex-col gap-1 sm:max-w-[235px]">
      <span className="text-[11.5px] font-semibold text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-green-600 ${
          isFiltered
            ? 'border-green-600 bg-green-50 text-green-900'
            : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300'
        }`}
      >
        <span className="truncate">{triggerText}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="region"
          aria-label={`${label} options`}
          className="absolute top-[calc(100%+6px)] left-0 z-50 flex w-full min-w-[240px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          <div className="border-b border-slate-200 p-2">
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}...`}
              aria-label={`Search ${label.toLowerCase()}`}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[12.5px] text-slate-900 focus:border-green-600 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-3 py-1.5">
            <button
              type="button"
              onClick={() => onChange(null)}
              className="text-xs font-semibold text-green-700 hover:underline"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={() => onChange(new Set())}
              className="text-xs font-semibold text-green-700 hover:underline"
            >
              Clear
            </button>
          </div>
          <div role="listbox" aria-multiselectable="true" className="max-h-56 overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <div className="py-3 text-center text-xs text-slate-500">No matching options</div>
            ) : (
              filteredOptions.map((opt) => (
                <label
                  key={opt}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-slate-800 select-none hover:bg-green-50"
                >
                  <input
                    type="checkbox"
                    checked={effectiveSelected.has(opt)}
                    onChange={() => handleToggleOption(opt)}
                    className="h-3.5 w-3.5 shrink-0 accent-green-700"
                  />
                  <span className="truncate" title={opt}>
                    {opt}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

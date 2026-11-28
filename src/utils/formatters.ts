const cadFullFmt = new Intl.NumberFormat('en-CA', {
  style: 'currency',
  currency: 'CAD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const cadCompactFmt = new Intl.NumberFormat('en-CA', {
  style: 'currency',
  currency: 'CAD',
  notation: 'compact',
  maximumFractionDigits: 2,
});

const intFmt = new Intl.NumberFormat('en-CA');
const compactNumFmt = new Intl.NumberFormat('en-CA', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatCurrencyFull(val: number): string {
  return cadFullFmt.format(Number(val) || 0);
}

export function formatCurrencyCompact(val: number): string {
  const n = Number(val) || 0;
  if (Math.abs(n) < 1000) return cadFullFmt.format(n);
  return cadCompactFmt.format(n);
}

export function formatInt(val: number): string {
  return intFmt.format(Math.round(Number(val) || 0));
}

export function formatCompactNum(val: number): string {
  return compactNumFmt.format(Number(val) || 0);
}

export function formatPct(ratio: number, decimals = 1): string {
  return `${((Number(ratio) || 0) * 100).toFixed(decimals)}%`;
}

export interface ParsedYMD {
  y: number;
  m: number;
  d: number;
  ym: string;
  ymd: string;
}

export function parseYMD(str: unknown): ParsedYMD | null {
  if (!str || typeof str !== 'string') return null;
  const parts = str.trim().split('-');
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const yStr = String(y).padStart(4, '0');
  const mStr = String(m).padStart(2, '0');
  const dStr = String(d).padStart(2, '0');
  return {
    y,
    m,
    d,
    ym: `${yStr}-${mStr}`,
    ymd: `${yStr}-${mStr}-${dStr}`,
  };
}

export function formatYMD(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const mIdx = Number(mStr) - 1;
  return `${MONTH_NAMES[mIdx] || mStr} ${yStr}`;
}

export function formatDisplayDate(ymd: string): string {
  const p = parseYMD(ymd);
  if (!p) return ymd || '—';
  return `${MONTH_NAMES[p.m - 1]} ${p.d}, ${p.y}`;
}

export function dateToDayNum(ymd: string): number | null {
  const p = parseYMD(ymd);
  if (!p) return null;
  return Math.floor(Date.UTC(p.y, p.m - 1, p.d) / 86400000);
}

export function addDaysYMD(ymd: string, deltaDays: number): string | null {
  const p = parseYMD(ymd);
  if (!p) return null;
  const dt = new Date(p.y, p.m - 1, p.d + deltaDays);
  return formatYMD(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function buildMonthSequence(firstYM: string, lastYM: string): string[] {
  const [fy, fm] = firstYM.split('-').map(Number);
  const [ly, lm] = lastYM.split('-').map(Number);
  const seq: string[] = [];
  let y = fy;
  let m = fm;
  let guard = 0;
  while ((y < ly || (y === ly && m <= lm)) && guard < 1200) {
    seq.push(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return seq;
}

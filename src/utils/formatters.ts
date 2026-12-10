export function fmtNum(val: number | null | undefined, digits = 2, fallback = '—'): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return fallback;
  return val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtInt(val: number | null | undefined, fallback = '—'): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return fallback;
  return Math.round(val).toLocaleString('en-US');
}

export function fmtPct(val: number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${(val * 100).toFixed(digits)}%`;
}

export function getDispositionTone(disp: string): {
  text: string;
  symbol: string;
} {
  const d = disp.toUpperCase();
  if (d === 'CONFIRMED' || d === 'CP' || d === 'KP') {
    return { text: 'text-emerald-400', symbol: '●' };
  }
  if (d === 'PC' || d === 'CANDIDATE') {
    return { text: 'text-cyan-400', symbol: '◈' };
  }
  if (d === 'AFP' || d === 'FP' || d === 'FALSE POSITIVE' || d === 'FA') {
    return { text: 'text-rose-400', symbol: '✕' };
  }
  if (d === 'APC' || d === 'NTP') {
    return { text: 'text-amber-400', symbol: '▲' };
  }
  return { text: 'text-slate-400', symbol: '○' };
}

export function datasetLabel(dataset: 'dr24' | 'dr25' | 'tess'): string {
  if (dataset === 'dr24') return 'Kepler DR24';
  if (dataset === 'dr25') return 'Kepler DR25';
  return 'TESS TOI';
}

import type { ContractWindow } from './ports/client-contract-coverage.port';

function addDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function isDateCovered(
  windows: ContractWindow[] | undefined,
  date: string,
): boolean {
  if (!windows || windows.length === 0) return true;
  return windows.some((window) => window.start <= date && date <= window.end);
}

export function rangeHasCoverageGap(
  windows: ContractWindow[] | undefined,
  from: string,
  to: string | null,
): boolean {
  if (!windows || windows.length === 0) return false;
  const sorted = [...windows].sort((a, b) => a.start.localeCompare(b.start));
  let cursor = from;
  for (const window of sorted) {
    if (window.end < cursor) continue;
    if (window.start > cursor) return true;
    if (to !== null && window.end >= to) return false;
    cursor = addDay(window.end);
  }
  return true;
}

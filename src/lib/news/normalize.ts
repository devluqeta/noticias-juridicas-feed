import type { JudicialNews } from './types.ts';

const PT_MONTHS: Record<string, string> = {
  jan: 'Jan',
  fev: 'Feb',
  mar: 'Mar',
  abr: 'Apr',
  mai: 'May',
  jun: 'Jun',
  jul: 'Jul',
  ago: 'Aug',
  set: 'Sep',
  out: 'Oct',
  nov: 'Nov',
  dez: 'Dec',
};

const PT_WEEKDAYS = /^(?:dom|seg|ter|qua|qui|sex|s[áa]b),\s*/i;

export function parseOfficialDate(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;

  const brShort = cleaned.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brShort) {
    const [, day, month, year] = brShort;
    cleaned = `${year}-${month}-${day}T12:00:00-03:00`;
  }

  const ptMatch = cleaned
    .replace(PT_WEEKDAYS, '')
    .match(/^([a-zç]+)\s+(\d{1,2})\s+(\d{4})\s+(\d{2}:\d{2}:\d{2})(?:\s*([+-]\d{4}|Z))?$/i);
  if (ptMatch) {
    const [, ptMonth, day, year, time, tz] = ptMatch;
    const enMonth = PT_MONTHS[ptMonth.toLowerCase()];
    if (enMonth) {
      cleaned = `${day.padStart(2, '0')} ${enMonth} ${year} ${time} ${tz ?? '-0300'}`;
    }
  }

  const timestamp = Date.parse(cleaned);
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp).toISOString();
}

export function deduplicateAndSort(items: JudicialNews[]): JudicialNews[] {
  const byKey = new Map<string, JudicialNews>();
  for (const item of items) {
    const key = item.originalUrl.replace(/\/+$/, '').toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
      continue;
    }
    const existingTime = Date.parse(existing.updatedAt ?? existing.publishedAt);
    const nextTime = Date.parse(item.updatedAt ?? item.publishedAt);
    if (nextTime > existingTime) {
      byKey.set(key, item);
    }
  }
  return [...byKey.values()].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
}

export function formatDateBR(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(time));
}

export function formatDateTimeBR(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(time));
}

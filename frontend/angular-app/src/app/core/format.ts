import { APP_CONFIG } from './config';

/**
 * priceCents is an integer count of hundredths. With no currency in the model (G-07)
 * we render the bare major-unit amount with tabular numerals and no symbol.
 */
export function formatMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
  const major = cents / 100;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major) + (APP_CONFIG.currencyLabel ? ` ${APP_CONFIG.currencyLabel}` : '');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Parses "yyyy-MM-ddTHH:mm:ss" as wall-clock parts. The value has no offset (G-08),
 * so we never convert timezones — we render the literal event-local time.
 */
export function parseLocalDateTime(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
}

export function formatEventDate(value: string | null | undefined): string {
  const d = parseLocalDateTime(value);
  if (!d) return value ?? 'Date to be announced';
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Compact date without weekday — for previews and dense rows. */
export function formatEventDateShort(value: string | null | undefined): string {
  const d = parseLocalDateTime(value);
  if (!d) return value ?? 'Date to be announced';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatEventTime(value: string | null | undefined): string {
  const d = parseLocalDateTime(value);
  if (!d) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Compact card line: "Fri 22 Jan · 21:00". Timezone qualifier is stated once per page. */
export function formatEventDayTime(value: string | null | undefined): string {
  const d = parseLocalDateTime(value);
  if (!d) return value ?? 'Date to be announced';
  const time = formatEventTime(value);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${time ? ` · ${time}` : ''}`;
}

/** Full qualifier per G-08: never silently assume a timezone. */
export function formatEventDateTime(value: string | null | undefined): string {
  const date = formatEventDate(value);
  const time = formatEventTime(value);
  if (!time) return `${date} (${APP_CONFIG.timezoneLabel})`;
  return `${date}, ${time} (${APP_CONFIG.timezoneLabel})`;
}

export function formatTimestamp(value: string | null | undefined): string {
  const d = parseLocalDateTime(value);
  if (!d) return value ?? '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatEventDate(value)}, ${hh}:${mm}`;
}

/** Deterministic short reference for a booking id (first 8 chars of the UUID). */
export function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

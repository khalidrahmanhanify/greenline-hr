import {
  addMonths as addMonthsFn,
  differenceInCalendarDays,
  differenceInMonths,
  format,
  formatDistanceStrict,
  isSameMonth,
  isSameYear,
  parseISO,
} from 'date-fns';

/** The API sends dates as 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM:SS' (database local time). */
export const toDate = (text: string) => parseISO(text.length === 7 ? `${text}-01` : text);
export const toISO = (date: Date) => format(date, 'yyyy-MM-dd');

export const fmtDate = (text: string | null | undefined, pattern = 'MMM d, yyyy') =>
  text ? format(toDate(text), pattern) : '—';
export const fmtTime = (text: string | null | undefined) => (text ? format(toDate(text), 'h:mm a') : '—');
export const fmtMonth = (text: string, pattern = 'MMMM yyyy') => format(toDate(text), pattern);

export const monthKey = (text: string) => text.slice(0, 7);
export const addMonths = (month: string, count: number) => format(addMonthsFn(toDate(month), count), 'yyyy-MM');

/** 'Jan 5 – 8, 2027', 'Dec 30, 2026 – Jan 2, 2027', or a single day. */
export function fmtRange(start: string, end: string) {
  const a = toDate(start);
  const b = toDate(end);
  if (start === end) return format(a, 'MMM d, yyyy');
  if (isSameMonth(a, b)) return `${format(a, 'MMM d')} – ${format(b, 'd, yyyy')}`;
  if (isSameYear(a, b)) return `${format(a, 'MMM d')} – ${format(b, 'MMM d, yyyy')}`;
  return `${format(a, 'MMM d, yyyy')} – ${format(b, 'MMM d, yyyy')}`;
}

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (n: number | null | undefined) => (n == null ? '—' : whole.format(n));
export const money2 = (n: number | null | undefined) => (n == null ? '—' : cents.format(n));
export const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const days = (n: number) => plural(n, 'day');
export const persons = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

export function fmtHours(h: number | null | undefined) {
  if (h == null) return '—';
  const minutes = Math.round(h * 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function tenure(hireDate: string, now: Date) {
  const months = Math.max(differenceInMonths(now, toDate(hireDate)), 0);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0 && m === 0) return 'Joined this month';
  return [y ? plural(y, 'year') : '', m ? plural(m, 'month') : ''].filter(Boolean).join(', ');
}

export const ago = (text: string, now: Date) => `${formatDistanceStrict(toDate(text), now)} ago`;

/** 'Today', 'Tomorrow', 'In 4 days' ... for the "who's out" lists. */
export function relativeDay(text: string, now: Date) {
  const diff = differenceInCalendarDays(toDate(text), toDate(toISO(now)));
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return format(toDate(text), 'EEEE');
  return format(toDate(text), 'MMM d');
}

export const initials = (name: string) =>
  name.split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

export const titleCase = (text: string) =>
  text.toLowerCase().replace(/_/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase());

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

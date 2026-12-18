import type { Match, StandingEntry } from '../types';

export function cls(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function todayYMD(): string {
  return new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

export function ymdToDash(ymd: string): string {
  if (!/^\d{8}$/.test(ymd)) return ymd;
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}

export function dashToYMD(date: string): string {
  return date.replace(/-/g, '');
}

export function isValidDash(date: string | null): date is string {
  return Boolean(date && /^\d{4}-\d{2}-\d{2}$/.test(date));
}

export function shiftDash(date: string, delta: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + delta));
  return next.toISOString().slice(0, 10);
}

export function dateFromDash(date: string): Date {
  return new Date(`${date}T12:00:00Z`);
}

export function formatLongDate(date: string, withYear = false): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(dateFromDash(date));
}

export function formatShortDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dateFromDash(date));
}

export function formatDayMonth(date: string, withWeekday = false): string {
  return new Intl.DateTimeFormat('en-GB', {
    ...(withWeekday ? { weekday: 'short' } : {}),
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dateFromDash(date));
}

export function formatKickoff(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatMatchDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatDateTimeLong(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatBirthDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function isoToDashLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function relativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date);
}

export function initials(name: string): string {
  const cleaned = name
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!cleaned.length) return '?';
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0]}${cleaned[cleaned.length - 1][0]}`.toUpperCase();
}

export function shortLeagueName(name: string): string {
  return name
    .replace(/^English /, '')
    .replace(/^Spanish /, '')
    .replace(/^Italian /, '')
    .replace(/^German /, '')
    .replace(/^French /, '')
    .replace(/^UEFA /, '');
}

export function liveMinute(match: Match): string {
  if (match.status.state !== 'in') return '';
  const raw = match.status.clock || match.status.detail || match.status.shortDetail || '';
  const cleaned = String(raw).replace(/^LIVE\s*/i, '').trim();
  return cleaned || 'LIVE';
}

export function statusText(match: Match): string {
  if (match.status.state === 'in') return liveMinute(match);
  if (match.status.state === 'post') {
    const detail = match.status.detail || match.status.shortDetail || 'FT';
    if (/full time/i.test(match.status.description || '') && !/[A-Z]{2,}/.test(detail)) return 'FT';
    return detail || 'FT';
  }
  return formatKickoff(match.date);
}

export function statusLong(match: Match): string {
  if (match.status.state === 'in') return `Live · ${liveMinute(match)}`;
  if (match.status.state === 'post') return match.status.description || 'Full Time';
  const today = todayYMD();
  const matchDay = isoToDashLocal(match.date).replace(/-/g, '');
  const day = matchDay === today ? 'Today' : formatShortDate(isoToDashLocal(match.date));
  return `${day} · ${formatKickoff(match.date)}`;
}

export function isTodayUTC(iso?: string | null): boolean {
  if (!iso) return false;
  return iso.slice(0, 10).replace(/-/g, '') === todayYMD();
}

export function standingPointsPerGame(entry: StandingEntry): string {
  if (!entry.played) return '0.00';
  return (entry.points / entry.played).toFixed(2);
}

export function ordinal(value: number): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

export function initialsFromJersey(jersey: string): string {
  return jersey ? `#${jersey}` : '—';
}

import { useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, LoaderCircle, RefreshCw, Star } from 'lucide-react';
import { cls, initials } from '../lib/format';

/* ------------------------------- logo helpers ------------------------------ */

interface LeagueLike {
  name: string;
  shortName?: string;
  logo: string | null;
  flag?: string | null;
}

const MONO_COLORS = [
  ['#dcece4', '#174234'],
  ['#f6e8c4', '#5b430f'],
  ['#e1e8f7', '#253c70'],
  ['#f7e0d8', '#7c311b'],
  ['#e4e9dc', '#34491d'],
  ['#efe3ef', '#5d2f5e'],
];

function monoStyle(name: string): { background: string; color: string } {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) % 9973;
  const [background, color] = MONO_COLORS[hash % MONO_COLORS.length];
  return { background, color };
}

function softColor(hex: string | null, alpha = 0.16): string | undefined {
  if (!hex) return undefined;
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((char) => char + char)
          .join('')
      : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) return undefined;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function LeagueMark({
  league,
  size = 28,
  className,
}: {
  league: LeagueLike;
  size?: number;
  className?: string;
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [flagFailed, setFlagFailed] = useState(false);
  useEffect(() => {
    setLogoFailed(false);
    setFlagFailed(false);
  }, [league.logo, league.flag]);

  const style = { width: size, height: size };

  if (league.logo && !logoFailed) {
    return (
      <img
        className={cls('league-mark', className)}
        style={style}
        src={league.logo}
        alt=""
        loading="lazy"
        onError={() => setLogoFailed(true)}
      />
    );
  }
  if (league.flag && !flagFailed) {
    return (
      <img
        className={cls('league-mark league-mark-flag', className)}
        style={style}
        src={league.flag}
        alt=""
        loading="lazy"
        onError={() => setFlagFailed(true)}
      />
    );
  }
  return (
    <span
      className={cls('league-mark league-mark-mono', className)}
      style={{ ...style, ...monoStyle(league.shortName || league.name), fontSize: Math.max(9, size * 0.34) }}
      aria-hidden="true"
    >
      {initials(league.shortName || league.name).slice(0, 2)}
    </span>
  );
}

interface TeamLike {
  name: string;
  shortName?: string;
  logo: string | null;
  color?: string | null;
}

export function TeamCrest({
  team,
  size = 28,
  className,
}: {
  team: TeamLike;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [team.logo]);
  const style = { width: size, height: size };

  if (team.logo && !failed) {
    return (
      <img
        className={cls('team-crest', className)}
        style={style}
        src={team.logo}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      className={cls('team-crest team-crest-fallback', className)}
      style={{
        ...style,
        background: softColor(team.color || null, 0.18) || 'var(--forest-100)',
        color: team.color || 'var(--forest-900)',
        fontSize: Math.max(9, size * 0.34),
      }}
      aria-hidden="true"
    >
      {initials(team.shortName || team.name).slice(0, 2)}
    </span>
  );
}

export function StarButton({
  active,
  onClick,
  label,
  size = 16,
  tone = 'default',
  className,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  size?: number;
  tone?: 'default' | 'dark' | 'plain';
  className?: string;
}) {
  return (
    <button
      type="button"
      className={cls('star-btn', active && 'is-active', tone === 'dark' && 'on-dark', tone === 'plain' && 'is-plain', className)}
      aria-pressed={active}
      aria-label={label}
      title={active ? label.replace(/^Add /, 'Remove ') : label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
    >
      <Star size={size} strokeWidth={2} fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}

export function FormBadge({ result, title }: { result: string; title?: string }) {
  const normalized = (result || '').toUpperCase();
  const key = normalized === 'W' ? 'w' : normalized === 'L' ? 'l' : 'd';
  return (
    <span className={cls('form-badge', `form-${key}`)} title={title || `Result: ${normalized}`}>
      {normalized || '–'}
    </span>
  );
}

export function FormStrip({ form }: { form: string[] }) {
  if (!form.length) return <span className="muted-dash">—</span>;
  return (
    <span className="form-strip">
      {form.map((item, index) => (
        <FormBadge key={`${item}-${index}`} result={item} />
      ))}
    </span>
  );
}

export function LoadingState({ label = 'Loading football data' }: { label?: string }) {
  return (
    <div className="panel loading-state" role="status" aria-live="polite">
      <LoaderCircle size={22} className="spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  title = 'That did not load',
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div className="panel state-card error-card" role="alert">
      <span className="state-icon">
        <AlertCircle size={24} aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  text,
  icon,
  children,
}: {
  title: string;
  text?: string;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="panel state-card empty-card">
      {icon && <span className="state-icon">{icon}</span>}
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {children && <div className="state-actions">{children}</div>}
    </div>
  );
}

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

export function Tabs({
  tabs,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div className={cls('tabs', className)} role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          className={cls('tab', value === tab.id && 'active')}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

const SOURCE_LABELS: Record<string, string> = {
  bbc: 'BBC',
  guardian: 'G',
  sky: 'Sky',
  cbs: 'CBS',
  yahoo: 'YH',
  independent: 'IND',
  f365: 'F365',
  talksport: 'TS',
  fourfourtwo: '442',
  sportingnews: 'SN',
  espn: 'ESPN',
};

export function SourceBadge({ article }: { article: { sourceKey: string; source: string } }) {
  return (
    <span className={cls('source-badge', `src-${article.sourceKey}`)}>
      <span className="source-glyph" aria-hidden="true">
        {SOURCE_LABELS[article.sourceKey] || article.source.slice(0, 2).toUpperCase()}
      </span>
      {article.source}
    </span>
  );
}

export { softColor };

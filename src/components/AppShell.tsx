import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { CalendarDays, ChevronRight, Newspaper, Search, Star, Trophy } from 'lucide-react';
import type { LeaguesResponse } from '../types';
import { useApi } from '../lib/api';
import { useFavorites } from '../lib/favorites';
import { cls, formatLongDate, todayYMD, ymdToDash } from '../lib/format';
import { LeagueMark } from './ui';
import { SearchOverlay } from './SearchOverlay';

const POPULAR_LEAGUES = [
  { slug: 'eng.1', name: 'Premier League' },
  { slug: 'esp.1', name: 'LALIGA' },
  { slug: 'ita.1', name: 'Serie A' },
  { slug: 'ger.1', name: 'Bundesliga' },
  { slug: 'uefa.champions', name: 'Champions League' },
];

function Brand({ className }: { className?: string }) {
  return (
    <Link to="/" className={cls('brand', className)} aria-label="Touchline home">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="26" height="26">
          <path d="M5.5 7.5h21v4.2h-8.2V25h-4.6V11.7H5.5z" fill="currentColor" />
          <circle cx="24.5" cy="23" r="3.3" fill="#ff5a2e" />
        </svg>
      </span>
      <span className="brand-word">touchline</span>
    </Link>
  );
}

function sectionName(pathname: string): string {
  if (pathname === '/' || pathname.startsWith('/match/')) return 'Match centre';
  if (pathname === '/leagues') return 'League directory';
  if (pathname.startsWith('/league/')) return 'League';
  if (pathname.startsWith('/team/')) return 'Team';
  if (pathname.startsWith('/player/')) return 'Player';
  if (pathname.startsWith('/news')) return 'News';
  if (pathname.startsWith('/favorites')) return 'Favorites';
  return 'Touchline';
}

export function AppShell() {
  const location = useLocation();
  const pathname = location.pathname;
  const favorites = useFavorites();
  const catalog = useApi<LeaguesResponse>('/leagues');
  const [searchOpen, setSearchOpen] = useState(false);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const openSearch = useCallback(() => setSearchOpen(true), []);

  const favCount = favorites.leagues.length + favorites.teams.length + favorites.players.length;

  useEffect(() => {
    window.scrollTo(0, 0);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    const onOpenEvent = () => setSearchOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchline:search', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('touchline:search', onOpenEvent);
    };
  }, []);

  const isScores = pathname === '/' || pathname.startsWith('/match/');
  const isLeagues = pathname.startsWith('/leagues') || pathname.startsWith('/league/');
  const isNews = pathname.startsWith('/news');
  const isFavorites = pathname.startsWith('/favorites');

  const catalogBySlug = new Map((catalog.data?.leagues ?? []).map((league) => [league.slug, league]));
  const pinned =
    favorites.leagues.length > 0
      ? favorites.leagues.slice(0, 5).map((league) => ({
          slug: league.slug,
          name: league.name,
          shortName: league.name,
          logo: league.logo,
          flag: null,
        }))
      : POPULAR_LEAGUES.map((league) => {
          const entry = catalogBySlug.get(league.slug);
          return {
            slug: league.slug,
            name: league.name,
            shortName: league.name,
            logo: entry?.logo ?? null,
            flag: entry?.flag ?? null,
          };
        });
  const totalLeagues = catalog.data?.count ?? null;
  const totalCountries = catalog.data?.countries.length ?? null;

  const navItems = [
    { id: 'scores', label: 'Scores', to: '/', active: isScores, icon: CalendarDays },
    { id: 'leagues', label: 'Leagues', to: '/leagues', active: isLeagues, icon: Trophy },
    { id: 'news', label: 'News', to: '/news', active: isNews, icon: Newspaper },
    { id: 'favorites', label: 'Favorites', to: '/favorites', active: isFavorites, icon: Star, count: favCount },
  ];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <aside className="sidebar" aria-label="Main navigation">
        <Brand />
        <p className="side-tagline">The football desk for every league.</p>

        <nav className="side-nav" aria-label="Scores, leagues, news and favorites">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                to={item.to}
                className={cls('nav-link', item.active && 'active')}
                aria-current={item.active ? 'page' : undefined}
              >
                <Icon size={19} strokeWidth={2} aria-hidden="true" className="nav-icon" />
                <span>{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="nav-count">{item.count}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="side-pinned">
          <p className="side-label">
            {favorites.leagues.length > 0 ? 'Pinned leagues' : 'Popular leagues'}
          </p>
          {pinned.map((league) => (
            <Link key={league.slug} to={`/league/${league.slug}`} className="side-league">
              <span className="side-league-logo">
                <LeagueMark league={league} size={18} />
              </span>
              <span>{league.name}</span>
            </Link>
          ))}
          <Link to="/leagues" className="side-all">
            {totalLeagues ? `See all ${totalLeagues} competitions` : 'See all competitions'}
            <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <div className="side-foot">
          <p className="side-live">
            <span className="live-dot" aria-hidden="true" />
            Live scores from ESPN
          </p>
          <p>
            {totalLeagues && totalCountries
              ? `${totalLeagues} competitions across ${totalCountries} countries and regions.`
              : 'Hundreds of competitions across the world.'}
          </p>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <Brand className="mobile-brand" />
          <div className="topbar-context">
            <span className="topbar-section">{sectionName(pathname)}</span>
            <span className="topbar-date">{formatLongDate(ymdToDash(todayYMD()), true)}</span>
          </div>
          <button type="button" className="search-trigger" onClick={openSearch} aria-label="Search">
            <Search size={16} aria-hidden="true" />
            <span className="search-trigger-text">Search teams, players, leagues</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
          <div className="topbar-right">
            <span className="live-chip">
              <span className="live-dot" aria-hidden="true" />
              Live scores
            </span>
          </div>
        </header>

        <main id="main-content" tabIndex={-1}>
          <Outlet />
        </main>

        <footer className="site-footer">
          <p>
            <strong>Touchline</strong> is an independent football matchday desk. Scores, tables and
            statistics come from ESPN. News comes from BBC Sport, The Guardian, Sky Sports and ESPN.
          </p>
          <div className="footer-links">
            <Link to="/leagues">All leagues</Link>
            <Link to="/news">News</Link>
            <Link to="/favorites">Favorites</Link>
          </div>
        </footer>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              to={item.to}
              className={cls('mnav-item', item.active && 'active')}
              aria-current={item.active ? 'page' : undefined}
            >
              <span className="mnav-icon-wrap">
                <Icon size={20} strokeWidth={2} aria-hidden="true" />
                {item.count !== undefined && item.count > 0 && (
                  <span className="mnav-count">{item.count > 9 ? '9+' : item.count}</span>
                )}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <SearchOverlay open={searchOpen} onClose={closeSearch} />
    </div>
  );
}

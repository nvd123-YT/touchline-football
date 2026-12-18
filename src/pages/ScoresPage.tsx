import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  RefreshCw,
  Star,
} from 'lucide-react';
import type { LeaguesResponse, Match, NewsResponse, ScoresResponse } from '../types';
import { useApi } from '../lib/api';
import { useFavorites } from '../lib/favorites';
import {
  cls,
  formatKickoff,
  formatLongDate,
  formatMatchDate,
  formatShortDate,
  isoToDashLocal,
  liveMinute,
  relativeTime,
  shiftDash,
  todayYMD,
  ymdToDash,
} from '../lib/format';
import {
  EmptyState,
  ErrorState,
  LeagueMark,
  StarButton,
  Tabs,
  TeamCrest,
  type TabItem,
} from '../components/ui';
import { MatchList } from '../components/MatchRow';

type MatchFilter = 'all' | 'live' | 'upcoming' | 'results';

function FeaturedMatch({ match }: { match: Match }) {
  const live = match.status.state === 'in';
  const post = match.status.state === 'post';
  const pre = match.status.state === 'pre';
  const localDash = isoToDashLocal(match.date);
  return (
    <Link to={`/match/${match.leagueSlug}/${match.id}`} className="featured-match">
      <svg className="pitch-art" viewBox="0 0 760 280" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <line x1="380" y1="0" x2="380" y2="280" />
          <circle cx="380" cy="140" r="74" />
          <circle cx="380" cy="140" r="3" fill="currentColor" />
          <rect x="-60" y="58" width="130" height="164" rx="2" />
          <rect x="-30" y="98" width="70" height="84" rx="2" />
          <rect x="690" y="58" width="130" height="164" rx="2" />
          <rect x="720" y="98" width="70" height="84" rx="2" />
        </g>
      </svg>

      <div className="featured-top">
        <span className="featured-league">
          <span className="featured-league-logo">
            <LeagueMark
              league={{ name: match.leagueName, logo: match.leagueLogo, flag: null }}
              size={22}
            />
          </span>
          <span>{match.leagueName}</span>
          {match.leagueCountry && <span className="featured-country">{match.leagueCountry}</span>}
        </span>
        <span className={cls('featured-pill', live && 'is-live')}>
          {live && <span className="live-dot" aria-hidden="true" />}
          {live ? `Live · ${liveMinute(match)}` : post ? match.status.description || 'Full time' : 'Upcoming'}
        </span>
      </div>

      <div className="featured-body">
        <div className="featured-team featured-home">
          <span className="featured-crest">
            <TeamCrest team={match.home} size={58} />
          </span>
          <span className="featured-name">{match.home.name}</span>
        </div>

        <div className="featured-center">
          {pre ? (
            <>
              <span className="featured-kickoff">{formatKickoff(match.date)}</span>
              <span className="featured-center-label">{formatShortDate(localDash)}</span>
            </>
          ) : (
            <>
              <span className="featured-score">
                {match.home.score ?? '–'}
                <i>–</i>
                {match.away.score ?? '–'}
              </span>
              <span className="featured-center-label">
                {live ? liveMinute(match) : match.status.description || 'Full time'}
              </span>
            </>
          )}
        </div>

        <div className="featured-team featured-away">
          <span className="featured-crest">
            <TeamCrest team={match.away} size={58} />
          </span>
          <span className="featured-name">{match.away.name}</span>
        </div>
      </div>

      <div className="featured-foot">
        <span className="featured-meta">
          {match.venue ? (
            <>
              <MapPin size={14} aria-hidden="true" />
              {match.venue}
            </>
          ) : (
            <>
              <Clock size={14} aria-hidden="true" />
              {formatMatchDate(match.date)}
            </>
          )}
        </span>
        <span className="featured-cta">
          Open match centre
          <ArrowUpRight size={16} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

function ScoresSkeleton({ label }: { label: string }) {
  return (
    <div className="scores-skeleton" role="status" aria-live="polite">
      <p className="skeleton-label">{label}</p>
      {[0, 1, 2].map((item) => (
        <div className="skeleton-group" key={item}>
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-line" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

export function ScoresPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const todayDash = ymdToDash(todayYMD());
  const dateParam = searchParams.get('date');
  const date =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayDash;
  const scope: 'top' | 'all' = searchParams.get('scope') === 'all' ? 'all' : 'top';

  const [filter, setFilter] = useState<MatchFilter>('all');
  const [favOnly, setFavOnly] = useState(false);
  const favorites = useFavorites();

  const catalogState = useApi<LeaguesResponse>('/leagues');
  const scoresState = useApi<ScoresResponse>(
    `/scores?date=${date.replace(/-/g, '')}&scope=${scope}`,
  );
  const newsState = useApi<NewsResponse>('/news');
  const data = scoresState.data;
  const totalLeagues = data?.totalLeagues ?? catalogState.data?.count ?? null;

  const goTo = (nextDate: string, nextScope: 'top' | 'all' = scope) => {
    const next = new URLSearchParams(searchParams);
    next.set('date', nextDate);
    if (nextScope === 'all') next.set('scope', 'all');
    else next.delete('scope');
    setSearchParams(next, { replace: true });
  };

  const groups = data?.leagues ?? [];
  const allMatches = useMemo(() => groups.flatMap((group) => group.matches), [groups]);
  const liveCount = allMatches.filter((match) => match.status.state === 'in').length;
  const upcomingCount = allMatches.filter((match) => match.status.state === 'pre').length;
  const finishedCount = allMatches.filter((match) => match.status.state === 'post').length;

  const featured = useMemo(() => {
    const live = allMatches.find((match) => match.status.state === 'in');
    if (live) return live;
    const marquee = ['eng.1', 'esp.1', 'uefa.champions', 'ita.1', 'ger.1', 'fra.1'];
    const bigLeague = allMatches.find(
      (match) => marquee.includes(match.leagueSlug) && match.status.state === 'pre',
    );
    return (
      bigLeague ||
      allMatches.find((match) => match.status.state === 'pre') ||
      allMatches[0] ||
      null
    );
  }, [allMatches]);

  const favLeagueSlugs = useMemo(
    () => new Set(favorites.leagues.map((league) => league.slug)),
    [favorites.leagues],
  );
  const favTeamIds = useMemo(() => new Set(favorites.teams.map((team) => team.id)), [favorites.teams]);

  const filteredGroups = useMemo(() => {
    return groups
      .map((group) => ({
        league: group.league,
        matches: group.matches.filter((match) => {
          const statusOk =
            filter === 'all' ||
            (filter === 'live' && match.status.state === 'in') ||
            (filter === 'upcoming' && match.status.state === 'pre') ||
            (filter === 'results' && match.status.state === 'post');
          if (!statusOk) return false;
          if (!favOnly) return true;
          return (
            favLeagueSlugs.has(group.league.slug) ||
            favTeamIds.has(match.home.id) ||
            favTeamIds.has(match.away.id)
          );
        }),
      }))
      .filter((group) => group.matches.length > 0);
  }, [groups, filter, favOnly, favLeagueSlugs, favTeamIds]);

  const tabs: TabItem[] = [
    { id: 'all', label: 'All', count: allMatches.length },
    { id: 'live', label: 'Live', count: liveCount },
    { id: 'upcoming', label: 'Upcoming', count: upcomingCount },
    { id: 'results', label: 'Results', count: finishedCount },
  ];

  const hasFavorites = favorites.leagues.length + favorites.teams.length + favorites.players.length > 0;
  const scopeLabel = scope === 'top' ? 'top leagues' : 'all competitions';

  let emptyNode = null;
  if (!scoresState.loading && !scoresState.error && filteredGroups.length === 0) {
    if (favOnly && !hasFavorites) {
      emptyNode = (
        <EmptyState
          icon={<Star size={22} />}
          title="No favorites yet"
          text="Pin a team or league with the star button. Their matches will show up here."
        >
          <Link className="btn btn-primary" to="/leagues">
            Browse leagues
          </Link>
          <button type="button" className="btn btn-ghost" onClick={() => setFavOnly(false)}>
            Show all matches
          </button>
        </EmptyState>
      );
    } else if (favOnly) {
      emptyNode = (
        <EmptyState
          icon={<Star size={22} />}
          title="No favorite matches in this view"
          text={`None of your pinned teams or leagues play in the ${scopeLabel} on this date.`}
        >
          <button type="button" className="btn btn-ghost" onClick={() => setFavOnly(false)}>
            Show all matches
          </button>
          {scope === 'top' && (
            <button type="button" className="btn btn-primary" onClick={() => goTo(date, 'all')}>
              Show all {totalLeagues ?? ''} leagues
            </button>
          )}
        </EmptyState>
      );
    } else if (filter === 'live') {
      emptyNode = (
        <EmptyState
          icon={<Clock size={22} />}
          title="No live matches right now"
          text="The ball is not rolling in this view. Check what is coming up, or scan every competition."
        >
          <button type="button" className="btn btn-primary" onClick={() => setFilter('upcoming')}>
            See upcoming matches
          </button>
          {scope === 'top' && (
            <button type="button" className="btn btn-ghost" onClick={() => goTo(date, 'all')}>
              Show all {totalLeagues ?? ''} leagues
            </button>
          )}
        </EmptyState>
      );
    } else if (filter === 'results' || filter === 'upcoming') {
      emptyNode = (
        <EmptyState
          icon={<CalendarDays size={22} />}
          title={filter === 'results' ? 'No results on this date' : 'No upcoming matches on this date'}
          text={
            filter === 'results'
              ? 'Try the previous day or widen the search to every competition.'
              : 'Try the next day or widen the search to every competition.'
          }
        >
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => goTo(shiftDash(date, filter === 'results' ? -1 : 1))}
          >
            {filter === 'results' ? 'Previous day' : 'Next day'}
          </button>
          {scope === 'top' && (
            <button type="button" className="btn btn-ghost" onClick={() => goTo(date, 'all')}>
              Show all {totalLeagues ?? ''} leagues
            </button>
          )}
        </EmptyState>
      );
    } else {
      emptyNode = (
        <EmptyState
          icon={<CalendarDays size={22} />}
          title={scope === 'top' ? 'No matches in the top leagues on this date' : 'No matches on this date'}
          text="There may still be football on another day. Move to the previous or next day."
        >
          {scope === 'top' && (
            <button type="button" className="btn btn-primary" onClick={() => goTo(date, 'all')}>
              Show all {totalLeagues ?? ''} leagues
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => goTo(shiftDash(date, -1))}>
            Previous day
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => goTo(shiftDash(date, 1))}>
            Next day
          </button>
        </EmptyState>
      );
    }
  }

  return (
    <div className="page scores-page">
      <header className="page-head">
        <div>
          <p className="kicker">Match centre</p>
          <h1 className="page-title">
            {date === todayDash ? 'Today on the pitch' : formatLongDate(date)}
          </h1>
          <p className="lede">
            {formatLongDate(date, date !== todayDash)}
            {data
              ? ` · ${data.totalMatches} ${data.totalMatches === 1 ? 'match' : 'matches'} across ${data.loaded} ${
                  data.loaded === 1 ? 'competition' : 'competitions'
                }`
              : ' · Loading matches'}
            <span className="lede-note">Kickoffs in your local time</span>
          </p>
        </div>

        <div className="date-switcher" role="group" aria-label="Choose match date">
          <button
            type="button"
            className="icon-btn"
            onClick={() => goTo(shiftDash(date, -1))}
            aria-label="Previous day"
          >
            <ChevronLeft size={18} />
          </button>
          <label className="date-input-wrap">
            <CalendarDays size={15} aria-hidden="true" />
            <input
              type="date"
              value={date}
              onChange={(event) => {
                if (event.target.value) goTo(event.target.value);
              }}
              aria-label="Match date"
            />
          </label>
          <button
            type="button"
            className="icon-btn"
            onClick={() => goTo(shiftDash(date, 1))}
            aria-label="Next day"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm today-btn"
            onClick={() => goTo(todayDash)}
            disabled={date === todayDash}
          >
            Today
          </button>
        </div>
      </header>

      {featured && <FeaturedMatch match={featured} />}

      <div className="scores-layout">
        <section className="scores-main" aria-label="Match list">
          <div className="toolbar">
            <Tabs
              tabs={tabs}
              value={filter}
              onChange={(id) => setFilter(id as MatchFilter)}
              ariaLabel="Filter matches by status"
              className="toolbar-tabs"
            />
            <div className="toolbar-controls">
              <div className="segmented" role="group" aria-label="League coverage">
                <button
                  type="button"
                  className={cls(scope === 'top' && 'active')}
                  aria-pressed={scope === 'top'}
                  onClick={() => goTo(date, 'top')}
                >
                  Top leagues
                </button>
                <button
                  type="button"
                  className={cls(scope === 'all' && 'active')}
                  aria-pressed={scope === 'all'}
                  onClick={() => goTo(date, 'all')}
                >
                  All {totalLeagues ?? ''} leagues
                </button>
              </div>
              <button
                type="button"
                className={cls('fav-toggle', favOnly && 'active')}
                aria-pressed={favOnly}
                onClick={() => setFavOnly((value) => !value)}
              >
                <Star size={14} fill={favOnly ? 'currentColor' : 'none'} aria-hidden="true" />
                Favorites
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={scoresState.reload}
                aria-label="Refresh scores"
                title="Refresh scores"
                disabled={scoresState.loading}
              >
                <RefreshCw size={16} className={cls(scoresState.loading && 'spin')} />
              </button>
            </div>
          </div>

          {scoresState.loading ? (
            <ScoresSkeleton
              label={
                scope === 'all'
                  ? `Loading matches from all ${totalLeagues ?? ''} competitions…`
                  : 'Loading matches from the top leagues…'
              }
            />
          ) : scoresState.error ? (
            <ErrorState message={scoresState.error.message} onRetry={scoresState.reload} />
          ) : emptyNode ? (
            emptyNode
          ) : (
            <div className="league-groups">
              {filteredGroups.map(({ league, matches }) => (
                <article className="league-group" key={league.slug}>
                  <header className="league-group-head">
                    <Link to={`/league/${league.slug}`} className="league-group-id">
                      <span className="league-group-logo">
                        <LeagueMark league={league} size={26} />
                      </span>
                      <span className="league-group-text">
                        <span className="league-group-name">{league.name}</span>
                        <span className="league-group-country">
                          {league.country || 'International'}
                        </span>
                      </span>
                    </Link>
                    <div className="league-group-actions">
                      <Link to={`/league/${league.slug}?tab=table`} className="text-link">
                        Table
                      </Link>
                      <Link to={`/league/${league.slug}?tab=stats`} className="text-link">
                        Stats
                      </Link>
                      <StarButton
                        active={favorites.isLeagueFav(league.slug)}
                        onClick={() => favorites.toggleLeague(league)}
                        label={`Add ${league.name} to favorites`}
                        size={15}
                        tone="plain"
                      />
                    </div>
                  </header>
                  <MatchList matches={matches} />
                </article>
              ))}
              {scope === 'top' && (
                <div className="scan-more">
                  <p>
                    Showing {data?.loaded} of {data?.scanned} top competitions.
                    {totalLeagues ? ` There are ${totalLeagues} in the full directory.` : ''}
                  </p>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => goTo(date, 'all')}>
                    Show all {totalLeagues ?? ''} leagues
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="rail" aria-label="Favorites, news and leagues">
          <section className="panel rail-card">
            <div className="panel-head">
              <h2 className="panel-title">Your touchline</h2>
              {hasFavorites && (
                <Link to="/favorites" className="panel-link">
                  Manage
                </Link>
              )}
            </div>
            {hasFavorites ? (
              <div className="rail-favs">
                {favorites.teams.slice(0, 4).map((team) => (
                  <Link
                    key={team.id}
                    to={
                      team.slug
                        ? `/team/${team.slug}/${team.id}`
                        : '/favorites'
                    }
                    className="rail-team"
                  >
                    <TeamCrest team={{ name: team.name, logo: team.logo, color: team.color }} size={28} />
                    <span className="rail-team-text">
                      <span className="rail-team-name">{team.name}</span>
                      {team.leagueName && <span className="rail-team-sub">{team.leagueName}</span>}
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                ))}
                {favorites.leagues.slice(0, 4).map((league) => (
                  <Link key={league.slug} to={`/league/${league.slug}`} className="rail-team">
                    <LeagueMark league={{ name: league.name, logo: league.logo, flag: null }} size={26} />
                    <span className="rail-team-text">
                      <span className="rail-team-name">{league.name}</span>
                      <span className="rail-team-sub">{league.country || 'Competition'}</span>
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                ))}
                {favorites.players.slice(0, 3).map((player) => (
                  <Link
                    key={player.id}
                    to={`/player/${player.slug}/${player.id}`}
                    className="rail-team"
                  >
                    <span className="rail-player-badge">{player.jersey ? `#${player.jersey}` : '•'}</span>
                    <span className="rail-team-text">
                      <span className="rail-team-name">{player.name}</span>
                      <span className="rail-team-sub">{player.teamName || 'Player'}</span>
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rail-empty">
                <p>Pin the teams and leagues you follow so their matches are easy to find.</p>
                <Link to="/leagues" className="btn btn-soft btn-sm">
                  Find a league
                </Link>
              </div>
            )}
          </section>

          <section className="panel rail-card">
            <div className="panel-head">
              <h2 className="panel-title">Latest news</h2>
              <Link to="/news" className="panel-link">
                All news
              </Link>
            </div>
            {newsState.loading ? (
              <p className="rail-note">Loading the latest stories…</p>
            ) : newsState.data?.articles.length ? (
              <div className="rail-news">
                {newsState.data.articles.slice(0, 4).map((article) => (
                  <a
                    key={article.id}
                    href={article.link}
                    target="_blank"
                    rel="noreferrer"
                    className="rail-news-item"
                  >
                    <span className="rail-news-meta">
                      {article.source} · {relativeTime(article.published)}
                    </span>
                    <span className="rail-news-title">{article.title}</span>
                  </a>
                ))}
              </div>
            ) : (
              <p className="rail-note">News is unavailable right now.</p>
            )}
          </section>

          <section className="rail-leagues-card">
            <span className="rail-big-number">{totalLeagues ?? '—'}</span>
            <h2>Every competition has a home</h2>
            <p>Tables, fixtures, squad lists and stat leaders for leagues on six continents.</p>
            <Link to="/leagues" className="rail-leagues-link">
              Open league directory
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

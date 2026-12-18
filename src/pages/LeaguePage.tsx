import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ExternalLink,
  Info,
  Newspaper,
  Star,
  Trophy,
} from 'lucide-react';
import type {
  BracketRound,
  Leader,
  LeagueBundle,
  LeagueHistoryResponse,
  LeagueScoreboardResponse,
  Match,
  NewsArticle,
  StandingEntry,
} from '../types';
import { useApi } from '../lib/api';
import { useFavorites } from '../lib/favorites';
import {
  cls,
  formatLongDate,
  initials,
  isoToDashLocal,
  relativeTime,
} from '../lib/format';
import {
  EmptyState,
  ErrorState,
  LeagueMark,
  LoadingState,
  StarButton,
  Tabs,
  TeamCrest,
  type TabItem,
} from '../components/ui';
import { StandingsLegend, StandingsTable } from '../components/StandingsTable';
import { MatchList } from '../components/MatchRow';

type LeagueTab = 'overview' | 'table' | 'matches' | 'bracket' | 'stats' | 'teams' | 'history' | 'news';
type MatchFilter = 'all' | 'upcoming' | 'results';

const VALID_TABS: LeagueTab[] = [
  'overview',
  'table',
  'matches',
  'bracket',
  'stats',
  'teams',
  'history',
  'news',
];

function LeaderRow({
  leader,
  slug,
  statLabel,
  showRank = false,
}: {
  leader: Leader;
  slug: string;
  statLabel: string;
  showRank?: boolean;
}) {
  const content = (
    <>
      {showRank && <span className="leader-rank">{leader.rank}</span>}
      <span className="avatar-sm" aria-hidden="true">
        {initials(leader.name)}
      </span>
      <span className="leader-info">
        <span className="leader-name">{leader.name}</span>
        <span className="leader-team">
          {[leader.teamName, leader.position].filter(Boolean).join(' · ') || 'Player'}
        </span>
      </span>
      <span className="leader-value">
        {leader.statValue ?? leader.value}
        <small>
          {statLabel}
          {leader.matches ? ` · ${leader.matches} apps` : ''}
        </small>
      </span>
    </>
  );
  if (!leader.athleteId) {
    return <div className="leader-row">{content}</div>;
  }
  return (
    <Link to={`/player/${slug}/${leader.athleteId}`} className="leader-row leader-row-link">
      {content}
    </Link>
  );
}

function BracketPlaceholder() {
  return (
    <div className="bracket-match is-placeholder" aria-label="Tie to be decided">
      <span className="bracket-match-top">
        <span>To be decided</span>
      </span>
      <span className="bracket-team">
        <i className="bracket-tbd-dot" aria-hidden="true" />
        <span className="bracket-team-name">TBD</span>
        <span className="bracket-team-score">–</span>
      </span>
      <span className="bracket-team">
        <i className="bracket-tbd-dot" aria-hidden="true" />
        <span className="bracket-team-name">TBD</span>
        <span className="bracket-team-score">–</span>
      </span>
    </div>
  );
}

function BracketMatch({ match, slug, compact = false }: { match: Match; slug: string; compact?: boolean }) {
  const finished = match.status.state === 'post';
  const live = match.status.state === 'in';
  const kickoff = new Date(match.date);
  const shortDate = Number.isNaN(kickoff.getTime())
    ? match.date.slice(5, 10)
    : kickoff.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <Link
      to={`/match/${slug}/${match.id}`}
      className={cls('bracket-match', compact && 'is-compact', live && 'is-live')}
      title={`${match.home.name} vs ${match.away.name}`}
    >
      <span className="bracket-match-top">
        <span>{shortDate}</span>
        <span className={cls('bracket-match-status', live && 'is-live')}>
          {live ? 'Live' : finished ? match.note || 'FT' : 'Scheduled'}
        </span>
      </span>
      <span className={cls('bracket-team', finished && match.home.winner && 'is-winner')}>
        <TeamCrest team={match.home} size={22} />
        <span className="bracket-team-name">{match.home.name}</span>
        <span className="bracket-team-score">{match.home.score ?? '–'}</span>
      </span>
      <span className={cls('bracket-team', finished && match.away.winner && 'is-winner')}>
        <TeamCrest team={match.away} size={22} />
        <span className="bracket-team-name">{match.away.name}</span>
        <span className="bracket-team-score">{match.away.score ?? '–'}</span>
      </span>
      {match.leg && <span className="bracket-leg">{match.leg}</span>}
    </Link>
  );
}

function NewsRow({ article }: { article: NewsArticle }) {
  return (
    <a className="league-news-row" href={article.link} target="_blank" rel="noreferrer">
      {article.image && (
        <span className="league-news-image">
          <img
            src={article.image}
            alt=""
            loading="lazy"
            onError={(event) => {
              (event.currentTarget.parentElement as HTMLElement).style.display = 'none';
            }}
          />
        </span>
      )}
      <span className="league-news-body">
        <span className="league-news-meta">
          {article.source} · {relativeTime(article.published)}
        </span>
        <span className="league-news-title">{article.title}</span>
        {article.description && <span className="league-news-desc">{article.description}</span>}
      </span>
      <ExternalLink size={15} className="league-news-ext" aria-hidden="true" />
    </a>
  );
}

function NumberTile({
  label,
  value,
  team,
  slug,
}: {
  label: string;
  value: string;
  team: StandingEntry['team'];
  slug: string;
}) {
  return (
    <div className="number-tile">
      <span className="number-tile-label">{label}</span>
      <span className="number-tile-value">{value}</span>
      <Link to={`/team/${slug}/${team.id}`} className="number-tile-team">
        <TeamCrest team={team} size={24} />
        <span>{team.name}</span>
      </Link>
    </div>
  );
}

function OverviewFixtures({ fixtures }: { fixtures: Match[] }) {
  const now = Date.now();
  const upcoming = fixtures
    .filter((match) => match.status.state === 'pre' || new Date(match.date).getTime() >= now)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const recent = fixtures
    .filter((match) => match.status.state === 'post')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const picked = [...upcoming.slice(0, 4)];
  if (picked.length < 4) picked.push(...recent.slice(0, 4 - picked.length));
  if (!picked.length) picked.push(...fixtures.slice(0, 4));
  return picked.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

export function LeaguePage() {
  const { slug = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const favorites = useFavorites();

  const tabParam = searchParams.get('tab');
  const tab: LeagueTab = VALID_TABS.includes(tabParam as LeagueTab)
    ? (tabParam as LeagueTab)
    : 'overview';
  const seasonParam = searchParams.get('season') || '';
  const state = useApi<LeagueBundle>(
    slug ? `/league/${slug}?season=${encodeURIComponent(seasonParam)}` : null,
  );
  const data = state.data;

  const [groupIndex, setGroupIndex] = useState(0);
  const [matchFilter, setMatchFilter] = useState<MatchFilter>('all');
  const [lookupInput, setLookupInput] = useState('');
  const [lookupDate, setLookupDate] = useState<string | null>(null);
  const lookupState = useApi<LeagueScoreboardResponse>(
    slug && lookupDate
      ? `/league/${slug}/scoreboard?date=${lookupDate.replace(/-/g, '')}`
      : null,
  );
  const historyState = useApi<LeagueHistoryResponse>(
    slug && tab === 'history' ? `/league/${slug}/history` : null,
  );
  const [earlyIndex, setEarlyIndex] = useState(0);
  const earlyCount = data?.earlyRounds?.length ?? 0;
  useEffect(() => {
    setEarlyIndex(Math.max(0, earlyCount - 1));
  }, [slug, earlyCount]);

  useEffect(() => {
    setGroupIndex(0);
    setMatchFilter('all');
    setLookupInput('');
    setLookupDate(null);
  }, [slug, seasonParam]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const setTab = (nextTab: string) => setParam('tab', nextTab === 'overview' ? null : nextTab);

  const activeSeason = data
    ? seasonParam
      ? Number(seasonParam) || data.season
      : data.season
    : null;
  const seasonOptions = useMemo(() => {
    if (!data) return [];
    const all = new Set<number>([...data.seasonOptions, data.season]);
    if (activeSeason) all.add(activeSeason);
    return [...all].sort((a, b) => b - a);
  }, [data, activeSeason]);

  const groups = data?.standings.groups || [];
  const selectedGroup = groups.length ? groups[Math.min(groupIndex, groups.length - 1)] : null;
  const entries = selectedGroup?.entries || [];
  const sourceFixtures = lookupDate ? lookupState.data?.matches || [] : data?.fixtures || [];
  const matchCounts = useMemo(
    () => ({
      all: sourceFixtures.length,
      upcoming: sourceFixtures.filter((match) => match.status.state === 'pre').length,
      results: sourceFixtures.filter((match) => match.status.state === 'post').length,
    }),
    [sourceFixtures],
  );

  const fixtureGroups = useMemo(() => {
    const filtered = sourceFixtures.filter((match) =>
      matchFilter === 'all'
        ? true
        : matchFilter === 'upcoming'
          ? match.status.state === 'pre'
          : match.status.state === 'post',
    );
    const sorted = [...filtered].sort((a, b) => {
      const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
      return matchFilter === 'results' ? -diff : diff;
    });
    const map = new Map<string, Match[]>();
    for (const match of sorted) {
      const day = isoToDashLocal(match.date) || match.date.slice(0, 10);
      const list = map.get(day) || [];
      list.push(match);
      map.set(day, list);
    }
    const list = [...map.entries()];
    if (matchFilter === 'results') list.sort(([a], [b]) => b.localeCompare(a));
    else list.sort(([a], [b]) => a.localeCompare(b));
    return list;
  }, [sourceFixtures, matchFilter]);

  const teamNumbers = useMemo(() => {
    if (!entries.length) return [];
    const bestAttack = [...entries].sort(
      (a, b) => b.goalsFor - a.goalsFor || b.goalDifference - a.goalDifference,
    )[0];
    const bestDefense = [...entries].sort(
      (a, b) => a.goalsAgainst - b.goalsAgainst || b.points - a.points,
    )[0];
    const bestDifference = [...entries].sort(
      (a, b) => b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor,
    )[0];
    const mostWins = [...entries].sort((a, b) => b.wins - a.wins || b.points - a.points)[0];
    return [
      { label: 'Best attack', value: `${bestAttack.goalsFor} goals`, team: bestAttack.team },
      { label: 'Meanest defence', value: `${bestDefense.goalsAgainst} conceded`, team: bestDefense.team },
      { label: 'Best goal difference', value: `${bestDifference.goalDifference > 0 ? '+' : ''}${bestDifference.goalDifference}`, team: bestDifference.team },
      { label: 'Most wins', value: `${mostWins.wins} wins`, team: mostWins.team },
    ];
  }, [entries]);

  if (state.loading && !data) {
    return (
      <div className="page league-page">
        <div className="page-topline">
          <Link to="/leagues" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            All leagues
          </Link>
        </div>
        <LoadingState label="Loading competition, table and stat leaders…" />
      </div>
    );
  }

  if (state.error && !data) {
    return (
      <div className="page league-page">
        <div className="page-topline">
          <Link to="/leagues" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            All leagues
          </Link>
        </div>
        <ErrorState
          title={state.error.status === 404 ? 'Competition not found' : 'That competition did not load'}
          message={
            state.error.status === 404
              ? 'Check the league directory for a competition that exists.'
              : state.error.message
          }
          onRetry={state.error.status === 404 ? undefined : state.reload}
        />
      </div>
    );
  }

  if (!data) return null;

  const { league, leaders, teams, news } = data;
  const bracket: BracketRound[] = data.bracket || [];
  const earlyRounds: BracketRound[] = data.earlyRounds || [];
  const safeEarlyIndex = earlyRounds.length ? Math.min(earlyIndex, earlyRounds.length - 1) : 0;
  const selectedEarly = earlyRounds[safeEarlyIndex] || null;
  const mainMatchesCount = bracket.reduce((total, round) => total + round.matches.length, 0);
  const earlyMatchesCount = earlyRounds.reduce((total, round) => total + round.matches.length, 0);
  const tabs: TabItem[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'table', label: 'Table' },
    { id: 'matches', label: 'Matches' },
    ...(bracket.length || earlyRounds.length ? [{ id: 'bracket', label: 'Bracket' }] : []),
    { id: 'stats', label: 'Stats' },
    { id: 'teams', label: 'Teams', count: teams.length },
    { id: 'history', label: 'History' },
    { id: 'news', label: 'News', count: news.length || undefined },
  ];
  const currentUTCYear = new Date().getUTCFullYear();
  const seasonBehind = Boolean(activeSeason && activeSeason < currentUTCYear);
  const overviewFixtures = OverviewFixtures({ fixtures: data.fixtures });
  const topScorer = leaders.goals[0] || null;
  const topPlaymaker = leaders.assists[0] || null;
  const followed = favorites.isLeagueFav(league.slug);
  const hasStandings = groups.length > 0 && entries.length > 0;

  return (
    <div className="page league-page">
      <div className="page-topline">
        <Link to="/leagues" className="back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          All leagues
        </Link>
        <label className="season-picker">
          <span>Season</span>
          <select
            value={activeSeason ?? ''}
            onChange={(event) => setParam('season', event.target.value)}
            aria-label="Choose season"
          >
            {seasonOptions.map((year) => (
              <option key={year} value={year}>
                {year === data.season && data.league.seasonName
                  ? data.league.seasonName
                  : `${year}${year === data.season ? ' (current)' : ''}`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="league-hero">
        <svg className="hero-arc" viewBox="0 0 520 320" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="1.4">
            <circle cx="470" cy="30" r="180" />
            <circle cx="470" cy="30" r="120" />
            <circle cx="470" cy="30" r="60" />
            <line x1="290" y1="30" x2="650" y2="30" />
          </g>
        </svg>
        <div className="league-hero-main">
          <span className="league-logo-tile">
            <LeagueMark league={league} size={62} />
          </span>
          <div className="league-hero-text">
            <p className="kicker">
              {league.country || 'International'} · {league.isTournament ? 'Cup competition' : 'League'}
            </p>
            <h1>{league.name}</h1>
            <p className="league-hero-sub">
              {data.seasonDisplay || league.seasonName}
              {hasStandings ? ` · ${entries.length} teams` : ''}
            </p>
          </div>
          <div className="hero-actions">
            <button
              type="button"
              className={cls('btn btn-on-dark follow-btn', followed && 'is-following')}
              aria-pressed={followed}
              onClick={() => favorites.toggleLeague(league)}
            >
              <Star size={16} fill={followed ? 'currentColor' : 'none'} aria-hidden="true" />
              {followed ? 'Following' : 'Add to favorites'}
            </button>
          </div>
        </div>
        <div className="hero-facts">
          <div className="hero-fact">
            <span className="fact-label">Teams</span>
            <span className="fact-value">{teams.length || '—'}</span>
          </div>
          <div className="hero-fact">
            <span className="fact-label">Leading scorer</span>
            <span className="fact-value">
              {topScorer ? topScorer.name : '—'}
              {topScorer && <small>{topScorer.statValue} goals</small>}
            </span>
          </div>
          <div className="hero-fact">
            <span className="fact-label">Assists leader</span>
            <span className="fact-value">
              {topPlaymaker ? topPlaymaker.name : '—'}
              {topPlaymaker && <small>{topPlaymaker.statValue} assists</small>}
            </span>
          </div>
          <div className="hero-fact">
            <span className="fact-label">Matches in season</span>
            <span className="fact-value">{data.fixtures.length || '—'}</span>
          </div>
        </div>
      </section>

      {seasonBehind && (
        <div className="season-notice" role="note">
          <Info size={16} aria-hidden="true" />
          <span>
            The data source's latest published season for this competition is{' '}
            <strong>{data.seasonDisplay || activeSeason}</strong>. The next season has not been
            added by the provider yet.
          </span>
        </div>
      )}

      <Tabs tabs={tabs} value={tab} onChange={setTab} ariaLabel="Competition sections" />

      {tab === 'overview' && (
        <div className="overview-grid">
          <div className="stack">
            {hasStandings && selectedGroup ? (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2 className="panel-title">Table snapshot</h2>
                    <p className="panel-sub">
                      {groups.length > 1 ? selectedGroup.name : `Top six of ${entries.length}`}
                    </p>
                  </div>
                  <button type="button" className="panel-link" onClick={() => setTab('table')}>
                    Full table
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                </div>
                <StandingsTable entries={entries.slice(0, 6)} slug={slug} compact />
                <p className="panel-footnote">
                  {entries[0]?.team.name} lead the way on {entries[0]?.points} points.
                  {entries[1] ? ` ${entries[1].team.name} are next on ${entries[1].points}.` : ''}
                </p>
              </section>
            ) : (
              <section className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">How this competition works</h2>
                </div>
                <p className="muted-p">
                  This competition does not use one league table. Open{' '}
                  <button type="button" className="inline-link" onClick={() => setTab('matches')}>
                    Matches
                  </button>{' '}
                  for fixtures and results, or{' '}
                  <button type="button" className="inline-link" onClick={() => setTab('teams')}>
                    Teams
                  </button>{' '}
                  for every club in the draw.
                </p>
              </section>
            )}

            <section className="panel panel-flush">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Around the league</h2>
                  <p className="panel-sub">Nearest fixtures and results</p>
                </div>
                <button type="button" className="panel-link" onClick={() => setTab('matches')}>
                  All matches
                  <ArrowUpRight size={15} aria-hidden="true" />
                </button>
              </div>
              {overviewFixtures.length ? (
                <MatchList matches={overviewFixtures} />
              ) : (
                <div className="inline-empty">
                  <p>No fixtures around today in this competition.</p>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setTab('matches')}>
                    Look up a date
                  </button>
                </div>
              )}
            </section>
          </div>

          <div className="stack">
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Leading scorers</h2>
                {leaders.goals.length > 0 && (
                  <button type="button" className="panel-link" onClick={() => setTab('stats')}>
                    Full stats
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
              {leaders.goals.length > 0 ? (
                <div className="leader-list">
                  {leaders.goals.slice(0, 5).map((leader) => (
                    <LeaderRow key={leader.athleteId || leader.rank} leader={leader} slug={slug} statLabel="goals" />
                  ))}
                </div>
              ) : (
                <p className="muted-p">Scoring leaders are not published for this competition yet.</p>
              )}
            </section>

            {leaders.assists.length > 0 && (
              <section className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">Playmakers</h2>
                  <span className="panel-note">Assists</span>
                </div>
                <div className="leader-list">
                  {leaders.assists.slice(0, 4).map((leader) => (
                    <LeaderRow key={leader.athleteId || leader.rank} leader={leader} slug={slug} statLabel="assists" />
                  ))}
                </div>
              </section>
            )}

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">League news</h2>
                {news.length > 0 && (
                  <button type="button" className="panel-link" onClick={() => setTab('news')}>
                    More
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
              {news.length > 0 ? (
                <div className="side-news">
                  {news.slice(0, 3).map((article) => (
                    <a
                      key={article.id}
                      href={article.link}
                      target="_blank"
                      rel="noreferrer"
                      className="side-news-item"
                    >
                      <span className="side-news-meta">
                        {article.source} · {relativeTime(article.published)}
                      </span>
                      <span className="side-news-title">{article.title}</span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="muted-p">
                  No league stories right now. Open{' '}
                  <Link to="/news" className="inline-link">
                    all football news
                  </Link>
                  .
                </p>
              )}
            </section>
          </div>
        </div>
      )}

      {tab === 'table' && (
        <div className="stack">
          {hasStandings && selectedGroup ? (
            <>
              {groups.length > 1 && (
                <div className="group-pills" role="group" aria-label="Choose group">
                  {groups.map((group, index) => (
                    <button
                      key={`${group.id}-${index}`}
                      type="button"
                      className={cls('filter-pill', index === Math.min(groupIndex, groups.length - 1) && 'active')}
                      onClick={() => setGroupIndex(index)}
                    >
                      {group.name || `Group ${index + 1}`}
                    </button>
                  ))}
                </div>
              )}
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2 className="panel-title">{selectedGroup.name || 'League table'}</h2>
                    <p className="panel-sub">
                      {data.seasonDisplay || league.seasonName} · {entries.length} teams
                    </p>
                  </div>
                  <span className="pill">
                    <Trophy size={13} aria-hidden="true" />
                    {entries.length} teams
                  </span>
                </div>
                <StandingsTable entries={entries} slug={slug} />
                <StandingsLegend entries={entries} />
                {selectedGroup.id === 'combined' && (
                  <p className="table-note">
                    Combined table calculated from all completed league matches this season. Use
                    the phase buttons above to view each split table on its own.
                  </p>
                )}
                <p className="table-note">
                  P played · W won · D drawn · L lost · GF goals for · GA goals against · GD goal
                  difference · Pts points
                </p>
              </section>
            </>
          ) : (
            <EmptyState
              icon={<Trophy size={22} />}
              title="No league table for this competition"
              text="Cup and knockout formats do not always have a standings table. Fixtures, teams and stat leaders are still available."
            >
              <button type="button" className="btn btn-primary" onClick={() => setTab('matches')}>
                View matches
              </button>
            </EmptyState>
          )}
        </div>
      )}

      {tab === 'matches' && (
        <div className="stack">
          <div className="sub-toolbar">
            <div className="filter-pills" role="group" aria-label="Filter fixtures">
              {(
                [
                  ['all', 'All', matchCounts.all],
                  ['upcoming', 'Upcoming', matchCounts.upcoming],
                  ['results', 'Results', matchCounts.results],
                ] as [MatchFilter, string, number][]
              ).map(([value, label, count]) => (
                <button
                  key={value}
                  type="button"
                  className={cls('filter-pill', matchFilter === value && 'active')}
                  aria-pressed={matchFilter === value}
                  onClick={() => setMatchFilter(value)}
                >
                  {label} <span>{count}</span>
                </button>
              ))}
            </div>
            <form
              className="date-lookup"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                if (lookupInput) setLookupDate(lookupInput);
              }}
            >
              <label className="date-lookup-field">
                <CalendarDays size={15} aria-hidden="true" />
                <span className="sr-only">Find fixtures on a date</span>
                <input
                  type="date"
                  value={lookupInput}
                  onChange={(event) => setLookupInput(event.target.value)}
                  aria-label="Find fixtures on a date"
                />
              </label>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!lookupInput}>
                Load date
              </button>
            </form>
          </div>

          {lookupDate && (
            <div className="lookup-banner">
              <span>
                Showing matches for{' '}
                <strong>{formatLongDate(lookupDate, true)}</strong>
              </span>
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setLookupDate(null);
                  setLookupInput('');
                }}
              >
                Back to fixtures around today
              </button>
            </div>
          )}
          {!lookupDate && (
            <p className="fixture-note">
              Showing all {sourceFixtures.length} matches in {data.seasonDisplay || league.seasonName || data.season}.
              Pick a date to look up one matchday.
            </p>
          )}

          {lookupDate && lookupState.loading ? (
            <LoadingState label="Loading matches for that date…" />
          ) : lookupDate && lookupState.error ? (
            <ErrorState message={lookupState.error.message} onRetry={lookupState.reload} />
          ) : fixtureGroups.length === 0 ? (
            <EmptyState
              icon={<CalendarDays size={22} />}
              title={lookupDate ? 'No matches on this date' : 'No matches in this window'}
              text={
                lookupDate
                  ? 'Try another date above, or return to the fixtures around today.'
                  : 'Pick a date above to check another matchday in this competition.'
              }
            >
              {lookupDate && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setLookupDate(null);
                    setLookupInput('');
                  }}
                >
                  Fixtures around today
                </button>
              )}
            </EmptyState>
          ) : (
            <div>
              {fixtureGroups.map(([day, matches]) => (
                <div key={day} className="fixture-day">
                  <h3 className="date-heading">
                    {formatLongDate(day)}
                    <span>{matches.length} {matches.length === 1 ? 'match' : 'matches'}</span>
                  </h3>
                  <div className="panel panel-flush">
                    <MatchList matches={matches} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'stats' && (
        <div className="stack">
          {teamNumbers.length > 0 && (
            <section>
              <div className="section-head">
                <h2 className="section-title">Team numbers</h2>
                <span className="section-note">From {selectedGroup?.name || 'the league table'}</span>
              </div>
              <div className="number-tiles">
                {teamNumbers.map((item) => (
                  <NumberTile
                    key={item.label}
                    label={item.label}
                    value={item.value}
                    team={item.team}
                    slug={slug}
                  />
                ))}
              </div>
            </section>
          )}

          {leaders.goals.length === 0 && leaders.assists.length === 0 && teamNumbers.length === 0 ? (
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="Stats are not available for this competition"
              text="Player leaderboards and team numbers are not published for every cup or qualifying draw."
            >
              <button type="button" className="btn btn-primary" onClick={() => setTab('matches')}>
                View matches
              </button>
            </EmptyState>
          ) : (
            <div className="leaderboards-grid">
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2 className="panel-title">Leading scorers</h2>
                    <p className="panel-sub">Goals in {data.seasonDisplay || league.seasonName}</p>
                  </div>
                </div>
                {leaders.goals.length ? (
                  <div className="leader-list">
                    {leaders.goals.slice(0, 15).map((leader) => (
                      <LeaderRow
                        key={leader.athleteId || leader.rank}
                        leader={leader}
                        slug={slug}
                        statLabel="goals"
                        showRank
                      />
                    ))}
                  </div>
                ) : (
                  <p className="muted-p">No scorer leaderboard is published for this season.</p>
                )}
              </section>

              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2 className="panel-title">Leading assists</h2>
                    <p className="panel-sub">Assists in {data.seasonDisplay || league.seasonName}</p>
                  </div>
                </div>
                {leaders.assists.length ? (
                  <div className="leader-list">
                    {leaders.assists.slice(0, 15).map((leader) => (
                      <LeaderRow
                        key={leader.athleteId || leader.rank}
                        leader={leader}
                        slug={slug}
                        statLabel="assists"
                        showRank
                      />
                    ))}
                  </div>
                ) : (
                  <p className="muted-p">No assist leaderboard is published for this season.</p>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {tab === 'teams' && (
        <div className="stack">
          <div className="section-head">
            <h2 className="section-title">Clubs in this competition</h2>
            <span className="section-note">{teams.length} teams · open any club for its squad and stats</span>
          </div>
          {teams.length ? (
            <div className="team-grid">
              {teams.map((team) => (
                <div className="team-card" key={team.id}>
                  <Link to={`/team/${slug}/${team.id}`} className="team-card-link">
                    <TeamCrest team={team} size={38} />
                    <span className="team-card-text">
                      <span className="team-card-name">{team.name}</span>
                      <span className="team-card-sub">
                        {team.rank
                          ? `#${team.rank}${team.points !== null ? ` · ${team.points} pts` : ''}`
                          : team.groupName || 'View club profile'}
                      </span>
                    </span>
                  </Link>
                  <StarButton
                    active={favorites.isTeamFav(team.id)}
                    onClick={() =>
                      favorites.toggleTeam({
                        team: { id: team.id, name: team.name, logo: team.logo, color: team.color },
                        slug,
                        leagueName: league.name,
                      })
                    }
                    label={`Add ${team.name} to favorites`}
                    size={15}
                    tone="plain"
                  />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Trophy size={22} />}
              title="No team list for this competition"
              text="ESPN does not publish a team list for this draw. Try the Matches tab or another competition."
            />
          )}
        </div>
      )}

      {tab === 'bracket' && (
        <div className="stack">
          {bracket.length > 0 && (
            <section className="panel bracket-panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Knockout bracket</h2>
                  <p className="panel-sub">
                    {bracket.length} rounds · {mainMatchesCount} matches played · scroll sideways for
                    later rounds
                  </p>
                </div>
                <span className="bracket-legend">
                  <i aria-hidden="true" /> Wins advance
                </span>
              </div>
              <div className="bracket-scroll">
                <div className="bracket-tree">
                  {bracket.map((round) => (
                    <div className="bracket-column" key={round.stage}>
                      <div className="bracket-column-head">
                        <span>{round.label}</span>
                        <small>{round.matches.length + (round.placeholders || 0)} ties</small>
                      </div>
                      <div className="bracket-column-body">
                        {round.matches.map((match) => (
                          <BracketMatch key={match.id} match={match} slug={slug} />
                        ))}
                        {Array.from({ length: round.placeholders || 0 }).map((_, index) => (
                          <BracketPlaceholder key={`tbd-${index}`} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {earlyRounds.length > 0 && (
            <section className="panel early-rounds-panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">{bracket.length ? 'Earlier rounds' : 'Cup rounds'}</h2>
                  <p className="panel-sub">
                    {earlyRounds.length} rounds · {earlyMatchesCount} matches
                    {bracket.length
                      ? '. These rounds feed into the main draw above.'
                      : '. The main draw bracket appears when later rounds are scheduled.'}
                  </p>
                </div>
              </div>
              <div className="group-pills early-round-pills" role="group" aria-label="Choose round">
                {earlyRounds.map((round, index) => (
                  <button
                    key={round.stage}
                    type="button"
                    className={cls('filter-pill', index === safeEarlyIndex && 'active')}
                    onClick={() => setEarlyIndex(index)}
                  >
                    {round.label}
                    <small>{round.matches.length}</small>
                  </button>
                ))}
              </div>
              {selectedEarly && (
                <div className="early-round-list">
                  {selectedEarly.matches.map((match) => (
                    <BracketMatch key={match.id} match={match} slug={slug} compact />
                  ))}
                </div>
              )}
            </section>
          )}

          {!bracket.length && !earlyRounds.length && (
            <EmptyState
              icon={<Trophy size={22} />}
              title="No knockout bracket yet"
              text="Knockout rounds will appear here when the data source schedules them."
            >
              <button type="button" className="btn btn-primary" onClick={() => setTab('matches')}>
                View all matches
              </button>
            </EmptyState>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="stack">
          {historyState.loading ? (
            <LoadingState label="Loading past winners…" />
          ) : historyState.error ? (
            <ErrorState message={historyState.error.message} onRetry={historyState.reload} />
          ) : historyState.data?.seasons.length ? (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Past winners</h2>
                  <p className="panel-sub">
                    Final league positions from the last {historyState.data.seasons.length} seasons
                  </p>
                </div>
              </div>
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th scope="col">Season</th>
                      <th scope="col">Champion</th>
                      <th scope="col">Runner-up</th>
                      <th scope="col" className="num">Pts</th>
                      <th scope="col" className="num">GD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyState.data.seasons.map((item) => (
                      <tr key={item.season}>
                        <th scope="row" data-label="Season">{item.seasonLabel}</th>
                        <td data-label="Champion">
                          <Link to={`/team/${slug}/${item.champion.id}`} className="history-team">
                            <TeamCrest team={item.champion} size={24} />
                            <span>{item.champion.name}</span>
                          </Link>
                        </td>
                        <td data-label="Runner-up">
                          {item.runnerUp ? (
                            <Link to={`/team/${slug}/${item.runnerUp.id}`} className="history-team is-muted">
                              <TeamCrest team={item.runnerUp} size={20} />
                              <span>{item.runnerUp.name}</span>
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td data-label="Points" className="num">{item.points}</td>
                        <td data-label="GD" className="num">
                          {item.goalDifference > 0 ? '+' : ''}
                          {item.goalDifference}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="table-note">
                Winners come from final standings in the ESPN football database. Some cup
                competitions do not publish league tables.
              </p>
            </section>
          ) : (
            <EmptyState
              icon={<Trophy size={22} />}
              title="No past winners table"
              text="The data source does not publish final standings for past seasons of this competition."
            >
              <button type="button" className="btn btn-primary" onClick={() => setTab('matches')}>
                View season matches
              </button>
            </EmptyState>
          )}
        </div>
      )}

      {tab === 'news' && (
        <div className="stack">
          <div className="section-head">
            <h2 className="section-title">Stories around {league.name}</h2>
            <span className="section-note">Latest from ESPN</span>
          </div>
          {news.length ? (
            <div className="league-news-list">
              {news.map((article) => (
                <NewsRow key={article.id} article={article} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Newspaper size={22} />}
              title="No stories for this competition right now"
              text="General football news is still available from the news desk."
            >
              <Link to="/news" className="btn btn-primary">
                Open football news
              </Link>
            </EmptyState>
          )}
        </div>
      )}
    </div>
  );
}

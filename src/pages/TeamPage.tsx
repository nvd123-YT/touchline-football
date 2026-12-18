import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  MapPin,
  Star,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  RosterPlayer,
  TeamBundle,
  TeamFixturesResponse,
  TeamHistoryResponse,
} from '../types';
import { useApi } from '../lib/api';
import { useFavorites } from '../lib/favorites';
import {
  cls,
  formatDateTimeLong,
  ordinal,
  relativeTime,
} from '../lib/format';
import {
  EmptyState,
  ErrorState,
  FormBadge,
  FormStrip,
  LeagueMark,
  LoadingState,
  StarButton,
  Tabs,
  TeamCrest,
  type TabItem,
} from '../components/ui';
import { MatchList } from '../components/MatchRow';

type TeamTab = 'overview' | 'squad' | 'stats' | 'fixtures' | 'history';
const VALID_TABS: TeamTab[] = ['overview', 'squad', 'stats', 'fixtures', 'history'];
const POSITION_ORDER: RosterPlayer['positionGroup'][] = [
  'Goalkeepers',
  'Defenders',
  'Midfielders',
  'Forwards',
  'Other',
];

function SplitCard({
  label,
  record,
}: {
  label: string;
  record: { played: number; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number };
}) {
  const ppg = record.played
    ? ((record.wins * 3 + record.draws) / record.played).toFixed(2)
    : '0.00';
  return (
    <div className="split-card">
      <span className="split-label">{label}</span>
      <span className="split-record">
        {record.wins}W <i>·</i> {record.draws}D <i>·</i> {record.losses}L
      </span>
      <span className="split-meta">
        {record.goalsFor} scored · {record.goalsAgainst} conceded · {ppg} pts/game
      </span>
    </div>
  );
}

export function TeamPage() {
  const { slug = '', teamId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const favorites = useFavorites();
  const tabParam = searchParams.get('tab');
  const tab: TeamTab = VALID_TABS.includes(tabParam as TeamTab)
    ? (tabParam as TeamTab)
    : 'overview';

  const state = useApi<TeamBundle>(
    slug && teamId ? `/team/${slug}/${teamId}` : null,
  );
  const fixturesState = useApi<TeamFixturesResponse>(
    slug && teamId && tab === 'fixtures' ? `/team/${slug}/${teamId}/fixtures` : null,
  );
  const historyState = useApi<TeamHistoryResponse>(
    slug && teamId && tab === 'history' ? `/team/${slug}/${teamId}/history` : null,
  );
  const data = state.data;
  const [compIndex, setCompIndex] = useState(0);

  useEffect(() => {
    setCompIndex(0);
  }, [slug, teamId]);

  const primarySlug = data?.primaryLeagueSlug || slug;
  const searchString = searchParams.toString();

  useEffect(() => {
    if (data?.primaryLeagueSlug && data.primaryLeagueSlug !== slug) {
      navigate(
        `/team/${data.primaryLeagueSlug}/${teamId}${searchString ? `?${searchString}` : ''}`,
        { replace: true },
      );
    }
  }, [data?.primaryLeagueSlug, slug, teamId, searchString, navigate]);

  const setTab = (nextTab: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'overview') next.delete('tab');
    else next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const rosterGroups = useMemo(() => {
    if (!data) return [];
    return POSITION_ORDER.map((group) => ({
      name: group,
      players: data.roster
        .filter((player) => player.positionGroup === group)
        .sort(
          (a, b) =>
            (Number(a.jersey) || 999) - (Number(b.jersey) || 999) ||
            a.name.localeCompare(b.name),
        ),
    })).filter((group) => group.players.length > 0);
  }, [data]);

  if (state.loading && !data) {
    return (
      <div className="page team-page">
        <div className="page-topline">
          <Link to="/leagues" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            All leagues
          </Link>
        </div>
        <LoadingState label="Loading club profile, competitions, squad and statistics…" />
      </div>
    );
  }

  if (state.error && !data) {
    return (
      <div className="page team-page">
        <div className="page-topline">
          <Link to="/leagues" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            All leagues
          </Link>
        </div>
        <ErrorState
          title={state.error.status === 404 ? 'Team not found' : 'That team did not load'}
          message={
            state.error.status === 404
              ? 'Open the league directory to find the club from its competition.'
              : state.error.message
          }
          onRetry={state.error.status === 404 ? undefined : state.reload}
        />
      </div>
    );
  }

  if (!data) return null;

  const { team, league, roster, derived, stats } = data;
  const competitions = data.competitions || [];
  const fullFixturesBySlug = new Map(
    (fixturesState.data?.competitions || []).map((comp) => [comp.league.slug, comp]),
  );
  const fixtureCompetitions = competitions.map((comp) => {
    const full = fullFixturesBySlug.get(comp.league.slug);
    if (!full) return comp;
    return {
      ...comp,
      season: full.season,
      seasonLabel: full.seasonLabel,
      schedule: full.schedule,
      upcoming: full.upcoming,
      nextMatch: full.nextMatch,
    };
  });
  const history = historyState.data?.history || [];
  const activeComp =
    competitions.length > 0
      ? competitions[Math.min(compIndex, competitions.length - 1)]
      : null;
  const activeStats = activeComp?.stats.length ? activeComp.stats : stats;
  const activeDerived = activeComp?.derived || derived;
  const row = data.standingsRow;
  const followed = favorites.isTeamFav(team.id);
  const record = derived.record;

  const totals = row
    ? {
        played: row.played,
        wins: row.wins,
        draws: row.draws,
        losses: row.losses,
        goalsFor: row.goalsFor,
        goalsAgainst: row.goalsAgainst,
        goalDifference: row.goalDifference,
        points: row.points,
      }
    : {
        played: record.played,
        wins: record.wins,
        draws: record.draws,
        losses: record.losses,
        goalsFor: record.goalsFor,
        goalsAgainst: record.goalsAgainst,
        goalDifference: record.goalsFor - record.goalsAgainst,
        points: record.wins * 3 + record.draws,
      };

  const snapshot = [
    {
      label: 'Position',
      value: row?.rank ? ordinal(row.rank) : '—',
      sub: row?.groupName || league.name,
    },
    { label: 'Played', value: totals.played, sub: 'league matches' },
    { label: 'Won', value: totals.wins, sub: '' },
    { label: 'Drawn', value: totals.draws, sub: '' },
    { label: 'Lost', value: totals.losses, sub: '' },
    { label: 'Points', value: totals.points, sub: row ? 'from the table' : 'from recent matches' },
    { label: 'Goals for', value: totals.goalsFor, sub: `${(totals.played ? totals.goalsFor / totals.played : 0).toFixed(2)} per game` },
    { label: 'Goals against', value: totals.goalsAgainst, sub: `${(totals.played ? totals.goalsAgainst / totals.played : 0).toFixed(2)} per game` },
    { label: 'Goal difference', value: totals.goalDifference > 0 ? `+${totals.goalDifference}` : totals.goalDifference, sub: '' },
    { label: 'Clean sheets', value: record.cleanSheets, sub: `in ${record.played} recent games` },
    { label: 'Failed to score', value: record.failedToScore, sub: `in ${record.played} recent games` },
    {
      label: 'Biggest win',
      value: record.biggestWin ? record.biggestWin.score : '—',
      sub: record.biggestWin
        ? `${record.biggestWin.home ? 'vs' : 'at'} ${record.biggestWin.opponent}`
        : 'no win yet',
    },
  ];

  const tabs: TabItem[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'squad', label: 'Squad', count: roster.length },
    { id: 'stats', label: 'Stats' },
    { id: 'fixtures', label: 'Fixtures & results' },
    { id: 'history', label: 'History' },
  ];

  const recentMatches = derived.recent.map((item) => item.match);
  const emptySeason = totals.played === 0 && roster.length === 0 && !data.nextMatch;


  return (
    <div className="page team-page">
      <div className="page-topline">
        <Link to={`/league/${primarySlug}`} className="back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          {league.name}
        </Link>
        <Link to={`/league/${primarySlug}?tab=table`} className="back-link">
          League table
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <section
        className="team-hero"
        style={{ '--team-color': team.color || '#1e4d3f' } as CSSProperties}
      >
        <svg className="hero-arc" viewBox="0 0 520 320" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="1.4">
            <circle cx="480" cy="20" r="190" />
            <circle cx="480" cy="20" r="128" />
            <circle cx="480" cy="20" r="66" />
          </g>
        </svg>
        <div className="team-hero-main">
          <span className="team-logo-tile">
            <TeamCrest team={team} size={70} />
          </span>
          <div className="team-hero-text">
            <p className="kicker">
              <Link to={`/league/${primarySlug}`} className="hero-league-link">
                <LeagueMark league={league} size={17} />
                {league.name}
              </Link>
              {competitions.length > 1 && (
                <span className="hero-comp-count"> · {competitions.length} competitions</span>
              )}
            </p>
            <h1>{team.name}</h1>
            <p className="team-hero-sub">
              {[team.nickname, team.standingSummary || `${posLabel(row?.rank)} in ${league.name}`, data.seasonLabel]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="team-meta-row">
              {team.venue && (
                <span>
                  <MapPin size={14} aria-hidden="true" />
                  {[team.venue.name, team.venue.city].filter(Boolean).join(', ')}
                </span>
              )}
              {team.coach && (
                <span>
                  <Users size={14} aria-hidden="true" />
                  {team.coach.name}
                </span>
              )}
              {team.alternateColor && (
                <span className="team-color-chip">
                  <i style={{ background: team.color || undefined }} aria-hidden="true" />
                  Club colours
                </span>
              )}
            </div>
          </div>
          <div className="hero-actions">
            <button
              type="button"
              className={cls('btn btn-on-dark follow-btn', followed && 'is-following')}
              aria-pressed={followed}
              onClick={() =>
                favorites.toggleTeam({
                  team: { id: team.id, name: team.name, logo: team.logo, color: team.color },
                  slug: primarySlug,
                  leagueName: league.name,
                })
              }
            >
              <Star size={16} fill={followed ? 'currentColor' : 'none'} aria-hidden="true" />
              {followed ? 'Following' : 'Add to favorites'}
            </button>
          </div>
        </div>

        <div className="team-stats-strip">
          <div className="tstat">
            <span className="tstat-label">Position</span>
            <span className="tstat-value">{row?.rank ? ordinal(row.rank) : '—'}</span>
          </div>
          <div className="tstat">
            <span className="tstat-label">Record</span>
            <span className="tstat-value">
              {totals.wins}–{totals.draws}–{totals.losses}
            </span>
          </div>
          <div className="tstat">
            <span className="tstat-label">Points</span>
            <span className="tstat-value">{row?.points ?? totals.points}</span>
          </div>
          <div className="tstat">
            <span className="tstat-label">Form</span>
            <span className="tstat-value tstat-form">
              <FormStrip form={derived.form} />
            </span>
          </div>
        </div>
      </section>

      <Tabs tabs={tabs} value={tab} onChange={setTab} ariaLabel="Team sections" />

      {tab === 'overview' && (
        <div className="team-overview-grid">
          <div className="stack">
            {data.nextMatch && (
              <section className="panel panel-flush">
                <div className="panel-head">
                  <div>
                    <h2 className="panel-title">Next match</h2>
                    <p className="panel-sub">
                      {formatDateTimeLong(data.nextMatch.date)} · {data.nextMatch.leagueName}
                    </p>
                  </div>
                  <button type="button" className="panel-link" onClick={() => setTab('fixtures')}>
                    All fixtures
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                </div>
                <MatchList matches={[data.nextMatch]} />
              </section>
            )}

            {competitions.length > 0 && (
              <section aria-labelledby="team-competitions-title">
                <div className="section-head">
                  <h2 id="team-competitions-title" className="section-title">
                    Competitions
                  </h2>
                  <span className="section-note">
                    {competitions.length} competitions this season
                  </span>
                </div>
                <div className="competition-grid">
                  {competitions.map((comp) => (
                    <article className="panel competition-card" key={comp.league.slug}>
                      <div className="competition-card-head">
                        <Link to={`/league/${comp.league.slug}`} className="competition-card-league">
                          <span className="competition-card-logo">
                            <LeagueMark league={comp.league} size={30} />
                          </span>
                          <span className="competition-card-text">
                            <strong>{comp.league.name}</strong>
                            <small>{comp.league.country || 'International'}</small>
                          </span>
                        </Link>
                        {comp.standingsRow ? (
                          <span className="competition-card-pos">{ordinal(comp.standingsRow.rank)}</span>
                        ) : (
                          <span className="competition-card-pos is-cup">{comp.league.isTournament ? 'Cup' : '—'}</span>
                        )}
                      </div>
                      {comp.standingsRow ? (
                        <p className="competition-card-meta">
                          {comp.standingsRow.played} played · {comp.standingsRow.wins}W {comp.standingsRow.draws}D{' '}
                          {comp.standingsRow.losses}L · {comp.standingsRow.points} pts · GD{' '}
                          {comp.standingsRow.goalDifference > 0 ? '+' : ''}
                          {comp.standingsRow.goalDifference}
                        </p>
                      ) : (
                        <p className="competition-card-meta">
                          {comp.schedule.length
                            ? `${comp.schedule.filter((m) => m.status.state === 'post').length} played · ${
                                comp.schedule.filter((m) => m.status.state === 'pre').length
                              } upcoming`
                            : 'Knockout competition'}
                        </p>
                      )}
                      <div className="competition-card-foot">
                        <FormStrip form={comp.derived.form} />
                        <div className="competition-card-links">
                          <Link to={`/league/${comp.league.slug}?tab=table`} className="text-link">
                            Table
                          </Link>
                          <Link to={`/league/${comp.league.slug}?tab=matches`} className="text-link">
                            Matches
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {emptySeason ? (
              <EmptyState
                icon={<BarChart3 size={22} />}
                title="No season data yet"
                text="ESPN does not have current-season matches or a squad for this club right now. Try another club or check back later."
              >
                <Link to={`/league/${primarySlug}?tab=teams`} className="btn btn-primary">
                  Other teams in {league.name}
                </Link>
              </EmptyState>
            ) : (
              <>
                <section>
                  <div className="section-head">
                    <h2 className="section-title">Season snapshot</h2>
                    <span className="section-note">
                      {data.seasonLabel} · {league.name}
                    </span>
                  </div>
                  <div className="snapshot-grid">
                    {snapshot.map((item) => (
                      <div className="snapshot-tile" key={item.label}>
                        <span className="snapshot-label">{item.label}</span>
                        <span className="snapshot-value">{item.value}</span>
                        {item.sub && <span className="snapshot-sub">{item.sub}</span>}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <h2 className="panel-title">Recent results</h2>
                      <p className="panel-sub">
                        Last {Math.min(5, derived.recent.length)} matches across all competitions
                      </p>
                    </div>
                    <FormStrip form={derived.form} />
                  </div>
                  {derived.recent.length ? (
                    <div className="result-list">
                      {derived.recent.slice(0, 5).map((item) => (
                        <Link
                          key={item.match.id}
                          to={`/match/${item.match.leagueSlug}/${item.match.id}`}
                          className="result-mini"
                        >
                          <span className="result-mini-venue">{item.isHome ? 'H' : 'A'}</span>
                          <TeamCrest team={item.opponent} size={24} />
                          <span className="result-mini-text">
                            <span className="result-mini-opponent">
                              {item.isHome ? 'vs' : 'at'} {item.opponent.name}
                            </span>
                            <span className="result-mini-date">
                              {item.match.leagueShortName} · {relativeTime(item.date)}
                            </span>
                          </span>
                          <span className="result-mini-score">
                            {item.goalsFor}–{item.goalsAgainst}
                          </span>
                          <FormBadge result={item.result} />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="muted-p">No completed matches are available in the current schedule.</p>
                  )}
                </section>
              </>
            )}
          </div>

          <div className="stack">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Home &amp; away</h2>
                  <p className="panel-sub">From {record.played} matches across all competitions</p>
                </div>
              </div>
              <div className="split-list">
                <SplitCard label="At home" record={derived.homeRecord} />
                <SplitCard label="On the road" record={derived.awayRecord} />
              </div>
            </section>

            {row && (
              <section className="panel">
                <div className="panel-head">
                  <h2 className="panel-title">In the table</h2>
                  <Link to={`/league/${primarySlug}?tab=table`} className="panel-link">
                    Full table
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                </div>
                <div className="league-pos">
                  <span className="league-pos-rank">{ordinal(row.rank)}</span>
                  <span className="league-pos-text">
                    <strong>{league.name}</strong>
                    <span>
                      {row.points} points from {row.played} games · {row.goalDifference > 0 ? '+' : ''}
                      {row.goalDifference} goal difference
                    </span>
                  </span>
                </div>
                <div className="league-pos-form">
                  <FormStrip form={row.form} />
                </div>
              </section>
            )}

            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">Club details</h2>
              </div>
              <dl className="bio-list">
                <div>
                  <dt>Primary league</dt>
                  <dd>
                    <Link to={`/league/${primarySlug}`} className="inline-link">
                      {league.name}
                    </Link>
                  </dd>
                </div>
                <div>
                  <dt>Country</dt>
                  <dd>{league.country || 'International'}</dd>
                </div>
                <div>
                  <dt>Season</dt>
                  <dd>{data.seasonLabel}</dd>
                </div>
                <div>
                  <dt>Stadium</dt>
                  <dd>{team.venue?.name || '—'}</dd>
                </div>
                <div>
                  <dt>City</dt>
                  <dd>{team.venue?.city || '—'}</dd>
                </div>
                <div>
                  <dt>Head coach</dt>
                  <dd>{team.coach?.name || '—'}</dd>
                </div>
                <div>
                  <dt>Squad size</dt>
                  <dd>{roster.length || '—'}</dd>
                </div>
                <div>
                  <dt>Competitions</dt>
                  <dd>{competitions.map((comp) => comp.league.shortName || comp.league.name).join(', ') || '—'}</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      )}

      {tab === 'squad' && (
        <div className="stack">
          {roster.length ? (
            <>
              <div className="section-head">
                <h2 className="section-title">Current squad</h2>
                <span className="section-note">
                  {roster.length} players · open any player for season history and career stats
                </span>
              </div>
              {rosterGroups.map((group) => (
                <section className="squad-group" key={group.name}>
                  <div className="squad-head">
                    <h3>{group.name}</h3>
                    <span>{group.players.length}</span>
                  </div>
                  <div className="squad-grid">
                    {group.players.map((player) => (
                      <div className="player-card" key={player.id}>
                        <Link to={`/player/${primarySlug}/${player.id}`} className="player-card-link">
                          <span className="jersey-badge">{player.jersey || '—'}</span>
                          <span className="player-card-text">
                            <span className="player-card-name">
                              {player.name}
                              {player.injured && <span className="injury-tag">Injured</span>}
                            </span>
                            <span className="player-card-sub">
                              {[player.positionAbbr || player.position, player.age ? `${player.age} years` : null, player.nationality]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </span>
                        </Link>
                        <StarButton
                          active={favorites.isPlayerFav(player.id)}
                          onClick={() =>
                            favorites.togglePlayer({
                              id: player.id,
                              slug: primarySlug,
                              name: player.name,
                              teamName: team.name,
                              jersey: player.jersey,
                            })
                          }
                          label={`Add ${player.name} to favorites`}
                          size={15}
                          tone="plain"
                        />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </>
          ) : (
            <EmptyState
              icon={<Users size={22} />}
              title="Squad list is not available"
              text="ESPN does not publish a current squad for this club. Season stats and fixtures may still be available."
            >
              <button type="button" className="btn btn-primary" onClick={() => setTab('stats')}>
                View team stats
              </button>
            </EmptyState>
          )}
        </div>
      )}

      {tab === 'stats' && (
        <div className="stack">
          {competitions.length > 1 && (
            <div className="group-pills" role="group" aria-label="Choose competition">
              {competitions.map((comp, index) => (
                <button
                  key={comp.league.slug}
                  type="button"
                  className={cls('filter-pill', index === Math.min(compIndex, competitions.length - 1) && 'active')}
                  onClick={() => setCompIndex(index)}
                >
                  {comp.league.shortName || comp.league.name}
                </button>
              ))}
            </div>
          )}

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">
                  {activeComp ? `${activeComp.league.name} · Home & away splits` : 'Home & away splits'}
                </h2>
                <p className="panel-sub">
                  Calculated from the latest {activeDerived.record.played} completed matches
                </p>
              </div>
            </div>
            <div className="split-grid">
              <SplitCard label="At home" record={activeDerived.homeRecord} />
              <SplitCard label="On the road" record={activeDerived.awayRecord} />
            </div>
          </section>

          {activeStats.length ? (
            <>
              <div className="section-head">
                <h2 className="section-title">Team statistics</h2>
                <span className="section-note">
                  {activeComp?.league.name || league.name} · {activeComp?.seasonLabel || data.seasonLabel} · from ESPN
                </span>
              </div>
              <div className="stat-cats">
                {activeStats.map((category) => (
                  <section className="panel stat-cat" key={category.name}>
                    <div className="panel-head">
                      <h2 className="panel-title">{category.displayName}</h2>
                      <span className="panel-note">{category.stats.length} metrics</span>
                    </div>
                    <div className="stat-rows">
                      {category.stats.map((stat) => (
                        <div className="stat-row" key={stat.name}>
                          <span className="k">{stat.label}</span>
                          <span className="v">{stat.displayValue}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
              <p className="table-note">
                Team statistics cover this competition and season. Some metrics, such as expected
                goals, appear only when ESPN publishes them for the competition.
              </p>
            </>
          ) : (
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="Detailed team stats are not available"
              text="ESPN does not publish team statistic categories for this club and competition. The season snapshot on the overview tab still shows the core numbers."
            />
          )}
        </div>
      )}

      {tab === 'fixtures' && (
        <div className="stack">
          {fixturesState.loading && !fixturesState.data ? (
            <LoadingState label="Loading full season fixtures for this club…" />
          ) : fixturesState.error && !fixturesState.data ? (
            <ErrorState message={fixturesState.error.message} onRetry={fixturesState.reload} />
          ) : fixtureCompetitions.length > 0 ? (
            fixtureCompetitions.map((comp) => {
              const results = comp.schedule.filter((match) => match.status.state === 'post');
              return (
                <section key={comp.league.slug} className="team-fixture-section">
                  <div className="section-head">
                    <div className="team-fixture-title">
                      <span className="team-fixture-logo">
                        <LeagueMark league={comp.league} size={26} />
                      </span>
                      <h2 className="section-title">{comp.league.name}</h2>
                    </div>
                    <span className="section-note">
                      {comp.schedule.length} matches this season · {comp.upcoming.length} upcoming
                    </span>
                  </div>

                  <h3 className="fixture-subhead">Upcoming</h3>
                  {comp.upcoming.length ? (
                    <div className="panel panel-flush">
                      <MatchList matches={comp.upcoming} />
                    </div>
                  ) : (
                    <div className="panel inline-empty">
                      <p>No upcoming fixtures are listed for this club in this competition.</p>
                    </div>
                  )}

                  <h3 className="fixture-subhead">Results</h3>
                  {results.length ? (
                    <div className="panel panel-flush">
                      <MatchList matches={results} />
                    </div>
                  ) : (
                    <div className="panel inline-empty">
                      <p>No completed matches are listed for this club in this competition yet.</p>
                    </div>
                  )}
                </section>
              );
            })
          ) : (
            <>
              <section>
                <div className="section-head">
                  <h2 className="section-title">Upcoming</h2>
                  <span className="section-note">{data.upcoming.length} scheduled</span>
                </div>
                {data.upcoming.length ? (
                  <div className="panel panel-flush">
                    <MatchList matches={data.upcoming} />
                  </div>
                ) : (
                  <div className="panel inline-empty">
                    <p>No upcoming fixtures are listed for this club right now.</p>
                  </div>
                )}
              </section>
              <section>
                <div className="section-head">
                  <h2 className="section-title">Recent results</h2>
                  <span className="section-note">Latest {recentMatches.length} matches</span>
                </div>
                {recentMatches.length ? (
                  <div className="panel panel-flush">
                    <MatchList matches={recentMatches} />
                  </div>
                ) : (
                  <div className="panel inline-empty">
                    <p>No completed matches are listed for this club yet.</p>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="stack">
          {historyState.loading && !historyState.data ? (
            <LoadingState label="Loading season history across every competition…" />
          ) : historyState.error && !historyState.data ? (
            <ErrorState message={historyState.error.message} onRetry={historyState.reload} />
          ) : history.length ? (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">League history</h2>
                  <p className="panel-sub">
                    Season-by-season league finishes across every competition
                  </p>
                </div>
              </div>
              <div className="history-table-wrap">
                <table className="history-table team-history-table">
                  <thead>
                    <tr>
                      <th scope="col">Season</th>
                      <th scope="col">Competition</th>
                      <th scope="col" className="num">Pos</th>
                      <th scope="col" className="num">P</th>
                      <th scope="col" className="num">W</th>
                      <th scope="col" className="num">D</th>
                      <th scope="col" className="num">L</th>
                      <th scope="col" className="num">GF</th>
                      <th scope="col" className="num">GA</th>
                      <th scope="col" className="num">GD</th>
                      <th scope="col" className="num">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item) => (
                      <tr key={`${item.season}-${item.leagueSlug || item.competition}`}>
                        <th scope="row" data-label="Season">{item.seasonLabel}</th>
                        <td data-label="Competition">
                          {item.groupName ? `${item.competition} · ${item.groupName}` : item.competition}
                        </td>
                        <td data-label="Pos" className="num">
                          <strong>{ordinal(item.rank)}</strong>
                        </td>
                        <td data-label="P" className="num">{item.played}</td>
                        <td data-label="W" className="num">{item.wins}</td>
                        <td data-label="D" className="num">{item.draws}</td>
                        <td data-label="L" className="num">{item.losses}</td>
                        <td data-label="GF" className="num">{item.goalsFor}</td>
                        <td data-label="GA" className="num">{item.goalsAgainst}</td>
                        <td data-label="GD" className="num">
                          {item.goalDifference > 0 ? '+' : ''}
                          {item.goalDifference}
                        </td>
                        <td data-label="Pts" className="num"><strong>{item.points}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="table-note">
                Past finishes come from final league tables in ESPN's football database across every
                league and continental competition the club played in. Use the Overview tab for cup
                runs this season.
              </p>
            </section>
          ) : (
            <EmptyState
              icon={<Trophy size={22} />}
              title="No past season records"
              text="ESPN does not publish past final tables for this club in its leagues."
            />
          )}
        </div>
      )}
    </div>
  );
}

function posLabel(rank?: number | null): string {
  if (!rank) return 'Competing';
  return ordinal(rank);
}

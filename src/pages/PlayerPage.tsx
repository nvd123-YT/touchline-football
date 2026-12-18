import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, BarChart3, Star, UserRound } from 'lucide-react';
import type { PlayerBundle } from '../types';
import { useApi } from '../lib/api';
import { useFavorites } from '../lib/favorites';
import { cls, formatBirthDate, initials } from '../lib/format';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  TeamCrest,
} from '../components/ui';

export function PlayerPage() {
  const { slug = '', athleteId = '' } = useParams();
  const favorites = useFavorites();
  const state = useApi<PlayerBundle>(
    slug && athleteId ? `/player/${slug}/${athleteId}` : null,
  );
  const data = state.data;
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    setPhotoFailed(false);
  }, [data?.athlete.photo]);

  if (state.loading && !data) {
    return (
      <div className="page player-page">
        <div className="page-topline">
          <Link to="/leagues" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            All leagues
          </Link>
        </div>
        <LoadingState label="Loading player profile and statistics…" />
      </div>
    );
  }

  if (state.error && !data) {
    return (
      <div className="page player-page">
        <div className="page-topline">
          <Link to="/leagues" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            All leagues
          </Link>
        </div>
        <ErrorState
          title={state.error.status === 404 ? 'Player not found' : 'That player did not load'}
          message={
            state.error.status === 404
              ? 'Search for the player by name, or open a club squad and choose a player from there.'
              : state.error.message
          }
          onRetry={state.error.status === 404 ? undefined : state.reload}
        />
      </div>
    );
  }

  if (!data) return null;

  const { athlete, league, seasonStats, careerStats } = data;
  const seasonHistory = data.seasonHistory || [];
  const careerSummary = data.careerSummary || null;
  const isKeeper = /^(G|GK)$/i.test(athlete.positionAbbr || '') || /goalkeeper/i.test(athlete.position || '');
  const showKeeperColumns = isKeeper || seasonHistory.some((row) => row.cleanSheets !== null);
  const followed = favorites.isPlayerFav(athlete.id);
  const seasonTitle =
    seasonStats.displayName || data.seasonLabel || league.seasonName || league.name;

  const toggleFavorite = () =>
    favorites.togglePlayer({
      id: athlete.id,
      slug,
      name: athlete.name,
      teamName: athlete.team?.name || '',
      jersey: athlete.jersey,
    });

  const profileRows: [string, ReactNode][] = [
    ['Full name', athlete.fullName],
    ['Date of birth', formatBirthDate(athlete.dateOfBirth)],
    ['Age', athlete.age !== null ? `${athlete.age}` : '—'],
    ['Place of birth', athlete.birthPlace || '—'],
    ['Nationality', athlete.nationality || athlete.citizenship || '—'],
    ['Height', athlete.height || '—'],
    ['Weight', athlete.weight || '—'],
    ['Position', athlete.position || '—'],
    ['Jersey', athlete.jersey ? `#${athlete.jersey}` : '—'],
    ['Status', athlete.status || '—'],
    [
      'Club',
      athlete.team ? (
        <Link className="inline-link" to={`/team/${slug}/${athlete.team.id}`}>
          {athlete.team.name}
        </Link>
      ) : (
        '—'
      ),
    ],
    [
      'Competition',
      <Link className="inline-link" to={`/league/${slug}`}>
        {league.name}
      </Link>,
    ],
  ];

  return (
    <div className="page player-page">
      <div className="page-topline">
        <Link to={athlete.team ? `/team/${slug}/${athlete.team.id}` : `/league/${slug}`} className="back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          {athlete.team ? athlete.team.name : league.name}
        </Link>
        <Link to={`/league/${slug}?tab=stats`} className="back-link">
          {league.name} stats
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <section className="player-hero">
        {athlete.jersey && (
          <span className="player-number" aria-hidden="true">
            {athlete.jersey}
          </span>
        )}
        <div className="player-hero-inner">
          <div className="player-top">
            {athlete.photo && !photoFailed ? (
              <span className="player-photo-wrap">
                <img
                  className="player-photo"
                  src={athlete.photo}
                  alt={athlete.name}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoFailed(true)}
                />
              </span>
            ) : (
              <span className="player-avatar" aria-hidden="true">
                {initials(athlete.name)}
              </span>
            )}
            <div className="player-headline">
              <p className="kicker">
                {athlete.position} · {league.name}
              </p>
              <h1>{athlete.name}</h1>
              <div className="player-meta">
                {athlete.team ? (
                  <Link to={`/team/${slug}/${athlete.team.id}`} className="player-team-link">
                    <TeamCrest team={athlete.team} size={24} />
                    {athlete.team.name}
                  </Link>
                ) : (
                  <span>No club listed</span>
                )}
                {(athlete.nationality || athlete.citizenship) && (
                  <span>{athlete.nationality || athlete.citizenship}</span>
                )}
                {athlete.age !== null && <span>{athlete.age} years old</span>}
                {athlete.jersey && <span>#{athlete.jersey}</span>}
              </div>
            </div>
            <div className="hero-actions">
              <button
                type="button"
                className={cls('btn btn-on-dark follow-btn', followed && 'is-following')}
                aria-pressed={followed}
                onClick={toggleFavorite}
              >
                <Star size={16} fill={followed ? 'currentColor' : 'none'} aria-hidden="true" />
                {followed ? 'Following' : 'Add to favorites'}
              </button>
            </div>
          </div>

          <div className="player-bio-strip">
            <div>
              <span className="bio-strip-label">Position</span>
              <span className="bio-strip-value">{athlete.position || '—'}</span>
            </div>
            <div>
              <span className="bio-strip-label">Age</span>
              <span className="bio-strip-value">{athlete.age ?? '—'}</span>
            </div>
            <div>
              <span className="bio-strip-label">Height</span>
              <span className="bio-strip-value">{athlete.height || '—'}</span>
            </div>
            <div>
              <span className="bio-strip-label">Weight</span>
              <span className="bio-strip-value">{athlete.weight || '—'}</span>
            </div>
            <div>
              <span className="bio-strip-label">Nationality</span>
              <span className="bio-strip-value">{athlete.nationality || athlete.citizenship || '—'}</span>
            </div>
            <div>
              <span className="bio-strip-label">Status</span>
              <span className="bio-strip-value">{athlete.status || '—'}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="season-section" aria-labelledby="player-season-title">
        <div className="section-head">
          <h2 id="player-season-title" className="section-title">
            This season
          </h2>
          <span className="section-note">{seasonTitle}</span>
        </div>
        {seasonStats.stats.length ? (
          <div className="season-tiles">
            {seasonStats.stats.map((stat) => (
              <div className="season-tile" key={stat.name}>
                <span className="season-tile-value">{stat.displayValue}</span>
                <span className="season-tile-label">{stat.label}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="panel inline-empty">
            <p>ESPN has no season stat summary for this player in this competition yet.</p>
          </div>
        )}
      </section>

      {(careerSummary && careerSummary.seasons > 0) || seasonHistory.length > 0 ? (
        <section className="season-section" aria-labelledby="player-history-title">
          <div className="section-head">
            <h2 id="player-history-title" className="section-title">
              Career record and season history
            </h2>
            <span className="section-note">
              {league.name} · {seasonHistory.length} recorded {seasonHistory.length === 1 ? 'season' : 'seasons'}
            </span>
          </div>

          {careerSummary && careerSummary.seasons > 0 && (
            <div className="season-tiles career-tiles">
              <div className="season-tile">
                <span className="season-tile-value">{careerSummary.appearances}</span>
                <span className="season-tile-label">Career appearances</span>
              </div>
              <div className="season-tile">
                <span className="season-tile-value">{careerSummary.goals}</span>
                <span className="season-tile-label">Career goals</span>
              </div>
              <div className="season-tile">
                <span className="season-tile-value">{careerSummary.assists}</span>
                <span className="season-tile-label">Career assists</span>
              </div>
              <div className="season-tile">
                <span className="season-tile-value">
                  {careerSummary.bestSeason ? careerSummary.bestSeason.goals : '—'}
                </span>
                <span className="season-tile-label">
                  Best season goals{careerSummary.bestSeason ? ` (${careerSummary.bestSeason.seasonLabel})` : ''}
                </span>
              </div>
            </div>
          )}

          {seasonHistory.length > 0 && (
            <div className="panel history-table-wrap">
              <table className="history-table season-history-table">
                <thead>
                  <tr>
                    <th scope="col">Season</th>
                    <th scope="col" className="num">Apps</th>
                    <th scope="col" className="num">Starts</th>
                    <th scope="col" className="num">Goals</th>
                    <th scope="col" className="num">Assists</th>
                    <th scope="col" className="num">Minutes</th>
                    {showKeeperColumns && <th scope="col" className="num">Clean sheets</th>}
                    {showKeeperColumns && <th scope="col" className="num">Saves</th>}
                    <th scope="col" className="num">Yellow</th>
                    <th scope="col" className="num">Red</th>
                  </tr>
                </thead>
                <tbody>
                  {seasonHistory.map((row) => (
                    <tr key={row.season}>
                      <th scope="row" data-label="Season">{row.seasonLabel}</th>
                      <td data-label="Apps" className="num">{row.appearances}</td>
                      <td data-label="Starts" className="num">{row.starts}</td>
                      <td data-label="Goals" className="num">{row.goals}</td>
                      <td data-label="Assists" className="num">{row.assists}</td>
                      <td data-label="Minutes" className="num">{row.minutes}</td>
                      {showKeeperColumns && (
                        <td data-label="Clean sheets" className="num">{row.cleanSheets ?? '—'}</td>
                      )}
                      {showKeeperColumns && (
                        <td data-label="Saves" className="num">{row.saves ?? '—'}</td>
                      )}
                      <td data-label="Yellow" className="num">{row.yellowCards}</td>
                      <td data-label="Red" className="num">{row.redCards}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="table-note">
            Season records come from ESPN's league-by-league football database. They cover league
            matches in this competition and may not include cup or international games.
          </p>
        </section>
      ) : null}

      <div className="player-layout">
        <div className="stack">
          <section aria-labelledby="player-career-title">
            <div className="section-head">
              <h2 id="player-career-title" className="section-title">
                Career league totals
              </h2>
              <span className="section-note">Recorded league appearances</span>
            </div>
            {careerStats.length ? (
              <div className="stat-cats">
                {careerStats.map((category) => (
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
            ) : (
              <EmptyState
                icon={<BarChart3 size={22} />}
                title="Career breakdown is not available"
                text="ESPN does not list detailed career categories for this player in this competition. The season summary above still shows what is recorded."
              />
            )}
            {careerStats.length > 0 && (
              <p className="table-note">
                Season figures cover the current league campaign. Career totals sum the player's
                league record in ESPN's football database and do not include every cup, continental
                or international match.
              </p>
            )}
          </section>
        </div>

        <aside className="stack">
          <section className="panel bio-card">
            <div className="panel-head">
              <h2 className="panel-title">Player profile</h2>
              <UserRound size={18} className="panel-icon" aria-hidden="true" />
            </div>
            <dl className="bio-list">
              {profileRows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {athlete.team && (
            <Link to={`/team/${slug}/${athlete.team.id}`} className="btn btn-primary profile-team-btn">
              <TeamCrest team={athlete.team} size={22} />
              Open {athlete.team.shortName || athlete.team.name} profile
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}

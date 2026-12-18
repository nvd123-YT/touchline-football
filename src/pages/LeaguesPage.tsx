import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search, Star, X } from 'lucide-react';
import type { LeaguesResponse, League } from '../types';
import { useApi } from '../lib/api';
import { useFavorites } from '../lib/favorites';
import { cls, shortLeagueName } from '../lib/format';
import {
  EmptyState,
  ErrorState,
  LeagueMark,
  LoadingState,
  StarButton,
} from '../components/ui';

type TypeFilter = 'all' | 'league' | 'cup';

function LeagueCard({
  league,
  featured = false,
}: {
  league: League;
  featured?: boolean;
}) {
  const favorites = useFavorites();
  const active = favorites.isLeagueFav(league.slug);
  const seasonLine =
    league.seasonName ||
    [league.country || 'International', league.isTournament ? 'Cup' : 'League'].join(' · ');

  if (featured) {
    return (
      <div className="feature-league">
        <StarButton
          active={active}
          onClick={() => favorites.toggleLeague(league)}
          label={`Add ${league.name} to favorites`}
          size={15}
        />
        <Link to={`/league/${league.slug}`} className="feature-league-link">
          <div className="feature-league-top">
            <span className="feature-league-logo">
              <LeagueMark league={league} size={38} />
            </span>
            <span className="feature-league-text">
              <span className="feature-league-name">{shortLeagueName(league.name)}</span>
              <span className="feature-league-meta">{league.country || 'International'}</span>
            </span>
          </div>
          <div className="feature-league-foot">
            <span>{league.seasonName || 'View competition'}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </div>
        </Link>
      </div>
    );
  }

  return (
    <div className="league-item">
      <Link to={`/league/${league.slug}`} className="league-item-link">
        <LeagueMark league={league} size={30} />
        <span className="league-item-text">
          <span className="league-item-name">{league.name}</span>
          <span className="league-item-sub">
            {seasonLine}
            {league.seasonName && league.isTournament ? ' · Cup' : ''}
          </span>
        </span>
      </Link>
      <StarButton
        active={active}
        onClick={() => favorites.toggleLeague(league)}
        label={`Add ${league.name} to favorites`}
        size={14}
        tone="plain"
      />
    </div>
  );
}

export function LeaguesPage() {
  const state = useApi<LeaguesResponse>('/leagues');
  const favorites = useFavorites();
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('all');
  const [type, setType] = useState<TypeFilter>('all');
  const [favOnly, setFavOnly] = useState(false);

  const data = state.data;
  const favSlugs = useMemo(
    () => new Set(favorites.leagues.map((league) => league.slug)),
    [favorites.leagues],
  );

  const featuredLeagues = useMemo(() => {
    if (!data) return [];
    const bySlug = new Map(data.leagues.map((league) => [league.slug, league]));
    return data.topSlugs
      .slice(0, 8)
      .map((slug) => bySlug.get(slug))
      .filter((league): league is League => Boolean(league));
  }, [data]);

  const filtersActive = query.trim() !== '' || country !== 'all' || type !== 'all' || favOnly;

  const filtered = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    return data.leagues.filter((league) => {
      if (country !== 'all' && league.country !== country) return false;
      if (type === 'league' && league.isTournament) return false;
      if (type === 'cup' && !league.isTournament) return false;
      if (favOnly && !favSlugs.has(league.slug)) return false;
      if (!needle) return true;
      return `${league.name} ${league.shortName} ${league.country} ${league.slug}`
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query, country, type, favOnly, favSlugs]);

  const grouped = useMemo(() => {
    const map = new Map<string, League[]>();
    for (const league of filtered) {
      const key = league.country || 'Other competitions';
      const list = map.get(key) || [];
      list.push(league);
      map.set(key, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const clearFilters = () => {
    setQuery('');
    setCountry('all');
    setType('all');
    setFavOnly(false);
  };

  const total = data?.count ?? 0;
  const cupCount = data?.leagues.filter((league) => league.isTournament).length ?? 0;

  return (
    <div className="page leagues-page">
      <header className="page-head">
        <div>
          <p className="kicker">Competition directory</p>
          <h1 className="page-title">Every league, one place.</h1>
          <p className="lede">
            From the Premier League to the Saudi Pro League and the World Cup: open any competition
            for its table, fixtures, teams and stat leaders.
          </p>
        </div>
        {data && (
          <div className="directory-stats" aria-label="Directory totals">
            <div>
              <strong>{data.count}</strong>
              <span>competitions</span>
            </div>
            <div>
              <strong>{data.countries.length}</strong>
              <span>countries &amp; regions</span>
            </div>
            <div>
              <strong>{cupCount}</strong>
              <span>cups &amp; tournaments</span>
            </div>
          </div>
        )}
      </header>

      {state.loading ? (
        <LoadingState label="Loading the league directory…" />
      ) : state.error ? (
        <ErrorState message={state.error.message} onRetry={state.reload} />
      ) : data ? (
        <>
          {!filtersActive && featuredLeagues.length > 0 && (
            <section className="featured-leagues" aria-labelledby="popular-leagues-title">
              <div className="section-head">
                <h2 id="popular-leagues-title" className="section-title">
                  Popular competitions
                </h2>
                <span className="section-note">Jump straight into the biggest leagues</span>
              </div>
              <div className="league-feature-grid">
                {featuredLeagues.map((league) => (
                  <LeagueCard key={league.slug} league={league} featured />
                ))}
              </div>
            </section>
          )}

          <div className="league-controls">
            <label className="input-wrap">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Search competitions</span>
              <input
                type="search"
                className="text-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search competitions or countries"
              />
              {query && (
                <button
                  type="button"
                  className="input-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </label>
            <label>
              <span className="sr-only">Filter by country or region</span>
              <select
                className="select-input"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
              >
                <option value="all">All countries &amp; regions</option>
                {data.countries.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <div className="segmented" role="group" aria-label="Competition type">
              {(
                [
                  ['all', 'All'],
                  ['league', 'Leagues'],
                  ['cup', 'Cups'],
                ] as [TypeFilter, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={cls(type === value && 'active')}
                  aria-pressed={type === value}
                  onClick={() => setType(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={cls('fav-toggle', favOnly && 'active')}
              aria-pressed={favOnly}
              onClick={() => setFavOnly((value) => !value)}
            >
              <Star size={14} fill={favOnly ? 'currentColor' : 'none'} aria-hidden="true" />
              Pinned only
            </button>
          </div>

          <div className="directory-summary">
            <p>
              Showing <strong>{filtered.length}</strong> of {total} competitions
            </p>
            {filtersActive && (
              <button type="button" className="text-link" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Search size={22} />}
              title="No competitions match those filters"
              text="Try a shorter search, another country or the full directory."
            >
              <button type="button" className="btn btn-primary" onClick={clearFilters}>
                Clear filters
              </button>
            </EmptyState>
          ) : (
            <div className="country-list">
              {grouped.map(([countryName, leagues]) => (
                <section className="country-section" key={countryName}>
                  <div className="country-head">
                    <h2>{countryName}</h2>
                    <span>
                      {leagues.length} {leagues.length === 1 ? 'competition' : 'competitions'}
                    </span>
                  </div>
                  <div className="league-directory-grid">
                    {leagues.map((league) => (
                      <LeagueCard key={league.slug} league={league} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

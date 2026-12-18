import { Link } from 'react-router-dom';
import { ArrowUpRight, Search, Star } from 'lucide-react';
import { useFavorites } from '../lib/favorites';
import { EmptyState, LeagueMark, StarButton, TeamCrest } from '../components/ui';

export function FavoritesPage() {
  const favorites = useFavorites();
  const total = favorites.leagues.length + favorites.teams.length + favorites.players.length;

  const openSearch = () => {
    window.dispatchEvent(new CustomEvent('touchline:search'));
  };

  const clearAll = () => {
    if (window.confirm('Remove every favorite team, league and player?')) favorites.clearAll();
  };

  return (
    <div className="page favorites-page">
      <header className="page-head">
        <div>
          <p className="kicker">Your touchline</p>
          <h1 className="page-title">Favorites</h1>
          <p className="lede">
            {total > 0
              ? `${favorites.leagues.length} ${favorites.leagues.length === 1 ? 'competition' : 'competitions'}, ${favorites.teams.length} ${favorites.teams.length === 1 ? 'team' : 'teams'} and ${favorites.players.length} ${favorites.players.length === 1 ? 'player' : 'players'} saved on this device.`
              : 'Keep the clubs, competitions and players you follow in one quick list.'}
          </p>
        </div>
        {total > 0 && (
          <div className="head-actions">
            <button type="button" className="btn btn-ghost" onClick={openSearch}>
              <Search size={15} aria-hidden="true" />
              Find more
            </button>
            <button type="button" className="btn btn-ghost" onClick={clearAll}>
              Clear all
            </button>
          </div>
        )}
      </header>

      {total === 0 ? (
        <EmptyState
          icon={<Star size={24} />}
          title="Build your own matchday"
          text="Use the star button on any league, team or player page. Their shortcuts stay in this browser, and scores can be filtered to favorites."
        >
          <Link to="/leagues" className="btn btn-primary">
            Browse all leagues
          </Link>
          <button type="button" className="btn btn-ghost" onClick={openSearch}>
            <Search size={15} aria-hidden="true" />
            Search teams and players
          </button>
        </EmptyState>
      ) : (
        <div className="fav-sections">
          {favorites.leagues.length > 0 && (
            <section className="fav-section" aria-labelledby="fav-leagues-title">
              <div className="section-head">
                <h2 id="fav-leagues-title" className="section-title">
                  Competitions
                </h2>
                <span className="section-note">{favorites.leagues.length} pinned</span>
              </div>
              <div className="fav-grid">
                {favorites.leagues.map((league) => (
                  <article className="fav-card" key={league.slug}>
                    <StarButton
                      active
                      onClick={() => favorites.toggleLeague(league)}
                      label={`Remove ${league.name} from favorites`}
                      size={15}
                      tone="plain"
                    />
                    <div className="fav-card-head">
                      <span className="fav-mark">
                        <LeagueMark
                          league={{ name: league.name, logo: league.logo, flag: null }}
                          size={42}
                        />
                      </span>
                      <div>
                        <h3>{league.name}</h3>
                        <p>{league.country || 'International'}</p>
                      </div>
                    </div>
                    <Link to={`/league/${league.slug}`} className="fav-card-link">
                      Table, stats &amp; fixtures
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}

          {favorites.teams.length > 0 && (
            <section className="fav-section" aria-labelledby="fav-teams-title">
              <div className="section-head">
                <h2 id="fav-teams-title" className="section-title">
                  Teams
                </h2>
                <span className="section-note">{favorites.teams.length} pinned</span>
              </div>
              <div className="fav-grid">
                {favorites.teams.map((team) => (
                  <article className="fav-card" key={`${team.slug}-${team.id}`}>
                    <StarButton
                      active
                      onClick={() => favorites.toggleTeam(team)}
                      label={`Remove ${team.name} from favorites`}
                      size={15}
                      tone="plain"
                    />
                    <div className="fav-card-head">
                      <span className="fav-mark">
                        <TeamCrest
                          team={{ name: team.name, logo: team.logo, color: team.color }}
                          size={46}
                        />
                      </span>
                      <div>
                        <h3>{team.name}</h3>
                        <p>{team.leagueName || 'Team'}</p>
                      </div>
                    </div>
                    {team.slug ? (
                      <Link to={`/team/${team.slug}/${team.id}`} className="fav-card-link">
                        Squad, form &amp; stats
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="fav-card-link muted">Open the team from search</span>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {favorites.players.length > 0 && (
            <section className="fav-section" aria-labelledby="fav-players-title">
              <div className="section-head">
                <h2 id="fav-players-title" className="section-title">
                  Players
                </h2>
                <span className="section-note">{favorites.players.length} pinned</span>
              </div>
              <div className="fav-grid">
                {favorites.players.map((player) => (
                  <article className="fav-card" key={`${player.slug}-${player.id}`}>
                    <StarButton
                      active
                      onClick={() => favorites.togglePlayer(player)}
                      label={`Remove ${player.name} from favorites`}
                      size={15}
                      tone="plain"
                    />
                    <div className="fav-card-head">
                      <span className="fav-player-jersey">
                        {player.jersey ? `#${player.jersey}` : player.name.slice(0, 1)}
                      </span>
                      <div>
                        <h3>{player.name}</h3>
                        <p>{player.teamName || 'Player'}</p>
                      </div>
                    </div>
                    <Link to={`/player/${player.slug}/${player.id}`} className="fav-card-link">
                      Profile &amp; career stats
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <p className="favorites-note">Favorites are saved in this browser only. They do not need an account.</p>
    </div>
  );
}

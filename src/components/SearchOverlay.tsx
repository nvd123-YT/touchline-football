import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, LoaderCircle, Search, X } from 'lucide-react';
import type { SearchResponse } from '../types';
import { apiGet } from '../lib/api';
import { cls, initials, relativeTime } from '../lib/format';
import { LeagueMark, TeamCrest } from './ui';

const SUGGESTIONS = [
  'Premier League',
  'UEFA Champions League',
  'Arsenal',
  'Real Madrid',
  'Erling Haaland',
  'Kylian Mbappé',
];

export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults(null);
    setError(null);
    setLoading(false);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiGet<SearchResponse>(`/search?q=${encodeURIComponent(q)}`, controller.signal)
        .then((data) => {
          setResults(data);
          setLoading(false);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setLoading(false);
          setError('Search is unavailable right now. Try again in a moment.');
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const total = useMemo(() => {
    if (!results) return 0;
    return (
      results.leagues.length +
      results.teams.length +
      results.players.length +
      results.articles.length
    );
  }, [results]);

  if (!open) return null;

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const q = query.trim();

  return (
    <div
      className="search-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="search-panel" role="dialog" aria-modal="true" aria-label="Search Touchline">
        <div className="search-input-row">
          <Search size={20} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search leagues, teams, players and news"
            aria-label="Search leagues, teams, players and news"
            autoComplete="off"
            spellCheck={false}
          />
          {loading && <LoaderCircle size={18} className="spin" aria-hidden="true" />}
          <button type="button" className="search-close" onClick={onClose} aria-label="Close search">
            <X size={18} />
          </button>
        </div>

        <div className="search-body">
          {q.length < 2 && (
            <div className="search-idle">
              <p className="search-idle-title">Find anything in the football world</p>
              <p className="search-idle-text">
                Search hundreds of competitions, clubs, players and the latest stories.
              </p>
              <div className="search-suggestions">
                {SUGGESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="suggestion-chip"
                    onClick={() => setQuery(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <p className="search-message">{error}</p>}

          {q.length >= 2 && !loading && !error && results && total === 0 && (
            <p className="search-message">
              No results for “{q}”. Try a team, player, competition or country name.
            </p>
          )}

          {results && results.leagues.length > 0 && (
            <div className="search-group">
              <p className="search-group-label">Competitions</p>
              {results.leagues.map((league) => (
                <button
                  key={league.slug}
                  type="button"
                  className="search-result"
                  onClick={() => go(`/league/${league.slug}`)}
                >
                  <LeagueMark league={league} size={32} />
                  <span className="search-result-text">
                    <span className="search-result-name">{league.name}</span>
                    <span className="search-result-sub">
                      {league.country || 'International'}
                      {league.seasonName ? ` · ${league.seasonName}` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {results && results.teams.length > 0 && (
            <div className="search-group">
              <p className="search-group-label">Teams</p>
              {results.teams.map((team) => (
                <button
                  key={`${team.leagueSlug}-${team.id}`}
                  type="button"
                  className="search-result"
                  onClick={() => go(`/team/${team.leagueSlug}/${team.id}`)}
                >
                  <TeamCrest team={{ name: team.name, logo: team.logo }} size={32} />
                  <span className="search-result-text">
                    <span className="search-result-name">{team.name}</span>
                    <span className="search-result-sub">{team.subtitle || 'Team'}</span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {results && results.players.length > 0 && (
            <div className="search-group">
              <p className="search-group-label">Players</p>
              {results.players.map((player) => (
                <button
                  key={`${player.leagueSlug}-${player.id}`}
                  type="button"
                  className="search-result"
                  onClick={() => go(`/player/${player.leagueSlug}/${player.id}`)}
                >
                  <span className="search-avatar" aria-hidden="true">
                    {initials(player.name)}
                  </span>
                  <span className="search-result-text">
                    <span className="search-result-name">{player.name}</span>
                    <span className="search-result-sub">
                      {[player.teamName, player.description].filter(Boolean).join(' · ') || 'Player'}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {results && results.articles.length > 0 && (
            <div className="search-group">
              <p className="search-group-label">News</p>
              {results.articles.map((article) => (
                <a
                  key={article.id}
                  className={cls('search-result')}
                  href={article.link}
                  target="_blank"
                  rel="noreferrer"
                  onClick={onClose}
                >
                  <span className="search-news-icon" aria-hidden="true">
                    <ArrowUpRight size={16} />
                  </span>
                  <span className="search-result-text">
                    <span className="search-result-name">{article.title}</span>
                    {article.date && (
                      <span className="search-result-sub">{relativeTime(article.date)}</span>
                    )}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="search-foot">
          <span>Esc closes search</span>
          <span>Football data from ESPN</span>
        </div>
      </div>
    </div>
  );
}

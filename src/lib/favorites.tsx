import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { League, TeamSummary } from '../types';

export interface FavLeague {
  slug: string;
  name: string;
  logo: string | null;
  country: string;
}

export interface FavTeam {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  color: string | null;
  leagueName: string;
}

export interface FavPlayer {
  id: string;
  slug: string;
  name: string;
  teamName: string;
  jersey: string;
}

interface FavoritesState {
  leagues: FavLeague[];
  teams: FavTeam[];
  players: FavPlayer[];
}

interface FavoritesContextValue extends FavoritesState {
  toggleLeague: (league: League | FavLeague) => void;
  toggleTeam: (team: FavTeam | { team: TeamSummary | { id: string; name: string; logo: string | null; color: string | null }; slug: string; leagueName: string }) => void;
  togglePlayer: (player: FavPlayer) => void;
  isLeagueFav: (slug: string) => boolean;
  isTeamFav: (id: string) => boolean;
  isPlayerFav: (id: string) => boolean;
  clearAll: () => void;
}

const STORAGE_KEY = 'touchline:favorites:v1';
const EMPTY: FavoritesState = { leagues: [], teams: [], players: [] };
const FavoritesContext = createContext<FavoritesContextValue | null>(null);

function readStorage(): FavoritesState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<FavoritesState>;
    return {
      leagues: Array.isArray(parsed.leagues) ? parsed.leagues : [],
      teams: Array.isArray(parsed.teams) ? parsed.teams : [],
      players: Array.isArray(parsed.players) ? parsed.players : [],
    };
  } catch {
    return EMPTY;
  }
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FavoritesState>(readStorage);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage can be full or disabled; favorites still work for this visit.
    }
  }, [state]);

  const toggleLeague = useCallback((league: League | FavLeague) => {
    setState((prev) => {
      const exists = prev.leagues.some((item) => item.slug === league.slug);
      return {
        ...prev,
        leagues: exists
          ? prev.leagues.filter((item) => item.slug !== league.slug)
          : [
              { slug: league.slug, name: league.name, logo: league.logo, country: league.country },
              ...prev.leagues,
            ],
      };
    });
  }, []);

  const toggleTeam = useCallback((input: FavTeam | { team: TeamSummary | { id: string; name: string; logo: string | null; color: string | null }; slug: string; leagueName: string }) => {
    setState((prev) => {
      const team = 'team' in input ? input.team : input;
      const exists = prev.teams.some((item) => item.id === team.id);
      return {
        ...prev,
        teams: exists
          ? prev.teams.filter((item) => item.id !== team.id)
          : [
              {
                id: team.id,
                slug: 'slug' in input ? input.slug : '',
                name: team.name,
                logo: team.logo,
                color: team.color,
                leagueName: 'leagueName' in input ? input.leagueName : '',
              },
              ...prev.teams,
            ],
      };
    });
  }, []);

  const togglePlayer = useCallback((player: FavPlayer) => {
    setState((prev) => {
      const exists = prev.players.some((item) => item.id === player.id);
      return {
        ...prev,
        players: exists
          ? prev.players.filter((item) => item.id !== player.id)
          : [player, ...prev.players],
      };
    });
  }, []);

  const clearAll = useCallback(() => setState(EMPTY), []);

  const value = useMemo<FavoritesContextValue>(
    () => ({
      ...state,
      toggleLeague,
      toggleTeam,
      togglePlayer,
      clearAll,
      isLeagueFav: (slug) => state.leagues.some((item) => item.slug === slug),
      isTeamFav: (id) => state.teams.some((item) => item.id === id),
      isPlayerFav: (id) => state.players.some((item) => item.id === id),
    }),
    [state, toggleLeague, toggleTeam, togglePlayer, clearAll],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const context = useContext(FavoritesContext);
  if (!context) throw new Error('useFavorites must be used inside FavoritesProvider');
  return context;
}

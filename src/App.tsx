import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { ScoresPage } from './pages/ScoresPage';
import { LeaguesPage } from './pages/LeaguesPage';
import { LeaguePage } from './pages/LeaguePage';
import { TeamPage } from './pages/TeamPage';
import { PlayerPage } from './pages/PlayerPage';
import { MatchPage } from './pages/MatchPage';
import { NewsPage } from './pages/NewsPage';
import { FavoritesPage } from './pages/FavoritesPage';

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Live football scores, fixtures & results'],
  [/^\/leagues$/, 'League directory'],
  [/^\/league\//, 'Competition'],
  [/^\/team\//, 'Team profile'],
  [/^\/player\//, 'Player profile'],
  [/^\/match\//, 'Match centre'],
  [/^\/news$/, 'Football news'],
  [/^\/favorites$/, 'Favorites'],
];

function useDocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const match = TITLES.find(([pattern]) => pattern.test(pathname));
    document.title = match ? `${match[1]} · Touchline` : 'Touchline — Live football scores, tables & stats';
  }, [pathname]);
}

function NotFoundPage() {
  return (
    <div className="page not-found-page">
      <div className="panel state-card empty-card">
        <span className="state-icon">
          <Compass size={24} aria-hidden="true" />
        </span>
        <p className="not-found-code">404</p>
        <h2>That page is off the pitch</h2>
        <p>The link may be old, or the page may have moved. Start again from the match centre.</p>
        <div className="state-actions">
          <Link to="/" className="btn btn-primary">
            <ArrowLeft size={15} aria-hidden="true" />
            Back to scores
          </Link>
          <Link to="/leagues" className="btn btn-ghost">
            Browse leagues
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  useDocumentTitle();
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<ScoresPage />} />
        <Route path="leagues" element={<LeaguesPage />} />
        <Route path="league/:slug" element={<LeaguePage />} />
        <Route path="team/:slug/:teamId" element={<TeamPage />} />
        <Route path="player/:slug/:athleteId" element={<PlayerPage />} />
        <Route path="match/:slug/:eventId" element={<MatchPage />} />
        <Route path="news" element={<NewsPage />} />
        <Route path="favorites" element={<FavoritesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Match } from '../types';
import { cls, liveMinute, statusText } from '../lib/format';
import { TeamCrest } from './ui';

export function MatchRow({ match }: { match: Match }) {
  const state = match.status.state;
  const live = state === 'in';
  const finished = state === 'post';
  const upcoming = state === 'pre';

  return (
    <Link
      to={`/match/${match.leagueSlug}/${match.id}`}
      className={cls('match-row', live && 'is-live', finished && 'is-finished', upcoming && 'is-upcoming')}
    >
      <span className={cls('status-cell', live && 'is-live')}>
        {live && <span className="live-dot" aria-hidden="true" />}
        <span className="status-main">{live ? liveMinute(match) : statusText(match)}</span>
        {finished && (
          <span className="status-sub">{match.status.shortDetail && match.status.shortDetail !== statusText(match) ? match.status.shortDetail : 'Full time'}</span>
        )}
      </span>

      <span className="team-side team-side-home">
        <span className="team-name">{match.home.name}</span>
        <TeamCrest team={match.home} size={28} />
      </span>

      <span className={cls('score-cell', live && 'is-live')}>
        {upcoming ? (
          <span className="match-vs">vs</span>
        ) : (
          <>
            <span className={cls('score-num', finished && !match.home.winner && match.away.winner && 'is-loser')}>
              {match.home.score ?? '–'}
            </span>
            <span className="score-sep">–</span>
            <span className={cls('score-num', finished && !match.away.winner && match.home.winner && 'is-loser')}>
              {match.away.score ?? '–'}
            </span>
          </>
        )}
      </span>

      <span className="team-side team-side-away">
        <TeamCrest team={match.away} size={28} />
        <span className="team-name">{match.away.name}</span>
      </span>

      <ChevronRight className="match-arrow" size={17} aria-hidden="true" />
    </Link>
  );
}

export function MatchList({ matches }: { matches: Match[] }) {
  return (
    <div className="match-list">
      {matches.map((match) => (
        <MatchRow key={`${match.leagueSlug}-${match.id}`} match={match} />
      ))}
    </div>
  );
}

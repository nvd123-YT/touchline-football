import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  CircleDot,
  Flag,
  MapPin,
  Square,
  Users,
} from 'lucide-react';
import type { LineupPlayer, MatchBundle, MatchEvent, MatchStat } from '../types';
import { useApi } from '../lib/api';
import {
  cls,
  formatDateTimeLong,
  formatKickoff,
  formatLongDate,
  isoToDashLocal,
  liveMinute,
} from '../lib/format';
import {
  ErrorState,
  LeagueMark,
  LoadingState,
  TeamCrest,
} from '../components/ui';

function timelineIcon(event: MatchEvent) {
  const type = `${event.type} ${event.label}`.toLowerCase();
  if (type.includes('yellow')) return <Square size={13} fill="#f2c14e" stroke="#b68a17" aria-hidden="true" />;
  if (type.includes('red')) return <Square size={13} fill="#e8380d" stroke="#b52b0b" aria-hidden="true" />;
  if (type.includes('substitution')) return <ArrowLeftRight size={14} aria-hidden="true" />;
  if (
    type.includes('half') ||
    type.includes('end regular') ||
    type.includes('end extra') ||
    type.includes('end penalties')
  ) {
    return <Flag size={14} aria-hidden="true" />;
  }
  return <CircleDot size={14} aria-hidden="true" />;
}

function TimelineRow({ event }: { event: MatchEvent }) {
  const type = `${event.type} ${event.label}`.toLowerCase();
  const isMilestone =
    type.includes('half') || type.includes('end regular') || type.includes('end extra') || type.includes('end penalties');
  const minute = event.minute || (type.includes('half') ? 'HT' : isMilestone ? 'FT' : '•');
  return (
    <li className={cls('tl-item', event.scoring && 'scoring', isMilestone && 'milestone')}>
      <span className="tl-min">{minute}</span>
      <span className="tl-icon">{timelineIcon(event)}</span>
      <span className="tl-body">
        <span className="tl-label">
          {event.label}
          {event.teamName ? ` · ${event.teamName}` : ''}
        </span>
        <span className="tl-text">{event.text}</span>
      </span>
    </li>
  );
}

function StatBar({ stat }: { stat: MatchStat }) {
  const home = stat.homeNum;
  const away = stat.awayNum;
  const total = (home ?? 0) + (away ?? 0);
  const homePct = total > 0 && home !== null ? Math.max(0, Math.min(100, (home / total) * 100)) : 50;
  const hasCompare = total > 0 && home !== null && away !== null;
  return (
    <div className="mstat">
      <div className="mstat-top">
        <span className="mstat-val">{stat.home}</span>
        <span className="mstat-label">{stat.label}</span>
        <span className="mstat-val">{stat.away}</span>
      </div>
      <div className="mstat-bar" aria-hidden="true">
        {hasCompare ? (
          <>
            <span className="mstat-home" style={{ width: `${homePct}%` }} />
            <span className="mstat-away" style={{ width: `${100 - homePct}%` }} />
          </>
        ) : (
          <span className="mstat-empty" />
        )}
      </div>
    </div>
  );
}

function LineupRow({ player, slug }: { player: LineupPlayer; slug: string }) {
  const content = (
    <>
      <span className="lp-num">{player.jersey || '–'}</span>
      <span className="lp-name">{player.name}</span>
      {(player.subbedIn || player.subbedOut) && (
        <span className="lp-ind">{player.subbedOut ? 'Off' : 'On'}</span>
      )}
      <span className="lp-pos">{player.position}</span>
    </>
  );
  if (!player.id) return <div className="lineup-player">{content}</div>;
  return (
    <Link to={`/player/${slug}/${player.id}`} className="lineup-player lineup-player-link">
      {content}
    </Link>
  );
}

export function MatchPage() {
  const { slug = '', eventId = '' } = useParams();
  const state = useApi<MatchBundle>(
    slug && eventId ? `/match/${slug}/${eventId}` : null,
  );
  const data = state.data;

  if (state.loading && !data) {
    return (
      <div className="page match-page">
        <div className="page-topline">
          <Link to="/" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            Scores
          </Link>
        </div>
        <LoadingState label="Loading match centre, events and line-ups…" />
      </div>
    );
  }

  if (state.error && !data) {
    return (
      <div className="page match-page">
        <div className="page-topline">
          <Link to="/" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            Scores
          </Link>
        </div>
        <ErrorState
          title={state.error.status === 404 ? 'Match not found' : 'That match did not load'}
          message={
            state.error.status === 404
              ? 'Open the match centre for a fixture from the scores list.'
              : state.error.message
          }
          onRetry={state.error.status === 404 ? undefined : state.reload}
        />
      </div>
    );
  }

  if (!data) return null;

  const { match, league, events, stats, lineups } = data;
  const live = match.status.state === 'in';
  const post = match.status.state === 'post';
  const pre = match.status.state === 'pre';
  const maxLine = Math.max(match.home.linescores.length, match.away.linescores.length);
  const hasLines = !pre && maxLine > 0;
  const lineLabels = Array.from({ length: maxLine }, (_, index) =>
    index === 0 ? '1H' : index === 1 ? '2H' : `+${index - 1}`,
  );
  const hasShootout =
    match.home.shootoutScore !== null && match.away.shootoutScore !== null;

  return (
    <div className="page match-page">
      <div className="page-topline">
        <Link to="/" className="back-link">
          <ArrowLeft size={15} aria-hidden="true" />
          Scores
        </Link>
        <Link to={`/league/${slug}`} className="back-link">
          {league.name}
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <section className="match-hero">
        <div className="match-hero-top">
          <Link to={`/league/${slug}`} className="match-hero-league">
            <span className="match-hero-logo">
              <LeagueMark league={league} size={22} />
            </span>
            <span>{league.name}</span>
            {league.country && <span className="match-hero-country">{league.country}</span>}
          </Link>
          <span className={cls('featured-pill', live && 'is-live')}>
            {live && <span className="live-dot" aria-hidden="true" />}
            {live
              ? `Live · ${liveMinute(match)}`
              : post
                ? match.status.description || 'Full time'
                : 'Upcoming'}
          </span>
        </div>

        <div className="scoreboard">
          <Link to={`/team/${slug}/${match.home.id}`} className="sb-team">
            <span className="sb-crest">
              <TeamCrest team={match.home} size={64} />
            </span>
            <span className="sb-name">{match.home.name}</span>
            <span className="sb-role">Home</span>
          </Link>

          <div className="sb-center">
            {pre ? (
              <>
                <span className="sb-kickoff">{formatKickoff(match.date)}</span>
                <span className="sb-kickoff-date">
                  {formatLongDate(isoToDashLocal(match.date), true)}
                </span>
              </>
            ) : (
              <>
                <span className="sb-numbers">
                  <b className={cls(post && !match.home.winner && match.away.winner && 'is-loser')}>
                    {match.home.score ?? '–'}
                  </b>
                  <i>–</i>
                  <b className={cls(post && !match.away.winner && match.home.winner && 'is-loser')}>
                    {match.away.score ?? '–'}
                  </b>
                </span>
                <span className="sb-status">
                  {live ? `Live · ${liveMinute(match)}` : match.status.description || 'Full time'}
                </span>
              </>
            )}
          </div>

          <Link to={`/team/${slug}/${match.away.id}`} className="sb-team">
            <span className="sb-crest">
              <TeamCrest team={match.away} size={64} />
            </span>
            <span className="sb-name">{match.away.name}</span>
            <span className="sb-role">Away</span>
          </Link>
        </div>

        {hasLines && (
          <div className="linescore-wrap">
            <table className="linescores">
              <caption className="sr-only">Scoring by half</caption>
              <thead>
                <tr>
                  <th scope="col" />
                  {lineLabels.map((label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ))}
                  {hasShootout && <th scope="col">Pens</th>}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{match.home.abbreviation || match.home.shortName}</th>
                  {lineLabels.map((_, index) => (
                    <td key={index}>{match.home.linescores[index] ?? '–'}</td>
                  ))}
                  {hasShootout && <td>{match.home.shootoutScore}</td>}
                </tr>
                <tr>
                  <th scope="row">{match.away.abbreviation || match.away.shortName}</th>
                  {lineLabels.map((_, index) => (
                    <td key={index}>{match.away.linescores[index] ?? '–'}</td>
                  ))}
                  {hasShootout && <td>{match.away.shootoutScore}</td>}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="sb-meta">
          <span>
            <CalendarDays size={14} aria-hidden="true" />
            {formatDateTimeLong(match.date)}
          </span>
          {match.venue && (
            <span>
              <MapPin size={14} aria-hidden="true" />
              {match.venue}
            </span>
          )}
          {match.attendance && (
            <span>
              <Users size={14} aria-hidden="true" />
              {match.attendance.toLocaleString('en-GB')} attendance
            </span>
          )}
        </div>
        {match.note && <p className="match-note">{match.note}</p>}
      </section>

      <div className="match-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Match timeline</h2>
              <p className="panel-sub">
                {events.length ? `${events.length} key moments` : 'Goals, cards and key moments'}
              </p>
            </div>
          </div>
          {events.length ? (
            <ol className="timeline">
              {events.map((event) => (
                <TimelineRow key={event.id} event={event} />
              ))}
            </ol>
          ) : (
            <div className="inline-empty">
              <p>
                {pre
                  ? 'Events will appear here once the match kicks off.'
                  : 'No key events are available for this match.'}
              </p>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Team stats</h2>
            {stats.length > 0 && <span className="panel-note">Home vs away</span>}
          </div>
          {stats.length ? (
            <div className="match-stats">
              {stats.map((stat) => (
                <StatBar key={stat.name} stat={stat} />
              ))}
            </div>
          ) : (
            <div className="inline-empty">
              <p>
                {pre
                  ? 'Team stats appear after kickoff. Kickoff is at ' + formatKickoff(match.date) + ' your time.'
                  : 'Team statistics are not available for this match.'}
              </p>
            </div>
          )}
        </section>
      </div>

      {lineups.length > 0 ? (
        <section className="lineups-section" aria-labelledby="lineups-title">
          <div className="section-head">
            <h2 id="lineups-title" className="section-title">
              Line-ups
            </h2>
            <span className="section-note">Starting XI and substitutes</span>
          </div>
          <div className="lineups-grid">
            {lineups.map((side) => (
              <div className="panel lineup-side" key={side.homeAway || side.team.id}>
                <div className="lineup-head">
                  <div className="lineup-team">
                    <TeamCrest team={side.team} size={34} />
                    <div>
                      <strong>{side.team.name}</strong>
                      <span>{side.homeAway === 'home' ? 'Home' : 'Away'}</span>
                    </div>
                  </div>
                  {side.formation && <span className="formation-badge">{side.formation}</span>}
                </div>
                <div className="lineup-list">
                  {side.starters.map((player) => (
                    <LineupRow key={`s-${player.id}-${player.jersey}`} player={player} slug={slug} />
                  ))}
                </div>
                {side.substitutes.length > 0 && (
                  <details className="subs-details">
                    <summary>Substitutes ({side.substitutes.length})</summary>
                    <div className="lineup-list subs-list">
                      {side.substitutes.map((player) => (
                        <LineupRow key={`b-${player.id}-${player.jersey}`} player={player} slug={slug} />
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="panel inline-empty">
          <p>
            {pre
              ? 'Confirmed line-ups are not available yet. They usually appear close to kickoff.'
              : 'Line-ups are not available for this match.'}
          </p>
        </div>
      )}
    </div>
  );
}

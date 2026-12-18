import { Link } from 'react-router-dom';
import type { StandingEntry } from '../types';
import { cls } from '../lib/format';
import { useFavorites } from '../lib/favorites';
import { FormStrip, TeamCrest } from './ui';

export function StandingsTable({
  entries,
  slug,
  compact = false,
  showForm = true,
}: {
  entries: StandingEntry[];
  slug: string;
  compact?: boolean;
  showForm?: boolean;
}) {
  const { isTeamFav } = useFavorites();
  if (!entries.length) return null;

  return (
    <div className={cls('table-wrap', compact && 'is-compact')}>
      <table className={cls('standings', compact && 'standings-compact')}>
        <caption className="sr-only">League table with position, matches played, wins, draws, losses, goals and points</caption>
        <thead>
          <tr>
            <th scope="col" className="pos-head">Pos</th>
            <th scope="col" className="team-head">Team</th>
            <th scope="col" title="Played">P</th>
            {!compact && <th scope="col" title="Won" className="col-optional">W</th>}
            {!compact && <th scope="col" title="Drawn" className="col-optional">D</th>}
            {!compact && <th scope="col" title="Lost" className="col-optional">L</th>}
            {!compact && <th scope="col" title="Goals for" className="col-optional">GF</th>}
            {!compact && <th scope="col" title="Goals against" className="col-optional">GA</th>}
            <th scope="col" title="Goal difference">GD</th>
            <th scope="col" title="Points" className="pts-head">Pts</th>
            {!compact && showForm && <th scope="col" className="form-head">Form</th>}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const fav = isTeamFav(entry.team.id);
            const gd = entry.goalDifference;
            return (
              <tr key={entry.team.id} className={cls(fav && 'is-fav')}>
                <td className="pos-cell">
                  {entry.note?.color && (
                    <span
                      className="pos-pill"
                      style={{ background: entry.note.color }}
                      title={entry.note.description}
                    />
                  )}
                  {entry.rank}
                </td>
                <td className="team-cell">
                  <TeamCrest team={entry.team} size={24} />
                  <Link to={`/team/${slug}/${entry.team.id}`} title={entry.team.name}>
                    {entry.team.name}
                  </Link>
                </td>
                <td>{entry.played}</td>
                {!compact && <td className="col-optional">{entry.wins}</td>}
                {!compact && <td className="col-optional">{entry.draws}</td>}
                {!compact && <td className="col-optional">{entry.losses}</td>}
                {!compact && <td className="col-optional">{entry.goalsFor}</td>}
                {!compact && <td className="col-optional">{entry.goalsAgainst}</td>}
                <td className={cls('gd-cell', gd > 0 && 'gd-pos', gd < 0 && 'gd-neg')}>
                  {gd > 0 ? `+${gd}` : gd}
                </td>
                <td className="pts-cell">{entry.points}</td>
                {!compact && showForm && (
                  <td className="form-cell">
                    <FormStrip form={entry.form} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function StandingsLegend({ entries }: { entries: StandingEntry[] }) {
  const notes = new Map<string, { color: string; description: string }>();
  for (const entry of entries) {
    if (entry.note?.color && entry.note.description && !notes.has(entry.note.description)) {
      notes.set(entry.note.description, { color: entry.note.color, description: entry.note.description });
    }
  }
  if (!notes.size) return null;
  return (
    <div className="legend" aria-label="Table key">
      {[...notes.values()].map((note) => (
        <span key={note.description} className="legend-item">
          <i style={{ background: note.color }} aria-hidden="true" />
          {note.description}
        </span>
      ))}
    </div>
  );
}

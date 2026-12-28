import type { AdvancedLine } from '../domain/advancedStats';
import { ROTATIONS } from '../domain/rotation';
import { settingTargets } from '../domain/settingSpread';
import type { SettingFilter } from '../domain/settingSpread';
import { allAttacks, attackKill, countAttacks } from '../domain/statFormulas';
import type { Rotation } from '../types';
import { settingSituations, showNumber, showRatio } from '../utils/statSections';
import type { StatViewState } from '../utils/statView';
import { rotationTitle } from '../utils/eventDisplay';

interface SettingSpreadProps {
  line: AdvancedLine; // rozgrywający albo cała drużyna
  isTeam: boolean;
  state: Pick<StatViewState, 'mode' | 'settingSituation' | 'chosen'>;
  nameOf: (id: SettingFilter['playerId']) => string;
  onChoose: ((setting: SettingFilter) => void) | null; // null: nie ma czego oglądać
  onChange: (changes: Partial<StatViewState>) => void;
}

// Do kogo idą piłki: razem i w rotacjach. Wybór sytuacji zmienia obie tabele.
function SettingSpread({ line, isTeam, state, nameOf, onChoose, onChange }: SettingSpreadProps) {
  const { mode, settingSituation: situation, chosen } = state;
  if (line.settingList.length === 0) {
    return null;
  }

  const everyone: SettingFilter = { playerId: null, situation, rotation: 'any' };
  const count = (changes: Partial<SettingFilter>) =>
    countAttacks(settingTargets(line, { ...everyone, ...changes }));
  const number = (value: number) => showNumber(value, mode, line);

  const total = count({});
  const all = count({ situation: null });
  const situations = [
    { id: null, label: 'Wszystkie' },
    // Tak jak w „Ataku”: ta grupa jest widoczna tylko wtedy, gdy coś do niej należy.
    ...settingSituations.filter(
      ({ id }) => id !== 'unknown' || id === situation || count({ situation: id }).attempts > 0
    ),
  ];
  const rows = [...new Set(settingTargets(line, everyone).map(({ playerId }) => playerId))]
    .map((id) => ({ id, name: nameOf(id), count: count({ playerId: id }) }))
    .toSorted(
      (a, b) => b.count.attempts - a.count.attempts || a.name.localeCompare(b.name, 'pl')
    );
  const highest = Math.max(1, ...rows.map((row) => row.count.attempts));
  const rotations: (Rotation | null)[] = [
    ...ROTATIONS,
    ...(count({ rotation: null }).attempts > 0 ? [null] : []),
  ];
  const inRotation = rotations.map((rotation) => ({
    rotation,
    title: rotationTitle(rotation),
    sum: count({ rotation }).attempts,
  }));

  const withoutAttack = line.settingList.filter(({ target }) => target === null);
  const errors = withoutAttack.filter(({ isError }) => isError).length;
  const outside = [
    ['błędy rozegrania', errors],
    ['wystawy bez zapisanego ataku', withoutAttack.length - errors],
  ].filter(([, value]) => value !== 0);
  const attacks = allAttacks(line);
  const loose = {
    attempts: attacks.attempts - all.attempts,
    points: attacks.points - all.points,
  };
  const attackTab = showRatio(attackKill(attacks));

  // Zaznacza liczbę wystaw. Bez filmów zostaje sama liczba.
  function pickable(
    changes: Pick<SettingFilter, 'playerId'> & Partial<SettingFilter>,
    name: string,
    content: React.ReactNode
  ) {
    if (!onChoose) {
      return content;
    }
    const setting = { ...everyone, ...changes };
    const isChosen =
      chosen?.setting?.playerId === setting.playerId && chosen.setting.rotation === setting.rotation;
    return (
      <button
        className={`stat-pick ${isChosen ? 'chosen' : ''}`}
        aria-pressed={isChosen}
        aria-label={`Zaznacz: ${name}`}
        onClick={() => onChoose(setting)}
      >
        {content}
      </button>
    );
  }

  return (
    <section className="team-panel adv-spread" aria-label="Rozkład wystaw">
      <h2>Rozkład wystaw</h2>
      <p className="team-hint">Wybór sytuacji zmienia obie tabele.</p>
      <div className="adv-choices" role="group" aria-label="Sytuacja">
        {situations.map(({ id, label }) => (
          <button
            key={id}
            className={`choice-button ${id === situation ? 'selected' : ''}`}
            aria-pressed={id === situation}
            onClick={() => onChange({ settingSituation: id, chosen: null })}
          >
            {label} ({number(count({ situation: id }).attempts)})
          </button>
        ))}
      </div>

      <h3>Do kogo idą piłki</h3>
      {rows.length === 0 ? (
        <p className="team-hint">Nie ma takich wystaw, po których zapisano atak.</p>
      ) : (
        <div className="stats-scroll">
          <table className="stats-table" aria-label="Do kogo idą piłki">
            <thead>
              <tr>
                <th scope="col">Zawodnik</th>
                <th scope="col">Wystawy</th>
                <th scope="col">Udział</th>
                <th scope="col">Asysty</th>
                <th scope="col">Skut. ataku</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, name, count: own }) => {
                const kill = showRatio(attackKill(own));
                return (
                  <tr key={id}>
                    <th scope="row">{name}</th>
                    <td>
                      {pickable(
                        { playerId: id },
                        `wystawy do ${name}, ${number(own.attempts)}`,
                        <strong>{number(own.attempts)}</strong>
                      )}
                    </td>
                    <td>
                      <div className="spread-share">
                        <span aria-hidden="true">
                          <span style={{ width: `${(own.attempts / highest) * 100}%` }} />
                        </span>
                        <strong>
                          {showRatio({ count: own.attempts, attempts: total.attempts }).text}
                        </strong>
                      </div>
                    </td>
                    <td className={own.points > 0 ? 'won' : undefined}>{number(own.points)}</td>
                    <td>
                      {kill.text}
                      <small>{kill.detail}</small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Razem</th>
                <td>{number(total.attempts)}</td>
                <td>100%</td>
                <td className={total.points > 0 ? 'won' : undefined}>{number(total.points)}</td>
                <td>
                  {showRatio(attackKill(total)).text}
                  <small>{showRatio(attackKill(total)).detail}</small>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {outside.length > 0 && (
        <p className="team-hint">
          Poza rozkładem, we wszystkich sytuacjach:{' '}
          {outside.map(([label, value]) => `${label}: ${value}`).join(', ')}.
        </p>
      )}
      {isTeam && situation === null && loose.attempts > 0 && (
        <p className="team-hint">
          Ataki bez zapisanej wystawy: {loose.attempts}, w tym punkty: {loose.points}. Razem z nimi
          skuteczność to {attackTab.text} ({attackTab.detail}), tyle co w zakładce „Atak”.
        </p>
      )}

      {rows.length > 0 && (
        <>
          <h3>W rotacjach</h3>
          <p className="team-hint">
            P1 oznacza rozgrywającego w strefie 1. Procent to udział w wystawach z tej rotacji
            (kolumna daje 100%), pod nim liczba wystaw. Mocniejszy kolor to większy udział.
          </p>
          <div className="stats-scroll">
            <table className="stats-table spread-rotations" aria-label="Rozkład w rotacjach">
              <thead>
                <tr>
                  <th scope="col">Zawodnik</th>
                  {inRotation.map(({ rotation, title }) => (
                    <th scope="col" key={rotation}>
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ id, name }) => (
                  <tr key={id}>
                    <th scope="row">{name}</th>
                    {inRotation.map(({ rotation, title, sum }) => {
                      const { attempts } = count({ playerId: id, rotation });
                      if (attempts === 0) {
                        return (
                          <td key={rotation} className="none">
                            –
                          </td>
                        );
                      }
                      const share = showRatio({ count: attempts, attempts: sum }).text;
                      return (
                        <td key={rotation}>
                          <div
                            className="spread-cell"
                            style={{ '--strength': attempts / sum } as React.CSSProperties}
                          >
                            {pickable(
                              { playerId: id, rotation },
                              `wystawy do ${name}, ${title}, ${share}, ${number(attempts)}`,
                              <>
                                <strong>{share}</strong>
                                <small>{number(attempts)}</small>
                              </>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Wystawy</th>
                  {inRotation.map(({ rotation, sum }) => (
                    <td key={rotation}>{number(sum)}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export default SettingSpread;

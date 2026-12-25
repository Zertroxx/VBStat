import type { ReactNode } from 'react';
import type { MatchQuestion as Question } from '../database/matchSync';
import { matchTitle } from '../storage/matchFile';
import type { Match } from '../types';
import { describeMoment, describeSets } from '../utils/matchText';

interface MatchQuestionProps {
  question: Question;
  match: Match; // wersja w tej przeglądarce
  isBusy: boolean; // trwa wykonywanie wyboru
  onTakeOver: () => void;
  onChoose: (choice: 'remote' | 'local') => void;
  onSaveAgain: () => void;
  onExport: () => void;
  onStats: () => void;
  onMenu: () => void;
}

const countEvents = (match: Match) =>
  match.sets
    .flatMap(({ timeline }) => timeline)
    .filter(({ kind }) => kind === 'event' || kind === 'opponent').length;

// Pytanie zamiast ekranu meczu. Dopóki nie ma odpowiedzi, nie da się rejestrować,
// żeby nie powstały dwie wersje tego samego meczu.
function MatchQuestion({
  question,
  match,
  isBusy,
  onTakeOver,
  onChoose,
  onSaveAgain,
  onExport,
  onStats,
  onMenu,
}: MatchQuestionProps) {
  const back = (label: string) => (
    <button className="secondary-button" onClick={onMenu}>
      {label}
    </button>
  );

  function frame(title: string, content: ReactNode) {
    return (
      <div className="app">
        <header className="topbar login-topbar">
          <button className="secondary-button" onClick={onMenu}>
            Menu
          </button>
          <strong className="app-name">VBStat</strong>
        </header>
        <section className="team-panel match-question" role="alertdialog" aria-label={title}>
          <h1>{title}</h1>
          <p>
            <strong>{matchTitle(match)}</strong>
          </p>
          {content}
        </section>
      </div>
    );
  }

  if (question.kind === 'locked') {
    return frame(
      'Ten mecz jest otwarty na innym komputerze',
      <>
        <p>
          {question.isMine
            ? 'Edytujesz go na innym komputerze lub w innej przeglądarce.'
            : 'Edytuje go inna osoba.'}
          {question.updatedAt && ` Ostatni zapis: ${describeMoment(question.updatedAt)}.`}
        </p>
        <p>
          Po przejęciu tamten komputer przestanie zapisywać. Jeśli ma zmiany niewysłane do bazy,
          zostaną tylko na nim.
        </p>
        <button className="login-submit" disabled={isBusy} onClick={onTakeOver}>
          Przejmij edycję
        </button>
        <button className="secondary-button" onClick={onStats}>
          Zobacz statystyki
        </button>
        {back('Wróć do menu')}
      </>
    );
  }

  if (question.kind === 'missing') {
    return frame(
      'Tego meczu nie ma już w bazie',
      <>
        <p>Usunięto go z bazy, ale jest jeszcze w tej przeglądarce. Sam do bazy nie wróci.</p>
        <button className="secondary-button" disabled={isBusy} onClick={onSaveAgain}>
          Zapisz go w bazie ponownie
        </button>
        <button className="secondary-button" onClick={onExport}>
          Zapisz do pliku
        </button>
        {back('Zdecyduj później')}
      </>
    );
  }

  const { remote } = question;
  return frame(
    'Są dwie różne wersje tego meczu',
    <>
      <p>
        Mecz zmieniono w dwóch miejscach. Wybierz, która wersja ma zostać. Druga pobierze się do
        pliku, więc nic nie zginie.
      </p>
      <table className="team-table">
        <thead>
          <tr>
            <th scope="col" aria-label="Co porównujemy" />
            <th scope="col">W bazie</th>
            <th scope="col">W tej przeglądarce</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Ostatnia zmiana</th>
            <td>{describeMoment(question.remoteChangedAt)}</td>
            <td>{describeMoment(question.localChangedAt)}</td>
          </tr>
          <tr>
            <th scope="row">Sety</th>
            <td>{describeSets(remote)}</td>
            <td>{describeSets(match)}</td>
          </tr>
          <tr>
            <th scope="row">Zdarzenia</th>
            <td>{countEvents(remote)}</td>
            <td>{countEvents(match)}</td>
          </tr>
        </tbody>
      </table>
      <div className="question-choices">
        <button className="secondary-button" disabled={isBusy} onClick={() => onChoose('remote')}>
          Zostaw wersję z bazy
        </button>
        <button className="secondary-button" disabled={isBusy} onClick={() => onChoose('local')}>
          Zapisz wersję z przeglądarki
        </button>
      </div>
      {back('Zdecyduj później')}
      <p className="team-hint">
        Do czasu decyzji obie wersje zostają bez zmian, a mecz nie wysyła się do bazy.
      </p>
    </>
  );
}

export default MatchQuestion;

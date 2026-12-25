import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { SharingControls } from '../app/useSharing';
import { PUBLIC_ADDRESS } from '../database/project';
import { countVisible } from '../domain/sharing';
import type { TeamLink } from '../domain/sharing';
import type { Team } from '../types';
import { formatDate } from '../utils/eventDisplay';
import { DATE_LIMITS } from '../utils/teamText';

interface TeamLinkPanelProps {
  team: Team;
  controls: SharingControls;
}

const linkAddress = (code: string, origin = PUBLIC_ADDRESS) => `${origin}/ogladaj#${code}`;

const dayOf = (moment: string) => new Date(moment).toLocaleDateString('sv'); // "2026-12-28"

// Link dla oglądających: tworzenie, kopiowanie, zakres dat, wymiana i wyłączenie.
// Tylko dla admina.
function TeamLinkPanel({ team, controls }: TeamLinkPanelProps) {
  const { connection, sharing, isBusy } = controls;
  const [question, setQuestion] = useState<'renew' | 'disable' | null>(null);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const link = sharing?.links.find(({ teamId }) => teamId === team.id);

  async function run(action: Promise<string | null>, done: string) {
    setMessage(null);
    const problem = await action;
    setQuestion(null);
    setMessage(problem ? { text: problem, failed: true } : { text: done, failed: false });
  }

  function content() {
    if (!sharing) {
      return (
        <p className="team-hint">
          {connection === 'loading'
            ? 'Pobieranie linku…'
            : 'Nie ma połączenia z bazą, więc nie widać linku. Wróci razem z internetem.'}
        </p>
      );
    }
    if (!link?.isActive) {
      return (
        <>
          <p className="team-hint">
            Bez linku meczów tej drużyny nikt nie zobaczy bez logowania. Po utworzeniu wyślij go
            osobom, które mają oglądać udostępnione mecze i statystyki.
          </p>
          <button
            className="primary-button"
            disabled={isBusy}
            onClick={() => void run(controls.renewLink(team.id), 'Utworzono link.')}
          >
            Utwórz link
          </button>
        </>
      );
    }
    if (question) {
      const isRenewal = question === 'renew';
      const title = isRenewal
        ? `Wymienić link drużyny „${team.name}”?`
        : `Wyłączyć link drużyny „${team.name}”?`;
      return (
        <div className="team-warning" role="alertdialog" aria-label={title}>
          <strong>{title}</strong>
          <p>
            Obecny link od razu przestanie działać u wszystkich.{' '}
            {isRenewal
              ? 'Nowy trzeba wysłać ponownie osobom, które mają widzieć mecze.'
              : 'Później można utworzyć nowy, ale ten już nie wróci.'}
          </p>
          <p>Udostępnione mecze i zakres dat zostaną bez zmian.</p>
          <div className="team-buttons">
            <button
              className={isRenewal ? 'primary-button' : 'danger-button'}
              disabled={isBusy}
              onClick={() =>
                void (isRenewal
                  ? run(controls.renewLink(team.id), 'Utworzono nowy link. Poprzedni już nie działa.')
                  : run(controls.disableLink(team.id), 'Link jest wyłączony.'))
              }
            >
              {isRenewal ? 'Wymień link' : 'Wyłącz link'}
            </button>
            <button
              className="secondary-button"
              disabled={isBusy}
              onClick={() => setQuestion(null)}
            >
              Zostaw obecny
            </button>
          </div>
        </div>
      );
    }
    const teamMatches = sharing.matches.filter(({ teamId }) => teamId === team.id);
    return (
      <>
        <p className="team-hint">
          Każdy, kto ma ten link, zobaczy bez logowania udostępnione mecze tej drużyny i ich
          statystyki. Niczego nie zmieni.
        </p>
        <LinkField
          key={link.createdAt}
          team={team}
          readCode={controls.readCode}
          onMessage={(text, failed) => setMessage({ text, failed })}
        />
        <RangeForm
          key={`${link.from}:${link.to}`}
          link={link}
          isBusy={isBusy}
          onSave={(from, to) =>
            void run(controls.setRange(team.id, from, to), 'Zapisano zakres dat.')
          }
        />
        <p className="team-note">
          Mecze widoczne przez ten link:{' '}
          <strong>
            {countVisible(teamMatches, link)} z {teamMatches.length}
          </strong>
          . Udostępniasz je na ekranie „Przegląd meczów”.
        </p>
        <label className="team-link-recordings">
          <input
            type="checkbox"
            checked={link.showsRecordings}
            disabled={isBusy}
            onChange={(e) => {
              const isShown = e.target.checked;
              void run(
                controls.setRecordings(team.id, isShown),
                isShown ? 'Oglądający widzą nagrania i akcje.' : 'Nagrania są ukryte.'
              );
            }}
          />
          <span>
            Pokazuj nagrania z YouTube
            <span className="team-hint">
              Razem z listą akcji i wyróżnieniami, w każdym udostępnionym meczu. Kto raz zobaczy
              film, zna jego adres także po wymianie linku.
            </span>
          </span>
        </label>
        <div className="team-buttons">
          <button
            className="secondary-button"
            disabled={isBusy}
            onClick={() => {
              setMessage(null);
              setQuestion('renew');
            }}
          >
            Wymień na nowy link
          </button>
          <button
            className="danger-button"
            disabled={isBusy}
            onClick={() => {
              setMessage(null);
              setQuestion('disable');
            }}
          >
            Wyłącz link
          </button>
        </div>
      </>
    );
  }

  return (
    <section className="team-panel team-link" aria-label="Link dla oglądających">
      <div className="team-heading">
        <h2>Link dla oglądających</h2>
        {link?.isActive && (
          <span className="team-badge">Aktywny od {formatDate(dayOf(link.createdAt))}</span>
        )}
      </div>
      {message && (
        <p
          className={message.failed ? 'team-problem' : 'team-note'}
          role={message.failed ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}
      {content()}
    </section>
  );
}

// Adres pobiera się osobno, bo kod widzi tylko admin.
function LinkField({
  team,
  readCode,
  onMessage,
}: {
  team: Team;
  readCode: SharingControls['readCode'];
  onMessage: (text: string, failed: boolean) => void;
}) {
  const [answer, setAnswer] = useState<{ code: string | null; problem: string | null } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const address = answer?.code ? linkAddress(answer.code) : '';

  useEffect(() => {
    let isLatest = true;
    void readCode(team.id)
      .catch(() => ({ kind: 'problem' as const, text: 'Nie udało się pobrać linku.' }))
      .then((result) => {
        if (isLatest) {
          setAnswer(
            result.kind === 'ok'
              ? { code: result.code, problem: null }
              : { code: null, problem: result.text }
          );
        }
      });
    return () => {
      isLatest = false;
    };
  }, [readCode, team.id]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      onMessage('Skopiowano link.', false);
    } catch {
      field.current?.select();
      onMessage('Przeglądarka nie pozwoliła skopiować. Link jest zaznaczony: naciśnij Ctrl+C.', true);
    }
  }

  return (
    <>
      <div className="team-link-address">
        <input
          ref={field}
          readOnly
          aria-label="Link do drużyny"
          value={address || (answer ? '' : 'Pobieranie…')}
          onFocus={(e) => e.target.select()}
        />
        <button className="primary-button" disabled={!address} onClick={() => void copy()}>
          Kopiuj link
        </button>
        {/* Ta sama wersja aplikacji, więc na własnym komputerze widać jeszcze nieopublikowane zmiany. */}
        {answer?.code && (
          <a
            className="secondary-button"
            href={linkAddress(answer.code, window.location.origin)}
            target="_blank"
            rel="noreferrer"
          >
            Zobacz jako oglądający
          </a>
        )}
      </div>
      {answer?.problem && (
        <p className="team-problem" role="alert">
          {answer.problem}
        </p>
      )}
    </>
  );
}

function RangeForm({
  link,
  isBusy,
  onSave,
}: {
  link: TeamLink;
  isBusy: boolean;
  onSave: (from: string | null, to: string | null) => void;
}) {
  const [from, setFrom] = useState(link.from ?? '');
  const [to, setTo] = useState(link.to ?? '');
  const isReversed = from !== '' && to !== '' && to < from;
  const isChanged = from !== (link.from ?? '') || to !== (link.to ?? '');

  function save(e: FormEvent) {
    e.preventDefault();
    onSave(from || null, to || null);
  }

  return (
    <form className="team-link-range" onSubmit={save}>
      <label className="team-field">
        Mecze od
        <input type="date" {...DATE_LIMITS} value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label className="team-field">
        Mecze do (włącznie)
        <input type="date" {...DATE_LIMITS} value={to} onChange={(e) => setTo(e.target.value)} />
      </label>
      <button
        type="submit"
        className="secondary-button"
        disabled={isBusy || isReversed || !isChanged}
      >
        Zapisz zakres
      </button>
      <p className="team-hint" role={isReversed ? 'alert' : undefined}>
        {isReversed
          ? 'Zakres kończy się przed początkiem. Popraw daty.'
          : 'Puste pola: wszystkie udostępnione mecze. Z zakresem mecze bez daty nie są widoczne.'}
      </p>
    </form>
  );
}

export default TeamLinkPanel;

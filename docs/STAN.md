# VBStat: stan projektu (29.12.2026)

Dokument porównuje kod z koncepcją (`docs/KONCEPCJA.md`). Numery w nawiasach to jej punkty.

Gałąź `main` zawiera sprawdzoną wersję aplikacji.
Stack: React 19, TypeScript 5, Vite 8, testy w Vitest (`npm test`).

## Struktura kodu (`src/`)
Nazwy plików mówią, co w nich jest, więc poniżej są tylko katalogi i miejsca, o których trzeba wiedzieć.

| Katalog | Co zawiera |
|---|---|
| `app/` | wybór danych i ekranu (`Workspace.tsx`), rejestrowanie (`useRegistration.tsx`), przejścia między meczami (`useMatchActions.ts`) i inne hooki |
| `domain/` | zasady siatkówki i liczenie, bez interfejsu |
| `components/` | ekrany i ich części; film i tabele statystyk są wspólne ze stroną dla oglądających |
| `viewer/` | strona dla oglądających (`ogladaj.html`), osobna od aplikacji |
| `storage/` | zapis w przeglądarce, format meczu i pliki |
| `database/`, `account/` | Supabase: drużyny, mecze, udostępnianie, kopia zapasowa i logowanie |
| `video/` | odtwarzacz i nagrania, niezależnie od źródła filmu |
| `data/` | katalog akcji, role, systemy gry i drużyna początkowa |
| `utils/`, `styles/` | teksty i pomocnicze funkcje; style (`App.css` wczytuje resztę) |

Ważne miejsca:
- `domain/replay.ts`: jedyne źródło rotacji, wyniku, akcji i ustawienia.
- `domain/setOperations.ts`: jedyne miejsce zmian seta i cofania.
- `domain/statFormulas.ts`: wzory, procenty i średnie statystyk.
- `domain/recordings.ts`: nagrania i `LEAD_SECONDS`, czyli o ile wcześniej startuje film po kliknięciu czasu.
- `storage/matchFormat.ts`: format meczu, jego sprawdzanie i aktualizacje; wspólny dla przeglądarki i pliku.
- `storage/stores.ts`: czego aplikacja potrzebuje od zapisu; ekrany nie wiedzą, gdzie są dane.
- `data/mockData.ts`: katalog akcji, wyników i rodzajów ataku z ich ID; `assignee` mówi, czy przypisać zawodnika, czy drużynę.
- `data/legacyPlayerIds.ts`: stałe ID zawodników dla meczów z wersji 1–3. Tej tabeli nie wolno zmieniać.
- `database/project.ts`: adres projektu Supabase, klucz publiczny i publiczny adres aplikacji.
- `public/_headers`, `wrangler.jsonc` (katalog główny): publikacja.

`supabase/migrations/` to budowa bazy (`BAZA.md`). Aplikacja używa jej do logowania, drużyn i meczów. Uprawnienia sprawdza `tests/database/access.test.ts`, zapis meczów `tests/database/matches.test.ts`, kopię zapasową `tests/database/backup.test.ts`, odczyt przez link `tests/database/links.test.ts`, pracę na dwóch komputerach `tests/database/matchSync.test.ts`, a zapis zmian z ekranu drużyn `tests/database/teamSync.test.ts`. Wszystkie działają na tymczasowej bazie w pamięci (biblioteka PGlite, tylko do testów).

Testy są w katalogu `tests/`: rotacje i ustawienie, punkty i operacje, zapis, plik meczu, nagrania, odtwarzacz, aktualizacja starszego zapisu, drużyny, menu, logowanie, praca z bazą, udostępnianie, strona dla oglądających i cała aplikacja. `tests/fixtures/match-v3.json` to wzorcowy mecz zapisany wersją 3, a `match-v4.json` wersją 4. `match-v15.json` i `teams-v1.json` pilnują zgodności obecnego formatu, a `match-v8.json`–`match-v14.json` aktualizacji ze starszych wersji. `substitutions.test.ts` porównuje losowe sety ze zmianami z takimi samymi setami bez zmian. `tests/memoryStores.ts` to zapis w pamięci, na którym aplikacja działa bez przeglądarki. W testach bibliotekę YouTube zastępuje `tests/fakeYouTube.ts`.

## Jak działa silnik seta
1. Użytkownik wykonuje operację, np. usuwa zdarzenie. `setOperations.ts` zmienia historię i zapamiętuje, jak to cofnąć.
2. `replay.ts` przechodzi całą historię od konfiguracji początkowej i liczy od nowa akcje, rotacje, punkty i skład na boisku.
3. Interfejs pokazuje wynik tego przeliczenia. Sam nie liczy punktów ani rotacji.

Korekta rotacji jest punktem kontrolnym: od niej liczenie zaczyna się od zapisanej rotacji i zagrywającego. Dlatego zmiany przed nią nie wpływają na rotacje za nią. Punkty i korekty wyniku sumują się przez cały set.

## Obecny etap
Aplikacja jest opublikowana: https://vbstat.vbstat-app.workers.dev (etap 11). Na laptopie admin i statystycy rejestrują mecze z nagrań, prowadzą drużyny i oglądają podstawowe statystyki, a dane są w bazie Supabase. Oglądający, także na telefonie, widzą udostępnione mecze przez link do drużyny, bez konta. W bazie są prawdziwe drużyny, z pierwszym prawdziwym meczem (TSunami z Krewetami), oraz osobna drużyna testowa do prób. Linków prawdziwych drużyn jeszcze nie rozesłano. Etap 12, statystyki zaawansowane, jest gotowy, także na stronie dla oglądających (11.1; projekt wyglądu: https://claude.ai/artifact/A8xbS2A5A39WtvqboGKvbv).

## Zaimplementowane
Zasady działania są w `KONCEPCJA.md` (w nawiasach punkty) i `BAZA.md`.

- Rejestrowanie: zawodnik, akcja, wynik i rodzaj ataku, podpowiedzi, kolejność koszulek, edycja, cofanie (3, 6, 7).
- Akcje: grupowanie, wynik na belce, usuwanie i wstawianie pominiętych, ostrzeżenia o punktach i zagrywce (3.3, 8, 9.3).
- Sety i mecz: konfiguracja, rotacje, libero, dwa systemy gry, zmiany zawodników, role, zakończenie seta i meczu (9).
- Drużyny, zawodnicy, nowy mecz i menu główne (4). Meczowi można przypisać rozgrywki.
- Rozgrywki drużyny: lista, bilans i podsumowanie, przejście do statystyk zaawansowanych (10.8), także u oglądających z linku.
- Nagrania YouTube, timestampy, sterowanie filmem i plik meczu (11.4).
- Logowanie, praca z bazą, przegląd meczów i kopia zapasowa (10.4–10.6). Menu przypomina adminowi o kopii po 7 dniach.
- Link do drużyny i strona dla oglądających (10.7).
- Statystyki podstawowe i zaawansowane, film z akcjami, przebieg seta (11.1, 11.4).
- Publikacja na Cloudflare Workers (`BAZA.md`, punkt 1).
- Ekran awaryjny zamiast białej strony, w aplikacji i u oglądających (`components/ErrorBoundary.tsx`, `AWARIE.md`, punkt 4).
- Informacja o nowej wersji z przyciskiem „Odśwież”: w menu aplikacji i na stronie dla oglądających. Menu pokazuje też, z kiedy jest wersja. Numerem jest czas budowania, zapisany także w `version.json` (`vite.config.js`, `app/useNewVersion.ts`).

Szczegóły, których nie ma w koncepcji:
- Wersja formatu zapisu to 15, wersja reguł 3. Starsze zapisy przenoszą się same, a kopia sprzed zmiany zostaje w przeglądarce (np. klucz `vbstat:current-match:v6`). Zdarzenia z wersji 1 trafiają do seta 1, a aplikacja prosi o jego konfigurację.
- Uszkodzony zapis trafia do kopii, a zapis z nowszej wersji aplikacji nie jest nadpisywany; oba przypadki pokazują komunikat.
- Kopia meczu zastąpionego bez logowania ma klucz `vbstat:previous-match`. Uszkodzony plik lub brak miejsca na kopię niczego nie zmienia.
- W pierwszym meczu bez logowania zaznaczonych jest 8 zawodników.
- Odtwarzacz: odtwórz i pauza, 5 i 1 sekunda w obie strony, „Cofnij 5 s i zatrzymaj”, pasek postępu, prędkości 0,25×, 0,5×, 0,75×, 1× i 2×. Panel ma jeden niski wiersz.
- Historia przewija się osobno, najnowsze wpisy są na górze, a sekcja nagrań seta jest zwijana.

## Częściowo gotowe
- Układ ekranu (5): film i cała rejestracja mieszczą się na ekranie Full HD (okno ok. 930 px, 8 zawodników). Na niższym ekranie lub przy większym składzie panel rejestracji przewija się osobno. Historia jest pod filmem.
- Grupowanie (8): zależy od kolejności wpisywania, nie od czasu w nagraniu. Zwykła rejestracja dopisuje na końcu historii, a wcześniejsze miejsce wybiera się osobno (8.1).

## Niezaimplementowane
### Rejestrowanie
- Lokalne pliki MP4 (11.4), odłożone na później.

### Dane (1, 10)
- Rozesłanie linków do prawdziwych drużyn: odłożone przez autora, aż będzie czym się podzielić. Próba na drużynie testowej się udała.
- Przypisywanie statystyków do drużyn w aplikacji: na razie w panelu Supabase.

### Późniejsze etapy (11)
- Eksport do Google Sheets.

### Świadomie odłożone
- Pełny system zmian libero, np. drugi libero albo ręczne wejścia.
- Stałe pozycje przy zawodniku. Rola należy do seta (9.10).

## Ograniczenia
Są w `OGRANICZENIA.md`, osobno dla silnika seta, odtwarzacza, bazy, strony oglądających, publikacji, pracy bez logowania, drużyn, pliku meczu i statystyk.

## Znane problemy
- Rejestrowanie i edycja meczu na telefonie nie są planowane, więc przyciski akcji wymagają tam przewijania. Osobny widok na telefon ma tylko strona dla oglądających, a pozostałe ekrany mieszczą się w szerokości telefonu.

## Do ustalenia przez autora
1. Przenoszenie akcji przeciąganiem: osobny pomysł, do osobnej decyzji (8.1).

## Zasady pracy
- Koncepcja: autor + ChatGPT. Kod: Claude. Decyzje: autor.
- Zmiana ustaleń z koncepcji wymaga najpierw przedstawienia problemu i możliwych rozwiązań autorowi (12).
- Claude nie wysyła zmian na GitHuba bez zgody autora.
- Każda zmiana powstaje na osobnej gałęzi z `main` i wraca do `main` pull requestem, po testach i zgodzie autora, przez „Create a merge commit”. Scalenie od razu publikuje nową wersję, a inne gałęzie nie mają publicznych podglądów. Osobną gałąź deweloperską dodamy, gdy pojawi się taka potrzeba (decyzja autora, 25.12.2026).

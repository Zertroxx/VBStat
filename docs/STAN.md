# VBStat: stan projektu (27.12.2026)

Dokument porównuje kod z koncepcją (`docs/KONCEPCJA.md`). Numery w nawiasach to jej punkty.

Gałąź `main` zawiera sprawdzoną wersję aplikacji.
Stack: React 19, TypeScript 5, Vite 8, testy w Vitest (`npm test`).

## Struktura kodu (`src/`)
- `app/App.tsx`: czyje dane widać, zalogowanej osoby czy tej przeglądarki.
- `app/Workspace.tsx`: stan meczu i formularza, zapis, ekran meczu i wybór ekranu. Zmienia dane tylko przez `domain/setOperations.ts`.
- `app/useScreen.ts`: który ekran jest otwarty, adres i „Wstecz” w przeglądarce.
- `app/useStoredMatch.ts`: bieżący mecz z zapisem i zmianami z innych kart.
- `app/useTeamData.ts`: drużyny i zawodnicy z zapisem i zmianami z innych kart.
- `app/usePointAlerts.ts`: które ostrzeżenia pokazać w pasku pod filmem.
- `domain/rotation.ts`: kolejność rotacji i zmiana po zagrywce.
- `domain/lineup.ts`: ustawienie w danej rotacji, libero, zmiana zawodnika w szóstce, sprawdzanie konfiguracji.
- `domain/scoring.ts`: wersja reguł, tabela punktów i porównanie wyników.
- `domain/replay.ts`: odtwarza set z historii; jedyne źródło rotacji, wyniku, akcji i ustawienia.
- `domain/pointWarnings.ts`: ostrzeżenia o podwójnym punkcie, wyliczane z odtworzonego seta.
- `domain/serveHints.ts`: podpowiedzi o kolejności zagrywki, wyliczane z odtworzonego seta.
- `domain/insertion.ts`: miejsca w akcji i skutki dodania zdarzenia lub akcji.
- `domain/timeline.ts`: podstawowe działania na liście wpisów.
- `domain/attackType.ts`: automatyczny rodzaj ataku.
- `domain/teams.ts`: zawodnicy drużyny w dniu meczu i skład meczowy.
- `domain/matchRoster.ts`: skład a przynależność w dniu meczu, blokady i ostrzeżenia.
- `domain/teamEdits.ts`: zmiany drużyn, zawodników i okresów, powtórzone numery.
- `domain/setOperations.ts`: wszystkie operacje na secie i cofanie.
- `domain/matchStats.ts`: liczby do statystyk z wybranych setów.
- `domain/advancedStats.ts`: liczby do statystyk zaawansowanych z wybranych meczów.
- `domain/settingSpread.ts`: rozkład wystaw, czyli które wystawy należą do danej liczby.
- `domain/statFormulas.ts`: wzory, procenty i średnie statystyk zaawansowanych.
- `utils/statSections.ts`: sekcje statystyk zaawansowanych, ich wskaźniki i legendy.
- `app/useStatMatches.ts`: pobieranie pełnych meczów do statystyk zaawansowanych.
- `domain/roles.ts`: role w secie, wyliczone i wybrane ręcznie.
- `domain/substitutions.ts`: kto może zejść i wejść, podpowiadana rola i pytanie o zmianę.
- `domain/suggestions.ts`: podpowiadana następna akcja, zawodnik i kolejność koszulek.
- `domain/recordings.ts`: nagrania seta, zbiorcza lista meczu i moment w nagraniu.
- `components/MainMenu.tsx`: menu główne.
- `components/StatsScreen.tsx`: ekran statystyk bieżącego meczu.
- `components/MatchStatsView.tsx`: tabele statystyk, wspólne dla aplikacji i strony dla oglądających.
- `components/FilmView.tsx`, `SetChart.tsx`, `MatchProgress.tsx`: film i akcje oraz przebieg seta, wspólne dla aplikacji i strony dla oglądających; liczenie w `domain/setProgress.ts`, a filtry w `domain/filmFilter.ts`.
- `viewer/`: strona dla oglądających (`ogladaj.html`), osobna od aplikacji: `Viewer.tsx` (widok), `sharedReader.ts` (odczyt przez link), `useViewerPage.ts` (kod z adresu i otwarty mecz), `viewer.css`.
- `components/TeamsScreen.tsx`: ekran drużyn: lista drużyn i zawodników.
- `components/PlayerForm.tsx`: edycja zawodnika i jego okresów.
- `components/AddPlayers.tsx`: dodawanie zawodników do drużyny.
- `components/RemovalBox.tsx`: potwierdzenie trwałego usunięcia.
- `components/SetBar.tsx`: wybór seta, konfiguracja, zakończenie i ponowne otwarcie.
- `components/GameSystemPicker.tsx`: wybór systemu gry w meczu i w secie.
- `components/SetSetup.tsx`: formularz konfiguracji seta.
- `components/FinishSetForm.tsx`: wynik rzeczywisty.
- `components/FinishMatchForm.tsx`: pytanie przed zakończeniem meczu.
- `components/SetRoles.tsx`: wybór ról przy zakończeniu seta i w zakończonym secie.
- `components/PlayerOrder.tsx`: układanie koszulek.
- `components/SetStatus.tsx`: wynik, rotacja, skład na boisku, cofanie.
- `components/CorrectionRow.tsx`: wiersz historii z korektą ręczną.
- `components/SubstitutionForm.tsx`, `SubstitutionPrompt.tsx`, `SubstitutionRow.tsx`: formularz zmiany zawodnika, pytanie po zdarzeniu osoby spoza boiska i wiersz w historii.
- `components/TopBar.tsx`: nagłówek z danymi meczu.
- `components/MatchDetails.tsx`: dane meczu, pliki i kopia poprzedniego meczu.
- `components/NewMatch.tsx`: formularz nowego meczu.
- `components/ReplaceMatch.tsx`: pytanie przed zastąpieniem meczu.
- `components/RosterSetup.tsx`: skład meczowy.
- `components/VideoPanel.tsx`: film aktywnego nagrania, sterowanie i komunikaty o błędach.
- `components/VideoControls.tsx`: niski panel pod filmem (przyciski i prędkość).
- `components/VideoProgress.tsx`: pasek postępu.
- `components/PointWarningBar.tsx`: pasek ostrzeżenia pod sterowaniem filmu.
- `components/YouTubePlayer.tsx`: osadzony film YouTube.
- `components/VideoPlaceholder.tsx`: puste miejsce, gdy set nie ma nagrania.
- `components/RecordingList.tsx`: nagrania seta i zbiorcza lista meczu.
- `components/TeamLinkPanel.tsx`: link dla oglądających na ekranie drużyn.
- `app/useSharing.ts`, `database/remoteSharing.ts`: linki, udostępnione mecze i ukryci zawodnicy w bazie.
- `domain/sharing.ts`: podpowiedź, które mecze widać przez link. O dostępie decyduje baza.
- `components/EventHistory.tsx`: historia i zwijanie akcji.
- `components/EventRow.tsx`: jeden wiersz historii z przyciskami.
- `components/EventTime.tsx`: czas zdarzenia, który po kliknięciu pokazuje moment w nagraniu.
- `components/InsertionPlace.tsx`: pasek i zapowiedź skutków przy dodawaniu we wcześniejsze miejsce.
- `components/ActionPanel.tsx`: panel rejestracji i edycji zdarzenia.
- `components/EventTimeEditor.tsx`: zmiana czasu w formularzu edycji.
- `components/PlayerGrid.tsx`: karty zawodników i "Drużyna".
- `components/Jersey.tsx`: rysunek koszulki z numerem.
- `account/accounts.ts`: opis tego, czego aplikacja potrzebuje od logowania.
- `account/supabaseAccounts.ts`: logowanie przez Supabase, zapamiętane konto i jego rola.
- `database/project.ts`: adres projektu Supabase, klucz publiczny i publiczny adres aplikacji.
- `database/client.ts`: jedno połączenie z bazą dla całej aplikacji.
- `database/remoteTeams.ts`: drużyny w bazie, zapis różnic i kopia do oglądania bez internetu.
- `database/matchSync.ts`: zapis meczów zalogowanej osoby: kolejka wysyłania, zajęcie meczu i pytania o wersje.
- `database/matchCopies.ts`: mecze zalogowanej osoby w tej przeglądarce i ich numer zmiany.
- `database/remoteMatches.ts`: pytania o mecze wysyłane do bazy.
- `database/remoteBackup.ts`: pobranie i odtworzenie kopii całej bazy.
- `storage/backupFile.ts`: plik kopii, jego sprawdzenie i data ostatniej kopii.
- `utils/backupText.ts`: opis tego, co kopia doda i czym różni się od bazy.
- `components/BackupScreen.tsx`: ekran kopii zapasowej.
- `components/MatchQuestion.tsx`: przejęcie edycji, dwie wersje i mecz usunięty z bazy.
- `components/MatchesScreen.tsx`: lista meczów, ich otwieranie i usuwanie.
- `components/DraftWarning.tsx`: pytanie o niezapisany szkic akcji przed przejściem do innego meczu.
- `components/ReopenMatch.tsx`: pytanie przed edycją zakończonego meczu z listy.
- `app/useMatchList.ts`: pobieranie listy meczów i stan połączenia.
- `utils/matchListText.ts`: kolejność i napisy na liście meczów.
- `components/SyncBadge.tsx`: stan zapisu w górnym pasku.
- `app/useRemoteTeams.ts`: drużyny zalogowanej osoby i stan połączenia.
- `domain/teamSync.ts`: co zmienić w bazie, żeby zgadzała się z ekranem drużyn.
- `components/FirstTeam.tsx`: ekran drużyn przy pustej albo niedostępnej bazie.
- `components/LoginScreen.tsx`: ekran logowania.
- `components/AccountBar.tsx`: konto, rola i przycisk logowania w menu.
- `storage/stores.ts`: opis tego, czego aplikacja potrzebuje od zapisu. Ekrany nie wiedzą, gdzie są dane.
- `storage/browserStores.ts`: zapis w przeglądarce, używany przez aplikację.
- `storage/matchFormat.ts`: format meczu, jego sprawdzanie i aktualizacje; wspólny dla przeglądarki i pliku.
- `storage/matchStorage.ts`: mecz i kopia poprzedniego w przeglądarce.
- `storage/teamStorage.ts`: zapis drużyn, zawodników i przynależności w przeglądarce.
- `storage/playerOrder.ts`: własna kolejność koszulek w tej przeglądarce.
- `storage/matchFile.ts`: mecz w pliku, czyli eksport i sprawdzanie wczytywanego pliku.
- `video/useVideo.ts`: aktywne nagranie, czas dla nowego zdarzenia i skok do momentu.
- `video/useVideoShortcuts.ts`: skróty klawiszowe filmu.
- `video/videoController.ts`: wspólny sposób sterowania filmem, niezależny od źródła nagrania.
- `video/youtubeController.ts`, `video/youtubeApi.ts`, `video/youtubeLink.ts`: obsługa YouTube.
- `utils/playerNames.ts`: nazwy zawodników bieżącego meczu.
- `utils/dates.ts`: sprawdzanie daty, dzisiejszy i następny dzień.
- `utils/teamText.ts`: teksty ekranu drużyn, sprawdzanie numerów i okresów.
- `utils/insertionText.ts`: opis skutków wstawienia.
- `utils/ids.ts`: tworzenie i sprawdzanie stałych ID.
- `utils/assignment.ts`: ustala, czy zdarzenie przypisujemy zawodnikowi, czy drużynie.
- `utils/keyboard.ts`: sprawdza, czy użytkownik pisze w polu tekstowym.
- `utils/useEnterKey.ts`: Enter jako zatwierdzenie w panelu rejestracji.
- `utils/accountText.ts`: komunikaty o koncie, drużynach z bazy i meczach czekających na wysłanie.
- `utils/matchText.ts`: opis wersji meczu do porównania.
- `utils/eventDisplay.ts`: zamiana ID na nazwy i sekund na zapis czasu.
- `types.ts`: model danych meczu, seta i historii.
- `components/AdvancedStatsScreen.tsx`, `AdvancedStatsView.tsx`, `StatMatchPicker.tsx`, `SummaryCards.tsx`: ekran statystyk zaawansowanych, wybór meczów i karty podsumowania.
- `components/AttackMap.tsx`, `ZoneComparison.tsx`, `ReceptionMap.tsx`, `ReceptionComparison.tsx`, `SettingSpread.tsx`: boiska stref ataku i przyjęcia oraz rozkład wystaw.
- `components/ChosenStats.tsx`, `app/useStatFilm.ts`: zaznaczone liczby i przejście od nich do filmu.
- `components/ZonePicker.tsx`, `OppositeSidePicker.tsx`: ręczny wybór strefy i strony atakującego.
- `utils/statView.ts`, `zoneNames.ts`, `attackZones.ts`, `receptionZones.ts`: wybór widoku statystyk i opisy stref.
- `storage/browserTeams.ts`: drużyny w przeglądarce.
- `viewer/TeamStats.tsx`, `viewer/problems.ts`: statystyki zaawansowane u oglądających i komunikaty o problemach.
- `data/startingTeam.ts`: drużyna początkowa; z niej pochodzą też nazwiska w meczach z wersji 1–4.
- `data/roles.ts`: role zawodników i ich ID.
- `data/gameSystems.ts`: systemy gry i ich ID.
- `domain/attackZone.ts`: strefa ataku z roli i miejsca na boisku.
- `domain/receptionZone.ts`: strefa przyjęcia z ról i zasad ustawienia.
- `domain/receptions.ts`: przyjęcia w strefie i rotacji, wspólne dla statystyk i filmu.
- `data/mockData.ts`: katalog akcji, wyników i rodzajów ataku z ich ID.
- `data/legacyPlayerIds.ts`: stałe ID zawodników dla meczów z wersji 1–3. Tej tabeli nie wolno zmieniać.
- `styles/index.css`: podstawy całej strony (czcionka, tło, marginesy).
- `ogladaj.html`, `wrangler.jsonc`, `public/_headers` (katalog główny): strona dla oglądających i publikacja.
- `styles/App.css`: wczytuje style części ekranu z tego samego katalogu: `layout.css` (układ strony), `controls.css` (wspólne przyciski i opisy), `setup.css` (skład i sety), `status.css` (stan seta), `registration.css` (rejestracja akcji), `video.css` (odtwarzacz i nagrania), `history.css` (historia), `menu.css` (menu główne), `account.css` (logowanie, konto, stan zapisu i pytania o mecz), `teams.css` (ekrany drużyn i danych meczu), `stats.css` (statystyki).

`supabase/migrations/` to budowa bazy (`BAZA.md`). Aplikacja używa jej do logowania, drużyn i meczów. Uprawnienia sprawdza `tests/database/access.test.ts`, zapis meczów `tests/database/matches.test.ts`, kopię zapasową `tests/database/backup.test.ts`, odczyt przez link `tests/database/links.test.ts`, pracę na dwóch komputerach `tests/database/matchSync.test.ts`, a zapis zmian z ekranu drużyn `tests/database/teamSync.test.ts`. Wszystkie działają na tymczasowej bazie w pamięci (biblioteka PGlite, tylko do testów).

Testy są w katalogu `tests/`: rotacje i ustawienie, punkty i operacje, zapis, plik meczu, nagrania, odtwarzacz, aktualizacja starszego zapisu, drużyny, menu, logowanie, praca z bazą, udostępnianie, strona dla oglądających i cała aplikacja. `tests/fixtures/match-v3.json` to wzorcowy mecz zapisany wersją 3, a `match-v4.json` wersją 4. `match-v14.json` i `teams-v1.json` pilnują zgodności obecnego formatu, a `match-v8.json`–`match-v13.json` aktualizacji ze starszych wersji. `substitutions.test.ts` porównuje losowe sety ze zmianami z takimi samymi setami bez zmian. `tests/memoryStores.ts` to zapis w pamięci, na którym aplikacja działa bez przeglądarki. W testach bibliotekę YouTube zastępuje `tests/fakeYouTube.ts`.

## Jak działa silnik seta
1. Użytkownik wykonuje operację, np. usuwa zdarzenie. `setOperations.ts` zmienia historię i zapamiętuje, jak to cofnąć.
2. `replay.ts` przechodzi całą historię od konfiguracji początkowej i liczy od nowa akcje, rotacje, punkty i skład na boisku.
3. Interfejs pokazuje wynik tego przeliczenia. Sam nie liczy punktów ani rotacji.

Korekta rotacji jest punktem kontrolnym: od niej liczenie zaczyna się od zapisanej rotacji i zagrywającego. Dlatego zmiany przed nią nie wpływają na rotacje za nią. Punkty i korekty wyniku sumują się przez cały set.

## Obecny etap
Aplikacja jest opublikowana: https://vbstat.vbstat-app.workers.dev (etap 11). Na laptopie admin i statystycy rejestrują mecze z nagrań, prowadzą drużyny i oglądają podstawowe statystyki, a dane są w bazie Supabase. Oglądający, także na telefonie, widzą udostępnione mecze przez link do drużyny, bez konta. W bazie są prawdziwe drużyny, z pierwszym prawdziwym meczem (TSunami z Krewetami), oraz osobna drużyna testowa do prób. Linków prawdziwych drużyn jeszcze nie rozesłano. Etap 12, statystyki zaawansowane, jest gotowy, także na stronie dla oglądających (11.1; projekt wyglądu: https://claude.ai/artifact/A8xbS2A5A39WtvqboGKvbv).

## Zaimplementowane
- Publiczny adres (Cloudflare Workers): scalenie do `main` samo publikuje nową wersję. Bez logowania widać tylko ekran logowania, a wyszukiwarki dostają informację, żeby strony nie pokazywać (`BAZA.md`, punkt 1).
- Link do drużyny: tworzenie, kopiowanie, wymiana, wyłączanie, zakres dat i liczba widocznych meczów. Udostępnianie meczów na liście z powodem, gdy meczu nie widać, oraz ukrywanie zawodnika (10.7).
- Strona dla oglądających, na telefon i laptop: mecze drużyny i pełne statystyki, a po włączeniu nagrań film z klikaną listą akcji i filtrami: set, zawodnik, rodzaj akcji, wynik, wyróżnione (10.7).
- Przebieg seta (11.4): zwijany wykres przewagi przy filmie, a bez filmu przy statystykach podstawowych. Film i akcje są też w aplikacji, na ekranie „Statystyki podstawowe”.
- Od statystyki do filmu (11.4): liczbę w statystykach zaawansowanych można zaznaczyć, a przycisk „Zobacz akcje” otwiera film z tymi akcjami, także z kilku meczów.
- Logowanie admina i statystyków e-mailem i hasłem; w menu konto, rola, źródło danych i wylogowanie. Zapamiętane konto działa bez internetu, a wygaśnięcie logowania nie przerywa rejestrowania (10.4).
- Baza Supabase z regułami dostępu: admin widzi wszystko, statystyk tylko swoje drużyny. Uprawnień pilnuje baza, a nie sam ekran (`BAZA.md`, punkty 1 i 2).
- Drużyny i zawodnicy z bazy po zalogowaniu: do bazy trafiają same różnice, odmowa zostawia otwarty formularz z powodem, a bez internetu widać ostatnio pobraną kopię (10.4).
- Zapis meczu w bazie po zalogowaniu: najpierw w przeglądarce, a ok. 3 sekundy po ostatniej zmianie w bazie. Stan zapisu jest w górnym pasku. Zmiany bez internetu, także w kilku meczach, czekają na wysłanie (10.4).
- Jeden komputer edytuje mecz: pytanie o przejęcie edycji, porównanie dwóch wersji z pobraniem odrzuconej do pliku i pytanie o mecz usunięty z bazy (10.4).
- Przegląd meczów po zalogowaniu: wyniki setów, wybór drużyny, otwieranie, statystyki, nowy mecz bez zastępowania poprzedniego i usuwanie przez admina (10.5).
- Kopia zapasowa całej bazy dla admina: pobranie do pliku, podgląd pliku i dodanie z niego brakujących danych (10.6).
- Wylogowanie wysyła ostatnie zmiany i uprzedza, gdy coś zostało niewysłane (10.4).
- Menu główne z modułami; „Wstecz” w przeglądarce, odświeżanie bez utraty miejsca, film zatrzymany po wyjściu z meczu (4.3).
- Statystyki bieżącego meczu lub jednego seta: podsumowanie, tabela każdego elementu, punkty w rotacjach i pochodzenie wyniku. Same liczby, bez procentów (11.1).
- Statystyki zaawansowane: zawodnik, porównanie i drużyna w sekcjach według rodzaju akcji, z legendą wzorów; wiele meczów, suma i średnie, atak po przyjęciu, strefy ataku na boisku z porównaniem zawodników w klikniętej strefie, karty elementów w podsumowaniu, rozkład wystaw (do kogo, w jakiej sytuacji i rotacji), side-out w rotacjach (11.1).
- Strefa ataku: automatyczna z roli i ustawienia, z ręczną zmianą przy zapisie i wyborem strony atakującego przy przyjęciu w P1 (11.1).
- Statystyki zaawansowane jednego seta i tabela „Set po secie”, gdy wybrany jest jeden mecz (11.1).
- Strefa przyjęcia: automatyczna z ról i zasad ustawienia, z ręczną zmianą przy zapisie; boisko z jakością przyjęć i tabelą zawodników w klikniętej strefie (11.1).
- Nowy mecz z drużyną, datą i składem z dnia meczu oraz ekran „Dane meczu” z pytaniem przed zastąpieniem meczu (4.4).
- Ekran drużyn i zawodników: kilka drużyn, numery i okresy osobno w każdej, archiwizacja, usuwanie pomyłek, ostrzeżenie o powtórzonym numerze i pytanie o tę samą osobę (4.2).
- Skład meczowy: wybór aktywnych zawodników drużyny; w pierwszym meczu bez logowania zaznaczonych jest 8 (4).
- Zapis drużyn, zawodników i przynależności osobno od meczu, a w meczu: drużyna, data, przeciwnik oraz skład z nazwami i numerami z chwili meczu (4.2, 10.1). Plik meczu pokazuje właściwe nazwiska na każdym komputerze.
- Karty zawodników w formie koszulek z numerem i nazwą; wybrana karta jest wyróżniona (4.1).
- Model zdarzenia: ID zawodnika (lub `team`), akcji, wyniku i rodzaju ataku; moment w nagraniu lub jego brak (10).
- Przypisanie do zawodnika lub drużyny ustawiane dla rodzaju akcji i pojedynczego wyniku (pole `assignee` w `mockData.ts`). Obecnie "Drużynę" można wybrać tylko dla akcji "Inne" (3.1).
- "Błąd rotacji" w akcji "Inne": zawsze przypisany drużynie, "Drużyna" wybiera się sama (3.1).
- Zapis w przeglądarce (localStorage): skład meczowy, sety i cofanie zostają po odświeżeniu, a otwarte karty przeglądarki się synchronizują (10).
- Stałe ID meczu, setów, wpisów i zawodników oraz wersja reguł w meczu (10.1, 10.3).
- Wersja formatu zapisu (obecnie 14), wersja reguł 3. Starsze zapisy są przenoszone automatycznie, a kopia sprzed zmiany zostaje w przeglądarce (np. klucz `vbstat:current-match:v6`). Zdarzenia z wersji 1 trafiają do seta 1, a aplikacja prosi o jego konfigurację. Uszkodzony zapis trafia do kopii, a zapis z nowszej wersji aplikacji nie jest nadpisywany; oba przypadki pokazują komunikat (10).
- Rejestracja zdarzenia: zawodnik lub "Drużyna", rodzaj, wynik. Katalog ma 7 rodzajów, a definicje wyników są w koncepcji. Wyniki Obrony: po ataku, asekuracja, freeball i błąd (3, 3.2.2).
- Rodzaj ataku: "Atak po wystawie" lub "Atak sytuacyjny". Ustala go poprzednia wystawa, a użytkownik może wybrać go ręcznie i wrócić do automatycznego (3.2, 3.2.1).
- Rozegranie: także "Błąd" (punkt przeciwnika) i "Wystawa sytuacyjna" (3.1.1).
- Reset formularza po zapisaniu zdarzenia (6).
- Anulowanie edycji przyciskiem "Anuluj", bez zmiany zapisanego zdarzenia (7).
- Historia: edycja, usuwanie z potwierdzeniem, oznaczanie jako ulubione (7).
- Wynik po akcji na jej belce i usuwanie całej akcji z potwierdzeniem i cofaniem (8).
- Dodawanie zdarzenia do wcześniejszej akcji i wstawianie całej pominiętej akcji, z zapowiedzią skutków i jednym krokiem cofania (8.1).
- Grupowanie w akcje: nową zaczyna "Zagrywka", "Przyjęcie" albo uproszczone zdarzenie po zdobytym punkcie; grupy można zwijać (8).
- Sety: dodawanie, przełączanie, zakończenie z wynikiem rzeczywistym, ponowne otwarcie i usuwanie ostatniego pustego seta (9.8).
- „Zakończ mecz”: zamyka mecz, a do edycji wraca się przez „Przegląd meczów”. Kafelek w menu ma osobne przyciski „Wróć do meczu” i „Nowy mecz” (4.3, 9.8).
- Przepisanie systemu, rotacji i ustawienia z poprzedniego seta w konfiguracji nowego (9.1).
- System gry „5-1 Pełny” lub „5-1 Uproszczony”: wybierany w meczu, z możliwością zmiany w secie (9.9).
- Zmiany zawodników w secie: przycisk nad boiskiem, pytanie po zdarzeniu osoby spoza boiska, dodawanie między akcjami i usuwanie w historii (9.11).
- Szybsze rejestrowanie: podpowiadana następna akcja, domyślne wyniki, podpowiadany zagrywający i rozgrywający, Enter, stała lub własna kolejność koszulek.
- Role w secie: wyliczone z ustawienia, z poprawkami przy zakończeniu seta lub później (9.10). W statystykach rola pod nazwiskiem i tabela według ról (11.1).
- Konfiguracja seta: rotacja początkowa, zagrywka lub przyjęcie, opcjonalnie ustawienie w strefach i libero (9.1, 9.6, 9.7).
- Automatyczne rotacje, ręczna korekta "−" i "+", przeliczanie po każdej zmianie (9.3–9.5).
- Punkty z tabeli, "Punkt przeciwnika" i "Błąd przeciwnika", korekty wyniku i porównanie z wynikiem rzeczywistym (3.3, 3.4, 9.8).
- Panel boczny: aktualny wynik, aktualne ustawienie z rotacją, rejestracja akcji od koszulek (5).
- Podpowiedź w konfiguracji seta, kto według rotacji i ustawienia jest rozgrywającym (9.6).
- Ostrzeżenie w historii, gdy według ustawienia zawodnika nie było na boisku albo zagrywa ktoś spoza P1 (9.3, 9.7).
- Ostrzeżenia o podwójnym punkcie: pasek pod filmem, oznaczenie na belce akcji i podsumowanie przy zakończeniu seta. Drugi punkt w tej samej akcji zatrzymuje film (3.3).
- Podpowiedzi „Sprawdź zagrywkę” na belce akcji, gdy zagrywa niewłaściwa drużyna lub zawodnik (9.3).
- Cofanie przyciskiem i `Ctrl+Z`, osobno w każdym secie, do 100 operacji (6).
- Nagrania YouTube w secie (11.4): dodawanie linku, nazwa, usuwanie, przełączanie i zbiorcza lista meczu.
- Odtwarzacz YouTube (11.4): odtwórz/pauza, 5 sekund i 1 sekunda w tył i w przód, „Cofnij 5 s i zatrzymaj”, pasek postępu, prędkości 0,25×, 0,5×, 0,75×, 1× i 2×. Panel ma jeden niski wiersz.
- Skróty filmu: spacja, strzałka w lewo i w prawo (5 s), przecinek i kropka (1 s) (6).
- Zmiana lub usunięcie czasu w formularzu edycji zdarzenia, zapisywane razem z edycją i cofane jednym krokiem (11.4).
- Użycie nagrania z najbliższego wcześniejszego seta bez wklejania linku. Nowy set dostaje własne nagranie (11.4).
- Timestampy (11.4): czas zapisuje się sam przy rejestracji, a kliknięcie go w historii przenosi 5 sekund przed ten moment i zatrzymuje film. Działa też w zakończonym secie.
- Historia przewija się osobno, żeby film był blisko, a najnowsze wpisy są na górze (5).
- Sekcja nagrań seta jest zwijana.
- Eksport meczu do pliku i import na innym komputerze (11.4). Import sprawdza plik, pyta o zgodę i zachowuje kopię zastąpionego meczu (jedną, klucz `vbstat:previous-match`). Uszkodzony plik lub brak miejsca na kopię niczego nie zmienia.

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

## Ograniczenia silnika seta
- Zagrywka pominięta w historii nie zmieni rotacji; trzeba użyć korekty ręcznej (9.4).
- Drużyna zagrywająca wynika z zagrywki lub przyjęcia. Gdy akcja zaczyna się inaczej, przyjmujemy, że zagrywa zdobywca ostatniego punktu ze zdarzeń; korekty wyniku na to nie wpływają.
- Szkic wstawianej akcji nie jest zapisywany w przeglądarce: znika po odświeżeniu strony i po zmianie meczu w innej karcie.
- Nie ma ponawiania cofniętej operacji.
- Odpowiedź „Nie” na pytanie o zmianę zawodnika nie jest zapisywana, więc po odświeżeniu strony pytanie wraca (9.11).
- Kontrola 5 sekund to podejrzenie, a nie pewność: może ostrzec np. przy wpisywaniu dwóch akcji na zatrzymanym filmie, a bez timestampów nie działa.

## Ograniczenia odtwarzacza
- Zdarzenie dostaje czas dopiero po włączeniu filmu. Wcześniej zapisuje się bez timestampu, a panel o tym informuje.
- Po kliknięciu w film klawiatura należy do YouTube. Skróty VBStat działają znów, gdy mysz opuści film.
- Najmniejsza prędkość to 0,25×, bo wolniej YouTube nie odtwarza. Prędkość można wybrać po wczytaniu filmu, a przewijać dopiero po jego włączeniu.
- Po kliknięciu przycisku myszą spacja steruje filmem. Przycisk wybrany klawiszem Tab spacja nadal naciska.
- Po odświeżeniu strony film zaczyna się od początku; do miejsca pracy wraca się kliknięciem ostatniego timestampu.
- Autor sprawdził odtwarzacz na prawdziwym filmie (24.12.2026, Opera GX). Zachowanie podczas reklam nie jest opisane.

## Ograniczenia pracy z bazą
- Zamknięcie karty nie zwalnia meczu, więc na innym komputerze trzeba potwierdzić przejęcie edycji.
- Komputer, któremu odebrano edycję, dowiaduje się o tym dopiero przy następnym zapisie albo po powrocie do karty.
- Po pobraniu z bazy innej wersji meczu historia cofania jest pusta, a aplikacja o tym informuje (`BAZA.md`, punkt 3). Gdy mecz jest otwarty w kilku kartach, komunikat widać tylko w tej, która pobrała wersję.
- Mecz z osobą lub drużyną, której nie ma w bazie, nie wyśle się. Powód widać na ekranie „Dane meczu”, a zmiany zostają w przeglądarce.
- Plan Free nie robi kopii bazy, a aplikacja nie robi jej sama ani o niej nie przypomina. Admin pobiera ją ręcznie.
- Odtworzenie nie cofa zmian w meczu, który nadal jest w bazie. Wyboru wersji z kopii nie ma (decyzja autora z 25.12.2026, 10F).

## Ograniczenia strony dla oglądających
- Każdy z linkiem widzi to samo, a link można przesłać dalej. Osobne dostępy dla osób wymagałyby kont.
- Poprawki w meczu widać dopiero po odświeżeniu strony.
- Ukryty zawodnik ma nadal swoje liczby, więc koledzy mogą się domyślić, kto to.
- Przebieg akcji jest wysyłany także przy wyłączonych nagraniach, bo z niego liczą się statystyki.
- Kto raz poznał adres filmu na YouTube, obejrzy go także po wymianie linku.
- Na telefonie pierwsze kliknięcie akcji może tylko ustawić film. Trzeba wtedy raz stuknąć w odtwarzacz.
- Gdy Supabase wstrzyma projekt po tygodniu małego ruchu, strona pokazuje „Chwilowo niedostępne”. Wznawia go admin.

## Ograniczenia publikacji
- Otwarcie lub odświeżenie strony wymaga internetu. Już otwarta działa bez niego dalej.
- Dla przeglądarki publiczny adres i `localhost` to dwie osobne aplikacje: logowanie, niewysłane mecze i kolejność koszulek nie przechodzą między nimi.
- Baza jest jedna, więc zmiany z obu wersji trafiają w to samo miejsce.

## Ograniczenia pracy bez logowania
Dotyczy tylko wersji uruchomionej na własnym komputerze (`npm run dev`).
- Mecz i lista drużyn są tylko w tej przeglądarce i znikną po wyczyszczeniu jej danych, chyba że mecz wyeksportowano do pliku. Listy drużyn w pliku nie ma.
- Przeglądarka pamięta bieżący mecz i jedną kopię poprzedniego.

## Ograniczenia ekranu drużyn
- Zmian na tym ekranie nie cofa „Ctrl+Z”. Archiwizację można odwrócić, a trwałe usunięcie wymaga potwierdzenia.
- Mecz bez daty pokazuje do wyboru wszystkich zawodników drużyny, także byłych, bo nie wiadomo, kiedy się odbył. Datę można wpisać na ekranie „Dane meczu”.

## Ograniczenia pliku meczu
- Plik zawiera drużynę i zawodników tego meczu, ale nie całą listę drużyn. Zawodników drużyny nieznanej na danym komputerze nie da się tam dodać do składu. Uzupełnianie listy drużyn z pliku nie jest zaplanowane, bo po zalogowaniu drużyny są w bazie (4.4).
- Ten sam plik z wersji 1–3 wczytany na dwóch komputerach dostanie na każdym inne ID meczu. ID zawodników będą takie same. Plik z wersji 4 zachowuje wszystkie ID.
- Import nie łączy zmian z dwóch komputerów. Bez logowania nie ostrzega też, że plik jest starszy niż bieżący mecz; potwierdzenie pokazuje datę zapisu pliku. Po zalogowaniu inna wersja meczu z pliku nie nadpisze bazy bez pytania (10.4).

## Ograniczenia statystyk
- Tabele pokazują tylko osoby z zapisanym zdarzeniem. W statystykach zaawansowanych są też osoby, które grały bez zapisanego zdarzenia, oraz liczba rozegranych setów. Dokładnego czasu gry nie da się policzyć.
- Punkty z seta bez konfiguracji nie mają rotacji i trafiają do wiersza „Nieznana”.
- Zagrywka ma tylko trzy wyniki, więc nie widać, jak bardzo utrudniła przyjęcie.
- Rozkład wystaw obejmuje tylko wystawy, po których zaraz zapisano nasz atak. W jednym meczu na rotację i sytuację przypada zwykle po kilka wystaw, więc udział w rotacjach nabiera sensu dopiero przy kilku meczach.

Czego nie da się policzyć z zapisywanych danych (26.12.2026). Na razie niczego z tej listy nie dopisujemy do rejestrowania, żeby go nie spowalniać:
- skuteczność bloku: „Bez efektu” nie odróżnia bloku ominiętego od autu po bloku;
- skuteczność obrony: piłek, do których nikt nie miał szans dojść, nie zapisujemy, a „Błąd” nie mówi, czy chodziło o atak, czy freeball;
- skuteczność asekuracji: nieudana obciąża tylko atakującego;
- kierunek i miejsce upadku ataku i zagrywki;
- rodzaj ataku (kiwka, plas, tempo) i liczba blokujących;
- strefa obrony: z roli nie da się jej wiarygodnie odgadnąć;
- dokładne miejsce przyjęcia: znamy tylko strefę, za którą zawodnik odpowiadał, a zamiany miejsc trzeba wskazać ręcznie;
- rodzaj i strefa zagrywki przeciwnika oraz to, z czego zdobywał punkty;
- as przeciwnika bez dotknięcia piłki, zapisany jako „Punkt przeciwnika”, nie jest błędem przyjęcia żadnego zawodnika.

## Znane problemy
- Na telefonie ekran rejestrowania jest za szeroki (historia). Strona dla oglądających jest dostosowana.

## Do ustalenia przez autora
1. Przenoszenie akcji przeciąganiem: osobny pomysł, do osobnej decyzji (8.1).
2. Definicje wyników i rodzajów ataku w koncepcji (3.1.1, 3.2) przygotował Claude; do sprawdzenia.

## Ustalone zasady
- Nagrania należą do seta, a zasady odtwarzacza i timestampów opisuje koncepcja (11.4).
- Operacje na nagraniach nie trafiają do cofania i działają też w zakończonym secie. Nagranie, na które nie wskazuje żadne zdarzenie, po usunięciu znika całkowicie.
- VBStat to aplikacja webowa, używana przede wszystkim na laptopie, a na telefonie do oglądania (1).
- Kliknięcie czasu przenosi 5 sekund wcześniej: w aplikacji zatrzymuje tam film (11.4), a u oglądających go włącza (10.7). Wartość jest jedna: `LEAD_SECONDS` w `domain/recordings.ts`.
- "Atak sytuacyjny" zostaje jako rodzaj ataku obok "Atak po wystawie" (3.2).
- Edycja lub usunięcie zdarzenia przelicza automatyczne rotacje kolejnych zdarzeń aż do najbliższej korekty ręcznej (9.5).
- Korekta ręczna tworzy checkpoint z rotacją i ostatnim znanym zagrywającym; zmiany przed nim nie wpływają na rotacje za nim (9.5).
- "Błąd rotacji" jest zawsze przypisany drużynie (3).
- Wyniki i rodzaje ataku zostają, zmienia się tylko nazwa "Wybroniony" na "Nieskończony": piłka pozostała w grze (3.1.1). Rozegranie dostaje "Błąd" (punkt przeciwnika) i "Wystawę sytuacyjną" (bez zmiany wyniku) (3.1.1).
- Atak bezpośrednio po wystawie sytuacyjnej jest domyślnie sytuacyjny, a ręczny wybór ma pierwszeństwo (3.2.1).
- Katalog bloku zostaje bez zmian. Aut po bloku to "Bez efektu" i "Punkt przeciwnika" (3.1.1).
- Wyniki Obrony to "Obrona po ataku", "Asekuracja", "Freeball" i "Błąd". Nieudaną asekurację zapisujemy jako "Atak: Zablokowany", a udaną tylko po ataku "Nieskończonym", gdy piłka została po naszej stronie (3.2.2).
- Nowy mecz wymaga naszej drużyny i daty, a przeciwnik jest opcjonalny (10.3).
- Bieżący mecz jest jeden. Bez logowania nowy nigdy nie nadpisuje go bez ostrzeżenia i możliwości zapisu do pliku (10.3). Po zalogowaniu poprzedni zostaje w bazie i na liście meczów, więc aplikacja pyta tylko o niezapisany szkic akcji (4.4, 10.5).
- Późniejsze zmiany danych zawodnika nie zmieniają historycznych składów meczowych (10.3).
- Data początku przynależności jest opcjonalna, okresy jednej osoby w drużynie się nie nakładają, a zmiana numeru to nowy okres (4.2).
- Drużyny nie można zmienić po rozpoczęciu meczu, a zawodnika ze zdarzeniami lub w ustawieniu seta nie można odznaczyć w składzie (4.4).
- Mecz trafia do bazy w całości jako dokument, a historia cofania zostaje lokalnie. Konfliktów wersji aplikacja nie rozstrzyga sama (`BAZA.md`).
- Konta mają tylko admin i statystycy. Admin ma rolę globalną, statystyk jest przypisany do drużyn, a oglądający korzystają z linku do drużyny (`BAZA.md`).
- Bez logowania trwałe usuwanie jest zablokowane tylko dla danych z bieżącego meczu, a poza nim poprzedza je ostrzeżenie. Po zalogowaniu usuwa tylko admin, a baza blokuje usunięcie danych z jakiegokolwiek meczu (4.2).
- Zakończony set można ponownie otworzyć i edytować (9.8).
- "Drużyna" służy tylko akcji "Inne", np. błędom całego zespołu; zasadę można ustawić osobno dla każdego wyniku (3.1).
- Korekta ręczna rotacji dotyczy ostatnio zapisanego lub właśnie edytowanego zdarzenia (9.4).
- "Błąd rotacji" daje punkt przeciwnikowi (3.3).
- Numer rotacji oznacza strefę rozgrywającego: P1 = rozgrywający w strefie 1 (9.6).
- W systemie „5-1 Pełny” libero jest zawsze w drugiej linii za jednego z dwóch środkowych, poza akcjami, w których ten środkowy zagrywa (9.7).
- Skład meczowy wybieramy raz na mecz (4). Zmiany w trakcie seta zapisujemy w historii (9.11).
- Wynik rzeczywisty seta jest oficjalny, a wyliczony ma charakter kontrolny (9.8).
- Aplikacja ma być darmowa w użytkowaniu i utrzymaniu (1).
- Nie analizujemy drużyny przeciwnej (1).
- Koncepcja: autor + ChatGPT. Kod: Claude. Decyzje: autor.
- Zmiana ustaleń z koncepcji wymaga najpierw przedstawienia problemu i możliwych rozwiązań autorowi (12).
- Claude nie wysyła zmian na GitHuba bez zgody autora.
- Każda zmiana powstaje na osobnej gałęzi z `main` i wraca do `main` pull requestem, po testach i zgodzie autora, przez „Create a merge commit”. Scalenie od razu publikuje nową wersję, a inne gałęzie nie mają publicznych podglądów. Osobną gałąź deweloperską dodamy, gdy pojawi się taka potrzeba (decyzja autora, 25.12.2026).

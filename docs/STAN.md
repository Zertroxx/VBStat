# VBStat: stan projektu (27.12.2026)

Dokument porównuje kod z koncepcją (`docs/KONCEPCJA.md`). Numery w nawiasach to jej punkty.

Gałąź `main` zawiera sprawdzoną wersję aplikacji.
Stack: React 19, TypeScript 5, Vite 8, testy w Vitest (`npm test`).

## Struktura kodu (`src/`)
Nazwy plików mówią, co w nich jest, więc poniżej są tylko katalogi i miejsca, o których trzeba wiedzieć.

| Katalog | Co zawiera |
|---|---|
| `app/` | wybór danych i ekranu, stan meczu (`Workspace.tsx`) i hooki |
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

Testy są w katalogu `tests/`: rotacje i ustawienie, punkty i operacje, zapis, plik meczu, nagrania, odtwarzacz, aktualizacja starszego zapisu, drużyny, menu, logowanie, praca z bazą, udostępnianie, strona dla oglądających i cała aplikacja. `tests/fixtures/match-v3.json` to wzorcowy mecz zapisany wersją 3, a `match-v4.json` wersją 4. `match-v14.json` i `teams-v1.json` pilnują zgodności obecnego formatu, a `match-v8.json`–`match-v13.json` aktualizacji ze starszych wersji. `substitutions.test.ts` porównuje losowe sety ze zmianami z takimi samymi setami bez zmian. `tests/memoryStores.ts` to zapis w pamięci, na którym aplikacja działa bez przeglądarki. W testach bibliotekę YouTube zastępuje `tests/fakeYouTube.ts`.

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
- Drużyny, zawodnicy, nowy mecz i menu główne (4).
- Nagrania YouTube, timestampy, sterowanie filmem i plik meczu (11.4).
- Logowanie, praca z bazą, przegląd meczów i kopia zapasowa (10.4–10.6).
- Link do drużyny i strona dla oglądających (10.7).
- Statystyki podstawowe i zaawansowane, film z akcjami, przebieg seta (11.1, 11.4).
- Publikacja na Cloudflare Workers (`BAZA.md`, punkt 1).

Szczegóły, których nie ma w koncepcji:
- Wersja formatu zapisu to 14, wersja reguł 3. Starsze zapisy przenoszą się same, a kopia sprzed zmiany zostaje w przeglądarce (np. klucz `vbstat:current-match:v6`). Zdarzenia z wersji 1 trafiają do seta 1, a aplikacja prosi o jego konfigurację.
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

## Zasady pracy
- Koncepcja: autor + ChatGPT. Kod: Claude. Decyzje: autor.
- Zmiana ustaleń z koncepcji wymaga najpierw przedstawienia problemu i możliwych rozwiązań autorowi (12).
- Claude nie wysyła zmian na GitHuba bez zgody autora.
- Każda zmiana powstaje na osobnej gałęzi z `main` i wraca do `main` pull requestem, po testach i zgodzie autora, przez „Create a merge commit”. Scalenie od razu publikuje nową wersję, a inne gałęzie nie mają publicznych podglądów. Osobną gałąź deweloperską dodamy, gdy pojawi się taka potrzeba (decyzja autora, 25.12.2026).

# VBStat: aplikacja webowa do statystyk siatkarskich

## Współpraca
- Pisz po polsku, prosto. Autor jest amatorem w programowaniu.
- Kolejność: plan, projekt wyglądu, kod z testami. Każdy krok po akceptacji autora.
- Jeśli zasady są sprzeczne albo czegoś brakuje, zapytaj.
- Projekt wyglądu: nowe ekrany i duże zmiany w Claude Design, małe jako szkic w rozmowie, kosmetyka bez wizualizacji.
- Jeżeli znajdujesz coś przy okazji, nie zmieniaj sam, ale zakomunikuj propozycję
- Komendy dla autora: PowerShell, `npm.cmd` / `npx.cmd`.

## Modele: kto co robi
- Opus 5.6: architektura, plan i rozpisanie zadań.
- Sonnet 5.6: kod, testy, PR i aktualizacja dokumentacji. Trudne zadania realizuje Opus 5.6.
- Haiku 5.5: scalanie (tylko na polecenie autora) i zamykanie.
- Pracę dla innego modelu niż ten, na którym działa wątek, zleć subagentowi z tym modelem.

## Git
- Nowa gałąź z `main`, potem pull request do `main`.
- Scalasz tylko na wyraźne polecenie autora ("Create a merge commit").
- Scalenie do `main` od razu publikuje aplikację.
- Repozytorium jest publiczne: żadnych haseł, kluczy ani danych zawodników.

## Zasady produktu
- Wszystkie przyciski rejestrowania akcji są widoczne bez przewijania strony.
- Aplikacja pomaga i ostrzega, ale nie wymusza kompletnego zapisu meczu.
- Nie upychaj wielu opcji na jednym ekranie.
- Trzymaj się podstaw przepisów siatkówki i zgłaszaj niezgodności z nimi.
- Nowe definicje i wzory statystyk najpierw uzgodnij z autorem.

## Kod: nie łamać
- Zapisujemy tylko historię. Wynik, rotacje, strefy i statystyki wylicza `src/domain/replay.ts`.
- Skuteczność licz tylko wzorami z `src/domain/statFormulas.ts`, bez nowych wariantów.
- Zmiana formatu zapisu wymaga aktualizacji starszych zapisów i testów zgodności.

## Baza (Supabase)
- Jedna baza dla wszystkich gałęzi, z prawdziwymi danymi. Próby tylko na TESTOWEJ DRUŻYNIE.
- Zmiana bazy: najpierw osobny pull request i migracja za zgodą autora, potem ekran.
- O dostępie do danych decyduje baza (RLS), nie ekran.
- Koszt 0 zł: mieścimy się w Supabase Free i Cloudflare Free.

## Koniec zadania
- Uruchom `npm test`. Jeśli coś nie przechodzi, powiedz o tym wprost.
- Podaj autorowi krótką listę testów z podziałem: zalogowany / bez logowania.
- Po zmianie strony oglądającego przypomnij o aktualizacji instrukcji dla oglądających.

## Czytaj tylko, gdy realizacja tego wymaga
- Kod: najpierw wyszukaj właściwe miejsce i czytaj tylko potrzebne fragmenty, nie całe pliki.
- `docs/STAN.md`: struktura kodu, co działa
- `docs/OGRANICZENIA.md`: czego aplikacja nie robi
- `docs/KONCEPCJA.md`: zasady, definicje, wzory (czytaj tylko potrzebny punkt)
- `docs/ZADANIA.md`: etapy, rzeczy odłożone i porzucone (gotowe: `docs/GOTOWE.md`)
- `docs/BAZA.md`: baza, dostęp, publikacja
- `docs/AWARIE.md`: co robić po zepsutej publikacji, uśpieniu bazy i skasowaniu danych

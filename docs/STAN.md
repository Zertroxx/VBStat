# VBStat: stan projektu (23.12.2026)

Dokument porównuje kod z koncepcją (`docs/KONCEPCJA.md`). Numery w nawiasach to jej punkty.

Aktualny kod: gałąź `chore/prepare-project-structure` (`main` ma starszą wersję w JSX).
Stack: React 19, TypeScript 5, Vite 8.

## Struktura kodu (`src/`)
- `app/App.tsx`: stan wspólny dla paneli, zapis, edycja, usuwanie i ulubione, układ strony.
- `components/TopBar.tsx`: nagłówek z danymi meczu.
- `components/RosterSetup.tsx`: skład meczowy.
- `components/VideoPlaceholder.tsx`: miejsce na odtwarzacz YouTube.
- `components/EventHistory.tsx`: historia i zwijanie akcji.
- `components/EventRow.tsx`: jeden wiersz historii z przyciskami.
- `components/ActionPanel.tsx`: panel rejestracji i edycji zdarzenia.
- `components/PlayerGrid.tsx`: karty zawodników i "Drużyna".
- `storage/matchStorage.ts`: zapis i odczyt meczu w przeglądarce, wersja formatu i jej aktualizacje.
- `utils/assignment.ts`: ustala, czy zdarzenie przypisujemy zawodnikowi, czy drużynie.
- `utils/groupEvents.ts`: grupowanie zdarzeń w akcje.
- `utils/eventDisplay.ts`: zamiana ID na nazwy i sekund na zapis czasu.
- `types.ts`: typy zdarzenia, akcji i wyboru zawodnika.
- `data/mockData.ts`: lista zawodników, katalog akcji, wyników i rodzajów ataku z ich ID.
- `styles/App.css`: wszystkie style; porządki zaplanowane w propozycji nr 5.

## Obecny etap
Moduł rejestrowania zdarzeń z nagrania, używany na laptopie. Analizy, zarządzanie meczami i widok mobilny są planowane na później.

## Zaimplementowane
- Skład meczowy: wybór aktywnych zawodników z listy 14, domyślnie zaznaczonych 8 (4).
- Karty zawodników w formie koszulek z numerem i nazwą; wybrana karta jest wyróżniona (4.1).
- Model zdarzenia: ID zawodnika (lub `team`), akcji, wyniku i rodzaju ataku; czas w sekundach (10).
- Przypisanie do zawodnika lub drużyny ustawiane dla rodzaju akcji i pojedynczego wyniku (pole `assignee` w `mockData.ts`). Obecnie "Drużynę" można wybrać tylko dla akcji "Inne" (3.1).
- "Błąd rotacji" w akcji "Inne": zawsze przypisany drużynie, "Drużyna" wybiera się sama (3.1).
- Zapis w przeglądarce (localStorage): zdarzenia i skład meczowy zostają po odświeżeniu, a otwarte karty przeglądarki się synchronizują (10).
- Wersja formatu zapisu (obecnie 1). Uszkodzony zapis trafia do kopii, a zapis z nowszej wersji aplikacji nie jest nadpisywany; oba przypadki pokazują komunikat (10).
- Rejestracja zdarzenia: zawodnik lub "Drużyna", rodzaj, wynik. Katalog 7 rodzajów i ich wyników jest zgodny z koncepcją, gdzie są też definicje (3).
- Dla ataku wybór: "Atak po wystawie" lub "Atak sytuacyjny" (3.2).
- Reset formularza po zapisaniu zdarzenia (6).
- Anulowanie edycji przyciskiem "Anuluj", bez zmiany zapisanego zdarzenia (7).
- Historia: edycja, usuwanie z potwierdzeniem, oznaczanie jako ulubione (7).
- Grupowanie w akcje: nową zaczyna "Zagrywka" lub "Przyjęcie"; grupy można zwijać (8).

## Częściowo gotowe
- Układ ekranu (5): panele są na miejscu, ale zamiast odtwarzacza jest puste pole, a panel rejestracji nie pokazuje rotacji.
- Grupowanie (8): zależy od kolejności wpisywania, nie od czasu w nagraniu. Zdarzenie dopisane później trafia na koniec historii.
- Nagłówek meczu: nazwa, data i "Set 1" są wpisane na stałe.

## Niezaimplementowane
### Rejestrowanie
- Odtwarzacz YouTube i czas z nagrania; do tego czasu zdarzenie ma czas 0 (5, 11.4).
- Skróty klawiszowe i cofanie `Ctrl+Z` (6).
- Jakość wystawy przy ataku (3.2).
- Edycja pełnej listy zawodników; jest wpisana w `mockData.ts` (4).

### Rotacje (9)
- Konfiguracja seta: rotacja początkowa P1–P6 oraz zagrywka lub przyjęcie na start.
- Automatyczne wykrywanie rotacji na podstawie zagrywającego.
- Aktualna rotacja w panelu i ręczna korekta przyciskami "−" i "+".
- Rotacja przypisana do każdego zdarzenia i przeliczanie po edycji lub usunięciu.

### Dane (1, 10)
- Zapis poza przeglądarką: dane są tylko na jednym komputerze i znikną po wyczyszczeniu danych przeglądarki.
- Rozpoczęcie nowego meczu: zapisany jest jeden bieżący mecz, a zdarzenia usuwa się pojedynczo.
- Supabase, logowanie i role: Admin, Statystyk, Obserwator.
- Struktura mecz → set → akcja → zdarzenie.

### Późniejsze etapy (11)
- Zarządzanie meczami i setami, wyniki.
- Statystyki i analizy, filtrowanie ulubionych.
- Eksport do Google Sheets, inne źródła nagrań, widok danych na telefonie.

## Znane problemy
- Na telefonie strona jest za szeroka (historia).
- Zduplikowane reguły CSS; nagłówki kolumn lekko przesunięte.

## Do ustalenia przez autora
1. Jakość wystawy przy ataku (3.2): z jaką dokładnością ją oceniać. Na razie nie rozwijamy, zostają dwa obecne rodzaje ataku.
2. Mapa skrótów klawiszowych (6).
3. Definicje wyników i rodzajów ataku w koncepcji (3.1.1, 3.2) przygotował Claude; do sprawdzenia.

## Ustalone zasady
- VBStat to aplikacja webowa, używana przede wszystkim na laptopie (1).
- "Atak sytuacyjny" zostaje jako rodzaj ataku obok "Atak po wystawie" (3.2).
- Edycja lub usunięcie zdarzenia przelicza automatyczne rotacje kolejnych zdarzeń aż do najbliższej korekty ręcznej (9.5).
- Korekta ręczna tworzy checkpoint z rotacją i ostatnim znanym zagrywającym; zmiany przed nim nie wpływają na rotacje za nim (9.5).
- Obecne wyniki i rodzaje ataku zostają bez zmian, dochodzi tylko "Błąd rotacji", zawsze przypisany drużynie (3).
- "Drużyna" służy tylko akcji "Inne", np. błędom całego zespołu; zasadę można ustawić osobno dla każdego wyniku (3.1).
- Korekta ręczna rotacji dotyczy ostatnio zapisanego lub właśnie edytowanego zdarzenia (9.4).
- Aplikacja ma być darmowa w użytkowaniu i utrzymaniu (1).
- Nie analizujemy drużyny przeciwnej (1).
- Koncepcja: autor + ChatGPT. Kod: Claude. Decyzje: autor.
- Zmiana ustaleń z koncepcji wymaga najpierw przedstawienia problemu i możliwych rozwiązań autorowi (12).
- Claude nie wysyła zmian na GitHuba bez zgody autora.

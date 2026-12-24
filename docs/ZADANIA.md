# VBStat: zadania do kodowania

Jedno zadanie = jeden mały, sprawdzalny kawałek. Statusy: `do zrobienia`, `w toku`, `gotowe`.

## Szablon
### Tytuł zadania
- **Status:** do zrobienia
- **Cel:** po co to robimy
- **Zasady:** jak ma działać (z przykładami siatkarskimi)
- **Gotowe, gdy:** co da się kliknąć i sprawdzić

## Propozycje (do potwierdzenia)
1. Podział kodu na mniejsze pliki z komentarzami, bez zmian w działaniu. **Status:** gotowe (23.12.2026).
2. Identyfikatory zamiast nazwisk i etykiet, czas w sekundach, przycisk "Anuluj", "Drużyna" tylko dla akcji "Inne". **Status:** gotowe (23.12.2026).
3. Zapis lokalny w przeglądarce: zdarzenia, skład meczowy i wersja formatu; "Błąd rotacji" i przypisywanie zawodnika lub drużyny na poziomie wyniku. **Status:** gotowe (23.12.2026).
4. Odtwarzacz wideo: YouTube, lokalne MP4 i timestampy. Etapy są niżej.
5. Poprawki historii, w tym przesunięte nagłówki kolumn. Porządki w CSS bez zmian w wyglądzie: **gotowe** (23.12.2026).
6. Supabase: logowanie, drużyny, role w każdej drużynie, RLS. Szczegóły niżej.
7. Analizy i statystyki. Dane w podziale na rotacje i ustawienia są już wyliczane (`src/domain/replay.ts`).
8. Widok na telefonie, na późniejszym etapie.
9. Układ strony: ciaśniejszy, żeby film i rejestracja mieściły się na ekranie Full HD bez przewijania. **Status:** gotowe (24.12.2026). Dalsze prace nad wyglądem na późniejszym etapie, np. mały laptop.
10. Drużyny i zawodnicy. Szczegóły niżej. Etapy obejmują też Supabase (6). Analizy (7) po nich.

## Zadania

### Drużyny i zawodnicy
- **Status:** do zrobienia
- **Cel:** kilka drużyn z własnymi zawodnikami, zamiast listy wpisanej w kodzie.
- **Zasady:** `KONCEPCJA.md`, punkt 4.2.
- **Etapy** (każdy po akceptacji poprzedniego):
  1. Model danych bez kodu: drużyna, zawodnik, przynależność w przedziale czasu, mecz, użytkownik i rola. **Status:** do zrobienia.
  2. Aplikacja, jeszcze bez Supabase: dodawanie i edycja drużyn oraz zawodników, numery, daty przynależności, archiwizacja. Lista zawodników trafia też do pliku meczu. **Status:** do zrobienia.
  3. Supabase: logowanie, drużyny, role w każdej drużynie, RLS. **Status:** do zrobienia.
  4. Mecze w bazie: lista meczów, nowy mecz przypisany do drużyny, przeniesienie meczu zapisanego w przeglądarce. **Status:** do zrobienia.
- **Gotowe, gdy:**
  - Ta sama osoba może być w dwóch drużynach z różnymi numerami.
  - Zawodnik z datą końca nie pojawia się w składzie późniejszych meczów, a w starszych jego zdarzenia i nazwisko zostają.
  - Zawodnika z zapisanym meczem nie da się trwale usunąć.
  - Dotychczasowy mecz otwiera się bez utraty danych.

### Odtwarzacz wideo i timestampy
- **Status:** gotowe (24.12.2026), oprócz lokalnych MP4 odłożonych na później
- **Cel:** zdarzenia mają czas z nagrania, a kliknięcie czasu w historii pokazuje dany moment.
- **Zasady:** `KONCEPCJA.md`, punkt 11.4. Każdy etap to osobny pull request z testami.
- **Etapy:**
  1. Model danych: nagrania w secie, moment w nagraniu, wersja 3 zapisu. **Status:** gotowe (23.12.2026).
  2. YouTube: dodawanie, nazywanie i przełączanie nagrań, automatyczny czas, klikana historia, play/pauza, ±5 sekund. **Status:** gotowe (24.12.2026).
  3. Eksport i import meczu do pliku. **Status:** gotowe (24.12.2026).
  4. Lokalne MP4: wybór pliku, odtwarzanie, ponowne wskazanie. **Status:** odłożone na później (24.12.2026).
  5. Pełne sterowanie YouTube: pasek postępu, prędkości, „Cofnij 5 s i zatrzymaj”, świadoma zmiana timestampu, skróty klawiszowe, nagranie z poprzedniego seta. **Status:** gotowe (24.12.2026).
- **Gotowe, gdy:** każdy etap da się sprawdzić w aplikacji, a brak nagrania niczego nie blokuje.

### Walidacja zakończenia akcji
- **Status:** gotowe (24.12.2026)
- **Cel:** wykrywać rzeczywiste niespójności bez utrudniania szybkiej rejestracji.
- **Zasady:** `KONCEPCJA.md`, punkt 3.3. Akcje bez punktu i luki w historii są dopuszczalne.
- **Etapy** (każdy to osobny pull request, kolejny po akceptacji poprzedniego):
  1. Podwójny punkt w akcji. **Status:** gotowe (24.12.2026).
  2. Historia: wynik na belce akcji i usuwanie całej akcji. **Status:** gotowe (24.12.2026).
  3. Kolejność zagrywki. **Status:** gotowe (24.12.2026).

### Przewijanie filmu o 1 sekundę
- **Status:** gotowe (24.12.2026)
- **Cel:** dokładniejsze ustawianie filmu.
- **Zasady:** w panelu pod filmem przyciski −1 s i +1 s. Skróty: przecinek cofa o 1 sekundę, kropka przewija o 1 sekundę do przodu. Obowiązują te same wyjątki co przy pozostałych skrótach filmu (`KONCEPCJA.md`, punkt 6).
- **Gotowe, gdy:** przyciski i skróty działają, a panel nadal mieści się w jednym wierszu na ekranie Full HD.

### Silnik seta: ustawienie, libero, punkty, cofanie
- **Status:** gotowe (23.12.2026)
- **Cel:** solidne podstawy pod statystyki w podziale na rotacje i ustawienia.
- **Zasady:** `KONCEPCJA.md`, punkty 3.3, 3.4, 9 i 10.
- **Gotowe, gdy:** przechodzą testy (`npm test`), a set można skonfigurować, zakończyć i ponownie otworzyć.

### Rotacje
- **Status:** gotowe (23.12.2026)
- **Cel:** każde zdarzenie ma znaną rotację, co później pozwoli analizować wyniki w podziale na rotacje.
- **Zależy od:** propozycji nr 2 (gotowe).
- **Zasady** (szczegóły: `KONCEPCJA.md`, punkt 9):
  - Przed setem wybieramy rotację początkową (P1–P6) oraz zagrywkę lub przyjęcie na start.
  - Kolejność: P1 → P6 → P5 → P4 → P3 → P2 → P1.
  - Start zagrywką: pierwsza własna zagrywka nie zmienia rotacji. Start przyjęciem: pierwsza własna zagrywka przesuwa rotację o jedną.
  - Przy kolejnych zagrywkach: ten sam zawodnik = bez zmian, inny zawodnik = przesunięcie o jedną.
  - Przyciski "−" i "+" ustawiają ręczną korektę przy ostatnio zapisanym lub właśnie edytowanym zdarzeniu.
  - Edycja lub usunięcie przelicza kolejne zdarzenia aż do najbliższej korekty ręcznej.
  - Korekta ręczna tworzy checkpoint: zapisuje ustawioną rotację i ostatniego zagrywającego znanego w momencie korekty.
  - Pierwsza zagrywka za checkpointem jest porównywana z zagrywającym zapisanym w checkpoincie, a nie z aktualną historią sprzed niego.
- **Gotowe, gdy:**
  - Start w P1 zagrywką: zagrywa Marek → P1, znowu Marek → P1, potem Tomek → P6.
  - Start w P1 przyjęciem: przyjęcie → P1, pierwsza własna zagrywka → P6.
  - Po ręcznej korekcie na P4 zagrywka innego zawodnika daje P3.
  - Zmiana zagrywającego we wcześniejszym zdarzeniu poprawia rotacje po nim, ale nie zmienia ręcznej korekty.
  - Zmiana zagrywającego w ostatniej zagrywce przed korektą nie zmienia żadnej rotacji za korektą.

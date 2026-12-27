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
6. Supabase: logowanie, role, drużyny i mecze w bazie, link dla oglądających. Zasady są w `BAZA.md`. **Status:** gotowe (25.12.2026), etapy 9–11.
7. Analizy i statystyki (etap 12). **Status:** gotowe (26.12.2026). Dane w podziale na rotacje i ustawienia są już wyliczane (`src/domain/replay.ts`).
8. Widok na telefonie. Strona dla oglądających: **gotowe** (25.12.2026, etap 11). Sama aplikacja (rejestrowanie, drużyny) jest na laptopa.
9. Układ strony: ciaśniejszy, żeby film i rejestracja mieściły się na ekranie Full HD bez przewijania. **Status:** gotowe (24.12.2026). Dalsze prace nad wyglądem na późniejszym etapie, np. mały laptop.
10. Zmiany po audycie modelu danych, w tym drużyny i zawodnicy. Szczegóły niżej. Po nich Supabase (6) i analizy (7).

## Zadania

### Zmiany po audycie modelu danych
- **Status:** gotowe (25.12.2026); plan zatwierdzony przez autora 24.12.2026. Praca z bazą to dalsze etapy, od 9
- **Cel:** przygotować dane na wiele meczów, drużyn i Supabase, bez przebudowy działającej aplikacji.
- **Zasady:** `KONCEPCJA.md`, punkty 3.1.1, 3.2.1, 3.2.2, 4.2, 8.1 i 10.3.
- **W każdym etapie:** osobny pull request z testami, następny dopiero po akceptacji poprzedniego. Dotychczasowy mecz otwiera się bez utraty danych, a zasady punktacji, rotacji, libero, akcji, nagrań, korekt i cofania się nie zmieniają.

| Etap | Zakres | Zależy od |
|---|---|---|
| 1 | Stałe ID i wersja reguł | – |
| 2 | Drużyna, zawodnicy i dane meczu w zapisie | 1 |
| 3 | Rozegranie, nazwa "Nieskończony" i automatyczny rodzaj ataku | 1 |
| 4 | Wyniki Obrony | 3 |
| 5 | Dodawanie zdarzenia lub całej akcji we wcześniejsze miejsce | 3, zatwierdzony wygląd |
| 6 | Menu główne, ekran drużyn i zawodników | 2 |
| 7 | Nowy mecz i dane meczu | 6 |
| 8 | Przygotowanie do Supabase: zasady i oddzielenie zapisu | 7 |

#### Etap 1. Stałe ID i wersja reguł
- **Status:** gotowe (24.12.2026)
- **Zakres:** ID meczu, setów, wpisów i zawodników unikalne między meczami; wersja reguł w meczu; nowa wersja formatu. Wygląd bez zmian.
- **Gotowe, gdy:**
  - Mecz z wersji 1, 2 i 3 ma po otwarciu ten sam wynik, rotacje, akcje, korekty i nagrania.
  - Cofanie sprzed aktualizacji nadal działa.
  - Kopia sprzed zmiany zostaje w przeglądarce.
  - Ten sam zawodnik ma to samo ID na dwóch komputerach.
  - Starszy plik się wczytuje, a plik z nowszej wersji jest odrzucany z komunikatem.

#### Etap 2. Drużyna, zawodnicy i dane meczu w zapisie
- **Status:** gotowe (24.12.2026)
- **Zakres:** drużyny, zawodnicy, przynależność i skład meczowy z numerami jako dane; data i przeciwnik meczu. Bez ekranu edycji.
- **Gotowe, gdy:**
  - Nazwiska i numery nie pochodzą już z listy w kodzie.
  - Plik meczu pokazuje właściwe nazwiska także na komputerze, który ich nie zna.
  - Zmiana nazwy, numeru lub drużyny zawodnika nie zmienia składu w starym meczu, a zdarzenia nadal łączą się z nim przez stałe ID.
  - Dotychczasowy mecz bez daty działa normalnie, a nagłówek nie pokazuje zmyślonych danych.

#### Etap 3. Rozegranie, nazwa "Nieskończony" i automatyczny rodzaj ataku
- **Status:** gotowe (24.12.2026)
- **Zakres:** wyniki "Błąd" i "Wystawa sytuacyjna", automatyczny rodzaj ataku, zmiana nazwy "Wybroniony" na "Nieskończony".
- **Gotowe, gdy:**
  - Panel i historia, także w starych meczach, pokazują "Nieskończony". ID wyniku i punkty się nie zmieniają.
  - "Błąd" daje punkt przeciwnikowi, a "Wystawa sytuacyjna" nie zmienia wyniku.
  - Wystawa sytuacyjna, potem atak: atak jest sytuacyjny bez dodatkowego kliknięcia.
  - Zmiana wystawy na pozytywną zmienia ten atak na "po wystawie", chyba że rodzaj wybrano ręcznie.
  - W danych da się odróżnić rodzaj automatyczny od ręcznego.
  - Usunięcie wystawy i cofnięcie usunięcia działają tak samo.
  - Atak w następnej akcji nie jest sytuacyjny.
  - Rodzaj starych ataków się nie zmienia.

#### Etap 4. Wyniki Obrony
- **Status:** gotowe (24.12.2026)
- **Zakres:** "Obrona po ataku", "Asekuracja" i "Freeball" zamiast "Obrony" i "Obrony do kontry". "Błąd" zostaje.
- **Gotowe, gdy:**
  - Każda obrona to jedno kliknięcie wyniku, bez dodatkowego rodzaju.
  - Punkty są zgodne z tabelą w `KONCEPCJA.md` (3.2.2).
  - W starych meczach "Obrona" i "Obrona do kontry" to "Obrona po ataku", a wynik seta się nie zmienia.

#### Etap 5. Dodawanie zdarzenia lub całej akcji we wcześniejsze miejsce
- **Status:** gotowe (24.12.2026)
- **Zakres:** najpierw projekt wyglądu do akceptacji, potem kod. Bez przenoszenia akcji przeciąganiem: to osobny pomysł do osobnej akceptacji.
- **Gotowe, gdy:**
  - Zdarzenie trafia dokładnie w wybrane miejsce, niezależnie od czasu w nagraniu.
  - Całą pominiętą akcję można wstawić między istniejące, a kolejność pozostałych zdarzeń się nie zmienia.
  - Wynik, rotacje, akcje, ostrzeżenia i rodzaj ataku są przeliczone, a ręczne korekty zostają.
  - Aplikacja uprzedza, gdy zmienią się granice akcji lub pojawi się drugi punkt.
  - Całość, także wstawioną akcję, cofa jedno `Ctrl+Z`.
  - Działa też w zakończonym secie po jego otwarciu.

#### Etap 6. Ekran drużyn i zawodników
- **Status:** gotowe (24.12.2026)
- **Zakres:** menu główne (4.3); dodawanie i edycja drużyn oraz zawodników, numery, okresy przynależności, archiwizacja (4.2).
- **Gotowe, gdy:**
  - Ta sama osoba może być w dwóch drużynach z różnymi numerami.
  - Zawodnik z datą końca nie pojawia się w składzie późniejszych meczów, a w starszych jego zdarzenia i nazwisko zostają.
  - Zawodnika ani drużyny z bieżącego meczu nie da się trwale usunąć, a w pozostałych przypadkach aplikacja ostrzega o meczach w plikach.
  - Okresy jednej osoby w drużynie się nie nakładają, a powtórzony numer dwóch osób wywołuje ostrzeżenie bez blokady.
  - Zmiany i archiwizacja nie ruszają bieżącego meczu.
  - Nowe uruchomienie otwiera menu, odświeżenie zostawia na ekranie, a wyjście z meczu zatrzymuje film.

#### Etap 7. Nowy mecz i dane meczu
- **Status:** gotowe (24.12.2026)
- **Zakres:** rozpoczęcie nowego meczu, uzupełnienie danych obecnego.
- **Gotowe, gdy:**
  - Nie da się rozpocząć nowego meczu bez drużyny i daty, a bez przeciwnika się da.
  - Skład wybieramy z zawodników, którzy byli w drużynie w dniu meczu.
  - Przed zastąpieniem meczu aplikacja ostrzega i pozwala zapisać go do pliku.
  - Poprzedni mecz da się ponownie wczytać z pliku.
  - Zawodnika ze zdarzeniami lub w ustawieniu seta nie da się odznaczyć w składzie.
  - Zmiana daty ostrzega o niezgodnościach, ale nie zmienia składu ani zdarzeń.
  - Zarchiwizowanego zawodnika można dodać do meczu z czasu, gdy był w drużynie.
  - Przejście między ekranami nie gubi szkicu akcji, ustawienia seta ani miejsca w filmie.
  - Import zachowuje cały mecz i jego ID oraz nie zmienia listy drużyn.
  - Aplikacja uprzedza też o zastąpieniu wcześniejszej kopii w przeglądarce.

#### Etap 8. Przygotowanie do Supabase
Bez łączenia z bazą. Każda część to osobny pull request.

**8A. Dokumentacja**
- **Status:** gotowe (24.12.2026)
- **Zakres:** `BAZA.md` z zatwierdzonymi zasadami i zakres części 8B.

**8B. Oddzielenie zapisu od reszty aplikacji**
- **Status:** gotowe (24.12.2026)
- **Cel:** ekrany i logika meczu nie wiedzą, gdzie są dane, więc bazę da się dołączyć bez ich przebudowy.
- **Zakres:**
  1. Jeden opis tego, czego aplikacja potrzebuje od zapisu: odczyt i zapis meczu, zastąpienie meczu z kopią, kopia poprzedniego, drużyny oraz informacja o zmianie w innej karcie.
  2. Obecny zapis w przeglądarce jako pierwsza realizacja tego opisu.
  3. Podział `matchStorage.ts`: osobno format meczu z aktualizacją starszych wersji (wspólny dla przeglądarki, pliku i później bazy), osobno zapis w przeglądarce.
  4. Wczytywanie, zapisywanie i zmiany z innych kart przeniesione z `App.tsx` do osobnego pliku, tak jak już jest z drużynami.
  5. Drugi, testowy zapis w pamięci, który potwierdza, że aplikacja nie zależy od przeglądarki.
- **Bez zmian:** wygląd, działanie, nazwy kluczy w przeglądarce, wersje formatu, pliki meczów, zasady punktacji, rotacji i cofania.
- **Poza zakresem:** biblioteka i klucze Supabase, logowanie, tabele, numer zmiany, wysyłanie w tle, kopia wszystkich danych, udostępnianie.
- **Gotowe, gdy:**
  - Z pamięci przeglądarki korzysta tylko katalog `storage` oraz znacznik karty w `useScreen.ts`.
  - Wszystkie dotychczasowe testy przechodzą bez zmiany oczekiwanych wyników.
  - Mecz, kopia poprzedniego i drużyny zapisane w wersji z `main` otwierają się identycznie, a zapis po otwarciu jest taki sam.
  - Dwie otwarte karty nadal się synchronizują, a zapis z nowszej wersji i brak miejsca działają jak dotąd.
  - Aplikacja działa na zapisie testowym w pamięci.
  - Eksport i ponowny import dają identyczny mecz, razem z historią i ustawieniami setów.

Aplikacja zawsze zapisuje najpierw lokalnie, a wysyłanie do bazy będzie działać za tym zapisem. Dzięki temu rejestrowanie nigdy nie czeka na internet.

**8C. Podstawowy podgląd statystyk bieżącego meczu**
- **Status:** gotowe (25.12.2026)
- **Cel:** wcześnie sprawdzić, czy zapisane zdarzenia wystarczą do potrzebnych wyników.
- **Zakres:**
  1. Osobny moduł w menu, „Statystyki meczu” (od 26.12.2026 „Statystyki podstawowe”): podsumowanie i osobna tabela każdego elementu.
  2. Wiersz całej drużyny i wybór: cały mecz albo jeden set.
  3. Druga, mała tabela: punkty zdobyte i stracone w każdej rotacji.
  4. Skąd się wziął wynik: nasze akcje i błędy, przeciwnik oraz korekty ręczne.
  5. Najpierw same liczby. Procenty i skuteczność dopiero po wspólnym ustaleniu wzorów.
- **Zasady:** `KONCEPCJA.md`, punkt 11.1.
- **Poza zakresem:** baza, wiele meczów, wykresy, porównania, filtry, eksport.
- **Gotowe, gdy:** liczby zgadzają się z ręcznym policzeniem jednego seta, a autor wie, czego w danych brakuje.

**System gry: 5-1 Pełny i 5-1 Uproszczony**
- **Status:** gotowe (25.12.2026)
- **Cel:** poprawne strefy i mniej fałszywych ostrzeżeń, gdy drużyna gra z jednym środkowym i libero w szóstce.
- **Zasady:** `KONCEPCJA.md`, punkt 9.9.
- **Zakres:** system w meczu i w konfiguracji seta, zamiana środkowego z libero, wersja 9 zapisu z aktualizacją starszych meczów.
- **Poza zakresem:** inne systemy, zmiany zawodników (8D), pozycje (8E).
- **Gotowe, gdy:** strefy, zagrywający i ostrzeżenia zgadzają się we wszystkich sześciu rotacjach obu systemów, a zmiana systemu nie rusza wyniku, historii ani numerów rotacji.

**8E. Role w secie**
- **Status:** gotowe (25.12.2026)
- **Cel:** statystyki według ról prawie bez dodatkowej pracy statystyka.
- **Zasady:** `KONCEPCJA.md`, punkty 9.10 i 11.1.
- **Zakres:** role wyliczane z ustawienia, potwierdzenie przy zakończeniu seta, zmiana w zakończonym secie, tabela według ról, wersja 10 zapisu.
- **Poza zakresem:** zmiany zawodników w trakcie seta (8D), kilka ról jednej osoby w secie, pozycje na stałe przy zawodniku.
- **Gotowe, gdy:** role w obu systemach zgadzają się z ustawieniem, a suma ról z sumą zawodników.

**Szybsze rejestrowanie**
- **Status:** gotowe (25.12.2026)
- **Cel:** mniej kliknięć i szukania zawodnika. Autor zarejestrował pół seta i nie nadążał za nagraniem.
- **Zasady:** `KONCEPCJA.md`, punkt o szybkości rejestrowania.
- **Zakres:** stała i własna kolejność koszulek, domyślne wyniki, podpowiadany zawodnik przy zagrywce i rozegraniu, Enter.
- **Poza zakresem:** kolejne skróty klawiszowe, zmiana formatu zapisu.
- **Gotowe, gdy:** zwykła akcja przyjęcie, rozegranie, atak wymaga pięciu kliknięć i Entera zamiast dwunastu kliknięć.

**Podpowiadanie następnej akcji**
- **Status:** gotowe (25.12.2026)
- **Cel:** jeszcze mniej klikania: przyjęcie, rozegranie, atak to dwa kliknięcia i trzy razy Enter.
- **Zasady:** `KONCEPCJA.md`, punkt o szybkości rejestrowania.
- **Poza zakresem:** samoczynny zapis. Klawiszy dla zawodników i akcji nie robimy (decyzja autora, 25.12.2026).

**8D. Zmiany zawodników**
- **Status:** gotowe (25.12.2026)
- **Cel:** poprawne podpowiedzi, strefy i rotacje, gdy ktoś wejdzie na zmianę. Próba autora na prawdziwym secie pokazała, że bez tego podpowiedzi trzeba poprawiać ręcznie.
- **Zasady:** `KONCEPCJA.md`, punkt 9.11.
- **Zakres, w dwóch pull requestach:**
  1. Liczenie i testy, wersja 11 zapisu: gotowe (25.12.2026).
  2. Ekran: przycisk „Zmiana zawodnika”, pytanie po zdarzeniu osoby spoza boiska, zmiany w historii: gotowe (25.12.2026).
- **Poza zakresem:** nowe systemy gry, kontrola przepisów, kilka ról jednej osoby w secie.
- **Potem:** próba na całym meczu, uznana przez autora za zaliczoną (25.12.2026).

#### Dalsze etapy
Plan zaakceptowany przez autora 24.12.2026, a etapy 9 i 11 zmienione 25.12.2026: oglądający korzystają z linku do drużyny zamiast kont. Nie jest zgodą na implementację: każdy etap wymaga osobnego polecenia. Zasady: `BAZA.md`. Etapy 9–12 są gotowe.

| Etap | Zakres |
|---|---|
| 9 | Konta admina i statystyków (e-mail i hasło, bez rejestracji), pierwszy admin, tabele drużyn i zawodników, testy uprawnień w bazie |
| 10 | Mecze w bazie z kontrolą wersji od pierwszego zapisu, lista meczów, usuwanie meczów, kopia zapasowa z odtworzeniem, a dopiero po niej przeniesienie danych |
| 11A | Link do drużyny: tworzenie, wymiana, wyłączanie i zakres dat; udostępnianie meczów; podgląd meczów i statystyk, wygodny na telefonie; ukrywanie zawodnika. Publikacja techniczna może być wcześniej, gdy logowanie i zabezpieczenia są gotowe. Linki rozsyłamy dopiero po testach dostępu |
| 11B | Film i lista akcji z klikanymi czasami dla oglądających, włączane osobno dla drużyny. Robione zaraz po 11A |
| 12 | Statystyki zaawansowane. Kroki są niżej |

**9A. Baza i uprawnienia**
- **Status:** gotowe (25.12.2026)
- **Cel:** drużyny, zawodnicy i dostęp w bazie, zanim aplikacja zacznie się z nią łączyć.
- **Zasady:** `BAZA.md`, punkty 1, 2 i 6.
- **Zakres:** tabele drużyn, zawodników, przynależności, kont i dostępu statystyków; reguły; testy uprawnień.
- **Poza zakresem:** zmiany w aplikacji, tabela meczów (10), linki do drużyn (11A), tabela zdarzeń (12).
- **Gotowe, gdy:** testy przechodzą, migracja jest wykonana w projekcie Supabase, rejestracja jest wyłączona, a konto autora jest adminem.

**9B. Logowanie w aplikacji**
- **Status:** gotowe (25.12.2026), sprawdzone przez autora na prawdziwym koncie
- **Zakres:** ekran logowania, zalogowane konto i rola w menu, wylogowanie, komunikaty.
- **Zasady:** `KONCEPCJA.md`, punkt 10.4. Rejestrowanie działa lokalnie, także bez logowania i internetu. Drużyny i mecze zostały w przeglądarce do etapu 10.

**Etap 10. Mecze i drużyny w bazie**

Plan zaakceptowany przez autora 25.12.2026. Zasady: `BAZA.md`, punkty 2–5. Każda część to osobny pull request. Przed 10B, 10C, 10D i ekranem 10E powstaje projekt wyglądu do akceptacji.

| Część | Zakres | Status |
|---|---|---|
| 10A | Tabele meczów i składów, zapis z numerem zmiany, kto edytuje, reguły i testy. Bez zmian w aplikacji | gotowe (25.12.2026) |
| 10B | Po zalogowaniu drużyny i zawodnicy z bazy. Mecz korzysta z przeglądarki do 10C | gotowe (25.12.2026) |
| 10C | Zapis meczu w tle, stan wysyłania, przejęcie edycji i konflikty. Listę pozostałych meczów dodał etap 10D | gotowe (25.12.2026) |
| 10D | Lista meczów, otwieranie, nowy mecz obok poprzednich, usuwanie przez admina | gotowe (25.12.2026) |
| 10E | Kopia zapasowa do pliku i sprawdzone odtworzenie. Najpierw funkcje bazy, potem ekran, w osobnych pull requestach | gotowe (25.12.2026) |
| 10F | Przeniesienie dwóch prawdziwych drużyn z przeglądarki (bez meczów) i próba odtworzenia całej bazy z kopii, w wycofanej operacji. Drużyna testowa zostaje do prób | gotowe (25.12.2026) |

Działanie gotowych części opisuje `KONCEPCJA.md`, punkt 10.4, a ograniczenia `STAN.md`.

Próbę na całym meczu autor uznał za zaliczoną po zarejestrowaniu całego seta (25.12.2026). Poprawki rejestrowania robimy na bieżąco.

**Etap 11. Udostępnienie do oglądania**

Plan, decyzje i projekt wyglądu zaakceptowane przez autora 25.12.2026. Projekt: https://claude.ai/artifact/Ax3dfCUkaARGRDxBwEuJZR. Zasady: `BAZA.md`, punkt 1.

| Krok | Zakres | Status |
|---|---|---|
| 1 | Projekt wyglądu, razem z 11B | gotowe (25.12.2026) |
| 2 | Tabela linków, odczyt przez link i testy dostępu. Bez zmian w aplikacji | gotowe (25.12.2026) |
| 3 | Ekrany admina i statystyka: link, udostępnianie meczu, ukrywanie zawodnika | gotowe (25.12.2026) |
| 4 | Strona oglądającego: mecze i statystyki, na telefonie i laptopie. Do tego przycisk „Zobacz jako oglądający” przy linku | gotowe (25.12.2026) |
| 5 | Publikacja na Cloudflare Workers, blokada wyszukiwarek, tytuł i język strony, publiczny adres | gotowe (25.12.2026), sprawdzone przez autora na prawdziwym telefonie |
| 6 | Próba na drużynie testowej i rozesłanie linków | próba gotowa (25.12.2026); linki do prawdziwych drużyn odłożone przez autora, aż będzie czym się podzielić |
| 11B | Film i lista akcji | gotowe (25.12.2026); zostało sprawdzenie filmu na prawdziwym telefonie |

Każdy krok to osobny pull request (nr 46–50). Działanie opisuje `KONCEPCJA.md`, punkt 10.7.

Przed wysłaniem linków do prawdziwych drużyn: uprzedzić zawodników, utworzyć link i udostępnić wybrane mecze.

Zasady filmu i listy akcji (11B):

- Na telefonie film oraz wybór seta, zawodnika i wyróżnionych akcji zostają u góry, a przewija się lista akcji. Nagłówek z wynikiem i przełącznik „Statystyki / Film i akcje” odjeżdżają.
- Kliknięcie akcji włącza film 5 sekund przed zapisanym czasem, a lista zostaje w tym samym miejscu.
- Gdy telefon jest trzymany poziomo, film nie jest przypięty, a kliknięcie akcji przewija stronę do niego.
- Na laptopie film zajmuje jak najwięcej miejsca: listy meczów nie ma (wraca się przyciskiem „Mecze”), a wąska lista akcji jest obok filmu i przewija się osobno. Film rośnie razem z oknem, ale zawsze mieści się w nim w całości.
- Filtr „Wyróżnione” działa na telefonie i laptopie i łączy się z wyborem seta i zawodnika. Pokazuje akcje oznaczone gwiazdką przy rejestrowaniu.

**Etap 12. Statystyki zaawansowane**

Wskaźniki i zasady zatwierdzone przez autora 26.12.2026: `KONCEPCJA.md`, punkt 11.1. Każdy krok to osobny pull request, scalany po zgodzie autora.

| Krok | Zakres | Status |
|---|---|---|
| 1 | Definicje, wzory i ograniczenia w dokumentacji. „Statystyki meczu” zmieniają nazwę na „Statystyki podstawowe” | gotowe (26.12.2026) |
| 2 | Projekt wyglądu statystyk zaawansowanych i wyboru strefy ataku. Wybór strefy ma być mały i nie może zasłaniać ani przesuwać przycisków rejestracji. Projekt: https://claude.ai/artifact/A8xbS2A5A39WtvqboGKvbv | gotowe (26.12.2026) |
| 3 | Liczenie z testami, bez ekranu i bez stref ataku (krok 5) | gotowe (26.12.2026) |
| 4 | Ekran: zawodnik, porównanie, drużyna, wiele meczów | gotowe (26.12.2026) |
| 5 | Strefa ataku i heatmapa, wersja 12 zapisu | gotowe (26.12.2026) |
| 6 | Strona dla oglądających: zakładki „Mecze” i „Statystyki zaawansowane”. Migracja bazy okazała się niepotrzebna | gotowe (26.12.2026) |
| 7 | Rozkład wystaw w sekcji „Rozegranie”: do kogo, w jakiej sytuacji i rotacji, z przejściem do filmu. Projekt: https://claude.ai/artifact/GLJKBokPDgL1QThU3bNZk2 | gotowe (26.12.2026) |
| 8 | Strefa przyjęcia i boisko z jakością przyjęć w sekcji „Przyjęcie”, wersja 13 zapisu. Projekt: https://claude.ai/artifact/5uoawfZJ7JdVT6rmjddmmD | gotowe (26.12.2026) |
| 9 | Statystyki jednego seta i „Set po secie” w każdej zakładce, bez zmian w zapisie i bazie. Projekt: https://claude.ai/artifact/QpTbeQHpKZXibmQHQjKinX | gotowe (26.12.2026) |

Tabela zdarzeń w bazie jest odłożona do czasu, gdy ekran zacznie zwalniać (`BAZA.md`, punkt 2).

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

### Zakończenie meczu i wygodniejszy start nowego
- **Status:** gotowe (27.12.2026)
- **Cel:** z menu od razu zaczyna się nowy mecz, a zakończony nie otwiera się przypadkiem.
- **Zasady:** `KONCEPCJA.md`, punkty 4.3, 9.8 i 10.5. Wersja 14 zapisu, bez zmian w bazie.
- **Gotowe, gdy:** kafelek pokazuje „Nowy mecz” zawsze, „Wróć do meczu” tylko przy meczu w toku, a zakończony mecz edytuje się przez „Przegląd meczów”.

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

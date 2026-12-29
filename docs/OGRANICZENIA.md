# VBStat: ograniczenia

Numery w nawiasach to punkty `KONCEPCJA.md`. Czytaj tylko sekcję, której dotyczy zadanie.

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
- Po odświeżeniu strony film zaczyna się od ostatniej zapisanej akcji z tego nagrania, a nie od miejsca, w którym stał. Bez zapisanych czasów rusza od początku.
- Autor sprawdził odtwarzacz na prawdziwym filmie (24.12.2026, Opera GX). Zachowanie podczas reklam nie jest opisane.

## Ograniczenia pracy z bazą
- Zamknięcie karty nie zwalnia meczu, więc na innym komputerze trzeba potwierdzić przejęcie edycji.
- Komputer, któremu odebrano edycję, dowiaduje się o tym dopiero przy następnym zapisie albo po powrocie do karty.
- Po pobraniu z bazy innej wersji meczu historia cofania jest pusta, a aplikacja o tym informuje (`BAZA.md`, punkt 3). Gdy mecz jest otwarty w kilku kartach, komunikat widać tylko w tej, która pobrała wersję.
- Mecz z osobą lub drużyną, której nie ma w bazie, nie wyśle się. Powód widać na ekranie „Dane meczu”, a zmiany zostają w przeglądarce.
- Plan Free nie robi kopii bazy, a aplikacja nie robi jej sama. Admin pobiera ją ręcznie.
- Przypomnienie o kopii w menu zna tylko kopie pobrane w tej przeglądarce, więc pojawi się także wtedy, gdy kopię zrobiono na innym komputerze. Bez internetu go nie ma.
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
- O nowej wersji strona dowiaduje się dopiero po powrocie do karty, najwyżej raz na 15 minut. Numerem wersji jest czas budowania, więc pasek pojawi się po każdej publikacji, także samej dokumentacji. Sama strona nigdy się nie odświeża.

## Ograniczenia pracy bez logowania
Dotyczy tylko wersji uruchomionej na własnym komputerze (`npm run dev`).
- Mecz i lista drużyn są tylko w tej przeglądarce i znikną po wyczyszczeniu jej danych, chyba że mecz wyeksportowano do pliku. Listy drużyn w pliku nie ma.
- Przeglądarka pamięta bieżący mecz i jedną kopię poprzedniego.

## Ograniczenia rozgrywek
- Rozgrywek nie da się usunąć w aplikacji. Można je zakończyć, a wtedy znikają z wyboru przy meczu.
- Bez logowania nie ma ich wyboru ani ekranu „Rozgrywki”.
- Zmiana nazwy nie poprawia kopii nazwy zapisanej w starszych meczach; ekrany pokazują nazwę z listy rozgrywek.
- U oglądających liczby obejmują tylko udostępnione mecze z zakresu linku, więc mogą się różnić od tych w aplikacji.
- Ekran „Rozgrywki” pobiera całe mecze, więc przy wielu meczach liczby pojawiają się po chwili.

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
- skuteczność bloku: bloku ominiętego i autu po bloku nie zapisujemy jako blok;
- skuteczność obrony: piłek, do których nikt nie miał szans dojść, nie zapisujemy, a „Błąd” nie mówi, czy chodziło o atak, czy freeball;
- skuteczność asekuracji: nieudana obciąża tylko atakującego;
- kierunek i miejsce upadku ataku i zagrywki;
- rodzaj ataku (kiwka, plas, tempo) i liczba blokujących;
- strefa obrony: z roli nie da się jej wiarygodnie odgadnąć;
- dokładne miejsce przyjęcia: znamy tylko strefę, za którą zawodnik odpowiadał, a zamiany miejsc trzeba wskazać ręcznie;
- rodzaj i strefa zagrywki przeciwnika oraz to, z czego zdobywał punkty;
- as przeciwnika bez dotknięcia piłki, gdy nie wiadomo, czyja była: zapisany jako „Punkt przeciwnika”, nie jest błędem przyjęcia żadnego zawodnika.

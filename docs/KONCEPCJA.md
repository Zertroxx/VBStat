VBStat — koncepcja aplikacji

1. Cel projektu

VBStat to aplikacja webowa do rejestrowania i analizowania statystyk siatkarskich własnej drużyny.

Głównym zastosowaniem jest analiza nagrań meczowych, przede wszystkim filmów z YouTube. Użytkownik ogląda nagranie i na bieżąco zapisuje poszczególne zagrania zawodników, tworząc szczegółowy dziennik zdarzeń meczowych.

Aplikacja ma zastąpić ręczne zapisywanie statystyk w arkuszach Google Sheets i ograniczyć czas potrzebny na późniejsze opracowywanie danych.

Główne założenia:

- szybkie i wygodne rejestrowanie zdarzeń podczas oglądania meczu;
- możliwie mało czynności wykonywanych przez użytkownika;
- automatyzacja obliczeń i grupowania danych;
- możliwość poprawiania błędów bez konieczności ponownego wprowadzania całej historii;
- gromadzenie danych w formie umożliwiającej późniejszą analizę indywidualną i zespołową.
- nie analizujemy drużyny przeciwnej
- aplikacja ma być darmowa w użytkowaniu i utrzymaniu
- baza danych będzie oparta o supabase wraz z rolami Admina, Statystyka z usprawnieniami do dodawania danych do bazy, oraz obserwatora do oglądania wyników i analiz


Aplikacja jest tworzona przede wszystkim z myślą o użytkowaniu na laptopie ale w przyszłości dostosujemy do oglądania danych na urządzeniu mobilnym

2. Główna filozofia rejestrowania danych

Podstawową jednostką statystyczną jest pojedyncze wykonanie zawodnika, a nie cała akcja siatkarska.

Przykładowo:

- zawodnik przyjmuje zagrywkę — zapisujemy przyjęcie;
- rozgrywający wystawia piłkę — zapisujemy rozegranie;
- zawodnik atakuje — zapisujemy atak;
- zawodnik wykonuje obronę po ataku przeciwnika — zapisujemy obronę.

Jedna akcja meczowa może więc zawierać kilka osobnych zdarzeń.

Aplikacja powinna rozróżniać:

- zdarzenie — pojedyncze wykonanie konkretnego zawodnika;
- akcję — grupę zdarzeń należących do jednej wymiany piłki.

Grupowanie zdarzeń ma ułatwiać późniejsze odtwarzanie przebiegu meczu i analizę poszczególnych akcji.

3. Rodzaje zdarzeń i ich wyniki

Podstawowy katalog zdarzeń:

Rodzaj zdarzenia| Możliwe wyniki
Atak| Punkt, Wybroniony, Zablokowany, Błąd
Zagrywka| As, Udana, Błąd
Przyjęcie| Perfekcyjne, Pozytywne, Negatywne, Błąd
Blok| Punkt, Wyblok, Bez efektu
Obrona| Obrona, Obrona do kontry, Błąd
Rozegranie| Pozytywne, Negatywne
Inne| Błąd siatki, Przekroczenie linii, Przebicie w aut, Błąd rotacji, Inne

Katalog stanowi podstawę rejestrowania zdarzeń. W przyszłości może być rozwijany, ale nowe kategorie powinny wynikać z rzeczywistych potrzeb analitycznych.

3.1. Zasady interpretacji zdarzeń

- Przyjęcie dotyczy przyjęcia zagrywki przeciwnika.
- Obrona piłki po ataku przeciwnika jest rejestrowana jako Obrona, a nie Przyjęcie.
- Zagrywka zawsze musi być przypisana do konkretnego zawodnika. Nie można zarejestrować zagrywki jako zdarzenia całej drużyny.
- To, czy zdarzenie przypisujemy zawodnikowi, czy drużynie, ustala się osobno dla poszczególnych akcji: dla całego rodzaju zdarzenia, a w razie potrzeby dla pojedynczego wyniku.

Obecne przypisanie:

Zdarzenie| Komu przypisujemy
Atak, Zagrywka, Przyjęcie, Blok, Obrona, Rozegranie| Zawodnik
Inne: Błąd siatki, Przekroczenie linii, Przebicie w aut, Inne| Zawodnik lub drużyna
Inne: Błąd rotacji| Drużyna

3.1.1. Definicje wyników

Atak:

- Punkt — atak bezpośrednio kończy wymianę punktem dla nas, także po odbiciu piłki od bloku lub obrońcy.
- Wybroniony — przeciwnik utrzymał piłkę w grze i wymiana trwa.
- Zablokowany — przeciwnik zdobył punkt blokiem.
- Błąd — atak w aut, w siatkę lub z naruszeniem przepisów; punkt dla przeciwnika.

Zagrywka:

- As — zagrywka bezpośrednio daje punkt: piłka wpada w boisko albo przeciwnik nie utrzymuje jej w grze po przyjęciu.
- Udana — piłka jest w grze, przeciwnik ją przyjął i wymiana trwa.
- Błąd — zagrywka w aut, w siatkę lub z naruszeniem przepisów; punkt dla przeciwnika.

Przyjęcie:

- Perfekcyjne — piłka dokładnie do rozgrywającego, dostępne są wszystkie warianty ataku.
- Pozytywne — piłka niedokładna, ale rozgrywający nadal ma do wyboru więcej niż jeden wariant ataku.
- Negatywne — piłka pozostaje w grze, ale wymusza jeden przewidywalny atak lub oddanie jej przeciwnikowi.
- Błąd — piłka nie została utrzymana w grze; punkt dla przeciwnika.

Blok:

- Punkt — blok bezpośrednio kończy wymianę punktem dla nas.
- Wyblok — blok spowolnił lub podbił piłkę i nasza drużyna może grać dalej.
- Bez efektu — blok nie pomógł drużynie, np. atak go ominął albo piłka wyszła po nim w aut.

Obrona:

- Obrona — piłka po ataku przeciwnika została podbita, ale nie udało się wyprowadzić kontrataku.
- Obrona do kontry — piłka została podbita tak, że drużyna mogła wyprowadzić kontratak.
- Błąd — zawodnik miał realną szansę obronić piłkę, ale nie utrzymał jej w grze.

Rozegranie:

- Pozytywne — wystawa pozwala atakującemu wykonać normalny atak.
- Negatywne — wystawa jest niedokładna i utrudnia lub uniemożliwia atak.

Inne:

- Błąd siatki — niedozwolone dotknięcie siatki.
- Przekroczenie linii — niedozwolone przejście linii, np. środkowej. Przekroczenie linii przy zagrywce lub ataku zapisujemy jako błąd tej zagrywki lub ataku.
- Przebicie w aut — piłka przebita w aut zagraniem, które nie było atakiem ani zagrywką.
- Błąd rotacji — nieprawidłowe ustawienie lub kolejność zagrywania. Dotyczy zawsze całej drużyny.
- Inne — zdarzenie, które nie pasuje do żadnej z pozostałych kategorii.

3.2. Dodatkowe informacje o ataku

Atak powinien umożliwiać zapisanie dodatkowego kontekstu, w szczególności rodzaju wystawy.

Ustalone rodzaje ataku:

- Atak po wystawie — atak po celowej wystawie, niezależnie od tego, kto ją wykonał. To wartość domyślna.
- Atak sytuacyjny — atak bez przygotowanej wystawy, np. z piłki przechodzącej lub przypadkowo odbitej.

Docelowo istotna jest również możliwość rozróżnienia jakości sytuacji, z której zawodnik atakował, np.:

- standardowa wystawa;
- dobra wystawa;
- wystawa niedokładna lub trudna, wymuszająca atak z gorszej pozycji.

Celem jest uzyskanie bardziej miarodajnej oceny skuteczności zawodnika. Nie każdy błąd atakującego powinien być interpretowany w oderwaniu od jakości rozegrania.

Szczegółowy model tych dodatkowych parametrów wymaga dalszego dopracowania.

4. Zawodnicy i skład drużyny

Aplikacja powinna rozróżniać pełną listę zawodników od składu aktywnego w konkretnym meczu.

Założenia:

- pełna lista zawodników jest edytowalna;
- zawodnik posiada numer na koszulce i nazwę wyświetlaną w aplikacji;
- w konkretnym meczu można wybrać zawodników aktywnych;
- użytkownik nie musi wybierać wszystkich zawodników z listy;
- przykładowo drużyna może mieć 14 zawodników w bazie, ale w danym meczu aktywnych będzie 8.

Wybór zawodników powinien być szybki i wygodny.

4.1. Wygląd kart zawodników

Zawodnicy powinni być prezentowani w formie klikalnych kart przypominających koszulki siatkarskie.

Przykład:

#16 Marek S.

Najważniejsze elementy:

- numer zawodnika;
- imię i nazwisko lub skrócona nazwa;
- wyraźne zaznaczenie aktualnie wybranego zawodnika.

Nazwa zawodnika powinna być bardziej czytelna niż numer.

Nie jest potrzebny dodatkowy komunikat tekstowy informujący, który zawodnik został wybrany — wystarczy wyróżnienie jego karty.

5. Interfejs rejestrowania zdarzeń

Główny ekran powinien być zoptymalizowany pod kątem pracy podczas oglądania meczu.

Docelowy układ:

Lewa część

- duży odtwarzacz wideo;
- przede wszystkim obsługa nagrań z YouTube;
- możliwość kontrolowania nagrania podczas rejestrowania zdarzeń.

Dolna część

- historia zarejestrowanych zdarzeń;
- oś czasu lub lista zdarzeń z oznaczeniami czasowymi;
- możliwość wyboru konkretnego zdarzenia z historii;
- grupowanie zdarzeń w akcje.

Historia powinna zajmować mniej więcej szerokość odtwarzacza.

Prawa część

- wybór zawodnika;
- wybór rodzaju zdarzenia;
- wybór wyniku;
- dodatkowe parametry zależne od rodzaju zdarzenia;
- informacje o aktualnej rotacji.

Interfejs powinien mieścić się na ekranie bez konieczności przewijania całej strony. Panele wyboru nie powinny być nieproporcjonalnie wysokie względem odtwarzacza.

6. Szybkość obsługi i ergonomia

Rejestrowanie zdarzeń musi być możliwie szybkie.

Założenia:

- po zapisaniu zdarzenia formularz powinien się resetować;
- użytkownik powinien móc szybko wybrać kolejnego zawodnika i kolejne zdarzenie;
- obsługa powinna być możliwa zarówno myszą, jak i klawiaturą;
- docelowo mają być dostępne skróty klawiszowe, np. wybór pierwszego zawodnika klawiszem "1";
- użytkownik powinien móc szybko cofnąć ostatnie błędne zdarzenie za pomocą "Ctrl+Z".

Szczegółowa mapa skrótów klawiszowych zostanie ustalona później.

7. Historia zdarzeń i poprawianie błędów

Historia zdarzeń jest jednym z najważniejszych elementów aplikacji.

Użytkownik musi mieć możliwość:

- przeglądania zarejestrowanych zdarzeń;
- wybierania konkretnego zdarzenia;
- edytowania jego danych;
- usuwania zdarzeń;
- oznaczania zdarzeń jako ulubione.

Edycja powinna umożliwiać poprawienie zawodnika, rodzaju zdarzenia, wyniku i dodatkowych parametrów.

Usunięcie zdarzenia nie powinno powodować niespójności pozostałej historii.

Oznaczanie zdarzeń jako ulubione jest przydatne do późniejszej analizy, ale filtrowanie i rozbudowane wykorzystanie tej funkcji należy pozostawić na etap modułu analitycznego.

8. Akcje i grupowanie zdarzeń

Aplikacja powinna automatycznie grupować zdarzenia należące do jednej akcji.

Punktem odniesienia do rozpoczęcia nowej akcji są:

- zagrywka własnej drużyny;
- przyjęcie zagrywki przeciwnika.

Pozwala to rozdzielić kolejne wymiany i uporządkować historię meczu.

Grupowanie powinno być spójne z logiką siatkarską, a nie tylko z kolejnością kliknięć użytkownika.

9. Rotacje i konfiguracja rozpoczęcia seta

System rotacji jest rozwijany jako osobny element logiki aplikacji.

W przyszłości konfiguracja rozpoczęcia seta będzie częścią procesu rozpoczynania meczu. Już teraz należy jednak zaprojektować ją w taki sposób, aby nie była na stałe powiązana z jednym meczem lub jedną domyślną rotacją.

Każdy set może rozpoczynać się w innej rotacji.

9.1. Konfiguracja początkowa seta

Przed rozpoczęciem rejestrowania zdarzeń użytkownik powinien określić:

1. początkową rotację własnej drużyny — od P1 do P6;
2. czy własna drużyna rozpoczyna set zagrywką, czy przyjęciem.

Konfiguracja ta stanowi punkt odniesienia dla automatycznego wykrywania kolejnych rotacji.

9.2. Kolejność rotacji

Rotacje własnej drużyny zmieniają się w następującej kolejności:

P1 → P6 → P5 → P4 → P3 → P2 → P1

9.3. Automatyczne wykrywanie zmian rotacji

Podstawą automatycznego wykrywania rotacji jest zawodnik wykonujący zagrywkę.

Ustalone zasady:

- jeżeli set rozpoczyna się zagrywką własnej drużyny, pierwsza zarejestrowana zagrywka nie powoduje zmiany rotacji;
- jeżeli set rozpoczyna się przyjęciem, pierwsza zagrywka własnej drużyny oznacza przejście do kolejnej rotacji;
- przy kolejnych zagrywkach porównywany jest zawodnik zagrywający z zawodnikiem wykonującym poprzednią własną zagrywkę;
- jeżeli zagrywa ten sam zawodnik, rotacja pozostaje bez zmian;
- jeżeli zagrywa inny zawodnik, rotacja przesuwa się o jedną pozycję zgodnie z ustaloną kolejnością.

9.4. Korekta ręczna

Automatyczne wykrywanie jest podstawowym sposobem pracy, ale użytkownik musi mieć możliwość ręcznej korekty.

Przyczyną mogą być:

- brakujące fragmenty nagrania;
- pominięte zagrywki;
- nieciągłość materiału wideo;
- błędnie zarejestrowane zdarzenia.

W panelu rejestrowania powinien być widoczny aktualny numer rotacji oraz przyciski:

- "−" — poprzednia rotacja;
- "+" — następna rotacja.

Korekta ręczna powinna wpływać na dalsze automatyczne wyliczanie rotacji. System nie może po chwili automatycznie nadpisać poprawki użytkownika błędnym wyliczeniem.

Korekta ręczna dotyczy ostatnio zapisanego zdarzenia albo zdarzenia, które użytkownik właśnie edytuje.

9.5. Rotacja przypisana do zdarzeń

Każde zarejestrowane zdarzenie powinno przechowywać informację o rotacji, w której wystąpiło.

Korekta wcześniejszego zdarzenia lub rotacji powinna zachowywać spójność dalszej historii.

Zasady przeliczania historii:

- rotacja jest wyliczana z konfiguracji początkowej seta i kolejnych zdarzeń;
- edycja lub usunięcie zdarzenia zmienia automatycznie przypisane rotacje następujących po nim zdarzeń, aż do najbliższej korekty ręcznej;
- korekta ręczna zachowuje swoją wartość, a dalsze rotacje są liczone od niej;
- korekta ręczna tworzy punkt kontrolny (checkpoint), który przechowuje ustawioną rotację oraz ostatniego zagrywającego znanego w momencie korekty;
- pierwsza zagrywka za checkpointem jest porównywana z zagrywającym zapamiętanym w checkpoincie, więc zmiany przed nim nie wpływają na rotacje za nim;
- zmiana w jednym secie nie wpływa na rotacje w innych setach.

Przykład: użytkownik poprawia zagrywającego w zdarzeniu nr 10, a przy zdarzeniu nr 30 wcześniej ręcznie ustawił P4. Zmienić się mogą rotacje zdarzeń 10–29. Zdarzenie nr 30 zostaje w P4.

10. Dane i model przechowywania

Dane powinny być przechowywane w uporządkowanej strukturze, umożliwiającej późniejsze filtrowanie, agregowanie i analizowanie statystyk.

Docelowo podstawowe informacje będą obejmowały:

- identyfikator meczu;
- datę;
- przeciwnika;
- numer seta;
- zawodnika;
- rodzaj zdarzenia;
- wynik zdarzenia;
- dodatkowe parametry;
- czas w nagraniu;
- numer rotacji;
- informację o ulubionym zdarzeniu.

Istotne jest zachowanie relacji pomiędzy meczem, setem, zawodnikami, akcjami i pojedynczymi zdarzeniami.

Obecna aplikacja znajduje się na wcześniejszym etapie i nie ma jeszcze kompletnego systemu zarządzania meczami oraz setami. Nie należy jednak projektować aktualnych rozwiązań w sposób, który utrudni późniejsze dodanie tej hierarchii.

11. Przyszłe kierunki rozwoju

Poniższe funkcje są pomysłami na kolejne etapy projektu, a nie wymaganiami do natychmiastowej implementacji.

11.1. Moduł analityczny

- statystyki indywidualne zawodników;
- statystyki całej drużyny;
- analiza skuteczności poszczególnych elementów;
- analiza wyników w podziale na rotacje;
- filtrowanie zdarzeń, w tym oznaczonych jako ulubione;
- porównywanie zawodników i meczów.

11.2. Zarządzanie meczami

- tworzenie i rozpoczynanie meczów;
- zarządzanie setami;
- osobna konfiguracja początkowa każdego seta;
- przypisywanie składu do meczu;
- zapisywanie wyniku meczu i poszczególnych setów.

11.3. Integracja z danymi zewnętrznymi

- możliwość przechowywania danych w Google Drive lub innym rozwiązaniu chmurowym;
- eksport danych do Google Sheets;
- automatyczne przygotowywanie zestawień dla drużyny;
- możliwość przenoszenia aplikacji i danych na inny komputer.

11.4. Obsługa nagrań

- integracja z YouTube;
- automatyczne pobieranie czasu zdarzenia z aktualnej pozycji filmu;
- w przyszłości obsługa innych źródeł nagrań, nie tylko YouTube.

11.5. Rozbudowa aplikacji

- dodatkowe zakładki i moduły;
- wygodniejsze zarządzanie zawodnikami;
- bardziej zaawansowane narzędzia do analizy nagrań;
- dalsza automatyzacja rejestrowania zdarzeń.

12. Zasady projektowe

Podczas rozwoju VBStat należy przestrzegać następujących zasad:

1. Logika siatkarska jest nadrzędna. Aplikacja ma odzwierciedlać rzeczywisty przebieg gry i sposób interpretacji zdarzeń.
2. Szybkość obsługi jest kluczowa. Rejestrowanie zdarzeń nie może odciągać uwagi od oglądania meczu.
3. Automatyzacja z możliwością korekty. System powinien sam wykonywać powtarzalne czynności, ale użytkownik musi zachować kontrolę.
4. Spójność danych. Edycja lub usunięcie wcześniejszego zdarzenia nie może pozostawiać błędnych zależności w historii.
5. Rozwój etapami. Nie należy implementować wszystkich przyszłych funkcji od razu.
6. Przygotowanie na rozbudowę. Aktualne rozwiązania powinny umożliwiać późniejsze dodanie zarządzania meczami, setami, bazą danych i modułem analitycznym.
7. Brak samowolnych zmian koncepcji. Jeżeli implementacja wymaga zmiany wcześniej ustalonych zasad, należy najpierw przedstawić problem i możliwe rozwiązania użytkownikowi.

---

13. Podział na stan obecny i przyszłość

Dokument opisuje docelową koncepcję aplikacji, a nie listę funkcji już zaimplementowanych.

Aktualny stan techniczny i lista ukończonych funkcji powinny być prowadzone osobno w "docs/STAN.md".

Konkretne zadania programistyczne, kryteria akceptacji i ograniczenia bieżących prac powinny znajdować się w "docs/ZADANIA.md".

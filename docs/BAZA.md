# VBStat: baza danych, dostęp i zapis

Zasady zatwierdzone przez autora 24.12.2026 jako podstawa pracy z Supabase, z dostępem zmienionym 25.12.2026. **Po zalogowaniu aplikacja używa bazy do drużyn i meczów (etapy 9–10F), a oglądający czytają ją przez link (etap 11).** Bez logowania wszystko jest tylko w przeglądarce, i to wyłącznie w wersji uruchomionej na własnym komputerze. Tabele i reguły dostępu są w projekcie Supabase i w `supabase/migrations/`. Etapy są w `ZADANIA.md`, a zasady siatkarskie w `KONCEPCJA.md`.

## 1. Role i dostęp

Zmienione przez autora 25.12.2026: oglądający nie mają kont, tylko link do drużyny. Dzięki temu aplikacja nie zbiera ich danych.

Admin ma rolę globalną, w całej aplikacji. Statystyk ma dostęp tylko do drużyn, które przypisał mu admin. Oglądający nie jest rolą: to każdy, kto ma aktualny link do drużyny.

| Co można zrobić | Admin | Statystyk | Osoba z linkiem | Bez linku i konta |
|---|---|---|---|---|
| Oglądać mecze i statystyki | wszystkie | swoich drużyn | udostępnione mecze jednej drużyny | nie |
| Rejestrować i poprawiać mecze | wszystkie | swoich drużyn | nie | nie |
| Udostępnić mecz oglądającym i to cofnąć | wszystkie | swoich drużyn | nie | nie |
| Utworzyć, wymienić lub wyłączyć link do drużyny | tak | nie | nie | nie |
| Zmieniać skład, numery i okresy | wszystkie | swoich drużyn | nie | nie |
| Dodawać, zmieniać i kończyć rozgrywki (usuwa tylko admin) | wszystkie | swoich drużyn | nie | nie |
| Zmienić nazwę zawodnika lub go zarchiwizować | tak | tylko gdy należy wyłącznie do jego drużyn | nie | nie |
| Ukryć zawodnika przed oglądającymi | tak | nie | nie | nie |
| Tworzyć i archiwizować drużyny | tak | nie | nie | nie |
| Usuwać na stałe, także mecze | tak, jeśli nic na to nie wskazuje | nie | nie | nie |
| Przypisywać statystyków do drużyn | tak | nie | nie | nie |

Nazwa i archiwizacja zawodnika są wspólne dla wszystkich drużyn. Dlatego osobę, która należy lub należała też do drużyny spoza dostępu statystyka, zmienia tylko admin.

Statystyk poprawia i usuwa zbędne okresy, ale ostatniego okresu osoby w drużynie nie usunie. Odejście z drużyny to data końca. Istniejącą osobę z drużyny, do której nie ma dostępu, przypisuje admin, bo statystyk jej nie widzi.

### Logowanie
- Konta mają tylko admin i statystycy: e-mail i hasło. Logowania przez Google nie ma.
- Konta zakłada ręcznie admin w panelu Supabase. Rejestracja jest wyłączona (sprawdzone 25.12.2026).
- Samo konto nie daje żadnych uprawnień, dopóki admin nie przypisze mu drużyny.
- Pod publicznym adresem trzeba się raz zalogować. Potem brak internetu i wygaśnięcie logowania nie przerywają rejestrowania, a informacja czeka w menu.
- Aplikacja pamięta logowanie po zamknięciu przeglądarki. Brak internetu to nie wylogowanie.
- Wylogowanie dotyczy tylko tej przeglądarki i nie usuwa z niej meczów ani drużyn.
- Zapomnianym hasłem zajmuje się admin w panelu Supabase. Aplikacja go nie odzyskuje.
- Pod publicznym adresem osoba bez linku i logowania widzi tylko ekran logowania. Praca bez logowania zostaje w wersji uruchamianej na własnym komputerze (decyzja autora, 25.12.2026).
- **Pierwszy admin** jest ustawiany raz, ręcznie, przez autora w panelu Supabase, dla wskazanego konta. Aplikacja nie ma takiej funkcji, a pierwsza zalogowana osoba nie zostaje adminem automatycznie. Kolejnych adminów nadaje admin, a ostatniego nie da się usunąć.
- Klucz publiczny bazy jest widoczny w aplikacji (`src/database/project.ts`). Klucza tajnego nie wolno umieszczać w kodzie. Danych chronią reguły w bazie (RLS), a nie ukrycie strony lub przycisków.

### Link do drużyny
- Drużyna ma najwyżej jeden aktywny link z długim, losowym kodem. Nie da się go odgadnąć ani wyliczyć z ID drużyny.
- Nowy link od razu wyłącza poprzedni. Link można też wyłączyć bez tworzenia nowego.
- Link może mieć zakres dat, np. sezon.
- Każdy z linkiem widzi to samo, a link można przesłać dalej. Odcięcie jednej osoby oznacza nowy link dla pozostałych.
- Osoba z dwóch drużyn dostaje dwa linki.
- Link daje tylko odczyt. Bez poprawnego kodu baza nie zwraca niczego, także listy drużyn.
- Strona jest oznaczona tak, żeby wyszukiwarki jej nie pokazywały.
- Podgląd to osobna, lekka strona. Kod jest w adresie po znaku `#`, więc przeglądarka nie wysyła go do serwera strony.
- Zły, wyłączony i zastąpiony kod dają tę samą odpowiedź.
- Kod widzi tylko admin. Statystyk widzi zakres dat, żeby wiedzieć, których udostępnionych meczów link nie obejmuje.

Przez link widać mecz, gdy:

1. należy do tej drużyny;
2. jest udostępniony;
3. jego data mieści się w zakresie linku, razem z pierwszym i ostatnim dniem. Gdy link ma zakres, mecz bez daty nie jest widoczny.

Mecz w toku też można udostępnić. Późniejsze poprawki oglądający widzą po odświeżeniu.

Okres przynależności zawodnika nie wpływa na to, co widać. Data „Od” służy tylko do składu.

### Dane zawodników
- Zapisujemy tylko nazwę i numer, bez dat urodzenia, kontaktów i innych danych. Zalecane są ksywki lub same imiona.
- Drużyna powinna wiedzieć o statystykach i zgadzać się na ich udostępnienie. Osób niepełnoletnich w drużynach nie ma i nie będzie.
- Na prośbę zawodnika admin ukrywa go przed oglądającymi, także w starych meczach. Baza nie wysyła wtedy jego nazwy i numeru, a zapisany mecz się nie zmienia. Oglądający widzą wiersz „Zawodnik ukryty” z jego liczbami, więc koledzy mogą się domyślić, kto to.

### Nagrania
- Film i listę akcji z klikanymi czasami włącza admin osobno dla każdej drużyny. Na początku są wyłączone i oglądający widzą same statystyki.
- Dopóki nagrania są wyłączone, baza nie wysyła linków do filmów, czasów ani wyróżnień. Adresu usuniętego nagrania nie wysyła nigdy.
- Przebieg akcji jest wysyłany zawsze, bo z niego strona liczy statystyki. Osoba techniczna może go więc odczytać.
- Film „niepubliczny” na YouTube zadziała, a „prywatny” nie.
- Wymiana linku do drużyny nie chroni filmu: kto zna jego adres na YouTube, nadal go obejrzy.

### Publikacja
- Adres: https://vbstat.vbstat-app.workers.dev (Cloudflare Workers, plan Free, same pliki strony bez kodu na serwerze). Podgląd dla oglądających: `/ogladaj#kod`.
- **Scalenie do `main` od razu publikuje nową wersję** (decyzja autora, 25.12.2026). Inne gałęzie nie mają publicznych podglądów, bo niesprawdzona wersja łączyłaby się z prawdziwą bazą.
- Zmiana wymagająca bazy: najpierw migracja, potem scalenie ekranu, który z niej korzysta.
- Konfiguracja jest w `wrangler.jsonc`, a nagłówki stron (blokada wyszukiwarek i osadzania na obcych stronach) w `public/_headers`.
- Adresu nie wolno zmieniać bez potrzeby: rozesłane linki przestałyby działać. Jest zapisany w `PUBLIC_ADDRESS` (`src/database/project.ts`).
- Wersja uruchomiona przez `npm run dev` korzysta z tej samej bazy, a dodatkowo pozwala pracować bez logowania.

## 2. Tabele

| Tabela | Co zawiera |
|---|---|
| Drużyny | ID, nazwa, archiwum |
| Zawodnicy | ID, nazwa, archiwum, czy ukryty przed oglądającymi |
| Przynależność | zawodnik, drużyna, numer, od, do |
| Mecze | ID, drużyna, rozgrywki, data, przeciwnik, wersja formatu, wersja reguł, numer zmiany, udostępnienie, kto edytuje, dokument meczu |
| Rozgrywki (`competitions`) | ID, drużyna, nazwa, czy zakończone |
| Skład meczu | mecz, zawodnik, nazwa i numer z dnia meczu, czy w składzie |
| Konta | konto, czy admin |
| Dostęp statystyków | konto, drużyna |
| Linki do drużyn (`team_links`) | drużyna, kod, czy aktywny, opcjonalnie od i do, czy pokazywać nagrania |

- **Dokument meczu** ma tę samą budowę co plik meczu: stałe ID, kolejność wpisów na liście, wersję formatu i wersję reguł. Nie zawiera historii cofania.
- **Tabela zdarzeń do analiz** jest odłożona (26.12.2026): jeden mecz to ok. 110 KB i kilka milisekund liczenia, więc na razie aplikacja liczy z dokumentów meczów. Tabela powstanie, gdy ekran zacznie zwalniać. Jeden wiersz to jedno zagranie z kontekstem: mecz, set, zawodnik, rola, rodzaj akcji, wynik, rotacja, kto zagrywał, stan punktowy, punkt i czas nagrania. Baza filtruje i sumuje wiersze, a aplikacja liczy z nich procenty i wskaźniki.
- **Rotacje, punkty i wynik** nadal liczy tylko `domain/replay.ts`. Tabela zdarzeń jest kopią do odczytu, którą da się w każdej chwili odtworzyć z dokumentów, także dla starych meczów.
- **Rozgrywki** (ligi i turnieje) należą do jednej drużyny. Mecz ma najwyżej jedne i wskazuje je w dokumencie (`match.competition`: ID i nazwa), a kolumna `competition_id` wynika z dokumentu. Baza nie przyjmie rozgrywek, których nie ma albo które należą do innej drużyny, i nie usunie rozgrywek z meczami. Rozgrywki dodaje się i wybiera w „Nowy mecz” i „Dane meczu”, a zmienia nazwę i kończy na ekranie „Rozgrywki”.
- **Skład meczu** baza uzupełnia z dokumentu w tym samym zapisie, więc nie może się z nim rozjechać. Nazwy i numery pozostają z dnia meczu, a statystyki z wielu meczów łączy ID zawodnika.
- **Pilnuje baza, nie tylko aplikacja:** okresy jednej osoby w drużynie nie nakładają się, a zawodnika lub drużyny z jakimkolwiek meczem nie da się usunąć.
- **Odczyt przez link** dają tylko funkcje `shared_team` (nazwa drużyny i lista meczów, przy każdym rozgrywki i czy jest zakończony) i `shared_match` (jeden mecz). Osoba z linkiem nie ma dostępu do żadnej tabeli.
- **Oczyszczony mecz:** funkcja `private.viewer_document` wymienia pola meczu i seta z nazwy. Nowe pole nie wyjdzie więc przez przypadek, ale po zmianie formatu zapisu trzeba ją uzupełnić nową migracją. Przypomni o tym test.
- **Oznaczenie wersji** (`version`) zmienia się przy każdej zmianie widocznej przez link. Niezmienionego meczu baza nie wysyła ponownie.
- **Linkiem zarządzają** funkcje `team_link_code`, `renew_team_link` i `disable_team_link`, tylko dla admina.
- **Lista meczów** to widok `match_list` do samego odczytu: dane meczu, stan i wyniki setów oraz kto edytuje, bez dokumentu. Obowiązują w nim te same reguły dostępu co w tabeli meczów. Wyniku seta w toku nie ma, bo liczy go tylko aplikacja.

### Budowa bazy w repozytorium
- Bazę opisują pliki w `supabase/migrations/`, wykonywane po kolei. Pliku już wykonanego w projekcie Supabase nie zmieniamy: poprawka to nowy plik. Po wykonaniu migracji nazwa pliku ma mieć numer z listy migracji Supabase.
- Zmianę w projekcie Supabase wykonujemy dopiero po scaleniu pull requestu i za zgodą autora.
- Baza jest jedna dla wszystkich gałęzi. Dlatego zmiana bazy i zmiana aplikacji to osobne pull requesty: najpierw baza, potem korzystający z niej ekran. Zmiana bazy musi działać także z aplikacją z `main`, więc dodaje, a nie usuwa ani nie zmienia nazw.
- Nowe tabele i funkcje są domyślnie zamknięte. Każda migracja sama nadaje uprawnienia i włącza reguły.
- Konto w tabeli kont powstaje samo po założeniu go w panelu i nie daje uprawnień. Adres e-mail zostaje tylko w systemie logowania.

### Dane testowe
- W bazie są prawdziwe składy TSunami i Kremówek, przeniesione w etapie 10F (wtedy bez meczów). Pierwszy prawdziwy mecz to TSunami z Krewetami.
- Ręczne próby robimy tylko w drużynie „TESTOWA DRUŻYNA”, z wymyślonymi zawodnikami. Prawdziwych osób tam nie dodajemy, bo statystyki łączy ID zawodnika.
- Testy automatyczne działają na tymczasowej bazie w pamięci komputera i nie łączą się z projektem Supabase.
- Drużyna testowa nie chroni przed błędem w budowie bazy. W razie potrzeby można założyć drugi darmowy projekt do prób.

### Usuwanie
- Mecz usuwa na stałe tylko admin, z listy meczów, po potwierdzeniu i propozycji zapisania go do pliku. Wymaga to internetu.
- Mecz otwarty na innym komputerze też można usunąć, po ostrzeżeniu. Blokada przeszkadzałaby, bo zamknięcie karty nie zwalnia meczu.
- Kolejność: najpierw mecze, potem drużyna i zawodnicy.
- Plan Free nie robi kopii, więc usunięcia nie da się cofnąć bez własnej kopii.

## 3. Zapis i konflikty

- **Logowanie a dane.** Po zalogowaniu aplikacja pokazuje dane z bazy, a bez logowania tylko te z przeglądarki. Nie mieszają się. Mecz nagrany bez logowania można potem świadomie wysłać.
- **Drużyny i zawodników** zmienia się tylko z internetem. Bez niego są widoczne, a rejestrowanie działa. Do bazy trafiają same różnice, po kolei. Gdy zapis się urwie, aplikacja mówi, że część zmian mogła już wejść, i pokazuje stan z bazy.
- **Kopia drużyn** do oglądania bez internetu należy do zalogowanej osoby i znika po wylogowaniu.
- **Mecz wysyła się** ok. 3 sekundy po ostatniej zmianie, a przy wyjściu z karty od razu. Po niepowodzeniu aplikacja próbuje co 30 sekund i po powrocie internetu.
- **Zajęcie meczu:** aplikacja zajmuje go po otwarciu ekranu meczu, a zwalnia po powrocie do menu, rozpoczęciu innego meczu i wylogowaniu. Zamknięcie karty go nie zwalnia, więc inny komputer zapyta o przejęcie.
- **Po przejęciu edycji meczu** rejestrowanie na pierwszym komputerze się zatrzymuje, żeby nie powstały dwie wersje. Dowiaduje się o tym przy następnym zapisie albo po powrocie do karty.
- **Odrzucona wersja meczu** przy konflikcie sama pobiera się do pliku. Decyzję można odłożyć, ale do tego czasu tego meczu nie da się rejestrować.
- **Plik ze starszą wersją meczu** nie nadpisze bazy: aplikacja zapyta, która wersja ma zostać.
- **Mecz usunięty z bazy** nie wraca sam. Można go świadomie zapisać ponownie.
- **Nowy komputer** zaczyna od meczu, który ostatnio zmieniono. Pozostałe są na liście meczów.
- **Wygaśnięcie logowania** niczego nie przerywa. Zmiany czekają w przeglądarce na ponowne zalogowanie.
- **Po wylogowaniu** w przeglądarce zostają tylko niewysłane mecze tej osoby. Nie widać ich, dopóki się nie zaloguje.
- **Podgląd meczu edytowanego przez kogoś innego** to na razie tylko statystyki.
- **Otwarcie meczu z listy** używa kopii z tej przeglądarki, jeśli jest, a potem sprawdza, czy w bazie nie ma nowszej wersji. Pozostałe mecze pobiera. Same statystyki nie zajmują meczu.
- **Mecze bez internetu:** dostępny jest ostatnio otwarty mecz i te, które czekają na wysłanie. Pozostałe wracają razem z połączeniem.
- **Najpierw lokalnie.** Każda zmiana trafia od razu do przeglądarki, a dopiero potem do bazy. Aplikacja pokazuje, czy coś czeka na wysłanie.
- **Brak internetu** nie przerywa rejestrowania. Zmiany zostają w przeglądarce i są wysyłane po powrocie połączenia.
- **Jedna osoba edytuje mecz**, pozostali mają podgląd. Przejęcie edycji wymaga świadomego potwierdzenia. Osoba, której odebrano edycję, zachowuje niewysłane zmiany u siebie.
- **Od pierwszego dnia.** Kontrola wersji i ochrona przed nadpisaniem działają od uruchomienia zapisu do bazy, a nie są dodawane później.
- **Numer zmiany.** Zapis podaje wersję, na której powstał. Gdy w bazie jest już nowsza, baza go odrzuca.
- **Konflikt.** Aplikacja niczego nie scala ani nie nadpisuje sama. Zachowuje lokalną wersję jako osobną kopię, pokazuje obie (data zapisu, sety, zdarzenia) i pozwala zostawić wersję z bazy, świadomie zapisać lokalną albo pobrać ją do pliku.
- **W bazie** mecz zapisuje tylko funkcja `save_match`. Odpowiada: numerem zmiany, `PT409` (jest nowsza wersja), `PT423` (edytuje ktoś inny) albo `PT404` (mecz usunięto). Ten sam zapis wysłany ponownie nie jest konfliktem.
- **Kto edytuje** oznacza przeglądarkę, a nie tylko konto, bo jedna osoba może pracować na dwóch komputerach.
- **Skład** może zawierać tylko osoby, które są już w bazie. Statystyk dodaje osoby ze swoich drużyn.
- **Cofanie** zostaje na komputerze osoby, która wprowadzała dane. Działa tylko wtedy, gdy zapamiętana historia pasuje do aktualnej wersji meczu. W przeciwnym razie aplikacja ją czyści i o tym informuje. Cofnięcie jest zwykłą nową zmianą, więc też nie nadpisze nowszych danych.

## 4. Przeniesienie danych z przeglądarki

Wykonane w etapie 10F (25.12.2026): do bazy trafiły drużyny z zawodnikami i okresami, bez meczów. Ekran „Kopia zapasowa” nadal proponuje adminowi przenieść drużyny z przeglądarki, których nie ma w bazie (bez drużyn z archiwum i niezmienionej drużyny początkowej). Używa do tego odtwarzania kopii (punkt 5), więc niczego nie nadpisuje.

Nic nie jest scalane automatycznie po nazwach. Łączenie dwóch wpisów tej samej osoby to osobna decyzja na później.

## 5. Kopia zapasowa

Plan Free nie robi automatycznych kopii, dlatego:

- admin może pobrać jednym przyciskiem plik ze wszystkimi drużynami, rozgrywkami, zawodnikami, okresami, meczami i nadanym dostępem;
- z takiego pliku da się odtworzyć dane w pustej bazie, a w niepustej dodać to, czego brakuje;
- odtworzenie jest sprawdzane testem: dane po pobraniu i wczytaniu muszą być takie same;
- plik zawiera dane osób, więc nie wolno wysyłać go do repozytorium;
- gdy od ostatniej kopii z tej przeglądarki minęło ponad 7 dni (albo jej nie było), a w bazie są nowsze zmiany meczów, menu przypomina o tym adminowi.

Zasady odtwarzania (zatwierdzone przez autora 25.12.2026):

- **Tylko dodaje.** O tym, czy dana rzecz jest już w bazie, decyduje ID. Brakujące dane są dodawane, takie same pomijane, a różniące się zostają w wersji z bazy i trafiają na listę różnic. Aplikacja nie pozwala wybrać między wersjami (decyzja autora, 25.12.2026). Danych, których nie ma w kopii, odtworzenie nie rusza.
- **Mecz jest całością.** Akcje z dwóch wersji nie są łączone. Inne udostępnienie meczu też jest różnicą.
- **Wraca też to, co usunięto celowo** po zrobieniu kopii. Dlatego przed zapisem admin widzi listę i ją potwierdza.
- **Okres gry** wpisany od nowa z tymi samymi danymi liczy się jako ten sam, a nakładający się na inny okres tej osoby w drużynie jest różnicą.
- **Wszystko albo nic.** Błąd w trakcie cofa całe odtworzenie.
- **Numer zmiany** odtworzonego meczu jest wyższy niż każdy wcześniejszy, żeby stara wersja z innej przeglądarki nie nadpisała go bez pytania.
- **Kont, adresów e-mail i roli admina** w kopii nie ma. Przypisanie statystyka wraca tylko wtedy, gdy jego konto istnieje. Nie ma też informacji, kto zmieniał mecz ostatnio, ani linków do drużyn, bo plik dawałby działający dostęp. Po odtworzeniu tworzy się nowe linki.
- **W bazie** robią to funkcje `export_backup` i `restore_backup`, dostępne tylko dla admina. Druga bez zgody na zapis (`apply`) tylko sprawdza, co by się stało. Kopia ma własny numer wersji (`backupVersion`). Nowa tabela lub kolumna z danymi musi trafić także do kopii.

## 6. Testy uprawnień

Testy sprawdzają bezpośrednio bazę, z pominięciem interfejsu. Przypadki dozwolone i zabronione:

- bez logowania i linku oraz po zalogowaniu kontem bez przypisanej drużyny: brak danych;
- próba samodzielnego założenia konta: odrzucona;
- statystyk: brak dostępu do innych drużyn, usuwania, tworzenia linków, przypisywania drużyn i zmiany nazwy osoby, która należy też do innej drużyny;
- link: zły kod, link wyłączony i zastąpiony nowym, mecz innej drużyny, mecz nieudostępniony, cofnięte udostępnienie;
- link z zakresem dat: mecz bez daty, dzień przed zakresem, pierwszy i ostatni dzień, dzień po zakresie;
- link: brak zapisu, linków do nagrań i nazw ukrytych zawodników;
- nikt poza adminem nie zmienia uprawnień;
- zapis ze starym numerem zmiany jest odrzucany.

## 7. Koszt 0 zł

- Zmiany są wysyłane zbiorczo po krótkiej przerwie w pracy, a nie po każdym kliknięciu, i tylko wtedy, gdy coś się zmieniło.
- Lista meczów pobiera same nagłówki. Cały mecz pobieramy po otwarciu i ponownie tylko wtedy, gdy zmienił się jego numer zmiany.
- W bazie nie ma filmów ani historii cofania. Mecz z 720 zdarzeniami zajmuje bez niej ok. 0,15 MB.
- Projekt z małym ruchem przez 7 dni może zostać wstrzymany. Wznawia go admin w panelu Supabase, a rejestrowanie działa w tym czasie lokalnie. Linki do drużyn wtedy nie działają, a oglądający widzą „Chwilowo niedostępne”. Automatycznego podtrzymywania na razie nie ma.
- Limity planu Free sprawdzone 25.12.2026: 500 MB bazy i 5 GB transferu miesięcznie. Mogą się zmienić, więc warto je sprawdzać przy większych zmianach.
- Publikacja na Cloudflare Workers jest darmowa: wysyłane są tylko gotowe pliki strony. Film leci prosto z YouTube.

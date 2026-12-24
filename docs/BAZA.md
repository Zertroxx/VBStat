# VBStat: baza danych, dostęp i zapis

Zasady zatwierdzone przez autora 24.12.2026 jako podstawa pracy z Supabase. **Aplikacja nie łączy się jeszcze z bazą.** Etapy są w `ZADANIA.md`, a zasady siatkarskie w `KONCEPCJA.md`.

## 1. Role i dostęp

Admin ma rolę globalną, w całej aplikacji. Statystyk i Obserwator mają role drużynowe, nadawane przez admina osobno w każdej drużynie.

| Co można zrobić | Admin | Statystyk | Obserwator | Bez konta |
|---|---|---|---|---|
| Oglądać mecze i analizy | wszystkie | swoich drużyn | udostępnione, w granicach swojego dostępu | nie |
| Rejestrować i poprawiać mecze | wszystkie | swoich drużyn | nie | nie |
| Udostępnić mecz obserwatorom i to cofnąć | wszystkie | swoich drużyn | nie | nie |
| Zmieniać skład, numery i okresy | wszystkie | swoich drużyn | nie | nie |
| Zmienić nazwę zawodnika lub go zarchiwizować | tak | tylko gdy należy wyłącznie do jego drużyn | nie | nie |
| Tworzyć i archiwizować drużyny | tak | nie | nie | nie |
| Usuwać na stałe | tak, jeśli nic na to nie wskazuje | nie | nie | nie |
| Nadawać dostęp | tak | nie | nie | nie |

Nazwa i archiwizacja zawodnika są wspólne dla wszystkich drużyn. Dlatego osobę, która należy też do drużyny spoza dostępu statystyka, zmienia tylko admin.

### Logowanie
- Logowanie kontem Google. Samo zalogowanie nie daje żadnych uprawnień: konto musi zatwierdzić admin.
- Na start nic nie jest dostępne bez konta.
- Klucz publiczny bazy jest widoczny w aplikacji. Danych chronią reguły w bazie (RLS), a nie ukrycie strony lub przycisków.

### Co widzi obserwator
Mecz jest widoczny tylko wtedy, gdy spełnia wszystkie warunki:

1. jest udostępniony obserwatorom;
2. ma datę;
3. data mieści się w okresie dostępu do tej drużyny, razem z pierwszym i ostatnim dniem.

Okres dostępu pochodzi z jednego z dwóch źródeł:

- **Zawodnik:** konto jest połączone z zawodnikiem, a dostęp wynika z jego okresów w drużynie. Okres bez daty „Od” nie daje dostępu. Pusta data jest nadal dozwolona w składzie, a aplikacja powinna pokazać adminowi, komu brakuje jej do dostępu.
- **Dostęp ręczny:** dla trenera, rodzica i innych osób, opcjonalnie z datą początku i końca. Tu brak dat oznacza dostęp bez ograniczenia, bo admin nadaje go świadomie.

Obserwator widzi cały mecz drużyny, także statystyki pozostałych zawodników i mecze, w których sam nie grał.

## 2. Tabele

| Tabela | Co zawiera |
|---|---|
| Drużyny | ID, nazwa, archiwum |
| Zawodnicy | ID, nazwa, archiwum |
| Przynależność | zawodnik, drużyna, numer, od, do |
| Mecze | ID, drużyna, data, przeciwnik, wersja formatu, wersja reguł, numer zmiany, udostępnienie, kto edytuje, dokument meczu |
| Skład meczu | mecz, zawodnik, nazwa i numer z dnia meczu, czy w składzie |
| Konta | konto, czy zatwierdzone, czy admin, z którym zawodnikiem połączone |
| Dostęp do drużyn | konto, drużyna, rola, opcjonalnie od i do |

- **Dokument meczu** ma tę samą budowę co plik meczu: stałe ID, kolejność wpisów na liście, wersję formatu i wersję reguł. Nie zawiera historii cofania.
- **Późniejsze analizy SQL:** dokument jest zapisany jako dane, które baza potrafi czytać (JSONB). Każde zdarzenie ma stałe ID, set i miejsce na liście, więc zdarzenia można później wydzielić do osobnej tabeli, także dla starych meczów.
- **Rotacje, punkty i wynik** nadal liczy `domain/replay.ts`. Ewentualna tabela statystyk będzie tylko kopią do odczytu, którą da się w każdej chwili odtworzyć z dokumentów.
- **Skład meczu** baza uzupełnia z dokumentu w tym samym zapisie, więc nie może się z nim rozjechać. Nazwy i numery pozostają z dnia meczu, a statystyki z wielu meczów łączy ID zawodnika.
- **Pilnuje baza, nie tylko aplikacja:** okresy jednej osoby w drużynie nie nakładają się, a zawodnika lub drużyny z jakimkolwiek meczem nie da się usunąć.

## 3. Zapis i konflikty

- **Najpierw lokalnie.** Każda zmiana trafia od razu do przeglądarki, a dopiero potem do bazy. Aplikacja pokazuje, czy coś czeka na wysłanie.
- **Brak internetu** nie przerywa rejestrowania. Zmiany zostają w przeglądarce i są wysyłane po powrocie połączenia.
- **Jedna osoba edytuje mecz**, pozostali mają podgląd. Przejęcie edycji wymaga świadomego potwierdzenia. Osoba, której odebrano edycję, zachowuje niewysłane zmiany u siebie.
- **Numer zmiany.** Zapis podaje wersję, na której powstał. Gdy w bazie jest już nowsza, baza go odrzuca.
- **Konflikt.** Aplikacja niczego nie scala ani nie nadpisuje sama. Zachowuje lokalną wersję jako osobną kopię, pokazuje obie (data zapisu, sety, zdarzenia) i pozwala zostawić wersję z bazy, świadomie zapisać lokalną albo pobrać ją do pliku.
- **Cofanie** zostaje na komputerze osoby, która wprowadzała dane. Działa tylko wtedy, gdy zapamiętana historia pasuje do aktualnej wersji meczu. W przeciwnym razie aplikacja ją czyści i o tym informuje. Cofnięcie jest zwykłą nową zmianą, więc też nie nadpisze nowszych danych.

## 4. Przeniesienie obecnych danych

Źródła: drużyny z przeglądarki, bieżący mecz, kopia poprzedniego i pliki. Przed wysłaniem aplikacja pokazuje listę i prosi o zgodę. Dane w przeglądarce zostają.

| Sytuacja | Co robi aplikacja |
|---|---|
| ID nie ma w bazie | dodaje |
| to samo ID i te same dane | pomija, więc przeniesienie można bezpiecznie powtórzyć |
| to samo ID, różne dane | pokazuje obie wersje i pyta; bez decyzji w bazie nic się nie zmienia |
| ta sama nazwa, inne ID | traktuje jako różne osoby lub drużyny i tylko o tym informuje |
| starszy format | najpierw aktualizuje kopię, a oryginał zostaje bez zmian |

Nic nie jest scalane automatycznie po nazwach. Łączenie dwóch wpisów tej samej osoby to osobna decyzja na później.

## 5. Kopia zapasowa

Plan Free nie robi automatycznych kopii, dlatego:

- admin może pobrać jednym przyciskiem plik ze wszystkimi drużynami, zawodnikami, okresami, meczami i nadanym dostępem;
- z takiego pliku da się odtworzyć dane w pustej bazie, a w niepustej obowiązują zasady z punktu 4;
- odtworzenie jest sprawdzane testem: dane po pobraniu i wczytaniu muszą być takie same;
- plik zawiera dane osób, więc nie wolno wysyłać go do repozytorium.

## 6. Testy uprawnień

Testy sprawdzają bezpośrednio bazę, z pominięciem interfejsu. Przypadki dozwolone i zabronione dla każdej roli:

- bez logowania i po zalogowaniu kontem, którego admin nie zatwierdził: brak danych;
- statystyk: brak dostępu do innych drużyn, usuwania, nadawania ról i zmiany nazwy osoby, która należy też do innej drużyny;
- obserwator: mecz nieudostępniony, cofnięte udostępnienie, brak daty meczu, brak „Od”, dzień przed okresem, pierwszy i ostatni dzień, dzień po okresie;
- nikt poza adminem nie zmienia swojej roli ani połączenia z zawodnikiem;
- zapis ze starym numerem zmiany jest odrzucany.

## 7. Koszt 0 zł

- Zmiany są wysyłane zbiorczo po krótkiej przerwie w pracy, a nie po każdym kliknięciu, i tylko wtedy, gdy coś się zmieniło.
- Lista meczów pobiera same nagłówki. Cały mecz pobieramy po otwarciu i ponownie tylko wtedy, gdy zmienił się jego numer zmiany.
- W bazie nie ma filmów ani historii cofania. Mecz z 720 zdarzeniami zajmuje bez niej ok. 0,15 MB.
- Projekt z małym ruchem przez 7 dni może zostać wstrzymany. Wznawia go admin w panelu Supabase, a rejestrowanie działa w tym czasie lokalnie.
- Limity trzeba sprawdzić ponownie przed etapem 9, bo mogą się zmienić.

## 8. Do decyzji: wspólne konto drużyny

Autor zapytał o jedno konto dla całej drużyny zamiast kont zawodników. Tabele na to pozwalają: takie konto miałoby zwykły dostęp ręczny do drużyny. Nie zadziała na nim zasada „zawodnik widzi mecze ze swojego okresu”, bo nie wiadomo, kto z niego korzysta. Decyzja jest potrzebna przed etapem 9.

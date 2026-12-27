# VBStat: zadania do kodowania

Jedno zadanie = jeden mały, sprawdzalny kawałek. Statusy: `do zrobienia`, `w toku`, `gotowe`. Po zakończeniu zadanie trafia do tabeli w `GOTOWE.md`, a jego zasady do `KONCEPCJA.md` lub `BAZA.md`.

## Szablon
### Tytuł zadania
- **Status:** do zrobienia
- **Cel:** po co to robimy
- **Zasady:** jak ma działać (z przykładami siatkarskimi)
- **Gotowe, gdy:** co da się kliknąć i sprawdzić

Każdy etap wymaga osobnego polecenia autora i osobnego pull requestu z testami. Dotychczasowe mecze otwierają się bez utraty danych.

## Otwarte
Żadne zadanie nie jest teraz w toku.

- **Sprawdzenie filmu dla oglądających na prawdziwym telefonie.**
- **Linki do prawdziwych drużyn:** odłożone, aż będzie czym się podzielić. Przed wysłaniem: uprzedzić zawodników, utworzyć link i udostępnić wybrane mecze.
- **Lokalne pliki MP4** (`KONCEPCJA.md`, 11.4): odłożone 24.12.2026.
- **Przenoszenie akcji przeciąganiem** (8.1): pomysł do osobnej decyzji.
- **Eksport do Google Sheets** (11.3): późniejszy etap.
- **Raport meczowy z wnioskami:** zawieszony, patrz niżej.

### Raport meczowy z wnioskami (zawieszony 26.12.2026)
Pomysł autora: niezbyt długi raport tworzony po „Zakończ mecz”: co zawiodło, co było mocną stroną, kiedy był przestój i czym drużyna nadrabiała. Warunkiem powrotu był prawdziwy mecz wprowadzony od A do Z; TSunami z Krewetami (3:1) jest już w bazie, a o powrocie decyduje autor. Propozycja Claude: najpierw Claude pisze raport z danych tego meczu, autor ocenia trafność, a z trafnych wniosków powstają reguły w kodzie, bez AI. Przy każdym wniosku liczby i „Zobacz akcje”.

Robocze reguły (progi niesprawdzone na danych, bez akceptacji autora), najwyżej 8 wniosków:

1. przestój: 4 punkty stracone z rzędu albo 6 z 7, z wynikiem, rotacją i sposobem straty.
2. nasza seria: to samo w drugą stronę.
3. moment decydujący: seria, po której jedna drużyna prowadzi już do końca seta.
4. co zawiodło: element z co najmniej 30% straconych punktów, minimum 5.
5. mocna strona: najlepszy bilans punktów, minimum +4.
6. czym nadrabialiśmy: gdy działa (4), element z dodatnim bilansem w tych samych setach.
7. słaba rotacja: side-out niższy o co najmniej 15 p.p. niż w całym meczu, od 8 akcji.
8. atak po dobrym i złym przyjęciu: różnica od 20 p.p., minimum 8 ataków w grupie.
9. zmiana między setami: co najmniej 15 p.p., od 10 prób w secie.
10. wyróżnieni: do 3 osób z najlepszym Ratio, słabszych bez nazwisk.

Otwarte: kto widzi raport (propozycja: najpierw autor, a potem udostępnia go przyciskiem).

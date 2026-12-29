# Co robić, gdy coś się zepsuje

Cztery sytuacje: zepsuta publikacja, uśpiona baza, skasowane dane i błąd na ekranie.

## 1. Po publikacji aplikacja nie działa

Cofnij stronę do poprzedniej wersji:

1. Otwórz panel Cloudflare.
2. Wejdź w **Workers & Pages** > **vbstat** > **Deployments**.
3. Przy poprzedniej, działającej wersji kliknij trzy kropki.
4. Wybierz **Rollback** i potwierdź.
5. Odśwież stronę aplikacji i sprawdź, czy działa. Zmiana może dojść po chwili.

Ważne:

- To cofa tylko stronę, **nie bazę**.
- Błąd trzeba potem naprawić w `main`. Inaczej następne scalenie znów opublikuje zepsutą wersję.

Źródło: https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/

## 2. Baza jest uśpiona

Supabase w darmowym planie wstrzymuje projekt, który przez 7 dni był mało używany. Wcześniej wysyła e-mail.

Objawy:

- oglądający widzą „Chwilowo niedostępne”,
- rejestrowanie meczu działa dalej w przeglądarce, a mecz wyśle się później.

Jak wznowić:

1. Zaloguj się do panelu Supabase.
2. Otwórz wstrzymany projekt.
3. Kliknij **Resume project** i potwierdź.
4. Poczekaj, aż projekt ruszy.
5. Otwórz aplikację. Przy meczu powinno pojawić się „Zapisano w bazie”.

Projekt można wznowić do roku od wstrzymania. Nie odkładaj tego.

Źródło: https://supabase.com/docs/guides/platform/free-project-pausing

## 3. Skasowane dane

Pomoże tylko plik kopii zapasowej pobrany wcześniej. Plan Free nie robi kopii sam.

Kopię pobiera i wczytuje tylko admin. Potrzebny jest internet.

1. Zaloguj się jako admin.
2. W menu kliknij **Kopia zapasowa**.
3. W części „Odtwórz z pliku” kliknij **Wybierz plik kopii** i wskaż najnowszy dobry plik.
4. Sprawdź tabelę i listę „Zostanie dodane”. W bazie nic się jeszcze nie zmieniło.
5. Kliknij **Dodaj brakujące dane**.
6. Sprawdź w **Przeglądzie meczów**, czy dane wróciły.
7. Utwórz nowe linki do drużyn i roześlij je. Stare nie wracają.

Ważne:

- Odtwarzanie tylko dodaje brakujące dane. Niczego nie usuwa ani nie nadpisuje. Jeśli coś się różni, zostaje wersja z bazy.
- Wróci też to, co po zrobieniu kopii usunięto celowo.
- Kont w kopii nie ma. Jeśli brakuje konta statystyka, załóż je w panelu Supabase i przypisz do drużyny.

Żeby było z czego odtwarzać, co jakiś czas (najlepiej po każdym meczu) wejdź w **Kopia zapasowa** > **Pobierz kopię**. Gdy od ostatniej kopii z tej przeglądarki minęło ponad 7 dni, a w bazie są nowsze zmiany, menu pokazuje adminowi przypomnienie z przyciskiem **Zrób kopię**. Pliku nie wysyłaj do repozytorium, bo zawiera nazwy zawodników.

Więcej: [BAZA.md](BAZA.md), punkt 5.

## 4. Na ekranie jest „Coś poszło nie tak”

Aplikacja trafiła na błąd. Akcje zapisane przed nim są w przeglądarce, ale ostatnie kliknięcie mogło się nie zapisać. Nie czyść danych przeglądarki.

1. Kliknij **Pobierz mecz do pliku**, żeby mieć kopię. Plik wczytasz na ekranie „Dane meczu”.
2. Kliknij **Kopiuj opis błędu** i zapisz opis. Nic nie wysyła się samo. Opis nie zawiera adresu e-mail ani linku do drużyny.
3. Kliknij **Wróć do menu** i sprawdź mecz.
4. Jeśli błąd wraca po publikacji nowej wersji, cofnij ją (punkt 1).

Oglądający widzą zamiast tego „Tej strony nie udało się pokazać.” z przyciskiem **Spróbuj ponownie**.

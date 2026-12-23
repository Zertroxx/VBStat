# VBStat: koncepcja

Plik z zasadami i logiką aplikacji. Uzupełniamy go wspólnie (autor + ChatGPT).
Stan wdrożenia opisuje [STAN.md](STAN.md), a zadania do kodowania [ZADANIA.md](ZADANIA.md).

## Ustalenia do tej pory
- Aplikacja webowa do statystyk z meczów siatkarskich i ich późniejszej analizy.
- Dane wprowadzane z nagrania meczu na YouTube; liczy się dokładność.
- Wyniki mają być dostępne dla kolegów z drużyny.
- Baza: Supabase z Row Level Security.
- Role: Admin, Statystyk (wprowadza dane), Obserwator (tylko ogląda).
- Projekt ma być całkowicie darmowy, w developmencie i w użytkowaniu.
- Najpierw moduł logowania akcji, analizy później.
- Kod czytelny, z komentarzami po polsku przy funkcjach.

## Propozycje do omówienia (jeszcze nie ustalone)
- Model danych: mecz → set → wymiana → zdarzenie; wymiana kończy się punktem dla jednej ze stron.
- Hosting: Cloudflare Pages (plan Free).
- Eksport meczu do pliku jako kopia zapasowa.

## Pytania otwarte
1. Czy notujemy tylko naszą drużynę, czy przeciwnika też?
2. Czy śledzimy rotacje i pozycje na boisku?
3. Jakie statystyki chcemy oglądać (np. skuteczność ataku, jakość przyjęcia, błędy na zagrywce)?
4. Czy lista wyników akcji jest wystarczająca (np. stopnie zagrywki)?

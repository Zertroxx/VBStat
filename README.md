# VBStat

Aplikacja webowa do zapisywania i analizowania statystyk siatkarskich własnej drużyny na podstawie nagrań meczów.

Działa pod adresem https://vbstat.vbstat-app.workers.dev. Konta mają admin i statystycy, a drużyna ogląda mecze przez link.

## Uruchomienie

```
npm install
npm run dev
```

## Publikacja

Scalenie do `main` publikuje aplikację na Cloudflare Workers ([docs/BAZA.md](docs/BAZA.md), punkt 1, „Publikacja”).

## Sprawdzanie

Te same cztery polecenia GitHub uruchamia sam przy każdym pull requeście (`.github/workflows/testy.yml`, Node 22).

```
npm test            # testy
npm run typecheck   # typy TypeScript
npm run lint        # oxlint
npm run build       # wersja produkcyjna
```

## Dokumentacja

- [docs/KONCEPCJA.md](docs/KONCEPCJA.md): zasady działania i model danych
- [docs/BAZA.md](docs/BAZA.md): baza danych, dostęp i zapis
- [docs/AWARIE.md](docs/AWARIE.md): co robić, gdy coś się zepsuje
- [docs/STAN.md](docs/STAN.md): co działa, architektura
- [docs/OGRANICZENIA.md](docs/OGRANICZENIA.md): ograniczenia
- [docs/ZADANIA.md](docs/ZADANIA.md): zadania

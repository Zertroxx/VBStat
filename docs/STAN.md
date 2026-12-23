# VBStat: stan projektu (23.12.2026)

Aktualny kod: gałąź `chore/prepare-project-structure` (`main` ma starszą wersję w JSX).
Stack: React 19, TypeScript, Vite 8. Główne pliki: `src/app/App.tsx`, `src/styles/App.css`, `src/data/mockData.ts`.

## Zaimplementowane
- Konfiguracja składu meczowego (14 zawodników, domyślnie zaznaczonych 8).
- Rejestracja zdarzenia: zawodnik lub "Drużyna", akcja (7 rodzajów), rezultat; dla ataku rodzaj ataku.
- Historia pogrupowana w akcje (nową zaczyna "Zagrywka" lub "Przyjęcie"), grupy można zwijać.
- Edycja, usuwanie z potwierdzeniem i wyróżnianie zdarzeń.

## Niezaimplementowane
- Zapis danych (po odświeżeniu strony znikają).
- Odtwarzacz YouTube (jest tylko miejsce na niego); czas zdarzenia to zawsze "00:00".
- Supabase, logowanie i role.
- Sety, punkty i wynik meczu.
- Statystyki i analizy.

## Znane problemy
- Zdarzenie przechowuje nazwisko i etykietę akcji zamiast ID.
- Brak anulowania edycji.
- Na telefonie strona jest za szeroka (historia).
- Zduplikowane reguły CSS; nagłówki kolumn lekko przesunięte.
- Cały interfejs i logika są w jednym pliku `App.tsx`.

## Zasady współpracy
- Koncepcja: autor + ChatGPT. Kod: Claude. Decyzje: autor.
- Claude nie wysyła zmian na GitHuba bez zgody autora.

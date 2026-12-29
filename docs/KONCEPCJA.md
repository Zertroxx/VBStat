# VBStat — koncepcja aplikacji

Nie czytaj całego pliku. Listę punktów pokaże `grep -n "^##" docs/KONCEPCJA.md`, potem przeczytaj tylko potrzebny punkt.

## 1. Cel projektu

VBStat to aplikacja webowa do rejestrowania i analizowania statystyk siatkarskich własnej drużyny.

Głównym zastosowaniem jest analiza nagrań meczowych, przede wszystkim filmów z YouTube. Użytkownik ogląda nagranie i na bieżąco zapisuje poszczególne zagrania zawodników, tworząc szczegółowy dziennik zdarzeń meczowych.

Aplikacja ma zastąpić ręczne zapisywanie statystyk w arkuszach Google Sheets i ograniczyć czas potrzebny na późniejsze opracowywanie danych.

Główne założenia:

- szybkie i wygodne rejestrowanie zdarzeń podczas oglądania meczu;
- możliwie mało czynności wykonywanych przez użytkownika;
- automatyzacja obliczeń i grupowania danych;
- możliwość poprawiania błędów bez konieczności ponownego wprowadzania całej historii;
- gromadzenie danych w formie umożliwiającej późniejszą analizę indywidualną i zespołową.
- aplikacja obsługuje kilka własnych drużyn, także jednorazowe, np. na jednodniowy turniej (4.2)
- nie analizujemy drużyny przeciwnej; zapisujemy tylko punkty wynikające z jej gry, bez zawodników i szczegółów (3.4)
- aplikacja ma być darmowa w użytkowaniu i utrzymaniu
- baza danych to Supabase, z rolami Admina i Statystyka, którzy po zalogowaniu wprowadzają dane do bazy (10.4); wyniki i nagrania ogląda się bez konta, przez link do drużyny (10.7)


Aplikacja jest tworzona przede wszystkim z myślą o użytkowaniu na laptopie. Na telefonie można oglądać udostępnione mecze, statystyki i nagrania (10.7), a rejestrowanie na telefonie nie jest zaplanowane.

## 2. Główna filozofia rejestrowania danych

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

## 3. Rodzaje zdarzeń i ich wyniki

Podstawowy katalog zdarzeń:

Rodzaj zdarzenia| Możliwe wyniki
Atak| Punkt, Nieskończony, Zablokowany, Błąd
Zagrywka| As, Udana, Błąd
Przyjęcie| Perfekcyjne, Pozytywne, Negatywne, Błąd
Blok| Punkt, Wyblok, Bez efektu
Obrona| Obrona po ataku, Asekuracja, Freeball, Błąd
Rozegranie| Pozytywne, Negatywne, Błąd, Wystawa sytuacyjna
Inne| Błąd siatki, Przekroczenie linii, Przebicie w aut, Błąd rotacji, Inne

Wyniki Rozegrania "Błąd" i "Wystawa sytuacyjna", nazwę ataku "Nieskończony" (wcześniej "Wybroniony") oraz wyniki Obrony (3.2.2) autor zatwierdził 24.12.2026 po audycie modelu danych.

Katalog stanowi podstawę rejestrowania zdarzeń. W przyszłości może być rozwijany, ale nowe kategorie powinny wynikać z rzeczywistych potrzeb analitycznych.

### 3.1. Zasady interpretacji zdarzeń

- Przyjęcie dotyczy przyjęcia zagrywki przeciwnika.
- Obrona piłki po ataku przeciwnika jest rejestrowana jako Obrona, a nie Przyjęcie.
- Zagrywka zawsze musi być przypisana do konkretnego zawodnika. Nie można zarejestrować zagrywki jako zdarzenia całej drużyny.
- To, czy zdarzenie przypisujemy zawodnikowi, czy drużynie, ustala się osobno dla poszczególnych akcji: dla całego rodzaju zdarzenia, a w razie potrzeby dla pojedynczego wyniku.

Obecne przypisanie:

Zdarzenie| Komu przypisujemy
Atak, Zagrywka, Przyjęcie, Blok, Obrona, Rozegranie| Zawodnik
Inne: Błąd siatki, Przekroczenie linii, Przebicie w aut, Inne| Zawodnik lub drużyna
Inne: Błąd rotacji| Drużyna

#### 3.1.1. Definicje wyników

Zatwierdzone przez autora 27.12.2026.

Atak:

- Punkt — atak bezpośrednio kończy wymianę punktem dla nas, także po odbiciu piłki od bloku lub obrońcy.
- Nieskończony — piłka pozostała w grze i wymiana trwa: przeciwnik ją obronił albo odbiła się od jego bloku i ją podbiliśmy (Asekuracja, 3.2.2).
- Zablokowany — przeciwnik zdobył punkt blokiem.
- Błąd — atak w aut, w siatkę lub z naruszeniem przepisów, także dotknięcie siatki przy własnym ataku; punkt dla przeciwnika.

Łatwej piłki oddanej przeciwnikowi nie zapisujemy, gdy gra trwa. Gdy od razu da punkt, zapisujemy "Atak: Punkt", a gdy wyjdzie w aut, "Inne: Przebicie w aut". Kiwka i plas to zawsze atak.

Zagrywka:

- As — zagrywka bezpośrednio daje punkt: piłka wpada w boisko albo przeciwnik nie utrzymuje jej w grze po przyjęciu.
- Udana — piłka jest w grze, przeciwnik ją przyjął i wymiana trwa.
- Błąd — zagrywka w aut, w siatkę lub z naruszeniem przepisów; punkt dla przeciwnika.

Przyjęcie:

- Perfekcyjne — piłka dokładnie do rozgrywającego, dostępne są wszystkie warianty ataku.
- Pozytywne — piłka niedokładna, ale rozgrywający nadal ma do wyboru więcej niż jeden wariant ataku.
- Negatywne — piłka pozostaje w grze, ale wymusza jeden przewidywalny atak lub oddanie jej przeciwnikowi.
- Błąd — piłka nie została utrzymana w grze, a koledzy nie mieli realnej szansy jej uratować; punkt dla przeciwnika. Także as przeciwnika bez dotknięcia piłki, gdy wiadomo, czyja była. Gdy nie wiadomo, zapisujemy "Punkt przeciwnika".

Jeśli po niedokładnym przyjęciu lub obronie piłka była do zagrania, pierwszy zawodnik dostaje zwykły wynik, a błąd ten, kto ją zepsuł.

Blok:

- Punkt — blok bezpośrednio kończy wymianę punktem dla nas.
- Wyblok — blok dotknął piłki i gra trwa po naszej stronie siatki.
- Bez efektu — blok dotknął piłki, ale gra trwa po stronie przeciwnika.

Bloku ominiętego nie zapisujemy. Nie ma osobnego wyniku "Aut po bloku" (decyzja autora, 24.12.2026): gdy przeciwnik zdobywa punkt po autowym odbiciu od naszego bloku, zapisujemy tylko "Punkt przeciwnika" (decyzja autora, 27.12.2026). Dlatego z tych danych nie da się wyliczyć skuteczności bloku. W meczach zapisanych wcześniej "Bez efektu" może oznaczać także blok ominięty albo aut po bloku.

Obrona:

- Obrona po ataku — piłka po ataku przeciwnika została podbita i gramy dalej.
- Asekuracja — podbicie piłki po odbiciu naszego ataku od bloku przeciwnika. Zapisujemy ją tylko wtedy, gdy po ataku "Nieskończonym" piłka została w grze po naszej stronie.
- Freeball — przyjęcie łatwej piłki przebitej przez przeciwnika bez właściwego ataku.
- Błąd — zawodnik miał realną szansę obronić piłkę po ataku lub freeballa, ale nie utrzymał jej w grze; punkt dla przeciwnika. Dotyczy też piłki odbitej tak, że koledzy nie mieli realnej szansy jej uratować.

Rozegranie:

- Pozytywne — wystawa pozwala atakującemu wykonać normalny atak.
- Negatywne — wystawiający dostał łatwą piłkę, ale wystawił niedokładnie, co utrudnia lub uniemożliwia atak.
- Błąd — błąd rozgrywającego kończy wymianę, np. podwójne odbicie; punkt dla przeciwnika. Dotknięcie siatki zapisujemy jako "Inne: Błąd siatki".
- Wystawa sytuacyjna — wystawa trudnej lub przypadkowej piłki, nawet gdy wyszła słabo. Decyduje piłka, którą dostał wystawiający, a nie jakość wystawy.

Inne:

- Błąd siatki — niedozwolone dotknięcie siatki poza własnym atakiem, np. przy bloku lub wystawie.
- Przekroczenie linii — niedozwolone przejście linii, np. środkowej. Przekroczenie linii przy zagrywce lub ataku zapisujemy jako błąd tej zagrywki lub ataku.
- Przebicie w aut — piłka przebita w aut zagraniem, które nie było atakiem ani zagrywką.
- Błąd rotacji — nieprawidłowe ustawienie lub kolejność zagrywania. Dotyczy zawsze całej drużyny.
- Inne — inny błąd naszej drużyny, po którym punkt zdobywa przeciwnik, np. cztery odbicia, piłka rzucona, czerwona kartka.

### 3.2. Dodatkowe informacje o ataku

Atak powinien umożliwiać zapisanie dodatkowego kontekstu, w szczególności rodzaju wystawy.

Ustalone rodzaje ataku (definicje zatwierdzone przez autora 27.12.2026):

- Atak po wystawie — atak po celowej wystawie, niezależnie od tego, kto ją wykonał. To wartość domyślna.
- Atak sytuacyjny — atak bez przygotowanej wystawy, np. z piłki przechodzącej lub przypadkowo odbitej, albo atak po wystawie sytuacyjnej (3.2.1). Wlicza się do wszystkich statystyk ataku. Piłkę przechodzącą i kiwkę rozgrywającego oznaczamy ręcznie, bo aplikacja domyślnie ustawia przy nich "Atak po wystawie".

Jakość sytuacji, z której zawodnik atakował, ma znaczenie dla oceny jego skuteczności, np.:

- standardowa wystawa;
- dobra wystawa;
- wystawa niedokładna lub trudna, wymuszająca atak z gorszej pozycji.

Celem jest uzyskanie bardziej miarodajnej oceny skuteczności zawodnika. Nie każdy błąd atakującego powinien być interpretowany w oderwaniu od jakości rozegrania.

Osobnej, wielostopniowej oceny jakości wystawy nie planujemy: autor uznał ten temat za załatwiony (26.12.2026).

#### 3.2.1. Automatyczny rodzaj ataku

Zasady zatwierdzone przez autora 24.12.2026.

- atak bezpośrednio po wystawie sytuacyjnej, w tej samej akcji, dostaje domyślnie rodzaj "Atak sytuacyjny"; każdy inny atak dostaje "Atak po wystawie";
- "bezpośrednio" oznacza poprzednie zdarzenie w akcji; ręczne korekty wyniku i rotacji pomijamy;
- powiązanie nie przechodzi między akcjami i nie wpływa na inne zdarzenia;
- rodzaj można wybrać ręcznie; ręczny wybór nie zmienia się po edycji ani usunięciu wystawy;
- automatyczny rodzaj zmienia się sam po dodaniu, edycji lub usunięciu wystawy.

W danych zapisujemy tylko wybór ręczny. Rodzaj automatyczny jest wyliczany, tak jak rotacja (10.2). Dzięki temu nowe automatyczne przypisania zawsze da się odróżnić od ręcznych. Ataki zapisane przed tą zmianą zachowują swój rodzaj i nie zmieniają się automatycznie; nie zgadujemy, czy był świadomym wyborem.

Panel pokazuje, czy rodzaj jest automatyczny, czy ustalony. Kliknięcie rodzaju ustala go na stałe, a "Ustaw automatycznie" przywraca zależność od wystawy, także w starym ataku podczas edycji. W historii tę samą informację widać po najechaniu na wynik ataku.

#### 3.2.2. Wyniki Obrony

Zatwierdzone przez autora 24.12.2026. "Obrona po ataku", "Asekuracja" i "Freeball" zastąpiły wyniki "Obrona" i "Obrona do kontry". To zwykłe wyniki, a nie dodatkowy parametr. "Błąd" zostaje.

Wynik| Punkt
Obrona po ataku| bez zmiany
Asekuracja| bez zmiany
Freeball| bez zmiany
Błąd| przeciwnik

Asekuracja i freeball są osobnymi wynikami, więc nie zwiększają liczby obron po ataku. Nie oceniamy wprost jakości obrony; to, czy po niej był nasz atak, można odczytać z kolejnych zdarzeń akcji. Przy "Błędzie" nie wiadomo, czy dotyczył piłki po ataku, czy freeballa.

W starszych meczach "Obrona" i "Obrona do kontry" stały się "Obroną po ataku", bo taka była ich definicja.

Nieudaną asekurację zapisujemy jako "Atak: Zablokowany", bo ten wynik już daje punkt przeciwnikowi. "Obrona: Błąd" policzyłaby ten sam punkt drugi raz.

Kiedy punkt wynika z ataku, a kiedy z innego zdarzenia (potwierdzone przez autora 24.12.2026):

Sytuacja po bloku przeciwnika| Co zapisujemy| Skąd punkt
Piłka spada po naszej stronie, nikt jej nie podbił| Atak: Zablokowany| z ataku
Asekurujący dotknął piłki, ale jej nie utrzymał| Atak: Zablokowany| z ataku
Asekuracja udana, gramy dalej| Atak: Nieskończony, potem Asekuracja| z późniejszego zdarzenia
Asekuracja udana, ale następne zagranie jest błędem| Atak: Nieskończony, Asekuracja, potem to zagranie, np. Rozegranie: Błąd| z tego zagrania
Piłka po bloku wychodzi w aut na korzyść naszej drużyny| Atak: Punkt| z ataku

Przyjęte uproszczenie: nieudana asekuracja obciąża tylko atakującego i nie widać jej w statystykach asekurującego. Dlatego nie da się wyliczyć skuteczności asekuracji, a jedynie liczbę udanych.

### 3.3. Automatyczne naliczanie punktów

Wynik seta jest liczony z zapisanych zdarzeń. Tabela jest wiążąca:

Punkt| Zdarzenia
Dla nas| Atak: Punkt; Zagrywka: As; Blok: Punkt
Dla przeciwnika| Atak: Zablokowany, Błąd; Zagrywka: Błąd; Przyjęcie: Błąd; Obrona: Błąd; Rozegranie: Błąd (3.1.1); Inne: wszystkie wyniki, w tym Błąd rotacji
Bez zmiany| Wszystkie pozostałe wyniki

"Błędu rotacji" nie było w pierwotnej tabeli. Autor zdecydował 23.12.2026, że daje punkt przeciwnikowi, tak jak pozostałe błędy z kategorii "Inne".

Każde zdarzenie liczy się raz, zgodnie z tabelą. Jedna akcja powinna dać jeden punkt. Zasady ostrzeżeń zatwierdzone przez autora 24.12.2026:

- drugi punkt w tej samej akcji zatrzymuje film i pokazuje ostrzeżenie, bez względu na to, kto punktował;
- oba zdarzenia zostają w historii i w wyniku, a rejestrować można dalej;
- "Punkt przeciwnika" lub "Błąd przeciwnika" po zdobytym punkcie zaczyna nową akcję, więc powtórzony punkt poznajemy po czasie: gdy od poprzedniego zdarzenia punktowego w tym samym nagraniu dzieli go najwyżej 5 sekund, aplikacja ostrzega o możliwym podwójnym punkcie, ale nie zatrzymuje filmu;
- edycja, usuwanie i cofanie mogą wywołać ostrzeżenie, ale nie zatrzymują filmu;
- zamknięcie komunikatu pod filmem nie usuwa oznaczenia w historii; znika ono dopiero po poprawieniu zdarzeń;
- korekty ręczne nie są zdarzeniami punktowymi;
- akcja bez punktu jest dopuszczalna, a ostrzeżenia nie blokują zakończenia seta.

### 3.4. Uproszczone zdarzenia przeciwnika

- Punkt przeciwnika — +1 dla przeciwnika.
- Błąd przeciwnika — +1 dla nas.

Nie mają zawodnika ani szczegółów. Służą do odnotowania końca akcji tylko wtedy, gdy punkt nie wynika już z zapisanego zdarzenia. Aplikacja nigdy nie dodaje ich sama. Gdy punkt ostatniej akcji jest już policzony, uproszczone zdarzenie zaczyna nową akcję, a panel o tym informuje.

## 4. Zawodnicy i skład drużyny

Aplikacja powinna rozróżniać pełną listę zawodników drużyny od składu aktywnego w konkretnym meczu. Zasady dla kilku drużyn opisuje punkt 4.2.

Założenia:

- pełna lista zawodników jest edytowalna;
- zawodnik posiada numer na koszulce i nazwę wyświetlaną w aplikacji;
- w konkretnym meczu można wybrać zawodników aktywnych;
- użytkownik nie musi wybierać wszystkich zawodników z listy;
- przykładowo drużyna może mieć 14 zawodników w bazie, ale w danym meczu aktywnych będzie 8.

Wybór zawodników powinien być szybki i wygodny.

Skład meczowy wybieramy raz na cały mecz. To nie to samo co ustawienie na boisku: skład może mieć dowolną liczbę zawodników, a strefy zajmuje zawsze sześciu (9.6). Zawodnika, który jest w ustawieniu seta, nie można usunąć ze składu meczowego.

### 4.1. Wygląd kart zawodników

Zawodnicy powinni być prezentowani w formie klikalnych kart przypominających koszulki siatkarskie.

Przykład:

#16 Igor T.

Najważniejsze elementy:

- numer zawodnika;
- imię i nazwisko lub skrócona nazwa;
- wyraźne zaznaczenie aktualnie wybranego zawodnika.

Nazwa zawodnika powinna być bardziej czytelna niż numer.

Nie jest potrzebny dodatkowy komunikat tekstowy informujący, który zawodnik został wybrany — wystarczy wyróżnienie jego karty.

### 4.2. Drużyny i przynależność zawodników

Zasady i wygląd ekranu zatwierdzone przez autora 24.12.2026.

Drużyny:

- użytkownik może prowadzić kilka własnych drużyn;
- każdy mecz należy do jednej drużyny;
- drużyna jednorazowa, np. na turniej, działa jak każda inna; można ją szybko złożyć z istniejących zawodników i dopisać nowych.

Zawodnik w drużynie:

- zawodnik to osoba, która może należeć do kilku drużyn, a w każdej ma osobny numer na koszulce;
- nazwa zawodnika jest wspólna dla wszystkich jego drużyn;
- przynależność do drużyny ma opcjonalną datę początku i opcjonalną datę końca, obie włącznie;
- brak daty początku oznacza datę nieznaną, więc zawodnika można wybrać także do wcześniejszych meczów; znana data końca nadal ogranicza wybór;
- brak daty końca oznacza, że zawodnik nadal jest w drużynie;
- zawodnik może odejść i wrócić, więc w jednej drużynie może mieć kilka takich okresów;
- okresy tej samej osoby w jednej drużynie nie mogą się nakładać, więc w dniu meczu zawodnik ma dokładnie jeden numer;
- zmiana numeru rozpoczyna nowy okres, najwcześniej dzień po końcu poprzedniego; poprawka numeru w istniejącym okresie dotyczy całego okresu;
- gdy dwie osoby mają w drużynie ten sam numer w nakładających się okresach, aplikacja ostrzega, ale nie blokuje zapisu;
- taka sama nazwa nie oznacza tej samej osoby: przy dopisywaniu znanej nazwy aplikacja pyta, czy to ta sama osoba;
- skład meczowy wybieramy z zawodników, którzy należeli do drużyny w dniu meczu; gdy mecz nie ma daty, do wyboru są wszyscy z tej drużyny.

Usuwanie i archiwizacja:

- odejście z drużyny zapisujemy datą końca, a nie usunięciem zawodnika; jego mecze, zdarzenia i statystyki zostają bez zmian;
- drużyn i zawodników, którzy mają zapisane mecze, nie można trwale usunąć, bo zdarzenia i ustawienia wskazywałyby na nieistniejące osoby; można ich zarchiwizować, wtedy znikają z list wyboru;
- archiwizacja zawodnika działa we wszystkich drużynach i można ją cofnąć; gdy należy do kilku, aplikacja najpierw o tym uprzedza i przypomina, że odejście z jednej drużyny to data końca;
- archiwizacja i zmiany na ekranie drużyn nie zmieniają zapisanych składów meczowych ani zdarzeń;
- trwale usunąć można tylko wpis dodany przez pomyłkę, z którym nie wiążą się żadne mecze; osobę, która należy też do innej drużyny, usuwa się tylko z wybranej;
- usunięcie drużyny usuwa jej okresy i numery, a zawodnicy zostają i można ich dodać do innej.

Kontrola powiązań przy trwałym usuwaniu:

- bez logowania aplikacja zna tylko bieżący mecz i kopię poprzedniego: usunięcie jest zablokowane, gdy zawodnik lub drużyna występuje w bieżącym meczu, a w pozostałych przypadkach aplikacja ostrzega, że nie widzi meczów zapisanych w plikach, i proponuje archiwizację;
- po zalogowaniu usuwa tylko admin, a baza odmawia, gdy zawodnik lub drużyna występuje w jakimkolwiek zapisanym w niej meczu.

Import meczu rozpoznaje drużyny i zawodników po ID: nie tworzy duplikatów i nie nadpisuje aktualnych danych starszymi. Obecnie import w ogóle nie zmienia listy drużyn, także po zalogowaniu (4.4).

Statystyki i dostęp:

- statystyki domyślnie dotyczą jednej drużyny; dla zawodnika będzie można połączyć je ze wszystkich jego drużyn;
- Admin ma rolę globalną, a Statystyka przypisujemy osobno do każdej drużyny;
- oglądający nie mają kont: udostępnione mecze i statystyki drużyny widzi każdy, kto ma aktualny link do niej; link można wymienić na nowy i ograniczyć do zakresu dat, a okres przynależności zawodnika na to nie wpływa;
- szczegóły dostępu, zapisu i przenoszenia danych opisuje "docs/BAZA.md".

### 4.3. Menu główne

Zatwierdzone przez autora 24.12.2026. Każdy moduł ma własny ekran, żeby opcje nie tłoczyły się w jednym miejscu.

- menu pokazuje po jednym kafelku na działający moduł; obecnie "Rejestrowanie meczu", "Drużyny i zawodnicy", "Statystyki podstawowe", "Statystyki zaawansowane" (11.1) oraz, po zalogowaniu, "Przegląd meczów" (10.5) i "Rozgrywki" (10.8);
- kafelek "Rejestrowanie meczu" ma osobne przyciski (zatwierdzone 27.12.2026): gdy mecz jest w toku, wyróżnione "Wróć do meczu" i obok "Nowy mecz", a gdy żaden nie jest w toku, tylko "Nowy mecz"; w pracy bez logowania, gdzie nie ma listy meczów, zakończony mecz otwiera "Edytuj ostatni mecz";
- modułów, których jeszcze nie ma, menu nie pokazuje;
- górny pasek menu pokazuje, skąd są dane (z bazy czy tylko z tej przeglądarki), zalogowane konto z rolą oraz przycisk logowania lub wylogowania (10.4);
- z każdego ekranu wraca się przyciskiem "Menu"; na ekranie meczu nie ma stałego paska modułów, bo miejsce zajmują film i panel;
- nowe uruchomienie aplikacji otwiera menu, a odświeżenie strony zostawia użytkownika na tym samym ekranie;
- "Wstecz" i "Dalej" w przeglądarce przechodzą między ekranami;
- wyjście z ekranu meczu zatrzymuje film, a po powrocie film stoi w tym samym miejscu; szkic akcji i niezapisane formularze też zostają;
- skróty klawiszowe meczu, w tym "Ctrl+Z", działają tylko na ekranie meczu.

### 4.4. Nowy mecz i dane meczu

Zatwierdzone przez autora 24.12.2026.

Dane meczu:

- ekran "Dane meczu" zbiera datę, przeciwnika, nowy mecz, eksport, import i kopię poprzedniego meczu; na ekranie rejestrowania zostaje jeden przycisk;
- datę, przeciwnika i rozgrywki można zawsze poprawić, a drużyny po rozpoczęciu meczu nie;
- rozgrywki (liga, turniej) są opcjonalne i należą do drużyny; wybiera się je z listy trwających albo dodaje nowe przyciskiem „+ Nowe”, a sezon wpisuje w nazwie; bez logowania wyboru nie ma (zaakceptowane 28.12.2026);
- mecz bez daty działa bez ograniczeń; aplikacja prosi o datę, ale żadnej nie wpisuje sama;
- gdy w dniu meczu ktoś ze składu był poza drużyną albo miał inny numer, aplikacja ostrzega, ale nie blokuje; skład, nazwy, numery i zdarzenia się nie zmieniają.

Nowy mecz:

- drużyna i data są obowiązkowe, przeciwnik i rozgrywki opcjonalne;
- do wyboru są zawodnicy, którzy byli w drużynie w dniu meczu, z numerami z tego dnia; pozostali są wymienieni razem z okresami;
- jeśli gra ta sama drużyna co w bieżącym meczu, wstępnie zaznaczony jest jego skład, ale tylko osoby dostępne w nowym dniu; numerów nie kopiujemy ze starego składu;
- skład może być pusty i można go uzupełnić później.

Skład meczowy:

- nie można odznaczyć zawodnika, który ma zdarzenia lub jest w ustawieniu seta;
- zarchiwizowany zawodnik nie jest widoczny od razu; przycisk "Pokaż zarchiwizowanych" pokazuje osoby z archiwum, które były w drużynie w dniu meczu, żeby dało się zarejestrować dawny mecz; wybrana osoba zostaje w archiwum;
- drużynę z archiwum trzeba najpierw przywrócić.

Zastępowanie meczu bez logowania (nowy mecz, import, powrót do poprzedniego):

- przed zmianą aplikacja pokazuje, co stanie się z bieżącym meczem i z kopią poprzedniego, i pozwala zapisać oba do pliku;
- bieżący mecz zostaje jako kopia, a starsza kopia znika; meczu, w którym nic nie zapisano, nie odkładamy, żeby nie wyparł kopii z danymi;
- anulowanie niczego nie zmienia, a gdy zabraknie miejsca, zostają oba dotychczasowe zapisy.

Zastępowanie meczu po zalogowaniu:

- poprzedni mecz zostaje w bazie, nawet gdy nie ma w nim zdarzeń, więc przed nowym meczem aplikacja pyta tylko o niezapisany szkic akcji, a przed wczytaniem pliku o zgodę;
- pierwszy mecz rozpoczyna się z menu, po dodaniu drużyny; aplikacja nie tworzy go sama;
- do każdego meczu wraca się z listy (10.5), więc na ekranie "Dane meczu" nie ma osobnego powrotu do poprzedniego;
- wczytanie z pliku innej wersji bieżącego meczu nie nadpisuje bazy: dotychczasowa pobiera się do pliku, a aplikacja pyta, którą zostawić w bazie.

Import:

- wczytany mecz zachowuje wszystkie dane, skład i stałe ID;
- nie zmienia listy drużyn i nie jest przypisywany do innej drużyny na podstawie nazwy;
- mecz drużyny spoza listy działa w całości, ale do składu nie można dodać nowych osób, o czym aplikacja informuje.

Dodawanie drużyn i zawodników z pliku oraz osoby o tej samej nazwie i różnych ID nie są zaplanowane. Drużyny z przeglądarki przenosi do bazy ekran kopii zapasowej (10.6). Porównywanie dwóch wersji tego samego meczu działa po zalogowaniu (10.4).

## 5. Interfejs rejestrowania zdarzeń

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

Kolejność w panelu: aktualny wynik, aktualne ustawienie z rotacją, a pod nimi rejestracja akcji zaczynająca się od koszulek. Ustawienie dotyczy ostatniej akcji, a podczas edycji edytowanego zdarzenia.

Interfejs powinien mieścić się na ekranie bez konieczności przewijania całej strony. Panele wyboru nie powinny być nieproporcjonalnie wysokie względem odtwarzacza.

## 6. Szybkość obsługi i ergonomia

Rejestrowanie zdarzeń musi być możliwie szybkie.

Założenia:

- po zapisaniu zdarzenia formularz powinien się resetować;
- użytkownik powinien móc szybko wybrać kolejnego zawodnika i kolejne zdarzenie;
- obsługa powinna być możliwa zarówno myszą, jak i klawiaturą;
- użytkownik powinien móc szybko cofnąć ostatnie błędne zdarzenie za pomocą "Ctrl+Z".

Cofanie działa osobno w każdym secie i obejmuje każdą operację: zdarzenia, edycję, usuwanie, wyróżnienie, korekty ręczne, konfigurację, zakończenie i ponowne otwarcie. Pamiętanych jest ostatnich 100 operacji, także po ponownym uruchomieniu aplikacji. Cofanie nie obejmuje nagrań, składu meczowego ani dodawania i usuwania setów. Historia cofania jest tylko w przeglądarce, w której powstała: nie trafia do bazy, a po pobraniu z niej innej wersji meczu zaczyna się od nowa.

Skróty filmu (ustalone 24.12.2026):

- spacja: odtwarzanie lub pauza;
- strzałka w lewo i w prawo: 5 sekund w tył i w przód;
- przecinek i kropka: 1 sekunda w tył i w przód;
- nie działają podczas pisania ani w listach wyboru.

Podpowiedzi przy rejestrowaniu (ustalone 25.12.2026 po próbie autora na połowie seta):

- rodzaje akcji stoją w kolejności: Zagrywka, Przyjęcie, Rozegranie, Atak, Obrona, Blok, Inne; tak samo w statystykach;
- po wyborze rodzaju akcji od razu zaznaczony jest najczęstszy wynik; wystarczy go zmienić, gdy było inaczej:

Akcja| Wynik domyślny
Przyjęcie| Pozytywne
Rozegranie| Pozytywne
Atak| Nieskończony
Zagrywka| Udana
Blok| Punkt
Obrona| Obrona po ataku
Inne| brak

- bez wybranego zawodnika "Zagrywka" zaznacza osobę, która według ustawienia zagrywa w następnej akcji, a "Rozegranie" rozgrywającego; po zmianie rodzaju akcji taki wybór znika, a zawodnika wybranego ręcznie aplikacja nie zmienia;
- po zapisaniu zdarzenia od razu zaznaczona jest akcja, która zwykle następuje (ustalone 25.12.2026):

Ostatnie zdarzenie| Podpowiedź
Przyjęcie, Obrona| Rozegranie
Rozegranie| Atak
Zagrywka udana, Atak nieskończony, Blok bez punktu| Obrona
Nasz punkt| Zagrywka
Punkt przeciwnika| Przyjęcie
Początek seta| Zagrywka albo Przyjęcie, zależnie od pierwszej akcji

- podpowiedź nigdy nie zapisuje się sama i wygląda jak zwykły wybór; każdy jej element można zmienić jednym kliknięciem;
- przy poprawianiu zapisanego zdarzenia i dodawaniu zdarzeń do wcześniejszego miejsca niczego nie podpowiada; wyjątkiem jest dalszy ciąg nowej akcji w szkicu;
- Enter działa jak "Zarejestruj akcję", poza polami tekstowymi i formularzami;
- koszulki stoją w stałej kolejności: najpierw pierwszy skład z libero, potem reszta, w obu grupach według numeru; bez ustawienia jest jedna lista według numerów;
- "Ułóż koszulki" pozwala ustawić własną kolejność przez zamianę dwóch osób miejscami; pamięta ją przeglądarka, osobno dla każdej drużyny, a w pliku meczu jej nie ma.

Skrótów klawiszowych do wyboru zawodników i akcji nie robimy (decyzja autora, 25.12.2026).

## 7. Historia zdarzeń i poprawianie błędów

Historia zdarzeń jest jednym z najważniejszych elementów aplikacji.

Użytkownik musi mieć możliwość:

- przeglądania zarejestrowanych zdarzeń;
- wybierania konkretnego zdarzenia;
- edytowania jego danych;
- usuwania zdarzeń;
- oznaczania zdarzeń jako ulubione.

Edycja powinna umożliwiać poprawienie zawodnika, rodzaju zdarzenia, wyniku i dodatkowych parametrów.

Usunięcie zdarzenia nie powinno powodować niespójności pozostałej historii.

Ulubione zdarzenia (gwiazdka w historii) to dla oglądających "Wyróżnione": mogą obejrzeć na filmie tylko je (10.7). W aplikacji ten sam filtr jest na ekranie "Film i akcje" (11.4).

## 8. Akcje i grupowanie zdarzeń

Aplikacja powinna automatycznie grupować zdarzenia należące do jednej akcji.

Punktem odniesienia do rozpoczęcia nowej akcji są:

- zagrywka własnej drużyny;
- przyjęcie zagrywki przeciwnika;
- uproszczone zdarzenie przeciwnika, jeśli punkt w poprzedniej akcji już padł (3.4).

Pozwala to rozdzielić kolejne wymiany i uporządkować historię meczu.

Grupowanie powinno być spójne z logiką siatkarską, a nie tylko z kolejnością kliknięć użytkownika.

Zasady belki akcji zatwierdzone przez autora 24.12.2026:

- wynik jest na belce akcji, a nie przy zdarzeniach; to wynik po całej akcji, razem z ręcznymi korektami, a gdy akcja go nie zmieniła, jest szary;
- całą akcję można usunąć po potwierdzeniu, jednym krokiem cofania;
- usuwane są tylko zdarzenia tej akcji; ręczne korekty zostają (9.4);
- po usunięciu granice akcji są liczone od nowa, więc sąsiednie akcje mogą się połączyć; aplikacja uprzedza o tym w potwierdzeniu.

### 8.1. Dodawanie zdarzenia lub całej akcji we wcześniejsze miejsce

Zasady i wygląd zatwierdzone przez autora 24.12.2026.

- brakujące zdarzenie można dodać w wybranym miejscu wcześniejszej akcji;
- o kolejności decyduje miejsce wskazane przez użytkownika; aplikacja nie sortuje zdarzeń według czasu w nagraniu;
- punkty, rotacje, granice akcji i automatyczny rodzaj ataku są liczone od nowa;
- ręczne korekty wyniku i rotacji zostają, a korekta rotacji nadal jest punktem kontrolnym (9.5);
- dodanie zdarzenia to jeden krok cofania;
- w zakończonym secie działa po jego ponownym otwarciu (9.8).

Dodane zdarzenie może zmienić granice akcji. Zagrywka lub przyjęcie w środku podzieli akcję na dwie. Zdarzenie punktowe przed "Punktem przeciwnika" lub "Błędem przeciwnika" przesunie to uproszczone zdarzenie do nowej akcji i doda drugi punkt. Aplikacja uprzedza o takiej zmianie przed zapisaniem, tak jak przy usuwaniu akcji, ale jej nie blokuje.

W ten sam sposób można wstawić całą pominiętą akcję między istniejące:

- kolejność pozostałych zdarzeń i ręczne korekty zostają;
- wynik, rotacje i ostrzeżenia są liczone od nowa;
- całą wstawioną akcję cofa jedno "Ctrl+Z", niezależnie od liczby jej zdarzeń.

Sposób działania:

- przycisk "＋" na belce akcji pokazuje w niej miejsca do wyboru; domyślnie zaznaczone jest miejsce tuż przed punktem, a bez punktu koniec akcji;
- przed zagrywką i przyjęciem na początku akcji miejsca nie ma, bo to one ją zaczynają;
- panel pokazuje wynik, rotację i skład z wybranego miejsca oraz to, co się zmieni po zapisaniu;
- po dodaniu zdarzenia do akcji panel wraca do zwykłej rejestracji;
- "Nowa akcja" między akcjami otwiera szkic: zdarzenia zbiera się w panelu, a w historii zapisuje je dopiero ostatni przycisk;
- wstawiana akcja musi zaczynać się od zagrywki, przyjęcia albo, gdy w poprzedniej akcji padł punkt, od "Punktu" lub "Błędu przeciwnika"; inaczej połączyłaby się z poprzednią;
- "Ctrl+Z" w trakcie szkicu usuwa jego ostatnie zdarzenie;
- przed porzuceniem szkicu aplikacja pyta o zgodę; po odświeżeniu strony szkic przepada.

Pomysł na później, wymaga osobnej akceptacji autora: przenoszenie całej akcji w inne miejsce kolejności przez przeciągnięcie jej lewym przyciskiem myszy. Do rozstrzygnięcia jest wtedy, czy ręczne korekty z tej akcji przenoszą się razem z nią.

## 9. Rotacje i konfiguracja rozpoczęcia seta

System rotacji jest osobnym elementem logiki aplikacji. Gramy w systemie 5–1.

Konfiguracja należy do seta, a nie do meczu. W przyszłości będzie częścią procesu rozpoczynania meczu.

Każdy set może rozpoczynać się w innej rotacji.

### 9.1. Konfiguracja początkowa seta

Przed rozpoczęciem rejestrowania zdarzeń użytkownik powinien określić:

1. początkową rotację własnej drużyny — od P1 do P6;
2. czy własna drużyna rozpoczyna set zagrywką, czy przyjęciem.

Na początku wybiera też system gry; podstawia się ten z danych meczu (9.9). Opcjonalnie podaje ustawienie sześciu zawodników w strefach (9.6) i libero (9.7, 9.9). Bez ustawienia rotacje i punkty działają tak samo, ale nie wiadomo, kto był na boisku.

Konfigurację można zmienić później. Cała historia seta jest wtedy przeliczana.

Konfiguracja ta stanowi punkt odniesienia dla automatycznego wykrywania kolejnych rotacji.

### 9.2. Kolejność rotacji

Rotacje własnej drużyny zmieniają się w następującej kolejności:

P1 → P6 → P5 → P4 → P3 → P2 → P1

### 9.3. Automatyczne wykrywanie zmian rotacji

Podstawą automatycznego wykrywania rotacji jest zawodnik wykonujący zagrywkę.

Ustalone zasady:

- jeżeli set rozpoczyna się zagrywką własnej drużyny, pierwsza zarejestrowana zagrywka nie powoduje zmiany rotacji;
- jeżeli set rozpoczyna się przyjęciem, pierwsza zagrywka własnej drużyny oznacza przejście do kolejnej rotacji;
- przy kolejnych zagrywkach porównywany jest zawodnik zagrywający z zawodnikiem wykonującym poprzednią własną zagrywkę;
- jeżeli zagrywa ten sam zawodnik, rotacja pozostaje bez zmian;
- jeżeli zagrywa inny zawodnik, rotacja przesuwa się o jedną pozycję zgodnie z ustaloną kolejnością.

O rotacji decyduje wyłącznie to, kto zagrywa. Wynik akcji i ustawienie zawodników nie zmieniają rotacji. Jeśli według ustawienia w strefie 1 stoi kto inny niż zagrywający, aplikacja tylko pokazuje ostrzeżenie.

Podpowiedzi o kolejności zagrywki (zatwierdzone przez autora 24.12.2026) są wyłącznie informacyjne: nie zatrzymują filmu, nie blokują rejestracji i niczego nie poprawiają. Pojawiają się na belce akcji, gdy:

- zagrywa drużyna, która nie zdobyła poprzedniego punktu, a w pierwszej akcji inna niż w konfiguracji seta;
- utrzymaliśmy zagrywkę, a zagrywa inny zawodnik;
- odzyskaliśmy zagrywkę, a zagrywa ten sam zawodnik co przed jej stratą (chyba że minął pełny obrót);
- minął pełny obrót, a zagrywa inny zawodnik niż poprzednio.

Nie pojawiają się po akcji bez punktu, z kilkoma punktami ani po ręcznej korekcie wyniku lub rotacji. Po takiej luce, a także po akcji z niewłaściwą drużyną, zagrywających porównujemy dopiero od kolejnej zapisanej zagrywki. Poprawienie rotacji ręcznie przy samej zagrywce też usuwa podpowiedź o zawodniku.

### 9.4. Korekta ręczna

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

Każda korekta jest osobnym wpisem w historii seta. Można ją cofnąć lub usunąć. Usunięcie zdarzenia, przy którym wykonano korektę, nie usuwa korekty: działa ona dalej od swojego miejsca w historii.

### 9.5. Rotacja przypisana do zdarzeń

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

### 9.6. Ustawienie zawodników na boisku

Strefy: P1 prawa tylna, P2 prawa przednia, P3 środkowa przednia, P4 lewa przednia, P5 lewa tylna, P6 środkowa tylna.

Na początku seta przypisujemy sześciu różnych zawodników do sześciu stref. Numer rotacji oznacza strefę, w której stoi rozgrywający: P1 to rozgrywający w strefie 1. Konfiguracja pokazuje, kto według wybranej rotacji i ustawienia rozgrywa, żeby łatwo zauważyć pomyłkę.

Zapisujemy tylko to jedno ustawienie. Ustawienia w kolejnych rotacjach są wyliczane: przy każdej zmianie rotacji wszyscy przechodzą o jedną strefę (2 → 1, 1 → 6, 6 → 5, 5 → 4, 4 → 3, 3 → 2).

### 9.7. Libero

Zasada zaakceptowana przez autora 23.12.2026. Dotyczy systemu "5-1 Pełny" (9.9). Libero nie należy do szóstki. W konfiguracji wskazujemy libero i dwóch zawodników, których zmienia (zwykle środkowych). Muszą stać naprzeciwko siebie: P1 i P4, P2 i P5 albo P3 i P6. Dzięki temu dokładnie jeden z nich jest zawsze w drugiej linii.

Zmieniany zawodnik jest w| Kto jest na boisku
P5 lub P6| Libero
P1, zagrywa przeciwnik| Libero
P1, zagrywamy my| Ten zawodnik, bo libero nie zagrywa
P2, P3 lub P4| Ten zawodnik

To wyliczenie, a nie system zmian: w trakcie seta użytkownik niczego nie klika. Zdarzenie zawodnika, którego według wyliczenia nie było na boisku, zapisuje się normalnie, z ostrzeżeniem.

### 9.8. Wynik seta

- Wynik automatyczny: suma punktów ze zdarzeń (3.3, 3.4).
- Korekty ręczne: +1 lub −1 dla wybranej drużyny. Każda jest osobnym wpisem, a edycja i usuwanie zdarzeń ich nie zmienia.
- Wynik rzeczywisty: wpisywany obowiązkowo przy zakończeniu seta. To oficjalny wynik seta.

Aplikacja porównuje wynik rzeczywisty z sumą dwóch pierwszych i pokazuje różnicę. Nie tworzy zdarzeń, żeby ją wyrównać. Zakończony set można otworzyć ponownie, poprawić i zakończyć z innym wynikiem. Do tego czasu jego historia jest zablokowana, także oznaczanie zdarzeń jako ulubione.

Nowy set można dodać, gdy wszystkie poprzednie są zakończone. Usunąć można tylko ostatni set, jeśli nie ma w nim wpisów ani nagrań, a mecz ma więcej niż jeden set.

Zakończenie meczu (zatwierdzone przez autora 27.12.2026):

- "Zakończ mecz" jest obok "Nowy set" i tylko wtedy, gdy wszystkie sety są zakończone; przed zakończeniem aplikacja pyta o potwierdzenie i pokazuje wynik;
- zakończony mecz znika z ekranów "Mecz" i "Dane meczu", także przez "Wstecz"; statystyki, film i strona oglądających działają dalej;
- do edycji wraca się przez "Przegląd meczów": "Otwórz", a potem "Edytuj mecz"; mecz staje się wtedy znów bieżący i trzeba go ponownie zakończyć;
- mecz jest w toku, dopóki nie zakończy się go przyciskiem, więc przerwa między setami niczego nie zmienia; mecze sprzed wersji 14 zapisu są w toku;
- lista meczów nie oznacza zakończonych, bo wymagałoby to zmiany w bazie.

### 9.9. System gry

Zatwierdzone przez autora 25.12.2026. Aplikacja zna dwa systemy. W obu numer rotacji to strefa rozgrywającego, a rotacje, punkty i statystyki liczą się tak samo.

System| Zasada
5-1 Pełny| Dwóch środkowych w szóstce, libero spoza szóstki zmienia ich w drugiej linii i nie zagrywa (9.7)
5-1 Uproszczony| Jeden środkowy i libero, obaj w szóstce i naprzeciwko siebie

Zamiana w systemie uproszczonym: gdy środkowy miałby przejść z P2 na zagrywkę, a libero z P5 do P4, zamieniają się miejscami. Libero zagrywa z P1, a środkowy idzie do P4. Środkowy gra więc zawsze z przodu (P4, P3, P2), a libero zawsze z tyłu (P1, P6, P5) i zagrywa dwa razy w każdym pełnym obrocie. Zamianę liczy aplikacja, w trakcie seta niczego się nie klika.

Wybór systemu:

- wskazuje się go w meczu: przy zakładaniu albo w "Danych meczu"; domyślnie "5-1 Pełny";
- konfiguracja seta podstawia system z meczu, a użytkownik może w tym secie wybrać inny;
- system zapisuje się w danych seta, więc późniejsza zmiana w meczu nie rusza skonfigurowanych setów;
- "Przepisz z seta" przenosi system razem z rotacją, ustawieniem i libero z wybranego wcześniejszego seta (z jego początku, bez późniejszych zmian zawodników);
- w systemie uproszczonym użytkownik wpisuje szóstkę i wskazuje libero; do wyboru są osoby z tylnej linii bez rozgrywającego i atakującego, a środkowy to osoba naprzeciwko;
- zmiana systemu w secie przelicza strefy i ostrzeżenia; nie zmienia wyniku, historii, numerów rotacji ani przypisania zdarzeń do zawodników, a można ją cofnąć;
- bez ustawienia w strefach system niczego nie zmienia;
- mecze sprzed tej zmiany mają "5-1 Pełny".

Inne systemy, np. 4-2, dodamy tylko na osobną decyzję.

### 9.10. Role w secie

Zatwierdzone przez autora 25.12.2026. Role: Rozgrywający, Atakujący, Przyjmujący, Środkowy, Libero.

Role pierwszego składu aplikacja wylicza z ustawienia:

Rola| Skąd
Rozgrywający| stoi w strefie rotacji początkowej
Atakujący| naprzeciwko rozgrywającego
Libero i środkowi| wskazani w systemie gry (9.7, 9.9)
Przyjmujący| pozostałe dwie osoby

- w systemie "5-1 Pełny" bez libero nie wiadomo, która para gra na środku, więc aplikacja o to pyta;
- przy zakończeniu seta role są już wpisane; poprawia się tylko niezgodne i wybiera rolę osobom, które mają zdarzenia, a nie było ich w ustawieniu;
- role są opcjonalne i niczego nie blokują; w zakończonym secie zmienia się je przyciskiem "Role w secie", bez otwierania seta;
- jedna osoba ma w secie jedną rolę, a w innym secie może mieć inną;
- zapisujemy tylko role wybrane ręcznie, inne niż wyliczone; po poprawieniu ustawienia pozostałe przeliczają się same;
- zmiana ról nie trafia do cofania i nie zmienia wyniku, historii ani rotacji;
- bez ustawienia w strefach role można wybrać tylko ręcznie.

### 9.11. Zmiany zawodników

Zatwierdzone przez autora 25.12.2026. Zmiana to wpis w historii: kto schodzi, kto wchodzi i w jakiej roli. Działa od swojego miejsca w historii.

- wchodzący przejmuje miejsce schodzącego w ustawieniu i jego kolej zagrywki;
- sama zmiana nigdy nie powoduje rotacji, także w środku serii zagrywek;
- numer rotacji należy do wyjściowego ustawienia zespołu, a nie do aktualnego rozgrywającego; po podwójnej zmianie rozgrywający może więc stać w innej strefie, niż wskazuje numer;
- podwójna zmiana to dwie kolejne zwykłe zmiany, bez akcji pomiędzy nimi;
- powrót to zwykła zmiana: wracający zajmuje miejsce osoby, za którą wchodzi;
- schodzić może też libero oraz środkowy, którego libero akurat zastępuje; libero zmienia się dalej z nowym środkowym, w obu systemach gry;
- wchodzący ma rolę od razu (9.10); jedna osoba ma w secie jedną rolę;
- dodanie, usunięcie i cofnięcie zmiany przelicza późniejsze strefy, rotacje, ostrzeżenia i podpowiedzi; nie zmienia wyniku ani przypisania zdarzeń do zawodników;
- ręczne korekty rotacji zostają ważne, także gdy zmianę dodano wstecz;
- zmiany się nie edytuje: usuwa się ją i dodaje od nowa;
- zmiana, która straciła podstawę (schodzącego nie ma już w szóstce albo wchodzący już w niej jest), zostaje w historii z ostrzeżeniem, ale nie działa;
- po zdarzeniu osoby spoza boiska aplikacja pyta, czy weszła na zmianę; pytanie jest opcjonalne i niczego nie blokuje;
- zmiana z tego pytania trafia przed akcję z pierwszym takim zdarzeniem; odpowiedź "Nie" zamyka pytanie dla tej osoby do końca seta (po odświeżeniu strony pojawi się znowu);
- zmianę można też dodać przyciskiem "Zmiana zawodnika" nad boiskiem albo między akcjami w historii;
- domyślnie podpowiadamy rolę, którą wchodzący ma już w tym secie, a bez niej rolę schodzącego;
- w domyślnej kolejności koszulek wchodzący zamienia się miejscem ze schodzącym, a własnej kolejności zmiana nie rusza;
- przepisowych limitów zmian nie sprawdzamy;
- bez ustawienia w strefach nie ma zmian, ale rejestrowanie działa.

## 10. Dane i model przechowywania

Dane powinny być przechowywane w uporządkowanej strukturze, umożliwiającej późniejsze filtrowanie, agregowanie i analizowanie statystyk.

Docelowo podstawowe informacje będą obejmowały:

- drużynę, do której należy mecz (4.2);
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

Istotne jest zachowanie relacji pomiędzy drużyną, meczem, setem, zawodnikami, akcjami i pojedynczymi zdarzeniami.

Aplikacja pracuje na jednym bieżącym meczu z dowolną liczbą setów. Po zalogowaniu baza przechowuje wiele meczów (10.4), a bieżący wybiera się z listy (10.5).

### 10.1. Model danych

Typy są w "src/types.ts".

Element| Co zawiera
Drużyna| stałe ID, nazwa, oznaczenie archiwizacji
Zawodnik| stałe ID, nazwa wyświetlana, oznaczenie archiwizacji
Przynależność| zawodnik, drużyna, numer na koszulce, data początku, data końca
Mecz| stałe ID, wersja reguł, nasza drużyna (ID i nazwa z chwili meczu), data, przeciwnik, system gry, strona atakującego przy przyjęciu w P1 (11.1), skład meczowy, sety, ID bieżącego seta
Skład meczowy| ID zawodnika, jego nazwa i numer z chwili meczu, oznaczenie, czy jest w składzie
Set| stałe ID, numer, nagrania, role wybrane ręcznie, konfiguracja początkowa, status, wynik rzeczywisty, historia, kroki cofania
Nagranie| stałe ID, nazwa, rodzaj (YouTube z ID filmu albo plik lokalny), oznaczenie usunięcia
Konfiguracja seta| system gry, strona atakującego przy przyjęciu w P1, rotacja początkowa, kto zagrywa pierwszy, ustawienie (strefa → ID zawodnika), libero i zawodnicy, z którymi się zmienia (dwóch w systemie pełnym, jeden środkowy w uproszczonym)
Historia| jedna lista wpisów w kolejności zapisania

ID meczu, setów, wpisów i zawodników są unikalne między meczami i komputerami (UUID). Nic nie mówią o kolejności: o niej decyduje miejsce na liście.

Drużyny, zawodnicy i przynależność są zapisane osobno od meczu, bo jedna drużyna gra wiele meczów. Data początku lub meczu może być nieznana (pusta) i wtedy jej nie zgadujemy. Zawodnik usunięty ze składu, na którego wskazują zdarzenia, zostaje w meczu jako nieaktywny, żeby historia znała jego nazwisko.

Rodzaje wpisów w historii:

- zdarzenie: moment w nagraniu (ID nagrania i sekunda) lub jego brak, zawodnik lub drużyna, rodzaj, wynik, rodzaj ataku, strefa ataku albo przyjęcia wybrana ręcznie, ulubione;
- uproszczone zdarzenie przeciwnika: moment w nagraniu lub jego brak, rodzaj, ulubione;
- korekta rotacji: ustawiona rotacja, zdarzenie, którego dotyczy, ostatni znany zagrywający;
- korekta wyniku: drużyna, +1 lub −1;
- zmiana zawodnika: kto schodzi, kto wchodzi, rola wchodzącego (9.11).

### 10.2. Jedno źródło prawdy

Zapisujemy tylko dane wprowadzone przez użytkownika. Resztę wyliczamy od początku seta po każdej zmianie, więc historia, rotacja, wynik i ustawienie nie mogą sobie przeczyć.

Doprecyzowanie punktu 9.5: rotacja jest przypisana do każdego zdarzenia, ale jako wartość wyliczana, a nie zapisana kopia. Zapisana kopia mogłaby się zdezaktualizować po edycji wcześniejszego zdarzenia.

Dla każdego zdarzenia aplikacja wylicza: set, numer akcji, rotację, drużynę zagrywającą, szóstkę w strefach, skład na boisku z libero, zdobyty punkt oraz wynik przed zdarzeniem i po nim. Te dane wystarczą do planowanych statystyk: punkty, atak, przyjęcie i zagrywka w rotacjach, skuteczność zawodników w ustawieniach oraz zestawienia zawodników na boisku.

Zmiany zawodników są osobnym rodzajem wpisu w historii, a istniejących wpisów nie zmieniają (9.11).

### 10.3. Zasady modelu danych

Założenia zatwierdzone przez autora 24.12.2026 po audycie. Elementy modelu opisuje punkt 10.1.

- przy nowym meczu nasza drużyna i data są obowiązkowe, a przeciwnik opcjonalny;
- mecz zapisany przed tą zmianą może nie mieć daty; aplikacja prosi o jej uzupełnienie, ale nie blokuje pracy;
- nazwa i numer zawodnika są zapisane w składzie meczowym, więc późniejsza zmiana jego danych lub przynależności nie zmienia starych meczów; statystyki z wielu meczów łączy stałe ID zawodnika;
- kolejność wpisów jest jawna: w pliku i w bazie to kolejność na liście w dokumencie meczu; nigdy nie wynika z ID ani z czasu w nagraniu;
- wersja formatu opisuje kształt danych, a wersja reguł katalog i punktację, według których liczymy mecz;
- każdy nowy wynik lub rodzaj zdarzenia podnosi wersję formatu, żeby starsza aplikacja odmówiła odczytu, zamiast pokazać zły wynik;
- ID w katalogu nigdy nie zmieniają znaczenia; nowe znaczenie dostaje nowe ID;
- plik meczu zawiera drużynę i zawodników, których dotyczy;
- bez logowania aplikacja przechowuje jeden bieżący mecz, a po zalogowaniu mecze zostają w bazie (10.4);
- rozpoczęcie nowego meczu wymaga ostrzeżenia i nigdy nie nadpisuje poprzedniego po cichu: przed zmianą można zapisać go do pliku, a potem wczytać z powrotem;
- bez logowania przeglądarka pamięta tylko jedną kopię poprzedniego meczu, więc aplikacja uprzedza także o zastąpieniu tej kopii.

Migracja dotychczasowego meczu: kopia oryginału zostaje w przeglądarce, a wynik, rotacje, akcje, korekty, nagrania i cofanie muszą być takie same jak przed zmianą. Czternastu zawodników z listy w kodzie dostaje te same stałe ID na każdym komputerze.

Zasady dla Supabase (role, dostęp, tabele, konflikty wersji i kopia zapasowa) są w "docs/BAZA.md". Jedna osoba edytuje mecz, pozostali mają podgląd, a ulubione zdarzenia są wspólne.

### 10.4. Logowanie i praca z bazą

Zatwierdzone przez autora 25.12.2026 i wdrożone w etapach 9A–10C, z zasadą dla publicznego adresu z etapu 11. Tu jest działanie widoczne dla użytkownika, a szczegóły opisuje "docs/BAZA.md".

Logowanie:

- logują się tylko admin i statystycy, e-mailem i hasłem; konta zakłada admin poza aplikacją;
- pod publicznym adresem trzeba się raz zalogować; potem brak internetu i wygaśnięcie logowania nie przerywają rejestrowania;
- w wersji uruchomionej na własnym komputerze logowanie jest dodatkiem: bez niego i bez internetu rejestrowanie działa tak jak dotąd;
- po zalogowaniu widać dane z bazy, a bez logowania tylko dane tej przeglądarki; nie mieszają się, a dane sprzed logowania wracają po wylogowaniu;
- aplikacja pamięta logowanie po zamknięciu przeglądarki, a jego wygaśnięcie nie przerywa rejestrowania;
- wylogowanie najpierw wysyła ostatnie zmiany; gdy się nie uda, aplikacja uprzedza, a zmiany czekają w przeglądarce na następne logowanie.

Drużyny i zawodnicy z bazy:

- ekran jest ten sam, ale zmiany wymagają internetu; bez niego widać ostatnio pobrane drużyny;
- drużyny tworzy, nazywa, archiwizuje i usuwa admin; statystyk zmienia zawodników, numery i okresy w swoich drużynach;
- gdy baza odmówi zapisu, formularz zostaje otwarty, a aplikacja podaje powód.

Zapis meczu:

- każda zmiana trafia od razu do przeglądarki, a chwilę później sama do bazy; rejestrowanie nigdy nie czeka na internet;
- górny pasek ekranu meczu pokazuje, czy zmiany są już w bazie, a jeśli nie, to dlaczego;
- na nowym komputerze aplikacja otwiera ostatnio zmieniony mecz.

Pytania, które zatrzymują rejestrowanie, żeby nie powstały dwie wersje meczu:

Sytuacja| Co można zrobić
Mecz jest otwarty na innym komputerze| przejąć edycję albo obejrzeć statystyki; po przejęciu tamten komputer przestaje zapisywać
Mecz zmieniono w dwóch miejscach| porównać obie wersje i wybrać jedną; druga sama pobiera się do pliku
Mecz usunięto z bazy| zapisać go ponownie albo pobrać do pliku; sam do bazy nie wraca

Decyzję można odłożyć i wrócić do menu. Aplikacja nigdy nie scala ani nie nadpisuje wersji sama.

### 10.5. Przegląd meczów

Zatwierdzone przez autora 25.12.2026 (etap 10D). Lista jest dostępna tylko po zalogowaniu.

- wiersz pokazuje datę, drużynę i przeciwnika, wynik meczu w zakończonych setach, wyniki setów i ostatnią zmianę; set w toku ma napis "w toku", bez wyniku;
- mecze bez daty są na górze, a dalej od najnowszego; można wybrać jedną drużynę, a gdy mecze mają rozgrywki, także rozgrywki (jest wtedy też ich kolumna);
- lista oznacza bieżący mecz, mecz czekający na wysłanie i otwarty na innym komputerze;
- "Otwórz" przy zakończonym meczu najpierw pyta, czy otworzyć go do edycji (9.8);
- "Otwórz" i "Statystyki podstawowe" ustawiają mecz jako bieżący, ale same statystyki nie zajmują go do edycji; "Statystyki zaawansowane" nie zmieniają bieżącego meczu;
- przed przejściem do innego meczu aplikacja pyta o niezapisany szkic akcji; pozostałe zmiany zostają i wysyłają się same;
- usuwa tylko admin, po potwierdzeniu i z możliwością zapisu do pliku; usuniętego meczu nie da się przywrócić;
- bez internetu widać tylko mecze zapisane w tej przeglądarce i nie da się ich usuwać.

### 10.6. Kopia zapasowa

Zatwierdzona przez autora 25.12.2026 (etap 10E). Zabezpieczenie na wyjątkowe sytuacje: pomyłkowe usunięcie meczu, kłopot z projektem Supabase albo zmiana dostawcy bazy. Zasady odtwarzania są w "docs/BAZA.md", punkt 5:

- ekran widzi tylko zalogowany admin; otwiera go mały przycisk pod kafelkami menu, obok daty ostatniej kopii z tej przeglądarki;
- pobranie zapisuje całą bazę do pliku; gdy jakiś mecz czeka na wysłanie, aplikacja najpierw proponuje go wysłać;
- odtworzenie pokazuje przed zapisem, co zostanie dodane, ile już jest w bazie i co się różni; dodaje tylko brakujące dane i tylko po potwierdzeniu;
- gdy odpowiedź na zapis nie dotrze, aplikacja mówi, że wynik jest niepewny; ponowne wczytanie tego samego pliku to rozstrzyga i niczego nie dubluje;
- plik z uszkodzonym meczem jest odrzucany w całości;
- gdy w przeglądarce są drużyny, których nie ma w bazie, ten sam ekran proponuje je przenieść (etap 10F); po przeniesieniu propozycja znika.

### 10.7. Udostępnianie do oglądania

Zatwierdzone przez autora 25.12.2026 i wdrożone (etapy 11A i 11B). Zasady dostępu i publikację opisuje "docs/BAZA.md", punkt 1.

- link tworzy, kopiuje, wymienia i wyłącza admin na ekranie drużyn, dla każdej drużyny osobno; wymiana i wyłączenie wymagają potwierdzenia;
- obok linku widać, ile meczów drużyny jest przez niego widocznych, i można podać zakres dat;
- mecz udostępnia admin albo statystyk na ekranie "Przegląd meczów"; mecz, którego nie ma jeszcze w bazie, trzeba najpierw wysłać;
- gdy udostępnionego meczu nie widać przez link, lista mówi dlaczego: drużyna nie ma linku, mecz nie ma daty albo jest poza zakresem;
- zawodnika ukrywa i przywraca admin w jego edycji; statystyk widzi, że jest ukryty;
- nagrania włącza i wyłącza admin przy linku, dla każdej drużyny osobno; na początku są wyłączone;
- wszystkie te zmiany wymagają internetu i działają od razu.

Strona dla oglądających, pod adresem z linku:

- pokazuje udostępnione mecze drużyny i te same statystyki co aplikacja; niczego nie da się na niej zmienić;
- ma zakładki "Mecze" i "Statystyki zaawansowane" (11.1), a gdy któryś udostępniony mecz ma rozgrywki, także "Rozgrywki" (10.8); przy meczu są "Statystyki podstawowe" i przycisk "Statystyki zaawansowane tego meczu";
- na telefonie najpierw jest lista meczów, a po wybraniu statystyki; tabela przewija się w bok, a nazwiska zostają na miejscu;
- na laptopie lista jest obok statystyk i od razu otwiera się najnowszy mecz;
- "Wstecz" w przeglądarce wraca do listy, a odświeżenie zostawia otwarty mecz i pokazuje poprawki;
- ukryty zawodnik jest na końcu listy, bez numeru;
- gdy admin włączy nagrania przy linku drużyny, a mecz ma film z YouTube, dochodzi widok "Film i akcje": kliknięcie akcji włącza film 5 sekund przed zapisanym czasem (lista zostaje w tym samym miejscu), a akcje można ograniczyć do seta, zawodnika i wyróżnionych;
- akcje bez czasu i z usuniętego nagrania są na liście, ale nie da się ich kliknąć;
- gdy nie ma czego pokazać, strona mówi dlaczego: nieaktualny link, brak meczów, brak internetu albo chwilowo niedostępna baza;
- admin otwiera ją przyciskiem "Zobacz jako oglądający" przy linku drużyny.

Układ filmu i listy akcji u oglądających:

- Na telefonie film oraz wybór seta, zawodnika i wyróżnionych akcji zostają u góry, a przewija się lista akcji. Nagłówek z wynikiem i przełącznik „Statystyki / Film i akcje” odjeżdżają.
- Gdy telefon jest trzymany poziomo, film nie jest przypięty, a kliknięcie akcji przewija stronę do niego.
- Na laptopie film zajmuje jak najwięcej miejsca: listy meczów nie ma (wraca się przyciskiem „Mecze”), a wąska lista akcji jest obok filmu i przewija się osobno. Film rośnie razem z oknem, ale zawsze mieści się w nim w całości.
- Filtr „Wyróżnione” działa na telefonie i laptopie i łączy się z wyborem seta i zawodnika. Pokazuje akcje oznaczone gwiazdką przy rejestrowaniu.

### 10.8. Rozgrywki

Zatwierdzone przez autora 28.12.2026. Ekran jest dostępny tylko po zalogowaniu.

- lista rozgrywek jednej drużyny: trwające, na żądanie zakończone, oraz "Bez rozgrywek"; można dodać nowe, zmienić nazwę, zakończyć i wznowić;
- bilans meczów, sety i małe punkty liczą tylko mecze zakończone przyciskiem "Zakończ mecz"; mecz wygrywa ten, kto ma więcej setów, a małe punkty to suma wyników rzeczywistych setów;
- side-out, "Gra drużyny" i "Wyróżniają się" obejmują wszystkie mecze z listy, także w toku, i liczą się tymi samymi wzorami co statystyki zaawansowane;
- "Wyróżniają się" ma po trzy miejsca (przy remisie więcej, najwyżej pięć wierszy) w kategoriach: punkty, asy, punkty blokiem, asysty, punkty atakiem, skuteczność ataku, pozytywne przyjęcia i ich procent; do obu procentów liczą się osoby z co najmniej 10 atakami albo przyjęciami;
- oglądający z linku mają takie samo podsumowanie w zakładce "Rozgrywki": tylko z udostępnionych meczów, bez "Bez rozgrywek" i bez wyróżniania ukrytych zawodników; na telefonie trzecia zakładka nazywa się "Zaawansowane";
- z ekranu otwiera się statystyki zaawansowane z meczów wybranych rozgrywek albo z jednego meczu;
- usuwania rozgrywek w aplikacji nie ma.


## 11. Przyszłe kierunki rozwoju

Część tych funkcji jest już wdrożona: moduł analityczny (11.1) i nagrania z YouTube (11.4). Pozostałe to pomysły na kolejne etapy, a nie wymagania do natychmiastowej implementacji.

### 11.1. Moduł analityczny

Statystyki podstawowe, czyli szybki podgląd bieżącego meczu (zatwierdzone przez autora 24.12.2026, do 26.12.2026 pod nazwą "Statystyki meczu"):

- osobny moduł w menu; pokazuje cały mecz albo jeden set i niczego w meczu nie zmienia;
- podsumowanie i po jednej tabeli na element, zamiast jednej bardzo szerokiej;
- "Punkty zdobyte" i "Punkty stracone" to zdarzenia, które według tabeli punktów (3.3) dają punkt nam albo przeciwnikowi; stracone to błędy we wszystkich elementach i zablokowany atak;
- "Ratio" w podsumowaniu to różnica: punkty zdobyte minus stracone; obok liczby ataków jest liczba ataków punktowych;
- w tabeli są tylko osoby z zapisanym zdarzeniem w wybranym zakresie; zdarzenia przypisane drużynie mają osobny wiersz "Drużyna";
- tabelę można przełączyć z zawodników na role (9.10); pod nazwiskiem jest rola, a pod rolą nazwiska; zdarzenia osób bez roli trafiają do wiersza "Bez roli", więc suma się zgadza;
- korekty ręczne wyniku nie trafiają do zawodników ani rotacji; są pokazane osobno;
- w każdej zakładce i w tabeli rotacji można sortować po kolumnach: od największej liczby, od najmniejszej, a za trzecim kliknięciem wraca zwykła kolejność (numery, P1–P6); przywraca ją też nagłówek pierwszej kolumny; "Drużyna" i "Razem" zostają na dole; zmiana zakładki czyści sortowanie zawodników (zatwierdzone 29.12.2026);
- same liczby; procenty i analizy są w statystykach zaawansowanych;
- gdy mecz ma nagranie, liczby w tabeli zawodników (także w wierszach "Drużyna" i "Razem") można kliknąć: kliknięcie tylko zaznacza, a film otwiera przycisk "Zobacz akcje" na pasku u dołu, tak jak w statystykach zaawansowanych; "Wróć do statystyk" zachowuje set, zakładkę, sortowanie i zaznaczenie; bez klikania zostają "Ratio", widok ról, tabela rotacji i "Skąd się wziął wynik"; oglądający z linku ma to samo tylko wtedy, gdy drużyna udostępnia nagrania (zatwierdzone 29.12.2026).

Statystyki zaawansowane (wskaźniki i zasady zatwierdzone przez autora 26.12.2026; wdrożone, także na stronie dla oglądających):

Osobny moduł w menu, dla wybranych meczów jednej drużyny. Trzy widoki: zawodnik (otwiera się pierwszy), porównanie zawodników i drużyna. Bez logowania działa dla bieżącego meczu z przeglądarki. Wskaźniki są wzorowane na protokole TAURON Ligi mężczyzn. Oglądający z linkiem mają ten sam moduł (10.7), ale tylko z udostępnionych meczów.

Wygląd zaakceptowany przez autora 26.12.2026:

- sekcje: Podsumowanie, Zagrywka, Przyjęcie, Rozegranie, Atak, Obrona i Blok; widać jedną naraz, tak samo w każdym z trzech widoków;
- widoki są w kolejności: Drużyna (domyślna), Zawodnik, Porównanie;
- Podsumowanie ma kartę każdego elementu z najważniejszymi liczbami i przejściem do jego zakładki; + i − na karcie to punkty zdobyte i stracone; w widoku drużyny karta wskazuje osobę z największą liczbą (nie procentem, żeby nie wygrywała jedna udana próba), a w widoku zawodnika podaje wynik całej drużyny; porównanie w Podsumowaniu ma kolumny z każdego elementu i wyróżnia najlepszy wynik (projekt: https://claude.ai/artifact/NoRvyNXZZFw375W8aqARfa);
- kliknięcie strefy na boisku pokazuje wszystkich, którzy z niej atakowali, zgodnie z wybranym przyjęciem i rotacją; kolejność zależy od tego, co pokazują kolory;
- numer zawodnika przy nazwisku ma znak #, np. "#4 Bartek";
- w każdej sekcji jest legenda "Jak to liczymy" z jej wzorami; można ją ukryć;
- domyślnie liczą się wszystkie mecze drużyny; można wybrać pojedyncze, ostatnie 5 albo zakres dat; otwarcie z menu wraca do wszystkich, a otwarcie przy meczu wybiera tylko jego;
- meczów, których nie udało się pobrać, statystyki nie obejmują, a ekran mówi, których;
- admin i statystyk otwierają moduł z menu albo przyciskiem przy meczu w "Przeglądzie meczów";
- oglądający ma pod linkiem dwie zakładki: "Mecze" (pierwsza) i "Statystyki zaawansowane" ze wszystkich udostępnionych meczów; przycisk "Statystyki zaawansowane tego meczu" otwiera drugą zakładkę z wybranym tylko tym meczem; ukryty zawodnik jest w niej bez nazwiska i numeru.

Wskaźnik zawodnika| Wzór
Punkty zdobyte| punkty z ataku + asy + punkty blokiem
Breakpoint (punkty przy własnej zagrywce)| jw., tylko w akcjach, w których zagrywa nasza drużyna
Ratio| zdobyte − stracone (jak w statystykach podstawowych)
Zagrywka: asy, błędy| liczba i % zagrywek
Zagrywka: efektywność| (asy − błędy) / zagrywki
Zagrywka: akcje wygrane| akcje wygrane przy jego zagrywce / jego zagrywki
Przyjęcie: pozytywne %| (perfekcyjne + pozytywne) / przyjęcia
Przyjęcie: perfekcyjne %| perfekcyjne / przyjęcia
Przyjęcie: błędy| liczba i % przyjęć
Atak: skuteczność| punkty / ataki
Atak: efektywność| (punkty − błędy − zablokowane) / ataki
Blok| punkty i wybloki, liczby
Obrona| obrony po ataku, asekuracje, freeballe i błędy, każda liczba osobno
Rozegranie: asysty| wystawy, po których następny atak dał punkt
Rozegranie: dokładność| pozytywne / (pozytywne + negatywne + błędy), bez wystaw sytuacyjnych

Wskaźnik drużyny| Wzór
Side-out| akcje wygrane przy zagrywce przeciwnika / wszystkie takie akcje
Własna zagrywka| akcje wygrane przy naszej zagrywce / wszystkie takie akcje
Side-out po dobrym przyjęciu| akcje wygrane po przyjęciu perfekcyjnym lub pozytywnym / wszystkie takie
Side-out po złym przyjęciu| akcje wygrane po przyjęciu negatywnym / wszystkie takie

- side-out i własną zagrywkę pokazujemy też w każdej rotacji;
- procent widać od pierwszej próby, zawsze z liczbami, np. "100% (1/1)"; przy zerze prób jest kreska;
- akcja bez punktu i korekty ręczne nie wchodzą do side-outu ani własnej zagrywki, a ekran pokazuje, ile ich było;
- przy podwójnym punkcie w akcji o jej wygraniu decyduje pierwszy, a liczbę kolejnych ekran pokazuje osobno;
- zdarzenia po punkcie w tej samej akcji należą już do następnej wymiany, której początku nie zapisano: zagrywa w niej zdobywca punktu;
- set bez żadnej akcji nie jest rozegrany.

Atak po przyjęciu. Każdy atak należy do jednej grupy:

- po dobrym przyjęciu: pierwszy atak po przyjęciu perfekcyjnym lub pozytywnym;
- po złym przyjęciu: pierwszy atak po przyjęciu negatywnym;
- kontratak: każdy późniejszy atak oraz ataki przy naszej zagrywce;
- bez zapisanego przyjęcia: atak przy zagrywce przeciwnika w akcji, w której przyjęcia nie zapisano;
- "pierwszy" to atak, przed którym po przyjęciu było najwyżej rozegranie; liczy się przyjęcie drużyny, bez względu na to, kto przyjmował.

Strefa ataku. Miejsce w ustawieniu mówi tylko, czy zawodnik jest z przodu, czy z tyłu. Stronę wyznacza jego rola w secie (9.10):

- z przodu: przyjmujący 4, środkowy 3, atakujący 2, rozgrywający 2; z tyłu: przyjmujący 6, atakujący 1;
- wyjątek: gdy przyjmujemy, a atakujący stoi w strefie 4 (rozgrywający w strefie 1), atakujący atakuje z 4, a przyjmujący z przodu z 2, przez całą akcję i w każdej akcji aż do przejścia; przy naszej zagrywce atakujący atakuje z 2;
- wyjątek można wyłączyć wyborem "Atakujący przy przyjęciu w P1": "zostaje na lewej" (domyślnie) albo "przebiega na prawą"; wybiera się go tak jak system gry (9.9): w meczu, z możliwością zmiany w secie, a nie przy każdej akcji;
- "Przepisz z seta" przenosi też ten wybór, a jego zmiana przelicza wszystkie strefy automatyczne;
- strefę pojedynczego ataku można zmienić ręcznie małym przyciskiem obok napisu "Rodzaj ataku"; zwykły atak nie wymaga kliknięcia, a ręczna zmiana nie zależy od późniejszych przeliczeń;
- wybór strefy podpowiedzianej przywraca automatyczną; zmiana zawodnika przed zapisaniem kasuje ręczny wybór;
- libero, środkowy z tyłu, rozgrywający z tyłu oraz atak bez ustawienia lub roli mają strefę "Nieznana"; ich liczba stoi obok boiska;
- heatmapa pokazuje punkty, stracone, próby, skuteczność albo efektywność w strefach, z filtrem zawodnika, rotacji i ataku po przyjęciu (kliknięcie wiersza tabeli); na początek tylko atak.

Strefa przyjęcia (zasady i projekt zaakceptowane przez autora 26.12.2026: https://claude.ai/artifact/5uoawfZJ7JdVT6rmjddmmD). Miejsce w ustawieniu nie mówi, gdzie zawodnik przyjmuje, więc aplikacja wylicza to z ról i zasad ustawienia:

- przyjmuje trójka: dwaj przyjmujący i libero; dzielą boisko na strefy 5 (lewa), 6 (środek) i 1 (prawa); w składzie bez libero zamiast niego przyjmuje środkowy z tyłu;
- przyjmujący z przodu przyjmuje z lewej, bo stamtąd atakuje, także w P4 i w P1, gdy atakujący przebiega na prawą;
- wyjątek: w P1, gdy atakujący zostaje na lewej, przyjmujący z przodu przyjmuje z prawej (ten sam wybór co przy strefie ataku);
- przyjmujący z tyłu i libero zajmują dwie pozostałe strefy, od lewej w kolejności 5, 6, 1 z ustawienia; zamiana miejsc byłaby błędem ustawienia;
- przyjęcie osoby spoza trójki, bez ustawienia lub bez ról ma strefę "Nieznana"; liczba takich przyjęć stoi pod boiskiem;
- strefę pojedynczego przyjęcia można zmienić ręcznie małym przyciskiem obok napisu "3. Rezultat", na tych samych zasadach co przy ataku; strefy 4, 3 i 2 (np. skróty) powstają tylko z ręcznego wyboru;
- boisko w sekcji "Przyjęcie" pokazuje procent pozytywnych, procent perfekcyjnych, liczbę przyjęć albo błędy, z filtrem rotacji, a pasek w strefie podział na wyniki;
- tabela obok pokazuje, kto i jak przyjmował na całym boisku, a po kliknięciu strefy tylko w niej; liczbę można zaznaczyć i obejrzeć (11.4);
- to strefa, za którą zawodnik odpowiadał, a nie dokładne miejsce, w które spadła piłka.

Rozkład wystaw (zasady i projekt zaakceptowane przez autora 26.12.2026: https://claude.ai/artifact/GLJKBokPDgL1QThU3bNZk2). Sekcja "Rozegranie", widoki "Drużyna" (wszystkie wystawy) i "Zawodnik" (tylko jego):

- wystawa poszła do osoby, która zaatakowała zaraz po niej; nie wymaga to żadnego dodatkowego klikania i działa też dla starszych meczów;
- pierwsza tabela pokazuje, do kogo idą piłki: wystawy, udział, asysty i skuteczność ataku; druga udział w każdej rotacji, z zawodnikami w wierszach i P1-P6 w kolumnach, żeby przy większym składzie przewijać w dół, a nie w bok;
- obie tabele zmienia wybór sytuacji: wszystkie, po dobrym przyjęciu, po złym przyjęciu, kontratak (ten sam podział co w ataku) i sytuacyjne;
- wystawa sytuacyjna wlicza się do rozkładu i jest też w swojej sytuacji, np. po złym przyjęciu, więc liczby na przyciskach nie sumują się do "Wszystkie";
- skuteczność ma ten sam wzór co w ataku, ale obejmuje tylko ataki po wystawie; pod tabelą drużyny jest liczba ataków bez zapisanej wystawy i skuteczność razem z nimi, zawsze równa tej z zakładki "Atak";
- wystawy bez zapisanego ataku i błędy rozegrania są poza rozkładem, a ich liczby są pod tabelą;
- liczbę wystaw można zaznaczyć i obejrzeć (11.4); na filmie ten wybór jest osobnym filtrem, który można zdjąć.

Wiele meczów. Do wyboru są trzy układy:

- suma, średnia na mecz i średnia na set;
- procenty są w każdym układzie liczone ze wszystkich prób, a uśredniamy tylko liczby;
- mecz lub set liczy się zawodnikowi, gdy był w szóstce, był libero, wszedł na zmianę albo ma zapisane zdarzenie.

Jeden mecz i jego sety (zasady i projekt zaakceptowane przez autora 26.12.2026: https://claude.ai/artifact/QpTbeQHpKZXibmQHQjKinX):

- gdy wybrany jest jeden mecz z co najmniej dwoma rozegranymi setami, nad widokami są przyciski "Cały mecz", "Set 1", "Set 2" itd. z wynikami; przy kilku meczach wyboru seta nie ma;
- wybrany set zawęża wszystkie zakładki i widoki oraz "Zobacz akcje" (11.4); zostaje przy zmianie zakładki i zawodnika, a zmiana meczów go kasuje;
- przy jednym secie nie ma wyboru sumy i średnich, bo to te same liczby;
- "Set po secie" zastępuje wtedy "Mecz po meczu" w każdej zakładce, w widokach "Drużyna" i "Zawodnik", z tymi samymi kolumnami; zawsze ma wszystkie rozegrane sety, a wybrany jest podświetlony; numer seta w tabeli też go wybiera;
- w "Podsumowaniu" drużyny tabela ma dodatkowo side-out i własną zagrywkę;
- zawodnik zostaje wybrany także w secie, w którym nie grał; ekran wtedy o tym mówi.

Czego nie da się policzyć, opisuje docs/OGRANICZENIA.md ("Ograniczenia statystyk").

Dalszy rozwój:

- strefy bloku na zasadach podobnych do strefy ataku.

### 11.2. Zarządzanie meczami

Wdrożone: tworzenie meczów ze składem (4.4), sety i wyniki (9), zapis i lista meczów (10.4, 10.5).

### 11.3. Integracja z danymi zewnętrznymi

Pomysły, jeszcze niewdrożone:

- eksport danych do Google Sheets;
- automatyczne przygotowywanie zestawień dla drużyny.

### 11.4. Obsługa nagrań

Zasady zaakceptowane przez autora 23.12.2026. Nagranie jest dodatkiem: wszystkie funkcje statystyczne działają bez niego.

Nagrania:

- źródłem jest link YouTube albo plik MP4 z dysku użytkownika;
- nagrania należą do seta; set może mieć ich dowolnie wiele, np. gdy film jest przerwany;
- mecz pokazuje zbiorczą listę nagrań ze wszystkich setów;
- plik MP4 nie jest nigdzie wysyłany, a jego ścieżki nie zapisujemy;
- użytkownik sam wskazuje plik MP4, a aplikacja nie sprawdza, czy to ten sam film co poprzednio;
- w trakcie jednej sesji przełączanie wskazanych plików nie wymaga ponownego wyboru; po odświeżeniu lub ponownym uruchomieniu plik trzeba wskazać jeszcze raz;
- działanie nie zależy od rodzaju przeglądarki;
- nowy set może użyć nagrania z wcześniejszego seta bez wklejania linku; dostaje wtedy własne nagranie, niezależne od tamtego;
- po odświeżeniu strony i w nowym secie z tym samym filmem odtwarzanie zaczyna się 5 sekund przed ostatnią zapisaną akcją; film sam się nie włącza, a do jego włączenia zdarzenia zapisują się bez timestampu (29.12.2026).

Timestampy:

- czas i aktywne nagranie zapisują się same w chwili rejestracji, także dla "Punktu przeciwnika" i "Błędu przeciwnika";
- czas przechowujemy z dokładnością do 0,1 sekundy, a w historii pokazujemy w czytelnej formie;
- bez nagrania zdarzenie zapisuje się normalnie, a w historii zamiast czasu jest "–";
- edycja zdarzenia nie zmienia jego timestampu; zmiana wymaga osobnej, świadomej operacji;
- w formularzu edycji można ustawić czas z filmu albo go usunąć; zmiana zapisuje się razem z edycją i można ją cofnąć;
- kliknięcie timestampu przenosi 5 sekund przed zapisany moment i zatrzymuje film; zapisany czas się nie zmienia (ustalone 27.12.2026, wcześniej dokładnie do zapisanego momentu);
- rejestracja nie zatrzymuje filmu; jedyny wyjątek to drugi punkt w tej samej akcji (3.3);
- timestampy działają w setach aktywnych i zakończonych;
- nagranie, na które nie wskazuje żadne zdarzenie, po usunięciu znika całkowicie;
- po usunięciu nagrania używanego w zdarzeniach jego dane i powiązania zostają; nagranie jest oznaczone jako usunięte, a timestampy są widoczne, ale nieaktywne; ponowne dodanie tego samego linku w secie je przywraca.

Odtwarzacz nie zmienia zasad edycji: zakończony set nadal można ponownie otworzyć i poprawić (9.8).

Film i akcje oraz przebieg seta (zasady zaakceptowane przez autora 26.12.2026; projekt: https://claude.ai/artifact/JLC4e3Dat49esnFhGn6EFa):

- ekran filmu jest dla oglądających i w aplikacji (z ekranu "Statystyki podstawowe"); ma listę akcji, przyciski "Poprzednia" i "Następna" oraz filtry: set, zawodnik, rodzaj akcji (także punkty zdobyte i stracone, breakpointy, zagrywki w wygranych akcjach i asysty), wynik i wyróżnione;
- akcje nie odtwarzają się same po kolei, bo nie wiadomo, kiedy akcja się kończy;
- wykres pokazuje przewagę po każdej zmianie wyniku, serie od 4 punktów i ręczne korekty; jest zwijany, a przeglądarka pamięta wybór;
- kliknięcie kropki na wykresie tylko podświetla akcję na liście i nie rusza filmu;
- w statystykach zaawansowanych kliknięcie liczby tylko ją zaznacza; film otwiera osobny przycisk "Zobacz akcje" na pasku u dołu, żeby nie dało się przejść przez przypadek; "Wstecz" i "Wróć do statystyk" zachowują zaznaczenie;
- lista ma dokładnie te akcje, z których składa się liczba, a przy procencie te z licznika; nie da się zaznaczyć tylko Ratio i efektywności, bo są różnicą;
- bez filmu albo bez zgody na nagrania wykres i najdłuższe serie są przy statystykach podstawowych.

Przenoszenie meczu między komputerami:

- cały mecz można wyeksportować do pliku i wczytać na innym komputerze; plik zawiera skład, sety, historię, timestampy i linki, ale nie filmy ani ścieżki;
- wczytanie pliku zastępuje bieżący mecz, więc aplikacja pyta o zgodę i zachowuje kopię zastąpionego meczu, do której można wrócić (4.4);
- po zalogowaniu mecz przenosi baza (10.4), a plik jest kopią zapasową; bez logowania plik pozostaje jedynym sposobem.

### 11.5. Rozbudowa aplikacji

- dodatkowe zakładki i moduły;
- wygodniejsze zarządzanie zawodnikami;
- bardziej zaawansowane narzędzia do analizy nagrań;
- dalsza automatyzacja rejestrowania zdarzeń.

## 12. Zasady projektowe

Podczas rozwoju VBStat należy przestrzegać następujących zasad:

1. Logika siatkarska jest nadrzędna. Aplikacja ma odzwierciedlać rzeczywisty przebieg gry i sposób interpretacji zdarzeń.
2. Szybkość obsługi jest kluczowa. Rejestrowanie zdarzeń nie może odciągać uwagi od oglądania meczu.
3. Automatyzacja z możliwością korekty. System powinien sam wykonywać powtarzalne czynności, ale użytkownik musi zachować kontrolę.
4. Spójność danych. Edycja lub usunięcie wcześniejszego zdarzenia nie może pozostawiać błędnych zależności w historii.
5. Rozwój etapami. Nie należy implementować wszystkich przyszłych funkcji od razu.
6. Przygotowanie na rozbudowę. Aktualne rozwiązania powinny umożliwiać późniejsze dodanie zarządzania meczami, setami, bazą danych i modułem analitycznym.
7. Brak samowolnych zmian koncepcji. Jeżeli implementacja wymaga zmiany wcześniej ustalonych zasad, należy najpierw przedstawić problem i możliwe rozwiązania użytkownikowi.

---

## 13. Podział na stan obecny i przyszłość

Dokument opisuje docelową koncepcję aplikacji, a nie listę funkcji już zaimplementowanych.

Aktualny stan techniczny i lista ukończonych funkcji powinny być prowadzone osobno w "docs/STAN.md".

Konkretne zadania programistyczne, kryteria akceptacji i ograniczenia bieżących prac powinny znajdować się w "docs/ZADANIA.md".

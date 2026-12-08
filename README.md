# Token AI ($TAI)

Warstwa analityczna dla traderow Solany. Aplikacja przyjmuje adres portfela lub adres kontraktu tokena, zapisuje wynik analizy i prezentuje przeslanki do dalszego researchu. Nie stanowi porady inwestycyjnej.

## MVP

- analiza adresu portfela: aktywa, liczba transakcji, styl zachowania oraz przeslanki;
- analiza tokena: koncentracja posiadaczy, płynnosc, ryzyka i przeslanki;
- historia analiz i lista obserwowanych adresow;
- strona internetowa do wprowadzania adresu i przeglądania raportów, korzystająca z API;
- trwale przechowywana historia w SQLite (docelowo PostgreSQL).

Szczegoly zakresu, zespolu i decyzji technicznych znajduja sie w [karcie projektu](docs/karta-projektu.md). Backlog jest w [Jira Token AI](https://zut-team-p5etyzyo.atlassian.net/jira/software/projects/TAI/boards/2/backlog).

Formularz `/analysis` otwiera `/token/{address}`. Raport pokazuje stan ladowania, rzeczywiste dane rynkowe z DEX Screener, brak par lub czytelny blad z mozliwoscia ponowienia. Odswiezenie zachowuje adres w URL i ponownie pobiera snapshot. Raport korzysta z dzialajacego `POST /analyses/token` z TAI-7; osobny `POST /api/token-analyses` pozostaje szkieletem przyszlej kolejki, a nie zrodlem gotowego raportu. Tryb Wallet pokazuje aktywność w próbce najnowszych transakcji z Solscan. AI, pozostali dostawcy i historia analiz sa planowane. Wykres na stronie glownej jest ilustracja, nie danymi rynkowymi.

## Zespol

| Osoba | Rola | GitHub login |
| --- | --- | --- |
| Jakub Rossa | Lider | [Rosolek11](https://github.com/Rosolek11) |
| Filip Dejer | Tester | do uzupelnienia |
| Jakub Makutynowicz | Developer | [jakub-wq](https://github.com/jakub-wq) |
| Michal Maszalo | Developer | do uzupelnienia |

Kazda osoba dopisuje swoj login GitHub w osobnym branchu i otwiera Pull Request do `main`. Instrukcja: [docs/onboarding-github.md](docs/onboarding-github.md).

## Szybki start

Wymagany jest Python 3.11+.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Strona: `http://127.0.0.1:8000/`. Interaktywna dokumentacja API: `http://127.0.0.1:8000/docs`.
`GET /health` sluzy do sprawdzenia serwera. Adres API dla interfejsu mozna ustawic przez `PUBLIC_API_BASE_URL` (pusty oznacza ten sam serwer); publiczny adres jest udostepniany przegladarce przez `GET /api/client-config`.
Opcjonalne klucze dostawcow i AI sa czytane wylacznie ze zmiennych srodowiskowych. Przykladowe nazwy sa w `.env.example`; aplikacja nie laduje pliku `.env` automatycznie. Plik `.env` pozostaje lokalny i nie nalezy dodawac go do Git.

## GitHub Copilot w raporcie tokena

Na localhost włącz pierwszą konfigurację w lokalnym `.env`:

```dotenv
AI_PROVIDER=github_copilot
TAI_PUBLIC_ORIGIN=http://localhost:8000
GITHUB_LOCAL_SETUP=1
```

```powershell
python -m copilot download-runtime
python -m uvicorn app.main:app --host 127.0.0.1 --env-file .env --no-access-log --no-proxy-headers
```

W raporcie tokena otwórz **AI summary** i kliknij **Sign in with GitHub**. Przy pierwszym użyciu właściciel potwierdza na GitHubie utworzenie aplikacji Token AI. Serwer zapisuje dane aplikacji w ignorowanym przez Git pliku `.env.github` i kieruje od razu do logowania. Kolejni użytkownicy logują się na własne konta i wybierają **Run with Copilot**. Każdy korzysta z limitu własnej subskrypcji. Serwer używa modelu `auto`. Sesje GitHub i zatwierdzone wyniki Copilota są zapisywane w `DATABASE_URL`. Po restarcie podpisz ponownie wiadomość tym samym portfelem Solana, jeśli wymaga tego bramka portfela. Ponowne logowanie tym samym kontem GitHub przywraca jego wyniki, także po zmianie nazwy użytkownika.

Uruchom migracje przez `python -m app.migrations` z tym samym `DATABASE_URL` co backend. Ustaw stały `GITHUB_SESSION_ENCRYPTION_KEY` na stagingu i produkcji. Wygeneruj go poleceniem `python -c "import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"` i zapisz w konfiguracji sekretów. Lokalnie backend może wyprowadzić klucz z sekretu aplikacji OAuth. Zmiana klucza wymaga ponownego logowania.

Backend sprawdza aktualność tokenu w GitHub. Odnowienie działa, gdy GitHub zwraca token odświeżający i czas jego ważności. Sesja z odnowieniem ma maksymalnie 30 dni, a bez niego maksymalnie 8 godzin. Cofnięcie autoryzacji lub odrzucenie odnowienia wymaga ponownego logowania. Dostęp do Copilota jest sprawdzany podczas generowania. Odpowiedź `copilot_access_denied` oznacza odmowę dostępu przez Copilota przy nadal poprawnej sesji GitHub; `copilot_unavailable` obejmuje pozostałe błędy SDK. Podczas rozpoczętego logowania PKCE skieruj callback do tego samego procesu backendu, który rozpoczął logowanie.

Przy publicznym wdrożeniu ustaw `GITHUB_LOCAL_SETUP=0` i użyj HTTPS. Ustaw publiczny adres w `TAI_PUBLIC_ORIGIN` i zarejestruj ścieżkę `/api/auth/github/callback` jako callback w ustawieniach aplikacji GitHub. Ustaw `GITHUB_OAUTH_CLIENT_ID` i `GITHUB_OAUTH_CLIENT_SECRET` w środowisku wdrożenia oraz `GITHUB_APP=1` w przypadku GitHub App. Hostuj interfejs i endpointy Copilota pod tym samym adresem. Logi proxy powinny pomijać parametry zapytań endpointów OAuth.

## Logowanie portfelem Solana

Narzędzie wymaga zalogowania przez `/access`. Użyj rozszerzenia obsługującego podpisywanie wiadomości Solana, np. Phantom, Trust Wallet, Solflare lub Backpack. Serwer weryfikuje jednorazowy podpis Ed25519 i tworzy sesję ważną przez 30 dni lub do wylogowania. Sesje pozostają w bazie po restarcie serwera. Podpis służy wyłącznie do uwierzytelnienia. Frontend i API narzędzia korzystają z jednego adresu ustawionego w `TAI_PUBLIC_ORIGIN`, domyślnie `http://localhost:8000`. Publiczne wdrożenie wymaga HTTPS.

Panel XYZ zapowiada przyszły dostęp na podstawie wartości tokena XYZ posiadanego na Solanie. Progi to 25 USD za 5 analiz, 40 USD za 10, 80 USD za 30, 150 USD za 60 oraz 300 USD za 100 analiz tygodniowo. Dopóki token nie wystartuje, żaden próg ani limit nie jest egzekwowany.

## Walidacja adresow API

`POST /analyses/token` i `POST /analyses/wallet` przyjmuja JSON z polem `address`,
np. `{"address":"So11111111111111111111111111111111111111112"}`.
Adres musi uzywac alfabetu Base58 Solany i po zdekodowaniu miec dokladnie 32 bajty
(32–44 znaki, z uwzglednieniem zer wiodacych zapisanych jako `1`).
Niepoprawny adres, brak pola, `null`, zly typ lub brak poprawnego ciala JSON
zwracaja HTTP `422` z `{"detail":"INVALID_ADDRESS"}` przed rozpoczeciem analizy
i wywolaniami dostawcow. Walidacja sprawdza format; nie potwierdza istnienia konta
ani tego, czy adres nalezy do portfela lub tokena.

`POST /analyses/wallet` działa bez kluczy API, korzystając z publicznego `SOLANA_RPC_URL`
oraz wyceny rynkowej DEX Screener (z linkami weryfikacyjnymi do `solscan.io`). Zwraca:
`assets` (saldo SOL, tokeny SPL/Token-2022, kolekcje/NFT i wycenę USD), `activity_summary`
dla próbki do 20 najnowszych transakcji (rozkład typów, statusów, opłat i zakres dat) oraz
`behavior` (profil zachowania i deterministyczne przesłanki badawcze). Endpointy
`POST /api/wallets/{address}/ai-analysis` i `GET /api/wallets/{address}/ai-analysis`
generują i zwracają podsumowanie AI (BazaarLink / OpenRouter / OpenAI / GitHub Copilot) na podstawie
zwalidowanych faktów portfela.

Odczyt danych od dostawcy ma limit czasu operacji HTTP wynoszący 2 sekundy.
Odpowiedzi HTTP 429 i 5xx mogą zostać ponowione po rosnącym odstępie, do
trzech prób łącznie na zapytanie. Jeśli `Retry-After` przekracza sekundę,
aplikacja zwraca błąd bez ponawiania w tym samym żądaniu. Końcowy błąd HTTP
jest logowany z nazwą dostawcy i kodem. Generowanie odpowiedzi AI nadal
wykonuje jedno wywołanie.

## Dane rynkowe tokena

Przykladowe zapytanie (Wrapped SOL):

```bash
curl -X POST http://127.0.0.1:8000/analyses/token \
  -H 'Content-Type: application/json' \
  -d '{"address":"So11111111111111111111111111111111111111112"}'
```

Odpowiedz `201` zawiera `market_data`:

- `pairs`: pary Solany dla podanego tokena, ich adresy, DEX, URL, token bazowy i kwotowany oraz metryki;
- `price_usd`, `liquidity_usd`, `volume_24h_usd`, `price_change_24h_percent`: metryki jednej pary o najwiekszej znanej plynnosci, w ktorej szukany token jest bazowy;
- `primary_pair_address`: adres tej pary (bez sumowania wolumenow i plynnosci roznych par); przy remisie wybierana jest pierwsza para w odpowiedzi dostawcy;
- `source`, `source_url`: nazwa dostawcy i dokladny URL zapytania API;
- `updated_at`: czas pobrania UTC, a nie czas aktualizacji po stronie dostawcy;
- `status`: `ok` lub `no_data`, gdy dostawca zwrocil pusta liste albo `null`.

Brak metryki, `null` i pusty napis pozostaja `null`; rzeczywiste zero pozostaje zerem.
Cena oraz zmiana ceny w kazdej parze dotycza jej tokena bazowego. Pary, w ktorych
szukany token jest kwotowany, sa zwracane, ale nie sa wybierane do podsumowania;
jesli sa jedynymi parami, metryki podsumowania i `primary_pair_address` sa `null`.
Brak znanej plynnosci ma nizszy priorytet niz znane zero.
Wynik przechowuje czas i zrodlo w odpowiedzi; trwaly zapis do bazy jest osobnym etapem.

Adapter korzysta z publicznego endpointu
[`GET /token-pairs/v1/solana/{address}`](https://docs.dexscreener.com/api/reference),
bez klucza API, z timeoutem HTTP 10 s. Awaria HTTP, limit dostawcy lub niepoprawna
odpowiedz zwracaja `502 MARKET_DATA_UNAVAILABLE`, a timeout `504 MARKET_DATA_TIMEOUT`.
Bledy dostawcy nie sa traktowane jako brak par. Porownanie z Birdeye wymaga
osobnego potwierdzenia planu i nie jest uruchamiane przez te integracje.

## Testy

```powershell
python -m pytest
```

`tests/test_market_data.py` uzywa `httpx.MockTransport` i zapisanej odpowiedzi
`tests/fixtures/dexscreener_solana.json`: sprawdza metryki, wybor pary, czas i URL,
brak danych, zera, bledy dostawcy oraz walidacje przed zapytaniem. Testy nie lacza
sie z zewnetrznym API.

Testy zachowania JavaScript (Node.js 24, bez dodatkowych pakietow):

```bash
node --test tests/market_report.test.cjs tests/report_intro.test.cjs tests/report_workspace.test.cjs
```

Uruchamiaja wspolny kod, formularz i strone raportu z mockami DOM i HTTP: sprawdzaja
walidacje 32 bajtow, nawigacje do `/token/{address}`, ponowne wejscie z URL,
spinner, blokade duplikatow, formatowanie, zera, brak danych, timeouty, bledy
i ponawianie pobierania.

Testy end-to-end frontendu uruchamiaja lokalne FastAPI na porcie 8010
i otwieraja aplikacje w Chromium. Przechodza od formularza do raportu,
sprawdzaja przeladowanie strony i zachowanie przy awarii jednego zrodla.
Odpowiedzi raportu sa symulowane, wiec testy nie wymagaja kluczy API.
Po zainstalowaniu zaleznosci Pythona z `requirements.txt`, uruchom:

```bash
cd tests/e2e
npm ci
npx playwright install chromium
npm test
```

W PowerShell mozna uzyc `npm.cmd` i `npx.cmd`, jesli wykonywanie skryptow
`.ps1` jest zablokowane. Wszystkie zestawy testow sa uruchamiane przez CI.

Wejscie na raport tokena odtwarza pelnoekranowa animacje interfejsu przez 3 sekundy.
Dane sa pobierane rownolegle: szybka odpowiedz nie skraca animacji, a wolniejsza
pozostawia zwykly stan oczekiwania po jej zakonczeniu. Odswiezenie samych danych
przyciskiem nie odtwarza intro. Pierscienie, logo, panele i napisy schodza sie
z krawedzi ekranu, po czym cala warstwa odslania raport. Zgodnie z wymaganiem
pelnego ruchu samo intro ma jawnie wlaczona animacje takze przy systemowej
preferencji ograniczonego ruchu; pozostale widoki nadal ja respektuja.
Osobny test sprawdza granice 2999/3000 ms,
zwolnienie blokady interakcji oraz powrot z pamieci przegladarki.

## Konwencje pracy

Wyglad raportu: warstwa `frontend/observatory.css` obejmuje tylko terminal
raportu. Overview jest skrotem; komplet pomiarow jest w osobnym All signals.
Na desktopie wysokosc aplikacji odpowiada viewportowi, a dluzsze ekrany maja
wlasny obszar przewijania. Na telefonie zachowano naturalne przewijanie.
Na wyrazne wymaganie pelnej animacji przejscia maja domyslny tryb Motion: Full
(osobny od preferencji systemu). Przycisk Motion w pasku ekranu przelacza na
Calm, natychmiast zatrzymuje ruch i zapamietuje wybor lokalnie. Tryb Full trwa
okolo 490 ms: 90 ms wyjscia, warstwowe wejscie 340 ms, opoznienia do 60 ms
i 380 ms impulsu. Kolejne klikniecie anuluje poprzednie przejscie; nie ma kolejki.
Animowane sa transform i opacity, bez kopiowania iframe lub duzych snapshotow.
Trzysekundowe intro zachowuje swoj osobny, wczesniej uzgodniony tryb ruchu.

Signal deck i Bubble map rozszerzaja raport o metryki dystrybucji i widget
Bubblemaps. Otworz http://localhost:8000 (demo iframe nie obsluguje domen produkcyjnych).
Definicje, ograniczenia Axiom, brak kosztu nabycia holderow i konfiguracja dostepu:
[dostep do danych](docs/data-access.md). API `/api/tokens/{address}/listing`
sprawdza zatwierdzone profile DEX Screener, nie utozsamiajac reklam z profilem.

TAI-10: raport ma dwanascie niezaleznych ekranow (Overview, All signals,
Market, Warnings, Contract, Holders, Liquidity, Activity, Audit scores,
Sources, Bubble map, Local engine). Wybor zapisuje sie w hashu URL;
nawigacja obsluguje strzalki, Home i End. Na desktopie przewija sie tylko
zawartosc wybranego ekranu, nie wielosekcyjny raport. Na telefonie karty
nawigacji przewijaja sie poziomo, a tresc zachowuje naturalna wysokosc.
Warnings sortuje flagi wedlug powagi, pokazuje wyjasnienia i linki do zrodel,
udostepnia filtry i osobno sygnalizuje brak danych kazdego dostawcy.
Sam DEX Screener nie stanowi audytu; bez danych audytowych poziom to UNKNOWN.
Widoczna klasyfikacja jest obserwacja dostawcy, nie wynikiem modelu AI.

- Nie commitujemy bezposrednio do `main`.
- Branch: `feature/<krotki-opis>`, `fix/<krotki-opis>`, `docs/<krotki-opis>`.
- Commity sa zgodne z Conventional Commits, np. `feat: add wallet analysis endpoint`.
- Kazdy Pull Request wymaga jednego review i zielonego pipeline.
- Sekretow, kluczy API i tokenow nie umieszczamy w repozytorium.

Pelne zasady: [docs/zasady-zespolu.md](docs/zasady-zespolu.md).

## Aktywnosc handlowa (TAI-11)

`POST /analyses/token` dodaje w `market_data` oraz kazdej parze pola
`buys_24h`, `sells_24h`, `transactions_24h` (suma kupna i sprzedazy).
Wolumen USD i liczby transakcji dotycza tej samej wybranej pary, nie calego rynku.
Brak jednej ze skladowych oznacza `transactions_24h: null`; zero pozostaje zerem.
Przykladowy adres Solana i polecenie curl podano wyzej.

Opcjonalne `gmgn_activity` zawiera `sniper_count`, zrodlo i czas pobrania UTC.
Po ustawieniu `GMGN_API_KEY` serwer wykonuje wylacznie odczyt
`GET https://openapi.gmgn.ai/v1/token/security?chain=sol&address=...`,
z naglowkiem `X-APIKEY`, timestampem Unix i unikalnym `client_id`.
Nie wymaga prywatnego klucza ani uprawnien do handlu.
Statusy: `ok`, `no_data`, `not_configured` (bez klucza, bez zapytania),
`unauthorized` (401/403), `rate_limited` (429), `unavailable` (inne bledy,
timeout lub niepoprawna odpowiedz). Kazdy z nich pozwala zwrocic raport
DexScreener; brak danych GMGN nie jest zamieniany na zero. Timeout wynosi 10 s,
bez automatycznych ponowien po limicie.

Kontrakt odczytu zweryfikowano na podstawie oficjalnego
[klienta GMGN](https://github.com/GMGNAI/gmgn-skills/blob/main/src/client/OpenApiClient.ts)
i [referencji metryk](https://github.com/GMGNAI/gmgn-skills/blob/main/skills/gmgn-token/SKILL.md).
Dostep konkretnego konta wymaga klucza i odpowiedniego planu GMGN;
testy 200/401/429 korzystaja z MockTransport, bez prawdziwych sekretow.
`tests/test_trading_activity.py` sprawdza tez raport dla Wrapped SOL,
brak danych, zera, brak klucza i timeout opcjonalnego dostawcy.

## Wspólny schemat źródeł (TAI-16)

Raporty `POST /analyses/token` (`security_data.normalized_data`) oraz
`GET /api/tokens/{address}/security` (`normalized_data`) udostępniają grupy
`price`, `liquidity`, `holders` i `flags`. Każdy wpis ma ten sam format:
`{value, unit, sourceId, url, timestamp}`. Jednostki to `USD`, `SOL`, `percent`
(0–100), `count`, `token`, `address`, `records` i `signal`.
`records` przechowuje listę holderów lub pul, a `signal` wartość flagi
opisaną kodem w kluczu `sourceId:code`.

Brak wartości i brak listy rekordów oznacza `value: null`; zero i `false`
są zachowywane. Nieznane pochodzenie ma metadane `null`. Brak flag oznacza
pusty słownik, nie potwierdzenie bezpieczeństwa. Statusy błędów i dostępności
pozostają w `sources`. Timestamp oznacza czas odczytu UTC. Przy zmianie wybranej
wartości aktualizuje się jej pochodzenie; identyczna wartość zachowuje pierwsze
źródło, które ją dostarczyło. Schemat jest także w `ai_context_payload`.
Dotychczasowe pola raportu pozostają dostępne dla interfejsu.

Przykładowy adres: `So11111111111111111111111111111111111111112` (Wrapped SOL).
`tests/test_source_data.py` sprawdza mapowanie zapisanych fixture czterech
źródeł, jednostki, URL i czas, a także brak danych, zero i `false`, bez sieci.

### Przekazanie faktów do AI (TAI-20)

`POST /api/tokens/{address}/ai-analysis` pobiera raport bezpieczeństwa i przekazuje
wyłącznie liczbowe/logiczne fakty z `normalized_data` oraz ich `sourceId`.
Przykładowy adres: `So11111111111111111111111111111111111111112`.
Nazwy pól i źródła przechodzą przez listy dozwolonych wartości; teksty dostawców,
HTML, URL-e, dowolne rekordy i dynamiczne nazwy ryzyk nie są wysyłane do modelu.
Zera i `false` pozostają faktami. Wartości nieznane są pomijane.

Ustaw serwerowy `OPENROUTER_API_KEY`, aby użyć darmowego modelu
`inclusionai/ling-3.2-flash:free`. Lokalnie uruchom
`python -m uvicorn app.main:app --env-file .env`, jeśli klucz jest zapisany w `.env`.
Jeśli ustawisz tylko `AI_API_KEY`, aplikacja użyje OpenAI z modelem `gpt-4o-mini`. Szczegóły konfiguracji dostawców i diagnostyki opisano w [instrukcji backendu AI](docs/ai-backend.md).
Widok raportu przekazuje `report_id` i analizuje odczyty użyte w tym raporcie,
uzupełnione o profil DEX i dostępne dane RPC. Wynik zawiera 12 ocen w skali 0–100,
uzasadnienia oraz identyfikatory danych źródłowych. Niepełne wymiary mogą pozostać
bez oceny. Publiczny widget Bubblemaps działa osobno i jego zawartość nie trafia do modelu.
Klucz służy wyłącznie do nagłówka autoryzacji transportu, nigdy do promptu.
Wersja promptu: `tai-20-v1`, limit serializowanych wiadomości: 16384 bajty
(łącznie z instrukcją systemową), timeout operacji HTTP zależny od dostawcy,
limit odpowiedzi: 1000 tokenów. Przekroczenie limitu odrzuca całe wejście.
Timeout HTTP dotyczy operacji connect/read/write/pool, nie całego pobierania źródeł.

Odpowiedź zawiera `status`, `prompt_version` i opcjonalną `analysis`.
Statusy: `completed`, `no_data`, `not_configured`, `input_too_large`, `timeout`,
`unavailable`. Brak faktów lub konfiguracji nie wywołuje modelu.
Treść odpowiedzi modelu należy traktować jako niezaufany tekst i wyświetlać
przez `textContent`, nigdy jako HTML. Endpoint nie zmienia kolejki `/api/token-analyses`.
Testy korzystają z transportu mock, bez płatnych wywołań i dostępu do sieci.

/* English source text → Polish UI copy. Provider names and addresses stay unchanged. */
(function (root) {
  const entries = `
Wallet account|Konto portfela
Connected wallet|Połączony portfel
Checking GitHub…|Sprawdzanie konta GitHub…
GitHub status unavailable|Status GitHub niedostępny
Not signed in|Nie zalogowano
Loading holdings…|Pobieranie salda…
Wallet holdings unavailable|Dane o aktywach portfela niedostępne
SOL balance|Saldo SOL
Token types|Liczba różnych tokenów
Estimated value|Szacunkowa wartość
Known value|Wartość wycenionych aktywów
Token balances|Salda tokenów
View wallet report|Pokaż raport portfela
Wallet address copied|Skopiowano adres portfela
Select the wallet address to copy it.|Zaznacz adres portfela, aby go skopiować.
Solana access — Token AI|Dostęp Solana — Token AI
SOLANA MAINNET|SOLANA MAINNET
Sign in with a Solana wallet|Zaloguj się portfelem Solana
Connect an extension and sign a one-time message to open the analysis tool. The signature does not authorize a transaction.|Połącz rozszerzenie i podpisz jednorazową wiadomość, aby otworzyć narzędzie. Podpis nie zatwierdza transakcji.
Sign in with a Solana wallet, then enter a public token or wallet address to analyse.|Zaloguj się portfelem Solana, a następnie wpisz publiczny adres tokena lub portfela do analizy.
Solana wallets|Portfele Solana
Pause animations|Wstrzymaj animacje
Resume animations|Wznów animacje
Anyone can run analyses after signing in. You do not need to hold XYZ, and the planned weekly limits are inactive.|Po zalogowaniu każdy może uruchomić analizę. Posiadanie XYZ nie jest wymagane, a planowane limity tygodniowe są nieaktywne.
No XYZ tokens required.|Nie musisz posiadać tokenów XYZ.
Wallet sign-in required|Wymagane logowanie portfelem
Opening your report. A three-second introduction.|Otwieranie raportu. Trzysekundowe wprowadzenie.
Opening Token AI. A three-second introduction.|Otwieranie Token AI. Trzysekundowe wprowadzenie.
Sign a message with your Solana wallet to start an analysis.|Podpisz wiadomość portfelem Solana, aby rozpocząć analizę.
Connect via wallet|Połącz portfel
Choose your Solana wallet.|Wybierz swój portfel Solana.
Install a Solana wallet extension, then return to connect.|Zainstaluj rozszerzenie portfela Solana i wróć, aby się połączyć.
Open analysis|Otwórz analizę
Disconnect wallet|Rozłącz portfel
Checking wallet access…|Sprawdzanie dostępu portfela…
Enable JavaScript to sign in with a browser extension.|Włącz JavaScript, aby zalogować się przez rozszerzenie przeglądarki.
PLANNED|W PLANACH
XYZ access on Solana|Dostęp z XYZ na Solanie
XYZ has not launched. Holdings and weekly limits are not checked yet.|Token XYZ jeszcze nie wystartował. Saldo i limity tygodniowe nie są jeszcze sprawdzane.
Minimum XYZ value held|Minimalna wartość posiadanych XYZ
Analyses per week|Analizy w tygodniu
Get Phantom|Pobierz Phantom
Get Trust Wallet|Pobierz Trust Wallet
Get Solflare|Pobierz Solflare
Get Backpack|Pobierz Backpack
Connect your wallet and select a Solana account.|Połącz portfel i wybierz konto Solana.
Select a Solana mainnet account that supports message signing.|Wybierz konto w sieci Solana Mainnet, które obsługuje podpisywanie wiadomości.
Select a valid Solana address in your wallet.|Wybierz prawidłowy adres Solana w portfelu.
Approve the sign-in message in your wallet.|Zatwierdź wiadomość logowania w swoim portfelu.
The wallet returned an invalid signature.|Portfel zwrócił nieprawidłowy podpis.
The signature could not be verified. Select the same Solana account or try another wallet.|Nie udało się zweryfikować podpisu. Wybierz to samo konto Solana lub spróbuj innego portfela.
The sign-in request expired or was already used. Try again.|Żądanie logowania wygasło lub zostało już użyte. Spróbuj ponownie.
Open Token AI from its configured address to sign in.|Otwórz Token AI pod skonfigurowanym adresem, aby się zalogować.
Your wallet session ended. Sign in again.|Sesja portfela wygasła. Zaloguj się ponownie.
The wallet request was cancelled.|Anulowano żądanie w portfelu.
Wallet sign-in failed. Try again.|Nie udało się zalogować portfelem. Spróbuj ponownie.
Could not disconnect the wallet. Try again.|Nie udało się rozłączyć portfela. Spróbuj ponownie.
Analysis is available.|Analiza jest dostępna.
Could not check wallet access. Reload the page to try again.|Nie udało się sprawdzić dostępu portfela. Odśwież stronę.
Wallet access ↗|Dostęp portfelem ↗
Review market conditions, liquidity and token risk.|Sprawdź sytuację na rynku, płynność i ryzyko tokena.
The address you analyze can differ from your sign-in wallet.|Możesz analizować adres inny niż adres portfela użytego do logowania.
Use a token contract address to check its market activity and risk.|Podaj adres kontraktu tokena, aby sprawdzić jego aktywność rynkową i ryzyko.
Use a public wallet address to see a recent sample of its transactions.|Podaj publiczny adres portfela, aby zobaczyć próbkę jego ostatnich transakcji.
Paste a Solana token address|Wklej adres tokena Solana
Paste|Wklej
Address pasted.|Adres został wklejony.
The clipboard does not contain a valid Solana address.|W schowku nie ma poprawnego adresu Solana.
The clipboard is empty.|Schowek jest pusty.
Could not read the clipboard. Paste directly into the address field.|Nie udało się odczytać schowka. Wklej adres bezpośrednio w polu.
Choose Token or Wallet to see how an AI summary connects the available facts and shows what is missing.|Wybierz Token lub Portfel, aby zobaczyć, jak podsumowanie AI łączy dostępne fakty i wskazuje braki danych.
Illustrative example|Przykład poglądowy
Trading is concentrated in one pool. Holder data is missing, so we cannot tell whether a few wallets control most of the supply.|Handel skupia się w jednej puli. Brakuje danych o posiadaczach, więc nie da się ustalić, czy kilka portfeli kontroluje większość podaży.
Evidence in this example: pool liquidity and holder coverage.|Dane w tym przykładzie: płynność puli i zakres danych o posiadaczach.
Most recent transactions were swaps. The sample covers one day, so it only describes recent activity.|Większość ostatnich transakcji to wymiany. Próbka obejmuje jeden dzień, więc opisuje tylko niedawną aktywność.
Evidence in this example: transaction types and dates.|Dane w tym przykładzie: typy i daty transakcji.
Inspect recent public transactions and their status. The report covers a recent sample.|Sprawdź ostatnie publiczne transakcje i ich status. Raport obejmuje próbkę najnowszej aktywności.
Paste a public wallet address|Wklej publiczny adres portfela
Analyze wallet|Analizuj portfel
Solana example ↗|Przykład Solana ↗
Report history|Historia raportów
Report history ↗|Historia raportów ↗
Report history.|Historia raportów.
Previous reports|Poprzednie raporty
Report history pages|Strony historii raportów
Open a previous token or wallet report saved in this browser.|Otwórz wcześniejszy raport tokena lub portfela zapisany w tej przeglądarce.
No reports yet|Brak raportów
Start a token or wallet analysis to see it here.|Uruchom analizę tokena lub portfela, aby zobaczyć ją tutaj.
Previous page|Poprzednia strona
Next page|Następna strona
Wallet activity.|Aktywność portfela.
Recent public transactions from Solscan and their execution status.|Ostatnie publiczne transakcje z Solscan i ich status wykonania.
Loading wallet activity…|Pobieranie aktywności portfela…
Run a new wallet analysis ↗|Uruchom nową analizę portfela ↗
Showing saved report.|Wyświetlasz zapisany raport.
Saved report unavailable|Zapisany raport niedostępny
This saved report is unavailable in this browser.|Ten zapisany raport jest niedostępny w tej przeglądarce.
Run a new analysis to retrieve current data.|Uruchom nową analizę, aby pobrać aktualne dane.
Run a new token analysis to generate an AI report.|Uruchom nową analizę tokena, aby wygenerować raport AI.
Skip to content|Przejdź do treści
Token AI — home|Token AI — strona główna
Main navigation|Nawigacja główna
INTELLIGENCE LAYER|WARSTWA ANALITYCZNA
Platform|Platforma
How it works|Jak to działa
Data sources|Źródła danych
Start an analysis|Rozpocznij analizę
Token AI — signal above the noise|Token AI — sygnał ponad szumem
Token AI brings Solana market signals, on-chain activity and AI context into one clear view. Explore the platform preview.|Token AI łączy sygnały rynkowe Solany, aktywność on-chain i kontekst AI w jednym widoku. Poznaj platformę.
SOLANA / INTELLIGENCE SYSTEM|SOLANA / SYSTEM ANALITYCZNY
Signal|Sygnał
above|ponad
the noise|szumem
One place to explore tokens and wallets. Multiple data sources, one clear picture — with context that helps you reason, not guess.|Jedno miejsce do badania tokenów i portfeli. Wiele źródeł danych, jeden przejrzysty obraz — z kontekstem, który pomaga wnioskować zamiast zgadywać.
See the process|Zobacz proces
In development · no automated trading · research, not financial advice|W trakcie rozwoju · bez automatycznego handlu · badanie, nie porada finansowa
Animated signal scanner with the Token AI logo|Animowany skaner sygnałów z logo Token AI
TAI / SIGNAL CORE|TAI / RDZEŃ SYGNAŁU
FIG. 01|RYS. 01
01 / MARKET|01 / RYNEK
02 / ON-CHAIN|02 / ON-CHAIN
03 / CONTEXT|03 / KONTEKST
SYSTEM DESIGN PREVIEW|PODGLĄD PROJEKTU SYSTEMU
NO LIVE DATA|BEZ DANYCH NA ŻYWO
01 / THE INTERFACE|01 / INTERFEJS
Two perspectives.|Dwie perspektywy.
One clear picture.|Jeden przejrzysty obraz.
Explore the report structure below, then open the workspace for a live token market snapshot. Security signals, wallet activity and AI interpretation are coming next.|Poznaj strukturę raportu poniżej, a następnie otwórz panel z aktualnymi danymi rynkowymi tokena. Kolejne etapy to sygnały bezpieczeństwa, aktywność portfeli i interpretacja AI.
TAI / WORKSPACE|TAI / PANEL ANALIZY
PREVIEW MODE|TRYB PODGLĄDU
ENTRY POINT|PUNKT WEJŚCIA
Choose an analysis type|Wybierz rodzaj analizy
Token|Token
Contract address|Adres kontraktu
Wallet|Portfel
Public address|Adres publiczny
Connecting to API…|Łączenie z API…
Checking the server connection|Sprawdzanie połączenia z serwerem
LIVE MARKET DATA|DANE RYNKOWE NA ŻYWO
OPEN THE WORKSPACE ↗|OTWÓRZ PANEL ANALIZY ↗
REPORT PREVIEW|PODGLĄD RAPORTU
IN DEVELOPMENT|W TRAKCIE ROZWOJU
Token anatomy|Anatomia tokena
Token anatomy.|Anatomia tokena.
TOKEN VIEW|WIDOK TOKENA
Market data, security signals and on-chain activity — brought together in context, beyond a single isolated metric.|Dane rynkowe, sygnały bezpieczeństwa i aktywność on-chain — połączone w kontekście, wykraczającym poza pojedynczy wskaźnik.
ILLUSTRATIVE DATA / NOT MARKET PRICES|DANE POGLĄDOWE / NIE SĄ CENAMI RYNKOWYMI
REPORT STRUCTURE — PREVIEW|STRUKTURA RAPORTU — PODGLĄD
NO FINANCIAL ADVICE|NIE JEST PORADĄ FINANSOWĄ
02 / HOW IT WORKS|02 / JAK TO DZIAŁA
From address|Od adresu
to understanding.|do zrozumienia.
The planned workflow separates raw data from interpretation. Every insight should be traceable to its source.|Planowany proces oddziela surowe dane od interpretacji. Każdy wniosek powinien mieć wskazane źródło.
Each report shows the available measurements, where they came from and what is missing.|Każdy raport pokazuje dostępne dane, ich źródła i informacje o brakach.
Token reports combine market data, risk checks and holder data. Wallet reports show a sample of recent on-chain activity.|Raporty tokenów łączą dane rynkowe, sygnały ryzyka i dane o posiadaczach. Raporty portfeli pokazują próbkę ostatniej aktywności w sieci.
When AI is available, the summary explains key findings and points to the facts behind them.|Gdy AI jest dostępne, podsumowanie wyjaśnia najważniejsze wnioski i wskazuje fakty, na których się opierają.
DEX Screener supplies market data. RugCheck, DEXTools and GMGN contribute risk signals, Solscan supplies token holder data, and Solana RPC supplies wallet activity. Coverage varies by address and source availability.|DEX Screener dostarcza dane rynkowe. RugCheck, DEXTools i GMGN dostarczają sygnały ryzyka, Solscan dane o posiadaczach tokenów, a Solana RPC dane o aktywności portfeli. Zakres zależy od adresu i dostępności źródeł.
Report data sources|Źródła danych raportu
Enter a public Solana token or wallet address to explore its report and the sources behind it.|Podaj publiczny adres tokena lub portfela Solana, aby zobaczyć raport i jego źródła.
Report service is reachable|Serwer raportów odpowiada
INPUT|WEJŚCIE
Enter an address|Wprowadź adres
A token contract or public Solana wallet address. No wallet connection or private keys required.|Adres kontraktu tokena lub publiczny adres portfela Solana. Bez podłączania portfela i podawania kluczy prywatnych.
COLLECT|ZBIERANIE
Gather signals|Zbierz sygnały
Live market pairs, liquidity and price activity from DEX Screener. Additional security and on-chain sources are planned.|Aktualne pary rynkowe, płynność i zmiany cen z DEX Screener. Planowane są dodatkowe źródła bezpieczeństwa i danych on-chain.
INTERPRET|INTERPRETACJA
Add AI context|Dodaj kontekst AI
The model will interpret documented facts, highlight missing data and distinguish uncertainty from evidence.|Model zinterpretuje udokumentowane fakty, wskaże brakujące dane i odróżni niepewność od dowodów.
REPORT|RAPORT
See the full picture|Zobacz pełny obraz
A clear report with reasoning, sources and limitations, designed to support your research.|Przejrzysty raport z uzasadnieniem, źródłami i ograniczeniami, który wspiera Twoją analizę.
03 / DATA SOURCES|03 / ŹRÓDŁA DANYCH
No signal|Żaden sygnał
stands alone.|nie istnieje w próżni.
DEX Screener is connected for token market data. RugCheck, GMGN, Birdeye and Solscan are planned to add different perspectives on the same address.|DEX Screener dostarcza dane rynkowe tokenów. RugCheck, GMGN, Birdeye i Solscan mają dodać różne perspektywy analizy tego samego adresu.
Connected and planned data sources|Podłączone i planowane źródła danych
DEXSCREENER · CONNECTED|DEXSCREENER · PODŁĄCZONO
RUGCHECK · PLANNED|RUGCHECK · PLANOWANE
GMGN · PLANNED|GMGN · PLANOWANE
BIRDEYE · PLANNED|BIRDEYE · PLANOWANE
SOLSCAN · PLANNED|SOLSCAN · PLANOWANE
PUBLIC DATA / READ ONLY|DANE PUBLICZNE / TYLKO ODCZYT
04 / WHAT COMES NEXT|04 / KOLEJNE KROKI
Less noise.|Mniej szumu.
More understanding.|Więcej zrozumienia.
Start with a Solana contract address. Get a live market snapshot with a timestamp and source; security signals and AI reports are the next stage.|Zacznij od adresu kontraktu Solana. Uzyskaj aktualny obraz rynku ze znacznikiem czasu i źródłem; sygnały bezpieczeństwa i raporty AI to kolejny etap.
BUILT FOR CLARITY|Z MYŚLĄ O PRZEJRZYSTOŚCI
Future reports are for educational and informational purposes. They do not constitute financial advice.|Przyszłe raporty służą celom edukacyjnym i informacyjnym. Nie stanowią porady finansowej.
BACK TO TOP ↑|WRÓĆ NA GÓRĘ ↑
Market|Rynek
Liquidity and volume|Płynność i wolumen
Security|Bezpieczeństwo
Risk signals|Sygnały ryzyka
On-chain|On-chain
Holders and activity|Posiadacze i aktywność
Wallet profile|Profil portfela
Activity history, transaction patterns and token exposure — presented alongside the limits of the available data.|Historia aktywności, wzorce transakcji i zaangażowanie w tokeny — z uwzględnieniem ograniczeń dostępnych danych.
WALLET VIEW|WIDOK PORTFELA
Activity|Aktywność
Transaction history|Historia transakcji
Exposure|Zaangażowanie
Token holdings|Posiadane tokeny
Patterns|Wzorce
Behavior in context|Zachowanie w kontekście
API connected|Połączono z API
Ready for future integrations|Gotowe na kolejne integracje
API unavailable|API niedostępne
Check the server or API address|Sprawdź serwer lub adres API
New analysis — Token AI|Nowa analiza — Token AI
Submit a Solana token or wallet address for analysis.|Prześlij adres tokena lub portfela Solana do analizy.
Back to overview|Wróć do przeglądu
01 / NEW ANALYSIS|01 / NOWA ANALIZA
Start with an address|Zacznij od adresu
Choose what you want to explore, then enter a public Solana address.|Wybierz przedmiot analizy, a następnie wprowadź publiczny adres Solana.
ANALYSIS TYPE|RODZAJ ANALIZY
SOLANA ADDRESS|ADRES SOLANA
Paste a token or wallet address|Wklej adres tokena lub portfela
Use a valid Solana Base58 address (32–44 characters).|Użyj poprawnego adresu Solana w formacie Base58 (32–44 znaki).
Try an example|Wypróbuj przykład
Analyze address|Analizuj adres
Reports are for research and do not constitute financial advice.|Raporty służą badaniu danych i nie stanowią porady finansowej.
← Back to Token AI|← Wróć do Token AI
Enter a valid Solana address: 32–44 Base58 characters that decode to 32 bytes.|Wprowadź poprawny adres Solana: 32–44 znaki Base58 dekodujące się do 32 bajtów.
Enter a Solana address to continue.|Wprowadź adres Solana, aby kontynuować.
Opening report…|Otwieranie raportu…
Submitting…|Wysyłanie…
Submitting wallet address…|Wysyłanie adresu portfela…
Wallet activity is unavailable from Solscan.|Dane o aktywności portfela z Solscan są niedostępne.
API rate limit reached. Try again later.|Osiągnięto limit zapytań API. Spróbuj ponownie później.
API limit reached|Osiągnięto limit API
Timed out|Przekroczono czas oczekiwania
Unavailable|Niedostępne
The source did not respond in time. Try again.|Źródło nie odpowiedziało na czas. Spróbuj ponownie.
This source returned no data for this address.|To źródło nie zwróciło danych dla tego adresu.
This data source is not configured.|To źródło danych nie jest skonfigurowane.
This data source denied access.|To źródło danych odmówiło dostępu.
This data source is unavailable. Try again later.|To źródło danych jest niedostępne. Spróbuj ponownie później.
Your address is preserved.|Wpisany adres został zachowany.
Wallet activity report|Raport aktywności portfela
Recent transactions|Ostatnie transakcje
Successful|Udane
Failed|Nieudane
Unknown status|Nieznany status
View on Solscan ↗|Zobacz w Solscan ↗
Incomplete history. Older transactions were not fetched.|Niepełna historia. Starsze transakcje nie zostały pobrane.
Showing recent transactions. Full history could not be confirmed.|Wyświetlono ostatnie transakcje. Nie udało się potwierdzić kompletności historii.
Wallet report loaded.|Wczytano raport portfela.
No transactions found in the checked history.|Nie znaleziono transakcji w sprawdzonym zakresie.
The analysis service is unavailable. Please try again.|Usługa analizy jest niedostępna. Spróbuj ponownie.
The market data source took too long to respond. Please try again.|Źródło danych rynkowych nie odpowiedziało na czas. Spróbuj ponownie.
The market data source is temporarily unavailable. Please try again.|Źródło danych rynkowych jest tymczasowo niedostępne. Spróbuj ponownie.
The service returned an unreadable response. Please try again.|Usługa zwróciła nieczytelną odpowiedź. Spróbuj ponownie.
The analysis service could not complete this request. Please try again.|Usługa analizy nie mogła przetworzyć żądania. Spróbuj ponownie.
The request timed out. Check your connection and try again.|Upłynął limit czasu żądania. Sprawdź połączenie i spróbuj ponownie.
Cannot reach the analysis service. Check your connection and try again.|Nie można połączyć się z usługą analizy. Sprawdź połączenie i spróbuj ponownie.
The analysis service configuration is unavailable.|Konfiguracja usługi analizy jest niedostępna.
Token report — Token AI|Raport tokena — Token AI
Explore a source-backed market snapshot for a Solana token.|Poznaj dane rynkowe tokena Solana z podanymi źródłami.
Opening your token report. A three-second introduction.|Otwieranie raportu tokena. Trzysekundowe wprowadzenie.
TAI / INTELLIGENCE LAYER|TAI / WARSTWA ANALITYCZNA
RESEARCH MODE|TRYB BADANIA
TARGET / PUBLIC ADDRESS|CEL / ADRES PUBLICZNY
SOLANA NETWORK|SIEĆ SOLANA
READ ONLY|TYLKO ODCZYT
READ-ONLY|TYLKO ODCZYT
INTERFACE SEQUENCE|SEKWENCJA INTERFEJSU
Establishing view|Przygotowanie widoku
Aligning layers|Dopasowanie warstw
Opening workspace|Otwieranie panelu
THREE SECONDS TO CLARITY|TRZY SEKUNDY DO JASNEGO OBRAZU
THE WORLD MOVES FAST. FIND YOUR CONTEXT.|ŚWIAT PĘDZI. ZNAJDŹ SWÓJ KONTEKST.
Beyond|Ponad
the noise.|szumem.
YOUR RESEARCH STARTS HERE|TWOJA ANALIZA ZACZYNA SIĘ TUTAJ
TAI / WORKSPACE INITIALIZATION|TAI / URUCHAMIANIE PANELU
Report navigation|Nawigacja raportu
Overview|Przegląd
New analysis|Nowa analiza
WORKSPACE|PANEL ANALIZY
TOKEN REPORT|RAPORT TOKENA
SOLANA MAINNET|GŁÓWNA SIEĆ SOLANA
ON-CHAIN RESEARCH / 01|BADANIE ON-CHAIN / 01
Token report|Raport tokena
Copy token address|Kopiuj adres tokena
Copy|Kopiuj
Copied|Skopiowano
CONNECTING|ŁĄCZENIE
Refresh data|Odśwież dane
Requesting current market data from DEX Screener.|Pobieranie aktualnych danych rynkowych z DEX Screener.
Token market report|Raport rynku tokena
TAI / MARKET INTELLIGENCE|TAI / ANALIZA RYNKU
ESTABLISHING CONTEXT|BUDOWANIE KONTEKSTU
Reading the market|Odczytywanie rynku
Fetching trading pairs, liquidity and price activity.|Pobieranie par handlowych, płynności i zmian cen.
Your report will appear here when the source responds.|Raport pojawi się tutaj po otrzymaniu odpowiedzi źródła.
DIRECT FROM SOURCE / NO ESTIMATED VALUES|PROSTO ZE ŹRÓDŁA / BEZ WARTOŚCI SZACUNKOWYCH
CONNECTION INTERRUPTED|POŁĄCZENIE PRZERWANE
We couldn't load this report.|Nie udało się wczytać raportu.
Try again|Spróbuj ponownie
Use a different address ↗|Użyj innego adresu ↗
01 / MARKET SNAPSHOT|01 / OBRAZ RYNKU
Token market data|Dane rynkowe tokena
No trading pairs found.|Nie znaleziono par handlowych.
The source has no Solana pairs for this address. Check the contract address or try again later. Missing values are shown as “No data”.|Źródło nie zawiera par Solana dla tego adresu. Sprawdź adres kontraktu lub spróbuj później. Brakujące wartości są oznaczone jako „Brak danych”.
Some metrics are unavailable for the selected pair. Missing values are shown as “No data”, not zero.|Niektóre wskaźniki wybranej pary są niedostępne. Brakujące wartości są oznaczone jako „Brak danych”, a nie zero.
Price / USD|Cena / USD
Liquidity|Płynność
24h volume|Wolumen 24 h
24h price change|Zmiana ceny 24 h
No data|Brak danych
Selected pair · base token|Wybrana para · token bazowy
Selected trading pair|Wybrana para handlowa
Rolling 24-hour window|Ruchome okno 24-godzinne
Base-token price movement|Zmiana ceny tokena bazowego
PAIR SELECTION|WYBÓR PARY
Retrieved|Pobrano
Verify on DEX Screener ↗|Sprawdź w DEX Screener ↗
02 / SECURITY & ON-CHAIN TELEMETRY|02 / BEZPIECZEŃSTWO I TELEMETRIA ON-CHAIN
Security, audit & deep token parameters|Bezpieczeństwo, audyt i szczegółowe parametry tokena
Security data sources|Źródła danych bezpieczeństwa
CHECKING|SPRAWDZANIE
AGGREGATED SECURITY SUMMARY (READ-ONLY)|ZBIORCZE PODSUMOWANIE BEZPIECZEŃSTWA (TYLKO ODCZYT)
Evaluating on-chain security signals and provider availability…|Ocena sygnałów bezpieczeństwa on-chain i dostępności dostawców…
02A / RISK SCORE & AUDIT VERDICT|02A / OCENA RYZYKA I WYNIK AUDYTU
Risk level|Poziom ryzyka
Normalized severity classification|Znormalizowana klasyfikacja ryzyka
Safety score|Ocena bezpieczeństwa
0–100 scale (higher is safer)|Skala 0–100 (wyżej oznacza bezpieczniej)
Normalized risk|Znormalizowane ryzyko
0–100 composite risk index|Złożony wskaźnik ryzyka 0–100
Raw RugCheck score|Surowa ocena RugCheck
Provider risk points|Punkty ryzyka dostawcy
Honeypot status|Status honeypot
DexTools & GMGN read-only check|Sprawdzenie DexTools i GMGN w trybie odczytu
Rugged flag|Flaga rug pull
RugCheck historical flag|Historyczna flaga RugCheck
DexTools audit score|Ocena audytu DexTools
Detected signals|Wykryte sygnały
Critical / Warning / Safe|Krytyczne / Ostrzeżenia / Bezpieczne
02B / CONTRACT AUTHORITIES & TAXES|02B / UPRAWNIENIA KONTRAKTU I OPŁATY
Mint authority|Uprawnienie do emisji
Minting permission state|Stan uprawnienia do emisji
Freeze authority|Uprawnienie do zamrażania
Account freeze permission|Uprawnienie do zamrażania kont
Mutable metadata|Zmienność metadanych
Metadata modification state|Stan modyfikacji metadanych
Token standard|Standard tokena
Transfer fee %|Opłata transferowa %
On-chain transfer fee|Opłata za transfer on-chain
Buy / Sell tax|Opłata kupna / sprzedaży
Audit tax percentages|Procentowe opłaty z audytu
Open source / Proxy|Otwarty kod / Proxy
Verified source & proxy check|Weryfikacja kodu i proxy
Blacklist / Scam check|Czarna lista / Oszustwa
Blacklist & scam flags|Flagi czarnej listy i oszustw
02C / HOLDERS, INSIDERS & BUNDLING|02C / POSIADACZE, INSIDERZY I PAKIETOWANIE
Total holders|Liczba posiadaczy
Unique token accounts|Unikalne konta tokena
Top 1 holder %|Największy posiadacz %
Largest wallet share|Udział największego portfela
Top 5 holders %|5 największych posiadaczy %
Top 5 concentration|Koncentracja 5 największych
Top 10 holders %|10 największych posiadaczy %
Top 10 concentration|Koncentracja 10 największych
Creator / Dev holdings|Zasoby twórcy / dewelopera
Deployer held supply|Podaż w posiadaniu twórcy
Insider networks / supply|Sieci insiderów / podaż
Insider supply concentration|Koncentracja podaży insiderów
Bundled supply %|Podaż pakietowana %
GMGN bundler ratio|Wskaźnik pakietowania GMGN
Snipers & dev rugs|Sniperzy i rug pulle twórcy
Sniper wallets & rug history|Portfele sniperów i historia rug pulli
02D / LIQUIDITY LOCKS & DEEP MARKET TELEMETRY|02D / BLOKADY PŁYNNOŚCI I TELEMETRIA RYNKU
Total DEX liquidity|Łączna płynność DEX
Aggregated across Solana pools|Suma z pul Solana
LP locked %|Zablokowane LP %
Locked liquidity ratio|Udział zablokowanej płynności
LP burned %|Spalone LP %
Burned LP tokens ratio|Udział spalonych tokenów LP
Locked / Unlocked USD|Zablokowane / Odblokowane USD
LP lock valuation|Wycena blokady LP
FDV / Market Cap|FDV / Kapitalizacja
Fully diluted & market cap|Pełna wycena i kapitalizacja rynkowa
Volume (5m / 1h / 6h)|Wolumen (5 min / 1 h / 6 h)
Multi-window trading volume|Wolumen w różnych oknach czasu
Price Δ (5m / 1h / 6h)|Zmiana ceny (5 min / 1 h / 6 h)
Multi-window price momentum|Dynamika ceny w różnych oknach czasu
24h Buys / Sells|Kupno / Sprzedaż 24 h
Order flow balance|Bilans zleceń
1h & 5m Buys / Sells|Kupno / Sprzedaż 1 h i 5 min
Recent transaction flow|Ostatnie transakcje
Pair age & boosts|Wiek pary i promocje
Pool maturity & DEXes|Wiek puli i giełdy DEX
Supply & decimals|Podaż i miejsca dziesiętne
Total supply & precision|Łączna podaż i precyzja
Verification & links|Weryfikacja i odnośniki
Jupiter, RugCheck & socials|Jupiter, RugCheck i media społecznościowe
02E / NORMALIZED SECURITY FLAGS (|02E / ZNORMALIZOWANE FLAGI BEZPIECZEŃSTWA (
Waiting for security telemetry|Oczekiwanie na dane bezpieczeństwa
Normalized flags from RugCheck, DexScreener, DexTools and GMGN will appear here.|Tutaj pojawią się znormalizowane flagi z RugCheck, DexScreener, DexTools i GMGN.
02F / TOP HOLDERS BREAKDOWN|02F / ZESTAWIENIE NAJWIĘKSZYCH POSIADACZY
HOLDERS|POSIADACZE
No holder breakdown loaded|Nie wczytano zestawienia posiadaczy
Top wallet concentrations will be listed when available.|Koncentracja największych portfeli pojawi się po uzyskaniu danych.
Security & AI telemetry|Telemetria bezpieczeństwa i AI
Verify on RugCheck ↗|Sprawdź w RugCheck ↗
Report context|Kontekst raportu
Market & activity|Rynek i aktywność
Risk & holders|Ryzyko i posiadacze
Incomplete data coverage|Niepełne dane źródłowe
View source status ↗|Sprawdź status źródeł ↗
Time window|Okno czasu
Buys|Kupna
Sells|Sprzedaże
Volume / USD|Wolumen / USD
Full AI summary|Pełne podsumowanie AI
Transaction breakdown|Struktura transakcji
Show more transactions|Pokaż więcej transakcji
Show fewer transactions|Pokaż mniej transakcji
You can analyze any public address, including one different from your sign-in wallet.|Możesz przeanalizować dowolny publiczny adres, także inny niż adres portfela użytego do logowania.
Connect your Solana wallet and sign a one-time message to verify that it belongs to you. Signing does not send a transaction.|Połącz portfel Solana i podpisz jednorazową wiadomość, aby potwierdzić, że należy do Ciebie. Podpisanie wiadomości nie wysyła transakcji.
Connect wallet|Połącz portfel
View planned limits|Zobacz planowane limity
THE SIGNAL PATH|ŚCIEŻKA SYGNAŁU
No wallet connection required|Bez podłączania portfela
Market snapshot|Obraz rynku
Waiting for DEX Screener|Oczekiwanie na DEX Screener
Security & audit|Bezpieczeństwo i audyt
AI interpretation|Interpretacja AI
36+ parameters ready for AI|Ponad 36 parametrów gotowych dla AI
NEXT|DALEJ
KNOW WHAT YOU'RE READING|WIEDZ, CO CZYTASZ
A snapshot.|Obraz chwili.
With a source.|Z podanym źródłem.
Metrics come from one trading pair selected by liquidity. They are not totals across every exchange.|Wskaźniki pochodzą z jednej pary handlowej wybranej według płynności. Nie są sumą ze wszystkich giełd.
Retrieved time records when we fetched the data. You can verify the source below the metrics.|Czas pobrania wskazuje moment odczytu danych. Źródło możesz zweryfikować pod wskaźnikami.
Explore another address|Zbadaj inny adres
TAI / BUILT FOR CLARITY|TAI / Z MYŚLĄ O PRZEJRZYSTOŚCI
Research information, not financial advice.|Informacje do analizy, nie porada finansowa.
NEW ANALYSIS ↗|NOWA ANALIZA ↗
Enable JavaScript to retrieve market data for this address.|Włącz JavaScript, aby pobrać dane rynkowe dla tego adresu.
Invalid address|Niepoprawny adres
SNAPSHOT READY|DANE GOTOWE
NO PAIRS FOUND|BRAK PAR
UNAVAILABLE|NIEDOSTĘPNE
Snapshot retrieved|Pobrano dane
Source returned no pairs|Źródło nie zwróciło par
Could not retrieve data|Nie udało się pobrać danych
This address is not valid.|Ten adres jest niepoprawny.
Use a Solana Base58 address with 32–44 characters that decode to 32 bytes.|Użyj adresu Solana Base58 złożonego z 32–44 znaków dekodujących się do 32 bajtów.
Check the address in this page’s URL or start a new analysis.|Sprawdź adres w URL tej strony lub rozpocznij nową analizę.
The source returned an incomplete report. Please try again.|Źródło zwróciło niepełny raport. Spróbuj ponownie.
No market pair is available for this address.|Dla tego adresu nie ma dostępnej pary rynkowej.
No base-token pair available. Source pairs are quote-token pairs, so summary metrics are unavailable.|Brak pary z tym tokenem bazowym. Dostępne pary mają go jako token kwotowany, więc wskaźniki zbiorcze są niedostępne.
The source returned no trading pairs for this address.|Źródło nie zwróciło par handlowych dla tego adresu.
Market snapshot ready. All metrics refer to the selected trading pair.|Dane rynkowe są gotowe. Wszystkie wskaźniki dotyczą wybranej pary handlowej.
All security sources ready|Wszystkie źródła bezpieczeństwa gotowe
Partial security telemetry|Częściowe dane bezpieczeństwa
Unavailable / limited sources|Źródła niedostępne / ograniczone
Your address is preserved. Retry when the source is available.|Adres został zachowany. Spróbuj ponownie, gdy źródło będzie dostępne.
Token address copied.|Skopiowano adres tokena.
Copy is unavailable. Select the address to copy it manually.|Kopiowanie jest niedostępne. Zaznacz adres, aby skopiować go ręcznie.
No security verdict available.|Brak dostępnej oceny bezpieczeństwa.
NO DATA|BRAK DANYCH
Safe (No)|Nie wykryto
Not rugged|Nie wykryto rug pull
ACTIVE (Risk)|AKTYWNE (Ryzyko)
Renounced|Zrzeknięto się
Mutable|Zmienne
Immutable|Niezmienne
Verified|Zweryfikowano
Unverified|Niezweryfikowane
No proxy|Bez proxy
Blacklisted|Na czarnej liście
Clean|Brak sygnałów
Scam flag|Flaga oszustwa
No security flags|Brak flag bezpieczeństwa
No normalized security flags returned by available providers.|Dostępni dostawcy nie zwrócili znormalizowanych flag bezpieczeństwa.
No holder breakdown available|Brak zestawienia posiadaczy
Provider did not return individual wallet balances.|Dostawca nie zwrócił sald poszczególnych portfeli.
Enabled|Włączone
Disabled|Wyłączone
Insufficient audit evidence. Missing data is not evidence of safety.|Za mało danych audytowych. Brak danych nie jest dowodem bezpieczeństwa.
Provider-reported risk classification. Review individual observations and coverage below.|Klasyfikacja ryzyka dostawcy. Sprawdź poniższe obserwacje i zakres danych.
All signals|Wszystkie sygnały
Warnings|Ostrzeżenia
Contract|Kontrakt
Holders|Posiadacze
Audit scores|Oceny audytu
Sources|Źródła
Bubble map|Mapa powiązań
Local engine|Obliczenia lokalne
Report screens|Widoki raportu
OBSERVED RISK|ZAOBSERWOWANE RYZYKO
NOT A SAFETY GUARANTEE|NIE GWARANTUJE BEZPIECZEŃSTWA
PROVIDER OBSERVATIONS|OBSERWACJE DOSTAWCÓW
Filter observations|Filtruj obserwacje
Scores are provider observations, not an AI assessment. A high safety score does not certify a token as safe. Missing checks remain unknown.|Oceny są obserwacjami dostawców, nie oceną AI. Wysoka ocena bezpieczeństwa nie potwierdza, że token jest bezpieczny. Brakujące kontrole pozostają nieznane.
All observations|Wszystkie obserwacje
Critical / high|Krytyczne / wysokie
Data gaps|Braki danych
No explanation supplied. Verify the observation at its source.|Nie podano wyjaśnienia. Sprawdź obserwację u źródła.
AGGREGATED / CROSS-SOURCE RULE|ZBIORCZE / REGUŁA MIĘDZY ŹRÓDŁAMI
SOURCE NOT PROVIDED|NIE PODANO ŹRÓDŁA
READING|ODCZYT
UNKNOWN|NIEZNANE
LOW|NISKIE
MEDIUM|ŚREDNIE
HIGH|WYSOKIE
CRITICAL|KRYTYCZNE
WARN|OSTRZEŻENIE
INFO|INFORMACJA
Collecting source-backed observations…|Zbieranie obserwacji ze źródeł…
Provider coverage is being checked.|Sprawdzanie zakresu danych dostawców.
4 / 4 providers responded. Coverage does not guarantee safety.|Odpowiedziało 4 / 4 dostawców. Zakres danych nie gwarantuje bezpieczeństwa.
Waiting for provider responses|Oczekiwanie na odpowiedzi dostawców
No matching observations|Brak pasujących obserwacji
No flags match this view. This is not a safety certification.|Brak flag pasujących do tego widoku. Nie jest to potwierdzenie bezpieczeństwa.
Waiting for response.|Oczekiwanie na odpowiedź.
Checking on-chain coverage…|Sprawdzanie zakresu danych on-chain…
Solscan total supply|Łączna podaż Solscan
Solscan holder count|Liczba posiadaczy Solscan
Top 10 sample share|Udział 10 największych w próbce
Checking trading activity…|Sprawdzanie aktywności handlowej…
Security aggregation|Agregacja danych bezpieczeństwa
Solscan holder sample|Próbka posiadaczy Solscan
Not connected|Niepodłączone
Cost-basis index required|Wymagany indeks kosztu nabycia
Provider definition required|Wymagana definicja dostawcy
Top 10|10 największych
Dev holdings|Zasoby dewelopera
Snipers|Sniperzy
Insiders|Insiderzy
Bundlers|Pakietujący
Phishing|Phishing
Pro traders|Profesjonalni traderzy
No mint|Brak emisji
No blacklist|Brak czarnej listy
Total LP|Łączne LP
LP burned|Spalone LP
LP locked|Zablokowane LP
Rug %|Ryzyko rug pull %
Holders in profit|Posiadacze z zyskiem
Snipers / wallets|Sniperzy / portfele
Fresh buys|Zakupy nowych portfeli
Fresh holding|Zasoby nowych portfeli
Mint Auth.|Uprawnienie do emisji
Freeze Auth.|Uprawnienie do zamrażania
Behind the token.|Za kulisami tokena.
SUPPLY DISTRIBUTION / SOURCE SNAPSHOT|ROZKŁAD PODAŻY / DANE ŹRÓDŁOWE
Follow the concentration. Question the signal.|Śledź koncentrację. Weryfikuj sygnał.
Source-backed telemetry · no simulated metrics · no wallet connection|Telemetria ze źródeł · bez symulowanych wskaźników · bez podłączania portfela
TOP 10 / SUPPLY|10 NAJWIĘKSZYCH / PODAŻ
CONCENTRATION|KONCENTRACJA
LOCAL / CHAIN CALCULATIONS|OBLICZENIA LOKALNE / ON-CHAIN
Calculate from Solana ↗|Oblicz na podstawie Solany ↗
Independent of paid analytics APIs. Uses your configured Solana RPC.|Niezależne od płatnych API analitycznych. Korzysta ze skonfigurowanego RPC Solana.
Axiom-style categories, not Axiom-sourced data. Provider definitions are not interchangeable. Unknown never means 0 or safe.|Kategorie w stylu Axiom, ale dane nie pochodzą z Axiom. Definicje dostawców nie są zamienne. Nieznane nigdy nie oznacza zera ani bezpieczeństwa.
AXIOM / ACCESS NOT VERIFIED|AXIOM / DOSTĘP NIEZWERYFIKOWANY
No public data API or API-key creation flow was found in the official documentation reviewed. Ask Axiom support for authorized read-only data access. We do not use session cookies or unofficial SDKs.|W sprawdzonej oficjalnej dokumentacji nie znaleziono publicznego API danych ani sposobu tworzenia kluczy API. Poproś wsparcie Axiom o autoryzowany dostęp do odczytu danych. Nie korzystamy z ciasteczek sesji ani nieoficjalnych SDK.
Axiom documentation ↗|Dokumentacja Axiom ↗
Trace the connections.|Prześledź powiązania.
Real holder-transfer connections from Bubblemaps. Node proximity does not prove common ownership. No synthetic connections are drawn.|Rzeczywiste powiązania transferów posiadaczy z Bubblemaps. Bliskość węzłów nie dowodzi wspólnego właściciela. Nie rysujemy sztucznych powiązań.
Load interactive map ↗|Wczytaj interaktywną mapę ↗
External widget · loads only when requested. Demo requires localhost; production requires a registered Partner ID.|Zewnętrzny widżet · ładowany tylko na żądanie. Demo wymaga localhost; produkcja wymaga zarejestrowanego identyfikatora partnera.
Open independently in Bubblemaps ↗|Otwórz niezależnie w Bubblemaps ↗
A valid Solana address is required.|Wymagany jest poprawny adres Solana.
Use http://localhost:8000 for demo maps, or configure a registered BUBBLEMAPS_PARTNER_ID.|Użyj http://localhost:8000 dla map demonstracyjnych lub skonfiguruj zarejestrowany BUBBLEMAPS_PARTNER_ID.
Bubblemaps holder-transfer network|Sieć transferów posiadaczy Bubblemaps
Yes|Tak
No|Nie
Reading finalized mint state and the largest token accounts…|Odczytywanie zatwierdzonego stanu emisji i największych kont tokena…
Invalid Solana address.|Niepoprawny adres Solana.
Local math / Solana RPC|Obliczenia lokalne / Solana RPC
Top 10 token accounts|10 największych kont tokena
Sample accounts|Konta w próbce
Independent Solana calculations. No provider metrics copied.|Niezależne obliczenia Solana. Bez kopiowania wskaźników dostawców.
Concentration unavailable. No distribution is inferred.|Koncentracja niedostępna. Rozkład nie jest szacowany.
DEX PROFILE / Checking source…|PROFIL DEX / Sprawdzanie źródła…
DEX PROFILE / No result yet|PROFIL DEX / Brak wyniku
DEX SCREENER / PROFILE ORDERS|DEX SCREENER / ZAMÓWIENIA PROFILU
Approved profile|Zatwierdzony profil
No approved profile|Brak zatwierdzonego profilu
Unknown|Nieznane
DEX PROFILE / Source unavailable — payment status unknown|PROFIL DEX / Źródło niedostępne — status płatności nieznany
Share of supply held by the ten largest wallets.|Udział podaży w posiadaniu dziesięciu największych portfeli.
Bounded holder sample; not necessarily global concentration.|Ograniczona próbka posiadaczy; niekoniecznie globalna koncentracja.
Creator-held supply, not all wallets controlled by the developer.|Podaż w posiadaniu twórcy, bez uwzględnienia wszystkich portfeli kontrolowanych przez dewelopera.
Provider-reported holder count; account and owner definitions may differ.|Liczba posiadaczy podana przez dostawcę; definicje konta i właściciela mogą się różnić.
Share of supply attributed to snipers. Not sniper wallet count.|Udział podaży przypisany sniperom, a nie liczba ich portfeli.
Provider-labelled insider supply; methods can differ from Axiom.|Podaż oznaczona przez dostawcę jako należąca do insiderów; metody mogą różnić się od Axiom.
Provider-reported bundled supply. Not the Axiom bundle algorithm.|Podaż pakietowana według dostawcy. Nie jest to algorytm pakietowania Axiom.
No documented phishing-wallet classifier is connected.|Nie podłączono udokumentowanego klasyfikatora portfeli phishingowych.
Requires a provider-defined professional-trader classification.|Wymaga klasyfikacji profesjonalnych traderów zdefiniowanej przez dostawcę.
True means mint authority is disabled, not that the token is safe.|Tak oznacza wyłączone uprawnienie do emisji, nie bezpieczeństwo tokena.
A provider blacklist check, not proof of unrestricted transferability.|Kontrola czarnej listy dostawcy, nie dowód nieograniczonej możliwości transferu.
Total reported DEX liquidity across pools.|Łączna zgłoszona płynność DEX we wszystkich pulach.
Burned liquidity-provider tokens. Different from locked liquidity.|Spalone tokeny dostawców płynności. To inna wielkość niż zablokowana płynność.
Reported locked LP share; not automatically added to burned LP.|Zgłoszony udział zablokowanych LP; nie jest automatycznie dodawany do spalonych LP.
No calibrated rug probability exists. A risk score is not a probability.|Brak skalibrowanego prawdopodobieństwa rug pull. Ocena ryzyka nie jest prawdopodobieństwem.
Needs current holders, acquisition cost, transfer treatment and a price snapshot. Price change is not holder PnL.|Wymaga aktualnych posiadaczy, kosztu nabycia, rozliczenia transferów i ceny z danego momentu. Zmiana ceny nie jest wynikiem posiadacza.
Number of sniper wallets, separate from their held supply percentage.|Liczba portfeli sniperów, odrębna od procentu posiadanej przez nich podaży.
Needs an agreed time window and fresh-wallet buy classification. Not the number of fresh holders.|Wymaga ustalonego okna czasu i klasyfikacji zakupów nowych portfeli. Nie jest liczbą nowych posiadaczy.
Share of token supply held by fresh wallets. A fresh-wallet count ratio cannot substitute for this.|Udział podaży tokena w nowych portfelach. Wskaźnik liczby nowych portfeli nie może go zastąpić.
Yes means an active mint authority; No means disabled or renounced.|Tak oznacza aktywne uprawnienie do emisji; Nie oznacza wyłączone uprawnienie lub zrzeczenie się go.
Yes means an active freeze authority; No means disabled or renounced.|Tak oznacza aktywne uprawnienie do zamrażania; Nie oznacza wyłączone uprawnienie lub zrzeczenie się go.
Accounts, not owners. Includes pool vaults; at most 20 accounts sampled.|Konta, nie właściciele. Obejmuje skarbce pul; próbka zawiera najwyżej 20 kont.
Does not represent total holder count.|Nie przedstawia łącznej liczby posiadaczy.
Active mint permission from parsed on-chain mint state.|Aktywne uprawnienie do emisji z odczytanego stanu on-chain.
Active freeze permission from parsed on-chain mint state.|Aktywne uprawnienie do zamrażania z odczytanego stanu on-chain.
SOLANA INTELLIGENCE|ANALITYKA SOLANA
TOKEN CONTEXT|KONTEKST TOKENA
WALLET PATTERNS|WZORCE PORTFELI
SOURCE-BASED INSIGHTS|WNIOSKI OPARTE NA ŹRÓDŁACH
Creator share %|Udział twórcy %
Insider networks|Sieci insiderów
Graph insiders & supply %|Powiązania insiderów i podaż %
Age n/a|Wiek nieznany
Observed|Zaobserwowano
INSIDER|INSIDER
The provider supplied no usable response.|Dostawca nie przekazał użytecznej odpowiedzi.
Provider status, not a safety verdict.|Status dostawcy, nie ocena bezpieczeństwa.
No on-chain holder sample available.|Brak próbki posiadaczy on-chain.
Locally calculated from RPC facts.|Obliczono lokalnie na podstawie faktów z RPC.
Top 20 token-account sample; not unique owners. Pool vaults are included. Different slots may differ. Native SOL wrapper has no ordinary supply denominator.|Próbka 20 największych kont tokena, nie unikalnych właścicieli. Obejmuje skarbce pul. Różne sloty mogą dawać różne wyniki. Natywny Wrapped SOL nie ma standardowego mianownika podaży.
ok|gotowe
partial|częściowe
no_data|brak danych
no data|brak danych
unavailable|niedostępne
not_configured|brak konfiguracji
not configured|brak konfiguracji
unauthorized|brak autoryzacji
rate_limited|limit zapytań
rate limited|limit zapytań
missing_api_key|brak klucza API
missing api key|brak klucza API
timeout|przekroczony czas
http_error|błąd HTTP
http error|błąd HTTP
not_found|nie znaleziono
not found|nie znaleziono
invalid_payload|niepoprawna odpowiedź
invalid payload|niepoprawna odpowiedź
native_wrapped_sol_supply_not_applicable|podaż natywnego Wrapped SOL nie ma zastosowania
rpc_unavailable_or_incomplete|RPC niedostępne lub niepełne dane
Metadata mutability|Zmienność metadanych
Transfer fee|Opłata transferowa
High top-10 holder concentration|Wysoka koncentracja 10 największych posiadaczy
Top-10 holder concentration|Koncentracja 10 największych posiadaczy
LP lock ratio|Wskaźnik blokady LP
Token marked as rugged|Token oznaczony jako rug pull
RugCheck marks this token as rugged.|RugCheck oznacza ten token jako rug pull.
DEX pool liquidity depth|Głębokość płynności puli DEX
Contract source verification|Weryfikacja kodu kontraktu
Contract source is verified.|Kod kontraktu został zweryfikowany.
Contract is not open-source verified on DexTools.|Kod kontraktu nie został zweryfikowany jako otwarty w DexTools.
Honeypot check (DexTools)|Kontrola honeypot (DexTools)
DexTools detected honeypot behavior!|DexTools wykrył działanie honeypot!
No honeypot detected by DexTools.|DexTools nie wykrył honeypot.
Blacklist capability|Możliwość użycia czarnej listy
DexTools reports a blacklist function on this token.|DexTools zgłasza funkcję czarnej listy w tym tokenie.
Potential scam flag (DexTools)|Flaga potencjalnego oszustwa (DexTools)
DexTools flags this token as potentially a scam.|DexTools oznacza ten token jako potencjalne oszustwo.
GMGN honeypot check|Kontrola honeypot GMGN
GMGN Agent API reports honeypot risk.|GMGN Agent API zgłasza ryzyko honeypot.
GMGN Agent API reports no honeypot.|GMGN Agent API nie zgłasza honeypot.
LP burned ratio (GMGN)|Wskaźnik spalonych LP (GMGN)
Bundled supply ratio (GMGN)|Wskaźnik podaży pakietowanej (GMGN)
Mint authority is active; new tokens can be minted.|Uprawnienie do emisji jest aktywne; można emitować nowe tokeny.
Mint authority is renounced (disabled).|Zrzeczono się uprawnienia do emisji (wyłączone).
Freeze authority is active; token accounts can be frozen.|Uprawnienie do zamrażania jest aktywne; konta tokena mogą zostać zamrożone.
Freeze authority is renounced (disabled).|Zrzeczono się uprawnienia do zamrażania (wyłączone).
Token metadata is mutable and can be modified by update authority.|Metadane tokena są zmienne i mogą być modyfikowane przez uprawniony podmiot.
Token metadata is immutable.|Metadane tokena są niezmienne.
Security data sources are currently unavailable or returned no data for this token.|Źródła danych bezpieczeństwa są obecnie niedostępne lub nie zwróciły danych dla tego tokena.
Solscan Pro API key is not configured; on-chain metadata and holder sample were not requested.|Klucz Solscan Pro API nie jest skonfigurowany; nie pobrano metadanych on-chain ani próbki posiadaczy.
Solscan Pro API returned an invalid metadata payload.|Solscan Pro API zwróciło niepoprawne metadane.
total token supply|łącznej podaży tokena
Solscan holder percentages|udziałów posiadaczy według Solscan
PARTIAL REPORT|RAPORT CZĘŚCIOWY
Market data unavailable|Dane rynkowe niedostępne
Market data is unavailable. You can still inspect the other report sections.|Dane rynkowe są niedostępne. Nadal możesz przeglądać pozostałe sekcje raportu.
Report ready. Coverage varies by section.|Raport gotowy. Zakres dostępnych danych zależy od sekcji.
Report refreshed|Raport odświeżony
Market data retrieval time unavailable.|Czas pobrania danych rynkowych jest niedostępny.
Provider-reported holder concentration.|Koncentracja posiadaczy według dostawcy.
Total supply|Łączna podaż
Reported holder count|Liczba posiadaczy według dostawcy
Top 10 concentration|Koncentracja 10 największych posiadaczy
Active|Aktywne
Owner or token account|Właściciel lub konto tokena
Token balance|Saldo tokena
Token decimals|Miejsca dziesiętne tokena
Share|Udział
Total holder count unavailable.|Łączna liczba posiadaczy jest niedostępna.
Only the first page was checked.|Sprawdzono tylko pierwszą stronę.
Share of total token supply.|Udział w łącznej podaży tokena.
Uses percentages reported by Solscan.|Według udziałów procentowych podanych przez Solscan.
No Solscan holder sample available. Holder counts and concentration may still be available from security sources.|Próbka posiadaczy Solscan jest niedostępna. Liczbę i koncentrację posiadaczy mogą nadal podawać źródła bezpieczeństwa.
Ranked holder sample|Ranking posiadaczy w próbce
Security provider holder breakdown|Rozkład posiadaczy według źródeł bezpieczeństwa
No trading pairs|Brak par handlowych
Observed risk|Zaobserwowane ryzyko
Report feeds responded|Źródła raportu, które odpowiedziały
Supply and holder sample|Podaż i próbka posiadaczy
Provider status|Status dostawcy
Security checks|Kontrole bezpieczeństwa
source_error|błąd dostawcy
AI summary|Podsumowanie AI
Evidence confidence|Poziom pewności danych
Checking sources…|Sprawdzanie źródeł…
Undetermined|Nieokreślony
Limited|Ograniczony
Higher|Wyższy
The report has no usable source facts for this assessment.|Brakuje danych źródłowych do określenia poziomu pewności.
Gaps or conflicting readings limit confidence in the available evidence.|Braki lub rozbieżności ograniczają pewność dostępnych danych.
All monitored feeds supplied data and the compared readings showed no conflicts.|Wszystkie monitorowane źródła dostarczyły dane, a porównane odczyty są zgodne.
Missing or incomplete sources|Brakujące lub niepełne źródła
Conflicting readings|Sprzeczne odczyty
All monitored feeds supplied data.|Wszystkie monitorowane źródła dostarczyły dane.
No conflicts found in comparable readings.|Nie wykryto rozbieżności w porównywalnych odczytach.
GMGN security|GMGN — bezpieczeństwo
GMGN activity|GMGN — aktywność
Partial data|Dane częściowe
Not configured|Brak konfiguracji
Access denied|Brak dostępu
Rate limited|Limit zapytań
Timed out|Przekroczono czas oczekiwania
Source unavailable|Źródło niedostępne
Detected|Wykryto
Not detected|Nie wykryto
AI score|Ocena AI
AI analysis is loading…|Trwa analiza AI…
AI analysis is not configured.|Analiza AI nie jest skonfigurowana.
AI analysis timed out.|Przekroczono czas oczekiwania na analizę AI.
AI analysis has no usable input facts.|Brakuje danych wejściowych do analizy AI.
The AI result failed validation.|Wynik AI nie przeszedł walidacji.
The available data supports only a partial assessment.|Dostępne dane pozwalają na częściową ocenę.
The available data supports a broader assessment.|Dostępne dane pozwalają na szerszą ocenę.
AI analysis is currently unavailable.|Analiza AI jest obecnie niedostępna.
OpenRouter rate limit reached. Try again later.|Osiągnięto limit zapytań OpenRouter. Spróbuj ponownie później.
OpenRouter rejected the configured API key.|OpenRouter odrzucił skonfigurowany klucz API.
BazaarLink rate limit reached. Try again later.|Osiągnięto limit zapytań BazaarLink. Spróbuj ponownie później.
BazaarLink rejected the configured API key.|BazaarLink odrzucił skonfigurowany klucz API.
BazaarLink reports no available credits.|BazaarLink zgłasza brak dostępnych środków.
This report expired. Refresh its data to run the AI analysis.|Raport wygasł. Odśwież dane, aby uruchomić analizę AI.
Scores by dimension|Oceny szczegółowe
0 is weakest · 100 is strongest|0 to najsłabszy wynik · 100 to najlepszy wynik
Liquidity depth|Głębokość płynności
Liquidity durability|Trwałość płynności
Trading activity|Aktywność handlowa
Price stability|Stabilność ceny
Valuation consistency|Spójność wyceny
Holder distribution|Rozkład posiadaczy
Ownership integrity|Ryzyko związane z posiadaczami
Contract controls|Uprawnienia kontraktu
Trade safety|Bezpieczeństwo obrotu
Market verification|Weryfikacja rynkowa
On-chain consistency|Spójność danych on-chain
Evidence quality|Jakość danych
Not scored|Brak oceny
Evidence references|Dane wykorzystane w ocenie
Provider observations|Obserwacje dostawców
Available report facts|Dostępne fakty z raportu
No source-backed facts are available.|Brak dostępnych faktów potwierdzonych przez źródła.
No provider reasons available. Missing checks are unknown, not evidence of safety.|Brak obserwacji dostawców. Pominięte kontrole pozostają niezweryfikowane.
Informational only. This is not investment advice.|Wyłącznie w celach informacyjnych. Materiał nie stanowi porady inwestycyjnej.
GitHub sign-in is not configured on this server.|Logowanie przez GitHub nie jest skonfigurowane na tym serwerze.
Your GitHub session ended. Sign in again to use Copilot.|Sesja GitHub wygasła. Zaloguj się ponownie, aby użyć Copilota.
Copilot is already analysing a report for this session.|Copilot już analizuje raport w tej sesji.
Copilot could not complete the analysis. Check your Copilot access or try again later.|Copilot nie ukończył analizy. Sprawdź dostęp do Copilota lub spróbuj ponownie później.
Copilot took too long to open the session. Try again.|Copilot zbyt długo otwierał sesję. Spróbuj ponownie.
Copilot took too long to generate the report. Try again.|Copilot zbyt długo generował raport. Spróbuj ponownie.
Copilot started returning a result, but the session did not finish. Try again.|Copilot zaczął zwracać wynik, ale sesja się nie zakończyła. Spróbuj ponownie.
Copilot is analysing the report. This may take a few minutes.|Copilot analizuje raport. Może to potrwać kilka minut.
The AI cited data outside this report. Run the analysis again to generate new evidence references.|AI wskazała dane spoza tego raportu. Uruchom analizę ponownie, aby wygenerować nowe odnośniki do danych.
The AI returned missing or unsupported scores. Run the analysis again to generate all assessments.|W odpowiedzi AI brakowało części ocen lub podstaw do ich przyznania. Uruchom analizę ponownie, aby otrzymać komplet ocen.
The AI returned an invalid score. Run the analysis again.|AI zwróciła nieprawidłowy wynik. Uruchom analizę ponownie.
The AI returned an unreadable response. Run the analysis again.|AI zwróciła odpowiedź w nieprawidłowym formacie. Uruchom analizę ponownie.
The AI returned an incomplete report. Run the analysis again.|AI zwróciła niekompletny raport. Uruchom analizę ponownie.
GitHub did not complete sign-in. Try again.|Nie udało się zalogować przez GitHub. Spróbuj ponownie.
GitHub did not complete the first-time setup. Try signing in again.|Nie udało się dokończyć pierwszej konfiguracji na GitHubie. Spróbuj zalogować się ponownie.
On first use, GitHub asks the owner to confirm Token AI. Then each user can sign in to their own account.|Przy pierwszym użyciu GitHub poprosi właściciela o potwierdzenie Token AI. Potem każdy użytkownik może zalogować się na własne konto.
Could not sign out of GitHub. Try again.|Nie udało się wylogować z GitHub. Spróbuj ponownie.
Analysis uses your Copilot allowance.|Analiza korzysta z limitu na Twoim koncie Copilot.
Working…|Analizowanie…
Run with Copilot|Uruchom z Copilotem
Sign out|Wyloguj się
Sign in to run the analysis with your own Copilot account.|Zaloguj się, aby uruchomić analizę na własnym koncie Copilot.
Sign in with GitHub|Zaloguj się przez GitHub
GitHub account status is unavailable. Refresh the report to try again.|Nie można sprawdzić sesji GitHub. Odśwież raport, aby spróbować ponownie.
Inspect a public Solana wallet activity, holdings, behavioral signals and AI report.|Sprawdź aktywność publicznego portfela Solana, posiadane aktywa, przesłanki zachowania i raport AI.
ON-CHAIN WALLET INTELLIGENCE|ANALIZA PORTFELA ON-CHAIN
READ ONLY · KEYLESS RPC|TYLKO ODCZYT · DARMOWE RPC
On-chain balances, token exposure, behavioral patterns and recent public transactions from Solana RPC and DEX Screener.|Salda on-chain, ekspozycja tokenowa, wzorce zachowania i ostatnie publiczne transakcje z Solana RPC oraz DEX Screener.
↻ Refresh|↻ Odśwież
Solscan ↗|Solscan ↗
01 / PORTFOLIO & EXPOSURE|01 / PORTFEL I EKSPOZYCJA
Assets & USD valuation|Aktywa i wycena USD
Solana RPC · DEX Screener|Solana RPC · DEX Screener
Valued portfolio|Wyceniony portfel
Market-priced holdings|Aktywa z wyceną rynkową
All held assets priced|Wyceniono wszystkie aktywa
Native SOL|Natywne SOL
Native balance|Saldo natywne
Fungible tokens|Tokeny zamienne
SPL & Token-2022|SPL i Token-2022
Dominant asset|Dominujące aktywo
Share of valued portfolio|Udział w wycenionym portfelu
TOKEN HOLDINGS|POSIADANE TOKENY
EMPTY|PUSTE
No fungible SPL tokens held|Brak tokenów SPL w portfelu
Only native SOL or zero-balance token accounts were found on this address.|Na tym adresie znaleziono wyłącznie natywne SOL lub puste konta tokenowe.
Unpriced on DEX Screener|Brak wyceny na DEX Screener
DEX Screener pricing was unavailable; token quantities are shown without USD valuation.|Wycena z DEX Screener była niedostępna; ilości tokenów pokazano bez wartości USD.
Some SPL token accounts could not be fetched from Solana RPC; portfolio view is partial.|Nie udało się pobrać części kont tokenowych z Solana RPC; widok portfela jest częściowy.
02 / BEHAVIOR & RESEARCH SIGNALS|02 / ZACHOWANIE I PRZESŁANKI
Behavioral profile|Profil zachowania
SAMPLE WINDOW|OKNO PRÓBKI
NO RECENT TXS|BRAK OSTATNICH TX
LOW PACE|NISKIE TEMPO
MODERATE PACE|UMIARKOWANE TEMPO
HIGH PACE|WYSOKIE TEMPO
BURST PACE|SERYJNE TEMPO
OBSERVED ACTIVITY STYLE|ZAOBSERWOWANY STYL AKTYWNOŚCI
Insufficient data|Niewystarczające dane
Passive holder|Pasywny posiadacz
Inactive wallet|Nieaktywny portfel
High-frequency / automated activity|Wysoka częstotliwość / aktywność automatyczna
Active DEX trader|Aktywny trader DEX
Low-turnover holder|Posiadacz o niskim obrocie
Transfer-oriented wallet|Portfel transferowy
Unclassified recent activity|Niesklasyfikowana aktywność
Mixed on-chain activity|Mieszana aktywność on-chain
DEX swap share|Udział swapów DEX
Of classified sample txs|Wśród sklasyfikowanych tx w próbce
Transfer share|Udział transferów
Direct SOL & token transfers|Bezpośrednie transfery SOL i tokenów
Failure rate|Wskaźnik błędów
Reverted transactions in sample|Odrzucone transakcje w próbce
Sampled fees|Opłaty w próbce
Network fees in decoded txs|Opłaty sieciowe w zdekodowanych tx
OBSERVED SIGNALS|ZAOBSERWOWANE PRZESŁANKI
No notable anomalies in sample|Brak szczególnych anomalii w próbce
Observed activity falls within standard wallet usage.|Zaobserwowana aktywność mieści się w typowym sposobie użycia portfela.
Burst transaction cadence|Seryjne tempo transakcji
Multiple transactions occurred within minutes, typical for trading bots, scripts or active DEX sessions.|Wiele transakcji w ciągu kilku minut — typowe dla botów, skryptów lub intensywnej sesji DEX.
High failed transaction rate|Wysoki odsetek nieudanych transakcji
Over a third of sampled transactions failed on-chain (often tight slippage, contested pools or automated retries).|Ponad jedna trzecia badanych transakcji zakończyła się błędem (często ciasny slippage, obciążone pule lub automatyczne ponowienia).
Elevated transaction failures|Podwyższona liczba błędów transakcji
Noticeable share of reverted transactions in the recent sample.|Zauważalny udział odrzuconych transakcji w badanej próbce.
Clean execution in sample|Bezproblemowe wykonanie w próbce
All sampled recent transactions finalized without execution errors.|Wszystkie zbadane ostatnie transakcje zakończyły się powodzeniem.
Direct DEX swap activity|Bezpośrednia aktywność na DEX
Wallet interacts directly with Solana AMMs or aggregators in the sampled window.|Portfel wchodzi w bezpośrednie interakcje z pulami AMM lub agregatorami Solany w badanej próbce.
Low native SOL fee reserve|Niska rezerwa SOL na opłaty
Wallet holds SPL tokens while native SOL balance is below 0.005 SOL needed for sustained network fees.|Portfel posiada tokeny SPL, ale saldo SOL jest poniżej 0.005 SOL potrzebnych na opłaty sieciowe.
Concentrated valued exposure|Skoncentrowana ekspozycja
A single asset dominates the market-priced portion of this wallet.|Jedno aktywo dominuje w wycenionej rynkowo części tego portfela.
Unpriced or illiquid token accounts|Niewycenione lub niepłynne konta tokenowe
Several held SPL mints have no active Solana liquidity pair on DEX Screener (possible dust, airdrops or inactive tokens).|Kilka posiadanych tokenów SPL nie ma aktywnej pary płynności na DEX Screener (możliwy dust, airdropy lub nieaktywne tokeny).
Bounded transaction sample|Ograniczona próbka transakcji
Metrics reflect only the most recent sampled transactions, not the wallet's full historical ledger.|Wskaźniki dotyczą wyłącznie najnowszej pobranej próbki transakcji, a nie pełnej historii portfela.
03 / AI INTERPRETATION|03 / INTERPRETACJA AI
Run a new wallet analysis to generate an AI report.|Uruchom nową analizę portfela, aby wygenerować raport AI.
04 / TRANSACTION SAMPLE|04 / PRÓBKA TRANSAKCJI
Solana RPC · Solscan links|Solana RPC · Odnośniki Solscan
Wallet activity is unavailable from Solana RPC.|Dane o aktywności portfela z Solana RPC są niedostępne.
Swap|Swap
SOL transfer|Transfer SOL
Token transfer|Transfer tokena
Transfer|Transfer
Stake|Staking
Create token account|Utworzenie konta tokenowego
Close account|Zamknięcie konta
Mint|Emisja
Burn|Spalenie
Memo|Notatka
`;
  const dictionary = Object.fromEntries(entries.trim().split('\n').map(line => line.split('|')));
  root.TokenTranslations = dictionary;
  if (typeof module !== 'undefined') module.exports = dictionary;
})(typeof window === 'undefined' ? globalThis : window);

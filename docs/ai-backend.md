# Dostawcy i sesje AI

W trybie `AI_PROVIDER=api` backend wybiera pierwszego skonfigurowanego
dostawcę w kolejności BazaarLink, OpenRouter, OpenAI. BazaarLink korzysta
z dotychczasowego darmowego modelu i wysyła `X-Free-Fallback: false`.
OpenRouter korzysta wyłącznie z ustawionego w kodzie wariantu `:free`.
OpenAI może być jedynym dostawcą po ustawieniu `AI_API_KEY`. Przejście
z darmowego dostawcy na OpenAI wymaga dodatkowo `AI_ALLOW_PAID_FALLBACK=1`.
Tryb `github_copilot` korzysta z uprawnień użytkownika GitHub.

| Zmienna | Domyślna wartość | Działanie |
| --- | --- | --- |
| `AI_ALLOW_PAID_FALLBACK` | `0` | Ustaw `1`, aby umożliwić płatny fallback do OpenAI. |
| `AI_MAX_RETRIES` | `1` | Liczba ponowień na dostawcę, od 0 do 3. |
| `AI_REQUESTS_PER_MINUTE` | `30` | Maksymalna liczba prób do AI w ruchomym oknie 60 s na proces, od 1 do 100000. Obejmuje ponowienia, fallback i wywołania Copilota. |
| `AI_STATUS_TOKEN` | pusta | Osobny sekret Bearer do `GET /api/ai/status`. Pusta wartość blokuje dostęp. |
| `GITHUB_SESSION_ENCRYPTION_KEY` | pusta | Stały 32-bajtowy klucz zakodowany w Base64 URL-safe. Wymagany dla Copilota na stagingu i produkcji. |

Przy błędach połączenia, przejściowych błędach usługi i limitach backend
ponawia próbę z opóźnieniem wykładniczym od 0,5 s. Uwzględnia wartość
`Retry-After` w sekundach lub jako datę HTTP. Przy wartości powyżej
10 s pomija ponowienie danego żądania i może wybrać następnego dostawcę.
Błędy klucza, brak środków i timeout odczytu mogą uruchomić fallback.
Timeout odczytu nie powoduje ponowienia u tego samego dostawcy, ponieważ
pierwsze żądanie mogło zostać przetworzone. Jeśli dostawca zgłasza
wygaśnięty klucz wyłącznie ogólnym HTTP 401, diagnostyka pokaże
`invalid_api_key`.

Diagnostyka pokazuje stan ostatniej próby, jej czas i opóźnienie. Stan
`unknown` oznacza brak próby od uruchomienia procesu. Diagnostyka nie
wysyła zapytań do dostawców i nie testuje uprawnień użytkowników Copilota.
Limit i stan dostawców resetują się przy restarcie procesu. Logi JSON
zawierają identyfikator zgodny z nagłówkiem odpowiedzi `X-Request-ID`.
Ustaw poziom DEBUG serwera, aby zobaczyć zdarzenia ponowień.

## Sprawdzenie ręczne

1. Ustaw `AI_PROVIDER=api`, klucz darmowego dostawcy i osobny
   `AI_STATUS_TOKEN`. Uruchom serwer z `--env-file .env --no-access-log`.
   Wywołaj `GET /api/ai/status` najpierw bez nagłówka, następnie z
   `Authorization: Bearer <AI_STATUS_TOKEN>`. Oczekuj odpowiednio 401 i 200.
2. Ustaw niepoprawny klucz BazaarLink i działający klucz OpenRouter,
   uruchom serwer ponownie i wygeneruj analizę. Oczekuj błędu
   uwierzytelnienia BazaarLink w diagnostyce, zdarzenia `ai.fallback`
   i wyniku z OpenRouter. Przy `AI_REQUESTS_PER_MINUTE=1` kolejna próba
   w tym samym oknie powinna zakończyć się statusem `unavailable`
   z powodem `rate_limited`.
3. Przełącz na `github_copilot` i użyj trwałej bazy. Zaloguj się do GitHub
   przez aplikację, uruchom analizę i zrestartuj backend. W tej samej
   przeglądarce sprawdź `GET /api/auth/github/session`. Po ponownym
   podpisaniu wiadomości tym samym portfelem, jeśli jest wymagane,
   odczytaj zapisany wynik z adresu raportu.
4. Użyj drugiej przeglądarki i innego konta GitHub, aby sprawdzić, że
   poprzedni wynik jest niedostępny. Z konta bez dostępu do Copilota
   sprawdź poprawne zalogowanie i odmowę generowania. Cofnij autoryzację
   aplikacji w GitHub i ponownie odczytaj stan sesji.

# Smart Inventory & Order Management

Chmurowa aplikacja do zarządzania stanami magazynowymi i zamówieniami (projekt NPI).
Stos: React + Tailwind, Node.js (Express), PostgreSQL, PDFKit, Docker, opcjonalnie OpenAI API.

## Uruchomienie (Docker)

```bash
docker compose up --build
```

- Aplikacja: http://localhost:8080
- API (np. do Postmana): http://localhost:4000/api/v1, kontrola stanu: http://localhost:4000/health
- Baza i dane demonstracyjne tworzą się automatycznie. Nowe tabele (asystent) dodaje się same przy starcie, także do istniejącej bazy, więc po aktualizacji kodu wystarczy ponowić `docker compose up --build`.
- Pełny reset danych: `docker compose down -v`

Konta demonstracyjne:

| Rola | E-mail | Hasło |
|---|---|---|
| Klient | klient@sklep.pl | Klient123! |
| Pracownik | pracownik@sklep.pl | Pracownik123! |
| Menedżer | manager@sklep.pl | Manager123! |

### Asystent AI z modelem językowym (opcjonalnie)

Bez klucza Asystent działa na bazie wiedzy i danych o produktach (odpowiedzi składane z dopasowanych dokumentów). Aby odpowiadał modelem OpenAI, utwórz plik `.env` obok `docker-compose.yml`:

```
OPENAI_API_KEY=sk-...
```

i uruchom ponownie `docker compose up`. Klucza nigdy nie umieszczaj w kodzie ani w repozytorium.

## Uruchomienie bez Dockera (do developmentu)

1. PostgreSQL 14+ z pustą bazą, wykonaj `db/init.sql`.
2. Backend:
   ```bash
   cd backend && npm install
   DATABASE_URL=postgres://user:pass@localhost:5432/inventory JWT_SECRET=dev SEED_DEMO_DATA=true npm start
   ```
3. Frontend: `cd frontend && npm install && npm run dev` (http://localhost:5173, proxy do backendu na :4000).

Bez Dockera PDF użyje czcionki awaryjnej bez polskich znaków. Aby je mieć, ustaw `PDF_FONT_REGULAR` i `PDF_FONT_BOLD` na ścieżki do plików TTF (np. DejaVu Sans).

## Interfejs

Układ z menu bocznym (ikony, opcja „Zwiń menu”), górnym paskiem z profilem, kartami wskaźników na listach i przełącznikiem motywu ciemny/jasny (menu na dole po lewej). Kolory są zmiennymi CSS w `frontend/src/index.css`, więc łatwo je zmienić w jednym miejscu.

## Języki

Interfejs działa po polsku, angielsku, ukraińsku i niemiecku (przełącznik PL / EN / UA / DE w górnym pasku i na ekranie logowania; wybór jest zapamiętywany). Przeglądarka wysyła wybrany język w nagłówku `X-Lang`, dzięki czemu w tym samym języku są:

- PDF-y (podsumowanie zamówienia, raport zmiany, instrukcja wdrożeniowa),
- odpowiedzi Asystenta (przy włączonym modelu OpenAI model odpowiada w języku użytkownika),
- komunikaty błędów z API (tłumaczone po kodzie błędu; po polsku widać komunikat serwera).

Dokumenty bazy wiedzy mają własny język (pole w formularzu w Administracji → Baza wiedzy), a asystent szuka najpierw dokumentów w języku pytania. Dokumenty startowe są w czterech językach. Nazwy produktów, stref i półek są danymi, więc nie są tłumaczone. Nowy język dodaje się plikiem w `frontend/src/i18n/` oraz wpisem w `LANGS`.

PDF z cyrylicą wymaga czcionki DejaVu (w obrazie Dockera jest dołączona).

## Funkcje (numeracja z opisu projektu)

| ID | Funkcja | Gdzie w aplikacji |
|---|---|---|
| F1, F2 | Rejestracja, logowanie (JWT), role (RBAC) | ekran logowania |
| F3 | Zarządzanie użytkownikami i rolami | Administracja → Użytkownicy |
| F4 | Produkty: lista, wyszukiwanie, dodawanie, edycja, usuwanie z oferty | Produkty (edycja: Menedżer) |
| F5 | Strefy i półki | Administracja → Strefy i półki |
| F6 | Przyjęcie dostawy na półkę | Magazyn |
| F7 | Przesunięcia między półkami i historia ruchów | Magazyn |
| F8 | Dostępność produktów; klient widzi tylko produkty ze sklepu | Produkty |
| F9 | Koszyk i zamówienie w jednej transakcji z kontrolą dostępności | Produkty → koszyk |
| F10 | Zamówienia, statusy, anulowanie ze zwrotem na półki, lokalizacje do zebrania | Zamówienia |
| F11 | PDF z podsumowaniem zamówienia | Zamówienia → Pobierz PDF |
| F12 | Raport zmiany (PDF) i instrukcja wdrożeniowa (PDF) | Raporty |
| F13 | Asystent AI (czat) | Asystent |
| F14 | Baza wiedzy asystenta (dokumenty dla wszystkich lub tylko personelu) | Administracja → Baza wiedzy |
| F20 | Centrum AI: polecenia w języku naturalnym (zmiana nazwy i ceny, przenoszenie towaru między półkami, zmiana statusu zamówienia, dopasowanie widoku zakładki Zamówienia) z podglądem i zatwierdzeniem | Centrum AI (`POST /ai-commands/plan`, `POST /ai-commands/execute`) |
| F19 | Rekomendacje: klient (kup ponownie, klienci kupują też, popularne), personel (do uzupełnienia, wolno rotujące) + wyjaśnienie przez asystenta | Rekomendacje (`GET /recommendations`, `POST /recommendations/explain`) |
| F15 | Dziennik operacji `audit_log` z filtrem | Administracja → Dziennik operacji |
| F16 | Alert niskiego stanu (10 szt. lub mniej) | Magazyn |

Raport zmiany: pracownik dostaje własne operacje, menedżer wszystkie. Instrukcja wdrożeniowa (tylko menedżer) składa się z ról, aktualnej struktury magazynu i procedur z bazy wiedzy.

## Przykłady API

```bash
curl -s -X POST localhost:4000/api/v1/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"klient@sklep.pl","password":"Klient123!"}'

curl -s localhost:4000/api/v1/products -H "Authorization: Bearer TOKEN"

curl -s -X POST localhost:4000/api/v1/orders -H "Authorization: Bearer TOKEN" \
  -H 'Content-Type: application/json' -d '{"items":[{"productId":"UUID","quantity":2}]}'

curl -s -X POST localhost:4000/api/v1/assistant/chat -H "Authorization: Bearer TOKEN" \
  -H 'Content-Type: application/json' -d '{"message":"Jak złożyć zamówienie?"}'
```

Dodatkowe endpointy: `/users`, `/zones`, `/shelves`, `/stock` (`/receipt`, `/move`, `/movements`, `/low`), `/reports/shift`, `/reports/onboarding`, `/assistant/chat`, `/assistant/knowledge`, `/audit`.
Błędy mają jednolity format `{ "code", "message", "details" }`, np. `409 INSUFFICIENT_STOCK`.

## Scenariusz prezentacji (ok. 7 minut)

1. **Klient**: lista produktów, wyszukiwanie; zamówienie z koszyka; próba zamówienia ponad stan (błąd `INSUFFICIENT_STOCK`); PDF zamówienia; pytanie do Asystenta „Jak złożyć zamówienie?”.
2. **Pracownik**: zamówienie → „Gdzie zebrać towar” → statusy; anulowanie drugiego zamówienia i powrót towaru na półki; przyjęcie dostawy i przesunięcie towaru w Magazynie; alert niskiego stanu; pytanie „Gdzie leży sok pomarańczowy?”; raport zmiany PDF.
3. **Menedżer**: dodanie i edycja produktu; nowa strefa i półka; zmiana roli użytkownika; dziennik operacji (pokaż, że każda akcja ma wpis); nowy dokument w bazie wiedzy i pytanie do Asystenta o niego; instrukcja wdrożeniowa PDF.
4. W terminalu: `docker compose logs -f backend` (logi żądań).

## Uwagi

- W bazie doszła kolumna `stock_movements.order_id` oraz pola `kb_documents.audience` (kto widzi dokument) i `kb_documents.lang` (język dokumentu). Warto dopisać je do ERD w raporcie. Tabela `documents` z opisu nie jest używana: PDF-y są generowane na żądanie.
- Przed wdrożeniem w chmurze ustaw własny `JWT_SECRET` (plik `.env`), wyłącz dane demonstracyjne (`SEED_DEMO_DATA`) i usuń blok kont demo w `LoginPage.jsx`.
- Brakuje jeszcze wdrożenia na Render/Railway (kolejny krok).


## Logowanie przez Google (opcjonalnie)

1. W [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Credentials utwórz „OAuth client ID” typu **Web application**.
2. W „Authorized JavaScript origins” dodaj `http://localhost:8080` (po wdrożeniu także adres strony).
3. Wpisz Client ID do pliku `.env` obok `docker-compose.yml`: `GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com`, potem `docker compose up --build`.

Bez `GOOGLE_CLIENT_ID` przycisk się nie pokazuje. Nowy użytkownik Google dostaje konto z rolą klienta (rolę zmienia menedżer w Administracji). Backend sprawdza token u Google (odbiorca, wystawca, ważność, potwierdzony e-mail).

## Testy automatyczne

Testy integracyjne API (`backend/tests/api.test.js`, wbudowany runner Node, bez dodatkowych zależności) obejmują: logowanie i błędne hasło, brak tokenu, kontrolę ról (RBAC), zamówienie ponad stan, zdejmowanie i zwrot towaru przy anulowaniu, niedozwolone przejścia statusów, rekomendacje, asystenta i walidację rejestracji.

Lokalnie, przy działającym `docker compose up`:

```
cd backend
API_URL=http://localhost:4000/api/v1 npm test
```

Na GitHubie testy uruchamiają się same przy każdym pushu (`.github/workflows/ci.yml`: baza PostgreSQL, start backendu, testy API oraz build frontendu).

## Asystent w oknie czatu

Asystent jest pływającym oknem (przycisk w prawym dolnym rogu), dostępnym na każdej stronie. Dla klienta prowadzi przez zamówienie krok po kroku (Produkty → Koszyk → Potwierdź) i rozumie polecenia typu „dodaj 2 woda”, „pokaż koszyk”, „zamów” (także po angielsku, ukraińsku i niemiecku). Operacje wykonuje dopiero kliknięcie przycisku przez użytkownika, a backend nadal sam pilnuje uprawnień i stanów magazynowych. Dla personelu pokazuje podpowiedzi zależne od aktualnej zakładki. Pozostałe pytania trafiają do bazy wiedzy lub modelu językowego jak dotąd.

## Centrum AI

Zakładka dla personelu i menedżera, w której zmiany w aplikacji robi się poleceniem w języku naturalnym (PL/EN/UA/DE). Przykłady: „zmień nazwę Kawa mielona na Kawa Premium”, „ustaw cenę Chipsy na 7,49”, „przenieś 10 szt. woda z A-01 na A-02”, „oznacz zamówienie 60f954d5 jako gotowe”, „ukryj kolumnę klient”, „pokaż tylko nowe”.

Działanie jest dwuetapowe: najpierw **plan** (podgląd, nic się nie zmienia), potem **zatwierdzenie**. Serwer rozpoznaje polecenie regułami (działa bez klucza) lub modelem językowym (gdy ustawiono `OPENAI_API_KEY`), a nazwy zamienia na identyfikatory z bazy. Do wykonania trafiają wyłącznie ustrukturyzowane akcje, sprawdzane od nowa: uprawnienia (nazwy i ceny tylko menedżer), wartości i stany magazynowe. Operacje korzystają z tych samych reguł co zwykłe ekrany (transakcje, zwrot towaru przy anulowaniu) i trafiają do dziennika operacji (`AI_COMMAND_PLANNED`, `AI_COMMAND_EXECUTED` oraz zwykłe wpisy zmian). Ustawienia wyglądu zakładki Zamówienia (kolumny, filtr statusu, sortowanie, tryb kompaktowy) zapisują się w przeglądarce użytkownika i można je przywrócić jednym kliknięciem.

## Rozbudowany system rekomendacji

**Klient:** „Kup ponownie”, „Klienci kupują też” (współwystępowanie w zamówieniach), „Z Twoich ulubionych kategorii” (niekupione jeszcze produkty z dwóch najczęściej kupowanych kategorii) i „Popularne w ostatnich 30 dniach”.

**Personel i menedżer:** „Do uzupełnienia” (zapas w dniach i sugerowana ilość zamówienia), „Wolno rotujące produkty”, **podpowiedzi cenowe** (promocja −10% dla produktów bez sprzedaży od 30 dni, podwyżka +5% dla bestsellerów na wyczerpaniu), **trend sprzedaży** (ostatnie 30 dni kontra poprzednie 30 dni) oraz **zestawy** (pary produktów najczęściej kupowane razem). Przy podpowiedzi cenowej menedżer klika „Zastosuj w Centrum AI”, a gotowe polecenie trafia do podglądu i zatwierdzenia; rekomendacje same niczego nie zmieniają. Przycisk „Poproś asystenta o wyjaśnienie” opisuje wszystkie sekcje słowami (model językowy lub szablon).

## Telefon

Interfejs jest responsywny: na telefonie zamiast panelu bocznego jest dolne menu z ikonami (przewijane, gdy zakładek jest dużo), kompaktowy nagłówek z przełącznikiem języka, motywu i wylogowaniem oraz asystent otwierany na cały ekran. Tabele przewijają się poziomo.

## Asystent: odpowiedzi na każde pytanie

Po podłączeniu modelu AI Asystent odpowiada na **wszystkie** pytania: o sklep i magazyn na podstawie bazy wiedzy i danych o produktach (bez zmyślania danych sklepu), a na pozostałe jak zwykły asystent AI. Model podłącza się w pliku `.env` zmiennymi `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` (API zgodne z OpenAI: OpenAI, Google Gemini, Groq, OpenRouter, lokalna Ollama). Bez klucza Asystent nadal działa, ale tylko z bazy wiedzy. Klucz trzymaj wyłącznie w `.env` (plik jest w `.gitignore`), nigdy w kodzie ani na GitHubie.

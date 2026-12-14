import { readFile } from 'node:fs/promises';
import { pool } from './db.js';

// Pusta baza (np. Render Postgres, gdzie db/init.sql nie uruchamia się sam): tworzymy pełny schemat.
const INIT_SQL_PATHS = ['../db/init.sql', '../../db/init.sql'].map((p) => new URL(p, import.meta.url));

async function ensureBaseSchema() {
  const { rows } = await pool.query("SELECT to_regclass('public.users') AS t");
  if (rows[0].t) return;
  for (const file of INIT_SQL_PATHS) {
    const sql = await readFile(file, 'utf8').catch(() => null);
    if (sql) {
      await pool.query(sql);
      console.log('Utworzono schemat bazy z db/init.sql');
      return;
    }
  }
  throw new Error('Pusta baza i brak pliku db/init.sql');
}

// Idempotentne uzupełnienie schematu: działa również na bazie utworzonej wcześniej przez db/init.sql.
const SQL = `
CREATE TABLE IF NOT EXISTS kb_documents (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL,
  content    TEXT NOT NULL,
  audience   TEXT NOT NULL DEFAULT 'ALL' CHECK (audience IN ('ALL', 'STAFF')),
  lang       TEXT NOT NULL DEFAULT 'pl' CHECK (lang IN ('pl', 'en', 'uk', 'de')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_messages (user_id, session_id, created_at);

-- baza utworzona wcześniej (bez kolumny języka dokumentu)
ALTER TABLE kb_documents ADD COLUMN IF NOT EXISTS lang TEXT NOT NULL DEFAULT 'pl' CHECK (lang IN ('pl', 'en', 'uk', 'de'));
`;

export async function migrate() {
  await ensureBaseSchema();
  await pool.query(SQL);
}

// Dokumenty startowe bazy wiedzy asystenta w czterech językach: [audience, lang, title, content]
const STARTER_DOCS = [
  // ---------- polski ----------
  ['ALL', 'pl', 'Jak złożyć zamówienie',
    'Zaloguj się jako klient, wybierz produkty na liście i dodaj je do koszyka przyciskiem „Dodaj do koszyka”. W koszyku możesz zmienić ilość. Kliknij „Złóż zamówienie”, a system sprawdzi dostępność i zarezerwuje towar. Podsumowanie zamówienia w PDF pobierzesz w zakładce „Moje zamówienia”.'],
  ['ALL', 'pl', 'Statusy zamówienia',
    'Zamówienie przechodzi przez statusy: Nowe, W realizacji, Gotowe do odbioru i Wydane. Zamówienie można anulować, dopóki nie zostało wydane. Po anulowaniu towar wraca na stan magazynowy.'],
  ['ALL', 'pl', 'Dostępność produktów',
    'Przy każdym produkcie widać liczbę dostępnych sztuk. Etykieta „Niski stan” oznacza, że zostało 10 sztuk lub mniej. Gdy produktu nie ma w magazynie, nie można dodać go do koszyka.'],
  ['STAFF', 'pl', 'Przyjęcie dostawy na półkę',
    'Wejdź w zakładkę Magazyn, wybierz produkt, półkę i ilość, a potem kliknij „Przyjmij dostawę”. System zwiększy stan na wskazanej półce i zapisze ruch magazynowy z Twoim nazwiskiem.'],
  ['STAFF', 'pl', 'Realizacja zamówienia krok po kroku',
    'Otwórz zamówienie w zakładce Zamówienia. Sekcja „Gdzie zebrać towar” pokazuje strefę i półkę dla każdego produktu. Kliknij „Rozpocznij realizację”, zbierz towar, potem „Oznacz jako gotowe”, a po odbiorze przez klienta „Wydaj klientowi”. Anulowanie zwraca towar na te same półki.'],
  ['STAFF', 'pl', 'Przesunięcie towaru między półkami',
    'W zakładce Magazyn użyj formularza „Przesuń towar”: wybierz produkt, półkę źródłową, docelową i ilość. Przesunięcie jest zapisane w historii ruchów magazynowych.'],
  ['STAFF', 'pl', 'Pierwszy dzień pracownika',
    'Zaloguj się kontem pracownika. Zakładka Zamówienia pokazuje zamówienia do realizacji, a Magazyn stany na półkach i alerty niskiego stanu. Magazyn jest podzielony na strefy (np. Strefa A z napojami i Strefa B z przekąskami i chemią), a w strefach są półki oznaczone kodami, np. A-01. W razie pytań skorzystaj z Asystenta lub zapytaj menedżera.'],

  // ---------- English ----------
  ['ALL', 'en', 'How to place an order',
    'Log in as a customer, pick products from the list and add them to the cart with the “Add to cart” button. You can change quantities in the cart. Click “Place order” and the system checks availability and reserves the goods. You can download the PDF order summary in the “My orders” tab.'],
  ['ALL', 'en', 'Order statuses',
    'An order goes through the statuses New, In progress, Ready for pickup and Completed. An order can be cancelled until it is completed. After cancellation the goods return to stock.'],
  ['ALL', 'en', 'Product availability',
    'Each product shows the number of pieces in stock. The “Low stock” label means 10 pieces or fewer are left. When a product is out of stock it cannot be added to the cart.'],
  ['STAFF', 'en', 'Receiving a delivery onto a shelf',
    'Open the Warehouse tab, choose the product, shelf and quantity, then click “Receive delivery”. The system increases the stock on that shelf and records the stock movement under your name.'],
  ['STAFF', 'en', 'Fulfilling an order step by step',
    'Open the order in the Orders tab. The “Where to pick the goods” section shows the zone and shelf for each product. Click “Start fulfilment”, collect the goods, then “Mark as ready”, and after the customer collects them “Hand over to customer”. Cancelling returns the goods to the same shelves.'],
  ['STAFF', 'en', 'Moving goods between shelves',
    'In the Warehouse tab use the “Move goods” form: choose the product, the source shelf, the target shelf and the quantity. The move is recorded in the stock movement history.'],
  ['STAFF', 'en', 'First day for new staff',
    'Log in with a staff account. The Orders tab shows orders to fulfil, and the Warehouse tab shows stock on the shelves and low-stock alerts. The warehouse is divided into zones (for example Zone A with drinks and Zone B with snacks and household products), and zones contain shelves marked with codes such as A-01. If you have questions, ask the Assistant or your manager.'],

  // ---------- українська ----------
  ['ALL', 'uk', 'Як оформити замовлення',
    'Увійдіть як клієнт, оберіть товари у списку й додайте їх у кошик кнопкою «Додати в кошик». У кошику можна змінити кількість. Натисніть «Оформити замовлення», і система перевірить наявність та зарезервує товар. Підсумок замовлення в PDF можна завантажити у вкладці «Мої замовлення».'],
  ['ALL', 'uk', 'Статуси замовлення',
    'Замовлення проходить статуси: Нове, У роботі, Готове до видачі та Видане. Замовлення можна скасувати, доки його не видано. Після скасування товар повертається на склад.'],
  ['ALL', 'uk', 'Наявність товарів',
    'Біля кожного товару видно кількість доступних штук. Позначка «Мало» означає, що залишилося 10 штук або менше. Якщо товару немає на складі, додати його в кошик не можна.'],
  ['STAFF', 'uk', 'Приймання поставки на полицю',
    'Відкрийте вкладку «Склад», оберіть товар, полицю й кількість, потім натисніть «Прийняти поставку». Система збільшить залишок на вказаній полиці та збереже рух на складі з вашим іменем.'],
  ['STAFF', 'uk', 'Виконання замовлення крок за кроком',
    'Відкрийте замовлення у вкладці «Замовлення». Розділ «Де зібрати товар» показує зону й полицю для кожного товару. Натисніть «Розпочати виконання», зберіть товар, потім «Позначити як готове», а після отримання клієнтом «Видати клієнту». Скасування повертає товар на ті самі полиці.'],
  ['STAFF', 'uk', 'Переміщення товару між полицями',
    'У вкладці «Склад» скористайтеся формою «Перемістити товар»: оберіть товар, полицю-джерело, цільову полицю та кількість. Переміщення записується в історію рухів на складі.'],
  ['STAFF', 'uk', 'Перший день працівника',
    'Увійдіть під акаунтом працівника. Вкладка «Замовлення» показує замовлення до виконання, а «Склад» залишки на полицях і сповіщення про низький запас. Склад поділений на зони (наприклад, Зона A з напоями та Зона B зі снеками й побутовою хімією), а в зонах є полиці з кодами, як-от A-01. У разі запитань скористайтеся Асистентом або запитайте менеджера.'],

  // ---------- Deutsch ----------
  ['ALL', 'de', 'So geben Sie eine Bestellung auf',
    'Melden Sie sich als Kunde an, wählen Sie Produkte aus der Liste und legen Sie sie mit „In den Warenkorb“ hinein. Im Warenkorb können Sie die Menge ändern. Klicken Sie auf „Bestellung aufgeben“, dann prüft das System die Verfügbarkeit und reserviert die Ware. Die PDF-Zusammenfassung der Bestellung laden Sie unter „Meine Bestellungen“ herunter.'],
  ['ALL', 'de', 'Bestellstatus',
    'Eine Bestellung durchläuft die Status Neu, In Bearbeitung, Abholbereit und Ausgegeben. Eine Bestellung kann bis zur Ausgabe storniert werden. Nach der Stornierung kehrt die Ware in den Bestand zurück.'],
  ['ALL', 'de', 'Verfügbarkeit von Produkten',
    'Bei jedem Produkt sehen Sie die verfügbare Stückzahl. Die Kennzeichnung „Niedriger Bestand“ bedeutet, dass 10 Stück oder weniger übrig sind. Ist ein Produkt nicht auf Lager, kann es nicht in den Warenkorb gelegt werden.'],
  ['STAFF', 'de', 'Wareneingang auf ein Regal buchen',
    'Öffnen Sie den Reiter Lager, wählen Sie Produkt, Regal und Menge und klicken Sie auf „Wareneingang buchen“. Das System erhöht den Bestand im gewählten Regal und speichert die Lagerbewegung unter Ihrem Namen.'],
  ['STAFF', 'de', 'Bestellung Schritt für Schritt bearbeiten',
    'Öffnen Sie die Bestellung im Reiter Bestellungen. Der Abschnitt „Wo die Ware zu entnehmen ist“ zeigt Zone und Regal für jedes Produkt. Klicken Sie auf „Bearbeitung starten“, sammeln Sie die Ware, dann auf „Als bereit markieren“ und nach der Abholung auf „An Kunden ausgeben“. Eine Stornierung bringt die Ware auf dieselben Regale zurück.'],
  ['STAFF', 'de', 'Ware zwischen Regalen umlagern',
    'Verwenden Sie im Reiter Lager das Formular „Ware umlagern“: Wählen Sie Produkt, Quellregal, Zielregal und Menge. Die Umlagerung wird in der Bewegungshistorie gespeichert.'],
  ['STAFF', 'de', 'Erster Arbeitstag für neue Mitarbeiter',
    'Melden Sie sich mit einem Mitarbeiterkonto an. Der Reiter Bestellungen zeigt zu bearbeitende Bestellungen, der Reiter Lager die Bestände in den Regalen und Warnungen bei niedrigem Bestand. Das Lager ist in Zonen unterteilt (zum Beispiel Zone A mit Getränken und Zone B mit Snacks und Haushaltschemie), und in den Zonen gibt es Regale mit Codes wie A-01. Bei Fragen nutzen Sie den Assistenten oder fragen Sie den Manager.'],
];

// Dokumenty startowe: dopisujemy brakujące (po tytule i języku), więc działa też na istniejącej bazie.
export async function seedKnowledgeIfEmpty() {
  let added = 0;
  for (const [audience, lang, title, content] of STARTER_DOCS) {
    const { rowCount } = await pool.query(
      `INSERT INTO kb_documents (title, audience, lang, content)
       SELECT $1, $2, $3, $4
       WHERE NOT EXISTS (SELECT 1 FROM kb_documents WHERE title = $1 AND lang = $3)`,
      [title, audience, lang, content]);
    added += rowCount;
  }
  if (added > 0) console.log(`Dodano dokumenty startowe do bazy wiedzy asystenta: ${added}.`);
}

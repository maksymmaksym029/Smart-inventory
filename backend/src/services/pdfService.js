import fs from 'node:fs';
import PDFDocument from 'pdfkit';

// Domyślna czcionka PDF nie zawiera polskich i cyrylickich znaków, dlatego używamy DejaVu (instalowanej w obrazie Dockera).
const FONT = process.env.PDF_FONT_REGULAR || '/usr/share/fonts/dejavu/DejaVuSans.ttf';
const FONT_BOLD = process.env.PDF_FONT_BOLD || '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf';
const hasFonts = fs.existsSync(FONT) && fs.existsSync(FONT_BOLD);

// Awaryjnie (uruchomienie bez Dockera, bez czcionki) usuwamy polskie znaki diakrytyczne.
const t = (s) =>
  hasFonts
    ? String(s)
    : String(s).replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const LOCALES = { pl: 'pl-PL', en: 'en-GB', uk: 'uk-UA', de: 'de-DE' };

const T = {
  pl: {
    money: (n) => `${n.toFixed(2).replace('.', ',')} zł`,
    'status.NEW': 'Nowe', 'status.IN_PROGRESS': 'W realizacji', 'status.READY': 'Gotowe do odbioru',
    'status.COMPLETED': 'Wydane', 'status.CANCELLED': 'Anulowane',
    'move.RECEIPT': 'Przyjęcie', 'move.MOVE': 'Przesunięcie', 'move.SALE': 'Sprzedaż', 'move.RETURN': 'Zwrot',
    page: 'strona {i} z {n}',
    'order.title': 'Podsumowanie zamówienia', 'order.number': 'Numer: {v}', 'order.date': 'Data: {v}',
    'order.customer': 'Klient: {v}', 'order.status': 'Status: {v}',
    'order.colProduct': 'Produkt', 'order.colQty': 'Ilość', 'order.colPrice': 'Cena', 'order.colValue': 'Wartość',
    'order.total': 'Razem: {v}', 'order.footer': 'Dokument wygenerowany automatycznie przez system Smart Inventory',
    'shift.title': 'Raport zmiany', 'shift.author': 'Autor: {v}', 'shift.period': 'Okres: {from} – {to}',
    'shift.scope': 'Zakres: {v}', 'shift.scopeMine': 'tylko Twoje operacje', 'shift.scopeAll': 'wszystkie operacje',
    'shift.summary': 'Podsumowanie', 'shift.opsLine': '{label}: {count} operacji, łącznie {qty} szt.',
    'shift.ordersLine': 'Zamówienia złożone w okresie: {count} (wartość {total})',
    'shift.changesLine': 'Zmiany statusów zamówień: {v}',
    'shift.movementsTitle': 'Ruchy magazynowe', 'shift.colTime': 'Czas', 'shift.colType': 'Typ',
    'shift.colProduct': 'Produkt', 'shift.colShelves': 'Półki', 'shift.colQty': 'Ilość', 'shift.colUser': 'Użytkownik',
    'shift.none': 'Brak ruchów magazynowych w wybranym okresie.',
    'shift.truncated': 'Lista ucięta do {n} pozycji. Zawęź okres, aby zobaczyć pozostałe.',
    'shift.footer': 'Raport wygenerowany automatycznie przez system Smart Inventory',
    'onb.title': 'Instrukcja wdrożeniowa pracownika', 'onb.generated': 'Wygenerowano: {v}',
    'onb.s1': '1. Role w systemie',
    'onb.roleCustomer': 'Klient: przegląda produkty, składa zamówienia i pobiera ich podsumowanie.',
    'onb.roleStaff': 'Pracownik: realizuje zamówienia, przyjmuje dostawy, przesuwa towar i generuje raporty zmiany.',
    'onb.roleManager': 'Menedżer: ma uprawnienia pracownika oraz zarządza produktami, strefami, użytkownikami i bazą wiedzy.',
    'onb.s2': '2. Struktura magazynu', 'onb.noZones': 'Nie zdefiniowano jeszcze stref ani półek.',
    'onb.noShelves': '(brak półek)', 'onb.shelfLine': 'Półka {code}: {items}', 'onb.empty': 'pusta',
    'onb.item': '{name} ({qty} szt.)',
    'onb.s3': '3. Procedury', 'onb.noDocs': 'Baza wiedzy jest pusta. Dodaj procedury w panelu Administracja.',
    'onb.footer': 'Instrukcja wygenerowana automatycznie przez system Smart Inventory',
  },
  en: {
    money: (n) => `PLN ${n.toFixed(2)}`,
    'status.NEW': 'New', 'status.IN_PROGRESS': 'In progress', 'status.READY': 'Ready for pickup',
    'status.COMPLETED': 'Completed', 'status.CANCELLED': 'Cancelled',
    'move.RECEIPT': 'Receipt', 'move.MOVE': 'Move', 'move.SALE': 'Sale', 'move.RETURN': 'Return',
    page: 'page {i} of {n}',
    'order.title': 'Order summary', 'order.number': 'Number: {v}', 'order.date': 'Date: {v}',
    'order.customer': 'Customer: {v}', 'order.status': 'Status: {v}',
    'order.colProduct': 'Product', 'order.colQty': 'Qty', 'order.colPrice': 'Price', 'order.colValue': 'Value',
    'order.total': 'Total: {v}', 'order.footer': 'Generated automatically by Smart Inventory',
    'shift.title': 'Shift report', 'shift.author': 'Author: {v}', 'shift.period': 'Period: {from} – {to}',
    'shift.scope': 'Scope: {v}', 'shift.scopeMine': 'your operations only', 'shift.scopeAll': 'all operations',
    'shift.summary': 'Summary', 'shift.opsLine': '{label}: {count} operations, {qty} pcs in total',
    'shift.ordersLine': 'Orders placed in the period: {count} (value {total})',
    'shift.changesLine': 'Order status changes: {v}',
    'shift.movementsTitle': 'Stock movements', 'shift.colTime': 'Time', 'shift.colType': 'Type',
    'shift.colProduct': 'Product', 'shift.colShelves': 'Shelves', 'shift.colQty': 'Qty', 'shift.colUser': 'User',
    'shift.none': 'No stock movements in the selected period.',
    'shift.truncated': 'List truncated to {n} items. Narrow the period to see the rest.',
    'shift.footer': 'Report generated automatically by Smart Inventory',
    'onb.title': 'Employee onboarding guide', 'onb.generated': 'Generated: {v}',
    'onb.s1': '1. Roles in the system',
    'onb.roleCustomer': 'Customer: browses products, places orders and downloads their summary.',
    'onb.roleStaff': 'Staff: fulfils orders, receives deliveries, moves goods and generates shift reports.',
    'onb.roleManager': 'Manager: has staff permissions and manages products, zones, users and the knowledge base.',
    'onb.s2': '2. Warehouse layout', 'onb.noZones': 'No zones or shelves have been defined yet.',
    'onb.noShelves': '(no shelves)', 'onb.shelfLine': 'Shelf {code}: {items}', 'onb.empty': 'empty',
    'onb.item': '{name} ({qty} pcs)',
    'onb.s3': '3. Procedures', 'onb.noDocs': 'The knowledge base is empty. Add procedures in the Administration panel.',
    'onb.footer': 'Guide generated automatically by Smart Inventory',
  },
  uk: {
    money: (n) => `${n.toFixed(2).replace('.', ',')} PLN`,
    'status.NEW': 'Нове', 'status.IN_PROGRESS': 'У роботі', 'status.READY': 'Готове до видачі',
    'status.COMPLETED': 'Видане', 'status.CANCELLED': 'Скасоване',
    'move.RECEIPT': 'Надходження', 'move.MOVE': 'Переміщення', 'move.SALE': 'Продаж', 'move.RETURN': 'Повернення',
    page: 'сторінка {i} з {n}',
    'order.title': 'Підсумок замовлення', 'order.number': 'Номер: {v}', 'order.date': 'Дата: {v}',
    'order.customer': 'Клієнт: {v}', 'order.status': 'Статус: {v}',
    'order.colProduct': 'Товар', 'order.colQty': 'Кільк.', 'order.colPrice': 'Ціна', 'order.colValue': 'Вартість',
    'order.total': 'Разом: {v}', 'order.footer': 'Документ створено автоматично системою Smart Inventory',
    'shift.title': 'Звіт зміни', 'shift.author': 'Автор: {v}', 'shift.period': 'Період: {from} – {to}',
    'shift.scope': 'Обсяг: {v}', 'shift.scopeMine': 'лише ваші операції', 'shift.scopeAll': 'усі операції',
    'shift.summary': 'Підсумок', 'shift.opsLine': '{label}: {count} операцій, разом {qty} шт.',
    'shift.ordersLine': 'Замовлень за період: {count} (на суму {total})',
    'shift.changesLine': 'Зміни статусів замовлень: {v}',
    'shift.movementsTitle': 'Рухи на складі', 'shift.colTime': 'Час', 'shift.colType': 'Тип',
    'shift.colProduct': 'Товар', 'shift.colShelves': 'Полиці', 'shift.colQty': 'Кільк.', 'shift.colUser': 'Користувач',
    'shift.none': 'За обраний період рухів на складі немає.',
    'shift.truncated': 'Список обрізано до {n} позицій. Звузьте період, щоб побачити решту.',
    'shift.footer': 'Звіт створено автоматично системою Smart Inventory',
    'onb.title': 'Інструкція для нового працівника', 'onb.generated': 'Створено: {v}',
    'onb.s1': '1. Ролі в системі',
    'onb.roleCustomer': 'Клієнт: переглядає товари, оформлює замовлення й завантажує їхній підсумок.',
    'onb.roleStaff': 'Працівник: виконує замовлення, приймає поставки, переміщує товар і створює звіти зміни.',
    'onb.roleManager': 'Менеджер: має права працівника та керує товарами, зонами, користувачами й базою знань.',
    'onb.s2': '2. Структура складу', 'onb.noZones': 'Зони та полиці ще не визначено.',
    'onb.noShelves': '(немає полиць)', 'onb.shelfLine': 'Полиця {code}: {items}', 'onb.empty': 'порожня',
    'onb.item': '{name} ({qty} шт.)',
    'onb.s3': '3. Процедури', 'onb.noDocs': 'База знань порожня. Додайте процедури в панелі «Адміністрування».',
    'onb.footer': 'Інструкцію створено автоматично системою Smart Inventory',
  },
  de: {
    money: (n) => `${n.toFixed(2).replace('.', ',')} PLN`,
    'status.NEW': 'Neu', 'status.IN_PROGRESS': 'In Bearbeitung', 'status.READY': 'Abholbereit',
    'status.COMPLETED': 'Ausgegeben', 'status.CANCELLED': 'Storniert',
    'move.RECEIPT': 'Wareneingang', 'move.MOVE': 'Umlagerung', 'move.SALE': 'Verkauf', 'move.RETURN': 'Rückgabe',
    page: 'Seite {i} von {n}',
    'order.title': 'Bestellübersicht', 'order.number': 'Nummer: {v}', 'order.date': 'Datum: {v}',
    'order.customer': 'Kunde: {v}', 'order.status': 'Status: {v}',
    'order.colProduct': 'Produkt', 'order.colQty': 'Menge', 'order.colPrice': 'Preis', 'order.colValue': 'Wert',
    'order.total': 'Gesamt: {v}', 'order.footer': 'Automatisch erstellt von Smart Inventory',
    'shift.title': 'Schichtbericht', 'shift.author': 'Autor: {v}', 'shift.period': 'Zeitraum: {from} – {to}',
    'shift.scope': 'Umfang: {v}', 'shift.scopeMine': 'nur Ihre Vorgänge', 'shift.scopeAll': 'alle Vorgänge',
    'shift.summary': 'Zusammenfassung', 'shift.opsLine': '{label}: {count} Vorgänge, insgesamt {qty} Stk.',
    'shift.ordersLine': 'Im Zeitraum aufgegebene Bestellungen: {count} (Wert {total})',
    'shift.changesLine': 'Statusänderungen bei Bestellungen: {v}',
    'shift.movementsTitle': 'Lagerbewegungen', 'shift.colTime': 'Zeit', 'shift.colType': 'Typ',
    'shift.colProduct': 'Produkt', 'shift.colShelves': 'Regale', 'shift.colQty': 'Menge', 'shift.colUser': 'Benutzer',
    'shift.none': 'Keine Lagerbewegungen im gewählten Zeitraum.',
    'shift.truncated': 'Liste auf {n} Einträge gekürzt. Verkürzen Sie den Zeitraum, um den Rest zu sehen.',
    'shift.footer': 'Bericht automatisch erstellt von Smart Inventory',
    'onb.title': 'Einarbeitungsanleitung für Mitarbeiter', 'onb.generated': 'Erstellt: {v}',
    'onb.s1': '1. Rollen im System',
    'onb.roleCustomer': 'Kunde: durchsucht Produkte, gibt Bestellungen auf und lädt deren Zusammenfassung herunter.',
    'onb.roleStaff': 'Mitarbeiter: bearbeitet Bestellungen, bucht Wareneingänge, lagert Ware um und erstellt Schichtberichte.',
    'onb.roleManager': 'Manager: hat die Rechte eines Mitarbeiters und verwaltet Produkte, Zonen, Benutzer und die Wissensdatenbank.',
    'onb.s2': '2. Lagerstruktur', 'onb.noZones': 'Es wurden noch keine Zonen oder Regale angelegt.',
    'onb.noShelves': '(keine Regale)', 'onb.shelfLine': 'Regal {code}: {items}', 'onb.empty': 'leer',
    'onb.item': '{name} ({qty} Stk.)',
    'onb.s3': '3. Abläufe', 'onb.noDocs': 'Die Wissensdatenbank ist leer. Fügen Sie Abläufe im Bereich Verwaltung hinzu.',
    'onb.footer': 'Anleitung automatisch erstellt von Smart Inventory',
  },
};

function makeTr(lang) {
  const dict = T[lang] || T.pl;
  const tr = (key, params) => {
    let s = dict[key] ?? T.pl[key] ?? key;
    if (params) s = s.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
    return t(s);
  };
  const when = (d) =>
    new Date(d).toLocaleString(LOCALES[lang] || LOCALES.pl, { timeZone: 'Europe/Warsaw', dateStyle: 'short', timeStyle: 'short' });
  return { tr, money: dict.money, when };
}

function startDoc(res, filename) {
  const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });
  if (hasFonts) {
    doc.registerFont('regular', FONT);
    doc.registerFont('bold', FONT_BOLD);
  }
  const regular = hasFonts ? 'regular' : 'Helvetica';
  const bold = hasFonts ? 'bold' : 'Helvetica-Bold';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  doc.pipe(res);
  return { doc, regular, bold };
}

// Numeracja stron i stopka na wszystkich stronach, potem zamknięcie dokumentu.
function finish(doc, regular, tr, footer) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    doc.page.margins.bottom = 0; // stopka w dolnym marginesie nie może tworzyć nowej strony
    doc.font(regular).fontSize(8).fillColor('#777777');
    doc.text(`${tr(footer)} · ${tr('page', { i: i + 1, n: range.count })}`, 50, 800, { width: 495, align: 'center', lineBreak: false });
  }
  doc.end();
}

// Zapewnia miejsce na stronie; zwraca nową pozycję y.
function ensure(doc, y, need) {
  if (y + need > 780) {
    doc.addPage();
    return 50;
  }
  return y;
}

export function writeOrderSummary(res, order, lang = 'pl') {
  const { tr, money, when } = makeTr(lang);
  const { doc, regular, bold } = startDoc(res, `order-${order.id.slice(0, 8)}.pdf`);

  doc.font(bold).fontSize(20).fillColor('#000000').text(tr('order.title'));
  doc.moveDown(0.5);
  doc.font(regular).fontSize(10).fillColor('#444444');
  doc.text(tr('order.number', { v: order.id }));
  doc.text(tr('order.date', { v: when(order.createdAt) }));
  doc.text(tr('order.customer', { v: `${order.customerName} (${order.customerEmail})` }));
  doc.text(tr('order.status', { v: tr(`status.${order.status}`) }));
  doc.moveDown(1.5);

  const cols = { name: 50, sku: 270, qty: 350, price: 400, sum: 480 };
  const header = (y) => {
    doc.font(bold).fontSize(10).fillColor('#000000');
    doc.text(tr('order.colProduct'), cols.name, y);
    doc.text('SKU', cols.sku, y);
    doc.text(tr('order.colQty'), cols.qty, y);
    doc.text(tr('order.colPrice'), cols.price, y);
    doc.text(tr('order.colValue'), cols.sum, y);
    doc.moveTo(50, y + 16).lineTo(545, y + 16).strokeColor('#999999').stroke();
  };

  let y = doc.y;
  header(y);
  y += 24;
  for (const item of order.items) {
    if (y > 740) {
      doc.addPage();
      y = 50;
      header(y);
      y += 24;
    }
    doc.font(regular).fontSize(10).fillColor('#000000');
    doc.text(t(item.name), cols.name, y, { width: 210 });
    doc.text(item.sku, cols.sku, y, { width: 75 });
    doc.text(String(item.quantity), cols.qty, y);
    doc.text(money(item.unitPrice), cols.price, y);
    doc.text(money(item.unitPrice * item.quantity), cols.sum, y);
    y += 22;
  }

  y = ensure(doc, y, 40);
  doc.moveTo(50, y).lineTo(545, y).strokeColor('#999999').stroke();
  doc.font(bold).fontSize(12).fillColor('#000000');
  doc.text(tr('order.total', { v: money(order.totalAmount) }), 50, y + 12, { width: 495, align: 'right' });
  finish(doc, regular, tr, 'order.footer');
}

/**
 * Raport zmiany/pracy.
 * data: { author, from, to, scopeMine, byType:[{type,count,qty}], orders:{count,total},
 *         statusChanges, movements:[...], truncated }
 */
export function writeShiftReport(res, data, lang = 'pl') {
  const { tr, money, when } = makeTr(lang);
  const { doc, regular, bold } = startDoc(res, 'shift-report.pdf');

  doc.font(bold).fontSize(20).fillColor('#000000').text(tr('shift.title'));
  doc.moveDown(0.5);
  doc.font(regular).fontSize(10).fillColor('#444444');
  doc.text(tr('shift.author', { v: data.author }));
  doc.text(tr('shift.period', { from: when(data.from), to: when(data.to) }));
  doc.text(tr('shift.scope', { v: tr(data.scopeMine ? 'shift.scopeMine' : 'shift.scopeAll') }));
  doc.moveDown(1.2);

  doc.font(bold).fontSize(12).fillColor('#000000').text(tr('shift.summary'));
  doc.moveDown(0.4);
  doc.font(regular).fontSize(10);
  for (const type of ['RECEIPT', 'MOVE', 'SALE', 'RETURN']) {
    const row = data.byType.find((r) => r.type === type) || { count: 0, qty: 0 };
    doc.text(tr('shift.opsLine', { label: tr(`move.${type}`), count: row.count, qty: row.qty }));
  }
  doc.text(tr('shift.ordersLine', { count: data.orders.count, total: money(data.orders.total) }));
  doc.text(tr('shift.changesLine', { v: data.statusChanges }));
  doc.moveDown(1.2);

  doc.font(bold).fontSize(12).text(tr('shift.movementsTitle'));
  doc.moveDown(0.4);

  const cols = { time: 50, type: 120, product: 190, shelves: 340, qty: 410, user: 440 };
  const header = (y) => {
    doc.font(bold).fontSize(8.5).fillColor('#000000');
    doc.text(tr('shift.colTime'), cols.time, y);
    doc.text(tr('shift.colType'), cols.type, y);
    doc.text(tr('shift.colProduct'), cols.product, y);
    doc.text(tr('shift.colShelves'), cols.shelves, y);
    doc.text(tr('shift.colQty'), cols.qty, y);
    doc.text(tr('shift.colUser'), cols.user, y);
    doc.moveTo(50, y + 13).lineTo(545, y + 13).strokeColor('#999999').stroke();
  };

  if (data.movements.length === 0) {
    doc.font(regular).fontSize(10).fillColor('#444444').text(tr('shift.none'));
  } else {
    let y = doc.y;
    header(y);
    y += 18;
    for (const m of data.movements) {
      if (y > 770) {
        doc.addPage();
        y = 50;
        header(y);
        y += 18;
      }
      doc.font(regular).fontSize(8.5).fillColor('#000000');
      doc.text(when(m.createdAt), cols.time, y, { width: 68, lineBreak: false });
      doc.text(tr(`move.${m.type}`), cols.type, y, { width: 68, lineBreak: false });
      doc.text(t(m.productName), cols.product, y, { width: 146, lineBreak: false });
      doc.text(`${m.fromShelf ?? '–'} → ${m.toShelf ?? '–'}`, cols.shelves, y, { width: 68, lineBreak: false });
      doc.text(String(m.quantity), cols.qty, y, { width: 28, lineBreak: false });
      doc.text(t((m.userEmail || '').split('@')[0]), cols.user, y, { width: 105, lineBreak: false });
      y += 15;
    }
    if (data.truncated) {
      doc.font(regular).fontSize(9).fillColor('#444444');
      doc.text(tr('shift.truncated', { n: data.movements.length }), 50, ensure(doc, y + 6, 20));
    }
  }
  finish(doc, regular, tr, 'shift.footer');
}

/**
 * Instrukcja wdrożeniowa pracownika.
 * data: { generatedAt, zones:[{name, description, shelves:[{code, products:[{name, quantity}]}]}], docs:[{title, content}] }
 */
export function writeOnboarding(res, data, lang = 'pl') {
  const { tr, when } = makeTr(lang);
  const { doc, regular, bold } = startDoc(res, 'onboarding-guide.pdf');

  doc.font(bold).fontSize(20).fillColor('#000000').text(tr('onb.title'));
  doc.moveDown(0.3);
  doc.font(regular).fontSize(10).fillColor('#444444').text(tr('onb.generated', { v: when(data.generatedAt) }));
  doc.moveDown(1.2);

  doc.font(bold).fontSize(13).fillColor('#000000').text(tr('onb.s1'));
  doc.moveDown(0.3);
  doc.font(regular).fontSize(10).fillColor('#000000');
  doc.text(tr('onb.roleCustomer'));
  doc.text(tr('onb.roleStaff'));
  doc.text(tr('onb.roleManager'));
  doc.moveDown(1.2);

  doc.font(bold).fontSize(13).text(tr('onb.s2'));
  doc.moveDown(0.3);
  if (data.zones.length === 0) {
    doc.font(regular).fontSize(10).text(tr('onb.noZones'));
  }
  for (const zone of data.zones) {
    doc.font(bold).fontSize(11).fillColor('#000000').text(t(zone.name + (zone.description ? ` – ${zone.description}` : '')));
    doc.font(regular).fontSize(10);
    if (zone.shelves.length === 0) doc.text(`  ${tr('onb.noShelves')}`);
    for (const shelf of zone.shelves) {
      const items = shelf.products.map((p) => tr('onb.item', { name: p.name, qty: p.quantity })).join(', ') || tr('onb.empty');
      doc.text(`  ${tr('onb.shelfLine', { code: shelf.code, items })}`);
    }
    doc.moveDown(0.5);
  }
  doc.moveDown(0.7);

  doc.font(bold).fontSize(13).fillColor('#000000').text(tr('onb.s3'));
  doc.moveDown(0.3);
  if (data.docs.length === 0) {
    doc.font(regular).fontSize(10).text(tr('onb.noDocs'));
  }
  for (const d of data.docs) {
    doc.font(bold).fontSize(11).fillColor('#000000').text(t(d.title));
    doc.font(regular).fontSize(10).text(t(d.content), { align: 'left' });
    doc.moveDown(0.7);
  }
  finish(doc, regular, tr, 'onb.footer');
}

import { useEffect, useRef, useState } from 'react';
import { useI18n } from './i18n/index.jsx';
import { Icon, fmtPrice } from './ui.jsx';

// Pływający asystent: odpowiada na pytania (baza wiedzy / model językowy) i prowadzi klienta
// krok po kroku przez składanie zamówienia. Operacje wykonuje dopiero kliknięcie przycisku
// przez użytkownika, a backend nadal sam pilnuje uprawnień i stanów magazynowych.

const norm = (s) =>
  String(s).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

const ADD_WORDS = ['dodaj', 'dorzuc', 'wrzuc', 'kup ', 'add ', 'put ', 'buy ', 'додай', 'додати', 'поклади', 'hinzufugen', 'fuge', 'lege ', 'kaufe '];
const ORDER_WORDS = ['zamow', 'zloz zamowienie', 'zamawiam', 'order', 'place order', 'checkout', 'confirm', 'оформ', 'замов', 'підтверд', 'bestell', 'kasse'];
const CART_WORDS = ['koszyk', 'cart', 'basket', 'кошик', 'warenkorb'];
const FILLER_RAW = ['szt', 'sztuk', 'sztuki', 'pcs', 'x', 'шт', 'stk', 'stuck', 'do', 'koszyka', 'to', 'the', 'cart', 'в', 'кошик', 'in', 'den', 'warenkorb', 'mi', 'prosze', 'please', 'a', 'of', 'hinzu'];
const FILLER = new Set(FILLER_RAW.map(norm));

// listy słów też normalizujemy (np. „й” w cyrylicy rozkłada się przy normalizacji)
[ADD_WORDS, ORDER_WORDS, CART_WORDS].forEach((list) => list.forEach((w, i) => { list[i] = norm(w); }));

// Nazwy produktów w bazie są po polsku, więc proste synonimy pozwalają szukać w innych językach.
const SYNONYMS = {
  water: 'woda', вода: 'woda', wasser: 'woda', woda: 'woda',
  juice: 'sok', сік: 'sok', saft: 'sok', orange: 'pomaranczowy', апельсиновий: 'pomaranczowy', orangensaft: 'sok',
  coffee: 'kawa', кава: 'kawa', kaffee: 'kawa', ground: 'mielona',
  chips: 'chipsy', чіпси: 'chipsy', crisps: 'chipsy',
  bar: 'baton', батончик: 'baton', riegel: 'baton', nut: 'orzechowy', nuts: 'orzechowy',
  dishwashing: 'plyn', detergent: 'plyn', 'засіб': 'plyn', spulmittel: 'plyn',
};

Object.keys(SYNONYMS).forEach((k) => { const n = norm(k); if (n !== k) { SYNONYMS[n] = SYNONYMS[k]; } });

const startsWithAny = (text, list) => list.some((w) => text.startsWith(w));

function parseAdd(raw) {
  const text = norm(raw);
  if (!startsWithAny(text, ADD_WORDS)) return null;
  const tokens = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(1);
  let qty = 1;
  const words = [];
  for (const tk of tokens) {
    const m = tk.match(/^(\d+)x?$/);
    if (m) qty = Math.min(Math.max(parseInt(m[1], 10), 1), 99);
    else if (!FILLER.has(tk)) words.push(SYNONYMS[tk] || tk);
  }
  return words.length ? { qty, words } : { qty, words: [] };
}

export default function AssistantWidget({ call, session, cart, setCart, notify, goTo, view }) {
  const { t, errText } = useI18n();
  const role = session.user.role;
  const isCustomer = role === 'CUSTOMER';
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([{ role: 'assistant', greeting: true }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const endRef = useRef(null);

  const lines = Object.values(cart);
  const cartCount = lines.reduce((s, l) => s + l.quantity, 0);
  const total = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy, open]);

  useEffect(() => {
    if (cartCount === 0) setConfirming(false);
  }, [cartCount]);

  const say = (text, actions = []) => setMessages((m) => [...m, { role: 'assistant', content: text, actions }]);

  const cartText = () =>
    t('aw.cartList', {
      lines: lines.map((l) => `• ${l.quantity} × ${l.product.name} — ${fmtPrice(l.product.price * l.quantity)}`).join('\n'),
      total: fmtPrice(total),
    });

  // ---- akcje (przyciski w wiadomościach) ----
  function addToCart(product, qty) {
    if (product.available === 0) return say(t('aw.outOfStock', { name: product.name }));
    const current = cart[product.id]?.quantity || 0;
    const next = Math.min(current + qty, product.available);
    setCart({ ...cart, [product.id]: { product, quantity: next } });
    const newCount = cartCount - current + next;
    const newTotal = total - product.price * current + product.price * next;
    const head = next < current + qty ? t('aw.limit', { n: product.available, name: product.name }) + ' ' : '';
    say(`${head}${t('aw.added', { qty: next - current, name: product.name, n: newCount, total: fmtPrice(newTotal) })}`, [
      { type: 'cart', label: t('aw.btn.cart') },
      { type: 'order', label: t('aw.btn.order') },
    ]);
    return undefined;
  }

  function showCart() {
    if (lines.length === 0) return say(t('aw.cartEmpty'), [{ type: 'goto', view: 'products', label: t('aw.btn.products') }]);
    return say(cartText(), [
      { type: 'order', label: t('aw.btn.order') },
      { type: 'clear', label: t('aw.btn.clear') },
    ]);
  }

  function askConfirm() {
    if (lines.length === 0) return say(t('aw.cartEmpty'));
    setConfirming(true);
    return say(`${cartText()}\n\n${t('aw.confirmOrder', { total: fmtPrice(total) })}`, [
      { type: 'confirm', label: t('aw.btn.confirm') },
      { type: 'cancel', label: t('aw.btn.cancel') },
    ]);
  }

  async function placeOrder() {
    setBusy(true);
    try {
      const items = lines.map((l) => ({ productId: l.product.id, quantity: l.quantity }));
      await call('/orders', { method: 'POST', body: { items } });
      setCart({});
      setConfirming(false);
      say(t('aw.ordered'), [{ type: 'goto', view: 'orders', label: t('aw.btn.orders') }]);
      notify(t('products.orderPlaced'));
    } catch (err) {
      setConfirming(false);
      say(`${t('aw.orderFailed')} ${errText(err)}`, [{ type: 'cart', label: t('aw.btn.cart') }]);
    } finally {
      setBusy(false);
    }
  }

  function runAction(a) {
    if (a.type === 'cart') showCart();
    else if (a.type === 'order') askConfirm();
    else if (a.type === 'confirm') placeOrder();
    else if (a.type === 'cancel') { setConfirming(false); say(t('aw.cancelled')); }
    else if (a.type === 'clear') { setCart({}); setConfirming(false); say(t('aw.cleared')); }
    else if (a.type === 'add') addToCart(a.product, a.qty);
    else if (a.type === 'goto') { goTo(a.view); setOpen(false); }
    else if (a.type === 'guide') showGuide();
  }

  function showGuide() {
    if (isCustomer) {
      say(t('aw.guideCustomer'), [
        { type: 'goto', view: 'products', label: t('aw.btn.products') },
        { type: 'cart', label: t('aw.btn.cart') },
      ]);
    } else {
      say(t('aw.guideStaff'), [
        { type: 'goto', view: 'stock', label: t('nav.stock') },
        { type: 'goto', view: 'recommendations', label: t('nav.recommendations') },
      ]);
    }
  }

  // ---- szukanie produktu po nazwie (z odmianą: ucinamy końcówki) ----
  async function findProducts(words) {
    const tries = [words.join(' ')];
    [...words].sort((a, b) => b.length - a.length).forEach((w) => {
      tries.push(w);
      if (w.length > 4) tries.push(w.slice(0, -1));
      if (w.length > 5) tries.push(w.slice(0, -2));
    });
    for (const q of [...new Set(tries)].slice(0, 6)) {
      // eslint-disable-next-line no-await-in-loop
      const rows = await call(`/products?q=${encodeURIComponent(q)}&pageSize=5`);
      if (rows.length) return rows;
    }
    return [];
  }

  async function handleAdd(parsed, raw) {
    if (!isCustomer) return say(t('aw.customerOnly'), [{ type: 'goto', view: 'recommendations', label: t('nav.recommendations') }]);
    if (parsed.words.length === 0) return say(t('aw.addHow'));
    const rows = await findProducts(parsed.words);
    if (rows.length === 0) return say(t('aw.notFound', { q: raw }));
    if (rows.length === 1) return addToCart(rows[0], parsed.qty);
    return say(t('aw.choose'), rows.map((p) => ({ type: 'add', product: p, qty: parsed.qty, label: `${p.name} · ${fmtPrice(p.price)}` })));
  }

  async function send(text) {
    const message = (text ?? input).trim();
    if (!message || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: message }]);
    setBusy(true);
    try {
      const n = norm(message);
      const parsed = parseAdd(message);
      if (parsed) {
        await handleAdd(parsed, message);
      } else if (startsWithAny(n, ORDER_WORDS) && n.split(/\s+/).length <= 2) {
        if (isCustomer) askConfirm();
        else say(t('aw.customerOnly'));
      } else if (CART_WORDS.some((w) => n.includes(w)) && n.split(/\s+/).length <= 4) {
        showCart();
      } else {
        const data = await call('/assistant/chat', { method: 'POST', body: { message, sessionId: sessionId ?? undefined } });
        setSessionId(data.sessionId);
        setMessages((m) => [...m, { role: 'assistant', content: data.answer, mode: data.mode }]);
      }
    } catch (err) {
      say(errText(err));
    } finally {
      setBusy(false);
    }
  }

  // ---- podpowiedź zależna od miejsca w systemie ----
  let tip;
  if (isCustomer) {
    if (confirming) tip = t('aw.tip.confirm');
    else if (cartCount > 0) tip = t('aw.tip.cart', { n: cartCount });
    else if (view === 'recommendations') tip = t('aw.tip.recs');
    else tip = t('aw.tip.empty');
  } else {
    tip = t(`aw.tip.staff.${['stock', 'orders', 'recommendations', 'reports', 'admin'].includes(view) ? view : 'products'}`);
  }
  const step = confirming ? 3 : cartCount > 0 ? 2 : 1;

  const chips = isCustomer
    ? [
        { label: t('aw.chip.add'), run: () => setInput(t('aw.chip.addExample')) },
        { label: t('aw.btn.cart'), run: () => send(t('aw.btn.cart')) },
        { label: t('aw.btn.order'), run: () => send(t('aw.btn.order')) },
        { label: t('aw.chip.how'), run: () => { setMessages((m) => [...m, { role: 'user', content: t('aw.chip.how') }]); showGuide(); } },
      ]
    : [
        { label: t('assistant.s.staff2'), run: () => send(t('assistant.s.staff2')) },
        { label: t('assistant.s.staff3'), run: () => send(t('assistant.s.staff3')) },
        { label: t('aw.chip.how'), run: () => { setMessages((m) => [...m, { role: 'user', content: t('aw.chip.how') }]); showGuide(); } },
      ];

  return (
    <>
      {open && (
        <section
          aria-label={t('aw.title')}
          className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-surface md:inset-auto md:bottom-24 md:right-4 md:h-[min(36rem,calc(100vh-8rem))] md:w-[24rem] md:rounded-[20px] md:border md:border-ai md:shadow-[0_24px_60px_rgba(0,0,0,.55)]"
        >
          <header className="flex items-center gap-3 bg-ai px-4 py-3.5 text-paper">
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-paper/15"><Icon name="spark" /></span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-semibold">{t('aw.title')}</p>
              <p className="truncate text-[11.5px] opacity-80">{t('aw.subtitle')}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('aw.close')} className="rounded p-1 hover:bg-paper/15">
              <Icon name="close" className="h-5 w-5" />
            </button>
          </header>

          <div className="border-b border-steel px-4 py-3">
            {isCustomer && (
              <ol className="mb-2 flex gap-1.5 text-xs font-medium">
                {[1, 2, 3].map((n) => (
                  <li
                    key={n}
                    aria-current={step === n ? 'step' : undefined}
                    className={`flex-1 rounded-full px-2 py-1 text-center text-[11px] font-semibold ${
                      step === n ? 'bg-ai-tint text-ai' : step > n ? 'bg-good-tint text-good' : 'bg-surface2 text-muted'
                    }`}
                  >
                    {n} {t(`aw.step${n}`)}{step > n ? ' ✓' : ''}
                  </li>
                ))}
              </ol>
            )}
            <p className="text-xs leading-relaxed text-muted">{tip}</p>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div className="max-w-[88%]">
                  <div
                    className={`whitespace-pre-line px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user' ? 'rounded-[14px_14px_4px_14px] bg-ai font-medium text-paper' : 'rounded-[14px_14px_14px_4px] bg-surface2'
                    }`}
                  >
                    {m.greeting ? t(isCustomer ? 'aw.greetingCustomer' : 'aw.greetingStaff') : m.content}
                    {m.mode === 'kb' && <p className="mt-2 text-xs text-muted">{t('assistant.kbNote')}</p>}
                  </div>
                  {m.actions?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.actions.map((a, j) => (
                        <button
                          key={j}
                          type="button"
                          disabled={busy}
                          onClick={() => runAction(a)}
                          className="rounded-full border border-steel px-3.5 py-1.5 text-xs font-semibold text-muted hover:border-ai hover:text-ink disabled:opacity-50"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && <p className="text-sm text-muted">{t('assistant.thinking')}</p>}
            <div ref={endRef} />
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-steel px-3 pt-2">
            {chips.map((c) => (
              <button
                key={c.label}
                type="button"
                disabled={busy}
                onClick={c.run}
                className="rounded-full border border-steel px-3 py-1.5 text-xs font-semibold text-muted hover:border-ai hover:text-ink disabled:opacity-50"
              >
                {c.label}
              </button>
            ))}
          </div>

          <form
            className="flex gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              className="h-10 min-w-0 flex-1 rounded-md border border-steel bg-surface2 px-3.5 text-sm text-ink placeholder:text-muted focus:border-ai"
              value={input}
              maxLength={500}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('aw.placeholder')}
              aria-label={t('assistant.inputLabel')}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={t('assistant.send')}
              className="flex w-11 items-center justify-center rounded-md bg-ai text-paper hover:opacity-90 disabled:bg-steel disabled:text-muted"
            >
              <Icon name="send" className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={`fixed bottom-20 right-3 z-30 flex items-center gap-2 rounded-full bg-ai px-3.5 py-3 text-sm font-semibold text-paper shadow-lg hover:opacity-90 md:bottom-4 md:right-4 md:px-4 ${open ? 'max-md:hidden' : ''}`}
      >
        <Icon name={open ? 'close' : 'spark'} className="h-5 w-5" />
        <span className="max-md:hidden">{open ? t('aw.close') : t('aw.open')}</span>
        {!open && isCustomer && cartCount > 0 && (
          <span className="rounded-full bg-paper/25 px-2 text-xs">{cartCount}</span>
        )}
      </button>
    </>
  );
}

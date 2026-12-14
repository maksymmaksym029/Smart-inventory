import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import {
  Button, Chip, ErrorNote, Field, Icon, Kpi, ListRow, Meter, Panel, Pills, TwoLine,
  chipCls, deltaPct, fmtNum, fmtPrice, inputCls, tableCls, tableWrap, useOverview,
} from '../ui.jsx';

// Status produktu jak w makiecie: brak / niski stan / tylko sklep / dostępny.
function statusOf(p) {
  if (p.available === 0) return ['bd', 'pp.st.out'];
  if (p.available <= 10) return ['bd', 'pp.st.low'];
  if (!p.isOnline) return ['ai', 'pp.st.store'];
  return ['gd', 'pp.st.ok'];
}

const EMPTY_FORM = { sku: '', name: '', description: '', price: '', categoryId: '', isOnline: true };

export default function ProductsPage({ call, session, cart, setCart, notify, goTo }) {
  const { t, errText } = useI18n();
  const role = session.user.role;
  const isCustomer = role === 'CUSTOMER';
  const isManager = role === 'MANAGER';

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [pick, setPick] = useState({}); // klient: wybrana ilość przed dodaniem do koszyka
  const [recs, setRecs] = useState(null);
  const [moves, setMoves] = useState([]);
  const overview = useOverview(call, 14, !isCustomer);

  useEffect(() => {
    if (isCustomer) return;
    call('/recommendations').then(setRecs).catch(() => {});
    call('/stock/movements').then((m) => setMoves(m.slice(0, 4))).catch(() => {});
  }, [call, isCustomer, reloadKey]);

  useEffect(() => {
    call('/categories').then(setCategories).catch(() => {});
  }, [call]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (categoryId) params.set('categoryId', categoryId);
        setProducts(await call(`/products?${params}`));
      } catch (err) {
        setError(errText(err));
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [call, q, categoryId, reloadKey, errText]);

  const lines = Object.values(cart);
  const total = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
  const cartCount = lines.reduce((sum, l) => sum + l.quantity, 0);

  function setQuantity(product, quantity) {
    const next = { ...cart };
    if (quantity <= 0) delete next[product.id];
    else next[product.id] = { product, quantity: Math.min(quantity, product.available) };
    setCart(next);
  }

  function add(product, n = 1) {
    const current = cart[product.id]?.quantity || 0;
    if (current + n > product.available) {
      notify(t('products.stockLimit', { n: product.available, name: product.name }), 'error');
      return;
    }
    setQuantity(product, current + n);
    setPick({ ...pick, [product.id]: 1 });
  }

  async function placeOrder() {
    setPlacing(true);
    try {
      const items = lines.map((l) => ({ productId: l.product.id, quantity: l.quantity }));
      await call('/orders', { method: 'POST', body: { items } });
      setCart({});
      notify(t('products.orderPlaced'));
      goTo('orders');
    } catch (err) {
      notify(errText(err), 'error');
      setReloadKey((k) => k + 1); // odśwież stany, bo mogły się zmienić
    } finally {
      setPlacing(false);
    }
  }

  function startEdit(p) {
    setEditingId(p.id);
    setForm({
      sku: p.sku,
      name: p.name,
      description: p.description || '',
      price: String(p.price),
      categoryId: p.categoryId || '',
      isOnline: p.isOnline,
    });
    setFormError('');
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
  }

  async function saveProduct(e) {
    e.preventDefault();
    setFormError('');
    try {
      await call(editingId ? `/products/${editingId}` : '/products', {
        method: editingId ? 'PUT' : 'POST',
        body: { ...form, price: Number(form.price), categoryId: form.categoryId || undefined },
      });
      notify(editingId ? t('products.saved') : t('products.created'));
      closeForm();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setFormError(errText(err));
    }
  }

  async function deactivate(p) {
    if (!window.confirm(t('products.confirmDelete', { name: p.name }))) return;
    try {
      await call(`/products/${p.id}`, { method: 'DELETE' });
      notify(t('products.deleted'));
      setReloadKey((k) => k + 1);
    } catch (err) {
      notify(errText(err), 'error');
    }
  }

  const categoryPills = (
    <Pills
      label={t('products.category')}
      value={categoryId}
      onChange={setCategoryId}
      options={[{ value: '', label: t('common.all') }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
    />
  );

  const searchBox = (
    <label className="flex h-10 min-w-48 flex-1 items-center gap-2.5 rounded-md border border-steel bg-surface px-3.5 text-muted sm:max-w-xs">
      <Icon name="search" className="h-4 w-4" />
      <span className="sr-only">{t('products.search')}</span>
      <input
        className="w-full bg-transparent text-[12.5px] text-ink outline-none placeholder:text-muted"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('products.searchPlaceholder')}
      />
    </label>
  );

  const productForm = isManager && showForm && (
    <form onSubmit={saveProduct} className="grid gap-3 rounded-lg border border-steel bg-surface p-5 sm:grid-cols-2">
      <p className="text-[15px] font-bold sm:col-span-2">{editingId ? t('products.formEdit') : t('products.formNew')}</p>
      <div className="sm:col-span-2"><ErrorNote message={formError} /></div>
      <Field label="SKU">
        <input className={inputCls} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required />
      </Field>
      <Field label={t('products.name')}>
        <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </Field>
      <Field label={t('products.price')}>
        <input className={inputCls} type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required />
      </Field>
      <Field label={t('products.category')}>
        <select className={inputCls} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
          <option value="">{t('products.noCategory')}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label={t('products.description')}>
          <input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" checked={form.isOnline} onChange={(e) => setForm({ ...form, isOnline: e.target.checked })} />
        {t('products.online')}
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit">{t('products.save')}</Button>
        <Button variant="secondary" onClick={closeForm}>{t('products.closeForm')}</Button>
      </div>
    </form>
  );

  const status = (
    <>
      <ErrorNote message={error} />
      {loading && products.length === 0 && <p className="py-8 text-sm text-muted">{t('products.loading')}</p>}
      {!loading && !error && products.length === 0 && <p className="py-8 text-sm text-muted">{t('products.none')}</p>}
    </>
  );

  // ───────────── Widok klienta: sklep ─────────────
  if (isCustomer) {
    return (
      <div className="flex flex-wrap items-start gap-4">
        <section aria-label={t('products.listAria')} className="flex min-w-0 flex-[1_1_560px] flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {categoryPills}
            <div className="flex-1" />
            {searchBox}
          </div>
          {status}
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((p) => {
              const inCart = cart[p.id]?.quantity || 0;
              const out = p.available === 0;
              const n = Math.min(pick[p.id] || 1, Math.max(1, p.available - inCart));
              const chip = out
                ? <Chip tone="bd">{t('pp.st.out')}</Chip>
                : p.available <= 10
                  ? <Chip tone="wn">{t('pp.lastN', { n: p.available })}</Chip>
                  : <Chip tone="gd">{t('pp.st.ok')}</Chip>;
              return (
                <li key={p.id} className={`flex flex-col gap-2.5 rounded-lg border border-steel bg-surface p-5 ${out ? 'opacity-60' : ''}`}>
                  <div className="flex h-[72px] items-center justify-center rounded-md bg-surface2 text-pine" aria-hidden="true">
                    <Icon name="box" className="h-7 w-7" />
                  </div>
                  <p className="text-[11px] text-muted">{p.category || t('products.noCategory')}</p>
                  <b className="text-[14.5px] leading-snug">{p.name}</b>
                  {p.description && <p className="line-clamp-2 text-xs text-muted">{p.description}</p>}
                  <div className="mt-auto flex items-center gap-2">
                    <span className="flex-1 text-xl font-extrabold tabular-nums">{fmtPrice(p.price)}</span>
                    {chip}
                  </div>
                  {inCart > 0 && <p className="text-xs font-semibold text-pine">{t('products.inCart', { n: inCart })}</p>}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-[10px] border border-steel">
                      <button type="button" className="h-9 w-7 font-bold disabled:text-muted" disabled={out || n <= 1}
                        aria-label={t('products.decrease', { name: p.name })} onClick={() => setPick({ ...pick, [p.id]: n - 1 })}>−</button>
                      <b className="w-5 text-center tabular-nums">{out ? 0 : n}</b>
                      <button type="button" className="h-9 w-7 font-bold disabled:text-muted" disabled={out || inCart + n >= p.available}
                        aria-label={t('products.increase', { name: p.name })} onClick={() => setPick({ ...pick, [p.id]: n + 1 })}>+</button>
                    </div>
                    <Button className="min-w-0 flex-1 whitespace-nowrap !px-3 !py-[9px]" disabled={out || inCart >= p.available} onClick={() => add(p, n)} aria-label={`${t('products.addToCart')}: ${p.name}`}>
                      <Icon name="cart" className="h-4 w-4" />{t('pp.add')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <Panel
          as="aside"
          title={t('pp.cartTitle')}
          subtitle={t('pp.cartLines', { n: lines.length })}
          aside={<Chip tone="ac">{cartCount} {t('common.pcs')}</Chip>}
          className="w-full lg:sticky lg:top-24 lg:w-[360px] lg:flex-none"
        >
          {lines.length === 0 ? (
            <p className="text-sm text-muted">{t('products.cartEmpty')}</p>
          ) : (
            <>
              {lines.map(({ product, quantity }) => (
                <div key={product.id} className="flex items-center gap-2 text-[13px]">
                  <span className="min-w-0 flex-1 font-medium">{product.name} × {quantity}</span>
                  <button type="button" className="rounded-md border border-steel px-2 py-0.5" aria-label={t('products.decrease', { name: product.name })} onClick={() => setQuantity(product, quantity - 1)}>−</button>
                  <button type="button" className="rounded-md border border-steel px-2 py-0.5 disabled:text-muted" aria-label={t('products.increase', { name: product.name })} disabled={quantity >= product.available} onClick={() => setQuantity(product, quantity + 1)}>+</button>
                  <b className="w-20 text-right tabular-nums">{fmtPrice(product.price * quantity)}</b>
                </div>
              ))}
              <hr className="border-steel" />
              <div className="flex items-center">
                <span className="flex-1 text-muted">{t('products.total')}</span>
                <b className="text-xl font-extrabold tabular-nums">{fmtPrice(total)}</b>
              </div>
              <Button className="w-full" disabled={placing} onClick={placeOrder}>
                {placing ? t('products.placing') : t('products.placeOrder')}
              </Button>
            </>
          )}
        </Panel>
      </div>
    );
  }

  // ───────────── Widok pracownika / menedżera ─────────────
  const low = products.filter((p) => p.available <= 10).sort((a, b) => a.available - b.available);
  const online = products.filter((p) => p.isOnline).length;
  const maxQty = Math.max(1, ...products.map((p) => p.available));
  const units = overview?.daily.map((d) => d.units) || [];
  const last7 = units.slice(-7).reduce((a, b) => a + b, 0);
  const prev7 = units.slice(0, 7).reduce((a, b) => a + b, 0);
  const salesDelta = deltaPct(last7, prev7);
  const restock = recs?.sections?.restock || [];
  const discount = (recs?.sections?.pricing || []).find((r) => r.kind === 'discount');
  const daysLeftOf = Object.fromEntries(restock.map((r) => [r.id, r.daysLeft]));
  const alerts = [
    ...low.map((p) => ({
      id: p.id,
      tone: p.available === 0 ? 'bd' : 'wn',
      icon: 'alert',
      title: p.name,
      sub: p.available === 0
        ? t('pp.alertOut')
        : t('pp.alertLow', { n: p.available }) + (daysLeftOf[p.id] != null ? t('pp.alertDays', { d: daysLeftOf[p.id] }) : ''),
    })),
    ...products.filter((p) => !p.isOnline && p.available > 10).map((p) => ({ id: p.id, tone: 'ai', icon: 'tag', title: p.name, sub: t('pp.alertStore') })),
  ];
  let tip = t('pp.aiNone');
  if (restock[0]) {
    const r = restock[0];
    tip = r.daysLeft != null
      ? t('pp.aiRestock', { name: r.name, d: r.daysLeft, q: r.suggestedQty })
      : t('pp.aiRestockNoRate', { name: r.name, n: r.available, q: r.suggestedQty });
  } else if (discount) {
    tip = t('pp.aiDiscount', { name: discount.name, n: discount.available });
  }
  const moveTone = { RECEIPT: 'gd', MOVE: 'ac', SALE: 'wn', RETURN: 'ai' };
  const moveSub = (m) => {
    const where = m.type === 'MOVE' ? `${m.fromShelf} → ${m.toShelf}` : m.toShelf || m.fromShelf || '';
    const sign = m.type === 'SALE' ? '−' : m.type === 'MOVE' ? '' : '+';
    return [m.productName, `${sign}${m.quantity} ${t('common.pcs')}`, where].filter(Boolean).join(' · ');
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">{t('nav.products')}</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t('pp.kpiActive')} value={products.length} delta={t('pp.kpiActiveHint', { n: categories.length })} tone="ac" />
        <Kpi
          label={t('pp.kpiLow')}
          value={low.length}
          valueTone={low.length ? 'wn' : undefined}
          delta={low[0] ? `${low[0].name} · ${low[0].available} ${t('common.pcs')}` : t('products.lowHint')}
          tone={low.length ? 'wn' : 'mu'}
        />
        <Kpi
          label={t('pp.kpiValue')}
          value={fmtPrice(overview?.stockValue ?? products.reduce((sum, p) => sum + p.price * p.available, 0))}
          delta={t('pp.kpiValueHint', { n: fmtNum(products.reduce((s2, p) => s2 + p.available, 0)) })}
          tone="gd"
        />
        <Kpi
          label={t('pp.kpiOnline')}
          value={`${online} / ${products.length}`}
          delta={t('pp.kpiOnlineHint', { pct: products.length ? Math.round((100 * online) / products.length) : 0 })}
          tone="ai"
        />
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <section aria-label={t('products.listAria')} className="flex min-w-0 flex-[1_1_560px] flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {categoryPills}
            <div className="flex-1" />
            {searchBox}
            {isManager && (
              <Button onClick={() => (showForm ? closeForm() : setShowForm(true))}>
                <Icon name={showForm ? 'close' : 'plus'} className="h-4 w-4" />
                {showForm ? t('products.closeForm') : t('products.add')}
              </Button>
            )}
          </div>
          {productForm}
          {status}
          {products.length > 0 && (
            <div className={tableWrap}>
              <table className={tableCls}>
                <thead>
                  <tr>
                    <th scope="col" className="w-[34%]">{t('pp.colProduct')}</th>
                    <th scope="col">{t('pp.colPrice')}</th>
                    <th scope="col" className="w-[22%]">{t('pp.colStock')}</th>
                    <th scope="col">{t('pp.colShelf')}</th>
                    <th scope="col">{t('pp.colStatus')}</th>
                    {isManager && <th scope="col"><span className="sr-only">{t('pp.colActions')}</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const [tone, key] = statusOf(p);
                    const barTone = p.available <= 10 ? 'bd' : p.available / maxQty < 0.3 ? 'wn' : 'gd';
                    return (
                      <tr key={p.id}>
                        <td><TwoLine title={p.name} sub={[p.sku, p.category].filter(Boolean).join(' · ')} /></td>
                        <td className="tabular-nums">{fmtPrice(p.price)}</td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <Meter pct={(100 * p.available) / maxQty} tone={barTone} />
                            <b className="w-10 text-right tabular-nums">{p.available}</b>
                          </div>
                        </td>
                        <td className="text-muted">{p.shelves?.length ? p.shelves.join(' · ') : '—'}</td>
                        <td><span className={`${chipCls} ${{ gd: 'bg-good-tint text-good', bd: 'bg-brick-tint text-brick', ai: 'bg-ai-tint text-ai' }[tone]}`}>{t(key)}</span></td>
                        {isManager && (
                          <td className="whitespace-nowrap text-right">
                            <button type="button" className="rounded-md p-1.5 text-muted hover:bg-surface2 hover:text-ink" title={t('common.edit')} aria-label={`${t('common.edit')}: ${p.name}`} onClick={() => startEdit(p)}>
                              <Icon name="edit" className="h-4 w-4" />
                            </button>
                            <button type="button" className="rounded-md p-1.5 text-muted hover:bg-brick-tint hover:text-brick" title={t('common.delete')} aria-label={`${t('common.delete')}: ${p.name}`} onClick={() => deactivate(p)}>
                              <Icon name="trash" className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {overview && (
            <Panel
              title={t('pp.sales14')}
              subtitle={t('pp.sales14Sub')}
              aside={salesDelta.text && <Chip tone={salesDelta.tone}>{salesDelta.text}</Chip>}
            >
              <div className="flex h-[150px] items-end gap-2" role="img" aria-label={t('pp.sales14Aria', { n: units.reduce((a, b) => a + b, 0) })}>
                {overview.daily.map((d, i) => (
                  <i
                    key={d.day}
                    title={`${d.day}: ${d.units} ${t('common.pcs')}`}
                    className={`block flex-1 rounded-[5px] bg-pine ${i === overview.daily.length - 1 ? '' : 'opacity-50'}`}
                    style={{ height: `${Math.max(3, (100 * d.units) / Math.max(1, ...units))}%` }}
                  />
                ))}
              </div>
            </Panel>
          )}
        </section>

        <div className="flex w-full flex-col gap-4 lg:w-[340px] lg:flex-none">
          <Panel title={t('pp.alerts')} subtitle={t('pp.alertsSub')} aside={alerts.length > 0 && <Chip tone="wn">{alerts.length}</Chip>}>
            {alerts.length === 0 && <p className="text-sm text-muted">{t('pp.noAlerts')}</p>}
            {alerts.slice(0, 5).map((a) => <ListRow key={a.id} icon={a.icon} tone={a.tone} title={a.title} sub={a.sub} />)}
          </Panel>

          <Panel ai>
            <div className="flex items-center gap-2 text-ai">
              <Icon name="spark" className="h-4 w-4" />
              <b className="text-[12.5px]">{t('pp.aiTip')}</b>
            </div>
            <p className="text-[13px] leading-relaxed">{tip}</p>
            <Button variant="ai" onClick={() => goTo('ai')}>
              <Icon name="wand" className="h-4 w-4" />
              {t('pp.aiOpen')}
            </Button>
          </Panel>

          <Panel title={t('pp.moves')} subtitle={t('pp.movesSub')}>
            {moves.length === 0 && <p className="text-sm text-muted">{t('stock.empty')}</p>}
            {moves.map((m) => (
              <ListRow key={m.id} dot tone={moveTone[m.type]} title={t(`move.${m.type}`)} sub={moveSub(m)} />
            ))}
          </Panel>
        </div>
      </div>
    </div>
  );
}

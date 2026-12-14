import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button, Chip, ErrorNote, Icon, Meter, Panel, TwoLine, fmtNum, fmtPrice, tableCls, tableWrap } from '../ui.jsx';

// Priorytet domówienia według liczby dni, na które starczy zapasu.
const priority = (p) => (p.daysLeft === null ? (p.available <= 5 ? 'bd' : 'wn') : p.daysLeft <= 3 ? 'bd' : p.daysLeft <= 14 ? 'wn' : 'gd');
const PRIORITY_KEY = { bd: 'rp.prioUrgent', wn: 'rp.prioSoon', gd: 'rp.prioPlanned' };

export default function RecommendationsPage({ call, session, cart, setCart, notify, goTo }) {
  const { t, errText } = useI18n();
  const isCustomer = session.user.role === 'CUSTOMER';
  const isManager = session.user.role === 'MANAGER';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [explain, setExplain] = useState(null); // { text, mode }
  const [explaining, setExplaining] = useState(false);

  const load = useCallback(async () => {
    try {
      setError('');
      setData(await call('/recommendations'));
    } catch (err) {
      setError(errText(err));
    }
  }, [call, errText]);

  useEffect(() => { load(); }, [load]);

  async function askExplain() {
    setExplaining(true);
    try {
      setExplain(await call('/recommendations/explain', { method: 'POST', body: {} }));
    } catch (err) {
      notify(errText(err), 'error');
    } finally {
      setExplaining(false);
    }
  }

  function add(p) {
    const current = cart[p.id]?.quantity || 0;
    if (current + 1 > p.available) {
      notify(t('products.stockLimit', { n: p.available, name: p.name }), 'error');
      return;
    }
    setCart({ ...cart, [p.id]: { product: p, quantity: current + 1 } });
    notify(t('recs.added', { name: p.name }));
  }

  // Przekazuje gotowe polecenie do Centrum AI (tam użytkownik je zatwierdza)
  function applyInAi(p) {
    try {
      sessionStorage.setItem('aiPrefill', `ustaw cenę ${p.name} na ${p.suggested.toFixed(2)}`);
    } catch { /* bez pamięci sesji użytkownik wpisze polecenie ręcznie */ }
    goTo('ai');
  }

  const s = data?.sections;
  const empty = s && Object.values(s).every((a) => a.length === 0);

  // Krótkie podsumowanie z reguł (bez modelu); „Wyjaśnij” zastępuje je odpowiedzią AI.
  function summary() {
    if (!s) return '';
    const parts = [];
    if (isCustomer) {
      const first = s.again[0] || s.together[0] || s.popular[0];
      return first ? t('rp.sumCustomer', { name: first.name }) : t('recs.empty');
    }
    const r = s.restock[0];
    if (r) parts.push(r.daysLeft != null ? t('rp.sumRestock', { name: r.name, d: r.daysLeft }) : t('rp.sumRestockLow', { name: r.name, n: r.available }));
    const up = (s.trends || []).filter((x) => x.deltaPct > 0).slice(0, 2);
    if (up.length) parts.push(t('rp.sumTrend', { list: up.map((x) => `${x.name} (+${x.deltaPct}%)`).join(', ') }));
    if (s.slow[0]) parts.push(t('rp.sumSlow', { name: s.slow[0].name }));
    return parts.join(' ') || t('rp.sumNone');
  }

  const banner = (
    <section className="flex flex-wrap items-center gap-4 rounded-lg border border-ai bg-ai-tint p-5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-ai text-paper"><Icon name="spark" /></span>
      <div className="min-w-0 flex-[1_1_320px]">
        <b className="text-sm text-ai">{explain ? t('recs.explainTitle') : t('rp.summary')}</b>
        <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed">{explain ? explain.text : data ? summary() : t('recs.loading')}</p>
        {explain && <p className="mt-1.5 text-xs text-muted">{explain.mode === 'llm' ? t('recs.llmNote') : t('recs.rulesNote')}</p>}
      </div>
      <Button variant="ai" onClick={askExplain} disabled={explaining || !data}>
        <Icon name="wand" className="h-4 w-4" />{explaining ? t('recs.explaining') : t('rp.explain')}
      </Button>
    </section>
  );

  // ───────────── Klient ─────────────
  if (isCustomer) {
    const Cards = ({ title, items, reason }) => items.length > 0 && (
      <Panel title={title}>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 rounded-lg border border-steel bg-surface2 p-4">
              <b className="text-[14.5px]">{p.name}</b>
              <p className="text-xs text-muted">{reason(p)}</p>
              <div className="mt-auto flex items-center gap-2 pt-1">
                <span className="flex-1 text-xl font-extrabold tabular-nums">{fmtPrice(p.price)}</span>
                <Button variant={cart[p.id]?.quantity ? 'secondary' : 'primary'} className="!px-3 !py-2" onClick={() => add(p)}>
                  {cart[p.id]?.quantity ? t('products.inCart', { n: cart[p.id].quantity }) : t('products.addToCart')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    );
    return (
      <div className="flex flex-col gap-5">
        {banner}
        <ErrorNote message={error} />
        {empty && <p className="text-sm text-muted">{t('recs.empty')}</p>}
        {s && (
          <>
            <Cards title={t('recs.section.again')} items={s.again} reason={(p) => t('recs.reason.again', { n: p.times })} />
            <Cards title={t('recs.section.together')} items={s.together} reason={(p) => t('recs.reason.together', { n: p.together })} />
            <Cards title={t('recs.section.categories')} items={s.categories || []} reason={(p) => t('recs.reason.categories', { c: p.category })} />
            <Cards title={t('recs.section.popular')} items={s.popular} reason={(p) => t('recs.reason.popular', { n: p.sold })} />
            {!empty && <div><Button variant="secondary" onClick={() => goTo('products')}>{t('nav.products')}</Button></div>}
          </>
        )}
      </div>
    );
  }

  // ───────────── Pracownik / menedżer ─────────────
  const trends = s?.trends || [];
  const maxTrend = Math.max(1, ...trends.map((x) => Math.abs(x.deltaPct ?? 0)));
  const trendTone = (x) => (x.deltaPct === null ? 'ac' : x.deltaPct < 0 ? 'bd' : x.deltaPct < 5 ? 'ac' : 'gd');

  return (
    <div className="flex flex-col gap-5">
      {banner}
      <ErrorNote message={error} />
      {empty && <p className="text-sm text-muted">{t('recs.empty')}</p>}

      {s && (
        <>
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-3">
              <div className="flex items-center gap-3">
                <h2 className="flex-1 text-[15px] font-bold">{t('rp.restock')}</h2>
                <Chip tone="wn">{t('rp.rule')}</Chip>
              </div>
              {s.restock.length === 0 ? (
                <Panel><p className="text-sm text-muted">{t('rp.restockNone')}</p></Panel>
              ) : (
                <div className={tableWrap}>
                  <table className={tableCls}>
                    <thead>
                      <tr>
                        <th scope="col" className="w-[31%]">{t('recs.colProduct')}</th>
                        <th scope="col">{t('rp.perDay')}</th>
                        <th scope="col">{t('recs.colStock')}</th>
                        <th scope="col">{t('recs.colDaysLeft')}</th>
                        <th scope="col">{t('rp.order')}</th>
                        <th scope="col">{t('rp.priority')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s.restock.map((p) => {
                        const tone = priority(p);
                        return (
                          <tr key={p.id}>
                            <td><TwoLine title={p.name} sub={p.sku} /></td>
                            <td className="tabular-nums">{fmtNum(p.perDay, 1)} {t('common.pcs')}</td>
                            <td className="tabular-nums">{p.available} {t('common.pcs')}</td>
                            <td>{p.daysLeft === null ? t('recs.noSales') : t('recs.days', { n: p.daysLeft })}</td>
                            <td className="font-bold tabular-nums">+{p.suggestedQty} {t('common.pcs')}</td>
                            <td><Chip tone={tone}>{t(PRIORITY_KEY[tone])}</Chip></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <Panel title={t('recs.section.trends')} subtitle={t('rp.trendsSub')} className="w-full lg:w-[340px] lg:flex-none">
              {trends.length === 0 && <p className="text-sm text-muted">{t('rp.noData')}</p>}
              {trends.slice(0, 6).map((x) => (
                <div key={x.id} className="flex items-center gap-3 text-[13px]">
                  <span className="min-w-0 flex-1 truncate font-medium">{x.name}</span>
                  <Meter pct={x.deltaPct === null ? 100 : (100 * Math.abs(x.deltaPct)) / maxTrend} tone={trendTone(x)} className="!w-[90px] !flex-none" />
                  <b className={`w-14 shrink-0 text-right tabular-nums ${{ bd: 'text-brick', ac: 'text-pine', gd: 'text-good' }[trendTone(x)]}`}>
                    {x.deltaPct === null ? t('recs.trendNew') : `${x.deltaPct >= 0 ? '+' : '−'}${Math.abs(x.deltaPct)}%`}
                  </b>
                </div>
              ))}
            </Panel>
          </div>

          <div className="flex flex-wrap items-start gap-4">
            <Panel
              title={t('recs.section.pricing')}
              subtitle={t('rp.pricingSub')}
              aside={s.pricing?.length > 0 && <Chip tone="ai">{t('rp.proposals', { n: s.pricing.length })}</Chip>}
              className="min-w-0 flex-[1_1_560px]"
            >
              {!s.pricing?.length && <p className="text-sm text-muted">{t('rp.pricingNone')}</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                {(s.pricing || []).map((p) => {
                  const tone = p.kind === 'discount' ? 'wn' : 'gd';
                  return (
                    <div key={p.id} className="flex flex-col gap-2.5 rounded-lg border border-steel bg-surface2 p-5">
                      <Chip tone={tone} className="self-start">{t(p.kind === 'discount' ? 'rp.lower' : 'rp.raise', { pct: Math.abs(p.pct) })}</Chip>
                      <b className="text-[15px]">{p.name}</b>
                      <p className={`text-xl font-extrabold tabular-nums ${tone === 'wn' ? 'text-signal' : 'text-good'}`}>
                        {fmtPrice(p.price)} → {fmtPrice(p.suggested)}
                      </p>
                      <p className="text-xs leading-relaxed text-muted">
                        {t(p.kind === 'discount' ? 'recs.pricing.discount' : 'recs.pricing.raise', { sold: p.sold30, n: p.available })}
                      </p>
                      {isManager && (
                        <Button variant="ai" className="mt-auto" onClick={() => applyInAi(p)}>
                          <Icon name="wand" className="h-4 w-4" />{t('recs.applyInAi')}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </Panel>

            <div className="flex w-full flex-col gap-4 lg:w-[340px] lg:flex-none">
              <Panel title={t('rp.bundles')} subtitle={t('recs.section.bundles')}>
                {!s.bundles?.length && <p className="text-sm text-muted">{t('rp.noData')}</p>}
                {(s.bundles || []).slice(0, 5).map((b) => (
                  <div key={`${b.aId}-${b.bId}`} className="flex items-center gap-2.5">
                    <Icon name="tag" className="h-4 w-4 text-pine" />
                    <b className="min-w-0 flex-1 text-[13px]">{b.aName} + {b.bName}</b>
                    <Chip tone="ac">{t('rp.ordersN', { n: b.together })}</Chip>
                  </div>
                ))}
              </Panel>
              <Panel title={t('recs.section.slow')} subtitle={t('rp.slowSub')}>
                {s.slow.length === 0 && <p className="text-sm text-muted">{t('rp.noData')}</p>}
                {s.slow.slice(0, 5).map((p) => (
                  <div key={p.id} className="flex items-center gap-2.5">
                    <Icon name="clock" className="h-4 w-4 text-signal" />
                    <b className="min-w-0 flex-1 truncate text-[13px]">{p.name}</b>
                    <span className="text-xs text-muted">{p.available} {t('common.pcs')}</span>
                  </div>
                ))}
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

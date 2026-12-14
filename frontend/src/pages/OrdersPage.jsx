import { Fragment, useCallback, useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import {
  Button, Chip, ErrorNote, Icon, Kpi, ListRow, Panel, Pills, StatusChip, TwoLine,
  deltaPct, fmtDate, fmtNum, fmtPrice, getLocaleSafe, saveBlob, tableCls, tableWrap, useOverview,
} from '../ui.jsx';
import { applyViewPatch, loadView } from '../ordersView.js';

// Kolejne kroki realizacji widoczne dla personelu
const NEXT = { NEW: 'IN_PROGRESS', IN_PROGRESS: 'READY', READY: 'COMPLETED' };
const CANCELLABLE = ['NEW', 'IN_PROGRESS', 'READY'];
const STATUSES = ['NEW', 'IN_PROGRESS', 'READY', 'COMPLETED'];
const STATUS_TONE = { NEW: 'ac', IN_PROGRESS: 'wn', READY: 'ai', COMPLETED: 'gd', CANCELLED: 'bd' };
const fmtTime = (d) => new Date(d).toLocaleTimeString(getLocaleSafe(), { hour: '2-digit', minute: '2-digit' });
const isToday = (d) => new Date(d).toDateString() === new Date().toDateString();

export default function OrdersPage({ call, session, notify, goTo }) {
  const { t, errText } = useI18n();
  const isStaff = session.user.role !== 'CUSTOMER';
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [view, setView] = useState(loadView);
  const [reload, setReload] = useState(0);
  const overview = useOverview(call, 7, isStaff, reload);

  useEffect(() => {
    const sync = () => setView(loadView());
    window.addEventListener('ordersview', sync);
    return () => window.removeEventListener('ordersview', sync);
  }, []);

  const load = useCallback(async () => {
    setError('');
    try {
      setOrders(await call('/orders'));
    } catch (err) {
      setError(errText(err));
    } finally {
      setLoading(false);
    }
  }, [call, errText]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle(id) {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    setOpenId(id);
    setDetail(null);
    try {
      setDetail(await call(`/orders/${id}`));
    } catch (err) {
      notify(errText(err), 'error');
    }
  }

  async function setStatus(id, status) {
    try {
      await call(`/orders/${id}/status`, { method: 'PATCH', body: { status } });
      notify(t('orders.statusChanged'));
      await load();
      setReload((r) => r + 1);
      if (openId === id) setDetail(await call(`/orders/${id}`));
    } catch (err) {
      notify(errText(err), 'error');
    }
  }

  async function downloadPdf(id) {
    try {
      const res = await call(`/orders/${id}/summary.pdf`, { raw: true });
      saveBlob(await res.blob(), `order-${id.slice(0, 8)}.pdf`);
    } catch (err) {
      notify(errText(err), 'error');
    }
  }

  const shown = orders
    .filter((o) => !view.status || o.status === view.status)
    .sort((a, b) => {
      if (view.sort === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
      if (view.sort === 'amount') return b.totalAmount - a.totalAmount;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  const viewChanged = (view.status || view.sort !== 'newest' || view.compact || Object.values(view.columns).some((v) => !v));
  const count = (status) => orders.filter((o) => o.status === status).length;
  const cols = view.columns;
  const pad = view.compact ? '[&_td]:!h-10' : '';

  // KPI z /reports/overview (okres 7 dni)
  let kpis = null;
  if (isStaff && overview) {
    const d = overview.daily;
    const ordDiff = overview.today.orders - overview.yesterday.orders;
    const rev = deltaPct(overview.today.revenue, overview.yesterday.revenue);
    const basket = deltaPct(overview.current.avgBasket, overview.previous.avgBasket);
    const fm = overview.fulfilmentMinutes;
    const fmDiff = fm.current != null && fm.previous != null ? Math.round(fm.current - fm.previous) : null;
    kpis = (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t('op.kpiToday')} value={overview.today.orders} tone="ac" spark={d.map((x) => x.orders)}
          delta={t('op.vsYesterday', { v: `${ordDiff >= 0 ? '+' : '−'}${Math.abs(ordDiff)}` })} />
        <Kpi label={t('op.kpiRevenue')} value={fmtPrice(overview.today.revenue)} tone={rev.tone} spark={d.map((x) => x.revenue)}
          delta={rev.text ? t('op.vsYesterday', { v: rev.text }) : t('op.noCompare')} />
        <Kpi label={t('op.kpiBasket')} value={fmtPrice(overview.current.avgBasket)} tone={basket.text ? (basket.tone === 'gd' ? 'gd' : 'wn') : 'mu'}
          spark={d.map((x) => (x.orders ? x.revenue / x.orders : 0))}
          delta={basket.text ? t('op.vsWeek', { v: basket.text }) : t('op.noCompare')} />
        <Kpi label={t('op.kpiTime')} value={fm.current != null ? t('op.minutes', { n: fmtNum(fm.current) }) : '—'} tone="ai"
          delta={fmDiff != null ? t('op.vsWeek', { v: t('op.minutes', { n: `${fmDiff <= 0 ? '−' : '+'}${fmtNum(Math.abs(fmDiff))}` }) }) : t('op.timeHint')} />
      </div>
    );
  }

  const counters = (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {STATUSES.map((st) => (
        <button
          key={st}
          type="button"
          onClick={() => setView(applyViewPatch({ status: view.status === st ? null : st }))}
          aria-pressed={view.status === st}
          className={`flex items-center gap-3 rounded-lg border bg-surface p-4 text-left ${view.status === st ? 'border-pine' : 'border-steel hover:border-muted/60'}`}
        >
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] text-lg font-extrabold ${{ ac: 'bg-pine-tint text-pine', wn: 'bg-signal-tint text-signal', ai: 'bg-ai-tint text-ai', gd: 'bg-good-tint text-good' }[STATUS_TONE[st]]}`}>
            {count(st)}
          </span>
          <span>
            <b className="block text-sm">{t(`status.${st}`)}</b>
            <span className="text-[11.5px] text-muted">{t('op.ordersWord')}</span>
          </span>
        </button>
      ))}
    </div>
  );

  const detailRow = (o, span) => (
    <tr>
      <td colSpan={span} className="!h-auto bg-paper !px-5 py-4">
        {!detail ? (
          <p className="text-sm text-muted">{t('orders.loadingDetail')}</p>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm [&_td]:!h-9 [&_td]:!border-0 [&_th]:!h-8 [&_th]:!bg-transparent">
                <thead>
                  <tr className="text-left text-muted">
                    <th>{t('orders.colProduct')}</th>
                    <th>{t('orders.colQty')}</th>
                    <th className="!text-right">{t('orders.colPrice')}</th>
                    <th className="!text-right">{t('orders.colValue')}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((i) => (
                    <tr key={i.productId}>
                      <td className="!pl-0">{i.name} <span className="text-xs text-muted">{i.sku}</span></td>
                      <td>{i.quantity}</td>
                      <td className="text-right">{fmtPrice(i.unitPrice)}</td>
                      <td className="text-right">{fmtPrice(i.unitPrice * i.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {isStaff && detail.picks?.length > 0 && (
              <div>
                <p className="mb-1 text-sm font-semibold">{t('orders.pickTitle')}</p>
                <ul className="text-sm text-muted">
                  {detail.picks.map((p, idx) => (
                    <li key={idx}>{t('orders.pickLine', { name: p.productName, qty: p.quantity, zone: p.zone, shelf: p.shelfCode })}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => downloadPdf(o.id)}>
                <Icon name="download" className="h-4 w-4" />{t('orders.downloadPdf')}
              </Button>
              {isStaff && NEXT[detail.status] && (
                <Button onClick={() => setStatus(o.id, NEXT[detail.status])}>{t(`orders.next.${detail.status}`)}</Button>
              )}
              {isStaff && CANCELLABLE.includes(detail.status) && (
                <Button variant="danger" onClick={() => setStatus(o.id, 'CANCELLED')}>{t('orders.cancel')}</Button>
              )}
            </div>
          </div>
        )}
      </td>
    </tr>
  );

  const span = 3 + [cols.items, cols.total, cols.date, cols.status].filter(Boolean).length;
  const table = (
    <div className={tableWrap}>
      <table className={`${tableCls} ${pad}`}>
        <thead>
          <tr>
            <th scope="col" className="w-[28%]">{t('op.colOrder')}</th>
            {cols.items && <th scope="col">{t('op.colItems')}</th>}
            {cols.total && <th scope="col">{t('op.colAmount')}</th>}
            {cols.date && <th scope="col">{t('op.colTime')}</th>}
            {cols.status && <th scope="col">{t('pp.colStatus')}</th>}
            <th scope="col">{isStaff ? t('op.colAction') : 'PDF'}</th>
            <th scope="col"><span className="sr-only">{t('op.details')}</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((o) => (
            <Fragment key={o.id}>
              <tr className={openId === o.id ? 'bg-surface2/60' : ''}>
                <td>
                  <TwoLine
                    title={`#${o.id.slice(0, 8).toUpperCase()}`}
                    sub={isStaff && cols.customer ? o.customerName : null}
                  />
                </td>
                {cols.items && <td>{o.itemCount} {t('common.pcs')}</td>}
                {cols.total && <td className="font-bold tabular-nums">{fmtPrice(o.totalAmount)}</td>}
                {cols.date && <td className="whitespace-nowrap text-muted">{isToday(o.createdAt) ? fmtTime(o.createdAt) : fmtDate(o.createdAt)}</td>}
                {cols.status && <td><StatusChip status={o.status} /></td>}
                <td>
                  {isStaff ? (
                    NEXT[o.status] ? (
                      <button type="button" className="rounded-[9px] border border-steel bg-surface2 px-3 py-1.5 text-xs font-semibold hover:border-pine hover:text-pine" onClick={() => setStatus(o.id, NEXT[o.status])} title={t(`orders.next.${o.status}`)}>
                        {t('op.next')}
                      </button>
                    ) : <span className="text-muted">—</span>
                  ) : (
                    <button type="button" className="rounded-[9px] border border-steel bg-surface2 px-3 py-1.5 text-xs font-semibold hover:border-pine hover:text-pine" onClick={() => downloadPdf(o.id)}>
                      <Icon name="download" className="inline h-3.5 w-3.5" />
                    </button>
                  )}
                </td>
                <td className="text-right">
                  <button type="button" onClick={() => toggle(o.id)} aria-expanded={openId === o.id} className="rounded-md px-2 py-1 text-xs font-semibold text-muted hover:bg-surface2 hover:text-ink">
                    {openId === o.id ? t('op.hide') : t('op.details')}
                  </button>
                </td>
              </tr>
              {openId === o.id && detailRow(o, span)}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );

  const pills = (
    <Pills
      label={t('pp.colStatus')}
      value={view.status || ''}
      onChange={(v) => setView(applyViewPatch({ status: v || null }))}
      options={[
        { value: '', label: `${t('common.all')} ${orders.length}` },
        ...STATUSES.map((st) => ({ value: st, label: `${t(`status.${st}`)} ${count(st)}` })),
        ...(count('CANCELLED') ? [{ value: 'CANCELLED', label: `${t('status.CANCELLED')} ${count('CANCELLED')}` }] : []),
      ]}
    />
  );

  const weekday = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(getLocaleSafe(), { weekday: 'short' });
  const d7 = overview?.daily || [];
  const max7 = Math.max(1, ...d7.map((x) => x.orders));
  const weekDelta = overview && deltaPct(overview.current.orders, overview.previous.orders);
  const logTone = { IN_PROGRESS: 'wn', READY: 'ai', COMPLETED: 'gd', CANCELLED: 'bd', NEW: 'ac' };

  return (
    <section aria-label={t('nav.orders')} className="flex flex-col gap-5">
      <h1 className="sr-only">{isStaff ? t('nav.orders') : t('nav.myOrders')}</h1>
      {kpis}
      {counters}

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {pills}
            <div className="flex-1" />
            <Button variant="secondary" aria-pressed={view.compact} className={view.compact ? '!border-pine !text-pine' : ''} onClick={() => setView(applyViewPatch({ compact: !view.compact }))}>
              {t('op.compact')}
            </Button>
          </div>
          {viewChanged && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-ai/50 bg-ai-tint px-4 py-2.5 text-sm text-ai">
              <span>{t('orders.viewCustom')}</span>
              <button type="button" className="font-semibold underline" onClick={() => setView(applyViewPatch({ reset: true }))}>{t('orders.viewReset')}</button>
            </div>
          )}
          <ErrorNote message={error} />
          {loading && <p className="py-8 text-sm text-muted">{t('orders.loading')}</p>}
          {!loading && !error && orders.length === 0 && (
            <p className="py-8 text-sm text-muted">{isStaff ? t('orders.noneStaff') : t('orders.noneCustomer')}</p>
          )}
          {shown.length > 0 && table}

          {isStaff && overview && (
            <Panel title={t('op.logTitle')} subtitle={t('op.logSub')}>
              {overview.statusLog.length === 0 && <p className="text-sm text-muted">{t('op.logEmpty')}</p>}
              {overview.statusLog.map((l) => (
                <div key={l.id} className="flex items-center gap-3 text-[13px]">
                  <span className="w-11 shrink-0 text-xs font-semibold text-muted">{fmtTime(l.createdAt)}</span>
                  <ListRow dot tone={logTone[l.to]} title={
                    l.to === 'CANCELLED'
                      ? t('op.logCancelled', { id: `#${String(l.orderId).slice(0, 8).toUpperCase()}` })
                      : `#${String(l.orderId).slice(0, 8).toUpperCase()}: ${t(`status.${l.from}`)} → ${t(`status.${l.to}`)}`
                  } />
                  <span className="truncate text-[11.5px] text-muted max-sm:hidden">{l.userEmail}</span>
                </div>
              ))}
            </Panel>
          )}
        </div>

        {isStaff && (
          <div className="flex w-full flex-col gap-4 lg:w-[360px] lg:flex-none">
            {overview && (
              <Panel title={t('op.week')} subtitle={t('op.weekSub')} aside={weekDelta?.text && <Chip tone={weekDelta.tone}>{weekDelta.text}</Chip>}>
                <div className="flex h-[120px] items-end gap-2" role="img" aria-label={t('op.weekAria', { n: overview.current.orders })}>
                  {d7.map((x, i) => (
                    <i key={x.day} title={`${x.day}: ${x.orders}`}
                      className={`block flex-1 rounded-[5px] bg-pine ${i === d7.length - 1 ? '' : 'opacity-50'}`}
                      style={{ height: `${Math.max(3, (100 * x.orders) / max7)}%` }} />
                  ))}
                </div>
                <div className="flex justify-between text-[11px] text-muted" aria-hidden="true">
                  {d7.map((x) => <span key={x.day} className="flex-1 text-center">{weekday(x.day)}</span>)}
                </div>
              </Panel>
            )}
            <Panel ai>
              <div className="flex items-center gap-2 text-ai">
                <b className="flex-1 text-[13px]">{t('op.viewTitle')}</b>
                <Chip tone={viewChanged ? 'ai' : 'gd'}>{viewChanged ? t('op.viewCustomShort') : t('op.viewDefault')}</Chip>
              </div>
              <p className="leading-relaxed text-muted">{t('op.viewHint')}</p>
              <p className="rounded-[10px] border border-steel bg-surface px-3 py-2.5 text-[12.5px] font-medium">„{t('op.viewEx1')}”</p>
              <p className="rounded-[10px] border border-steel bg-surface px-3 py-2.5 text-[12.5px] font-medium">„{t('op.viewEx2')}”</p>
              <Button variant="ai" onClick={() => goTo?.('ai')}>
                <Icon name="wand" className="h-4 w-4" />{t('op.openAi')}
              </Button>
            </Panel>
          </div>
        )}
      </div>
    </section>
  );
}

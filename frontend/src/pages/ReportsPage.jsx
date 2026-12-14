import { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import {
  Button, Chip, Field, Icon, Kpi, Meter, Panel, Pills, TwoLine,
  deltaPct, fmtNum, fmtPrice, getLocaleSafe, inputCls, saveBlob, tableCls, tableWrap, useOverview,
} from '../ui.jsx';

const pad = (n) => String(n).padStart(2, '0');
const toLocal = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const MAX_PDF_DAYS = 31; // limit raportu zmiany po stronie serwera
const CAT_TONES = ['ac', 'ai', 'wn', 'gd', 'bd'];

// Wykres powierzchniowy przychodu dziennego (SVG skalowane do szerokości karty).
function RevenueChart({ daily, label }) {
  const W = 600;
  const H = 180;
  const max = Math.max(1, ...daily.map((d) => d.revenue));
  const step = daily.length > 1 ? W / (daily.length - 1) : W;
  const pts = daily.map((d, i) => [i * step, H - 8 - (d.revenue / max) * (H - 24)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-[220px] w-full" role="img" aria-label={label}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="stroke-steel" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        {pts.length > 1 && (
          <>
            <path d={`${line} L${W},${H} L0,${H} Z`} className="fill-pine/20" />
            <path d={line} fill="none" className="stroke-pine" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </>
        )}
      </svg>
      {last && (
        <span
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-pine"
          style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 220}px` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export default function ReportsPage({ call, session, notify }) {
  const { t, errText } = useI18n();
  const isManager = session.user.role === 'MANAGER';
  const [period, setPeriod] = useState('30');
  const days = period === 'custom' ? 30 : Number(period);
  const data = useOverview(call, days);
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return toLocal(d);
  });
  const [to, setTo] = useState(() => toLocal(new Date()));
  const [busy, setBusy] = useState('');

  // zakres PDF: własny albo wybrany okres (maks. 31 dni)
  function pdfRange() {
    if (period === 'custom') return { from: new Date(from), to: new Date(to) };
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (Math.min(days, MAX_PDF_DAYS) - 1));
    return { from: start, to: new Date() };
  }

  async function download(key, path, body, filename) {
    setBusy(key);
    try {
      const res = await call(path, { method: 'POST', body, raw: true });
      saveBlob(await res.blob(), filename);
    } catch (err) {
      notify(errText(err), 'error');
    } finally {
      setBusy('');
    }
  }

  const shiftPdf = () => {
    const r = pdfRange();
    download('shift', '/reports/shift', { from: r.from.toISOString(), to: r.to.toISOString() }, 'shift-report.pdf');
  };

  function salesCsv() {
    const rows = [[t('rr.colDay'), t('op.ordersWord'), t('rr.colUnits'), t('rr.colRevenue')], ...data.daily.map((d) => [d.day, d.orders, d.units, d.revenue.toFixed(2)])];
    const csv = rows.map((r) => r.join(';')).join('\r\n');
    saveBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `sprzedaz-${days}d.csv`);
  }

  const cur = data?.current;
  const prev = data?.previous;
  const rev = data && deltaPct(cur.revenue, prev.revenue);
  const basket = data && deltaPct(cur.avgBasket, prev.avgBasket);
  const ordDiff = data ? cur.orders - prev.orders : 0;
  const catTotal = data ? data.byCategory.reduce((a, c) => a + c.revenue, 0) : 0;
  const topTotal = data ? data.topProducts.reduce((a, p) => a + p.revenue, 0) : 0;
  const best = data ? Math.max(0, ...data.daily.map((d) => d.revenue)) : 0;
  // sparkline: 7 równych odcinków okresu
  const chunks = (key) => {
    if (!data) return [];
    const n = data.daily.length;
    const size = Math.ceil(n / 7);
    return Array.from({ length: Math.ceil(n / size) }, (_, i) => data.daily.slice(i * size, (i + 1) * size).reduce((a, d) => a + d[key], 0));
  };
  const dayLabel = (i) => new Date(`${data.daily[i].day}T12:00:00`).toLocaleDateString(getLocaleSafe(), { day: 'numeric', month: 'short' });

  return (
    <section aria-label={t('nav.reports')} className="flex flex-col gap-5">
      <h1 className="sr-only">{t('nav.reports')}</h1>

      <div className="flex flex-wrap items-center gap-3">
        <Pills
          label={t('rr.period')}
          value={period}
          onChange={setPeriod}
          options={[
            { value: '7', label: t('rr.days', { n: 7 }) },
            { value: '30', label: t('rr.days', { n: 30 }) },
            { value: '90', label: t('rr.days', { n: 90 }) },
            { value: 'custom', label: t('rr.custom') },
          ]}
        />
        <div className="flex-1" />
        <Button disabled={busy === 'shift'} onClick={shiftPdf} title={days > MAX_PDF_DAYS && period !== 'custom' ? t('rr.pdfLimit') : undefined}>
          <Icon name="download" className="h-4 w-4" />{busy === 'shift' ? t('reports.generating') : t('rr.pdf')}
        </Button>
      </div>

      {period === 'custom' && (
        <Panel title={t('reports.shiftTitle')} subtitle={isManager ? t('reports.shiftDescManager') : t('reports.shiftDescStaff')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('reports.from')}>
              <input className={inputCls} type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label={t('reports.to')}>
              <input className={inputCls} type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
          <p className="text-xs text-muted">{t('rr.customNote')}</p>
        </Panel>
      )}

      {!data ? (
        <p className="text-sm text-muted">{t('recs.loading')}</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label={t('rr.kpiRevenue', { n: days })} value={fmtPrice(cur.revenue)} tone={rev.text ? rev.tone : 'mu'} spark={chunks('revenue')}
              delta={rev.text ? t('rr.vsPrev', { v: rev.text, n: days }) : t('op.noCompare')} />
            <Kpi label={t('rr.kpiOrders')} value={fmtNum(cur.orders)} tone="ac" spark={chunks('orders')}
              delta={t('rr.vsPrevShort', { v: `${ordDiff >= 0 ? '+' : '−'}${Math.abs(ordDiff)}` })} />
            <Kpi label={t('op.kpiBasket')} value={fmtPrice(cur.avgBasket)} tone={basket.text ? (basket.tone === 'gd' ? 'gd' : 'wn') : 'mu'}
              delta={basket.text || t('op.noCompare')} />
            <Kpi label={t('rr.kpiCancelled')} value={`${fmtNum(cur.cancelledPct, 1)}%`} valueTone={cur.cancelled ? 'bd' : undefined} tone={cur.cancelled ? 'bd' : 'gd'}
              delta={t('rr.cancelledN', { n: cur.cancelled })} />
          </div>

          <div className="flex flex-wrap items-start gap-4">
            <Panel
              title={t('rr.daily')}
              subtitle={t('rr.dailySub', { n: days })}
              aside={best > 0 && <Chip tone="gd">{t('rr.record', { v: fmtPrice(best) })}</Chip>}
              className="min-w-0 flex-[1_1_560px]"
            >
              <RevenueChart daily={data.daily} label={t('rr.chartAria', { v: fmtPrice(cur.revenue), n: days })} />
              <div className="flex justify-between text-[11px] text-muted" aria-hidden="true">
                {[0, Math.floor((data.daily.length - 1) / 3), Math.floor((2 * (data.daily.length - 1)) / 3), data.daily.length - 1].map((i, k) => (
                  <span key={k}>{dayLabel(i)}</span>
                ))}
              </div>
            </Panel>

            <div className="flex w-full flex-col gap-4 lg:w-[340px] lg:flex-none">
              <Panel title={t('rr.byCat')} subtitle={t('rr.byCatSub')}>
                {data.byCategory.length === 0 && <p className="text-sm text-muted">{t('rp.noData')}</p>}
                {data.byCategory.map((c, i) => {
                  const pct = catTotal ? Math.round((100 * c.revenue) / catTotal) : 0;
                  return (
                    <div key={c.name} className="flex items-center gap-3 text-[13px]">
                      <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                      <Meter pct={pct} tone={CAT_TONES[i % CAT_TONES.length]} className="!w-[110px] !flex-none" />
                      <b className="w-10 shrink-0 text-right tabular-nums">{pct}%</b>
                    </div>
                  );
                })}
              </Panel>

              <Panel title={t('rr.pdfs')} subtitle={t('rr.pdfsSub')}>
                <div className="flex items-center gap-3">
                  <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-surface2 text-pine"><Icon name="file" className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0 flex-1"><b className="block text-[13px]">{t('reports.shiftTitle')}</b><span className="text-[11.5px] text-muted">{t('rr.shiftDesc')}</span></div>
                  <Button variant="secondary" className="!px-3 !py-2" disabled={busy === 'shift'} onClick={shiftPdf}><Icon name="download" className="h-4 w-4" />{t('rr.get')}</Button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-surface2 text-pine"><Icon name="chart" className="h-[18px] w-[18px]" /></span>
                  <div className="min-w-0 flex-1"><b className="block text-[13px]">{t('rr.csvTitle')}</b><span className="text-[11.5px] text-muted">{t('rr.csvDesc')}</span></div>
                  <Button variant="secondary" className="!px-3 !py-2" onClick={salesCsv}><Icon name="download" className="h-4 w-4" />CSV</Button>
                </div>
                {isManager && (
                  <div className="flex items-center gap-3">
                    <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-surface2 text-pine"><Icon name="book" className="h-[18px] w-[18px]" /></span>
                    <div className="min-w-0 flex-1"><b className="block text-[13px]">{t('reports.onboardingTitle')}</b><span className="text-[11.5px] text-muted">{t('rr.onboardingDesc')}</span></div>
                    <Button variant="secondary" className="!px-3 !py-2" disabled={busy === 'onboarding'} onClick={() => download('onboarding', '/reports/onboarding', {}, 'onboarding-guide.pdf')}>
                      <Icon name="download" className="h-4 w-4" />{t('rr.get')}
                    </Button>
                  </div>
                )}
              </Panel>
            </div>
          </div>

          <h2 className="text-[15px] font-bold">{t('rr.top')}</h2>
          {data.topProducts.length === 0 ? (
            <p className="text-sm text-muted">{t('rp.noData')}</p>
          ) : (
            <div className={tableWrap}>
              <table className={tableCls}>
                <thead>
                  <tr>
                    <th scope="col" className="w-[40%]">{t('pp.colProduct')}</th>
                    <th scope="col">{t('rr.colUnits')}</th>
                    <th scope="col">{t('rr.colRevenue')}</th>
                    <th scope="col" className="w-[22%]">{t('rr.colShare')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topProducts.map((p) => {
                    const pct = topTotal ? Math.round((100 * p.revenue) / topTotal) : 0;
                    return (
                      <tr key={p.id}>
                        <td><TwoLine title={p.name} sub={p.sku} /></td>
                        <td className="tabular-nums">{fmtNum(p.units)}</td>
                        <td className="font-bold tabular-nums">{fmtPrice(p.revenue)}</td>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <Meter pct={pct} tone="ac" />
                            <b className="w-10 text-right tabular-nums">{pct}%</b>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

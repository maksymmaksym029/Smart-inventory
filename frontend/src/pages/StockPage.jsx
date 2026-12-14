import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import {
  Button, Chip, ErrorNote, Field, Icon, Kpi, Meter, Panel, chipCls, fmtNum, getLocaleSafe, inputCls, tableCls, tableWrap, useOverview,
} from '../ui.jsx';

const MOVE_TONE = { RECEIPT: 'bg-good-tint text-good', MOVE: 'bg-pine-tint text-pine', SALE: 'bg-signal-tint text-signal', RETURN: 'bg-ai-tint text-ai' };
const fmtShort = (d) => new Date(d).toLocaleString(getLocaleSafe(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
// Kolor zapełnienia półki: przepełniona / dobrze wykorzystana / średnio / prawie pusta.
const fillTone = (pct) => (pct > 100 ? 'bd' : pct >= 60 ? 'gd' : pct >= 30 ? 'wn' : 'ac');

export default function StockPage({ call, notify }) {
  const { t, errText } = useI18n();
  const [stock, setStock] = useState([]);
  const [products, setProducts] = useState([]);
  const [shelves, setShelves] = useState([]);
  const [low, setLow] = useState([]);
  const [movements, setMovements] = useState([]);
  const [refresh, setRefresh] = useState(0);
  const [historyAll, setHistoryAll] = useState(false);
  const overview = useOverview(call, 7, true, refresh);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [receipt, setReceipt] = useState({ productId: '', shelfId: '', quantity: '' });
  const [move, setMove] = useState({ productId: '', fromShelfId: '', toShelfId: '', quantity: '' });

  const load = useCallback(async () => {
    setError('');
    try {
      const [s, p, sh, l, m] = await Promise.all([
        call('/stock'),
        call('/products?pageSize=100'),
        call('/shelves'),
        call('/stock/low?threshold=10'),
        call('/stock/movements'),
      ]);
      setStock(s);
      setProducts(p);
      setShelves(sh);
      setLow(l);
      setMovements(m);
      setRefresh((r) => r + 1);
    } catch (err) {
      setError(errText(err));
    } finally {
      setLoading(false);
    }
  }, [call, errText]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(path, body, okMessage, reset) {
    setBusy(true);
    try {
      await call(path, { method: 'POST', body });
      notify(okMessage);
      reset();
      await load();
    } catch (err) {
      notify(errText(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const receiveSubmit = (e) => {
    e.preventDefault();
    submit('/stock/receipt', { ...receipt, quantity: Number(receipt.quantity) },
      t('stock.receiptDone'),
      () => setReceipt({ ...receipt, quantity: '' }));
  };

  const moveSubmit = (e) => {
    e.preventDefault();
    submit('/stock/move', { ...move, quantity: Number(move.quantity) },
      t('stock.moveDone'),
      () => setMove({ ...move, quantity: '' }));
  };

  // półki, na których wybrany produkt faktycznie leży
  const sourceShelves = stock.filter((s) => s.productId === move.productId);
  const maxMove = sourceShelves.find((s) => s.shelfId === move.fromShelfId)?.quantity;

  const map = overview?.shelves || [];
  const used = map.reduce((a, s) => a + s.used, 0);
  const cap = map.reduce((a, s) => a + s.capacity, 0);
  const zones = new Set(map.map((s) => s.zone)).size;
  const mt = overview?.movementsToday || {};
  const md = overview?.movementsDaily || [];
  const todayMoves = movements.filter((m) => new Date(m.createdAt).toDateString() === new Date().toDateString());
  const lastReceipt = todayMoves.find((m) => m.type === 'RECEIPT');
  const moveShelves = [...new Set(todayMoves.filter((m) => m.type === 'MOVE').flatMap((m) => [m.fromShelf, m.toShelf]))].filter(Boolean);

  function exportCsv() {
    const rows = [[t('stock.colTime'), t('stock.colType'), t('stock.colProduct'), t('sp.route'), t('stock.colQty'), t('stock.colUser')]];
    movements.forEach((m) => rows.push([new Date(m.createdAt).toISOString(), t(`move.${m.type}`), m.productName, `${m.fromShelf || ''} → ${m.toShelf || ''}`, m.quantity, m.userEmail || '']));
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ruchy-magazynowe-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const signed = (m) => (m.type === 'SALE' ? `−${m.quantity}` : m.type === 'MOVE' ? m.quantity : `+${m.quantity}`);

  return (
    <section aria-label={t('nav.stock')} className="flex flex-col gap-5">
      <h1 className="sr-only">{t('nav.stock')}</h1>
      <ErrorNote message={error} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t('sp.kpiFill')} value={cap ? `${Math.round((100 * used) / cap)}%` : '—'} tone="ac"
          delta={t('sp.units', { used: fmtNum(used), cap: fmtNum(cap) })} />
        <Kpi label={t('sp.kpiReceipts')} value={mt.RECEIPT?.count || 0} tone="gd" spark={md.map((d) => d.receipts)}
          delta={lastReceipt ? `+${lastReceipt.quantity} ${t('common.pcs')} · ${lastReceipt.productName}` : t('sp.noneToday')} />
        <Kpi label={t('sp.kpiMoves')} value={mt.MOVE?.count || 0} tone="ai" spark={md.map((d) => d.moves)}
          delta={moveShelves.length ? t('sp.between', { list: moveShelves.slice(0, 4).join(' · ') }) : t('sp.noneToday')} />
        <Kpi label={t('sp.kpiLow')} value={low.length} valueTone={low.length ? 'bd' : undefined} tone={low.length ? 'bd' : 'gd'}
          delta={low[0] ? `${low[0].name} · ${low[0].available} ${t('common.pcs')}${low.length > 1 ? ` · ${t('stock.andMore', { n: low.length - 1 })}` : ''}` : t('sp.allOk')} />
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-4">
          <Panel title={t('sp.map')} subtitle={t('sp.mapSub')} aside={map.length > 0 && <Chip tone="ac">{t('sp.mapCount', { s: map.length, z: zones })}</Chip>}>
            {loading && <p className="text-sm text-muted">{t('stock.loading')}</p>}
            {!loading && map.length === 0 && <p className="text-sm text-muted">{t('stock.empty')}</p>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {map.map((sh) => {
                const pct = Math.round((100 * sh.used) / sh.capacity);
                const tone = fillTone(pct);
                return (
                  <div key={sh.id} className="flex flex-col gap-3 rounded-lg border border-steel bg-surface2 p-4">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[22px] font-extrabold leading-tight">{sh.code}</p>
                        <p className="truncate text-[11.5px] text-muted">{sh.zone}</p>
                      </div>
                      <Chip tone={tone}>{pct}%</Chip>
                    </div>
                    <Meter pct={pct} tone={tone} className="!flex-none" />
                    <p className={`text-[11.5px] ${pct > 100 ? 'font-semibold text-brick' : 'text-muted'}`}>
                      {t('sp.units', { used: fmtNum(sh.used), cap: fmtNum(sh.capacity) })}{pct > 100 ? ` · ${t('sp.over')}` : ''}
                    </p>
                    {sh.items.length === 0 && <p className="text-[12.5px] text-muted">{t('sp.emptyShelf')}</p>}
                    {sh.items.slice(0, 4).map((it) => (
                      <div key={it.name} className="flex items-center gap-2 text-[13px]">
                        <span className="min-w-0 flex-1 truncate font-medium">{it.name}</span>
                        <b className="shrink-0 tabular-nums">{it.quantity} {t('common.pcs')}</b>
                      </div>
                    ))}
                    {sh.items.length > 4 && <p className="text-[11.5px] text-muted">{t('stock.andMore', { n: sh.items.length - 4 })}</p>}
                  </div>
                );
              })}
            </div>
          </Panel>

          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-[15px] font-bold">{t('stock.historyTitle')}</h2>
            <Button variant="secondary" disabled={movements.length === 0} onClick={exportCsv}>
              <Icon name="download" className="h-4 w-4" />{t('sp.export')}
            </Button>
          </div>
          {movements.length === 0 ? (
            <p className="text-sm text-muted">{t('stock.empty')}</p>
          ) : (
            <div className={tableWrap}>
              <table className={tableCls}>
                <thead>
                  <tr>
                    <th scope="col">{t('stock.colTime')}</th>
                    <th scope="col">{t('stock.colType')}</th>
                    <th scope="col" className="w-[29%]">{t('stock.colProduct')}</th>
                    <th scope="col">{t('sp.route')}</th>
                    <th scope="col">{t('stock.colQty')}</th>
                    <th scope="col">{t('stock.colUser')}</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.slice(0, historyAll ? 100 : 10).map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap text-muted">{fmtShort(m.createdAt)}</td>
                      <td><span className={`${chipCls} ${MOVE_TONE[m.type]}`}>{t(`move.${m.type}`)}</span></td>
                      <td>{m.productName}</td>
                      <td className="whitespace-nowrap">{m.fromShelf || ''} → {m.toShelf || ''}</td>
                      <td className="font-bold tabular-nums">{signed(m)}</td>
                      <td className="text-muted">{m.userEmail ? m.userEmail.split('@')[0] : 'system'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {movements.length > 10 && (
            <Button variant="secondary" className="self-start" onClick={() => setHistoryAll(!historyAll)}>
              {historyAll ? t('op.hide') : t('ad.more', { n: movements.length - 10 })}
            </Button>
          )}
        </div>

        <div className="flex w-full flex-col gap-4 lg:w-[360px] lg:flex-none">
          <Panel as="form" onSubmit={receiveSubmit} title={t('stock.receiptTitle')} subtitle={t('sp.receiptSub')}>
            <Field label={t('stock.product')}>
              <select className={inputCls} value={receipt.productId} onChange={(e) => setReceipt({ ...receipt, productId: e.target.value })} required>
                <option value="">{t('stock.chooseProduct')}</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label={t('sp.targetShelf')}>
              <select className={inputCls} value={receipt.shelfId} onChange={(e) => setReceipt({ ...receipt, shelfId: e.target.value })} required>
                <option value="">{t('stock.chooseShelf')}</option>
                {shelves.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.zone}</option>)}
              </select>
            </Field>
            <Field label={t('stock.quantity')}>
              <input className={inputCls} type="number" min="1" step="1" value={receipt.quantity} onChange={(e) => setReceipt({ ...receipt, quantity: e.target.value })} required />
            </Field>
            <Button type="submit" className="w-full" disabled={busy}>{t('stock.receiptSubmit')}</Button>
          </Panel>

          <Panel as="form" onSubmit={moveSubmit} title={t('stock.moveTitle')} subtitle={t('sp.moveSub')}>
            <Field label={t('stock.product')}>
              <select className={inputCls} value={move.productId} onChange={(e) => setMove({ ...move, productId: e.target.value, fromShelfId: '' })} required>
                <option value="">{t('stock.chooseProduct')}</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label={t('stock.fromShelf')}>
                <select className={inputCls} value={move.fromShelfId} onChange={(e) => setMove({ ...move, fromShelfId: e.target.value })} required disabled={!move.productId}>
                  <option value="">{move.productId && sourceShelves.length === 0 ? t('stock.noStockOnShelves') : t('stock.choose')}</option>
                  {sourceShelves.map((s) => <option key={s.shelfId} value={s.shelfId}>{s.shelfCode} ({s.quantity} {t('common.pcs')})</option>)}
                </select>
              </Field>
              <Field label={t('stock.toShelf')}>
                <select className={inputCls} value={move.toShelfId} onChange={(e) => setMove({ ...move, toShelfId: e.target.value })} required>
                  <option value="">{t('stock.choose')}</option>
                  {shelves.filter((s) => s.id !== move.fromShelfId).map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
                </select>
              </Field>
            </div>
            <Field label={maxMove ? t('stock.quantityMax', { n: maxMove }) : t('stock.quantity')}>
              <input className={inputCls} type="number" min="1" max={maxMove} step="1" value={move.quantity} onChange={(e) => setMove({ ...move, quantity: e.target.value })} required />
            </Field>
            <Button type="submit" variant="secondary" className="w-full" disabled={busy}>{t('stock.moveSubmit')}</Button>
          </Panel>
        </div>
      </div>
    </section>
  );
}

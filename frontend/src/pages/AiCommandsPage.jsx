import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button, Chip, ErrorNote, Icon, ListRow, Panel, getLocaleSafe } from '../ui.jsx';
import { DEFAULT_VIEW, applyViewPatch, loadView } from '../ordersView.js';

// Wygląd karty akcji w planie: ikona, kolor, role uprawnione do wykonania (jak PERMS na serwerze).
const ACTION = {
  SET_PRICE: { icon: 'tag', tone: 'ac', roles: ['MANAGER'] },
  RENAME_PRODUCT: { icon: 'edit', tone: 'ac', roles: ['MANAGER'] },
  MOVE_STOCK: { icon: 'move', tone: 'wn', roles: ['STAFF', 'MANAGER'] },
  SET_ORDER_STATUS: { icon: 'cart', tone: 'ai', roles: ['STAFF', 'MANAGER'] },
  ORDERS_VIEW: { icon: 'list', tone: 'ai', roles: ['STAFF', 'MANAGER'] },
};
const fmtTime = (d) => new Date(d).toLocaleTimeString(getLocaleSafe(), { hour: '2-digit', minute: '2-digit' });

// Centrum AI: jedno miejsce do sterowania aplikacją poleceniami w języku naturalnym.
// Krok 1: polecenie -> podgląd akcji. Krok 2: użytkownik zatwierdza -> serwer wykonuje i zapisuje w dzienniku.
export default function AiCommandsPage({ call, session, notify, goTo, llmModel }) {
  const { t, errText } = useI18n();
  const isManager = session.user.role === 'MANAGER';
  const [text, setText] = useState('');
  const [plan, setPlan] = useState(null);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const [view, setView] = useState(loadView);
  const [lastText, setLastText] = useState('');

  const loadHistory = () => call('/ai-commands/history').then(setHistory).catch(() => {});
  useEffect(() => {
    loadHistory();
    const sync = () => setView(loadView());
    window.addEventListener('ordersview', sync);
    return () => window.removeEventListener('ordersview', sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // polecenie przekazane z zakładki Rekomendacje (np. podpowiedź ceny)
  useEffect(() => {
    let prefill = null;
    try {
      prefill = sessionStorage.getItem('aiPrefill');
      sessionStorage.removeItem('aiPrefill');
    } catch { /* ignorujemy */ }
    if (prefill) makePlan(prefill);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const examples = [
    ...(isManager ? [t('ai.ex.rename'), t('ai.ex.price')] : []),
    t('ai.ex.move'),
    t('ai.ex.status'),
    t('ai.ex.view'),
    t('ai.ex.view2'),
  ];

  async function makePlan(value) {
    const command = (value ?? text).trim();
    if (!command || busy) return;
    setText(command);
    setBusy(true);
    setError('');
    setResults(null);
    try {
      setPlan(await call('/ai-commands/plan', { method: 'POST', body: { text: command } }));
      setLastText(command);
    } catch (err) {
      setError(errText(err));
      setPlan(null);
    } finally {
      setBusy(false);
    }
  }

  async function execute() {
    const runnable = plan.actions.filter((a) => a.allowed);
    if (!runnable.length) return;
    setBusy(true);
    setError('');
    try {
      const data = await call('/ai-commands/execute', { method: 'POST', body: { actions: runnable, text: lastText } });
      data.results.forEach((r) => { if (r.ok && r.patch) applyViewPatch(r.patch); });
      setResults(data.results);
      setPlan(null);
      setText('');
      if (data.results.every((r) => r.ok)) notify(t('ai.done'));
      loadHistory();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const hasView = results?.some((r) => r.ok && r.type === 'ORDERS_VIEW');
  const roleNames = (roles) => roles.map((r) => t(`role.${r}`)).join(', ');
  const viewCustom = JSON.stringify(view) !== JSON.stringify(DEFAULT_VIEW);
  const hidden = Object.entries(view.columns).filter(([, v]) => !v).map(([k]) => t(`ac.col.${k}`));
  const histStatus = (h) => {
    if (h.ok === 0 && h.failed > 0) return ['bd', t('ac.hFailed')];
    if ((h.types || []).every((x) => x === 'ORDERS_VIEW')) return ['ac', t('ac.hView')];
    return h.failed > 0 ? ['wn', t('ac.hPartial')] : ['gd', t('ac.hDone')];
  };
  const okAll = results && results.every((r) => r.ok);

  return (
    <section aria-label={t('nav.ai')} className="flex flex-wrap items-start gap-4">
      <h1 className="sr-only">{t('ai.title')}</h1>
      <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-4">
        <Panel ai>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-ai text-paper"><Icon name="wand" className="h-[18px] w-[18px]" /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-bold">{t('ac.cmdTitle')}</h2>
              <p className="mt-0.5 text-xs text-muted">{t(isManager ? 'ai.hintManager' : 'ai.hintStaff')}</p>
            </div>
            <Chip tone="ai">{llmModel ? t('ac.modeLlm', { name: /^gemini/i.test(llmModel) ? 'Gemini' : 'AI' }) : t('ac.modeRules')}</Chip>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); makePlan(); }} className="flex gap-2">
            <input
              className="h-12 min-w-0 flex-1 rounded-md border border-ai bg-paper px-4 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ai/40"
              value={text}
              maxLength={400}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('ai.placeholder')}
              aria-label={t('ac.cmdTitle')}
            />
            <Button type="submit" variant="ai" disabled={busy || !text.trim()}>
              <Icon name="send" className="h-4 w-4" />{busy && !plan ? t('common.wait') : t('ai.plan')}
            </Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={busy}
                onClick={() => { setText(ex); makePlan(ex); }}
                className="rounded-full border border-steel px-3.5 py-2 text-[12.5px] font-semibold text-muted hover:border-ai hover:text-ink disabled:opacity-50"
              >
                {ex}
              </button>
            ))}
          </div>
        </Panel>

        <ErrorNote message={error} />

        {plan && (
          <Panel
            title={t('ac.planTitle')}
            subtitle={`${t('ac.planCount', { n: plan.actions.filter((a) => a.allowed).length })} · ${plan.source === 'llm' ? t('ai.srcLlm') : t('ai.srcRules')}`}
            aside={<Chip tone="wn">{t('ac.nothingYet')}</Chip>}
          >
            {plan.actions.map((a, i) => {
              const meta = ACTION[a.type] || { icon: 'spark', tone: 'ai', roles: [] };
              return (
                <div key={i} className={`flex items-start gap-3 rounded-md border p-3.5 ${a.allowed ? 'border-steel bg-surface2' : 'border-brick/50 bg-brick-tint/40'}`}>
                  <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] ${{ ac: 'bg-pine-tint text-pine', wn: 'bg-signal-tint text-signal', ai: 'bg-ai-tint text-ai' }[meta.tone]}`}>
                    <Icon name={meta.icon} className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-[13.5px]">{t(`ac.type.${a.type}`)}</b>
                      {meta.roles.length > 0 && <Chip tone="ai">{roleNames(meta.roles)}</Chip>}
                    </div>
                    <p className="mt-1 text-[13px]">{a.summary}</p>
                    {!a.allowed && <p className="mt-1 text-xs text-brick">{a.error}</p>}
                  </div>
                  <Chip tone={a.allowed ? 'gd' : 'bd'}>{a.allowed ? t('ac.valid') : t('ac.forbidden')}</Chip>
                </div>
              );
            })}
            {plan.errors.length > 0 && (
              <ul className="space-y-1 text-sm text-signal">
                {plan.errors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy || !plan.actions.some((a) => a.allowed)} onClick={execute}>
                <Icon name="check" className="h-4 w-4" />{busy ? t('common.wait') : t('ai.confirm')}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setPlan(null)}>
                <Icon name="close" className="h-4 w-4" />{t('aw.btn.cancel')}
              </Button>
            </div>
          </Panel>
        )}

        {results && (
          <Panel>
            <div className="flex items-start gap-3">
              <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] ${okAll ? 'bg-good-tint text-good' : 'bg-brick-tint text-brick'}`}>
                <Icon name={okAll ? 'check' : 'alert'} className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <b>{t('ai.resultTitle')}</b>
                <ul className="mt-1 space-y-0.5 text-[13px] text-muted">
                  {results.map((r, i) => (
                    <li key={i} className={r.ok ? '' : 'text-brick'}>{r.ok ? '✓' : '✕'} {r.summary}{!r.ok && ` — ${r.error}`}</li>
                  ))}
                </ul>
              </div>
              <Chip tone={okAll ? 'gd' : 'bd'}>{okAll ? t('ac.hDone') : t('ac.hFailed')}</Chip>
            </div>
            <div className="flex flex-wrap gap-2">
              {hasView && <Button variant="secondary" onClick={() => goTo('orders')}>{t('ai.openOrders')}</Button>}
              <Button variant="secondary" onClick={() => goTo('products')}>{t('nav.products')}</Button>
              <Button variant="secondary" onClick={() => goTo('stock')}>{t('nav.stock')}</Button>
            </div>
          </Panel>
        )}
      </div>

      <div className="flex w-full flex-col gap-4 lg:w-[360px] lg:flex-none">
        <Panel title={t('ac.history')} subtitle={t('ac.historySub')}>
          {history.length === 0 && <p className="text-sm text-muted">{t('ac.historyEmpty')}</p>}
          {history.map((h) => {
            const [tone, label] = histStatus(h);
            return (
              <ListRow key={h.id} dot tone={tone} title={h.text || (h.types || []).map((x) => t(`ac.type.${x}`)).join(', ')}
                sub={`${fmtTime(h.createdAt)} · ${h.userEmail}`} aside={<Chip tone={tone}>{label}</Chip>} />
            );
          })}
        </Panel>

        <Panel title={t('ac.perms')} subtitle={t('ac.permsSub')}>
          <div className="flex items-start gap-3"><Chip tone="ai">{t('role.MANAGER')}</Chip><p className="flex-1 leading-relaxed">{t('ac.permsManager')}</p></div>
          <div className="flex items-start gap-3"><Chip tone="ac">{t('role.STAFF')}</Chip><p className="flex-1 leading-relaxed">{t('ac.permsStaff')}</p></div>
        </Panel>

        <Panel title={t('ac.viewTitle')} subtitle={t('ac.viewSub')} aside={<Chip tone={viewCustom ? 'ai' : 'gd'}>{viewCustom ? t('op.viewCustomShort') : t('op.viewDefault')}</Chip>}>
          <p className="text-muted">{t('ac.viewCols')}: {hidden.length ? t('ac.viewWithout', { list: hidden.join(', ') }) : t('ac.viewAll')}</p>
          <p className="text-muted">
            {t('ac.viewFilter')}: {view.status ? t(`status.${view.status}`) : t('common.all')}
            {view.compact ? ` · ${t('op.compact')}` : ''}
          </p>
          <Button variant="secondary" disabled={!viewCustom} onClick={() => setView(applyViewPatch({ reset: true }))}>
            <Icon name="list" className="h-4 w-4" />{t('ac.viewReset')}
          </Button>
        </Panel>
      </div>
    </section>
  );
}

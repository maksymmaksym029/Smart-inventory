import { useCallback, useEffect, useState } from 'react';
import { LANGS, useI18n } from '../i18n/index.jsx';
import {
  ROLES, Button, Chip, ErrorNote, Field, Icon, Panel, Pills, TwoLine, getLocaleSafe, inputCls, tableCls, tableWrap,
} from '../ui.jsx';

const ROLE_TONE = { MANAGER: 'ai', STAFF: 'ac', CUSTOMER: 'gd' };
const smallBtn = 'rounded-[9px] border border-steel bg-surface2 px-3 py-1.5 text-xs font-semibold hover:border-muted/60 disabled:opacity-50';
const fmtStamp = (d) => {
  const x = new Date(d);
  const opts = x.toDateString() === new Date().toDateString()
    ? { hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' };
  return x.toLocaleString(getLocaleSafe(), opts);
};

export default function AdminPage({ call, session, notify }) {
  const { t } = useI18n();
  return (
    <section aria-label={t('nav.admin')} className="flex flex-col gap-5">
      <h1 className="sr-only">{t('nav.admin')}</h1>
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[1_1_560px]"><UsersPanel call={call} session={session} notify={notify} /></div>
        <div className="w-full lg:w-[360px] lg:flex-none"><KnowledgePanel call={call} notify={notify} /></div>
      </div>
      <AuditPanel call={call} />
      <LocationsPanel call={call} notify={notify} />
    </section>
  );
}

/* ---------- Użytkownicy ---------- */
function UsersPanel({ call, session, notify }) {
  const { t, errText } = useI18n();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setUsers(await call('/users'));
    } catch (err) {
      setError(errText(err));
    }
  }, [call, errText]);

  useEffect(() => {
    load();
  }, [load]);

  async function update(id, patch) {
    try {
      await call(`/users/${id}`, { method: 'PATCH', body: patch });
      notify(t('admin.userSaved'));
      await load();
    } catch (err) {
      notify(errText(err), 'error');
    }
  }

  const [editing, setEditing] = useState(null);

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-[15px] font-bold">{t('ad.users')}</h2>
      <ErrorNote message={error} />
      <div className={tableWrap}>
        <table className={tableCls}>
          <thead>
            <tr>
              <th scope="col" className="w-[34%]">{t('ad.colUser')}</th>
              <th scope="col">{t('admin.colRole')}</th>
              <th scope="col">{t('ad.colLogin')}</th>
              <th scope="col">{t('pp.colStatus')}</th>
              <th scope="col">{t('op.colAction')}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const self = u.id === session.user.id;
              return (
                <tr key={u.id}>
                  <td><TwoLine title={u.email} sub={`${u.fullName}${self ? ` ${t('admin.you')}` : ''}`} /></td>
                  <td>
                    {editing === u.id ? (
                      <select
                        autoFocus
                        className={`${inputCls} !h-9 w-36`}
                        value={u.role}
                        aria-label={t('admin.roleOf', { name: u.fullName })}
                        onChange={(e) => { setEditing(null); update(u.id, { role: e.target.value }); }}
                        onBlur={() => setEditing(null)}
                      >
                        {ROLES.map((value) => <option key={value} value={value}>{t(`role.${value}`)}</option>)}
                      </select>
                    ) : (
                      <Chip tone={ROLE_TONE[u.role]}>{t(`role.${u.role}`)}</Chip>
                    )}
                  </td>
                  <td>{u.viaGoogle ? 'Google' : t('ad.password')}</td>
                  <td><Chip tone={u.isActive ? 'gd' : 'bd'}>{u.isActive ? t('ad.active') : t('ad.blocked')}</Chip></td>
                  <td className="whitespace-nowrap">
                    <div className="flex gap-1.5">
                      <button type="button" className={smallBtn} disabled={self} onClick={() => setEditing(u.id)}>{t('ad.changeRole')}</button>
                      <button
                        type="button"
                        className={`${smallBtn} ${u.isActive ? 'hover:!border-brick hover:text-brick' : ''}`}
                        disabled={self}
                        onClick={() => update(u.id, { isActive: !u.isActive })}
                      >
                        {u.isActive ? t('admin.block') : t('admin.unblock')}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- Strefy i półki ---------- */
function LocationsPanel({ call, notify }) {
  const { t, errText } = useI18n();
  const [zones, setZones] = useState([]);
  const [shelves, setShelves] = useState([]);
  const [zoneForm, setZoneForm] = useState({ name: '', description: '' });
  const [shelfForm, setShelfForm] = useState({ zoneId: '', code: '', capacity: '100' });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [z, s] = await Promise.all([call('/zones'), call('/shelves')]);
      setZones(z);
      setShelves(s);
    } catch (err) {
      setError(errText(err));
    }
  }, [call, errText]);

  useEffect(() => {
    load();
  }, [load]);

  async function create(path, body, okMessage, reset) {
    try {
      await call(path, { method: 'POST', body });
      notify(okMessage);
      reset();
      await load();
    } catch (err) {
      notify(errText(err), 'error');
    }
  }

  const [open, setOpen] = useState(false);

  return (
    <Panel
      title={t('admin.locations')}
      subtitle={t('ad.locSub', { z: zones.length, s: shelves.length })}
      aside={<Button variant="secondary" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? t('op.hide') : t('ad.manage')}</Button>}
    >
      <ErrorNote message={error} />
      <div className="flex flex-wrap gap-2">
        {zones.map((z) => (
          <span key={z.id} className="rounded-[10px] border border-steel bg-surface2 px-3 py-2 text-[12.5px]">
            <b>{z.name}</b>
            <span className="text-muted"> · {shelves.filter((s) => s.zoneId === z.id).map((s) => s.code).join(', ') || t('admin.noShelves')}</span>
          </span>
        ))}
      </div>
      {open && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            className="flex flex-col gap-3 rounded-lg border border-steel bg-surface2 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              create('/zones', zoneForm, t('admin.zoneAdded'), () => setZoneForm({ name: '', description: '' }));
            }}
          >
            <h3 className="font-bold">{t('admin.newZone')}</h3>
            <Field label={t('admin.zoneName')}>
              <input className={inputCls} value={zoneForm.name} onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })} required />
            </Field>
            <Field label={t('products.description')}>
              <input className={inputCls} value={zoneForm.description} onChange={(e) => setZoneForm({ ...zoneForm, description: e.target.value })} />
            </Field>
            <Button type="submit">{t('admin.addZone')}</Button>
          </form>
          <form
            className="flex flex-col gap-3 rounded-lg border border-steel bg-surface2 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              create('/shelves', { ...shelfForm, capacity: Number(shelfForm.capacity) }, t('admin.shelfAdded'),
                () => setShelfForm({ ...shelfForm, code: '' }));
            }}
          >
            <h3 className="font-bold">{t('admin.newShelf')}</h3>
            <Field label={t('admin.zone')}>
              <select className={inputCls} value={shelfForm.zoneId} onChange={(e) => setShelfForm({ ...shelfForm, zoneId: e.target.value })} required>
                <option value="">{t('admin.chooseZone')}</option>
                {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('admin.shelfCode')}>
                <input className={inputCls} value={shelfForm.code} onChange={(e) => setShelfForm({ ...shelfForm, code: e.target.value })} placeholder="A-03" required />
              </Field>
              <Field label={t('admin.capacity')}>
                <input className={inputCls} type="number" min="1" value={shelfForm.capacity} onChange={(e) => setShelfForm({ ...shelfForm, capacity: e.target.value })} required />
              </Field>
            </div>
            <Button type="submit">{t('admin.addShelf')}</Button>
          </form>
        </div>
      )}
    </Panel>
  );
}

/* ---------- Dziennik operacji ---------- */
const GROUPS = {
  ai: (r) => r.action.startsWith('AI_') || r.details?.via === 'ai' || ['ASSISTANT_QUESTION', 'RECOMMENDATIONS_EXPLAINED'].includes(r.action),
  orders: (r) => r.action.startsWith('ORDER_'),
  stock: (r) => r.action.startsWith('STOCK_') || r.action.startsWith('PRODUCT_'),
  users: (r) => r.action.startsWith('LOGIN') || r.action.startsWith('USER_'),
};

function AuditPanel({ call }) {
  const { t, errText } = useI18n();
  const [rows, setRows] = useState([]);
  const [group, setGroup] = useState('');
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(15);

  useEffect(() => {
    setError('');
    call('/audit').then(setRows).catch((err) => setError(errText(err)));
  }, [call, errText]);

  const short = (id) => `#${String(id || '').slice(0, 8).toUpperCase()}`;
  // Czytelny opis najczęstszych operacji; dla pozostałych skrócony JSON.
  function describe(r) {
    const d = r.details || {};
    switch (r.action) {
      case 'ORDER_STATUS_CHANGED': return `${short(r.entityId)}: ${t(`status.${d.from}`)} → ${t(`status.${d.to}`)}`;
      case 'ORDER_CREATED': return `${short(r.entityId)}${d.total != null ? ` · ${d.total} zł` : ''}`;
      case 'PRODUCT_UPDATED':
        if (d.price != null) return t('ad.dPrice', { v: d.price });
        if (d.name) return t('ad.dName', { v: d.name });
        break;
      case 'STOCK_RECEIPT': return `+${d.quantity} ${t('common.pcs')}`;
      case 'STOCK_MOVE': return `${d.quantity} ${t('common.pcs')}`;
      case 'LOGIN': return d.via === 'google' ? t('ad.dGoogle') : t('ad.dPassword');
      case 'AI_COMMAND_EXECUTED': return d.text || (d.types || []).join(', ');
      case 'REPORT_GENERATED': return d.type || '';
      default: break;
    }
    const rest = Object.entries(d).filter(([k]) => k !== 'via');
    return rest.length ? rest.map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ').slice(0, 120) : '';
  }

  const shown = group ? rows.filter(GROUPS[group]) : rows;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-[15px] font-bold">{t('ad.audit')}</h2>
        <Pills
          label={t('admin.actionType')}
          value={group}
          onChange={setGroup}
          options={[
            { value: '', label: t('common.all') },
            { value: 'ai', label: t('ad.gAi') },
            { value: 'orders', label: t('nav.orders') },
            { value: 'stock', label: t('nav.stock') },
            { value: 'users', label: t('ad.gUsers') },
          ]}
        />
      </div>
      <ErrorNote message={error} />
      {shown.length === 0 && !error ? (
        <p className="text-sm text-muted">{t('admin.auditEmpty')}</p>
      ) : (
        <div className={tableWrap}>
          <table className={tableCls}>
            <thead>
              <tr>
                <th scope="col">{t('stock.colTime')}</th>
                <th scope="col">{t('stock.colUser')}</th>
                <th scope="col">{t('admin.colAction')}</th>
                <th scope="col" className="w-[32%]">{t('admin.colDetails')}</th>
                <th scope="col">{t('ad.colSource')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{fmtStamp(r.createdAt)}</td>
                  <td>{r.userEmail || 'system'}</td>
                  <td className="text-xs font-semibold tracking-wide">{r.action}</td>
                  <td className="text-muted">{describe(r)}</td>
                  <td>{GROUPS.ai(r) ? <Chip tone="ai">AI</Chip> : <Chip tone="ac">{t('ad.manual')}</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > limit && (
        <Button variant="secondary" className="self-start" onClick={() => setLimit(limit + 30)}>{t('ad.more', { n: shown.length - limit })}</Button>
      )}
    </div>
  );
}

/* ---------- Baza wiedzy asystenta ---------- */
const EMPTY_DOC = { title: '', audience: 'ALL', lang: 'pl', content: '' };

function KnowledgePanel({ call, notify }) {
  const { t, errText, lang } = useI18n();
  const [docs, setDocs] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_DOC, lang });
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setDocs(await call('/assistant/knowledge'));
    } catch (err) {
      setError(errText(err));
    }
  }, [call, errText]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(e) {
    e.preventDefault();
    try {
      await call(editingId ? `/assistant/knowledge/${editingId}` : '/assistant/knowledge', {
        method: editingId ? 'PUT' : 'POST',
        body: form,
      });
      notify(editingId ? t('admin.docSaved') : t('admin.docAdded'));
      setForm({ ...EMPTY_DOC, lang });
      setEditingId(null);
      await load();
      return true;
    } catch (err) {
      notify(errText(err), 'error');
      return false;
    }
  }

  async function remove(d) {
    if (!window.confirm(t('admin.confirmDeleteDoc', { title: d.title }))) return;
    try {
      await call(`/assistant/knowledge/${d.id}`, { method: 'DELETE' });
      notify(t('admin.docDeleted'));
      await load();
    } catch (err) {
      notify(errText(err), 'error');
    }
  }

  const [open, setOpen] = useState(false);
  const [docLang, setDocLang] = useState(lang);
  const listed = docs.filter((d) => d.lang === docLang);
  const startEdit = (d) => { setEditingId(d.id); setForm({ title: d.title, audience: d.audience, lang: d.lang, content: d.content }); setOpen(true); };
  const close = () => { setEditingId(null); setForm({ ...EMPTY_DOC, lang }); setOpen(false); };

  return (
    <Panel
      title={t('ad.kb')}
      subtitle={t('ad.kbSub')}
      aside={<Button variant="secondary" className="!px-3 !py-2" onClick={() => (open ? close() : setOpen(true))}><Icon name={open ? 'close' : 'plus'} className="h-4 w-4" />{open ? t('op.hide') : t('ad.add')}</Button>}
    >
      <ErrorNote message={error} />
      {open && (
        <form onSubmit={async (e) => { if (await save(e)) setOpen(false); }} className="flex flex-col gap-3 rounded-md border border-steel bg-surface2 p-3.5">
          <b>{editingId ? t('admin.docEdit') : t('admin.docNew')}</b>
          <Field label={t('admin.docTitle')}>
            <input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label={t('admin.docAudience')}>
              <select className={inputCls} value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                <option value="ALL">{t('admin.audienceAll')}</option>
                <option value="STAFF">{t('admin.audienceStaff')}</option>
              </select>
            </Field>
            <Field label={t('admin.docLang')}>
              <select className={inputCls} value={form.lang} onChange={(e) => setForm({ ...form, lang: e.target.value })}>
                {LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </Field>
          </div>
          <Field label={t('admin.docContent')}>
            <textarea className={`${inputCls} h-28`} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required />
          </Field>
          <div className="flex gap-2">
            <Button type="submit">{t('admin.docSave')}</Button>
            <Button variant="secondary" onClick={close}>{t('admin.cancelEdit')}</Button>
          </div>
        </form>
      )}
      <div className="flex gap-1" role="group" aria-label={t('admin.docLang')}>
        {LANGS.map(([code, , short]) => {
          const n = docs.filter((d) => d.lang === code).length;
          return (
            <button key={code} type="button" aria-pressed={docLang === code} onClick={() => setDocLang(code)}
              className={`rounded-[7px] px-2 py-1 text-xs font-semibold ${docLang === code ? 'bg-pine-tint text-pine' : 'text-muted hover:text-ink'}`}>
              {short} <span className="opacity-70">{n}</span>
            </button>
          );
        })}
      </div>
      {listed.length === 0 && <p className="text-sm text-muted">{t('rp.noData')}</p>}
      {listed.map((d) => (
        <div key={d.id} className="group flex items-center gap-3">
          <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-surface2 text-pine"><Icon name="book" className="h-[18px] w-[18px]" /></span>
          <div className="min-w-0 flex-1">
            <b className="block truncate text-[13px]">{d.title}</b>
            <span className="block truncate text-[11.5px] text-muted">{d.content}</span>
          </div>
          <Chip tone={d.audience === 'STAFF' ? 'ac' : 'gd'}>{d.audience === 'STAFF' ? t('role.STAFF') : t('admin.everyone')}</Chip>
          <button type="button" className="rounded-md p-1 text-muted hover:text-ink" title={t('common.edit')} aria-label={`${t('common.edit')}: ${d.title}`} onClick={() => startEdit(d)}>
            <Icon name="edit" className="h-4 w-4" />
          </button>
          <button type="button" className="rounded-md p-1 text-muted hover:text-brick" title={t('common.delete')} aria-label={`${t('common.delete')}: ${d.title}`} onClick={() => remove(d)}>
            <Icon name="trash" className="h-4 w-4" />
          </button>
        </div>
      ))}
    </Panel>
  );
}

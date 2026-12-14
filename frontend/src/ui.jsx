import { useEffect, useState } from 'react';
import { LANGS, getLocale, useI18n } from './i18n/index.jsx';

export const fmtPrice = (n) =>
  new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'PLN' }).format(n);

export const fmtDate = (d) =>
  new Date(d).toLocaleString(getLocale(), { dateStyle: 'short', timeStyle: 'short' });

export const ROLES = ['CUSTOMER', 'STAFF', 'MANAGER'];

const STATUS_CLS = {
  NEW: 'bg-pine-tint text-pine',
  IN_PROGRESS: 'bg-signal-tint text-signal',
  READY: 'bg-ai-tint text-ai',
  COMPLETED: 'bg-good-tint text-good',
  CANCELLED: 'bg-brick-tint text-brick',
};

// „Chip” z makiety: zaokrąglona pigułka z tłem w odcieniu koloru.
export const chipCls = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold';

export function StatusChip({ status }) {
  const { t } = useI18n();
  return (
    <span className={`${chipCls} ${STATUS_CLS[status] || 'bg-steel text-ink'}`}>
      {t(`status.${status}`)}
    </span>
  );
}

export const inputCls =
  'h-[42px] w-full rounded-[10px] border border-steel bg-surface2 px-3.5 text-sm text-ink placeholder:text-muted focus:border-pine [textarea&]:h-auto [textarea&]:py-2.5';

const VARIANTS = {
  primary: 'border border-pine bg-pine text-onaccent hover:bg-pine-dark disabled:border-steel disabled:bg-steel disabled:text-muted',
  secondary: 'border border-steel bg-surface2 text-ink hover:border-muted/60 disabled:text-muted',
  ai: 'border border-ai bg-ai text-paper hover:opacity-90 disabled:opacity-50',
  danger: 'border border-brick/60 text-brick hover:bg-brick-tint disabled:opacity-50',
};

export function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export function Field({ label, children }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">{label}</span>
      {children}
    </label>
  );
}

export function ErrorNote({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-[10px] border border-brick/40 bg-brick-tint px-3 py-2 text-sm text-brick">
      {message}
    </p>
  );
}

export function Availability({ n }) {
  const { t } = useI18n();
  if (n === 0) {
    return <span className={`${chipCls} bg-brick-tint text-brick`}>{t('avail.out')}</span>;
  }
  if (n <= 10) {
    return <span className={`${chipCls} bg-signal-tint text-signal`}>{t('avail.low', { n })}</span>;
  }
  return <span className={`${chipCls} bg-good-tint text-good`}>{t('avail.ok', { n })}</span>;
}

// Karta KPI z makiety: ciemny kafelek, duża liczba, podpis w kolorze tonu (good | warn | bad | ai).
export function StatCard({ label, value, hint, tone }) {
  const color = { good: 'text-good', warn: 'text-signal', bad: 'text-brick', ai: 'text-ai' }[tone] || 'text-pine';
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-steel bg-surface p-5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`text-[28px] font-extrabold leading-tight tabular-nums ${tone === 'bad' || tone === 'warn' ? color : 'text-ink'}`}>{value}</p>
      {hint && <p className={`text-xs font-semibold ${color}`}>{hint}</p>}
    </div>
  );
}

// Przełącznik języka PL / EN / UA
export function LangSwitch({ className = '' }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t('lang.label')} className={`flex gap-0.5 rounded-[10px] border border-steel bg-surface p-[3px] ${className}`}>
      {LANGS.map(([code, name, short]) => (
        <button
          key={code}
          type="button"
          title={name}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
          className={`rounded-[7px] px-2 py-1.5 text-xs font-semibold ${
            lang === code ? 'bg-pine-tint text-pine' : 'text-muted hover:text-ink'
          }`}
        >
          {short}
        </button>
      ))}
    </div>
  );
}

const ICONS = {
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14z M21 21l-4.3-4.3',
  bell: 'M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9 M10 21a2 2 0 004 0',
  cart: 'M1 1h4l2.7 13.4a2 2 0 002 1.6h9.7a2 2 0 002-1.6L23 6H6 M8 21a1 1 0 102 0 1 1 0 10-2 0 M19 21a1 1 0 102 0 1 1 0 10-2 0',
  warehouse: 'M3 21V8l9-5 9 5v13 M7 21v-8h10v8 M7 17h10',
  chart: 'M3 3v18h18 M7 15l4-4 3 3 5-6',
  alert: 'M12 9v4 M12 17h.01 M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  tag: 'M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L2 12V2h10l8.6 8.6a2 2 0 010 2.8z M7 7h.01',
  move: 'M5 9l-3 3 3 3 M9 5l3-3 3 3 M15 19l-3 3-3-3 M19 9l3 3-3 3 M2 12h20 M12 2v20',
  download: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4 M7 10l5 5 5-5 M12 15V3',
  plus: 'M12 5v14 M5 12h14',
  check: 'M20 6L9 17l-5-5',
  book: 'M2 4h7a3 3 0 013 3v13a2 2 0 00-2-2H2z M22 4h-7a3 3 0 00-3 3v13a2 2 0 012-2h8z',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20z M12 6v6l4 2',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2 M5.5 5.1L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.5-6.9A2 2 0 0016.7 4H7.3a2 2 0 00-1.8 1.1z',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2 M12 11a4 4 0 100-8 4 4 0 000 8z',
  edit: 'M12 20h9 M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  trash: 'M3 6h18 M8 6V4h8v2 M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5V8z M3.3 7.5L12 12.5l8.7-5 M12 22V12.5',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  layers: 'M12 3l9 5-9 5-9-5 9-5z M3 13l9 5 9-5',
  file: 'M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z M14 3v5h5 M9 13h6M9 17h6',
  chat: 'M21 12a8 8 0 01-11.5 7.2L4 20l1-4.5A8 8 0 1121 12z',
  shield: 'M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6l8-3z M9 12l2 2 4-4',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z',
  wand: 'M15 4V2 M15 16v-2 M8 9h2 M20 9h2 M17.8 11.8L19 13 M17.8 6.2L19 5 M3 21l9-9 M12.2 6.2L11 5',
  close: 'M6 6l12 12M18 6L6 18',
  send: 'M22 2L11 13 M22 2l-7 20-4-9-9-4 20-7z',
  sun: 'M12 17a5 5 0 100-10 5 5 0 000 10z M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z',
  collapse: 'M11 17l-5-5 5-5 M18 17l-5-5 5-5',
  expand: 'M13 17l5-5-5-5 M6 17l5-5-5-5',
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4 M16 17l5-5-5-5 M21 12H9',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z M12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeOff: 'M17.9 17.9A10.1 10.1 0 0112 20c-7 0-11-8-11-8a18.5 18.5 0 015.1-5.9 M9.9 4.2A9.1 9.1 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.2 3.2 M14.1 14.1a3 3 0 11-4.2-4.2 M1 1l22 22',
};

export function Icon({ name, className = 'h-5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

// Zapisuje pobrany plik (np. PDF) na dysku użytkownika.
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ───────────── Bloki z makiety „Analytics Center” ─────────────

const TONE_TEXT = { ac: 'text-pine', ai: 'text-ai', wn: 'text-signal', bd: 'text-brick', gd: 'text-good', mu: 'text-muted' };
const TONE_CHIP = {
  ac: 'bg-pine-tint text-pine',
  ai: 'bg-ai-tint text-ai',
  wn: 'bg-signal-tint text-signal',
  bd: 'bg-brick-tint text-brick',
  gd: 'bg-good-tint text-good',
  mu: 'bg-surface2 text-muted',
};
const TONE_BAR = { ac: 'bg-pine', ai: 'bg-ai', wn: 'bg-signal', bd: 'bg-brick', gd: 'bg-good', mu: 'bg-muted' };
export const toneText = (tone) => TONE_TEXT[tone] || 'text-ink';
export const toneBar = (tone) => TONE_BAR[tone] || 'bg-pine';
export const toneChip = (tone) => TONE_CHIP[tone] || TONE_CHIP.mu;

export function Chip({ tone = 'mu', className = '', children, ...rest }) {
  return <span className={`${chipCls} ${toneChip(tone)} ${className}`} {...rest}>{children}</span>;
}

// Karta z nagłówkiem (tytuł, podtytuł, element po prawej).
export function Panel({ title, subtitle, aside, ai = false, className = '', bodyClass = 'gap-3.5', children, as: Tag = 'section', ...rest }) {
  return (
    <Tag {...rest} className={`flex min-w-0 flex-col rounded-lg border p-5 text-[13px] ${ai ? 'border-ai bg-ai-tint' : 'border-steel bg-surface'} ${bodyClass} ${className}`}>
      {(title || aside) && (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            {title && <h2 className="text-[15px] font-bold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </Tag>
  );
}

// Mini-wykres słupkowy (sparkline) – ostatni słupek pełny, reszta przygaszona.
export function Spark({ values = [], tone = 'ac', height = 26 }) {
  const max = Math.max(1, ...values);
  return (
    <span className={`flex shrink-0 items-end gap-[3px] ${toneText(tone)}`} style={{ height }} aria-hidden="true">
      {values.map((v, i) => (
        <i
          key={i}
          className={`block w-1.5 rounded-sm bg-current ${i === values.length - 1 ? '' : 'opacity-40'}`}
          style={{ height: Math.max(3, Math.round((v / max) * height)) }}
        />
      ))}
    </span>
  );
}

// Kafelek KPI: etykieta, duża wartość, podpis w kolorze tonu i opcjonalny sparkline.
export function Kpi({ label, value, delta, tone = 'ac', valueTone, spark }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-steel bg-surface p-5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="flex items-end gap-2.5">
        <div className="min-w-0 flex-1">
          <p className={`text-[28px] font-extrabold leading-tight tabular-nums ${valueTone ? toneText(valueTone) : ''}`}>{value}</p>
          {delta && <p className={`mt-1 text-xs font-semibold ${toneText(tone)}`}>{delta}</p>}
        </div>
        {spark && spark.length > 1 && <Spark values={spark} tone={tone} />}
      </div>
    </div>
  );
}

// Pasek zapełnienia/udziału (0–100).
export function Meter({ pct, tone = 'ac', className = '', thick = false }) {
  const w = Math.max(0, Math.min(100, pct || 0));
  return (
    <span className={`block min-w-12 flex-1 overflow-hidden rounded bg-steel ${thick ? 'h-2.5' : 'h-2'} ${className}`} aria-hidden="true">
      <i className={`block h-full rounded ${toneBar(tone)}`} style={{ width: `${w}%` }} />
    </span>
  );
}

// Filtry w kształcie pigułek.
export function Pills({ options, value, onChange, label }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition-colors ${
            value === o.value ? 'border-pine bg-pine-tint text-pine' : 'border-steel text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Wiersz listy: kwadracik z ikoną/kropka + dwie linie tekstu + element po prawej.
export function ListRow({ icon, tone = 'ac', dot = false, title, sub, aside }) {
  return (
    <div className="flex items-center gap-3">
      {dot ? (
        <span className={`h-2 w-2 shrink-0 rounded-full ${toneBar(tone)}`} />
      ) : icon ? (
        <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] ${toneChip(tone)}`}>
          {typeof icon === 'string' ? <Icon name={icon} className="h-[18px] w-[18px]" /> : icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <b className="block truncate text-[13px] font-bold">{title}</b>
        {sub && <span className="block truncate text-[11.5px] text-muted">{sub}</span>}
      </div>
      {aside}
    </div>
  );
}

// Komórka tabeli: nazwa pogrubiona + wyciszony podpis.
export function TwoLine({ title, sub }) {
  return (
    <div className="min-w-0">
      <b className="block text-[13.5px] font-bold">{title}</b>
      {sub && <span className="text-[11.5px] text-muted">{sub}</span>}
    </div>
  );
}

// Tabela w stylu makiety (zaokrąglona ramka, nagłówek w surface2).
export const tableWrap = 'overflow-x-auto rounded-lg border border-steel bg-surface';
export const tableCls = 'w-full text-[13px] [&_td]:border-t [&_td]:border-steel [&_td]:px-3 [&_td]:font-medium [&_th]:bg-surface2 [&_th]:px-3 [&_th]:text-left [&_th]:text-muted [&_td:first-child]:pl-5 [&_th:first-child]:pl-5';

// Zmiana procentowa względem poprzedniego okresu: { text, tone }.
export function deltaPct(cur, prev) {
  if (!prev) return cur ? { text: null, tone: 'gd' } : { text: null, tone: 'mu' };
  const d = ((cur - prev) / prev) * 100;
  const s = `${d >= 0 ? '+' : '−'}${Math.abs(d).toLocaleString(getLocale(), { maximumFractionDigits: 1 })}%`;
  return { text: s, tone: d >= 0 ? 'gd' : 'bd' };
}

export const getLocaleSafe = () => getLocale();
export const fmtNum = (n, digits = 0) => Number(n || 0).toLocaleString(getLocale(), { maximumFractionDigits: digits });

// Statystyki z /reports/overview (tylko pracownik i menedżer).
export function useOverview(call, days = 30, enabled = true, refresh = 0) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    call(`/reports/overview?days=${days}`).then((d) => alive && setData(d)).catch(() => alive && setData(null));
    return () => { alive = false; };
  }, [call, days, enabled, refresh]);
  return data;
}

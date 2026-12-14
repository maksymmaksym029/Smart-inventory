import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import pl from './pl.js';
import en from './en.js';
import uk from './uk.js';
import de from './de.js';

export const LANGS = [
  ['pl', 'Polski', 'PL'],
  ['en', 'English', 'EN'],
  ['uk', 'Українська', 'UA'],
  ['de', 'Deutsch', 'DE'],
];

const DICTS = { pl, en, uk, de };
const LOCALES = { pl: 'pl-PL', en: 'en-GB', uk: 'uk-UA', de: 'de-DE' };

function readInitial() {
  try {
    const saved = localStorage.getItem('lang');
    if (DICTS[saved]) return saved;
  } catch {
    /* brak dostępu do localStorage */
  }
  const fromBrowser = (navigator.language || 'pl').slice(0, 2);
  return DICTS[fromBrowser] ? fromBrowser : 'pl';
}

// Aktualny język trzymamy też poza Reactem, żeby korzystały z niego api.js i formatowanie dat/cen.
let current = readInitial();
export const getLang = () => current;
export const getLocale = () => LOCALES[current];

export function translate(key, params) {
  let text = DICTS[current][key] ?? pl[key] ?? key;
  if (params) text = text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
  return text;
}

// Tekst błędu z API: po polsku pokazujemy komunikat serwera, w innych językach tłumaczymy po kodzie błędu.
export function errorText(err) {
  if (!err) return '';
  if (err.code === 'NETWORK') return err.message;
  if (err.code === 'INSUFFICIENT_STOCK' && err.details && err.details.name) {
    return translate('err.INSUFFICIENT_STOCK_DETAIL', err.details);
  }
  if (current === 'pl') return err.message;
  return DICTS[current][`err.${err.code}`] ?? translate('err.GENERIC');
}

const Ctx = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(current);

  const setLang = useCallback((code) => {
    current = code;
    try {
      localStorage.setItem('lang', code);
    } catch {
      /* ignorujemy */
    }
    setLangState(code);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // zależność od lang sprawia, że komponenty przerysowują się po zmianie języka
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const t = useCallback((key, params) => translate(key, params), [lang]);
  const value = useMemo(() => ({ lang, setLang, t, errText: errorText }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);

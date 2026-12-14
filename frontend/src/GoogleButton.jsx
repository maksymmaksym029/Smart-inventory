import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useI18n } from './i18n/index.jsx';

// Przycisk "Zaloguj przez Google" (Google Identity Services). Pojawia się tylko, gdy backend ma GOOGLE_CLIENT_ID.
// Język przycisku wybiera Google na podstawie parametru ?hl= skryptu, dlatego przy zmianie języka
// strony ładujemy skrypt od nowa.
export default function GoogleButton({ onLogin, onError }) {
  const { t, lang } = useI18n();
  const box = useRef(null);
  const [clientId, setClientId] = useState(null);
  const handlers = useRef({ onLogin, onError });
  handlers.current = { onLogin, onError };

  useEffect(() => {
    api('/auth/config').then((c) => setClientId(c.googleClientId)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!clientId) return undefined;
    let cancelled = false;

    document.getElementById('gsi-client')?.remove();
    try { delete window.google; } catch { window.google = undefined; }

    const script = document.createElement('script');
    script.id = 'gsi-client';
    script.src = `https://accounts.google.com/gsi/client?hl=${lang}`;
    script.async = true;
    script.onload = () => {
      if (cancelled || !window.google?.accounts?.id || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          try {
            const data = await api('/auth/google', { method: 'POST', body: { credential } });
            handlers.current.onLogin({ token: data.token, user: data.user });
          } catch (err) {
            handlers.current.onError(err);
          }
        },
      });
      box.current.innerHTML = '';
      window.google.accounts.id.renderButton(box.current, {
        theme: 'outline', size: 'large', width: 384, text: 'signin_with', locale: lang,
      });
    };
    document.head.appendChild(script);
    return () => { cancelled = true; };
  }, [clientId, lang]);

  if (!clientId) return null;
  return (
    <div>
      <p className="mb-2 text-center text-xs text-muted">{t('login.or')}</p>
      <div ref={box} className="flex justify-center" />
    </div>
  );
}

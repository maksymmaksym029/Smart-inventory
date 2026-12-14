import { useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n/index.jsx';
import GoogleButton from '../GoogleButton.jsx';
import LoginSlider from '../LoginSlider.jsx';
import { Button, ErrorNote, Icon, LangSwitch, inputCls } from '../ui.jsx';

// Pola logowania z makiety: wyższe (48 px), etykieta zwykłym tekstem zamiast wersalików.
const loginInput = `${inputCls} !h-12 !rounded-md`;
function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[13px] font-medium">{label}</span>
      {children}
    </label>
  );
}

export default function LoginPage({ onLogin }) {
  const { t, errText } = useI18n();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = mode === 'login' ? { email, password } : { email, password, fullName };
      const data = await api(mode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body });
      onLogin({ token: data.token, user: data.user });
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative grid min-h-screen md:grid-cols-[2fr_3fr]">
      <div className="absolute right-4 top-4 z-10">
        <LangSwitch />
      </div>
      <aside className="relative hidden min-h-screen border-r border-steel bg-surface md:block">
        <LoginSlider />
        <div className="pointer-events-none absolute left-8 top-8 flex items-center gap-3 text-white md:left-12 md:top-10">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#25324D] bg-[#111A2D]/80 backdrop-blur">
            <Icon name="pulse" />
          </span>
          <p className="text-lg font-semibold">Smart Inventory</p>
        </div>
      </aside>

      <main className="flex items-center justify-center p-6 md:p-12">
        <form onSubmit={submit} className="w-full max-w-[384px] space-y-4">
          <h2 className="mb-1 text-xl font-bold">{mode === 'login' ? t('login.title') : t('login.registerTitle')}</h2>
          <ErrorNote message={error} />
          {mode === 'register' && (
            <Field label={t('login.fullName')}>
              <input className={loginInput} value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" />
            </Field>
          )}
          <Field label={t('login.email')}>
            <input className={loginInput} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </Field>
          <Field label={t('login.password')}>
            <div className="relative">
              <input
                className={`${loginInput} !pr-12`}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'register' ? 8 : undefined}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-md text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine/60"
                aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                title={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                aria-pressed={showPassword}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} className="h-[18px] w-[18px]" />
              </button>
            </div>
            {mode === 'register' && <span className="mt-1 block text-xs text-muted">{t('login.passwordHint')}</span>}
          </Field>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? t('common.wait') : mode === 'login' ? t('login.submit') : t('login.registerSubmit')}
          </Button>
          {mode === 'login' && <GoogleButton onLogin={onLogin} onError={(err) => setError(errText(err))} />}
          <p className="text-sm text-muted">
            {mode === 'login' ? t('login.noAccount') : t('login.haveAccount')}{' '}
            <button
              type="button"
              className="font-medium text-pine underline"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
              }}
            >
              {mode === 'login' ? t('login.switchToRegister') : t('login.switchToLogin')}
            </button>
          </p>

        </form>
      </main>
    </div>
  );
}

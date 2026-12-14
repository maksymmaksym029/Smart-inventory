import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useI18n } from './i18n/index.jsx';
import { Chip, Icon, LangSwitch } from './ui.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import StockPage from './pages/StockPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import RecommendationsPage from './pages/RecommendationsPage.jsx';
import AiCommandsPage from './pages/AiCommandsPage.jsx';
import AssistantWidget from './AssistantWidget.jsx';
import AdminPage from './pages/AdminPage.jsx';

const TABS = {
  CUSTOMER: ['products', 'recommendations', 'orders'],
  STAFF: ['products', 'orders', 'stock', 'recommendations', 'ai', 'reports'],
  MANAGER: ['products', 'orders', 'stock', 'recommendations', 'ai', 'reports', 'admin'],
};

const NAV_ICON = { products: 'box', orders: 'cart', stock: 'warehouse', reports: 'chart', assistant: 'chat', recommendations: 'spark', ai: 'wand', admin: 'shield' };

// „gemini-3.8-flash” → „Gemini”, „gpt-4o-mini” → „OpenAI”
function llmName(model) {
  if (/^gemini/i.test(model)) return 'Gemini';
  if (/^(gpt|o\d)/i.test(model)) return 'OpenAI';
  if (/^claude/i.test(model)) return 'Claude';
  return 'AI';
}

function readSession() {
  try {
    return JSON.parse(localStorage.getItem('session') || 'null');
  } catch {
    return null;
  }
}

export default function App() {
  const { t } = useI18n();
  const [session, setSession] = useState(readSession);
  const [view, setView] = useState('products');
  const [cart, setCart] = useState({}); // productId -> { product, quantity }
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar') === 'collapsed');
  const [config, setConfig] = useState({});

  useEffect(() => {
    api('/auth/config').then(setConfig).catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('sidebar', collapsed ? 'collapsed' : 'open');
  }, [collapsed]);

  const logout = useCallback(() => {
    localStorage.removeItem('session');
    setSession(null);
    setCart({});
  }, []);

  const login = (s) => {
    localStorage.setItem('session', JSON.stringify(s));
    setSession(s);
    setView('products');
  };

  const notify = useCallback((message, tone = 'ok') => setToast({ message, tone }), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Wywołanie API z tokenem; wygasła sesja (401) wylogowuje użytkownika.
  const call = useCallback(
    (path, opts = {}) =>
      api(path, { ...opts, token: session?.token }).catch((err) => {
        if (err.status === 401) logout();
        throw err;
      }),
    [session?.token, logout]
  );

  if (!session) return <LoginPage onLogin={login} />;

  const { user } = session;
  const tabs = TABS[user.role];
  const cartCount = Object.values(cart).reduce((sum, l) => sum + l.quantity, 0);
  const sideBtn = 'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[13.5px] font-medium text-muted hover:bg-surface2 hover:text-ink';
  const ordersLabel = (id) => (id === 'orders' && user.role === 'CUSTOMER' ? t('nav.myOrders') : t(`nav.${id}`));
  const subtitle = t(user.role === 'CUSTOMER' && ['products', 'orders', 'recommendations'].includes(view) ? `sub.${view}Customer` : `sub.${view}`);
  const initial = (user.fullName || user.email || '?').trim().charAt(0).toUpperCase();

  return (
    <div className="flex min-h-screen">
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col gap-1.5 border-r border-steel bg-surface md:flex ${
          collapsed ? 'w-[72px] px-3 py-5' : 'w-[248px] px-4 py-5'
        }`}
      >
        <div className={`flex items-center gap-2.5 pb-[18px] ${collapsed ? 'justify-center' : ''}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-pine text-onaccent">
            <Icon name="box" />
          </span>
          {!collapsed && (
            <span className="leading-tight">
              <b className="block text-[15px] font-extrabold">Smart Inventory</b>
              <span className="text-[9px] font-semibold tracking-[0.12em] text-muted">ANALYTICS CENTER</span>
            </span>
          )}
        </div>

        {!collapsed && <p className="px-3 pb-1 text-[10px] font-semibold tracking-[0.12em] text-muted">{t('nav.menu')}</p>}
        <nav aria-label={t('nav.aria')} className="flex-1 space-y-1.5 overflow-y-auto">
          {tabs.map((id) => (
            <button
              key={id}
              type="button"
              title={ordersLabel(id)}
              onClick={() => setView(id)}
              aria-current={view === id ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-[11px] text-[13.5px] ${collapsed ? 'justify-center' : ''} ${
                view === id ? 'bg-pine-tint font-bold text-pine' : 'font-medium text-muted hover:bg-surface2 hover:text-ink'
              }`}
            >
              <Icon name={NAV_ICON[id]} className="h-[18px] w-[18px]" />
              {!collapsed && <span>{ordersLabel(id)}</span>}
              {!collapsed && id === 'products' && user.role === 'CUSTOMER' && cartCount > 0 && (
                <span className="ml-auto rounded-full bg-pine px-2 py-0.5 text-xs font-semibold text-onaccent">
                  {cartCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="space-y-1">
          <button type="button" className={sideBtn} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title={t('theme.toggle')}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="h-[18px] w-[18px]" />
            {!collapsed && <span>{theme === 'dark' ? t('theme.light') : t('theme.dark')}</span>}
          </button>
          <button
            type="button"
            className={sideBtn}
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? t('menu.expand') : t('menu.collapse')}
          >
            <Icon name={collapsed ? 'expand' : 'collapse'} className="h-[18px] w-[18px]" />
            {!collapsed && <span>{t('menu.collapse')}</span>}
          </button>
        </div>

        <div className={`mt-2 flex items-center gap-2.5 rounded-[14px] border border-steel bg-surface2 ${collapsed ? 'flex-col p-2' : 'p-3'}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ai-tint text-sm font-bold text-ai">{initial}</span>
          {!collapsed && (
            <span className="min-w-0 flex-1 leading-tight">
              <b className="block truncate text-[13px]">{user.fullName}</b>
              <span className="text-[11.5px] text-muted">{t(`role.${user.role}`)}</span>
            </span>
          )}
          <button
            type="button"
            onClick={logout}
            aria-label={t('common.logout')}
            title={t('common.logout')}
            className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-ink"
          >
            <Icon name="logout" className="h-4 w-4" />
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex min-h-14 items-center gap-3 border-b border-steel bg-paper/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur sm:gap-4 sm:px-7 md:min-h-[76px]">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-pine text-onaccent md:hidden">
            <Icon name="box" className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-extrabold sm:text-[22px] sm:leading-tight">{ordersLabel(view)}</h1>
            <p className="mt-0.5 truncate text-[13px] text-muted max-sm:hidden">{subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {config.demoData && <Chip tone="wn" className="max-lg:hidden">{t('top.demo')}</Chip>}
            {'llmModel' in config && (
              <Chip tone={config.llmModel ? 'gd' : 'mu'} className="max-lg:hidden" title={config.llmModel || undefined}>
                ● {config.llmModel ? t('top.aiOnline', { name: llmName(config.llmModel) }) : t('top.aiOffline')}
              </Chip>
            )}
            <LangSwitch className="max-sm:[&_button]:px-1.5" />
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={t('theme.toggle')}
              aria-label={t('theme.toggle')}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-steel bg-surface hover:bg-surface2 md:hidden"
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label={t('common.logout')}
              title={t('common.logout')}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-steel bg-surface hover:bg-surface2 md:hidden"
            >
              <Icon name="logout" className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="w-full max-w-[1600px] min-w-0 flex-1 p-3 pb-24 sm:p-7 md:pb-7">
          {view === 'products' && (
            <ProductsPage call={call} session={session} cart={cart} setCart={setCart} notify={notify} goTo={setView} />
          )}
          {view === 'orders' && <OrdersPage call={call} session={session} notify={notify} goTo={setView} />}
          {view === 'stock' && user.role !== 'CUSTOMER' && <StockPage call={call} notify={notify} />}
          {view === 'reports' && user.role !== 'CUSTOMER' && <ReportsPage call={call} session={session} notify={notify} />}
          {view === 'ai' && user.role !== 'CUSTOMER' && <AiCommandsPage call={call} session={session} notify={notify} goTo={setView} llmModel={config.llmModel} />}
          {view === 'recommendations' && (
            <RecommendationsPage call={call} session={session} cart={cart} setCart={setCart} notify={notify} goTo={setView} />
          )}
          {view === 'admin' && user.role === 'MANAGER' && <AdminPage call={call} session={session} notify={notify} />}
        </main>
      </div>

      <nav
        aria-label={t('nav.aria')}
        className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t border-steel bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {tabs.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            aria-current={view === id ? 'page' : undefined}
            className={`relative flex min-w-[4.25rem] flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium leading-tight ${
              view === id ? 'font-bold text-pine' : 'text-muted'
            }`}
          >
            <span className={`flex h-7 w-12 items-center justify-center rounded-full ${view === id ? 'bg-pine-tint' : ''}`}>
              <Icon name={NAV_ICON[id]} />
            </span>
            <span className="max-w-full truncate">{ordersLabel(id)}</span>
            {id === 'products' && user.role === 'CUSTOMER' && cartCount > 0 && (
              <span className="absolute right-3 top-1 rounded-full bg-pine px-1.5 text-[10px] font-semibold text-onaccent">{cartCount}</span>
            )}
          </button>
        ))}
      </nav>

      <AssistantWidget call={call} session={session} cart={cart} setCart={setCart} notify={notify} goTo={setView} view={view} />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 left-3 right-3 z-20 rounded-md border px-4 py-3 text-sm font-medium shadow-lg md:bottom-4 ${collapsed ? 'md:left-[88px]' : 'md:left-[264px]'} md:right-auto md:max-w-sm ${
            toast.tone === 'error' ? 'border-brick/40 bg-brick-tint text-brick' : 'border-pine/40 bg-pine-tint text-pine'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

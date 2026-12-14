// Ustawienia widoku zakładki Zamówienia (zapisywane w przeglądarce użytkownika).
// Zmienia je zarówno zakładka "Centrum AI", jak i sama strona zamówień.
export const DEFAULT_VIEW = {
  columns: { customer: true, date: true, items: true, total: true, status: true },
  status: null, // null = wszystkie statusy
  sort: 'newest',
  compact: false,
};

const KEY = 'ordersView';

export function loadView() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    return { ...DEFAULT_VIEW, ...saved, columns: { ...DEFAULT_VIEW.columns, ...(saved?.columns || {}) } };
  } catch {
    return DEFAULT_VIEW;
  }
}

export function applyViewPatch(patch) {
  const next = patch.reset
    ? DEFAULT_VIEW
    : { ...loadView(), ...patch, columns: { ...loadView().columns, ...(patch.columns || {}) } };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('ordersview'));
  } catch { /* brak dostępu do pamięci przeglądarki: widok zmieni się tylko do odświeżenia */ }
  return next;
}

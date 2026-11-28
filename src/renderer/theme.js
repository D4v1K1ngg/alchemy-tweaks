// Tema claro/escuro: aplica o salvo antes da pintura (script no <head>) e persiste a escolha.
const Theme = (() => {
  const KEY = 'alchemy-theme';
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const apply = t => document.documentElement.setAttribute('data-theme', t);
  let cur = read() || 'light';
  apply(cur);
  return {
    current: () => cur,
    toggle() { cur = cur === 'light' ? 'dark' : 'light'; apply(cur); try { localStorage.setItem(KEY, cur); } catch {} },
  };
})();

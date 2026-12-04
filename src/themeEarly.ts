import { applyTheme, resolveTheme } from './theme.js';

const root = document.documentElement;
try {
  const saved = localStorage.getItem('stashgifs-settings');
  if (saved) applyTheme(resolveTheme(JSON.parse(saved)), root);
} catch { /* ignore */ }
root.style.visibility = 'visible';

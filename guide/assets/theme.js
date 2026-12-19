try {
  const saved = localStorage.getItem('guide-theme');
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = saved || system;
} catch { document.documentElement.dataset.theme = 'light'; }

// Applies the saved theme before first paint (external file so the strict CSP needs no inline script).
(function () {
  try {
    var t = localStorage.getItem('linkforge-theme') || 'Dark';
    var dark = t === 'System' ? window.matchMedia('(prefers-color-scheme: dark)').matches : t !== 'Light';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.navCompact = localStorage.getItem('linkforge-compact-nav') === 'true' ? 'true' : 'false';
  } catch (e) { document.documentElement.dataset.theme = 'dark'; }
})();

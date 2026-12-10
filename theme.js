(function() {
  try {
    if (window.location.protocol.startsWith('http') && window.location.pathname.endsWith('/index.html')) {
      const cleanPath = window.location.pathname.slice(0, -10) || '/';
      window.history.replaceState(null, '', cleanPath + window.location.search + window.location.hash);
    }
  } catch (err) {
    console.debug('[Theme] Path normalization skipped:', err.message);
  }

  try {
    const saved = localStorage.getItem('theme');
    if (saved === 'light') {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.documentElement.style.colorScheme = 'light';
    } else {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    }
  } catch (err) {
    console.debug('[Theme] Storage unavailable:', err.message);
  }

  // Upgrade non-blocking Google Fonts stylesheet once parsed
  document.addEventListener('DOMContentLoaded', () => {
    const gf = document.getElementById('gfonts-css');
    if (gf && gf.media === 'print') gf.media = 'all';
  });
})();

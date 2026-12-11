document.getElementById('project-theme-toggle')?.addEventListener('click', () => {
  const root = document.documentElement;
  const theme = root.classList.contains('dark') ? 'light' : 'dark';
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  root.style.colorScheme = theme;
  try { localStorage.setItem('theme', theme); } catch (err) { console.debug('[Project] storage blocked:', err.message); }
});

// Use clean URLs on web servers while preserving static HTML local file compatibility
if (window.location.protocol.startsWith('http')) {
  document.querySelectorAll('a[href*="index.html"]').forEach(a => {
    const raw = a.getAttribute('href');
    if (raw) a.setAttribute('href', raw.replace('index.html', ''));
  });
}

// Anonymous first-party visit telemetry (strictly first-party, zero third-party tracking)
if (window.location.protocol.startsWith('http') && navigator.doNotTrack !== '1' && !/(?:github\.io|vercel\.app)$/.test(window.location.hostname)) {
  try {
    fetch('/api/visit', { method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(6000) })
      .catch((err) => { console.debug('[Visit] telemetry skipped:', err.message); });
  } catch (err) {
    console.debug('[Visit] fetch unavailable:', err.message);
  }
}

// 404 Diagnostic tracer & Navigation resilience
(function() {
  const badPathEl = document.getElementById('bad-path');
  if (badPathEl) {
    try {
      const p = window.location.pathname;
      if (p && p !== '/404.html' && p !== '/404') {
        badPathEl.textContent = ' ' + p;
      }
    } catch (err) {
      console.debug('[404] path read failed:', err.message);
    }
  }

  if (document.querySelector('.diagnostic-panel')) {
    const isGh = window.location.hostname.endsWith('github.io') && window.location.pathname.includes('/Harshith-Padakanti/');
    const isFile = window.location.protocol === 'file:';
    const basePath = isGh ? '/Harshith-Padakanti/' : (isFile ? 'index.html' : '/');

    // Relative links already include index.html for file:// usage and are
    // rewritten to clean paths on http, so no click interception is needed.

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey) return;
      const ownerStudio = document.getElementById('owner-studio');
      if (ownerStudio && !ownerStudio.hidden) return;
      const routes = {
        '1': basePath,
        'h': basePath,
        'H': basePath,
        '2': (isFile ? 'projects/grindlens.html' : (isGh ? '/Harshith-Padakanti' : '') + '/projects/grindlens.html'),
        '3': (isFile ? 'projects/openchat.html' : (isGh ? '/Harshith-Padakanti' : '') + '/projects/openchat.html'),
        '4': (isFile ? 'projects/discord.html' : (isGh ? '/Harshith-Padakanti' : '') + '/projects/discord.html'),
        '5': (isFile ? 'projects/deadpacket.html' : (isGh ? '/Harshith-Padakanti' : '') + '/projects/deadpacket.html')
      };
      if (routes[e.key]) {
        window.location.href = routes[e.key];
      }
    });
  }
})();



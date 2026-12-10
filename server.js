const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { securityHeaders } = require('./security');
const ROOT = __dirname;
const DB_FILE = path.resolve(process.env.VISITORS_DB_PATH || path.join(ROOT, 'data', 'visitors.json'));
const visitorStore = { totalUnique: 0, visitors: {} };
let storeAvailable = !process.env.VERCEL;
function loadStore() {
  try {
    if (!fs.existsSync(DB_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!Number.isSafeInteger(parsed.totalUnique) || parsed.totalUnique < 0 ||
        !parsed.visitors || Array.isArray(parsed.visitors) || typeof parsed.visitors !== 'object' ||
        Object.keys(parsed.visitors).some(key => !/^[a-f0-9]{64}$/.test(key))) throw new Error('Invalid visitor store');
    Object.assign(visitorStore, parsed);
  } catch (err) {
    storeAvailable = false;
    console.error('[Visitors] Store unavailable:', err.message);
  }
}
function saveStore() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const temporary = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(visitorStore, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, DB_FILE);
}
loadStore();
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function parseCookies(req) {
  const cookies = Object.create(null);
  for (const item of (req.headers.cookie || '').split(';')) {
    const equals = item.indexOf('=');
    if (equals < 1) continue;
    try { cookies[item.slice(0, equals).trim()] = decodeURIComponent(item.slice(equals + 1).trim()); }
    catch { /* Ignore malformed cookies. */ }
  }
  return cookies;
}
const isValidToken = token => typeof token === 'string' &&
  (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token) || /^[0-9a-f]{16,64}$/i.test(token));
// Forwarded IPs require explicit trust in the operator's reverse proxy.
const rateLimits = new Map();
function rateLimited(req) {
  const address = process.env.TRUST_PROXY === '1'
    ? String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim()
    : req.socket?.remoteAddress || 'unknown';
  const key = crypto.createHash('sha256').update(address).digest('hex');
  const now = Date.now();
  for (const [id, record] of rateLimits) if (record.until <= now) rateLimits.delete(id);
  let record = rateLimits.get(key);
  if (!record) {
    if (rateLimits.size >= 10000) return true;
    record = { count: 0, until: now + 60000 };
    rateLimits.set(key, record);
  }
  return ++record.count > 30;
}
function handleVisitRequest(req, res) {
  for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value);
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { success: false, error: 'Method not allowed' });
  }
  // Serverless local files cannot provide an accurate shared count.
  if (!storeAvailable) return json(res, 503, { success: false, error: 'Visitor count unavailable' });
  if (req.method === 'GET') return json(res, 200, { success: true, count: visitorStore.totalUnique });
  if (req.headers['sec-fetch-site'] === 'cross-site') return json(res, 403, { success: false });
  if (req.headers.origin) {
    try {
      const origin = new URL(req.headers.origin);
      if (!['http:', 'https:'].includes(origin.protocol) || origin.host !== req.headers.host) throw new Error();
    } catch { return json(res, 403, { success: false }); }
  }
  if (rateLimited(req)) {
    res.setHeader('Retry-After', '60');
    return json(res, 429, { success: false, error: 'Too many requests' });
  }
  let token = parseCookies(req).anon_vid || req.headers['x-visitor-id'];
  if (!isValidToken(token)) token = crypto.randomUUID();
  const id = crypto.createHash('sha256').update(token).digest('hex');
  const isNew = !Object.hasOwn(visitorStore.visitors, id);
  if (isNew) {
    visitorStore.visitors[id] = { firstSeen: new Date().toISOString(), visits: 1 };
    visitorStore.totalUnique++;
    try { saveStore(); }
    catch (err) {
      delete visitorStore.visitors[id];
      visitorStore.totalUnique--;
      console.error('[Visitors] Could not save:', err.message);
      return json(res, 503, { success: false, error: 'Visitor count unavailable' });
    }
  }
  const secure = req.socket?.encrypted || process.env.NODE_ENV === 'production' || process.env.VERCEL;
  res.setHeader('Set-Cookie', `anon_vid=${token}; Path=/; Max-Age=63072000; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`);
  return json(res, 200, { success: true, count: visitorStore.totalUnique, isNew });
}
const githubContributionsCache = { data: null, until: 0 };
async function handleGitHubContributions(req, res) {
  for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { success: false, error: 'Method not allowed' });
  }
  if (githubContributionsCache.data && Date.now() < githubContributionsCache.until) {
    return json(res, 200, githubContributionsCache.data);
  }
  try {
    const upstream = await fetch('https://github-contributions-api.jogruber.de/v4/Harshith1702?y=last', {
      headers: { 'Accept': 'application/json' }
    });
    if (!upstream.ok) throw new Error('Upstream unavailable');
    const payload = await upstream.json();
    const contributions = Array.isArray(payload.contributions)
      ? payload.contributions.map(item => ({ date: item.date, count: Number(item.count) || 0 }))
      : [];
    const data = {
      success: true,
      total: typeof payload.total?.lastYear === 'number' ? payload.total.lastYear : contributions.reduce((sum, item) => sum + item.count, 0),
      contributions
    };
    githubContributionsCache.data = data;
    githubContributionsCache.until = Date.now() + 3600000;
    return json(res, 200, data);
  } catch (err) {
    return json(res, 502, { success: false, error: 'GitHub contributions unavailable' });
  }
}
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8' };
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.svg', '.txt', '.xml', '.webmanifest']);
const staticCache = new Map();
const PROJECT_IDS = ['grindlens', 'rocketchat', 'openchat', 'discord', 'midnight', 'deadpacket', 'nptel', 'socialgraph', 'tracker'];
const PUBLIC_FILES = new Set(['index.html', '404.html', 'privacy.html', 'robots.txt', 'sitemap.xml', 'site.webmanifest', 'style.css', 'portfolio.css', 'reveal-fx.css', 'script.js', 'reveal-fx.js', 'theme.js', 'project-page.js', 'favicon.ico', 'llms.txt',
  'projects/index.html', 'experience/index.html', 'opensource/index.html',
  ...PROJECT_IDS.map(id => `projects/${id}.html`)]);
// Unknown, private, and malformed paths all show the same designed 404 page.
function notFound(req, res) {
  fs.readFile(path.join(ROOT, '404.html'), (error, body) => {
    if (error) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}
function requestHandler(req, res) {
  for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value);
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400); return res.end('Bad request'); }
  if (pathname === '/api/visit' || pathname === '/api/visit/count') {
    if (pathname.endsWith('/count') && req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return json(res, 405, { success: false });
    }
    return handleVisitRequest(req, res);
  }
  if (pathname === '/api/github/contributions') {
    handleGitHubContributions(req, res).catch(() => {
      try { json(res, 502, { success: false, error: 'GitHub contributions unavailable' }); } catch { /* response already sent */ }
    });
    return;
  }
  if (pathname === '/api/health' && req.method === 'GET') return json(res, 200, { status: 'ok' });
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    res.writeHead(405); return res.end('Method not allowed');
  }
  let relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (['growth', 'growth/'].includes(relative)) {
    res.writeHead(302, { 'Location': '/#growth' });
    return res.end();
  }
  if (['projects', 'projects/'].includes(relative)) {
    res.writeHead(302, { 'Location': '/#projects' });
    return res.end();
  }
  if (['experience', 'experience/'].includes(relative)) {
    res.writeHead(302, { 'Location': '/#experience' });
    return res.end();
  }
  if (['opensource', 'opensource/'].includes(relative)) {
    res.writeHead(302, { 'Location': '/#opensource' });
    return res.end();
  }
  if (PROJECT_IDS.some(id => relative === `projects/${id}`)) relative += '.html';
  const ext = path.extname(relative).toLowerCase();
  const allowed = PUBLIC_FILES.has(relative) ||
    (/^(img|fonts|cursor|video)\/[a-zA-Z0-9_./-]+$/.test(relative) && Boolean(MIME[ext]) &&
      !['.html', '.js', '.css'].includes(ext));
  const file = path.resolve(ROOT, relative);
  if (!allowed || relative.split(/[\\/]/).some(part => part.startsWith('.')) || !file.startsWith(ROOT + path.sep)) {
    return notFound(req, res);
  }
  fs.realpath(file, (error, real) => {
    if (error || !real.startsWith(ROOT + path.sep)) return notFound(req, res);
    fs.stat(real, (err, stat) => {
      if (err || !stat.isFile()) return notFound(req, res);
      const cacheControl = ext === '.html'
        ? 'no-cache'
        : ['.css', '.js'].includes(ext)
          ? 'public, max-age=3600, must-revalidate'
          : 'public, max-age=2592000, stale-while-revalidate=86400';
      const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { 'ETag': etag, 'Cache-Control': cacheControl, 'Vary': 'Accept-Encoding' });
        return res.end();
      }

      if (COMPRESSIBLE.has(ext) && stat.size <= 512 * 1024) {
        let entry = staticCache.get(real);
        if (!entry || entry.mtimeMs !== stat.mtimeMs || entry.size !== stat.size) {
          try {
            const raw = fs.readFileSync(real);
            entry = {
              mtimeMs: stat.mtimeMs,
              size: stat.size,
              raw,
              br: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }),
              gzip: zlib.gzipSync(raw, { level: 6 })
            };
            staticCache.set(real, entry);
          } catch (readErr) {
            console.warn('[Static] Cache read skipped:', readErr.message);
            return notFound(req, res);
          }
        }
        const ae = req.headers['accept-encoding'] || '';
        const enc = /\bbr\b/i.test(ae) ? 'br' : /\bgzip\b/i.test(ae) ? 'gzip' : null;
        const body = enc === 'br' ? entry.br : enc === 'gzip' ? entry.gzip : entry.raw;
        const headers = {
          'Content-Type': MIME[ext],
          'Content-Length': body.length,
          'ETag': etag,
          'Cache-Control': cacheControl,
          'Vary': 'Accept-Encoding'
        };
        if (enc) headers['Content-Encoding'] = enc;
        res.writeHead(200, headers);
        return res.end(req.method === 'HEAD' ? undefined : body);
      }

      res.writeHead(200, {
        'Content-Type': MIME[ext],
        'Content-Length': stat.size,
        'ETag': etag,
        'Cache-Control': cacheControl
      });
      if (req.method === 'HEAD') return res.end();
      const stream = fs.createReadStream(real);
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    });
  });
}
const server = http.createServer({ maxHeaderSize: 16384 }, requestHandler);
server.requestTimeout = 15000;
server.headersTimeout = 10000;
if (require.main === module) server.listen(process.env.PORT || 3000, () => console.log(`Archive: http://localhost:${process.env.PORT || 3000}`));
module.exports = { server, requestHandler, handleVisitRequest, visitorStore, loadStore, saveStore };

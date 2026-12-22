// ESM Live Voting - Anonymous repeat voting with separate public screen/admin dashboard.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT || 3000);
const PASS = process.env.ADMIN_PASS || 'admin123';
const STORE = process.env.STORAGE_DIR || __dirname;
const DATA = path.join(STORE, 'data.json');
const UP = path.join(STORE, 'uploads');
const PUB = __dirname;

// Resolve public assets even if a repository upload accidentally nests the
// application folder one level below the Render working directory.
function resolvePublicAsset(relativePath) {
  const safe = String(relativePath || '').replace(/\\/g, '/').split('/').filter(part => part && part !== '.' && part !== '..');
  const candidates = [path.join(PUB, ...safe), path.join(process.cwd(), ...safe)];
  for (const base of [PUB, process.cwd()]) {
    try {
      for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name === 'uploads') continue;
        candidates.push(path.join(base, entry.name, ...safe));
      }
    } catch (_) {}
  }
  for (const candidate of candidates) {
    try { if (fs.statSync(candidate).isFile()) return candidate; } catch (_) {}
  }
  return candidates[0];
}
fs.mkdirSync(STORE, { recursive: true });
fs.mkdirSync(UP, { recursive: true });

const defaultCfg = () => ({
  title: 'ESM ANNUAL DINNER 2026',
  subtitle: 'ROCK AND ROLL(S) • LIVE VOTING',
  open: true,
  kingTitle: 'KING GRAND PRIX',
  queenTitle: 'QUEEN GRAND PRIX',
  raceTarget: 50,
  logo: '',
  king: [
    { n: 'Candidate King 1', e: '🤴' },
    { n: 'Candidate King 2', e: '🦁' },
    { n: 'Candidate King 3', e: '🔥' },
    { n: 'Candidate King 4', e: '⚡' }
  ],
  queen: [
    { n: 'Candidate Queen 1', e: '👸' },
    { n: 'Candidate Queen 2', e: '🦄' },
    { n: 'Candidate Queen 3', e: '🌹' },
    { n: 'Candidate Queen 4', e: '🦋' }
  ]
});

let S = { cfg: defaultCfg(), votes: [], round: 0, lastVoteAt: 0 };
try {
  const old = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  if (old && old.cfg) S.cfg = { ...defaultCfg(), ...old.cfg };
  S.round = Number(old.round || 0);
  S.lastVoteAt = Number(old.lastVoteAt || 0);
  if (Array.isArray(old.votes)) {
    S.votes = old.votes.filter(v => v && Number.isInteger(v.king) && Number.isInteger(v.queen))
      .map(v => ({ id: v.id || crypto.randomUUID(), device: String(v.device || 'legacy'), king: v.king, queen: v.queen, at: v.at || Date.now() }));
  } else if (old.votes && typeof old.votes === 'object') {
    // Migrate the previous one-vote-per-cookie format into anonymous ballot records.
    S.votes = Object.entries(old.votes).map(([device, v]) => ({
      id: crypto.randomUUID(), device, king: Number(v.king), queen: Number(v.queen), at: Date.now()
    })).filter(v => Number.isInteger(v.king) && Number.isInteger(v.queen));
  }
} catch (_) {}

const save = () => { try { fs.writeFileSync(DATA, JSON.stringify(S, null, 2)); } catch (err) { console.error('Could not save voting data:', err); } };

function counts() {
  const c = { king: S.cfg.king.map(() => 0), queen: S.cfg.queen.map(() => 0) };
  for (const v of S.votes) {
    if (c.king[v.king] != null) c.king[v.king]++;
    if (c.queen[v.queen] != null) c.queen[v.queen]++;
  }
  return c;
}
function leadersFor(c, key) {
  const arr = c[key] || [];
  const max = Math.max(0, ...arr);
  return max > 0 ? arr.map((v, i) => v === max ? i : -1).filter(i => i >= 0) : [];
}
function publicView() {
  const c = counts();
  const positions = { king: [], queen: [] };
  const target = Math.max(1, Number(S.cfg.raceTarget || 50));
  for (const key of ['king', 'queen']) {
    positions[key] = c[key].map(v => Math.min(1, Math.max(0, v / target)));
  }
  return {
    cfg: S.cfg,
    round: S.round,
    lastVoteAt: S.lastVoteAt || 0,
    positions,
    leaders: { king: leadersFor(c, 'king'), queen: leadersFor(c, 'queen') }
  };
}
function adminView() {
  const c = counts();
  return {
    cfg: S.cfg,
    counts: c,
    total: S.votes.length,
    uniqueDevices: new Set(S.votes.map(v => v.device)).size,
    round: S.round,
    kingVotes: c.king.reduce((a, b) => a + b, 0),
    queenVotes: c.queen.reduce((a, b) => a + b, 0)
  };
}

const clients = new Set();
function push() {
  const payload = 'data: ' + JSON.stringify(publicView()) + '\n\n';
  for (const res of clients) {
    try { res.write(payload); } catch (_) { clients.delete(res); }
  }
}
setInterval(() => clients.forEach(res => { try { res.write(': ping\n\n'); } catch (_) { clients.delete(res); } }), 25000);

const body = req => new Promise(resolve => {
  let b = '';
  req.on('data', chunk => {
    b += chunk;
    if (b.length > 8e6) req.destroy();
  });
  req.on('end', () => {
    try { resolve(JSON.parse(b || '{}')); } catch (_) { resolve({}); }
  });
});
const json = (res, obj, status = 200) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg'
};
// Browser media players request byte ranges so they can start playback without
// downloading the entire audio file. Return proper 206 Partial Content responses.
function sendFile(req, res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const size = stat.size;
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const baseHeaders = {
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    };
    if (req.method === 'HEAD') {
      res.writeHead(200, { ...baseHeaders, 'Content-Length': size });
      return res.end();
    }
    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      let start, end;
      if (match[1] === '') {
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${size}` });
          return res.end();
        }
        start = Math.max(0, size - suffix); end = size - 1;
      } else {
        start = Number(match[1]);
        end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || end < start) {
        res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      res.writeHead(206, { ...baseHeaders, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}` });
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...baseHeaders, 'Content-Length': size });
    fs.createReadStream(filePath).pipe(res);
  });
}
function setDeviceCookie(req, res) {
  const match = (req.headers.cookie || '').match(/(?:^|; )d=([a-f0-9]{32})/);
  if (match) return match[1];
  const dev = crypto.randomBytes(16).toString('hex');
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', 'd=' + dev + '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax' + secure);
  return dev;
}
function authorized(req) { return req.headers['x-pass'] === PASS; }

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const p = url.pathname;
  const dev = setDeviceCookie(req, res);

  if (p === '/api/health' && req.method === 'GET') {
    const bikeAsset = resolvePublicAsset('bike-3d.webp');
    let bikeAssetExists = false;
    try { bikeAssetExists = fs.statSync(bikeAsset).isFile(); } catch (_) {}
    const fireworksFile = resolvePublicAsset('fireworks-grand-finale.wav');
    let fireworksFileExists = false, fireworksFileBytes = 0;
    try { const st = fs.statSync(fireworksFile); fireworksFileExists = st.isFile(); fireworksFileBytes = fireworksFileExists ? st.size : 0; } catch (_) {}
    return json(res, { ok: true, app: 'ESM Live Voting Grand Prix v10 - Original Fireworks', fireworksFileExists, fireworksFileBytes, bikeAssetExists, photoUploadDirectoryReady: fs.existsSync(UP) });
  }

  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
    res.write('data: ' + JSON.stringify(publicView()) + '\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (p === '/api/state' && req.method === 'GET') return json(res, publicView());
  if (p === '/api/info' && req.method === 'GET') {
    const ips = [];
    for (const links of Object.values(os.networkInterfaces())) for (const i of links || []) if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
    return json(res, { ips, port: PORT });
  }

  if (p === '/api/vote' && req.method === 'POST') {
    const b = await body(req);
    if (!S.cfg.open) return json(res, { error: 'closed' }, 403);
    if (!Number.isInteger(b.king) || !Number.isInteger(b.queen) || !S.cfg.king[b.king] || !S.cfg.queen[b.queen]) {
      return json(res, { error: 'bad' }, 400);
    }
   // One vote per browser in the current round.
if (S.votes.some(v => v.device === dev)) {
  return json(res, { error: 'already_voted' }, 409);
}
    S.lastVoteAt = Date.now();
    S.votes.push({ id: crypto.randomUUID(), device: dev, king: b.king, queen: b.queen, at: S.lastVoteAt });
    save();
    push();
    // Do not expose live vote totals to the guest-facing endpoint.
    return json(res, { ok: 1 });
  }

  if (p.startsWith('/api/admin/')) {
    if (!authorized(req)) return json(res, { error: 'auth' }, 401);
    if (p === '/api/admin/state' && req.method === 'GET') return json(res, adminView());
    if (req.method === 'POST') {
      const b = await body(req);
      const action = p.slice('/api/admin/'.length);
      if (action === 'cfg') {
        const cleanCandidates = x => (Array.isArray(x) ? x : []).slice(0, 16).map(c => ({
          n: String(c.n || '').trim().slice(0, 80),
          e: String(c.e || '').slice(0, 8),
          p: /^[a-f0-9]{16}\.(jpg|png|webp)$/.test(c.p || '') ? c.p : undefined
        })).filter(c => c.n);
        const previous = S.cfg;
        const nextCfg = {
          ...previous,
          title: String(b.title || '').trim().slice(0, 100) || previous.title,
          subtitle: String(b.subtitle || '').trim().slice(0, 140),
          kingTitle: String(b.kingTitle || '').trim().slice(0, 60) || 'KING GRAND PRIX',
          queenTitle: String(b.queenTitle || '').trim().slice(0, 60) || 'QUEEN GRAND PRIX',
          raceTarget: Number.isFinite(Number(b.raceTarget)) ? Math.min(100000, Math.max(1, Math.round(Number(b.raceTarget)))) : Number(previous.raceTarget || 50),
          logo: typeof b.logo === 'string' && /^[a-f0-9]{16}\.(jpg|png|webp)$/.test(b.logo) ? b.logo : (b.logo === '' ? '' : (previous.logo || '')),
          king: cleanCandidates(b.king),
          queen: cleanCandidates(b.queen)
        };
        if (!nextCfg.king.length || !nextCfg.queen.length) return json(res, { error: 'Sekurang-kurangnya seorang calon bagi King dan Queen diperlukan.' }, 400);
        S.cfg = nextCfg;
      } else if (action === 'open') {
        S.cfg.open = !!b.open;
      } else if (action === 'reset') {
        S.votes = [];
        S.round = (S.round || 0) + 1;
      } else if (action === 'photo') {
        const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.data || '');
        if (!match) return json(res, { error: 'Format gambar mesti JPEG, PNG atau WebP.' }, 400);
        const ext = match[1] === 'png' ? 'png' : (match[1] === 'webp' ? 'webp' : 'jpg');
        const id = crypto.randomBytes(8).toString('hex') + '.' + ext;
        fs.writeFileSync(path.join(UP, id), Buffer.from(match[2], 'base64'));
        return json(res, { p: id });
      } else {
        return json(res, { error: 'unknown action' }, 404);
      }
      save();
      push();
      return json(res, { ok: 1 });
    }
  }

  if (/^\/uploads\/[a-f0-9]{16}\.(jpg|png|webp)$/.test(p)) return sendFile(req, res, path.join(UP, path.basename(p)));
  if (p === '/logo.webp') return sendFile(req, res, resolvePublicAsset('logo.webp'));
if (/^\/(winner-fireworks|voting-rock-background|winner-audience-applause|vtwin-engine-loop)\.mp3$/.test(p)) return sendFile(req, res, resolvePublicAsset(p.slice(1)));
  if (p === '/fireworks-grand-finale.wav') return sendFile(req, res, resolvePublicAsset('fireworks-grand-finale.wav'));
  if (/^\/audio\/[a-z0-9-]+\.(wav|mp3|ogg)$/.test(p)) return sendFile(req, res, resolvePublicAsset(p.slice(1)));

  const routes = {
    // The public Render URL opens the projector screen by default.
    // Guests reach the ballot only through the QR code at /vote.
    '/': 'screen.html', '/screen': 'screen.html', '/vote': 'vote.html', '/admin': 'admin.html',
    '/style.css': 'style.css', '/harley.js': 'harley.js', '/bike-3d.webp': 'bike-3d.webp'
  };
  const f = routes[p];
  if (f) return sendFile(req, res, resolvePublicAsset(f));
  res.writeHead(404); res.end('Not found');
}).listen(PORT, '0.0.0.0', () => {
  console.log('\n==============================================');
  console.log('🏁 ESM LIVE VOTING SERVER');
  console.log('Projector    : http://localhost:' + PORT + '/');
  console.log('Guest voting : http://localhost:' + PORT + '/vote');
  console.log('Admin        : http://localhost:' + PORT + '/admin');
  console.log('Admin pass   : ' + PASS);
  for (const links of Object.values(os.networkInterfaces())) for (const i of links || []) if (i.family === 'IPv4' && !i.internal) console.log('LAN screen   : http://' + i.address + ':' + PORT + '/');
  for (const links of Object.values(os.networkInterfaces())) for (const i of links || []) if (i.family === 'IPv4' && !i.internal) console.log('LAN voting   : http://' + i.address + ':' + PORT + '/vote');
  console.log('==============================================\n');
});

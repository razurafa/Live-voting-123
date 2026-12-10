// Live voting Harley Davidson Race server - zero external npm dependencies. Run: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const PORT = process.env.PORT || 3000, PASS = process.env.ADMIN_PASS || 'admin123';
const DATA = path.join(__dirname, 'data.json'), UP = path.join(__dirname, 'uploads'), PUB = __dirname;
fs.mkdirSync(UP, { recursive: true });

let S = {
  cfg: {
    title: 'Annual Dinner 2026 - Harley Grand Prix',
    open: true,
    king: [
      { n: 'Ahmad', e: '🤴' },
      { n: 'Faiz', e: '🦁' },
      { n: 'Hakim', e: '🔥' },
      { n: 'Zack', e: '⚡' }
    ],
    queen: [
      { n: 'Aina', e: '👸' },
      { n: 'Sarah', e: '🦄' },
      { n: 'Nurul', e: '🌹' },
      { n: 'Mira', e: '🦋' }
    ]
  },
  votes: {}
};

try {
  S = JSON.parse(fs.readFileSync(DATA, 'utf8'));
} catch (e) {}

const save = () => fs.writeFile(DATA, JSON.stringify(S), () => {});

const view = () => {
  const c = { king: S.cfg.king.map(() => 0), queen: S.cfg.queen.map(() => 0) };
  let t = 0;
  for (const v of Object.values(S.votes)) {
    t++;
    if (c.king[v.king] != null) c.king[v.king]++;
    if (c.queen[v.queen] != null) c.queen[v.queen]++;
  }
  return { cfg: S.cfg, counts: c, total: t, round: S.round || 0 };
};

const clients = new Set();
const push = () => {
  const d = 'data: ' + JSON.stringify(view()) + '\n\n';
  clients.forEach(r => r.write(d));
};
setInterval(() => clients.forEach(r => r.write(':\n\n')), 25000);

const body = req => new Promise(ok => {
  let b = '';
  req.on('data', c => {
    b += c;
    if (b.length > 6e6) req.destroy();
  });
  req.on('end', () => {
    try { ok(JSON.parse(b || '{}')); } catch (e) { ok({}); }
  });
});

const json = (res, o, code = 200) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(o));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png'
};

const file = (res, f) => fs.readFile(f, (e, d) => {
  if (e) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(d);
});

http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  let dev = ((req.headers.cookie || '').match(/(?:^|; )d=([a-f0-9]{32})/) || [])[1];
  if (!dev) {
    dev = crypto.randomBytes(16).toString('hex');
    res.setHeader('Set-Cookie', 'd=' + dev + '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax');
  }

  if (p === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write('data: ' + JSON.stringify(view()) + '\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (p === '/api/state') return json(res, { ...view(), voted: !!S.votes[dev] });

  if (p === '/api/info') {
    const ips = [];
    for (const l of Object.values(os.networkInterfaces())) {
      for (const i of l) if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
    }
    return json(res, { ips, port: PORT });
  }

  if (p === '/api/vote' && req.method === 'POST') {
    const b = await body(req);
    if (!S.cfg.open) return json(res, { error: 'closed' }, 403);
    if (S.votes[dev]) return json(res, { error: 'voted' }, 409);
    if (!Number.isInteger(b.king) || !Number.isInteger(b.queen) || !S.cfg.king[b.king] || !S.cfg.queen[b.queen]) {
      return json(res, { error: 'bad' }, 400);
    }
    S.votes[dev] = { king: b.king, queen: b.queen };
    save();
    push();
    return json(res, { ok: 1 });
  }

  if (p.startsWith('/api/admin/') && req.method === 'POST') {
    if (req.headers['x-pass'] !== PASS) return json(res, { error: 'auth' }, 401);
    const b = await body(req), a = p.slice(11);
    if (a === 'cfg') {
      const cl = x => (Array.isArray(x) ? x : []).slice(0, 12).map(c => ({
        n: String(c.n || '').slice(0, 40),
        e: String(c.e || '').slice(0, 8),
        p: /^[a-f0-9]{16}\.(jpg|png)$/.test(c.p || '') ? c.p : undefined
      })).filter(c => c.n.trim());
      S.cfg = {
        ...S.cfg,
        title: String(b.title || '').slice(0, 80),
        kingTitle: String(b.kingTitle || '').slice(0, 40),
        queenTitle: String(b.queenTitle || '').slice(0, 40),
        king: cl(b.king),
        queen: cl(b.queen)
      };
    } else if (a === 'open') {
      S.cfg.open = !!b.open;
    } else if (a === 'reset') {
      S.votes = {};
      S.round = (S.round || 0) + 1;
    } else if (a === 'photo') {
      const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(b.data || '');
      if (!m) return json(res, { error: 'bad' }, 400);
      const ext = m[1] === 'png' ? 'png' : 'jpg';
      const id = crypto.randomBytes(8).toString('hex') + '.' + ext;
      fs.writeFileSync(path.join(UP, id), Buffer.from(m[2], 'base64'));
      return json(res, { p: id });
    }
    save();
    push();
    return json(res, { ok: 1 });
  }

  if (/^\/uploads\/[a-f0-9]{16}\.(jpg|png)$/.test(p)) {
    return file(res, path.join(UP, path.basename(p)));
  }

  const f = p === '/' ? 'vote.html'
          : p === '/screen' ? 'screen.html'
          : p === '/style.css' ? 'style.css'
          : p === '/harley.js' ? 'harley.js'
          : null;
  f ? file(res, path.join(PUB, f)) : (res.writeHead(404), res.end('Not found'));
}).listen(PORT, '0.0.0.0', () => {
  console.log('\n==================================================');
  console.log('🏍️  HARLEY DAVIDSON LIVE VOTING RACE SERVER');
  console.log('==================================================');
  console.log('VOTING  : http://localhost:' + PORT + '/');
  console.log('SCREEN  : http://localhost:' + PORT + '/screen   (Admin pass: ' + PASS + ')');
  for (const l of Object.values(os.networkInterfaces())) {
    for (const i of l) if (i.family === 'IPv4' && !i.internal) {
      console.log('WIFI URL: http://' + i.address + ':' + PORT + '/');
    }
  }
  console.log('==================================================\n');
});

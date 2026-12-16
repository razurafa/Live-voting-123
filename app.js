(() => {
  'use strict';
  const app = document.getElementById('app');
  const isAdmin = new URLSearchParams(location.search).get('admin') === '1';
  const cfg = window.APP_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !String(cfg.SUPABASE_URL).includes('PASTE_') && !String(cfg.SUPABASE_ANON_KEY).includes('PASTE_');
  let db = null;
  let settings = null;
  let candidates = [];
  let totals = [];
  let adminPin = '';
  let poller = null;
  let lastDataError = '';
  let localVoted = false;
  function syncLocalVote() {
    localVoted = String(localStorage.getItem('esm_annual_dinner_voted_round') || '') === String(settings?.voting_round || 1);
  }
  const deviceToken = getDeviceToken();

  function getDeviceToken() {
    let token = localStorage.getItem('esm_annual_dinner_device_token');
    if (!token) {
      token = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() :
        'xxxxxxxxyxxx4xxxyxxxyxxxxxxxxxxx'.replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
      localStorage.setItem('esm_annual_dinner_device_token', token);
    }
    return token;
  }
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const byCategory = category => candidates.filter(c => c.category === category);
  const voteCount = id => Number((totals.find(v => v.id === id) || {}).votes || 0);
  const totalVotes = () => totals.filter(item => item.category === 'King').reduce((sum, item) => sum + Number(item.votes || 0), 0);
  const titleText = () => settings?.event_title || 'ESM ANNUAL DINNER 2026';
  const subtitleText = () => settings?.event_subtitle || 'ROCK AND ROLL(S) • LIVE KING & QUEEN VOTING';
  const statusText = status => status === 'open' ? 'LIVE VOTING' : status === 'closed' ? 'VOTING CLOSED' : 'COMING SOON';

  function setupScreen() {
    app.innerHTML = `
      <section class="hero"><div class="eyebrow">ESM • Event technology</div><h1>LET THE <em>VOTING</em><br>BEGIN.</h1><p class="hero-sub">Live King & Queen voting for your annual dinner.</p></section>
      <div class="setup-notice" style="margin-top:18px"><strong>Setup diperlukan sebelum app boleh digunakan.</strong><br><br>Masukkan Supabase Project URL dan anon/public key ke dalam fail <code>config.js</code>, kemudian jalankan arahan dalam <code>README-MULA-DI-SINI.md</code>. Selepas database online disambungkan, semua telefon akan berkongsi undian dan keputusan yang sama.</div>`;
  }

  async function loadData() {
    const [settingRes, candidateRes, totalsRes] = await Promise.all([
      db.from('event_settings').select('*').eq('id', 1).single(),
      db.from('candidates').select('*').order('category').order('name'),
      db.from('candidate_vote_totals').select('*')
    ]);
    const errors = [settingRes.error, candidateRes.error, totalsRes.error].filter(Boolean);
    if (errors.length) throw new Error(errors.map(e => e.message).join(' | '));
    settings = settingRes.data;
    candidates = candidateRes.data || [];
    totals = totalsRes.data || [];
    lastDataError = '';
  }

  function statusPill() {
    const status = settings?.status || 'draft';
    return `<span class="status-pill ${esc(status)}"><i class="status-dot"></i>${esc(statusText(status))}</span>`;
  }
  function heroBlock(extra = '') {
    return `<section class="hero ${extra}"><div class="eyebrow">${esc(titleText())}</div><h1>CHOOSE YOUR<br><em>KING & QUEEN.</em></h1><p class="hero-sub">${esc(subtitleText())}</p><div class="hero-bottom">${statusPill()}<span class="helper-text">Satu peranti / pelayar = satu penyertaan undian.</span></div></section>`;
  }

  function candidatesMarkup(category) {
    const list = byCategory(category);
    if (!list.length) return `<div class="race-empty">Calon ${esc(category)} belum ditambah oleh AJK.</div>`;
    return `<div class="candidate-list">${list.map(c => `
      <label class="candidate-option">
        <input type="radio" name="${category.toLowerCase()}" value="${esc(c.id)}" ${localVoted || settings?.status !== 'open' ? 'disabled' : ''}>
        <span class="candidate-card"><span class="candidate-emoji">${esc(c.emoji || '🎸')}</span><span class="candidate-meta"><strong>${esc(c.name)}</strong><small>${esc(category)} candidate</small></span></span>
      </label>`).join('')}</div>`;
  }

  function raceCategory(category, title, emblem) {
    const list = byCategory(category);
    if (!list.length) return `<div class="race-category"><div class="race-category-head"><strong>${emblem} ${title}</strong><small>NO CANDIDATES</small></div><div class="race-empty">Calon akan dipaparkan di sini.</div></div>`;
    const max = Math.max(0, ...list.map(c => voteCount(c.id)));
    const ordered = [...list].sort((a,b) => voteCount(b.id) - voteCount(a.id) || a.name.localeCompare(b.name));
    return `<div class="race-category"><div class="race-category-head"><strong>${emblem} ${title}</strong><small>${list.length} RACER${list.length === 1 ? '' : 'S'}</small></div>
      ${ordered.map(c => {
        const votes = voteCount(c.id);
        const progress = max > 0 ? 5 + (votes / max) * 87 : 5;
        return `<div class="race-lane-label"><strong>${esc(c.name)}</strong><span>${votes} ${votes === 1 ? 'VOTE' : 'VOTES'}</span></div>
          <div class="race-lane"><span class="race-runner" style="left:${progress}%">${esc(c.emoji || '🎸')}</span><span class="race-finish">${esc(settings?.finish_emoji || '🏁')}</span></div>`;
      }).join('')}
    </div>`;
  }

  function racePanel() {
    return `<section class="panel"><div class="panel-title"><h3>🏁 The Final Race</h3><span>LIVE STANDINGS</span></div><div id="raceContents" class="race-wrap">${raceCategory('King','KING','👑')}${raceCategory('Queen','QUEEN','👑')}</div><p class="race-caption">Kedudukan dikemas kini secara automatik. Calon dengan undian tertinggi akan bergerak paling hampir ke garisan penamat. Jika seri, calon berkongsi kedudukan.</p></section>`;
  }

  function renderGuest() {
    const status = settings?.status || 'draft';
    const formAllowed = status === 'open' && !localVoted;
    let notice = '';
    if (localVoted) notice = `<div class="notice-card"><div class="notice-icon">✅</div><h3>Your vote is locked in!</h3><p>Terima kasih kerana mengundi. Peranti / pelayar ini telah merekodkan penyertaan. Anda masih boleh melihat perlumbaan secara langsung di sebelah.</p></div>`;
    else if (status === 'draft') notice = `<div class="notice-card"><div class="notice-icon">🎸</div><h3>Voting belum dibuka</h3><p>Sila tunggu pengumuman AJK. Halaman ini akan mengaktifkan undian apabila sesi dibuka.</p></div>`;
    else if (status === 'closed') notice = `<div class="notice-card"><div class="notice-icon">🏁</div><h3>Voting has ended</h3><p>Terima kasih kepada semua tetamu yang telah mengambil bahagian. Keputusan akhir dipaparkan melalui live standings.</p></div>`;
    app.innerHTML = `${heroBlock()}
      <div class="section-head"><h2>Cast your vote</h2><p>Pilih seorang King dan seorang Queen.</p></div>
      <div class="content-grid"><section class="panel">
        <form id="voteForm">
          <div class="panel-title"><h3 class="crown-label">👑 KING</h3><span>CHOOSE ONE</span></div>
          ${candidatesMarkup('King')}
          <hr class="divider">
          <div class="panel-title"><h3 class="crown-label">👑 QUEEN</h3><span>CHOOSE ONE</span></div>
          ${candidatesMarkup('Queen')}
          <button class="vote-submit" id="submitVote" type="submit" ${formAllowed ? '' : 'disabled'}>SUBMIT MY VOTE <span>→</span></button>
          <p class="vote-note">Undian hanya boleh dihantar sekali melalui browser/peranti yang sama. Pastikan pilihan anda betul sebelum tekan submit.</p>
          <div id="voteMessage"></div>
        </form>
      </section>${racePanel()}</div>${notice}`;
    document.getElementById('voteForm').addEventListener('submit', submitVote);
  }

  async function submitVote(event) {
    event.preventDefault();
    const king = document.querySelector('input[name="king"]:checked')?.value;
    const queen = document.querySelector('input[name="queen"]:checked')?.value;
    const message = document.getElementById('voteMessage');
    const button = document.getElementById('submitVote');
    if (!king || !queen) {
      message.innerHTML = `<div class="message error">Sila pilih seorang calon King dan seorang calon Queen sebelum menghantar undian.</div>`;
      return;
    }
    button.disabled = true;
    button.textContent = 'SUBMITTING…';
    const { data, error } = await db.rpc('cast_vote', {
      p_device_token: deviceToken,
      p_king_candidate_id: king,
      p_queen_candidate_id: queen
    });
    if (error) {
      button.disabled = false;
      button.textContent = 'SUBMIT MY VOTE →';
      message.innerHTML = `<div class="message error">Undian tidak berjaya dihantar: ${esc(error.message)}. Sila cuba sekali lagi atau maklumkan kepada AJK.</div>`;
      return;
    }
    if (!data?.ok) {
      localVoted = true;
      localStorage.setItem('esm_annual_dinner_voted_round', String(settings?.voting_round || 1));
      message.innerHTML = `<div class="message info">${esc(data?.message || 'Peranti ini telah mengundi sebelum ini.')}</div>`;
      await refresh();
      return;
    }
    localVoted = true;
    localStorage.setItem('esm_annual_dinner_voted_round', String(settings?.voting_round || 1));
    message.innerHTML = `<div class="message success">Undian anda berjaya direkodkan. Terima kasih! Keputusan akan terus dikemas kini secara live.</div>`;
    await refresh();
  }

  function renderAdminLogin(message = '') {
    app.innerHTML = `${heroBlock('admin-hero')}<section class="panel login-card"><div class="eyebrow">Restricted access</div><h2>AJK CONTROL ROOM</h2><p>Masukkan Admin PIN untuk mengurus calon, QR code dan sesi undian.</p><form id="loginForm"><div class="field"><label for="adminPin">Admin PIN</label><input id="adminPin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="Enter admin PIN" required></div><button class="primary-btn" type="submit">UNLOCK DASHBOARD →</button></form><div id="loginMessage">${message}</div><p class="tiny">Halaman tetamu: buang <code>?admin=1</code> daripada URL.</p></section>`;
    document.getElementById('loginForm').addEventListener('submit', loginAdmin);
  }

  async function loginAdmin(event) {
    event.preventDefault();
    const pin = document.getElementById('adminPin').value;
    const target = document.getElementById('loginMessage');
    const { data, error } = await db.rpc('admin_check_pin', { p_pin: pin });
    if (error || data !== true) {
      target.innerHTML = `<div class="message error">PIN tidak sah. Sila cuba lagi.</div>`;
      return;
    }
    adminPin = pin;
    renderAdmin();
  }

  function adminCandidateGroup(category) {
    const list = byCategory(category);
    return `<div class="admin-candidate-group"><h4>${esc(category.toUpperCase())} CANDIDATES</h4><div class="candidate-admin-list">${list.length ? list.map(c => `
      <div class="candidate-admin-item" data-id="${esc(c.id)}" data-category="${esc(c.category)}">
        <div class="admin-emoji">${esc(c.emoji || '🎸')}</div>
        <div><input class="edit-name" aria-label="Candidate name" value="${esc(c.name)}"><input class="edit-emoji" aria-label="Candidate emoji" value="${esc(c.emoji || '🎸')}" style="margin-top:5px;width:70px"></div>
        <div class="admin-item-actions"><button class="small-btn save-candidate" type="button">SAVE</button><button class="danger-btn delete-candidate" type="button">DEL</button></div>
      </div>`).join('') : `<div class="tiny">No candidates added yet.</div>`}</div></div>`;
  }

  function renderAdmin() {
    const shareUrl = location.href.replace(/[?&]admin=1/, '').replace(/[?&]$/, '');
    const total = totalVotes();
    const kingVotes = byCategory('King').reduce((s,c)=>s+voteCount(c.id),0);
    const queenVotes = byCategory('Queen').reduce((s,c)=>s+voteCount(c.id),0);
    app.innerHTML = `${heroBlock('admin-hero')}
      <div class="stat-row"><div class="stat"><strong>${total}</strong><small>Ballots cast</small></div><div class="stat"><strong>${kingVotes}</strong><small>King votes</small></div><div class="stat"><strong>${queenVotes}</strong><small>Queen votes</small></div></div>
      <div class="admin-grid">
        <section class="panel admin-panel"><h3>⚙️ Event control</h3>
          <form id="settingsForm">
            <div class="field"><label>Event title</label><input name="event_title" maxlength="90" value="${esc(settings?.event_title || '')}" required></div>
            <div class="field"><label>Subtitle / theme</label><input name="event_subtitle" maxlength="120" value="${esc(settings?.event_subtitle || '')}"></div>
            <div class="field-row"><div class="field"><label>Voting status</label><select name="status"><option value="draft" ${settings?.status==='draft'?'selected':''}>Not open yet</option><option value="open" ${settings?.status==='open'?'selected':''}>OPEN VOTING</option><option value="closed" ${settings?.status==='closed'?'selected':''}>CLOSE VOTING</option></select></div><div class="field"><label>Finish emoji</label><input name="finish_emoji" maxlength="8" value="${esc(settings?.finish_emoji || '🏁')}"></div></div>
            <button class="primary-btn" type="submit">SAVE EVENT SETTINGS</button>
          </form>
          <hr class="divider">
          <div class="button-row"><button id="resetVotes" class="danger-btn" type="button">RESET / NEW VOTING ROUND</button><button id="logoutAdmin" class="secondary-btn" type="button">LOCK DASHBOARD</button></div>
          <p class="tiny">Reset akan memulakan pusingan undian baharu. Ia sesuai untuk kosongkan undian ujian sebelum majlis sebenar. Jangan reset selepas undian rasmi bermula.</p>
        </section>
        <section class="panel admin-panel"><h3>🎸 Manage candidates</h3>
          <form id="addCandidateForm"><div class="field"><label>Candidate category</label><select name="category"><option value="King">King</option><option value="Queen">Queen</option></select></div><div class="field-row"><div class="field"><label>Candidate name</label><input name="name" maxlength="70" placeholder="Enter candidate name" required></div><div class="field"><label>Emoji</label><input name="emoji" maxlength="8" value="🎸"></div></div><button class="secondary-btn" type="submit">+ ADD CANDIDATE</button></form>
          <hr class="divider">${adminCandidateGroup('King')}${adminCandidateGroup('Queen')}
          <p class="tiny">Tambah calon sebelum voting dibuka. Selepas ada undian, AJK masih boleh ubah nama atau emoji, tetapi sebaiknya jangan padam calon.</p>
        </section>
        <section class="panel admin-panel"><h3>📲 Guest QR code</h3><div class="qr-area"><div class="qr-box" id="qrBox"></div><div style="flex:1;min-width:180px"><div class="eyebrow">Scan to vote</div><p class="share-url" id="shareUrl">${esc(shareUrl)}</p><button id="copyLink" class="secondary-btn" type="button" style="margin-top:12px">COPY GUEST LINK</button><p class="tiny">QR ini akan berfungsi selepas app dihoskan secara online. Cetak atau paparkan QR di skrin majlis.</p></div></div></section>
        <section class="panel admin-panel"><h3>🏁 Live race preview</h3><div id="adminRace" class="race-wrap">${raceCategory('King','KING','👑')}${raceCategory('Queen','QUEEN','👑')}</div><p class="race-caption">Paparan ini dikemas kini secara automatik setiap beberapa saat.</p></section>
      </div>`;

    const qrBox = document.getElementById('qrBox');
    if (window.QRCode) new QRCode(qrBox, { text: shareUrl, width: 140, height: 140, correctLevel: QRCode.CorrectLevel.H });
    document.getElementById('settingsForm').addEventListener('submit', saveSettings);
    document.getElementById('addCandidateForm').addEventListener('submit', addCandidate);
    document.getElementById('resetVotes').addEventListener('click', resetVotes);
    document.getElementById('logoutAdmin').addEventListener('click', () => { adminPin = ''; renderAdminLogin(); });
    document.getElementById('copyLink').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(shareUrl); document.getElementById('copyLink').textContent = 'COPIED ✓'; }
      catch { document.getElementById('copyLink').textContent = 'COPY NOT AVAILABLE'; }
    });
    document.querySelectorAll('.save-candidate').forEach(btn => btn.addEventListener('click', saveExistingCandidate));
    document.querySelectorAll('.delete-candidate').forEach(btn => btn.addEventListener('click', deleteCandidate));
  }

  async function adminRpc(name, args) {
    const { data, error } = await db.rpc(name, { p_pin: adminPin, ...args });
    if (error) throw error;
    if (data && data.ok === false) throw new Error(data.message || 'Action failed.');
    return data;
  }
  async function saveSettings(event) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    try {
      await adminRpc('admin_update_event', {
        p_event_title: f.get('event_title'), p_event_subtitle: f.get('event_subtitle'),
        p_status: f.get('status'), p_finish_emoji: f.get('finish_emoji')
      });
      await loadData();
      renderAdmin();
      flashAdmin('Tetapan majlis berjaya disimpan.');
    } catch (e) { flashAdmin(e.message, true); }
  }
  async function addCandidate(event) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    try {
      await adminRpc('admin_save_candidate', { p_id: null, p_category: f.get('category'), p_name: f.get('name'), p_emoji: f.get('emoji') });
      await loadData();
      renderAdmin();
      flashAdmin('Calon berjaya ditambah.');
    } catch (e) { flashAdmin(e.message, true); }
  }
  async function saveExistingCandidate(event) {
    const item = event.currentTarget.closest('.candidate-admin-item');
    try {
      await adminRpc('admin_save_candidate', { p_id: item.dataset.id, p_category: item.dataset.category, p_name: item.querySelector('.edit-name').value, p_emoji: item.querySelector('.edit-emoji').value });
      await loadData(); renderAdmin(); flashAdmin('Maklumat calon berjaya dikemas kini.');
    } catch (e) { flashAdmin(e.message, true); }
  }
  async function deleteCandidate(event) {
    const item = event.currentTarget.closest('.candidate-admin-item');
    const name = item.querySelector('.edit-name').value;
    if (!confirm(`Padam calon ${name}? Undian terdahulu bagi calon ini akan dikeluarkan daripada kiraan.`)) return;
    try { await adminRpc('admin_delete_candidate', { p_id: item.dataset.id }); await loadData(); renderAdmin(); flashAdmin('Calon dipadam.'); }
    catch (e) { flashAdmin(e.message, true); }
  }
  async function resetVotes() {
    if (!confirm('Reset semua jumlah undi King dan Queen kepada 0? Rekod peranti yang pernah mengundi akan dikekalkan.')) return;
    try { await adminRpc('admin_reset_votes', {}); await loadData(); renderAdmin(); flashAdmin('Pusingan baharu dimulakan. Jumlah undi kini 0.'); }
    catch (e) { flashAdmin(e.message, true); }
  }
  function flashAdmin(message, isError = false) {
    const old = document.getElementById('adminFlash');
    if (old) old.remove();
    const div = document.createElement('div'); div.id = 'adminFlash'; div.className = `message ${isError ? 'error' : 'success'}`; div.textContent = message;
    app.prepend(div);
  }

  async function refresh() {
    try {
      await loadData();
      syncLocalVote();
      if (isAdmin) {
        if (adminPin) {
          // Keep the control forms intact during polling; only update the live stats/race.
          const adminRace = document.getElementById('adminRace');
          if (adminRace) adminRace.innerHTML = `${raceCategory('King','KING','👑')}${raceCategory('Queen','QUEEN','👑')}`;
          const stats = document.querySelectorAll('.stat strong');
          if (stats.length === 3) {
            stats[0].textContent = totalVotes();
            stats[1].textContent = byCategory('King').reduce((s,c)=>s+voteCount(c.id),0);
            stats[2].textContent = byCategory('Queen').reduce((s,c)=>s+voteCount(c.id),0);
          }
        } else if (!document.getElementById('loginForm')) renderAdminLogin();
      } else {
        const alreadyRendered = document.getElementById('voteForm');
        const state = settings?.status || 'draft';
        const currentState = document.querySelector('.status-pill')?.classList.contains(state);
        if (!alreadyRendered || !currentState || (state === 'open' && localVoted && !document.querySelector('.notice-card'))) renderGuest();
        else {
          const race = document.getElementById('raceContents');
          if (race) race.innerHTML = `${raceCategory('King','KING','👑')}${raceCategory('Queen','QUEEN','👑')}`;
          const pill = document.querySelector('.status-pill');
          if (pill) pill.outerHTML = statusPill();
        }
      }
    } catch (error) {
      lastDataError = error.message;
      if (!document.getElementById('dataError')) {
        const err = document.createElement('div'); err.id = 'dataError'; err.className = 'message error'; err.textContent = `Tidak dapat memuatkan data: ${error.message}`; app.prepend(err);
      }
    }
  }

  async function start() {
    if (!configured) { setupScreen(); return; }
    if (!window.supabase?.createClient) { app.innerHTML = '<div class="error-notice">Supabase client gagal dimuatkan. Semak sambungan internet dan cuba semula.</div>'; return; }
    db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    try {
      await loadData();
      syncLocalVote();
      if (isAdmin) renderAdminLogin(); else renderGuest();
      poller = setInterval(refresh, 2500);
    } catch (error) {
      app.innerHTML = `<div class="error-notice"><strong>Database belum tersedia.</strong><br><br>${esc(error.message)}<br><br>Pastikan anda sudah jalankan fail <code>schema.sql</code> di Supabase dan lengkapkan <code>config.js</code>.</div>`;
    }
  }
  window.addEventListener('beforeunload', () => { if (poller) clearInterval(poller); });
  start();
})();

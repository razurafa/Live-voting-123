// ESM Live Voting sound + Harley-style rider graphics.
window.HarleyKit = (function () {
  let audioCtx = null;
  let muted = false;
  const engineUrl = '/audio/vtwin-engine-loop.mp3'; // Locally bundled V-twin-style engine loop; no external hotlink.
  let engineAudio = null;
  let revAudio = null;

  function initAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && AC) audioCtx = new AC();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function startEngineLoop(volume = 0.32) {
    if (muted) return Promise.reject(new Error('Audio is muted'));
    initAudio();
    if (!engineAudio) {
      engineAudio = new Audio(engineUrl);
      engineAudio.preload = 'auto';
      engineAudio.loop = true;
    }
    engineAudio.volume = Math.max(0.05, Math.min(1, volume));
    return engineAudio.play();
  }

  function stopEngineLoop() {
    if (engineAudio) engineAudio.pause();
  }

  function playBroomBroom(intensity = 1) {
    if (muted || (engineAudio && !engineAudio.paused)) return;
    initAudio();
    if (revAudio && !revAudio.paused) return;
    const a = new Audio(engineUrl);
    revAudio = a;
    a.preload = 'auto';
    a.loop = false;
    a.volume = Math.max(0.12, Math.min(1, 0.66 * intensity));
    const playback = a.play();
    if (playback && playback.catch) playback.catch(() => {});
  }

  // Original firework crackle/boom made with Web Audio; no external sound file required.
  function playFireworks() {
    if (muted) return;
    const ctx = initAudio();
    if (!ctx) return;
    [0, 0.42, 0.95, 1.42, 2.05].forEach((delay, index) => {
      const start = ctx.currentTime + delay;
      const duration = 0.65 + (index % 2) * 0.22;
      const length = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const fade = Math.pow(1 - i / length, 1.8);
        data[i] = (Math.random() * 2 - 1) * fade;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 1100 + index * 180;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass'; band.frequency.value = 2400 + index * 260; band.Q.value = 0.75;
      const crackle = ctx.createGain();
      crackle.gain.setValueAtTime(0.001, start);
      crackle.gain.linearRampToValueAtTime(0.58, start + 0.025);
      crackle.gain.exponentialRampToValueAtTime(0.001, start + duration);
      noise.connect(hp); hp.connect(band); band.connect(crackle); crackle.connect(ctx.destination);
      noise.start(start); noise.stop(start + duration);

      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(85 - index * 4, start);
      boom.frequency.exponentialRampToValueAtTime(34, start + 0.32);
      boomGain.gain.setValueAtTime(0.001, start);
      boomGain.gain.linearRampToValueAtTime(0.26, start + 0.012);
      boomGain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
      boom.connect(boomGain); boomGain.connect(ctx.destination);
      boom.start(start); boom.stop(start + 0.5);
    });
  }

  function playVictoryFanfare() { playFireworks(); }
  function setMuted(m) {
    muted = !!m;
    if (muted) { if (engineAudio) engineAudio.pause(); if (revAudio) revAudio.pause(); }
    return muted;
  }
  function isMuted() { return muted; }

  // Creates a detailed Black Harley-Davidson Cruiser with Candidate Rider mounted on top!
  function createRiderRig(candidate, size = 'normal') {
    const uid = 'hd_' + Math.random().toString(36).slice(2, 9);
    const wrap = document.createElement('div');
    wrap.className = 'harley-rig ' + (size === 'winner' ? 'harley-winner' : '');

    // Exhaust smoke emitter container
    const smokeBox = document.createElement('div');
    smokeBox.className = 'exhaust-smoke-box';
    wrap.appendChild(smokeBox);

    // Speed lines behind bike when boosting
    const wind = document.createElement('div');
    wind.className = 'speed-lines';
    wind.innerHTML = '<span></span><span></span><span></span>';
    wrap.appendChild(wind);

    // SVG Black Harley-Davidson Cruiser + Rider Body
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 210 135');
    svg.setAttribute('class', 'harley-svg');

    svg.innerHTML = `
      <defs>
        <clipPath id="headClip_${uid}">
          <circle cx="103" cy="32" r="29" />
        </clipPath>
        <linearGradient id="chrome_${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="45%" stop-color="#b8c0c8"/>
          <stop offset="55%" stop-color="#5a626a"/>
          <stop offset="100%" stop-color="#e2e8f0"/>
        </linearGradient>
        <linearGradient id="blackBody_${uid}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#2c3036"/>
          <stop offset="45%" stop-color="#111317"/>
          <stop offset="100%" stop-color="#050608"/>
        </linearGradient>
        <radialGradient id="headlightBeam_${uid}" cx="0" cy="0.5" r="1">
          <stop offset="0%" stop-color="rgba(255, 244, 179, 0.85)"/>
          <stop offset="100%" stop-color="rgba(255, 244, 179, 0)"/>
        </radialGradient>
      </defs>

      <!-- Headlight Beam -->
      <polygon points="164,63 210,48 210,82" fill="url(#headlightBeam_${uid})" class="headlight-cone"/>

      <!-- Ground Shadow -->
      <ellipse cx="105" cy="124" rx="82" ry="7" fill="rgba(0,0,0,0.55)" />

      <!-- RIDER BACK & LEATHER JACKET (Leaning forward in riding posture) -->
      <g class="rider-body">
        <!-- Back & Torso in Black Biker Leather Jacket -->
        <path d="M74,78 C72,58 84,48 102,50 C114,52 120,62 117,77 Z" fill="#181a1f" stroke="#3a3f47" stroke-width="1.5"/>
        <!-- Orange/Gold Harley Racing Stripe on Jacket -->
        <path d="M79,66 L115,64" stroke="#ff315d" stroke-width="3" stroke-linecap="round"/>
        <!-- Rider Leg & Biker Boot on Footpeg -->
        <path d="M88,76 L104,94 L117,104" fill="none" stroke="#14161a" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M112,104 L126,104" stroke="#090a0c" stroke-width="6" stroke-linecap="round"/>
        <!-- Rider Arm reaching forward to Ape-Hanger / Cruiser Handlebars -->
        <path d="M101,56 L124,62 L139,53" fill="none" stroke="#1f2329" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Biker Glove -->
        <circle cx="140" cy="52" r="4.2" fill="#111" stroke="#ffcf4a" stroke-width="1"/>
      </g>

      <!-- REAR WHEEL (Spinning) -->
      <g class="wheel wheel-rear" transform="translate(46, 102)">
        <circle cx="0" cy="0" r="22" fill="#0d0e11" stroke="#22252a" stroke-width="4"/>
        <circle cx="0" cy="0" r="14" fill="none" stroke="url(#chrome_${uid})" stroke-width="2.5"/>
        <g class="spokes">
          <line x1="-14" y1="0" x2="14" y2="0" stroke="#9aa3ad" stroke-width="1.5"/>
          <line x1="0" y1="-14" x2="0" y2="14" stroke="#9aa3ad" stroke-width="1.5"/>
          <line x1="-10" y1="-10" x2="10" y2="10" stroke="#9aa3ad" stroke-width="1.5"/>
          <line x1="-10" y1="10" x2="10" y2="-10" stroke="#9aa3ad" stroke-width="1.5"/>
        </g>
        <circle cx="0" cy="0" r="4.5" fill="url(#chrome_${uid})"/>
      </g>

      <!-- FRONT WHEEL (Spinning) -->
      <g class="wheel wheel-front" transform="translate(164, 102)">
        <circle cx="0" cy="0" r="22" fill="#0d0e11" stroke="#22252a" stroke-width="4"/>
        <circle cx="0" cy="0" r="14" fill="none" stroke="url(#chrome_${uid})" stroke-width="2.5"/>
        <g class="spokes">
          <line x1="-14" y1="0" x2="14" y2="0" stroke="#9aa3ad" stroke-width="1.5"/>
          <line x1="0" y1="-14" x2="0" y2="14" stroke="#9aa3ad" stroke-width="1.5"/>
          <line x1="-10" y1="-10" x2="10" y2="10" stroke="#9aa3ad" stroke-width="1.5"/>
          <line x1="-10" y1="10" x2="10" y2="-10" stroke="#9aa3ad" stroke-width="1.5"/>
        </g>
        <circle cx="0" cy="0" r="4.5" fill="url(#chrome_${uid})"/>
      </g>

      <!-- HARLEY-DAVIDSON BLACK CRUISER CHASSIS -->
      <g class="bike-chassis">
        <!-- Rear Fender (Gloss Black) -->
        <path d="M23,93 C28,74 52,70 69,82 L58,92 Z" fill="url(#blackBody_${uid})" stroke="#3b4048" stroke-width="1.2"/>
        <!-- Sissy Bar / Backrest -->
        <path d="M56,77 L50,56 L55,56 L62,76" fill="none" stroke="url(#chrome_${uid})" stroke-width="2.5" stroke-linejoin="round"/>
        <!-- Low-Slung Black Leather Saddle -->
        <path d="M58,78 Q78,86 96,76 L92,84 Q75,92 56,83 Z" fill="#141518" stroke="#2e323b" stroke-width="1"/>
        <!-- Frame Tubes -->
        <path d="M46,102 L78,84 L126,64 L144,68" fill="none" stroke="#181a1f" stroke-width="5" stroke-linecap="round"/>
        <path d="M78,84 L96,105 L125,105 L136,75" fill="none" stroke="#181a1f" stroke-width="4.5" stroke-linejoin="round"/>

        <!-- Iconic Harley Teardrop Fuel Tank (Jet Black with Orange/Gold Bar & Shield Accent) -->
        <path d="M91,74 C96,57 122,55 137,66 C139,71 131,77 115,77 C102,77 94,76 91,74 Z" fill="url(#blackBody_${uid})" stroke="#454b54" stroke-width="1.3"/>
        <path d="M104,66 L126,66 L122,71 L108,71 Z" fill="#ff315d" stroke="#ff9db0" stroke-width="0.8"/>

        <!-- V-Twin Chrome & Black Engine Block -->
        <g transform="translate(86, 78)">
          <rect x="4" y="12" width="28" height="15" rx="3" fill="#23272e" stroke="url(#chrome_${uid})" stroke-width="1.2"/>
          <!-- Left Cylinder -->
          <polygon points="6,13 0,0 13,-2 16,12" fill="#1b1e24" stroke="#8c96a4" stroke-width="1.2"/>
          <!-- Right Cylinder -->
          <polygon points="18,12 22,-2 34,1 28,13" fill="#1b1e24" stroke="#8c96a4" stroke-width="1.2"/>
          <!-- Chrome Air Cleaner -->
          <ellipse cx="17" cy="11" rx="7" ry="5" fill="url(#chrome_${uid})" stroke="#222" stroke-width="1"/>
        </g>

        <!-- Dual Chrome Exhaust Pipes (Extending to rear for smoke!) -->
        <path d="M108,92 L116,104 L18,104" fill="none" stroke="url(#chrome_${uid})" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M96,90 L103,109 L14,109" fill="none" stroke="url(#chrome_${uid})" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Exhaust Tips -->
        <rect x="11" y="101.5" width="9" height="5" rx="1" fill="#222"/>
        <rect x="8" y="106.5" width="9" height="5" rx="1" fill="#222"/>

        <!-- Front Chrome Fork & Handlebars -->
        <line x1="135" y1="56" x2="164" y2="102" stroke="url(#chrome_${uid})" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M132,64 L139,50 L146,48" fill="none" stroke="url(#chrome_${uid})" stroke-width="3" stroke-linecap="round"/>
        <!-- Front Fender -->
        <path d="M145,86 C154,76 173,77 180,88" fill="none" stroke="url(#blackBody_${uid})" stroke-width="4" stroke-linecap="round"/>
        <!-- Chrome Headlight -->
        <path d="M148,60 L161,59 L161,69 L148,68 Z" fill="url(#chrome_${uid})"/>
        <ellipse cx="162" cy="64" rx="2.5" ry="5" fill="#fff7c2"/>
      </g>

      <!-- CANDIDATE HEAD / FACE AVATAR MOUNTED ON RIDER -->
      <g class="rider-head">
        <!-- Oversized candidate helmet portrait with neon-red double rim -->
        <circle cx="103" cy="32" r="37" fill="#090a0e" stroke="#ff315d" stroke-width="4.5"/>
        <circle cx="103" cy="32" r="33.5" fill="#17131a" stroke="#ffcf4a" stroke-width="1.8"/>
        ${
          candidate.p
            ? `<image href="/uploads/${candidate.p}" x="69" y="-2" width="68" height="68" preserveAspectRatio="xMidYMid slice" clip-path="url(#headClip_${uid})" />`
            : `<circle cx="103" cy="32" r="32" fill="#2b2140"/>
               <text x="103" y="41" text-anchor="middle" font-size="31">${candidate.e || '😎'}</text>`
        }
        <!-- Subtle visor highlight; keep the candidate face visible -->
        <path d="M79,20 Q103,8 127,20" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="2.2" stroke-linecap="round"/>
      </g>
    `;

    wrap.appendChild(svg);
    return { el: wrap, smokeBox };
  }

  // Spawns realistic exhaust smoke puffs behind the Harley pipes
  function emitSmoke(smokeBox, count = 4, intense = false) {
    if (!smokeBox) return;
    for (let i = 0; i < count; i++) {
      const puff = document.createElement('span');
      puff.className = 'smoke-puff' + (intense ? ' intense' : '');
      const offsetY = (Math.random() - 0.5) * 14;
      const delay = i * 45;
      const scale = (intense ? 1.1 : 0.75) + Math.random() * 0.7;
      puff.style.setProperty('--sy', offsetY + 'px');
      puff.style.setProperty('--sc', scale.toFixed(2));
      puff.style.animationDelay = delay + 'ms';
      smokeBox.appendChild(puff);
      setTimeout(() => puff.remove(), 1150 + delay);
    }
  }

  return {
    initAudio, startEngineLoop, stopEngineLoop, playBroomBroom, playVictoryFanfare, playFireworks,
    setMuted, isMuted, createRiderRig, emitSmoke
  };
})();

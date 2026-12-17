// ESM Live Voting: premium 3D motorcycle visual + fireworks-only fallback sound.
window.HarleyKit = (function () {
  let audioCtx = null;

  function initAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && AC) audioCtx = new AC();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  // Web Audio fireworks fallback in case the embedded WAV is blocked or fails.
  function playFireworks() {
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

  // Premium 3D motorcycle render with a large, editable candidate portrait overlay.
  function createRiderRig(candidate, size = 'normal') {
    const wrap = document.createElement('div');
    wrap.className = 'harley-rig ' + (size === 'winner' ? 'harley-winner' : '');

    const smokeBox = document.createElement('div');
    smokeBox.className = 'exhaust-smoke-box';
    wrap.appendChild(smokeBox);

    const wind = document.createElement('div');
    wind.className = 'speed-lines';
    wind.innerHTML = '<span></span><span></span><span></span>';
    wrap.appendChild(wind);

    const scene = document.createElement('div');
    scene.className = 'bike-3d-scene';
    const bike = new Image();
    bike.className = 'bike-3d-render';
    bike.src = '/bike-3d.webp';
    bike.alt = '3D black and red racing motorcycle';
    bike.draggable = false;
    scene.appendChild(bike);

    const portrait = document.createElement('div');
    portrait.className = 'rider-portrait-3d';
    if (candidate && candidate.p) {
      const img = new Image();
      img.src = '/uploads/' + candidate.p;
      img.alt = candidate.n || 'Candidate portrait';
      portrait.appendChild(img);
    } else {
      const fallback = document.createElement('span');
      fallback.textContent = (candidate && candidate.e) || '🏁';
      portrait.appendChild(fallback);
    }
    scene.appendChild(portrait);
    wrap.appendChild(scene);
    return { el: wrap, smokeBox };
  }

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

  return { initAudio, playFireworks, createRiderRig, emitSmoke };
})();

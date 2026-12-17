// ESM Live Voting: premium 3D motorcycle visual + fireworks-only fallback sound.
window.HarleyKit = (function () {
  // No synthesized fireworks or engine audio. The original event WAV is played by screen.html.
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

  return { createRiderRig, emitSmoke };
})();

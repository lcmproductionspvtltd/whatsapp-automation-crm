/* Voice-note player with waveform, seek and speed. One shared <audio> element. */
'use strict';

// Waveform bars (decorative, stable per message)
function waveBars(seed, n = 34) {
  let x = hue(String(seed)) + 7,
    out = '';
  for (let i = 0; i < n; i++) {
    x = (x * 9301 + 49297) % 233280;
    const r = x / 233280;
    const env = Math.sin((i / (n - 1)) * Math.PI) * 0.55 + 0.45;
    out += `<i style="height:${Math.round(18 + r * 70 * env)}%"></i>`;
  }
  return out;
}
function voicePlayer(src, seed, { mic = false } = {}) {
  const bars = waveBars(seed);
  return `<div class="vp" data-src="${esc(src)}">
    <button class="vp-btn" type="button" aria-label="Play">${ic('play')}</button>
    <div class="vp-main">
      <div class="vp-wave"><div class="vp-bars">${bars}</div><div class="vp-fill"><div class="vp-bars">${bars}</div></div></div>
      <div class="vp-row"><span class="vp-time">0:00</span><button class="vp-speed" type="button">1×</button></div>
    </div>
    ${mic ? `<div class="vp-mic">${ic('mic', 'sm')}</div>` : ''}
  </div>`;
}
// One shared <audio> element drives every player on the page
const audio = new Audio();
audio.preload = 'metadata';
let activeVp = null;
function vpUi(vp, playing) {
  if (!vp) return;
  $('.vp-btn', vp).innerHTML = ic(playing ? 'pause' : 'play');
}
function vpProgress() {
  if (!activeVp || !activeVp.isConnected) return;
  const d = isFinite(audio.duration) ? audio.duration : 0;
  const p = d ? audio.currentTime / d : 0;
  const wave = $('.vp-wave', activeVp);
  const fill = $('.vp-fill', activeVp);
  fill.style.width = p * 100 + '%';
  $('.vp-bars', fill).style.setProperty('--w', wave.clientWidth + 'px');
  $('.vp-time', activeVp).textContent = audio.paused && !audio.currentTime ? mmss(d) : mmss(audio.currentTime);
}
audio.addEventListener('timeupdate', vpProgress);
audio.addEventListener('loadedmetadata', vpProgress);
audio.addEventListener('ended', () => {
  vpUi(activeVp, false);
  audio.currentTime = 0;
  vpProgress();
});
audio.addEventListener('pause', () => vpUi(activeVp, false));
audio.addEventListener('play', () => vpUi(activeVp, true));
document.addEventListener('click', (e) => {
  const vp = e.target.closest('.vp');
  if (!vp) return;
  if (e.target.closest('.vp-speed')) {
    const b = e.target.closest('.vp-speed');
    const next = { '1×': '1.5×', '1.5×': '2×', '2×': '1×' }[b.textContent] || '1×';
    b.textContent = next;
    if (activeVp === vp) audio.playbackRate = parseFloat(next);
    return;
  }
  const seek = e.target.closest('.vp-wave');
  if (activeVp !== vp) {
    if (activeVp) {
      vpUi(activeVp, false);
      $('.vp-fill', activeVp).style.width = '0';
    }
    activeVp = vp;
    audio.src = vp.dataset.src;
    audio.playbackRate = parseFloat($('.vp-speed', vp).textContent) || 1;
  }
  if (seek) {
    const r = seek.getBoundingClientRect();
    const go = () => {
      if (isFinite(audio.duration)) audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
    };
    if (audio.readyState >= 1) go();
    else audio.addEventListener('loadedmetadata', go, { once: true });
    if (audio.paused) audio.play().catch(fail);
    return;
  }
  if (audio.paused) audio.play().catch(() => toast('Could not play this audio in this browser', true));
  else audio.pause();
});

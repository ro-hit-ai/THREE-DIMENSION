import * as THREE from 'three';
import { createStage } from './stage.js';
import { createAvatar } from './avatar/index.js';
import { initUploadPanel } from './upload.js';

const stage = createStage(document.getElementById('stage'));
const avatar = createAvatar();
stage.scene.add(avatar.object3d);

// --- prefers-reduced-motion ---
const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const applyMotion = () => {
  avatar.setReducedMotion(mq.matches);
  if (mq.matches) setAutoRotate(false);
};

// --- auto-rotate toggle (off by default) ---
const autoBtn = document.getElementById('autorotate');
function setAutoRotate(on) {
  stage.setAutoRotate(on);
  autoBtn.setAttribute('aria-pressed', String(on));
  autoBtn.textContent = `Auto-rotate: ${on ? 'on' : 'off'}`;
}
autoBtn.addEventListener('click', () => setAutoRotate(autoBtn.getAttribute('aria-pressed') !== 'true'));
document.getElementById('reset-view').addEventListener('click', () => stage.resetView());
mq.addEventListener('change', applyMotion);
applyMotion();

// --- gesture buttons, generated from the avatar's gesture list ---
const gestureRow = document.getElementById('gestures');
const buttons = new Map();
for (const name of avatar.gestureNames) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = name[0].toUpperCase() + name.slice(1);
  b.addEventListener('click', () => {
    for (const other of buttons.values()) other.classList.remove('playing');
    b.classList.add('playing');
    avatar.play(name).then(() => {
      if (!avatar.isPlaying) b.classList.remove('playing');
    });
  });
  gestureRow.appendChild(b);
  buttons.set(name, b);
}

initUploadPanel(document.getElementById('upload-panel'));

// --- backend health badge ---
const badge = document.getElementById('health');
const badgeText = document.getElementById('health-text');
function showHealth(state, text) {
  badge.dataset.state = state;
  badgeText.textContent = text;
}
async function checkHealth() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    showHealth(data.status === 'ok' ? 'ok' : 'down', `Backend: ${data.status} (v${data.version})`);
  } catch {
    showHealth('down', 'Backend: offline');
  }
}
checkHealth();
setInterval(checkHealth, 5000);

// --- render loop ---
const clock = new THREE.Clock();
function frame() {
  avatar.update(clock.getDelta());
  stage.render();
  requestAnimationFrame(frame);
}
frame();

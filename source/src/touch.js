// Android / touch-screen overlay controls: twin-stick look + movement + action buttons.
// Uses PointerEvents with pointerId tracking so left thumbstick, right look-drag, and action buttons work simultaneously.
import { TRAPS } from './contracts.js';

const LOOK_SENS = 1.4;
const DEADZONE = 0.12;

export function createTouchControls({ uiRoot, input, params, getBuild }) {
  const q = (s) => uiRoot.querySelector(s);
  const layer = q('[data-bind="touchLayer"]');
  const lookEl = q('[data-bind="touchLook"]');
  const stickEl = q('[data-bind="touchStick"]');
  const knobEl = q('[data-bind="stickKnob"]');
  const btns = {};
  for (const b of layer.querySelectorAll('[data-tact]')) btns[b.dataset.tact] = b;

  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
  const pTouch = params.get('touch');
  let enabled = pTouch === '1' ? true : pTouch === '0' ? false : hasTouch;

  let stickPtr = null, stickCx = 0, stickCy = 0, stickMax = 44;
  let lookPtr = null, lookX = 0, lookY = 0;
  let firePtr = null;

  function resetAll() {
    stickPtr = null; lookPtr = null; firePtr = null;
    input.stick.x = 0; input.stick.y = 0;
    input.touchFire = false;
    knobEl.style.transform = '';
    for (const b of Object.values(btns)) b.classList.remove('active');
  }

  function setEnabled(on) {
    enabled = !!on;
    layer.hidden = !enabled;
    uiRoot.classList.toggle('touch-on', enabled);
    if (enabled) {
      input.forceMode('touch');
    } else {
      resetAll();
      if (input.mode === 'touch') {
        const lockOk = !!(document.getElementById('c')?.requestPointerLock && 'pointerLockElement' in document);
        input.forceMode(lockOk ? 'lock' : 'drag');
      }
    }
  }

  // ---- virtual left thumbstick ----
  function updateStick(cx, cy) {
    let dx = cx - stickCx, dy = cy - stickCy;
    const dist = Math.hypot(dx, dy);
    if (dist > stickMax) { dx = (dx / dist) * stickMax; dy = (dy / dist) * stickMax; }
    knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const nx = dx / stickMax, ny = dy / stickMax;
    const mag = Math.hypot(nx, ny);
    if (mag < DEADZONE) { input.stick.x = 0; input.stick.y = 0; }
    else {
      const s = (mag - DEADZONE) / (1 - DEADZONE);
      input.stick.x = (nx / mag) * s;
      input.stick.y = -(ny / mag) * s; // up on screen = +forward
    }
  }

  stickEl.addEventListener('pointerdown', (e) => {
    if (!enabled || !input.enabled || stickPtr !== null) return;
    e.preventDefault(); e.stopPropagation();
    stickPtr = e.pointerId;
    try { stickEl.setPointerCapture(e.pointerId); } catch {}
    const r = stickEl.getBoundingClientRect();
    stickCx = r.left + r.width / 2;
    stickCy = r.top + r.height / 2;
    stickMax = Math.max(28, r.width * 0.4);
    updateStick(e.clientX, e.clientY);
  });
  stickEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickPtr) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  });
  const endStick = (e) => {
    if (e.pointerId !== stickPtr) return;
    stickPtr = null;
    input.stick.x = 0; input.stick.y = 0;
    knobEl.style.transform = '';
  };
  stickEl.addEventListener('pointerup', endStick);
  stickEl.addEventListener('pointercancel', endStick);

  // ---- camera look drag zone ----
  lookEl.addEventListener('pointerdown', (e) => {
    if (!enabled || !input.enabled || lookPtr !== null) return;
    e.preventDefault();
    lookPtr = e.pointerId;
    lookX = e.clientX; lookY = e.clientY;
    try { lookEl.setPointerCapture(e.pointerId); } catch {}
  });
  lookEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookPtr) return;
    e.preventDefault();
    const ddx = e.clientX - lookX, ddy = e.clientY - lookY;
    lookX = e.clientX; lookY = e.clientY;
    input.addLook(ddx * LOOK_SENS, ddy * LOOK_SENS);
  });
  const endLook = (e) => {
    if (e.pointerId === lookPtr) lookPtr = null;
  };
  lookEl.addEventListener('pointerup', endLook);
  lookEl.addEventListener('pointercancel', endLook);

  // ---- action buttons ----
  const tapMap = {
    jump: 'Space',
    dash: 'ShiftLeft',
    swap: 'KeyQ',
    build: 'KeyB',
    rot: 'KeyR',
    wave: 'KeyG',
    pause: 'KeyP',
  };

  for (const [act, btn] of Object.entries(btns)) {
    btn.addEventListener('pointerdown', (e) => {
      if (!enabled || !input.enabled) return;
      e.preventDefault(); e.stopPropagation();
      btn.classList.add('active');
      try { btn.setPointerCapture(e.pointerId); } catch {}
      if (act === 'fire') {
        firePtr = e.pointerId;
        if (getBuild()) input.press('Mouse0');
        else input.touchFire = true;
      } else if (act === 'blow') {
        input.press(getBuild() ? 'KeyX' : 'KeyE');
      } else if (tapMap[act]) {
        input.press(tapMap[act]);
      }
    });
    const releaseBtn = (e) => {
      btn.classList.remove('active');
      if (act === 'fire' && e.pointerId === firePtr) {
        firePtr = null;
        input.touchFire = false;
      }
    };
    btn.addEventListener('pointerup', releaseBtn);
    btn.addEventListener('pointercancel', releaseBtn);
  }

  function sync(S, ctl) {
    if (!enabled) return;
    const b = ctl.build;
    btns.fire.textContent = b ? 'PLACE' : 'FIRE';
    btns.fire.classList.toggle('build', b);
    btns.blow.textContent = b ? 'SELL' : 'BLOW';
    btns.blow.classList.toggle('sell', b);
    btns.build.classList.toggle('on', b);
    btns.rot.hidden = !b || TRAPS[ctl.trap].dirs <= 1;
    btns.wave.hidden = S.phase !== 'build';
    btns.dash.classList.toggle('cd', S.player.dashCd > 0);
    btns.blow.classList.toggle('cd', !b && S.player.blowCd > 0);
  }

  setEnabled(enabled);
  return {
    get enabled() { return enabled; },
    setEnabled,
    reset: resetAll,
    sync,
  };
}

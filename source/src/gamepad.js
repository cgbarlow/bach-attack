// Gamepad API support for paired Xbox / PlayStation / Bluetooth controllers on Android, tablets, and desktop.
const DEADZONE = 0.15;
const LOOK_SPEED = 980; // pixels/sec equivalent at full stick deflection

function dead(x, y) {
  const m = Math.hypot(x, y);
  if (m < DEADZONE) return [0, 0];
  const s = Math.min(1, (m - DEADZONE) / (1 - DEADZONE));
  // slight curve for fine aiming near center + fast turns at full tilt
  const k = (s * (0.45 + 0.55 * s)) / m;
  return [x * k, y * k];
}

export function createGamepad({ input, hud, getState, getBuild }) {
  const prev = new Map();
  let padStick = { x: 0, y: 0 };
  let padFire = false;
  let padAlt = false;

  addEventListener('gamepadconnected', (e) => {
    hud.toast(`Controller connected: ${e.gamepad.id.split('(')[0].trim()}`);
  });
  addEventListener('gamepaddisconnected', () => {
    padStick.x = 0; padStick.y = 0; padFire = false;
    hud.toast('Controller disconnected');
  });

  function poll(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let mx = 0, my = 0, fire = false, alt = false;
    const state = getState();
    const build = getBuild();

    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      let p = prev.get(gp.index);
      if (!p) { p = new Array(20).fill(false); prev.set(gp.index, p); }

      const ax = gp.axes || [];
      const [lx, ly] = dead(ax[0] || 0, ax[1] || 0);
      const [rx, ry] = dead(ax[2] || 0, ax[3] || 0);
      mx += lx; my -= ly; // up on stick = +forward

      if (state === 'playing' && (rx || ry)) {
        input.addLook(rx * LOOK_SPEED * dt, ry * LOOK_SPEED * dt);
      }

      const b = gp.buttons || [];
      const held = (i) => !!(b[i] && (b[i].pressed || b[i].value > 0.25));
      const edge = (i) => {
        const now = held(i);
        const hit = now && !p[i];
        p[i] = now;
        return hit;
      };

      const aHit = edge(0), bHit = edge(1), xHit = edge(2), yHit = edge(3);
      const lbHit = edge(4), rbHit = edge(5), ltHit = edge(6), rtHit = edge(7);
      const backHit = edge(8), startHit = edge(9), r3Hit = edge(11);
      const duHit = edge(12), ddHit = edge(13), dlHit = edge(14), drHit = edge(15);

      if (state === 'title') {
        if (aHit || startHit) input.press('Enter');
      } else if (state === 'over') {
        if (aHit || startHit) input.press('Enter');
      } else if (state === 'paused') {
        if (aHit || bHit || startHit) input.press('KeyP');
      } else if (state === 'playing') {
        if (startHit) input.press('KeyP');
        if (backHit) input.press('KeyG');
        if (aHit) input.press('Space');
        if (bHit) input.press('ShiftLeft');
        if (xHit) input.press('KeyB');
        if (yHit) input.press('SwapWep');
        if (r3Hit) input.press('RecenterLook');
        if (ddHit) input.press('KeyF'); // Rain of Chips
        if (build) {
          if (ltHit) input.press('KeyX');
          if (rtHit) input.press('Mouse0');
          if (rbHit) input.press('KeyR');
          if (duHit) input.press('KeyU');
          if (lbHit || dlHit) input.wheel = (input.wheel || 0) - 1;
          if (drHit) input.wheel = (input.wheel || 0) + 1;
        } else {
          if (held(7)) fire = true;
          if (held(6)) { alt = true; if (ltHit) input.press('Mouse2'); }
          if (held(6) && held(7) && (ltHit || rtHit)) input.press('KeyF');
        }
      }
    }

    padStick.x = Math.max(-1, Math.min(1, mx));
    padStick.y = Math.max(-1, Math.min(1, my));
    padFire = fire;
    padAlt = alt;
  }

  return {
    poll,
    get stick() { return padStick; },
    get fire() { return padFire; },
    get altHold() { return padAlt; },
  };
}

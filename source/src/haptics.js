// Mobile + Gamepad haptic feedback controller:
// - Enabled by default on touch/mobile devices (and when a rumble-capable gamepad connects, unless explicitly disabled)
// - Toggleable in the Pause menu (persisted in localStorage)
// - Drives both navigator.vibrate() and attached/Bluetooth Gamepad vibrationActuator / hapticActuators.
const VIB_KEY = 'bach.vibrate';

export function createHaptics({ onChange } = {}) {
  const isTouchDevice =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

  let savedPref = (() => { try { return localStorage.getItem(VIB_KEY); } catch { return null; } })();
  let enabled = savedPref === '1' ? true : savedPref === '0' ? false : isTouchDevice;

  const hasDeviceVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const getPads = () => {
    try { return (typeof navigator !== 'undefined' && navigator.getGamepads) ? navigator.getGamepads() : []; }
    catch { return []; }
  };
  const hasPadRumble = (gp) => !!(gp && gp.connected && (gp.vibrationActuator?.playEffect || gp.hapticActuators?.[0]?.pulse));
  const supported = () => hasDeviceVibrate() || Array.from(getPads()).some(hasPadRumble);

  function rumblePads(pattern) {
    const pads = getPads();
    if (!pads || !pads.length) return;
    const isArr = Array.isArray(pattern);
    const duration = isArr
      ? Math.min(350, pattern.reduce((a, b) => a + b, 0))
      : Math.max(22, Math.min(200, +pattern || 22));
    const strong = isArr ? 0.85 : duration >= 30 ? 0.65 : 0.35;
    const weak = isArr ? 0.65 : duration >= 30 ? 0.45 : 0.25;
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      if (gp.vibrationActuator && typeof gp.vibrationActuator.playEffect === 'function') {
        try {
          gp.vibrationActuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration,
            weakMagnitude: weak,
            strongMagnitude: strong,
          })?.catch?.(() => {});
        } catch {}
      } else if (gp.hapticActuators && gp.hapticActuators[0] && typeof gp.hapticActuators[0].pulse === 'function') {
        try { gp.hapticActuators[0].pulse(strong, duration)?.catch?.(() => {}); } catch {}
      }
    }
  }

  function stopPads() {
    for (const gp of getPads()) {
      if (gp?.vibrationActuator && typeof gp.vibrationActuator.reset === 'function') {
        try { gp.vibrationActuator.reset()?.catch?.(() => {}); } catch {}
      }
    }
  }

  if (typeof addEventListener === 'function') {
    addEventListener('gamepadconnected', (e) => {
      if (!enabled && savedPref !== '0' && hasPadRumble(e.gamepad)) {
        enabled = true;
        onChange && onChange(true);
      }
    });
  }

  let lastPulseAt = 0;

  function pulse(pattern, priority = false) {
    if (!enabled) return false;
    const now = performance.now();
    if (!priority && now - lastPulseAt < 65) return false;
    lastPulseAt = now;
    let ok = false;
    if (hasDeviceVibrate()) {
      try { ok = navigator.vibrate(pattern) || ok; } catch {}
    }
    rumblePads(pattern);
    return ok;
  }

  function setEnabled(on) {
    enabled = !!on;
    savedPref = enabled ? '1' : '0';
    try { localStorage.setItem(VIB_KEY, savedPref); } catch {}
    if (!enabled) {
      if (hasDeviceVibrate()) { try { navigator.vibrate(0); } catch {} }
      stopPads();
    }
    onChange && onChange(enabled);
    return enabled;
  }

  function toggle() {
    const next = setEnabled(!enabled);
    if (next) pulse(24, true);
    return next;
  }

  return {
    get enabled() { return enabled; },
    get supported() { return supported(); },
    pulse,
    setEnabled,
    toggle,
  };
}

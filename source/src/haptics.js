// Mobile haptic feedback controller: enabled by default on touch/mobile devices,
// toggleable in the Pause menu (persisted in localStorage).
const VIB_KEY = 'bach.vibrate';

export function createHaptics({ onChange } = {}) {
  const isTouchDevice =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

  let enabled = (() => {
    try {
      const v = localStorage.getItem(VIB_KEY);
      if (v === '1') return true;
      if (v === '0') return false;
    } catch {}
    return isTouchDevice;
  })();

  const supported = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  function pulse(pattern) {
    if (!enabled || !supported()) return false;
    try { return navigator.vibrate(pattern); } catch { return false; }
  }

  function setEnabled(on) {
    enabled = !!on;
    try { localStorage.setItem(VIB_KEY, enabled ? '1' : '0'); } catch {}
    if (!enabled && supported()) { try { navigator.vibrate(0); } catch {} }
    onChange && onChange(enabled);
    return enabled;
  }

  function toggle() {
    const next = setEnabled(!enabled);
    if (next) pulse(20);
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

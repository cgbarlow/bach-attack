// Cross-device fullscreen + mobile landscape orientation controller with webkit prefix,
// iOS standalone/PWA fallback, and Keyboard Lock ('Escape') so desktop Esc pauses instead of dropping fullscreen.
const LAND_KEY = 'bach.landscape';

export function createFullscreen({ onChange, onUnsupported, onLandscapeChange } = {}) {
  const doc = document;
  const el = doc.documentElement;
  let landscapePref = (() => {
    try {
      const v = localStorage.getItem(LAND_KEY);
      if (v === '1') return true;
      if (v === '0') return false;
    } catch {}
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  })();

  const isStandalone = () =>
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) ||
    navigator.standalone === true;

  const isSupported = () =>
    !!((doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && (el.requestFullscreen || el.webkitRequestFullscreen));

  const isActive = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement || isStandalone());

  const canLockOrientation = () => !!(typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.lock === 'function');

  async function lockLandscape() {
    if (!canLockOrientation()) return false;
    try { await screen.orientation.lock('landscape'); return true; } catch { return false; }
  }

  function unlockOrientation() {
    if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.unlock === 'function') {
      try { screen.orientation.unlock(); } catch {}
    }
  }

  async function lockEscape() {
    if (navigator.keyboard && typeof navigator.keyboard.lock === 'function') {
      try { await navigator.keyboard.lock(['Escape']); } catch {}
    }
  }

  function unlockEscape() {
    if (navigator.keyboard && typeof navigator.keyboard.unlock === 'function') {
      try { navigator.keyboard.unlock(); } catch {}
    }
  }

  async function enter() {
    if (isStandalone()) {
      onUnsupported && onUnsupported('standalone');
      return false;
    }
    if (!isSupported()) {
      onUnsupported && onUnsupported('ios');
      return false;
    }
    try {
      if (el.requestFullscreen) {
        try { await el.requestFullscreen({ navigationUI: 'hide' }); }
        catch { await el.requestFullscreen(); }
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
      if (landscapePref) await lockLandscape();
      return true;
    } catch {
      onUnsupported && onUnsupported('blocked');
      return false;
    }
  }

  async function exit() {
    unlockEscape();
    unlockOrientation();
    try {
      if (doc.fullscreenElement && doc.exitFullscreen) await doc.exitFullscreen();
      else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    } catch {}
  }

  function toggle() {
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return exit();
    return enter();
  }

  async function setLandscape(on) {
    landscapePref = !!on;
    try { localStorage.setItem(LAND_KEY, landscapePref ? '1' : '0'); } catch {}
    onLandscapeChange && onLandscapeChange(landscapePref);
    if (!landscapePref) {
      unlockOrientation();
      return { ok: true, locked: false };
    }
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement && !isStandalone() && isSupported()) {
      await enter();
    }
    const locked = await lockLandscape();
    return { ok: locked, locked };
  }

  function toggleLandscape() {
    // If landscapePref is on but we aren't fullscreen/landscape yet, activate it instead of turning it off
    if (landscapePref && !isActive() && isSupported()) return setLandscape(true);
    return setLandscape(!landscapePref);
  }

  function handleChange() {
    const active = isActive();
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      lockEscape();
      if (landscapePref) lockLandscape();
    } else {
      unlockEscape();
      if (!isStandalone()) unlockOrientation();
    }
    onChange && onChange(active);
  }

  doc.addEventListener('fullscreenchange', handleChange);
  doc.addEventListener('webkitfullscreenchange', handleChange);

  return {
    get active() { return isActive(); },
    get supported() { return isSupported(); },
    get standalone() { return isStandalone(); },
    get landscape() { return landscapePref; },
    get canLockOrientation() { return canLockOrientation(); },
    enter,
    exit,
    toggle,
    setLandscape,
    toggleLandscape,
  };
}

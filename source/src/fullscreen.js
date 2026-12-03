// Cross-device fullscreen controller with webkit prefix, iOS standalone/PWA fallback,
// and Keyboard Lock ('Escape') so desktop Esc pauses instead of immediately dropping fullscreen.
export function createFullscreen({ onChange, onUnsupported } = {}) {
  const doc = document;
  const el = doc.documentElement;

  const isStandalone = () =>
    (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) ||
    navigator.standalone === true;

  const isSupported = () =>
    !!((doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && (el.requestFullscreen || el.webkitRequestFullscreen));

  const isActive = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement || isStandalone());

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
      return true;
    } catch {
      onUnsupported && onUnsupported('blocked');
      return false;
    }
  }

  async function exit() {
    unlockEscape();
    try {
      if (doc.fullscreenElement && doc.exitFullscreen) await doc.exitFullscreen();
      else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    } catch {}
  }

  function toggle() {
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return exit();
    return enter();
  }

  function handleChange() {
    const active = isActive();
    if (doc.fullscreenElement || doc.webkitFullscreenElement) lockEscape();
    else unlockEscape();
    onChange && onChange(active);
  }

  doc.addEventListener('fullscreenchange', handleChange);
  doc.addEventListener('webkitfullscreenchange', handleChange);

  return {
    get active() { return isActive(); },
    get supported() { return isSupported(); },
    get standalone() { return isStandalone(); },
    enter,
    exit,
    toggle,
  };
}

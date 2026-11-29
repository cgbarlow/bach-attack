// PlayCanvas render pass + quality governor (?q=high|med|low; auto-steps down if FPS < 40).
export function createPost(app, sun, params) {
  const q = params.get('q') || 'high';
  let tier = q === 'low' ? 0 : q === 'med' ? 1 : 2;

  function applyTier() {
    app.graphicsDevice.maxPixelRatio = tier === 0 ? 1 : Math.min(window.devicePixelRatio || 1, tier === 1 ? 1.5 : 2);
    if (sun && sun.light) sun.light.castShadows = tier > 0;
  }
  applyTier();

  let slowT = 0;
  function update(dt) {
    if (q !== 'high') return;
    if (dt > 0.032) {
      slowT += dt;
      if (slowT > 2.5 && tier > 0) { tier--; applyTier(); slowT = 0; }
    } else {
      slowT = Math.max(0, slowT - dt * 0.5);
    }
  }

  function render() {
    app.render();
  }

  return { update, render };
}

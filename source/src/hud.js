// Minimal DOM HUD. Reads sim state (never writes it); main.js forwards UI actions through callbacks.
import { TRAPS, ENEMIES, WEAPONS, PLAYER, WAVES_PER_LEVEL, CHIPS, WORKBENCH_PERKS } from './contracts.js';

const ICON = { gull: '🐦', magpie: '🐦‍⬛', shaman: '🪶', possum: '🐾', raider: '🐏', mower: '🚜', boss: '👷' };

export function createHUD(root) {
  const $ = (b) => root.querySelector(`[data-bind="${b}"]`);
  const els = {};
  for (const n of root.querySelectorAll('[data-bind]')) els[n.dataset.bind] = n;
  const screens = {
    hud: root.querySelector('#hud'),
    title: root.querySelector('#title'),
    pause: root.querySelector('#pause'),
    over: root.querySelector('#over'),
    levelClear: root.querySelector('#levelClear'),
    workbench: root.querySelector('#workbench'),
  };
  const cache = {};
  const set = (k, v, html) => { if (cache[k] === v) return; cache[k] = v; if (html) els[k].innerHTML = v; else els[k].textContent = v; };

  // hotbar
  const slots = TRAPS.map((t, i) => {
    const d = document.createElement('div');
    d.className = 'slot';
    d.innerHTML = `<span class="k">${t.key}</span><div class="sw" style="background:${t.color}"></div><div class="n">${t.name}</div><div class="c">${t.cost}</div><div class="m">${t.mount === 'ceil' ? 'overhead' : t.mount === 'any' ? 'floor/roof' : t.mount}</div>`;
    d.title = t.blurb;
    d.dataset.slot = i;
    els.hotbar.appendChild(d);
    return d;
  });

  function show(name) {
    root.dataset.state = name;
    screens.title.hidden = name !== 'title';
    screens.pause.hidden = name !== 'paused';
    screens.over.hidden = name !== 'over';
    screens.levelClear.hidden = name !== 'levelClear';
    screens.workbench.hidden = name !== 'workbench';
    screens.hud.hidden = name === 'title' || name === 'workbench' || name === 'levelClear';
  }

  let calloutRaf = 0, bannerRaf = 0, comRaf = 0;
  function reshow(el, prevRaf, setRaf) {
    el.classList.remove('show');
    if (prevRaf) cancelAnimationFrame(prevRaf);
    setRaf(requestAnimationFrame(() => el.classList.add('show')));
  }
  let calloutTimer = 0;
  function callout(text, chain) {
    const c = els.callout, ch = els.calloutChain;
    c.textContent = text; ch.textContent = chain || '';
    c.classList.remove('show'); ch.classList.remove('show');
    if (calloutRaf) cancelAnimationFrame(calloutRaf);
    calloutRaf = requestAnimationFrame(() => { c.classList.add('show'); ch.classList.add('show'); });
    calloutTimer = 1.6;
  }
  function banner(text, sub, color = '#fff') {
    const b = els.banner;
    b.textContent = text;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    b.style.color = color;
    reshow(b, bannerRaf, (id) => { bannerRaf = id; });
  }
  function toast(text, cls = '') {
    if (els.toasts.firstChild && els.toasts.firstChild.textContent === text) return;
    const t = document.createElement('div');
    t.className = 'toast ' + cls; t.textContent = text;
    els.toasts.prepend(t);
    while (els.toasts.children.length > 3) els.toasts.lastChild.remove();
    setTimeout(() => t.remove(), 3000);
  }

  // floating numbers (capped at 20 pooled DOM nodes to stay fast during big waves)
  const floaters = [];
  function floater(text, cls, wx, wy, wz) {
    let f = floaters.find((x) => x.life <= 0);
    if (!f) {
      if (floaters.length >= 20) {
        f = floaters.reduce((a, b) => (a.life < b.life ? a : b));
      } else {
        const el = document.createElement('div'); el.className = 'fl'; els.floaters.appendChild(el);
        f = { el, life: 0, op: -1 }; floaters.push(f);
      }
    }
    f.el.textContent = text; f.el.className = 'fl ' + (cls || ''); f.el.style.display = '';
    f.x = wx; f.y = wy; f.z = wz; f.life = 0.85; f.vy = 1.6; f.jx = (Math.random() - 0.5) * 0.6; f.op = -1;
  }
  function updateFloaters(dt, project) {
    for (const f of floaters) {
      if (f.life <= 0) continue;
      f.life -= dt; f.y += f.vy * dt; f.vy *= 0.96;
      const p = project(f.x + f.jx, f.y, f.z);
      if (f.life <= 0 || !p) { f.el.style.display = 'none'; f.life = 0; continue; }
      f.el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0) translate(-50%,-50%) scale(${(0.8 + Math.min(1, (0.85 - f.life) * 6) * 0.3).toFixed(2)})`;
      const op = Math.min(1, f.life * 2.5);
      if (Math.abs(op - f.op) > 0.04) { f.op = op; f.el.style.opacity = op.toFixed(2); }
    }
  }

  // speech bubbles (capped at 4 pooled DOM nodes)
  const bubbles = [];
  function speech(text, getPos, cls = '', life = 2.0) {
    let b = bubbles.find((x) => x.life <= 0);
    if (!b) {
      if (bubbles.length >= 4) {
        if (cls === 'pest') return; // never drop Bazza or important bubbles for spammy pest chatter
        b = bubbles.reduce((a, c) => (a.life < c.life ? a : c));
      } else {
        const el = document.createElement('div'); els.speech.appendChild(el); b = { el, life: 0, op: -1 }; bubbles.push(b);
      }
    }
    b.el.className = 'speech ' + cls; b.el.textContent = text; b.el.style.display = ''; b.getPos = getPos; b.life = life; b.max = life; b.op = -1;
  }
  function updateBubbles(dt, project) {
    for (const b of bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const w = b.getPos(); const p = w && project(w.x, w.y, w.z);
      if (b.life <= 0 || !p) { b.el.style.display = 'none'; b.life = 0; continue; }
      const pop = Math.min(1, (b.max - b.life) * 8);
      b.el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0) translate(-50%, -100%) scale(${(0.6 + 0.4 * pop).toFixed(2)})`;
      const op = Math.min(1, b.life * 3);
      if (Math.abs(op - b.op) > 0.04) { b.op = op; b.el.style.opacity = op.toFixed(2); }
    }
  }
  // commentator call-out: big slammed text across the top centre
  let comT = 0;
  function commentary(text, name) {
    const el = els.commentary;
    el.textContent = text; el.dataset.clip = name;
    reshow(el, comRaf, (id) => { comRaf = id; });
  }
  let splatT = 0;
  function splat() { splatT = 3.2; for (const i of els.splat.querySelectorAll('i')) i.style.transform = `rotate(${Math.random() * 360}deg) scale(${0.8 + Math.random() * 0.5})`; }

  // pooled 3-second gravy root countdown badges (zero-GC, textContent only)
  const gravyTimers = [];
  function updateGravyTimers(S, project) {
    let j = 0;
    for (let i = 0; i < S.enemies.length && j < 8; i++) {
      const e = S.enemies[i];
      if (!e.gravyRootT || e.gravyRootT <= 0) continue;
      const p = project(e.x, e.y + ENEMIES[e.type].height + 0.9, e.z);
      if (!p) continue;
      let el = gravyTimers[j];
      if (!el) { el = document.createElement('div'); el.className = 'fl gravy-tm'; els.floaters.appendChild(el); gravyTimers[j] = el; }
      el.style.display = '';
      el.textContent = `STUCK ${e.gravyRootT.toFixed(1)}s`;
      el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0) translate(-50%,-50%)`;
      j++;
    }
    for (; j < gravyTimers.length; j++) gravyTimers[j].style.display = 'none';
  }

  let dmgFlash = 0;
  function hurt() { dmgFlash = 1; }
  let lastSlotMoney = -1, lastSlotBuild = null, lastSlotTrap = -1;
  const setStyle = (k, el, prop, val) => { if (cache[k] === val) return; cache[k] = val; el.style[prop] = val; };

  function update(dt, S, v) {
    const P = S.player, W = S.waveDef;
    set('waveNo', `LVL ${S.level} · WAVE ${Math.min(S.wave + 1, WAVES_PER_LEVEL)}/${WAVES_PER_LEVEL}`);
    set('waveName', W.name);
    const iq = Math.round(Math.min(0.9, Math.max(0, (S.level - 1) * 0.16 + S.wave * 0.015 - 0.04)) * 100);
    set('levelName', `${S.layout.name} · PEST IQ ${iq}${iq >= 50 ? ' 🧠' : ''}`);
    if (S.phase === 'build') {
      set('waveStatus', `Build time: <b>${Math.ceil(S.buildT)}s</b> — press <kbd>G</kbd> to send 'em early`, true);
      const counts = {};
      for (const [type, n] of W.groups) counts[type] = (counts[type] || 0) + n;
      set('wavePreview', 'Incoming: ' + Object.entries(counts).map(([t, n]) => `<span>${ICON[t]} ${n}× ${ENEMIES[t].name}</span>`).join(''), true);
    } else if (S.phase === 'wave') {
      const left = S.spawnQ.length + S.enemies.length;
      set('waveStatus', `Pests remaining: <b>${left}</b> / ${S.waveTotal}`, true);
      set('wavePreview', '', true);
    } else if (S.phase === 'levelClear') {
      set('waveStatus', 'Level sorted! Packing the traps into the ute…');
      set('wavePreview', '', true);
    } else {
      set('waveStatus', 'The chilly bin\'s empty…');
      set('wavePreview', '', true);
    }
    set('money', String(S.money));
    set('fridgeTxt', `${S.fridge}/${S.fridgeMax}`);
    const ff = S.fridge / S.fridgeMax;
    setStyle('fridgeW', els.fridgeBar, 'width', (ff * 100).toFixed(1) + '%');
    els.fridgeBar.classList.toggle('low', ff < 0.35);
    setStyle('hpW', els.hpBar, 'width', ((P.hp / PLAYER.hp) * 100).toFixed(1) + '%');
    setStyle('fizzW', els.fizzBar, 'width', (((P.fizz || 0) / (P.fizzMax || 100)) * 100).toFixed(1) + '%');
    const sh = P.shakeT > 0;
    els.shakeGauge.hidden = !sh;
    if (sh) {
      const pct = Math.min(1, P.shakeT / 1.5), over = P.shakeT > 2.2;
      setStyle('shakeW', els.shakeBar, 'width', (pct * 100).toFixed(0) + '%');
      els.shakeGauge.classList.toggle('over', over);
      set('shakeTxt', over ? 'ABOUT TO BLOW!!' : pct >= 1 ? 'MAX PRESSURE!' : `SHAKING ${Math.round(pct * 100)}%`);
    }
    set('weapon', WEAPONS[P.weapon].name);
    set('altName', `${WEAPONS[P.weapon].altName} (${WEAPONS[P.weapon].altCost})`);
    els.dashPip.classList.toggle('cd', P.dashCd > 0);
    els.mutePip.classList.toggle('off', v.muted);
    set('mutePip', v.muted ? 'MUTED M' : 'SOUND M');

    if (lastSlotMoney !== S.money || lastSlotBuild !== v.build || lastSlotTrap !== v.trap) {
      lastSlotMoney = S.money; lastSlotBuild = v.build; lastSlotTrap = v.trap;
      slots.forEach((s, i) => { s.classList.toggle('sel', v.build && v.trap === i); s.classList.toggle('poor', S.money < TRAPS[i].cost); });
    }
    els.buildBanner.classList.toggle('on', v.build);

    // reticle: screen centre in lock mode, the cursor in drag mode
    const ch = els.crosshair;
    setStyle('chX', ch, 'left', v.reticleX + 'px'); setStyle('chY', ch, 'top', v.reticleY + 'px');
    ch.classList.toggle('build', v.build);
    ch.classList.toggle('hit', v.hitMark > 0);
    if (v.build && v.place) {
      const q = v.place;
      const T = TRAPS[v.trap];
      const dirTxt = T.dirs === 4 ? ['East →', 'South ↓', 'West ←', 'North ↑'][v.rot % 4] : T.dirs === 3 ? ['Straight', 'Angled Right', 'Angled Left'][v.rot % 3] : '';
      const upTxt = q.upId ? ` · E/U ${q.upRepair ? 'repair' : 'T' + (q.upTier + 1)} (${q.upCost})` : '';
      const sellTxt = q.sellId ? ` · X sell (+${q.sellVal})` : '';
      const txt = q.ok ? `${T.name} — ${q.cost}${dirTxt ? ` · ${dirTxt} (R)` : ''}` : (q.reason + upTxt + sellTxt);
      set('placeTip', txt);
      els.placeTip.className = 'place-tip ' + (q.ok || q.upId ? 'ok' : 'bad');
    } else set('placeTip', '');

    set('modeLine', v.mode === 'touch' ? '📱 Touch Controls active' : v.mode === 'lock' ? (v.locked ? '🖱 Mouse Look active · Esc/Tab frees the cursor' : '🖱 Click canvas for Mouse Look') : '🖐 Right-Drag to Orbit · aim follows your cursor');
    set('otherMode', v.mode === 'lock' ? 'drag-orbit' : 'mouse-look');
    set('touchState', v.touch ? 'On' : 'Off');
    set('hudMinState', v.hudMin ? 'On' : 'Off');
    set('invYState', v.invertY ? 'On' : 'Off');
    const C = S.combo;
    set('streak', C.streak > 1 ? `×${C.streak} COMBO STREAK` : '');
    set('deadMsg', P.dead ? `Munted! Back in ${Math.ceil(P.respawnT)}…` : P.freezeT > 0 ? `FROZEN SOLID! ${P.freezeT.toFixed(1)}s` : '');
    els.deadMsg.classList.toggle('on', P.dead || P.freezeT > 0);

    dmgFlash = Math.max(0, dmgFlash - dt * 2.2);
    setStyle('dmgOp', els.damage, 'opacity', Math.max(dmgFlash, P.hp < 35 && !P.dead ? 0.35 + 0.15 * Math.sin(S.t * 6) : 0).toFixed(2));
    updateFloaters(dt, v.project);
    updateBubbles(dt, v.project);
    updateGravyTimers(S, v.project);
    const cf = Math.min(1, S.chipMeter / CHIPS.need), ready = cf >= 1 && !S.rain.active;
    setStyle('chipH', els.chipFill, 'height', (cf * 56).toFixed(1) + 'px');
    els.chipGauge.classList.toggle('ready', ready);
    set('chipText', S.rain.active ? 'POURING!' : ready ? 'READY! PRESS' : `RAIN OF CHIPS ${Math.floor(cf * 100)}%`);
    els.rainOverlay.classList.toggle('on', S.rain.active);
    splatT = Math.max(0, splatT - dt);
    els.splat.style.opacity = Math.min(1, splatT / 1.2).toFixed(2);
  }

  function gameOver(S) {
    let best = S.level;
    try { best = Math.max(best, +(localStorage.getItem('bach.best') || 0)); localStorage.setItem('bach.best', String(best)); } catch {}
    set('overTitle', 'YEAH, NAH…');
    set('overSub', `The pests cleaned out the fridge at ${S.layout.name}. Harden up and have another crack.`);
    set('overStats', `<span>Level reached</span><b>${S.level}</b><span>Best level ever</span><b>${best}</b><span>Waves survived</span><b>${(S.level - 1) * WAVES_PER_LEVEL + S.wave}</b><span>Pests sorted</span><b>${S.stats.kills}</b><span>Yeeted into the compost</span><b>${S.stats.yeets}</b><span>Trap combos</span><b>${S.stats.combos}</b><span>Best combo streak</span><b>${S.combo.best}</b><span>Beers left</span><b>${S.fridge}</b>`, true);
  }

  function showLevelClear(S, meta) {
    const t = S.levelRating || 1;
    set('clearTitle', `LEVEL ${S.level} SORTED!`);
    set('clearSub', `${S.layout.name} defended — earned ${t} Golden Tinn${t > 1 ? 'ies' : 'y'}!`);
    set('clearTinnies', '🍺'.repeat(t) + '☆'.repeat(5 - t));
    set('clearStats', `<span>Beers left</span><b>${S.fridge}/${S.fridgeMax}</b><span>Clear time</span><b>${Math.round(S.levelElapsed)}s</b><span>Golden Tinnies</span><b>+${t}</b><span>Total Bank</span><b>${meta.tinnies} 🍺</b>`, true);
    set('clearBank', String(meta.tinnies));
  }

  function renderWorkbench(meta) {
    set('titleTinnies', String(meta.tinnies));
    set('wbTinnies', String(meta.tinnies));
    set('clearBank', String(meta.tinnies));
    els.wbGrid.innerHTML = WORKBENCH_PERKS.map((p) => {
      const rank = meta.perks[p.id] || 0;
      const maxed = rank >= p.max;
      const cost = maxed ? 0 : p.costs[rank];
      const canBuy = !maxed && meta.tinnies >= cost;
      return `<div class="perk-card"><h4><span>${p.name}</span><span>${rank}/${p.max}</span></h4><p>${p.desc}</p><button class="btn ${canBuy ? 'btn-primary' : ''}" data-act="buyPerk" data-perk="${p.id}" ${canBuy ? '' : 'disabled'}>${maxed ? 'MAXED' : `Upgrade (${cost} 🍺)`}</button></div>`;
    }).join('');
  }

  return { show, callout, banner, toast, floater, hurt, update, gameOver, showLevelClear, renderWorkbench, speech, splat, commentary, els, slots, dismissHint() { els.controlHint.classList.toggle('mini'); } };
}

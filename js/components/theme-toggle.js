/* ==========================================================================
   WIRD | وِرد — Playful Day/Night Theme Toggle
   A pill with a raised sun/moon disc and a little "hole" on the other side.
   On tap a tiny stickman walks across the pill, drops into the hole, and
   the theme flips at the drop moment. Original canvas implementation in
   Wird's berry/plum/ivory palette. RTL: sun starts on the right, the
   stickman walks right-to-left (reading direction); in dark mode the
   crescent rests on the left and he walks back.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const instances = new Set();
  let globalAnimating = false;

  const PALETTES = {
    light: {
      pillA: '#FCF9F6', pillB: '#F3E2D8', rim: 'rgba(148,68,94,0.35)',
      discA: '#FFF6E8', discB: '#F6D9C4', discRim: 'rgba(182,93,122,0.45)',
      hole: '#493B4D', holeRim: 'rgba(73,59,77,0.55)',
      figure: '#493B4D', sun: '#E8A33D', sunCore: '#F6C453', sparkle: 'rgba(182,93,122,0.5)'
    },
    dark: {
      pillA: '#57465C', pillB: '#2E2434', rim: 'rgba(217,184,167,0.4)',
      discA: '#4A3A52', discB: '#372B3B', discRim: 'rgba(246,196,83,0.5)',
      hole: '#1D1620', holeRim: 'rgba(247,240,234,0.45)',
      figure: '#F7F0EA', moon: '#F6C453', moonGlow: 'rgba(246,196,83,0.55)',
      star: 'rgba(247,240,234,0.85)'
    }
  };

  function hexRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixColor(a, b, t) {
    if (a[0] !== '#' || b[0] !== '#') return t < 0.5 ? a : b;
    const ca = hexRgb(a), cb = hexRgb(b);
    const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  function paletteAt(mix) {
    // mix 0 = light, 1 = dark
    const L = PALETTES.light, D = PALETTES.dark;
    return {
      pillA: mixColor(L.pillA, D.pillA, mix),
      pillB: mixColor(L.pillB, D.pillB, mix),
      rim: mix < 0.5 ? L.rim : D.rim,
      discA: mixColor(L.discA, D.discA, mix),
      discB: mixColor(L.discB, D.discB, mix),
      discRim: mix < 0.5 ? L.discRim : D.discRim,
      hole: mixColor(L.hole, D.hole, mix),
      holeRim: mix < 0.5 ? L.holeRim : D.holeRim,
      figure: mixColor(L.figure, D.figure, mix)
    };
  }

  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const clamp01 = (t) => Math.min(1, Math.max(0, t));
  const reducedMotion = () =>
    global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const currentTheme = () =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSun(ctx, cx, cy, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = PALETTES.light.sun;
    ctx.lineWidth = Math.max(1.6, r * 0.16);
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
      ctx.lineTo(cx + Math.cos(a) * r * 1.12, cy + Math.sin(a) * r * 1.12);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 0.72);
    g.addColorStop(0, '#FFE3A3');
    g.addColorStop(1, PALETTES.light.sunCore);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMoon(ctx, cx, cy, r, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = PALETTES.dark.moonGlow;
    ctx.shadowBlur = r * 0.9;
    ctx.fillStyle = PALETTES.dark.moon;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx + r * 0.42, cy - r * 0.3, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFigure(ctx, x, groundY, h, phase, color, sink, facing) {
    // sink 0..1: dropping into the hole (shrinks + lowers + fades)
    const scale = 1 - sink * 0.55;
    const fh = h * scale;
    const bob = Math.abs(Math.sin(phase)) * fh * 0.05 * (1 - sink);
    const hipY = groundY - fh * 0.48 + sink * fh * 0.5 - bob;
    const shoulderY = hipY - fh * 0.34;
    const headR = fh * 0.17;
    const swing = Math.sin(phase) * fh * 0.3 * (1 - sink);
    ctx.save();
    ctx.globalAlpha = 1 - sink * 0.85;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.8, fh * 0.09);
    ctx.lineCap = 'round';
    // legs
    ctx.beginPath();
    ctx.moveTo(x, hipY);
    ctx.lineTo(x + swing, groundY + sink * fh * 0.5);
    ctx.moveTo(x, hipY);
    ctx.lineTo(x - swing, groundY + sink * fh * 0.5);
    // body
    ctx.moveTo(x, hipY);
    ctx.lineTo(x + facing * fh * 0.04, shoulderY);
    // arms (opposite swing)
    ctx.moveTo(x + facing * fh * 0.04, shoulderY + fh * 0.05);
    ctx.lineTo(x - swing * 0.8, shoulderY + fh * 0.34);
    ctx.moveTo(x + facing * fh * 0.04, shoulderY + fh * 0.05);
    ctx.lineTo(x + swing * 0.8, shoulderY + fh * 0.34);
    ctx.stroke();
    // head
    ctx.beginPath();
    ctx.arc(x + facing * fh * 0.06, shoulderY - headR * 0.95, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw(inst, frame) {
    const { ctx, w, h } = inst;
    const mix = frame.mix;                 // 0 light .. 1 dark
    const pal = paletteAt(mix);
    ctx.clearRect(0, 0, w, h);

    const pad = 1.5;
    const pillH = h - pad * 2;
    const cy = h / 2;
    const discR = pillH / 2 - 3;
    const rightX = w - pad - pillH / 2;
    const leftX = pad + pillH / 2;

    // Icon disc travels from its side to the hole side during the flip.
    // Light rest: sun right, hole left. Dark rest: moon left, hole right.
    const discX = rightX + (leftX - rightX) * easeInOut(mix);
    const holeX = leftX + (rightX - leftX) * easeInOut(mix);

    // Pill body
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, pal.pillA);
    g.addColorStop(1, pal.pillB);
    roundRectPath(ctx, pad, pad, w - pad * 2, pillH, pillH / 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, pad, pad, w - pad * 2, pillH, pillH / 2);
    ctx.clip();

    // Sky details: sparkles by day, stars by night
    const deco = [
      [0.42, 0.3], [0.55, 0.68], [0.36, 0.62], [0.63, 0.34]
    ];
    deco.forEach(([fx, fy], i) => {
      const x = w * fx, y = h * fy, s = (i % 2 ? 1.6 : 2.2) * (h / 44);
      if (mix > 0.05) {
        ctx.save();
        ctx.globalAlpha = mix * 0.9;
        ctx.fillStyle = PALETTES.dark.star;
        ctx.beginPath();
        ctx.arc(x, y, s * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (mix < 0.95) {
        ctx.save();
        ctx.globalAlpha = (1 - mix) * 0.55;
        ctx.strokeStyle = PALETTES.light.sparkle;
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - s, y); ctx.lineTo(x + s, y);
        ctx.moveTo(x, y - s); ctx.lineTo(x, y + s);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Hole (ellipse) on the empty side
    ctx.save();
    ctx.fillStyle = pal.hole;
    ctx.strokeStyle = pal.holeRim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(holeX, cy + pillH * 0.08, discR * 0.62, discR * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Raised disc with sun/moon crossfade
    ctx.save();
    ctx.shadowColor = 'rgba(50,39,54,0.35)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    const dg = ctx.createLinearGradient(discX - discR, cy - discR, discX + discR, cy + discR);
    dg.addColorStop(0, pal.discA);
    dg.addColorStop(1, pal.discB);
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(discX, cy, discR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = pal.discRim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(discX, cy, discR, 0, Math.PI * 2);
    ctx.stroke();

    const iconR = discR * 0.82;
    if (mix < 0.98) drawSun(ctx, discX, cy, iconR, 1 - clamp01(mix * 1.6));
    if (mix > 0.02) {
      // Moon needs its cutout to reveal the disc, so draw it on a temp layer
      const tmp = document.createElement('canvas');
      const dpr = inst.dpr;
      tmp.width = Math.ceil(w * dpr);
      tmp.height = Math.ceil(h * dpr);
      const tctx = tmp.getContext('2d');
      tctx.scale(dpr, dpr);
      drawMoon(tctx, discX, cy, iconR, clamp01((mix - 0.35) * 1.8));
      ctx.drawImage(tmp, 0, 0, w, h);
    }

    // Stickman
    if (frame.figure) {
      const f = frame.figure;
      drawFigure(ctx, f.x, cy + pillH * 0.36, pillH * 0.66, f.phase, pal.figure, f.sink, f.facing);
    }

    ctx.restore();
  }

  function restFrame(theme) {
    return { mix: theme === 'dark' ? 1 : 0, figure: null };
  }

  function setAria(inst, theme) {
    inst.btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    inst.btn.setAttribute('aria-label', theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي');
    inst.btn.title = theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
  }

  function animateToggle(inst, fromTheme, toTheme) {
    const WALK = 780, DROP = 240, FLIP = 420;
    const total = WALK + DROP + FLIP * 0.55;
    const fromMix = fromTheme === 'dark' ? 1 : 0;
    const toMix = toTheme === 'dark' ? 1 : 0;
    const { w, h } = inst;
    const pillH = h - 3;
    const rightX = w - 1.5 - pillH / 2;
    const leftX = 1.5 + pillH / 2;
    // Start beside the current icon, walk to the hole on the other side.
    const startX = fromTheme === 'dark' ? leftX + pillH * 0.55 : rightX - pillH * 0.55;
    const holeX = fromTheme === 'dark' ? rightX : leftX;
    const facing = holeX > startX ? 1 : -1;
    let applied = false;
    const t0 = performance.now();

    function step(now) {
      const t = now - t0;
      let mix = fromMix;
      let figure = null;

      if (t < WALK) {
        const p = easeInOut(clamp01(t / WALK));
        const x = startX + (holeX - startX) * p;
        figure = { x, phase: (t / 780) * Math.PI * 7, sink: 0, facing };
      } else if (t < WALK + DROP) {
        const p = clamp01((t - WALK) / DROP);
        figure = { x: holeX, phase: Math.PI * 7, sink: easeInOut(p), facing };
        if (p > 0.55 && !applied) {
          applied = true;
          applyFlip(toTheme);
        }
        mix = fromMix + (toMix - fromMix) * easeInOut(clamp01((t - WALK - DROP * 0.55) / FLIP));
      } else {
        if (!applied) { applied = true; applyFlip(toTheme); }
        mix = fromMix + (toMix - fromMix) * easeInOut(clamp01((t - WALK - DROP * 0.55) / FLIP));
      }

      draw(inst, { mix, figure });

      if (t < total) {
        inst.raf = requestAnimationFrame(step);
      } else {
        inst.animating = false;
        globalAnimating = false;
        inst.btn.removeAttribute('data-animating');
        draw(inst, restFrame(toTheme));
        setAria(inst, toTheme);
      }
    }
    inst.raf = requestAnimationFrame(step);
  }

  function applyFlip(theme) {
    document.documentElement.classList.add('theme-flipping');
    if (WIRD.App?.applyTheme) WIRD.App.applyTheme(theme);
    else document.documentElement.setAttribute('data-theme', theme);
    setTimeout(() => document.documentElement.classList.remove('theme-flipping'), 480);
  }

  function onClick(inst) {
    if (inst.animating || globalAnimating) return;
    const from = currentTheme();
    const to = from === 'dark' ? 'light' : 'dark';
    if (reducedMotion()) {
      applyFlip(to);
      draw(inst, restFrame(to));
      setAria(inst, to);
      return;
    }
    inst.animating = true;
    globalAnimating = true;
    inst.btn.setAttribute('data-animating', 'true');
    animateToggle(inst, from, to);
  }

  function mount(btn) {
    if (!btn || btn.dataset.wirdThemeMounted) return null;
    btn.dataset.wirdThemeMounted = 'true';
    const w = parseInt(btn.dataset.w || '92', 10);
    const h = parseInt(btn.dataset.h || '44', 10);
    btn.style.width = `${w}px`;
    btn.style.height = `${h}px`;
    let canvas = btn.querySelector('canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      btn.appendChild(canvas);
    }
    const dpr = Math.min(3, global.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const inst = { btn, canvas, ctx, w, h, dpr, animating: false, raf: 0 };
    instances.add(inst);
    const theme = currentTheme();
    draw(inst, restFrame(theme));
    setAria(inst, theme);
    btn.addEventListener('click', () => onClick(inst));
    return inst;
  }

  function mountAll(root) {
    (root || document).querySelectorAll('[data-wird-theme-toggle]').forEach(mount);
    // Drop instances whose buttons were re-rendered away.
    instances.forEach((inst) => {
      if (!inst.btn.isConnected) {
        if (inst.raf) cancelAnimationFrame(inst.raf);
        instances.delete(inst);
      }
    });
  }

  function syncAll(theme) {
    instances.forEach((inst) => {
      if (inst.animating) return; // the clicked pill finishes its own story
      if (!inst.btn.isConnected) return;
      draw(inst, restFrame(theme));
      setAria(inst, theme);
    });
  }

  function markup(w, h, extraClass) {
    return `<button type="button" class="wird-theme-toggle ${extraClass || ''}" data-wird-theme-toggle data-w="${w}" data-h="${h}" aria-pressed="false" aria-label="الوضع الليلي"><canvas aria-hidden="true"></canvas></button>`;
  }

  WIRD.ThemeToggle = { mount, mountAll, syncAll, markup };
})(window);

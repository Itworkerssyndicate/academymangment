/* ============================================================
   BACKGROUND.JS — Global electron field + custom cursor
   - Canvas-based particle network (mouse/touch interactive)
   - Theme-aware (reads --primary / --primary-hover)
   - Custom cursor (desktop only)
   - Respects prefers-reduced-motion
   ============================================================ */
(function () {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

  /* ---------------- Utilities ---------------- */
  function debounce(fn, delay) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    return {
      primary: cs.getPropertyValue('--primary').trim() || '#CE1126',
      hover:   cs.getPropertyValue('--primary-hover').trim() || '#E63946'
    };
  }

  /* ---------------- Canvas / Electrons ---------------- */
  function initElectrons() {
    if (prefersReduced) return;

    // Respect setting if exists
    try {
      const s = window.AppSettings?.get?.('background_effects_enabled');
      if (s === false || s === 'false' || s === '0') return;
    } catch (e) {}

    const canvas = document.createElement('canvas');
    canvas.id = 'bgCanvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;' +
      'z-index:0;pointer-events:none;';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) { canvas.remove(); return; }

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0;
    let colors = readColors();

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * DPR;
      canvas.height = H * DPR;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    resize();
    window.addEventListener('resize', debounce(resize, 200));

    // Theme reactivity
    const onTheme = () => { colors = readColors(); };
    window.addEventListener('themechange', onTheme);
    try {
      new MutationObserver(onTheme).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'class', 'style']
      });
    } catch (e) {}

    // Particles
    const particles = [];
    function buildParticles() {
      particles.length = 0;
      const count = Math.min(80, Math.max(30, Math.floor((W * H) / 22000)));
      for (let i = 0; i < count; i++) particles.push(new Particle());
    }

    class Particle {
      constructor() {
        this.x = Math.random() * W;
        this.y = Math.random() * H;
        const a = Math.random() * Math.PI * 2;
        const s = 0.25 + Math.random() * 0.55;
        this.vx = Math.cos(a) * s;
        this.vy = Math.sin(a) * s;
        this.baseVx = this.vx;
        this.baseVy = this.vy;
        this.r = 1 + Math.random() * 2;
        this.phase = Math.random() * Math.PI * 2;
      }
      update(mouse) {
        // Mouse attraction (gather behind cursor)
        if (mouse.x > -9000) {
          const dx = mouse.x - this.x;
          const dy = mouse.y - this.y;
          const d2 = dx * dx + dy * dy;
          const R = 220;
          if (d2 < R * R && d2 > 1) {
            const d = Math.sqrt(d2);
            const f = ((R - d) / R) * 0.55;
            this.vx += (dx / d) * f;
            this.vy += (dy / d) * f;
          }
        }
        // Friction + return to base velocity
        this.vx *= 0.96;
        this.vy *= 0.96;
        this.vx += (this.baseVx - this.vx) * 0.015;
        this.vy += (this.baseVy - this.vy) * 0.015;
        // Sinusoidal drift (organic paths)
        this.phase += 0.012;
        this.vx += Math.cos(this.phase) * 0.03;
        this.vy += Math.sin(this.phase) * 0.03;
        // Integrate
        this.x += this.vx;
        this.y += this.vy;
        // Wrap
        if (this.x < -25) this.x = W + 25;
        if (this.x > W + 25) this.x = -25;
        if (this.y < -25) this.y = H + 25;
        if (this.y > H + 25) this.y = -25;
      }
      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
        ctx.fillStyle = colors.primary;
        ctx.globalAlpha = 0.65;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    buildParticles();

    // Pointer state
    const mouse = { x: -9999, y: -9999 };
    document.addEventListener('mousemove', (e) => {
      mouse.x = e.clientX; mouse.y = e.clientY;
    }, { passive: true });
    document.addEventListener('mouseleave', () => {
      mouse.x = -9999; mouse.y = -9999;
    });
    // Touch — same gathering effect
    document.addEventListener('touchstart', (e) => {
      if (e.touches[0]) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
      }
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (e.touches[0]) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
      }
    }, { passive: true });
    document.addEventListener('touchend', () => {
      mouse.x = -9999; mouse.y = -9999;
    }, { passive: true });

    // Loop
    let running = true;
    let lastTime = 0;
    document.addEventListener('visibilitychange', () => {
      running = !document.hidden;
      if (running) { lastTime = 0; requestAnimationFrame(loop); }
    });

    function loop(t) {
      if (!running) return;
      if (t - lastTime < 16) { requestAnimationFrame(loop); return; }
      lastTime = t;

      ctx.clearRect(0, 0, W, H);

      // Connections (neural-network style)
      const MAX = 130;
      ctx.strokeStyle = colors.primary;
      ctx.lineWidth = 0.7;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 < MAX * MAX) {
            const a = (1 - Math.sqrt(d2) / MAX) * 0.14;
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;

      // Update + draw particles
      for (const p of particles) {
        p.update(mouse);
        p.draw();
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  /* ---------------- Custom Cursor ---------------- */
  function initCursor() {
    if (isTouch || prefersReduced) return;

    // Inject styles once
    if (!document.getElementById('customCursorStyles')) {
      const style = document.createElement('style');
      style.id = 'customCursorStyles';
      style.textContent = `
        html.custom-cursor-active, html.custom-cursor-active * { cursor: none !important; }
        .custom-cursor-dot {
          position: fixed; top: 0; left: 0;
          width: 6px; height: 6px; border-radius: 50%;
          background: var(--primary, #CE1126);
          pointer-events: none;
          z-index: 2147483647;
          transform: translate(-50%, -50%);
          transition: opacity 0.2s;
        }
        .custom-cursor-ring {
          position: fixed; top: 0; left: 0;
          width: 36px; height: 36px; border-radius: 50%;
          border: 1.5px solid var(--primary, #CE1126);
          pointer-events: none;
          z-index: 2147483646;
          transform: translate(-50%, -50%);
          transition: width 0.2s ease, height 0.2s ease, opacity 0.2s, border-color 0.2s;
          opacity: 0.7;
        }
        .custom-cursor-ring.hover {
          width: 56px; height: 56px;
          opacity: 0.5;
          border-color: var(--primary-hover, #E63946);
        }
      `;
      document.head.appendChild(style);
    }

    document.documentElement.classList.add('custom-cursor-active');

    const dot  = document.createElement('div'); dot.className  = 'custom-cursor-dot';
    const ring = document.createElement('div'); ring.className = 'custom-cursor-ring';
    document.body.appendChild(ring);
    document.body.appendChild(dot);

    let mx = -100, my = -100;
    let rx = -100, ry = -100;
    document.addEventListener('mousemove', (e) => {
      mx = e.clientX; my = e.clientY;
      dot.style.left = mx + 'px';
      dot.style.top  = my + 'px';
    }, { passive: true });

    (function animate() {
      rx += (mx - rx) * 0.18;
      ry += (my - ry) * 0.18;
      ring.style.left = rx + 'px';
      ring.style.top  = ry + 'px';
      requestAnimationFrame(animate);
    })();

    // Hover state
    const hoverSel = 'a, button, [role="button"], input, select, textarea, .btn, [data-clickable]';
    document.addEventListener('mouseover', (e) => {
      if (e.target.closest && e.target.closest(hoverSel)) ring.classList.add('hover');
    }, { passive: true });
    document.addEventListener('mouseout', (e) => {
      if (e.target.closest && e.target.closest(hoverSel)) ring.classList.remove('hover');
    }, { passive: true });

    // Hide when leaving window
    document.addEventListener('mouseleave', () => {
      dot.style.opacity = '0'; ring.style.opacity = '0';
    });
    document.addEventListener('mouseenter', () => {
      dot.style.opacity = '1'; ring.style.opacity = '0.7';
    });
  }

  /* ---------------- Boot ---------------- */
  function init() {
    initElectrons();
    initCursor();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

// === AGY_NEWCHAT_BG_START ===
;(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__AGY_NEWCHAT_BG_INSTALLED__) return;
  window.__AGY_NEWCHAT_BG_INSTALLED__ = true;

  const HOST_ID = 'agy-newchat-code-bg-host';
  const userEnabled = true;

  // Delicate, fine-grained micro-code symbols matching the 5th-second floating code cloud in the video
  const MICRO_GLYPHS = ['.', '·', ':', ';', '-', '=', '+', '*', '/', '\\', '0', '1', '{', '}', '<', '>', '~', '#'];
  const BRIGHT_LEVELS = 8;
  const ATLAS_TILE = 14;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function hash1(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  // --- DOM detection: active ONLY on the empty New Chat start screen ---
  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      const r = el.getBoundingClientRect();
      if (!r || r.width < 12 || r.height < 12) return false;
      const cs = window.getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.02) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function isInsideProtectedUi(node) {
    if (!node || node.nodeType !== 1) return false;
    try {
      if (node.closest && node.closest('#rudex-studio-host, [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function detectThemeIsLight() {
    try {
      const bg = window.getComputedStyle(document.body).backgroundColor || '';
      const m = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/.exec(bg);
      if (m) {
        const lum = 0.299 * (+m[1]) + 0.587 * (+m[2]) + 0.114 * (+m[3]);
        return lum > 150;
      }
    } catch (_) {}
    return false;
  }

  function findVisibleComposer() {
    const candidates = document.querySelectorAll(
      '[data-rudex-theme-composer="1"], [data-testid="composer"], form:has(textarea), form:has([contenteditable="true"])'
    );
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!el || isInsideProtectedUi(el)) continue;
      if (isElementVisible(el)) return el;
    }
    const inputs = document.querySelectorAll('textarea, [contenteditable="true"][role="textbox"], [contenteditable="true"]');
    for (let i = 0; i < inputs.length; i++) {
      const inp = inputs[i];
      if (!inp || isInsideProtectedUi(inp)) continue;
      if (inp.classList && (inp.classList.contains('inputarea') || inp.classList.contains('ime-text-area'))) continue;
      if (isElementVisible(inp)) return inp.closest('form') || inp.parentElement || inp;
    }
    return null;
  }

  function computeStageState() {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) {
      const comp = document.querySelector('[data-preview-composer="1"]');
      const compRect = comp ? comp.getBoundingClientRect() : null;
      return {
        isNewChat: true,
        isLight: false,
        stageRect: { left: 0, top: 0, width: window.innerWidth || 1280, height: window.innerHeight || 800 },
        composerRect: compRect,
      };
    }

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;

    // Must have ZERO rendered chat messages (true empty New Chat screen)
    const userMsgs = document.querySelectorAll('[data-testid="user-message-content"]');
    if (userMsgs && userMsgs.length > 0) return { isNewChat: false };
    const agentResps = document.querySelectorAll('[data-testid="agent-response"]');
    if (agentResps && agentResps.length > 0) return { isNewChat: false };

    const composer = findVisibleComposer();
    if (!composer) return { isNewChat: false };
    const compRect = composer.getBoundingClientRect();
    if (!compRect || compRect.width < 180) return { isNewChat: false };

    try {
      const pathStr = String(window.location.pathname || '') + String(window.location.search || '') + String(window.location.hash || '');
      const cleanPath = pathStr.replace(/([?&#](?:token|bootstrap|bootstrapToken)=[^&#]*)/gi, '');
      if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(cleanPath)) {
        return { isNewChat: false };
      }
    } catch (_) {}

    let stageLeft = 0;
    let stageRight = vw;
    let stageTop = 0;
    const sides = document.querySelectorAll('aside, nav[aria-label], [data-testid="sidebar"], [data-rudex-bg-sidebar="1"]');
    for (let i = 0; i < sides.length; i++) {
      const s = sides[i];
      if (!s || isInsideProtectedUi(s) || !isElementVisible(s)) continue;
      const r = s.getBoundingClientRect();
      if (r.left <= 24 && r.width >= 110 && r.width <= 460 && r.height >= vh * 0.5 && r.right <= compRect.left + 24) {
        stageLeft = Math.max(stageLeft, Math.round(r.right));
      } else if (r.right >= vw - 24 && r.left >= compRect.right - 24 && r.width >= 160 && r.height >= vh * 0.5) {
        stageRight = Math.min(stageRight, Math.round(r.left));
      }
    }

    const mainPane = composer.closest('main, [data-testid="chat-container"], [data-testid="conversation-view"]');
    if (mainPane && isElementVisible(mainPane)) {
      const mr = mainPane.getBoundingClientRect();
      if (mr.width >= 320 && mr.height >= vh * 0.5) {
        stageLeft = Math.max(stageLeft, Math.round(mr.left));
        stageRight = Math.min(stageRight, Math.round(mr.right));
        stageTop = Math.max(stageTop, Math.round(mr.top));
      }
    }

    return {
      isNewChat: true,
      isLight: detectThemeIsLight(),
      stageRect: {
        left: stageLeft,
        top: stageTop,
        width: Math.max(240, stageRight - stageLeft),
        height: Math.max(240, vh - stageTop),
      },
      composerRect: compRect,
    };
  }

  // --- Pre-baked Crisp Micro-Glyph Sprite Atlases (Dark & Light) ---
  function createGlyphAtlas(light) {
    const c = document.createElement('canvas');
    c.width = MICRO_GLYPHS.length * ATLAS_TILE;
    c.height = BRIGHT_LEVELS * ATLAS_TILE;
    const g = c.getContext('2d', { alpha: true });
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.round(ATLAS_TILE * 0.72)}px ui-monospace, "Cascadia Mono", "Consolas", monospace`;

    // Electric sapphire -> vivid azure -> ice cyan -> pure crisp white
    const darkPalette = [
      [18,  84, 232, 0.34],
      [28, 124, 255, 0.48],
      [48, 168, 255, 0.62],
      [82, 206, 255, 0.76],
      [136, 230, 255, 0.86],
      [190, 244, 255, 0.94],
      [230, 252, 255, 0.98],
      [255, 255, 255, 1.00],
    ];
    const lightPalette = [
      [32,  82, 195, 0.16],
      [26,  76, 200, 0.24],
      [20,  68, 205, 0.32],
      [16,  62, 210, 0.40],
      [12,  56, 205, 0.48],
      [10,  48, 195, 0.56],
      [8,   42, 180, 0.65],
      [6,   34, 160, 0.76],
    ];
    const pal = light ? lightPalette : darkPalette;

    for (let lv = 0; lv < BRIGHT_LEVELS; lv++) {
      const [r, gr, b, a] = pal[lv];
      g.fillStyle = `rgba(${r},${gr},${b},${a})`;
      // Delicate micro-glow baked cleanly into the top brightness levels (zero muddy blob!)
      if (!light && lv >= 3) {
        g.shadowColor = `rgba(38, 168, 255, ${(0.28 + lv * 0.08).toFixed(2)})`;
        g.shadowBlur = lv >= 6 ? 5 : 3;
      } else {
        g.shadowBlur = 0;
      }
      for (let gi = 0; gi < MICRO_GLYPHS.length; gi++) {
        g.fillText(MICRO_GLYPHS[gi], gi * ATLAS_TILE + ATLAS_TILE * 0.5, lv * ATLAS_TILE + ATLAS_TILE * 0.54);
      }
    }
    return c;
  }

  let atlasDark = null;
  let atlasLight = null;

  // --- Physical Micro-Code Particle Cloud (1150 tiny delicate drifting symbols + ~96 neural chain nodes!) ---
  const PARTICLE_COUNT = 1150;
  const CHAIN_NODE_COUNT = 128;
  const particles = [];
  const microSparks = []; // Crisp tiny bouncing code sparks popped on click (ZERO ugly wave ring!)

  let hostEl = null;
  let canvas = null;
  let ctx = null;
  let bloomCanvas = null;
  let bloomCtx = null;

  let canvasInitialized = false;
  let isActive = false;
  let isLightMode = false;
  let rafId = 0;
  let stageRect = { left: 0, top: 0, width: 1280, height: 800 };
  let composerRect = null;
  let viewW = 0;
  let viewH = 0;
  let dpr = 1;

  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, down: false };

  function initParticles(w, h) {
    particles.length = 0;
    const width = Math.max(320, w || 1280);
    const height = Math.max(240, h || 800);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // First CHAIN_NODE_COUNT particles double as subtle constellation/network chain hubs!
      const isChainNode = i < CHAIN_NODE_COUNT;
      const isCloud = isChainNode ? (i < 60) : (i < 700);
      let hx, hy;
      if (isCloud) {
        const ang = hash1(i * 3.17 + 1) * Math.PI * 2;
        const rad = Math.pow(hash1(i * 7.31 + 11), 0.62);
        hx = width * (0.5 + Math.cos(ang) * rad * (isChainNode ? 0.36 : 0.29));
        hy = height * (0.46 + (hash1(i * 5.43 + 23) * 2 - 1) * 0.45);
      } else {
        hx = hash1(i * 4.13 + 3) * width;
        hy = hash1(i * 6.79 + 9) * height;
      }

      const depth = 0.55 + hash1(i * 9.7 + 2) * 0.65;
      particles.push({
        x: hx,
        y: hy,
        hx,
        hy,
        vx: 0,
        vy: 0,
        driftSpeed: (10 + hash1(i * 8.11 + 5) * 20) * depth,
        swayAmp: 6 + hash1(i * 11.9 + 7) * 18,
        swayFreq: 0.35 + hash1(i * 13.3 + 4) * 0.55,
        phase: hash1(i * 17.7 + 13) * Math.PI * 2,
        isCloud,
        isChainNode,
        depth,
        glyphIdx: Math.floor(hash1(i * 23.1 + 19) * MICRO_GLYPHS.length),
        baseBright: (isChainNode ? 0.56 : (isCloud ? 0.40 : 0.20)) + hash1(i * 19.3 + 4) * (isCloud ? 0.48 : 0.34),
        energy: 0,
      });
    }
  }

  function ensureElements() {
    if (hostEl && document.body && document.body.contains(hostEl)) return;
    if (!document.body) return;

    atlasDark = createGlyphAtlas(false);
    atlasLight = createGlyphAtlas(true);

    hostEl = document.createElement('div');
    hostEl.id = HOST_ID;
    hostEl.setAttribute('data-rudex-ignore', '1');
    hostEl.setAttribute('aria-hidden', 'true');
    hostEl.style.cssText = [
      'position:fixed',
      'left:0',
      'top:0',
      'width:100%',
      'height:100%',
      'pointer-events:none',
      'z-index:2',
      'overflow:hidden',
      'opacity:0',
      'transition:opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
      'mix-blend-mode:screen',
    ].join(';');

    canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;';
    hostEl.appendChild(canvas);
    document.body.appendChild(hostEl);

    ctx = canvas.getContext('2d', { alpha: true });
    bloomCanvas = document.createElement('canvas');
    bloomCtx = bloomCanvas.getContext('2d', { alpha: true });
    canvasInitialized = false;
  }

  function syncCanvasSize(rect) {
    if (!hostEl || !canvas) return;
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(240, Math.round(rect.height));
    hostEl.style.left = rect.left + 'px';
    hostEl.style.top = rect.top + 'px';
    hostEl.style.width = w + 'px';
    hostEl.style.height = h + 'px';
    hostEl.style.mixBlendMode = isLightMode ? 'multiply' : 'screen';

    if (!canvasInitialized || w !== viewW || h !== viewH) {
      const prevW = viewW || w;
      const prevH = viewH || h;
      viewW = w;
      viewH = h;
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bloomCanvas.width = Math.max(120, Math.round(viewW * 0.22));
      bloomCanvas.height = Math.max(90, Math.round(viewH * 0.22));

      if (!canvasInitialized || particles.length === 0) {
        initParticles(viewW, viewH);
      } else {
        const sx = viewW / prevW;
        const sy = viewH / prevH;
        for (let i = 0; i < particles.length; i++) {
          particles[i].x *= sx;
          particles[i].y *= sy;
          particles[i].hx *= sx;
          particles[i].hy *= sy;
        }
      }
      canvasInitialized = true;
    }
  }

  // Native tactile physical scatter-bounce ("отскок") on click — ZERO ugly wave circle!
  function triggerClickBounce(lx, ly) {
    const radius = 195;
    const radius2 = radius * radius;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = p.x - lx;
      const dy = p.y - ly;
      const d2 = dx * dx + dy * dy;
      if (d2 >= radius2) continue;

      const dist = Math.sqrt(d2) + 0.001;
      const falloff = 1 - dist / radius;
      const ease = falloff * falloff;

      // Crisp elastic outward bounce impulse with subtle tangential organic scatter
      const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.42;
      const kick = (145 + Math.random() * 195) * ease * (0.75 + p.depth * 0.45);
      p.vx += Math.cos(angle) * kick;
      p.vy += Math.sin(angle) * kick - 22 * ease;
      p.energy = Math.min(1.0, p.energy + 0.42 + ease * 0.85);

      // Mutate symbol cleanly on strong bounce
      if (ease > 0.14) {
        p.glyphIdx = (p.glyphIdx + 1 + Math.floor(Math.random() * 6)) % MICRO_GLYPHS.length;
      }
    }

    // Pop 20 tiny crisp micro-code sparks right at the click point that bounce & gently drift away
    for (let k = 0; k < 20; k++) {
      const ang = (k / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 65 + Math.random() * 185;
      microSparks.push({
        x: lx + (Math.random() - 0.5) * 6,
        y: ly + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.55,
        glyphIdx: Math.floor(Math.random() * MICRO_GLYPHS.length),
        size: 6.5 + Math.random() * 2.5,
      });
    }
  }

  function isInteractiveUiTarget(target) {
    if (!target || target.nodeType !== 1) return false;
    try {
      if (target.closest && target.closest(
        'button, a, input, textarea, select, [contenteditable="true"], [role="button"], [role="menuitem"], [role="dialog"], [role="listbox"], #rudex-studio-host, [data-rudex-theme-composer="1"], [data-testid="composer"]'
      )) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function toLocalCoords(clientX, clientY) {
    return {
      x: clientX - stageRect.left,
      y: clientY - stageRect.top,
      inside:
        clientX >= stageRect.left &&
        clientX <= stageRect.left + stageRect.width &&
        clientY >= stageRect.top &&
        clientY <= stageRect.top + stageRect.height,
    };
  }

  window.addEventListener('pointermove', (e) => {
    if (!isActive || !userEnabled) return;
    const pt = toLocalCoords(e.clientX, e.clientY);
    if (!pt.inside) {
      pointer.active = false;
      return;
    }
    if (pointer.active) {
      pointer.vx = lerp(pointer.vx, pt.x - pointer.x, 0.38);
      pointer.vy = lerp(pointer.vy, pt.y - pointer.y, 0.38);
    }
    pointer.x = pt.x;
    pointer.y = pt.y;
    pointer.active = true;
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (!isActive || !userEnabled || e.button !== 0) return;
    if (isInteractiveUiTarget(e.target)) return;
    const pt = toLocalCoords(e.clientX, e.clientY);
    if (!pt.inside) return;

    pointer.x = pt.x;
    pointer.y = pt.y;
    pointer.active = true;
    pointer.down = true;

    triggerClickBounce(pt.x, pt.y);
  }, { passive: true });

  window.addEventListener('pointerup', () => {
    pointer.down = false;
  }, { passive: true });

  window.addEventListener('blur', () => {
    pointer.active = false;
    pointer.down = false;
  });

  // --- Physics Simulation & Crisp Micro-Symbol Renderer ---
  let lastFrameAt = 0;
  let simTime = 0;

  function stepFrame(dt) {
    simTime += dt;
    const damping = Math.pow(0.915, dt * 60);
    const energyDecay = Math.pow(0.94, dt * 60);
    const cursorRadius = pointer.down ? 135 : 95;
    const cursorRadius2 = cursorRadius * cursorRadius;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Natural upward floating current + gentle horizontal fluid sway
      p.hy -= p.driftSpeed * dt;
      if (p.hy < -18) {
        p.hy = viewH + 18;
        p.y = p.hy;
        p.vy *= 0.2;
        if (p.isCloud) {
          const ang = hash1(i * 3.1 + simTime) * Math.PI * 2;
          const rad = Math.pow(hash1(i * 7.3 + simTime), 0.65);
          p.hx = viewW * (0.5 + Math.cos(ang) * rad * 0.27);
          p.x = p.hx;
        }
      }

      const targetX = p.hx + Math.sin(simTime * p.swayFreq + p.phase) * p.swayAmp;
      const targetY = p.hy;

      // Gentle elastic spring brings bounced/displaced symbols smoothly back into the flow!
      p.vx += (targetX - p.x) * 2.1 * dt;
      p.vy += (targetY - p.y) * 2.1 * dt;

      // Subtle fluid cursor interaction: hover parts symbols softly; hold-drag brushes them aside cleanly
      if (pointer.active) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < cursorRadius2 && d2 > 0.01) {
          const dist = Math.sqrt(d2);
          const k = 1 - dist / cursorRadius;
          const push = (pointer.down ? 360 : 145) * k * k * dt;
          p.vx += (dx / dist) * push + pointer.vx * k * 2.8 * dt;
          p.vy += (dy / dist) * push + pointer.vy * k * 2.8 * dt;
          p.energy = Math.min(1.0, p.energy + k * (pointer.down ? 0.18 : 0.09));
        }
      }

      p.vx *= damping;
      p.vy *= damping;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.energy *= energyDecay;

      // Occasional quiet code-character shimmer
      if (p.energy > 0.45 && Math.random() < 0.08) {
        p.glyphIdx = (p.glyphIdx + 1) % MICRO_GLYPHS.length;
      }
    }

    pointer.vx *= 0.82;
    pointer.vy *= 0.82;

    // Update tiny bouncing click sparks
    for (let i = microSparks.length - 1; i >= 0; i--) {
      const sp = microSparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        microSparks.splice(i, 1);
        continue;
      }
      sp.vx *= Math.pow(0.925, dt * 60);
      sp.vy = sp.vy * Math.pow(0.925, dt * 60) - 18 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }
  }

  function renderFrame() {
    ctx.clearRect(0, 0, viewW, viewH);
    const atlas = isLightMode ? atlasLight : atlasDark;
    if (!atlas) return;

    // Composer quiet zone so typing box stays spotless & legible
    let compPad = null;
    if (composerRect && composerRect.width > 100) {
      compPad = {
        x0: composerRect.left - stageRect.left - 16,
        y0: composerRect.top - stageRect.top - 14,
        x1: composerRect.right - stageRect.left + 16,
        y1: composerRect.bottom - stageRect.top + 14,
      };
    }

    // Subtle atmospheric cobalt mist behind the central floating code cloud (5th-second vibe!)
    if (!isLightMode) {
      const grad = ctx.createRadialGradient(
        viewW * 0.5, viewH * 0.44, 0,
        viewW * 0.5, viewH * 0.44, Math.min(viewW, viewH) * 0.44
      );
      grad.addColorStop(0, 'rgba(18, 92, 235, 0.095)');
      grad.addColorStop(0.55, 'rgba(8, 42, 140, 0.045)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    ctx.imageSmoothingEnabled = true;

    // Delicate glowing neural-network / constellation chains linking nearby micro-code hubs!
    const linkDist = Math.min(viewW, viewH) * 0.165;
    const linkDist2 = linkDist * linkDist;
    const chainLimit = Math.min(CHAIN_NODE_COUNT, particles.length);
    ctx.save();
    ctx.lineWidth = 0.85;
    for (let i = 0; i < chainLimit; i++) {
      const a = particles[i];
      if (a.x < -20 || a.x > viewW + 20 || a.y < -20 || a.y > viewH + 20) continue;
      if (compPad && a.x > compPad.x0 + 18 && a.x < compPad.x1 - 18 && a.y > compPad.y0 + 14 && a.y < compPad.y1 - 14) continue;
      let links = 0;
      for (let j = i + 1; j < chainLimit && links < 3; j++) {
        const b = particles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= linkDist2) continue;
        if (compPad && b.x > compPad.x0 + 18 && b.x < compPad.x1 - 18 && b.y > compPad.y0 + 14 && b.y < compPad.y1 - 14) continue;
        links++;
        const k = 1 - Math.sqrt(d2) / linkDist;
        const boost = 1 + Math.max(a.energy, b.energy) * 1.9;
        const alpha = clamp(k * k * (isLightMode ? 0.24 : 0.44) * boost, 0, isLightMode ? 0.42 : 0.78);
        if (alpha < 0.015) continue;
        ctx.strokeStyle = isLightMode
          ? `rgba(20, 74, 210, ${alpha.toFixed(3)})`
          : `rgba(60, 184, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Subtle traveling light impulse gliding along active chains
        if (((i + j) % 4) === 0 && k > 0.30) {
          const u = (simTime * 0.48 + a.phase) % 1;
          const px = a.x + dx * u;
          const py = a.y + dy * u;
          ctx.fillStyle = isLightMode
            ? `rgba(12, 58, 195, ${(alpha * 1.4).toFixed(3)})`
            : `rgba(175, 240, 255, ${(Math.min(0.85, alpha * 2.2)).toFixed(3)})`;
          ctx.fillRect(px - 0.85, py - 0.85, 1.7, 1.7);
        }
      }
    }
    ctx.restore();

    // Draw all 1150 crisp tiny micro-code symbols via sprite atlas (blazing fast < 0.9ms!)
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.x < -12 || p.x > viewW + 12 || p.y < -12 || p.y > viewH + 12) continue;

      let mask = 1;
      if (compPad && p.x > compPad.x0 && p.x < compPad.x1 && p.y > compPad.y0 && p.y < compPad.y1) {
        const dxEdge = Math.min(p.x - compPad.x0, compPad.x1 - p.x);
        const dyEdge = Math.min(p.y - compPad.y0, compPad.y1 - p.y);
        mask = lerp(0.55, 0.0, smoothstep(0, 26, Math.min(dxEdge, dyEdge)));
        if (mask < 0.03) continue;
      }

      // Soft vertical fade near extreme top/bottom edges
      const edgeFade = smoothstep(0, 48, p.y) * smoothstep(0, 48, viewH - p.y);
      const twinkle = 0.52 + 0.48 * Math.sin(simTime * 2.6 + p.phase * 2.1);
      const lum = clamp((p.baseBright * twinkle + p.energy * 0.92) * edgeFade * mask, 0, 1);
      if (lum < 0.05) continue;

      const lv = Math.min(BRIGHT_LEVELS - 1, Math.floor(lum * (BRIGHT_LEVELS - 1)));
      // Delicate small symbol size: ~6.5px - 9.5px (nearly HALF the old clunky size!)
      const sz = (6.2 + p.depth * 3.0 + p.energy * 1.4);
      ctx.globalAlpha = clamp(lum * 1.15, 0.14, 0.98);
      ctx.drawImage(
        atlas,
        p.glyphIdx * ATLAS_TILE, lv * ATLAS_TILE, ATLAS_TILE, ATLAS_TILE,
        p.x - sz * 0.5, p.y - sz * 0.5, sz, sz
      );
    }

    // Draw tiny crisp bouncing micro-sparks popped on click
    for (let i = 0; i < microSparks.length; i++) {
      const sp = microSparks[i];
      const u = sp.life / sp.maxLife;
      const fade = (1 - u) * (1 - u);
      if (fade < 0.03) continue;
      const lv = Math.min(BRIGHT_LEVELS - 1, Math.max(3, Math.floor((0.45 + fade * 0.55) * (BRIGHT_LEVELS - 1))));
      ctx.globalAlpha = fade;
      ctx.drawImage(
        atlas,
        sp.glyphIdx * ATLAS_TILE, lv * ATLAS_TILE, ATLAS_TILE, ATLAS_TILE,
        sp.x - sp.size * 0.5, sp.y - sp.size * 0.5, sp.size, sp.size
      );
    }

    // Subtle delicate optical bloom pass (airy & clean — never muddy!)
    if (!isLightMode) {
      bloomCtx.clearRect(0, 0, bloomCanvas.width, bloomCanvas.height);
      bloomCtx.drawImage(canvas, 0, 0, bloomCanvas.width, bloomCanvas.height);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.filter = 'blur(7px)';
      ctx.globalAlpha = 0.56;
      ctx.drawImage(bloomCanvas, 0, 0, viewW, viewH);
      ctx.restore();
    }

    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (!isActive || !userEnabled || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastFrameAt ? clamp((now - lastFrameAt) * 0.001, 0.004, 0.05) : 1 / 60;
    lastFrameAt = now;
    stepFrame(dt);
    renderFrame();
    rafId = window.requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId || !isActive || !userEnabled || document.hidden) return;
    lastFrameAt = performance.now();
    rafId = window.requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  window.__AGY_NEWCHAT_BG_SNAPSHOT__ = (opts = {}) => {
    refreshState();
    initParticles(viewW, viewH);
    microSparks.length = 0;
    for (let s = 0; s < 40; s++) stepFrame(1 / 60);
    if (opts.clickX != null && opts.clickY != null) {
      triggerClickBounce(opts.clickX, opts.clickY);
      pointer.x = opts.clickX;
      pointer.y = opts.clickY;
      pointer.active = true;
      for (let s = 0; s < (opts.afterFrames || 10); s++) stepFrame(1 / 60);
    }
    renderFrame();
    return true;
  };

  function refreshState() {
    ensureElements();
    if (!hostEl) return;

    const st = computeStageState();
    const showOnScreen = Boolean(st.isNewChat);

    if (showOnScreen && userEnabled) {
      stageRect = st.stageRect;
      composerRect = st.composerRect;
      isLightMode = Boolean(st.isLight);
      syncCanvasSize(stageRect);
      isActive = true;
      hostEl.style.opacity = '1';
      startLoop();
    } else {
      isActive = false;
      hostEl.style.opacity = '0';
      stopLoop();
      pointer.active = false;
      pointer.down = false;
    }
  }

  let scanTimer = 0;
  function scheduleRefresh(delay = 140) {
    if (scanTimer) return;
    scanTimer = window.setTimeout(() => {
      scanTimer = 0;
      refreshState();
    }, delay);
  }

  function boot() {
    refreshState();
    try {
      const root = document.querySelector('#root, #app') || document.body;
      if (root && typeof MutationObserver === 'function') {
        const mo = new MutationObserver((muts) => {
          for (let i = 0; i < muts.length; i++) {
            const t = muts[i].target;
            if (t && (t === hostEl || (t.closest && (t.closest('#' + HOST_ID) || t.closest('#rudex-studio-host'))))) {
              continue;
            }
            scheduleRefresh(160);
            break;
          }
        });
        mo.observe(root, { childList: true, subtree: true });
      }
    } catch (_) {}

    window.addEventListener('resize', () => scheduleRefresh(80), { passive: true });
    window.addEventListener('popstate', () => scheduleRefresh(80), { passive: true });
    window.addEventListener('hashchange', () => scheduleRefresh(80), { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else if (isActive && userEnabled) startLoop();
    });
    window.setInterval(() => refreshState(), 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
// === AGY_NEWCHAT_BG_END ===

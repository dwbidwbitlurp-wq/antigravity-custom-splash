// === AGY_NEWCHAT_BG_START ===
;(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__AGY_NEWCHAT_BG_INSTALLED__) return;
  window.__AGY_NEWCHAT_BG_INSTALLED__ = true;

  const HOST_ID = 'agy-newchat-code-bg-host';
  const GARLAND_ID = 'agy-winter-garland-host';
  const HEADER_SEAM_ID = 'agy-header-seam-bridge';
  const UI_STYLE_ID = 'agy-winter-ui-style';
  const STORAGE_KEY = 'agy_winter_atmosphere_mode';

  // 'full' (garland + ambient snow everywhere + rich interactive new chat), 'garland' (garland only), 'off'
  function loadAtmosphereMode() {
    try {
      const saved = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'full' || saved === 'garland' || saved === 'off') return saved;
    } catch (_) {}
    return 'full';
  }
  function saveAtmosphereMode(mode) {
    try {
      if (window.localStorage) window.localStorage.setItem(STORAGE_KEY, mode);
    } catch (_) {}
  }
  let atmosphereMode = loadAtmosphereMode();

  const IS_MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent || '');
  const GARLAND_HEIGHT = 56;

  // Delicate frost micro-code glyphs for the New Chat constellation cloud
  const MICRO_GLYPHS = ['.', '·', '°', ':', ';', '-', '=', '+', '*', '/', '\\', '0', '1', '{', '}', '<', '>', '~'];
  const BRIGHT_LEVELS = 8;
  const GLYPH_TILE = 14;
  const SNOW_TILE = 36;
  const BULB_TILE = 48;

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

  // --- DOM Helpers & Screen State Detection ---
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
      const checkBg = (el) => {
        if (!el) return null;
        const bg = window.getComputedStyle(el).backgroundColor || '';
        const m = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/.exec(bg);
        if (!m) return null;
        if (m[4] !== undefined && parseFloat(m[4]) < 0.08) return null;
        return 0.299 * (+m[1]) + 0.587 * (+m[2]) + 0.114 * (+m[3]);
      };
      const candidates = [
        document.querySelector('[data-testid="conversation-view"]'),
        document.querySelector('main'),
        document.body,
        document.documentElement,
      ];
      for (let i = 0; i < candidates.length; i++) {
        const lum = checkBg(candidates[i]);
        if (lum !== null) return lum > 152;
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

  function findSidebarRoot() {
    try {
      const split = document.querySelector('[data-testid="sidebar-split"]');
      if (split && split.firstElementChild && isElementVisible(split.firstElementChild)) {
        const ch = split.firstElementChild;
        if (ch.querySelector('[data-testid="conversation-list-sidebar"], [data-testid="settings-button"]')) {
          return ch;
        }
      }
      const list = document.querySelector('[data-testid="conversation-list-sidebar"]');
      if (list) {
        let cur = list.parentElement;
        let best = null;
        const vh = window.innerHeight || 800;
        while (cur && cur !== document.body) {
          const r = cur.getBoundingClientRect();
          if (r && r.left <= 24 && r.height >= vh * 0.65 && r.width < (window.innerWidth || 1280) * 0.78) {
            best = cur;
          }
          cur = cur.parentElement;
        }
        if (best) return best;
      }
    } catch (_) {}
    return null;
  }

  let observedSidebarEl = null;
  let sidebarResizeObs = null;
  let cachedSidebarBgDark = '';
  let cachedSidebarBgLight = '';
  let cachedSidebarActiveDark = null; // { bg, shadow, radius }
  let cachedSidebarActiveLight = null;
  let rudexDetectedOnPage = false;

  function readRudexSidebarCssVar() {
    try {
      const rootStyle = window.getComputedStyle(document.documentElement);
      const vars = ['--sidebar-background', '--bg-sidebar', '--sidebar', '--color-sidebar'];
      for (let i = 0; i < vars.length; i++) {
        const val = (rootStyle.getPropertyValue(vars[i]) || '').trim();
        if (val && val !== 'transparent' && val !== 'none') return val;
      }
    } catch (_) {}
    return '';
  }

  function syncSidebarWideLock(isLight) {
    const sb = findSidebarRoot();
    if (!sb) return null;
    const r = sb.getBoundingClientRect();
    if (!r || r.width < 80) return sb;

    // Detect Rudex dynamically so non-Rudex installs are never altered, and any Rudex theme keeps its exact sidebar color
    const rudexTagged = sb.getAttribute('data-rudex-bg-sidebar') === '1' || Boolean(sb.querySelector('[data-rudex-bg-sidebar="1"]'));
    if (rudexTagged || document.getElementById('rudex-studio-host') || document.querySelector('[data-rudex-theme-composer="1"]')) {
      rudexDetectedOnPage = true;
    }

    if (rudexTagged) {
      try {
        const target = sb.getAttribute('data-rudex-bg-sidebar') === '1' ? sb : sb.querySelector('[data-rudex-bg-sidebar="1"]');
        const bg = target ? window.getComputedStyle(target).backgroundColor : '';
        const m = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/.exec(bg || '');
        if (m && (m[4] === undefined || parseFloat(m[4]) > 0.65)) {
          if (isLight) cachedSidebarBgLight = bg;
          else cachedSidebarBgDark = bg;
        }
        const actRow = sb.querySelector(
          '[data-rudex-sidebar-surface="active"], [data-testid="conversation-row-sidebar"]:is([aria-current="page"], [aria-current="true"], [aria-selected="true"], [data-active="true"], [data-selected="true"], [data-state="active"])'
        );
        if (actRow) {
          const acs = window.getComputedStyle(actRow);
          const abg = acs && acs.backgroundColor ? String(acs.backgroundColor) : '';
          if (abg && abg !== 'transparent' && abg !== 'rgba(0, 0, 0, 0)') {
            const snap = {
              bg: abg,
              shadow: (acs.boxShadow && acs.boxShadow !== 'none') ? acs.boxShadow : '',
              radius: acs.borderRadius || '',
            };
            if (isLight) cachedSidebarActiveLight = snap;
            else cachedSidebarActiveDark = snap;
          }
        }
      } catch (_) {}
    }

    let lockedColor = isLight ? cachedSidebarBgLight : cachedSidebarBgDark;
    if (!lockedColor && rudexDetectedOnPage) {
      lockedColor = readRudexSidebarCssVar();
    }

    if (lockedColor && document.documentElement) {
      document.documentElement.style.setProperty('--agy-locked-sidebar-bg', lockedColor);
    }
    const lockedAct = isLight ? cachedSidebarActiveLight : cachedSidebarActiveDark;
    if (lockedAct && document.documentElement) {
      document.documentElement.style.setProperty('--agy-locked-sidebar-active-bg', lockedAct.bg);
      if (lockedAct.shadow) document.documentElement.style.setProperty('--agy-locked-sidebar-active-shadow', lockedAct.shadow);
      if (lockedAct.radius) document.documentElement.style.setProperty('--agy-locked-sidebar-active-radius', lockedAct.radius);
    }

    // Fallback lock ONLY if Rudex drops data-rudex-bg-sidebar (e.g. extreme sidebar stretch > 760px)
    if (rudexDetectedOnPage && lockedColor && !rudexTagged && r.width > 376) {
      if (sb.getAttribute('data-agy-sidebar-lock') !== '1') {
        sb.setAttribute('data-agy-sidebar-lock', '1');
      }
    } else if (sb.hasAttribute('data-agy-sidebar-lock')) {
      sb.removeAttribute('data-agy-sidebar-lock');
    }

    if (observedSidebarEl !== sb && typeof ResizeObserver === 'function') {
      observedSidebarEl = sb;
      try {
        if (sidebarResizeObs) sidebarResizeObs.disconnect();
        sidebarResizeObs = new ResizeObserver(() => {
          syncSidebarWideLock(isLightMode);
          scheduleRefresh(40);
        });
        sidebarResizeObs.observe(sb);
      } catch (_) {}
    }
    return sb;
  }

  function findGreetingRect(isNewChat) {
    if (!isNewChat) return null;
    try {
      const el = document.querySelector('[data-preview-greeting="1"], [data-testid="home-greeting"], [data-rudex-greeting="1"]');
      if (el && isElementVisible(el)) {
        const r = el.getBoundingClientRect();
        if (r && r.width >= 40 && r.height >= 20) return r;
      }
    } catch (_) {}
    return null;
  }

  function computeLayoutState() {
    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(240, window.innerHeight || 800);

    if (window.__AGY_NEWCHAT_BG_PREVIEW__) {
      const previewMode = window.__AGY_WINTER_PREVIEW_MODE__ || 'newchat';
      const isNewChat = previewMode === 'newchat';
      const comp = document.querySelector('[data-preview-composer="1"]');
      const compRect = comp ? comp.getBoundingClientRect() : null;
      const side = document.querySelector('[data-preview-sidebar="1"]');
      const sideRect = side ? side.getBoundingClientRect() : null;
      const readEl = document.querySelector('[data-preview-reading="1"]');
      const readRect = readEl ? readEl.getBoundingClientRect() : null;
      const stageLeft = sideRect ? Math.round(sideRect.right) : 0;
      return {
        isNewChat,
        isLight: Boolean(window.__AGY_WINTER_PREVIEW_LIGHT__),
        fullRect: { left: 0, top: 0, width: vw, height: vh },
        stageRect: { left: stageLeft, top: 0, width: Math.max(240, vw - stageLeft), height: vh },
        composerRect: compRect,
        greetingRect: findGreetingRect(isNewChat),
        readingRect: isNewChat ? null : readRect,
      };
    }

    const isLight = detectThemeIsLight();
    const lockedSidebar = syncSidebarWideLock(isLight);
    const composer = findVisibleComposer();
    const compRect = composer ? composer.getBoundingClientRect() : null;

    // Detect sidebar & main pane bounds for both New Chat staging and active-chat quiet zones
    let stageLeft = 0;
    let stageRight = vw;
    let stageTop = 0;

    if (lockedSidebar && isElementVisible(lockedSidebar)) {
      const sr = lockedSidebar.getBoundingClientRect();
      if (sr.left <= 24 && sr.width >= 110 && sr.width <= vw * 0.72 && sr.height >= vh * 0.5) {
        if (!compRect || sr.right <= compRect.left + 28) {
          stageLeft = Math.max(stageLeft, Math.round(sr.right));
        }
      }
    }

    const sides = document.querySelectorAll('aside, nav[aria-label], [data-testid="sidebar"], [data-rudex-bg-sidebar="1"]');
    for (let i = 0; i < sides.length; i++) {
      const s = sides[i];
      if (!s || isInsideProtectedUi(s) || !isElementVisible(s)) continue;
      const r = s.getBoundingClientRect();
      if (r.left <= 24 && r.width >= 110 && r.width <= vw * 0.72 && r.height >= vh * 0.5) {
        if (!compRect || r.right <= compRect.left + 28) {
          stageLeft = Math.max(stageLeft, Math.round(r.right));
        }
      } else if (r.right >= vw - 24 && r.width >= 160 && r.height >= vh * 0.5) {
        if (!compRect || r.left >= compRect.right - 28) {
          stageRight = Math.min(stageRight, Math.round(r.left));
        }
      }
    }

    const mainPane = composer
      ? composer.closest('main, [data-testid="chat-container"], [data-testid="conversation-view"]')
      : document.querySelector('main, [data-testid="conversation-view"]');
    if (mainPane && isElementVisible(mainPane)) {
      const mr = mainPane.getBoundingClientRect();
      if (mr.width >= 260 && mr.height >= vh * 0.5) {
        stageLeft = Math.max(stageLeft, Math.round(mr.left));
        stageRight = Math.min(stageRight, Math.round(mr.right));
        // Keep stageTop = 0 so the winter aurora flows seamlessly from y=0 behind the top bar with zero horizontal seam!
      }
    }

    const stageRect = {
      left: stageLeft,
      top: stageTop,
      width: Math.max(240, stageRight - stageLeft),
      height: Math.max(240, vh - stageTop),
    };

    // Determine whether we are on the true empty New Chat screen (including `/?project=<uuid>` from "+ New Chat" or project "+")
    let isNewChat = false;
    const hasVisibleHomeGreeting = Boolean(
      (() => {
        const g = document.querySelector('[data-testid="home-greeting"], [data-rudex-greeting="1"], .agy-home');
        return g && isElementVisible(g);
      })()
    );
    const userMsgs = document.querySelectorAll('[data-testid="user-message-content"]');
    const agentResps = document.querySelectorAll('[data-testid="agent-response"]');
    const hasConversationMessages = Boolean((userMsgs && userMsgs.length > 0) || (agentResps && agentResps.length > 0));
    if (!hasConversationMessages && hasVisibleHomeGreeting) {
      isNewChat = true;
    } else if (!hasConversationMessages && composer && compRect && compRect.width >= 180) {
      let hasConversationUuidInPath = false;
      try {
        // Check ONLY pathname (not ?project=<uuid> query string!) so "+ New Chat" & project "+" (`/?project=<uuid>`) always get New Chat animation!
        const pn = String(window.location.pathname || '');
        if (/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/|$)/i.test(pn)) {
          hasConversationUuidInPath = true;
        }
      } catch (_) {}
      if (!hasConversationUuidInPath) isNewChat = true;
    }

    const greetingRect = findGreetingRect(isNewChat);

    // Measure central reading quiet-zone in active chats / settings so snow never distracts from reading text
    let readingRect = null;
    if (!isNewChat) {
      const colW = Math.min(stageRect.width * 0.82, 780);
      const cx = stageRect.left + stageRect.width * 0.5;
      readingRect = {
        left: Math.round(cx - colW * 0.5),
        top: Math.max(46, stageRect.top + 36),
        right: Math.round(cx + colW * 0.5),
        bottom: compRect ? Math.max(120, Math.round(compRect.top - 12)) : vh - 36,
      };
    }

    return {
      isNewChat,
      isLight,
      fullRect: { left: 0, top: 0, width: vw, height: vh },
      stageRect,
      composerRect: compRect,
      greetingRect,
      readingRect,
    };
  }

  // --- Pre-baked Sprite Atlases (Zero per-frame shadowBlur or text rendering!) ---

  // 1) Frost + Champagne Micro-Code Atlas (for New Chat constellation)
  function createGlyphAtlas(light) {
    const c = document.createElement('canvas');
    c.width = MICRO_GLYPHS.length * GLYPH_TILE;
    // Rows 0..BRIGHT_LEVELS-1 = Glacier Frost; Rows BRIGHT_LEVELS..2*BRIGHT_LEVELS-1 = Warm Champagne Starlight
    c.height = BRIGHT_LEVELS * 2 * GLYPH_TILE;
    const g = c.getContext('2d', { alpha: true });
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.round(GLYPH_TILE * 0.72)}px ui-monospace, "Cascadia Mono", "Consolas", monospace`;

    const darkFrost = [
      [32,  94, 210, 0.30],
      [52, 138, 240, 0.44],
      [84, 182, 255, 0.58],
      [126, 212, 255, 0.72],
      [172, 232, 255, 0.82],
      [212, 246, 255, 0.90],
      [238, 252, 255, 0.96],
      [255, 255, 255, 1.00],
    ];
    const darkGold = [
      [158, 122,  72, 0.30],
      [196, 154,  92, 0.44],
      [230, 184, 114, 0.58],
      [248, 206, 138, 0.72],
      [255, 224, 166, 0.84],
      [255, 238, 196, 0.92],
      [255, 248, 224, 0.96],
      [255, 253, 244, 1.00],
    ];
    const lightFrost = [
      [62, 108, 178, 0.16],
      [52, 100, 176, 0.23],
      [44,  92, 174, 0.31],
      [36,  84, 170, 0.38],
      [28,  76, 164, 0.46],
      [22,  68, 156, 0.54],
      [18,  60, 148, 0.62],
      [14,  52, 138, 0.72],
    ];
    const lightGold = [
      [164, 118,  46, 0.18],
      [160, 112,  40, 0.26],
      [154, 104,  34, 0.34],
      [148,  98,  30, 0.42],
      [142,  92,  26, 0.50],
      [134,  84,  22, 0.58],
      [126,  78,  18, 0.66],
      [118,  70,  16, 0.74],
    ];

    const palettes = light ? [lightFrost, lightGold] : [darkFrost, darkGold];
    for (let pIdx = 0; pIdx < 2; pIdx++) {
      const pal = palettes[pIdx];
      for (let lv = 0; lv < BRIGHT_LEVELS; lv++) {
        const [r, gr, b, a] = pal[lv];
        const row = pIdx * BRIGHT_LEVELS + lv;
        g.fillStyle = `rgba(${r},${gr},${b},${a})`;
        if (!light && lv >= 4) {
          g.shadowColor = pIdx === 1
            ? `rgba(255, 206, 128, ${(0.24 + lv * 0.06).toFixed(2)})`
            : `rgba(118, 206, 255, ${(0.24 + lv * 0.06).toFixed(2)})`;
          g.shadowBlur = lv >= 6 ? 4 : 2.5;
        } else {
          g.shadowBlur = 0;
        }
        for (let gi = 0; gi < MICRO_GLYPHS.length; gi++) {
          g.fillText(MICRO_GLYPHS[gi], gi * GLYPH_TILE + GLYPH_TILE * 0.5, row * GLYPH_TILE + GLYPH_TILE * 0.54);
        }
      }
    }
    return c;
  }

  // 2) Crisp Geometric Snowflake & Starlight Atlas (5 shapes x 2 tints: Frost Ice & Warm Champagne)
  function drawCrystalArm(c, len, branchAt, branchLen) {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -len);
    if (branchLen > 0) {
      c.moveTo(0, -branchAt);
      c.lineTo(-branchLen * 0.76, -branchAt - branchLen * 0.64);
      c.moveTo(0, -branchAt);
      c.lineTo(branchLen * 0.76, -branchAt - branchLen * 0.64);
    }
    c.stroke();
  }

  function createSnowAtlas(light) {
    const c = document.createElement('canvas');
    c.width = 5 * SNOW_TILE;
    c.height = 2 * SNOW_TILE;
    const g = c.getContext('2d', { alpha: true });

    const tints = light
      ? [
          { core: '78, 126, 192', edge: '112, 158, 218' },  // Cool frost slate on light bg
          { core: '186, 134, 52', edge: '214, 166, 86' },   // Refined warm gold on light bg
        ]
      : [
          { core: '238, 248, 255', edge: '138, 212, 255' }, // Glacier ice white
          { core: '255, 244, 214', edge: '255, 202, 118' }, // Warm champagne starlight
        ];

    for (let row = 0; row < 2; row++) {
      const t = tints[row];
      const cy = row * SNOW_TILE + SNOW_TILE * 0.5;

      // Shape 0: Soft bokeh orb
      {
        const cx = 0 * SNOW_TILE + SNOW_TILE * 0.5;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, SNOW_TILE * 0.44);
        grad.addColorStop(0, `rgba(${t.core}, ${light ? 0.62 : 0.92})`);
        grad.addColorStop(0.36, `rgba(${t.edge}, ${light ? 0.24 : 0.40})`);
        grad.addColorStop(1, `rgba(${t.edge}, 0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(cx, cy, SNOW_TILE * 0.44, 0, Math.PI * 2);
        g.fill();
      }

      // Shape 1: Crisp micro frost dot
      {
        const cx = 1 * SNOW_TILE + SNOW_TILE * 0.5;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, SNOW_TILE * 0.30);
        grad.addColorStop(0, `rgba(${t.core}, 0.96)`);
        grad.addColorStop(0.55, `rgba(${t.core}, 0.62)`);
        grad.addColorStop(1, `rgba(${t.edge}, 0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(cx, cy, SNOW_TILE * 0.30, 0, Math.PI * 2);
        g.fill();
      }

      // Shape 2: Minimal 6-point geometric frost star
      {
        const cx = 2 * SNOW_TILE + SNOW_TILE * 0.5;
        g.save();
        g.translate(cx, cy);
        g.strokeStyle = `rgba(${t.core}, 0.92)`;
        g.lineWidth = 1.65;
        g.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          drawCrystalArm(g, SNOW_TILE * 0.36, 0, 0);
          g.rotate(Math.PI / 3);
        }
        g.fillStyle = `rgba(${t.core}, 0.98)`;
        g.beginPath();
        g.arc(0, 0, 2.0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }

      // Shape 3: Delicate Nordic 6-point dendrite with chevron branches
      {
        const cx = 3 * SNOW_TILE + SNOW_TILE * 0.5;
        g.save();
        g.translate(cx, cy);
        g.strokeStyle = `rgba(${t.core}, 0.92)`;
        g.lineWidth = 1.45;
        g.lineCap = 'round';
        for (let k = 0; k < 6; k++) {
          drawCrystalArm(g, SNOW_TILE * 0.39, SNOW_TILE * 0.21, SNOW_TILE * 0.14);
          g.rotate(Math.PI / 3);
        }
        g.fillStyle = `rgba(${t.core}, 0.95)`;
        g.beginPath();
        g.arc(0, 0, 1.9, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }

      // Shape 4: Crisp 4-point diamond starlight glint
      {
        const cx = 4 * SNOW_TILE + SNOW_TILE * 0.5;
        g.save();
        g.translate(cx, cy);
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, SNOW_TILE * 0.42);
        grad.addColorStop(0, `rgba(${t.core}, 0.92)`);
        grad.addColorStop(0.28, `rgba(${t.edge}, 0.34)`);
        grad.addColorStop(1, `rgba(${t.edge}, 0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, SNOW_TILE * 0.42, 0, Math.PI * 2);
        g.fill();

        const rOut = SNOW_TILE * 0.36;
        const rIn = SNOW_TILE * 0.06;
        g.fillStyle = `rgba(${t.core}, 0.98)`;
        g.beginPath();
        for (let k = 0; k < 8; k++) {
          const rad = k % 2 === 0 ? rOut : rIn;
          const a = (k * Math.PI) / 4;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.fill();
        g.restore();
      }
    }
    return c;
  }

  // 3) Modern Fairy-Light Dewdrop Micro-LED Atlas (4 curated Nordic holiday tones)
  // 0: Warm Champagne, 1: Soft Candle Amber, 2: Glacier Ice White, 3: Whisper Frost Rose
  function createBulbAtlas(light) {
    const c = document.createElement('canvas');
    c.width = 4 * BULB_TILE;
    c.height = BULB_TILE;
    const g = c.getContext('2d', { alpha: true });

    const tones = light
      ? [
          { core: '255, 245, 214', mid: '236, 174, 72', halo: '232, 164, 56' },
          { core: '255, 236, 194', mid: '226, 140, 48', halo: '218, 128, 38' },
          { core: '240, 250, 255', mid: '98, 172, 236', halo: '84, 156, 224' },
          { core: '255, 236, 242', mid: '226, 118, 146', halo: '218, 108, 138' },
        ]
      : [
          { core: '255, 250, 234', mid: '255, 220, 152', halo: '255, 198, 106' },
          { core: '255, 244, 216', mid: '255, 186, 102', halo: '255, 162, 68' },
          { core: '244, 252, 255', mid: '196, 236, 255', halo: '122, 206, 255' },
          { core: '255, 242, 246', mid: '255, 182, 202', halo: '246, 138, 168' },
        ];

    const half = BULB_TILE * 0.5;
    for (let i = 0; i < tones.length; i++) {
      const t = tones[i];
      const cx = i * BULB_TILE + half;
      const cy = half;

      // Soft airy bokeh halo
      const halo = g.createRadialGradient(cx, cy, 0, cx, cy, half * 0.94);
      halo.addColorStop(0, `rgba(${t.mid}, ${light ? 0.58 : 0.62})`);
      halo.addColorStop(0.24, `rgba(${t.halo}, ${light ? 0.24 : 0.26})`);
      halo.addColorStop(0.58, `rgba(${t.halo}, ${light ? 0.06 : 0.08})`);
      halo.addColorStop(1, `rgba(${t.halo}, 0)`);
      g.fillStyle = halo;
      g.beginPath();
      g.arc(cx, cy, half * 0.94, 0, Math.PI * 2);
      g.fill();

      // Tiny dewdrop filament glass core
      const bulbGrad = g.createRadialGradient(cx - 0.5, cy - 0.5, 0, cx, cy, 4.2);
      bulbGrad.addColorStop(0, `rgba(${t.core}, 1)`);
      bulbGrad.addColorStop(0.55, `rgba(${t.mid}, 0.95)`);
      bulbGrad.addColorStop(1, `rgba(${t.halo}, 0)`);
      g.fillStyle = bulbGrad;
      g.beginPath();
      g.arc(cx, cy, 4.2, 0, Math.PI * 2);
      g.fill();

      // Pinpoint white-hot specular glint
      g.fillStyle = 'rgba(255, 255, 255, 0.96)';
      g.beginPath();
      g.arc(cx, cy, 1.35, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  let glyphAtlasDark = null;
  let glyphAtlasLight = null;
  let snowAtlasDark = null;
  let snowAtlasLight = null;
  let bulbAtlasDark = null;
  let bulbAtlasLight = null;

  // --- Simulation State ---
  const AMBIENT_SNOW_COUNT = 78;   // Always-on across entire window (chats, sidebar, settings)
  const NEWCHAT_SNOW_COUNT = 98;   // Extra richer snowfall + bokeh on New Chat stage
  const CODE_PARTICLE_COUNT = 540; // Delicate frost-code nebula on New Chat stage
  const CHAIN_NODE_COUNT = 86;     // First N code particles act as frost-constellation hubs

  const ambientFlakes = [];
  const newChatFlakes = [];
  const codeParticles = [];
  const burstSparks = [];
  const garlandBulbs = [];
  let garlandSpans = [];

  let hostEl = null;
  let canvas = null;
  let ctx = null;
  let bloomCanvas = null;
  let bloomCtx = null;

  let garlandHostEl = null;
  let garlandCanvas = null;
  let garlandCtx = null;
  let headerSeamEl = null;

  let initialized = false;
  let isLightMode = false;
  let targetNewChat = false;
  let newChatBlend = 0;
  let rafId = 0;

  let winW = 1280;
  let winH = 800;
  let dpr = 1;
  let stageRect = { left: 0, top: 0, width: 1280, height: 800 };
  let composerRect = null;
  let greetingRect = null;
  let readingRect = null;

  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, down: false, dragEmitAccum: 0 };

  function initAmbientFlakes(w, h) {
    ambientFlakes.length = 0;
    for (let i = 0; i < AMBIENT_SNOW_COUNT; i++) {
      const depth = 0.35 + hash1(i * 4.7 + 2) * 0.85;
      const isGold = hash1(i * 9.1 + 33) < 0.11;
      const rShape = hash1(i * 6.3 + 11);
      const shape = isGold
        ? (rShape < 0.65 ? 4 : 1)
        : (depth > 0.92 ? (rShape < 0.55 ? 3 : 2) : (rShape < 0.58 ? 1 : 0));
      ambientFlakes.push({
        x: hash1(i * 2.13 + 5) * w,
        y: hash1(i * 3.71 + 9) * h,
        vx: 0,
        vy: 0,
        fallSpeed: (13 + hash1(i * 5.3 + 7) * 24) * depth,
        driftBase: (hash1(i * 7.9 + 13) - 0.35) * 9,
        swayAmp: 7 + hash1(i * 11.3 + 4) * 16,
        swayFreq: 0.32 + hash1(i * 13.7 + 8) * 0.48,
        phase: hash1(i * 17.1 + 19) * Math.PI * 2,
        rot: hash1(i * 21.9 + 3) * Math.PI * 2,
        rotSpeed: (hash1(i * 23.3 + 6) - 0.5) * 0.72,
        size: isGold ? (4.4 + depth * 3.6) : (depth > 0.92 ? (6.4 + depth * 4.4) : (2.6 + depth * 3.8)),
        baseAlpha: isGold ? (0.32 + depth * 0.28) : (0.18 + depth * 0.32),
        depth,
        shape,
        tintRow: isGold ? 1 : 0,
      });
    }
  }

  function initNewChatStageParticles(sr) {
    const sw = Math.max(240, sr.width);
    const sh = Math.max(240, sr.height);

    // Extra rich crystalline snow & bokeh unique to New Chat
    newChatFlakes.length = 0;
    for (let i = 0; i < NEWCHAT_SNOW_COUNT; i++) {
      const depth = 0.45 + hash1(i * 5.17 + 101) * 0.95;
      const isGold = hash1(i * 8.91 + 47) < 0.18;
      const rShape = hash1(i * 6.73 + 23);
      const shape = isGold
        ? (rShape < 0.72 ? 4 : 0)
        : (depth > 0.98 ? (rShape < 0.56 ? 3 : 2) : (rShape < 0.52 ? 0 : (rShape < 0.8 ? 1 : 2)));
      newChatFlakes.push({
        x: hash1(i * 2.71 + 19) * sw,
        y: hash1(i * 4.19 + 31) * sh,
        vx: 0,
        vy: 0,
        fallSpeed: (16 + hash1(i * 7.13 + 5) * 30) * depth,
        driftBase: (hash1(i * 9.37 + 11) - 0.32) * 12,
        swayAmp: 9 + hash1(i * 12.1 + 17) * 20,
        swayFreq: 0.36 + hash1(i * 14.3 + 9) * 0.52,
        phase: hash1(i * 19.7 + 29) * Math.PI * 2,
        rot: hash1(i * 25.1 + 7) * Math.PI * 2,
        rotSpeed: (hash1(i * 27.3 + 13) - 0.5) * 0.95,
        size: isGold ? (5.5 + depth * 5.2) : (depth > 0.98 ? (7.4 + depth * 5.6) : (3.4 + depth * 5.2)),
        baseAlpha: isGold ? (0.42 + depth * 0.34) : (0.24 + depth * 0.38),
        depth,
        shape,
        tintRow: isGold ? 1 : 0,
        energy: 0,
      });
    }

    // Frost-code & champagne starlight constellation cloud
    codeParticles.length = 0;
    for (let i = 0; i < CODE_PARTICLE_COUNT; i++) {
      const isChainNode = i < CHAIN_NODE_COUNT;
      const isCloud = isChainNode ? (i < 54) : (i < 380);
      let hx, hy;
      if (isCloud) {
        const ang = hash1(i * 3.17 + 1) * Math.PI * 2;
        const rad = Math.pow(hash1(i * 7.31 + 11), 0.62);
        hx = sw * (0.5 + Math.cos(ang) * rad * (isChainNode ? 0.38 : 0.31));
        hy = sh * (0.44 + (hash1(i * 5.43 + 23) * 2 - 1) * 0.44);
      } else {
        hx = hash1(i * 4.13 + 3) * sw;
        hy = hash1(i * 6.79 + 9) * sh;
      }

      const depth = 0.55 + hash1(i * 9.7 + 2) * 0.65;
      const isGold = hash1(i * 15.7 + 71) < (isChainNode ? 0.24 : 0.16);
      codeParticles.push({
        x: hx,
        y: hy,
        hx,
        hy,
        vx: 0,
        vy: 0,
        driftSpeed: (7 + hash1(i * 8.11 + 5) * 14) * depth,
        swayAmp: 6 + hash1(i * 11.9 + 7) * 16,
        swayFreq: 0.32 + hash1(i * 13.3 + 4) * 0.48,
        phase: hash1(i * 17.7 + 13) * Math.PI * 2,
        isCloud,
        isChainNode,
        isGold,
        depth,
        glyphIdx: Math.floor(hash1(i * 23.1 + 19) * MICRO_GLYPHS.length),
        baseBright: (isChainNode ? 0.52 : (isCloud ? 0.34 : 0.18)) + hash1(i * 19.3 + 4) * (isCloud ? 0.42 : 0.28),
        energy: 0,
      });
    }
  }

  function rebuildGarlandLayout(w) {
    garlandBulbs.length = 0;
    garlandSpans = [];

    const leftPad = IS_MAC ? 78 : 8;
    const rightPad = IS_MAC ? 14 : 148; // Keep Windows - □ × controls 100% crisp and clear
    const usableW = Math.max(180, w - leftPad - rightPad);

    const spanCount = Math.max(2, Math.round(usableW / 192));
    const spanW = usableW / spanCount;

    // Curated modern Nordic holiday tone sequence (warm champagne dominant + ice white + subtle rose)
    const toneCycle = [0, 2, 0, 1, 0, 2, 0, 3, 0, 1, 2, 0];
    let bulbCounter = 0;

    for (let s = 0; s < spanCount; s++) {
      const x0 = leftPad + s * spanW;
      const x1 = x0 + spanW;
      const sag = 9.5 + (s % 2) * 3.0 + hash1(s * 5.7 + 3) * 2.2; // Graceful architectural 9.5..14.7px dip
      const spanObj = { x0, x1, y0: 0.5, y1: 0.5, sag, swayOffset: 0, swayVel: 0, phase: s * 1.15 };
      garlandSpans.push(spanObj);

      const bulbsPerSpan = Math.max(3, Math.round(spanW / 44));
      for (let b = 1; b <= bulbsPerSpan; b++) {
        const u = b / (bulbsPerSpan + 1);
        const bx = lerp(x0, x1, u);
        // Quadratic Bezier curve y(u) with control point at y = 0.5 + sag * 2
        const by = 0.5 + 4 * sag * u * (1 - u);
        const tone = toneCycle[bulbCounter % toneCycle.length];
        bulbCounter++;
        garlandBulbs.push({
          spanIdx: s,
          u,
          bx,
          by,
          tone,
          phase: hash1(bulbCounter * 11.7 + 2) * Math.PI * 2,
          speed: 0.85 + hash1(bulbCounter * 17.3 + 5) * 0.85,
          glintSeed: hash1(bulbCounter * 29.1 + 9),
          hoverBoost: 0,
        });
      }
    }
  }

  function ensureUiStyle() {
    if (!document.head && !document.body) return;
    if (document.getElementById(UI_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = UI_STYLE_ID;
    style.setAttribute('data-rudex-ignore', '1');
    var S3 = ':not(#rudex-studio-host):not(#rudex-studio-host *):not(#agy-never-match)';
    var S4 = S3 + ':not(#agy-never-match-2)';
    var CHAT_ROOT = ':is([data-testid="agent-response"], [data-markdown-root], [data-testid="planner-response-text"], [data-testid="user-message-content"])';
    var CHAT_PROSE = ':is([data-testid="agent-response"], [data-markdown-root], [data-testid="planner-response-text"], [data-testid="user-message-content"], [data-testid="conversation-view"], [data-testid="chat-container"], [data-testid="autoscroll-viewport"], main) :is(p, li, blockquote, td, th, dd, dt)';
    var NO_COMP = ':not([data-testid="composer"] *):not([data-rudex-theme-composer="1"] *):not(aside *):not([data-testid="sidebar"] *):not(header *)';
    var NO_PRE = ':not(pre):not(pre *):not([class*="code-block"] *):not([data-testid*="code-block"] *)';
    var BLUE_CLS = ':where([class~="text-blue-300"], [class~="text-blue-400"], [class~="text-blue-500"], [class~="text-blue-600"], [class~="dark:text-blue-300"], [class~="dark:text-blue-400"], [class~="dark:text-blue-500"], [class~="text-sky-300"], [class~="text-sky-400"], [class~="text-sky-500"], [class~="dark:text-sky-400"], [class~="text-indigo-300"], [class~="text-indigo-400"], [class~="text-indigo-500"], [class~="dark:text-indigo-400"], [class~="text-cyan-300"], [class~="text-cyan-400"], [class~="text-cyan-500"], [class~="dark:text-cyan-400"], [class~="text-primary"], [class~="dark:text-primary"], [class~="text-link"], [class~="dark:text-link"])';
    var NO_SEMANTIC_SVG = ':not([class*="text-green-"]):not([class*="text-emerald-"]):not([class*="text-teal-"]):not([class*="text-red-"]):not([class*="text-rose-"]):not([class*="text-yellow-"]):not([class*="text-amber-"]):not([class*="text-purple-"]):not([class*="text-violet-"]):not([class*="text-pink-"])';
    var INLINE_BTN_EXCLUDE = ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"]):not([data-slot="button"]):not([data-slot="card"] *):not([role="toolbar"] *):not([role="menu"] *):not([role="tablist"] *):not([aria-label*="copy" i]):not([aria-label*="копир" i]):not([data-testid*="copy" i])';
    var TINT_BG_CLS = ':where([class~="bg-blue-500/10"], [class~="bg-blue-500/15"], [class~="bg-blue-500/20"], [class~="bg-sky-500/10"], [class~="bg-sky-500/15"], [class~="bg-indigo-500/15"], [class~="bg-primary/10"], [class~="bg-primary/15"], [class~="bg-primary/20"])';
    var TINT_BORDER_CLS = ':where([class~="border-blue-500/30"], [class~="border-blue-500/40"], [class~="border-blue-500/50"], [class~="border-primary/30"], [class~="border-primary/40"], [class~="border-primary/50"])';
    style.textContent = [
      '/* Keep New Chat greeting & Antigravity icon crisp in the foreground above background winter canvas */',
      '[data-testid="home-greeting"], [data-rudex-greeting="1"] {',
      '  position: relative !important;',
      '  z-index: 6 !important;',
      '}',
      '[data-testid="home-greeting"] > svg {',
      '  filter: drop-shadow(0 0 16px rgba(176, 226, 255, 0.24));',
      '}',
      '/* Suppress Antigravity built-in seasonal composer snowdrift & corner frost overlays so custom-splash keeps the composer clean */',
      'html body [data-testid="holiday-frost-overlay"]' + S4 + ',',
      'html body [data-testid="holiday-snow-overlay"]' + S4 + ',',
      'html body [data-testid="holiday-snow-ridge-hit"]' + S4 + ',',
      'html body [data-testid="holiday-frost-dismiss-button"]' + S4 + ' {',
      '  display: none !important;',
      '  opacity: 0 !important;',
      '  visibility: hidden !important;',
      '  pointer-events: none !important;',
      '  width: 0 !important;',
      '  height: 0 !important;',
      '}',
      '/* Restore Tailwind text-transparent on overlay inputs/textareas (browser URL bar, permission rule editors) overridden by Rudex */',
      'html body :where(input, textarea)[class~="text-transparent"]' + S4 + ',',
      'html body [data-testid="browser-url-input"][class~="text-transparent"]' + S4 + ' {',
      '  color: transparent !important;',
      '  -webkit-text-fill-color: transparent !important;',
      '}',
      'html body [data-testid="browser-url-input"][class~="text-transparent"]' + S4 + ' {',
      '  caret-color: transparent !important;',
      '}',
      '/* Restore directional flat edges on split buttons & joined controls (e.g. Commit | v) overridden by Rudex [class*="rounded-"] */',
      'html body [class~="rounded-l-none"]' + S4 + ' {',
      '  border-top-left-radius: 0 !important;',
      '  border-bottom-left-radius: 0 !important;',
      '}',
      'html body [class~="rounded-r-none"]' + S4 + ' {',
      '  border-top-right-radius: 0 !important;',
      '  border-bottom-right-radius: 0 !important;',
      '}',
      'html body [class~="rounded-t-none"]' + S4 + ' {',
      '  border-top-left-radius: 0 !important;',
      '  border-top-right-radius: 0 !important;',
      '}',
      'html body [class~="rounded-b-none"]' + S4 + ' {',
      '  border-bottom-left-radius: 0 !important;',
      '  border-bottom-right-radius: 0 !important;',
      '}',
      '/* Center icon-only circular Settings button cleanly on the LEFT (neutralize inherited justify-start / px-2.5 / manual svg offset) */',
      'html body [data-testid="settings-button"][data-agy-icon-only="1"]' + S4 + ' {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  align-self: flex-start !important;',
      '  margin-left: 0 !important;',
      '  margin-right: auto !important;',
      '  width: 32px !important;',
      '  height: 32px !important;',
      '  min-width: 32px !important;',
      '  max-width: 32px !important;',
      '  flex: 0 0 32px !important;',
      '  padding: 0 !important;',
      '  gap: 0 !important;',
      '  border-radius: 9999px !important;',
      '}',
      'html body [data-testid="settings-button"][data-agy-icon-only="1"]' + S4 + ' > span:nth-of-type(1) {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  margin: 0 !important;',
      '  padding: 0 !important;',
      '}',
      'html body [data-testid="settings-button"][data-agy-icon-only="1"]' + S4 + ' > span:nth-of-type(1) > svg {',
      '  transform: none !important;',
      '  translate: none !important;',
      '  margin: 0 !important;',
      '  display: block !important;',
      '}',
      '/* Flatten left corners & remove left rim border on inner chat sheet where it meets the open sidebar (keep right corners rounded; auto-restore when sidebar is closed) */',
      'html body .agy-sheet[data-sheet-inset]:not([data-sidebar-closed]) [data-main-content-body]' + S4 + ',',
      'html body [data-split-panes] .agy-sheet[data-sheet-inset]:not([data-sidebar-closed]) [data-tiling-pane][data-edge-left]' + S4 + ',',
      'html body .agy-sheet[data-sheet-inset]:not([data-sidebar-closed]) [data-main-content-body] > [data-testid="bottom-terminal-panel"]' + S4 + ' {',
      '  border-top-left-radius: 0 !important;',
      '  border-bottom-left-radius: 0 !important;',
      '  border-left-width: 0 !important;',
      '}',
      'html body .agy-sheet[data-sheet-inset]:not([data-sidebar-closed]) [data-main-content-body]' + S4 + '::after,',
      'html body [data-split-panes] .agy-sheet[data-sheet-inset]:not([data-sidebar-closed]) [data-tiling-pane][data-edge-left]' + S4 + '::after {',
      '  left: -1px !important;',
      '  border-top-left-radius: 0 !important;',
      '  border-bottom-left-radius: 0 !important;',
      '}',
      'html body .agy-sheet[data-sheet-inset]:not([data-sidebar-closed]) [data-main-content-body]' + S4 + '::before,',
      'html body [data-split-panes] .agy-sheet[data-sheet-inset]:not([data-sidebar-closed]) [data-tiling-pane][data-edge-left]' + S4 + '::before {',
      '  border-top-left-radius: 0 !important;',
      '  border-bottom-left-radius: 0 !important;',
      '}',
      '/* Keep voice-live-pill as a real relative flex slot so Rudex display:contents never detaches its absolute waveform icon behind the Stop button */',
      'html body [data-rudex-theme-composer="1"] [data-testid="voice-live-pill"]' + S4 + ' {',
      '  display: inline-flex !important;',
      '  position: relative !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  order: -8 !important;',
      '  flex: 0 0 auto !important;',
      '  width: 28px !important;',
      '  height: 28px !important;',
      '  border-radius: 8px !important;',
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  border: none !important;',
      '  box-shadow: none !important;',
      '  color: rgba(236, 236, 236, 0.72) !important;',
      '}',
      'html[data-agy-winter-light="1"] body [data-rudex-theme-composer="1"] [data-testid="voice-live-pill"]' + S4 + ' {',
      '  color: rgba(24, 26, 32, 0.72) !important;',
      '}',
      'html body [data-rudex-theme-composer="1"] [data-testid="voice-live-pill"]:hover' + S4 + ' {',
      '  background-color: rgba(255, 255, 255, 0.08) !important;',
      '  color: #ffffff !important;',
      '}',
      'html[data-agy-winter-light="1"] body [data-rudex-theme-composer="1"] [data-testid="voice-live-pill"]:hover' + S4 + ' {',
      '  background-color: rgba(0, 0, 0, 0.06) !important;',
      '  color: #111216 !important;',
      '}',
      'html body [data-rudex-theme-composer="1"] [data-testid="voice-live-pill"]:has([data-testid="voice-end-button"])' + S4 + ' {',
      '  width: auto !important;',
      '  border-radius: 9999px !important;',
      '  background-color: #dc2626 !important;',
      '  color: #ffffff !important;',
      '}',
      '/* Prevent Rudex sidebar color drop/flicker when user expands sidebar wider than 380px */',
      '[data-agy-sidebar-lock="1"] {',
      '  background-color: var(--agy-locked-sidebar-bg) !important;',
      '  background-image: none !important;',
      '}',
      '[data-agy-sidebar-lock="1"] :where(div, section, ul, ol, header, nav):where([class~="bg-black"], [class~="dark:bg-black"], [class~="bg-zinc-950"], [class~="dark:bg-zinc-950"], [class~="bg-neutral-950"], [class~="dark:bg-neutral-950"], [class~="bg-background"], [class~="dark:bg-background"]):not(#rudex-studio-host *):not([role="button"]):not([role="listitem"]):not([role="treeitem"]):not([aria-current]):not([data-active="true"]):not([data-selected="true"]):not(pre):not(code) {',
      '  background-color: transparent !important;',
      '  background-image: none !important;',
      '}',
      '[data-agy-sidebar-lock="1"] :where([aria-current="page"], [aria-current="true"], [aria-selected="true"], [data-active="true"], [data-selected="true"], [data-state="active"], [data-rudex-sidebar-surface="active"], [data-testid="conversation-row-sidebar"]:where([class~="bg-sidebar-accent"], [class~="dark:bg-sidebar-accent"], [class~="bg-accent"], [class~="dark:bg-accent"])):not(#rudex-studio-host *):not([role="switch"]):not([role="checkbox"]):not([role="tab"]) {',
      '  background-color: var(--agy-locked-sidebar-active-bg) !important;',
      '  box-shadow: var(--agy-locked-sidebar-active-shadow, none) !important;',
      '  border-radius: var(--agy-locked-sidebar-active-radius, 8px) !important;',
      '}',
      '/* Seamless top bar: transparent on New Chat, exact 1:1 chat-canvas color in active chats (never paint sidebar gradient inside chat-offset headers!) */',
      'html[data-agy-winter-newchat="1"] body [data-rudex-bg-header="1"]' + S3 + ',',
      'html[data-agy-winter-newchat="1"] body [data-agy-chat-hdr="1"]' + S3 + ' {',
      '  background-color: transparent !important;',
      '  background-image: none !important;',
      '  border-bottom-color: transparent !important;',
      '  box-shadow: none !important;',
      '}',
      'html:not([data-agy-winter-newchat="1"]) body [data-rudex-bg-header="1"]:not([data-has-browser-hole="true"])' + S3 + ',',
      'html:not([data-agy-winter-newchat="1"]) body [data-agy-chat-hdr="1"]:not([data-has-browser-hole="true"])' + S3 + ' {',
      '  background-color: var(--agy-chat-canvas-bg, var(--bg-canvas, #191919)) !important;',
      '  background-image: none !important;',
      '  border-bottom-color: transparent !important;',
      '  box-shadow: none !important;',
      '}',
      '/* Restore transparent 3-layer browser cutout so the live agent browser at z=0 is never hidden behind Rudex solid/glass/wallpaper themes */',
      'html[data-has-browser-hole="true"]:not(#rudex-studio-host):not(#agy-never-match):not(#agy-never-match-2):not(#agy-never-match-3),',
      'html body[data-has-browser-hole="true"]' + S4 + ',',
      'html body[data-has-browser-hole="true"] #root' + S4 + ',',
      'html body[data-has-browser-hole="true"] #app' + S4 + ',',
      'html body[data-has-browser-hole="true"] [data-has-browser-hole="true"]' + S4 + ',',
      'html body[data-has-browser-hole="true"] [data-browser-hole]:not([data-browser-hole="false"])' + S4 + ' {',
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  background-image: none !important;',
      '  backdrop-filter: none !important;',
      '  -webkit-backdrop-filter: none !important;',
      '}',
      'html[data-agy-rudex-canvas="1"] .agy-inset-shell' + S4 + ',',
      'html[data-agy-rudex-canvas="1"] .agy-shell' + S4 + ' {',
      '  --shell-canvas: var(--agy-chat-canvas-bg, var(--bg-canvas, var(--background)));',
      '}',
      '/* Strip Antigravity 2.39+ opaque bg-[var(--shell-canvas)] rectangle behind top-right window controls & right cluster (z-50) so aurora & header flow seamlessly behind — ❐ × */',
      'html body [data-testid="window-controls-reserve"]' + S4 + ',',
      'html body [data-testid="legacy-window-controls-reserve"]' + S4 + ',',
      'html body [data-testid="right-cluster-fade"]' + S4 + ',',
      'html body [data-testid="custom-window-controls"]' + S4 + ',',
      'html body [data-window-controls]' + S4 + ',',
      'html body div:has(> [data-testid="window-controls-reserve"])' + S4 + ',',
      'html body div:has(> [data-testid="toggle-aux-sidebar"])' + S4 + ',',
      'html body div:has(> [data-testid="toggle-maximize-pane"])' + S4 + ' {',
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  background-image: none !important;',
      '  box-shadow: none !important;',
      '}',
      'html[data-agy-menubar-open="1"] body [data-agy-menubar-row="1"]' + S3 + ' {',
      '  background-color: var(--agy-chat-canvas-bg, var(--bg-canvas, #191919)) !important;',
      '  background-image: linear-gradient(to right, var(--agy-top-sidebar-bg, var(--sidebar-background, #1f1f1f)) 0px, var(--agy-top-sidebar-bg, var(--sidebar-background, #1f1f1f)) var(--agy-sidebar-split-x, 0px), var(--agy-chat-canvas-bg, var(--bg-canvas, #191919)) var(--agy-sidebar-split-x, 0px), var(--agy-chat-canvas-bg, var(--bg-canvas, #191919)) 100%) !important;',
      '  border-bottom-color: transparent !important;',
      '}',
      '/* Collapse cluttered text menubar row ("Antigravity / Workspace / View / Window") to 0px so A-logo + nav buttons sit flush at top y=0 */',
      'html:not([data-agy-menubar-open="1"]) body [data-agy-menubar-row="1"]' + S3 + ' {',
      '  height: 0 !important;',
      '  min-height: 0 !important;',
      '  max-height: 0 !important;',
      '  padding-top: 0 !important;',
      '  padding-bottom: 0 !important;',
      '  margin: 0 !important;',
      '  border-width: 0 !important;',
      '  overflow: hidden !important;',
      '  opacity: 0 !important;',
      '  pointer-events: none !important;',
      '}',
      'html[data-agy-menubar-open="1"] body [data-agy-menubar-row="1"]' + S3 + ' {',
      '  opacity: 1 !important;',
      '  pointer-events: auto !important;',
      '}',
      'html:not([data-agy-menubar-open="1"]) body [data-agy-win-ctrl-shift="1"]' + S4 + ' {',
      '  translate: calc(-1 * var(--agy-win-ctrl-shift, 0px)) 0 !important;',
      '  transition-property: background-color, border-color, color, opacity !important;',
      '}',
      'html:not([data-agy-menubar-open="1"]) body [data-side-panel-strip][data-agy-strip-pad="1"]' + S4 + ' {',
      '  padding-right: var(--agy-strip-pad-right, 220px) !important;',
      '}',
      '/* On narrow right sidebars, stack tabs cleanly below the top-right window controls so every tab gets 100% of the sidebar width */',
      'html body [data-side-panel-strip][data-agy-strip-narrow="1"]' + S4 + ' {',
      '  height: calc(var(--agy-strip-narrow-top, 42px) + 36px) !important;',
      '  min-height: calc(var(--agy-strip-narrow-top, 42px) + 36px) !important;',
      '  padding-top: var(--agy-strip-narrow-top, 42px) !important;',
      '  padding-right: 6px !important;',
      '  padding-left: 6px !important;',
      '  box-sizing: border-box !important;',
      '  --strip-top-padding: var(--agy-strip-narrow-top, 42px);',
      '  --strip-row-height: calc(var(--agy-strip-narrow-top, 42px) + 36px);',
      '}',
      '/* Keep right-sidebar tab strip cleanly shrinkable, scrollable, and free of drag-spacer bloat */',
      'html body [data-side-panel-strip] [data-testid="side-panel-drag-spacer"]' + S4 + ' {',
      '  min-width: 0 !important;',
      '}',
      'html body [data-side-panel-strip]' + S4 + ' > div[class*="overflow-x-auto"],',
      'html body [data-side-panel-strip]' + S4 + ' [data-testid="side-panel-custom-view-tabs"] {',
      '  min-width: 0 !important;',
      '  max-width: 100% !important;',
      '  overflow-x: auto !important;',
      '  overflow-y: hidden !important;',
      '  -webkit-app-region: no-drag !important;',
      '}',
      'html body [data-side-panel-strip]' + S4 + ' .agy-aux-tab,',
      'html body [data-side-panel-strip]' + S4 + ' [data-tab-id],',
      'html body [data-side-panel-strip]' + S4 + ' button {',
      '  -webkit-app-region: no-drag !important;',
      '}',
      '/* Floating minimalist left/right scroll chevrons for overflowing right-sidebar tabs */',
      '.agy-strip-scroll-btn {',
      '  position: fixed !important;',
      '  z-index: 48 !important;',
      '  display: none;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  width: 20px !important;',
      '  height: 24px !important;',
      '  padding: 0 !important;',
      '  margin: 0 !important;',
      '  border-radius: 6px !important;',
      '  border: 1px solid rgba(255, 255, 255, 0.11) !important;',
      '  background: rgba(28, 28, 30, 0.92) !important;',
      '  color: rgba(236, 236, 240, 0.86) !important;',
      '  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.36) !important;',
      '  backdrop-filter: blur(8px) !important;',
      '  -webkit-backdrop-filter: blur(8px) !important;',
      '  cursor: pointer !important;',
      '  -webkit-app-region: no-drag !important;',
      '  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease !important;',
      '}',
      '.agy-strip-scroll-btn[data-visible="1"] {',
      '  display: inline-flex !important;',
      '}',
      '.agy-strip-scroll-btn:hover {',
      '  background: rgba(46, 46, 52, 0.96) !important;',
      '  border-color: rgba(255, 255, 255, 0.22) !important;',
      '  color: #ffffff !important;',
      '}',
      'html[data-agy-winter-light="1"] .agy-strip-scroll-btn {',
      '  background: rgba(246, 245, 240, 0.94) !important;',
      '  border-color: rgba(20, 22, 28, 0.14) !important;',
      '  color: rgba(24, 26, 32, 0.84) !important;',
      '  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12) !important;',
      '}',
      'html[data-agy-winter-light="1"] .agy-strip-scroll-btn:hover {',
      '  background: rgba(236, 234, 226, 0.98) !important;',
      '  border-color: rgba(20, 22, 28, 0.26) !important;',
      '  color: #111216 !important;',
      '}',
      '/* Vertically center HTML window controls (— ❐ ×) ONLY when custom-splash actually collapsed a legacy menubar row (Antigravity 2.39+ aligns them natively at height:46px, paddingTop:4px) */',
      'html[data-agy-menubar-collapsed="1"]:not([data-agy-menubar-open="1"]) body [data-testid="custom-window-controls"]' + S4 + ',',
      'html[data-agy-menubar-collapsed="1"]:not([data-agy-menubar-open="1"]) body [data-window-controls]' + S4 + ' {',
      '  height: var(--agy-win-ctrl-bar-h, 40px) !important;',
      '  padding-top: 0 !important;',
      '  padding-bottom: 0 !important;',
      '  align-items: center !important;',
      '}',
      '/* Maximized Close button uses self-start + inline margin-top/padding-top from the old menubar height; override ONLY when legacy menubar was collapsed */',
      'html[data-agy-menubar-collapsed="1"]:not([data-agy-menubar-open="1"]) body [data-testid="custom-window-controls"] [data-testid="window-control-close"]' + S4 + ',',
      'html[data-agy-menubar-collapsed="1"]:not([data-agy-menubar-open="1"]) body [data-window-controls] [data-testid="window-control-close"]' + S4 + ' {',
      '  align-self: stretch !important;',
      '  height: var(--agy-win-ctrl-bar-h, 40px) !important;',
      '  margin-top: 0 !important;',
      '  padding-top: 0 !important;',
      '  padding-bottom: 0 !important;',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  justify-content: flex-start !important;',
      '}',
      '/* Strip Rudex nav[aria-label] sidebar background mistakenly painted behind chat title breadcrumbs in ANY locale (EN "Breadcrumb", RU "Цепочка навигации", etc.) */',
      'html body nav:has(> ol)' + S4 + ',',
      'html body nav:has(> ol)' + S4 + ' :where(ol, li, a, button, span):not(:hover):not(input):not(:has(input)),',
      'html body nav[aria-label="Breadcrumb"]' + S4 + ',',
      'html body nav[aria-label="Цепочка навигации"]' + S4 + ',',
      'html body [data-testid="pane-title-bar"] nav' + S4 + ',',
      'html body [data-testid="pane-title-bar"] nav' + S4 + ' :where(ol, li, a, button, span):not(:hover):not(input):not(:has(input)),',
      'html body [data-pane-id] nav:not([data-testid="conversation-navigator"])' + S4 + ',',
      'html body [data-rudex-bg-header="1"] nav' + S4 + ' {',
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  background-image: none !important;',
      '  border: none !important;',
      '  border-color: transparent !important;',
      '  box-shadow: none !important;',
      '  backdrop-filter: none !important;',
      '  -webkit-backdrop-filter: none !important;',
      '}',
      '/* Keep "+ New Chat" button clean & transparent when inactive (no raised dark pill box/border until active or hovered) */',
      'html:not([data-agy-winter-newchat="1"]) body [data-testid="new-conversation-button"]:not(:hover):not([aria-current="page"]):not([data-active="true"])' + S4 + ' {',
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  background-image: none !important;',
      '  border-color: transparent !important;',
      '  box-shadow: none !important;',
      '  --tw-ring-shadow: 0 0 #0000 !important;',
      '  --tw-ring-color: transparent !important;',
      '}',
      '/* Hide leading model icon left of model name and seat radial 5h quota ring seamlessly to its left */',
      'html body [data-testid="model-selector-trigger"] > :is([data-testid="model-selector-icon"], [data-icon], img, svg, .google-symbols):first-child' + S4 + ',',
      'html body [data-testid="model-selector-trigger"] :is([data-testid="model-selector-icon"], [data-icon], img)' + S4 + ' {',
      '  display: none !important;',
      '}',
      'html body [data-testid="model-selector-trigger"]' + S4 + ' {',
      '  padding-left: 5px !important;',
      '}',
      'html body [data-rudex-theme-composer="1"] [data-rudex-comp-toolbar="1"]:has(.agy-quota-ring-btn) :is([data-testid="model-selector-trigger"], [data-rudex-comp-model="1"])' + S4 + ' {',
      '  margin-left: 0 !important;',
      '}',
      'html body .agy-quota-ring-btn' + S4 + ' {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  position: relative !important;',
      '  order: 19 !important;',
      '  margin-left: auto !important;',
      '  margin-right: 3px !important;',
      '  width: 24px !important;',
      '  height: 24px !important;',
      '  min-width: 24px !important;',
      '  min-height: 24px !important;',
      '  padding: 0 !important;',
      '  flex: 0 0 auto !important;',
      '  border: none !important;',
      '  border-radius: 9999px !important;',
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  box-shadow: none !important;',
      '  cursor: pointer !important;',
      '  outline: none !important;',
      '  transition: background-color 140ms ease, opacity 140ms ease !important;',
      '}',
      'html body :not([data-rudex-comp-toolbar="1"]) > .agy-quota-ring-btn' + S4 + ' {',
      '  margin-left: 0 !important;',
      '}',
      '/* Subagent composer: ensure left padding on placeholder when pill/theme collapses it to the left border */',
      'html body [data-agy-subagent-ph-pad="1"]' + S4 + ' {',
      '  padding-left: 14px !important;',
      '  box-sizing: border-box !important;',
      '}',
      '/* Compact model + effort readout in subagent composer footer */',
      'html body :has(> .agy-subagent-model-badge)' + S4 + ' {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  align-self: center !important;',
      '}',
      'html body .agy-subagent-model-badge' + S4 + ' {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  align-self: center !important;',
      '  gap: 5px !important;',
      '  height: 28px !important;',
      '  min-height: 28px !important;',
      '  min-width: 0 !important;',
      '  max-width: 240px !important;',
      '  margin: 0 0 0 2px !important;',
      '  padding: 0 6px 0 2px !important;',
      '  font-size: 13px !important;',
      '  line-height: 1 !important;',
      '  text-transform: lowercase !important;',
      '  vertical-align: middle !important;',
      '  color: inherit !important;',
      '  opacity: 0.74 !important;',
      '  user-select: none !important;',
      '  pointer-events: auto !important;',
      '  cursor: default !important;',
      '  white-space: nowrap !important;',
      '  overflow: hidden !important;',
      '}',
      'html body .agy-subagent-model-sep' + S4 + ' {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  flex: 0 0 auto !important;',
      '  line-height: 1 !important;',
      '  opacity: 0.5 !important;',
      '}',
      'html body .agy-subagent-model-name' + S4 + ' {',
      '  display: block !important;',
      '  min-width: 0 !important;',
      '  flex: 0 1 auto !important;',
      '  line-height: 1.2 !important;',
      '  text-transform: lowercase !important;',
      '  overflow: hidden !important;',
      '  text-overflow: ellipsis !important;',
      '  white-space: nowrap !important;',
      '}',
      'html body .agy-subagent-model-effort' + S4 + ' {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  flex: 0 0 auto !important;',
      '  height: 18px !important;',
      '  padding: 0 5px !important;',
      '  border-radius: 4px !important;',
      '  font-size: 11px !important;',
      '  line-height: 1 !important;',
      '  text-transform: lowercase !important;',
      '  background: rgba(255, 255, 255, 0.08) !important;',
      '  color: inherit !important;',
      '  opacity: 0.92 !important;',
      '}',
      'html body .agy-subagent-model-effort:empty' + S4 + ' {',
      '  display: none !important;',
      '}',
      'html[data-agy-winter-light="1"] body .agy-subagent-model-effort' + S4 + ' {',
      '  background: rgba(0, 0, 0, 0.065) !important;',
      '}',
      'html body .agy-quota-ring-btn:hover' + S4 + ' {',
      '  background-color: rgba(255, 255, 255, 0.08) !important;',
      '}',
      'html[data-agy-winter-light="1"] body .agy-quota-ring-btn:hover' + S4 + ' {',
      '  background-color: rgba(0, 0, 0, 0.06) !important;',
      '}',
      '.agy-quota-ring-svg {',
      '  width: 15px !important;',
      '  height: 15px !important;',
      '  display: block !important;',
      '  transform: rotate(-90deg) !important;',
      '  overflow: visible !important;',
      '}',
      '.agy-quota-ring-track {',
      '  fill: none !important;',
      '  stroke: rgba(255, 255, 255, 0.14) !important;',
      '  stroke-width: 1.9 !important;',
      '}',
      'html[data-agy-winter-light="1"] .agy-quota-ring-track {',
      '  stroke: rgba(24, 26, 32, 0.14) !important;',
      '}',
      '.agy-quota-ring-arc {',
      '  fill: none !important;',
      '  stroke-width: 1.9 !important;',
      '  stroke-linecap: round !important;',
      '  transition: stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1), stroke 220ms ease !important;',
      '}',
      '@keyframes agy-quota-ring-pulse {',
      '  0%, 100% { opacity: 1; }',
      '  50% { opacity: 0.52; }',
      '}',
      '.agy-quota-ring-btn[data-refreshing="1"] .agy-quota-ring-arc {',
      '  animation: agy-quota-ring-pulse 1.05s ease-in-out infinite !important;',
      '}',
      '#agy-quota-ring-popover {',
      '  position: fixed !important;',
      '  z-index: 9500 !important;',
      '  width: 256px !important;',
      '  padding: 11px 13px 12px !important;',
      '  border-radius: 12px !important;',
      '  background: rgba(29, 29, 31, 0.96) !important;',
      '  border: 1px solid rgba(255, 255, 255, 0.09) !important;',
      '  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.44), 0 1px 0 rgba(255, 255, 255, 0.04) inset !important;',
      '  backdrop-filter: blur(16px) !important;',
      '  -webkit-backdrop-filter: blur(16px) !important;',
      '  color: #ececef !important;',
      '  font-family: var(--font-sans, system-ui, -apple-system, sans-serif) !important;',
      '  font-size: 12px !important;',
      '  line-height: 1.35 !important;',
      '  font-variant-numeric: tabular-nums !important;',
      '  pointer-events: none !important;',
      '  opacity: 0 !important;',
      '  transform: translateY(4px) scale(0.985) !important;',
      '  transition: opacity 140ms cubic-bezier(0.22, 1, 0.36, 1), transform 140ms cubic-bezier(0.22, 1, 0.36, 1) !important;',
      '  box-sizing: border-box !important;',
      '  user-select: none !important;',
      '}',
      '#agy-quota-ring-popover[data-open="1"] {',
      '  opacity: 1 !important;',
      '  transform: translateY(0) scale(1) !important;',
      '  pointer-events: auto !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover {',
      '  background: rgba(255, 255, 255, 0.97) !important;',
      '  border-color: rgba(0, 0, 0, 0.09) !important;',
      '  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14) !important;',
      '  color: #18191d !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-sec {',
      '  display: flex !important;',
      '  flex-direction: column !important;',
      '  gap: 5px !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-sep {',
      '  height: 1px !important;',
      '  margin: 9px 0 !important;',
      '  background: rgba(255, 255, 255, 0.07) !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover .agy-qp-sep {',
      '  background: rgba(0, 0, 0, 0.07) !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-row {',
      '  display: flex !important;',
      '  align-items: baseline !important;',
      '  justify-content: space-between !important;',
      '  gap: 8px !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-lbl {',
      '  font-size: 11.5px !important;',
      '  font-weight: 500 !important;',
      '  color: rgba(236, 236, 239, 0.86) !important;',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  gap: 5px !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover .agy-qp-lbl {',
      '  color: rgba(24, 25, 29, 0.86) !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-tag {',
      '  font-size: 10px !important;',
      '  font-weight: 500 !important;',
      '  padding: 1px 5px !important;',
      '  border-radius: 5px !important;',
      '  background: rgba(255, 255, 255, 0.06) !important;',
      '  color: rgba(236, 236, 239, 0.56) !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover .agy-qp-tag {',
      '  background: rgba(0, 0, 0, 0.05) !important;',
      '  color: rgba(24, 25, 29, 0.56) !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-val {',
      '  font-size: 11.5px !important;',
      '  font-weight: 600 !important;',
      '  color: #f3f3f6 !important;',
      '  white-space: nowrap !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover .agy-qp-val {',
      '  color: #141519 !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-muted {',
      '  font-weight: 400 !important;',
      '  color: rgba(236, 236, 239, 0.48) !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover .agy-qp-muted {',
      '  color: rgba(24, 25, 29, 0.50) !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-track {',
      '  width: 100% !important;',
      '  height: 4px !important;',
      '  border-radius: 9999px !important;',
      '  background: rgba(255, 255, 255, 0.09) !important;',
      '  overflow: hidden !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover .agy-qp-track {',
      '  background: rgba(0, 0, 0, 0.08) !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-fill {',
      '  height: 100% !important;',
      '  border-radius: 9999px !important;',
      '  transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1), background-color 220ms ease !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-sub {',
      '  font-size: 10.5px !important;',
      '  color: rgba(236, 236, 239, 0.48) !important;',
      '  display: flex !important;',
      '  align-items: center !important;',
      '  justify-content: space-between !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-quota-ring-popover .agy-qp-sub {',
      '  color: rgba(24, 25, 29, 0.50) !important;',
      '}',
      '#agy-quota-ring-popover .agy-qp-gap {',
      '  height: 8px !important;',
      '}',
      '/* Strip dark native background boxes behind top-row icons (e.g. [|] side-panel button at y < 10px where Rudex stops scanning; 4-ID specificity beats Rudex (3,1,1)) */',
      'html body [data-agy-clean-top-btn="wrap"]' + S4 + ',',
      'html body [data-agy-clean-top-btn="wrap"]' + S4 + '::before,',
      'html body [data-agy-clean-top-btn="wrap"]' + S4 + '::after,',
      'html body [data-agy-clean-top-btn="btn"]:not(:hover)' + S4 + ',',
      'html body [data-agy-clean-top-btn="btn"]:not(:hover)' + S4 + ' :where(div, span),',
      'html body [data-agy-clean-top-btn="btn"]:not(:hover)' + S4 + '::before,',
      'html body [data-agy-clean-top-btn="btn"]:not(:hover)' + S4 + '::after {',
      '  background: transparent !important;',
      '  background-color: transparent !important;',
      '  background-image: none !important;',
      '  border-color: transparent !important;',
      '  box-shadow: none !important;',
      '  backdrop-filter: none !important;',
      '  -webkit-backdrop-filter: none !important;',
      '}',
      'html body [data-agy-nav-trim="1"]' + S4 + ' {',
      '  padding-left: 0 !important;',
      '  margin-left: 0 !important;',
      '  overflow: visible !important;',
      '  transition-property: background-color, border-color, color, opacity !important;',
      '}',
      'html body [data-agy-nav-overflow="1"]' + S4 + ' {',
      '  overflow: visible !important;',
      '}',
      'html body [data-agy-nav-shift="1"]' + S4 + ' {',
      '  translate: var(--agy-nav-shift-x, 0px) 0 !important;',
      '  transition-property: background-color, border-color, color, opacity !important;',
      '}',
      '#agy-compact-logo-menu-btn {',
      '  display: inline-flex !important;',
      '  align-items: center !important;',
      '  justify-content: center !important;',
      '  gap: 2px !important;',
      '  height: 28px !important;',
      '  padding: 0 3px !important;',
      '  margin-left: 0 !important;',
      '  margin-right: 4px !important;',
      '  border-radius: 6px !important;',
      '  border: none !important;',
      '  background: transparent !important;',
      '  color: rgba(242, 243, 247, 0.90) !important;',
      '  cursor: pointer !important;',
      '  flex: 0 0 auto !important;',
      '  -webkit-app-region: no-drag !important;',
      '  transition: background-color 140ms ease, color 140ms ease !important;',
      '}',
      '#agy-compact-logo-menu-btn:hover {',
      '  background: rgba(255, 255, 255, 0.08) !important;',
      '  color: #ffffff !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-compact-logo-menu-btn {',
      '  color: rgba(24, 26, 32, 0.88) !important;',
      '}',
      'html[data-agy-winter-light="1"] #agy-compact-logo-menu-btn:hover {',
      '  background: rgba(0, 0, 0, 0.06) !important;',
      '  color: #111216 !important;',
      '}',
      '/* Telegram-style compact muted double-check receipt ("✓✓ учтено") for Rudex live edits (zero DOM conflict) */',
      'html body [data-live-id] .rx-cb-meta .rx-cb-done' + S3 + ',',
      'html body .rx-cb-meta .rx-cb-done' + S3 + ' {',
      '  display: inline-flex !important;',
      '  flex-direction: row !important;',
      '  align-items: center !important;',
      '  gap: 3px !important;',
      '  white-space: nowrap !important;',
      '  font-size: 10.5px !important;',
      '  font-weight: 400 !important;',
      '  line-height: 1.2 !important;',
      '  letter-spacing: 0.01em !important;',
      '  color: rgba(164, 168, 176, 0.78) !important;',
      '}',
      'html[data-agy-winter-light="1"] body [data-live-id] .rx-cb-meta .rx-cb-done' + S3 + ',',
      'html[data-agy-winter-light="1"] body .rx-cb-meta .rx-cb-done' + S3 + ' {',
      '  color: rgba(96, 100, 110, 0.80) !important;',
      '}',
      'html body [data-live-id] .rx-cb-meta .rx-cb-done' + S3 + ' > svg,',
      'html body [data-live-id] .rx-cb-meta .rx-cb-done' + S3 + ' > span,',
      'html body .rx-cb-meta .rx-cb-done' + S3 + ' > svg,',
      'html body .rx-cb-meta .rx-cb-done' + S3 + ' > span {',
      '  display: none !important;',
      '}',
      'html body [data-live-id] .rx-cb-meta .rx-cb-done' + S3 + '::before,',
      'html body .rx-cb-meta .rx-cb-done' + S3 + '::before {',
      '  content: "" !important;',
      '  display: inline-block !important;',
      '  width: 14px !important;',
      '  height: 11px !important;',
      '  flex: 0 0 auto !important;',
      '  background-color: currentColor !important;',
      '  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 18 12\' fill=\'none\'%3E%3Cpath d=\'M1.5 6.4L4.8 9.7L11.5 2.3\' stroke=\'black\' stroke-width=\'1.55\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3Cpath d=\'M7.6 8.3L9.0 9.7L15.7 2.3\' stroke=\'black\' stroke-width=\'1.55\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3C/svg%3E") center / contain no-repeat !important;',
      '  mask: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 18 12\' fill=\'none\'%3E%3Cpath d=\'M1.5 6.4L4.8 9.7L11.5 2.3\' stroke=\'black\' stroke-width=\'1.55\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3Cpath d=\'M7.6 8.3L9.0 9.7L15.7 2.3\' stroke=\'black\' stroke-width=\'1.55\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3C/svg%3E") center / contain no-repeat !important;',
      '}',
      'html body [data-live-id] .rx-cb-meta .rx-cb-done' + S3 + '::after,',
      'html body .rx-cb-meta .rx-cb-done' + S3 + '::after {',
      '  content: "учтено" !important;',
      '  display: inline !important;',
      '}',
      '/* Dedicated warm soft-orange highlights for inline code, chat links & file chips (specificity (3,x,y) beats Rudex (2,0,0), independent of grey theme accent) */',
      'html body ' + CHAT_ROOT + S3 + ' {',
      '  --link: #ecaa78 !important;',
      '  --color-link: #ecaa78 !important;',
      '  --link-foreground: #ecaa78 !important;',
      '}',
      'html body ' + CHAT_PROSE + NO_COMP + S3 + ' {',
      '  --link: #ecaa78 !important;',
      '  --color-link: #ecaa78 !important;',
      '  --link-foreground: #ecaa78 !important;',
      '  --primary: #ecaa78 !important;',
      '  --color-primary: #ecaa78 !important;',
      '  --accent-primary: #ecaa78 !important;',
      '  --brand: #ecaa78 !important;',
      '}',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + S3 + ' {',
      '  --link: #bf5d20 !important;',
      '  --color-link: #bf5d20 !important;',
      '  --link-foreground: #bf5d20 !important;',
      '}',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + S3 + ' {',
      '  --link: #bf5d20 !important;',
      '  --color-link: #bf5d20 !important;',
      '  --link-foreground: #bf5d20 !important;',
      '  --primary: #bf5d20 !important;',
      '  --color-primary: #bf5d20 !important;',
      '  --accent-primary: #bf5d20 !important;',
      '  --brand: #bf5d20 !important;',
      '}',
      'html body ' + CHAT_ROOT + ' code:not(pre code)' + S3 + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' code:not(pre code)' + S3 + ',',
      'html body ' + CHAT_ROOT + ' kbd' + S3 + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' kbd' + S3 + ' {',
      '  color: #eba674 !important;',
      '  background-color: rgba(235, 154, 94, 0.12) !important;',
      '  border: 1px solid rgba(235, 154, 94, 0.24) !important;',
      '}',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' code:not(pre code)' + S3 + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' code:not(pre code)' + S3 + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' kbd' + S3 + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' kbd' + S3 + ' {',
      '  color: #b85a20 !important;',
      '  background-color: rgba(214, 114, 48, 0.10) !important;',
      '  border: 1px solid rgba(214, 114, 48, 0.24) !important;',
      '}',
      'html body ' + CHAT_ROOT + ' blockquote' + S3 + ' {',
      '  border-left-color: rgba(235, 154, 94, 0.52) !important;',
      '}',
      '/* Warm orange text selection across inputs, user messages, agent replies & UI (beats grey Rudex/Tailwind selection) */',
      'html body' + S4 + ' ::selection,',
      'html body *' + S4 + '::selection {',
      '  background-color: rgba(235, 154, 94, 0.34) !important;',
      '  color: #fff6ee !important;',
      '}',
      'html[data-agy-winter-light="1"] body' + S4 + ' ::selection,',
      'html[data-agy-winter-light="1"] body *' + S4 + '::selection {',
      '  background-color: rgba(214, 114, 48, 0.28) !important;',
      '  color: #2b1608 !important;',
      '}',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' blockquote' + S3 + ' {',
      '  border-left-color: rgba(191, 93, 32, 0.48) !important;',
      '}',
      'html body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ',',
      'html body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' span,',
      'html body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' span,',
      'html body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' svg' + NO_SEMANTIC_SVG + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' svg' + NO_SEMANTIC_SVG + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ' span,',
      'html body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ' svg' + NO_SEMANTIC_SVG + ',',
      'html body ' + CHAT_ROOT + ' :where(a, span, button, svg)' + BLUE_CLS + NO_PRE + S3 + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' :where(a, span, button, svg)' + BLUE_CLS + NO_PRE + S3 + ' {',
      '  color: #ecaa78 !important;',
      '  text-decoration-color: rgba(236, 170, 120, 0.44) !important;',
      '}',
      'html body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover,',
      'html body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover span,',
      'html body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover,',
      'html body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover span,',
      'html body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ':hover,',
      'html body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ':hover span,',
      'html body ' + CHAT_ROOT + ' :where(a, span, button)' + BLUE_CLS + NO_PRE + S3 + ':hover {',
      '  color: #f6c29a !important;',
      '  text-decoration-color: rgba(246, 194, 154, 0.72) !important;',
      '}',
      'html body ' + CHAT_ROOT + ' :where(a, span, button, div)' + TINT_BG_CLS + NO_PRE + S3 + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' :where(a, span, button, div)' + TINT_BG_CLS + NO_PRE + S3 + ' {',
      '  background-color: rgba(235, 154, 94, 0.13) !important;',
      '}',
      'html body ' + CHAT_ROOT + ' :where(a, span, button, div)' + TINT_BORDER_CLS + NO_PRE + S3 + ',',
      'html body ' + CHAT_PROSE + NO_COMP + ' :where(a, span, button, div)' + TINT_BORDER_CLS + NO_PRE + S3 + ' {',
      '  border-color: rgba(235, 154, 94, 0.28) !important;',
      '}',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' span,',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' span,',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' svg' + NO_SEMANTIC_SVG + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ' svg' + NO_SEMANTIC_SVG + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ' span,',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ' svg' + NO_SEMANTIC_SVG + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' :where(a, span, button, svg)' + BLUE_CLS + NO_PRE + S3 + ',',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' :where(a, span, button, svg)' + BLUE_CLS + NO_PRE + S3 + ' {',
      '  color: #bf5d20 !important;',
      '  text-decoration-color: rgba(191, 93, 32, 0.42) !important;',
      '}',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover,',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover span,',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover,',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' a' + NO_PRE + ':not([class~="bg-primary"]):not([class~="bg-secondary"]):not([class~="bg-muted"])' + S3 + ':hover span,',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ':hover,',
      'html[data-agy-winter-light="1"] body ' + CHAT_PROSE + NO_COMP + ' :is(span[role="button"], button)' + NO_PRE + INLINE_BTN_EXCLUDE + S3 + ':hover span,',
      'html[data-agy-winter-light="1"] body ' + CHAT_ROOT + ' :where(a, span, button)' + BLUE_CLS + NO_PRE + S3 + ':hover {',
      '  color: #9e4414 !important;',
      '  text-decoration-color: rgba(158, 68, 20, 0.72) !important;',
      '}',
    ].join('\n');
    (document.head || document.body).appendChild(style);
  }

  function ensureElements() {
    if (!document.body) return;
    ensureUiStyle();

    if (!glyphAtlasDark) {
      glyphAtlasDark = createGlyphAtlas(false);
      glyphAtlasLight = createGlyphAtlas(true);
      snowAtlasDark = createSnowAtlas(false);
      snowAtlasLight = createSnowAtlas(true);
      bulbAtlasDark = createBulbAtlas(false);
      bulbAtlasLight = createBulbAtlas(true);
    }

    if (!hostEl || !document.body.contains(hostEl)) {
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
        'z-index:4',
        'overflow:hidden',
        'opacity:0',
        'transition:opacity 360ms cubic-bezier(0.22, 1, 0.36, 1)',
        'mix-blend-mode:screen',
      ].join(';');

      canvas = document.createElement('canvas');
      canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;';
      hostEl.appendChild(canvas);
      document.body.appendChild(hostEl);

      ctx = canvas.getContext('2d', { alpha: true });
      bloomCanvas = document.createElement('canvas');
      bloomCtx = bloomCanvas.getContext('2d', { alpha: true });
      initialized = false;
    }

    if (!garlandHostEl || !document.body.contains(garlandHostEl)) {
      garlandHostEl = document.createElement('div');
      garlandHostEl.id = GARLAND_ID;
      garlandHostEl.setAttribute('data-rudex-ignore', '1');
      garlandHostEl.setAttribute('aria-hidden', 'true');
      garlandHostEl.style.cssText = [
        'position:fixed',
        'left:0',
        'top:0',
        'width:100%',
        `height:${GARLAND_HEIGHT}px`,
        'pointer-events:none',
        'z-index:32',
        'overflow:hidden',
        'opacity:0',
        'transition:opacity 360ms cubic-bezier(0.22, 1, 0.36, 1)',
      ].join(';');

      garlandCanvas = document.createElement('canvas');
      garlandCanvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;';
      garlandHostEl.appendChild(garlandCanvas);
      document.body.appendChild(garlandHostEl);

      garlandCtx = garlandCanvas.getContext('2d', { alpha: true });
    }

    if (!IS_MAC && (!headerSeamEl || !document.body.contains(headerSeamEl))) {
      headerSeamEl = document.createElement('div');
      headerSeamEl.id = HEADER_SEAM_ID;
      headerSeamEl.setAttribute('data-rudex-ignore', '1');
      headerSeamEl.setAttribute('aria-hidden', 'true');
      headerSeamEl.style.cssText = [
        'position:fixed',
        'top:0',
        'right:0',
        'left:auto',
        'width:0',
        'height:0',
        'pointer-events:none',
        'z-index:31',
        'display:none',
      ].join(';');
      document.body.appendChild(headerSeamEl);
    }
  }

  function parseOpaqueBg(el) {
    if (!el || el.nodeType !== 1) return '';
    try {
      const bg = window.getComputedStyle(el).backgroundColor || '';
      const m = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/.exec(bg);
      if (!m) return '';
      if (m[4] !== undefined && parseFloat(m[4]) < 0.72) return '';
      return bg;
    } catch (_) {
      return '';
    }
  }

  function isOwnOverlayNode(el) {
    if (!el || el.nodeType !== 1) return false;
    const id = el.id || '';
    if (id === HOST_ID || id === GARLAND_ID || id === HEADER_SEAM_ID || id === 'rudex-studio-host' || id === 'agy-strip-scroll-left' || id === 'agy-strip-scroll-right') return true;
    try {
      if (el.closest && el.closest('#' + HOST_ID + ', #' + GARLAND_ID + ', #' + HEADER_SEAM_ID + ', #rudex-studio-host, .agy-strip-scroll-btn')) return true;
    } catch (_) {}
    return false;
  }

  let lastSentTitleBarChromeSig = '';

  function syncNativeTitleBarChrome(heightPx) {
    if (IS_MAC || window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    try {
      const h = clamp(Math.round(heightPx || 0), 24, 52);
      const sig = (isLightMode ? '1' : '0') + '|' + h;
      if (sig === lastSentTitleBarChromeSig) return;
      lastSentTitleBarChromeSig = sig;
      const ipc = getIpcRenderer();
      if (ipc && typeof ipc.invoke === 'function') {
        void ipc.invoke('agy-custom-splash:sync-titlebar-chrome', { isLight: isLightMode, height: h }).catch(() => {});
      }
    } catch (_) {}
  }

  function sampleRowBgAtY(vw, sampleY, avoidRightX) {
    let bg = '';
    if (typeof document.elementsFromPoint === 'function') {
      const xs = [
        Math.round(vw * 0.56),
        Math.round(vw * 0.68),
        Math.max(40, Math.round((avoidRightX || vw * 0.8) - 96)),
      ];
      for (let p = 0; p < xs.length && !bg; p++) {
        const stack = document.elementsFromPoint(xs[p], sampleY);
        for (let i = 0; i < stack.length; i++) {
          const el = stack[i];
          if (!el || isOwnOverlayNode(el) || isInsideProtectedUi(el)) continue;
          if (el.closest && el.closest('button, [role="button"], a')) continue;
          const c = parseOpaqueBg(el);
          if (c) {
            bg = c;
            break;
          }
        }
      }
    }
    return bg;
  }

  let compactMenuListenerWired = false;
  let currentNavShiftPx = 0;
  let currentRightShiftPx = 0;
  const MENUBAR_LABEL_RE = /^(?:antigravity|file|файл|edit|правка|workspace|рабочая область|view|вид|window|окно|help|справка)$/i;

  function syncCompactLogoMenu(vw, allBtns, hasHtmlCloseBtn, htmlWinCtrlMinLeft, htmlWinCtrlSet) {
    if (IS_MAC || window.__AGY_NEWCHAT_BG_PREVIEW__) return false;
    try {
      const winCtrlList = htmlWinCtrlSet ? Array.from(htmlWinCtrlSet) : [];
      const hasStaticWinCtrlInside = (el) => {
        if (!el || winCtrlList.length === 0) return false;
        for (let wi = 0; wi < winCtrlList.length; wi++) {
          const w = winCtrlList[wi];
          if (!el.contains(w)) continue;
          let isOutOfFlow = false;
          for (let k = w; k && k !== el; k = k.parentElement) {
            try {
              const p = window.getComputedStyle(k).position || '';
              if (p === 'absolute' || p === 'fixed') {
                isOutOfFlow = true;
                break;
              }
            } catch (_) {}
          }
          if (!isOutOfFlow) return true;
        }
        return false;
      };

      // 1) Find or reuse the top text menubar row ("Antigravity", "Рабочая область", "Вид", "Окно", etc.)
      let menubarRow = document.querySelector('[data-agy-menubar-row="1"]');
      if (!menubarRow || !document.body.contains(menubarRow)) {
        menubarRow = null;
        const menuItems = [];
        const candidates = document.querySelectorAll('button, [role="menuitem"], [role="button"], [role="menubar"] > *, header span, header div');
        for (let i = 0; i < candidates.length; i++) {
          const el = candidates[i];
          if (!el || el.id === 'agy-compact-logo-menu-btn' || isOwnOverlayNode(el) || isInsideProtectedUi(el)) continue;
          if (htmlWinCtrlSet && htmlWinCtrlSet.has(el)) continue;
          if (el.children && el.children.length > 2) continue;
          const r = el.getBoundingClientRect();
          if (!r || r.width < 12 || r.width > 180 || r.height < 10 || r.height > 40) continue;
          if (r.top < -2 || r.top > 14 || r.bottom > 44 || r.left > 560) continue;
          const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
          if (txt && MENUBAR_LABEL_RE.test(txt)) {
            menuItems.push(el);
          }
        }
        if (menuItems.length >= 2) {
          // Walk up from first menu item to find the top menubar row (stopping before any ancestor holding non-absolute window controls — ❐ ×!)
          let cur = menuItems[0].parentElement;
          let best = cur;
          for (let d = 0; cur && d < 6 && cur !== document.body; d++, cur = cur.parentElement) {
            if (hasStaticWinCtrlInside(cur)) break;
            const cr = cur.getBoundingClientRect();
            if (cr && cr.top <= 4 && cr.height >= 16 && cr.height <= 44 && cr.width >= vw * 0.45) {
              best = cur;
            }
          }
          if (best) {
            best.setAttribute('data-agy-menubar-row', '1');
            menubarRow = best;
          }
        }
      }

      const existingBtn = document.getElementById('agy-compact-logo-menu-btn');
      if (!menubarRow) {
        if (existingBtn && existingBtn.parentElement) existingBtn.parentElement.removeChild(existingBtn);
        if (document.documentElement && document.documentElement.hasAttribute('data-agy-menubar-collapsed')) {
          document.documentElement.removeAttribute('data-agy-menubar-collapsed');
        }
        return false;
      }

      // 2) Compute exact invariant horizontal shift so ALL right chat buttons ([⋮][▤][◫]) move together by the EXACT SAME pixel offset left of — ❐ ×!
      // Pure CSS `translate` preserves native relative spacing (never crooked!) and unshifted-coordinate tracking prevents any oscillation!
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const minWinCtrlPad = Math.round(140 / dpr) + 12;
      let safeRightLimit = vw - minWinCtrlPad;
      if (hasHtmlCloseBtn && htmlWinCtrlMinLeft < vw - 30) {
        const winCtrlCount = htmlWinCtrlSet ? htmlWinCtrlSet.size : 0;
        const effectiveHtmlLeft = winCtrlCount >= 3 ? htmlWinCtrlMinLeft : Math.min(htmlWinCtrlMinLeft, vw - minWinCtrlPad + 10);
        safeRightLimit = clamp(Math.floor(effectiveHtmlLeft) - 10, vw - 220, vw - 96);
      } else {
        try {
          const wco = navigator && navigator.windowControlsOverlay;
          if (wco && wco.visible && typeof wco.getTitlebarAreaRect === 'function') {
            const ar = wco.getTitlebarAreaRect();
            if (ar && ar.width > 120) {
              const overlayRightW = Math.round(vw - (ar.x + ar.width));
              if (overlayRightW >= 80 && overlayRightW <= 200) {
                safeRightLimit = vw - overlayRightW - 10;
              }
            }
          }
        } catch (_) {}
      }

      const isMenubarExpanded = Boolean(document.documentElement && document.documentElement.getAttribute('data-agy-menubar-open') === '1');
      if (document.documentElement) {
        if (!isMenubarExpanded) {
          if (document.documentElement.getAttribute('data-agy-menubar-collapsed') !== '1') {
            document.documentElement.setAttribute('data-agy-menubar-collapsed', '1');
          }
        } else if (document.documentElement.hasAttribute('data-agy-menubar-collapsed')) {
          document.documentElement.removeAttribute('data-agy-menubar-collapsed');
        }
      }
      const btnList = allBtns || document.querySelectorAll('button, [role="button"]');
      let row1RightRefBtn = null;
      const containsAnyWinCtrl = (el) => {
        if (!el || winCtrlList.length === 0) return false;
        for (let wi = 0; wi < winCtrlList.length; wi++) {
          if (el === winCtrlList[wi] || el.contains(winCtrlList[wi])) return true;
        }
        return false;
      };

      if (!isMenubarExpanded) {
        // Measure exact Row-1 window-controls vertical band so Row-2 sub-headers (Review Changes, Browser bar, Diff actions) are NEVER shifted!
        let winCtrlBottom = 40;
        if (winCtrlList.length > 0) {
          let maxWb = 0;
          for (let wi = 0; wi < winCtrlList.length; wi++) {
            const wr = winCtrlList[wi].getBoundingClientRect();
            if (wr && wr.bottom > maxWb && wr.bottom <= 52) maxWb = wr.bottom;
          }
          if (maxWb >= 24) winCtrlBottom = clamp(Math.ceil(maxWb), 28, 46);
        } else {
          try {
            const wco = navigator && navigator.windowControlsOverlay;
            if (wco && wco.visible && typeof wco.getTitlebarAreaRect === 'function') {
              const ar = wco.getTitlebarAreaRect();
              if (ar && ar.height >= 24 && ar.height <= 52) {
                winCtrlBottom = clamp(Math.ceil(ar.y + ar.height), 28, 46);
              }
            }
          } catch (_) {}
        }
        const row1MaxTop = Math.min(22, Math.max(12, winCtrlBottom - 8));
        const row1MaxBottom = winCtrlBottom + 10;

        const isInsideTabStrip = (el) => Boolean(
          el && el.closest && el.closest('[data-side-panel-strip], .agy-aux-tab, [role="tab"], [role="tablist"], [data-testid="side-panel-new-tab-button"]')
        );
        const rightCaptureLeft = Math.max(vw - 220, safeRightLimit - 96);
        const topRightBtns = [];
        let maxUnshiftedRight = 0;
        let minUnshiftedLeft = Infinity;
        for (let i = 0; i < btnList.length; i++) {
          const b = btnList[i];
          if (!b || b.id === 'agy-compact-logo-menu-btn' || isOwnOverlayNode(b) || isInsideProtectedUi(b) || !isElementVisible(b)) continue;
          if (b.getAttribute('data-agy-win-ctrl-btn') === '1' || (htmlWinCtrlSet && htmlWinCtrlSet.has(b))) continue;
          if (menubarRow.contains(b) || isInsideTabStrip(b)) continue;
          const leftSide = b.closest && b.closest('aside, [data-testid="sidebar"], [data-rudex-bg-sidebar="1"]');
          if (leftSide) {
            const lsr = leftSide.getBoundingClientRect();
            if (!lsr || lsr.left < vw * 0.45) continue;
          }
          const br = b.getBoundingClientRect();
          if (!br || br.width < 14 || br.width > 64 || br.height < 14 || br.height > 44) continue;
          if (br.top < -2 || br.top > row1MaxTop || br.bottom > row1MaxBottom) continue;
          const alreadyShifted = Boolean(b.closest && b.closest('[data-agy-win-ctrl-shift="1"]'));
          const unshiftedRight = br.right + (alreadyShifted ? currentRightShiftPx : 0);
          const unshiftedLeft = br.left + (alreadyShifted ? currentRightShiftPx : 0);
          if (unshiftedRight >= rightCaptureLeft && unshiftedRight <= vw + 8) {
            topRightBtns.push(b);
            if (unshiftedRight > maxUnshiftedRight) maxUnshiftedRight = unshiftedRight;
            if (unshiftedLeft < minUnshiftedLeft) minUnshiftedLeft = unshiftedLeft;
          }
        }

        if (topRightBtns.length > 0) row1RightRefBtn = topRightBtns[topRightBtns.length - 1];
        // 2a) Uniform pure-translate shift for all top-right chat action buttons (never alters layout width, never crooked, never oscillates!)
        const shiftTargets = [];
        const neededShiftPx = (topRightBtns.length > 0 && maxUnshiftedRight > safeRightLimit)
          ? clamp(Math.ceil(maxUnshiftedRight - safeRightLimit), 0, 220)
          : 0;
        if (Math.abs(neededShiftPx - currentRightShiftPx) >= 2 || (neededShiftPx === 0 && currentRightShiftPx !== 0)) {
          currentRightShiftPx = neededShiftPx;
          if (document.documentElement) {
            document.documentElement.style.setProperty('--agy-win-ctrl-shift', neededShiftPx + 'px');
          }
        }

        if (topRightBtns.length > 0 && currentRightShiftPx > 0) {
          const rawTargets = [];
          for (let i = 0; i < topRightBtns.length; i++) {
            const btnEl = topRightBtns[i];
            let cur = btnEl;
            let highestNarrow = btnEl;
            for (let d = 0; cur && d < 6 && cur !== document.body && cur !== menubarRow; d++, cur = cur.parentElement) {
              if (containsAnyWinCtrl(cur) || isInsideTabStrip(cur)) break;
              const pr = cur.getBoundingClientRect();
              if (!pr || pr.top > 28 || pr.height < 14 || pr.height > 64 || pr.width > 160) break;
              highestNarrow = cur;
            }
            if (rawTargets.indexOf(highestNarrow) === -1) rawTargets.push(highestNarrow);
          }
          // Deduplicate nested targets so no button is ever double-translated!
          for (let i = 0; i < rawTargets.length; i++) {
            const t = rawTargets[i];
            if (!rawTargets.some((other) => other !== t && other.contains(t))) {
              shiftTargets.push(t);
            }
          }
          for (let i = 0; i < shiftTargets.length; i++) {
            const t = shiftTargets[i];
            if (t.getAttribute('data-agy-win-ctrl-shift') !== '1') {
              t.setAttribute('data-agy-win-ctrl-shift', '1');
            }
            // If parent is a narrow right rail (<= 240px), ensure overflow: visible so translated button is never clipped
            const par = t.parentElement;
            if (par && par !== document.body && par !== menubarRow && !isInsideTabStrip(par)) {
              const pr = par.getBoundingClientRect();
              if (pr && pr.width <= 240 && par.getAttribute('data-agy-nav-overflow') !== '1') {
                par.setAttribute('data-agy-nav-overflow', '1');
              }
            }
          }
        }
        const allShifted = document.querySelectorAll('[data-agy-win-ctrl-shift]');
        for (let i = 0; i < allShifted.length; i++) {
          if (shiftTargets.indexOf(allShifted[i]) === -1) {
            allShifted[i].removeAttribute('data-agy-win-ctrl-shift');
          }
        }

        // Reserve padding-right on [data-side-panel-strip] so tabs & '+' stop cleanly before the top-right cluster;
        // when the right sidebar is narrow (both legacy shift & Antigravity 2.39+ native window-controls-reserve),
        // stack tabs neatly below the top-right window controls so every tab gets 100% of the sidebar width.
        try {
          const strips = document.querySelectorAll('[data-side-panel-strip]');
          const shiftedClusterLeft = (minUnshiftedLeft < Infinity && currentRightShiftPx > 0)
            ? (minUnshiftedLeft - currentRightShiftPx)
            : safeRightLimit;
          const desiredStripPad = clamp(Math.ceil(vw - shiftedClusterLeft) + 6, 120, 280);
          if (document.documentElement && currentRightShiftPx > 0) {
            document.documentElement.style.setProperty('--agy-strip-pad-right', desiredStripPad + 'px');
          }
          let rightCornerOccupiedPx = currentRightShiftPx > 0 ? desiredStripPad : 0;
          try {
            const rcReserve = document.querySelector('[data-testid="window-controls-reserve"]');
            const rcAuxBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
            const rcWrap = (rcReserve && rcReserve.parentElement)
              || (rcAuxBtn && rcAuxBtn.parentElement && rcAuxBtn.parentElement.parentElement)
              || null;
            if (rcWrap && isElementVisible(rcWrap)) {
              const rcr = rcWrap.getBoundingClientRect();
              if (rcr && rcr.width >= 40 && rcr.right >= vw - 24 && rcr.top <= row1MaxTop) {
                rightCornerOccupiedPx = Math.max(rightCornerOccupiedPx, Math.ceil(vw - rcr.left) + 6);
              }
            }
          } catch (_) {}
          if (hasHtmlCloseBtn && htmlWinCtrlMinLeft < vw - 30) {
            rightCornerOccupiedPx = Math.max(rightCornerOccupiedPx, Math.ceil(vw - htmlWinCtrlMinLeft) + 6);
          }
          for (let i = 0; i < strips.length; i++) {
            const sp = strips[i];
            const sr = sp.getBoundingClientRect();
            const isAtTopRight = Boolean(sr && sr.width > 120 && sr.right >= vw - 24 && sr.top <= row1MaxTop);
            if (isAtTopRight && rightCornerOccupiedPx >= 90) {
              const avail = sr.width - rightCornerOccupiedPx;
              const wasNarrow = sp.getAttribute('data-agy-strip-narrow') === '1';
              const wantNarrow = wasNarrow ? (avail < 180) : (avail < 155);
              if (wantNarrow) {
                if (sp.getAttribute('data-agy-strip-narrow') !== '1') sp.setAttribute('data-agy-strip-narrow', '1');
                if (sp.hasAttribute('data-agy-strip-pad')) sp.removeAttribute('data-agy-strip-pad');
              } else {
                if (sp.hasAttribute('data-agy-strip-narrow')) sp.removeAttribute('data-agy-strip-narrow');
                if (currentRightShiftPx > 0) {
                  if (sp.getAttribute('data-agy-strip-pad') !== '1') sp.setAttribute('data-agy-strip-pad', '1');
                } else if (sp.hasAttribute('data-agy-strip-pad')) {
                  sp.removeAttribute('data-agy-strip-pad');
                }
              }
            } else {
              if (sp.hasAttribute('data-agy-strip-pad')) sp.removeAttribute('data-agy-strip-pad');
              if (sp.hasAttribute('data-agy-strip-narrow')) sp.removeAttribute('data-agy-strip-narrow');
            }
          }
        } catch (_) {}

        // 2b) Strip hardcoded dark background boxes behind top-row icons (unconditional on non-colored icon buttons & narrow wrappers so ::before/::after/delayed Rudex CSS can NEVER paint a black box!)
        const isColoredCta = (el) => {
          try {
            const role = el.getAttribute('role') || '';
            if (role === 'switch' || role === 'checkbox') return true;
            const cls = typeof el.className === 'string' ? el.className : '';
            if (/\b(?:bg-primary|bg-blue-|bg-sky-|bg-emerald-|bg-green-|bg-red-|bg-amber-)\b/.test(cls)) return true;
            const cs = window.getComputedStyle(el);
            const bg = (cs && cs.backgroundColor) || '';
            const m = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/.exec(bg);
            if (m) {
              const a = m[4] === undefined ? 1 : parseFloat(m[4]);
              const r = parseInt(m[1], 10), g = parseInt(m[2], 10), bl = parseInt(m[3], 10);
              if (a >= 0.25 && Math.max(r, g, bl) - Math.min(r, g, bl) > 36) return true;
            }
          } catch (_) {}
          return false;
        };
        const isDarkOpaqueBg = (el) => {
          try {
            const cs = window.getComputedStyle(el);
            if (!cs) return false;
            if (cs.backgroundImage && cs.backgroundImage.indexOf('gradient(') !== -1) return true;
            const bg = cs.backgroundColor || '';
            const m = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/.exec(bg);
            if (!m) return false;
            const a = m[4] === undefined ? 1 : parseFloat(m[4]);
            if (a < 0.18) return false;
            const r = parseInt(m[1], 10), g = parseInt(m[2], 10), bl = parseInt(m[3], 10);
            const yiq = (r * 299 + g * 587 + bl * 114) / 1000;
            const chroma = Math.max(r, g, bl) - Math.min(r, g, bl);
            if (chroma > 36) return false;
            return isLightMode ? yiq < 135 : yiq < 68;
          } catch (_) {
            return false;
          }
        };
        const markCleanTopEl = (el, forceClean) => {
          if (!el || el === document.body || el === document.documentElement || el === menubarRow) return;
          if (isOwnOverlayNode(el) || isInsideProtectedUi(el) || isColoredCta(el)) return;
          if (el.getAttribute('data-agy-win-ctrl-btn') === '1' || containsAnyWinCtrl(el)) return;
          if (htmlWinCtrlSet && winCtrlList.some((w) => w.contains(el))) return;
          const tag = String(el.tagName || '').toUpperCase();
          if (tag === 'SVG' || tag === 'PATH' || tag === 'HEADER' || tag === 'MAIN' || tag === 'ASIDE') return;
          const isBtnEl = tag === 'BUTTON' || el.getAttribute('role') === 'button';
          const wantVal = isBtnEl ? 'btn' : 'wrap';
          if (el.getAttribute('data-agy-clean-top-btn') === wantVal) return;
          if (forceClean || isDarkOpaqueBg(el)) {
            el.setAttribute('data-agy-clean-top-btn', wantVal);
          }
        };
        for (let i = 0; i < topRightBtns.length; i++) {
          const b = topRightBtns[i];
          let cur = b;
          for (let d = 0; cur && d < 5 && cur !== document.body && cur !== menubarRow; d++, cur = cur.parentElement) {
            const cr = cur.getBoundingClientRect();
            if (!cr || cr.height > 64 || cr.width > 240 || cr.top > 24) break;
            markCleanTopEl(cur, d === 0 || cr.width <= 120);
          }
          const innerNodes = b.querySelectorAll('div, span');
          for (let k = 0; k < innerNodes.length && k < 8; k++) {
            markCleanTopEl(innerNodes[k], true);
          }
          if (typeof document.elementsFromPoint === 'function') {
            const br = b.getBoundingClientRect();
            const cx = clamp(Math.round(br.left + br.width * 0.5), 1, vw - 1);
            const cy = clamp(Math.round(br.top + br.height * 0.5), 1, 60);
            const hits = document.elementsFromPoint(cx, cy);
            for (let h = 0; h < hits.length && h < 12; h++) {
              const he = hits[h];
              if (!he || he === menubarRow || isOwnOverlayNode(he) || isInsideProtectedUi(he)) continue;
              const hr = he.getBoundingClientRect();
              if (hr && hr.top <= 24 && hr.height <= 64 && hr.width <= 240) {
                markCleanTopEl(he, hr.width <= 120);
              }
            }
          }
        }
        for (let i = 0; i < shiftTargets.length; i++) {
          markCleanTopEl(shiftTargets[i], true);
          const cNodes = shiftTargets[i].querySelectorAll('div, span, button, [role="button"]');
          for (let k = 0; k < cNodes.length && k < 12; k++) {
            markCleanTopEl(cNodes[k], true);
          }
        }
      } else {
        try {
          const strips = document.querySelectorAll('[data-side-panel-strip]');
          for (let i = 0; i < strips.length; i++) {
            strips[i].removeAttribute('data-agy-strip-pad');
            strips[i].removeAttribute('data-agy-strip-narrow');
          }
        } catch (_) {}
      }

      // 3) Find the left navigation button row ([|] ← → 🔍) now sitting flush at y=0..56 and insert compact A-logo button on the left!
      let leftmostNavBtn = null;
      let leftmostNavX = Infinity;
      for (let i = 0; i < btnList.length; i++) {
        const b = btnList[i];
        if (!b || b.id === 'agy-compact-logo-menu-btn' || isOwnOverlayNode(b) || isInsideProtectedUi(b) || !isElementVisible(b)) continue;
        if (menubarRow.contains(b)) continue;
        const br = b.getBoundingClientRect();
        if (br.top >= -2 && br.top <= 24 && br.bottom <= 52 && br.left >= -4 && br.left <= 240 && br.width >= 16 && br.width <= 48 && br.height >= 16 && br.height <= 44) {
          if (br.left < leftmostNavX) {
            leftmostNavX = br.left;
            leftmostNavBtn = b;
          }
        }
      }
      if (!leftmostNavBtn || !leftmostNavBtn.parentElement) return true;
      // Align HTML window controls (— ❐ ×) vertically to the exact centerline of Row-1 buttons
      try {
        const refBtn = row1RightRefBtn || leftmostNavBtn;
        if (refBtn && document.documentElement) {
          const rr = refBtn.getBoundingClientRect();
          if (rr && rr.height >= 14 && rr.height <= 44 && rr.top >= 0 && rr.bottom <= 56) {
            const targetBarH = clamp(Math.round((rr.top + rr.height * 0.5) * 2), 32, 56);
            document.documentElement.style.setProperty('--agy-win-ctrl-bar-h', targetBarH + 'px');
          }
        }
      } catch (_) {}
      let navRow = leftmostNavBtn.parentElement;
      for (let step = 0; step < 2 && navRow.querySelectorAll('button, [role="button"]').length < 2 && navRow.parentElement; step++) {
        const pr = navRow.parentElement.getBoundingClientRect();
        if (pr && pr.height >= 20 && pr.height <= 64) navRow = navRow.parentElement;
        else break;
      }

      // Trim excess left padding on navRow and up to 2 shallow wrappers (never toggling between outer/inner, zero jitter!)
      let navWalk = navRow;
      for (let d = 0; navWalk && d < 4 && navWalk !== document.body && navWalk !== menubarRow; d++, navWalk = navWalk.parentElement) {
        const tag = String(navWalk.tagName || '').toUpperCase();
        if (tag === 'ASIDE' || navWalk.getAttribute('data-testid') === 'sidebar' || navWalk.getAttribute('data-rudex-bg-sidebar') === '1') break;
        const nr = navWalk.getBoundingClientRect();
        if (!nr || nr.top > 18 || nr.height < 16 || nr.height > 64) break;
        if (d < 3 && nr.width <= 420) {
          if (navWalk.getAttribute('data-agy-nav-trim') !== '1') navWalk.setAttribute('data-agy-nav-trim', '1');
        } else if (nr.left > 10) {
          if (navWalk.getAttribute('data-agy-nav-overflow') !== '1') navWalk.setAttribute('data-agy-nav-overflow', '1');
        }
      }

      // Never duplicate if Antigravity already renders its native compact logo button here
      if (navRow.querySelector('[data-testid="app-icon-new-conversation-button"]')) {
        if (existingBtn && existingBtn.parentElement) existingBtn.parentElement.removeChild(existingBtn);
        return true;
      }

      if (!existingBtn || existingBtn.parentElement !== navRow) {
        const btn = existingBtn || document.createElement('button');
        btn.id = 'agy-compact-logo-menu-btn';
        btn.type = 'button';
        btn.setAttribute('data-rudex-ignore', '1');
        btn.setAttribute('aria-label', 'Antigravity Menu');
        btn.setAttribute('title', 'Antigravity');
        if (!existingBtn) {
          btn.innerHTML =
            '<svg width="17" height="17" viewBox="0 0 180 180" fill="none" aria-hidden="true">' +
            '<path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor"/>' +
            '</svg>' +
            '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true" style="opacity:0.72">' +
            '<path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg>';
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (!document.documentElement) return;
            const isOpen = document.documentElement.getAttribute('data-agy-menubar-open') === '1';
            if (isOpen) document.documentElement.removeAttribute('data-agy-menubar-open');
            else document.documentElement.setAttribute('data-agy-menubar-open', '1');
          });
        }
        navRow.insertBefore(btn, navRow.firstChild);
      }

      // Algebraically invariant left alignment: land #agy-compact-logo-menu-btn flush at x=8px (A-glyph at x=11px, matching "+ Новый чат" & reference) with ZERO jitter!
      const logoBtnNow = document.getElementById('agy-compact-logo-menu-btn');
      if (logoBtnNow) {
        const hasShift = navRow.getAttribute('data-agy-nav-shift') === '1';
        const appliedShift = hasShift ? currentNavShiftPx : 0;
        const lr = logoBtnNow.getBoundingClientRect();
        if (lr && lr.width > 0) {
          const naturalLeft = Math.round(lr.left - appliedShift);
          const desiredShift = clamp(8 - naturalLeft, -96, 16);
          if (!hasShift || Math.abs(desiredShift - appliedShift) >= 2) {
            currentNavShiftPx = desiredShift;
            if (document.documentElement) {
              document.documentElement.style.setProperty('--agy-nav-shift-x', desiredShift + 'px');
            }
            navRow.setAttribute('data-agy-nav-shift', '1');
          }
        }
      }

      if (!compactMenuListenerWired) {
        compactMenuListenerWired = true;
        window.addEventListener('pointerdown', (ev) => {
          if (!document.documentElement || document.documentElement.getAttribute('data-agy-menubar-open') !== '1') return;
          const t = ev && ev.target;
          if (t && t.closest && (t.closest('#agy-compact-logo-menu-btn') || t.closest('[data-agy-menubar-row="1"]') || t.closest('[role="menu"]'))) {
            return;
          }
          document.documentElement.removeAttribute('data-agy-menubar-open');
        }, { capture: true, passive: true });
        window.addEventListener('keydown', (ev) => {
          if (ev && ev.key === 'Escape' && document.documentElement) {
            document.documentElement.removeAttribute('data-agy-menubar-open');
          }
        }, { capture: true, passive: true });
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function syncHeaderSeamBridge() {
    if (IS_MAC || !headerSeamEl || window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    try {
      const vw = window.innerWidth || 1280;

      // 1) Detect HTML custom window controls (— ❐ × when enable-custom-window-controls is enabled; Unicode-safe RU+EN matching + structural fallback, NEVER mistaking [|]!)
      const btns = document.querySelectorAll('button, [role="button"]');
      const htmlWinCtrlSet = new Set();
      let hasHtmlCloseBtn = false;
      let htmlWinCtrlMinLeft = vw;
      const WIN_CTRL_EXCLUDE_RE = /(?:panel|sidebar|pane|drawer|tab|split|chat|conversation|terminal|editor|diff|preview|notification|menu|more|action|artifact|timeline|tool|card|modal|dialog|width|download|reference|question|message|log|settings|search|share|history|панел|боков|вкладк|чат|терминал|редактор|файл|список|артефакт|ширин|загрузк|ссылк|вопрос|сообщен|лог|параметр|меню|действ|настройк|поиск|истори)/i;
      const WIN_CTRL_EN_RE = /\b(?:minimi[sz]e|maximi[sz]e|unmaximi[sz]e|restore|close|window-control|caption-button|titlebar-close)\b/i;
      const WIN_CTRL_RU_RE = /(?:^|[^а-яё])(?:свернуть|развернуть|восстановить|закрыть)(?:$|[^а-яё])/i;
      const getBtnMetaLabel = (el) => (
        (el.getAttribute('aria-label') || '') + ' ' +
        (el.getAttribute('title') || '') + ' ' +
        (el.getAttribute('data-testid') || '') + ' ' +
        (el.id || '') + ' ' +
        (typeof el.className === 'string' ? el.className : '')
      ).toLowerCase();
      const isWinCtrlButtonLabel = (el) => {
        const lbl = getBtnMetaLabel(el);
        if (WIN_CTRL_EXCLUDE_RE.test(lbl)) return false;
        return WIN_CTRL_EN_RE.test(lbl) || WIN_CTRL_RU_RE.test(lbl);
      };
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        if (!b || isInsideProtectedUi(b) || !isElementVisible(b)) continue;
        if (b.getAttribute('data-agy-win-ctrl-btn') === '1') {
          htmlWinCtrlSet.add(b);
          continue;
        }
        const br = b.getBoundingClientRect();
        if (br.top >= -2 && br.top <= 48 && br.bottom <= 84 && br.right >= vw - 210 && br.left >= vw - 220 && br.width >= 20 && br.width <= 76) {
          if (isWinCtrlButtonLabel(b)) {
            htmlWinCtrlSet.add(b);
          }
        }
      }
      if (htmlWinCtrlSet.size > 0) {
        // Expand within immediate small <= 220px container AND direct siblings (captures — / ❐ even inside wide bars or if only × had a label!)
        const seedCtrls = Array.from(htmlWinCtrlSet);
        for (let si = 0; si < seedCtrls.length; si++) {
          const seed = seedCtrls[si];
          const sr = seed.getBoundingClientRect();
          const par = seed.parentElement;
          if (par && par !== document.body) {
            const sibs = par.children;
            for (let k = 0; k < sibs.length && k < 24; k++) {
              const sib = sibs[k];
              if (!sib || sib === seed || htmlWinCtrlSet.has(sib) || !isElementVisible(sib)) continue;
              const tag = String(sib.tagName || '').toUpperCase();
              if (tag !== 'BUTTON' && sib.getAttribute('role') !== 'button') continue;
              const sbr = sib.getBoundingClientRect();
              if (sbr && Math.abs(sbr.top - sr.top) <= 8 && sbr.width >= 20 && sbr.width <= 76 && sbr.left >= vw - 220 && !WIN_CTRL_EXCLUDE_RE.test(getBtnMetaLabel(sib))) {
                htmlWinCtrlSet.add(sib);
              }
            }
          }
          let p = par;
          for (let d = 0; p && d < 4 && p !== document.body; d++, p = p.parentElement) {
            const pr = p.getBoundingClientRect();
            if (!pr || pr.top > 48 || pr.height > 54 || pr.width > 220 || pr.right < vw - 14) break;
            const innerBtns = p.querySelectorAll('button, [role="button"]');
            if (innerBtns.length >= 2 && innerBtns.length <= 3) {
              let hasActionBtn = false;
              for (let k = 0; k < innerBtns.length; k++) {
                if (WIN_CTRL_EXCLUDE_RE.test(getBtnMetaLabel(innerBtns[k]))) {
                  hasActionBtn = true;
                  break;
                }
              }
              if (!hasActionBtn) {
                for (let k = 0; k < innerBtns.length; k++) htmlWinCtrlSet.add(innerBtns[k]);
              }
            }
          }
        }
      } else {
        // Structural fallback for non-EN/RU locales or unlabeled HTML — ❐ ×: 3 adjacent 32..64px buttons flush at extreme top-right edge (right >= vw - 4)
        for (let i = 0; i < btns.length; i++) {
          const b = btns[i];
          if (!b || isInsideProtectedUi(b) || !isElementVisible(b)) continue;
          const br = b.getBoundingClientRect();
          if (br.top >= -2 && br.top <= 10 && br.bottom <= 48 && br.right >= vw - 4 && br.width >= 26 && br.width <= 64 && !WIN_CTRL_EXCLUDE_RE.test(getBtnMetaLabel(b))) {
            const par = b.parentElement;
            if (!par || par === document.body) continue;
            const cluster = [b];
            for (let k = 0; k < par.children.length && k < 24; k++) {
              const sib = par.children[k];
              if (!sib || sib === b || !isElementVisible(sib)) continue;
              const tag = String(sib.tagName || '').toUpperCase();
              if (tag !== 'BUTTON' && sib.getAttribute('role') !== 'button') continue;
              const sbr = sib.getBoundingClientRect();
              if (sbr && Math.abs(sbr.top - br.top) <= 6 && sbr.width >= 26 && sbr.width <= 64 && sbr.left >= vw - 205 && !WIN_CTRL_EXCLUDE_RE.test(getBtnMetaLabel(sib))) {
                cluster.push(sib);
              }
            }
            if (cluster.length === 3) {
              for (let c = 0; c < cluster.length; c++) htmlWinCtrlSet.add(cluster[c]);
              break;
            }
          }
        }
      }
      if (htmlWinCtrlSet.size > 0) {
        hasHtmlCloseBtn = true;
        htmlWinCtrlSet.forEach((b) => {
          if (b.getAttribute('data-agy-win-ctrl-btn') !== '1') b.setAttribute('data-agy-win-ctrl-btn', '1');
          const br = b.getBoundingClientRect();
          if (br && br.width > 0 && br.left < htmlWinCtrlMinLeft) htmlWinCtrlMinLeft = br.left;
        });
      }

      // 2) Detect Row 1 (y <= 20) vs Two-Row layout (Row 1 = thin top window/tab bar ~27-32px, Row 2 = chat actions [⋮][=][|] at y >= 24)
      const maxActionRight = hasHtmlCloseBtn ? (htmlWinCtrlMinLeft - 2) : (vw - 60);
      let row1RightBtnRect = null;
      let row1RightBtnEl = null;
      let row2MinTop = Infinity;

      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        if (!b || isInsideProtectedUi(b) || !isElementVisible(b)) continue;
        const br = b.getBoundingClientRect();
        if (br.width < 12 || br.width > 120 || br.height < 12 || br.height > 48) continue;
        // Row 1 action button (e.g. [|] or [⋮] in single-row mode)
        if (br.top >= -2 && br.top <= 20 && br.bottom <= 54 && br.right <= maxActionRight && br.right >= vw - 320) {
          if (!row1RightBtnRect || br.right > row1RightBtnRect.right) {
            row1RightBtnRect = br;
            row1RightBtnEl = b;
          }
        }
        // Row 2 right-aligned chat action buttons (e.g. [⋮][=][|] sitting BELOW the top window bar in 2-row mode)
        if (br.top >= 24 && br.top <= 62 && br.right >= vw - 220 && br.right <= vw - 2) {
          if (br.top < row2MinTop) row2MinTop = br.top;
        }
      }

      // Also check if a thin top window bar exists above Row 2 via elementsFromPoint at top-center,
      // and tag the top bar elements so New Chat makes them transparent over the aurora while active chats match chat canvasBg!
      let topStripBottom = 0;
      const detectedTopBars = new Set();
      if (typeof document.elementsFromPoint === 'function') {
        const topStack = document.elementsFromPoint(Math.round(vw * 0.5), 8);
        for (let i = 0; i < topStack.length; i++) {
          const el = topStack[i];
          if (!el || isOwnOverlayNode(el) || isInsideProtectedUi(el)) continue;
          if (el.closest && el.closest('button, [role="button"], a, [role="menu"], [role="menubar"] > button')) continue;
          const r = el.getBoundingClientRect();
          if (r.top <= 2 && r.bottom >= 22 && r.bottom <= 48 && r.width >= vw * 0.45) {
            if (!topStripBottom) topStripBottom = Math.round(r.bottom);
            detectedTopBars.add(el);
          }
        }
      }
      try {
        const prevTagged = document.querySelectorAll('[data-agy-top-bar="1"]');
        for (let i = 0; i < prevTagged.length; i++) {
          if (!detectedTopBars.has(prevTagged[i])) prevTagged[i].removeAttribute('data-agy-top-bar');
        }
        detectedTopBars.forEach((el) => {
          if (el.getAttribute('data-agy-top-bar') !== '1') el.setAttribute('data-agy-top-bar', '1');
        });
      } catch (_) {}

      // Resolve true chat canvas color for exact matching in active chats (both Rudex & standalone)
      let chatCanvasBg = '';
      try {
        const rootCs = window.getComputedStyle(document.documentElement);
        const bgCanvasVar = (rootCs.getPropertyValue('--bg-canvas') || '').trim();
        if (bgCanvasVar && bgCanvasVar !== 'transparent' && bgCanvasVar !== 'none') {
          chatCanvasBg = bgCanvasVar;
        }
      } catch (_) {}
      if (!chatCanvasBg) {
        const mainRef = document.querySelector('[data-testid="conversation-view"], main') || document.body;
        chatCanvasBg = parseOpaqueBg(mainRef) || (isLightMode ? '#f5f4f0' : '#191919');
      }
      if (document.documentElement && chatCanvasBg) {
        document.documentElement.style.setProperty('--agy-chat-canvas-bg', chatCanvasBg);
        syncWcvCurtainColor(chatCanvasBg);
      }

      const hasCollapsedMenubar = syncCompactLogoMenu(vw, btns, hasHtmlCloseBtn, htmlWinCtrlMinLeft, htmlWinCtrlSet);

      const isTransparentNewChatBar = Boolean(targetNewChat && atmosphereMode === 'full');
      const isTwoRowHeader = !hasCollapsedMenubar && !row1RightBtnRect && (row2MinTop < Infinity || (topStripBottom >= 22 && topStripBottom <= 36));
      const splitX = stageRect && stageRect.left > 40 ? stageRect.left : 0;

      if (isTwoRowHeader) {
        // Two-row layout: keep native titleBarOverlay strictly inside Row 1 (never overhanging Row 2 buttons!)
        let row1H = topStripBottom || (row2MinTop < Infinity ? Math.floor(row2MinTop) - 2 : 30);
        if (row2MinTop < Infinity) {
          row1H = Math.min(row1H, Math.floor(row2MinTop) - 2);
        }
        row1H = clamp(row1H, 24, 36);
        syncNativeTitleBarChrome(row1H);

        // Tag Row 2 chat header (strictly to the right of sidebar) so its color matches chatCanvasBg 1-to-1!
        const detectedChatHdrs = new Set();
        if (!isTransparentNewChatBar && typeof document.elementsFromPoint === 'function') {
          const sampleX = Math.round(Math.min(vw - 60, Math.max(splitX + 120, vw * 0.55)));
          const sampleY = row1H + 16;
          const r2Stack = document.elementsFromPoint(sampleX, sampleY);
          for (let i = 0; i < r2Stack.length; i++) {
            const el = r2Stack[i];
            if (!el || isOwnOverlayNode(el) || isInsideProtectedUi(el)) continue;
            if (el.closest && el.closest('button, [role="button"], a')) continue;
            const r = el.getBoundingClientRect();
            if (r.top >= row1H - 4 && r.bottom <= row1H + 64 && r.height >= 24 && r.height <= 64 && r.left >= Math.max(0, splitX - 8) && r.width >= 200) {
              detectedChatHdrs.add(el);
            }
          }
        }
        try {
          const prevChatHdrs = document.querySelectorAll('[data-agy-chat-hdr="1"]');
          for (let i = 0; i < prevChatHdrs.length; i++) {
            if (!detectedChatHdrs.has(prevChatHdrs[i])) prevChatHdrs[i].removeAttribute('data-agy-chat-hdr');
          }
          detectedChatHdrs.forEach((el) => {
            if (el.getAttribute('data-agy-chat-hdr') !== '1') el.setAttribute('data-agy-chat-hdr', '1');
          });
        } catch (_) {}

        if (isTransparentNewChatBar) {
          headerSeamEl.style.display = 'none';
          return;
        }

        // Right corner behind transparent — ❐ × sits over the chat width, so match chatCanvasBg 1-to-1!
        const row1Bg = chatCanvasBg
          || sampleRowBgAtY(vw, clamp(Math.round(row1H * 0.5), 6, 30), vw - 140)
          || (isLightMode ? '#f5f4f0' : '#191919');
        const bridgeRight = hasHtmlCloseBtn ? Math.floor(htmlWinCtrlMinLeft) : vw;
        const bridgeLeft = Math.max(splitX, bridgeRight - 150);
        const bridgeW = bridgeRight - bridgeLeft;

        if (bridgeW >= 2) {
          headerSeamEl.style.display = 'block';
          headerSeamEl.style.left = bridgeLeft + 'px';
          headerSeamEl.style.width = bridgeW + 'px';
          headerSeamEl.style.height = row1H + 'px';
          headerSeamEl.style.backgroundColor = row1Bg;
        } else {
          headerSeamEl.style.display = 'none';
        }
        return;
      }

      // Single-row layout: measure exact top-bar height from header ancestor of rightmost button or main pane below
      let barH = topStripBottom || 0;
      const belowCandidates = document.querySelectorAll('[data-testid="conversation-view"], [data-testid="autoscroll-viewport"], [data-testid="aux-pane-split"], main');
      for (let i = 0; i < belowCandidates.length; i++) {
        const el = belowCandidates[i];
        if (!el || isInsideProtectedUi(el) || !isElementVisible(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.top >= 26 && r.top <= 64 && r.width >= 300) {
          barH = Math.floor(r.top);
          break;
        }
      }
      if (!barH) barH = 40;

      if (row1RightBtnEl) {
        let curHdr = row1RightBtnEl.parentElement;
        for (let depth = 0; curHdr && depth < 8 && curHdr !== document.body; depth++, curHdr = curHdr.parentElement) {
          const hr = curHdr.getBoundingClientRect();
          if (hr.top <= 4 && hr.height >= 30 && hr.height <= 64 && hr.width >= 240) {
            let bBottom = 0;
            try { bBottom = parseFloat(window.getComputedStyle(curHdr).borderBottomWidth) || 0; } catch (_) {}
            barH = Math.max(barH, Math.round(hr.bottom - (bBottom >= 1 ? 1 : 0)));
            break;
          }
        }
      }
      barH = clamp(barH, 28, 52);
      syncNativeTitleBarChrome(barH);

      if (isTransparentNewChatBar || hasCollapsedMenubar || !row1RightBtnRect) {
        headerSeamEl.style.display = 'none';
        return;
      }

      let barBg = chatCanvasBg || sampleRowBgAtY(vw, clamp(Math.round(barH * 0.5), 6, 44), row1RightBtnRect.left);
      if (!barBg) {
        barBg = isLightMode ? '#f5f4f0' : '#191919';
      }

      // Cover seamlessly from right edge of [|] all the way to vw (behind transparent — ❐ × icons!)
      const bridgeLeft = Math.ceil(row1RightBtnRect.right);
      const bridgeRight = hasHtmlCloseBtn ? Math.floor(htmlWinCtrlMinLeft) : vw;
      const bridgeW = bridgeRight - bridgeLeft;

      if (bridgeW >= 2 && bridgeW <= 240 && bridgeLeft >= vw - 240) {
        headerSeamEl.style.display = 'block';
        headerSeamEl.style.left = bridgeLeft + 'px';
        headerSeamEl.style.width = bridgeW + 'px';
        headerSeamEl.style.height = barH + 'px';
        headerSeamEl.style.backgroundColor = barBg;
      } else {
        headerSeamEl.style.display = 'none';
      }
    } catch (_) {}
  }

  function syncCanvasSizes(fullRect, nextStageRect) {
    if (!hostEl || !canvas || !garlandCanvas) return;
    const w = Math.max(320, Math.round(fullRect.width));
    const h = Math.max(240, Math.round(fullRect.height));

    hostEl.style.mixBlendMode = isLightMode ? 'normal' : 'screen';

    const prevStageW = stageRect.width || nextStageRect.width;
    const prevStageH = stageRect.height || nextStageRect.height;
    stageRect = nextStageRect;

    if (!initialized || w !== winW || h !== winH) {
      const prevW = winW || w;
      const prevH = winH || h;
      winW = w;
      winH = h;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.round(winW * dpr);
      canvas.height = Math.round(winH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      garlandCanvas.width = Math.round(winW * dpr);
      garlandCanvas.height = Math.round(GARLAND_HEIGHT * dpr);
      garlandCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bloomCanvas.width = Math.max(120, Math.round(winW * 0.20));
      bloomCanvas.height = Math.max(90, Math.round(winH * 0.20));

      rebuildGarlandLayout(winW);

      if (!initialized || ambientFlakes.length === 0) {
        initAmbientFlakes(winW, winH);
        initNewChatStageParticles(stageRect);
      } else {
        const sx = winW / prevW;
        const sy = winH / prevH;
        for (let i = 0; i < ambientFlakes.length; i++) {
          ambientFlakes[i].x *= sx;
          ambientFlakes[i].y *= sy;
        }
        const ssx = stageRect.width / prevStageW;
        const ssy = stageRect.height / prevStageH;
        for (let i = 0; i < newChatFlakes.length; i++) {
          newChatFlakes[i].x *= ssx;
          newChatFlakes[i].y *= ssy;
        }
        for (let i = 0; i < codeParticles.length; i++) {
          codeParticles[i].x *= ssx;
          codeParticles[i].y *= ssy;
          codeParticles[i].hx *= ssx;
          codeParticles[i].hy *= ssy;
        }
      }
      initialized = true;
    } else if (Math.abs(stageRect.width - prevStageW) > 6 || Math.abs(stageRect.height - prevStageH) > 6) {
      const ssx = stageRect.width / prevStageW;
      const ssy = stageRect.height / prevStageH;
      for (let i = 0; i < newChatFlakes.length; i++) {
        newChatFlakes[i].x *= ssx;
        newChatFlakes[i].y *= ssy;
      }
      for (let i = 0; i < codeParticles.length; i++) {
        codeParticles[i].x *= ssx;
        codeParticles[i].y *= ssy;
        codeParticles[i].hx *= ssx;
        codeParticles[i].hy *= ssy;
      }
    }
  }

  // --- Tactile Click Frost-Crystal & Champagne Starlight Burst (New Chat) ---
  function triggerWinterClickBurst(clientX, clientY) {
    const lx = clientX - stageRect.left;
    const ly = clientY - stageRect.top;
    const radius = 210;
    const radius2 = radius * radius;

    for (let i = 0; i < codeParticles.length; i++) {
      const p = codeParticles[i];
      const dx = p.x - lx;
      const dy = p.y - ly;
      const d2 = dx * dx + dy * dy;
      if (d2 >= radius2) continue;
      const dist = Math.sqrt(d2) + 0.001;
      const ease = (1 - dist / radius) * (1 - dist / radius);
      const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.45;
      const kick = (140 + Math.random() * 185) * ease * (0.75 + p.depth * 0.4);
      p.vx += Math.cos(angle) * kick;
      p.vy += Math.sin(angle) * kick - 18 * ease;
      p.energy = Math.min(1.0, p.energy + 0.45 + ease * 0.85);
      if (ease > 0.16) {
        p.glyphIdx = (p.glyphIdx + 1 + Math.floor(Math.random() * 5)) % MICRO_GLYPHS.length;
      }
    }

    for (let i = 0; i < newChatFlakes.length; i++) {
      const f = newChatFlakes[i];
      const dx = f.x - lx;
      const dy = f.y - ly;
      const d2 = dx * dx + dy * dy;
      if (d2 >= radius2) continue;
      const dist = Math.sqrt(d2) + 0.001;
      const ease = (1 - dist / radius) * (1 - dist / radius);
      const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.5;
      const kick = (120 + Math.random() * 170) * ease;
      f.vx += Math.cos(angle) * kick;
      f.vy += Math.sin(angle) * kick - 24 * ease;
      f.rotSpeed += (Math.random() - 0.5) * 3.5 * ease;
      f.energy = Math.min(1.0, f.energy + 0.65 * ease);
    }

    // Pop 22 crisp geometric frost crystals & warm champagne diamond glints
    for (let k = 0; k < 22; k++) {
      if (burstSparks.length > 90) burstSparks.shift();
      const ang = (k / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.42;
      const spd = 55 + Math.random() * 175;
      const isGold = k % 3 === 0;
      burstSparks.push({
        x: clientX + (Math.random() - 0.5) * 6,
        y: clientY + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 26,
        life: 0,
        maxLife: 0.62 + Math.random() * 0.65,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 4.2,
        shape: isGold ? 4 : (k % 2 === 0 ? 3 : 2),
        tintRow: isGold ? 1 : 0,
        size: isGold ? (7.5 + Math.random() * 4.5) : (7.0 + Math.random() * 5.0),
      });
    }
  }

  function emitDragFrostDust(clientX, clientY, pvx, pvy) {
    if (burstSparks.length > 90) return;
    const isGold = Math.random() < 0.35;
    burstSparks.push({
      x: clientX + (Math.random() - 0.5) * 14,
      y: clientY + (Math.random() - 0.5) * 14,
      vx: pvx * 2.2 + (Math.random() - 0.5) * 36,
      vy: pvy * 2.2 + 12 + Math.random() * 24,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.45,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 2.8,
      shape: isGold ? 4 : (Math.random() < 0.5 ? 2 : 0),
      tintRow: isGold ? 1 : 0,
      size: 5.5 + Math.random() * 4.5,
    });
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

  function isInsideStage(clientX, clientY) {
    return (
      clientX >= stageRect.left &&
      clientX <= stageRect.left + stageRect.width &&
      clientY >= stageRect.top &&
      clientY <= stageRect.top + stageRect.height
    );
  }

  window.addEventListener('pointermove', (e) => {
    if (atmosphereMode === 'off') return;
    const nx = e.clientX;
    const ny = e.clientY;
    if (pointer.active) {
      pointer.vx = lerp(pointer.vx, nx - pointer.x, 0.38);
      pointer.vy = lerp(pointer.vy, ny - pointer.y, 0.38);
    }
    pointer.x = nx;
    pointer.y = ny;
    pointer.active = true;

    // Gentle snow-glitter ribbon while click-dragging on New Chat empty background
    if (pointer.down && newChatBlend > 0.35 && atmosphereMode === 'full' && isInsideStage(nx, ny)) {
      const spd = Math.hypot(pointer.vx, pointer.vy);
      pointer.dragEmitAccum += spd;
      if (pointer.dragEmitAccum > 18) {
        pointer.dragEmitAccum = 0;
        emitDragFrostDust(nx, ny, pointer.vx, pointer.vy);
      }
    }
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (atmosphereMode !== 'full' || e.button !== 0) return;
    if (isInteractiveUiTarget(e.target)) return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
    pointer.down = true;
    pointer.dragEmitAccum = 0;

    if (newChatBlend > 0.25 && isInsideStage(e.clientX, e.clientY)) {
      triggerWinterClickBurst(e.clientX, e.clientY);
    }
  }, { passive: true });

  window.addEventListener('pointerup', () => {
    pointer.down = false;
  }, { passive: true });

  window.addEventListener('blur', () => {
    pointer.active = false;
    pointer.down = false;
  });

  // Zero-clutter toggle hotkey: Ctrl+Alt+Shift+N (cycles Full Winter -> Garland Only -> Off)
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && e.shiftKey && !e.metaKey && (e.code === 'KeyN' || (e.key && e.key.toLowerCase() === 'n'))) {
      e.preventDefault();
      atmosphereMode = atmosphereMode === 'full' ? 'garland' : (atmosphereMode === 'garland' ? 'off' : 'full');
      saveAtmosphereMode(atmosphereMode);
      refreshState();
    }
  });

  // --- Physics Simulation ---
  let lastFrameAt = 0;
  let simTime = 0;

  function stepFrame(dt) {
    simTime += dt;

    // Smooth crossfade between Always-On Ambient (0) and Enhanced New Chat (1)
    const targetBlend = (targetNewChat && atmosphereMode === 'full') ? 1 : 0;
    newChatBlend += (targetBlend - newChatBlend) * clamp(dt * 4.4, 0, 1);
    if (Math.abs(targetBlend - newChatBlend) < 0.004) newChatBlend = targetBlend;

    const windGlobal = Math.sin(simTime * 0.24) * 10 + Math.cos(simTime * 0.61) * 4;
    const damp = Math.pow(0.92, dt * 60);

    // 1) Update Garland catenary sway & hover glow
    const nearTop = pointer.active && pointer.y < 76;
    for (let s = 0; s < garlandSpans.length; s++) {
      const sp = garlandSpans[s];
      let targetForce = Math.sin(simTime * 0.72 + sp.phase) * 0.55;
      if (nearTop && pointer.x >= sp.x0 - 30 && pointer.x <= sp.x1 + 30) {
        const proximity = 1 - clamp(pointer.y / 76, 0, 1);
        targetForce += clamp(pointer.vx * 0.14, -4.5, 4.5) * proximity + 2.2 * proximity;
      }
      sp.swayVel += (targetForce - sp.swayOffset) * 14 * dt;
      sp.swayVel *= Math.pow(0.88, dt * 60);
      sp.swayOffset = clamp(sp.swayOffset + sp.swayVel * dt, -4.2, 5.2);
    }

    for (let i = 0; i < garlandBulbs.length; i++) {
      const b = garlandBulbs[i];
      let boostTarget = 0;
      if (nearTop) {
        const dx = pointer.x - b.bx;
        const dy = pointer.y - b.by;
        const d = Math.hypot(dx, dy);
        if (d < 88) boostTarget = (1 - d / 88);
      }
      b.hoverBoost += (boostTarget - b.hoverBoost) * clamp(dt * 8, 0, 1);
    }

    // 2) Update Always-On Ambient Snow (full viewport)
    if (atmosphereMode === 'full') {
      const ambCursorR = 76;
      const ambCursorR2 = ambCursorR * ambCursorR;
      for (let i = 0; i < ambientFlakes.length; i++) {
        const f = ambientFlakes[i];
        const breezeX = f.driftBase + windGlobal * (0.4 + f.depth * 0.45) + Math.sin(simTime * f.swayFreq + f.phase) * f.swayAmp * 0.6;
        f.vx *= damp;
        f.vy *= damp;

        if (pointer.active) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < ambCursorR2 && d2 > 0.01) {
            const dist = Math.sqrt(d2);
            const k = 1 - dist / ambCursorR;
            f.vx += ((dx / dist) * 58 + pointer.vx * 1.4) * k * k * dt;
            f.vy += ((dy / dist) * 44 + pointer.vy * 1.4) * k * k * dt;
          }
        }

        f.x += (breezeX + f.vx) * dt;
        f.y += (f.fallSpeed + f.vy) * dt;
        f.rot += f.rotSpeed * dt;

        if (f.y > winH + 16) {
          f.y = -14;
          f.x = hash1(i * 4.7 + simTime * 1.3) * winW;
          f.vx *= 0.2;
          f.vy *= 0.2;
        }
        if (f.x < -18) f.x = winW + 16;
        else if (f.x > winW + 18) f.x = -16;
      }
    }

    // 3) Update Enhanced Interactive New Chat Layer (only while visible / crossfading)
    if (atmosphereMode === 'full' && newChatBlend > 0.01) {
      const sw = stageRect.width;
      const sh = stageRect.height;
      const energyDecay = Math.pow(0.94, dt * 60);
      const ptrInStage = pointer.active && isInsideStage(pointer.x, pointer.y);
      const plx = pointer.x - stageRect.left;
      const ply = pointer.y - stageRect.top;
      const curR = pointer.down ? 148 : 108;
      const curR2 = curR * curR;

      // Rich New Chat snowfall + breeze swirl
      for (let i = 0; i < newChatFlakes.length; i++) {
        const f = newChatFlakes[i];
        const breezeX = f.driftBase + windGlobal * (0.55 + f.depth * 0.55) + Math.sin(simTime * f.swayFreq + f.phase) * f.swayAmp * 0.65;
        f.vx *= damp;
        f.vy *= damp;
        f.energy *= energyDecay;

        if (ptrInStage) {
          const dx = f.x - plx;
          const dy = f.y - ply;
          const d2 = dx * dx + dy * dy;
          if (d2 < curR2 && d2 > 0.01) {
            const dist = Math.sqrt(d2);
            const k = 1 - dist / curR;
            const push = (pointer.down ? 320 : 145) * k * k * dt;
            // Subtle tangential swirl + radial breeze
            f.vx += ((dx / dist) * push + (-dy / dist) * push * 0.28 + pointer.vx * k * 2.6 * dt);
            f.vy += ((dy / dist) * push + (dx / dist) * push * 0.28 + pointer.vy * k * 2.6 * dt);
            f.energy = Math.min(1, f.energy + k * (pointer.down ? 0.22 : 0.11));
          }
        }

        f.x += (breezeX + f.vx) * dt;
        f.y += (f.fallSpeed + f.vy) * dt;
        f.rot += f.rotSpeed * dt;

        if (f.y > sh + 18) {
          f.y = -16;
          f.x = hash1(i * 6.13 + simTime * 1.7) * sw;
          f.vx *= 0.2;
          f.vy *= 0.2;
        }
        if (f.x < -20) f.x = sw + 18;
        else if (f.x > sw + 20) f.x = -18;
      }

      // Delicate frost-code & starlight constellation particles
      for (let i = 0; i < codeParticles.length; i++) {
        const p = codeParticles[i];
        p.hy -= p.driftSpeed * dt;
        if (p.hy < -18) {
          p.hy = sh + 18;
          p.y = p.hy;
          p.vy *= 0.2;
          if (p.isCloud) {
            const ang = hash1(i * 3.1 + simTime) * Math.PI * 2;
            const rad = Math.pow(hash1(i * 7.3 + simTime), 0.65);
            p.hx = sw * (0.5 + Math.cos(ang) * rad * 0.29);
            p.x = p.hx;
          }
        }

        const tx = p.hx + Math.sin(simTime * p.swayFreq + p.phase) * p.swayAmp;
        const ty = p.hy;
        p.vx += (tx - p.x) * 2.0 * dt;
        p.vy += (ty - p.y) * 2.0 * dt;

        if (ptrInStage) {
          const dx = p.x - plx;
          const dy = p.y - ply;
          const d2 = dx * dx + dy * dy;
          if (d2 < curR2 && d2 > 0.01) {
            const dist = Math.sqrt(d2);
            const k = 1 - dist / curR;
            const push = (pointer.down ? 340 : 138) * k * k * dt;
            p.vx += (dx / dist) * push + pointer.vx * k * 2.6 * dt;
            p.vy += (dy / dist) * push + pointer.vy * k * 2.6 * dt;
            p.energy = Math.min(1, p.energy + k * (pointer.down ? 0.18 : 0.09));
          }
        }

        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.energy *= energyDecay;

        if (p.energy > 0.48 && Math.random() < 0.07) {
          p.glyphIdx = (p.glyphIdx + 1) % MICRO_GLYPHS.length;
        }
      }
    }

    // 4) Update tactile click / drag frost sparks
    for (let i = burstSparks.length - 1; i >= 0; i--) {
      const sp = burstSparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        burstSparks.splice(i, 1);
        continue;
      }
      const spDamp = Math.pow(0.93, dt * 60);
      sp.vx *= spDamp;
      sp.vy = sp.vy * spDamp + 34 * dt; // Gently settle downward like snowglobe glitter
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.rot += sp.rotSpeed * dt;
    }

    pointer.vx *= 0.82;
    pointer.vy *= 0.82;
  }

  // --- Rendering ---
  function renderGarland() {
    if (!garlandCtx) return;
    garlandCtx.clearRect(0, 0, winW, GARLAND_HEIGHT);
    if (atmosphereMode === 'off') return;

    const bulbAtlas = isLightMode ? bulbAtlasLight : bulbAtlasDark;
    if (!bulbAtlas) return;

    const leftPad = IS_MAC ? 78 : 8;
    const rightPad = IS_MAC ? 14 : 148;
    const usableEnd = Math.max(leftPad + 160, winW - rightPad);

    // 1) Whisper-thin frosted hairline rim at y = 0.5
    const rimGrad = garlandCtx.createLinearGradient(leftPad, 0, usableEnd, 0);
    if (isLightMode) {
      rimGrad.addColorStop(0, 'rgba(92, 134, 196, 0)');
      rimGrad.addColorStop(0.12, 'rgba(92, 134, 196, 0.16)');
      rimGrad.addColorStop(0.5, 'rgba(218, 168, 86, 0.22)');
      rimGrad.addColorStop(0.88, 'rgba(92, 134, 196, 0.16)');
      rimGrad.addColorStop(1, 'rgba(92, 134, 196, 0)');
    } else {
      rimGrad.addColorStop(0, 'rgba(186, 228, 255, 0)');
      rimGrad.addColorStop(0.12, 'rgba(186, 228, 255, 0.14)');
      rimGrad.addColorStop(0.5, 'rgba(255, 224, 162, 0.18)');
      rimGrad.addColorStop(0.88, 'rgba(186, 228, 255, 0.14)');
      rimGrad.addColorStop(1, 'rgba(186, 228, 255, 0)');
    }
    garlandCtx.fillStyle = rimGrad;
    garlandCtx.fillRect(leftPad, 0, usableEnd - leftPad, 1);

    // 2) Architectural hair-thin catenary micro-wire (softly faded at both ends)
    garlandCtx.save();
    garlandCtx.lineWidth = 0.85;
    const wireGrad = garlandCtx.createLinearGradient(leftPad, 0, usableEnd, 0);
    const wireCol = isLightMode ? '72, 92, 118' : '214, 228, 244';
    const wireAlpha = isLightMode ? 0.25 : 0.21;
    wireGrad.addColorStop(0, `rgba(${wireCol}, 0)`);
    wireGrad.addColorStop(0.035, `rgba(${wireCol}, ${wireAlpha})`);
    wireGrad.addColorStop(0.955, `rgba(${wireCol}, ${wireAlpha})`);
    wireGrad.addColorStop(1, `rgba(${wireCol}, 0)`);
    garlandCtx.strokeStyle = wireGrad;
    garlandCtx.beginPath();
    for (let s = 0; s < garlandSpans.length; s++) {
      const sp = garlandSpans[s];
      const cx = (sp.x0 + sp.x1) * 0.5 + sp.swayOffset * 1.4;
      const cy = 0.5 + (sp.sag + sp.swayOffset * 0.35) * 2;
      garlandCtx.moveTo(sp.x0, sp.y0);
      garlandCtx.quadraticCurveTo(cx, cy, sp.x1, sp.y1);
    }
    garlandCtx.stroke();

    // 3) Micro-drop stems & luminous dewdrop fairy LEDs
    const stemCol = isLightMode ? 'rgba(78, 96, 120, 0.26)' : 'rgba(220, 232, 246, 0.24)';
    const ncBoost = 1 + newChatBlend * 0.14;

    for (let i = 0; i < garlandBulbs.length; i++) {
      const b = garlandBulbs[i];
      const sp = garlandSpans[b.spanIdx];
      const u = b.u;
      const inv = 1 - u;
      const cx = (sp.x0 + sp.x1) * 0.5 + sp.swayOffset * 1.4;
      const cy = 0.5 + (sp.sag + sp.swayOffset * 0.35) * 2;
      const wx = inv * inv * sp.x0 + 2 * inv * u * cx + u * u * sp.x1;
      const wy = inv * inv * sp.y0 + 2 * inv * u * cy + u * u * sp.y1;
      const by = wy + 2.6;

      // Smooth fade near the extreme start/end margins
      const edgeFade = smoothstep(leftPad, leftPad + 36, wx) * smoothstep(usableEnd, usableEnd - 44, wx);
      if (edgeFade <= 0.02) continue;

      // Tiny wire drop stem
      garlandCtx.strokeStyle = stemCol;
      garlandCtx.globalAlpha = edgeFade;
      garlandCtx.beginPath();
      garlandCtx.moveTo(wx, wy);
      garlandCtx.lineTo(wx, by - 1.2);
      garlandCtx.stroke();

      // Organic breathing shimmer + cursor touch bloom
      const breathe = 0.58 + 0.42 * Math.sin(simTime * b.speed + b.phase);
      const intensity = clamp((breathe * ncBoost + b.hoverBoost * 0.55) * edgeFade, 0.08, 1);
      const drawSz = (24 + breathe * 6 + b.hoverBoost * 8) * (isLightMode ? 0.92 : 1.0);

      garlandCtx.globalCompositeOperation = isLightMode ? 'source-over' : 'screen';
      garlandCtx.globalAlpha = clamp(intensity * (isLightMode ? 0.88 : 0.96), 0.12, 1);
      garlandCtx.drawImage(
        bulbAtlas,
        b.tone * BULB_TILE, 0, BULB_TILE, BULB_TILE,
        wx - drawSz * 0.5, by - drawSz * 0.5, drawSz, drawSz
      );

      // Subtle diamond glint flare on peak shimmer or hover
      if ((breathe > 0.88 && b.glintSeed > 0.55) || b.hoverBoost > 0.35) {
        const gA = clamp(((breathe - 0.86) * 4.5 + b.hoverBoost * 0.65) * edgeFade, 0, 0.68);
        const arm = 4.5 + gA * 4.0;
        garlandCtx.strokeStyle = isLightMode
          ? `rgba(255, 240, 200, ${gA.toFixed(3)})`
          : `rgba(255, 250, 236, ${gA.toFixed(3)})`;
        garlandCtx.lineWidth = 0.75;
        garlandCtx.beginPath();
        garlandCtx.moveTo(wx - arm, by);
        garlandCtx.lineTo(wx + arm, by);
        garlandCtx.moveTo(wx, by - arm * 0.75);
        garlandCtx.lineTo(wx, by + arm * 0.75);
        garlandCtx.stroke();
      }

      garlandCtx.globalCompositeOperation = 'source-over';
    }

    garlandCtx.restore();
  }

  function computeComposerMask(x, y, compPad) {
    if (!compPad) return 1;
    if (x <= compPad.x0 || x >= compPad.x1 || y <= compPad.y0 || y >= compPad.y1) return 1;
    const dxEdge = Math.min(x - compPad.x0, compPad.x1 - x);
    const dyEdge = Math.min(y - compPad.y0, compPad.y1 - y);
    return lerp(0.45, 0.0, smoothstep(0, 26, Math.min(dxEdge, dyEdge)));
  }

  function computeGreetingMask(x, y, greetPad) {
    if (!greetPad) return 1;
    if (x <= greetPad.x0 || x >= greetPad.x1 || y <= greetPad.y0 || y >= greetPad.y1) return 1;
    const nx = (x - greetPad.cx) / greetPad.rx;
    const ny = (y - greetPad.cy) / greetPad.ry;
    const d = Math.hypot(nx, ny);
    // Completely clear snow & lines behind the A-icon + home greeting so they always sit cleanly in front!
    return smoothstep(0.68, 1.08, d);
  }

  function isPointInBox(x, y, box) {
    return Boolean(box && x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1);
  }

  function computeReadingMask(x, y) {
    if (!readingRect || newChatBlend > 0.96) return 1;
    if (x <= readingRect.left || x >= readingRect.right || y <= readingRect.top || y >= readingRect.bottom) {
      return 1;
    }
    const dxEdge = Math.min(x - readingRect.left, readingRect.right - x);
    const dyEdge = Math.min(y - readingRect.top, readingRect.bottom - y);
    const insideFactor = smoothstep(0, 56, Math.min(dxEdge, dyEdge));
    // Softly dim flakes inside active reading text column so code & messages stay effortlessly readable
    const quietMul = lerp(1.0, 0.24, insideFactor);
    return lerp(quietMul, 1.0, newChatBlend);
  }

  function drawSnowSprite(atlas, shape, tintRow, x, y, sz, rot, alpha) {
    if (alpha < 0.015) return;
    ctx.globalAlpha = alpha;
    if (shape === 2 || shape === 3) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(
        atlas,
        shape * SNOW_TILE, tintRow * SNOW_TILE, SNOW_TILE, SNOW_TILE,
        -sz * 0.5, -sz * 0.5, sz, sz
      );
      ctx.restore();
    } else {
      ctx.drawImage(
        atlas,
        shape * SNOW_TILE, tintRow * SNOW_TILE, SNOW_TILE, SNOW_TILE,
        x - sz * 0.5, y - sz * 0.5, sz, sz
      );
    }
  }

  function renderAtmosphere() {
    if (!ctx) return;
    ctx.clearRect(0, 0, winW, winH);
    if (atmosphereMode !== 'full') return;

    const snowAtlas = isLightMode ? snowAtlasLight : snowAtlasDark;
    const glyphAtlas = isLightMode ? glyphAtlasLight : glyphAtlasDark;
    if (!snowAtlas || !glyphAtlas) return;

    let compPad = null;
    if (composerRect && composerRect.width > 100) {
      compPad = {
        x0: composerRect.left - 16,
        y0: composerRect.top - 14,
        x1: composerRect.right + 16,
        y1: composerRect.bottom + 14,
      };
    }

    let greetPad = null;
    if (greetingRect && greetingRect.width > 40 && newChatBlend > 0.05) {
      const gx0 = greetingRect.left - 34;
      const gy0 = greetingRect.top - 26;
      const gx1 = greetingRect.right + 34;
      const gy1 = greetingRect.bottom + 24;
      greetPad = {
        x0: gx0,
        y0: gy0,
        x1: gx1,
        y1: gy1,
        cx: (gx0 + gx1) * 0.5,
        cy: (gy0 + gy1) * 0.5,
        rx: Math.max(80, (gx1 - gx0) * 0.56),
        ry: Math.max(52, (gy1 - gy0) * 0.58),
      };
    }

    ctx.imageSmoothingEnabled = true;

    // 1) Whisper-soft ambient top warmth/frost atmosphere everywhere (full height, zero seam!)
    if (!isLightMode) {
      const topGlow = ctx.createRadialGradient(winW * 0.5, -20, 0, winW * 0.5, -20, Math.min(winW * 0.55, winH * 0.62));
      topGlow.addColorStop(0, 'rgba(255, 222, 162, 0.038)');
      topGlow.addColorStop(0.45, 'rgba(116, 194, 255, 0.022)');
      topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, winW, winH);
    }

    // 2) Enhanced Interactive New Chat Layer (clipped cleanly to stageRect, crossfaded by newChatBlend!)
    if (newChatBlend > 0.01) {
      const sl = stageRect.left;
      const st = stageRect.top;
      const sw = stageRect.width;
      const sh = stageRect.height;

      ctx.save();
      ctx.beginPath();
      ctx.rect(sl, st, sw, sh);
      ctx.clip();

      // 2a) Sleek asymmetric winter aurora wash (wide horizontal sky canopy + subtle diagonal warmth, zero circular "face" blobs)
      if (!isLightMode) {
        // Primary wide arctic aurora canopy drifting gently from top-center sky beneath the garland
        ctx.save();
        const ax1 = sl + sw * (0.44 + 0.05 * Math.sin(simTime * 0.18));
        const ay1 = st + sh * 0.02;
        const r1 = Math.max(sw, sh) * 0.48;
        ctx.translate(ax1, ay1);
        ctx.scale(1.65, 0.72);
        const g1 = ctx.createRadialGradient(0, 0, 0, 0, 0, r1);
        g1.addColorStop(0, `rgba(74, 202, 252, ${(0.092 * newChatBlend).toFixed(4)})`);
        g1.addColorStop(0.42, `rgba(34, 114, 222, ${(0.046 * newChatBlend).toFixed(4)})`);
        g1.addColorStop(0.76, `rgba(24, 68, 156, ${(0.014 * newChatBlend).toFixed(4)})`);
        g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g1;
        ctx.fillRect(-r1, -r1, r1 * 2, r1 * 2);
        ctx.restore();

        // Secondary warm champagne-gold corner wash (upper-right diagonal counterpoint)
        ctx.save();
        const ax2 = sl + sw * (0.84 + 0.035 * Math.cos(simTime * 0.15 + 1.2));
        const ay2 = st + sh * 0.16;
        const r2 = Math.max(sw, sh) * 0.42;
        ctx.translate(ax2, ay2);
        ctx.scale(1.35, 0.88);
        const g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, r2);
        g2.addColorStop(0, `rgba(255, 214, 146, ${(0.064 * newChatBlend).toFixed(4)})`);
        g2.addColorStop(0.46, `rgba(148, 196, 255, ${(0.024 * newChatBlend).toFixed(4)})`);
        g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g2;
        ctx.fillRect(-r2, -r2, r2 * 2, r2 * 2);
        ctx.restore();

        // Subtle deep-glacier floor mist in the lower-left periphery to balance the diagonal
        ctx.save();
        const ax3 = sl + sw * (0.14 + 0.03 * Math.sin(simTime * 0.14 + 2.4));
        const ay3 = st + sh * 0.96;
        const r3 = Math.max(sw, sh) * 0.40;
        ctx.translate(ax3, ay3);
        ctx.scale(1.55, 0.66);
        const g3 = ctx.createRadialGradient(0, 0, 0, 0, 0, r3);
        g3.addColorStop(0, `rgba(52, 138, 236, ${(0.048 * newChatBlend).toFixed(4)})`);
        g3.addColorStop(0.55, `rgba(28, 78, 174, ${(0.018 * newChatBlend).toFixed(4)})`);
        g3.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g3;
        ctx.fillRect(-r3, -r3, r3 * 2, r3 * 2);
        ctx.restore();
      }

      // 2b) Crystalline Frost & Champagne Constellation Filaments
      const linkDist = Math.min(sw, sh) * 0.16;
      const linkDist2 = linkDist * linkDist;
      const chainLimit = Math.min(CHAIN_NODE_COUNT, codeParticles.length);
      ctx.save();
      ctx.lineWidth = 0.78;
      for (let i = 0; i < chainLimit; i++) {
        const a = codeParticles[i];
        const ax = sl + a.x;
        const ay = st + a.y;
        if (a.x < -20 || a.x > sw + 20 || a.y < -20 || a.y > sh + 20) continue;
        if (compPad && ax > compPad.x0 + 18 && ax < compPad.x1 - 18 && ay > compPad.y0 + 14 && ay < compPad.y1 - 14) continue;
        if (isPointInBox(ax, ay, greetPad)) continue;

        let links = 0;
        for (let j = i + 1; j < chainLimit && links < 3; j++) {
          const b = codeParticles[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= linkDist2) continue;
          const bx = sl + b.x;
          const by = st + b.y;
          if (compPad && bx > compPad.x0 + 18 && bx < compPad.x1 - 18 && by > compPad.y0 + 14 && by < compPad.y1 - 14) continue;
          if (isPointInBox(bx, by, greetPad) || isPointInBox((ax + bx) * 0.5, (ay + by) * 0.5, greetPad)) continue;
          links++;

          const k = 1 - Math.sqrt(d2) / linkDist;
          const boost = 1 + Math.max(a.energy, b.energy) * 2.0;
          const alpha = clamp(k * k * (isLightMode ? 0.22 : 0.42) * boost * newChatBlend, 0, isLightMode ? 0.40 : 0.76);
          if (alpha < 0.015) continue;

          const warmLink = a.isGold && b.isGold;
          ctx.strokeStyle = isLightMode
            ? (warmLink ? `rgba(176, 122, 42, ${alpha.toFixed(3)})` : `rgba(52, 102, 178, ${alpha.toFixed(3)})`)
            : (warmLink ? `rgba(255, 214, 146, ${alpha.toFixed(3)})` : `rgba(146, 218, 255, ${alpha.toFixed(3)})`);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();

          // Tiny traveling starlight impulse gliding along crystalline links
          if (((i + j) % 4) === 0 && k > 0.32) {
            const u = (simTime * 0.44 + a.phase) % 1;
            const px = ax + dx * u;
            const py = ay + dy * u;
            ctx.fillStyle = isLightMode
              ? `rgba(142, 92, 26, ${(alpha * 1.3).toFixed(3)})`
              : (warmLink
                ? `rgba(255, 242, 206, ${(Math.min(0.85, alpha * 2.3)).toFixed(3)})`
                : `rgba(224, 248, 255, ${(Math.min(0.85, alpha * 2.2)).toFixed(3)})`);
            ctx.fillRect(px - 0.85, py - 0.85, 1.7, 1.7);
          }
        }
      }
      ctx.restore();

      // 2c) Frost-Code Micro-Symbols on New Chat
      for (let i = 0; i < codeParticles.length; i++) {
        const p = codeParticles[i];
        if (p.x < -12 || p.x > sw + 12 || p.y < -12 || p.y > sh + 12) continue;
        const gx = sl + p.x;
        const gy = st + p.y;
        const mask = computeComposerMask(gx, gy, compPad) * computeGreetingMask(gx, gy, greetPad);
        if (mask < 0.03) continue;

        const edgeFade = smoothstep(0, 54, p.y) * smoothstep(0, 48, sh - p.y);
        const twinkle = 0.54 + 0.46 * Math.sin(simTime * 2.3 + p.phase * 2.1);
        const lum = clamp((p.baseBright * twinkle + p.energy * 0.88) * edgeFade * mask, 0, 1);
        if (lum < 0.05) continue;

        const lv = Math.min(BRIGHT_LEVELS - 1, Math.floor(lum * (BRIGHT_LEVELS - 1)));
        const atlasRow = (p.isGold ? BRIGHT_LEVELS : 0) + lv;
        const sz = 6.0 + p.depth * 2.8 + p.energy * 1.4;
        ctx.globalAlpha = clamp(lum * 0.92 * newChatBlend, 0.04, 0.94);
        ctx.drawImage(
          glyphAtlas,
          p.glyphIdx * GLYPH_TILE, atlasRow * GLYPH_TILE, GLYPH_TILE, GLYPH_TILE,
          gx - sz * 0.5, gy - sz * 0.5, sz, sz
        );
      }

      // 2d) Extra Rich New Chat Snowfall & Champagne Starlight Flakes
      for (let i = 0; i < newChatFlakes.length; i++) {
        const f = newChatFlakes[i];
        const fx = sl + f.x;
        const fy = st + f.y;
        if (f.x < -20 || f.x > sw + 20 || f.y < -20 || f.y > sh + 20) continue;
        const mask = computeComposerMask(fx, fy, compPad) * computeGreetingMask(fx, fy, greetPad);
        if (mask < 0.04) continue;
        const edgeFade = smoothstep(0, 44, f.y) * smoothstep(0, 42, sh - f.y);
        const twinkle = 0.74 + 0.26 * Math.sin(simTime * 1.9 + f.phase * 1.5);
        const alpha = clamp((f.baseAlpha * 1.18 * twinkle + f.energy * 0.46) * edgeFade * mask * newChatBlend, 0, isLightMode ? 0.78 : 0.96);
        drawSnowSprite(snowAtlas, f.shape, f.tintRow, fx, fy, f.size * (1 + f.energy * 0.16), f.rot, alpha);
      }

      ctx.restore();
    }

    // 3) Always-On Ambient Background Snowfall Everywhere (Chats, Sidebar, Settings, New Chat)
    for (let i = 0; i < ambientFlakes.length; i++) {
      const f = ambientFlakes[i];
      if (f.x < -20 || f.x > winW + 20 || f.y < -20 || f.y > winH + 20) continue;
      const compMask = computeComposerMask(f.x, f.y, compPad) * computeGreetingMask(f.x, f.y, greetPad);
      if (compMask < 0.04) continue;
      const readMask = computeReadingMask(f.x, f.y);
      const edgeFade = smoothstep(14, 52, f.y) * smoothstep(0, 44, winH - f.y);
      const twinkle = 0.76 + 0.24 * Math.sin(simTime * 1.7 + f.phase);
      const globalTone = isLightMode ? 0.76 : 0.94;
      const alpha = clamp(f.baseAlpha * twinkle * edgeFade * compMask * readMask * globalTone, 0, isLightMode ? 0.64 : 0.84);
      drawSnowSprite(snowAtlas, f.shape, f.tintRow, f.x, f.y, f.size, f.rot, alpha);
    }

    // 4) Tactile Click & Drag Frost-Crystal Sparks
    for (let i = 0; i < burstSparks.length; i++) {
      const sp = burstSparks[i];
      const u = sp.life / sp.maxLife;
      const fade = (1 - u) * (1 - u);
      if (fade < 0.03) continue;
      const gMask = computeGreetingMask(sp.x, sp.y, greetPad);
      if (gMask < 0.04) continue;
      drawSnowSprite(snowAtlas, sp.shape, sp.tintRow, sp.x, sp.y, sp.size * (0.7 + fade * 0.45), sp.rot, fade * 0.95 * gMask);
    }

    // 5) Subtle Delicate Optical Bloom Pass (ONLY on dark New Chat so active chats have near-zero GPU cost!)
    if (!isLightMode && newChatBlend > 0.04) {
      bloomCtx.clearRect(0, 0, bloomCanvas.width, bloomCanvas.height);
      bloomCtx.drawImage(canvas, 0, 0, bloomCanvas.width, bloomCanvas.height);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.filter = 'blur(7px)';
      ctx.globalAlpha = 0.50 * newChatBlend;
      ctx.drawImage(bloomCanvas, 0, 0, winW, winH);
      ctx.restore();
    }

    // 6) Keep live 3-layer browser viewport cutout crystal-clear (never float snow over active [data-browser-hole])
    if (activeBrowserHoleRects.length > 0) {
      for (let i = 0; i < activeBrowserHoleRects.length; i++) {
        const hr = activeBrowserHoleRects[i];
        ctx.clearRect(hr.x, hr.y, hr.w, hr.h);
      }
    }

    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (atmosphereMode === 'off' || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastFrameAt ? clamp((now - lastFrameAt) * 0.001, 0.004, 0.05) : 1 / 60;
    lastFrameAt = now;
    stepFrame(dt);
    renderAtmosphere();
    renderGarland();
    rafId = window.requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId || atmosphereMode === 'off' || document.hidden) return;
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
    if (opts.mode) atmosphereMode = opts.mode;
    refreshState();
    newChatBlend = targetNewChat ? 1 : 0;
    initAmbientFlakes(winW, winH);
    initNewChatStageParticles(stageRect);
    burstSparks.length = 0;
    for (let s = 0; s < 50; s++) stepFrame(1 / 60);
    if (opts.clickX != null && opts.clickY != null) {
      triggerWinterClickBurst(opts.clickX, opts.clickY);
      pointer.x = opts.clickX;
      pointer.y = opts.clickY;
      pointer.active = true;
      for (let s = 0; s < (opts.afterFrames || 10); s++) stepFrame(1 / 60);
    }
    renderAtmosphere();
    renderGarland();
    return true;
  };

  function refreshState() {
    ensureElements();
    if (!hostEl || !garlandHostEl) return;

    const st = computeLayoutState();
    isLightMode = Boolean(st.isLight);
    targetNewChat = Boolean(st.isNewChat);
    if (document.documentElement) {
      if (isLightMode) document.documentElement.setAttribute('data-agy-winter-light', '1');
      else document.documentElement.removeAttribute('data-agy-winter-light');
      if (targetNewChat && atmosphereMode === 'full') document.documentElement.setAttribute('data-agy-winter-newchat', '1');
      else document.documentElement.removeAttribute('data-agy-winter-newchat');
      const splitX = st.stageRect && st.stageRect.left > 40 ? st.stageRect.left : 0;
      document.documentElement.style.setProperty('--agy-sidebar-split-x', splitX + 'px');
      const sbBg = (isLightMode ? cachedSidebarBgLight : cachedSidebarBgDark) || readRudexSidebarCssVar() || (isLightMode ? '#ebe8de' : '#1f1f1f');
      document.documentElement.style.setProperty('--agy-top-sidebar-bg', sbBg);
    }
    composerRect = st.composerRect;
    greetingRect = st.greetingRect;
    readingRect = st.readingRect;
    syncCanvasSizes(st.fullRect, st.stageRect);
    syncHeaderSeamBridge();
    syncBrowserHoleSupport();
    syncSidePanelTabScroll();
    syncSubagentComposers();
    syncQuotaRingMounts();
    try {
      const settingsBtn = document.querySelector('[data-testid="settings-button"]');
      if (settingsBtn && !isInsideProtectedUi(settingsBtn)) {
        const labelSpan = settingsBtn.querySelector(':scope > span:nth-of-type(2)');
        let iconOnly = false;
        if (labelSpan) {
          const lcs = window.getComputedStyle(labelSpan);
          if (!lcs || lcs.display === 'none' || lcs.visibility === 'hidden' || labelSpan.getBoundingClientRect().width < 2) {
            iconOnly = true;
          }
        }
        if (iconOnly) {
          if (settingsBtn.getAttribute('data-agy-icon-only') !== '1') settingsBtn.setAttribute('data-agy-icon-only', '1');
        } else if (settingsBtn.hasAttribute('data-agy-icon-only')) {
          settingsBtn.removeAttribute('data-agy-icon-only');
        }
      }
    } catch (_) {}

    if (atmosphereMode === 'off') {
      hostEl.style.opacity = '0';
      garlandHostEl.style.opacity = '0';
      stopLoop();
      pointer.active = false;
      pointer.down = false;
    } else if (atmosphereMode === 'garland') {
      hostEl.style.opacity = '0';
      garlandHostEl.style.opacity = '1';
      startLoop();
    } else {
      hostEl.style.opacity = '1';
      garlandHostEl.style.opacity = '1';
      startLoop();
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

  const REPLY_CHIME_MIN_CHARS = 200;
  const REPLY_CHIME_COOLDOWN_MS = 3500;
  let chimeAudioCtx = null;
  let chimeAudioBuf = null;
  let chimeWavUrl = null;
  let chimeSuspendTimer = 0;
  let chimeUnlocked = false;
  let lastChimePlayedAt = 0;

  let domChimeChatSig = '';
  let domChimeWasGen = false;
  let domChimeIdleTicks = 0;
  let domChimeLastRespEl = null;
  let domChimeLastCancelAt = 0;

  function getIpcRenderer() {
    try {
      if (typeof electron_1 !== 'undefined' && electron_1 && electron_1.ipcRenderer) {
        return electron_1.ipcRenderer;
      }
      if (typeof require === 'function') {
        const elMod = require('electron');
        if (elMod && elMod.ipcRenderer) return elMod.ipcRenderer;
      }
    } catch (_) {}
    return null;
  }

  function getWebFrame() {
    try {
      if (typeof electron_1 !== 'undefined' && electron_1 && electron_1.webFrame) {
        return electron_1.webFrame;
      }
      if (typeof require === 'function') {
        const elMod = require('electron');
        if (elMod && elMod.webFrame) return elMod.webFrame;
      }
    } catch (_) {}
    return null;
  }

  // Self-contained Main-World Bridge (executed via webFrame.executeJavaScript at document-start):
  // 1) Mendel Startup Hydration Guard: if GetMendelFlags returns an empty experiments[] right after
  //    app boot (while Language Server is still finishing loadCodeAssist), retries the 5-min Mendel
  //    poll briefly (+1.8s/+3.8s/+6.8s/+11s/+18s) and stops immediately once real flags arrive.
  // 2) Live Quota Refresher: calls LanguageServerService/RetrieveUserQuotaSummary with
  //    { forceRefresh: true } — the exact same RPC as clicking Refresh in Settings -> Models —
  //    via observed local fetch auth headers or open /connect-websocket, on hover and every 15s.
  function agyCsMainWorldBridge() {
    'use strict';
    if (window.__AGY_CS_MW_BRIDGE_V1__) return;
    window.__AGY_CS_MW_BRIDGE_V1__ = true;

    try {
      var host = String((window.location && window.location.hostname) || '').toLowerCase();
      var proto = String((window.location && window.location.protocol) || '').toLowerCase();
      var isLocal = !host || host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || proto === 'file:' || proto === 'about:';
      if (!isLocal) return;
    } catch (_) {}

    var LS_PREFIX = '/exa.language_server_pb.LanguageServerService/';
    var QUOTA_PROC = '/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary';
    var MENDEL_PROC = '/exa.language_server_pb.LanguageServerService/GetMendelFlags';

    var bootAt = Date.now();
    var mendelHydrated = false;
    var mendelRetriesScheduled = false;
    var mendelRetryTimers = [];
    var mendelPollFns = new Map();

    var lsFetchAuth = null; // { origin, headers, credentials, savedAt }
    var lastWsAuthHeaders = null; // { 'x-codeium-csrf-token': [...], 'x-host-client': [...], ... }
    var lastQuotaReqExtra = null;
    var activeConnectWs = null;
    var syntheticWsPending = new Map(); // sid -> { resolve, timer, locale, gotData }
    var mendelWsSids = new Set();
    var quotaWsSids = new Set();
    var wsSeq = 0;
    var quotaRefreshInflight = null;

    var origSetInterval = typeof window.setInterval === 'function' ? window.setInterval.bind(window) : null;
    var origClearInterval = typeof window.clearInterval === 'function' ? window.clearInterval.bind(window) : null;
    var origSetTimeout = typeof window.setTimeout === 'function' ? window.setTimeout.bind(window) : null;
    var origClearTimeout = typeof window.clearTimeout === 'function' ? window.clearTimeout.bind(window) : null;

    function postToPreload(kind, payload) {
      try {
        window.postMessage({ __agyCsBridge: kind, payload: payload || {} }, '*');
      } catch (_) {}
    }

    function clearMendelRetryTimers() {
      for (var i = 0; i < mendelRetryTimers.length; i += 1) {
        try { if (origClearTimeout) origClearTimeout(mendelRetryTimers[i]); } catch (_) {}
      }
      mendelRetryTimers.length = 0;
    }

    function scheduleMendelStartupRetries() {
      if (mendelHydrated || mendelRetriesScheduled || !origSetTimeout) return;
      if (Date.now() - bootAt > 30000) return;
      mendelRetriesScheduled = true;
      var delays = [1800, 3800, 6800, 11000, 18000];
      for (var i = 0; i < delays.length; i += 1) {
        (function (ms) {
          var tid = origSetTimeout(function () {
            if (mendelHydrated) return;
            try { if (document && document.hidden) return; } catch (_) {}
            if (mendelPollFns.size === 0) return;
            var fns = Array.from(mendelPollFns.values());
            for (var k = 0; k < fns.length; k += 1) {
              try { if (typeof fns[k] === 'function') fns[k](); } catch (_) {}
            }
          }, ms);
          mendelRetryTimers.push(tid);
        })(delays[i]);
      }
    }

    function inspectMendelPayload(obj) {
      if (!obj || typeof obj !== 'object') return;
      var cfg = obj.experimentConfig && typeof obj.experimentConfig === 'object' ? obj.experimentConfig : null;
      var list = cfg && Array.isArray(cfg.experiments) ? cfg.experiments : null;
      if (list && list.length > 0) {
        mendelHydrated = true;
        clearMendelRetryTimers();
      } else {
        scheduleMendelStartupRetries();
      }
    }

    // Passively observe Antigravity's 300000ms (5-min) Mendel poll registration without breaking Rudex's hook
    try {
      if (origSetInterval && !window.setInterval.__agyCsMendelWatch) {
        var wrappedSetInt = function agyCsSetInterval(fn, delay) {
          var id = origSetInterval.apply(this, arguments);
          try {
            if (typeof fn === 'function' && Number(delay) === 300000 && id != null) {
              if (mendelPollFns.size >= 6) {
                var fk = mendelPollFns.keys().next().value;
                if (fk !== undefined) mendelPollFns.delete(fk);
              }
              mendelPollFns.set(id, fn);
            }
          } catch (_) {}
          return id;
        };
        wrappedSetInt.__agyCsMendelWatch = true;
        window.setInterval = wrappedSetInt;
      }
      if (origClearInterval && !window.clearInterval.__agyCsMendelWatch) {
        var wrappedClrInt = function agyCsClearInterval(id) {
          try { mendelPollFns.delete(id); } catch (_) {}
          return origClearInterval.apply(this, arguments);
        };
        wrappedClrInt.__agyCsMendelWatch = true;
        window.clearInterval = wrappedClrInt;
      }
    } catch (_) {}

    function extractQuotaSummary(rawObj, nowMs, locale) {
      if (!rawObj || typeof rawObj !== 'object') return null;
      var now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
      var isRu = locale !== 'en';

      function classifyFam(hint) {
        var s = String(hint || '').toLowerCase();
        if (!s) return '';
        if (/claude|sonnet|opus|haiku|anthropic|gpt|openai|chatgpt|third[_\s-]*party|partner|\boss\b|\bo[134](?:[-_\s]|$)/.test(s)) return 'claudeGpt';
        if (/gemini|neon|carbon|argon|hydrogen|flash|orchestrator|google/.test(s)) return 'gemini';
        return '';
      }

      function parseResetMs(val) {
        if (val === null || val === undefined || val === '') return 0;
        if (typeof val === 'number' && Number.isFinite(val)) {
          if (val > 1e12) return Math.max(0, Math.round(val - now));
          if (val > 1e9) return Math.max(0, Math.round(val * 1000 - now));
          if (val > 60 && val <= 10 * 86400) return Math.round(val * 1000);
          return 0;
        }
        if (typeof val === 'object') {
          var sec = Number(val.seconds !== undefined ? val.seconds : val.sec);
          if (Number.isFinite(sec) && sec > 1e9) {
            var nanos = Number(val.nanos) || 0;
            return Math.max(0, Math.round(sec * 1000 + nanos / 1e6 - now));
          }
          return 0;
        }
        if (typeof val === 'string') {
          var trimmed = val.trim();
          if (!trimmed) return 0;
          if (/^\d{10,13}$/.test(trimmed)) {
            var num = Number(trimmed);
            if (num > 1e12) return Math.max(0, Math.round(num - now));
            if (num > 1e9) return Math.max(0, Math.round(num * 1000 - now));
          }
          var isoMs = Date.parse(trimmed);
          if (Number.isFinite(isoMs) && isoMs > now - 60000) {
            return Math.max(0, Math.round(isoMs - now));
          }
          var secM = /^(\d+(?:\.\d+)?)s$/i.exec(trimmed);
          if (secM) return Math.max(0, Math.round(parseFloat(secM[1]) * 1000));
        }
        return 0;
      }

      function fmtResetMs(ms) {
        if (!Number.isFinite(ms) || ms <= 30000) return '';
        var totalMin = Math.max(1, Math.ceil(ms / 60000));
        var days = Math.floor(totalMin / 1440);
        var hours = Math.floor((totalMin % 1440) / 60);
        var mins = totalMin % 60;
        if (days > 0) {
          return isRu
            ? (hours > 0 ? (days + ' д ' + hours + ' ч') : (days + ' д'))
            : (hours > 0 ? (days + 'd ' + hours + 'h') : (days + 'd'));
        }
        if (hours > 0) {
          return isRu
            ? (mins > 0 ? (hours + ' ч ' + mins + ' мин') : (hours + ' ч'))
            : (mins > 0 ? (hours + 'h ' + mins + 'm') : (hours + 'h'));
        }
        return isRu ? (mins + ' мин') : (mins + 'm');
      }

      function toPct(v, isFraction, isUsed) {
        var n = Number(v);
        if (!Number.isFinite(n) || n < 0) return null;
        var pct = isFraction && n <= 1.0001 ? n * 100 : n;
        if (pct > 100.01) return null;
        if (isUsed) pct = 100 - pct;
        return Math.round(Math.max(0, Math.min(100, pct)) * 10) / 10;
      }

      function inferWin(hintStr, resetMs, durVal) {
        var h = String(hintStr || '').toLowerCase();
        if (/five[_\s-]*hour|5[_\s-]*h(?:our|r)?s?\b|5\s*ч\b|5[-\s]*час|пятичас|short[_\s-]*term|burst/.test(h)) return 'fiveHour';
        if (/week|weekly|7[_\s-]*d(?:ay)?s?\b|7\s*д|недел|long[_\s-]*term/.test(h)) return 'weekly';
        if (durVal !== undefined && durVal !== null) {
          var durSec = 0;
          if (typeof durVal === 'number' && Number.isFinite(durVal)) durSec = durVal;
          else if (typeof durVal === 'string') {
            var dm = /^(\d+(?:\.\d+)?)s$/i.exec(durVal.trim());
            if (dm) durSec = parseFloat(dm[1]);
          } else if (typeof durVal === 'object' && Number.isFinite(Number(durVal.seconds))) {
            durSec = Number(durVal.seconds);
          }
          if (durSec > 0 && durSec <= 8 * 3600) return 'fiveHour';
          if (durSec >= 2 * 86400 && durSec <= 10 * 86400) return 'weekly';
        }
        if (resetMs > 0 && resetMs <= 6.5 * 3600000) return 'fiveHour';
        if (resetMs > 6.5 * 3600000 && resetMs <= 8.5 * 86400000) return 'weekly';
        return '';
      }

      var acc = {
        gemini: { fiveHourRem: null, weeklyRem: null, fiveHourReset: '', weeklyReset: '' },
        claudeGpt: { fiveHourRem: null, weeklyRem: null, fiveHourReset: '', weeklyReset: '' },
      };
      var hits = 0;
      var isAuthoritative = false;

      function record(fam, winKind, pct, resetStr) {
        if (!fam || !winKind || pct === null) return;
        var dst = acc[fam];
        if (!dst) return;
        hits += 1;
        if (winKind === 'fiveHour') {
          var tighter = dst.fiveHourRem === null || pct < dst.fiveHourRem;
          if (tighter) {
            dst.fiveHourRem = pct;
            if (resetStr) dst.fiveHourReset = resetStr;
          } else if (resetStr && !dst.fiveHourReset) {
            dst.fiveHourReset = resetStr;
          }
        } else if (winKind === 'weekly') {
          var tighterW = dst.weeklyRem === null || pct < dst.weeklyRem;
          if (tighterW) {
            dst.weeklyRem = pct;
            if (resetStr) dst.weeklyReset = resetStr;
          } else if (resetStr && !dst.weeklyReset) {
            dst.weeklyReset = resetStr;
          }
        }
      }

      var visited = new WeakSet();
      var nodesVisited = 0;

      function walk(node, ctxFam, ctxWin, ctxHasQuota, depth) {
        if (!node || typeof node !== 'object' || depth > 14 || nodesVisited > 2500) return;
        if (visited.has(node)) return;
        visited.add(node);
        nodesVisited += 1;

        if (Array.isArray(node)) {
          for (var i = 0; i < node.length && i < 128; i += 1) {
            walk(node[i], ctxFam, ctxWin, ctxHasQuota, depth + 1);
          }
          return;
        }

        if (node.disabled === true && ('bucketId' in node || 'bucket_id' in node || 'remainingFraction' in node || 'remaining_fraction' in node || 'window' in node || 'refreshWindowLabel' in node)) {
          return;
        }

        if (Array.isArray(node.groups) && node.groups.some(function (g) { return g && Array.isArray(g.buckets); })) {
          isAuthoritative = true;
        }

        var keys = Object.keys(node);
        var ownFam = ctxFam;
        var ownWin = ctxWin;
        var ownHasQuota = ctxHasQuota;

        var idFields = ['displayName', 'display_name', 'label', 'bucketId', 'bucket_id', 'window', 'refreshWindowLabel', 'refresh_window_label', 'modelName', 'model_name', 'modelId', 'model_id', 'name', 'id', 'groupName', 'group_name', 'title'];
        var primaryFamHit = '';
        for (var j = 0; j < idFields.length; j += 1) {
          var v = node[idFields[j]];
          if (typeof v === 'string' && v) {
            var f = classifyFam(v);
            if (f) { ownFam = f; primaryFamHit = f; }
            var w = inferWin(v, 0, null);
            if (w) ownWin = w;
          }
        }
        if (typeof node.description === 'string' && node.description) {
          if (!primaryFamHit) {
            var df = classifyFam(node.description);
            if (df) ownFam = df;
          }
          if (!ownWin) {
            var dw = inferWin(node.description, 0, null);
            if (dw) ownWin = dw;
          }
        }

        var pct = null;
        if (node.remainingFraction !== undefined) { pct = toPct(node.remainingFraction, true, false); ownHasQuota = true; }
        else if (node.remaining_fraction !== undefined) { pct = toPct(node.remaining_fraction, true, false); ownHasQuota = true; }
        else if (node.remainingPercentage !== undefined) { pct = toPct(node.remainingPercentage, false, false); ownHasQuota = true; }
        else if (node.remaining_percentage !== undefined) { pct = toPct(node.remaining_percentage, false, false); ownHasQuota = true; }
        else if (node.remainingPercent !== undefined) { pct = toPct(node.remainingPercent, false, false); ownHasQuota = true; }
        else if (node.remaining_percent !== undefined) { pct = toPct(node.remaining_percent, false, false); ownHasQuota = true; }
        else if (node.percentRemaining !== undefined) { pct = toPct(node.percentRemaining, false, false); ownHasQuota = true; }
        else if (node.percent_remaining !== undefined) { pct = toPct(node.percent_remaining, false, false); ownHasQuota = true; }
        else if (node.usedFraction !== undefined && ownHasQuota) { pct = toPct(node.usedFraction, true, true); }
        else if (node.used_fraction !== undefined && ownHasQuota) { pct = toPct(node.used_fraction, true, true); }
        else if (node.usedPercentage !== undefined && ownHasQuota) { pct = toPct(node.usedPercentage, false, true); }
        else if (node.used_percentage !== undefined && ownHasQuota) { pct = toPct(node.used_percentage, false, true); }

        var rawReset = node.resetTime !== undefined ? node.resetTime
          : (node.reset_time !== undefined ? node.reset_time
          : (node.resetAt !== undefined ? node.resetAt
          : (node.reset_at !== undefined ? node.reset_at
          : (node.nextResetTime !== undefined ? node.nextResetTime
          : (node.nextRefreshTime !== undefined ? node.nextRefreshTime : undefined)))));
        var resetMs = parseResetMs(rawReset);
        var resetStr = fmtResetMs(resetMs);

        var isBucketLeaf = 'bucketId' in node || 'bucket_id' in node || 'window' in node || 'refreshWindowLabel' in node || 'refresh_window_label' in node;
        if (pct === null && node.disabled !== true && (node.exhausted === true || node.isExhausted === true || (isBucketLeaf && resetMs > 0))) {
          pct = 0;
          ownHasQuota = true;
        }

        var rawDur = node.windowDuration || node.window_duration || node.windowDurationSeconds || node.windowSeconds || null;
        var winHint = [
          typeof node.window === 'string' ? node.window : '',
          node.refreshWindowLabel || node.refresh_window_label || '',
          node.windowType || node.window_type || node.bucketType || '',
          node.bucketId || node.bucket_id || '',
          node.displayName || node.display_name || '',
          ownWin || '',
        ].filter(Boolean).join(' ');
        var resolvedWin = inferWin(winHint, resetMs, rawDur);

        if (pct !== null && ownHasQuota && ownFam) {
          if (resolvedWin) {
            record(ownFam, resolvedWin, pct, resetStr);
          } else if (pct === 100 && !rawReset && (ownWin === 'fiveHour' || ownWin === 'weekly')) {
            record(ownFam, ownWin, pct, '');
          }
        }

        for (var m = 0; m < keys.length; m += 1) {
          var k = keys[m];
          var child = node[k];
          if (!child || typeof child !== 'object') continue;
          var childFam = classifyFam(k) || ownFam;
          var childWin = inferWin(k, 0, null) || ownWin;
          var childQuota = ownHasQuota || /quota|limit|usage|model|bucket|window|pool|group|response|summary/.test(k.toLowerCase());
          walk(child, childFam, childWin, childQuota, depth + 1);
        }
      }

      walk(rawObj, '', '', false, 0);
      if (hits === 0) return null;
      var out = { gemini: null, claudeGpt: null, isAuthoritative: isAuthoritative, fetchedAt: now };
      if (acc.gemini.fiveHourRem !== null || acc.gemini.weeklyRem !== null) out.gemini = acc.gemini;
      if (acc.claudeGpt.fiveHourRem !== null || acc.claudeGpt.weeklyRem !== null) out.claudeGpt = acc.claudeGpt;
      if (!out.gemini && !out.claudeGpt) return null;
      return out;
    }

    function decodeFramedOrJsonText(buf) {
      try {
        var bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
        if (bytes.byteLength < 2) return null;
        var dec = new TextDecoder('utf-8');
        if (bytes.byteLength >= 7 && (bytes[0] === 0 || bytes[0] === 2)) {
          var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          var pos = 0;
          var frames = 0;
          while (pos + 5 <= bytes.byteLength && frames < 16) {
            var flags = bytes[pos];
            var len = dv.getUint32(pos + 1, false);
            if (len === 0 || pos + 5 + len > bytes.byteLength) break;
            if ((flags & 1) === 0 && (flags & 2) === 0) {
              var txt = dec.decode(bytes.subarray(pos + 5, pos + 5 + len));
              if (txt && txt[0] === '{') return JSON.parse(txt);
            }
            pos += 5 + len;
            frames += 1;
          }
        }
        var raw = dec.decode(bytes).trim();
        if (raw && raw[0] === '{') return JSON.parse(raw);
      } catch (_) {}
      return null;
    }

    function decodeResponseJson(res) {
      if (!res || !res.ok || typeof res.clone !== 'function') return Promise.resolve(null);
      var ct = res.headers && typeof res.headers.get === 'function' ? String(res.headers.get('content-type') || '').toLowerCase() : '';
      if ((ct.indexOf('connect+') !== -1 || ct.indexOf('grpc') !== -1) && typeof res.clone().arrayBuffer === 'function') {
        return res.clone().arrayBuffer().then(decodeFramedOrJsonText).catch(function () { return null; });
      }
      return res.clone().text().then(function (txt) {
        if (!txt) return null;
        var trimmed = txt.trim();
        if (trimmed[0] === '{') return JSON.parse(trimmed);
        if (typeof res.clone().arrayBuffer === 'function') {
          return res.clone().arrayBuffer().then(decodeFramedOrJsonText).catch(function () { return null; });
        }
        return null;
      }).catch(function () { return null; });
    }

    function copySafeAuthHeaders(rawHeaders) {
      var out = {};
      function put(k, v) {
        if (!k || v == null) return;
        var low = String(k).toLowerCase();
        if (
          low === 'host' ||
          low.indexOf('content-') === 0 ||
          low.indexOf('accept') === 0 ||
          low.indexOf('x-grpc') === 0 ||
          low.indexOf('grpc-') === 0 ||
          low.indexOf('connect-') === 0
        ) return;
        out[String(k)] = String(v);
      }
      try {
        if (!rawHeaders) return out;
        if (typeof rawHeaders.forEach === 'function') {
          rawHeaders.forEach(function (v, k) { put(k, v); });
        } else if (Array.isArray(rawHeaders)) {
          for (var i = 0; i < rawHeaders.length; i += 1) {
            if (Array.isArray(rawHeaders[i])) put(rawHeaders[i][0], rawHeaders[i][1]);
          }
        } else if (typeof rawHeaders === 'object') {
          var ks = Object.keys(rawHeaders);
          for (var j = 0; j < ks.length; j += 1) put(ks[j], rawHeaders[ks[j]]);
        }
      } catch (_) {}
      return out;
    }

    function getUiLocaleHint() {
      try {
        var lang = String((document.documentElement && document.documentElement.lang) || '').toLowerCase();
        if (lang.indexOf('ru') === 0) return 'ru';
        var btn = document.querySelector('[data-testid="new-conversation-button"], [data-testid="settings-button"]');
        if (btn && /[а-яё]/i.test(btn.textContent || '')) return 'ru';
      } catch (_) {}
      return 'en';
    }

    function emitQuotaSummaryIfValid(parsed, locale) {
      var extracted = extractQuotaSummary(parsed, Date.now(), locale || getUiLocaleHint());
      if (extracted) {
        postToPreload('quota-summary', extracted);
        return true;
      }
      return false;
    }

    // Wrap window.fetch passively to observe auth headers, Mendel hydration, and natural QuotaSummary calls
    var origFetch = null;
    try {
      if (typeof window.fetch === 'function' && !window.fetch.__agyCsBridgePatched) {
        origFetch = window.fetch.bind(window);
        var csWrappedFetch = function agyCsFetch(input, init) {
          var url = '';
          var isLsRpc = false;
          try {
            url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
            if (url && url.indexOf(LS_PREFIX) !== -1) {
              var isLocalUrl = url.startsWith('/') || url.indexOf('127.0.0.1') !== -1 || url.indexOf('localhost') !== -1 || url.indexOf('[::1]') !== -1;
              if (isLocalUrl) {
                isLsRpc = true;
                var origin = '';
                try {
                  origin = url.startsWith('http') ? new URL(url).origin : (window.location && window.location.origin ? window.location.origin : '');
                } catch (_) {}
                var hdrs = copySafeAuthHeaders((init && init.headers) || (input && input.headers));
                var creds = (init && init.credentials) || (input && input.credentials) || 'same-origin';
                if (!lsFetchAuth || Object.keys(hdrs).length > 0) {
                  lsFetchAuth = { origin: origin, headers: Object.assign({}, lsFetchAuth ? lsFetchAuth.headers : {}, hdrs), credentials: creds, savedAt: Date.now() };
                }
                if (url.indexOf(QUOTA_PROC) !== -1 && init && typeof init.body === 'string' && init.body[0] === '{') {
                  try {
                    var reqObj = JSON.parse(init.body);
                    if (reqObj && typeof reqObj === 'object' && reqObj.request && typeof reqObj.request === 'object') {
                      lastQuotaReqExtra = { request: reqObj.request };
                    }
                  } catch (_) {}
                }
              }
            }
          } catch (_) {}

          var p = origFetch(input, init);
          if (isLsRpc && p && typeof p.then === 'function') {
            var isMendel = url.indexOf(MENDEL_PROC) !== -1;
            var isQuota = url.indexOf(QUOTA_PROC) !== -1;
            if (isMendel || isQuota) {
              p.then(function (res) {
                return decodeResponseJson(res).then(function (parsed) {
                  if (!parsed) return;
                  if (isMendel) inspectMendelPayload(parsed);
                  if (isQuota) emitQuotaSummaryIfValid(parsed, getUiLocaleHint());
                });
              }).catch(function () {});
            }
          }
          return p;
        };
        csWrappedFetch.__agyCsBridgePatched = true;
        window.fetch = csWrappedFetch;
      }
    } catch (_) {}

    // Wrap WebSocket.prototype passively to observe /connect-websocket, Mendel hydration, and synthetic quota refresh
    var origWsSend = null;
    var ensurePassiveWsBound = function () {};
    var wsHasCsListener = typeof WeakSet === 'function' ? new WeakSet() : null;
    var wsPassiveBound = typeof WeakSet === 'function' ? new WeakSet() : null;
    try {
      var WS = window.WebSocket;
      if (typeof WS === 'function' && WS.prototype && !WS.prototype.__agyCsBridgePatched) {
        origWsSend = WS.prototype.send;
        var prevAddEvt = WS.prototype.addEventListener;
        var prevRemEvt = WS.prototype.removeEventListener;
        var wsListenerWrapMap = typeof WeakMap === 'function' ? new WeakMap() : null;
        var wsEvCache = typeof WeakMap === 'function' ? new WeakMap() : null;

        function isConnectWs(ws) {
          try {
            var u = ws && typeof ws.url === 'string' ? ws.url : '';
            return !u || u.indexOf('connect-websocket') !== -1;
          } catch (_) { return false; }
        }

        function captureWsStartHeaders(rawHdrs) {
          if (!rawHdrs || typeof rawHdrs !== 'object') return;
          var next = Object.assign({}, lastWsAuthHeaders || {});
          var ks = Object.keys(rawHdrs);
          var gotAny = false;
          for (var i = 0; i < ks.length; i += 1) {
            var k = ks[i];
            var low = String(k).toLowerCase();
            if (low === 'content-type' || low === 'connect-timeout-ms') continue;
            var v = rawHdrs[k];
            if (Array.isArray(v) && v.length > 0) {
              next[k] = v.map(String);
              gotAny = true;
            } else if (typeof v === 'string' && v) {
              next[k] = [v];
              gotAny = true;
            }
          }
          if (gotAny) lastWsAuthHeaders = next;
        }

        function parseWsPayloadObj(p) {
          if (!p) return null;
          if (typeof p === 'object') return p;
          if (typeof p === 'string' && p[0] === '{') {
            try { return JSON.parse(p); } catch (_) {}
          }
          return null;
        }

        function handleIncomingWsEvent(ws, ev) {
          if (wsEvCache && ev && typeof ev === 'object' && wsEvCache.has(ev)) {
            return wsEvCache.get(ev);
          }
          var drop = false;
          try {
            if (ev && typeof ev.data === 'string' && ev.data.indexOf('"streamId"') !== -1) {
              if (syntheticWsPending.size > 0 && ev.data.indexOf('agy-cs-q-') !== -1) {
                var fSyn = JSON.parse(ev.data);
                var sid = fSyn && fSyn.streamId ? String(fSyn.streamId) : '';
                var pend = sid ? syntheticWsPending.get(sid) : null;
                if (pend) {
                  drop = true;
                  if (fSyn.type === 'data') {
                    var dataObj = parseWsPayloadObj(fSyn.payload);
                    if (dataObj && emitQuotaSummaryIfValid(dataObj, pend.locale)) {
                      pend.gotData = true;
                    }
                  } else if (fSyn.type === 'end' || fSyn.type === 'error') {
                    syntheticWsPending.delete(sid);
                    try { if (origClearTimeout && pend.timer) origClearTimeout(pend.timer); } catch (_) {}
                    var failed = Boolean(fSyn.type === 'error' || fSyn.error || (typeof fSyn.statusCode === 'number' && fSyn.statusCode !== 0));
                    pend.resolve(!failed && Boolean(pend.gotData));
                  }
                }
              } else if (mendelWsSids.size > 0 || quotaWsSids.size > 0) {
                var frame = JSON.parse(ev.data);
                var fSid = frame && frame.streamId ? String(frame.streamId) : '';
                if (fSid && mendelWsSids.has(fSid)) {
                  if (frame.type === 'data') {
                    var mObj = parseWsPayloadObj(frame.payload);
                    if (mObj) inspectMendelPayload(mObj);
                  } else if (frame.type === 'end' || frame.type === 'error') {
                    mendelWsSids.delete(fSid);
                  }
                } else if (fSid && quotaWsSids.has(fSid)) {
                  if (frame.type === 'data') {
                    var qObj = parseWsPayloadObj(frame.payload);
                    if (qObj) emitQuotaSummaryIfValid(qObj, getUiLocaleHint());
                  } else if (frame.type === 'end' || frame.type === 'error') {
                    quotaWsSids.delete(fSid);
                  }
                }
              }
            }
          } catch (_) {}
          if (wsEvCache && ev && typeof ev === 'object') wsEvCache.set(ev, drop);
          return drop;
        }

        ensurePassiveWsBound = function (ws) {
          if (!ws || !isConnectWs(ws) || !wsPassiveBound || wsPassiveBound.has(ws)) return;
          wsPassiveBound.add(ws);
          try {
            prevAddEvt.call(ws, 'message', function agyCsPassiveMsg(ev) {
              handleIncomingWsEvent(ws, ev);
            });
          } catch (_) {}
        };

        WS.prototype.addEventListener = function agyCsAddEvt(type, listener, options) {
          if (type === 'message' && typeof listener === 'function' && isConnectWs(this)) {
            if (wsHasCsListener) wsHasCsListener.add(this);
            var wsSelf = this;
            var map = wsListenerWrapMap ? wsListenerWrapMap.get(this) : null;
            if (!map && wsListenerWrapMap) {
              map = new Map();
              wsListenerWrapMap.set(this, map);
            }
            var wrapped = map ? map.get(listener) : null;
            if (!wrapped) {
              wrapped = function agyCsMsgWrap(ev) {
                if (handleIncomingWsEvent(wsSelf, ev)) return;
                return listener.call(this, ev);
              };
              if (map) map.set(listener, wrapped);
            }
            return prevAddEvt.call(this, type, wrapped, options);
          }
          return prevAddEvt.call(this, type, listener, options);
        };

        WS.prototype.removeEventListener = function agyCsRemEvt(type, listener, options) {
          if (type === 'message' && typeof listener === 'function' && wsListenerWrapMap) {
            var map = wsListenerWrapMap.get(this);
            if (map && map.has(listener)) {
              var wrapped = map.get(listener);
              map.delete(listener);
              return prevRemEvt.call(this, type, wrapped, options);
            }
          }
          return prevRemEvt.call(this, type, listener, options);
        };

        var prevOnMsgDesc = Object.getOwnPropertyDescriptor(WS.prototype, 'onmessage');
        if (prevOnMsgDesc && typeof prevOnMsgDesc.set === 'function') {
          var rawOnMsgMap = typeof WeakMap === 'function' ? new WeakMap() : null;
          Object.defineProperty(WS.prototype, 'onmessage', {
            configurable: true,
            enumerable: true,
            get: function () {
              if (rawOnMsgMap && rawOnMsgMap.has(this)) return rawOnMsgMap.get(this);
              return prevOnMsgDesc.get ? prevOnMsgDesc.get.call(this) : null;
            },
            set: function (fn) {
              if (typeof fn !== 'function' || !isConnectWs(this)) {
                if (rawOnMsgMap) rawOnMsgMap.delete(this);
                return prevOnMsgDesc.set.call(this, fn);
              }
              if (wsHasCsListener) wsHasCsListener.add(this);
              if (rawOnMsgMap) rawOnMsgMap.set(this, fn);
              var wsSelf = this;
              var wrapped = function agyCsOnMsg(ev) {
                if (handleIncomingWsEvent(wsSelf, ev)) return;
                return fn.call(this, ev);
              };
              return prevOnMsgDesc.set.call(this, wrapped);
            },
          });
        }

        WS.prototype.send = function agyCsWsSend(data) {
          try {
            if (typeof data === 'string' && isConnectWs(this)) {
              if (this.readyState === 1) activeConnectWs = this;
              ensurePassiveWsBound(this);
              if (data.indexOf('"start"') !== -1 && data.indexOf('"procedure"') !== -1) {
                var startMsg = JSON.parse(data);
                if (startMsg && startMsg.type === 'start' && typeof startMsg.procedure === 'string' && startMsg.streamId) {
                  var sidStr = String(startMsg.streamId);
                  if (sidStr.indexOf('agy-cs-q-') !== 0 && startMsg.headers && typeof startMsg.headers === 'object') {
                    captureWsStartHeaders(startMsg.headers);
                  }
                  if (startMsg.procedure.indexOf('/GetMendelFlags') !== -1) {
                    if (mendelWsSids.size > 32) mendelWsSids.clear();
                    mendelWsSids.add(sidStr);
                  } else if (startMsg.procedure.indexOf('/RetrieveUserQuotaSummary') !== -1 && sidStr.indexOf('agy-cs-q-') !== 0) {
                    if (quotaWsSids.size > 32) quotaWsSids.clear();
                    quotaWsSids.add(sidStr);
                    if (startMsg.payload && typeof startMsg.payload === 'object' && startMsg.payload.request && typeof startMsg.payload.request === 'object') {
                      lastQuotaReqExtra = { request: startMsg.payload.request };
                    }
                  }
                }
              }
            }
          } catch (_) {}
          return origWsSend.call(this, data);
        };

        WS.prototype.__agyCsBridgePatched = true;
      }
    } catch (_) {}

    function getCapturedCsrfToken() {
      try {
        if (lastWsAuthHeaders) {
          var ks = Object.keys(lastWsAuthHeaders);
          for (var i = 0; i < ks.length; i += 1) {
            if (ks[i].toLowerCase() === 'x-codeium-csrf-token' && Array.isArray(lastWsAuthHeaders[ks[i]]) && lastWsAuthHeaders[ks[i]][0]) {
              return String(lastWsAuthHeaders[ks[i]][0]);
            }
          }
        }
        if (lsFetchAuth && lsFetchAuth.headers) {
          var fks = Object.keys(lsFetchAuth.headers);
          for (var j = 0; j < fks.length; j += 1) {
            if (fks[j].toLowerCase() === 'x-codeium-csrf-token' && lsFetchAuth.headers[fks[j]]) {
              return String(lsFetchAuth.headers[fks[j]]);
            }
          }
        }
      } catch (_) {}
      return '';
    }

    function forceRefreshViaFetch(bodyObj, locale) {
      var csrfTok = getCapturedCsrfToken();
      if (!origFetch || (!lsFetchAuth && !csrfTok)) return Promise.resolve(false);
      var baseOrigin = (lsFetchAuth && lsFetchAuth.origin) || (window.location && window.location.origin) || '';
      var url = baseOrigin + QUOTA_PROC;
      var headers = Object.assign({}, lsFetchAuth ? lsFetchAuth.headers : {}, {
        'content-type': 'application/json',
        'connect-protocol-version': '1',
      });
      if (csrfTok && !headers['x-codeium-csrf-token']) {
        headers['x-codeium-csrf-token'] = csrfTok;
      }
      return origFetch(url, {
        method: 'POST',
        headers: headers,
        credentials: (lsFetchAuth && lsFetchAuth.credentials) || 'same-origin',
        body: JSON.stringify(bodyObj),
      }).then(function (res) {
        return decodeResponseJson(res).then(function (parsed) {
          if (!parsed) return false;
          return emitQuotaSummaryIfValid(parsed, locale);
        });
      }).catch(function () { return false; });
    }

    function forceRefreshViaWs(bodyObj, locale) {
      if (!origWsSend || !activeConnectWs || activeConnectWs.readyState !== 1) {
        return Promise.resolve(false);
      }
      // Match MTb.unary wire frame 1:1 (requires stream:false and headers with x-codeium-csrf-token!)
      var hdrs = Object.assign({}, lastWsAuthHeaders || {});
      var csrfTok = getCapturedCsrfToken();
      if (csrfTok && !hdrs['x-codeium-csrf-token']) {
        hdrs['x-codeium-csrf-token'] = [csrfTok];
      }
      if (!hdrs['x-codeium-csrf-token']) {
        return Promise.resolve(false);
      }
      hdrs['Content-Type'] = ['application/json'];
      ensurePassiveWsBound(activeConnectWs);

      return new Promise(function (resolve) {
        try {
          var sid = 'agy-cs-q-' + Date.now() + '-' + (++wsSeq);
          var timer = origSetTimeout ? origSetTimeout(function () {
            var p = syntheticWsPending.get(sid);
            syntheticWsPending.delete(sid);
            resolve(Boolean(p && p.gotData));
          }, 6000) : 0;
          syntheticWsPending.set(sid, { resolve: resolve, timer: timer, locale: locale, gotData: false });
          origWsSend.call(activeConnectWs, JSON.stringify({
            streamId: sid,
            type: 'start',
            procedure: QUOTA_PROC,
            stream: false,
            headers: hdrs,
            payload: bodyObj,
          }));
        } catch (_) {
          resolve(false);
        }
      });
    }

    function runForceQuotaRefresh(locale) {
      if (quotaRefreshInflight) return quotaRefreshInflight;
      var bodyObj = Object.assign({}, lastQuotaReqExtra || {}, { forceRefresh: true });
      quotaRefreshInflight = forceRefreshViaWs(bodyObj, locale)
        .then(function (ok) {
          if (ok) return true;
          return forceRefreshViaFetch(bodyObj, locale);
        })
        .catch(function () { return false; })
        .then(function (ok) {
          quotaRefreshInflight = null;
          postToPreload('quota-refresh-done', { ok: Boolean(ok) });
          return ok;
        });
      return quotaRefreshInflight;
    }

    function getReactFiberMainWorld(el) {
      if (!el) return null;
      try {
        var keys = Object.keys(el);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          if (k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0) {
            return el[k] || null;
          }
        }
      } catch (_) {}
      return null;
    }

    function resolveSubagentModelMainWorld(footer) {
      var isSubagent = false;
      var fallbackLabel = '';
      var provider = null;
      var clientModelConfigs = null;
      try {
        var fib = getReactFiberMainWorld(footer);
        var hops = 0;
        while (fib && hops < 85) {
          var p = fib.memoizedProps;
          if (p && typeof p === 'object') {
            if (typeof p.isSubagent === 'boolean' && p.isSubagent) isSubagent = true;
            if (!fallbackLabel && p.currentModelConfig && typeof p.currentModelConfig.label === 'string' && p.currentModelConfig.label.trim()) {
              fallbackLabel = p.currentModelConfig.label.trim();
            }
            if (!provider && p.cascadeContext && p.cascadeContext.state && p.cascadeContext.state.agentStateProvider) {
              provider = p.cascadeContext.state.agentStateProvider;
            }
            if (!provider && p.value && typeof p.value === 'object' && p.value.cascadeContext && p.value.cascadeContext.state && p.value.cascadeContext.state.agentStateProvider) {
              provider = p.value.cascadeContext.state.agentStateProvider;
            }
            if (!clientModelConfigs && p.userStatus && p.userStatus.cascadeModelConfigData && Array.isArray(p.userStatus.cascadeModelConfigData.clientModelConfigs)) {
              clientModelConfigs = p.userStatus.cascadeModelConfigData.clientModelConfigs;
            }
            if (!clientModelConfigs && p.value && typeof p.value === 'object') {
              if (p.value.userStatus && p.value.userStatus.cascadeModelConfigData && Array.isArray(p.value.userStatus.cascadeModelConfigData.clientModelConfigs)) {
                clientModelConfigs = p.value.userStatus.cascadeModelConfigData.clientModelConfigs;
              } else if (p.value.store && typeof p.value.store.getState === 'function') {
                var st1 = p.value.store.getState();
                if (st1 && st1.userStatus && st1.userStatus.cascadeModelConfigData && Array.isArray(st1.userStatus.cascadeModelConfigData.clientModelConfigs)) {
                  clientModelConfigs = st1.userStatus.cascadeModelConfigData.clientModelConfigs;
                }
              }
            }
            if (!clientModelConfigs && p.store && typeof p.store.getState === 'function') {
              var st2 = p.store.getState();
              if (st2 && st2.userStatus && st2.userStatus.cascadeModelConfigData && Array.isArray(st2.userStatus.cascadeModelConfigData.clientModelConfigs)) {
                clientModelConfigs = st2.userStatus.cascadeModelConfigData.clientModelConfigs;
              }
            }
          }
          // Fallback: scan hook chain for agentStateProvider (from QJ(cascadeId) on AgentInputBox)
          if (!provider && fib.memoizedState && hops < 16) {
            var h = fib.memoizedState;
            var hc = 0;
            while (h && hc < 40) {
              var ms = h.memoizedState;
              if (ms && typeof ms === 'object') {
                if (typeof ms.getState === 'function') {
                  try {
                    var hs = ms.getState();
                    if (hs && hs.trajectorySlice && Array.isArray(hs.trajectorySlice.generatorMetadatasInSlice)) {
                      provider = ms;
                      break;
                    }
                  } catch (_) {}
                } else if (ms.value && typeof ms.value === 'object' && typeof ms.value.getState === 'function') {
                  try {
                    var hs2 = ms.value.getState();
                    if (hs2 && hs2.trajectorySlice && Array.isArray(hs2.trajectorySlice.generatorMetadatasInSlice)) {
                      provider = ms.value;
                      break;
                    }
                  } catch (_) {}
                }
              }
              h = h.next;
              hc++;
            }
          }
          fib = fib.return;
          hops++;
        }
      } catch (_) {}

      var resolvedLabel = '';
      try {
        var st = provider && typeof provider.getState === 'function' ? provider.getState() : null;
        var metas = st && st.trajectorySlice && Array.isArray(st.trajectorySlice.generatorMetadatasInSlice)
          ? st.trajectorySlice.generatorMetadatasInSlice
          : null;
        if (metas && metas.length > 0) {
          var picked = null;
          for (var i = metas.length - 1; i >= 0; i--) {
            var m = metas[i];
            var pc = m && m.plannerConfig;
            var cm = m && m.metadata && m.metadata.case === 'chatModel' ? m.metadata.value && m.metadata.value.model : undefined;
            if ((pc && pc.planModel !== undefined && pc.planModel !== 0) || (pc && pc.requestedModel !== undefined) || (pc && pc.modelName) || (cm !== undefined && cm !== 0)) {
              picked = m;
              break;
            }
          }
          if (!picked) picked = metas[metas.length - 1];
          if (picked) {
            var pc2 = picked.plannerConfig || {};
            var rawName = typeof pc2.modelName === 'string' ? pc2.modelName.trim() : '';
            var chatModel = picked.metadata && picked.metadata.case === 'chatModel' && picked.metadata.value && picked.metadata.value.model > 0
              ? picked.metadata.value.model
              : undefined;
            var planModel = (pc2.planModel !== undefined && pc2.planModel > 0) ? pc2.planModel : chatModel;
            var reqModel = pc2.requestedModel;
            if (clientModelConfigs && clientModelConfigs.length > 0) {
              var matched = null;
              if (planModel !== undefined) {
                for (var ci1 = 0; ci1 < clientModelConfigs.length; ci1++) {
                  var k1 = clientModelConfigs[ci1];
                  var moa1 = k1 && k1.modelOrAlias;
                  if (moa1 && moa1.choice && moa1.choice.case === 'model' && moa1.choice.value === planModel) {
                    matched = k1;
                    break;
                  }
                }
              }
              if (!matched && reqModel && reqModel.choice && reqModel.choice.value) {
                for (var ci2 = 0; ci2 < clientModelConfigs.length; ci2++) {
                  var k2 = clientModelConfigs[ci2];
                  var moa2 = k2 && k2.modelOrAlias;
                  if (moa2 && moa2.choice && reqModel.choice.case === moa2.choice.case && reqModel.choice.value === moa2.choice.value) {
                    matched = k2;
                    break;
                  }
                }
              }
              if (!matched && rawName) {
                for (var ci3 = 0; ci3 < clientModelConfigs.length; ci3++) {
                  var k3 = clientModelConfigs[ci3];
                  if (k3 && (k3.modelId === rawName || k3.modelName === rawName)) {
                    matched = k3;
                    break;
                  }
                }
              }
              if (matched && typeof matched.label === 'string' && matched.label.trim()) {
                resolvedLabel = matched.label.trim();
              }
            }
            if (!resolvedLabel && rawName && !/^MODEL_PLACEHOLDER_/i.test(rawName)) {
              resolvedLabel = rawName;
            }
          }
        }
      } catch (_) {}

      return {
        isSubagent: isSubagent,
        label: resolvedLabel || fallbackLabel || '',
      };
    }

    function syncMainWorldSubagentModels() {
      try {
        var footers = document.querySelectorAll('.agy-composer-footer');
        for (var i = 0; i < footers.length; i++) {
          var f = footers[i];
          if (!f) continue;
          if (f.querySelector('[data-testid="model-selector-trigger"]')) {
            if (f.hasAttribute('data-agy-subagent-model-label')) f.removeAttribute('data-agy-subagent-model-label');
            if (f.hasAttribute('data-agy-is-subagent')) f.removeAttribute('data-agy-is-subagent');
            continue;
          }
          var info = resolveSubagentModelMainWorld(f);
          if (info.isSubagent) {
            if (f.getAttribute('data-agy-is-subagent') !== '1') f.setAttribute('data-agy-is-subagent', '1');
            if (info.label) {
              if (f.getAttribute('data-agy-subagent-model-label') !== info.label) {
                f.setAttribute('data-agy-subagent-model-label', info.label);
              }
            } else if (f.hasAttribute('data-agy-subagent-model-label')) {
              f.removeAttribute('data-agy-subagent-model-label');
            }
          } else {
            if (f.hasAttribute('data-agy-is-subagent')) f.removeAttribute('data-agy-is-subagent');
            if (f.hasAttribute('data-agy-subagent-model-label')) f.removeAttribute('data-agy-subagent-model-label');
          }
        }
      } catch (_) {}
    }

    if (typeof window.setInterval === 'function') {
      window.setInterval(function () {
        if (!document.hidden) syncMainWorldSubagentModels();
      }, 1500);
    }

    window.addEventListener('message', function (ev) {
      if (!ev || ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
      if (ev.data.__agyCsBridge === 'force-refresh-quota') {
        var p = ev.data.payload && typeof ev.data.payload === 'object' ? ev.data.payload : {};
        runForceQuotaRefresh(p.locale || getUiLocaleHint());
      } else if (ev.data.__agyCsBridge === 'sync-subagent-models') {
        syncMainWorldSubagentModels();
      }
    });
  }

  let mainWorldBridgeInjected = false;
  function installMainWorldBridge() {
    if (mainWorldBridgeInjected || window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    mainWorldBridgeInjected = true;
    try {
      const wf = getWebFrame();
      if (wf && typeof wf.executeJavaScript === 'function') {
        const src = '(' + agyCsMainWorldBridge.toString() + ')();';
        const p = wf.executeJavaScript(src, false);
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) {}
  }

  // Install main-world bridge immediately at preload load time (before page scripts boot!)
  installMainWorldBridge();

  function buildReplyChimeSamples(sampleRate) {
    const sr = Math.max(22050, Math.round(sampleRate || 44100));
    const duration = 0.54;
    const len = Math.floor(sr * duration);
    const out = new Float32Array(len);
    const masterGain = 0.215;
    const notes = [
      { start: 0.000, freq: 659.25, amp: 0.52, tau: 0.094, h2: 0.155, h2Tau: 0.038, h3: 0.025, h3Tau: 0.018 },
      { start: 0.086, freq: 880.00, amp: 0.68, tau: 0.142, h2: 0.135, h2Tau: 0.042, h3: 0.020, h3Tau: 0.018 },
    ];
    const attackSec = 0.0065;
    const tailFadeSec = 0.045;
    const tailFadeStart = duration - tailFadeSec;
    const TWO_PI = Math.PI * 2;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      let sample = 0;
      for (let n = 0; n < notes.length; n++) {
        const nt = notes[n];
        const dt = t - nt.start;
        if (dt < 0) continue;
        const atk = dt < attackSec ? 0.5 * (1 - Math.cos((Math.PI * dt) / attackSec)) : 1;
        const env = atk * Math.exp(-dt / nt.tau);
        const w = TWO_PI * nt.freq * dt;
        const tone =
          Math.sin(w) +
          nt.h2 * Math.exp(-dt / nt.h2Tau) * Math.sin(w * 2) +
          nt.h3 * Math.exp(-dt / nt.h3Tau) * Math.sin(w * 3);
        sample += nt.amp * env * tone;
      }
      if (t > tailFadeStart) {
        const u = Math.min(1, (t - tailFadeStart) / tailFadeSec);
        sample *= 0.5 * (1 + Math.cos(Math.PI * u));
      }
      out[i] = Math.max(-0.95, Math.min(0.95, sample * masterGain));
    }
    return { samples: out, sampleRate: sr };
  }

  function buildReplyChimeWavUrl() {
    if (chimeWavUrl) return chimeWavUrl;
    try {
      const built = buildReplyChimeSamples(44100);
      const samples = built.samples;
      const sr = built.sampleRate;
      const dataBytes = samples.length * 2;
      const buf = new ArrayBuffer(44 + dataBytes);
      const view = new DataView(buf);
      const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataBytes, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, sr, true);
      view.setUint32(28, sr * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataBytes, true);
      let pos = 44;
      for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(pos, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
        pos += 2;
      }
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 4096) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + 4096)));
      }
      chimeWavUrl = 'data:audio/wav;base64,' + window.btoa(bin);
      return chimeWavUrl;
    } catch (_) {
      return '';
    }
  }

  function ensureChimeAudioCtx() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!chimeAudioCtx || chimeAudioCtx.state === 'closed') {
        chimeAudioCtx = new AudioCtx();
        chimeAudioBuf = null;
      }
      return chimeAudioCtx;
    } catch (_) {
      return null;
    }
  }

  function unlockReplyChimeAudio() {
    if (chimeUnlocked) return;
    chimeUnlocked = true;
    try {
      const ac = ensureChimeAudioCtx();
      if (!ac) return;
      const playSilentAndSuspend = () => {
        try {
          const b = ac.createBuffer(1, 1, ac.sampleRate || 44100);
          const src = ac.createBufferSource();
          src.buffer = b;
          src.connect(ac.destination);
          src.start(0);
          window.setTimeout(() => {
            try {
              if (chimeAudioCtx && chimeAudioCtx.state === 'running' && Date.now() - lastChimePlayedAt > 900) {
                void chimeAudioCtx.suspend().catch(() => {});
              }
            } catch (_) {}
          }, 80);
        } catch (_) {}
      };
      if (ac.state === 'suspended' && typeof ac.resume === 'function') {
        void ac.resume().then(playSilentAndSuspend).catch(() => {});
      } else {
        playSilentAndSuspend();
      }
    } catch (_) {}
  }

  function playReplyChimeFallbackAudio() {
    try {
      const url = buildReplyChimeWavUrl();
      if (!url || typeof window.Audio !== 'function') return false;
      const el = new window.Audio(url);
      el.volume = 1;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch (_) {
      return false;
    }
  }

  function playReplyChime(source) {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) return false;
    try {
      if (!document.hidden && typeof document.hasFocus === 'function' && document.hasFocus()) {
        return false;
      }
      const now = Date.now();
      const cooldown = source === 'dom' ? 6500 : REPLY_CHIME_COOLDOWN_MS;
      if (now - lastChimePlayedAt < cooldown) return false;
      lastChimePlayedAt = now;

      const ac = ensureChimeAudioCtx();
      if (ac) {
        const triggerBuffer = () => {
          try {
            if (!chimeAudioBuf || chimeAudioBuf.sampleRate !== ac.sampleRate) {
              const built = buildReplyChimeSamples(ac.sampleRate || 44100);
              const ab = ac.createBuffer(1, built.samples.length, built.sampleRate);
              ab.getChannelData(0).set(built.samples);
              chimeAudioBuf = ab;
            }
            const src = ac.createBufferSource();
            src.buffer = chimeAudioBuf;
            src.connect(ac.destination);
            src.start(0);
            if (chimeSuspendTimer) window.clearTimeout(chimeSuspendTimer);
            chimeSuspendTimer = window.setTimeout(() => {
              chimeSuspendTimer = 0;
              try {
                if (chimeAudioCtx && chimeAudioCtx.state === 'running') {
                  void chimeAudioCtx.suspend().catch(() => {});
                }
              } catch (_) {}
            }, 900);
          } catch (_) {
            playReplyChimeFallbackAudio();
          }
        };
        if (ac.state === 'suspended' && typeof ac.resume === 'function') {
          void ac.resume().then(triggerBuffer).catch(() => { playReplyChimeFallbackAudio(); });
        } else {
          triggerBuffer();
        }
        return true;
      }
      return playReplyChimeFallbackAudio();
    } catch (_) {
      return false;
    }
  }

  function extractDomReplyVisibleLen(respEl) {
    if (!respEl || !respEl.querySelectorAll) return 0;
    try {
      const mdRoots = respEl.querySelectorAll('[data-markdown-root]');
      let raw = '';
      if (mdRoots && mdRoots.length > 0) {
        for (let i = 0; i < mdRoots.length; i++) {
          if (isInsideProtectedUi(mdRoots[i]) || !isElementVisible(mdRoots[i])) continue;
          raw += ' ' + (mdRoots[i].textContent || '');
        }
      } else {
        const blocks = respEl.querySelectorAll('p, li, blockquote, pre, td');
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i];
          if (isInsideProtectedUi(b) || !isElementVisible(b)) continue;
          if (b.closest && b.closest('[data-testid="thinking-collapsible-trigger"], [data-testid="worked-for-collapsible"]')) continue;
          raw += ' ' + (b.textContent || '');
        }
      }
      return raw.replace(/\s+/g, ' ').trim().length;
    } catch (_) {
      return 0;
    }
  }

  function tickDomReplyChimeFallback() {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    try {
      const firstUser = document.querySelector('[data-testid="user-message-content"]');
      const chatSig = (window.location ? (window.location.pathname + window.location.search + window.location.hash) : '') + '|' +
        (firstUser ? (firstUser.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) : '');
      if (chatSig !== domChimeChatSig) {
        domChimeChatSig = chatSig;
        domChimeWasGen = false;
        domChimeIdleTicks = 0;
        const existingResps = document.querySelectorAll('[data-testid="agent-response"]');
        domChimeLastRespEl = existingResps && existingResps.length ? existingResps[existingResps.length - 1] : null;
        return;
      }

      const genBtns = document.querySelectorAll('[data-testid="input-cancel-button"], [data-testid="cancel-invocation-button"], [data-testid="send-button-loading"], [data-testid="send-button-pending"]');
      let isGen = false;
      for (let i = 0; i < genBtns.length; i++) {
        if (!isInsideProtectedUi(genBtns[i]) && isElementVisible(genBtns[i])) {
          isGen = true;
          break;
        }
      }

      if (isGen) {
        domChimeWasGen = true;
        domChimeIdleTicks = 0;
        return;
      }

      if (!domChimeWasGen) return;
      domChimeIdleTicks += 1;
      if (domChimeIdleTicks < 2) return;

      domChimeWasGen = false;
      domChimeIdleTicks = 0;
      if (Date.now() - domChimeLastCancelAt < 4500) return;

      const resps = document.querySelectorAll('[data-testid="agent-response"]');
      let lastResp = null;
      for (let i = resps.length - 1; i >= 0; i--) {
        if (!isInsideProtectedUi(resps[i]) && isElementVisible(resps[i])) {
          lastResp = resps[i];
          break;
        }
      }
      if (!lastResp || lastResp === domChimeLastRespEl) return;
      const visLen = extractDomReplyVisibleLen(lastResp);
      domChimeLastRespEl = lastResp;
      if (visLen >= REPLY_CHIME_MIN_CHARS) {
        playReplyChime('dom');
      }
    } catch (_) {}
  }

  function initReplyChime() {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    try {
      window.addEventListener('pointerdown', (ev) => {
        unlockReplyChimeAudio();
        try {
          const t = ev && ev.target;
          if (t && t.closest && t.closest('[data-testid="input-cancel-button"], [data-testid="cancel-invocation-button"]')) {
            domChimeLastCancelAt = Date.now();
          }
        } catch (_) {}
      }, { capture: true, passive: true });
      window.addEventListener('keydown', () => unlockReplyChimeAudio(), { capture: true, passive: true, once: true });

      const ipc = getIpcRenderer();
      if (ipc && typeof ipc.on === 'function') {
        ipc.on('agy-custom-splash:reply-chime', () => {
          playReplyChime('main');
        });
      }
    } catch (_) {}
  }

  function applyPendingPresetIfAny() {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    try {
      const ipc = getIpcRenderer();
      if (!ipc || typeof ipc.invoke !== 'function') return;
      ipc.invoke('agy-custom-splash:consume-pending-preset').then((patch) => {
        if (patch && typeof patch === 'object') {
          return ipc.invoke('agy-studio:save-settings', patch).then(() => {
            try { ipc.invoke('agy-studio:sync-titlebar-overlay', { appearance: patch.appearance }).catch(() => {}); } catch (_) {}
            window.setTimeout(() => refreshState(), 250);
          });
        }
      }).catch(() => {});
    } catch (_) {}
  }

  // --- Minimalist Radial 5h Quota Ring & Claude-Code Style Context/Quota Hover Popover ---
  const QUOTA_RING_CIRC = 2 * Math.PI * 6.5;
  const QUOTA_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const QUOTA_POLL_MS = 15000;
  let quotaPopoverEl = null;
  let quotaActiveAnchor = null;
  let quotaHideTimer = 0;
  let quotaPollTimer = 0;
  let quotaLastRpcReqAt = 0;
  let quotaDirectFreshAt = 0;
  let quotaRefreshPulseTimer = 0;
  let quotaIpcWired = false;
  let quotaSummaryState = null;
  let quotaContextCache = new Map(); // chatKey -> { usedTokens, maxTokens, pct, model, exact, updatedAt }
  let quotaLastObservedChatKey = '';

  function isQuotaUiRussian() {
    try {
      const lang = String(document.documentElement && document.documentElement.lang || '').toLowerCase();
      if (lang.startsWith('ru')) return true;
      const sample = document.querySelector('[data-testid="new-conversation-button"], [data-testid="settings-button"], [data-rudex-theme-composer="1"]');
      if (sample && /[а-яё]/i.test(sample.textContent || '')) return true;
    } catch (_) {}
    return false;
  }

  function detectModelFamilyAndWindow(anchorBtn) {
    let rawLabel = '';
    let ctxWinAttr = '';
    try {
      const scope = anchorBtn && anchorBtn.parentElement ? anchorBtn.parentElement : document;
      const trig = (scope.querySelector && scope.querySelector('[data-testid="model-selector-trigger"]')) ||
        document.querySelector('[data-testid="model-selector-trigger"]');
      if (trig) {
        rawLabel = String(trig.getAttribute('data-model-label') || trig.textContent || '').trim();
        ctxWinAttr = String(trig.getAttribute('data-context-window') || '').trim();
      }
    } catch (_) {}
    const low = (rawLabel + ' ' + ctxWinAttr).toLowerCase();
    const isClaudeGpt = /(?:claude|opus|sonnet|haiku|gpt|codex|openai|\bo[134](?:\b|-))/i.test(rawLabel);
    const family = isClaudeGpt ? 'claudeGpt' : 'gemini';

    let maxTokens = isClaudeGpt ? 200000 : 1000000;
    const mMatch = /\b([12])\s*m\b/i.exec(low);
    const kMatch = /\b(\d{2,4})\s*k\b/i.exec(low);
    const numAttr = /^\d{5,8}$/.test(ctxWinAttr) ? parseInt(ctxWinAttr, 10) : 0;
    if (numAttr >= 16000) {
      maxTokens = numAttr;
    } else if (mMatch) {
      maxTokens = parseInt(mMatch[1], 10) * 1000000;
    } else if (kMatch) {
      const kv = parseInt(kMatch[1], 10);
      if (kv >= 32 && kv <= 4096) maxTokens = kv * 1000;
    } else if (/gemini/.test(low)) {
      maxTokens = /1\.5\s*pro/.test(low) ? 2000000 : 1000000;
    } else if (/gpt-?4\.1/.test(low)) {
      maxTokens = 1000000;
    } else if (/gpt-?5|codex/.test(low)) {
      maxTokens = 400000;
    } else if (/grok/.test(low)) {
      maxTokens = 256000;
    } else if (/gpt-?4|chatgpt|deepseek|qwen|llama|mistral/.test(low)) {
      maxTokens = 128000;
    }
    return { family, rawLabel, maxTokens };
  }

  function resolveChatKeyForAnchor(anchorBtn) {
    try {
      if (anchorBtn && anchorBtn.closest) {
        const view = anchorBtn.closest('[data-testid="conversation-view"], [data-cascade-id]');
        const cid = view && view.getAttribute('data-cascade-id');
        if (cid && QUOTA_UUID_RE.test(cid)) return cid.toLowerCase();
      }
      const pn = String(window.location && window.location.pathname || '');
      const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(pn);
      if (m) return m[1].toLowerCase();
    } catch (_) {}
    return '__new__';
  }

  function formatCompactTok(n) {
    const v = Math.max(0, Math.round(Number(n) || 0));
    if (v >= 1000000) {
      const m = v / 1000000;
      const s = m >= 10 ? String(Math.round(m)) : m.toFixed(1).replace(/\.0$/, '');
      return s + 'M';
    }
    if (v >= 1000) {
      const k = v / 1000;
      const s = k >= 100 ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, '');
      return s + 'K';
    }
    return String(v);
  }

  function quotaRemColor(remPct, isLight) {
    if (remPct === null || !Number.isFinite(remPct)) {
      return isLight ? 'rgba(38, 42, 52, 0.34)' : 'rgba(232, 234, 240, 0.34)';
    }
    if (remPct < 20) return isLight ? '#d14348' : '#e06c75';
    if (remPct < 50) return isLight ? '#c97e1c' : '#e6ae59';
    return isLight ? 'rgba(34, 38, 46, 0.82)' : 'rgba(232, 234, 240, 0.86)';
  }

  function contextUsedColor(usedPct, isLight) {
    if (usedPct >= 85) return isLight ? '#d14348' : '#e06c75';
    if (usedPct >= 65) return isLight ? '#c97e1c' : '#e6ae59';
    return isLight ? 'rgba(34, 38, 46, 0.78)' : 'rgba(232, 234, 240, 0.82)';
  }

  function getFamilyQuotaData(family) {
    const fams = quotaSummaryState && quotaSummaryState.families;
    const raw = (fams && (fams[family] || fams.gemini || fams.claudeGpt)) || null;
    if (!raw || typeof raw !== 'object') {
      return { fiveHourRem: null, weeklyRem: null, fiveHourReset: '', weeklyReset: '' };
    }
    const fiveHourRem = typeof raw.fiveHourRem === 'number' && Number.isFinite(raw.fiveHourRem)
      ? clamp(Math.round(raw.fiveHourRem), 0, 100)
      : null;
    const weeklyRem = typeof raw.weeklyRem === 'number' && Number.isFinite(raw.weeklyRem)
      ? clamp(Math.round(raw.weeklyRem), 0, 100)
      : null;
    return {
      fiveHourRem,
      weeklyRem,
      fiveHourReset: typeof raw.fiveHourReset === 'string' ? raw.fiveHourReset.trim() : '',
      weeklyReset: typeof raw.weeklyReset === 'string' ? raw.weeklyReset.trim() : '',
    };
  }

  function updateSingleQuotaRing(btn) {
    if (!btn) return;
    const info = detectModelFamilyAndWindow(btn);
    const q = getFamilyQuotaData(info.family);
    const arc = btn.querySelector('.agy-quota-ring-arc');
    if (!arc) return;
    const frac = q.fiveHourRem !== null ? clamp(q.fiveHourRem / 100, 0, 1) : 0;
    const offset = q.fiveHourRem !== null ? QUOTA_RING_CIRC * (1 - frac) : QUOTA_RING_CIRC;
    arc.setAttribute('stroke-dasharray', QUOTA_RING_CIRC.toFixed(2));
    arc.setAttribute('stroke-dashoffset', offset.toFixed(2));
    arc.style.stroke = quotaRemColor(q.fiveHourRem, isLightMode);
    const isRu = isQuotaUiRussian();
    const label = q.fiveHourRem !== null
      ? (isRu ? `Лимит 5ч: ${q.fiveHourRem}%` : `5h limit: ${q.fiveHourRem}%`)
      : (isRu ? 'Лимиты и контекст' : 'Limits & context');
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
  }

  function updateAllQuotaRings() {
    try {
      const btns = document.querySelectorAll('.agy-quota-ring-btn');
      for (let i = 0; i < btns.length; i++) {
        updateSingleQuotaRing(btns[i]);
      }
      if (quotaPopoverEl && quotaPopoverEl.getAttribute('data-open') === '1' && quotaActiveAnchor && document.body.contains(quotaActiveAnchor)) {
        renderQuotaPopoverContent(quotaActiveAnchor);
      }
    } catch (_) {}
  }

  function ensureQuotaPopover() {
    if (quotaPopoverEl && document.body && document.body.contains(quotaPopoverEl)) return quotaPopoverEl;
    if (!document.body) return null;
    quotaPopoverEl = document.createElement('div');
    quotaPopoverEl.id = 'agy-quota-ring-popover';
    quotaPopoverEl.setAttribute('data-rudex-ignore', '1');
    quotaPopoverEl.setAttribute('role', 'tooltip');
    quotaPopoverEl.addEventListener('pointerenter', () => {
      if (quotaHideTimer) { window.clearTimeout(quotaHideTimer); quotaHideTimer = 0; }
    });
    quotaPopoverEl.addEventListener('pointerleave', () => {
      scheduleHideQuotaPopover(140);
    });
    document.body.appendChild(quotaPopoverEl);
    return quotaPopoverEl;
  }

  function escQHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderQuotaPopoverContent(anchorBtn) {
    const pop = ensureQuotaPopover();
    if (!pop || !anchorBtn) return;
    const isRu = isQuotaUiRussian();
    const info = detectModelFamilyAndWindow(anchorBtn);
    const chatKey = resolveChatKeyForAnchor(anchorBtn);
    const q = getFamilyQuotaData(info.family);

    // Context usage: prefer exact turn metrics for this chatKey, fallback to native indicator aria-label, 0 on new chat
    let usedTokens = 0;
    let maxTokens = info.maxTokens;
    let ctxPct = 0;
    const cachedCtx = chatKey !== '__new__' ? quotaContextCache.get(chatKey) : null;
    if (cachedCtx && cachedCtx.usedTokens > 0) {
      usedTokens = cachedCtx.usedTokens;
      ctxPct = clamp((usedTokens / Math.max(1000, maxTokens)) * 100, 0, 100);
    } else if (chatKey !== '__new__') {
      try {
        const scope = anchorBtn.closest('[data-testid="conversation-view"]') || document;
        const nativeInd = scope.querySelector('[data-testid="context-usage-indicator"]');
        const al = nativeInd && nativeInd.getAttribute('aria-label');
        const pm = al && /(\d{1,3})\s*%/.exec(al);
        if (pm) {
          ctxPct = clamp(parseInt(pm[1], 10), 0, 100);
          usedTokens = Math.round((ctxPct / 100) * maxTokens);
        }
      } catch (_) {}
    }
    const ctxPctDisp = ctxPct > 0 && ctxPct < 1 ? '<1%' : `${Math.round(ctxPct)}%`;
    const ctxColor = contextUsedColor(ctxPct, isLightMode);

    const famLabel = info.family === 'claudeGpt' ? 'Claude / GPT' : 'Gemini';
    const rem5 = q.fiveHourRem;
    const remW = q.weeklyRem;
    const col5 = quotaRemColor(rem5, isLightMode);
    const colW = quotaRemColor(remW, isLightMode);

    const reset5Text = q.fiveHourReset
      ? (isRu ? `Сброс через ${q.fiveHourReset}` : `Resets in ${q.fiveHourReset}`)
      : (rem5 === 100 ? (isRu ? 'Полный запас' : 'Full capacity') : (isRu ? 'Нет данных о сбросе' : 'Reset time pending'));
    const resetWText = q.weeklyReset
      ? (isRu ? `Сброс через ${q.weeklyReset}` : `Resets in ${q.weeklyReset}`)
      : (remW === 100 ? (isRu ? 'Полный запас' : 'Full capacity') : (isRu ? 'Нет данных о сбросе' : 'Reset time pending'));

    pop.innerHTML =
      '<div class="agy-qp-sec">' +
        '<div class="agy-qp-row">' +
          '<span class="agy-qp-lbl">' + (isRu ? 'Контекст' : 'Context') + '</span>' +
          '<span class="agy-qp-val">' + escQHtml(ctxPctDisp) + ' <span class="agy-qp-muted">· ' + escQHtml(formatCompactTok(usedTokens)) + ' / ' + escQHtml(formatCompactTok(maxTokens)) + '</span></span>' +
        '</div>' +
        '<div class="agy-qp-track"><div class="agy-qp-fill" style="width:' + ctxPct.toFixed(1) + '%;background:' + ctxColor + '"></div></div>' +
      '</div>' +
      '<div class="agy-qp-sep"></div>' +
      '<div class="agy-qp-sec">' +
        '<div class="agy-qp-row">' +
          '<span class="agy-qp-lbl">' + (isRu ? 'Лимит 5 ч' : '5-hour limit') + '<span class="agy-qp-tag">' + escQHtml(famLabel) + '</span></span>' +
          '<span class="agy-qp-val">' + (rem5 !== null ? (rem5 + '%') : '—') + '</span>' +
        '</div>' +
        '<div class="agy-qp-track"><div class="agy-qp-fill" style="width:' + (rem5 !== null ? rem5 : 0) + '%;background:' + col5 + '"></div></div>' +
        '<div class="agy-qp-sub"><span>' + escQHtml(reset5Text) + '</span></div>' +
      '</div>' +
      '<div class="agy-qp-gap"></div>' +
      '<div class="agy-qp-sec">' +
        '<div class="agy-qp-row">' +
          '<span class="agy-qp-lbl">' + (isRu ? 'Недельный' : 'Weekly limit') + '</span>' +
          '<span class="agy-qp-val">' + (remW !== null ? (remW + '%') : '—') + '</span>' +
        '</div>' +
        '<div class="agy-qp-track"><div class="agy-qp-fill" style="width:' + (remW !== null ? remW : 0) + '%;background:' + colW + '"></div></div>' +
        '<div class="agy-qp-sub"><span>' + escQHtml(resetWText) + '</span></div>' +
      '</div>';
  }

  function positionQuotaPopover(anchorBtn) {
    const pop = ensureQuotaPopover();
    if (!pop || !anchorBtn) return;
    const ar = anchorBtn.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const popW = pop.offsetWidth || 256;
    const popH = pop.offsetHeight || 164;
    let left = Math.round(ar.left + ar.width * 0.5 - popW * 0.5);
    left = clamp(left, 10, Math.max(10, vw - popW - 10));
    let top = Math.round(ar.top - popH - 9);
    if (top < 10) top = Math.round(ar.bottom + 9);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function showQuotaPopover(anchorBtn) {
    if (quotaHideTimer) { window.clearTimeout(quotaHideTimer); quotaHideTimer = 0; }
    quotaActiveAnchor = anchorBtn;
    const pop = ensureQuotaPopover();
    if (!pop) return;
    renderQuotaPopoverContent(anchorBtn);
    positionQuotaPopover(anchorBtn);
    pop.setAttribute('data-open', '1');
    refreshQuotaAndContext(true, anchorBtn);
  }

  function scheduleHideQuotaPopover(delayMs) {
    if (quotaHideTimer) window.clearTimeout(quotaHideTimer);
    quotaHideTimer = window.setTimeout(() => {
      quotaHideTimer = 0;
      if (quotaPopoverEl) quotaPopoverEl.removeAttribute('data-open');
      quotaActiveAnchor = null;
    }, delayMs || 140);
  }

  function setQuotaRingRefreshing(active) {
    try {
      if (quotaRefreshPulseTimer) {
        window.clearTimeout(quotaRefreshPulseTimer);
        quotaRefreshPulseTimer = 0;
      }
      const btns = document.querySelectorAll('.agy-quota-ring-btn');
      for (let i = 0; i < btns.length; i++) {
        if (active) btns[i].setAttribute('data-refreshing', '1');
        else btns[i].removeAttribute('data-refreshing');
      }
      if (active) {
        quotaRefreshPulseTimer = window.setTimeout(() => {
          quotaRefreshPulseTimer = 0;
          setQuotaRingRefreshing(false);
        }, 4200);
      }
    } catch (_) {}
  }

  function applyDirectQuotaSummary(payload) {
    if (!payload || typeof payload !== 'object') return;
    const prevFams = (quotaSummaryState && quotaSummaryState.families) || {};
    const nextFams = {
      gemini: Object.assign({}, prevFams.gemini || {}),
      claudeGpt: Object.assign({}, prevFams.claudeGpt || {}),
    };
    let applied = false;
    for (const famId of ['gemini', 'claudeGpt']) {
      const src = payload[famId];
      if (!src || typeof src !== 'object') continue;
      if (typeof src.fiveHourRem === 'number' && Number.isFinite(src.fiveHourRem)) {
        nextFams[famId].fiveHourRem = clamp(Math.round(src.fiveHourRem), 0, 100);
        applied = true;
      }
      if (typeof src.weeklyRem === 'number' && Number.isFinite(src.weeklyRem)) {
        nextFams[famId].weeklyRem = clamp(Math.round(src.weeklyRem), 0, 100);
        applied = true;
      }
      if (typeof src.fiveHourReset === 'string') {
        nextFams[famId].fiveHourReset = src.fiveHourReset;
      }
      if (typeof src.weeklyReset === 'string') {
        nextFams[famId].weeklyReset = src.weeklyReset;
      }
    }
    if (!applied) return;
    quotaDirectFreshAt = Date.now();
    quotaSummaryState = Object.assign({}, quotaSummaryState || {}, {
      families: nextFams,
      updatedAt: quotaDirectFreshAt,
    });
    setQuotaRingRefreshing(false);
    updateAllQuotaRings();

    // Keep Rudex's quota store synchronized too when Rudex is installed
    try {
      const ipc = getIpcRenderer();
      if (ipc && typeof ipc.invoke === 'function') {
        ipc.invoke('agy-studio:sync-quota-snapshot', {
          gemini: payload.gemini || null,
          claudeGpt: payload.claudeGpt || null,
          isAuthoritative: Boolean(payload.isAuthoritative),
          activeChatKey: quotaLastObservedChatKey || '__new__',
          source: 'official-rpc',
        }).catch(() => {});
      }
    } catch (_) {}
  }

  function refreshQuotaAndContext(fromHover, anchorBtn) {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    if (!fromHover && document.hidden) return;
    const targetBtn = anchorBtn || quotaActiveAnchor || document.querySelector('.agy-quota-ring-btn');
    const chatKey = resolveChatKeyForAnchor(targetBtn);
    quotaLastObservedChatKey = chatKey;
    const now = Date.now();

    // Trigger live RetrieveUserQuotaSummary({ forceRefresh: true }) — identical to Settings -> Models Refresh button!
    // Cooldown: 1.2s on hover (prevents jiggle spam), 14s on 15s automatic poll.
    const minGap = fromHover ? 1200 : 14000;
    if (now - quotaLastRpcReqAt >= minGap) {
      quotaLastRpcReqAt = now;
      if (fromHover) setQuotaRingRefreshing(true);
      try {
        window.postMessage({
          __agyCsBridge: 'force-refresh-quota',
          payload: { ts: now, fromHover: Boolean(fromHover), locale: isQuotaUiRussian() ? 'ru' : 'en' },
        }, '*');
      } catch (_) {}
    }

    const ipc = getIpcRenderer();
    if (!ipc || typeof ipc.invoke !== 'function') {
      updateAllQuotaRings();
      return;
    }

    // Seed from Rudex cached store only before our first live forceRefresh succeeds (never clobber fresher direct data)
    if (!quotaDirectFreshAt) {
      ipc.invoke('agy-studio:get-quota-summary', {
        chatKey,
        forceFresh: true,
        lightweight: true,
      }).then((qs) => {
        if (!quotaDirectFreshAt && qs && typeof qs === 'object') {
          quotaSummaryState = qs;
          updateAllQuotaRings();
        }
      }).catch(() => {});
    }

    if (chatKey !== '__new__') {
      ipc.invoke('agy-studio:get-turn-metrics', { chatKey }).then((tm) => {
        if (tm && tm.ok && typeof tm.contextTokens === 'number' && Number.isFinite(tm.contextTokens)) {
          quotaContextCache.set(chatKey, {
            usedTokens: Math.max(0, Math.round(tm.contextTokens)),
            model: tm.model || '',
            exact: true,
            updatedAt: Date.now(),
          });
          if (quotaContextCache.size > 32) {
            const firstKey = quotaContextCache.keys().next().value;
            if (firstKey) quotaContextCache.delete(firstKey);
          }
          if (quotaPopoverEl && quotaPopoverEl.getAttribute('data-open') === '1' && quotaActiveAnchor) {
            renderQuotaPopoverContent(quotaActiveAnchor);
            positionQuotaPopover(quotaActiveAnchor);
          }
        }
      }).catch(() => {});
    }
  }

  function createQuotaRingButton() {
    const btn = document.createElement('span');
    btn.tabIndex = 0;
    btn.className = 'agy-quota-ring-btn';
    btn.setAttribute('data-rudex-ignore', '1');
    btn.setAttribute('data-testid', 'agy-quota-ring-btn');
    btn.setAttribute('aria-label', isQuotaUiRussian() ? 'Лимит 5ч' : '5h limit');
    btn.innerHTML =
      '<svg class="agy-quota-ring-svg" viewBox="0 0 18 18" aria-hidden="true">' +
        '<circle class="agy-quota-ring-track" cx="9" cy="9" r="6.5"></circle>' +
        '<circle class="agy-quota-ring-arc" cx="9" cy="9" r="6.5" stroke-dasharray="' + QUOTA_RING_CIRC.toFixed(2) + '" stroke-dashoffset="' + QUOTA_RING_CIRC.toFixed(2) + '"></circle>' +
      '</svg>';
    btn.addEventListener('pointerenter', () => showQuotaPopover(btn));
    btn.addEventListener('mouseenter', () => showQuotaPopover(btn));
    btn.addEventListener('pointerleave', () => scheduleHideQuotaPopover(150));
    btn.addEventListener('mouseleave', () => scheduleHideQuotaPopover(150));
    btn.addEventListener('focus', () => showQuotaPopover(btn));
    btn.addEventListener('blur', () => scheduleHideQuotaPopover(120));
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (quotaPopoverEl && quotaPopoverEl.getAttribute('data-open') === '1' && quotaActiveAnchor === btn) {
        scheduleHideQuotaPopover(10);
      } else {
        showQuotaPopover(btn);
      }
    });
    return btn;
  }

  function syncQuotaRingMounts() {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    try {
      const triggers = document.querySelectorAll('[data-testid="model-selector-trigger"]');
      let mountedAny = false;
      for (let i = 0; i < triggers.length; i++) {
        const trig = triggers[i];
        if (!trig || isInsideProtectedUi(trig) || !isElementVisible(trig)) continue;
        const toolbar = trig.closest('[data-rudex-comp-toolbar="1"]');
        const modelSlot = trig.closest('[data-rudex-comp-model="1"]') || trig;
        const hostParent = toolbar || modelSlot.parentElement;
        if (!hostParent) continue;

        let ringBtn = null;
        for (let c = 0; c < hostParent.children.length; c++) {
          if (hostParent.children[c].classList && hostParent.children[c].classList.contains('agy-quota-ring-btn')) {
            ringBtn = hostParent.children[c];
            break;
          }
        }
        if (!ringBtn) {
          ringBtn = createQuotaRingButton();
          const refNode = (modelSlot.parentElement === hostParent) ? modelSlot : null;
          hostParent.insertBefore(ringBtn, refNode);
        }
        updateSingleQuotaRing(ringBtn);
        mountedAny = true;
      }

      if (mountedAny) {
        const curKey = resolveChatKeyForAnchor(document.querySelector('.agy-quota-ring-btn'));
        if (curKey !== quotaLastObservedChatKey) {
          refreshQuotaAndContext(false);
        }
      }
    } catch (_) {}
  }

  function initQuotaRing() {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__ || quotaIpcWired) return;
    quotaIpcWired = true;
    installMainWorldBridge();

    window.addEventListener('message', (ev) => {
      if (!ev || ev.source !== window || !ev.data || typeof ev.data !== 'object') return;
      const kind = ev.data.__agyCsBridge;
      if (kind === 'quota-summary' && ev.data.payload && typeof ev.data.payload === 'object') {
        applyDirectQuotaSummary(ev.data.payload);
      } else if (kind === 'quota-refresh-done') {
        setQuotaRingRefreshing(false);
      }
    });

    try {
      const ipc = getIpcRenderer();
      if (ipc && typeof ipc.on === 'function') {
        ipc.on('agy-studio:quota-updated', (_ev, qs) => {
          if (qs && typeof qs === 'object') {
            if (!quotaDirectFreshAt || (Date.now() - quotaDirectFreshAt) > 120000) {
              quotaSummaryState = qs;
              updateAllQuotaRings();
            }
          }
        });
      }
    } catch (_) {}

    window.addEventListener('keydown', (ev) => {
      if (ev && ev.key === 'Escape' && quotaPopoverEl) {
        quotaPopoverEl.removeAttribute('data-open');
        quotaActiveAnchor = null;
      }
    }, { passive: true });
    window.addEventListener('resize', () => {
      if (quotaPopoverEl && quotaPopoverEl.getAttribute('data-open') === '1' && quotaActiveAnchor) {
        positionQuotaPopover(quotaActiveAnchor);
      }
    }, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && document.querySelector('.agy-quota-ring-btn')) {
        refreshQuotaAndContext(false);
      }
    });

    // Seed fast from cache at +1s, then run first live forceRefresh at +3.5s (after LS auth settles)
    window.setTimeout(() => {
      try {
        const ipc = getIpcRenderer();
        if (!quotaDirectFreshAt && ipc && typeof ipc.invoke === 'function') {
          ipc.invoke('agy-studio:get-quota-summary', {
            chatKey: resolveChatKeyForAnchor(document.querySelector('.agy-quota-ring-btn')),
            forceFresh: true,
            lightweight: true,
          }).then((qs) => {
            if (!quotaDirectFreshAt && qs && typeof qs === 'object') {
              quotaSummaryState = qs;
              updateAllQuotaRings();
            }
          }).catch(() => {});
        }
      } catch (_) {}
    }, 900);
    window.setTimeout(() => refreshQuotaAndContext(false), 3500);
    quotaPollTimer = window.setInterval(() => {
      if (!document.hidden && document.querySelector('.agy-quota-ring-btn')) {
        refreshQuotaAndContext(false);
      }
    }, QUOTA_POLL_MS);
  }

  // --- 3-Layer Browser Hole Support & Right-Sidebar Tab Strip Scroll Controller ---
  let activeBrowserHoleRects = [];
  let activeObservedHole = null;
  let holeResizeObs = null;
  let lastSyncedWcvCurtainHex = '';
  let sidePanelScrollWired = false;
  let stripScrollLeftBtn = null;
  let stripScrollRightBtn = null;
  let activeObservedStrip = null;
  let activeObservedScroller = null;
  let stripResizeObs = null;
  let stripScrollHandlerBound = null;

  function parseCssColorToHex6(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const s = raw.trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
    const h3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if (h3) return ('#' + h3[1] + h3[1] + h3[2] + h3[2] + h3[3] + h3[3]).toUpperCase();
    const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+%?))?\s*\)$/i.exec(s);
    if (!rgb) return '';
    if (rgb[4] !== undefined) {
      const a = rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
      if (!Number.isFinite(a) || a < 0.99) return '';
    }
    const h2 = (v) => clamp(Math.round(Number(v) || 0), 0, 255).toString(16).padStart(2, '0');
    return ('#' + h2(rgb[1]) + h2(rgb[2]) + h2(rgb[3])).toUpperCase();
  }

  function syncWcvCurtainColor(rawColor) {
    if (window.__AGY_NEWCHAT_BG_PREVIEW__) return;
    try {
      const hex = parseCssColorToHex6(rawColor);
      if (!hex || hex === lastSyncedWcvCurtainHex) return;
      lastSyncedWcvCurtainHex = hex;
      const ipc = getIpcRenderer();
      if (ipc && typeof ipc.invoke === 'function') {
        void ipc.invoke('wcv:set-theme-color', hex).catch(() => {});
      }
    } catch (_) {}
  }

  function syncBrowserHoleSupport() {
    try {
      const rbg = document.getElementById('rudex-bg');
      const hasRudexCanvasNoWp = Boolean(rudexDetectedOnPage && !rbg);
      if (document.documentElement) {
        if (hasRudexCanvasNoWp) {
          if (document.documentElement.getAttribute('data-agy-rudex-canvas') !== '1') {
            document.documentElement.setAttribute('data-agy-rudex-canvas', '1');
          }
        } else if (document.documentElement.hasAttribute('data-agy-rudex-canvas')) {
          document.documentElement.removeAttribute('data-agy-rudex-canvas');
        }
      }

      const holes = document.querySelectorAll('[data-browser-hole]:not([data-browser-hole="false"])');
      const nextRects = [];
      let primaryHole = null;
      for (let i = 0; holes && i < holes.length; i++) {
        const h = holes[i];
        if (!h || !isElementVisible(h)) continue;
        const r = h.getBoundingClientRect();
        if (r && r.width >= 20 && r.height >= 20) {
          if (!primaryHole) primaryHole = h;
          nextRects.push({ x: r.left, y: r.top, w: r.width, h: r.height });
        }
      }
      activeBrowserHoleRects = nextRects;
      if (primaryHole !== activeObservedHole && typeof ResizeObserver === 'function') {
        activeObservedHole = primaryHole;
        try {
          if (holeResizeObs) holeResizeObs.disconnect();
          if (primaryHole) {
            holeResizeObs = new ResizeObserver(() => {
              syncBrowserHoleSupport();
            });
            holeResizeObs.observe(primaryHole);
          }
        } catch (_) {}
      }

      if (rbg) {
        if (nextRects.length > 0 && document.body && document.body.getAttribute('data-has-browser-hole') === 'true') {
          const parts = ['0px 0px', '100% 0px', '100% 100%', '0px 100%', '0px 0px'];
          for (let i = 0; i < nextRects.length; i++) {
            const hr = nextRects[i];
            const x0 = Math.max(0, Math.floor(hr.x));
            const y0 = Math.max(0, Math.floor(hr.y));
            const x1 = Math.ceil(hr.x + hr.w);
            const y1 = Math.ceil(hr.y + hr.h);
            parts.push(
              x0 + 'px ' + y0 + 'px',
              x0 + 'px ' + y1 + 'px',
              x1 + 'px ' + y1 + 'px',
              x1 + 'px ' + y0 + 'px',
              x0 + 'px ' + y0 + 'px',
              '0px 0px'
            );
          }
          const nextClip = 'polygon(evenodd, ' + parts.join(', ') + ')';
          if (rbg.style.clipPath !== nextClip) rbg.style.clipPath = nextClip;
        } else if (rbg.style.clipPath) {
          rbg.style.clipPath = '';
        }
      }
    } catch (_) {}
  }

  function findSidePanelTabScroller(strip) {
    if (!strip || strip.nodeType !== 1) return null;
    try {
      const explicit = strip.querySelector('[data-testid="side-panel-custom-view-tabs"], div[class*="overflow-x-auto"]');
      if (explicit && isElementVisible(explicit)) return explicit;
      const kids = strip.children || [];
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (!k || !isElementVisible(k)) continue;
        if (k.scrollWidth > k.clientWidth + 1) return k;
      }
    } catch (_) {}
    return null;
  }

  function hasBlockingTopOverlay() {
    try {
      const overlays = document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"], [data-popover-popup], [data-menu-popup]');
      for (let i = 0; overlays && i < overlays.length; i++) {
        if (isElementVisible(overlays[i])) return true;
      }
    } catch (_) {}
    return false;
  }

  function ensureStripScrollButtons() {
    if (!document.body) return;
    if (!stripScrollLeftBtn || !document.body.contains(stripScrollLeftBtn)) {
      stripScrollLeftBtn = document.createElement('button');
      stripScrollLeftBtn.id = 'agy-strip-scroll-left';
      stripScrollLeftBtn.type = 'button';
      stripScrollLeftBtn.className = 'agy-strip-scroll-btn';
      stripScrollLeftBtn.setAttribute('data-rudex-ignore', '1');
      stripScrollLeftBtn.setAttribute('aria-label', 'Scroll tabs left');
      stripScrollLeftBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 2.5L4 6l3.5 3.5"/></svg>';
      stripScrollLeftBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        scrollActiveTabStrip(-1);
      });
      document.body.appendChild(stripScrollLeftBtn);
    }
    if (!stripScrollRightBtn || !document.body.contains(stripScrollRightBtn)) {
      stripScrollRightBtn = document.createElement('button');
      stripScrollRightBtn.id = 'agy-strip-scroll-right';
      stripScrollRightBtn.type = 'button';
      stripScrollRightBtn.className = 'agy-strip-scroll-btn';
      stripScrollRightBtn.setAttribute('data-rudex-ignore', '1');
      stripScrollRightBtn.setAttribute('aria-label', 'Scroll tabs right');
      stripScrollRightBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 2.5L8 6l-3.5 3.5"/></svg>';
      stripScrollRightBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        scrollActiveTabStrip(1);
      });
      document.body.appendChild(stripScrollRightBtn);
    }
  }

  function hideStripScrollButtons() {
    if (stripScrollLeftBtn && stripScrollLeftBtn.hasAttribute('data-visible')) {
      stripScrollLeftBtn.removeAttribute('data-visible');
    }
    if (stripScrollRightBtn && stripScrollRightBtn.hasAttribute('data-visible')) {
      stripScrollRightBtn.removeAttribute('data-visible');
    }
  }

  function scrollActiveTabStrip(dir) {
    const sc = activeObservedScroller;
    if (!sc || !document.body.contains(sc)) return;
    const step = Math.max(110, Math.round((sc.clientWidth || 160) * 0.72));
    try {
      if (typeof sc.scrollBy === 'function') {
        sc.scrollBy({ left: dir * step, behavior: 'smooth' });
      } else {
        sc.scrollLeft += dir * step;
      }
    } catch (_) {
      sc.scrollLeft += dir * step;
    }
    updateSidePanelScrollButtons();
    window.setTimeout(updateSidePanelScrollButtons, 160);
    window.setTimeout(updateSidePanelScrollButtons, 360);
  }

  function updateSidePanelScrollButtons() {
    if (!stripScrollLeftBtn || !stripScrollRightBtn) return;
    const sc = activeObservedScroller;
    if (!sc || !document.body.contains(sc) || !isElementVisible(sc) || hasBlockingTopOverlay()) {
      hideStripScrollButtons();
      return;
    }
    const maxScroll = Math.max(0, (sc.scrollWidth || 0) - (sc.clientWidth || 0));
    if (maxScroll <= 2) {
      hideStripScrollButtons();
      return;
    }
    const sr = sc.getBoundingClientRect();
    if (!sr || sr.width < 36 || sr.height < 16) {
      hideStripScrollButtons();
      return;
    }
    const topPx = Math.round(sr.top + (sr.height - 24) * 0.5);
    const canLeft = (sc.scrollLeft || 0) > 2;
    const canRight = (sc.scrollLeft || 0) < maxScroll - 2;

    if (canLeft) {
      stripScrollLeftBtn.style.left = Math.round(sr.left + 1) + 'px';
      stripScrollLeftBtn.style.top = topPx + 'px';
      if (stripScrollLeftBtn.getAttribute('data-visible') !== '1') {
        stripScrollLeftBtn.setAttribute('data-visible', '1');
      }
    } else if (stripScrollLeftBtn.hasAttribute('data-visible')) {
      stripScrollLeftBtn.removeAttribute('data-visible');
    }

    if (canRight) {
      stripScrollRightBtn.style.left = Math.round(sr.right - 21) + 'px';
      stripScrollRightBtn.style.top = topPx + 'px';
      if (stripScrollRightBtn.getAttribute('data-visible') !== '1') {
        stripScrollRightBtn.setAttribute('data-visible', '1');
      }
    } else if (stripScrollRightBtn.hasAttribute('data-visible')) {
      stripScrollRightBtn.removeAttribute('data-visible');
    }
  }

  function syncSidePanelTabScroll() {
    try {
      ensureStripScrollButtons();
      const strips = document.querySelectorAll('[data-side-panel-strip]');
      // When Antigravity 2.39+ uses native header without a collapsed legacy menubar, sync narrow right-sidebar wrap here too!
      const isLegacyCollapsed = Boolean(document.documentElement && document.documentElement.getAttribute('data-agy-menubar-collapsed') === '1');
      if (!isLegacyCollapsed && !IS_MAC && strips && strips.length > 0) {
        try {
          const vw = window.innerWidth || 1280;
          let occupiedPx = 0;
          let clusterBottomPx = 42;
          const rcReserve = document.querySelector('[data-testid="window-controls-reserve"]');
          const rcAuxBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
          const rcWinCtrl = document.querySelector('[data-testid="custom-window-controls"], [data-window-controls]');
          const rcWrap = (rcReserve && rcReserve.parentElement)
            || (rcAuxBtn && rcAuxBtn.parentElement && rcAuxBtn.parentElement.parentElement)
            || null;
          if (rcWrap && isElementVisible(rcWrap)) {
            const rcr = rcWrap.getBoundingClientRect();
            if (rcr && rcr.width >= 40 && rcr.right >= vw - 24 && rcr.top <= 24) {
              occupiedPx = Math.max(occupiedPx, Math.ceil(vw - rcr.left) + 6);
              if (rcr.bottom >= 28 && rcr.bottom <= 56) clusterBottomPx = Math.max(36, Math.ceil(rcr.bottom) - 2);
            }
          }
          if (rcWinCtrl && isElementVisible(rcWinCtrl)) {
            const wcr = rcWinCtrl.getBoundingClientRect();
            if (wcr && wcr.width >= 60 && wcr.right >= vw - 24 && wcr.top <= 24) {
              occupiedPx = Math.max(occupiedPx, Math.ceil(vw - wcr.left) + 6);
              if (wcr.bottom >= 28 && wcr.bottom <= 56) clusterBottomPx = Math.max(36, Math.ceil(wcr.bottom) - 2);
            }
          }
          if (document.documentElement) {
            document.documentElement.style.setProperty('--agy-strip-narrow-top', clamp(clusterBottomPx, 36, 52) + 'px');
          }
          for (let i = 0; i < strips.length; i++) {
            const sp = strips[i];
            const sr = sp.getBoundingClientRect();
            const isAtTopRight = Boolean(sr && sr.width > 120 && sr.right >= vw - 24 && sr.top <= 24);
            if (isAtTopRight && occupiedPx >= 90) {
              const avail = sr.width - occupiedPx;
              const wasNarrow = sp.getAttribute('data-agy-strip-narrow') === '1';
              const wantNarrow = wasNarrow ? (avail < 180) : (avail < 155);
              if (wantNarrow) {
                if (sp.getAttribute('data-agy-strip-narrow') !== '1') sp.setAttribute('data-agy-strip-narrow', '1');
              } else if (sp.hasAttribute('data-agy-strip-narrow')) {
                sp.removeAttribute('data-agy-strip-narrow');
              }
            } else if (sp.hasAttribute('data-agy-strip-narrow')) {
              sp.removeAttribute('data-agy-strip-narrow');
            }
            if (sp.hasAttribute('data-agy-strip-pad')) sp.removeAttribute('data-agy-strip-pad');
          }
        } catch (_) {}
      }
      let pickedStrip = null;
      let pickedScroller = null;
      for (let i = 0; strips && i < strips.length; i++) {
        const sp = strips[i];
        if (!sp || !isElementVisible(sp)) continue;
        const sc = findSidePanelTabScroller(sp);
        if (sc) {
          pickedStrip = sp;
          pickedScroller = sc;
          if (sc.scrollWidth > sc.clientWidth + 2) break;
        }
      }

      if (pickedScroller !== activeObservedScroller) {
        if (activeObservedScroller && stripScrollHandlerBound) {
          try { activeObservedScroller.removeEventListener('scroll', stripScrollHandlerBound); } catch (_) {}
        }
        activeObservedScroller = pickedScroller;
        if (activeObservedScroller) {
          stripScrollHandlerBound = () => updateSidePanelScrollButtons();
          activeObservedScroller.addEventListener('scroll', stripScrollHandlerBound, { passive: true });
        }
      }

      if (pickedStrip !== activeObservedStrip && typeof ResizeObserver === 'function') {
        activeObservedStrip = pickedStrip;
        try {
          if (stripResizeObs) stripResizeObs.disconnect();
          if (pickedStrip) {
            stripResizeObs = new ResizeObserver(() => {
              syncBrowserHoleSupport();
              scheduleRefresh(30);
              updateSidePanelScrollButtons();
            });
            stripResizeObs.observe(pickedStrip);
            if (pickedScroller && pickedScroller !== pickedStrip) {
              stripResizeObs.observe(pickedScroller);
            }
          }
        } catch (_) {}
      }

      updateSidePanelScrollButtons();
    } catch (_) {}
  }

  function initSidePanelTabScroll() {
    if (sidePanelScrollWired) return;
    sidePanelScrollWired = true;
    ensureStripScrollButtons();

    // Capture-phase mouse wheel over any [data-side-panel-strip]:
    // converts vertical wheel into natural horizontal tab scrolling (wheel down -> right, wheel up -> left)
    // and overrides Antigravity's inverted `scrollLeft -= deltaY` handler so tabs never get stuck at scrollLeft=0.
    window.addEventListener('wheel', (ev) => {
      try {
        if (!ev || ev.ctrlKey || ev.metaKey) return;
        const target = ev.target && ev.target.nodeType === 3 ? ev.target.parentElement : ev.target;
        const strip = target && target.closest ? target.closest('[data-side-panel-strip]') : null;
        if (!strip) return;
        const sc = findSidePanelTabScroller(strip);
        if (!sc || sc.scrollWidth <= sc.clientWidth + 1) return;

        const dx = Number(ev.deltaX) || 0;
        const dy = Number(ev.deltaY) || 0;
        const modeScale = ev.deltaMode === 1 ? 28 : (ev.deltaMode === 2 ? Math.max(120, sc.clientWidth) : 1);

        if (Math.abs(dy) >= Math.abs(dx) && dy !== 0) {
          ev.preventDefault();
          ev.stopPropagation();
          const step = clamp(dy * modeScale, -280, 280);
          sc.scrollLeft += step;
          activeObservedScroller = sc;
          updateSidePanelScrollButtons();
        } else if (dx !== 0 && !sc.contains(target)) {
          ev.preventDefault();
          sc.scrollLeft += clamp(dx * modeScale, -280, 280);
          activeObservedScroller = sc;
          updateSidePanelScrollButtons();
        }
      } catch (_) {}
    }, { capture: true, passive: false });
  }

  let lastSubagentSyncPingAt = 0;

  function splitModelNameAndEffort(fullLabel) {
    const s = String(fullLabel || '').trim();
    if (!s) return { name: '', effort: '' };
    const m = s.match(/^(.*?)\s*\(([^()]{1,24})\)\s*$/);
    if (m && m[1] && m[2]) {
      return { name: m[1].trim(), effort: m[2].trim() };
    }
    // Fallback for raw backend model slugs such as "gemini-4-hydrogen-tiered-high"
    if (/^[a-z0-9._-]+$/i.test(s) && s.includes('-')) {
      let effort = '';
      let base = s;
      const em = base.match(/^(.*?)[-_](xhigh|very[-_]?high|high|medium|low|minimal|none)$/i);
      if (em && em[1] && em[2]) {
        base = em[1];
        effort = em[2].replace(/[-_]+/g, ' ').trim();
      }
      base = base
        .replace(/[-_](?:tiered|preview|experimental|exp)$/i, '')
        .replace(/[-_]tiered(?=[-_]|$)/gi, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
      if (base) return { name: base, effort };
    }
    return { name: s, effort: '' };
  }

  function syncSubagentComposers() {
    try {
      const footers = document.querySelectorAll('.agy-composer-footer');
      let hasCandidateWithoutSelector = false;
      for (let i = 0; i < footers.length; i++) {
        const footer = footers[i];
        if (!footer || !isElementVisible(footer)) continue;
        const hasNativeSelector = Boolean(footer.querySelector('[data-testid="model-selector-trigger"]'));
        const badgeNode = footer.querySelector('[title="Subagent"], [title="Субагент"]');
        const comp = footer.closest('[data-rudex-theme-composer="1"], .surface-composer-card, .surface-composer');
        const ph = comp ? comp.querySelector('[data-lexical-placeholder="true"], [data-rudex-comp-placeholder]') : null;
        const phText = ph ? String(ph.textContent || '') : '';
        const isPhSubagent = /message subagent|напишите субагенту/i.test(phText);
        if (!hasNativeSelector) hasCandidateWithoutSelector = true;

        const bridgeIsSubagent = footer.getAttribute('data-agy-is-subagent') === '1';
        const bridgeLabel = String(footer.getAttribute('data-agy-subagent-model-label') || '').trim();
        const isSubagent = Boolean(bridgeIsSubagent || badgeNode || isPhSubagent);

        // 1. Subagent placeholder left padding guard (never double-pads if already >= 11px from pill left edge)
        if (ph) {
          if (isSubagent) {
            const pill = ph.closest('[data-rudex-comp-input-row="1"], .surface-composer-card') || comp;
            if (pill && typeof ph.getBoundingClientRect === 'function' && typeof pill.getBoundingClientRect === 'function') {
              const phr = ph.getBoundingClientRect();
              const pr = pill.getBoundingClientRect();
              const hasPad = ph.getAttribute('data-agy-subagent-ph-pad') === '1';
              if (phr && pr && phr.width > 0 && pr.width > 40) {
                const gapLeft = phr.left - pr.left;
                if (!hasPad && gapLeft < 11) {
                  ph.setAttribute('data-agy-subagent-ph-pad', '1');
                } else if (hasPad && gapLeft > 26) {
                  ph.removeAttribute('data-agy-subagent-ph-pad');
                }
              }
            }
          } else if (ph.hasAttribute('data-agy-subagent-ph-pad')) {
            ph.removeAttribute('data-agy-subagent-ph-pad');
          }
        }

        // 2. Compact model + effort readout in subagent composer footer (only when native selector is absent)
        const existingBadge = footer.querySelector('.agy-subagent-model-badge');
        if (!isSubagent || hasNativeSelector || !bridgeLabel) {
          if (existingBadge) existingBadge.remove();
          continue;
        }
        let mountHost = null;
        if (badgeNode && badgeNode.nextElementSibling && !badgeNode.nextElementSibling.querySelector('button, [role="button"]')) {
          mountHost = badgeNode.nextElementSibling;
        } else if (badgeNode && badgeNode.parentElement) {
          mountHost = badgeNode.parentElement;
        } else {
          mountHost = footer.firstElementChild || footer;
        }
        if (!mountHost) continue;

        let badge = existingBadge;
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'agy-subagent-model-badge';
          badge.setAttribute('data-agy-subagent-model', '1');
          const sep = document.createElement('span');
          sep.className = 'agy-subagent-model-sep';
          sep.textContent = '·';
          const nameEl = document.createElement('span');
          nameEl.className = 'agy-subagent-model-name';
          const effortEl = document.createElement('span');
          effortEl.className = 'agy-subagent-model-effort';
          badge.appendChild(sep);
          badge.appendChild(nameEl);
          badge.appendChild(effortEl);
        }
        if (badge.parentElement !== mountHost) {
          mountHost.appendChild(badge);
        }
        if (badge.getAttribute('data-agy-model-label') !== bridgeLabel) {
          badge.setAttribute('data-agy-model-label', bridgeLabel);
          badge.title = bridgeLabel;
          const parts = splitModelNameAndEffort(bridgeLabel);
          const nameEl = badge.querySelector('.agy-subagent-model-name');
          const effortEl = badge.querySelector('.agy-subagent-model-effort');
          if (nameEl) nameEl.textContent = parts.name;
          if (effortEl) {
            if (parts.effort) {
              effortEl.textContent = parts.effort;
              effortEl.style.removeProperty('display');
            } else {
              effortEl.textContent = '';
              effortEl.style.setProperty('display', 'none', 'important');
            }
          }
        }
      }
      if (hasCandidateWithoutSelector) {
        const now = Date.now();
        if (now - lastSubagentSyncPingAt >= 450) {
          lastSubagentSyncPingAt = now;
          try { window.postMessage({ __agyCsBridge: 'sync-subagent-models' }, '*'); } catch (_) {}
          window.setTimeout(() => { try { syncSubagentComposers(); } catch (_) {} }, 60);
        }
      }
    } catch (_) {}
  }

  function boot() {
    initReplyChime();
    initQuotaRing();
    initSidePanelTabScroll();
    applyPendingPresetIfAny();
    refreshState();
    try {
      const root = document.querySelector('#root, #app') || document.body;
      if (root && typeof MutationObserver === 'function') {
        const mo = new MutationObserver((muts) => {
          for (let i = 0; i < muts.length; i++) {
            const t = muts[i].target;
            if (t && (t === hostEl || t === garlandHostEl || t === headerSeamEl || t === quotaPopoverEl || t === stripScrollLeftBtn || t === stripScrollRightBtn || (t.closest && (
              t.closest('#' + HOST_ID) || t.closest('#' + GARLAND_ID) || t.closest('#' + HEADER_SEAM_ID) || t.closest('#rudex-studio-host') || t.closest('#agy-quota-ring-popover') || t.closest('.agy-quota-ring-btn') || t.closest('.agy-strip-scroll-btn') || t.closest('.agy-subagent-model-badge')
            )))) {
              continue;
            }
            scheduleRefresh(160);
            break;
          }
        });
        mo.observe(root, { childList: true, subtree: true });
      }
      if (document.body && typeof MutationObserver === 'function') {
        const holeAttrMo = new MutationObserver(() => {
          syncBrowserHoleSupport();
        });
        holeAttrMo.observe(document.body, {
          attributes: true,
          attributeFilter: ['data-has-browser-hole', 'data-has-three-layer-browser-hole'],
        });
      }
    } catch (_) {}

    window.addEventListener('resize', () => scheduleRefresh(80), { passive: true });
    window.addEventListener('popstate', () => scheduleRefresh(40), { passive: true });
    window.addEventListener('hashchange', () => scheduleRefresh(40), { passive: true });
    window.addEventListener('click', (ev) => {
      try {
        const t = ev && ev.target;
        if (t && t.closest && t.closest('[data-testid="new-conversation-button"], [data-testid="project-header-container"], [data-testid="conversation-row-sidebar"]')) {
          scheduleRefresh(40);
          window.setTimeout(() => refreshState(), 180);
        }
      } catch (_) {}
    }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else if (atmosphereMode !== 'off') startLoop();
    });
    window.setInterval(() => {
      refreshState();
      tickDomReplyChimeFallback();
    }, 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
// === AGY_NEWCHAT_BG_END ===

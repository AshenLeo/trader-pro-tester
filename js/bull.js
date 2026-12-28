/* =====================================================================
   TRADER PRO TESTER — Muse Trader Pro Brand Animated Gold Bull Mark
   1) Breathing motion (3.6s ease-in-out, subtle amplitude)
   2) Synced golden glow ring + counter-rotating dashed orbital rings
   3) Periodic diagonal gold shine sweep masked to bull silhouette (~5s)
   4) Warm amber pulsing eyes (brighter BULLISH, dimmer/red-tint BEARISH)
   5) Deep bronze -> bright gold -> pale champagne finish + horn rim light
   Same mark in Header (breathing + glow only) & Hero (full animation).
   ===================================================================== */
(function (global) {
  function palette(bias) {
    if (bias === 'BEARISH') {
      return {
        c0: '#fff0e6', c1: '#e4b394', c2: '#b8764a', c3: '#7a3f1d', c4: '#3b1810',
        ring: '#d48c5a', rim: '#f8c9a8',
        eyeCore: '#fca5a5', eyeGlow: '#dc2626', eyeOpacity: 0.62,
        aura: 'rgba(220, 90, 70, 0.24)', plate: 'BEARISH', plateColor: '#f87171'
      };
    }
    if (bias === 'NEUTRAL') {
      return {
        c0: '#fbf3d5', c1: '#dfcb92', c2: '#b59a55', c3: '#75602c', c4: '#332810',
        ring: '#c9b06b', rim: '#f5e4b0',
        eyeCore: '#fde68a', eyeGlow: '#d97706', eyeOpacity: 0.72,
        aura: 'rgba(217, 179, 85, 0.20)', plate: 'NEUTRAL', plateColor: '#fbbf24'
      };
    }
    return {
      c0: '#fff7d6', c1: '#f5d67b', c2: '#d4af37', c3: '#9a7116', c4: '#4e3504',
      ring: '#f0cc5e', rim: '#fff4c8',
      eyeCore: '#fcd34d', eyeGlow: '#f59e0b', eyeOpacity: 0.96,
      aura: 'rgba(245, 214, 123, 0.34)', plate: 'BULLISH', plateColor: '#f5d67b'
    };
  }

  // Canonical sculpted silhouette (shared by header, hero, AND clipPath mask)
  const SILHOUETTE_CLIP = `
    <path d="M62 72 C34 58, 22 30, 44 16 C40 36, 52 52, 76 61 L100 48 L124 61 C148 52, 160 36, 156 16 C178 30, 166 58, 138 72 L148 79 L152 107 L132 146 L100 168 L68 146 L48 107 L52 79 Z"/>
  `;

  function bullPaths(p, gp) {
    return `
      <!-- Swept crescent horns with fine metallic rim highlight -->
      <path d="M62 72 C34 58, 22 30, 44 16 C40 36, 52 52, 76 61 L69 79 Z" fill="url(#${gp}Main)" stroke="${p.c4}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M138 72 C166 58, 178 30, 156 16 C160 36, 148 52, 124 61 L131 79 Z" fill="url(#${gp}Main)" stroke="${p.c4}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M43 22 C33 36, 42 52, 68 65" fill="none" stroke="${p.rim}" stroke-width="1.5" stroke-linecap="round" opacity="0.82"/>
      <path d="M157 22 C167 36, 158 52, 132 65" fill="none" stroke="${p.rim}" stroke-width="1.5" stroke-linecap="round" opacity="0.82"/>

      <!-- Ears -->
      <polygon points="56,79 34,85 43,99 60,94" fill="url(#${gp}Dark)" stroke="${p.c1}" stroke-width="0.85" stroke-linejoin="round"/>
      <polygon points="144,79 166,85 157,99 140,94" fill="url(#${gp}Dark)" stroke="${p.c1}" stroke-width="0.85" stroke-linejoin="round"/>

      <!-- Sculpted armored head -->
      <polygon points="68,62 100,48 132,62 148,79 152,107 132,146 100,168 68,146 48,107 52,79" fill="url(#${gp}Main)" stroke="#221602" stroke-width="1.5" stroke-linejoin="round"/>
      <!-- Deep bronze left facet -->
      <polygon points="100,48 68,62 52,79 48,107 68,146 100,168 100,127 81,100 84,74" fill="url(#${gp}Dark)" opacity="0.56"/>
      <!-- Crown brow highlight -->
      <polygon points="62,80 100,94 138,80 130,62 100,53 70,62" fill="rgba(255,246,208,0.22)" stroke="rgba(42,29,3,0.42)" stroke-width="0.9"/>
      <!-- Fine jaw & temple rim lines -->
      <polyline points="52,80 48,107 68,146 100,168 132,146 152,107 148,80" fill="none" stroke="${p.rim}" stroke-width="0.9" opacity="0.46"/>
      <!-- Cheekbone bevels -->
      <polygon points="58,104 82,110 90,131 69,142" fill="rgba(0,0,0,0.24)"/>
      <polygon points="142,104 118,110 110,131 131,142" fill="rgba(255,244,196,0.18)"/>
      <!-- Nose bridge -->
      <polygon points="88,92 100,97 112,92 109,134 100,145 91,134" fill="url(#${gp}Main)" stroke="rgba(42,29,3,0.34)" stroke-width="0.85"/>
      <!-- Deep bronze muzzle -->
      <polygon points="79,141 100,131 121,141 113,158 100,165 87,158" fill="${p.c4}" stroke="${p.c1}" stroke-width="1.05" stroke-linejoin="round"/>
      <ellipse cx="90" cy="148" rx="4.2" ry="2.7" fill="#120c02"/>
      <ellipse cx="110" cy="148" rx="4.2" ry="2.7" fill="#120c02"/>

      <!-- Warm amber eyes with gentle pulse -->
      <g class="bull-eyes-anim" style="opacity:${p.eyeOpacity}">
        <polygon points="65,94 88,101 71,109" fill="${p.eyeGlow}" opacity="0.42"/>
        <polygon points="135,94 112,101 129,109" fill="${p.eyeGlow}" opacity="0.42"/>
        <polygon points="67,96 86,102 72,108" fill="${p.eyeCore}"/>
        <polygon points="133,96 114,102 128,108" fill="${p.eyeCore}"/>
      </g>

      <!-- Heavy brushed gold nose ring -->
      <path d="M88 156 A12 12 0 1 0 112 156" fill="none" stroke="url(#${gp}Main)" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M88 156 A12 12 0 1 0 112 156" fill="none" stroke="${p.c0}" stroke-width="1.1" stroke-linecap="round" opacity="0.86"/>
    `;
  }

  /**
   * Simplified Header Mini-Logo: breathing + soft glow only (60fps transform/opacity)
   */
  const getHeaderBullSVG = (bias = 'BULLISH') => {
    const p = palette(bias);
    return `
      <span class="bull-mini-wrap bull-mini-${bias === 'BEARISH' ? 'bear' : bias === 'NEUTRAL' ? 'neu' : 'bull'}">
        <span class="bull-mini-glow" style="box-shadow:0 0 14px ${p.aura}"></span>
        <svg viewBox="0 0 200 200" width="38" height="38" class="bull-mini-svg" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="bmMain" x1="12%" y1="0%" x2="88%" y2="100%">
              <stop offset="0%" stop-color="${p.c0}"/>
              <stop offset="28%" stop-color="${p.c1}"/>
              <stop offset="65%" stop-color="${p.c2}"/>
              <stop offset="100%" stop-color="${p.c4}"/>
            </linearGradient>
            <linearGradient id="bmDark" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${p.c3}"/>
              <stop offset="100%" stop-color="${p.c4}"/>
            </linearGradient>
            <radialGradient id="bmBg" cx="50%" cy="45%" r="55%">
              <stop offset="0%" stop-color="${bias === 'BEARISH' ? '#241111' : '#1f1a0d'}"/>
              <stop offset="100%" stop-color="#080a0e"/>
            </radialGradient>
          </defs>
          <circle cx="100" cy="100" r="93" fill="url(#bmBg)" stroke="${p.ring}" stroke-width="5.5"/>
          <circle cx="100" cy="100" r="84" fill="none" stroke="rgba(255,245,200,0.22)" stroke-width="1.6"/>
          <g transform="translate(100,104) scale(0.82) translate(-100,-96)">
            ${bullPaths(p, 'bm')}
          </g>
        </svg>
      </span>
    `;
  };

  /**
   * Full Hero Crest: breathing head, synced golden glow ring, counter-rotating
   * dashed orbitals, silhouette-masked diagonal gold shine sweep every ~5s,
   * warm amber pulsing eyes, and reactive H4 bias plate.
   */
  const getHeroBullSVG = (bias = 'BULLISH') => {
    const p = palette(bias);
    const mode = bias === 'BEARISH' ? 'bear' : bias === 'NEUTRAL' ? 'neutral' : 'bull';
    return `
      <div class="bull-hero-stage bull-mode-${mode}">
        <div class="bull-glow-ring" style="border-color:${p.ring};box-shadow:0 0 32px ${p.aura}, inset 0 0 22px ${p.aura}"></div>
        <svg viewBox="0 0 240 256" class="bull-hero-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Muse Trader Pro animated gold bull reacting to ${p.plate} H4 bias">
          <defs>
            <linearGradient id="bhMain" x1="10%" y1="0%" x2="90%" y2="100%">
              <stop offset="0%" stop-color="${p.c0}"/>
              <stop offset="22%" stop-color="${p.c1}"/>
              <stop offset="56%" stop-color="${p.c2}"/>
              <stop offset="82%" stop-color="${p.c3}"/>
              <stop offset="100%" stop-color="${p.c4}"/>
            </linearGradient>
            <linearGradient id="bhDark" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${p.c3}"/>
              <stop offset="100%" stop-color="${p.c4}"/>
            </linearGradient>
            <linearGradient id="bhRim" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="rgba(255,240,180,0.08)"/>
              <stop offset="50%" stop-color="${p.ring}"/>
              <stop offset="100%" stop-color="rgba(255,240,180,0.08)"/>
            </linearGradient>
            <radialGradient id="bhGlow" cx="50%" cy="46%" r="50%">
              <stop offset="0%" stop-color="${p.aura}"/>
              <stop offset="66%" stop-color="rgba(212,175,55,0.05)"/>
              <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
            </radialGradient>
            <linearGradient id="bhShineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="rgba(255,255,255,0)"/>
              <stop offset="45%" stop-color="rgba(255,248,214,0.72)"/>
              <stop offset="55%" stop-color="rgba(255,255,240,0.92)"/>
              <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
            </linearGradient>
            <clipPath id="bhSilhouetteClip">
              ${SILHOUETTE_CLIP}
            </clipPath>
          </defs>

          <!-- Breathing ambient aura -->
          <circle cx="120" cy="116" r="106" fill="url(#bhGlow)" class="bull-aura-pulse"/>

          <!-- Solid golden halo ring -->
          <circle cx="120" cy="116" r="91" fill="none" stroke="${p.ring}" stroke-width="1.6" opacity="0.58" class="bull-halo-ring"/>

          <!-- Counter-rotating dashed orbital rings -->
          <g class="bull-ring-outer" opacity="0.78">
            <circle cx="120" cy="116" r="100" fill="none" stroke="url(#bhRim)" stroke-width="1.4" stroke-dasharray="18 8 3 8"/>
          </g>
          <g class="bull-ring-inner" opacity="0.48">
            <circle cx="120" cy="116" r="83" fill="none" stroke="${p.ring}" stroke-width="1.05" stroke-dasharray="4 10"/>
          </g>

          <!-- Subtle sparkle particles -->
          <g class="bull-particles">
            <circle cx="30" cy="62" r="2.0" fill="${p.ring}" class="bp bp1"/>
            <circle cx="210" cy="56" r="1.9" fill="${p.c0}" class="bp bp2"/>
            <circle cx="24" cy="144" r="1.7" fill="${p.ring}" class="bp bp3"/>
            <circle cx="214" cy="136" r="2.1" fill="${p.c0}" class="bp bp4"/>
          </g>

          <!-- Breathing bull head + silhouette-masked diagonal gold shine sweep -->
          <g class="bull-head-breathe" transform="translate(20, 22)">
            ${bullPaths(p, 'bh')}
            <g clip-path="url(#bhSilhouetteClip)">
              <rect x="-120" y="-20" width="84" height="230" fill="url(#bhShineGrad)" class="bull-shine-bar"/>
            </g>
          </g>

          <!-- Reactive H4 Bias Plate cleanly below rings -->
          <g transform="translate(72, 226)">
            <rect x="0" y="0" width="96" height="22" rx="11" fill="#0b0d12" stroke="${p.plateColor}" stroke-width="1.3"/>
            <text x="48" y="14.5" text-anchor="middle" fill="${p.plateColor}" font-size="9.5" font-weight="800" letter-spacing="1.4" font-family="ui-monospace, monospace">H4 · ${p.plate}</text>
          </g>
        </svg>
      </div>
    `;
  };

  function launchGoldConfetti(disabled = false) {
    if (disabled) return;
    if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    canvas.classList.remove('hidden');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    const colors = ['#f5d67b', '#d4af37', '#fff5cc', '#4ade80', '#e9c452'];
    const particles = Array.from({ length: 68 }, () => ({
      x: canvas.width / 2 + (Math.random() - 0.5) * 180,
      y: canvas.height * 0.25,
      vx: (Math.random() - 0.5) * 10,
      vy: -Math.random() * 7 - 3,
      size: Math.random() * 6 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.2,
      life: 1
    }));
    const step = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      particles.forEach(pt => {
        pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.32; pt.rot += pt.vrot; pt.life -= 0.013;
        if (pt.life > 0 && pt.y < canvas.height + 20) {
          alive++;
          ctx.save(); ctx.globalAlpha = Math.max(0, pt.life);
          ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.65);
          ctx.restore();
        }
      });
      if (alive > 0) requestAnimationFrame(step);
      else canvas.classList.add('hidden');
    };
    requestAnimationFrame(step);
  }

  global.TPTBull = { getHeaderBullSVG, getHeroBullSVG, launchGoldConfetti };
})(window);

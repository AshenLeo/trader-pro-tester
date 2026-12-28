/* =====================================================================
   TRADER PRO LIVE — Canonical Gold Bull Logo & 6-Part Animation Engine
   1) Asset: faceted brushed-gold bull head inside crisp thin gold ring
      (shared verbatim across header, hero, favicon, apple-touch-icon, loader)
   2) Glow ring: crisp ring + diffused soft outer halo pulsing with breath
   3) Shine sweep: masked diagonal metallic sheen (ease-in-out, rest phase)
   4) Breathing: slow 4.0s ease-in-out scale/translate of bull + ring
   5) Orbital rings: two faint tilted elliptical orbits (back + front depth,
      opposite rotation speeds via GPU transform)
   6) Eye glow: bias-reactive bloom (gold/green BULLISH, red/amber BEARISH)
   Strictly GPU transform/opacity only · Respects prefers-reduced-motion.
   ===================================================================== */
(function (global) {
  function palette(bias) {
    if (bias === 'BEARISH') {
      return {
        c0: '#fff0e6', c1: '#e4b394', c2: '#b8764a', c3: '#7a3f1d', c4: '#3b1810',
        ring: '#d48c5a', rim: '#f8c9a8',
        eyeBloom: '#ef4444', eyeMid: '#f59e0b', eyeCore: '#fde68a', eyeOpacity: 0.9,
        aura: 'rgba(239, 68, 68, 0.28)', auraMid: 'rgba(212, 120, 74, 0.14)',
        plate: 'BEARISH', plateColor: '#f87171',
        orbitColor: 'rgba(228, 146, 108, 0.42)', orbitGlint: '#fca5a5'
      };
    }
    if (bias === 'NEUTRAL') {
      return {
        c0: '#fbf3d5', c1: '#dfcb92', c2: '#b59a55', c3: '#75602c', c4: '#332810',
        ring: '#c9b06b', rim: '#f5e4b0',
        eyeBloom: '#d97706', eyeMid: '#dfcb92', eyeCore: '#fef3c7', eyeOpacity: 0.78,
        aura: 'rgba(217, 179, 85, 0.22)', auraMid: 'rgba(181, 154, 85, 0.10)',
        plate: 'NEUTRAL', plateColor: '#fbbf24',
        orbitColor: 'rgba(201, 176, 107, 0.36)', orbitGlint: '#fde68a'
      };
    }
    return {
      c0: '#fff7d6', c1: '#f5d67b', c2: '#d4af37', c3: '#9a7116', c4: '#4e3504',
      ring: '#f0cc5e', rim: '#fff4c8',
      eyeBloom: '#4ade80', eyeMid: '#f5d67b', eyeCore: '#fff6c2', eyeOpacity: 0.98,
      aura: 'rgba(245, 214, 123, 0.36)', auraMid: 'rgba(212, 175, 55, 0.16)',
      plate: 'BULLISH', plateColor: '#f5d67b',
      orbitColor: 'rgba(240, 204, 94, 0.44)', orbitGlint: '#fff3b8'
    };
  }

  // Canonical sculpted silhouette (shared by header, hero, favicon, AND clipPath mask)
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

      <!-- Bias-reactive eyes with layered soft bloom + gentle pulse (GPU opacity only) -->
      <g class="bull-eyes-anim" style="opacity:${p.eyeOpacity}">
        <ellipse cx="76" cy="101" rx="14" ry="9" fill="${p.eyeBloom}" opacity="0.28"/>
        <ellipse cx="124" cy="101" rx="14" ry="9" fill="${p.eyeBloom}" opacity="0.28"/>
        <polygon points="64,93 89,101 70,110" fill="${p.eyeMid}" opacity="0.58"/>
        <polygon points="136,93 111,101 130,110" fill="${p.eyeMid}" opacity="0.58"/>
        <polygon points="67,96 86,102 72,108" fill="${p.eyeCore}"/>
        <polygon points="133,96 114,102 128,108" fill="${p.eyeCore}"/>
      </g>

      <!-- Heavy brushed gold nose ring -->
      <path d="M88 156 A12 12 0 1 0 112 156" fill="none" stroke="url(#${gp}Main)" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M88 156 A12 12 0 1 0 112 156" fill="none" stroke="${p.c0}" stroke-width="1.1" stroke-linecap="round" opacity="0.86"/>
    `;
  }

  /**
   * Build tilted elliptical orbital ring layer with back/front depth split.
   * `side`: 'back' (upper arc behind bull) or 'front' (lower arc in front of bull).
   * Using SVG clipRect on the un-rotated ellipse inside a tilted group gives true 3D depth,
   * while a GPU-rotated dashed track + glint dot spins smoothly around the ellipse plane.
   */
  function ellipticalOrbit(cx, cy, rx, ry, tiltDeg, spinClass, color, glintColor, side, uid, strokeW = 1.05) {
    const sy = (ry / rx).toFixed(4);
    const arcD = side === 'back'
      ? `M ${-rx} 0 A ${rx} ${ry} 0 0 1 ${rx} 0`
      : `M ${rx} 0 A ${rx} ${ry} 0 0 1 ${-rx} 0`;
    const clipY = side === 'back' ? -(rx + 18) : 0;
    const clipId = `orbClip_${uid}_${side}`;
    return `
      <g transform="translate(${cx}, ${cy}) rotate(${tiltDeg})" aria-hidden="true">
        <defs>
          <clipPath id="${clipId}">
            <rect x="${-(rx + 20)}" y="${clipY}" width="${(rx + 20) * 2}" height="${rx + 20}"/>
          </clipPath>
        </defs>
        <path d="${arcD}" fill="none" stroke="${color}" stroke-width="${strokeW}" opacity="${side === 'front' ? '0.42' : '0.28'}"/>
        <g clip-path="url(#${clipId})">
          <g transform="scale(1, ${sy})">
            <g class="${spinClass}">
              <circle cx="0" cy="0" r="${rx}" fill="none" stroke="${color}" stroke-width="${(strokeW * 1.15).toFixed(2)}" stroke-dasharray="22 28 6 24" opacity="${side === 'front' ? '0.78' : '0.52'}"/>
              <circle cx="${rx}" cy="0" r="${side === 'front' ? 4.2 : 3.4}" fill="${glintColor}" opacity="${side === 'front' ? '0.88' : '0.55'}"/>
              <circle cx="${rx}" cy="0" r="${side === 'front' ? 8.5 : 6.5}" fill="${glintColor}" opacity="${side === 'front' ? '0.24' : '0.12'}"/>
            </g>
          </g>
        </g>
      </g>
    `;
  }

  /**
   * Header Mini-Logo: exact same gold bull asset + all 6 lightweight GPU effects
   * (glow ring halo, masked diagonal shine sweep, slow breathing, faint tilted orbital,
   * bias-reactive eye glow).
   */
  const getHeaderBullSVG = (bias = 'BULLISH') => {
    const p = palette(bias);
    const mode = bias === 'BEARISH' ? 'bear' : bias === 'NEUTRAL' ? 'neu' : 'bull';
    return `
      <span class="bull-mini-wrap bull-mini-${mode}">
        <span class="bull-mini-halo" style="background:radial-gradient(circle, ${p.aura} 0%, ${p.auraMid} 48%, rgba(0,0,0,0) 74%)"></span>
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
            <linearGradient id="bmShineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="rgba(255,255,255,0)"/>
              <stop offset="46%" stop-color="rgba(255,248,214,0.68)"/>
              <stop offset="54%" stop-color="rgba(255,255,240,0.92)"/>
              <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
            </linearGradient>
            <clipPath id="bmRingClip">
              <circle cx="100" cy="100" r="91"/>
            </clipPath>
          </defs>
          <!-- Crisp thin gold ring & obsidian core -->
          <circle cx="100" cy="100" r="93" fill="url(#bmBg)" stroke="${p.ring}" stroke-width="5.2"/>
          <circle cx="100" cy="100" r="84" fill="none" stroke="rgba(255,245,200,0.22)" stroke-width="1.5"/>
          <!-- Subtle back orbital -->
          ${ellipticalOrbit(100, 102, 86, 26, -18, 'bull-orb-cw-fast', p.orbitColor, p.orbitGlint, 'back', 'bmA', 2.2)}
          <!-- Canonical gold bull mark -->
          <g transform="translate(100,104) scale(0.82) translate(-100,-96)">
            ${bullPaths(p, 'bm')}
          </g>
          <!-- Subtle front orbital -->
          ${ellipticalOrbit(100, 102, 86, 26, -18, 'bull-orb-cw-fast', p.orbitColor, p.orbitGlint, 'front', 'bmA', 2.2)}
          <!-- Masked diagonal shine sweep inside ring -->
          <g clip-path="url(#bmRingClip)">
            <rect x="-90" y="-10" width="56" height="220" fill="url(#bmShineGrad)" class="bull-shine-mini"/>
          </g>
        </svg>
      </span>
    `;
  };

  /**
   * Hero Crest: exact same canonical bull mark + full 6-part animation spec:
   * glow ring halo, masked diagonal sheen, 4.0s breathing bull+ring, two opposite-speed
   * tilted elliptical orbital rings (true back/front layering), bias-reactive eye glow.
   */
  const getHeroBullSVG = (bias = 'BULLISH') => {
    const p = palette(bias);
    const mode = bias === 'BEARISH' ? 'bear' : bias === 'NEUTRAL' ? 'neutral' : 'bull';
    return `
      <div class="bull-hero-stage bull-mode-${mode}">
        <!-- Diffused outer halo glow (GPU opacity/transform only, synced to breathing) -->
        <div class="bull-halo-bloom" style="background:radial-gradient(circle, ${p.aura} 0%, ${p.auraMid} 42%, rgba(0,0,0,0) 70%)"></div>
        <svg viewBox="0 0 240 256" class="bull-hero-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Trader Pro Live animated gold bull reacting to ${p.plate} H4 bias">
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
            <radialGradient id="bhGlow" cx="50%" cy="46%" r="50%">
              <stop offset="0%" stop-color="${p.aura}"/>
              <stop offset="58%" stop-color="${p.auraMid}"/>
              <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
            </radialGradient>
            <linearGradient id="bhShineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="rgba(255,255,255,0)"/>
              <stop offset="44%" stop-color="rgba(255,248,214,0.62)"/>
              <stop offset="52%" stop-color="rgba(255,255,244,0.92)"/>
              <stop offset="100%" stop-color="rgba(255,255,255,0)"/>
            </linearGradient>
            <clipPath id="bhSilhouetteClip">
              ${SILHOUETTE_CLIP}
            </clipPath>
            <clipPath id="bhCrestClip">
              <circle cx="120" cy="116" r="88"/>
            </clipPath>
          </defs>

          <!-- Ambient inner glow synced to breath -->
          <circle cx="120" cy="116" r="108" fill="url(#bhGlow)" class="bull-aura-pulse"/>

          <!-- Faint elliptical orbital rings — BACK halves (behind bull) -->
          ${ellipticalOrbit(120, 118, 108, 34, -20, 'bull-orb-cw', p.orbitColor, p.orbitGlint, 'back', 'bhA', 1.15)}
          ${ellipticalOrbit(120, 118, 100, 29, 24, 'bull-orb-ccw', p.orbitColor, p.orbitGlint, 'back', 'bhB', 0.95)}

          <!-- Breathing bull + crisp thin gold ring group (4.0s ease-in-out) -->
          <g class="bull-crest-breathe">
            <!-- Crisp thin gold glow ring + subtle inner hairline -->
            <circle cx="120" cy="116" r="88" fill="rgba(8,10,14,0.62)" stroke="${p.ring}" stroke-width="1.85"/>
            <circle cx="120" cy="116" r="82" fill="none" stroke="rgba(255,245,200,0.2)" stroke-width="0.9"/>

            <!-- Canonical bull head -->
            <g transform="translate(20, 22)">
              ${bullPaths(p, 'bh')}
              <!-- Diagonal metallic sheen masked directly to bull silhouette -->
              <g clip-path="url(#bhSilhouetteClip)">
                <rect x="-120" y="-20" width="76" height="230" fill="url(#bhShineGrad)" class="bull-shine-bar"/>
              </g>
            </g>

            <!-- Subtle rim sheen across the crisp ring edge -->
            <g clip-path="url(#bhCrestClip)" opacity="0.22">
              <rect x="-40" y="0" width="52" height="240" fill="url(#bhShineGrad)" class="bull-shine-ring"/>
            </g>
          </g>

          <!-- Faint elliptical orbital rings — FRONT halves (in front of bull for 3D depth) -->
          ${ellipticalOrbit(120, 118, 108, 34, -20, 'bull-orb-cw', p.orbitColor, p.orbitGlint, 'front', 'bhA', 1.15)}
          ${ellipticalOrbit(120, 118, 100, 29, 24, 'bull-orb-ccw', p.orbitColor, p.orbitGlint, 'front', 'bhB', 0.95)}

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

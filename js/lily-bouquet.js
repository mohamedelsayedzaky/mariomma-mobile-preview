// Original procedural stippled bouquet, styled for the galaxy surprise.
    (function () {
      'use strict';


      const canvas = document.getElementById('flowerParticleCanvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;
      function showMessage(message) { console.warn(message); }

      const PALETTES = [[
        { dark:'#610615',base:'#c9122d',mid:'#ff2e4c',highlight:'#ff8da1',tip:'#ffd9e0',vein:'#3b020c',anther:'#ffe066',glow:'#ff2e4c' },
        { dark:'#5e0a3c',base:'#c21872',mid:'#f73b9a',highlight:'#ff96cc',tip:'#ffe0f0',vein:'#380424',anther:'#fef08a',glow:'#f73b9a' },
        { dark:'#6e4904',base:'#ca8a04',mid:'#facc15',highlight:'#fef08a',tip:'#fffbeb',vein:'#4a2b02',anther:'#f97316',glow:'#facc15' },
        { dark:'#7c341d',base:'#d96b43',mid:'#f7a072',highlight:'#ffd6ba',tip:'#fff3e8',vein:'#4f1d0e',anther:'#eab308',glow:'#f7a072' },
        { dark:'#806042',base:'#d6a16c',mid:'#f6c890',highlight:'#ffe6c3',tip:'#fff4df',vein:'#755033',anther:'#e9a629',glow:'#ffd59b' },
        { dark:'#6e1906',base:'#d93814',mid:'#ff6338',highlight:'#ffa88a',tip:'#ffe8df',vein:'#420d03',anther:'#fde047',glow:'#ff6338' },
        { dark:'#54061b',base:'#b50d3a',mid:'#ef2e61',highlight:'#ff85a6',tip:'#ffe0e8',vein:'#30020f',anther:'#facc15',glow:'#ef2e61' }
      ]];

      // Speed presets; the bouquet opens at a gentle 0.82x pace.
      const SPEEDS = [0.4, 0.6, 1.0, 1.5];
      let speedIndex = 1;
      let speedMultiplier = 0.82;
      let paletteIndex = 0;

      // Canvas dimensions
      let width = 0;
      let height = 0;
      let dpr = 1;

      // Animation timeline (in seconds)
      let elapsedTime = 0;
      let lastTimestamp = null;
      let rafId = null;
      let lastMobileDraw = 0;

      // Pointer parallax state (smoothly interpolated)
      let targetPointerX = 0;
      let targetPointerY = 0;
      let pointerX = 0;
      let pointerY = 0;

      // Offscreen pre-rendered radial gradient sprites (ZERO shadowBlur in render loop)
      let throatSprite = null;
      let goldenHeartSprite = null;
      let sparkleSprite = null;
      let haloSpriteCache = new Map();

      // Scene collections
      let stars = [];
      let stems = [];
      let sideBuds = [];
      let flowers = [];
      let sparkles = [];
      let burstParticles = [];
      let ribbonDots = [];
      let ribbonAnchor = { x: 0, y: 0, scale: 1 };
      let bouquetPivot = { x: 0, y: 0 };
      let bouquetRotation = 0;
      let bouquetYaw = 0;
      let targetBouquetYaw = 0;
      let bouquetYawCos = 1;
      let bouquetYawSin = 0;
      let perspectiveDistance = 2400;
      let pointerDrag = null;
      let reducedMotionMode = false;

      // Deterministic PRNG
      function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
          a |= 0;
          a = (a + 0x6d2b79f5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }

      function hexToRgb(hex) {
        const clean = hex.replace('#', '');
        const num = parseInt(clean, 16);
        return {
          r: (num >> 16) & 255,
          g: (num >> 8) & 255,
          b: num & 255
        };
      }

      function lerpRgb(c1, c2, t) {
        const k = Math.max(0, Math.min(1, t));
        return {
          r: Math.round(c1.r + (c2.r - c1.r) * k),
          g: Math.round(c1.g + (c2.g - c1.g) * k),
          b: Math.round(c1.b + (c2.b - c1.b) * k)
        };
      }

      function clamp01(v) {
        return Math.max(0, Math.min(1, v));
      }

      function projectPoint(x, y, z = 0) {
        const relX = x - bouquetPivot.x;
        const relY = y - bouquetPivot.y;
        const rotatedX = relX * bouquetYawCos + z * bouquetYawSin;
        const rotatedZ = -relX * bouquetYawSin + z * bouquetYawCos;
        const perspective = perspectiveDistance / Math.max(perspectiveDistance * 0.55, perspectiveDistance - rotatedZ);
        return {
          x: bouquetPivot.x + rotatedX * perspective,
          y: bouquetPivot.y + relY * perspective,
          scale: perspective,
          depth: rotatedZ
        };
      }

      function easeOutCubic(t) {
        const c = clamp01(t);
        return 1 - Math.pow(1 - c, 3);
      }

      // Softer easing curves for calm, gentle settling
      function easeOutQuart(t) {
        const c = clamp01(t);
        return 1 - Math.pow(1 - c, 4);
      }

      function easeInOutSine(t) {
        const c = clamp01(t);
        return -(Math.cos(Math.PI * c) - 1) / 2;
      }

      function easeInOutCubic(t) {
        const c = clamp01(t);
        return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
      }

      function easeOutBack(t) {
        const c = clamp01(t);
        const c1 = 1.35;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
      }

      function cubicBezier(p0, p1, p2, p3, u) {
        const inv = 1 - u;
        const inv2 = inv * inv;
        const inv3 = inv2 * inv;
        const u2 = u * u;
        const u3 = u2 * u;
        return {
          x: inv3 * p0.x + 3 * inv2 * u * p1.x + 3 * inv * u2 * p2.x + u3 * p3.x,
          y: inv3 * p0.y + 3 * inv2 * u * p1.y + 3 * inv * u2 * p2.y + u3 * p3.y
        };
      }

      // Pre-render dark radial throat depth & warm golden heart sprites
      function buildSprites() {
        // Dark velvet throat depth sprite
        throatSprite = document.createElement('canvas');
        throatSprite.width = 128;
        throatSprite.height = 128;
        const tctx = throatSprite.getContext('2d');
        const tg = tctx.createRadialGradient(64, 64, 2, 64, 64, 62);
        tg.addColorStop(0, 'rgba(6, 2, 8, 0.88)');
        tg.addColorStop(0.35, 'rgba(18, 5, 14, 0.58)');
        tg.addColorStop(0.7, 'rgba(18, 5, 14, 0.14)');
        tg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        tctx.fillStyle = tg;
        tctx.fillRect(0, 0, 128, 128);

        // Warm golden heart glow sprite inside each flower center
        goldenHeartSprite = document.createElement('canvas');
        goldenHeartSprite.width = 128;
        goldenHeartSprite.height = 128;
        const gctx = goldenHeartSprite.getContext('2d');
        const gg = gctx.createRadialGradient(64, 64, 2, 64, 64, 60);
        gg.addColorStop(0, 'rgba(255, 245, 195, 0.65)');
        gg.addColorStop(0.32, 'rgba(253, 224, 130, 0.34)');
        gg.addColorStop(0.68, 'rgba(245, 195, 110, 0.10)');
        gg.addColorStop(1, 'rgba(245, 195, 110, 0)');
        gctx.fillStyle = gg;
        gctx.fillRect(0, 0, 128, 128);

        // Soft warm sparkle/anther glow sprite
        sparkleSprite = document.createElement('canvas');
        sparkleSprite.width = 64;
        sparkleSprite.height = 64;
        const sctx = sparkleSprite.getContext('2d');
        const sg = sctx.createRadialGradient(32, 32, 1, 32, 32, 30);
        sg.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
        sg.addColorStop(0.28, 'rgba(255, 224, 130, 0.42)');
        sg.addColorStop(0.65, 'rgba(255, 180, 120, 0.10)');
        sg.addColorStop(1, 'rgba(255, 180, 120, 0)');
        sctx.fillStyle = sg;
        sctx.fillRect(0, 0, 64, 64);

        haloSpriteCache.clear();
      }

      // Pre-render soft per-flower colored ambient halo glow sprite (Enhancement #4)
      function getHaloSprite(hexColor) {
        if (haloSpriteCache.has(hexColor)) {
          return haloSpriteCache.get(hexColor);
        }
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 160;
        const hctx = c.getContext('2d');
        const rgb = hexToRgb(hexColor);
        const g = hctx.createRadialGradient(80, 80, 4, 80, 80, 78);
        g.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.24)`);
        g.addColorStop(0.45, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.09)`);
        g.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
        hctx.fillStyle = g;
        hctx.fillRect(0, 0, 160, 160);
        haloSpriteCache.set(hexColor, c);
        return c;
      }

      // Build twinkling white/blue background stars
      function buildStars() {
        const rng = mulberry32(9021);
        const count = Math.max(85, Math.min(185, Math.floor((width * height) / 9000)));
        stars = [];
        for (let i = 0; i < count; i++) {
          const isBlue = rng() > 0.56;
          stars.push({
            x: rng() * width,
            y: rng() * height,
            size: 1.0 + rng() * 1.8,
            phase: rng() * Math.PI * 2,
            speed: 0.8 + rng() * 2.0,
            baseAlpha: 0.16 + rng() * 0.52,
            color: isBlue ? '#bfdbfe' : '#f8fafc',
            depth: 0.25 + rng() * 0.75
          });
        }
      }

      // Build floating pollen sparkles
      function buildSparkles() {
        const rng = mulberry32(5519 + paletteIndex * 41);
        const minDim = Math.min(width, height);
        sparkles = [];
        const count = 28;
        for (let i = 0; i < count; i++) {
          const angle = rng() * Math.PI * 2;
          const dist = (0.14 + rng() * 0.34) * minDim;
          sparkles.push({
            baseX: width * 0.5 + Math.cos(angle) * dist * 1.08,
            baseY: height * 0.43 + Math.sin(angle) * dist * 0.84,
            driftX: (rng() - 0.5) * 26,
            phase: rng() * Math.PI * 2,
            speed: 0.6 + rng() * 1.0,
            size: 1.8 + rng() * 2.6,
            haloSize: 12 + rng() * 16,
            color: rng() > 0.45 ? '#fef08a' : (rng() > 0.5 ? '#fbcfe8' : '#ffffff')
          });
        }
      }

      // Build dotted golden-white ribbon tie gathering the stems at the base
      function buildRibbon(originX, originY, scale) {
        ribbonAnchor = { x: originX, y: originY - 68 * scale, scale };
        ribbonDots = [];
        const rng = mulberry32(7731);
        const rx = 36 * scale;
        const ry = 9 * scale;

        // Horizontal wrap band
        for (let i = 0; i < 82; i++) {
          const t = i / 81;
          const x = (t * 2 - 1) * rx;
          const curveY = Math.sin(t * Math.PI) * ry;
          const bandY = (rng() - 0.5) * 12 * scale;
          ribbonDots.push({
            x,
            y: curveY + bandY,
            size: (1.7 + rng() * 1.35) * scale,
            color: rng() > 0.42 ? '#f8d96d' : '#fff5d9'
          });
        }

        // Left & right delicate bow loops
        for (let side of [-1, 1]) {
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * Math.PI * 2;
            const lx = side * (20 + Math.cos(a) * 16) * scale;
            const ly = (-3 + Math.sin(a) * 10) * scale;
            ribbonDots.push({
              x: lx,
              y: ly,
              size: (1.5 + rng() * 1.2) * scale,
              color: rng() > 0.5 ? '#f6d66e' : '#fff8e7'
            });
          }
          // Flowing ribbon tails
          for (let i = 0; i < 30; i++) {
            const u = i / 29;
            const tx = side * (8 + u * 27 + Math.sin(u * 3.2) * 3.5) * scale;
            const ty = (8 + u * 43) * scale;
            ribbonDots.push({
              x: tx + (rng() - 0.5) * 2.5 * scale,
              y: ty + (rng() - 0.5) * 2 * scale,
              size: (1.4 + rng() * 1.05) * scale,
              color: rng() > 0.45 ? '#f5d36a' : '#fff4cf'
            });
          }
        }

        // A fuller knot visually cinches the wider wrap around the stems.
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2;
          ribbonDots.push({
            x: Math.cos(a) * 7 * scale,
            y: -3 * scale + Math.sin(a) * 5.5 * scale,
            size: (1.8 + rng() * 1.15) * scale,
            color: i % 3 === 0 ? '#fff9e7' : '#f4cf63'
          });
        }
      }

      // Build stems, curved leaves, 3 closed side buds, ribbon, and 11 enhanced stippled lilies
      function buildBouquet() {
        const palette = PALETTES[paletteIndex];
        const rng = mulberry32(2026 + paletteIndex * 131);

        const minDim = Math.min(width, height);
        const scale = Math.max(0.62, Math.min(1.42, minDim / 590));

        const baseOffset = Math.max(70, Math.min(112, height * 0.13));
        const originX = width * 0.5;
        const mobileLift = width <= 620 ? height * 0.09 : 0;
        const originY = height - baseOffset - mobileLift;

        buildRibbon(originX, originY, scale);

        // Layered lilies across 3 depth layers, including the left bud as a full bloom.
        const flowerSpecs = [
          // Back row (layer 0)
          [-0.68, 0.54, 0.92, -0.46, 0, 1],
          [-0.28, 0.64, 0.98, -0.18, 0, 2],
          [ 0.02, 0.69, 1.06,  0.03, 0, 0],
          [ 0.34, 0.63, 0.98,  0.22, 0, 3],
          [ 0.70, 0.53, 0.90,  0.48, 0, 4],

          // Mid row (layer 1)
          [-0.50, 0.45, 1.04, -0.34, 1, 5],
          [-0.14, 0.50, 1.08, -0.10, 1, 1],
          [ 0.22, 0.49, 1.06,  0.14, 1, 2],
          [ 0.54, 0.43, 1.02,  0.36, 1, 6],

          // Front focal lilies (layer 2)
          [-0.26, 0.36, 1.02, -0.22, 2, 0],
          [ 0.16, 0.35, 1.04,  0.18, 2, 4],

          // The former left-side bud now opens into a lily like the rest.
          [-0.82, 0.42, 0.86, -0.58, 1, 0],

          // The two remaining buds now bloom into full lilies as well.
          [ 0.80, 0.45, 0.84,  0.58, 1, 2],
          [ 0.08, 0.78, 0.82,  0.09, 0, 1]
        ];

        const sideBudSpecs = [];

        const spreadX = Math.min(width * 0.31, 190 * scale);
        const maxStemH = Math.min(height * 0.64, 432 * scale);
        bouquetPivot = { x: originX, y: originY - 68 * scale };
        perspectiveDistance = Math.max(2500, width * 5.5);

        stems = [];
        sideBuds = [];
        flowers = [];

        // Keep standalone foliage stems tucked into the center of the bouquet.
        const foliageCount = 10;
        for (let f = 3; f < 7; f++) {
          const norm = (f / (foliageCount - 1)) * 2 - 1;
          const startX = originX + norm * 16 * scale + (rng() - 0.5) * 7 * scale;
          const startY = originY;
          const fh = maxStemH * (0.38 + rng() * 0.34);
          const endX = originX + norm * spreadX * (0.85 + rng() * 0.36);
          const endY = originY - fh;
          const cp1 = { x: startX + norm * spreadX * 0.22, y: startY - fh * 0.38 };
          const cp2 = { x: endX - norm * 14 * scale, y: startY - fh * 0.72 };

          const dots = [];
          const dCount = Math.floor(62 * scale);
          for (let d = 0; d < dCount; d++) {
            const u = rng();
            const thick = (3.4 - u * 2.1) * scale;
            const ang = rng() * Math.PI * 2;
            const dist = rng() * thick;
            dots.push({
              u,
              dx: Math.cos(ang) * dist,
              dy: Math.sin(ang) * dist,
              size: (1.4 + rng() * 1.6) * scale,
              shade: rng()
            });
          }

          stems.push({
            p0: { x: startX, y: startY },
            cp1,
            cp2,
            p3: { x: endX, y: endY },
            depthZ: norm * 34 * scale,
            delay: rng() * 0.25,
            dots,
            leaves: [],
            scale
          });
        }

        // Helper to build a stem with slender curved leaves
        function createStem(normX, hFactor, idx, extraLeaves) {
          const startX = originX + normX * 20 * scale + (rng() - 0.5) * 6 * scale;
          const startY = originY;
          const stemH = maxStemH * hFactor;
          const endX = originX + normX * spreadX + (rng() - 0.5) * 9 * scale;
          const endY = originY - stemH;

          const cp1 = {
            x: startX + normX * spreadX * 0.25 + (rng() - 0.5) * 10 * scale,
            y: startY - stemH * 0.35
          };
          const cp2 = {
            x: startX + normX * spreadX * 0.80 + (rng() - 0.5) * 10 * scale,
            y: startY - stemH * 0.74
          };

          const dots = [];
          const dCount = Math.floor(104 * scale);
          for (let d = 0; d < dCount; d++) {
            const u = rng();
            const thick = (4.9 - u * 1.8) * scale;
            const ang = rng() * Math.PI * 2;
            const dist = rng() * thick;
            dots.push({
              u,
              dx: Math.cos(ang) * dist,
              dy: Math.sin(ang) * dist,
              size: (1.5 + rng() * 1.7) * scale,
              shade: rng()
            });
          }

          const leaves = [];
          const leafCount = extraLeaves ? 3 : 2;
          for (let l = 0; l < leafCount; l++) {
            const uAttach = 0.22 + l * 0.22 + rng() * 0.06;
            const side = l % 2 === 0 ? 1 : -1;
            const leafLen = (78 + rng() * 44) * scale;
            const leafWid = (11 + rng() * 5) * scale;
            const baseAngle = (side > 0 ? -0.62 : Math.PI + 0.62) + normX * 0.24 + (rng() - 0.5) * 0.18;

            const stipples = [];
            const sCount = Math.floor(52 * scale);
            for (let s = 0; s < sCount; s++) {
              const tAlong = rng();
              const env = Math.sin(Math.pow(tAlong, 0.75) * Math.PI);
              const cross = (rng() * 2 - 1) * leafWid * env;
              stipples.push({
                tAlong,
                cross,
                size: (1.4 + rng() * 1.4) * scale,
                shade: rng()
              });
            }

            leaves.push({
              uAttach,
              angle: baseAngle,
              len: leafLen,
              curve: (rng() > 0.5 ? 1 : -1) * 0.17,
              stipples
            });
          }

          const stem = {
            p0: { x: startX, y: startY },
            cp1,
            cp2,
            p3: { x: endX, y: endY },
            delay: (idx % 5) * 0.055 + rng() * 0.07,
            growthDuration: 2.9,
            dots,
            leaves,
            scale
          };
          stems.push(stem);
          return stem;
        }

        // Build 3 closed side buds
        sideBudSpecs.forEach((spec, idx) => {
          const [normX, hFactor, tiltRad, palOff] = spec;
          const stem = createStem(normX, hFactor, idx + 15, false);
          const depthZ = Math.sin(normX * 1.15) * 160 * scale;
          stem.depthZ = depthZ;
          const colors = palette[(palOff + idx) % palette.length];
          const budDots = [];
          const count = 46;
          for (let i = 0; i < count; i++) {
            const t = i / count;
            const env = Math.sin(t * Math.PI);
            const side = (rng() * 2 - 1) * env;
            budDots.push({
              x: side * 11 * scale,
              y: -t * 32 * scale,
              size: (1.8 + rng() * 1.5) * scale,
              color: t > 0.65 ? colors.highlight : (t > 0.28 ? colors.mid : colors.dark)
            });
          }
          sideBuds.push({
            x: stem.p3.x,
            y: stem.p3.y,
            depthZ,
            tiltRad,
            colors,
            delay: 2.9 + idx * 0.18,
            swayPhase: rng() * Math.PI * 2,
            dots: budDots
          });
        });

        // Build each of the 14 lilies with ALL 5 artistic enhancements
        flowerSpecs.forEach((spec, idx) => {
          const [normX, hFactor, sizeFactor, tiltRad, depthLayer, colorOffset] = spec;
          const stem = createStem(normX, hFactor, idx, true);
          const depthZ = (Math.sin(normX * 1.15) * 160 + (depthLayer - 1) * 62) * scale;
          stem.depthZ = depthZ;

          const colors = palette[(colorOffset + idx) % palette.length];
          const cDark = hexToRgb(colors.dark);
          const cBase = hexToRgb(colors.base);
          const cMid = hexToRgb(colors.mid);
          const cHighlight = hexToRgb(colors.highlight);
          const cTip = hexToRgb(colors.tip);
          const cVein = hexToRgb(colors.vein);

          const flowerRadius = (62 * sizeFactor) * scale;
          const depthDim = depthLayer === 0 ? 0.80 : (depthLayer === 1 ? 0.91 : 1.0);
          const depthAlpha = depthLayer === 0 ? 0.80 : (depthLayer === 1 ? 0.92 : 1.0);

          // Staggered cascading bloom: center hero blooms first, then inner ring, then outer flowers
          const distFromCenterX = Math.abs(normX);
          const bloomDelayOrder = distFromCenterX * 1.45 + (depthLayer === 0 ? 0.12 : 0.0);

          const petals = [];
          for (let p = 0; p < 6; p++) {
            const isInner = p % 2 === 1;
            // Organic irregularity in angle, length, and width
            const baseAngle = (p * Math.PI * 2) / 6 - Math.PI / 2 + (rng() - 0.5) * 0.14;
            const pLen = flowerRadius * (isInner ? 0.93 : 1.05) * (0.89 + rng() * 0.22);
            // Slightly wider, softer petals
            const pWid = pLen * (isInner ? 0.48 : 0.53) * (0.92 + rng() * 0.18);

            // Natural Petal Curl (graceful left/right bend toward tip)
            const curlDir = (p % 2 === 0 ? 1 : -1) * (0.75 + rng() * 0.5);
            const curlAmt = curlDir * pWid * (0.24 + rng() * 0.20);

            const dotCount = Math.floor((isInner ? 140 : 156) * scale);
            const particles = [];

            for (let k = 0; k < dotCount; k++) {
              const v = Math.pow(rng(), 0.82);
              // Rounder, gentler lily petal tip envelope (less sharp/spiky)
              const env = Math.pow(Math.sin(Math.pow(v, 0.78) * Math.PI), 0.78);
              const uRaw = rng() * 2 - 1;
              const uSigned = Math.sign(uRaw) * Math.pow(Math.abs(uRaw), 0.76);
              const w = uSigned * pWid * 0.5 * env;
              const distFromCenter = Math.abs(uSigned);

              // Base longitudinal gradient
              let rgb;
              if (v < 0.24) {
                rgb = lerpRgb(cDark, cBase, v / 0.24);
              } else if (v < 0.74) {
                rgb = lerpRgb(cBase, cMid, (v - 0.24) / 0.50);
              } else {
                rgb = lerpRgb(cMid, cTip, (v - 0.74) / 0.26);
              }

              // Enhancement #2: Delicate central midrib & secondary flanking veins
              if (distFromCenter < 0.09) {
                // Bright luminous center midrib
                rgb = lerpRgb(rgb, cHighlight, 0.56);
              } else if (distFromCenter >= 0.09 && distFromCenter < 0.18) {
                // Dark crease flanking the central vein
                rgb = lerpRgb(rgb, cVein, 0.34);
              } else if (Math.abs(distFromCenter - 0.42) < 0.07 || Math.abs(distFromCenter - 0.66) < 0.06) {
                // Secondary parallel veins
                rgb = lerpRgb(rgb, cVein, 0.28);
              } else if (distFromCenter > 0.80) {
                // Luminous edge rim highlight
                rgb = lerpRgb(rgb, cTip, 0.38);
              }

              const grain = (0.74 + rng() * 0.54) * depthDim;
              const rr = Math.min(255, Math.round(rgb.r * grain));
              const gg = Math.min(255, Math.round(rgb.g * grain));
              const bb = Math.min(255, Math.round(rgb.b * grain));

              particles.push({
                v,
                w,
                color: `rgb(${rr},${gg},${bb})`,
                size: (1.5 + rng() * 1.95) * scale,
                alpha: (0.68 + rng() * 0.32) * depthAlpha
              });
            }

            // Subtle stray stipple dots outside petal edges (hand-drawn feel)
            const strayCount = Math.floor(14 * scale);
            for (let s = 0; s < strayCount; s++) {
              const v = 0.18 + rng() * 0.76;
              const env = Math.pow(Math.sin(Math.pow(v, 0.78) * Math.PI), 0.78);
              const side = rng() > 0.5 ? 1 : -1;
              const w = side * pWid * 0.5 * env + side * (2.5 + rng() * 6.5) * scale;
              particles.push({
                v,
                w,
                color: rng() > 0.45 ? colors.highlight : colors.tip,
                size: (1.1 + rng() * 1.3) * scale,
                alpha: (0.30 + rng() * 0.35) * depthAlpha
              });
            }

            petals.push({
              angle: baseAngle,
              isInner,
              len: pLen,
              wid: pWid,
              curlAmt,
              delay: (isInner ? 0.12 : 0.0) + (p % 3) * 0.04,
              particles
            });
          }

          // Stamens & anthers radiating from the lily throat
          const stamens = [];
          const stamenCount = 6;
          for (let s = 0; s < stamenCount; s++) {
            const sAngle = (s / stamenCount) * Math.PI * 2 + (rng() - 0.5) * 0.28;
            stamens.push({
              angle: sAngle,
              len: flowerRadius * (0.39 + rng() * 0.14),
              antherColor: colors.anther
            });
          }

          flowers.push({
            x: stem.p3.x,
            y: stem.p3.y,
            depthZ,
            tiltRad,
            depthLayer,
            depthAlpha,
            colors,
            radius: flowerRadius,
            petals,
            stamens,
            scale,
            swayPhase: rng() * Math.PI * 2,
            bloomOffset: bloomDelayOrder + rng() * 0.10
          });
        });

        flowers.sort((a, b) => a.depthLayer - b.depthLayer);
        const frontFlowers = flowers;
        flowers = [];
        const faceDirections = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
        frontFlowers.forEach(flower => {
          faceDirections.forEach(faceYaw => flowers.push({ ...flower, faceYaw }));
        });
      }

      // Click/tap pollen burst spawner
      function spawnPollenBurst(x, y) {
        const colors = ['#fef08a', '#fbcfe8', '#ffffff', '#fde68a'];
        for (let i = 0; i < 18; i++) {
          const ang = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.3;
          const speed = 28 + Math.random() * 68;
          burstParticles.push({
            x,
            y,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed - 14,
            life: 1.0,
            decay: 0.75 + Math.random() * 0.55,
            size: 2.0 + Math.random() * 2.2,
            color: colors[i % colors.length]
          });
        }
      }

      function resizeCanvas() {
        try {
          width = window.innerWidth || document.documentElement.clientWidth || 800;
          height = window.innerHeight || document.documentElement.clientHeight || 600;
          const mobileCanvas = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
          dpr = Math.min(window.devicePixelRatio || 1, mobileCanvas ? 0.85 : 1.5);

          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          buildSprites();
          buildStars();
          buildSparkles();
          buildBouquet();
        } catch (err) {
          showMessage('تعذر إعادة تحجيم اللوحة.', true);
        }
      }

      // Background with pure #050507 and twinkling stars with parallax
      function drawBackground(time) {
        ctx.fillStyle = '#050507';
        ctx.fillRect(0, 0, width, height);

        for (let i = 0; i < stars.length; i++) {
          const st = stars[i];
          const twinkle = 0.5 + 0.5 * Math.sin(time * st.speed + st.phase);
          const sx = st.x - pointerX * 12 * st.depth;
          const sy = st.y - pointerY * 10 * st.depth;
          ctx.globalAlpha = st.baseAlpha * (0.35 + 0.65 * twinkle);
          ctx.fillStyle = st.color;
          ctx.fillRect(sx, sy, st.size, st.size);
        }
        ctx.globalAlpha = 1;
      }

      // Phase 1: Stems & slender curved leaves (softer olive/sage green tones & calm pace)
      function drawStem(stem, time) {
        const stemProgress = easeOutQuart((time - stem.delay) / (stem.growthDuration || 3.4));
        if (stemProgress <= 0) return;

        const swayAmt = time > 7.2 ? Math.min(1, (time - 7.2) / 1.8) : 0;
        const breeze = Math.sin((time - 7.2) * 0.38 + stem.p3.x * 0.01) * 2.2 * swayAmt;
        const pxShift = pointerX * 8;
        const pyShift = pointerY * 5;

        for (let d = 0; d < stem.dots.length; d++) {
          const dot = stem.dots[d];
          if (dot.u > stemProgress) continue;

          const pt = cubicBezier(stem.p0, stem.cp1, stem.cp2, stem.p3, dot.u);
          const x = pt.x + (breeze + pxShift) * dot.u * dot.u + dot.dx;
          const y = pt.y + pyShift * dot.u * dot.u + dot.dy;
          const projected = projectPoint(x, y, (stem.depthZ || 0) * dot.u + dot.dx * 0.46);

          ctx.fillStyle = dot.shade > 0.68
            ? '#7cf080'
            : (dot.shade > 0.32 ? '#2bc965' : '#117442');
          ctx.globalAlpha = 0.9;
          ctx.fillRect(projected.x, projected.y, dot.size * projected.scale, dot.size * projected.scale);
        }

        for (let l = 0; l < stem.leaves.length; l++) {
          const leaf = stem.leaves[l];
          const lProg = easeOutQuart((stemProgress - leaf.uAttach * 0.72) / 0.38);
          if (lProg <= 0) continue;

          const attach = cubicBezier(stem.p0, stem.cp1, stem.cp2, stem.p3, leaf.uAttach);
          const lx = attach.x + (breeze + pxShift) * leaf.uAttach * leaf.uAttach;
          const ly = attach.y + pyShift * leaf.uAttach * leaf.uAttach;
          const curLen = leaf.len * Math.max(0, lProg);
          const cosA = Math.cos(leaf.angle);
          const sinA = Math.sin(leaf.angle);

          for (let s = 0; s < leaf.stipples.length; s++) {
            const st = leaf.stipples[s];
            if (st.tAlong > Math.min(1, lProg)) continue;
            const along = st.tAlong * curLen;
            const arch = Math.sin(st.tAlong * Math.PI) * curLen * leaf.curve;
            const px = lx + cosA * along - sinA * (st.cross + arch);
            const py = ly + sinA * along + cosA * (st.cross + arch);
            const projected = projectPoint(px, py, (stem.depthZ || 0) * leaf.uAttach + st.cross * 0.48);

            ctx.fillStyle = st.shade > 0.66
              ? '#a0f27d'
              : (st.shade > 0.30 ? '#3bd46b' : '#168048');
            ctx.globalAlpha = 0.88;
            ctx.fillRect(projected.x, projected.y, st.size * projected.scale, st.size * projected.scale);
          }
        }
        ctx.globalAlpha = 1;
      }

      // Draw dotted golden-white ribbon tie
      function drawRibbon(time) {
        const alpha = easeOutCubic((time - 2.0) / 0.9);
        if (alpha <= 0) return;
        for (let i = 0; i < ribbonDots.length; i++) {
          const d = ribbonDots[i];
          const projected = projectPoint(ribbonAnchor.x + d.x, ribbonAnchor.y + d.y, d.x * 0.28);
          ctx.globalAlpha = alpha * 0.92;
          ctx.fillStyle = d.color;
          ctx.fillRect(projected.x, projected.y, d.size * projected.scale, d.size * projected.scale);
        }
      }

      // Phase 2: 3 closed side buds
      function drawSideBud(bud, time) {
        const prog = easeOutQuart((time - bud.delay) / 1.25);
        if (prog <= 0) return;

        const swayAmt = time > 7.2 ? Math.min(1, (time - 7.2) / 1.8) : 0;
        const breezeX = Math.sin((time - 7.2) * 0.38 + bud.x * 0.01) * 2.2 * swayAmt;
        const swayRot = Math.sin((time - 7.2) * 0.34 + bud.swayPhase) * 0.022 * swayAmt;

        const angle = bud.tiltRad + swayRot;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const baseX = bud.x + breezeX + pointerX * 8;
        const baseY = bud.y + pointerY * 5;
        for (let i = 0; i < bud.dots.length; i++) {
          const d = bud.dots[i];
          const localX = d.x * prog;
          const localY = d.y * prog;
          const rotatedX = localX * cos - localY * sin;
          const rotatedY = localX * sin + localY * cos;
          const projected = projectPoint(baseX + rotatedX, baseY + rotatedY, (bud.depthZ || 0) + rotatedX * 0.28);
          ctx.fillStyle = d.color;
          ctx.fillRect(projected.x, projected.y, d.size * prog * projected.scale, d.size * prog * projected.scale);
        }
        ctx.globalAlpha = 1;
      }

      // Phases 2, 3 & 4: Blooming 6-petal lilies with calmer wave & golden heart glow
      function drawFlower(flower, time) {
        const facing = Math.cos(bouquetYaw + (flower.faceYaw || 0));
        if (facing <= 0.06) return;
        const facingAlpha = facing * facing;
        const budStart = 2.9 + flower.bloomOffset * 0.7;
        const budProgress = easeOutQuart((time - budStart) / 1.2);
        if (budProgress <= 0) return;

        const bloomStart = 4.05 + flower.bloomOffset;
        const bloomProgress = easeInOutSine((time - bloomStart) / 3.2);

        const breathAmt = time > 8.0 ? Math.min(1, (time - 8.0) / 2.2) : 0;
        const breathScale = 1 + Math.sin((time - 8.0) * 0.44 + flower.swayPhase) * 0.014 * breathAmt;
        const breezeX = Math.sin((time - 8.0) * 0.38 + flower.x * 0.01) * 2.1 * breathAmt;
        const breezeY = Math.cos((time - 8.0) * 0.32 + flower.swayPhase) * 1.35 * breathAmt;
        const swayRot = Math.sin((time - 8.0) * 0.34 + flower.swayPhase) * 0.022 * breathAmt;
        const depthParallax = 0.65 + flower.depthLayer * 0.25;
        const centerX = flower.x + breezeX + pointerX * 10 * depthParallax;
        const centerY = flower.y + breezeY + pointerY * 7 * depthParallax;
        const centerZ = flower.depthZ || 0;
        const flowerAngle = flower.tiltRad * 0.45 + swayRot;
        const flowerCos = Math.cos(flowerAngle);
        const flowerSin = Math.sin(flowerAngle);
        const faceCos = Math.cos(flower.faceYaw || 0);
        const faceSin = Math.sin(flower.faceYaw || 0);

        function projectLocal(localX, localY, localZ = 0) {
          const x = (localX * flowerCos - localY * flowerSin) * breathScale;
          const y = (localX * flowerSin + localY * flowerCos) * breathScale;
          const depth = localZ + x * 0.22;
          return projectPoint(centerX + x * faceCos + depth * faceSin, centerY + y, centerZ - x * faceSin + depth * faceCos);
        }

        function drawGlow(sprite, radius, alpha) {
          const point = projectLocal(0, 0, radius * 0.12);
          const yawWidth = Math.max(0.26, Math.abs(Math.cos(bouquetYaw + (flower.faceYaw || 0))) + Math.abs(Math.sin(bouquetYaw + (flower.faceYaw || 0))) * 0.18);
          ctx.save();
          ctx.globalAlpha = alpha * facingAlpha;
          ctx.translate(point.x, point.y);
          ctx.scale(point.scale * yawWidth, point.scale);
          ctx.drawImage(sprite, -radius, -radius, radius * 2, radius * 2);
          ctx.restore();
        }

        // Enhancement #4: Soft per-flower colored ambient halo glow via offscreen sprite
        if (bloomProgress > 0.05) {
          const haloSprite = getHaloSprite(flower.colors.glow);
          const haloR = flower.radius * (1.55 + 0.55 * bloomProgress);
          drawGlow(haloSprite, haloR, bloomProgress * 0.85 * flower.depthAlpha);
        }

        // Phase 2 bud transitioning into bloom
        if (bloomProgress < 0.85) {
          const budAlpha = (1 - Math.max(0, (bloomProgress - 0.15) / 0.7)) * Math.min(1, budProgress) * facingAlpha;
          const budH = 26 * flower.scale * budProgress;
          const budW = 12 * flower.scale * budProgress;
          ctx.globalAlpha = budAlpha;
          for (let i = 0; i < 42; i++) {
            const t = i / 42;
            const env = Math.sin(t * Math.PI);
            const side = ((i * 73) % 100) / 50 - 1;
            const bx = side * budW * env;
            const by = -t * budH;
            const point = projectLocal(bx, by, flower.scale * 3);
            ctx.fillStyle = t > 0.65 ? flower.colors.highlight : (t > 0.3 ? flower.colors.mid : flower.colors.dark);
            ctx.globalAlpha = budAlpha;
            ctx.fillRect(point.x, point.y, 2.2 * flower.scale * point.scale, 2.2 * flower.scale * point.scale);
          }
          ctx.globalAlpha = 1;
        }

        // Phase 3: 6 stippled petals with natural curl, veins, and organic edges
        if (bloomProgress > 0.01) {
          for (let p = 0; p < flower.petals.length; p++) {
            const petal = flower.petals[p];
            const pProg = easeOutQuart(clamp01((bloomProgress - petal.delay) / (1 - petal.delay)));
            if (pProg <= 0) continue;

            const openAngle = petal.angle * (0.28 + 0.72 * pProg);
            const petalCos = Math.cos(openAngle);
            const petalSin = Math.sin(openAngle);

            const lenScale = 0.25 + 0.75 * pProg;
            const widScale = 0.32 + 0.68 * pProg;
            const curlNow = petal.curlAmt * pProg;
            const alphaBoost = Math.min(1, pProg * 1.4);

            const particles = petal.particles;
            for (let k = 0; k < particles.length; k++) {
              const pt = particles[k];
              if (pt.v > pProg * 1.08) continue;

              // Enhancement #1: Quadratic curl offset bends tips gracefully left/right
              const curlOffset = curlNow * pt.v * pt.v;
              const localX = pt.w * widScale + curlOffset;
              const localY = -pt.v * petal.len * lenScale;
              const petalX = localX * petalCos - localY * petalSin;
              const petalY = localX * petalSin + localY * petalCos;
              const petalDepth = pt.v * petal.len * 0.38 + Math.abs(pt.w) * 0.25;
              const point = projectLocal(petalX, petalY, petalDepth);

              ctx.globalAlpha = pt.alpha * alphaBoost * facingAlpha;
              ctx.fillStyle = pt.color;
              const pointSize = pt.size * point.scale;
              ctx.fillRect(point.x - pointSize * 0.5, point.y - pointSize * 0.5, pointSize, pointSize);
            }
          }

          // Rich dark radial Throat Depth sprite stamped beneath golden heart
          if (throatSprite && bloomProgress > 0.2) {
            const tr = flower.radius * 0.36 * bloomProgress;
            drawGlow(throatSprite, tr, clamp01((bloomProgress - 0.2) / 0.5) * 0.86);
          }

          // Warm Golden Heart glow sprite lighting up the flower center
          if (goldenHeartSprite && bloomProgress > 0.25) {
            const hr = flower.radius * 0.44 * bloomProgress;
            drawGlow(goldenHeartSprite, hr, clamp01((bloomProgress - 0.25) / 0.5) * 0.88);
          }

          // Stamens & anthers with pre-rendered soft glow sprite
          if (bloomProgress > 0.38) {
            const stAlpha = clamp01((bloomProgress - 0.38) / 0.45) * facingAlpha;
            for (let s = 0; s < flower.stamens.length; s++) {
              const st = flower.stamens[s];
              const sLen = st.len * bloomProgress;
              const sx = Math.cos(st.angle) * sLen;
              const sy = Math.sin(st.angle) * sLen;

              ctx.globalAlpha = stAlpha;
              for (let d = 1; d <= 6; d++) {
                const f = d / 6;
                const point = projectLocal(sx * f, sy * f, sx * f * 0.16 + 2);
                ctx.fillStyle = f > 0.65 ? '#fef9c3' : '#fde047';
                const dotSize = 1.8 * flower.scale * point.scale;
                ctx.fillRect(point.x - dotSize * 0.5, point.y - dotSize * 0.5, dotSize, dotSize);
              }

              // Soft glow halo around anther via offscreen sprite
              if (sparkleSprite) {
                const gr = 9 * flower.scale;
                const point = projectLocal(sx, sy, sx * 0.16 + 2);
                const yawWidth = Math.max(0.26, Math.abs(Math.cos(bouquetYaw)) + Math.abs(Math.sin(bouquetYaw)) * 0.18);
                ctx.save();
                ctx.globalAlpha = stAlpha * 0.72;
                ctx.translate(point.x, point.y);
                ctx.scale(point.scale * yawWidth, point.scale);
                ctx.drawImage(sparkleSprite, -gr, -gr, gr * 2, gr * 2);
                ctx.restore();
              }

              // Crisp anther core
              const anther = projectLocal(sx, sy, sx * 0.16 + 2);
              ctx.globalAlpha = stAlpha;
              ctx.fillStyle = st.antherColor;
              ctx.fillRect(anther.x - 2.1 * flower.scale * anther.scale, anther.y - 1.5 * flower.scale * anther.scale, 4.2 * flower.scale * anther.scale, 3.0 * flower.scale * anther.scale);
            }
          }
          ctx.globalAlpha = 1;
        }

        ctx.globalAlpha = 1;
      }

      // Floating pollen sparkles (Phase 4)
      function drawSparkles(time) {
        if (time < 4.2) return;
        const fadeIn = clamp01((time - 4.2) / 1.8);

        for (let i = 0; i < sparkles.length; i++) {
          const sp = sparkles[i];
          const t = time * sp.speed + sp.phase;
          const x = sp.baseX + Math.sin(t) * sp.driftX - pointerX * 14;
          const y = sp.baseY + Math.cos(t * 0.7) * 14 + ((time * 8 + sp.phase * 10) % 40) * -0.5 - pointerY * 10;
          const pulse = 0.35 + 0.65 * Math.sin(t * 1.9);

          if (sparkleSprite) {
            const hr = sp.haloSize * (0.75 + 0.3 * pulse);
            ctx.globalAlpha = fadeIn * pulse * 0.42;
            ctx.drawImage(sparkleSprite, x - hr * 0.5, y - hr * 0.5, hr, hr);
          }

          ctx.globalAlpha = fadeIn * pulse * 0.85;
          ctx.fillStyle = sp.color;
          ctx.fillRect(x - sp.size * 0.5, y - sp.size * 0.5, sp.size, sp.size);
        }
        ctx.globalAlpha = 1;
      }

      // Interactive click/tap pollen bursts
      function updateAndDrawBursts(dt) {
        for (let i = burstParticles.length - 1; i >= 0; i--) {
          const p = burstParticles[i];
          p.life -= dt * p.decay;
          if (p.life <= 0) {
            burstParticles.splice(i, 1);
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.96;
          p.vy += 12 * dt;

          if (sparkleSprite) {
            const hr = p.size * 5.2;
            ctx.globalAlpha = p.life * 0.45;
            ctx.drawImage(sparkleSprite, p.x - hr * 0.5, p.y - hr * 0.5, hr, hr);
          }
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        }
        ctx.globalAlpha = 1;
      }

      function drawBouquet(time) {
        ctx.save();
        ctx.translate(bouquetPivot.x, bouquetPivot.y);
        ctx.rotate(bouquetRotation);
        ctx.translate(-bouquetPivot.x, -bouquetPivot.y);

        const depthOf = item => -((item.x ?? item.p3.x) - bouquetPivot.x) * bouquetYawSin + (item.depthZ || 0) * bouquetYawCos;
        const orderedStems = stems.slice().sort((a, b) => depthOf(a) - depthOf(b));
        const orderedBuds = sideBuds.slice().sort((a, b) => depthOf(a) - depthOf(b));
        const orderedFlowers = flowers.slice().sort((a, b) => depthOf(a) - depthOf(b));

        for (let i = 0; i < orderedStems.length; i++) drawStem(orderedStems[i], time);
        drawRibbon(time);
        for (let i = 0; i < orderedBuds.length; i++) drawSideBud(orderedBuds[i], time);
        for (let i = 0; i < orderedFlowers.length; i++) drawFlower(orderedFlowers[i], time);

        ctx.restore();
      }

      function drawStaticScene(time) {
        drawBackground(time);
        drawBouquet(time);
        drawSparkles(time);
        updateAndDrawBursts(0);
      }

      // Ultra-fast 60fps animation loop (zero shadowBlur)
      const mobileFrameQuery = window.matchMedia('(max-width: 700px), (pointer: coarse)');
      function animate(timestamp) {
        try {
          const mobileFrame = mobileFrameQuery.matches;
          if (mobileFrame && lastMobileDraw && timestamp - lastMobileDraw < 40) {
            rafId = requestAnimationFrame(animate);
            return;
          }
          lastMobileDraw = timestamp;
          if (lastTimestamp === null) {
            lastTimestamp = timestamp;
          }
          const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
          lastTimestamp = timestamp;

          elapsedTime += dt * speedMultiplier;
          const yawDelta = ((targetBouquetYaw - bouquetYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          bouquetYaw += yawDelta * Math.min(1, dt * 11);
          bouquetYawCos = Math.cos(bouquetYaw);
          bouquetYawSin = Math.sin(bouquetYaw);

          // Smooth pointer parallax easing
          pointerX += (targetPointerX - pointerX) * Math.min(1, dt * 6);
          pointerY += (targetPointerY - pointerY) * Math.min(1, dt * 6);
          const idleSway = 0;
          bouquetRotation += (idleSway - bouquetRotation) * Math.min(1, dt * 2.4);

          drawBackground(elapsedTime);
          drawBouquet(elapsedTime);

          drawSparkles(elapsedTime);
          updateAndDrawBursts(dt);
          if(elapsedTime>=12&&burstParticles.length===0){rafId=null;return;}
          rafId = requestAnimationFrame(animate);
        } catch (err) {
          showMessage('حدث خطأ أثناء تشغيل الرسم.', true);
          if (rafId) cancelAnimationFrame(rafId);
        }
      }

      // Pointer / touch events
      function updatePointer(clientX, clientY) {
        if (!width || !height) return;
        targetPointerX = 0; targetPointerY = 0;
      }

      let active = false;
      function stop() {
        active = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
        pointerDrag = null;
        bouquetRotation = 0;
        bouquetYaw = 0;
        targetBouquetYaw = 0;
        bouquetYawCos = 1;
        bouquetYawSin = 0;
        canvas.closest('.flower-surprise')?.classList.remove('is-dragging');
      }
      function start() {
        stop();
        resizeCanvas();
        elapsedTime = 0;
        lastTimestamp = null;
        lastMobileDraw = 0;
        burstParticles = [];
        bouquetYaw = 0;
        targetBouquetYaw = 0;
        bouquetYawCos = 1;
        bouquetYawSin = 0;
        reducedMotionMode = window.matchMedia('(prefers-reduced-motion: reduce)').matches
          || document.documentElement.classList.contains('mobile-lite');
        if (reducedMotionMode) {
          elapsedTime = 12;
          active = true;
          drawStaticScene(elapsedTime);
          return;
        }
        active = true;
        rafId = requestAnimationFrame(animate);
      }
      canvas.addEventListener('pointermove', e => {
        if (!active) return;
        if (pointerDrag && pointerDrag.id === e.pointerId) {
          const dx = e.clientX - pointerDrag.lastX;
          pointerDrag.lastX = e.clientX;
          if (Math.abs(e.clientX - pointerDrag.startX) > 5) {
            pointerDrag.moved = true;
            canvas.closest('.flower-surprise')?.classList.add('is-dragging');
          }
          if (pointerDrag.moved) {
            targetPointerX = 0;
            targetPointerY = 0;
            targetBouquetYaw = (targetBouquetYaw + dx * 0.006 + Math.PI * 2) % (Math.PI * 2);
            if (reducedMotionMode) {
              bouquetYaw = targetBouquetYaw;
              bouquetYawCos = Math.cos(bouquetYaw);
              bouquetYawSin = Math.sin(bouquetYaw);
              drawStaticScene(elapsedTime);
            }
          }
          return;
        }
        updatePointer(e.clientX, e.clientY);
      });
      canvas.addEventListener('pointerdown', e => {
        if (!active) return;
        pointerDrag = { id: e.pointerId, startX: e.clientX, lastX: e.clientX, moved: false };
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      });
      const finishPointer = (e, canceled = false) => {
        if (!pointerDrag || pointerDrag.id !== e.pointerId) return;
        if (!pointerDrag.moved && !canceled) {
          spawnPollenBurst(e.clientX, e.clientY);
          if (reducedMotionMode) drawStaticScene(elapsedTime);
          else if(!rafId)rafId=requestAnimationFrame(animate);
        }
        pointerDrag = null;
        canvas.closest('.flower-surprise')?.classList.remove('is-dragging');
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        if (reducedMotionMode) {
          bouquetRotation = 0;
          drawStaticScene(elapsedTime);
        }
      };
      canvas.addEventListener('pointerup', e => finishPointer(e));
      canvas.addEventListener('pointercancel', e => finishPointer(e, true));
      canvas.addEventListener('lostpointercapture', e => finishPointer(e, true));
      canvas.addEventListener('pointerleave', () => {
        if (!pointerDrag) {
          targetPointerX = 0;
          targetPointerY = 0;
        }
      });
      window.addEventListener('resize', () => { if (active) resizeCanvas(); }, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        } else if (active && !rafId && !reducedMotionMode) {
          lastTimestamp = null;
          lastMobileDraw = 0;
          rafId = requestAnimationFrame(animate);
        }
      });
      document.getElementById('restartFlowerSurprise')?.addEventListener('click', () => start());
      window.lilyBouquet = { start, stop };
    })();

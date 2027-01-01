'use strict';
document.addEventListener('touchstart', () => {}, { passive: true });
const $ = (q, root = document) => root.querySelector(q);
const $$ = (q, root = document) => [...root.querySelectorAll(q)];
function loadDeferredImages(root) {
  if (!root) return;
  const selector = 'img[data-src], img[loading="lazy"][src]';
  const images = root.matches?.(selector) ? [root] : root.querySelectorAll?.(selector) || [];
  images.forEach(image => {
    image.loading = 'eager';
    if (image.dataset.src) {
      image.src = image.dataset.src;
      image.removeAttribute('data-src');
    }
    // Kick off off-main-thread decoding immediately so the image is ready before it is painted.
    if (image.decode) image.decode().catch(() => {});
  });
}
function openGalaxyGallery(setId) {
  let overlay = document.getElementById('galaxyOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'galaxyOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'جلاكسيا هارت');
    overlay.innerHTML = '<button class="galaxy-close" type="button" aria-label="إغلاق المجرة">✕</button><iframe title="جلاكسيا هارت" allow="autoplay"></iframe>';
    document.body.append(overlay);
    overlay.querySelector('.galaxy-close').addEventListener('click', closeGalaxyGallery);
  }
  overlay.querySelector('iframe').src = `galaxy.html?set=${encodeURIComponent(setId || 'galaxy-heart')}&v=mobile-preview-9`;
  overlay.classList.add('is-open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('galaxy-open');
  overlay.querySelector('.galaxy-close').focus({ preventScroll: true });
}
function closeGalaxyGallery() {
  const overlay = document.getElementById('galaxyOverlay');
  if (!overlay) return;
  overlay.classList.remove('is-open');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.querySelector('iframe').src = 'about:blank';
  document.body.classList.remove('galaxy-open');
  document.getElementById('clawGrab')?.focus({ preventScroll: true });
}
// وضع المعاينة مفتوح: زر GO يفتح الرحلة في أي وقت للاختبار. (النسخة الرسمية بتتحط فيها false.)
const previewMode = true;
const localSectionPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
// منتصف الليل في القاهرة، 2 يناير 2027 (UTC+2).
const birthdayAt = new Date('2027-01-01T22:00:00Z');
const hourglassStartsAt = new Date('2026-12-01T22:00:00Z');
// العداد مصفّر والساعة الرملية فاضية جاهزين للحظة الميلاد. عطّله لو حبيت الرجوع للعد التنازلي.
const arrivalPreview = false;
const arrivalReached = () => arrivalPreview || !!(birthdayAt && Date.now() >= birthdayAt.getTime());
let started = false;
let selectedOrb = null;
let remainingOrbs = 6;
let angle = 0;
let candleOut = false;
let toastTimer;
let micStream = null, micContext = null, micFrame = 0;
let journeyMotionPromise = null, travelerDragInitialized = false;
const journeyMotionFiles = [
  'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js',
  'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/Draggable.min.js',
  'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/MotionPathPlugin.min.js'
];
function prepareJourneyMotion() {
  if (window.gsap && window.Draggable && window.MotionPathPlugin) return Promise.resolve(true);
  if (!journeyMotionPromise) {
    journeyMotionPromise = (async () => {
      const loadScript = src => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src; script.async = false;
        script.onload = resolve; script.onerror = () => reject(new Error(`Could not load ${src}`));
        document.head.append(script);
      });
      await loadScript(journeyMotionFiles[0]);
      await Promise.all(journeyMotionFiles.slice(1).map(loadScript));
      window.gsap?.registerPlugin(window.Draggable, window.MotionPathPlugin);
      return true;
    })().catch(error => {
      journeyMotionPromise = null;
      console.warn('Journey animations could not be prepared.', error);
      return false;
    });
  }
  return journeyMotionPromise;
}
function seedStars() {
  const field = $("#stars");
  const starCount = matchMedia('(max-width: 620px)').matches ? 14 : matchMedia('(max-width: 1024px)').matches ? 22 : 48;
  for (let i = 0; i < starCount; i += 1) {
    const star = document.createElement("i"); star.className = "star";
    star.style.left = Math.random() * 100 + "%"; star.style.top = Math.random() * 100 + "%";
    star.style.opacity = String(.13 + Math.random() * .42); star.style.animationDelay = Math.random() * 4 + "s";
    star.style.setProperty("--drift-x", (Math.random() * 20 - 10).toFixed(1) + "px"); star.style.setProperty("--drift-y", (Math.random() * 22 - 11).toFixed(1) + "px"); star.style.animationDuration = 14 + Math.random() * 22 + "s"; field.append(star);
  }
}
seedStars();
function deferOffscreenImages() {
  const images = [...document.querySelectorAll('img[data-src], img[loading="lazy"][src]')];
  const loadImage = image => {
    image.loading = 'eager';
    if (image.dataset.src) {
      image.src = image.dataset.src;
      image.removeAttribute('data-src');
    }
    if (image.decode) image.decode().catch(() => {});
  };
  if (!('IntersectionObserver' in window)) { images.forEach(loadImage); return; }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      loadImage(entry.target);
      observer.unobserve(entry.target);
    });
  }, { rootMargin: matchMedia('(max-width: 820px)').matches ? '360px 0px' : '500px 0px' });
  images.forEach(image => observer.observe(image));
}
deferOffscreenImages();
function preloadSection(selector) {
  const root = $(selector);
  if (!root) return Promise.resolve();
  // Warm both deferred (data-src) and native lazy images so a section never reveals undecoded art.
  const images = [...root.querySelectorAll('img[data-src], img[loading="lazy"][src]')];
  if (!images.length) return Promise.resolve();
  const waits = images.map(image => new Promise(resolve => {
    let done = false;
    const finish = () => { if (done) return; done = true; if (image.decode) image.decode().catch(() => {}); resolve(); };
    if (image.complete && image.naturalWidth && !image.dataset.src) { finish(); return; }
    image.addEventListener('load', finish, { once: true });
    image.addEventListener('error', finish, { once: true });
    window.setTimeout(finish, 7000);
    image.loading = 'eager';
    if (image.dataset.src) { image.src = image.dataset.src; image.removeAttribute('data-src'); }
  }));
  return Promise.race([Promise.all(waits), new Promise(resolve => window.setTimeout(resolve, 7000))]);
}
function preloadAsset(url) {
  return new Promise(resolve => {
    const image = new Image();
    image.decoding = 'async';
    let settled = false;
    const finish = () => { if (settled) return; settled = true; if (image.decode) image.decode().catch(() => {}); resolve(); };
    image.onload = finish; image.onerror = finish;
    window.setTimeout(finish, 8000);
    image.src = url;
  });
}
function prefetchFont(url) {
  try { fetch(url, { cache: 'force-cache' }).catch(() => {}); } catch (_) {}
}
// Warm the following screens in the background once the premiere screen is settled, so opening the journey shows images immediately.
let journeyPrimeStarted = false;
let journeyPrimeScheduled = false;
async function primeJourneyMedia() {
  if (journeyPrimeStarted || navigator.connection?.saveData) return;
  journeyPrimeStarted = true;
  await Promise.all([preloadSection('#startResponse'), preloadSection('#birthdayWelcome')]);
  prefetchFont('assets/fonts/Tajawal-Regular.ttf');
  const steps = [
    () => preloadSection('#letterScrollStage'),
    () => preloadSection('#flightScreen'),
    () => preloadAsset('assets/boy-gesture-sheet.webp'),
    () => preloadSection('#clawScreen'),
    () => preloadSection('#crosswordSurprise'),
    () => preloadSection('#xoSurprise')
  ];
  for (const step of steps) {
    await step();
    // Yield to the main thread between sections so background warming never competes with an active animation.
    await new Promise(resolve => {
      if ('requestIdleCallback' in window) requestIdleCallback(resolve, { timeout: 500 });
      else window.setTimeout(resolve, 120);
    });
  }
}
function scheduleJourneyPrime() {
  if (journeyPrimeScheduled) return;
  journeyPrimeScheduled = true;
  const startWhenIdle = () => {
    if (journeyPrimeStarted) return;
    const run = () => { if (!document.hidden) primeJourneyMedia(); };
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 600 });
    else window.setTimeout(run, 250);
  };
  const afterStyles = () => {
    if (document.readyState === 'complete') startWhenIdle();
    else {
      window.addEventListener('load', startWhenIdle, { once: true });
      window.setTimeout(startWhenIdle, 1800);
    }
  };
  const link = document.getElementById('mainStylesheet');
  if (window.__stylesReady || !link) afterStyles();
  else { link.addEventListener('load', afterStyles, { once: true }); window.setTimeout(afterStyles, 4000); }
}
scheduleJourneyPrime();
// Tubes Cursor background by Kevin Levron; visual adaptation for this personal, non-commercial page.
let tubeBackgroundDisabled = false;
function stopTubesBackground() {
  tubeBackgroundDisabled = true;
  if (window.stopBirthdayTubes) { window.stopBirthdayTubes(); return; }
  const canvas = $('#tubeBackground');
  if (!canvas) return;
  canvas.hidden = true;
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}
async function initTubesBackground() {
  const canvas = $("#tubeBackground");
  if (!canvas || tubeBackgroundDisabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const module = await import('https://cdn.jsdelivr.net/npm/threejs-components@0.0.19/build/cursors/tubes1.min.js');
    if (tubeBackgroundDisabled) return;
    const TubesCursor = module.default;
    const coarsePointer = matchMedia('(pointer: coarse)').matches;
    window.birthdayTubeBackground = TubesCursor(canvas, {
      tubes: {
        colors: ["#f967fb", "#53bc28", "#6958d5"],
        lights: { intensity: 200, colors: ["#83f36e", "#fe8a2e", "#ff008a", "#60aed5"] },
        ...(coarsePointer ? { minTubularSegments: 24, maxTubularSegments: 64 } : {})
      }
    });
    // Touch devices get a lighter rig: fewer tube segments, a 0.8x backing store and a ~30fps frame cap.
    // The renderer instance and loop callbacks live under the wrapper's .three; the frame cap re-drives them.
    const tubeEngine = window.birthdayTubeBackground?.three;
    const capTubeFrameRate = () => {
      let elapsed = 0, lastTick = 0;
      tubeEngine.renderer.setAnimationLoop((now) => {
        if (lastTick && now - lastTick < 30) return;
        const delta = lastTick ? Math.min(0.1, (now - lastTick) / 1000) : 0.016;
        lastTick = now; elapsed += delta;
        const clock = { elapsed, delta };
        tubeEngine.onBeforeRender(clock); tubeEngine.render(); tubeEngine.onAfterRender(clock);
      });
    };
    if (tubeEngine && coarsePointer) {
      tubeEngine.minPixelRatio = 0.8; tubeEngine.maxPixelRatio = 0.8; tubeEngine.resize();
      capTubeFrameRate();
      document.addEventListener("visibilitychange", () => { if (!document.hidden) capTubeFrameRate(); });
    }
    let lastUserMove = performance.now(), cursor = { x: window.innerWidth / 2, y: window.innerHeight / 2 }, cursorPointerType = "mouse", lastTouchAt = -Infinity, touchStart = null, touchDragged = false, touchCanRandomize = false;
    let idleTarget = null, idleFrom = null, idleStarted = 0, idleDuration = 0, idleFrameTimer = 0, idleStartTimer = 0;
    const dispatchCursor = (x, y) => {
      canvas.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, pointerId: 1, pointerType: cursorPointerType, bubbles: false }));
      canvas.dispatchEvent(new MouseEvent("mousemove", { clientX: x, clientY: y, bubbles: false }));
    };
    const isControl = (target) => target instanceof Element && !!target.closest("button,a,input,textarea,select,[role='button'],[role='switch']");
    const randomizeTubes = () => {
      const tubes = window.birthdayTubeBackground?.tubes;
      if (!tubes?.setColors || !tubes?.setLightsColors) return;
      tubes.setColors(randomColors(3)); tubes.setLightsColors(randomColors(4));
    };
    const stopIdleMotion = () => {
      clearTimeout(idleFrameTimer); clearTimeout(idleStartTimer);
      idleFrameTimer = idleStartTimer = 0; idleTarget = null;
    };
    window.stopBirthdayTubes = () => {
      tubeBackgroundDisabled = true;
      stopIdleMotion();
      canvas.hidden = true;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    };
    const moveIdleTubes = () => {
      if (document.hidden || !idleTarget) { idleFrameTimer = 0; return; }
      const time = performance.now(), t = Math.min(1, (time - idleStarted) / idleDuration), eased = t * t * (3 - 2 * t);
      cursor = { x: idleFrom.x + (idleTarget.x - idleFrom.x) * eased, y: idleFrom.y + (idleTarget.y - idleFrom.y) * eased };
      dispatchCursor(cursor.x, cursor.y);
      if (t >= 1) {
        idleFrameTimer = 0; idleTarget = null;
        scheduleIdleMotion(coarsePointer ? 1100 + Math.random() * 1300 : 900 + Math.random() * 1400);
        return;
      }
      idleFrameTimer = setTimeout(moveIdleTubes, coarsePointer ? 50 : 34);
    };
    const scheduleIdleMotion = (delay = 2400) => {
      clearTimeout(idleStartTimer); idleStartTimer = 0;
      if (document.hidden) return;
      idleStartTimer = setTimeout(() => {
        idleStartTimer = 0; idleFrom = cursor;
        idleTarget = { x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight };
        idleStarted = performance.now(); idleDuration = coarsePointer ? 3200 + Math.random() * 1900 : 2600 + Math.random() * 1800;
        moveIdleTubes();
      }, delay);
    };
    window.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch") return;
      stopIdleMotion();
      touchStart = { x: event.clientX, y: event.clientY };
      touchDragged = false;
      touchCanRandomize = !isControl(event.target);
      lastTouchAt = performance.now();
      cursorPointerType = "touch";
      cursor = { x: event.clientX, y: event.clientY };
      idleTarget = null;
      dispatchCursor(cursor.x, cursor.y);
    }, { passive: true });
    window.addEventListener("pointerup", (event) => {
      if (event.pointerType !== "touch") return;
      const moved = touchStart ? Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) : Infinity;
      lastTouchAt = performance.now();
      if (touchCanRandomize && !touchDragged && moved <= 8 && !isControl(event.target)) randomizeTubes();
      touchStart = null; touchDragged = false; touchCanRandomize = false;
      scheduleIdleMotion();
    }, { passive: true });
    window.addEventListener("pointercancel", (event) => {
      if (event.pointerType !== "touch") return;
      touchStart = null; touchDragged = false; touchCanRandomize = false;
      scheduleIdleMotion();
    }, { passive: true });
    window.addEventListener("pointermove", (event) => {
      lastUserMove = performance.now(); cursorPointerType = event.pointerType || "mouse"; if (cursorPointerType === "touch") { lastTouchAt = lastUserMove; if (touchStart && Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) > 8) touchDragged = true; } cursor = { x: event.clientX, y: event.clientY };
      stopIdleMotion(); scheduleIdleMotion(); dispatchCursor(cursor.x, cursor.y);
    }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopIdleMotion(); else scheduleIdleMotion(900);
    });
    scheduleIdleMotion();
    const randomColors = (count) => Array.from({ length: count }, () => "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0"));
    window.addEventListener("click", (event) => {
      if (event.pointerType === "touch" || performance.now() - lastTouchAt < 700 || isControl(event.target)) return;
      randomizeTubes();
    });
  } catch (error) {
    canvas.hidden = true;
    console.warn('Interactive background could not be loaded.', error);
  }
}
function scheduleTubesBackground() {
  // The tubes are decorative and are stopped as soon as the birthday journey starts.
  // Load them after the first paint on every device; touch devices render at 1x (see initTubesBackground).
  if (navigator.connection?.saveData) return;
  const startWhenIdle = () => {
    const run = () => { if (!document.hidden) initTubesBackground(); };
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 7000 });
    else window.setTimeout(run, 1800);
  };
  if (document.readyState === 'complete') startWhenIdle();
  else window.addEventListener('load', startWhenIdle, { once: true });
}
scheduleTubesBackground();
document.addEventListener("dblclick", async (event) => {
  const target = event.target.nodeType === 1 ? event.target : event.target.parentElement;
  if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
  const selected = window.getSelection()?.toString().trim();
  const textNode = target?.closest("h1,h2,h3,p,span,small,b,strong,em,button,article,footer,li,div");
  const text = selected || textNode?.innerText?.trim();
  if (!text) return;
  event.preventDefault();
  try {
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); }
      catch (_) {
        const field = document.createElement("textarea"); field.value = text; field.style.position = "fixed"; field.style.opacity = "0";
        document.body.append(field); field.select(); document.execCommand("copy"); field.remove();
      }
    } else {
      const field = document.createElement("textarea"); field.value = text; field.style.position = "fixed"; field.style.opacity = "0";
      document.body.append(field); field.select(); document.execCommand("copy"); field.remove();
    }

  } catch (_) { toast("مش قادر أنسخ النص دلوقتي"); }
});
function toast(message) {
  const box = $("#toast"); box.textContent = message; box.classList.add("show"); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("show"), 2600);
}
function celebrate(count) {
  const layer = $("#celebration");
  for (let burst = 0; burst < 3; burst += 1) {
    const x = 16 + Math.random() * 68, y = 15 + Math.random() * 43;
    for (let i = 0; i < count / 3; i += 1) {
      const a = Math.PI * 2 * i / (count / 3), r = 45 + Math.random() * 90;
      const spark = document.createElement("i"); spark.className = Math.random() > .5 ? "spark soft" : "spark";
      spark.style.left = x + "%"; spark.style.top = y + "%";
      spark.style.setProperty("--x", Math.cos(a) * r + "px"); spark.style.setProperty("--y", Math.sin(a) * r + "px");
      layer.append(spark); setTimeout(() => spark.remove(), 1500);
    }
  }
}
function ensureFullStyles() {
  if (window.__stylesReady) return Promise.resolve();
  const link = document.getElementById('mainStylesheet');
  if (!link) return Promise.resolve();
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      link.media = 'all';
      window.__stylesReady = true;
      resolve();
    };
    link.addEventListener('load', finish, { once: true });
    if (link.media === 'all' || link.dataset.loaded === '1') finish();
    window.setTimeout(finish, 2600);
  });
}
// باقة الورد ثلاثية الأبعاد ثقيلة (313KB) وبتظهر في آخر الرحلة، فبتتحمّل في الخلفية بعد GO مش مع فتح الصفحة.
let lilyBouquetPromise = null;
function loadLilyBouquet() {
  if (window.lilyBouquet) return Promise.resolve(window.lilyBouquet);
  if (!lilyBouquetPromise) {
    lilyBouquetPromise = new Promise(resolve => {
      const script = document.createElement('script');
      script.src = 'js/lily-bouquet.js?v=41';
      script.async = true;
      script.onload = () => resolve(window.lilyBouquet || null);
      script.onerror = () => { lilyBouquetPromise = null; resolve(null); };
      document.head.append(script);
    });
  }
  return lilyBouquetPromise;
}
// موسيقى عيد الميلاد: أول أغنية بتبدأ فورًا بصوتها الكامل من غير تداخل، ولما تخلص بتبدأ التانية بتداخل هادي،
// وبعدها الأغنيتين بيتبادلوا بتداخل خفيف من غير ما الصوت يقف، وبيموتوا مع قفل المتصفح.
const MUSIC_TRACKS = ['assets/audio/happy-birthday.mp3', 'assets/audio/bahibbak-ana.m4a'];
const MUSIC_VOLUME = .5;
const MUSIC_XFADE = 1.8; // ثواني التداخل بين آخر أغنية وبداية اللي بعدها
const birthdayMusic = { state: null, muted: false };
function setBirthdayMusicMuted(muted) {
  birthdayMusic.muted = !!muted;
  const state = birthdayMusic.state;
  if (state) {
    if (state.master) {
      const now = state.ctx.currentTime, target = muted ? .0001 : MUSIC_VOLUME;
      try {
        state.master.gain.cancelScheduledValues(now);
        state.master.gain.setValueAtTime(Math.max(.0001, state.master.gain.value), now);
        state.master.gain.exponentialRampToValueAtTime(target, now + .14);
      } catch (e) { /* audio graph already closed */ }
    }
    if (state.fallback) state.fallback.forEach(el => { if (el._ramp) window.clearInterval(el._ramp); el.volume = muted ? 0 : Math.min(MUSIC_VOLUME, (el.volume || 0) || MUSIC_VOLUME); });
  }
  const btn = document.getElementById('musicMuteBtn');
  if (btn) {
    btn.classList.toggle('is-muted', !!muted);
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.setAttribute('aria-label', muted ? 'تشغيل الصوت' : 'كتم الصوت');
  }
}
function playBirthdayMusicFallback() {
  const state = { ctx: null, master: null, source: null, fallback: [], current: 0 };
  const targetVol = () => (birthdayMusic.muted ? 0 : MUSIC_VOLUME);
  const els = MUSIC_TRACKS.map(src => {
    const el = document.createElement('audio');
    el.src = src; el.preload = 'auto';
    document.body.appendChild(el);
    return el;
  });
  state.fallback = els;
  birthdayMusic.state = state;
  const ramp = (el, from, to, ms, done) => {
    window.clearInterval(el._ramp);
    const t0 = performance.now(); el.volume = from;
    el._ramp = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) { window.clearInterval(el._ramp); el._ramp = 0; if (done) done(); }
    }, 90);
  };
  const playIndex = (index, fadeIn) => {
    const el = els[index];
    el._switching = false;
    try { el.currentTime = 0; } catch (e) {}
    el.volume = fadeIn ? 0 : targetVol();
    const playing = el.play();
    if (playing && playing.catch) playing.catch(() => {});
    state.current = index; state.source = el;
    if (fadeIn) ramp(el, 0, targetVol(), MUSIC_XFADE * 1000);
  };
  els.forEach((el, i) => el.addEventListener('timeupdate', () => {
    if (state.current !== i || el._switching) return;
    const rest = (el.duration || 0) - el.currentTime;
    if (rest > 0 && rest <= MUSIC_XFADE) {
      el._switching = true;
      playIndex(i === 0 ? 1 : 0, true);
      ramp(el, el.volume, 0, MUSIC_XFADE * 1000, () => { el.pause(); el._switching = false; });
    }
  }));
  els[0].addEventListener('ended', () => { if (state.current === 0 && !els[0]._switching) playIndex(1, true); });
  els[1].addEventListener('ended', () => { if (state.current === 1 && !els[1]._switching) playIndex(0, true); });
  playIndex(0, false);
}
function startBirthdayMusic() {
  if (birthdayMusic.state) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) { playBirthdayMusicFallback(); return; }
  const ctx = new AudioCtx(); // created inside the GO gesture so autoplay policy lets it run
  const master = ctx.createGain();
  master.gain.setValueAtTime(birthdayMusic.muted ? .0001 : MUSIC_VOLUME, ctx.currentTime);
  master.connect(ctx.destination);
  const state = { ctx, master, source: null, buffers: [], loading: [], current: null, fallback: null };
  birthdayMusic.state = state;
  const loadTrack = index => {
    if (!state.loading[index]) {
      state.loading[index] = fetch(MUSIC_TRACKS[index], { cache: 'default' })
        .then(res => { if (!res.ok) throw new Error('music request failed'); return res.arrayBuffer(); })
        .then(ab => ctx.decodeAudioData(ab))
        .then(buffer => { state.buffers[index] = buffer; return buffer; });
    }
    return state.loading[index];
  };
  const startTrack = (index, first) => {
    const buffer = state.buffers[index];
    if (!buffer) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    if (first) {
      gain.gain.setValueAtTime(1, now); // first track starts at full volume right away: no fade-in
    } else {
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(1, now + MUSIC_XFADE);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain); gain.connect(master);
    const prev = state.current;
    if (prev) {
      try {
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(Math.max(.0001, prev.gain.gain.value), now);
        prev.gain.gain.exponentialRampToValueAtTime(.0001, now + MUSIC_XFADE);
        prev.source.stop(now + MUSIC_XFADE + .05);
      } catch (e) { /* already stopped */ }
    }
    const entry = { index, source, gain, timer: 0 };
    state.current = entry;
    state.source = source;
    const delay = Math.max(50, (buffer.duration - MUSIC_XFADE) * 1000);
    entry.timer = window.setTimeout(() => {
      if (state !== birthdayMusic.state) return;
      const other = index === 0 ? 1 : 0;
      startTrack(state.buffers[other] ? other : index, false); // if the second track is missing, crossfade the first into itself
    }, delay);
    source.onended = () => {
      if (state.current !== entry) { try { source.disconnect(); gain.disconnect(); } catch (e) {} }
    };
    source.start(now);
  };
  (async () => {
    try {
      if (ctx.state === 'suspended') await ctx.resume();
      await loadTrack(0);
      if (state !== birthdayMusic.state) return;
      startTrack(0, true);
      loadTrack(1).catch(() => {});
    } catch (_) {
      try { ctx.close(); } catch (e) { /* already closed */ }
      if (birthdayMusic.state === state) birthdayMusic.state = null;
      if (!birthdayMusic.state) playBirthdayMusicFallback();
    }
  })();
}
const musicMuteBtn = document.getElementById('musicMuteBtn');
if (musicMuteBtn) musicMuteBtn.addEventListener('click', () => setBirthdayMusicMuted(!birthdayMusic.muted));
async function begin() {
  if (started || (!previewMode && !arrivalReached())) return;
  // Start the experience immediately. Optional drag helpers continue loading in the background.
  started = true;
  startBirthdayMusic();
  $("#startBtn").classList.remove("is-inviting");
  setHourglassHeat(0);
  await ensureFullStyles();
  document.body.classList.add("journey-open"); $("#countHint").textContent = "الليلة بدأت… خدي وقتك مع كل تفصيلة";
  stopTubesBackground();
  $("#experience").classList.add("is-open", "birthday-active");
  $("#birthdayWelcome").classList.add("is-active");
  window.scrollTo({ top: 0, behavior: "smooth" });
  window.requestAnimationFrame(drawBirthdayEnvelope);
  // Start the fireworks render loop before any image/decode work so the first frame is never delayed.
  launchFireworks();
  window.setTimeout(() => loadDeferredImages($("#birthdayWelcome")), 0);
  const warmBouquet = () => { loadLilyBouquet().then(bouquet => bouquet?.start()); };
  if (window.requestIdleCallback) window.requestIdleCallback(warmBouquet, { timeout: 5000 });
  else window.setTimeout(warmBouquet, 1400);
  const warmJourney = () => { if (!document.hidden) void primeJourneyMedia(); };
  if (!journeyPrimeStarted) {
    if (window.requestIdleCallback) window.requestIdleCallback(warmJourney, { timeout: 1200 });
    else window.setTimeout(warmJourney, 400);
  }
}
let startResponseShown = false, startResponseAt = 0;
$("#startBtn").addEventListener("click", () => {
  if (arrivalReached()) { begin(); return; }
  if (!startResponseShown) {
    startResponseShown = true; startResponseAt = Date.now(); $("#startResponse").hidden = false; $(".premiere-room").classList.add("has-response");
    return;
  }
  if (Date.now() - startResponseAt < 650) return;
  if (previewMode) begin(); else toast("سنعود في اليوم الموعود.. انتظرونا");
});
// Pull Cord Lamp interaction adapted from UI Moments (MIT license), fitted to the site palette.
const lampToggle = $('#lampToggle'); let lampPointer = null, skipLampClick = false;
function setLamp(on) {
  document.body.classList.toggle('is-lights-out', !on);
  lampToggle.setAttribute('aria-checked', String(on));
  lampToggle.setAttribute('aria-label', on ? 'إطفاء النور' : 'تشغيل النور');
  $('#lampHint').textContent = on ? 'نامي يا مريومه' : 'نامي بقى';
  lampToggle.classList.toggle('is-pulling', false);
}
lampToggle.addEventListener('pointerdown', e => { lampPointer = { y:e.clientY, pulled:false }; lampToggle.setPointerCapture(e.pointerId); });
lampToggle.addEventListener('pointermove', e => { if(!lampPointer)return; const dy=Math.max(0,e.clientY-lampPointer.y); lampToggle.style.setProperty('--cord-pull',Math.min(34,dy)+'px'); if(dy>24&&!lampPointer.pulled){lampPointer.pulled=true;lampToggle.classList.add('is-pulling');setLamp(lampToggle.getAttribute('aria-checked')!=='true');} });
lampToggle.addEventListener('pointerup',()=>{ if(lampPointer?.pulled){skipLampClick=true;setTimeout(()=>skipLampClick=false,0);} lampPointer=null;lampToggle.style.setProperty('--cord-pull','0px');lampToggle.classList.remove('is-pulling'); });
lampToggle.addEventListener('pointercancel',()=>{lampPointer=null;lampToggle.style.setProperty('--cord-pull','0px');lampToggle.classList.remove('is-pulling');});
lampToggle.addEventListener('click',e=>{if(skipLampClick){e.preventDefault();return;}setLamp(lampToggle.getAttribute('aria-checked')!=='true');});
$("#backHome").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
function chapterReady(id) {
  return ({ letter: $("#envelope").classList.contains("open"), flight: $("#flightProgress").style.width === "100%", game: remainingOrbs < 6, flowers: true, cake: candleOut, wish: true })[id] || false;
}
function chapterPrompt(id) {
  return ({ letter: "اسحبي الختم عشان تقري الرسالة الأول ✧", flight: "قرّبيها من الشخص اللي مستنيها فوق ✧", game: "اختاري كرة مفاجأة الأول ✧", cake: "اتمني أمنية واطفي الشمعة الأول ✧" })[id] || "كمّلي اللحظة دي الأول ✧";
}
function openChapter(id) {
  if (!started) return;
  const current = $(".chapter.current")?.id, order = ["letter", "flight", "game", "flowers", "cake", "wish"];
  if (order.indexOf(id) > order.indexOf(current) && !chapterReady(current)) { toast(chapterPrompt(current)); return; }
  $$(".chapter").forEach((chapter) => chapter.classList.toggle("current", chapter.id === id));
  $$(".rail button").forEach((button) => button.classList.toggle("active", button.dataset.rail === id));
  window.scrollTo({ top: $("#experience").offsetTop, behavior: "smooth" });
}
$$(".next").forEach((button) => button.addEventListener("click", () => openChapter(button.dataset.next)));
$$(".rail button").forEach((button) => button.addEventListener("click", () => openChapter(button.dataset.rail)));
const journeyDock = $('#journeyDock'), journeyDockItems = $$('.dock-item'), clawScreen = $('#clawScreen'), lastPageButton = $('#lastPageButton'), dockLastPageButton = $('.dock-last-page');
let cakeStoryReady = false;
if (localSectionPreview) {
  document.body.classList.add('local-section-preview');
  journeyDockItems.forEach(item => { item.disabled = false; item.setAttribute('aria-disabled', 'false'); });
  if (dockLastPageButton) dockLastPageButton.hidden = false;
}
function setJourneyDockActive(name) {
  journeyDockItems.forEach(item => {
    const active = item.dataset.dock === name;
    item.classList.toggle('is-active', active);
    if (active) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}
let journeySwitchTimer = 0;
function activeJourneyScreen() {
  if (birthdayWelcome.classList.contains('is-active')) return birthdayWelcome;
  if (flightScreen.classList.contains('is-active')) return flightScreen;
  if (clawScreen?.classList.contains('is-active')) return clawScreen;
  return null;
}
function runJourneySwitch(target, commit) {
  window.clearTimeout(journeySwitchTimer);
  journeySwitchTimer = 0;
  [birthdayWelcome, flightScreen, clawScreen].forEach(el => el?.classList.remove('is-leaving'));
  const current = activeJourneyScreen();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!current || current === target || reduceMotion) { commit(); return; }
  current.classList.add('is-leaving');
  journeySwitchTimer = window.setTimeout(() => {
    journeySwitchTimer = 0;
    current.classList.remove('is-leaving');
    commit();
  }, 230);
}
function prepareFlightScreen() {
  birthdayWelcome.classList.remove('is-active', 'is-leaving');
  flightScreen.classList.remove('is-leaving');
  flightScreen.classList.add('is-active');
  if (flightState !== 'met' && flightState !== 'launching') flightState = 'waiting';
  if (!travelerDragInitialized) { setupTravelerDrag(); travelerDragInitialized = true; }
  loadDeferredImages(flightScreen);
  void prepareJourneyMotion();
  $('.boy-gesture-sprite')?.classList.add('is-playing');
}
function navigateJourney(name) {
  if (!started) {
    if (!localSectionPreview) return;
    void begin().then(() => navigateJourney(name));
    return;
  }
  if (name === 'welcome' || name === 'letter') {
    runJourneySwitch(birthdayWelcome, () => {
      clawScreen?.classList.remove('is-active'); clawScreen?.setAttribute('aria-hidden','true');
      flightScreen.classList.remove('is-active');
      birthdayWelcome.classList.remove('is-leaving');
      birthdayWelcome.classList.add('is-active');
      if (name === 'letter') loadDeferredImages($('#letterScrollStage'));
      setJourneyDockActive(name);
      requestAnimationFrame(() => (name === 'letter' ? $('#letterScrollStage') : $('#welcomeHero')).scrollIntoView({ behavior:'smooth', block:'start' }));
    });
    return;
  }
  if (name === 'claw') {
    if (!candleOut && !localSectionPreview) { toast('اطفي الشمعة الأول عشان تفتحي المفاجأة ✨'); return; }
    runJourneySwitch(clawScreen, () => {
      birthdayWelcome.classList.remove('is-active','is-leaving');
      flightScreen.classList.remove('is-active');
      clawScreen?.classList.remove('is-leaving');
      clawScreen?.classList.add('is-active'); clawScreen?.setAttribute('aria-hidden','false');
      loadDeferredImages(clawScreen);
      setJourneyDockActive('claw');
      requestAnimationFrame(() => clawScreen?.scrollIntoView({behavior:'smooth',block:'start'}));
    });
    return;
  }
  if (name === 'cake' && !cakeStoryReady && !localSectionPreview) return;
  runJourneySwitch(flightScreen, () => {
    clawScreen?.classList.remove('is-active'); clawScreen?.setAttribute('aria-hidden','true');
    prepareFlightScreen();
    if (name === 'flight' && cakeStoryReady) {
      flightScreen.classList.remove('cake-view');
      slingshotScene.classList.remove('cake-ready');
      cakeDock.classList.remove('cake-ready');
      cakeDock.setAttribute('aria-hidden', 'true');
    } else if (name === 'cake') {
      flightScreen.classList.add('cake-view');
      slingshotScene.classList.add('cake-ready');
      cakeDock.classList.add('cake-ready');
      cakeDock.setAttribute('aria-hidden', 'false');
    }
    setJourneyDockActive(name === 'cake' ? 'cake' : 'flight');
    requestAnimationFrame(() => flightScreen.scrollIntoView({ behavior:'smooth', block:'start' }));
  });
}
journeyDockItems.filter(item => item.dataset.dock !== 'flower-surprise' && item.dataset.dock !== 'last-page').forEach(item => item.addEventListener('click', () => navigateJourney(item.dataset.dock)));
dockLastPageButton?.addEventListener('click', () => window.openBirthdayLastPage?.());
function magnifyJourneyDock(clientX) {
  journeyDockItems.forEach(item => {
    const rect = item.getBoundingClientRect();
    const distance = Math.abs(clientX - (rect.left + rect.width / 2));
    const proximity = Math.max(0, 1 - distance / 100);
    item.style.setProperty('--dock-scale', (1 + proximity * .62).toFixed(3));
  });
}
function resetJourneyDockMagnification() { journeyDockItems.forEach(item => item.style.removeProperty('--dock-scale')); }
journeyDock?.addEventListener('pointermove', event => magnifyJourneyDock(event.clientX));
journeyDock?.addEventListener('pointerdown', event => magnifyJourneyDock(event.clientX));
journeyDock?.addEventListener('pointerleave', resetJourneyDockMagnification);
journeyDock?.addEventListener('pointerup', resetJourneyDockMagnification);
journeyDock?.addEventListener('pointercancel', resetJourneyDockMagnification);
let journeyDockScrollFrame = 0;
window.addEventListener('scroll', () => {
  if (!started || journeyDockScrollFrame) return;
  journeyDockScrollFrame = requestAnimationFrame(() => {
    journeyDockScrollFrame = 0;
    if (clawScreen?.classList.contains('is-active')) setJourneyDockActive('claw');
    else if (flightScreen.classList.contains('is-active')) {
      const rect = flightScreen.getBoundingClientRect();
      if (rect.top < innerHeight * .62 && rect.bottom > innerHeight * .38) setJourneyDockActive(flightScreen.classList.contains('cake-view') ? 'cake' : 'flight');
    } else {
      setJourneyDockActive($('#letterScrollStage').getBoundingClientRect().top < innerHeight * .52 ? 'letter' : 'welcome');
    }
  });
}, { passive:true });
const rollIndices = new WeakMap();
function setCountdownDigits(element, value) {
  const digits = [...value].map(Number);
  const strips = [...element.querySelectorAll('.count-roll-strip')];
  // Literal transform (not a CSS variable) keeps the digit roll on the compositor thread.
  const placeStrip = (strip, index) => { strip.style.transform = `translateY(${-index}em)`; };
  if (!element.dataset.rollReady) {
    const indices = [];
    element.replaceChildren();
    digits.forEach((digit, position) => {
      const window = document.createElement('span'); window.className = 'count-digit-window';
      const strip = document.createElement('span'); strip.className = 'count-roll-strip';
      for (let i = 0; i < 21; i += 1) { const item = document.createElement('i'); item.textContent = String(i % 10); strip.append(item); }
      indices[position] = 10 + digit;
      placeStrip(strip, indices[position]); window.append(strip); element.append(window);
    });
    rollIndices.set(element, indices);
    element.dataset.previousValue = value; element.dataset.rollReady = 'true'; element.setAttribute('aria-label', value); return;
  }
  const previous = [...element.dataset.previousValue].map(Number);
  const indices = rollIndices.get(element) || previous.map((digit) => 10 + digit);
  strips.forEach((strip, index) => {
    let step = digits[index] - previous[index];
    if (step > 5) step -= 10;
    if (step < -5) step += 10;
    if (!step) return;
    let current = indices[index];
    if (current + step < 2 || current + step > 18) {
      strip.style.transition = 'none';
      current = 10 + previous[index];
      placeStrip(strip, current);
      void strip.offsetHeight;
      strip.style.removeProperty('transition');
    }
    current += step; indices[index] = current;
    placeStrip(strip, current);
  });
  rollIndices.set(element, indices);
  // Only touch attributes when the value changes: re-setting them invalidates the cell and repaints the rolling strips.
  if (element.dataset.previousValue !== value) { element.dataset.previousValue = value; element.setAttribute('aria-label', value); }
}function countdownColor(progress) {
  const stops = [[157, 188, 190], [209, 190, 143], [210, 151, 133]];
  const amount = Math.max(0, Math.min(1, (1 - progress) * 1.45));
  const first = amount < .5 ? stops[0] : stops[1], second = amount < .5 ? stops[1] : stops[2];
  const mix = amount < .5 ? amount * 2 : (amount - .5) * 2;
  return `rgb(${first.map((channel, index) => Math.round(channel + (second[index] - channel) * mix)).join(' ')})`;
}
function updateHourglass(remaining) {
  const total = birthdayAt.getTime() - hourglassStartsAt.getTime();
  const fraction = Math.max(0, Math.min(1, remaining / total));
  const depthForAreaFraction = (amount, height, wideWidth, narrowWidth) => {
    if (amount <= 0) return 0;
    if (amount >= 1) return height;
    const taper = (wideWidth - narrowWidth) / height;
    const fullArea = ((wideWidth + narrowWidth) * height) / 2;
    const discriminant = Math.max(0, wideWidth ** 2 - 2 * taper * fullArea * amount);
    return (wideWidth - Math.sqrt(discriminant)) / taper;
  };
  const topDepth = depthForAreaFraction(fraction, 41, 44, 4);
  const topY = 16 + topDepth;
  const inset = topDepth * (20 / 41);
  const leftX = 28 + inset, rightX = 72 - inset;
  const drained = 1 - fraction;
  const bottomDepth = depthForAreaFraction(drained, 39, 44, 6);
  const bottomY = 104 - bottomDepth;
  const bottomInset = bottomDepth * (19 / 39);
  const bottomHalf = 22 - bottomInset;
  const bottomLeft = 50 - bottomHalf, bottomRight = 50 + bottomHalf;
  const topPath = "M28 16H72L" + rightX.toFixed(2) + " " + topY.toFixed(2) + "L" + leftX.toFixed(2) + " " + topY.toFixed(2) + "Z";
  const bottomPath = "M28 104H72L" + bottomRight.toFixed(2) + " " + bottomY.toFixed(2) + "L" + bottomLeft.toFixed(2) + " " + bottomY.toFixed(2) + "Z";
  const topSand = $("#hourglassTopSand"), bottomSand = $("#hourglassBottomSand");
  if (topSand.getAttribute("d") !== topPath) topSand.setAttribute("d", topPath);
  if (bottomSand.getAttribute("d") !== bottomPath) bottomSand.setAttribute("d", bottomPath);
  const stream = $("#hourglassStream"), streamPath = "M50 58V" + bottomY.toFixed(2);
  if (stream && stream.getAttribute("d") !== streamPath) stream.setAttribute("d", streamPath);
  const isRunning = Date.now() >= hourglassStartsAt.getTime() && remaining > 0;
  $("#hourglass").classList.toggle("is-running", isRunning);
  const hourglassLabel = fraction <= 0 ? "الساعة الرملية فرغت، وصل يوم الميلاد" : "الرمل المتبقي حتى عيد الميلاد";
  if ($("#hourglass").getAttribute("aria-label") !== hourglassLabel) $("#hourglass").setAttribute("aria-label", hourglassLabel);
}
const ARRIVAL_FX_KEY = "mariomma-arrival-fx-v1";
let arrivalFxFresh = false, lastFinalTickSecond = -1, hourglassHeat = -1;
function storedArrivalFxPlayed() {
  try { return localStorage.getItem(ARRIVAL_FX_KEY) === "done"; } catch (_) { return false; }
}
function markArrivalFxPlayed() {
  try { localStorage.setItem(ARRIVAL_FX_KEY, "done"); } catch (_) {}
}
function setHourglassHeat(heat) {
  const value = Math.round(Math.max(0, Math.min(1, heat)) * 1000) / 1000;
  if (value === hourglassHeat) return;
  hourglassHeat = value;
  $("#hourglass")?.style.setProperty("--hg-heat", String(value));
}
function pulseFinalSecond(secondValue) {
  if (secondValue === lastFinalTickSecond) return;
  lastFinalTickSecond = secondValue;
  const cell = $("#ss")?.closest(".count-cell");
  if (!cell) return;
  cell.classList.remove("is-final-tick");
  void cell.offsetWidth;
  cell.classList.add("is-final-tick");
}
function tick() {
  if (!birthdayAt) { $("#countHint").textContent = "حدّدي موعد عيد الميلاد قبل الإطلاق"; return; }
  if (!started) { const countHint = $("#countHint"), hintText = previewMode ? "وضع المعاينة مفتوح — زر البداية يفتح الرحلة" : "الرسالة هتفتح مع أول دقيقة من يومها"; if (countHint.textContent !== hintText) countHint.textContent = hintText; }
  const realRemaining = birthdayAt.getTime() - Date.now();
  const remaining = arrivalReached() ? 0 : realRemaining;
  const heroHidden = document.body.classList.contains("journey-open");
  if (!heroHidden) updateHourglass(Math.max(0, remaining));
  if (remaining <= 0) {
    const countdown = $(".countdown");
    if (!countdown.classList.contains("is-birthday")) {
      countdown.classList.remove("is-final-minute");
      countdown.classList.add("is-birthday");
      countdown.replaceChildren();
      countdown.textContent = "النهارده يومك… كل سنة وإنتِ أجمل حاجة ✧";
    }
    // لحظة الصفر: نبضة GO وتوهّج الساعة يشتغلوا مرة واحدة بس لكل جهاز، وبعد كده تفضل ثابتة.
    if (!arrivalFxFresh) {
      arrivalFxFresh = true;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!storedArrivalFxPlayed() && !reduced) {
        markArrivalFxPlayed();
        $("#startBtn").classList.add("is-inviting");
        setHourglassHeat(1);
      } else {
        $("#startBtn").classList.remove("is-inviting");
        setHourglassHeat(0);
      }
    }
    $("#countHint").textContent = "الإشارة وصلت… حكايتك بدأت يا مريومه";
    $("#heroIntro").textContent = "Expect the unexpected 😉";
    $("#premiereTicket").classList.add("premiere-live");
    $(".premiere-room").classList.add("premiere-live");
    const titleNode = $(".premiere-title");
    if (titleNode.dataset.arrivedTitle !== "1") { titleNode.dataset.arrivedTitle = "1"; titleNode.innerHTML = "دلوقتي تمّت" + "<br>" + "<em>حبيبتي عامها الـ 18 ✦</em>"; }
    $("#startBtn").textContent = "GO";
    return;
  }
  // آخر دقيقة: العد بينبض دهبي كل ثانية وتوهّج الساعة يزيد كل ما الوقت يقرب يخلص.
  const finalMinute = realRemaining > 0 && realRemaining <= 60000;
  const countdown = $(".countdown");
  if (countdown) countdown.classList.toggle("is-final-minute", finalMinute);
  if (finalMinute) {
    setHourglassHeat(1 - Math.max(0, realRemaining) / 60000);
    if (!heroHidden) pulseFinalSecond(Math.max(0, Math.ceil(realRemaining / 1000)) % 60);
  } else {
    setHourglassHeat(0);
    if (lastFinalTickSecond !== -1) { countdown?.querySelectorAll(".count-cell.is-final-tick").forEach(cell => cell.classList.remove("is-final-tick")); lastFinalTickSecond = -1; }
  }
  // Round up to a whole second so the display never shows 00:00:00:00 before the target instant.
  const totalSeconds = Math.max(0, Math.ceil(remaining / 1000));
  const values = [Math.floor(totalSeconds / 86400), Math.floor(totalSeconds / 3600) % 24, Math.floor(totalSeconds / 60) % 60, totalSeconds % 60];
  const ids = ["dd", "hh", "mm", "ss"], palette = ["#f1e7d1", "#e4b94e", "#f1e7d1", "#e4b94e"];
  if (heroHidden) return;
  ids.forEach((id, i) => { const node = $("#" + id), cell = node.closest(".count-cell"); if (cell.style.getPropertyValue("--count-color") !== palette[i]) { cell.style.setProperty("--count-color", palette[i]); node.style.transition = "none"; void node.offsetHeight; node.style.removeProperty("transition"); } setCountdownDigits(node, String(values[i]).padStart(2, "0")); });
}
function scheduleTick() { tick(); setTimeout(scheduleTick, 1000 - (Date.now() % 1000)); }
scheduleTick();
const envelope = $('#envelope'); let pullAt = null;
const letterMessage = $('#letterFull p');
const letterMessageText = letterMessage?.textContent ?? '';
let letterTypingTimer = 0;
function typeEnvelopeMessage() {
  if (!letterMessage) return;
  window.clearTimeout(letterTypingTimer);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    letterMessage.textContent = letterMessageText;
    return;
  }
  const segments = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('ar', { granularity: 'grapheme' }).segment(letterMessageText), part => part.segment)
    : Array.from(letterMessageText);
  let position = 0;
  letterMessage.textContent = '';
  $('#letterFull').classList.add('is-typing');
  const typeNextCharacter = () => {
    if (position >= segments.length) {
      $('#letterFull').classList.remove('is-typing');
      return;
    }
    const character = segments[position++];
    letterMessage.append(document.createTextNode(character));
    letterTypingTimer = window.setTimeout(typeNextCharacter, /[،؛.!?…]/u.test(character) ? 190 : 34);
  };
  typeNextCharacter();
}
function revealLetter() {
  if (envelope.classList.contains('open')) return;
  envelope.classList.add('open'); $('#envelopeHint').textContent = 'رسالتك وصلت…';
  setTimeout(() => { $('#letterFull').classList.add('visible'); typeEnvelopeMessage(); }, 430); celebrate(18);
}
$('#ribbon').addEventListener('pointerdown', (event) => { pullAt = event.clientY; $('#ribbon').setPointerCapture(event.pointerId); });
$('#ribbon').addEventListener('pointermove', (event) => { if (pullAt !== null && event.clientY - pullAt > 29) revealLetter(); });
$('#ribbon').addEventListener('pointerup', (event) => { if (pullAt !== null && event.clientY - pullAt > 12) revealLetter(); pullAt = null; });
$('#ribbon').addEventListener('click', revealLetter);
const flight = $('#characterScene'), girl = $('#girl'); let draggingGirl = false, offset = { x: 0, y: 0 };
girl.addEventListener('pointerdown', (event) => {
  draggingGirl = true; girl.setPointerCapture(event.pointerId);
  const r = girl.getBoundingClientRect(); offset = { x: event.clientX - r.left, y: event.clientY - r.top };
});
girl.addEventListener('pointermove', (event) => {
  if (!draggingGirl) return;
  const scene = flight.getBoundingClientRect();
  const x = Math.max(0, Math.min(scene.width - 86, event.clientX - scene.left - offset.x));
  const y = Math.max(0, Math.min(scene.height - 160, event.clientY - scene.top - offset.y));
  girl.style.left = x + 'px'; girl.style.top = y + 'px'; girl.style.bottom = 'auto';
  const target = $('.waiting').getBoundingClientRect(), own = girl.getBoundingClientRect();
  const d = Math.hypot(target.left + target.width / 2 - own.left - own.width / 2, target.top + target.height / 2 - own.top - own.height / 2);
  $('#flightProgress').style.width = Math.max(0, Math.min(100, 100 - d / 1.2)) + '%';
  if (d < 120) { $('#flightMessage').textContent = 'وصلتلك… والليلة لسه فيها حكايات.'; girl.querySelector('span').textContent = '✧'; $('#flightProgress').style.width = '100%'; }
});
girl.addEventListener('pointerup', () => { draggingGirl = false; });
girl.addEventListener('pointercancel', () => { draggingGirl = false; });
girl.addEventListener('keydown', (event) => {
  const delta = { ArrowUp: [0, -20], ArrowDown: [0, 20], ArrowLeft: [-20, 0], ArrowRight: [20, 0] }[event.key];
  if (!delta) return; event.preventDefault();
  girl.style.left = ((parseFloat(girl.style.left) || flight.clientWidth * .1) + delta[0]) + 'px';
  girl.style.top = ((parseFloat(girl.style.top) || flight.clientHeight - 188) + delta[1]) + 'px';
});
/* Midnight reveal and the new spring-flight sequence. */
const birthdayWelcome = $('#birthdayWelcome'), fireworksCanvas = $('#fireworksCanvas');
const letterRibbon = $('#letterRibbon'), letterReveal = $('#letterReveal'), newEnvelope = $('#birthdayEnvelope');
const letterScrollStage = $('#letterScrollStage'), birthdayLetterCard = $('#birthdayLetterCard');
const slingshotScene = $('#slingshotScene'), traveler = $('#travelerCharacter'), waitingCharacter = $('#waitingCharacter');
const springCoil = $('#springCoil'), cakeDock = $('#cakeDock'), arrivalPicture = $('#arrivalPicture');
const flightScreen = $('#flightScreen');
let fireworksLoop = 0, flightState = 'waiting', launchFrame = 0, dragData = null, travelerDrag = null;
let arrivalWipeStarted = false;

let heartRevealRunning = false;

/* Heart reveal: the flight scene (A) is covered by a growing heart-shaped opening
   centered on the pink balloon, with scene B (couple + cake) already live underneath. */
const HEART_REVEAL_PATH = 'M50 96 C24 76 4 56 4 34 C4 15 18 4 32 4 C41 4 47 10 50 17 C53 10 59 4 68 4 C82 4 96 15 96 34 C96 56 76 76 50 96 Z';
const HEART_REVEAL_MASK = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><filter id="b" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="1.1"/></filter></defs><path d="' + HEART_REVEAL_PATH + '" fill="#fff" filter="url(#b)"/></svg>') + '")';
const HEART_REVEAL_GLOW = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><filter id="g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.5"/></filter></defs><path d="' + HEART_REVEAL_PATH + '" fill="none" stroke="#FF6EAA" stroke-width="1.8" stroke-linejoin="round" filter="url(#g)"/></svg>') + '")';
const HEART_REVEAL_POLY = (() => {
  const n = HEART_REVEAL_PATH.match(/-?\d+(?:\.\d+)?/g).map(Number), pts = [[n[0], n[1]]];
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [x0, y0] = pts[pts.length - 1], x1 = n[i], y1 = n[i + 1], x2 = n[i + 2], y2 = n[i + 3], x3 = n[i + 4], y3 = n[i + 5];
    for (let k = 1; k <= 16; k++) {
      const t = k / 16, u = 1 - t;
      pts.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]);
    }
  }
  return pts;
})();
function heartRevealCovers(s, cx, cy, w, h) {
  const probes = [[0, 0], [w / 2, 0], [w, 0], [0, h / 2], [w, h / 2], [0, h], [w * .25, h], [w * .5, h], [w * .75, h], [w, h]];
  return probes.every(([x, y]) => {
    const u = (x - cx) / s * 100 + 50, v = (y - cy) / s * 100 + 50;
    let inside = false;
    for (let i = 0, j = HEART_REVEAL_POLY.length - 1; i < HEART_REVEAL_POLY.length; j = i++) {
      const [xi, yi] = HEART_REVEAL_POLY[i], [xj, yj] = HEART_REVEAL_POLY[j];
      if (((yi > v) !== (yj > v)) && (u < (xj - xi) * (v - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  });
}
function heartRevealMaxSize(cx, cy, w, h) {
  // The heart is widest at the lobes and narrows to a tip, so the screen corners leave last.
  let lo = 1, hi = Math.max(w, h) * 8;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (heartRevealCovers(mid, cx, cy, w, h)) hi = mid; else lo = mid; }
  return Math.ceil(hi * 1.04);
}

function heartRevealCenter() {
  const img = $('#travelerBalloon'), fallback = img || traveler;
  const x0 = innerWidth / 2, y0 = innerHeight * .18;
  if (!fallback) return { x: x0, y: y0 };
  const r = fallback.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return { x: x0, y: y0 };
  if (!img) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  // Pink balloon bbox inside the 376x799 sprite (layer is object-fit:contain, center bottom).
  const sw = 376, sh = 799, iw = Math.min(r.width, r.height * sw / sh), ih = iw * sh / sw;
  const left = r.left + (r.width - iw) / 2, top = r.bottom - ih;
  return { x: left + iw * (272 / sw), y: top + ih * (119 / sh) };
}

function runHeartReveal(onMidpoint, onComplete = () => {}) {
  if (heartRevealRunning) return;
  heartRevealRunning = true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timers = new Set();
  let wrapper = null, swapped = false, finished = false;

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
    return id;
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    timers.clear();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    wrapper?.remove();
    wrapper = null;
    flightScreen.classList.remove('heart-reveal-live');
    document.body.classList.remove('heart-reveal-running');
    heartRevealRunning = false;
  };

  const onVisibilityChange = () => {
    if (document.hidden) { swap(); finish(); }
  };

  const createCover = center => {
    const el = document.createElement('div');
    el.className = 'heart-reveal';
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--heart-mask', HEART_REVEAL_MASK);
    el.style.setProperty('--heart-glow', HEART_REVEAL_GLOW);
    el.style.setProperty('--heart-x', center.x.toFixed(1) + 'px');
    el.style.setProperty('--heart-y', center.y.toFixed(1) + 'px');
    el.style.setProperty('--heart-max', heartRevealMaxSize(center.x, center.y, innerWidth, innerHeight) + 'px');

    const cover = flightScreen.cloneNode(true);
    cover.querySelectorAll('.cake-dock, .arrival-picture, script, canvas').forEach(node => node.remove());
    cover.querySelectorAll('[id]').forEach(node => { if (node !== cover) node.removeAttribute('id'); });
    cover.querySelectorAll('[tabindex]').forEach(node => node.removeAttribute('tabindex'));
    cover.classList.remove('is-leaving');
    cover.classList.add('heart-reveal-cover');
    cover.style.pointerEvents = 'none';
    cover.setAttribute('aria-hidden', 'true');
    // Scene A's backdrop lives on <body>; the clone must carry it so scene B stays hidden behind it.
    const bodyStyle = getComputedStyle(document.body);
    cover.style.backgroundColor = bodyStyle.backgroundColor;
    cover.style.backgroundImage = bodyStyle.backgroundImage;

    const glow = document.createElement('div');
    glow.className = 'heart-reveal-glow';

    el.append(cover, glow);
    document.body.append(el);
    return el;
  };

  const swap = () => {
    if (swapped || finished) return;
    swapped = true;
    const center = heartRevealCenter();
    if (!reduced) wrapper = createCover(center);
    flightScreen.classList.add('heart-reveal-live');
    document.body.classList.add('heart-reveal-running');
    onMidpoint();
    onComplete();
    if (!wrapper) { finish(); return; }
    void wrapper.offsetWidth;
    wrapper.classList.add('is-growing');
    later(finish, 1240);
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  swap();
}
function launchFireworks() {
  if (!fireworksCanvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx=fireworksCanvas.getContext('2d',{alpha:true,desynchronized:true});if(!ctx)return;
  const isSmall=innerWidth<700,rockets=[],particles=[],confetti=[],flashes=[];
  const lowTier=(navigator.deviceMemory&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4);
  // Pre-rendered soft glow stamped for each burst flash instead of building a radial gradient every frame.
  const glowSprite=document.createElement('canvas');glowSprite.width=glowSprite.height=128;
  const glowCtx=glowSprite.getContext('2d');
  const glowFill=glowCtx.createRadialGradient(64,64,0,64,64,64);
  glowFill.addColorStop(0,'rgba(255,252,238,.72)');glowFill.addColorStop(.18,'rgba(255,216,150,.34)');glowFill.addColorStop(1,'rgba(255,216,150,0)');
  glowCtx.fillStyle=glowFill;glowCtx.fillRect(0,0,128,128);
  const palettes=[
    {core:'#fff8e2',colors:['#f6d28a','#e9aa4e','#fff0bd']},
    {core:'#fff3f8',colors:['#ff83b9','#ed4f92','#ffd1e5']},
    {core:'#f2fcff',colors:['#83e9ff','#50cde8','#d0f7ff']}
  ];
  let lastLaunch=0,portraitAt=0,confettiEnd=0,lastFrame=0,tapStart=null,heroVisible=false;
  let quality=lowTier?1:0,lastRa=0,gapAvg=16,workAvg=0,tickCount=0;
  function density(){
    if(quality>=2)return{dpr:1.1,base:isSmall?12:18,boost:isSmall?16:24,cap:isSmall?130:190,rockets:isSmall?7:10,interval:isSmall?520:420};
    if(quality===1)return{dpr:isSmall?1.25:1.15,base:isSmall?16:24,boost:isSmall?22:32,cap:isSmall?180:240,rockets:isSmall?8:11,interval:isSmall?470:380};
    return{dpr:isSmall?1.5:1.15,base:isSmall?20:32,boost:isSmall?28:42,cap:isSmall?260:360,rockets:isSmall?10:14,interval:isSmall?420:340};
  }
  let dens=density();
  lastLaunch=performance.now()-dens.interval;
  const trimToDensity=()=>{if(particles.length>dens.cap)particles.splice(0,particles.length-dens.cap);if(confetti.length>dens.cap)confetti.splice(0,confetti.length-dens.cap);};
  const resize=()=>{const dpr=Math.min(devicePixelRatio||1,dens.dpr);fireworksCanvas.width=innerWidth*dpr;fireworksCanvas.height=innerHeight*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);};
  resize();addEventListener('resize',resize,{passive:true});
  const portraitObserver=new IntersectionObserver(entries=>{if(entries[0].isIntersecting&&!portraitAt){portraitAt=performance.now();birthdayWelcome.classList.add('is-portrait-moment');}}, {threshold:.4});
  portraitObserver.observe($('.portrait-burst-target'));
  const heroObserver=new IntersectionObserver(entries=>{
    heroVisible=entries.some(entry=>entry.isIntersecting);
    if(heroVisible&&birthdayWelcome.classList.contains('is-active')&&!document.hidden&&!fireworksLoop){lastFrame=0;lastRa=0;fireworksLoop=requestAnimationFrame(frame);}
    else if(!heroVisible&&fireworksLoop){cancelAnimationFrame(fireworksLoop);fireworksLoop=0;ctx.clearRect(0,0,innerWidth,innerHeight);lastFrame=0;lastRa=0;}
  },{threshold:0});
  const heroRect=$('#welcomeHero').getBoundingClientRect();
  heroVisible=heroRect.top<innerHeight&&heroRect.bottom>0;
  heroObserver.observe($('#welcomeHero'));
  const stopFireworks=()=>{
    cancelAnimationFrame(fireworksLoop);fireworksLoop=0;
    portraitObserver.disconnect();heroObserver.disconnect();
    removeEventListener('resize',resize);
    document.removeEventListener('visibilitychange',onFireworksVisibility);
    birthdayWelcome.removeEventListener('pointerdown',onFireworksPointerDown);
    birthdayWelcome.removeEventListener('pointerup',onFireworksPointerUp);
    birthdayWelcome.removeEventListener('pointercancel',onFireworksPointerCancel);
  };
  const addConfetti=(x,y,color,falling=false)=>confetti.push({x,y,vx:(Math.random()-.5)*2.8,vy:falling?1.7+Math.random()*2.8:-2+Math.random()*4,rot:Math.random()*6,spin:(Math.random()-.5)*.2,life:1,color,w:2+Math.random()*3,h:8+Math.random()*9});
  const explode=(x,y,boost=false,paletteIndex=Math.floor(Math.random()*palettes.length))=>{
    const palette=palettes[paletteIndex],count=boost?dens.boost:dens.base,phase=Math.random()*.18;
    flashes.push({x,y,life:1});
    for(let i=0;i<count;i++){
      const angle=(i/count)*Math.PI*2+phase+(Math.random()-.5)*.025;
      const speed=1.45+Math.random()*(boost?4.15:3.55);
      const color=i%7===0?palette.core:palette.colors[Math.floor(Math.random()*palette.colors.length)];
      particles.push({x,y,px:x,py:y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:.78+Math.random()*.28,decay:.007+Math.random()*.0038,gravity:.018+Math.random()*.018,drag:.985,size:.8+Math.random()*1.8,color,twinkle:i%8===0});
      if(boost&&i%17===0)addConfetti(x,y,palette.colors[i%palette.colors.length]);
    }
    const cap=dens.cap;if(particles.length>cap)particles.splice(0,particles.length-cap);
  };
  const onFireworksPointerDown=event=>{if(event.isPrimary)tapStart={id:event.pointerId,x:event.clientX,y:event.clientY};};
  const onFireworksPointerUp=event=>{
    if(!tapStart||event.pointerId!==tapStart.id)return;
    const tap=tapStart;tapStart=null;
    if(Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>12)return;
    const x=Math.max(12,Math.min(innerWidth-12,event.clientX));
    const y=Math.max(12,Math.min(innerHeight-12,event.clientY));
    explode(x,y,true);
  };
  const onFireworksPointerCancel=()=>{tapStart=null;};
  birthdayWelcome.addEventListener('pointerdown',onFireworksPointerDown,{passive:true});
  birthdayWelcome.addEventListener('pointerup',onFireworksPointerUp,{passive:true});
  birthdayWelcome.addEventListener('pointercancel',onFireworksPointerCancel,{passive:true});
  const frame=now=>{
    if(!birthdayWelcome.classList.contains('is-active')){ctx.clearRect(0,0,innerWidth,innerHeight);stopFireworks();return;}
    if(document.hidden||!heroVisible){fireworksLoop=0;lastRa=0;return;}
    if(lastRa){const gap=now-lastRa;if(gap>0&&gap<200)gapAvg+=(gap-gapAvg)*.08;}lastRa=now;
    tickCount++;
    if(quality>=2&&tickCount%2!==0){fireworksLoop=requestAnimationFrame(frame);return;}
    const workStart=performance.now();
    const w=innerWidth,h=innerHeight,dt=lastFrame?Math.min(3,(now-lastFrame)/16.667):1;lastFrame=now;
    const portrait=portraitAt>0,age=portrait?now-portraitAt:0,boost=true,stream=portrait&&age>300;
    ctx.clearRect(0,0,w,h);
    const interval=dens.interval;
    if(now-lastLaunch>interval&&rockets.length<dens.rockets){
      lastLaunch=now;
      const sides=[w*(.08+Math.random()*.32),w*(.6+Math.random()*.32)];
      sides.forEach((x,side)=>{
        const paletteIndex=Math.floor(Math.random()*palettes.length),palette=palettes[paletteIndex];
        rockets.push({x,y:h+14,vx:(Math.random()-.5)*.9,vy:-7.1-Math.random()*2.9,target:h*(.1+Math.random()*.36),paletteIndex,color:palette.colors[Math.floor(Math.random()*palette.colors.length)],trail:[],side});
      });
    }
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
    for(let i=rockets.length-1;i>=0;i--){
      const r=rockets[i];r.x+=r.vx*dt;r.y+=r.vy*dt;r.vy+=.022*dt;
      r.trail.unshift({x:r.x,y:r.y});if(r.trail.length>9)r.trail.pop();
      for(let j=1;j<r.trail.length;j++){
        ctx.globalAlpha=.58*(1-j/r.trail.length);ctx.strokeStyle=r.color;ctx.lineWidth=Math.max(.7,2.2-j*.17);ctx.beginPath();ctx.moveTo(r.trail[j-1].x,r.trail[j-1].y);ctx.lineTo(r.trail[j].x,r.trail[j].y);ctx.stroke();
      }
      ctx.globalAlpha=.9;ctx.fillStyle='#fff9e9';ctx.beginPath();ctx.arc(r.x,r.y,1.7,0,Math.PI*2);ctx.fill();
      if(r.y<=r.target||r.vy>=0){explode(r.x,r.y,boost,r.paletteIndex);rockets.splice(i,1);}
    }
    for(let i=flashes.length-1;i>=0;i--){
      const f=flashes[i],radius=18+(1-f.life)*78;
      ctx.globalAlpha=f.life;ctx.drawImage(glowSprite,f.x-radius,f.y-radius,radius*2,radius*2);f.life-=.09*dt;if(f.life<=0)flashes.splice(i,1);
    }
    const batches=new Map();
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];p.px=p.x;p.py=p.y;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.gravity*dt;p.vx*=Math.pow(p.drag,dt);p.life-=p.decay*dt;
      if(p.life>0){
        const bin=Math.min(3,Math.floor(Math.max(0,p.life)*4)),key=p.color+':'+bin;
        let batch=batches.get(key);
        if(!batch){batch={color:p.color,bin,lines:[],dots:[],twinkles:[]};batches.set(key,batch);}
        batch.lines.push(p.px,p.py,p.x,p.y);batch.dots.push(p.x,p.y,Math.max(.45,p.size*.65));
        if(p.twinkle&&p.life>.22)batch.twinkles.push(p.x,p.y,p.size*2.1);
      }
      if(p.life<=0)particles.splice(i,1);
    }
    for(const batch of batches.values()){
      ctx.globalAlpha=(batch.bin+1)/4*.72;ctx.strokeStyle=batch.color;ctx.lineWidth=.85;ctx.beginPath();
      for(let j=0;j<batch.lines.length;j+=4){ctx.moveTo(batch.lines[j],batch.lines[j+1]);ctx.lineTo(batch.lines[j+2],batch.lines[j+3]);}
      ctx.stroke();ctx.globalAlpha=(batch.bin+1)/4;ctx.fillStyle=batch.color;ctx.beginPath();
      for(let j=0;j<batch.dots.length;j+=3){ctx.moveTo(batch.dots[j]+batch.dots[j+2],batch.dots[j+1]);ctx.arc(batch.dots[j],batch.dots[j+1],batch.dots[j+2],0,Math.PI*2);}
      ctx.fill();
      if(batch.twinkles.length){ctx.globalAlpha=(batch.bin+1)/4*.58;ctx.lineWidth=.7;ctx.beginPath();for(let j=0;j<batch.twinkles.length;j+=3){const x=batch.twinkles[j],y=batch.twinkles[j+1],s=batch.twinkles[j+2];ctx.moveTo(x-s,y);ctx.lineTo(x+s,y);ctx.moveTo(x,y-s);ctx.lineTo(x,y+s);}ctx.stroke();}
    }
    ctx.restore();
    if(stream&&now>confettiEnd&&confetti.length<(isSmall?20:44)){confettiEnd=now+(isSmall?260:220);addConfetti(Math.random()*w,-16,['#83e9ff','#ff83b9','#f6d28a','#fff4df'][Math.floor(Math.random()*4)],true);}
    const confettiBatches=new Map();for(let i=confetti.length-1;i>=0;i--){const p=confetti[i];p.x+=(p.vx+Math.sin(now/550+p.rot)*.45)*dt;p.y+=p.vy*dt;p.rot+=p.spin*dt;p.life-=p.y>h+24?.04*dt:.001*dt;if(p.life>0){const bin=Math.min(8,Math.ceil(p.life*8)),key=p.color+':'+bin;let cb=confettiBatches.get(key);if(!cb){cb={color:p.color,alpha:bin/8,pieces:[]};confettiBatches.set(key,cb);}cb.pieces.push(p);}if(p.life<=0)confetti.splice(i,1);}for(const cb of confettiBatches.values()){ctx.globalAlpha=cb.alpha;ctx.fillStyle=cb.color;ctx.beginPath();for(const p of cb.pieces){const c=Math.cos(p.rot),s=Math.sin(p.rot),hw=p.w/2,hh=p.h/2;ctx.moveTo(p.x-c*hw+s*hh,p.y-s*hw-c*hh);ctx.lineTo(p.x+c*hw+s*hh,p.y+s*hw-c*hh);ctx.lineTo(p.x+c*hw-s*hh,p.y+s*hw+c*hh);ctx.lineTo(p.x-c*hw-s*hh,p.y-s*hw+c*hh);ctx.closePath();}ctx.fill();}
    ctx.globalAlpha=1;
    const work=performance.now()-workStart;if(work>0&&work<80)workAvg+=(work-workAvg)*.08;
    if(tickCount%45===0&&quality<2&&(gapAvg>26||workAvg>10.5)){quality++;dens=density();resize();trimToDensity();}
    fireworksLoop=requestAnimationFrame(frame);
  };
  function onFireworksVisibility(){
    if(document.hidden){cancelAnimationFrame(fireworksLoop);fireworksLoop=0;lastRa=0;return;}
    if(heroVisible&&birthdayWelcome.classList.contains('is-active')&&!fireworksLoop){lastFrame=0;lastRa=0;fireworksLoop=requestAnimationFrame(frame);}
  }
  document.addEventListener('visibilitychange',onFireworksVisibility);
  cancelAnimationFrame(fireworksLoop);fireworksLoop=requestAnimationFrame(frame);
}
let envelopeScrollFrame=0, envelopeOpening=false;
function updateEnvelopeApproach() {
  envelopeScrollFrame=0;
  if(!newEnvelope||!letterScrollStage) return;
  const rect=letterScrollStage.getBoundingClientRect();
  document.body.classList.toggle('envelope-scene-active',rect.bottom>0&&rect.top<innerHeight);
  if(newEnvelope.classList.contains('is-sealing')||newEnvelope.classList.contains('is-peeking')||newEnvelope.classList.contains('is-opening')||newEnvelope.classList.contains('is-open')) return;
  const travel=rect.height-innerHeight;
  const progress=travel>8?Math.max(0,Math.min(1,-rect.top/travel)):Math.max(0,Math.min(1,(innerHeight-rect.top)/Math.max(1,innerHeight)));
  newEnvelope.classList.toggle('is-near-open',!envelopeReducedMotion.matches&&progress>.74);
}
function scheduleEnvelopeApproach() {
  if(envelopeScrollFrame) return;
  envelopeScrollFrame=requestAnimationFrame(updateEnvelopeApproach);
}
window.addEventListener('scroll',scheduleEnvelopeApproach,{passive:true});
window.addEventListener('resize',scheduleEnvelopeApproach,{passive:true});
scheduleEnvelopeApproach();
const envelopeLetterLines = [
  ['letterGreeting','مريييوووومممتتتتيييييييييي'],
  ['letterPraise','العسل الفريدة الجميلة النادرة الاستثنائية الايقونية الفانتاستيك احلى واجمل وافخم واروع وارقى ملكه الملكه'],
  ['letterQueenLine','🫶🏻🫶🏻🫶🏻🫶🏻🫶🏻🫶🏻🫶🏻 مريومتي 🫶🏻🫶🏻🫶🏻🫶🏻🫶🏻🫶🏻🫶🏻'],
  ['letterParagraph1','كل سنة وانتي طيبه وبالف خير يا حبيبتي ان شاء الله تكون سنة حلوة عليكي واشوفك دايما مبسوطه وسعيده يارب وتحققي اللي بتحلمي بيه يا احلى مريومه'],
  ['letterParagraph2','مبسوط اوي انك في حياتي بجد وبجد مهما كتبت وقولت الكلام مش هيبقى كفاية انه يعبر او يوصلك قد ايه انا بحبك والله ❤️ ربنا يخليكي ليا يا حياتي واتمنى نفضل حلوين كده ومفيش حاجة تبعدنا عن بعض في يوم من الايام يارب ويارب نخلص السنة دي على خير ونطلع بكلين شييت حلوة كده'],
  ['letterParagraph3Text','عيد ميلاد سعيد يا مريومه وبالمناسبه الحلوة دي عاوزين نعمل ماتشينج بكرة اختاري اللون اللي انتي عايزاه وتوكلنا على الله'],
  ['letterParty','🥳🥳🥳🥳🥳'],
  ['letterSignoff','بحبك مووووووووووتتتتتتتتتت❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️']
];
const envelopeReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const envelopePause = ms => new Promise(resolve => window.setTimeout(resolve,ms));
function envelopeGraphemes(text) {
  if (window.Intl?.Segmenter) return Array.from(new Intl.Segmenter('ar',{granularity:'grapheme'}).segment(text),part=>part.segment);
  return Array.from(text);
}
async function typeEnvelopeLine(id,text) {
  const target=$('#'+id);
  if(!target)return;
  if(envelopeReducedMotion.matches){target.textContent=text;return;}
  const paper=$('#birthdayLetterCard'), parts=envelopeGraphemes(text);
  const node=document.createTextNode('');target.append(node);
  target.classList.add('is-typing');
  let index=0, next=performance.now(), lastScroll=0;
  await new Promise(resolve=>{
    function tick(now){
      let count=0;
      while(index<parts.length&&now>=next&&count++<12){
        const part=parts[index++];node.appendData(part);
        next+=/[،؛.!؟…]/u.test(part)?300:46;
      }
      if(now-lastScroll>140&&paper){
        lastScroll=now;
        const bottom=target.getBoundingClientRect().bottom, edge=paper.getBoundingClientRect().bottom-25;
        if(bottom>edge)paper.scrollTop+=bottom-edge;
      }
      if(index===parts.length){resolve();return;}
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  target.classList.remove('is-typing');
  await envelopePause(230);
}
// الظرف الجديد: ورق تركواز ممزق بالخط الذهبي والورد، بيترسم على مقاس الشاشة الفعلي.
let envelopeDrawFrame=0;
function scheduleEnvelopeDraw(){
  if(envelopeDrawFrame) return;
  envelopeDrawFrame=requestAnimationFrame(drawBirthdayEnvelope);
}
function drawBirthdayEnvelope(){
  envelopeDrawFrame=0;
  const env=newEnvelope;
  if(!env) return;
  const pk=env.querySelector('.envelope-pocket'),fl=env.querySelector('.envelope-flap svg');
  if(!pk||!fl) return;
  const W=env.clientWidth,H=env.clientHeight;
  if(W<40||H<40) return;
  const cx=W/2;
  const TILE='assets/envelope/paper-teal.webp';
  // حافة ورق متقطعة
  const edge=(a,b)=>Array.from({length:41},(_,i)=>{const t=i/40,j=(i%40)?Math.sin(i*12.9)*2.5+Math.sin(i*4.7)*1.5:0;return [a[0]+(b[0]-a[0])*t+j*.6,a[1]+(b[1]-a[1])*t+j]});
  const shape=(p,shade,id)=>{const d='M'+p.join('L')+'Z';return `<path d="${d}" fill="url(#envTile${id})" style="filter:drop-shadow(0 0 9px #000c)"/><path d="${d}" fill="#000" opacity="${shade}"/>`};
  const defs=id=>`<defs><pattern id="envTile${id}" width="560" height="220" patternUnits="userSpaceOnUse"><image href="${TILE}" width="560" height="220"/></pattern></defs>`;
  const S=Math.max(.6,Math.min(1.25,Math.min(W,H)/650));
  const P=(d,t,w=1.8,f)=>`<path pathLength="1" d="${d}" style="--d:${t.toFixed(2)}s;stroke-width:${w}${f?';fill:#e8bd66aa':''}"/>`;
  const leaf=(x,y,g,l)=>{const q=(m,n)=>`${x+Math.cos(g)*m-Math.sin(g)*n} ${y+Math.sin(g)*m+Math.cos(g)*n}`;return `M${x} ${y}C${q(l*.2,l*.38)} ${q(l*.7,l*.3)} ${q(l,0)}C${q(l*.7,-l*.3)} ${q(l*.2,-l*.38)} ${x} ${y}Z`};
  const curl=(x,y,g,r,s)=>{let d=`M${x} ${y}`,px=x,py=y;for(let k=0;k<26;k++){g+=s*(.12+k*.012);const st=r*.2*(1-k/32);px+=Math.cos(g)*st;py+=Math.sin(g)*st;d+=`L${px} ${py}`}return d};
  const lily=(x,y,g,l,t)=>[-1.5,-.75,0,.75,1.5].map(k=>P(leaf(x,y,g+k,l*(1-Math.abs(k)*.22)),t,1.8,k===0)).join('')+P(curl(x,y,g+2.3,l*.6,1),t+.15,1.2)+P(curl(x,y,g-2.3,l*.6,-1),t+.15,1.2);
  // فرع ذهبي: +1 تحت الحافة، -1 فوقها
  const line=(a,b,delay,side)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);let nx=-dy/L,ny=dx/L;if(ny*side<0){nx=-nx;ny=-ny}
    const at=t=>{const o=(26+13*Math.sin(t*Math.PI*6))*S;return [a[0]+dx*t+nx*o,a[1]+dy*t+ny*o]};
    let out='';const N=9;
    for(let i=0;i<N;i++){
      const t0=.14+i*.085,pts=[0,1,2,3,4,5,6].map(j=>at(t0+j*.085/6)),[x,y]=pts[6],[px,py]=pts[5],g=Math.atan2(y-py,x-px),k=i%2?1:-1,T=delay+i*.17,z=(1-i*.05)*S;
      out+=P('M'+pts.join('L'),T,2.4)+P(leaf(x,y,g+k*.85,34*z),T+.08,1.4,i%2)+P(leaf(x,y,g-k*1.1,19*z),T+.12,1.2);
      if(i%3===1)out+=P(curl(x,y,g-k*.6,30*z,-k),T+.15,1.3);
      out+=`<circle class="dot" cx="${x+nx*18*z*k}" cy="${y+ny*18*z*k}" r="${2.6*z}" style="--d:${T+.2}s"/>`;
    }
    const [x,y]=at(.905),[px,py]=at(.89);
    return out+lily(x,y,Math.atan2(y-py,x-px),34*S,delay+1.6);
  };
  const halo=y=>{const r=Math.max(60,Math.min(110,Math.min(W,H)*.12))+12;return Array.from({length:16},(_,i)=>{const g=i*Math.PI/8;return P(leaf(cx+Math.cos(g)*r,y+Math.sin(g)*r,g,(i%2?14:28)*S),(i%2)*.15,1.4,!(i%2))}).join('')};
  const word=()=>{
    // هيكل كل حرف [العرض, الخطوط]
    const G={M:[10,'0,14 0,0 5,8 10,0 10,14'],A:[10,'0,14 5,0 10,14|2,9 8,9'],R:[8,'0,14 0,0 5,0 8,2 8,5 5,7 0,7|4,7 8,14'],I:[2,'1,0 1,14'],O:[10,'3,0 7,0 10,4 10,10 7,14 3,14 0,10 0,4 3,0']};
    const rows=['MARIIOOOMMMA'],wid=r=>[...r].reduce((a,c)=>a+G[c][0]+3,-3);
    const u=Math.min(Math.min(W*(W<H?.86:.62),760)/Math.max(...rows.map(wid)),H*.09/14);
    let o='',n=0,y=H*(W<H?.07:.14);
    for(const r of rows){let x=cx-wid(r)*u/2;
      for(const c of r){const T=.3+n++*.17;
        for(const part of G[c][1].split('|')){const p=part.split(' ').map(q=>{const [a,b]=q.split(',');return [x+a*u,y+b*u]});
          o+=P('M'+p.join('L'),T,Math.max(2.4,u*.8));
          for(const [a,b] of [p[0],p[p.length-1]]) o+=P(leaf(a,b,-2.4,u*3.2),T+.25,1,true)+`<circle class="dot" cx="${a+u*1.3}" cy="${b-u*1.3}" r="${Math.max(1.3,u*.4)}" style="--d:${T+.35}s"/>`}
        x+=(G[c][0]+3)*u}
      y+=20*u}
    return o};
  const sides=()=>{let o='';const step=46*S,n=Math.floor((H/2-40)/step);
    for(const [x,dir] of [[22*S,1],[W-22*S,-1]]) for(let i=-n;i<=n;i++){
      const y=H/2+i*step,T=1.1+Math.abs(i)*.13,a=dir>0?0:Math.PI,k=Math.abs(i)%2;
      if(i<n) o+=P(`M${x} ${y}Q${x+dir*(k?-10:10)*S} ${y+step/2} ${x} ${y+step}`,T,1.6);
      if(k) o+=P(leaf(x,y,a-.65,22*S),T,1.2,true)+P(leaf(x,y,a+.65,22*S),T,1.2,true)+`<circle class="dot" cx="${x+dir*27*S}" cy="${y}" r="${2.4*S}" style="--d:${T+.15}s"/>`;
      else o+=[0,1,2,3].map(j=>P(leaf(x,y,j*Math.PI/2,10*S),T,1.2,true)).join('')+P(curl(x+dir*8*S,y,a,24*S,i<0?-dir:dir),T+.1,1.1);
    }
    return o};
  const nu=Math.min(Math.min(W*(W<H?.86:.62),760)/122,H*.09/14),ny=H*(W<H?.07:.14);
  const clip=id=>`<mask id="envClip${id}" maskUnits="userSpaceOnUse" x="-50" y="-50" width="${W+100}" height="${H+100}"><rect x="-50" y="-50" width="${W+100}" height="${H+100}" fill="#fff"/><rect x="${cx-61*nu-8}" y="${ny-4*nu-6}" width="${122*nu+16}" height="${18*nu+12}" rx="12" fill="#000" style="filter:blur(4px)"/></mask>`;
  const C=[cx,H*.5],T=[cx,H*.56];
  const bl=edge([0,H],C),br=edge(C,[W,H]);
  pk.setAttribute('viewBox',`0 0 ${W} ${H}`);
  pk.innerHTML=defs(1)
    +shape([[0,0],...edge([0,0],[cx,H*.54]),...edge([cx,H*.54],[0,H])],.3,1)
    +shape([[W,0],[W,H],...edge([W,H],[cx,H*.54]),...edge([cx,H*.54],[W,0])],.3,1)
    +shape([...bl,...br],.05,1)
    +`${clip(1)}<g mask="url(#envClip1)"><g class="lit">${line(C,[0,H],.3,1)}${line(C,[W,H],.3,1)}${sides()}</g></g>`;
  fl.setAttribute('viewBox',`0 0 ${W} ${H}`);
  fl.innerHTML=defs(2)+shape([...edge([0,0],T),...edge(T,[W,0])],0,2)+`${clip(2)}<g mask="url(#envClip2)"><g class="lit">${halo(T[1])}${line(T,[0,0],.3,-1)}${line(T,[W,0],.3,-1)}</g></g><g class="lit">${word()}</g>`;
}
window.addEventListener('resize',()=>{
  if(!newEnvelope||newEnvelope.classList.contains('is-sealing')||newEnvelope.classList.contains('is-peeking')||newEnvelope.classList.contains('is-opening')||newEnvelope.classList.contains('is-open')) return;
  scheduleEnvelopeDraw();
},{passive:true});
drawBirthdayEnvelope();
function spawnEnvelopeSparks(){
  if(!newEnvelope) return;
  for(let i=0;i<45;i++){
    const spark=document.createElement('i');
    spark.className='env-spark';
    spark.style.cssText=`left:${Math.random()*100}%;--x:${Math.random()*80-40}px;--t:${2+Math.random()*2}s;animation-delay:${Math.random()*.9}s`;
    spark.addEventListener('animationend',()=>spark.remove(),{once:true});
    newEnvelope.appendChild(spark);
  }
}
async function finishBirthdayLetterReveal() {
  newEnvelope.classList.add('is-open');
  birthdayLetterCard?.setAttribute('aria-hidden','false');
  letterReveal.hidden=false;
  window.setTimeout(()=>celebrate(22),window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:980);
  for(const [id,text] of envelopeLetterLines) await typeEnvelopeLine(id,text);
  const paper=$('#birthdayLetterCard');
  if(paper){
    await envelopePause(240);
    paper.scrollTo({top:paper.scrollHeight,behavior:envelopeReducedMotion.matches?'auto':'smooth'});
  }
  const nextButton=$('#toFlight');
  nextButton.disabled=false;
  nextButton.hidden=false;
}
function revealBirthdayLetter() {
  if(envelopeOpening||newEnvelope.classList.contains('is-open')) return;
  envelopeOpening=true;
  letterRibbon.disabled=true;
  drawBirthdayEnvelope();
  void newEnvelope.getBoundingClientRect();
  newEnvelope.classList.add('is-sealing');
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reducedMotion){newEnvelope.classList.add('is-peeking','is-opening');void finishBirthdayLetterReveal();return;}
  window.setTimeout(()=>newEnvelope.classList.add('is-peeking'),1700);
  window.setTimeout(()=>{newEnvelope.classList.add('is-opening');spawnEnvelopeSparks();},2700);
  window.setTimeout(()=>void finishBirthdayLetterReveal(),4900);
}
letterRibbon.addEventListener('click',revealBirthdayLetter);
$('#toFlight').addEventListener('click',()=>{
  if($('#toFlight').disabled)return;
  birthdayWelcome.classList.add('is-leaving');setTimeout(()=>{prepareFlightScreen();$('#flightScreen').scrollIntoView({behavior:'smooth',block:'start'});},420);
});
function setCoil(x1,y1,x2,y2,pull=0){
  const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,lift=Math.min(50,14+pull*.13),bend=Math.min(26,len*.07);
  const c1x=x1+dx*.28+bend,c1y=y1+dy*.24-lift;
  const c2x=x1+dx*.72-bend,c2y=y1+dy*.76+lift*.12;
  springCoil.setAttribute('d',`M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`);
  springCoil.style.strokeWidth=String(2.2+Math.min(1.8,pull/130));
}
function clearCoil(){springCoil.setAttribute('d','');springCoil.style.strokeWidth='';springCoil.style.opacity='';}
function centerInScene(el){const r=el.getBoundingClientRect(),s=slingshotScene.getBoundingClientRect();return{x:r.left-s.left+r.width/2,y:r.top-s.top+r.height/2};}
function pullReady(dx,dy){
  const small=slingshotScene.clientWidth<900,pull=Math.hypot(dx,dy),minimum=small?44:58,minX=small?16:28;
  return pull>=minimum&&dx<=-minX;
}
function updateTether(dx,dy,pull){
  if(!dragData)return;
  const endX=dragData.anchor.x+dx,endY=dragData.anchor.y+dy;
  setCoil(dragData.anchor.x,dragData.anchor.y,endX,endY,pull);
}
/* Balloon / string / girl are three layers of the same photo, so the balloon can lift first. */
const STRING_TOP_RATIO = 440 / 1520, STRING_BOTTOM_RATIO = 672 / 1520;
function travelerLayers(){return {balloon:$('#travelerBalloon'),string:$('#travelerString'),body:$('#travelerBody'),bridge:$('#travelerCordBridge')};}
function resetTravelerLayers(){
  const l=travelerLayers(),all=[l.body,l.string,l.balloon,l.bridge].filter(Boolean);
  if(!all.length)return;
  if(window.gsap)gsap.set(all,{y:0,rotation:0,scaleY:1});
  else all.forEach(el=>{el.style.transform='';});
  if(l.string)l.string.style.transformOrigin='';if(l.bridge)l.bridge.style.transformOrigin='';
  $$('.traveler-shadow').forEach(node=>node.remove());
}
function resetTraveler(){
  const flightNote=$('#flightInstructions');if(flightNote)flightNote.textContent='اسحبيها لتحت شمال وسيبيها تطير';
  flightState='resetting';traveler.classList.remove('is-dragging','is-ready','is-launching');traveler.classList.add('is-resetting');dragData=null;clearCoil();
  if(window.gsap)gsap.to(traveler,{x:0,y:0,rotation:0,scale:1,duration:.72,ease:'elastic.out(1,.55)',onComplete:()=>{flightState='waiting';traveler.classList.remove('is-resetting');travelerDrag?.update(true);}});
  else{traveler.style.transform='';traveler.style.left='';traveler.style.top='';traveler.style.bottom='';flightState='waiting';traveler.classList.remove('is-resetting');}
  resetTravelerLayers();
}
function revealArrivalScene(){
  slingshotScene.classList.add('is-arrived');arrivalPicture.setAttribute('aria-hidden','false');
  flightScreen.classList.add('cake-view','candle-night');
  void requestBirthday3D();
  flightScreen.scrollIntoView({behavior:'auto',block:'start'});
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    slingshotScene.classList.add('cake-ready');
    setJourneyDockActive('cake');
    window.dispatchEvent(new Event('birthday-stage-visibility'));
  }));
}
function revealCakeAfterArrival(){
  cakeDock.setAttribute('aria-hidden','false');
  cakeDock.classList.add('cake-ready');
  cakeStoryReady = true;
  const cakeNavItem = journeyDockItems.find(item => item.dataset.dock === 'cake');
  if (cakeNavItem) { cakeNavItem.disabled = false; cakeNavItem.setAttribute('aria-disabled', 'false'); }
  requestAnimationFrame(() => window.dispatchEvent(new Event('birthday-stage-visibility')));
  setTimeout(()=>cakeDock.classList.add('prompt-ready'),2700);
}
function startHeartReveal(){
  if(arrivalWipeStarted)return;
  arrivalWipeStarted=true;
  runHeartReveal(revealArrivalScene, revealCakeAfterArrival);
}
function showArrivalSequence(){
  if(flightState==='met')return;
  flightState='met';clearCoil();travelerDrag?.disable();traveler.classList.remove('is-launching','is-dragging','is-ready');
  const settle=()=>{if(!arrivalWipeStarted)startHeartReveal();};
  settle();
}
function flyTowardBoy(startX=0,startY=0){
  if(flightState==='launching'||flightState==='met')return;
  const flightNote=$('#flightInstructions');if(flightNote)flightNote.textContent='الله ينور';
  flightState='launching';arrivalWipeStarted=false;traveler.classList.remove('is-dragging','is-ready');traveler.classList.add('is-launching');
  travelerDrag?.disable();
  const sceneRect=slingshotScene.getBoundingClientRect(),girlRect=traveler.getBoundingClientRect(),boyRect=waitingCharacter.getBoundingClientRect();
  const current={x:girlRect.left-sceneRect.left+girlRect.width/2,y:girlRect.top-sceneRect.top+girlRect.height/2};
  const flyScale=.78;
  const safeCenterY=girlRect.height*flyScale*.79+12;
  const targetCenterY=boyRect.bottom-sceneRect.top-girlRect.height*flyScale/2;
  const half=girlRect.width*flyScale*.5;
  const boyCenter=boyRect.left-sceneRect.left+boyRect.width/2;
  const approachRight=boyCenter<sceneRect.width/2;
  const wanted=approachRight?boyRect.right-sceneRect.left+half+8:boyRect.left-sceneRect.left-half-8;
  const destination={x:Math.max(half+6,Math.min(sceneRect.width-half-6,wanted)),y:Math.min(sceneRect.height-girlRect.height*flyScale/2-12,Math.max(targetCenterY,safeCenterY))};
  const dx=destination.x-current.x,dy=destination.y-current.y,endX=startX+dx,endY=startY+dy;
  // Gentle arc: lift off softly, float above the straight line, then sink into the landing.
  const chordX=endX-startX,chordY=endY-startY,chordLen=Math.hypot(chordX,chordY)||1;
  const normX=(chordX>=0?chordY:-chordY)/chordLen,normY=(chordX>=0?-chordX:chordX)/chordLen;
  const arc=Math.min(118,Math.max(26,chordLen*.2));
  const c1={x:startX+chordX*.2+normX*arc*1.06,y:startY+chordY*.2+normY*arc*1.06};
  const c2={x:startX+chordX*.68+normX*arc*.96,y:startY+chordY*.68+normY*arc*.96};
  if(matchMedia('(max-width:700px)').matches){
    const baseCenterX=current.x-startX,safeHalf=girlRect.width*.5,edge=10;
    const minX=edge+safeHalf-baseCenterX,maxX=sceneRect.width-edge-safeHalf-baseCenterX;
    c1.x=Math.max(minX,Math.min(maxX,c1.x));
    c2.x=Math.max(minX,Math.min(maxX,c2.x));
  }
  const flightPath="M"+startX.toFixed(1)+" "+startY.toFixed(1)+" C"+c1.x.toFixed(1)+" "+c1.y.toFixed(1)+" "+c2.x.toFixed(1)+" "+c2.y.toFixed(1)+" "+endX.toFixed(1)+" "+endY.toFixed(1);
  const done=()=>{
    clearCoil();
    const landed=traveler.getBoundingClientRect(),gap=6;
    const settleX=approachRight?Math.max(0,Math.min(boyRect.right+gap-landed.left,sceneRect.right-landed.right)):Math.min(0,Math.max(boyRect.left-gap-landed.right,sceneRect.left-landed.left));
    const settleY=Math.max(0,boyRect.bottom-landed.bottom);
    if(window.gsap) gsap.to(traveler,{x:`+=${settleX}`,y:`+=${settleY}`,duration:.32,ease:'power2.out',onComplete:showArrivalSequence});
    else {
      traveler.style.transition='transform .32s cubic-bezier(.2,.72,.2,1)';
      traveler.style.transform=`translate(${endX+settleX}px,${endY+settleY}px) scale(${flyScale})`;
      setTimeout(showArrivalSequence,340);
    }
  };
  const {balloon,string,body,bridge}=travelerLayers();
  if(!window.gsap||!balloon||!string||!body||!bridge){
    if(window.gsap&&window.MotionPathPlugin){
      gsap.registerPlugin(MotionPathPlugin);
      gsap.to(traveler,{duration:2.25,ease:'power1.inOut',rotation:0,motionPath:{path:flightPath},onComplete:done});
    }else{
      traveler.style.transition='transform 2.2s cubic-bezier(.2,.72,.2,1)';traveler.style.transform=`translate(${endX}px,${endY}px)`;setTimeout(done,2250);
    }
    return;
  }
  // 1) the balloon tugs the string taut · 2) her feet leave the ground · 3) it carries her up to him
  const box=traveler.getBoundingClientRect();
  const naturalRatio=string.naturalWidth?string.naturalWidth/string.naturalHeight:715/1520;
  const contentH=Math.min(box.height,box.width/naturalRatio)||box.height;
  const handY=((box.height-contentH)+contentH*STRING_BOTTOM_RATIO)/box.height*100;
  string.style.transformOrigin='50% '+(isFinite(handY)?handY.toFixed(2):'44.2')+'%';
  bridge.style.transformOrigin=string.style.transformOrigin;
  const stringLen=Math.max(1,contentH*(STRING_BOTTOM_RATIO-STRING_TOP_RATIO));
  const rise=Math.max(26,contentH*.13),lift=Math.max(30,contentH*.16);
  const shadow=document.createElement('i');
  shadow.className='traveler-shadow';
  shadow.style.left=(girlRect.left-sceneRect.left+girlRect.width*.16)+'px';
  shadow.style.top=(girlRect.top-sceneRect.top+girlRect.height*.94)+'px';
  shadow.style.width=(girlRect.width*.66)+'px';
  slingshotScene.append(shadow);
  if(window.MotionPathPlugin)gsap.registerPlugin(MotionPathPlugin);
  const flyProps=window.MotionPathPlugin?{motionPath:{path:flightPath}}:{x:endX,y:endY};
  // one shared state keeps balloon, string and hand glued together whatever the easing does
  const rig={rise:0,lift:0};
  const paint=()=>{
    gsap.set(balloon,{y:-(rig.rise+rig.lift)});
    gsap.set(string,{y:-rig.lift,scaleY:1+rig.rise/stringLen});
    gsap.set(bridge,{y:-rig.lift,scaleY:1+rig.rise/stringLen});
    gsap.set(body,{y:-rig.lift});
  };
  paint();
  const tl=gsap.timeline();
  tl.to(rig,{rise,duration:.66,ease:"power2.out",onUpdate:paint},0)
    .to(balloon,{x:5,duration:.66,ease:"power2.out"},0)
    .to(balloon,{rotation:-3.2,duration:.66,ease:"sine.out"},0)
    .to(traveler,{rotation:-1.2,duration:.66,ease:"sine.out"},0)
    .to(rig,{lift:lift*.2,duration:.3,ease:"power2.out",onUpdate:paint},.64)
    .to(rig,{lift,duration:.56,ease:"power2.in",onUpdate:paint},.94)
    .to(traveler,{rotation:1.3,duration:.56,ease:"sine.inOut"},.94)
    .to(shadow,{scale:.3,opacity:0,duration:1.3,ease:"power2.in"},.64)
    .add(()=>{celebrate(10);},1.55)
    .to(traveler,Object.assign({duration:2.15,ease:"power1.inOut",rotation:0,scale:flyScale,onComplete:done},flyProps),1.6)
    .to(body,{rotation:2.2,duration:.8,yoyo:true,repeat:2,ease:"sine.inOut"},1.6);
  setTimeout(()=>shadow.remove(),6200);
  window.__launchTl=tl;
}function assessTravelerRelease(instance){
  if(flightState!=='dragging'||!dragData)return;
  const dx=instance.x-dragData.startX,dy=instance.y-dragData.startY;
  traveler.classList.remove('is-dragging');clearCoil();
  if(!pullReady(dx,dy)){resetTraveler();return;}
  dragData=null;flyTowardBoy(instance.x,instance.y);
}
function setupTravelerDrag(){
  let pointer=null;
  function position(x,y){
    if(window.gsap)gsap.set(traveler,{x,y});
    else traveler.style.transform='translate('+x+'px,'+y+'px)';
  }
  function update(e){
    if(!pointer||e.pointerId!==pointer.id)return;
    const scene=slingshotScene.getBoundingClientRect();
    const slack=36;
    const dx=Math.max(-pointer.left-slack,Math.min(scene.width-pointer.left-pointer.width+slack,e.clientX-pointer.x));
    const dy=Math.max(-pointer.top-slack,Math.min(scene.height-pointer.top-pointer.height+slack,e.clientY-pointer.y));
    pointer.dx=dx;pointer.dy=dy;
    position(dx,dy);
    updateTether(dx,dy,Math.hypot(dx,dy));
    const ready=pullReady(dx,dy);
    traveler.classList.toggle('is-ready',ready);
    traveler.style.setProperty('--pull-depth',String(Math.min(1,Math.hypot(dx,dy)/190)));
    springCoil.style.opacity=ready?'0':'1';
  }
  traveler.addEventListener('dragstart',e=>e.preventDefault());
  traveler.addEventListener('pointerdown',e=>{
    if(flightState!=='waiting'||!e.isPrimary||e.button!==0)return;
    const b=traveler.getBoundingClientRect(),r=slingshotScene.getBoundingClientRect();
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,left:b.left-r.left,top:b.top-r.top,width:b.width,height:b.height,dx:0,dy:0};
    dragData={anchor:centerInScene(traveler)};
    flightState='dragging';resetTravelerLayers();
    traveler.classList.add('is-dragging');
    traveler.setPointerCapture(e.pointerId);e.preventDefault();
  });
  traveler.addEventListener('pointermove',update);
  traveler.addEventListener('pointerup',e=>{
    if(!pointer||e.pointerId!==pointer.id)return;
    const {dx,dy}=pointer;pointer=null;dragData=null;clearCoil();
    traveler.classList.remove('is-dragging','is-ready');
    if(pullReady(dx,dy))flyTowardBoy(dx,dy);else resetTraveler();
  });
  const cancel=()=>{if(!pointer)return;pointer=null;resetTraveler();};
  traveler.addEventListener('pointercancel',cancel);
  traveler.addEventListener('lostpointercapture',cancel);
}
function launchWithAssist(){if(flightState!=='waiting')return;flyTowardBoy(0,0);}
traveler.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();launchWithAssist();}});
if($('#cakeDock')&&$('#cake .cake-room'))cakeDock.append($('#cake .cake-room'));
const surprises = ['ضحكتك أحنّ صوت في الدنيا. دي أول مفاجأة ليكي.', 'اختاري أغنية بتحبيها… والليلة ليكي.', 'حاجة بتحبيها مستنياكي قريب.', 'خروجة لطيفة على مزاجك، إنتِ تختاري المكان.', 'رسالة تانية مخصوص ليكي وقت ما تحبي.', 'أمنيتي ليكي: سنة هادية وقلب مطمّن.'];
const orbColors = ['#c86e58', '#d0ad73', '#688d83', '#c4a76e', '#9a7553', '#b88568'], orbGlyphs = ['✧', '✿', '✦', '♡', '❋', '✧'];
surprises.forEach((_, i) => {
  const orb = document.createElement('button'); orb.type = 'button'; orb.className = 'orb'; orb.textContent = orbGlyphs[i]; orb.dataset.prize = String(i);
  orb.setAttribute('aria-label', 'كرة مفاجأة ' + (i + 1));
  orb.style.background = 'radial-gradient(circle at 32% 27%, #fff9, ' + orbColors[i] + ' 43%, #183238 130%)';
  orb.addEventListener('click', () => chooseOrb(orb)); $('#orbRack').append(orb);
});
function chooseOrb(orb) {
  selectedOrb?.classList.remove('selected'); selectedOrb = orb; orb.classList.add('selected');
  const r = orb.getBoundingClientRect(), glass = $('#machineGlass').getBoundingClientRect();
  $('#claw').style.left = ((r.left + r.width / 2 - glass.left) / glass.width * 100) + '%';
}
$('#leftClaw').addEventListener('click', () => { $('#claw').style.left = Math.max(5, (parseFloat($('#claw').style.left) || 50) - 8) + '%'; });
$('#rightClaw').addEventListener('click', () => { $('#claw').style.left = Math.min(95, (parseFloat($('#claw').style.left) || 50) + 8) + '%'; });
$('#machineGlass').addEventListener('pointerdown', (event) => {
  if (event.target.closest('.orb')) return;
  const r = $('#machineGlass').getBoundingClientRect(); $('#claw').style.left = Math.max(3, Math.min(97, (event.clientX - r.left) / r.width * 100)) + '%';
});
$('#grabBtn').addEventListener('click', () => {
  if (!selectedOrb) {
    const candidates = $$('.orb:not(.gone)'); if (!candidates.length) { toast('كل المفاجآت اتاخدت… الليلة كلها ليكي'); return; }
    const x = parseFloat($('#claw').style.left) || 50;
    selectedOrb = candidates.reduce((best, orb) => Math.abs((orb.offsetLeft + orb.offsetWidth / 2) / $('#orbRack').clientWidth * 100 - x) < Math.abs((best.offsetLeft + best.offsetWidth / 2) / $('#orbRack').clientWidth * 100 - x) ? orb : best);
  }
  const orb = selectedOrb, surprise = surprises[Number(orb.dataset.prize)]; $('#claw').style.height = '180px';
  setTimeout(() => { orb.classList.add('gone'); setTimeout(() => {
    orb.remove(); selectedOrb = null; remainingOrbs -= 1; $('#claw').style.height = '88px';
    $('#orbCount').textContent = String(remainingOrbs).padStart(2, '0') + ' / 06'; $('#prizeResult').textContent = surprise; celebrate(12);
  }, 330); }, 300);
});
function turntable(controlId, modelId, multiplier) {
  const control = $('#' + controlId), model = $('#' + modelId); let lastX = null;
  control.addEventListener('pointerdown', (event) => { lastX = event.clientX; control.setPointerCapture(event.pointerId); });
  control.addEventListener('pointermove', (event) => {
    if (lastX === null) return; angle += (event.clientX - lastX) * multiplier; lastX = event.clientX;
    model.style.transform = 'rotateY(' + angle + 'deg) rotateX(' + Math.sin(angle / 65) * 4 + 'deg)';
  });
  ['pointerup', 'pointercancel'].forEach((name) => control.addEventListener(name, () => { lastX = null; }));
}

function extinguish() {
  if (candleOut) return; candleOut = true;
  if (micFrame) cancelAnimationFrame(micFrame); micFrame = 0;
  micStream?.getTracks().forEach((track) => track.stop()); micStream = null;
  micContext?.close().catch(() => {}); micContext = null;
  $('#blowBtn')?.classList.remove('is-listening'); $('#blowBtn').textContent = 'اللي بعدووووو';
  $('#cakeHint').textContent = 'طفت الشمعة… خلي أمنيتك قريبة من قلبك.';
  $('#flame')?.classList.add('out'); flightScreen.classList.add('candles-out'); flightScreen.classList.remove('candle-night'); window.birthday3D?.cake?.extinguish();
  const clawNavItem = journeyDockItems.find(item => item.dataset.dock === 'claw');
  if (clawNavItem) { clawNavItem.disabled = false; clawNavItem.setAttribute('aria-disabled', 'false'); }
  slingshotScene.classList.add('wish-made'); celebrate(45);
  window.setTimeout(() => arrivalPicture.classList.add('balloon-release'), 320);
}
async function startBlowDetection() {
  if (candleOut) return;
  if (micFrame) return;
  if (!navigator.mediaDevices?.getUserMedia) { $('#cakeHint').textContent = 'المتصفح ده مش بيدعم المايك. جرّبي فتح الموقع في Chrome أو Edge.'; return; }
  try {
    const Audio = window.AudioContext || window.webkitAudioContext; micContext = new Audio(); // inside the tap, so iOS lets it run
    micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await micContext.resume();
    const source = micContext.createMediaStreamSource(micStream), analyser = micContext.createAnalyser();
    analyser.fftSize = 2048; analyser.smoothingTimeConstant = .25;
    source.connect(analyser);
    const wave = new Uint8Array(analyser.fftSize);
    const spectrum = new Float32Array(analyser.frequencyBinCount);
    const binHz = micContext.sampleRate / analyser.fftSize;
    const lowBin = Math.max(2, Math.round(320 / binHz));
    const hiBin = Math.min(analyser.frequencyBinCount - 1, Math.round(4200 / binHz));
    const winBin = Math.max(lowBin + 1, Math.round(1000 / binHz));
    let held = 0, last = 0, floor = .006;
    $('#blowBtn').classList.add('is-listening'); $('#blowBtn').textContent = 'انفخي في المايك…';
    $('#cakeHint').textContent = 'بنسمع النفخة لحظيًا عشان نطفي الشمعة؛ أي صوت تاني مش هيطفيها. الصوت مش بيتسجل.';
    // A blow is sustained air noise: loud vs the room's own noise floor, bass-weighted and spectrally flat.
    // Speech, music and hums are tonal (high flatness) so they never count; the floor drifts down fast on quiet
    // and creeps up slowly on steady background, so a blow that starts on the very first frame still registers.
    const looksLikeBlow = (rms, step) => {
      const k = Math.min(step || 16, 60) / 1000;
      if (rms < floor) floor += (rms - floor) * Math.min(1, k * 8);
      else floor += (rms - floor) * k * .55;
      if (rms <= .032 || rms < floor * 1.85) return false;
      analyser.getFloatFrequencyData(spectrum);
      let low = 0, mid = 0, sumDbW = 0, sumLinW = 0;
      for (let i = 1; i <= hiBin; i += 1) {
        const lin = Math.pow(10, spectrum[i] / 20);
        if (i <= lowBin) low += lin; else mid += lin;
        if (i >= winBin) { sumDbW += spectrum[i]; sumLinW += lin; }
      }
      const nW = hiBin - winBin + 1;
      const geoW = Math.exp((sumDbW / nW) * Math.LN10 / 20);
      const flatWin = (sumLinW / nW) / Math.max(.0001, geoW);
      return low / Math.max(.0001, low + mid) > .24 && flatWin < 2.6;
    };
    const listen = (now) => {
      if (candleOut || !micContext) return;
      analyser.getByteTimeDomainData(wave);
      let energy = 0; for (let i = 0; i < wave.length; i += 1) { const d = (wave[i] - 128) / 128; energy += d * d; }
      const rms = Math.sqrt(energy / wave.length);
      // short gaps inside a blow only drain the total instead of resetting it
      const step = last ? Math.min(now - last, 60) : 16; last = now;
      held = looksLikeBlow(rms, step) ? held + step : Math.max(0, held - step * 2);
      if (held >= 280) { extinguish(); return; }
      micFrame = requestAnimationFrame(listen);
    };
    micFrame = requestAnimationFrame(listen);
  } catch (_) {
    micStream?.getTracks().forEach((track) => track.stop()); micStream = null;
    micContext?.close().catch(() => {}); micContext = null;
    $('#cakeHint').textContent = 'اسمحي للمتصفح باستخدام المايك، وبعدها اضغطي الزر تاني.';
    $('#blowBtn').classList.remove('is-listening'); $('#blowBtn').textContent = 'حاولي تاني';
  }
}
$('#blowBtn').addEventListener('click', () => { if (candleOut) navigateJourney('claw'); else startBlowDetection(); });
$('#candle')?.addEventListener('click', startBlowDetection);
$('#wishForm').addEventListener('submit', (event) => {
  event.preventDefault(); const wish = $('#wishText').value.trim(); if (!wish) return;
  try { localStorage.setItem('mariamBirthdayWish', JSON.stringify({ wish, createdAt: new Date().toISOString() })); } catch (_) { /* may be disabled */ }
  $('#wishForm').hidden = true; $('#wishThanks').hidden = false; celebrate(30);
});
$('#musicBtn').addEventListener('click', () => {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext, context = new Audio();
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
      const oscillator = context.createOscillator(), volume = context.createGain(), start = context.currentTime + index * .13;
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      volume.gain.setValueAtTime(.0001, start); volume.gain.exponentialRampToValueAtTime(.035, start + .04); volume.gain.exponentialRampToValueAtTime(.0001, start + .9);
      oscillator.connect(volume); volume.connect(context.destination); oscillator.start(start); oscillator.stop(start + 1);
    }); setTimeout(() => context.close(), 1800);
  } catch (_) { toast('الصوت غير متاح في المتصفح ده'); }
});




// Interactive 3D particle galaxy: four spiral arms, perspective depth, orbit drag, and zoom.
function initGalaxy() {
  const canvas = document.querySelector('#galaxyCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const particles = [];
  const particleCount = matchMedia('(max-width: 700px), (pointer: coarse)').matches ? 1250 : 1900;
  for (let i = 0; i < particleCount; i += 1) {
    const arm = Math.floor(Math.random() * 4);
    const radius = Math.pow(Math.random(), .63) * 360;
    const spread = (Math.random() - .5) * (.1 + radius * .00125);
    const theta = arm * Math.PI / 2 + radius * .011 + spread;
    particles.push({ x: Math.cos(theta) * radius, y: Math.sin(theta) * radius, z: (Math.random() - .5) * (18 + radius * .2), radius, size: Math.random() * 1.65 + .25, phase: Math.random() * Math.PI * 2 });
  }
  let width = 0, height = 0, dpr = 1, rotY = -.26, rotX = .34, zoom = 1, dragging = false, lastX = 0, lastY = 0, visible = true, raf = 0, lastFrame = 0;
  const frameInterval = matchMedia('(max-width: 700px), (pointer: coarse)').matches ? 1000 / 30 : 0;
  // Reuse the projection objects/array so the 30fps phone loop allocates nothing per frame.
  const projected = particles.map(() => ({ x: 0, y: 0, r: 0, depth: 0, radius: 0, phase: 0 }));
  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    if (!width || !height) return;
    const cx = width * .51, cy = height * .49, scale = Math.min(width / 760, height / 530) * zoom;
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(width, height) * .34);
    core.addColorStop(0, '#d8a86a24'); core.addColorStop(.3, '#5f8d7920'); core.addColorStop(1, '#10171900');
    ctx.fillStyle = core; ctx.fillRect(0, 0, width, height);
    const reduced = reducedMotion.matches;
    const spin = reduced ? rotY : rotY + time * .000035;
    const cs = Math.cos(spin), sn = Math.sin(spin), cxr = Math.cos(rotX), sxr = Math.sin(rotX), focal = 760;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i], q = projected[i];
      const x1 = p.x * cs - p.y * sn, y1 = p.x * sn + p.y * cs;
      const y2 = y1 * cxr - p.z * sxr, z2 = y1 * sxr + p.z * cxr;
      const perspective = focal / (focal + z2 + 350);
      q.x = cx + x1 * scale * perspective; q.y = cy + y2 * scale * perspective;
      q.r = Math.max(.35, p.size * perspective); q.depth = z2; q.radius = p.radius; q.phase = p.phase;
    }
    projected.sort((a, b) => a.depth - b.depth);
    for (let i = 0; i < projected.length; i += 1) {
      const p = projected[i];
      if (p.x < -5 || p.x > width + 5 || p.y < -5 || p.y > height + 5) continue;
      const twinkle = reduced ? .7 : .56 + Math.sin(time * .0011 + p.phase) * .22;
      const color = p.radius < 66 ? `rgba(244,207,139,${twinkle})` : p.radius < 210 ? `rgba(147,190,172,${twinkle * .85})` : `rgba(235,220,190,${twinkle * .75})`;
      ctx.beginPath(); ctx.fillStyle = color; ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 32 * scale);
    glow.addColorStop(0, '#fff0c8'); glow.addColorStop(.13, '#eac17e'); glow.addColorStop(.42, '#d77d58aa'); glow.addColorStop(1, '#d77d5800');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 32 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff4d5'; ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.5, 3.3 * scale), 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-.12); ctx.strokeStyle = '#c6a16c20'; ctx.lineWidth = 1;
    for (const rx of [.43, .69]) { ctx.beginPath(); ctx.ellipse(0, 0, width * rx * .38, height * rx * .22, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  function resize() {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 1.5); width = r.width; height = r.height;
    canvas.width = Math.max(1, Math.round(width * dpr)); canvas.height = Math.max(1, Math.round(height * dpr)); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw(performance.now());
  }
  function frame(time) { raf = 0; if (!visible || document.hidden) return; if (frameInterval && time - lastFrame < frameInterval) { raf = requestAnimationFrame(frame); return; } lastFrame = time; draw(time); if (!reducedMotion.matches) raf = requestAnimationFrame(frame); }
  function resume() { if (visible && !document.hidden && !raf && !reducedMotion.matches) raf = requestAnimationFrame(frame); }
  canvas.addEventListener('pointerdown', (event) => { dragging = true; lastX = event.clientX; lastY = event.clientY; canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', (event) => { if (!dragging) return; rotY += (event.clientX - lastX) * .006; rotX = Math.max(-1.05, Math.min(1.05, rotX + (event.clientY - lastY) * .004)); lastX = event.clientX; lastY = event.clientY; if (reducedMotion.matches) draw(performance.now()); });
  ['pointerup', 'pointercancel'].forEach((name) => canvas.addEventListener(name, () => { dragging = false; }));
  canvas.addEventListener('wheel', (event) => { event.preventDefault(); zoom = Math.max(.68, Math.min(1.85, zoom * (event.deltaY > 0 ? .92 : 1.08))); draw(performance.now()); }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    const step = .08;
    if (event.key === 'ArrowLeft') rotY -= step; else if (event.key === 'ArrowRight') rotY += step;
    else if (event.key === 'ArrowUp') rotX = Math.min(1.05, rotX + step); else if (event.key === 'ArrowDown') rotX = Math.max(-1.05, rotX - step);
    else if (event.key === '+' || event.key === '=') zoom = Math.min(1.85, zoom * 1.08); else if (event.key === '-') zoom = Math.max(.68, zoom * .92); else return;
    event.preventDefault(); draw(performance.now());
  });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; if (visible) resume(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(document.querySelector('#home'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; } else resume(); });
  reducedMotion.addEventListener?.('change', () => { if (reducedMotion.matches && raf) { cancelAnimationFrame(raf); raf = 0; draw(performance.now()); } else resume(); });
  resize(); resume();
}
initGalaxy();



async function initializeBirthday3D() {
  let THREE;
  try { THREE = await import('three'); } catch (_) {
    turntable('cakeControl', 'cakeModel', .82); return;
  }
  function material(color, roughness = .48, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness, metalness: .04, ...extra }); }
  function tube(points, radius, mat, segments = 28) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 8, false), mat);
  }
  function flowerHead(parent, position, color, seed) {
    const flower = new THREE.Group(); flower.position.set(...position); flower.rotation.y = seed * .09 - .25; flower.rotation.x = -.12 + seed * .025;
    const petalGeo = new THREE.SphereGeometry(1, 14, 10);
    const petalMat = material(color, .34), innerMat = material(seed % 2 ? '#f1d4ac' : '#d78363', .4), centerMat = material('#b47743', .4, { metalness: .18 });
    for (let ring = 0; ring < 2; ring += 1) {
      const count = ring ? 7 : 10, radius = ring ? .17 : .27;
      for (let i = 0; i < count; i += 1) {
        const a = i / count * Math.PI * 2 + ring * .22, petal = new THREE.Mesh(petalGeo, ring ? innerMat : petalMat);
        petal.position.set(Math.cos(a) * radius, Math.sin(a) * radius, ring ? .1 : 0);
        petal.rotation.z = a - Math.PI / 2; petal.scale.set(ring ? .12 : .145, ring ? .21 : .28, .075); petal.castShadow = true; flower.add(petal);
      }
    }
    const center = new THREE.Mesh(new THREE.SphereGeometry(.145, 18, 14), centerMat); center.position.z = .16; center.scale.z = .72; flower.add(center);
    const seedGeo = new THREE.SphereGeometry(.018, 7, 5), seedMat = material('#f1d6a0', .45);
    for (let i = 0; i < 9; i += 1) { const a = i * 2.4, dot = new THREE.Mesh(seedGeo, seedMat); dot.position.set(Math.cos(a) * .09, Math.sin(a) * .09, .26); flower.add(dot); }
    parent.add(flower);
  }
  function bouquetModel() {
    const group = new THREE.Group();
    const stemMat = material('#526e59', .78), leafMat = material('#78906d', .48), paperMat = material('#cbb99d', .72), edgeMat = material('#ead8ba', .52), ribbonMat = material('#bd7557', .38), goldMat = material('#d1ad70', .31, { metalness: .35 });
    const flowerDefs = [
      { p: [-.93, 1.48, .05], c: '#c86e58' }, { p: [-.48, 1.94, -.13], c: '#e6d8be' },
      { p: [.12, 2.16, -.1], c: '#d38b6d' }, { p: [.77, 1.83, -.1], c: '#e8dfc8' },
      { p: [1.05, 1.37, .08], c: '#c86e58' }, { p: [.36, 1.48, .24], c: '#b97a5b' },
      { p: [-.42, 1.35, .28], c: '#e8d8b9' }
    ];
    const stemBase = [0, -1.53, -.08];
    flowerDefs.forEach(({ p }, i) => {
      const x = p[0], y = p[1], z = p[2];
      group.add(tube([stemBase, [x * .34, -.38, z * .35], [x * .78, .6, z], p], .027, stemMat, 34));
      for (let j = 0; j < 2; j += 1) {
        const t = .31 + j * .24, lx = x * t, ly = -.85 + j * .42, side = (i + j) % 2 ? 1 : -1;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), leafMat);
        leaf.position.set(lx + side * .26, ly, z + .12); leaf.rotation.z = side * .72; leaf.rotation.x = -.22;
        leaf.scale.set(.12, .34, .045); leaf.castShadow = true; group.add(leaf);
      }
      flowerHead(group, p, flowerDefs[i].c, i);
    });
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(1.19, .44, 1.88, 9, 1, true), new THREE.MeshStandardMaterial({ color: '#cbbb9e', roughness: .7, side: THREE.DoubleSide }));
    wrap.position.y = -.88; wrap.rotation.y = .16; wrap.castShadow = true; group.add(wrap);
    const innerWrap = new THREE.Mesh(new THREE.CylinderGeometry(1.04, .4, 1.78, 9, 1, true), material('#e1d1b6', .85, { side: THREE.DoubleSide }));
    innerWrap.position.set(0, -.86, -.045); innerWrap.rotation.y = .16; group.add(innerWrap);
    const seamMat = material('#aa9376', .68);
    for (let i = 0; i < 9; i += 1) {
      const a = i / 9 * Math.PI * 2 + .16;
      const seam = tube([[Math.cos(a) * 1.17, .05, Math.sin(a) * 1.17], [Math.cos(a) * .78, -.84, Math.sin(a) * .78], [Math.cos(a) * .45, -1.78, Math.sin(a) * .45]], .008, seamMat, 18); group.add(seam);
    }
    const tie = new THREE.Mesh(new THREE.TorusGeometry(.73, .035, 9, 48), ribbonMat); tie.rotation.x = Math.PI / 2; tie.position.set(0, -.55, .02); group.add(tie);
    const bow = new THREE.Group(); bow.position.set(0, -.57, .68);
    const loopGeo = new THREE.TorusGeometry(.2, .04, 9, 26, Math.PI * 1.75);
    const leftLoop = new THREE.Mesh(loopGeo, ribbonMat); leftLoop.rotation.z = .38; leftLoop.scale.set(1.15, .77, .65); bow.add(leftLoop);
    const rightLoop = leftLoop.clone(); rightLoop.rotation.z = Math.PI + .38; bow.add(rightLoop);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), goldMat); knot.scale.set(1,.8,.7); bow.add(knot);
    bow.add(tube([[0,-.04,0],[-.14,-.32,.02],[-.25,-.56,.02]], .045, ribbonMat, 16));
    bow.add(tube([[.02,-.04,0],[.18,-.3,.04],[.3,-.49,.03]], .045, ribbonMat, 16)); group.add(bow);
    const accent = new THREE.Mesh(new THREE.TorusGeometry(.52,.018,8,48), goldMat); accent.rotation.x = Math.PI/2; accent.position.y=-1.72; group.add(accent);
    group.rotation.y = -.18;
    return { group, camera: [0,.2,8.1], target: [0,.1,0], idle: 0 };
  }

  function cakeModel() {
    const group = new THREE.Group();
    const rich = (color, roughness, metalness = 0, clearcoat = 0) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: .18 });
    const milkCake = rich('#63301f', .54), lowerCake = rich('#743721', .5), ganache = rich('#35120b', .16, .02, .9), ganacheEdge = rich('#40170e', .22, .03, .72);
    const cream = rich('#f7dfbd', .3), creamLight = rich('#fff0d5', .28), gold = rich('#d49a39', .2, .72, .35), goldLight = rich('#f1c56b', .22, .58, .28);
    const berry = rich('#c82f3d', .25, .02, .45), leafMat = rich('#416c3d', .5), chocolateChip = rich('#2a0e09', .28), redRibbon = rich('#c51e2d', .19, .08, .65), candleMat = rich('#fff2d8', .25), wickMat = rich('#30180e', .7);
    const pearlGeo = new THREE.SphereGeometry(.043, 12, 9), smallSphere = new THREE.SphereGeometry(1, 14, 10);
    function add(mesh, x, y, z, scale) { mesh.position.set(x, y, z); if (scale) mesh.scale.set(...scale); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh; }
    function lathe(points, material, segments = 48) { return new THREE.Mesh(new THREE.LatheGeometry(points.map(point => new THREE.Vector2(point[0], point[1])), segments), material); }
    function sideTexture() {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#71371f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 5400; i += 1) { const shade = Math.random() > .5 ? '#a65b31' : '#35150e'; ctx.globalAlpha = .025 + Math.random() * .075; ctx.fillStyle = shade; ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 1 + Math.random() * 3, 1 + Math.random() * 2); }
      ctx.globalAlpha = 1; const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.RepeatWrapping; texture.repeat.set(2.2, 1); return texture;
    }
    const chocolateButtercream = rich('#5a2818', .39, .01, .18);
    const boardPorcelain = rich('#f7f4ee', .24, .12, .32);
    const board = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 1.91, .11, 96), boardPorcelain); add(board, 0, -1.48, 0);
    const boardRim = new THREE.Mesh(new THREE.TorusGeometry(1.84, .035, 10, 96), goldLight); boardRim.rotation.x = Math.PI / 2; add(boardRim, 0, -1.405, 0);
    const boardFoot = new THREE.Mesh(new THREE.CylinderGeometry(.24, .34, .22, 48), boardPorcelain); add(boardFoot, 0, -1.64, 0);
    const footBase = new THREE.Mesh(new THREE.CylinderGeometry(.62, .7, .08, 56), boardPorcelain); add(footBase, 0, -1.79, 0);

    // The lower chocolate tier, with rounded frosting and generous ganache drips.
    const lowerBase = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.62, .12, 96), lowerCake); add(lowerBase, 0, -1.34, 0);
    const lowerSide = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.59, 1.08, 96), chocolateButtercream); add(lowerSide, 0, -.76, 0);
    const lowerGanacheTop = new THREE.Mesh(new THREE.CylinderGeometry(1.57, 1.57, .13, 96), ganache); add(lowerGanacheTop, 0, -.205, 0);
    const lowerCap = new THREE.Mesh(new THREE.TorusGeometry(1.51, .045, 12, 96), ganacheEdge); lowerCap.rotation.x = Math.PI / 2; add(lowerCap, 0, -.265, 0);
    const lowerDripCount = 32;
    for (let i = 0; i < lowerDripCount; i += 1) {
      const a = i / lowerDripCount * Math.PI * 2, depth = .16 + ((i * 7) % 11) / 100, radius = 1.515;
      const drop = new THREE.Mesh(smallSphere, ganacheEdge); drop.position.set(Math.cos(a) * radius, -.25 - depth / 2, Math.sin(a) * radius); drop.scale.set(.066 + (i % 3) * .008, depth * .72, .066 + (i % 3) * .008); drop.castShadow = true; group.add(drop);
      if (i % 2 === 0) { const bead = new THREE.Mesh(pearlGeo, goldLight); bead.position.set(Math.cos(a) * 1.57, -.9, Math.sin(a) * 1.57); bead.castShadow = true; group.add(bead); }
    }
    const lowerBaseTrim = new THREE.Mesh(new THREE.TorusGeometry(1.57, .065, 12, 96), ganache); lowerBaseTrim.rotation.x = Math.PI / 2; add(lowerBaseTrim, 0, -1.27, 0);

    // Smaller upper tier, finished with another glossy chocolate crown.
    const upperFoot = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.2, .10, 88), ganacheEdge); add(upperFoot, 0, -.16, 0);
    const upperSide = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.15, 1.03, 88), chocolateButtercream); add(upperSide, 0, .39, 0);
    const upperGanacheTop = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, .12, 88), ganache); add(upperGanacheTop, 0, .965, 0);
    const upperRim = new THREE.Mesh(new THREE.TorusGeometry(1.08, .04, 12, 88), ganacheEdge); upperRim.rotation.x = Math.PI / 2; add(upperRim, 0, .91, 0);
    for (let i = 0; i < 24; i += 1) {
      const a = i / 24 * Math.PI * 2, depth = .09 + ((i * 5) % 9) / 100, radius = 1.085;
      const drip = new THREE.Mesh(smallSphere, ganacheEdge); drip.position.set(Math.cos(a) * radius, .91 - depth / 2, Math.sin(a) * radius); drip.scale.set(.052, depth * .72, .052); drip.castShadow = true; group.add(drip);
    }
    const upperPearlTrim = new THREE.Mesh(new THREE.TorusGeometry(1.05, .026, 9, 88), goldLight); upperPearlTrim.rotation.x = Math.PI / 2; add(upperPearlTrim, 0, .42, 0);

    function rosette(x, y, z, scale = 1, tint = ganacheEdge) {
      const blossom = new THREE.Group(); blossom.position.set(x, y, z);
      for (let petal = 0; petal < 7; petal += 1) {
        const a = petal / 7 * Math.PI * 2, curl = new THREE.Mesh(smallSphere, petal % 2 ? ganache : tint);
        curl.position.set(Math.cos(a) * .105 * scale, .025 * scale + Math.sin(a * 2) * .018 * scale, Math.sin(a) * .105 * scale);
        curl.scale.set(.072 * scale, .048 * scale, .105 * scale); curl.rotation.y = -a; curl.castShadow = true; blossom.add(curl);
      }
      const points = []; for (let p = 0; p <= 44; p += 1) { const t = p / 44, a = t * Math.PI * 4.2, r = (.092 * (1 - t) + .008) * scale; points.push([Math.cos(a) * r, .07 * scale + .025 * Math.sin(t * Math.PI * 2) * scale, Math.sin(a) * r]); }
      blossom.add(tube(points, .027 * scale, tint, 52));
      const center = new THREE.Mesh(new THREE.SphereGeometry(.035 * scale, 12, 9), goldLight); center.position.y = .09 * scale; blossom.add(center);
      group.add(blossom); return blossom;
    }
    // Piped chocolate roses and gold pearls decorate both tiers.
    for (let i = 0; i < 14; i += 1) { const a = i / 14 * Math.PI * 2; rosette(Math.cos(a) * 1.38, -.24, Math.sin(a) * 1.38, .82 + (i % 3) * .06, i % 2 ? ganache : ganacheEdge); }
    // Small matching macarons and piped meringue on the upper edge, leaving the center clear for the name.

    function strawberry(x, z, size = 1, tilt = 0) {
      const fruit = new THREE.Group(); fruit.position.set(x, 1.015, z); fruit.rotation.z = tilt; fruit.rotation.y = Math.atan2(x, z);
      const shape = [[0, 0], [.055, .015], [.105, .055], [.145, .13], [.15, .22], [.125, .31], [.075, .39], [0, .42]].map(p => new THREE.Vector2(p[0] * size, p[1] * size));
      const body = new THREE.Mesh(new THREE.LatheGeometry(shape, 28), berry); body.castShadow = true; fruit.add(body);
      for (let seed = 0; seed < 22; seed += 1) { const y = .06 + (seed % 6) * .045, a = seed * 2.399, r = (.12 - (y - .06) * .18) * size; const dot = new THREE.Mesh(new THREE.SphereGeometry(.012 * size, 7, 5), goldLight); dot.position.set(Math.cos(a) * r, y * size, Math.sin(a) * r); fruit.add(dot); }
      for (let leaf = 0; leaf < 5; leaf += 1) { const a = leaf / 5 * Math.PI * 2, blade = new THREE.Mesh(smallSphere, leafMat); blade.position.set(Math.cos(a) * .06 * size, .39 * size, Math.sin(a) * .06 * size); blade.scale.set(.035 * size, .018 * size, .105 * size); blade.rotation.y = a; fruit.add(blade); }
      group.add(fruit);
    }
    strawberry(-.62, -.49, .84, -.25); strawberry(.58, -.5, .78, .2);

    // Pistachio-filled macarons around the upper tier edge, clear of the name and candles.
    const macaronColors = ['#96d4c0','#ff9ebb','#5c2c16','#fff1d6','#ffe066','#d94b4b','#789b83','#c3aed6','#ffd2b5','#f7f4ee'];
    const pistachioFilling = rich('#93c572', .38);
    const macaronShells = macaronColors.map(color => rich(color, .34));
    const macaronFillingGeo = new THREE.CylinderGeometry(.145, .145, .055, 32);
    for (let i = 0; i < macaronColors.length; i += 1) {
      const a = Math.PI * 2 * i / macaronColors.length + .12;
      const x = Math.cos(a) * .94, z = Math.sin(a) * .94;
      const macaron = new THREE.Group();
      macaron.position.set(x, 1.035, z);
      macaron.rotation.y = -a;
      macaron.scale.setScalar(.72);
      const filling = new THREE.Mesh(macaronFillingGeo, pistachioFilling);
      filling.position.y = 0;
      macaron.add(filling);
      const topShell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), macaronShells[i]);
      topShell.scale.set(.16, .078, .16);
      topShell.position.y = .047;
      topShell.castShadow = true;
      macaron.add(topShell);
      const bottomShell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), macaronShells[i]);
      bottomShell.scale.set(.16, .078, .16);
      bottomShell.position.y = -.047;
      bottomShell.castShadow = true;
      macaron.add(bottomShell);
      group.add(macaron);

      const nextA = Math.PI * 2 * (i + 1) / macaronColors.length + .12;
      const midA = (a + nextA) / 2;
      const meringue = new THREE.Group();
      meringue.position.set(Math.cos(midA) * .94, 1.035, Math.sin(midA) * .94);
      const meringueBase = new THREE.Mesh(new THREE.SphereGeometry(.052, 18, 14), creamLight);
      meringueBase.scale.set(1.1, .52, 1.1);
      meringueBase.position.y = .012;
      meringue.add(meringueBase);
      const meringueTip = new THREE.Mesh(new THREE.ConeGeometry(.052, .13, 24), creamLight);
      meringueTip.position.y = .073;
      meringueTip.rotation.z = -.1;
      meringue.add(meringueTip);
      group.add(meringue);
    }

    // A second macaron ring sits on the lower tier's top rim around the upper tier.
    for (let i = 0; i < 12; i += 1) {
      const a = Math.PI * 2 * i / 12 + .08;
      const macaron = new THREE.Group();
      macaron.position.set(Math.cos(a) * 1.34, -.115, Math.sin(a) * 1.34);
      macaron.rotation.y = -a;
      macaron.scale.setScalar(1);
      const filling = new THREE.Mesh(macaronFillingGeo, pistachioFilling);
      macaron.add(filling);
      const topShell = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), macaronShells[i % macaronShells.length]);
      topShell.scale.set(.16, .078, .16);
      topShell.position.y = .047;
      topShell.castShadow = true;
      macaron.add(topShell);
      const bottomShell = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), macaronShells[i % macaronShells.length]);
      bottomShell.scale.set(.16, .078, .16);
      bottomShell.position.y = -.047;
      bottomShell.castShadow = true;
      macaron.add(bottomShell);
      group.add(macaron);

      const nextA = Math.PI * 2 * (i + 1) / 12 + .08;
      const midA = (a + nextA) / 2;
      const meringue = new THREE.Group();
      meringue.position.set(Math.cos(midA) * 1.34, -.105, Math.sin(midA) * 1.34);
      const base = new THREE.Mesh(new THREE.SphereGeometry(.052, 18, 14), creamLight);
      base.scale.set(1.1, .52, 1.1);
      base.position.y = .012;
      meringue.add(base);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.052, .13, 24), creamLight);
      tip.position.y = .073;
      tip.rotation.z = -.1;
      meringue.add(tip);
      group.add(meringue);
    }

    // Chocolate truffles, broken chocolate shards and tiny gold pearls.
    for (let i = 0; i < 7; i += 1) {
      const a = (i + .5) / 7 * Math.PI * 2, x = Math.cos(a) * .72, z = Math.sin(a) * .72, r = .105 + (i % 2) * .018;
      const truffle = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), i % 2 ? ganache : chocolateChip); truffle.position.set(x, 1.035, z); truffle.castShadow = true; group.add(truffle);
      for (let chip = 0; chip < 16; chip += 1) { const u = chip * 2.399, v = Math.acos(1 - 2 * (chip + .5) / 16), fleck = new THREE.Mesh(new THREE.TetrahedronGeometry(.018), chip % 4 === 0 ? goldLight : ganacheEdge); fleck.position.set(x + Math.sin(v) * Math.cos(u) * r, 1.035 + Math.cos(v) * r, z + Math.sin(v) * Math.sin(u) * r); group.add(fleck); }
    }
    for (let i = 0; i < 10; i += 1) { const a = Math.PI * 2 * (i + .5) / 10 + .12, radius = 1.0; const ball = new THREE.Mesh(new THREE.SphereGeometry(.026, 12, 9), i % 2 ? gold : goldLight); ball.position.set(Math.cos(a) * radius, 1.075, Math.sin(a) * radius); ball.castShadow = true; group.add(ball); }
    const shardShape = new THREE.Shape(); shardShape.moveTo(-.13, 0); shardShape.lineTo(.14, 0); shardShape.lineTo(.055, .36); shardShape.lineTo(-.06, .3); shardShape.closePath();
    const shardGeo = new THREE.ExtrudeGeometry(shardShape, { depth: .07, bevelEnabled: true, bevelSegments: 4, steps: 1, bevelSize: .035, bevelThickness: .025 });
    const chocolateShine = rich('#713c25', .24, .04, .55);
    for (let i = 0; i < 5; i += 1) { const a = i / 5 * Math.PI * 2 + .28, shard = new THREE.Mesh(shardGeo, i % 2 ? chocolateChip : ganacheEdge); shard.position.set(Math.cos(a) * .72, 1.035, Math.sin(a) * .72); shard.rotation.y = -a; shard.rotation.x = -.08; shard.scale.set(.72 + (i % 2) * .14, .78 + (i % 3) * .08, 1); shard.castShadow = true; group.add(shard); const glint = new THREE.Mesh(new THREE.BoxGeometry(.14,.014,.014), chocolateShine); glint.position.set(Math.cos(a)*.72,1.12,Math.sin(a)*.72); glint.rotation.y=-a; group.add(glint); }

    // A handwritten cream inscription lies on the top tier.
    const labelCanvas = document.createElement('canvas'); labelCanvas.width = 1024; labelCanvas.height = 270;
    const labelCtx = labelCanvas.getContext('2d'); labelCtx.clearRect(0, 0, labelCanvas.width, labelCanvas.height); labelCtx.textAlign = 'center'; labelCtx.textBaseline = 'middle';
    let inscriptionSize = 144; labelCtx.font = `italic 800 ${inscriptionSize}px "Segoe Script", "Brush Script MT", cursive`; while (labelCtx.measureText('Mariiooomma').width > 960 && inscriptionSize > 92) { inscriptionSize -= 4; labelCtx.font = `italic 800 ${inscriptionSize}px "Segoe Script", "Brush Script MT", cursive`; }
    labelCtx.lineJoin = 'round'; labelCtx.lineWidth = 28; labelCtx.strokeStyle = '#2a0e09'; labelCtx.shadowColor = '#f6d99a'; labelCtx.shadowBlur = 12; labelCtx.strokeText('Mariiooomma', 512, 116); labelCtx.shadowBlur = 0; labelCtx.fillStyle = '#fff8df'; labelCtx.fillText('Mariiooomma', 512, 116); labelCtx.font = 'bold 54px cursive'; labelCtx.fillText('♡', 512, 220);
    const labelTexture = new THREE.CanvasTexture(labelCanvas); labelTexture.colorSpace = THREE.SRGBColorSpace; labelTexture.needsUpdate = true; labelTexture.minFilter = THREE.LinearFilter;
    const inscription = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .5), new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false })); inscription.rotation.x = -Math.PI / 2; inscription.renderOrder = 12; add(inscription, 0, 1.055, .14);
    // Three vanilla candles, with a red satin bow on the taller center candle.
    const flameGroups = [], flameHitTargets = [], flameLights = [], smokeClouds = [];
    const candlePositions = [{ x: 0, z: -.4, h: .78 }, { x: -.42, z: -.26, h: .57 }, { x: .43, z: -.22, h: .62 }];
    const flameProfile = [[0, 0], [.035, .035], [.074, .12], [.066, .2], [.042, .29], [.018, .36], [0, .4]].map(p => new THREE.Vector2(p[0], p[1]));
    const flameMat = new THREE.MeshStandardMaterial({ color: '#ffb44f', emissive: '#ff681c', emissiveIntensity: 2.8, roughness: .2 });
    const flameCore = new THREE.MeshBasicMaterial({ color: '#fff2bc' });
    candlePositions.forEach((pos, i) => {
      const baseY = 1.02, height = pos.h, candle = new THREE.Group(); candle.position.set(pos.x, baseY, pos.z);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.064, .073, height, 24), candleMat); body.position.y = height / 2; candle.add(body);
      const stripes = []; for (let step = 0; step <= 96; step += 1) { const t = step / 96, a = t * Math.PI * 2 * 2.5; stripes.push([Math.cos(a) * .067, t * (height - .04) + .02, Math.sin(a) * .067]); }
      candle.add(tube(stripes, .014, goldLight, 100));
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(.009, .01, .065, 8), wickMat); wick.position.y = height + .025; candle.add(wick); group.add(candle);
      const flame = new THREE.Group(); flame.position.set(pos.x, baseY + height + .05, pos.z); flame.add(lathe(flameProfile.map(p => [p.x, p.y]), flameMat, 20));
      const inner = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.025, .025], [.04, .09], [.03, .17], [0, .23]].map(p => new THREE.Vector2(p[0], p[1])), 16), flameCore); inner.position.z = .008; flame.add(inner);
      const light = new THREE.PointLight('#ff9a46', 1.65, 3.7, 1.7); light.position.y = .14; flame.add(light); group.add(flame); flameGroups.push(flame); flameLights.push(light);
      const flameHit = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false }));
      flameHit.position.set(pos.x, baseY + height + .2, pos.z); group.add(flameHit); flameHitTargets.push(flameHit);
      for (let puffIndex = 0; puffIndex < 4; puffIndex += 1) { const puff = new THREE.Mesh(new THREE.SphereGeometry(.042 + puffIndex * .016, 9, 8), new THREE.MeshBasicMaterial({ color: '#efe6d6', transparent: true, opacity: .42, depthWrite: false })); puff.position.set(pos.x + (puffIndex - 1.5) * .03, baseY + height + .12, pos.z); puff.visible = false; puff.renderOrder = 6; group.add(puff); smokeClouds.push({ mesh: puff, baseY: puff.position.y, baseX: puff.position.x, offset: puffIndex * 115 }); }
      if (i === 0) {
        const bow = new THREE.Group(); bow.position.set(pos.x, baseY + height * .52, pos.z + .08);
        const loop = new THREE.Mesh(new THREE.TorusGeometry(.16, .048, 12, 32, Math.PI * 1.72), redRibbon); loop.scale.set(1.25, .76, .65); loop.rotation.z = .38; bow.add(loop);
        const otherLoop = loop.clone(); otherLoop.rotation.z = Math.PI + .38; bow.add(otherLoop);
        const knot = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 12), redRibbon); knot.scale.set(1, .78, .65); bow.add(knot);
        const tailShape = new THREE.Shape(); tailShape.moveTo(-.04, .02); tailShape.lineTo(.04, .02); tailShape.lineTo(.22, -.27); tailShape.lineTo(0, -.21); tailShape.lineTo(-.2, -.3); tailShape.closePath();
        const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: .018, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 });
        const leftTail = new THREE.Mesh(tailGeo, redRibbon); leftTail.position.set(-.04, -.05, .025); leftTail.rotation.z = .18; bow.add(leftTail);
        const rightTail = new THREE.Mesh(tailGeo, redRibbon); rightTail.position.set(.05, -.05, .02); rightTail.rotation.z = -.28; bow.add(rightTail); group.add(bow);
      }
    });
    let snuffed = false;
    function extinguishFlame() { if (snuffed) return; snuffed = true; flameGroups.forEach(flame => { flame.visible = false; }); const now = performance.now(); smokeClouds.forEach(cloud => { cloud.mesh.visible = true; cloud.mesh.userData.start = now + cloud.offset; cloud.mesh.userData.baseY = cloud.baseY; cloud.mesh.userData.baseX = cloud.baseX; }); }
    function update(time) {
      if (!snuffed) { flameGroups.forEach((flame, i) => { const flicker = 1 + Math.sin(time * .012 + i * 1.9) * .16 + Math.sin(time * .031 + i * 1.37) * .09; flame.scale.set(.86 + flicker * .14, .76 + flicker * .24, .86 + flicker * .14); flame.rotation.z = Math.sin(time * .009 + i * 1.4) * .11 + Math.sin(time * .021 + i) * .035; flame.position.x = candlePositions[i].x + Math.sin(time * .008 + i * 2) * .018; flameLights[i].intensity = 1.2 + Math.sin(time * .017 + i) * .4 + Math.sin(time * .037 + i * 2) * .14; }); }
      else smokeClouds.forEach(cloud => { if (!cloud.mesh.visible) return; const age = (time - cloud.mesh.userData.start) / 1300; if (age < 0) return; cloud.mesh.position.x = cloud.mesh.userData.baseX + Math.sin((time + cloud.offset) * .006) * .06 * age; cloud.mesh.position.y = cloud.mesh.userData.baseY + age * .42 + age * age * .08; cloud.mesh.scale.setScalar(1 + age * 3.3); cloud.mesh.material.opacity = Math.max(0, .42 * (1 - age) * (1 - age * .35)); if (age > 1) cloud.mesh.visible = false; });
    }
    group.rotation.y = -.12;
    return { group, camera: [0, 2.65, 8.3], target: [0, .18, 0], idle: .045, flameGroups, flameHitTargets, update, extinguish: extinguishFlame };
  }
function mountThreeStage(THREE, canvas, model, flameClick) {
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    const mobileRenderer = matchMedia('(max-width: 700px), (pointer: coarse)').matches;
    const pixelRatioCap = mobileRenderer ? 1.12 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    const scene = new THREE.Scene();
    const rect = canvas.getBoundingClientRect();
    const isCake = canvas.id === 'cake3d';
    // Restore the original cake framing: start at zoom 1 with a .76-1.82 wheel/pinch range on every device.
    const cakeZoomStart = 1, cakeZoomMin = .76;
    const camera = new THREE.PerspectiveCamera(isCake ? 37 : 34, Math.max(1, rect.width) / Math.max(1, rect.height), .1, 80);
    camera.position.set(...model.camera);
    const target = new THREE.Vector3(...model.target); camera.lookAt(target);
    const cameraOffset = camera.position.clone().sub(target);
    scene.add(new THREE.HemisphereLight('#fff0d8', '#253b35', 1.9));
    const key = new THREE.DirectionalLight('#fff1dc', 2.6); key.position.set(-3, 5, 6); scene.add(key);
    const rim = new THREE.DirectionalLight('#d99869', 1.4); rim.position.set(4, 2, -4); scene.add(rim);
    const fill = new THREE.PointLight('#91b3a0', .7, 9); fill.position.set(2, -1, 4); scene.add(fill);
    scene.add(model.group);
    const stage = canvas.parentElement;
    stage.classList.add('has-3d');
    let width = rect.width, height = rect.height, visible = false, looping = false, dragging = false, pointerStart = null, previous = null, lastTime = 0, zoom = isCake ? cakeZoomStart : 1, pinching = false, pinchStartDist = 0, pinchStartZoom = 1;
    const zoomMax = isCake ? 1.82 : 1.32;
    const maxZoom = () => zoomMax;
    let spinVelocityY = 0, spinVelocityX = 0, lastDragAt = 0, appliedZoom = isCake ? cakeZoomStart : 1;
    function applyZoom() {
      const z = Math.max(cakeZoomMin, Math.min(zoomMax, zoom));
      appliedZoom = z;
      camera.position.copy(target).addScaledVector(cameraOffset, 1 / z);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
    }
    const pitchMin = canvas.id === 'cake3d' ? -.8 : -.48, pitchMax = canvas.id === 'cake3d' ? 1.48 : .42;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    function draw(time = performance.now()) {
      if (width > 0 && height > 0) {
        if (model.update) model.update(time);
        renderer.render(scene, camera);
      }
    }
    function loop(time) {
      if (!visible || document.hidden) { renderer.setAnimationLoop(null); looping = false; draw(time); return; }
      if (mobileRenderer && lastTime && time - lastTime < 32) return;
      const dt = Math.min(40, lastTime ? time - lastTime : 16); lastTime = time;
      if (!dragging && !reduce.matches) model.group.rotation.y += model.idle * dt / 1000;
      if (!dragging && (Math.abs(spinVelocityY) > .00002 || Math.abs(spinVelocityX) > .00002)) {
        model.group.rotation.y += spinVelocityY * dt;
        model.group.rotation.x = Math.max(pitchMin, Math.min(pitchMax, model.group.rotation.x + spinVelocityX * dt));
        const friction = Math.pow(.94, dt / 16.67);
        spinVelocityY *= friction; spinVelocityX *= friction;
      }
      if (model.update) model.update(time);
      renderer.render(scene, camera);
    }
    function resume() {
      if (!visible || document.hidden) return;
      if (!looping) { looping = true; renderer.setAnimationLoop(loop); }
    }
    function pause() { if (looping) { renderer.setAnimationLoop(null); looping = false; } }
    function resize() {
      const r = canvas.getBoundingClientRect(); width = r.width; height = r.height;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap)); renderer.setSize(width, height, false);
      camera.aspect = width / height; camera.updateProjectionMatrix();
      if (isCake) zoom = Math.max(cakeZoomMin, Math.min(maxZoom(), zoom));
      applyZoom(); draw();
    }
    const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(canvas);
    const checkVisibility = () => {
      const rect = stage.getBoundingClientRect(), style = getComputedStyle(stage);
      visible = !document.hidden && style.display !== 'none' && style.visibility !== 'hidden'
        && !document.body.classList.contains('arrival-transition-active')
        && rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight
        && rect.right > 0 && rect.left < innerWidth;
      if (visible) resume(); else pause();
    };
    const visibilityObserver = new IntersectionObserver(checkVisibility);
    visibilityObserver.observe(stage);
    window.addEventListener('birthday-stage-visibility', checkVisibility, { passive: true });
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
    reduce.addEventListener?.('change', resume);
    let pressedPoint = null;
    function applySpinDrag(dx, dy) {
      const now = performance.now(), elapsed = Math.max(8, Math.min(40, lastDragAt ? now - lastDragAt : 16));
      model.group.rotation.y += dx * .012;
      model.group.rotation.x = Math.max(pitchMin, Math.min(pitchMax, model.group.rotation.x + dy * .008));
      spinVelocityY = Math.max(-.012, Math.min(.012, dx * .012 / elapsed));
      spinVelocityX = Math.max(-.006, Math.min(.006, dy * .008 / elapsed));
      lastDragAt = now;
    }
    canvas.addEventListener('pointerdown', event => { if (pinching || !event.isPrimary) { pressedPoint = null; return; } pressedPoint = { x: event.clientX, y: event.clientY }; }, { passive: true });
    canvas.addEventListener('pointerup', event => {
      if (pinching) { pressedPoint = null; return; }
      if (!pressedPoint || Math.hypot(event.clientX - pressedPoint.x, event.clientY - pressedPoint.y) >= 7 || !model.flameGroups && !model.flameGroup || !flameClick) { pressedPoint = null; return; }
      const box = canvas.getBoundingClientRect(), raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1), camera);
      const targets = model.flameHitTargets || model.flameGroups || [model.flameGroup];
      if (targets.some(target => target && raycaster.intersectObject(target, true).length)) flameClick();
      pressedPoint = null;
    });
    if (window.gsap && window.Draggable) {
      const proxy = document.createElement('div'); proxy.className = 'three-drag-proxy'; stage.append(proxy);
      Draggable.create(proxy, { trigger: canvas, type: 'x,y', dragResistance: .02, allowContextMenu: false,
        onPress: function() { if (pinching) return; dragging = true; spinVelocityY = spinVelocityX = 0; lastDragAt = performance.now(); previous = { x: this.x, y: this.y }; },
        onDrag: function() {
          if (!previous || pinching) return;
          const dx = this.x - previous.x, dy = this.y - previous.y;
          applySpinDrag(dx, dy);
          previous = { x: this.x, y: this.y }; draw();
        },
        onRelease: function() { dragging = false; previous = null; }
      });
    } else {
      canvas.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary || pinching) return;
        dragging = true; spinVelocityY = spinVelocityX = 0; lastDragAt = performance.now(); previous = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
      });
      canvas.addEventListener('pointermove', event => {
        if (!dragging || !previous) return;
        const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
        applySpinDrag(dx, dy);
        previous = { x: event.clientX, y: event.clientY }; draw();
      });
      canvas.addEventListener('pointerup', () => { dragging = false; previous = null; });
      canvas.addEventListener('pointercancel', () => { dragging = false; previous = null; });
    }
    const touchGap = touches => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    canvas.addEventListener('touchstart', event => {
      if (!isCake || event.touches.length !== 2) return;
      pinching = true; dragging = false; previous = null; pressedPoint = null; spinVelocityY = spinVelocityX = 0;
      pinchStartDist = Math.max(1, touchGap(event.touches)); pinchStartZoom = zoom;
    }, { passive: true });
    canvas.addEventListener('touchmove', event => {
      if (!pinching || event.touches.length !== 2) return;
      event.preventDefault();
      zoom = Math.max(cakeZoomMin, Math.min(maxZoom(), pinchStartZoom * touchGap(event.touches) / pinchStartDist));
      applyZoom(); draw();
    }, { passive: false });
    const releasePinch = event => {
      if (!pinching) return;
      if (event.touches && event.touches.length >= 2) { pinchStartDist = Math.max(1, touchGap(event.touches)); pinchStartZoom = zoom; return; }
      pinching = false;
    };
    canvas.addEventListener('touchend', releasePinch, { passive: true });
    canvas.addEventListener('touchcancel', releasePinch, { passive: true });
    canvas.addEventListener('gesturestart', event => { if (isCake) event.preventDefault(); });
    canvas.addEventListener('wheel', event => {
      event.preventDefault(); zoom = Math.max(cakeZoomMin, Math.min(maxZoom(), zoom * (event.deltaY > 0 ? .94 : 1.06)));
      applyZoom(); draw();
    }, { passive: false });
    canvas.addEventListener('keydown', event => {
      const step = .09;
      if (event.key === 'ArrowLeft') model.group.rotation.y -= step;
      else if (event.key === 'ArrowRight') model.group.rotation.y += step;
      else if (event.key === 'ArrowUp') model.group.rotation.x = Math.min(pitchMax, model.group.rotation.x + step);
      else if (event.key === 'ArrowDown') model.group.rotation.x = Math.max(pitchMin, model.group.rotation.x - step);
      else if (event.key === '+' || event.key === '=') zoom = Math.min(maxZoom(), zoom * 1.08);
      else if (event.key === '-') zoom = Math.max(cakeZoomMin, zoom * .94);
      else return;
      applyZoom(); event.preventDefault(); draw();
    });
    resize();
    return { renderer, scene, camera, model, cleanup: () => { pause(); resizeObserver.disconnect(); visibilityObserver.disconnect(); window.removeEventListener('birthday-stage-visibility', checkVisibility); renderer.dispose(); } };
  } catch (_) { canvas.parentElement?.classList.remove('has-3d'); return null; }
}
async function bootBirthday3D() {
  let bouquet = null, cake = null;
  try { bouquet = mountThreeStage(THREE, $('#bouquet3d'), bouquetModel(), null); } catch (_) { $('#bouquetControl').classList.remove('has-3d'); }
  try {
    const model = cakeModel();
    cake = mountThreeStage(THREE, $('#cake3d'), model, () => extinguish());
    if (cake && candleOut) model.extinguish();
    if (!cake) turntable('cakeControl', 'cakeModel', .82);
  } catch (_) { $('#cakeControl').classList.remove('has-3d'); turntable('cakeControl', 'cakeModel', .82); }
  window.birthday3D = { bouquet, cake: cake ? cake.model : null };
}
return bootBirthday3D();
}
let birthday3DInit = null;
function requestBirthday3D() {
  if (!birthday3DInit) birthday3DInit = initializeBirthday3D();
  return birthday3DInit;
}
if ('IntersectionObserver' in window) {
  const birthday3DObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    birthday3DObserver.disconnect();
    void requestBirthday3D();
  }, { rootMargin: '220px 0px' });
  [$('#bouquet3d'), $('#cake3d')].filter(Boolean).forEach(stage => birthday3DObserver.observe(stage));
} else {
  document.querySelectorAll('.next').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.next === 'flowers' || button.dataset.next === 'cake') void requestBirthday3D();
  }));
}

/* Local claw-machine chapter: drag or tap to aim, then collect a surprise. */
(() => {
  const clawWindow = $('#clawWindow'), hook = $('#clawHook'), status = $('#clawStatus');
  const grabButton = $('#clawGrab'), reward = $('#clawReward'), chute = $('.claw-chute');
  const rewardArt = $('#rewardArt'), rewardTitle = $('#clawRewardTitle'), rewardCopy = $('#clawRewardCopy');
  const closeReward = $('#closeClawReward'), prizeButtons = $$('.claw-prize'), remainingCount = $('#clawRemainingCount');
  const clawChoices = $('#clawChoices');
  const secretPhotoCarousel = $('#secretPhotoCarousel'), secretPhotoViewport = $('#secretPhotoViewport'), secretPhotoTrack = $('#secretPhotoTrack'), secretReaction = $('#secretReaction');
  const flowerSurprise = $('#flowerSurprise'), flowerCanvas = $('#flowerParticleCanvas'), closeFlowerSurprise = $('#closeFlowerSurprise');
  const crosswordSurprise = $('#crosswordSurprise'), crosswordBoard = $('#crosswordBoard');
  const closeCrosswordSurprise = $('#closeCrosswordSurprise'), crosswordStatus = $('#crosswordStatus');
  const crosswordVictory = $('#crosswordVictory'), crosswordConfetti = $('#crosswordConfetti'), replayCrossword = $('#replayCrossword');
  const crosswordSticker = $('#crosswordSticker'), crosswordStickerImage = $('#crosswordStickerImage'), crosswordStickerCaption = $('#crosswordStickerCaption');
  const crosswordWinBurst = $('#crosswordWinBurst'), crosswordFirstO = $('#crosswordFirstO');
  const xoSurprise = $('#xoSurprise'), xoBoard = $('#xoBoard'), xoStatus = $('#xoStatus');
  const closeXoSurprise = $('#closeXoSurprise'), xoWinLine = $('#xoWinLine'), xoWinPath = $('#xoWinPath');
  const xoWinHearts = $('#xoWinHearts'), xoConfetti = $('#xoConfetti');
  const xoVictory = $('#xoVictory'), xoWinTitle = $('#xoWinTitle'), xoWinSubtitle = $('#xoWinSubtitle'), resetXoButton = $('#resetXoGame');
  const xoHeartScore = $('#xoHeartScore');
  const secretSlides = [
    { src: 'assets/secret-gift/01-secret-gift.jpg', alt: 'I have a secret gift for you' },
    { src: 'assets/secret-gift/02-reveal-line.jpg', alt: 'خط مرسوم يكمل المفاجأة' },
    { src: 'assets/secret-gift/03-its-me.jpg', alt: "It's me" }
  ];
  let secretSlideIndex = 0, secretSwipeStart = null, secretReactionTimer = 0;
  let flowerReturnDock = 'claw', flowerOpener = null;
  let crosswordInputs = [];
  let crosswordStickerCount = 0, crosswordStickerHideTimer = 0;
  const xoLines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  let xoCells = Array(9).fill(null), xoButtons = [], xoSymbols = [], xoHeartMoves = [];
  let xoBusy = false, xoWon = false, xoTurn = 'x', xoTurnTimer = 0, xoHeartWins = 0, xoHeartFlowFrame = 0;
  const joystick = $('#clawJoystick'), joystickStick = $('#clawJoystickStick');
  const controllerHint = $('#clawControllerHint');
  const part1 = $('#clawPart1'), part2 = $('#clawPart2'), part3 = $('#clawPart3'), clawWire = $('#clawWire');
  const tremorBox = $('#clawTremorBox'), arcadeButton = $('#miniArcadeBtn'), joystickRod = $('#miniJoyRod');
  const joystickConsole = $('.mini-joystick');
  const bulbRow = $('#clawBulbs');
  if (!clawWindow || !hook || !grabButton || !prizeButtons.length) return;

  const prizes = [
    { title: '', copy: 'جايزتك الذهبية… عشان إنتِ دايمًا في المركز الأول.', art: '<img width="480" height="720" decoding="async" src="assets/ballon-dor-preview.webp" alt="الكرة الذهبية">', gallery: 'galaxy-heart' },
    { title: '', copy: 'بصي بقى المرادي مفاجأة اوي بس هتعرفيها بعد ما تخمني', art: '<img width="480" height="720" decoding="async" src="assets/ballon-dor-preview.webp" alt="الكرة الذهبية">', secretGift: true },
    { title: '', copy: '', art: '<img width="480" height="720" decoding="async" src="assets/ballon-dor-preview.webp" alt="الكرة الذهبية">', crossword: true },
    { title: '', copy: 'وريني هتكسبي ازاي في اللي جاي ده', art: '<img width="480" height="720" decoding="async" src="assets/ballon-dor-preview.webp" alt="الكرة الذهبية">', ticTacToe: true }
  ];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const timing = { align: 650, descend: 1200, pause: 260, close: 340, tremor: 260, lift: 1750, carry: 1200, chutePause: 300, fall: 480, bounce: 380 };
  const collected = new Set();
  let hookPercent = 50, selected = null, busy = false, pointerId = null, moveDirection = 0, movementFrame = 0, lastMovementTime = 0;
  let lastHookX = null, dragBox = null, joystickBox = null, lastJoystickX = null;

  // Cached claw geometry. Reading clientWidth / getBoundingClientRect on every
  // animation frame caused a layout flush per frame while dragging the claw.
  const clawMetrics = { width: 0, hookWidth: 64, borderLeft: 0, left: 0, prizeCenters: [] };
  function refreshClawLayout() {
    const width = clawWindow.clientWidth;
    if (!width) return false;
    const rect = clawWindow.getBoundingClientRect();
    const borderLeft = parseFloat(getComputedStyle(clawWindow).borderLeftWidth) || 0;
    clawMetrics.width = width;
    clawMetrics.hookWidth = hook.offsetWidth || 64;
    clawMetrics.borderLeft = borderLeft;
    clawMetrics.left = rect.left + borderLeft;
    const leftEdge = clawMetrics.left;
    clawMetrics.prizeCenters = prizeButtons.map(item => {
      const box = item.getBoundingClientRect();
      return width ? ((box.left + box.width / 2 - leftEdge) / width) * 100 : 50;
    });
    return true;
  }
  // Keep pointer, joystick, and movement coordinates in the same inner-glass space.
  const windowMetrics = () => ({
    left: dragBox ? dragBox.left : clawMetrics.left,
    width: dragBox ? dragBox.width : (clawMetrics.width || clawWindow.clientWidth)
  });
  const clamp = value => {
    const width = clawMetrics.width;
    if (!width) return value;
    const inset = Math.min(width / 2, clawMetrics.hookWidth / 2 + 3);
    const center = Math.max(inset, Math.min(width - inset, width * value / 100));
    return center / width * 100;
  };
  const pointToPercent = clientX => {
    const box = windowMetrics();
    return box.width ? ((clientX - box.left) / box.width) * 100 : hookPercent;
  };
  const arabicNumber = value => new Intl.NumberFormat('ar-EG').format(value);
  function updateRemaining() {
    if (remainingCount) remainingCount.textContent = '4';
  }
  function renderBulbs() {
    if (!bulbRow) return;
    const positions = [7,14,24,36,50,64,76,86,93];
    bulbRow.replaceChildren(...positions.map((x, i) => {
      const bulb = document.createElement('i'); bulb.className = 'bulb';
      bulb.style.left = `calc(${x}% - 4.5px)`;
      bulb.style.setProperty('--led-delay', `${i * 145}ms`);
      return bulb;
    }));
  }
  function movementTick(now) {
    if (!moveDirection || busy) { movementFrame = 0; lastMovementTime = 0; return; }
    if (!lastMovementTime) lastMovementTime = now;
    const dt = Math.min(40, now - lastMovementTime); lastMovementTime = now;
    const width = clawMetrics.width;
    if (width) setHook(hookPercent + moveDirection * (175 * dt / width / 10), true, true);
    movementFrame = requestAnimationFrame(movementTick);
  }
  function startHorizontalMove(direction) {
    if (busy) return;
    setJoystickVisual(direction, 0);
    setHorizontalInput(direction);
  }
  function stopHorizontalMove() {
    setHorizontalInput(0);
    setJoystickVisual(0, 0);
  }
  function setHorizontalInput(direction) {
    const wasMoving = moveDirection !== 0;
    moveDirection = Math.max(-1, Math.min(1, Math.abs(direction) < .1 ? 0 : direction));
    if (moveDirection) hook.style.transition = 'none';
    else if (wasMoving) hook.style.removeProperty('transition');
    if (moveDirection && !movementFrame) movementFrame = requestAnimationFrame(movementTick);
    if (!moveDirection && movementFrame) {
      cancelAnimationFrame(movementFrame);
      movementFrame = 0;
      lastMovementTime = 0;
    }
  }
  function setJoystickVisual(x, y) {
    const nx = Math.max(-1, Math.min(1, x));
    if (joystickStick && nx !== lastJoystickX) {
      lastJoystickX = nx;
      joystickStick.style.transform = `rotate(${nx * 58}deg)`;
    }
    if (joystick) joystick.setAttribute('aria-valuenow', String(Math.round(nx * 100)));
    if (joystickRod) joystickRod.style.transform = `rotate(${nx * 18}deg)`;
  }
  function centerX(element) {
    const index = prizeButtons.indexOf(element);
    if (clawMetrics.width && index >= 0 && clawMetrics.prizeCenters[index] !== undefined) {
      return clawMetrics.prizeCenters[index];
    }
    const box = windowMetrics(), item = element.getBoundingClientRect();
    return box.width ? ((item.left + item.width / 2 - box.left) / box.width) * 100 : hookPercent;
  }
  function selectNearestPrize() {
    let best = null, bestDist = Infinity;
    for (let i = 0; i < prizeButtons.length; i += 1) {
      const item = prizeButtons[i];
      if (collected.has(item)) continue;
      const center = clawMetrics.prizeCenters[i];
      const distance = Math.abs((center === undefined ? 50 : center) - hookPercent);
      if (distance < bestDist) { bestDist = distance; best = item; }
    }
    if (best === selected) return;
    selected = best;
    prizeButtons.forEach(item => item.classList.toggle('is-selected', item === selected));
  }
  function setHook(value, selectNearest = true, immediate = false) {
    if (!clawMetrics.width && !refreshClawLayout()) return;
    hookPercent = clamp(value);
    const width = clawMetrics.width;
    if (!width) return;
    if (!hook.dataset.anchored) { hook.style.left = '0px'; hook.dataset.anchored = '1'; }
    if (immediate && hook.style.transition !== 'none') hook.style.transition = 'none';
    const x = width * hookPercent / 100 - clawMetrics.hookWidth / 2;
    if (x !== lastHookX) {
      lastHookX = x;
      hook.style.transform = `translate3d(${x}px,0,0)`;
    }
    if (selectNearest) selectNearestPrize();
  }
  if ('ResizeObserver' in window) {
    const clawResizeObserver = new ResizeObserver(([entry]) => {
      // During a pickup, prize transforms and responsive layout updates must
      // never retarget the carriage away from its captured destination.
      if (!entry.contentRect.width || busy) return;
      refreshClawLayout();
      setHook(selected ? centerX(selected) : hookPercent, false);
    });
    clawResizeObserver.observe(clawWindow);
  }
  const clawOpenObserver = new MutationObserver(() => {
    if (!clawScreen?.classList.contains('is-active')) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!refreshClawLayout()) return;
      // Every time the game opens, start with a visible claw at the center.
      // Clear the old target first so ResizeObserver cannot snap back to a prize.
      hookPercent = 50;
      selected = null;
      prizeButtons.forEach(item => item.classList.remove('is-selected'));
      setHook(50, false, true);
    }));
  });
  if (clawScreen) clawOpenObserver.observe(clawScreen, { attributes: true, attributeFilter: ['class'] });
  function aimAt(item) {
    if (!item || collected.has(item) || busy) return;
    selected = item;
    setHook(centerX(item), false);
    prizeButtons.forEach(prize => prize.classList.toggle('is-selected', prize === item));
    status.textContent = '';
  }
  function toggleControls(disabled) {
    busy = disabled;
    if (disabled) stopHorizontalMove();
    grabButton.disabled = disabled;
    if (controllerHint) controllerHint.textContent = disabled ? '' : 'حرّكي العصا واختاري الكرة';
    $$('.claw-move', $('#clawScreen')).forEach(button => { button.disabled = disabled; });
    joystick?.classList.toggle('is-disabled', disabled);
    prizeButtons.forEach(button => { button.disabled = disabled || collected.has(button); });
  }
  function motionDuration(ms) { return reducedMotion.matches ? Math.max(180, Math.round(ms * 0.55)) : ms; }
  function wait(ms) { return new Promise(resolve => setTimeout(resolve, motionDuration(ms))); }
  function waitForTransformEnd(element, duration) {
    return new Promise(resolve => {
      let finished = false;
      const finish = event => {
        if (event && (event.target !== element || event.propertyName !== 'transform')) return;
        if (finished) return;
        finished = true;
        clearTimeout(fallback);
        element.removeEventListener('transitionend', finish);
        resolve();
      };
      const fallback = setTimeout(() => finish(), motionDuration(duration) + 100);
      element.addEventListener('transitionend', finish);
    });
  }
  function resetMachine() {
    resetSecretSequence();
    setChoiceLabels(false);
    $('#clawMachine')?.classList.remove('is-grabbing');
    prizeButtons.forEach(item => {
      item.getAnimations?.().forEach(animation => animation.cancel());
      item.classList.remove('is-collected', 'is-selected', 'is-shining', 'is-lifting', 'is-bouncing'); item.disabled = false;
      item.style.transition = 'none'; item.style.transform = 'translate3d(0,0,0)'; item.style.opacity = ''; item.style.zIndex = '';
      item.style.removeProperty('--drop-x'); item.style.removeProperty('--drop-y');
      item.querySelector('.claw-prize-shadow')?.classList.remove('is-faded');
    });
    collected.clear(); selected = null;
    resetXoGame();
    stopHorizontalMove();
    [hook, part1, part2, part3].forEach(el => { if (!el) return; el.style.transition = 'none'; el.style.transform = 'translate3d(0,0,0)'; });
    if (clawWire) { clawWire.style.transition = 'none'; clawWire.style.height = '22px'; }
    hook.classList.remove('is-closed', 'is-shaking');
    lastHookX = null;
    refreshClawLayout();
    hookPercent = 50; setHook(50, false);
    updateRemaining();
    if (arcadeButton) arcadeButton.classList.remove('is-pressed');
    grabButton.textContent = 'اضغطي'; status.textContent = '';
    if (clawChoices) clawChoices.hidden = true;
    reward?.removeAttribute('data-reward-stage');
    closeReward.textContent = 'حلوة المفاجأة ✨';
    if (rewardArt) rewardArt.hidden = false;
  }
  function setChoiceLabels(secretGift){
    const flowersChoice=clawChoices?.querySelector('[data-choice="flowers"]'),boxChoice=clawChoices?.querySelector('[data-choice="box"]');
    const flowerLabel=flowersChoice?.querySelector('span'),flowerNote=flowersChoice?.querySelector('small'),boxLabel=boxChoice?.querySelector('span');
    if(flowerLabel)flowerLabel.textContent='الورد';
    if(flowerNote)flowerNote.hidden=true;
    if(boxLabel)boxLabel.textContent='كلمات متقاطعة';
  }
  function resetSecretSequence(){
    window.clearTimeout(secretReactionTimer);secretSlideIndex=0;secretSwipeStart=null;
    if(secretPhotoTrack)secretPhotoTrack.style.transform='translate3d(0,0,0)';
    if(secretPhotoCarousel){secretPhotoCarousel.hidden=true;secretPhotoCarousel.setAttribute('aria-hidden','true');}
    if(secretReaction)secretReaction.hidden=true;
  }
  async function collectPrize() {
    if (busy) return;
    if (collected.size === prizeButtons.length) { resetMachine(); return; }
    if (!selected || collected.has(selected)) setHook(hookPercent, true);
    const target = selected;
    if (!target) return;
    $('#clawMachine')?.classList.add('is-grabbing');
    toggleControls(true);
    status.textContent = '';
    const targetX = centerX(target);
    hook.style.transition = `transform ${motionDuration(900)}ms cubic-bezier(.22,.72,.25,1)`;
    setHook(targetX, false);
    await wait(900);
    hook.style.removeProperty('transition');
    const windowRect = clawWindow.getBoundingClientRect(), targetBeforeDrop = target.getBoundingClientRect();
    const prongRect = part3.getBoundingClientRect();
    const targetGripY = targetBeforeDrop.top - windowRect.top + targetBeforeDrop.height * .62;
    const prongTipY = prongRect.bottom - windowRect.top;
    const dropDistance = Math.max(44, Math.round(targetGripY - prongTipY));
    const liftDistance = Math.max(40, dropDistance - 8);
    const shadow = target.querySelector('.claw-prize-shadow');
    if (arcadeButton) arcadeButton.classList.add('is-pressed');
    // Keep the carriage in place and extend its wire; moving sibling pieces
    // separately made the claw look detached and snap toward the prize.
    clawWire.style.transition = `height ${motionDuration(timing.descend)}ms cubic-bezier(.2,.85,.32,1)`;
    clawWire.style.height = `${22 + dropDistance}px`;
    await wait(timing.descend);
    await wait(timing.pause);
    hook.classList.add('is-closed');
    await wait(timing.close);
    hook.classList.add('is-shaking');
    tremorBox?.classList.remove('is-vibrating');
    void tremorBox?.offsetWidth;
    tremorBox?.classList.add('is-vibrating');
    target.classList.add('is-shining');
    await wait(timing.tremor);

    const liftY = -liftDistance;
    if (shadow) shadow.classList.add('is-faded');
    target.classList.add('is-lifting'); target.style.zIndex = '7';
    const motionMs = motionDuration(timing.lift);
    clawWire.style.transition = `height ${motionMs}ms cubic-bezier(.34,.72,.24,1)`;
    target.style.transition = `transform ${motionMs}ms cubic-bezier(.34,.72,.24,1)`;
    clawWire.style.height = `${22 + Math.max(0, dropDistance - liftDistance)}px`;
    target.style.transform = `translate3d(0,${liftY}px,0) scale(1.04)`;
    await wait(timing.lift);
    target.classList.remove('is-shining');
    void target.offsetWidth;
    target.classList.add('is-shining');
    const chuteNow = chute.getBoundingClientRect();
    // Glide left with the carriage, still holding the prize at lift height so it never slips off the claw.
    const windowWidth = clawWindow.clientWidth;
    const carryDx = windowWidth * (clamp((hook.offsetWidth / 2 + 3) / windowRect.width * 100) - hookPercent) / 100;
    const carryMs = motionDuration(timing.carry);
    hook.style.transition = `transform ${carryMs}ms cubic-bezier(.45,.05,.25,1)`;
    target.style.transition = `transform ${carryMs}ms cubic-bezier(.45,.05,.25,1)`;
    // The receiver is aligned beneath the carriage's left travel stop.
    setHook(clamp((hook.offsetWidth / 2 + 3) / windowRect.width * 100), false);
    target.style.transform = `translate3d(${carryDx}px,${liftY}px,0) scale(1.04)`;
    await Promise.all([
      waitForTransformEnd(hook, timing.carry),
      waitForTransformEnd(target, timing.carry)
    ]);
    await wait(timing.chutePause);
    // Settled over the well: only now the claw opens and the prize drops straight down.
    hook.classList.remove('is-closed');
    clawWire.style.transition = `height ${motionDuration(360)}ms ease-out`;
    clawWire.style.height = '22px';
    chute.classList.add('is-open', 'is-receiving');
    if (arcadeButton) arcadeButton.classList.remove('is-pressed');
    const dropX = chuteNow.left + chuteNow.width / 2 - (targetBeforeDrop.left + targetBeforeDrop.width / 2);
    const finalY = Math.max(liftY + 24, chuteNow.bottom - chuteNow.height * 0.38 - targetBeforeDrop.top);
    target.style.setProperty('--drop-x', `${dropX}px`);
    target.style.setProperty('--drop-y', `${finalY}px`);
    target.style.transition = `transform ${motionDuration(timing.fall)}ms cubic-bezier(.68,.04,.88,.36), opacity ${motionDuration(150)}ms ease ${motionDuration(Math.max(0, timing.fall - 150))}ms`;
    target.style.transform = `translate3d(${dropX}px,${finalY}px,0) scale(.2)`;
    target.style.opacity = '0';
    await wait(timing.fall);
    target.style.transition = 'none';
    target.style.transition = 'none'; target.style.transform = 'translate3d(0,0,0)'; target.style.opacity = '0'; target.style.zIndex = '';
    target.classList.remove('is-selected', 'is-shining', 'is-lifting', 'is-bouncing'); target.classList.add('is-collected');
    collected.add(target); chute.classList.add('is-open');
    updateRemaining();
    await wait(timing.bounce); chute.classList.remove('is-open', 'is-receiving');
    hook.classList.remove('is-lowering', 'is-lifting', 'is-closed', 'is-shaking');

    const data = prizes[Math.min(collected.size - 1, prizes.length - 1)] || prizes[0];
    const repeatPrize = collected.size > prizes.length;
    rewardArt.innerHTML = data.art;
    rewardTitle.textContent = repeatPrize ? 'مفاجأة كمان' : data.title;
    rewardCopy.textContent = repeatPrize ? '' : data.copy;
    rewardCopy.hidden = Boolean((data.crossword || data.ticTacToe) && !data.copy);
    const firstPrizeReveal = collected.size === 1 && data.gallery === 'galaxy-heart';
    const secondPrizeReveal = collected.size === 2 && data.secretGift;
    const fourthPrizeReveal = collected.size === 4 && data.ticTacToe;
    resetSecretSequence();
    setChoiceLabels(secondPrizeReveal);
    if (secretPhotoCarousel) {
      secretPhotoCarousel.hidden = !secondPrizeReveal;
      secretPhotoCarousel.setAttribute('aria-hidden', String(!secondPrizeReveal));
      if (secondPrizeReveal) loadDeferredImages(secretPhotoCarousel);
    }
    reward.dataset.gallery = firstPrizeReveal ? data.gallery : '';
    reward.dataset.rewardStage = firstPrizeReveal ? 'guess' : secondPrizeReveal ? 'secret-intro' : data.crossword ? 'crossword-intro' : fourthPrizeReveal ? 'xo-intro' : '';
    if (clawChoices) clawChoices.hidden = true;
    rewardArt.hidden = false;
    closeReward.textContent = firstPrizeReveal ? 'جيس دي ايه؟' : secondPrizeReveal ? 'يا ترى ايه السيكريت جيفت 🤔' : data.crossword ? 'وقت التفكير' : fourthPrizeReveal ? 'يلا' : 'حلوة المفاجأة ✨';
    reward.hidden = false;
    closeReward.focus({ preventScroll: true });
    status.textContent = '';
    if (collected.size === prizeButtons.length) grabButton.textContent = 'العبي من جديد';
    toggleControls(false);
    $('#clawMachine')?.classList.remove('is-grabbing');
    // Keep collected prizes disabled after controls are released.
    prizeButtons.forEach(item => { if (collected.has(item)) item.disabled = true; });
  }

  prizeButtons.forEach(item => {
    item.addEventListener('click', () => aimAt(item));
  });
  $$('.claw-move', $('#clawScreen')).forEach(button => {
    const direction = Number(button.dataset.move);
    button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); startHorizontalMove(direction); });
    button.addEventListener('click', event => { if(event.detail===0){startHorizontalMove(direction);setTimeout(stopHorizontalMove,150);} });
    button.addEventListener('contextmenu', event=>event.preventDefault());
    button.addEventListener('pointerup', stopHorizontalMove);
    button.addEventListener('pointercancel', stopHorizontalMove);
    button.addEventListener('lostpointercapture', stopHorizontalMove);
  });
  document.addEventListener('keydown', event => {
    if (!$('#clawScreen')?.classList.contains('is-active') || !reward.hidden) return;
    if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') startHorizontalMove(-1);
    if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') startHorizontalMove(1);
    if (['ArrowLeft','ArrowRight',' '].includes(event.key)) event.preventDefault();
  });
  document.addEventListener('keyup', event => {
    if (['ArrowLeft','ArrowRight','a','A','d','D'].includes(event.key)) stopHorizontalMove();
  });
  window.addEventListener('pointerup', stopHorizontalMove, { passive: true });
  window.addEventListener('blur', stopHorizontalMove);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopHorizontalMove();
      pointerId = null;
      dragBox = null;
      joystickPointer = null;
      joystickBox = null;
      joystick?.classList.remove('is-moving');
      lastJoystickX = null;
      if (joystickStick) joystickStick.style.transform = 'rotate(0deg)';
      joystick?.setAttribute('aria-valuenow', '0');
    }
  });
  let joystickPointer = null;
  function moveJoystick(event) {
    if (joystickPointer !== event.pointerId || busy || !joystickBox) return;
    const dx = Math.max(-joystickBox.maxX, Math.min(joystickBox.maxX, event.clientX - joystickBox.cx));
    const dy = Math.max(-joystickBox.maxY, Math.min(joystickBox.maxY, event.clientY - joystickBox.cy));
    const normalizedX = dx / joystickBox.maxX, normalizedY = dy / joystickBox.maxY;
    setJoystickVisual(normalizedX, normalizedY);
    setHorizontalInput(normalizedX);
  }
  joystick?.addEventListener('pointerdown', event => {
    if (busy || event.button > 0) return;
    event.preventDefault();
    const rect = joystick.getBoundingClientRect();
    joystickBox = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      maxX: rect.width * .2,
      maxY: rect.height * .15
    };
    joystickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    joystick.classList.add('is-moving');
    moveJoystick(event);
  });
  joystick?.addEventListener('pointermove', moveJoystick);
  const releaseJoystick = event => {
    if (joystickPointer !== event.pointerId) return;
    joystickPointer = null;
    joystickBox = null;
    joystick.classList.remove('is-moving');
    stopHorizontalMove();
  };
  joystick?.addEventListener('pointerup', releaseJoystick);
  joystick?.addEventListener('pointercancel', releaseJoystick);
  clawWindow.addEventListener('pointerdown', event => {
    if (busy || event.target.closest('.claw-prize, .claw-chute')) return;
    if (!refreshClawLayout()) return;
    const rect = clawWindow.getBoundingClientRect();
    dragBox = { left: rect.left + clawMetrics.borderLeft, width: clawMetrics.width };
    pointerId = event.pointerId;
    clawWindow.setPointerCapture(pointerId);
    setHook(pointToPercent(event.clientX), true, true);
  });
  clawWindow.addEventListener('pointermove', event => {
    if (pointerId !== event.pointerId || busy) return;
    setHook(pointToPercent(event.clientX), true, true);
  });
  const endAim = event => { if (pointerId === event.pointerId) { pointerId = null; dragBox = null; hook.style.removeProperty('transition'); } };
  clawWindow.addEventListener('pointerup', endAim);
  clawWindow.addEventListener('pointercancel', endAim);
  grabButton.addEventListener('click', collectPrize);
  reward.addEventListener('pointerdown', event => {
    if (!['secret-swiping','secret-finish'].includes(reward.dataset.rewardStage) || !event.isPrimary) return;
    const viewport = event.target.closest('#secretPhotoViewport');
    if (!viewport || event.button > 0) return;
    secretSwipeStart = { id: event.pointerId, x: event.clientX };
    viewport.setPointerCapture(event.pointerId);
  });
  reward.addEventListener('pointerup', event => {
    if (!secretSwipeStart || secretSwipeStart.id !== event.pointerId) return;
    const distance = event.clientX - secretSwipeStart.x;
    secretSwipeStart = null;
    if (distance < -55) revealNextSecretSlide();
    else if (distance > 55) revealPreviousSecretSlide();
  });
  reward.addEventListener('pointercancel', () => { secretSwipeStart = null; });
  reward.addEventListener('keydown', event => {
    if (!['secret-swiping','secret-finish'].includes(reward.dataset.rewardStage) || !event.target.closest('#secretPhotoViewport')) return;
    if (event.key === 'ArrowLeft' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      revealNextSecretSlide();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      revealPreviousSecretSlide();
    }
  });
  function revealNextSecretSlide() {
    if (secretSlideIndex >= secretSlides.length - 1 || reward.dataset.rewardStage !== 'secret-swiping') return;
    secretSlideIndex += 1;
    if (!secretPhotoTrack) return;
    secretPhotoTrack.style.transform = `translate3d(-${secretSlideIndex * 100}%,0,0)`;
    if (secretSlideIndex === secretSlides.length - 1) {
      finishSecretSlidesAfterPause();
    }
  }
  function revealPreviousSecretSlide() {
    if (secretSlideIndex <= 0 || !['secret-swiping','secret-finish'].includes(reward.dataset.rewardStage)) return;
    window.clearTimeout(secretReactionTimer);secretReactionTimer=0;
    secretSlideIndex -= 1;
    if (secretPhotoTrack) secretPhotoTrack.style.transform = `translate3d(-${secretSlideIndex * 100}%,0,0)`;
    reward.dataset.rewardStage = 'secret-swiping';
    rewardCopy.textContent = 'شوفي شوفي';
    if (secretReaction) secretReaction.hidden = true;
    closeReward.hidden = true;
  }
  function finishSecretSlidesAfterPause() {
    rewardCopy.textContent = '';
    window.clearTimeout(secretReactionTimer);
    secretReactionTimer = window.setTimeout(() => {
      if (reward.dataset.rewardStage !== 'secret-swiping' || secretSlideIndex !== secretSlides.length - 1) return;
      if (secretReaction) secretReaction.hidden = false;
      reward.dataset.rewardStage = 'secret-finish';
      closeReward.textContent = 'لا لا مزعلتش 👍🏼';
      closeReward.hidden = false;
      closeReward.focus({ preventScroll: true });
    }, (reducedMotion.matches ? 0 : 460) + 1000);
  }
  function openFlowerSurprise() {
    if (!flowerSurprise || !flowerCanvas) return;
    flowerOpener = document.activeElement;
    flowerReturnDock = journeyDockItems.find(item => item.classList.contains('is-active'))?.dataset.dock || 'claw';
    setJourneyDockActive('flower-surprise');
    flowerSurprise.hidden = false;
    flowerSurprise.setAttribute('aria-hidden', 'false');
    loadLilyBouquet().then(bouquet => bouquet?.start());
    closeFlowerSurprise?.focus({ preventScroll: true });
  }
  closeFlowerSurprise?.addEventListener('click', () => {
    window.lilyBouquet?.stop();
    flowerSurprise.hidden = true;
    flowerSurprise.setAttribute('aria-hidden', 'true');
    setJourneyDockActive(flowerReturnDock);
    if (flowerOpener?.isConnected && !flowerOpener.closest('[hidden]')) flowerOpener.focus({ preventScroll: true });
    else grabButton.focus({ preventScroll: true });
  });
  const crosswordFixed = [
    { row: 0, col: 2, letter: 'A' }, { row: 0, col: 4, letter: 'W' }, { row: 0, col: 5, letter: 'A' },
    { row: 0, col: 6, letter: 'Y' }, { row: 0, col: 7, letter: 'S' },
    { row: 3, col: 0, letter: 'F' }, { row: 3, col: 2, letter: 'R' }, { row: 3, col: 4, letter: 'V' },
    { row: 3, col: 5, letter: 'E' }, { row: 3, col: 6, letter: 'R' }
  ];
  const crosswordAnswers = [
    { row: 0, col: 3, answer: 'L' }, { row: 1, col: 3, answer: 'HEART' }, { row: 2, col: 1, answer: 'Y' }, { row: 2, col: 3, answer: 'V' },
    { row: 3, col: 1, answer: 'O' }, { row: 3, col: 3, answer: 'E' }, { row: 4, col: 1, answer: 'U' }
  ];
  const acceptedHearts = new Set(['❤', '♥', '💗', '💖', '💕', '💘', '💝', '💓', '💞', '🩷']);
  const crosswordOReactions = [
    { src: 'assets/crossword/reactions/01-o-reaction.jpg', caption: '' },
    { src: 'assets/crossword/reactions/02-o-reaction.jpg', caption: '' },
    { src: 'assets/crossword/reactions/03-o-reaction.jpg', caption: '' }
  ];
  crosswordOReactions.forEach(reaction => { const preload = new Image(); preload.decoding = 'async'; preload.src = reaction.src; preload.decode?.().catch(() => {}); });
  function hideCrosswordFirstO() {
    if (!crosswordFirstO) return;
    crosswordFirstO.classList.remove('is-visible');
    crosswordFirstO.hidden = true;
    crosswordFirstO.setAttribute('aria-hidden', 'true');
  }
  function showCrosswordOReaction() {
    if (!crosswordSticker || !crosswordStickerImage) return;
    window.clearTimeout(crosswordStickerHideTimer);
    const reaction = crosswordOReactions[Math.min(crosswordStickerCount, crosswordOReactions.length - 1)];
    if (crosswordStickerCount === 0 && crosswordFirstO) {
      loadDeferredImages(crosswordFirstO);
      crosswordFirstO.hidden = false;
      crosswordFirstO.setAttribute('aria-hidden', 'false');
      crosswordFirstO.classList.remove('is-visible');
      void crosswordFirstO.offsetWidth;
      crosswordFirstO.classList.add('is-visible');
    }
    crosswordStickerCount = Math.min(crosswordStickerCount + 1, crosswordOReactions.length);
    const token = String(crosswordStickerCount) + ':' + reaction.src;
    crosswordSticker.dataset.reaction = token;
    crosswordSticker.classList.remove('is-visible');
    crosswordSticker.hidden = true;
    crosswordSticker.setAttribute('aria-hidden', 'true');
    crosswordStickerCaption.textContent = reaction.caption;
    const reveal = () => {
      if (crosswordSticker.dataset.reaction !== token) return;
      crosswordSticker.parentElement?.classList.add('has-sticker');
      crosswordSticker.hidden = false;
      crosswordSticker.setAttribute('aria-hidden', 'false');
      void crosswordSticker.offsetWidth;
      crosswordSticker.classList.add('is-visible');
    };
    if (crosswordStickerImage.getAttribute('src') === reaction.src && crosswordStickerImage.complete && crosswordStickerImage.naturalWidth) { reveal(); return; }
    crosswordStickerImage.src = reaction.src;
    const preload = new Image();
    preload.src = reaction.src;
    const ready = preload.decode ? preload.decode() : Promise.resolve();
    ready.catch(() => {}).then(() => {
      if (crosswordStickerImage.decode) crosswordStickerImage.decode().catch(() => {}).then(reveal);
      else reveal();
    });
  }
  function hideCrosswordOReaction() {
    if (!crosswordSticker) return;
    window.clearTimeout(crosswordStickerHideTimer);
    delete crosswordSticker.dataset.reaction;
    crosswordSticker.classList.remove('is-visible');
    crosswordStickerHideTimer = window.setTimeout(() => {
      crosswordSticker.hidden = true;
      crosswordSticker.setAttribute('aria-hidden', 'true');
      crosswordSticker.parentElement?.classList.remove('has-sticker');
    }, 380);
  }
  function showCrosswordWinBurst() {
    if (!crosswordWinBurst) return;
    loadDeferredImages(crosswordWinBurst);
    crosswordWinBurst.hidden = false;
    crosswordWinBurst.classList.remove('is-visible');
    void crosswordWinBurst.offsetWidth;
    crosswordWinBurst.classList.add('is-visible');
  }
  function showCrosswordWin() {
    loadDeferredImages(crosswordVictory);
    window.clearTimeout(crosswordStickerHideTimer);
    if (crosswordSticker) {
      crosswordSticker.classList.remove('is-visible');
      crosswordSticker.hidden = true;
      crosswordSticker.setAttribute('aria-hidden', 'true');
      crosswordSticker.parentElement?.classList.remove('has-sticker');
    }
    crosswordSurprise?.classList.add('is-won');
    hideCrosswordFirstO();
    crosswordVictory.hidden = false;
    crosswordStatus.textContent = '';
    crosswordInputs.forEach(input => { input.disabled = true; });
    showCrosswordWinBurst();
    const colors = ['#f76b92', '#f3cb6c', '#ac8cff', '#71d9d2', '#fff0d9'];
    const pieceCount = matchMedia('(pointer:coarse)').matches ? 22 : 34;
    crosswordConfetti.replaceChildren(...Array.from({ length: pieceCount }, (_, index) => {
      const piece = document.createElement('i');
      const duration = 4.8 + Math.random() * 3.6;
      piece.style.setProperty('--confetti-x', `${Math.random() * 100}%`);
      piece.style.setProperty('--confetti-delay', `${-(Math.random() * duration)}s`);
      piece.style.setProperty('--confetti-duration', `${duration}s`);
      piece.style.setProperty('--confetti-color', colors[index % colors.length]);
      return piece;
    }));
    replayCrossword.focus({ preventScroll: true });
  }
  function updateCrossword(input) {
    const isHeartInput = input.dataset.answer === 'HEART';
    const value = isHeartInput ? input.value.trim() : input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1);
    input.value = value;
    const isHeartO = isHeartInput && value.toUpperCase() === 'O';
    const wasHeartO = input.dataset.wasHeartO === 'true';
    if (isHeartO && !wasHeartO) showCrosswordOReaction();
    else if (!isHeartO && wasHeartO) hideCrosswordOReaction();
    input.dataset.wasHeartO = String(isHeartO);
    const normalizedHeart = value.replace(/[\uFE0E\uFE0F]/g, '');
    const correct = isHeartInput ? acceptedHearts.has(normalizedHeart) : value === input.dataset.answer;
    input.classList.toggle('is-correct', Boolean(value && correct));
    input.classList.toggle('is-wrong', Boolean(value && !correct));
    input.parentElement?.classList.toggle('has-correct', Boolean(value && correct));
    if (correct) {
      const next = crosswordInputs.slice(crosswordInputs.indexOf(input) + 1).find(item => !item.classList.contains('is-correct'))
        || crosswordInputs.find(item => !item.classList.contains('is-correct'));
      next?.focus({ preventScroll: true });
    }
    const solved = crosswordInputs.length > 0 && crosswordInputs.every(item => item.classList.contains('is-correct'));
    if (solved && !crosswordSurprise.classList.contains('is-won')) showCrosswordWin();
    else if (value && !correct) crosswordStatus.textContent = 'الحرف ده مش راكب… جرّبي غيره';
    else crosswordStatus.textContent = '';
  }
  function resetCrossword() {
    window.clearTimeout(crosswordStickerHideTimer);
    crosswordStickerCount = 0;
    if (crosswordSticker) { delete crosswordSticker.dataset.reaction; crosswordSticker.classList.remove('is-visible'); crosswordSticker.hidden = true; crosswordSticker.setAttribute('aria-hidden', 'true'); crosswordSticker.parentElement?.classList.remove('has-sticker'); }
    if (crosswordWinBurst) { crosswordWinBurst.classList.remove('is-visible'); crosswordWinBurst.hidden = true; }
    hideCrosswordFirstO();
    crosswordSurprise?.classList.remove('is-won');
    crosswordVictory.hidden = true;
    crosswordConfetti.replaceChildren();
    crosswordInputs.forEach(input => {
      input.value = ''; input.disabled = false; input.dataset.wasHeartO = 'false'; input.classList.remove('is-correct', 'is-wrong'); input.parentElement?.classList.remove('has-correct');
    });
    crosswordStatus.textContent = '';
    crosswordInputs[0]?.focus({ preventScroll: true });
  }
  function buildCrossword() {
    if (!crosswordBoard || crosswordInputs.length) return;
    const fixed = new Map(crosswordFixed.map(cell => [`${cell.row}-${cell.col}`, cell]));
    const answers = new Map(crosswordAnswers.map(cell => [`${cell.row}-${cell.col}`, cell]));
    const cells = [];
    for (let row = 0; row < 5; row++) for (let col = 0; col < 8; col++) {
      const key = `${row}-${col}`, cell = document.createElement('div');
      cell.className = 'crossword-space';
      cell.setAttribute('aria-hidden', 'true');
      if (fixed.has(key) || answers.has(key)) {
        cell.className = 'crossword-cell';
        cell.removeAttribute('aria-hidden');
        cell.style.setProperty('--cell-order', String(row * 8 + col));
        const fixedCell = fixed.get(key), answerCell = answers.get(key);
        if (answerCell) {
          const isHeartInput = answerCell.answer === 'HEART';
          cell.classList.add(isHeartInput ? 'is-heart-input' : 'is-answer');
          const input = document.createElement('input');
          input.type = 'text'; input.maxLength = isHeartInput ? 4 : 1; input.inputMode = 'text'; input.autocomplete = 'off';
          input.autocapitalize = 'characters'; input.spellcheck = false;
          input.dataset.answer = answerCell.answer;
          input.setAttribute('aria-label', isHeartInput ? 'اكتبي إيموجي قلب في الخانة المميزة' : `الخانة الحمراء ${crosswordInputs.length + 1}`);
          input.addEventListener('input', () => updateCrossword(input));
          input.addEventListener('keydown', event => {
            const index = crosswordInputs.indexOf(input);
            if (event.key === 'Backspace' && !input.value && index > 0) {
              event.preventDefault(); crosswordInputs[index - 1].focus({ preventScroll: true });
            } else if (event.key === 'ArrowLeft' && index > 0) {
              event.preventDefault(); crosswordInputs[index - 1].focus({ preventScroll: true });
            } else if (event.key === 'ArrowRight' && index < crosswordInputs.length - 1) {
              event.preventDefault(); crosswordInputs[index + 1].focus({ preventScroll: true });
            }
          });
          crosswordInputs.push(input); cell.append(input);
        } else {
          const letter = document.createElement('span'); letter.textContent = fixedCell.letter; cell.append(letter);
        }
      }
      cells.push(cell);
    }
    crosswordBoard.replaceChildren(...cells);
  }
  function openCrosswordSurprise() {
    if (!crosswordSurprise || !crosswordBoard) return;
    buildCrossword();
    reward.hidden = true;
    document.body.classList.add('crossword-open');
    crosswordSurprise.hidden = false;
    crosswordSurprise.setAttribute('aria-hidden', 'false');
    crosswordInputs[0]?.focus({ preventScroll: true });
  }
  function closeCrosswordScene() {
    if (!crosswordSurprise) return;
    const crosswordWasWon = crosswordSurprise.classList.contains('is-won');
    crosswordSurprise.hidden = true;
    crosswordSurprise.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('crossword-open');
    if (crosswordWasWon) {
      reward.hidden = true;
      reward.removeAttribute('data-reward-stage');
      reward.dataset.gallery = '';
      rewardCopy.hidden = false;
      rewardArt.hidden = false;
      closeReward.hidden = false;
      closeReward.textContent = 'حلوة المفاجأة ✨';
      if (clawChoices) clawChoices.hidden = true;
      grabButton.focus({ preventScroll: true });
      return;
    }
    reward.hidden = false;
    reward.dataset.rewardStage = 'crossword-intro';
    closeReward.textContent = 'وقت التفكير';
    closeReward.focus({ preventScroll: true });
  }
  closeCrosswordSurprise?.addEventListener('click', closeCrosswordScene);
  crosswordSurprise?.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const focusable = [...crosswordSurprise.querySelectorAll('button:not([disabled]), input:not([disabled])')].filter(item => !item.closest('[hidden]'));
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  replayCrossword?.addEventListener('click', resetCrossword);
  function xoSvg(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }
  const xoJitter = amount => (Math.random() * 2 - 1) * amount;
  function makeXoMark(value) {
    const svg = xoSvg('svg', { viewBox: '-50 -50 100 100', class: `xo-symbol-art ${value === 'x' ? 'is-x' : 'is-heart'}`, 'aria-hidden': 'true' });
    if (value === 'x') {
      svg.append(
        xoSvg('path', { d: `M${-31 + xoJitter(1.5)} ${-30 + xoJitter(1.5)} C${-23 + xoJitter(3)} ${-38 + xoJitter(3)} ${-7 + xoJitter(4)} ${-7 + xoJitter(3)} ${30 + xoJitter(2)} ${30 + xoJitter(2)}` }),
        xoSvg('path', { d: `M${30 + xoJitter(2)} ${-30 + xoJitter(2)} C${32 + xoJitter(3)} ${-18 + xoJitter(3)} ${-7 + xoJitter(4)} ${5 + xoJitter(3)} ${-30 + xoJitter(2)} ${31 + xoJitter(2)}` })
      );
    } else {
      svg.append(xoSvg('path', {
        class: 'xo-heart-shape',
        d: 'M-1,40 C-9,33 -42,12 -46,-8 C-50,-28 -41,-43 -27,-45 C-14,-47 -5,-37 0,-22 C7,-39 20,-49 34,-43 C49,-37 50,-20 43,-5 C35,13 12,32 -1,40 Z',
        transform: `rotate(${xoJitter(4)})`
      }));
    }
    return svg;
  }
  function renderXoBoard() {
    xoButtons.forEach((button, index) => {
      const value = xoCells[index];
      const symbol = xoSymbols[index];
      const mark = value || '';
      if (symbol.dataset.mark !== mark) {
        symbol.replaceChildren();
        if (value) symbol.append(makeXoMark(value));
        symbol.dataset.mark = mark;
      }
      button.classList.toggle('is-x', value === 'x');
      button.classList.toggle('is-heart', value === 'heart');
      button.disabled = xoBusy || xoWon || Boolean(value);
      const description = value === 'x' ? 'X' : value === 'heart' ? 'heart' : 'empty square';
      button.setAttribute('aria-label', `Square ${index + 1}: ${description}`);
    });
  }
  function buildXoBoard() {
    if (!xoBoard || xoButtons.length) return;
    const gridArt = xoBoard.querySelector('.xo-grid-art');
    const buttons = [];
    for (let index = 0; index < 9; index++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'xo-cell';
      button.dataset.cell = String(index);
      const symbol = document.createElement('span');
      symbol.className = 'xo-symbol';
      button.append(symbol);
      button.addEventListener('click', () => playXoMove(index));
      xoButtons.push(button);
      xoSymbols.push(symbol);
      buttons.push(button);
    }
    xoBoard.replaceChildren(...[gridArt, ...buttons, xoWinLine].filter(Boolean));
    renderXoBoard();
  }
  function xoWinnerLine(player) {
    return xoLines.find(line => line.every(index => xoCells[index] === player)) || null;
  }
  function xoWinningCells(player) {
    const winning = [];
    for (let index = 0; index < xoCells.length; index++) {
      if (xoCells[index]) continue;
      xoCells[index] = player;
      if (xoWinnerLine(player)) winning.push(index);
      xoCells[index] = null;
    }
    return winning;
  }
  function xoEmptyCells() {
    return xoCells.flatMap((value, index) => value ? [] : [index]);
  }
  const xoPick = list => list[Math.floor(Math.random() * list.length)];
  const xoCellCenter = index => [50 + (index % 3) * 100, 50 + Math.floor(index / 3) * 100];
  function setXoWinPath(d) {
    xoWinPath?.setAttribute('d', d);
  }
  function runXoHeartFlow(length) {
    if (!xoWinPath || !xoWinHearts || !length) return;
    if (xoHeartFlowFrame) cancelAnimationFrame(xoHeartFlowFrame);
    const hearts = [...xoWinHearts.children];
    const place = (heart, distance, fadeAtEnds = false) => {
      const point = xoWinPath.getPointAtLength((distance + length) % length);
      heart.setAttribute('transform', `translate(${point.x.toFixed(2)} ${(point.y + 1.1).toFixed(2)})`);
      if (fadeAtEnds) heart.style.opacity = String(Math.max(0, Math.min(1, distance / 15, (length - distance) / 15)));
    };
    if (reducedMotion.matches) {
      hearts.forEach((heart, index) => place(heart, length * index / hearts.length));
      xoHeartFlowFrame = 0;
      return;
    }
    const startedAt = performance.now();
    const animate = now => {
      if (!xoSurprise || xoSurprise.hidden || !xoWon) { xoHeartFlowFrame = 0; return; }
      const travel = ((now - startedAt) * .052) % length;
      hearts.forEach((heart, index) => {
        const distance = (length * index / hearts.length + travel) % length;
        place(heart, distance, true);
      });
      xoHeartFlowFrame = requestAnimationFrame(animate);
    };
    xoHeartFlowFrame = requestAnimationFrame(animate);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (xoHeartFlowFrame) cancelAnimationFrame(xoHeartFlowFrame);
      xoHeartFlowFrame = 0;
    } else if (xoWon && xoSurprise && !xoSurprise.hidden && xoWinPath?.getAttribute('d')) {
      runXoHeartFlow(xoWinPath.getTotalLength());
    }
  });
  function startXoWinDraw() {
    if (!xoWinPath) return;
    const length = xoWinPath.getTotalLength();
    xoWinPath.style.strokeDasharray = String(length);
    xoWinPath.style.strokeDashoffset = String(length);
    xoWinPath.getBoundingClientRect();
    xoWinPath.style.strokeDashoffset = '0';
    if (xoWinHearts) {
      xoWinHearts.replaceChildren();
      Array.from({ length: 9 }, (_, index) => {
        const heart = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        heart.classList.add('xo-win-heart');
        heart.style.setProperty('--heart-delay', `${index * .12}s`);
        const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        shape.setAttribute('d', 'M0 3.2 C-0.6 2.6 -4.2 -0.2 -4.2 -2.6 C-4.2 -4.4 -2.8 -5.4 -1.4 -5.4 C-0.6 -5.4 -0.1 -5 0 -4.4 C0.1 -5 0.6 -5.4 1.4 -5.4 C2.8 -5.4 4.2 -4.4 4.2 -2.6 C4.2 -0.2 0.6 2.6 0 3.2 Z');
        shape.setAttribute('fill', '#edc95d');
        heart.append(shape);
        xoWinHearts.append(heart);
      });
      runXoHeartFlow(length);
    }
    xoWinLine?.classList.add('is-visible');
  }
  function drawXoStraight(line) {
    const [x1, y1] = xoCellCenter(line[0]);
    const [x2, y2] = xoCellCenter(line[2]);
    const length = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / length, uy = (y2 - y1) / length, extension = 20;
    setXoWinPath(`M${x1 - ux * extension} ${y1 - uy * extension} L${x2 + ux * extension} ${y2 + uy * extension}`);
    startXoWinDraw();
  }
  function drawXoCurve() {
    const [x1, y1] = xoCellCenter(xoHeartMoves[0]);
    const [x2, y2] = xoCellCenter(xoHeartMoves[1]);
    const [x3, y3] = xoCellCenter(xoHeartMoves[2]);
    const bendSide = Math.random() < .5 ? -1 : 1;
    const firstLength = Math.hypot(x2 - x1, y2 - y1) || 1;
    const secondLength = Math.hypot(x3 - x2, y3 - y2) || 1;
    const bendOne = 27 * bendSide, bendTwo = 21 * bendSide;
    const c1x = (x1 + x2) / 2 - ((y2 - y1) / firstLength) * bendOne;
    const c1y = (y1 + y2) / 2 + ((x2 - x1) / firstLength) * bendOne;
    const c2x = (x2 + x3) / 2 - ((y3 - y2) / secondLength) * bendTwo;
    const c2y = (y2 + y3) / 2 + ((x3 - x2) / secondLength) * bendTwo;
    setXoWinPath(`M${x1} ${y1} Q${c1x} ${c1y} ${x2} ${y2} Q${c2x} ${c2y} ${x3} ${y3}`);
    startXoWinDraw();
  }
  function showXoWin(line) {
    if (xoWon) return;
    xoWon = true;
    xoBusy = false;
    xoTurn = 'done';
    if (line) drawXoStraight(line); else drawXoCurve();
    xoBoard.classList.add('is-won');
    xoHeartWins += 1;
    if (xoHeartScore) xoHeartScore.textContent = String(xoHeartWins);
    xoStatus.textContent = 'The heart won.';
    const naturalHeartWin = Boolean(line);
    xoWinTitle.hidden = !naturalHeartWin;
    xoWinSubtitle.hidden = naturalHeartWin;
    xoWinTitle.textContent = 'YOU WON MY HEART ♥\uFE0E';
    xoVictory.hidden = false;
    loadDeferredImages(xoVictory);
    if (xoConfetti) {
      if (reducedMotion.matches) {
        xoConfetti.replaceChildren();
      } else {
        const colors = ['#edc95d', '#f6dc94', '#d5a83c', '#c2576e', '#fff1cf'];
        const pieceCount = matchMedia('(pointer:coarse)').matches ? 22 : 36;
        xoConfetti.replaceChildren(...Array.from({ length: pieceCount }, (_, index) => {
          const piece = document.createElement('i');
          const duration = 5 + Math.random() * 3.5;
          piece.style.setProperty('--confetti-x', `${Math.random() * 100}%`);
          piece.style.setProperty('--confetti-delay', `${-(Math.random() * duration)}s`);
          piece.style.setProperty('--confetti-duration', `${duration}s`);
          piece.style.setProperty('--confetti-color', colors[index % colors.length]);
          piece.style.setProperty('--confetti-drift', `${(Math.random() * 2 - 1) * 30}px`);
          return piece;
        }));
      }
    }
    renderXoBoard();
    closeXoSurprise?.focus({ preventScroll: true });
  }
  function xoCanStillWinNaturally() {
    return xoWinningCells('heart').length > 0;
  }
  function xoHeartMove() {
    const empty = xoEmptyCells();
    if (!empty.length) return undefined;
    const winning = xoWinningCells('heart');
    if (winning.length) return xoPick(winning);
    const threats = xoWinningCells('x');
    if (threats.length) return xoPick(threats);
    if (xoHeartMoves.length) {
      const setups = empty.filter(index => xoLines.some(line =>
        line.includes(index) &&
        !line.some(cell => xoCells[cell] === 'x') &&
        line.some(cell => xoCells[cell] === 'heart') &&
        line.every(cell => cell === index || xoCells[cell] === null || xoCells[cell] === 'heart')
      ));
      if (setups.length) return xoPick(setups);
    }
    return xoPick(empty);
  }
  function scheduleXoHeartTurn() {
    if (xoWon || xoTurn !== 'heart') return;
    window.clearTimeout(xoTurnTimer);
    xoBusy = true;
    xoStatus.textContent = 'The heart is thinking.';
    renderXoBoard();
    xoTurnTimer = window.setTimeout(() => {
      const index = xoHeartMove();
      if (index === undefined) { showXoWin(null); return; }
      xoCells[index] = 'heart';
      xoHeartMoves.push(index);
      const naturalWin = xoWinnerLine('heart');
      if (naturalWin) { showXoWin(naturalWin); return; }
      if (xoHeartMoves.length >= 3 && !xoCanStillWinNaturally()) { showXoWin(null); return; }
      xoTurn = 'x';
      xoBusy = false;
      xoStatus.textContent = 'Your turn.';
      renderXoBoard();
      const focused = document.activeElement;
      if (focused?.classList.contains('xo-cell') && focused.disabled) {
        (xoButtons.find(button => !button.disabled) || closeXoSurprise)?.focus({ preventScroll: true });
      }
    }, 480);
  }
  function playXoMove(index) {
    if (xoBusy || xoWon || xoTurn !== 'x' || xoCells[index]) return;
    xoCells[index] = 'x';
    xoTurn = 'heart';
    if (xoHeartMoves.length >= 3 && !xoCanStillWinNaturally()) { showXoWin(null); return; }
    scheduleXoHeartTurn();
  }
  function openXoScene() {
    if (!xoSurprise || !xoBoard) return;
    buildXoBoard();
    reward.hidden = true;
    document.body.classList.add('xo-open');
    xoSurprise.hidden = false;
    xoSurprise.setAttribute('aria-hidden', 'false');
    if (xoWon && xoWinPath?.getAttribute('d')) runXoHeartFlow(xoWinPath.getTotalLength());
    if (xoTurn === 'heart' && !xoWon) scheduleXoHeartTurn();
    else renderXoBoard();
    (xoButtons.find(button => !button.disabled) || closeXoSurprise)?.focus({ preventScroll: true });
  }
  function resetXoGame() {
    window.clearTimeout(xoTurnTimer);
    xoTurnTimer = 0;
    xoCells = Array(9).fill(null);
    xoHeartMoves = [];
    xoBusy = false;
    xoWon = false;
    xoTurn = 'x';
    xoBoard?.classList.remove('is-won');
    xoWinLine?.classList.remove('is-visible');
    if (xoHeartFlowFrame) cancelAnimationFrame(xoHeartFlowFrame);
    xoHeartFlowFrame = 0;
    xoWinHearts?.replaceChildren();
    xoConfetti?.replaceChildren();
    if (xoWinPath) {
      xoWinPath.setAttribute('d', '');
      xoWinPath.style.strokeDasharray = '';
      xoWinPath.style.strokeDashoffset = '';
    }
    if (xoVictory) xoVictory.hidden = true;
    if (xoWinTitle) { xoWinTitle.textContent = 'YOU WON MY HEART ♥\uFE0E'; xoWinTitle.hidden = false; }
    if (xoWinSubtitle) xoWinSubtitle.hidden = true;
    if (xoStatus) xoStatus.textContent = 'Your turn.';
    renderXoBoard();
  }
  function closeXoScene() {
    if (!xoSurprise) return;
    const lastSurpriseWon = xoWon;
    window.clearTimeout(xoTurnTimer);
    xoTurnTimer = 0;
    if (xoHeartFlowFrame) cancelAnimationFrame(xoHeartFlowFrame);
    xoHeartFlowFrame = 0;
    xoConfetti?.replaceChildren();
    if (xoTurn === 'heart' && !xoWon) xoBusy = false;
    xoSurprise.hidden = true;
    xoSurprise.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('xo-open');
    if (lastSurpriseWon) {
      reward.hidden = true;
      reward.removeAttribute('data-reward-stage');
      closeReward.hidden = false;
      closeReward.textContent = 'يلا';
      if (clawChoices) clawChoices.hidden = true;
      lastPageButton.hidden = false;
      requestAnimationFrame(() => {
        lastPageButton.classList.add('is-revealed');
        lastPageButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
        lastPageButton.focus({ preventScroll: true });
      });
      return;
    }
    reward.hidden = false;
    reward.dataset.rewardStage = 'xo-intro';
    closeReward.textContent = 'يلا';
    closeReward.focus({ preventScroll: true });
  }
  lastPageButton?.addEventListener('click', () => {
    reward.hidden = true;
    xoSurprise.hidden = true;
    xoSurprise.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('xo-open');
    clawScreen?.classList.remove('is-active');
    clawScreen?.setAttribute('aria-hidden', 'true');
    window.openBirthdayLastPage?.();
  });
  closeXoSurprise?.addEventListener('click', closeXoScene);
  resetXoButton?.addEventListener('click', () => {
    resetXoGame();
    (xoButtons.find(button => !button.disabled) || closeXoSurprise)?.focus({ preventScroll: true });
  });
  xoSurprise?.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const focusable = [...xoSurprise.querySelectorAll('button:not([disabled])')];
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  closeReward.addEventListener('click', () => {
    const stage = reward.dataset.rewardStage;
    if (stage === 'guess') {
      reward.dataset.rewardStage = 'choice';
      rewardCopy.hidden = true;
      clawChoices.hidden = false;
      closeReward.hidden = true;
      clawChoices.querySelector('[data-choice="flowers"]')?.focus({ preventScroll: true });
      return;
    }
    if (stage === 'secret-intro') {
      reward.dataset.rewardStage = 'secret-choice';
      setChoiceLabels(true);
      clawChoices.hidden = false;
      closeReward.hidden = true;
      clawChoices.querySelector('[data-choice="flowers"]')?.focus({ preventScroll: true });
      return;
    }
    if (stage === 'crossword-intro') {
      openCrosswordSurprise();
      return;
    }
    if (stage === 'xo-intro') {
      openXoScene();
      return;
    }
    if (stage === 'secret-finish') {
      reward.hidden = true;
      reward.removeAttribute('data-reward-stage');
      openFlowerSurprise();
      return;
    }
    if (stage === 'reveal') {
      const galleryId = reward.dataset.gallery;
      reward.hidden = true;
      reward.removeAttribute('data-reward-stage');
      reward.dataset.gallery = '';
      closeReward.hidden = false;
      closeReward.textContent = 'حلوة المفاجأة ✨';
      openGalaxyGallery(galleryId || 'galaxy-heart');
      return;
    }
    rewardCopy.hidden = false;
    reward.hidden = true;
    status.textContent = '';
    grabButton.focus({ preventScroll: true });
  });
  clawChoices?.querySelectorAll('.claw-choice').forEach(button => button.addEventListener('click', () => {
    if (reward.dataset.rewardStage === 'secret-choice') {
      reward.dataset.rewardStage = 'secret-swiping';
      clawChoices.hidden = true;
      rewardTitle.textContent = '';
      rewardCopy.textContent = 'شوفي شوفي';
      window.clearTimeout(secretReactionTimer);
      secretSlideIndex = 0;
      secretSwipeStart = null;
      if (secretPhotoTrack) secretPhotoTrack.style.transform = 'translate3d(0,0,0)';
      if (secretPhotoCarousel) { secretPhotoCarousel.hidden = false; secretPhotoCarousel.setAttribute('aria-hidden','false'); }
      if (secretReaction) secretReaction.hidden = true;
      closeReward.hidden = true;
      secretPhotoViewport?.focus({ preventScroll: true });
      return;
    }
    reward.dataset.rewardStage = 'reveal';
    clawChoices.hidden = true;
    rewardArt.hidden = true;
    rewardTitle.textContent = 'يولاد اللعيبااااااااه الاتنين غلطططط 🥳🥳🥳🥳🥳🥳';
    rewardCopy.textContent = '';
    closeReward.hidden = false;
    closeReward.textContent = 'شوفي';
    closeReward.focus({ preventScroll: true });
  }));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && xoSurprise && !xoSurprise.hidden) { closeXoScene(); return; }
    if (event.key === 'Escape' && crosswordSurprise && !crosswordSurprise.hidden) { closeCrosswordScene(); return; }
    if (event.key === 'Escape' && flowerSurprise && !flowerSurprise.hidden) { closeFlowerSurprise.click(); return; }
    if (event.key === 'Escape' && document.getElementById('galaxyOverlay')?.classList.contains('is-open')) { closeGalaxyGallery(); return; }
    if (reward.hidden || event.key !== 'Escape') return;
    rewardCopy.hidden = false;
    resetSecretSequence();
    reward.hidden = true;
    reward.removeAttribute('data-reward-stage');
    reward.dataset.gallery = '';
    clawChoices.hidden = true;
    closeReward.hidden = false;
    closeReward.textContent = 'حلوة المفاجأة ✨';
    grabButton.focus({ preventScroll: true });
  });
  window.addEventListener('resize', () => {
    if (busy) return;
    refreshClawLayout();
    lastHookX = null;
    setHook(selected ? centerX(selected) : hookPercent, false);
  }, { passive: true });
  renderBulbs(); updateRemaining();
  if (refreshClawLayout()) { lastHookX = null; setHook(50, false); }
})();




if (/Android/i.test(navigator.userAgent)) document.documentElement.classList.add('is-android');

/* =============================================================================
   Stacked Biologics — Age / RUO acknowledgment gate + brand intro
   -----------------------------------------------------------------------------
   Drop-in, self-contained. Injects its own styles + markup.

   1) Gate: blocks the site behind a full-screen acknowledgment until the visitor
      accepts. Acceptance is remembered in localStorage (once per browser).
   2) Intro: after acceptance — and once per browser SESSION thereafter — plays a
      short muted brand video, then fades to reveal the site. Poster frame,
      tap-to-skip, reduced-motion aware, and a fail-safe so it can never trap
      anyone if the video is slow or fails to load.

   INSTALL:  <script src="assets/age-gate.js" defer></script>  in each page <head>
   ========================================================================== */

(function () {
  "use strict";

  var CONFIG = {
    exitUrl: "https://www.google.com",
    termsUrl: "disclaimer.html",
    storageKey: "sb-ruo-gate",
    version: "2026-07g",
    persist: false,
    introSrc: "sb-intro.mp4",
    introPoster: "sb-intro-poster.jpg",
    introKey: "sb-intro-2026-09",
    introMaxMs: 8000
  };

  if (window.__sbGateLoaded) return;
  window.__sbGateLoaded = true;

  var store = CONFIG.persist ? window.localStorage : window.sessionStorage;
  var gateAccepted = false;
  try {
    if (store && store.getItem(CONFIG.storageKey) === CONFIG.version) gateAccepted = true;
  } catch (e) { /* storage blocked — show the gate */ }

  var css = "" +
    ".sb-gate-lock{overflow:hidden!important;}" +
    ".sb-gate-overlay{position:fixed;inset:0;z-index:2147483647;display:flex;" +
      "align-items:center;justify-content:center;padding:24px;" +
      "background:rgba(4,9,17,.86);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);" +
      "font-family:'Inter',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
      "color:#e8ecf3;-webkit-font-smoothing:antialiased;animation:sbFade .25s ease both;}" +
    ".sb-gate-card{width:100%;max-width:560px;max-height:calc(100vh - 48px);display:flex;" +
      "flex-direction:column;background:#0a1421;border:1px solid rgba(201,162,39,.35);" +
      "border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.6);overflow:hidden;" +
      "animation:sbRise .3s cubic-bezier(.2,.8,.2,1) both;}" +
    ".sb-gate-head{padding:22px 28px 16px;border-bottom:1px solid rgba(201,162,39,.22);}" +
    ".sb-gate-eyebrow{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#c9a227;font-weight:600;margin:0 0 6px;}" +
    ".sb-gate-title{font-size:20px;line-height:1.25;font-weight:700;margin:0;color:#fff;text-align:center;}" +
    ".sb-gate-body{padding:18px 28px 4px;overflow-y:auto;overscroll-behavior:contain;}" +
    ".sb-gate-lede{font-size:14px;line-height:1.55;margin:0 0 10px;color:#cdd5e1;}" +
    ".sb-gate-sub{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#c9a227;font-weight:600;margin:18px 0 8px;}" +
    ".sb-gate-list{list-style:none;margin:0 0 6px;padding:0;}" +
    ".sb-gate-list li{position:relative;padding:0 0 10px 22px;font-size:13.5px;line-height:1.5;color:#c3ccd9;}" +
    ".sb-gate-list li::before{content:'';position:absolute;left:2px;top:8px;width:6px;height:6px;border-radius:50%;background:#c9a227;}" +
    ".sb-gate-list strong{color:#e8ecf3;font-weight:600;}" +
    ".sb-gate a{color:#e0be4e;text-decoration:underline;text-underline-offset:2px;}" +
    ".sb-gate a:hover{color:#f0d574;}" +
    ".sb-gate-fine{font-size:13px;line-height:1.5;color:#aeb7c4;margin:14px 0 4px;}" +
    ".sb-gate-foot{padding:16px 28px 24px;display:flex;gap:12px;flex-wrap:wrap;border-top:1px solid rgba(201,162,39,.22);}" +
    ".sb-gate-btn{flex:1 1 160px;appearance:none;cursor:pointer;font:inherit;font-weight:600;font-size:15px;" +
      "padding:13px 18px;border-radius:9px;border:1px solid transparent;transition:transform .05s ease,filter .15s ease;}" +
    ".sb-gate-btn:active{transform:translateY(1px);}" +
    ".sb-gate-btn:focus-visible{outline:3px solid #7fa8ff;outline-offset:2px;}" +
    ".sb-gate-accept{background:#c9a227;color:#0a1421;}" +
    ".sb-gate-accept:hover{filter:brightness(1.07);}" +
    ".sb-gate-exit{background:transparent;color:#cdd5e1;border-color:rgba(201,162,39,.4);}" +
    ".sb-gate-exit:hover{background:rgba(201,162,39,.08);color:#fff;}" +
    ".sb-intro-overlay{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;" +
      "justify-content:center;background:#040911;opacity:1;transition:opacity .4s ease;}" +
    ".sb-intro-overlay.sb-intro-out{opacity:0;}" +
    ".sb-intro-video{max-height:86vh;max-width:92vw;width:auto;height:auto;border-radius:14px;}" +
    ".sb-intro-skip{position:fixed;bottom:24px;right:24px;background:rgba(10,20,33,.72);color:#cdd5e1;" +
      "border:1px solid rgba(201,162,39,.4);border-radius:8px;padding:8px 16px;" +
      "font:600 14px/1 'Inter',system-ui,sans-serif;cursor:pointer;}" +
    ".sb-intro-skip:hover{color:#fff;background:rgba(201,162,39,.15);}" +
    ".sb-brandintro-wrap{position:fixed;z-index:2147483646;pointer-events:none;overflow:hidden;transform-origin:center center;mix-blend-mode:lighten;}" +
    ".sb-brandintro-wrap video{display:block;object-fit:contain;position:absolute;left:0;top:0;}" +
    ".sb-brandintro{position:absolute;inset:0;display:flex;align-items:center;justify-content:flex-start;pointer-events:none;}" +
    ".sb-brandintro video{height:100%;width:auto;max-width:100%;object-fit:contain;display:block;}" +
    ".sb-brand-swap{transition:opacity .35s ease;}" +
    "@keyframes sbFade{from{opacity:0}to{opacity:1}}" +
    "@keyframes sbRise{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}" +
    "@media (max-width:420px){.sb-gate-head,.sb-gate-body,.sb-gate-foot{padding-left:20px;padding-right:20px;}.sb-gate-title{font-size:18px;}}" +
    "@media (prefers-reduced-motion:reduce){.sb-gate-overlay,.sb-gate-card{animation:none;}.sb-gate-btn{transition:none;}.sb-intro-overlay{transition:none;}}";

  var styleEl = null;
  function ensureStyle() {
    if (styleEl) return;
    styleEl = document.createElement("style");
    styleEl.id = "sb-gate-style";
    styleEl.appendChild(document.createTextNode(css));
    document.head.appendChild(styleEl);
  }
  function lock() { document.documentElement.classList.add("sb-gate-lock"); document.body.classList.add("sb-gate-lock"); }
  function unlock() { document.documentElement.classList.remove("sb-gate-lock"); document.body.classList.remove("sb-gate-lock"); }

  function showIntro(force) {
    if (!force) {
      try { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}
    }

    var mark = document.querySelector(".site-header .brand .brand-mark");
    if (!mark) return;
    ensureStyle();

    var box = mark.getBoundingClientRect();
    if (!box.height) return;

    var CROP = 0.65;
    var RATIO = 448 / 672;
    var MARGIN = 8;

    /* The animation stays CENTRED on the header mark (that's the whole effect —
       it collapses into the logo), so its size, not its position, is what has to
       give. The mark sits near the top-left corner, so work out how large it can
       be while both edges still clear the viewport, and take the smaller of that
       and the preferred size. Never repositioned. */
    var cx = box.left + box.width / 2;
    var cy = box.top + box.height / 2;
    var maxW = 2 * Math.max(40, cx - MARGIN);              // left edge clears
    var maxWrapH = 2 * Math.max(30, cy - MARGIN);          // top edge clears
    var VID_H = Math.min(
      Math.max(105, window.innerHeight * 0.17),            // preferred
      maxW / RATIO,                                        // width-limited
      maxWrapH / CROP                                      // height-limited
    );
    var VID_W = VID_H * RATIO;
    var WRAP_H = VID_H * CROP;

    var wrap = document.createElement("div");
    wrap.className = "sb-brandintro-wrap";
    wrap.setAttribute("aria-hidden", "true");
    wrap.style.width = VID_W + "px";
    wrap.style.height = WRAP_H + "px";
    var startL = box.left + (box.width / 2) - (VID_W / 2);
    var startT = box.top + (box.height / 2) - (WRAP_H / 2);
    wrap.style.left = startL + "px";
    wrap.style.top = startT + "px";

    var video = document.createElement("video");
    video.src = CONFIG.introSrc;
    video.muted = true; video.setAttribute("muted", "");
    video.playsInline = true; video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.autoplay = true; video.setAttribute("autoplay", "");
    video.controls = false;
    video.style.width = VID_W + "px";
    video.style.height = VID_H + "px";
    wrap.appendChild(video);
    document.body.appendChild(wrap);

    mark.style.transition = "opacity .3s ease";
    mark.style.opacity = "0";

    var done = false;
    function end() {
      if (done) return; done = true;
      var scale = box.height / WRAP_H;
      wrap.style.transition = "transform .5s cubic-bezier(.4,0,.2,1),opacity .5s ease";
      wrap.style.transform = "translate(" + (box.left + box.width / 2 - (startL + VID_W / 2)) + "px," +
        (box.top + box.height / 2 - (startT + WRAP_H / 2)) + "px) scale(" + scale + ")";
      wrap.style.opacity = "0";
      mark.style.opacity = "1";
      setTimeout(function () {
        if (wrap.parentNode) wrap.remove();
        mark.style.transition = ""; mark.style.opacity = "";
      }, 560);
    }
    video.addEventListener("ended", end);
    video.addEventListener("error", end);

    var started = false;
    video.addEventListener("playing", function () { started = true; });
    setTimeout(function () { if (!started) end(); }, 3000);
    setTimeout(end, CONFIG.introMaxMs);
    var p = video.play();
    if (p && p.catch) p.catch(function () { end(); });
  }

  window.sbReplayIntro = function () { showIntro(true); };


  /* ---- Warm the page while the visitor reads the gate -------------------
     Fetches every image the page will need (including lazy/below-fold and the
     CSS backdrop) at low priority, so the site is already painted-ready the
     moment they accept. Purely additive: failures are ignored. */
  function warmAssets() {
    if (window.__sbWarmed) return;
    window.__sbWarmed = true;
    var urls = [], seen = {};
    function add(u) {
      if (!u || seen[u] || u.indexOf("data:") === 0) return;
      seen[u] = 1; urls.push(u);
    }
    add("bg-molecular.webp");
    add("sb-mark.webp");
    add("sb-wordmark.webp");
    var imgs = document.querySelectorAll("img[src], img[data-src]");
    for (var i = 0; i < imgs.length; i++) {
      add(imgs[i].getAttribute("src") || imgs[i].getAttribute("data-src"));
    }
    var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 1); };
    var n = 0;
    function next() {
      if (n >= urls.length) return;
      var u = urls[n++];
      var im = new Image();
      try { im.fetchPriority = "low"; } catch (e) {}
      im.decoding = "async";
      im.onload = im.onerror = function () { idle(next); };
      im.src = u;
    }
    /* three parallel lanes — enough to use the connection, not enough to
       starve the gate's own rendering */
    next(); next(); next();
  }

  function mountGate() {
    ensureStyle();
    setTimeout(warmAssets, 60);
    var overlay = document.createElement("div");
    overlay.className = "sb-gate sb-gate-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "sb-gate-title");
    overlay.setAttribute("aria-describedby", "sb-gate-lede");
    overlay.innerHTML =
      '<div class="sb-gate-card" tabindex="-1">' +
        '<div class="sb-gate-head">' +
          '<h2 class="sb-gate-title" id="sb-gate-title">Confirm before entering</h2>' +
        '</div>' +
        '<div class="sb-gate-body">' +
          '<p class="sb-gate-lede" id="sb-gate-lede">By clicking &ldquo;Enter&rdquo; or continuing to use this website, you confirm that:</p>' +
          '<ul class="sb-gate-list">' +
            '<li>You are at least <strong>21 years of age</strong>.</li>' +
            '<li>You understand that all products sold by Stacked Biologics are intended for <strong>research use only</strong>.</li>' +
            '<li>You have reviewed our <a href="terms.html">Terms of Service</a> and <a href="privacy.html">Privacy Policy</a>.</li>' +
          '</ul>' +
          '<p class="sb-gate-fine">By proceeding, you acknowledge that you have read and agree to these terms.</p>' +
        '</div>' +
        '<div class="sb-gate-foot">' +
          '<button type="button" class="sb-gate-btn sb-gate-accept" id="sb-gate-accept">I am 21 or older &mdash; Enter</button>' +
          '<button type="button" class="sb-gate-btn sb-gate-exit" id="sb-gate-exit">Leave site</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    lock();

    var acceptBtn = overlay.querySelector("#sb-gate-accept");
    var exitBtn = overlay.querySelector("#sb-gate-exit");
    var lastFocused = document.activeElement;
    acceptBtn.focus();

    overlay.addEventListener("keydown", function (e) {
      if (e.key === "Tab") {
        var f = overlay.querySelectorAll("a[href],button");
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
      if (e.key === "Escape") e.preventDefault();
    });

    acceptBtn.addEventListener("click", function () {
      try { store && store.setItem(CONFIG.storageKey, CONFIG.version); } catch (e) {}
      unlock();
      overlay.remove();
      if (lastFocused && lastFocused.focus) { try { lastFocused.focus(); } catch (e) {} }
      showIntro();
    });
    exitBtn.addEventListener("click", function () { window.location.href = CONFIG.exitUrl; });
  }

  /* Run heavy work (584 KB intro video, image prefetch) only after the page
     has finished its own loading, so it never competes with first paint. */
  function __sbAfterLoad(fn) {
    if (document.readyState === 'complete') { setTimeout(fn, 120); return; }
    window.addEventListener('load', function () { setTimeout(fn, 120); });
  }

  function boot() {
    if (gateAccepted) { __sbAfterLoad(function () { warmAssets(); showIntro(); }); return; }
    mountGate();
  }

  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot);
})();

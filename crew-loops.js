/* Meet the Crew bounce loops.
   WebM (VP9 + alpha) for Chromium and Firefox. Animated WebP for Safari.
   Sources stay off the element until a card is hovered, focused, or scrolled in.
   Reduced motion leaves the static sticker in place. */
(function () {
  "use strict";

  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  if (reduce) return;

  var slots = document.querySelectorAll(".crew-loop[data-webm]");
  if (!slots.length) return;

  var canHover = false;
  try { canHover = window.matchMedia("(hover: hover)").matches; } catch (e) {}

  function useWebp() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/.test(ua)) return true;
    return /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\/|Android/.test(ua);
  }
  var webpFallback = useWebp();

  function artOf(slot) {
    return slot.closest(".crew-art");
  }

  function conceal(slot) {
    slot.hidden = true;
    slot._mode = "";
    clearTimeout(slot._timer);
    var art = artOf(slot);
    if (art) art.classList.remove("crew-art--playing");
    if (slot._kind === "video" && slot._media) {
      slot._media.pause();
      try { slot._media.currentTime = 0; } catch (e) {}
    }
  }

  function ensure(slot) {
    if (slot._media) return;
    if (webpFallback) {
      var img = document.createElement("img");
      img.alt = "";
      img.decoding = "async";
      img.setAttribute("aria-hidden", "true");
      slot.appendChild(img);
      slot._kind = "webp";
      slot._media = img;
      return;
    }
    var video = document.createElement("video");
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.preload = "none";
    video.tabIndex = -1;
    video.setAttribute("aria-hidden", "true");
    video.disablePictureInPicture = true;
    var source = document.createElement("source");
    source.type = "video/webm";
    video.appendChild(source);
    slot.appendChild(video);
    slot._kind = "video";
    slot._media = video;
  }

  function load(slot) {
    ensure(slot);
    if (slot._loaded) return;
    slot._loaded = true;
    if (slot._kind === "webp") {
      slot._media.src = slot.getAttribute("data-webp");
    } else {
      slot._media.querySelector("source").src = slot.getAttribute("data-webm");
      slot._media.load();
    }
  }

  function play(slot, mode) {
    if (!slot || slot._mode === "loop" && mode === "once") return;
    if (mode === "once" && slot._didOnce) return;
    load(slot);
    var token = (slot._token || 0) + 1;
    slot._token = token;
    slot._mode = mode;
    if (mode === "once") slot._didOnce = true;
    clearTimeout(slot._timer);

    /* Unhide before play. A display:none video will not start.
       The static sticker stays up until the first frame is actually playing. */
    slot.hidden = false;

    if (slot._kind === "video") {
      var video = slot._media;
      video.loop = mode === "loop";
      var show = function () {
        if (slot._token !== token || slot._mode !== mode) return;
        var art = artOf(slot);
        if (art) art.classList.add("crew-art--playing");
      };
      video.addEventListener("playing", show, { once: true });
      if (mode === "once") {
        video.onended = function () {
          if (slot._token === token && slot._mode === "once") conceal(slot);
        };
      }
      try { if (video.currentTime > 0.05) video.currentTime = 0; } catch (e) {}
      var pending = video.play();
      if (pending && pending.catch) {
        pending.catch(function () {
          if (slot._token === token) conceal(slot);
        });
      }
      return;
    }

    var img = slot._media;
    var showImg = function () {
      if (slot._token !== token || slot._mode !== mode) return;
      var art = artOf(slot);
      if (art) art.classList.add("crew-art--playing");
      if (mode === "once") {
        slot._timer = setTimeout(function () {
          if (slot._token === token && slot._mode === "once") conceal(slot);
        }, 2000);
      }
    };
    if (img.complete && img.naturalWidth) showImg();
    else img.addEventListener("load", showImg, { once: true });
  }

  function bind(slot) {
    var card = slot.closest(".crew-card");
    if (!card) return;
    if (canHover) {
      card.addEventListener("mouseenter", function () { play(slot, "loop"); });
      card.addEventListener("mouseleave", function () { conceal(slot); });
    }
    card.addEventListener("focusin", function () { play(slot, "loop"); });
    card.addEventListener("focusout", function (event) {
      if (!card.contains(event.relatedTarget)) conceal(slot);
    });
    slot._card = card;
  }

  slots.forEach(bind);

  if (!("IntersectionObserver" in window)) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var slot = entry.target.querySelector(".crew-loop[data-webm]");
      if (!slot) return;
      io.unobserve(entry.target);
      if (slot._mode === "loop") return;
      play(slot, "once");
    });
  }, { threshold: 0.4 });
  slots.forEach(function (slot) {
    var card = slot._card;
    if (card) io.observe(card);
  });
})();

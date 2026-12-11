/* Fight card clips.
   One entry per fighter. The card reads webm, mp4, and poster from that entry.
   still is the tile and the reduced-motion frame.
   The portrait bobs in CSS (fighter-bob, 8px, 1s). The stance clip plays on top.
   Slugs: tan, tessa, nad, gd, selank, klow, wolv, dead, reta, semax, enclo, ghk-cu.
   Enclo and GHK-Cu have a still only. The portrait still bobs in CSS. */
(function () {
  "use strict";

  var CLIPS = {
    "the-tan-man": {
      webm: "assets/crew/clips/tan-stance.webm",
      mp4: "assets/crew/clips/tan-stance.mp4",
      poster: "assets/crew/clips/tan-stance-poster.webp",
      still: "assets/crew/stills/tan-stance.webp"
    },
    "tessa-pressa": {
      webm: "assets/crew/clips/tessa-stance.webm",
      mp4: "assets/crew/clips/tessa-stance.mp4",
      poster: "assets/crew/clips/tessa-stance-poster.webp",
      still: "assets/crew/stills/tessa-stance.webp"
    },
    "nad-max": {
      webm: "assets/crew/clips/nad-stance.webm",
      mp4: "assets/crew/clips/nad-stance.mp4",
      poster: "assets/crew/clips/nad-stance-poster.webp",
      still: "assets/crew/stills/nad-stance.webp"
    },
    "growth-duo": {
      webm: "assets/crew/clips/gd-stance.webm",
      mp4: "assets/crew/clips/gd-stance.mp4",
      poster: "assets/crew/clips/gd-stance-poster.webp",
      still: "assets/crew/stills/gd-stance.webp"
    },
    "selank": {
      webm: "assets/crew/clips/selank-stance.webm",
      mp4: "assets/crew/clips/selank-stance.mp4",
      poster: "assets/crew/clips/selank-stance-poster.webp",
      still: "assets/crew/stills/selank-stance.webp"
    },
    "klowie": {
      webm: "assets/crew/clips/klow-stance.webm",
      mp4: "assets/crew/clips/klow-stance.mp4",
      poster: "assets/crew/clips/klow-stance-poster.webp",
      still: "assets/crew/stills/klow-stance.webp"
    },
    "wolverine": {
      webm: "assets/crew/clips/wolv-stance.webm",
      mp4: "assets/crew/clips/wolv-stance.mp4",
      poster: "assets/crew/clips/wolv-stance-poster.webp",
      still: "assets/crew/stills/wolv-stance.webp"
    },
    "the-deadpool-blend": {
      webm: "assets/crew/clips/dead-stance.webm",
      mp4: "assets/crew/clips/dead-stance.mp4",
      poster: "assets/crew/clips/dead-stance-poster.webp",
      still: "assets/crew/stills/dead-stance.webp"
    },
    "reta-shredda": {
      webm: "assets/crew/clips/reta-stance.webm",
      mp4: "assets/crew/clips/reta-stance.mp4",
      poster: "assets/crew/clips/reta-stance-poster.webp",
      still: "assets/crew/stills/reta-stance.webp"
    },
    "semax": {
      webm: "assets/crew/clips/semax-stance.webm",
      mp4: "assets/crew/clips/semax-stance.mp4",
      poster: "assets/crew/clips/semax-stance-poster.webp",
      still: "assets/crew/stills/semax-stance.webp"
    },
    "enclo": {
      poster: "assets/crew/stills/enclo-stance.webp?v=hair1",
      still: "assets/crew/stills/enclo-stance.webp?v=hair1"
    },
    "ghk-cu": {
      poster: "assets/ghk/ghk-cu-base.webp",
      still: "assets/ghk/ghk-cu-base.webp"
    }
  };

  var CYCLE_MS = 12000;
  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  function roster(board) {
    var list = [];
    board.querySelectorAll(".fighter-tile[data-fighter]").forEach(function (tile) {
      if (tile.classList.contains("fighter-tile--open")) return;
      if (tile.classList.contains("is-benched") || tile.hidden) return;
      var id = tile.getAttribute("data-fighter");
      if (CLIPS[id]) list.push(id);
    });
    return list;
  }

  function applyPosters(board) {
    board.querySelectorAll(".fighter-detail").forEach(function (detail) {
      var clip = CLIPS[detail.getAttribute("data-fighter")];
      if (!clip) return;
      var img = detail.querySelector(".fighter-poster");
      var video = detail.querySelector(".fighter-idle");
      if (img && clip.still) img.src = clip.still;
      if (video) video.poster = clip.poster;
    });
  }

  function stopAll(board) {
    board.querySelectorAll(".fighter-idle").forEach(function (video) {
      video.pause();
      video.removeAttribute("src");
      while (video.firstChild) video.removeChild(video.firstChild);
      video.hidden = true;
      var art = video.closest(".fighter-portrait");
      if (art) art.classList.remove("crew-art--playing");
    });
  }

  function play(board, id) {
    if (reduce) return;
    var clip = CLIPS[id];
    var video = board.querySelector('.fighter-detail[data-fighter="' + id + '"] .fighter-idle');
    if (!clip || !video || !clip.webm || !clip.mp4) return;
    if (video.dataset.clipKey === id && !video.paused && video.currentTime > 0) return;
    stopAll(board);
    var webm = document.createElement("source");
    webm.src = clip.webm;
    webm.type = "video/webm";
    var mp4 = document.createElement("source");
    mp4.src = clip.mp4;
    mp4.type = "video/mp4";
    video.appendChild(webm);
    video.appendChild(mp4);
    video.dataset.clipKey = id;
    video.poster = clip.poster;
    video.hidden = false;
    video.load();
    video.addEventListener("playing", function () {
      var art = video.closest(".fighter-portrait");
      if (art) art.classList.add("crew-art--playing");
    }, { once: true });
    var pending = video.play();
    if (pending && pending.catch) pending.catch(function () {});
  }

  function setup(board) {
    var stage = board.querySelector(".fighter-stage");
    var live = board.querySelector(".tape-live");
    var list = roster(board);
    if (!stage || !list.length) return;

    board._held = false;
    board._hover = false;
    board._touch = false;
    board._focus = false;
    board._inView = false;
    board._timer = 0;

    applyPosters(board);

    function currentIndex() {
      var id = board.getAttribute("data-selected");
      var i = list.indexOf(id);
      return i < 0 ? 0 : i;
    }

    function flash(id) {
      if (reduce) return;
      var detail = board.querySelector('.fighter-detail[data-fighter="' + id + '"]');
      if (!detail) return;
      detail.classList.remove("is-flash");
      void detail.offsetWidth;
      detail.classList.add("is-flash");
    }

    var cycleMs = parseInt(board.getAttribute("data-cycle-ms"), 10);
    if (!(cycleMs > 0)) cycleMs = CYCLE_MS;
    var keepCycling = board.hasAttribute("data-keep-cycling");

    function select(id, reason) {
      if (!CLIPS[id]) return;
      var picked = board.querySelector('.fighter-tile[data-fighter="' + id + '"]');
      if (picked && picked.classList.contains("is-benched")) return;
      var prev = board.getAttribute("data-selected");
      var changed = prev !== id;
      board.setAttribute("data-selected", id);
      var tab = board.querySelector('.fighter-tile[data-fighter="' + id + '"] .fighter-tile-hit');
      board.querySelectorAll('.fighter-tile-hit[role="tab"]').forEach(function (button) {
        var on = button === tab;
        button.setAttribute("aria-selected", on ? "true" : "false");
        button.classList.toggle("is-selected", on);
        if (on) button.removeAttribute("tabindex");
        else button.setAttribute("tabindex", "-1");
      });
      board.querySelectorAll(".fighter-tile").forEach(function (tile) {
        tile.classList.toggle("is-selected", tile.getAttribute("data-fighter") === id);
      });
      if (tab) stage.setAttribute("aria-labelledby", tab.id);
      if (changed && reason !== "init") {
        var detail = board.querySelector('.fighter-detail[data-fighter="' + id + '"]');
        var nameEl = detail && detail.querySelector("h3");
        if (live && nameEl) live.textContent = "In this corner, " + nameEl.textContent + ".";
        flash(id);
      }
      if (reason === "user" && window.history && history.replaceState) {
        var nextHash = "#" + id;
        if (location.hash !== nextHash) history.replaceState(null, "", nextHash);
      }
      if (board._inView || board._seen) play(board, id);
    }

    function step(dir, reason) {
      var i = currentIndex();
      select(list[(i + dir + list.length) % list.length], reason);
    }

    function arm() {
      clearTimeout(board._timer);
      if (reduce || board._held || board._hover || board._touch || board._focus || !board._inView || document.hidden) return;
      board._timer = setTimeout(function () {
        step(1, "auto");
        arm();
      }, cycleMs);
    }

    board._select = select;
    board._step = step;
    board._arm = arm;

    function headerClearance() {
      var header = document.querySelector(".site-header");
      var height = header ? Math.ceil(header.getBoundingClientRect().height) : 72;
      return height + 20;
    }

    function pinCard() {
      var y = stage.getBoundingClientRect().top + window.pageYOffset - headerClearance();
      window.scrollTo(0, Math.max(0, y));
    }

    var hash = (location.hash || "").replace(/^#/, "");
    if (CLIPS[hash]) {
      board._held = true;
      select(hash, "hash");
      requestAnimationFrame(pinCard);
      setTimeout(pinCard, 60);
    } else {
      select(board.getAttribute("data-selected") || list[0], "init");
    }

    function productHref(id) {
      var node = board.querySelector('[data-fighter="' + id + '"][data-href]');
      return node ? node.getAttribute("data-href") : "";
    }

    function goProduct(id) {
      var href = productHref(id);
      if (!href) return;
      shoutFight();
      window.clearTimeout(board._leave);
      board._leave = window.setTimeout(function () {
        window.location.href = href;
      }, 600);
    }

    function cancelLeave() {
      window.clearTimeout(board._leave);
      board._leave = 0;
    }

    board.querySelectorAll(".tape-nav").forEach(function (button) {
      button.addEventListener("click", function () {
        cancelLeave();
        if (!keepCycling) board._held = true;
        step(button.classList.contains("tape-prev") ? -1 : 1, "user");
        arm();
      });
    });

    board.addEventListener("click", function (event) {
      if (event.target.closest(".order-btn, .tape-nav, .fighter-buy, a")) {
        cancelLeave();
        return;
      }
      var tab = event.target.closest('.fighter-tile-hit[role="tab"]');
      if (tab && board.contains(tab)) {
        var tile = tab.closest(".fighter-tile");
        if (!tile) return;
        if (!keepCycling) board._held = true;
        var id = tile.getAttribute("data-fighter");
        select(id, "user");
        if (keepCycling) goProduct(id);
        arm();
        return;
      }
      if (!keepCycling) return;
      var card = event.target.closest(".fighter-portrait, .fighter-bio");
      if (!card || !board.contains(card)) return;
      var detail = card.closest(".fighter-detail");
      if (!detail) return;
      goProduct(detail.getAttribute("data-fighter"));
    });

    board.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" || event.altKey || event.metaKey || event.ctrlKey) return;
      var tab = event.target.closest && event.target.closest('.fighter-tile-hit[role="tab"]');
      if (!tab || !board.contains(tab) || !keepCycling) return;
      event.preventDefault();
      var tile = tab.closest(".fighter-tile");
      if (!tile) return;
      var id = tile.getAttribute("data-fighter");
      select(id, "user");
      goProduct(id);
      arm();
    });

    board.addEventListener("pointerdown", function () {
      board._touch = true;
      arm();
    });
    board.addEventListener("pointerup", function () {
      board._touch = false;
      arm();
    });
    board.addEventListener("pointercancel", function () {
      board._touch = false;
      arm();
    });
    board.addEventListener("pointerenter", function () {
      board._hover = true;
      arm();
    });
    board.addEventListener("pointerleave", function () {
      board._hover = false;
      arm();
    });
    board.addEventListener("focusin", function () {
      board._focus = true;
      arm();
    });
    board.addEventListener("focusout", function (event) {
      if (board.contains(event.relatedTarget)) return;
      board._focus = false;
      arm();
    });

    var swipeX = 0;
    var swipeY = 0;
    var windowEl = board.querySelector(".tape-window");
    if (windowEl) {
      windowEl.addEventListener("touchstart", function (event) {
        var touch = event.changedTouches && event.changedTouches[0];
        if (!touch) return;
        swipeX = touch.clientX;
        swipeY = touch.clientY;
      }, { passive: true });
      windowEl.addEventListener("touchend", function (event) {
        var touch = event.changedTouches && event.changedTouches[0];
        if (!touch) return;
        var dx = touch.clientX - swipeX;
        var dy = touch.clientY - swipeY;
        if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy)) return;
        if (!keepCycling) board._held = true;
        step(dx < 0 ? 1 : -1, "user");
        arm();
      }, { passive: true });
    }

    board.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      var target = event.target;
      if (target && target.closest("input, textarea, select, [contenteditable='true']")) return;
      var fromTab = target && target.closest('.fighter-tile-hit[role="tab"]');
      var fromDetail = target && target.closest(".fighter-detail");
      event.preventDefault();
      if (!keepCycling) board._held = true;
      step(event.key === "ArrowRight" ? 1 : -1, "user");
      if (fromTab) {
        var nextTab = board.querySelector('.fighter-tile.is-selected .fighter-tile-hit');
        if (nextTab) nextTab.focus();
      } else if (fromDetail) {
        stage.tabIndex = -1;
        stage.focus();
      }
      arm();
    });

    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          board._inView = entry.isIntersecting;
          if (entry.isIntersecting) {
            board._seen = true;
            play(board, board.getAttribute("data-selected") || list[0]);
          } else {
            stopAll(board);
          }
          arm();
        });
      }, { threshold: 0.28 });
      io.observe(stage);
    } else {
      board._inView = true;
      board._seen = true;
      play(board, board.getAttribute("data-selected") || list[0]);
      arm();
    }

    document.addEventListener("visibilitychange", arm);
    window.addEventListener("hashchange", function () {
      var id = (location.hash || "").replace(/^#/, "");
      if (!CLIPS[id] || !board.querySelector('.fighter-tile[data-fighter="' + id + '"]')) return;
      board._held = true;
      select(id, "hash");
      pinCard();
      arm();
    });
  }

  function shoutFight() {
    var el = document.querySelector(".fight-callout");
    if (!el) {
      el = document.createElement("p");
      el.className = "fight-callout";
      el.setAttribute("aria-hidden", "true");
      el.textContent = "Fight!!!";
      document.body.appendChild(el);
    }
    el.classList.remove("is-on");
    void el.offsetWidth;
    el.classList.add("is-on");
  }

  document.querySelectorAll(".fighter-board").forEach(setup);

  document.addEventListener("keydown", function (event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    var target = event.target;
    if (target && target.closest && target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (target && target.closest && target.closest(".fighter-board")) return;
    var boards = document.querySelectorAll(".fighter-board");
    var board = null;
    for (var i = 0; i < boards.length; i++) {
      if (boards[i]._inView && boards[i]._step) { board = boards[i]; break; }
    }
    if (!board) return;
    event.preventDefault();
    board._held = true;
    board._step(event.key === "ArrowRight" ? 1 : -1, "user");
    board._arm();
  });

})();

/* Choose Your Fighter idle clips.
   One muted loop loads for the fighter on the big portrait. Tiles stay stills.
   Reduced motion leaves the poster. Clips are not preloaded. */
(function () {
  "use strict";

  var CLIP = {
    "the-tan-man": "tan",
    "growth-duo": "gd",
    "nad-max": "nad",
    "reta-shredda": "reta",
    "the-deadpool-blend": "dead",
    "wolverine": "wolv",
    "tessa-pressa": "tessa",
    "klowie": "klow",
    "selank": "selank"
  };

  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  document.querySelectorAll(".fighter-board").forEach(function (board) {
    function select(id) {
      if (!id || !CLIP[id]) return;
      board.setAttribute("data-selected", id);
      board.querySelectorAll(".fighter-tile").forEach(function (tile) {
        tile.classList.toggle("is-selected", tile.getAttribute("data-fighter") === id);
      });
      if (board._seen) play(board, id);
    }
    board._select = select;
    select(board.getAttribute("data-selected") || "the-tan-man");
    board.addEventListener("mouseover", function (event) {
      var tile = event.target.closest(".fighter-tile");
      if (tile && board.contains(tile)) select(tile.getAttribute("data-fighter"));
    });
    board.addEventListener("focusin", function (event) {
      var tile = event.target.closest(".fighter-tile");
      if (tile && board.contains(tile)) select(tile.getAttribute("data-fighter"));
    });
  });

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
    var slug = CLIP[id];
    var video = board.querySelector('.fighter-detail[data-fighter="' + id + '"] .fighter-idle');
    if (!video) return;
    if (video.dataset.slug === slug && !video.paused && video.currentTime > 0) return;
    stopAll(board);
    var webm = document.createElement("source");
    webm.src = "assets/crew/clips/" + slug + "-idle.webm";
    webm.type = "video/webm";
    var mp4 = document.createElement("source");
    mp4.src = "assets/crew/clips/" + slug + "-idle.mp4";
    mp4.type = "video/mp4";
    video.appendChild(webm);
    video.appendChild(mp4);
    video.dataset.slug = slug;
    video.hidden = false;
    video.load();
    video.addEventListener("playing", function () {
      var art = video.closest(".fighter-portrait");
      if (art) art.classList.add("crew-art--playing");
    }, { once: true });
    var pending = video.play();
    if (pending && pending.catch) pending.catch(function () {});
  }

  var stage = document.querySelector(".fighter-stage");
  var board = stage && stage.closest(".fighter-board");
  if (board && stage && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.disconnect();
        board._seen = true;
        play(board, board.getAttribute("data-selected") || "the-tan-man");
      });
    }, { threshold: 0.3 });
    io.observe(stage);
  }

  function armCart() {
    if (reduce) return;
    var empty = document.querySelector(".cart-drawer.open .cart-empty");
    if (!empty || empty.hidden || empty.dataset.armed) return;
    empty.dataset.armed = "1";
    var video = document.createElement("video");
    video.className = "crew-cart-empty";
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.loop = true;
    video.autoplay = true;
    video.preload = "none";
    video.poster = "assets/crew/scenes/continue-poster.jpg";
    video.setAttribute("aria-hidden", "true");
    var webm = document.createElement("source");
    webm.src = "assets/crew/scenes/continue-loop.webm";
    webm.type = "video/webm";
    var mp4 = document.createElement("source");
    mp4.src = "assets/crew/scenes/continue-loop.mp4";
    mp4.type = "video/mp4";
    video.appendChild(webm);
    video.appendChild(mp4);
    var still = empty.querySelector("img");
    if (still) still.hidden = true;
    empty.insertBefore(video, empty.firstChild);
    var pending = video.play();
    if (pending && pending.catch) {
      pending.catch(function () {
        video.remove();
        if (still) still.hidden = false;
      });
    }
  }

  document.addEventListener("click", function (event) {
    if (!event.target.closest(".cart-btn, [data-cart-close], .cart-backdrop")) return;
    setTimeout(armCart, 60);
  });
})();

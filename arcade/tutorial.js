/* Hands-on tutorial. Does not register, start a server run, submit a score, or send email. */
(function () {
  var STEPS = [
    { id: "move", touch: ["left", "right"], keys: "A or D", pad: "D-pad left or right", text: "Move toward or away from the dummy." },
    { id: "jump", touch: ["up"], keys: "W", pad: "D-pad up", text: "Jump." },
    { id: "crouch", touch: ["down"], keys: "S", pad: "D-pad down", text: "Crouch." },
    { id: "punch", touch: ["punch"], keys: "J", pad: "A", text: "Punch." },
    { id: "kick", touch: ["kick"], keys: "K", pad: "B", text: "Kick." },
    { id: "block", touch: ["block"], keys: "L", pad: "LB or RB", text: "The dummy will throw one slow punch. Hold block and stop it." },
    { id: "run", touch: ["right"], keys: "double-tap D, toward the dummy", pad: "double-tap D-pad toward the dummy", text: "Double-tap toward the dummy to run. Hold to keep running." },
    { id: "backdash", touch: ["left"], keys: "double-tap A, away from the dummy", pad: "double-tap D-pad away from the dummy", text: "Double-tap away from the dummy to backdash." },
    { id: "flykick", touch: ["right", "up"], keys: "run, then W", pad: "run, then D-pad up", text: "While running, jump for a flying kick." },
    { id: "slide", touch: ["right", "down"], keys: "run, then S", pad: "run, then D-pad down", text: "While running, press down for a slide." },
    { id: "dashatk", touch: ["right", "punch"], keys: "run, then J or K", pad: "run, then A or B", text: "While running, punch or kick for a dash attack." },
    { id: "special", touch: ["special"], keys: "U", pad: "X or Y", text: "Your meter is full. Use your special." },
    { id: "dumbbell", touch: ["left", "right"], keys: "A or D", pad: "D-pad", text: "Walk into the gold dumbbell." }
  ];

  var tut = {
    on: false,
    step: 0,
    misses: 0,
    done: false,
    device: document.body.classList.contains("touch") ? "touch" : "keys",
    blockThrown: false,
    blockWait: 0,
    startX: 0,
    sawRun: false,
    run: 0
  };

  var style = document.createElement("style");
  style.textContent = [
    "#tutHud{display:none;position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:120020;width:min(520px,calc(100% - 16px));padding:10px 12px;border:2px solid #f2c14e;border-radius:12px;background:rgba(6,11,28,.94);color:#fff;font-family:system-ui,sans-serif;text-align:center}",
    "#tutHud.show{display:block}",
    "#tutStep{margin:0 0 4px;color:#f2c14e;font-size:13px}",
    "#tutText{margin:0 0 4px;font-size:15px;line-height:1.3}",
    "#tutPrompt{margin:0 0 6px;color:#9fdcff;font-size:13px}",
    "#tutNote{margin:0 0 8px;min-height:1.2em;color:#f2c14e;font-size:13px}",
    "#tutActions{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}",
    "#tutActions button{min-height:40px;padding:8px 12px;border-radius:10px;border:2px solid #f2c14e;background:#14224d;color:#f2c14e;font-weight:700}",
    "#tutDone{display:none;position:fixed;inset:0;z-index:120030;align-items:center;justify-content:center;padding:16px;background:rgba(6,11,28,.88)}",
    "#tutDone.show{display:flex}",
    "#tutDone .box{width:min(420px,100%);padding:16px;border:3px solid #f2c14e;border-radius:16px;background:#0b1430;text-align:center}",
    "#tutDone h2{margin:0 0 8px;color:#f2c14e}",
    "#tutDone p{margin:0 0 12px;font-family:system-ui,sans-serif}",
    "#tutDone .row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}",
    "#touch .btn.tut-hot{outline:3px solid #fff;box-shadow:0 0 0 4px #f2c14e,0 0 18px #f2c14e}",
    "@media (orientation:landscape) and (max-height:520px){#tutHud{top:56px;padding:6px 8px;width:min(520px,calc(100% - 120px))}#tutText{font-size:13px}#tutActions button{min-height:36px;padding:6px 10px}}"
  ].join("");
  document.head.appendChild(style);

  var hud = document.createElement("div");
  hud.id = "tutHud";
  hud.innerHTML = '<p id="tutStep"></p><p id="tutText"></p><p id="tutPrompt"></p><p id="tutNote" aria-live="polite"></p><div id="tutActions"><button type="button" id="tutSkip">Skip step</button><button type="button" id="tutRestart">Restart</button><button type="button" id="tutExit">Exit</button></div>';
  var done = document.createElement("div");
  done.id = "tutDone";
  done.innerHTML = '<div class="box"><h2>TUTORIAL COMPLETE</h2><p>You can practice those moves in a real fight.</p><div class="row"><button class="mbtn" type="button" id="tutStory">STORY MODE</button><button class="mbtn" type="button" id="tutCpu">FIGHT CPU</button><button class="mbtn" type="button" id="tutDoneExit">Exit</button></div></div>';
  document.body.appendChild(hud);
  document.body.appendChild(done);

  function game() { return window.__game; }

  function emptyInp() {
    return { left: false, right: false, up: false, down: false, punch: false, kick: false, block: false, special: false };
  }

  function detectDevice() {
    if (tut.deviceLock) return tut.device;
    if (document.body.classList.contains("touch") && tut.device !== "keys" && tut.device !== "pad") return "touch";
    return tut.device || "keys";
  }

  function promptFor(step) {
    var device = detectDevice();
    if (device === "touch") return "On-screen: " + step.touch.map(function (k) {
      return ({ left: "◀", right: "▶", up: "▲", down: "▼", punch: "P", kick: "K", block: "BLK", special: "SP" })[k] || k;
    }).join(step.touch.length > 1 && (step.id === "move" || step.id === "dumbbell") ? " or " : " then ");
    if (device === "pad") return "Gamepad: " + step.pad;
    return "Keyboard: " + step.keys;
  }

  function highlight(step) {
    document.querySelectorAll("#touch .btn.tut-hot").forEach(function (b) { b.classList.remove("tut-hot"); });
    if (!tut.on || detectDevice() !== "touch" || !step) return;
    step.touch.forEach(function (k) {
      var btn = document.querySelector('#touch .btn[data-k="' + k + '"]');
      if (btn) btn.classList.add("tut-hot");
    });
  }

  function paint() {
    if (!tut.on || tut.done) {
      hud.classList.remove("show");
      highlight(null);
      return;
    }
    var step = STEPS[tut.step];
    document.getElementById("tutStep").textContent = "TUTORIAL  " + (tut.step + 1) + " / " + STEPS.length;
    document.getElementById("tutText").textContent = step.text;
    document.getElementById("tutPrompt").textContent = promptFor(step);
    hud.classList.add("show");
    highlight(step);
  }

  function note(msg) {
    document.getElementById("tutNote").textContent = msg || "";
  }

  function prepareStep() {
    var g = game();
    var step = STEPS[tut.step];
    tut.misses = 0;
    tut.blockThrown = false;
    tut.blockWait = 0;
    tut.sawRun = false;
    tut.startX = g.P1.x;
    note("");
    if (step.id === "special") g.P1.meter = 100;
    if (step.id === "dumbbell" && g.spawnPower) {
      var away = g.P1.x <= g.P2.x ? g.P1.x - 120 : g.P1.x + 120;
      g.spawnPower(Math.max(120, Math.min(1160, away)));
    }
    if (step.id === "block") {
      g.P2.x = Math.min(g.P1.x + 150, 980);
    }
    paint();
  }

  function succeed() {
    if (tut.lock) return;
    tut.lock = true;
    note("Good.");
    tut.step += 1;
    if (tut.step >= STEPS.length) {
      tut.lock = false;
      finish();
      return;
    }
    var id = tut.run;
    setTimeout(function () {
      if (id !== tut.run) return;
      tut.lock = false;
      if (tut.on && !tut.done) { prepareStep(); watch(); }
    }, 450);
  }

  function miss() {
    tut.misses += 1;
    if (tut.misses >= 3) {
      var step = STEPS[tut.step];
      note("Hint: " + promptFor(step) + ". " + step.text);
    }
  }

  function finish() {
    tut.done = true;
    hud.classList.remove("show");
    highlight(null);
    done.classList.add("show");
  }

  function stopTutorial(showTitle) {
    tut.run += 1;
    tut.on = false;
    tut.done = false;
    tut.lock = false;
    tut.watching = false;
    window.__tutorial.on = false;
    hud.classList.remove("show");
    done.classList.remove("show");
    highlight(null);
    var g = game();
    if (g) {
      g.G.phase = "menu";
      g.G.winner = null;
      g.G.loser = null;
    }
    var overlay = document.getElementById("overlay");
    var end = document.getElementById("endBtns");
    if (end) end.classList.remove("show");
    if (showTitle && overlay) overlay.classList.remove("hide");
  }

  function startTutorial() {
    var g = game();
    if (!g) return;
    tut.run += 1;
    var id = tut.run;
    tut.on = true;
    tut.done = false;
    tut.step = 0;
    tut.lock = false;
    tut.watching = false;
    window.__tutorial.on = true;
    done.classList.remove("show");
    var overlay = document.getElementById("overlay");
    if (overlay) overlay.classList.add("hide");
    Promise.all([g.loadFighter("reta"), g.loadFighter("tessa")]).then(function () {
      if (id !== tut.run || !tut.on) return;
      g.start(true, "reta", "tessa");
      g.P2.cpu = true;
      waitFight(id);
    });
  }

  function waitFight(id) {
    var g = game();
    if (id !== tut.run || !tut.on) return;
    if (!g || g.G.phase !== "fight") { requestAnimationFrame(function () { waitFight(id); }); return; }
    g.P1.meter = 0;
    prepareStep();
    watch();
  }

  function watch() {
    var id = tut.run;
    tut.watching = true;
    if (!tut.on || tut.done) { tut.watching = false; return; }
    var g = game();
    if (!g) return;
    if (g.P1.hp < 1) g.P1.hp = 1;
    if (g.P2.hp < 1) { g.P2.hp = g.P2.maxHp; }
    if (g.G.timer < 20) g.G.timer = 60;
    if (g.G.phase !== "fight" && g.G.phase !== "intro") {
      g.G.phase = "fight";
      g.P1.hp = Math.max(1, g.P1.hp);
    }
    var step = STEPS[tut.step];
    var p = g.P1;
    if (p.state === "run") tut.sawRun = true;
    var ok = false;
    if (step.id === "move") ok = Math.abs(p.x - tut.startX) > 36 || p.state === "walk";
    else if (step.id === "jump") ok = p.state === "jump";
    else if (step.id === "crouch") ok = p.state === "crouch";
    else if (step.id === "punch") ok = p.state === "punch" && !p.dashAtk;
    else if (step.id === "kick") ok = p.state === "kick" && !p.dashAtk;
    else if (step.id === "block") ok = p.state === "blockstun";
    else if (step.id === "run") ok = p.state === "run";
    else if (step.id === "backdash") ok = p.state === "backdash";
    else if (step.id === "flykick") ok = p.state === "flykick";
    else if (step.id === "slide") ok = p.state === "slide";
    else if (step.id === "dashatk") ok = !!p.dashAtk && (p.state === "punch" || p.state === "kick");
    else if (step.id === "special") ok = p.state === "special";
    else if (step.id === "dumbbell") ok = p.boost > 0;
    if (id !== tut.run) { tut.watching = false; return; }
    if (ok) { tut.watching = false; succeed(); }
    else requestAnimationFrame(watch);
  }

  function dummy(f, o) {
    var inp = emptyInp();
    if (!tut.on || tut.done) return inp;
    var step = STEPS[tut.step];
    if (!step || step.id !== "block") return inp;
    var dx = o.x - f.x;
    var dist = Math.abs(dx);
    if (!tut.blockThrown) {
      tut.blockWait += 1;
      if (dist > 165) inp[dx > 0 ? "right" : "left"] = true;
      else if (tut.blockWait > 40) {
        inp.punch = true;
        tut.blockThrown = true;
        tut.blockAt = (game().G.frame || 0);
      }
    } else if ((game().G.frame || 0) - (tut.blockAt || 0) > 70 && o.state !== "blockstun" && o.state !== "block") {
      tut.blockThrown = false;
      tut.blockWait = 0;
      miss();
    }
    return inp;
  }

  window.__tutorial = { on: false, dummy: dummy, start: startTutorial, state: tut };

  function wireButton() {
    var row = document.querySelector("#overlay .row");
    if (!row || document.getElementById("btnTutorial")) return;
    var btn = document.createElement("button");
    btn.className = "mbtn";
    btn.id = "btnTutorial";
    btn.type = "button";
    btn.textContent = "TUTORIAL";
    var story = document.getElementById("btnStory");
    row.insertBefore(btn, story || row.firstChild);
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      startTutorial();
    });
  }

  document.getElementById("tutSkip").addEventListener("click", function () {
    if (!tut.on || tut.done) return;
    tut.step += 1;
    if (tut.step >= STEPS.length) finish();
    else prepareStep();
    if (tut.on && !tut.done && !tut.watching) watch();
  });
  document.getElementById("tutRestart").addEventListener("click", function () {
    if (!tut.on && !tut.done) return;
    startTutorial();
  });
  document.getElementById("tutExit").addEventListener("click", function () {
    if (!tut.on && !tut.done) return;
    stopTutorial(true);
  });
  document.getElementById("tutDoneExit").addEventListener("click", function () { stopTutorial(true); });
  document.getElementById("tutStory").addEventListener("click", function () {
    stopTutorial(true);
    var story = document.getElementById("btnStory");
    if (story) story.click();
  });
  document.getElementById("tutCpu").addEventListener("click", function () {
    stopTutorial(true);
    var cpu = document.getElementById("btnCpu");
    if (cpu) cpu.click();
  });

  addEventListener("keydown", function () { tut.device = "keys"; tut.deviceLock = false; if (tut.on) paint(); }, true);
  addEventListener("pointerdown", function (e) {
    if (e.pointerType === "touch") tut.device = "touch";
    if (tut.on) paint();
  }, true);
  addEventListener("gamepadconnected", function () { tut.device = "pad"; if (tut.on) paint(); });

  if (document.getElementById("btnStory")) wireButton();
  else document.addEventListener("DOMContentLoaded", function () { setTimeout(wireButton, 0); });
  setTimeout(wireButton, 50);
})();

/* Single-player story mode, registration gate, and in-game leaderboard.
   The fight engine, fullscreen, and sound stay as they are. */
(function () {
  var LADDER = ["deadpool", "wolverine", "enclo", "ghk-cu", "nad-max"];
  var HYPE = {
    reta: "Edges don't round off.",
    tessa: "Don't you messa with Tessa.",
    enclo: "The mustache enters the ring.",
    klowie: "Sealed with a wink.",
    selank: "Be still. Then strike.",
    semax: "Every move is calculated.",
    "nad-max": "Full throttle down the mountain.",
    "tan-man": "Everybody out of the pool.",
    wolverine: "Tape up. Let's go.",
    deadpool: "Somebody hit play.",
    "cjc-1295": "Built for the long haul.",
    "captain-stacked": "Stack 'em up.",
    ipamorelin: "Right on the beat.",
    "ghk-cu": "Powered all the way up.",
  };

  var story = {
    on: false,
    player: null,
    queue: [],
    stage: 0,
    score: 0,
    hits: 0,
    bestCombo: 0,
    kos: 0,
    stagesCleared: 0,
    eventMark: 0,
    awaiting: false,
  };

  function game() { return window.__game; }
  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var style = document.createElement("style");
  style.textContent = [
    "#storyGate,#storyIntro,#storyCard{position:fixed;inset:0;z-index:120000;display:none;align-items:center;justify-content:center;padding:18px;background:#060b1c;color:#fff;font-family:Impact,'Arial Black',system-ui,sans-serif;text-align:center}",
    "#storyGate{overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y}",
    "#storyGate.show,#storyIntro.show,#storyCard.show{display:flex}",
    ".story-box{width:min(560px,100%);max-height:calc(100dvh - 16px);overflow:auto;touch-action:pan-y;background:#0b1430;border:3px solid #f2c14e;border-radius:16px;padding:18px 16px 16px;box-shadow:0 0 0 4px #14224d}",
    ".story-box h2{margin:0 0 6px;color:#f2c14e;letter-spacing:2px;font-size:clamp(26px,6vw,40px)}",
    ".story-box p{margin:0 0 10px;font-family:system-ui,sans-serif;font-size:14px;line-height:1.4;color:#d5deea}",
    ".story-box label{display:block;text-align:left;font-family:system-ui,sans-serif;font-size:12px;letter-spacing:1px;color:#f2c14e;margin:8px 0 4px}",
    ".story-box input{width:100%;box-sizing:border-box;min-height:48px;padding:12px 14px;border-radius:10px;border:2px solid #2c3d7a;background:#060b1c;color:#fff;font:16px/1.2 system-ui,sans-serif}",
    ".story-box label.story-consent{display:flex;gap:10px;align-items:flex-start;margin:10px 0 0;letter-spacing:0;text-transform:none;color:#d5deea;font-size:13px;line-height:1.35;font-weight:400}",
    ".story-box label.story-consent input{width:22px;height:22px;min-height:22px;margin:1px 0 0;padding:0;flex:none;accent-color:#f2c14e}",
    ".story-legal{margin:8px 0 0;font-family:system-ui,sans-serif;font-size:12px;line-height:1.35;color:#9fdcff}",
    ".story-legal a{color:#f2c14e}",
    ".story-actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px}",
    ".story-actions .mbtn,.board-list .mbtn{min-height:48px;padding:12px 18px;font-size:17px;font-weight:700;box-sizing:border-box}",
    "@media (orientation:landscape) and (max-height:500px){#storyGate,#storyIntro,#storyCard{align-items:flex-start;padding:6px}.story-box{padding:8px 10px 10px}.story-box h2{font-size:20px;margin:0 0 2px}.story-box p{font-size:12px;line-height:1.25;margin:0 0 4px}.story-box label{margin:4px 0 2px}.story-box label.story-consent{margin-top:6px}.story-box input{min-height:48px;padding:10px 12px}.story-box label.story-consent input{min-height:22px;padding:0}.story-legal{margin-top:4px}.story-actions{margin-top:6px}.story-actions .mbtn,.board-list .mbtn{min-height:48px;padding:10px 16px;font-size:16px}}",
    "@media (orientation:portrait) and (max-width:500px){#storyGate{align-items:flex-start;padding:8px 10px 12px}.story-box{max-height:calc(100% - 8px)}}",
    "@media (orientation:portrait) and (max-height:560px){#storyGate{padding:8px}#storyGate .story-box{padding:10px 12px 12px}#storyGate .story-box h2{font-size:22px;margin:0 0 4px}#storyGate .story-box p{font-size:12px;line-height:1.3;margin:0 0 6px}#storyGate .story-box label{margin:6px 0 3px}#storyGate .story-box input{min-height:44px;padding:8px 12px}#storyGate .story-actions{margin-top:8px}}",
    ".story-note{position:relative;z-index:2;margin-top:0;padding-top:6px;background:#0b1430;font-family:system-ui,sans-serif;font-size:13px;line-height:1.35;color:#f2c14e;min-height:1.2em}",
    ".story-port{width:140px;height:160px;margin:8px auto;object-fit:contain;image-rendering:auto;background:#14224d;border-radius:12px;border:2px solid #f2c14e}",
    ".story-hype{font-size:clamp(16px,3vw,22px);color:#fff}",
    "#storyHud{display:none;position:fixed;top:8px;left:8px;z-index:30;padding:6px 10px;border-radius:10px;border:2px solid #f2c14e;background:rgba(6,11,28,.88);color:#f2c14e;font:14px system-ui,sans-serif}",
    "#storyHud.show{display:block}",
    ".board-list{list-style:none;margin:8px 0 0;padding:0;text-align:left;max-height:42vh;overflow:auto}",
    ".board-list li{display:flex;justify-content:space-between;gap:8px;padding:7px 8px;border-bottom:1px solid #1d2a5a;font-family:system-ui,sans-serif;font-size:14px}",
    ".board-list li.is-winner{background:#2a2208;border:1px solid #f2c14e;border-radius:8px;margin-bottom:6px}",
    ".arcade-crown{display:inline-block;margin-right:6px;padding:1px 6px;border-radius:999px;background:#f2c14e;color:#0b1430;font-size:11px;letter-spacing:.4px}",
    "#btn2p:disabled{opacity:.55;cursor:not-allowed}",
    "#storySwitch{font-family:system-ui,sans-serif;font-size:12px;color:#9fdcff;background:none;border:0;text-decoration:underline;cursor:pointer}",
    "#storyCard .board-list{max-height:198px}",
    "@media (orientation:landscape) and (max-height:500px){#storyCard .board-list{max-height:132px}}",
    "#storyPick{position:fixed;inset:0;z-index:120010;display:none;flex-direction:column;align-items:center;justify-content:flex-start;gap:6px;padding:8px 10px 14px;background:radial-gradient(ellipse at 50% 30%,#1b2c63 0%,#0b1430 55%,#04081a 100%);color:#fff;font-family:Impact,'Arial Black',system-ui,sans-serif;text-align:center;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;box-sizing:border-box}",
    "#storyPick.show{display:flex}",
    "#storyPick h2{margin:0;color:#f2c14e;letter-spacing:2px;font-size:clamp(20px,4.4vw,42px);text-shadow:0 3px 0 #000}",
    "#storyPickSub{margin:0;font-family:system-ui,sans-serif;font-size:clamp(12px,1.6vw,15px);color:#c9d3f0}",
    "#storyPickStage{display:flex;align-items:center;justify-content:center;gap:10px;width:min(720px,100%)}",
    "#storyPickPrev,#storyPickNext{flex:0 0 auto;min-width:56px;min-height:56px;padding:8px 12px;font-size:28px;line-height:1}",
    "#storyPickCard{flex:1 1 auto;max-width:340px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px;border-radius:14px;background:rgba(6,11,28,.6);border:3px solid #3fa9ff}",
    "#storyPickArt{height:clamp(100px,22vh,220px);width:100%;display:flex;align-items:flex-end;justify-content:center}",
    "#storyPickArt img{max-height:100%;max-width:100%;filter:drop-shadow(0 6px 10px rgba(0,0,0,.6))}",
    "#storyPickName{font-size:clamp(16px,2.4vw,28px);color:#fff}",
    "#storyPickSpecial{font-size:clamp(12px,1.5vw,16px);color:#f2c14e;min-height:1.1em}",
    "#storyPickBars{width:100%;display:flex;flex-direction:column;gap:3px;font-family:system-ui,sans-serif;font-size:11px;color:#9fb0e0}",
    "#storyPickBars div{display:flex;align-items:center;gap:6px}",
    "#storyPickBars b{width:32px;text-align:right}",
    "#storyPickBars i{flex:1;height:8px;background:#14224d;border-radius:4px;overflow:hidden}",
    "#storyPickBars u{display:block;height:100%;background:#f2c14e;width:50%}",
    "#storyPickGrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;width:min(560px,100%)}",
    "#storyPickGrid button{position:relative;aspect-ratio:1;padding:0;border:3px solid #26356c;border-radius:10px;background:linear-gradient(#1b2c63,#0b1430);overflow:hidden;cursor:pointer}",
    "#storyPickGrid button img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
    "#storyPickGrid button span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}",
    "#storyPickGrid button.cur{border-color:#3fa9ff;box-shadow:0 0 0 2px #3fa9ff}",
    "#storyPickActions{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}",
    "#storyPickActions .mbtn{min-height:48px;min-width:120px;padding:12px 18px;font-size:17px;font-weight:700}",
    "#storyPickLive{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}",
    "@media (orientation:portrait){#storyPickGrid{grid-template-columns:repeat(7,minmax(0,1fr));width:min(420px,100%)}#storyPickArt{height:clamp(88px,16vh,160px)}#storyPickPrev,#storyPickNext{min-width:48px;min-height:48px}#storyPickCard{padding:6px}}",
    "@media (orientation:landscape) and (max-height:520px){#storyPick{gap:3px;padding:4px 8px}#storyPick h2{font-size:20px}#storyPickSub{font-size:12px}#storyPickArt{height:22vh}#storyPickGrid{grid-template-columns:repeat(14,minmax(28px,1fr));width:min(760px,100%);gap:3px}#storyPickBars{font-size:10px}#storyPickPrev,#storyPickNext{min-width:44px;min-height:44px;font-size:20px}#storyPickActions .mbtn{min-height:40px;padding:8px 14px}}",
    "@media (max-height:640px){#storyPickArt{height:clamp(80px,18vh,150px)}#storyPickGrid{width:min(520px,100%)}}",
  ].join("");
  document.head.appendChild(style);

  var gate = el('<div id="storyGate" role="dialog" aria-labelledby="storyGateTitle"><form class="story-box" id="storyForm"><h2 id="storyGateTitle">PLAYER CHECK-IN</h2><p>Enter your email. First time, pick a username — that name is tied to your email and shown on the leaderboard.</p><label for="storyEmail">Email</label><input id="storyEmail" name="email" type="email" autocomplete="email" maxlength="120" required><label for="storyName">Username</label><input id="storyName" name="name" autocomplete="nickname" maxlength="40" placeholder="First time only"><p class="story-note" id="storyNameError" hidden></p><label class="story-consent" for="storyPromo"><input id="storyPromo" name="promo" type="checkbox"><span>Send me Stacked Biologics updates, drops, and promos (unsubscribe anytime)</span></label><p class="story-legal">By playing, you agree to the <a id="storyRules" href="../arcade.html#rules" target="_top">giveaway status</a>. The giveaway is not open yet.</p><p class="story-note" id="storyGateNote"></p><div class="story-actions"><button class="mbtn" type="submit">ENTER</button></div></form></div>');
  var intro = el('<div id="storyIntro" role="dialog" aria-labelledby="storyIntroTitle"><div class="story-box"><p id="storyStage"></p><h2 id="storyIntroTitle">VS</h2><img class="story-port" id="storyPort" alt=""><p class="story-hype" id="storyHype"></p><div class="story-actions"><button class="mbtn" type="button" id="storyFight">FIGHT</button></div></div></div>');
  var card = el('<div id="storyCard" role="dialog" aria-labelledby="storyCardTitle"><div class="story-box"><h2 id="storyCardTitle">STORY</h2><p id="storyCardBody"></p><ol class="board-list" id="storyBoard"></ol><p class="story-note" id="storyCardNote"></p><div class="story-actions"><button class="mbtn" type="button" id="storyNext">NEXT</button><button class="mbtn" type="button" id="storyMenu">TITLE</button></div></div></div>');
  var hud = el('<div id="storyHud"></div>');
  var pick = el('<div id="storyPick" role="dialog" aria-modal="true" aria-labelledby="storyPickTitle"><h2 id="storyPickTitle">CHOOSE YOUR FIGHTER</h2><p id="storyPickSub"></p><div id="storyPickStage"><button class="mbtn" type="button" id="storyPickPrev" aria-label="Previous fighter">‹</button><div id="storyPickCard"><div id="storyPickArt"><img id="storyPickImg" alt="" draggable="false"></div><div id="storyPickName"></div><div id="storyPickSpecial"></div><div id="storyPickBars" aria-hidden="true"><div><b>HP</b><i><u id="storyPickHp"></u></i></div><div><b>POW</b><i><u id="storyPickPow"></u></i></div><div><b>SPD</b><i><u id="storyPickSpd"></u></i></div></div></div><button class="mbtn" type="button" id="storyPickNext" aria-label="Next fighter">›</button></div><div id="storyPickGrid" role="listbox" aria-label="Fighter portraits"></div><div id="storyPickActions"><button class="mbtn" type="button" id="storyPickBack">BACK</button><button class="mbtn" type="button" id="storyPickChoose">CHOOSE</button></div><p id="storyPickLive" aria-live="polite"></p></div>');
  document.body.appendChild(gate);
  document.body.appendChild(intro);
  document.body.appendChild(card);
  document.body.appendChild(hud);
  document.body.appendChild(pick);

  function toast(msg) {
    var note = document.getElementById("storyGateNote");
    note.textContent = msg;
  }

  var checkedIn = false;
  var promoTouched = false;

  function signedIn() { return window.SBArcade && SBArcade.player(); }

  var OFFLINE_KEY = "sb-arcade-offline-players";
  function offlinePlayers() {
    try {
      var parsed = JSON.parse(localStorage.getItem(OFFLINE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function findOfflinePlayer(email) {
    var list = offlinePlayers();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && SBArcade.sameEmail(list[i].email, email)) return list[i];
    }
    return null;
  }
  function rememberOfflineEmail(email, name, high) {
    var list = offlinePlayers().filter(function (row) {
      return row && !SBArcade.sameEmail(row.email, email);
    });
    list.push({
      email: String(email || "").trim().toLowerCase().slice(0, 120),
      name: String(name || "").slice(0, 40),
      high_score: Number(high || 0)
    });
    if (list.length > 40) list = list.slice(list.length - 40);
    try { localStorage.setItem(OFFLINE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function prefillGate() {
    var who = signedIn();
    if (!who) return;
    var email = document.getElementById("storyEmail");
    var name = document.getElementById("storyName");
    var promo = document.getElementById("storyPromo");
    if (email && !email.value) email.value = who.email || "";
    if (name && !name.value) name.value = who.name || "";
    if (promo && !promoTouched && who.email) promo.checked = !!who.marketing_opt_in;
  }

  function resetGate() {
    var email = document.getElementById("storyEmail");
    var name = document.getElementById("storyName");
    var promo = document.getElementById("storyPromo");
    if (email) email.value = "";
    if (name) name.value = "";
    if (promo) promo.checked = false;
    promoTouched = false;
  }

  function requirePlayer(then) {
    if (checkedIn && signedIn()) { then(); return; }
    prefillGate();
    document.getElementById("storyGateNote").textContent = "";
    clearNameError();
    gate.classList.add("show");
    var email = document.getElementById("storyEmail");
    if (email) email.focus();
    gate._after = then;
  }

  function openRegisterGate() {
    prefillGate();
    document.getElementById("storyGateNote").textContent = "";
    clearNameError();
    gate.classList.add("show");
    var email = document.getElementById("storyEmail");
    if (email) email.focus();
  }
  window.addEventListener("message", function (e) {
    if (!e.data || e.data.type !== "sb-arcade-register") return;
    openRegisterGate();
  });
  if (location.hash === "#register") openRegisterGate();

  function clearNameError() {
    var nameError = document.getElementById("storyNameError");
    if (!nameError) return;
    nameError.textContent = "";
    nameError.hidden = true;
  }
  document.getElementById("storyName").addEventListener("input", clearNameError);
  document.getElementById("storyPromo").addEventListener("change", function () { promoTouched = true; });
  document.getElementById("storyEmail").addEventListener("change", function () {
    var who = signedIn();
    if (!who || !SBArcade.sameEmail(who.email, this.value)) return;
    var name = document.getElementById("storyName");
    if (name && !name.value) name.value = who.name || "";
    if (!promoTouched) document.getElementById("storyPromo").checked = !!who.marketing_opt_in;
  });
  document.getElementById("storyRules").addEventListener("click", function (e) {
    try {
      if (window.parent && window.parent !== window) {
        e.preventDefault();
        window.parent.postMessage({ type: "sb-arcade-rules" }, "*");
      }
    } catch (err) {}
  });

  document.getElementById("storyForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var nameInput = document.getElementById("storyName");
    var emailInput = document.getElementById("storyEmail");
    var promo = document.getElementById("storyPromo");
    var name = nameInput.value.trim();
    var email = emailInput.value.trim();
    var note = document.getElementById("storyGateNote");
    var button = e.target.querySelector("button[type=submit]");
    if (!email) {
      note.textContent = "Enter your email.";
      emailInput.focus();
      return;
    }
    var local = signedIn();
    var offlineKnown = findOfflinePlayer(email);
    var knownLocal = !!(local && SBArcade.sameEmail(local.email, email)) || !!offlineKnown;
    var extra = {};
    var sendChoice = promoTouched || knownLocal;
    if (sendChoice) extra.marketing_opt_in = !!promo.checked;
    note.textContent = "Checking you in…";
    clearNameError();
    if (button) button.disabled = true;
    SBArcade.register(name, email, extra).then(function (res) {
      if (res && res.needs_username) {
        var nameError = document.getElementById("storyNameError");
        var blocked = res.error || "Pick a username for the leaderboard. It stays tied to this email.";
        if (nameError) {
          nameError.hidden = false;
          nameError.textContent = blocked;
        }
        note.textContent = "";
        nameInput.focus();
        if (button) button.disabled = false;
        return;
      }
      if (!res.ok || !res.token) {
        if (res.offline || res.status === 404 || res.status === 502 || res.status === 503) {
          var offlineName = (name || (local && SBArcade.sameEmail(local.email, email) ? local.name : "") || (offlineKnown && offlineKnown.name) || SBArcade.usernameFromEmail(email)).slice(0, 40);
          var offlineHigh = (local && SBArcade.sameEmail(local.email, email) ? local.high_score : 0) || (offlineKnown && offlineKnown.high_score) || 0;
          SBArcade.savePlayer({
            token: "local-play",
            name: offlineName,
            email: email.slice(0, 120),
            high_score: offlineHigh,
            marketing_opt_in: !!promo.checked,
          });
          rememberOfflineEmail(email, offlineName, offlineHigh);
          if (!knownLocal) SBArcade.notifyRegistration(offlineName, email, promo.checked ? "yes" : "no");
          if (button) button.disabled = false;
          var offlineNote = "Local play is unlocked. The live leaderboard syncs once the server is connected.";
          if (!name && !knownLocal) offlineNote = "Username started from your email. Switch player if you want a different one. " + offlineNote;
          enterAfterRegister(offlineNote);
          return;
        }
        note.textContent = res.error || "Could not check in.";
        if (button) button.disabled = false;
        return;
      }
      var username = res.name || name || (knownLocal ? local.name : "") || SBArcade.usernameFromEmail(email);
      var opted = sendChoice ? !!promo.checked : !!res.marketing_opt_in;
      SBArcade.savePlayer({
        token: res.token,
        name: username,
        email: email,
        high_score: res.high_score != null ? res.high_score : (knownLocal ? local.high_score : 0),
        marketing_opt_in: opted,
      });
      var optLabel = !sendChoice && res.returning ? "unchanged" : (opted ? "yes" : "no");
      if (!res.returning) SBArcade.notifyRegistration(username, email, optLabel);
      if (nameInput && !nameInput.value) nameInput.value = username;
      if (button) button.disabled = false;
      enterAfterRegister("");
    }).catch(function () {
      note.textContent = "Could not check in. Try again.";
      if (button) button.disabled = false;
    });
  });

  function enterAfterRegister(noteText) {
    checkedIn = true;
    gate.classList.remove("show");
    paintPlayer();
    var next = gate._after;
    gate._after = null;
    var tries = 0;
    function go() {
      var g = game();
      if ((!g || !g.ROSTER) && tries++ < 80) { setTimeout(go, 50); return; }
      if (g && g.ROSTER) {
        if (next) next();
        else openStoryPicker();
      }
      if (noteText) {
        var cardNote = document.getElementById("storyCardNote");
        if (cardNote) cardNote.textContent = noteText;
      }
    }
    go();
  }

  function paintPlayer() {
    var who = signedIn();
    var hudName = document.getElementById("storyPlayerLine");
    if (hudName) hudName.textContent = who ? who.name : "";
  }

  var BOSS = "captain-stacked";

  function opponents(playerKey) {
    var roster = (game().ROSTER || []).slice();
    var first = LADDER.filter(function (k) { return k !== playerKey && k !== BOSS && roster.indexOf(k) >= 0; });
    var rest = roster.filter(function (k) { return k !== playerKey && k !== BOSS && first.indexOf(k) < 0; });
    var list = first.concat(rest);
    // A Captain Stacked player still faces the boss last. Drop the last earlier rival so the run stays at 13 fights.
    if (playerKey === BOSS && list.length > 12) list = list.slice(0, 12);
    list.push(BOSS);
    return list;
  }

  function portrait(key) {
    var img = document.getElementById("storyPort");
    var sheet = game().IMG && game().IMG[key + "-idle"];
    if (sheet && sheet.src) { img.src = sheet.src; img.alt = game().CHAR[key].name; }
    else { img.removeAttribute("src"); img.alt = ""; }
  }

  function showIntro() {
    var g = game();
    var opp = story.queue[0];
    var c = g.CHAR[opp];
    beginMatch.started = false;
    var bossFight = opp === BOSS;
    document.getElementById("storyStage").textContent = (bossFight ? "FINAL BOSS · " : "") + "STAGE " + (story.stage + 1) + " / " + (story.stage + story.queue.length);
    document.getElementById("storyIntroTitle").textContent = c.name;
    document.getElementById("storyHype").textContent = bossFight ? "Stack 'em up. The last block is mine." : (HYPE[opp] || c.shout || "Fight!");
    intro.classList.add("show");
    g.loadFighter(opp).then(function () { portrait(opp); }).catch(function () { portrait(opp); });
    clearTimeout(showIntro.t);
    showIntro.t = setTimeout(beginMatch, 4200);
  }

  function beginMatch() {
    if (beginMatch.started) return;
    beginMatch.started = true;
    clearTimeout(showIntro.t);
    intro.classList.remove("show");
    var g = game();
    var opp = story.queue[0];
    var stages = g.STAGES || [];
    var stageId = stages.length ? stages[story.stage % stages.length].id : null;
    story.awaiting = false;
    story.eventMark = g.G.frame;
    Promise.all([
      g.loadFighter(story.player),
      g.loadFighter(opp),
    ]).then(function () {
      if (stageId) g.setStage(stageId);
      g.start(true, story.player, opp);
      hud.classList.add("show");
      paintHud();
    }).catch(function () {
      card.classList.add("show");
      document.getElementById("storyCardTitle").textContent = "COULD NOT LOAD";
      document.getElementById("storyCardBody").textContent = "The fighter art did not load. Head back to the title and try again.";
      document.getElementById("storyNext").hidden = true;
    });
  }

  document.getElementById("storyFight").addEventListener("click", function () {
    story.awaiting = true;
    beginMatch();
  });

  function paintHud() {
    hud.textContent = "STORY  " + story.score.toLocaleString() + "   STAGE " + (story.stage + 1);
  }

  function hitsSince(frame, playerKey) {
    var events = game().G.events || [];
    var hits = 0;
    var streak = 0;
    var best = 0;
    var bonus = 0;
    events.forEach(function (ev) {
      if (!ev || ev.frame < frame || ev.type !== "hit") return;
      if (ev.by === playerKey && !ev.blocked) {
        hits++;
        streak++;
        if (streak > best) best = streak;
        bonus += 100 + (streak > 1 ? 50 * (streak - 1) : 0);
      } else if (ev.on === playerKey && !ev.blocked) {
        streak = 0;
      }
    });
    return { hits: hits, best: best, points: bonus };
  }

  function onMatchDone() {
    var g = game();
    var G = g.G;
    var end = document.getElementById("endBtns");
    if (end) end.classList.remove("show");
    var won = G.winner && G.winner.side === 0;
    var pack = hitsSince(story.eventMark, story.player);
    story.hits += pack.hits;
    if (pack.best > story.bestCombo) story.bestCombo = pack.best;
    var gain = pack.points;
    var lines = [pack.hits + " hits"];
    if (pack.best > 1) lines.push("best combo " + pack.best);
    if (won) {
      story.kos += 1;
      story.stagesCleared += 1;
      var P1 = g.P1;
      var health = Math.round((P1.hp / Math.max(1, P1.maxHp)) * 2000);
      var time = Math.max(0, G.timer) * 40;
      gain += 5000 + 2500 + health + time;
      lines.push("KO 5000", "stage clear 2500", "health " + health, "time " + time);
      story.queue.shift();
      story.stage += 1;
    }
    story.score += gain;
    paintHud();
    if (won && !story.queue.length) {
      story.score += 10000;
      lines.push("championship 10000");
      finishRun(true, lines, gain + 10000);
      return;
    }
    if (!won) {
      finishRun(false, lines, gain);
      return;
    }
    document.getElementById("storyCardTitle").textContent = "STAGE CLEAR";
    document.getElementById("storyCardBody").textContent = lines.join(" · ") + "  ·  +" + gain.toLocaleString() + "  ·  total " + story.score.toLocaleString();
    document.getElementById("storyBoard").innerHTML = "";
    document.getElementById("storyNext").hidden = false;
    document.getElementById("storyNext").textContent = "NEXT FIGHT";
    document.getElementById("storyCardNote").textContent = "";
    card.classList.add("show");
  }

  function rememberLocalScore(who, total) {
    var high = Math.max(Number(who.high_score) || 0, total);
    SBArcade.savePlayer({
      token: who.token,
      name: who.name,
      email: who.email || "",
      high_score: high,
      marketing_opt_in: !!who.marketing_opt_in,
    });
  }

  function mailOfflineScore(who, total, fighter) {
    SBArcade.notifyScore({
      name: who.name,
      email: who.email || "",
      score: total,
      fighter: fighter,
      stages: story.stagesCleared,
      runId: story.runId || "",
    });
  }

  function finishRun(cleared, lines, lastGain) {
    hud.classList.remove("show");
    story.on = false;
    var total = story.score;
    document.getElementById("storyCardTitle").textContent = cleared ? "CHAMPION" : "GAME OVER";
    var stageWord = story.stagesCleared === 1 ? "stage" : "stages";
    document.getElementById("storyCardBody").textContent = (cleared ? "All stages cleared. " : "Run over. ") + story.stagesCleared + " " + stageWord + " · " + story.hits + " hits · best combo " + story.bestCombo + " · score " + total.toLocaleString();
    document.getElementById("storyNext").hidden = true;
    document.getElementById("storyCardNote").textContent = "Sending your score…";
    card.classList.add("show");
    var who = signedIn();
    var fighter = game().CHAR[story.player] ? game().CHAR[story.player].name : "";
    if (!who) {
      document.getElementById("storyCardNote").textContent = "Check in with your email to put this score on the board.";
      return;
    }
    function showScore(res, token, name, email) {
      var note = document.getElementById("storyCardNote");
      if (!res.ok) {
        var dropped = res.offline || res.status === 404 || res.status === 502 || res.status === 503;
        note.textContent = dropped
          ? "Saved on this device. The live leaderboard syncs once the server is connected."
          : (res.error || "That score could not be saved.");
        loadBoard(document.getElementById("storyBoard"));
        return;
      }
      SBArcade.savePlayer({ token: token, name: name, email: email, high_score: res.high_score, marketing_opt_in: !!who.marketing_opt_in });
      if (res.rank) note.textContent = res.improved ? "New high score. Rank #" + res.rank + "." : "Best score stays " + Number(res.high_score).toLocaleString() + ". Rank #" + res.rank + ".";
      else note.textContent = "Score saved. A score above zero is needed to rank on the board.";
      loadBoard(document.getElementById("storyBoard"));
    }
    function postScore() {
      var localRun = story.runLocal || !story.runId || String(story.runId).indexOf("local-") === 0 || who.token === "local-play";
      if (localRun) {
        rememberLocalScore(who, total);
        mailOfflineScore(who, total, fighter);
        document.getElementById("storyCardNote").textContent = "Saved on this device. The live leaderboard syncs once the server is connected.";
        loadBoard(document.getElementById("storyBoard"));
        return;
      }
      SBArcade.submitScore(who.token, total, fighter, story.stagesCleared, story.runId).then(function (res) {
        var dropped = !res.ok && (res.offline || res.status === 404 || res.status === 502 || res.status === 503);
        if (dropped) {
          rememberLocalScore(who, total);
          mailOfflineScore(who, total, fighter);
        }
        showScore(res, who.token, who.name, who.email || "");
      });
    }
    var pending = story.runPromise || Promise.resolve();
    var timed = new Promise(function (resolve) { setTimeout(resolve, 8000); });
    Promise.race([pending, timed]).then(postScore);
  }

  function loadBoard(list) {
    list.innerHTML = "";
    SBArcade.leaderboard().then(function (data) {
      if (!data.ok) {
        var li = document.createElement("li");
        li.textContent = data.offline || !data.error
          ? "The live leaderboard syncs once the server is connected."
          : data.error;
        list.appendChild(li);
        return;
      }
      (data.players || []).forEach(function (row) {
        var item = document.createElement("li");
        if (row.is_current_winner) item.className = "is-winner";
        item.innerHTML = (row.is_current_winner ? '<span class="arcade-crown">Current Winner</span>' : "") +
          "<b>#" + row.rank + " " + esc(row.name) + "</b><span>" + Number(row.high_score).toLocaleString() + "</span>";
        list.appendChild(item);
      });
      if (!(data.players || []).length) {
        var empty = document.createElement("li");
        empty.textContent = "No scores on the board yet.";
        list.appendChild(empty);
      }
    });
  }

  document.getElementById("storyNext").addEventListener("click", function () {
    card.classList.remove("show");
    if (story.queue.length) showIntro();
  });
  document.getElementById("storyMenu").addEventListener("click", function () {
    card.classList.remove("show");
    intro.classList.remove("show");
    hud.classList.remove("show");
    closeStoryPicker(false);
    story.on = false;
    var g = game();
    g.G.phase = "menu";
    var overlay = document.getElementById("overlay");
    if (overlay) overlay.classList.remove("hide");
    var end = document.getElementById("endBtns");
    if (end) end.classList.remove("show");
  });

  var pickState = { open: false, index: 0, keys: [] };

  function sprSrc(name) {
    return (window.SPRITES_INLINE && window.SPRITES_INLINE[name]) || ("sprites/" + name + ".webp");
  }

  function preloadFighter(key) {
    if (!key) return;
    ["idle", "portrait"].forEach(function (pose) {
      var img = new Image();
      img.src = sprSrc(key + "-" + pose);
    });
  }

  function barWidth(value) {
    var n = Math.max(0.06, Math.min(1, value));
    return Math.round(n * 100) + "%";
  }

  function paintStoryPick() {
    var g = game();
    var key = pickState.keys[pickState.index];
    var c = g.CHAR[key];
    var img = document.getElementById("storyPickImg");
    img.src = sprSrc(key + "-idle");
    img.alt = c.name + ", full body";
    document.getElementById("storyPickName").textContent = c.name;
    document.getElementById("storyPickSpecial").textContent = c.special;
    document.getElementById("storyPickHp").style.width = barWidth((c.st.hp - 850) / 320);
    document.getElementById("storyPickPow").style.width = barWidth((c.st.pow - 0.9) / 0.18);
    document.getElementById("storyPickSpd").style.width = barWidth((c.st.spd - 0.78) / 0.38);
    document.getElementById("storyPickLive").textContent = c.name + ", special " + c.special;
    var buttons = document.querySelectorAll("#storyPickGrid button");
    for (var i = 0; i < buttons.length; i++) {
      var on = i === pickState.index;
      buttons[i].classList.toggle("cur", on);
      buttons[i].setAttribute("aria-selected", on ? "true" : "false");
    }
    var n = pickState.keys.length;
    preloadFighter(pickState.keys[(pickState.index + 1) % n]);
    preloadFighter(pickState.keys[(pickState.index - 1 + n) % n]);
    preloadFighter(key);
  }

  function moveStoryPick(delta) {
    if (!pickState.open || !pickState.keys.length) return;
    var n = pickState.keys.length;
    pickState.index = (pickState.index + delta + n) % n;
    paintStoryPick();
  }

  function showStoryPickKey(key) {
    var i = pickState.keys.indexOf(key);
    if (i < 0) return;
    pickState.index = i;
    paintStoryPick();
  }

  function closeStoryPicker(toTitle) {
    pickState.open = false;
    pick.classList.remove("show");
    if (window.__storyPick) window.__storyPick.open = false;
    if (toTitle) {
      var overlay = document.getElementById("overlay");
      if (overlay) overlay.classList.remove("hide");
    }
  }

  function chooseStoryFighter() {
    if (!pickState.open) return;
    var key = pickState.keys[pickState.index];
    closeStoryPicker(false);
    startStory(key);
  }

  function storyPickKey(code) {
    if (!pickState.open) return;
    if (code === "ArrowLeft" || code === "KeyA") moveStoryPick(-1);
    else if (code === "ArrowRight" || code === "KeyD") moveStoryPick(1);
    else if (code === "Enter" || code === "NumpadEnter" || code === "Space" || code === "KeyJ") chooseStoryFighter();
    else if (code === "Escape" || code === "Backspace" || code === "KeyK") closeStoryPicker(true);
  }

  window.__storyApi = {
    opponents: opponents,
    showIntro: showIntro,
    story: story
  };
  window.__storyPick = {
    open: false,
    key: storyPickKey,
    pad: function (ev) {
      if (ev === "left") moveStoryPick(-1);
      else if (ev === "right") moveStoryPick(1);
      else if (ev === "a" || ev === "start") chooseStoryFighter();
      else if (ev === "b" || ev === "back") closeStoryPicker(true);
    }
  };

  function openStoryPicker() {
    var g = game();
    pickState.keys = (g.ROSTER || []).slice();
    pickState.index = Math.max(0, pickState.keys.indexOf("reta"));
    pickState.open = true;
    window.__storyPick.open = true;
    card.classList.remove("show");
    var overlay = document.getElementById("overlay");
    if (overlay) overlay.classList.add("hide");
    document.getElementById("storyPickSub").textContent = "Story mode runs the full ladder: " + Math.max(0, pickState.keys.length - 1) + " rivals, one after another.";
    var grid = document.getElementById("storyPickGrid");
    grid.innerHTML = "";
    pickState.keys.forEach(function (k, i) {
      var c = g.CHAR[k];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-label", c.name);
      btn.dataset.key = k;
      var img = document.createElement("img");
      img.src = sprSrc(k + "-portrait");
      img.alt = "";
      img.draggable = false;
      var label = document.createElement("span");
      label.textContent = c.name;
      btn.appendChild(img);
      btn.appendChild(label);
      btn.addEventListener("click", function () { showStoryPickKey(k); });
      grid.appendChild(btn);
      preloadFighter(k);
    });
    pick.classList.add("show");
    paintStoryPick();
    document.getElementById("storyPick").scrollTop = 0;
    document.getElementById("storyPickChoose").focus({ preventScroll: true });
  }

  document.getElementById("storyPickPrev").addEventListener("click", function () { moveStoryPick(-1); });
  document.getElementById("storyPickNext").addEventListener("click", function () { moveStoryPick(1); });
  document.getElementById("storyPickChoose").addEventListener("click", function () { chooseStoryFighter(); });
  document.getElementById("storyPickBack").addEventListener("click", function () { closeStoryPicker(true); });
  (function bindSwipe() {
    var startX = 0;
    var startY = 0;
    var stage = document.getElementById("storyPickStage");
    stage.addEventListener("pointerdown", function (e) {
      startX = e.clientX;
      startY = e.clientY;
    });
    stage.addEventListener("pointerup", function (e) {
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      moveStoryPick(dx < 0 ? 1 : -1);
    });
  })();

  function beginRun() {
    story.runId = "local-" + Date.now().toString(36) + Math.random().toString(16).slice(2);
    story.runLocal = true;
    story.runPromise = null;
    var who = signedIn();
    if (!who || !who.token || who.token === "local-play" || !SBArcade.startRun) return;
    story.runPromise = SBArcade.startRun(who.token).then(function (res) {
      if (res && res.ok && res.run_id) {
        story.runId = res.run_id;
        story.runLocal = false;
      }
    });
  }

  function startStory(key) {
    card.classList.remove("show");
    story.on = true;
    story.player = key;
    story.queue = opponents(key);
    story.stage = 0;
    story.score = 0;
    story.hits = 0;
    story.bestCombo = 0;
    story.kos = 0;
    story.stagesCleared = 0;
    story.awaiting = false;
    beginMatch.started = false;
    beginRun();
    showIntro();
  }

  function watch() {
    var g = game();
    if (!g) { requestAnimationFrame(watch); return; }
    if (story.on && g.G.phase === "done" && !watch.seen) {
      watch.seen = true;
      onMatchDone();
    }
    if (g.G.phase !== "done") watch.seen = false;
    requestAnimationFrame(watch);
  }

  function wire() {
    var cpu = document.getElementById("btnCpu");
    var two = document.getElementById("btn2p");
    var row = cpu && cpu.parentElement;
    if (row && !document.getElementById("btnStory")) {
      var storyBtn = document.createElement("button");
      storyBtn.className = "mbtn";
      storyBtn.id = "btnStory";
      storyBtn.type = "button";
      storyBtn.textContent = "STORY MODE";
      row.insertBefore(storyBtn, cpu);
      storyBtn.addEventListener("click", function (e) {
        e.preventDefault();
        requirePlayer(openStoryPicker);
      });
    }
    if (cpu) {
      cpu.addEventListener("click", function (e) {
        if (signedIn()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        requirePlayer(function () { cpu.click(); });
      }, true);
    }
    if (two) {
      two.textContent = "2P SOON";
      two.disabled = true;
      two.setAttribute("aria-disabled", "true");
      two.title = "Two-player is coming soon";
      two.onclick = function (e) {
        e.preventDefault();
        var help = document.getElementById("help");
        if (help) help.insertAdjacentHTML("afterbegin", "");
        two.title = "Two-player is coming soon";
      };
    }
    var mode = document.getElementById("modeBtn");
    if (mode) {
      mode.onclick = function (e) {
        e.preventDefault();
        mode.textContent = "P2: CPU";
      };
    }
    var line = document.createElement("button");
    line.id = "storySwitch";
    line.type = "button";
    line.textContent = "Switch player";
    if (row) row.parentElement.appendChild(line);
    line.addEventListener("click", function () {
      SBArcade.clearPlayer();
      checkedIn = false;
      resetGate();
      paintPlayer();
      var tag = document.getElementById("storyPlayerLine");
      if (tag) tag.textContent = "";
      gate.classList.add("show");
      document.getElementById("storyGateNote").textContent = "Enter the next player's email.";
      var email = document.getElementById("storyEmail");
      if (email) email.focus();
    });
    var who = signedIn();
    if (who) {
      var tag = document.createElement("p");
      tag.id = "storyPlayerLine";
      tag.style.cssText = "margin:6px 0 0;font-family:system-ui,sans-serif;font-size:13px;color:#f2c14e";
      tag.textContent = "Player: " + who.name;
      if (row) row.parentElement.appendChild(tag);
    }
    watch();
  }

  if (document.getElementById("overlay")) wire();
  else document.addEventListener("DOMContentLoaded", wire);
})();

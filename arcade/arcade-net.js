/* Shared arcade board client. Same-origin /api/arcade, or ?api= for a local Worker.
   Registration mail uses the same public Web3Forms access key as app.js.
   The inbox is baked into that key. */
(function (global) {
  var TOKEN = "sb-arcade-token";
  var NAME = "sb-arcade-name";
  var HIGH = "sb-arcade-high";
  var EMAIL = "sb-arcade-email";
  var PROMO = "sb-arcade-promo";
  var MAIL_LOCAL = "sb-arcade-mail-sent";
  var MAIL_SESSION = "sb-arcade-mail-session";
  var WEB3FORMS_KEY = "faaef774-7050-4340-a58c-805562ce6867";
  var WEB3FORMS_URL = "https://api.web3forms.com/submit";

  function apiBase() {
    try {
      var q = new URLSearchParams(location.search).get("api");
      if (q) return q.replace(/\/$/, "");
      var saved = localStorage.getItem("sb-arcade-api");
      if (saved) return saved.replace(/\/$/, "");
    } catch (e) {}
    return "/api/arcade";
  }

  function cleanEmail(value) {
    return String(value || "").trim().toLowerCase();
  }

  function emailKey(value) {
    var email = cleanEmail(value);
    var at = email.lastIndexOf("@");
    if (at < 1) return email;
    var local = email.slice(0, at);
    var domain = email.slice(at + 1);
    if (domain === "gmail.com" || domain === "googlemail.com") {
      domain = "gmail.com";
      local = local.split("+")[0].replace(/\./g, "");
    }
    return local + "@" + domain;
  }

  function sameEmail(a, b) {
    return !!a && !!b && emailKey(a) === emailKey(b);
  }

  function usernameFromEmail(value) {
    var local = cleanEmail(value).split("@")[0].split("+")[0];
    var words = local.replace(/[._-]+/g, " ").replace(/[^a-z0-9 ]/gi, " ").trim();
    if (!words) return "Player";
    return words.split(/\s+/).slice(0, 4).map(function (word) {
      return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(" ").slice(0, 40);
  }

  function player() {
    try {
      var token = localStorage.getItem(TOKEN);
      var name = localStorage.getItem(NAME);
      if (!token || !name) return null;
      return {
        token: token,
        name: name,
        email: localStorage.getItem(EMAIL) || "",
        high_score: Number(localStorage.getItem(HIGH) || 0),
        marketing_opt_in: localStorage.getItem(PROMO) === "1",
      };
    } catch (e) { return null; }
  }

  function savePlayer(p) {
    try {
      localStorage.setItem(TOKEN, p.token);
      localStorage.setItem(NAME, p.name);
      if (p.high_score != null) localStorage.setItem(HIGH, String(p.high_score));
      if (p.email) localStorage.setItem(EMAIL, cleanEmail(p.email));
      if (p.marketing_opt_in != null) localStorage.setItem(PROMO, p.marketing_opt_in ? "1" : "0");
    } catch (e) {}
  }

  function clearPlayer() {
    try {
      localStorage.removeItem(TOKEN);
      localStorage.removeItem(NAME);
      localStorage.removeItem(HIGH);
      localStorage.removeItem(EMAIL);
      localStorage.removeItem(PROMO);
    } catch (e) {}
  }

  function offline(message) {
    return { ok: false, offline: true, error: message || "The leaderboard is not connected yet. You can still play. Scores send when the board is online." };
  }

  async function request(method, path, body) {
    var base = apiBase();
    try {
      var res = await fetch(base + path, {
        method: method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      var data = {};
      var parsed = false;
      try {
        var json = await res.json();
        if (json && typeof json === "object") { data = json; parsed = true; }
      } catch (e) { data = {}; }
      if (!res.ok || data.ok === false) {
        if (res.status === 404 || res.status === 500 || res.status === 502 || res.status === 503 || !parsed || !data.error) {
          return offline();
        }
        data.status = res.status;
        return data;
      }
      return data;
    } catch (e) {
      return offline();
    }
  }

  function readIds(store, key) {
    try {
      var parsed = JSON.parse(store.getItem(key) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function hasNotified(id) {
    try {
      if (readIds(sessionStorage, MAIL_SESSION).indexOf(id) >= 0) return true;
      if (readIds(localStorage, MAIL_LOCAL).indexOf(id) >= 0) return true;
    } catch (e) {}
    return false;
  }

  function markNotified(store, key, id) {
    try {
      var ids = readIds(store, key);
      if (ids.indexOf(id) >= 0) return;
      ids.push(id);
      if (ids.length > 200) ids = ids.slice(ids.length - 200);
      store.setItem(key, JSON.stringify(ids));
    } catch (e) {}
  }

  function pageUrl() {
    try {
      if (global.parent && global.parent !== global && global.parent.location && global.parent.location.href) {
        return global.parent.location.href;
      }
    } catch (e) {}
    return global.location.href;
  }

  function sendOwnerMail(dedupeId, payload) {
    if (hasNotified(dedupeId)) return false;
    try { markNotified(sessionStorage, MAIL_SESSION, dedupeId); } catch (e) {}
    try {
      fetch(WEB3FORMS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(function () {});
      try { markNotified(localStorage, MAIL_LOCAL, dedupeId); } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  function notifyRegistration(name, email, optInLabel) {
    var username = String(name || "").trim().slice(0, 40);
    var address = cleanEmail(email);
    if (!username || !address) return false;
    var choice = optInLabel === "yes" || optInLabel === "no" || optInLabel === "unchanged" ? optInLabel : "no";
    var when = new Date().toISOString();
    return sendOwnerMail("reg:" + emailKey(address) + ":" + username.toLowerCase() + ":" + choice, {
      access_key: WEB3FORMS_KEY,
      subject: "New Stacked Sparring Registration: " + username,
      from_name: "Stacked Sparring",
      replyto: address,
      name: username,
      username: username,
      email: address,
      marketing_opt_in: choice,
      page: pageUrl(),
      registered_at: when,
      message: [
        "New Stacked Sparring registration",
        "Username: " + username,
        "Email: " + address,
        "Promotional email opt-in: " + choice,
        "Time: " + when,
        "Page: " + pageUrl(),
      ].join("\n"),
    });
  }

  function notifyScore(info) {
    info = info || {};
    var username = String(info.name || "").trim().slice(0, 40);
    var address = cleanEmail(info.email);
    var score = Math.max(0, Math.floor(Number(info.score) || 0));
    if (!username || !address) return false;
    var when = new Date().toISOString();
    var fighter = String(info.fighter || "");
    var stages = Math.max(0, Math.floor(Number(info.stages) || 0));
    var runId = String(info.runId || "");
    return sendOwnerMail("score:" + emailKey(address) + ":" + runId + ":" + score + ":" + stages, {
      access_key: WEB3FORMS_KEY,
      subject: "Stacked Sparring Score: " + username + " (" + score + ")",
      from_name: "Stacked Sparring",
      replyto: address,
      name: username,
      username: username,
      email: address,
      score: String(score),
      fighter: fighter,
      stages_cleared: String(stages),
      page: pageUrl(),
      played_at: when,
      message: [
        "Stacked Sparring score (leaderboard offline)",
        "Username: " + username,
        "Email: " + address,
        "Score: " + score,
        "Fighter: " + fighter,
        "Stages cleared: " + stages,
        "Time: " + when,
        "Page: " + pageUrl(),
      ].join("\n"),
    });
  }

  global.SBArcade = {
    apiBase: apiBase,
    player: player,
    savePlayer: savePlayer,
    clearPlayer: clearPlayer,
    sameEmail: sameEmail,
    emailKey: emailKey,
    usernameFromEmail: usernameFromEmail,
    notifyRegistration: notifyRegistration,
    notifyScore: notifyScore,
    register: function (name, email, extra) {
      var body = { name: name || "", email: email, client_notified: true };
      if (extra && Object.prototype.hasOwnProperty.call(extra, "marketing_opt_in")) {
        body.marketing_opt_in = !!extra.marketing_opt_in;
      }
      return request("POST", "/register", body);
    },
    startRun: function (token) {
      return request("POST", "/run/start", { token: token });
    },
    submitScore: function (token, score, fighter, stages, runId) {
      return request("POST", "/score", {
        token: token,
        run_id: runId,
        score: score,
        fighter: fighter,
        stages_cleared: stages,
      });
    },
    leaderboard: function (limit) {
      var n = Number(limit);
      var path = "/leaderboard";
      if (n > 0) path += "?limit=" + encodeURIComponent(String(Math.floor(n)));
      return request("GET", path);
    },
  };
})(window);

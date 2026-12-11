/* Shared arcade board client. Same-origin /api/arcade, or ?api= for a local Worker. */
(function (global) {
  var TOKEN = "sb-arcade-token";
  var NAME = "sb-arcade-name";
  var HIGH = "sb-arcade-high";

  function apiBase() {
    try {
      var q = new URLSearchParams(location.search).get("api");
      if (q) return q.replace(/\/$/, "");
      var saved = localStorage.getItem("sb-arcade-api");
      if (saved) return saved.replace(/\/$/, "");
    } catch (e) {}
    return "/api/arcade";
  }

  function player() {
    try {
      var token = localStorage.getItem(TOKEN);
      var name = localStorage.getItem(NAME);
      if (!token || !name) return null;
      return {
        token: token,
        name: name,
        email: localStorage.getItem("sb-arcade-email") || "",
        high_score: Number(localStorage.getItem(HIGH) || 0),
      };
    } catch (e) { return null; }
  }

  function savePlayer(p) {
    try {
      localStorage.setItem(TOKEN, p.token);
      localStorage.setItem(NAME, p.name);
      if (p.high_score != null) localStorage.setItem(HIGH, String(p.high_score));
      if (p.email) localStorage.setItem("sb-arcade-email", p.email);
    } catch (e) {}
  }

  function clearPlayer() {
    try {
      localStorage.removeItem(TOKEN);
      localStorage.removeItem(NAME);
      localStorage.removeItem(HIGH);
      localStorage.removeItem("sb-arcade-email");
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
        if (res.status === 404 || res.status === 502 || res.status === 503 || !parsed || !data.error) {
          return offline();
        }
        return { ok: false, error: data.error, status: res.status };
      }
      return data;
    } catch (e) {
      return offline();
    }
  }

  global.SBArcade = {
    apiBase: apiBase,
    player: player,
    savePlayer: savePlayer,
    clearPlayer: clearPlayer,
    register: function (name, email) { return request("POST", "/register", { name: name, email: email }); },
    submitScore: function (token, score, fighter, stages) {
      return request("POST", "/score", { token: token, score: score, fighter: fighter, stages_cleared: stages });
    },
    leaderboard: function () { return request("GET", "/leaderboard"); },
  };
})(window);

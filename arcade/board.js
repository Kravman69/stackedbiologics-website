/* Leaderboard on the arcade page and the homepage top 10.
   Public rows are rank, username, and score. Email is never drawn. */
(function () {
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function mount(list) {
    var root = list.parentElement || document;
    var status = root.querySelector("[data-arcade-status]");
    var cta = root.querySelector("[data-arcade-cta]");
    var limit = Number(list.getAttribute("data-limit") || 0);
    var emptyText = (status && status.getAttribute("data-empty")) || "No scores yet. Register in the game and clear a story run.";
    var offlineText = (status && status.getAttribute("data-offline")) || "The live leaderboard syncs once the server is connected. You can still play.";
    var readyText = (status && status.getAttribute("data-ready")) || "The owner picks and verifies the winner. Email addresses are not shown.";

    function showCta(on) {
      if (cta) cta.hidden = !on;
    }

    function draw(players) {
      list.innerHTML = "";
      players.forEach(function (row) {
        var li = document.createElement("li");
        if (row.is_current_winner) li.className = "is-winner";
        var badge = row.is_current_winner ? '<span class="arcade-crown">Current Winner</span>' : "";
        li.innerHTML = badge + "<b>#" + row.rank + " " + escapeHtml(row.name) + '</b><span class="board-score">' + Number(row.high_score).toLocaleString() + "</span>";
        list.appendChild(li);
      });
    }

    if (!window.SBArcade) {
      if (status) status.textContent = offlineText;
      showCta(true);
      return;
    }

    SBArcade.leaderboard(limit || undefined).then(function (data) {
      if (!data.ok) {
        list.innerHTML = "";
        if (status) status.textContent = offlineText;
        showCta(true);
        return;
      }
      var players = data.players || [];
      if (!players.length) {
        list.innerHTML = "";
        if (status) status.textContent = emptyText;
        showCta(true);
        return;
      }
      if (status) status.textContent = readyText;
      showCta(false);
      draw(players);
    });
  }

  var lists = document.querySelectorAll("[data-arcade-board]");
  lists.forEach(mount);
})();

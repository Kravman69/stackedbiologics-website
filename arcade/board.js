/* Leaderboard on the arcade launcher page. */
(function () {
  var list = document.getElementById("arcadeBoardList");
  var status = document.getElementById("arcadeBoardStatus");
  if (!list || !window.SBArcade) return;

  function draw(players) {
    list.innerHTML = "";
    if (!players.length) {
      status.textContent = "No scores yet. Register in the game and clear a story run.";
      return;
    }
    status.textContent = "The owner picks and verifies the winner. Email addresses are not shown.";
    players.forEach(function (row) {
      var li = document.createElement("li");
      if (row.is_current_winner) li.className = "is-winner";
      var badge = row.is_current_winner ? '<span class="arcade-crown">Current Winner</span>' : "";
      li.innerHTML = badge + '<b>#' + row.rank + " " + escapeHtml(row.name) + "</b> <span>" + Number(row.high_score).toLocaleString() + "</span>";
      list.appendChild(li);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  SBArcade.leaderboard().then(function (data) {
    if (!data.ok) {
      status.textContent = data.offline || !data.error
        ? "The live leaderboard syncs once the server is connected. You can still play."
        : data.error;
      return;
    }
    draw(data.players || []);
  });
})();

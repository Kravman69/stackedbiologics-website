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
      if (row.is_current_winner) {
        li.className = "is-winner";
        var badge = document.createElement("span");
        badge.className = "arcade-crown";
        badge.textContent = "Current Winner";
        li.appendChild(badge);
      }
      var name = document.createElement("b");
      var rank = Number(row.rank);
      name.textContent = "#" + (Number.isFinite(rank) ? String(rank) : "") + " " + (row.name == null ? "" : String(row.name));
      var score = document.createElement("span");
      var points = Number(row.high_score);
      score.textContent = Number.isFinite(points) ? points.toLocaleString() : "";
      li.appendChild(name);
      li.appendChild(score);
      list.appendChild(li);
    });
  }

  SBArcade.leaderboard().then(function (data) {
    if (!data.ok) {
      status.textContent = data.offline || !data.error
        ? "The live leaderboard syncs once the server is connected. You can still play."
        : String(data.error);
      return;
    }
    draw(data.players || []);
  });
})();

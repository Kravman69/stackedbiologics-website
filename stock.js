/* =============================================================================
   Stacked Biologics — live stock from Google Sheets
   -----------------------------------------------------------------------------
   Reads the published Inventory tab as CSV and applies stock state to:
     • product pages  — badge next to price, Add-to-cart disabled when out
     • catalog / home — badge on each product card
     • bundles        — unavailable if ANY component is out of stock

   Fails silent: if the sheet is unreachable, nothing changes and the site
   behaves exactly as it does today (never blocks a sale on a network error).

   INSTALL:  <script src="assets/stock.js" defer></script>
   ========================================================================== */
(function () {
  "use strict";

  var SHEET_ID = "1x-R4Hz-FSXOfbepuhZ862iFHHJFiEJs6RziRlnw4-BM";
  var CSV_URL = "https://docs.google.com/spreadsheets/d/" + SHEET_ID +
                "/gviz/tq?tqx=out:csv&sheet=Inventory";
  var CACHE_KEY = "sb-stock-cache";
  var CACHE_MS = 5 * 60 * 1000;
  var LOW_DEFAULT = 3;

  var BUNDLES = {
    "ultimate":   ["glp3-rt30", "cjc-1295-ipamorelin", "ghk-cu-powder", "mt1-10"],
    "recomp":     ["glp3-rt30", "cjc-1295-ipamorelin"],
    "sunset":     ["mt1-10", "ghk-cu-powder"],
    "nootropic":  ["semax-10", "selank-10"],
    "mito":       ["ss31-40", "motsc-40"],
    "deadpool":   ["klow", "cartalax-20"],
    "sunrise":    ["mt1-10", "klow"],
    "holy-trinity": ["glp3-rt30", "tesamorelin-20", "enclomiphene"],
    "holy-trinity-cjc": ["glp3-rt30", "cjc-1295-ipamorelin", "enclomiphene"]
  };
  /* Owner stock, applied after the Google Sheet. Standalone GHK-Cu stays out.
     Every sellable id, including Wolverine Blend, stays orderable
     even when the sheet says out or has no row. */
  var FORCE_OUT = { "ghk-cu-powder": true, "ghk-cu": true };
  var ALWAYS_IN = [
    "glp3-rt30", "glp3-rt10", "klow", "cartalax-20", "nad-1000",
    "cjc-1295-ipamorelin", "cjc-1295-ipamorelin-10", "wolverine-blend",
    "tesamorelin-20", "enclomiphene", "mt1-10",
    "semax-10", "selank-10", "motsc-40", "motsc-10", "ss31-40", "ss31-10",
    "bac-water", "bundle-deadpool", "bundle-sunrise", "bundle-sunset",
    "bundle-mito", "bundle-nootropic", "bundle-basic", "bundle-ultimate",
    "bundle-deluxe", "bundle-holy-trinity", "bundle-holy-trinity-cjc"
  ];
  function applyOwnerStock(map) {
    var out = map || {};
    var i;
    for (i = 0; i < ALWAYS_IN.length; i++) {
      var id = ALWAYS_IN[i];
      if (FORCE_OUT[id]) continue;
      var cur = out[id] || { price: null };
      cur.state = "in";
      if (!(cur.qty > 0)) cur.qty = 10;
      out[id] = cur;
    }
    Object.keys(FORCE_OUT).forEach(function (id) {
      var cur = out[id] || { price: null };
      cur.state = "out";
      cur.qty = 0;
      out[id] = cur;
    });
    return out;
  }

  var ADDONS = { "encl-addon": "enclomiphene", "mt1-addon": "mt1-10" };

  var css =
    ".sb-stock{display:inline-flex;align-items:center;gap:6px;font:600 12px/1 'Inter',system-ui,sans-serif;" +
      "letter-spacing:.04em;text-transform:uppercase;padding:5px 10px;border-radius:999px;border:1px solid;white-space:nowrap;}" +
    ".sb-stock::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor;}" +
    ".sb-stock--in{color:#5fbe8b;border-color:rgba(95,190,139,.35);background:rgba(95,190,139,.10);}" +
    ".sb-stock--low{color:#e0be4e;border-color:rgba(224,190,78,.4);background:rgba(224,190,78,.10);}" +
    ".sb-stock--out{color:#d98080;border-color:rgba(217,128,128,.35);background:rgba(217,128,128,.10);}" +
    ".sb-stock-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0 0;}" +
    ".pc-photo .sb-stock{position:absolute;top:10px;left:10px;z-index:2;backdrop-filter:blur(6px);}" +
    ".product-card .pc-photo{position:relative;}" +
    ".product-card.sb-card-out .pc-photo img{opacity:.72;}" +
    ".order-btn[disabled]{opacity:.5;cursor:not-allowed;filter:grayscale(.4);}";

  function ensureStyle() {
    if (document.getElementById("sb-stock-style")) return;
    var el = document.createElement("style");
    el.id = "sb-stock-style";
    el.appendChild(document.createTextNode(css));
    document.head.appendChild(el);
  }

  /* --- CSV parsing (handles quoted fields) -------------------------------- */
  function parseCSV(text) {
    var rows = [], row = [], cell = "", q = false, i, c;
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function buildIndex(rows) {
    if (!rows.length) return null;
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
    function col() {
      for (var a = 0; a < arguments.length; a++) {
        var idx = head.indexOf(arguments[a]);
        if (idx > -1) return idx;
      }
      return -1;
    }
    var iCode = col("product code", "id", "code");
    var iQty = col("qty in stock", "quantity", "qty");
    var iReorder = col("reorder level", "reorder");
    var iStatus = col("status");
    var iPrice = col("price (usd)", "price");
    if (iCode < 0) return null;

    var map = {};
    for (var r = 1; r < rows.length; r++) {
      var code = String(rows[r][iCode] || "").trim().toLowerCase();
      if (!code) continue;
      var qtyRaw = iQty > -1 ? String(rows[r][iQty] || "").trim() : "";
      var qty = qtyRaw === "" ? null : parseInt(qtyRaw, 10);
      if (isNaN(qty)) qty = null;
      var reorder = iReorder > -1 ? parseInt(rows[r][iReorder], 10) : NaN;
      if (isNaN(reorder)) reorder = LOW_DEFAULT;
      var status = iStatus > -1 ? String(rows[r][iStatus] || "").trim().toLowerCase() : "";
      var state;
      if (status.indexOf("out") === 0) state = "out";
      else if (status.indexOf("low") === 0) state = "low";
      else if (status.indexOf("in") === 0) state = "in";
      else if (qty === null || qty <= 0) state = "out";
      else state = qty <= reorder ? "low" : "in";
      map[code] = {
        state: state,
        qty: qty,
        price: iPrice > -1 ? parseFloat(String(rows[r][iPrice]).replace(/[^0-9.]/g, "")) : null
      };
    }
    return map;
  }

  function load(cb) {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        var c = JSON.parse(raw);
        if (c && c.t && Date.now() - c.t < CACHE_MS && c.d) { cb(applyOwnerStock(c.d)); return; }
      }
    } catch (e) {}
    fetch(CSV_URL, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (t) {
        var map = applyOwnerStock(buildIndex(parseCSV(t)) || {});
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), d: map })); } catch (e) {}
        cb(map);
      })
      .catch(function () { cb(applyOwnerStock({})); });
  }

  /* --- rendering --------------------------------------------------------- */
  function badge(state, qty) {
    var el = document.createElement("span");
    el.className = "sb-stock sb-stock--" + state;
    el.textContent = state === "out" ? "Out of stock"
      : state === "low" ? (qty && qty > 0 ? "Low stock \u2014 " + qty + " left" : "Low stock")
      : "In stock";
    return el;
  }

  function codeFromHref(href) {
    if (!href) return null;
    var m = href.split("?")[0].split("#")[0].split("/").pop();
    if (!m || m.indexOf(".html") < 0) return null;
    m = m.replace(".html", "").toLowerCase();
    if (["index", "catalog", "about", "how-to-order", "research", "lab-results", "coa-library"].indexOf(m) > -1) return null;
    return m;
  }

  function bundleState(codes, map) {
    var worst = "in", i, s;
    for (i = 0; i < codes.length; i++) {
      s = map[codes[i]] ? map[codes[i]].state : null;
      if (s === "out") return "out";
      if (s === "low") worst = "low";
    }
    return worst;
  }

  function apply(map) {
    ensureStyle();

    /* product pages — badge by the price block, disable Add to cart */
    var btns = document.querySelectorAll(".order-btn[data-id]");
    var seen = {};
    Array.prototype.forEach.call(btns, function (btn) {
      var code = String(btn.getAttribute("data-id") || "").trim().toLowerCase();
      var rec = map[code] || map[ADDONS[code] || ""] || null;
      if (!rec && code.indexOf("bundle-") === 0) {
        var bk = code.slice(7);
        if (BUNDLES[bk]) rec = { state: bundleState(BUNDLES[bk], map), qty: null };
      }
      if (!rec) return;
      if (btn.hasAttribute("data-size-bound")) return;
      if (rec.state === "out") {
        btn.disabled = true;
        btn.setAttribute("aria-disabled", "true");
        if (!btn.getAttribute("data-label-original")) {
          btn.setAttribute("data-label-original", btn.textContent.trim());
        }
        btn.textContent = "Out of stock";
      }
      if (seen[code]) return;
      seen[code] = true;
      var host = btn.closest(".compound-hero, .product-card, .fighter-detail");
      var tiers = host ? host.querySelector(".price-tiers") : null;
      if (tiers && tiers.classList.contains("size-picker")) tiers = null;
      if (tiers && host && !host.querySelector(".sb-stock-row")) {
        var row = document.createElement("div");
        row.className = "sb-stock-row";
        row.appendChild(badge(rec.state, rec.qty));
        if (rec.state === "out") {
          var note = document.createElement("span");
          note.style.cssText = "font-size:13px;color:#aeb7c4";
          note.textContent = "Email us to be notified when this batch is back.";
          row.appendChild(note);
        }
        tiers.parentNode.insertBefore(row, tiers.nextSibling);
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll(".size-opt[data-id]"), function (opt) {
      var code = String(opt.getAttribute("data-id") || "").trim().toLowerCase();
      var rec = map[code];
      if (!rec) return;
      opt.setAttribute("data-stock", rec.state);
      opt.classList.toggle("is-out", rec.state === "out");
      if (rec.qty != null) opt.setAttribute("data-qty", String(rec.qty));
    });
    if (window.sbRefreshSizes) window.sbRefreshSizes();

    /* Homepage never shows stock state — it stays a clean shopfront. */
    var page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (page === "" || page === "index.html") return;

    /* cards on catalog and other listing pages */
    Array.prototype.forEach.call(document.querySelectorAll(".product-card"), function (card) {
      if (card.querySelector(".sb-stock")) return;
      if (card.querySelector(".size-picker")) return;
      var photo = card.querySelector(".pc-photo");
      if (!photo) return;
      var state = null, qty = null;

      var img = photo.querySelector("img");
      var key = card.getAttribute("data-bundle") ||
        (img ? (img.getAttribute("src") || "").split("/").pop().replace(/\.(webp|png|jpe?g)$/i, "") : "");
      if (BUNDLES[key]) {
        state = bundleState(BUNDLES[key], map);
      } else {
        var hrefEl = card.matches("a[href]") ? card : card.querySelector("a.pc-link[href], a[href]");
        var code = card.getAttribute("data-product-id") || codeFromHref(hrefEl ? hrefEl.getAttribute("href") : "");
        if (code && map[code]) { state = map[code].state; qty = map[code].qty; }
      }
      if (!state) return;
      photo.appendChild(badge(state, qty));
      if (state === "out") card.classList.add("sb-card-out");
    });
  }


  var sorting = false;

  /* Catalog: float available products to the top, sold-out to the bottom,
     preserving the curated order within each group. Re-applied whenever the
     built-in sort or filter re-renders. */
  function sortCatalogByStock(map) {
    var grid = document.getElementById("catalog-grid");
    if (!grid) return;
    var rank = { in: 0, low: 1, out: 2 };
    function stateOf(card) {
      var photo = card.querySelector(".pc-photo");
      var img = photo && photo.querySelector("img");
      var key = card.getAttribute("data-bundle") ||
        (img ? (img.getAttribute("src") || "").split("/").pop().replace(/\.(webp|png|jpe?g)$/i, "") : "");
      if (BUNDLES[key]) return bundleState(BUNDLES[key], map);
      var hrefEl = card.matches("a[href]") ? card : card.querySelector("a.pc-link[href], a[href]");
      var code = card.getAttribute("data-product-id") || codeFromHref(hrefEl ? hrefEl.getAttribute("href") : "");
      return code && map[code] ? map[code].state : "in";
    }
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".product-card"));
    cards.forEach(function (c, i) { if (!c.hasAttribute("data-order")) c.setAttribute("data-order", i); });
    var sorted = cards.slice().sort(function (a, b) {
      var d = rank[stateOf(a)] - rank[stateOf(b)];
      if (d !== 0) return d;
      return (+a.getAttribute("data-order")) - (+b.getAttribute("data-order"));
    });
    /* Only touch the DOM when the order actually changes. Re-appending nodes on
       every observed mutation used to re-trigger the observer, which cancelled
       in-flight clicks (links appeared dead) and dropped :hover mid-interaction. */
    var same = sorted.length === cards.length && sorted.every(function (c, i) { return c === cards[i]; });
    if (same) return;
    sorting = true;
    var frag = document.createDocumentFragment();
    sorted.forEach(function (c) { frag.appendChild(c); });
    grid.appendChild(frag);
    setTimeout(function () { sorting = false; }, 0);
  }

  function boot() {
    load(function (map) {
      try { apply(map); } catch (e) {}
      try {
        sortCatalogByStock(map);
        var grid = document.getElementById("catalog-grid");
        if (grid) {
          var t;
          new MutationObserver(function () {
            if (sorting) return;
            clearTimeout(t);
            t = setTimeout(function () { sortCatalogByStock(map); }, 40);
          }).observe(grid, { childList: true });
        }
      } catch (e) {}
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

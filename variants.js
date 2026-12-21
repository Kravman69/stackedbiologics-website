/* Size / strength selector for products that share one page.
   Updates price, SKU, vial photo, and the Add to cart buttons (including
   the mobile quote bar) so the cart receives the selected variant. */
(function () {
  "use strict";

  function list(picker) {
    return Array.prototype.slice.call(picker.querySelectorAll(".size-opt"));
  }

  function rootFor(picker) {
    if (picker.getAttribute("data-scope") === "page") return document;
    return picker.closest(".product-card, .fighter-detail") || picker.parentNode;
  }

  function stockText(opt) {
    var state = opt.getAttribute("data-stock") || "in";
    var qty = parseInt(opt.getAttribute("data-qty") || "", 10);
    if (state === "out") return "Out of stock";
    if (state === "low") return qty > 0 ? "Low stock · " + qty + " left" : "Low stock";
    return "In stock";
  }

  function sizedHref(base, key) {
    var path = String(base || "").split("#")[0].split("?")[0];
    return path + "?size=" + encodeURIComponent(key);
  }

  function paint(picker, opt, writeUrl) {
    if (!opt) return;
    var key = opt.getAttribute("data-size-key") || "";
    list(picker).forEach(function (o) {
      var on = o === opt;
      o.setAttribute("aria-checked", on ? "true" : "false");
      o.tabIndex = on ? 0 : -1;
    });

    list(picker).forEach(function (o) {
      var slot = o.querySelector(".tier-stock");
      if (slot) slot.textContent = stockText(o);
    });

    var root = rootFor(picker);
    var out = opt.getAttribute("data-stock") === "out";
    Array.prototype.forEach.call(root.querySelectorAll("[data-size-bound]"), function (btn) {
      ["data-id", "data-product", "data-price", "data-unit"].forEach(function (attr) {
        var value = opt.getAttribute(attr);
        if (value != null) btn.setAttribute(attr, value);
      });
      if (out) {
        btn.disabled = true;
        btn.setAttribute("aria-disabled", "true");
        btn.textContent = "Out of stock";
      } else {
        btn.disabled = false;
        btn.removeAttribute("aria-disabled");
        var label = btn.getAttribute("data-label") || "Add to cart";
        btn.textContent = btn.hasAttribute("data-show-price")
          ? label + " · " + (opt.getAttribute("data-price") || "")
          : label;
      }
    });

    var priceEl = root.querySelector("[data-size-price]");
    if (priceEl) priceEl.textContent = opt.getAttribute("data-price") || "";

    var labelEl = root.querySelector("[data-size-field='label']");
    if (labelEl && opt.getAttribute("data-size-label")) labelEl.textContent = opt.getAttribute("data-size-label");

    var subEl = root.querySelector("[data-size-field='subtitle']");
    if (subEl && opt.getAttribute("data-subtitle")) subEl.textContent = opt.getAttribute("data-subtitle");

    var photo = root.querySelector("[data-size-photo]");
    var img = opt.getAttribute("data-img");
    if (photo && img) {
      if (photo.getAttribute("src") !== img) photo.setAttribute("src", img);
      if (opt.getAttribute("data-alt")) photo.setAttribute("alt", opt.getAttribute("data-alt"));
    }

    Array.prototype.forEach.call(root.querySelectorAll("[data-size-link]"), function (a) {
      var base = a.getAttribute("data-size-base") || a.getAttribute("href");
      a.setAttribute("href", sizedHref(base, key));
      if (opt.getAttribute("data-link-label")) a.textContent = opt.getAttribute("data-link-label");
    });

    var cardLink = root.querySelector && root.querySelector("a.pc-link");
    if (cardLink) {
      var baseLink = cardLink.getAttribute("data-size-base") || cardLink.getAttribute("href");
      cardLink.setAttribute("data-size-base", String(baseLink).split("?")[0]);
      cardLink.setAttribute("href", sizedHref(baseLink, key));
    }

    var card = picker.closest(".product-card");
    if (card && opt.getAttribute("data-id")) card.setAttribute("data-product-id", opt.getAttribute("data-id"));

    var fighter = picker.getAttribute("data-sync-href");
    if (fighter) {
      var href = sizedHref(picker.getAttribute("data-size-base") || "glp3-rt.html", key);
      Array.prototype.forEach.call(document.querySelectorAll('[data-fighter="' + fighter + '"][data-href]'), function (node) {
        node.setAttribute("data-href", href);
      });
    }

    var badge = root.querySelector && root.querySelector(".pc-photo .sb-stock");
    if (badge) {
      var state = opt.getAttribute("data-stock") || "in";
      badge.className = "sb-stock sb-stock--" + state;
      badge.textContent = stockText(opt);
    }

    if (writeUrl && picker.getAttribute("data-scope") === "page" && window.history && history.replaceState) {
      var url = new URL(window.location.href);
      url.searchParams.set("size", key);
      history.replaceState(null, "", url.pathname + "?" + url.searchParams.toString());
    }
  }

  function selected(picker) {
    return picker.querySelector('.size-opt[aria-checked="true"]') || picker.querySelector(".size-opt");
  }

  function matchOpt(picker, key) {
    if (!key) return null;
    key = String(key).trim().toLowerCase().replace(/\s*mg$/, "").trim();
    var found = null;
    list(picker).forEach(function (o) {
      var sizeKey = String(o.getAttribute("data-size-key") || "").toLowerCase();
      var id = String(o.getAttribute("data-id") || "").toLowerCase();
      if (sizeKey === key || id === key || id === String(key) || sizeKey + "mg" === key) found = o;
    });
    return found;
  }

  function select(picker, opt, writeUrl) {
    paint(picker, opt, writeUrl);
  }

  function initPicker(picker) {
    if (picker.getAttribute("data-sizes-ready")) return;
    picker.setAttribute("data-sizes-ready", "1");
    var opts = list(picker);
    if (!opts.length) return;
    opts.forEach(function (o, i) {
      if (!o.hasAttribute("aria-checked")) o.setAttribute("aria-checked", i === 0 ? "true" : "false");
    });
    var preset = null;
    if (picker.getAttribute("data-scope") === "page") {
      preset = matchOpt(picker, new URLSearchParams(window.location.search).get("size"));
    }
    select(picker, preset || selected(picker), false);

    picker.addEventListener("keydown", function (e) {
      if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].indexOf(e.key) < 0) return;
      var items = list(picker);
      var cur = items.indexOf(document.activeElement);
      if (cur < 0) cur = items.indexOf(selected(picker));
      var dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      var next = items[(cur + dir + items.length) % items.length];
      e.preventDefault();
      select(picker, next, picker.getAttribute("data-scope") === "page");
      next.focus();
    });
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll(".size-picker"), initPicker);
  }

  document.addEventListener("click", function (e) {
    var opt = e.target.closest && e.target.closest(".size-opt");
    if (!opt) return;
    var picker = opt.closest(".size-picker");
    if (!picker) return;
    e.preventDefault();
    select(picker, opt, picker.getAttribute("data-scope") === "page");
  });

  window.sbRefreshSizes = function () {
    Array.prototype.forEach.call(document.querySelectorAll(".size-picker"), function (picker) {
      paint(picker, selected(picker), false);
    });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

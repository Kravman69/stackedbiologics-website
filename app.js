
// RPP referral capture — remembers ?ref= / ?irrp= so referred orders can be attributed
(function () {
  var KEY = 'sb-irrp-ref', DAYS = 90;
  function clean(v) { return String(v || '').trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 32); }
  try {
    var q = new URLSearchParams(window.location.search);
    var code = clean(q.get('ref') || q.get('irrp'));
    if (code) {
      localStorage.setItem(KEY, JSON.stringify({ code: code, t: Date.now() }));
    }
  } catch (e) {}
  window.sbReferral = function () {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!raw || !raw.code) return '';
      if (Date.now() - raw.t > DAYS * 864e5) { localStorage.removeItem(KEY); return ''; }
      return raw.code;
    } catch (e) { return ''; }
  };
})();
/* Stacked Biologics — site chrome (mobile nav only; no external deps) */
(function () {
  var toggle = document.querySelector('.nav-toggle');
  var mobile = document.querySelector('.mobile-nav');
  if (!toggle) return;

  function setOpen(open) {
    document.body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  toggle.addEventListener('click', function () {
    setOpen(!document.body.classList.contains('nav-open'));
  });

  if (mobile) {
    mobile.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setOpen(false); });
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setOpen(false);
  });
})();

// Cart + checkout — order details go straight to orders@stackedbiologics.com
(function () {
  var CONTACT = 'orders@stackedbiologics.com';

  /* ---------------------------------------------------------------------------
     ORDER EMAIL DESTINATION  — change it HERE, in one place.

     WEB3FORMS_KEY is the ONLY thing that decides which inbox order
     notifications land in. The recipient is baked into the key itself (it is the
     address that created it) — it is NOT set anywhere in this file. So pointing
     orders at a different inbox means generating a NEW key at web3forms.com
     using that address, then pasting it below. Nothing else needs to change.
     --------------------------------------------------------------------------- */
  var WEB3FORMS_KEY = 'faaef774-7050-4340-a58c-805562ce6867';   // TODO: replace with a key created from a WORKING inbox (info@ or scott@) — the current one delivers to a personal Gmail
  var KEY = 'sb-cart';
  var cart = [];
  try { cart = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { cart = []; }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} }

  /* ---- discount codes ---- */
  var PKEY = 'sb-promo';
  var PROMOS = {
    RT150: { id: 'glp3-rt40', unit: 150, label: 'GLP3-RT at $150' },
    SAVE50: { id: 'glp3-rt40', unit: 149, max: 1, label: 'GLP3-RT at $149 (first vial)' }
  };
  var promo = null;
  try { var pc0 = (localStorage.getItem(PKEY) || '').toUpperCase(); if (PROMOS[pc0]) promo = pc0; } catch (e) {}
  try {
    var qs0 = new URLSearchParams(location.search);
    var qc = (qs0.get('code') || qs0.get('promo') || '').toUpperCase();
    if (PROMOS[qc]) { promo = qc; try { localStorage.setItem(PKEY, promo); } catch (e2) {} }
  } catch (e) {}
  function promoRule() { return promo && PROMOS[promo] ? PROMOS[promo] : null; }
  window.sbSetPromo = function (c) { var r = setPromo(c); try { render(); } catch (e) {} return r; };
  window.sbActivePromo = function () { return promo || ''; };
  function promoApplies() { var r = promoRule(); return !!(r && find(r.id)); }
  function setPromo(code) {
    code = String(code || '').trim().toUpperCase();
    if (!code) { promo = null; try { localStorage.removeItem(PKEY); } catch (e) {} return { ok: true, cleared: true }; }
    if (!PROMOS[code]) return { ok: false, msg: 'That code isn\u2019t valid.' };
    promo = code;
    try { localStorage.setItem(PKEY, promo); } catch (e) {}
    return { ok: true, rule: PROMOS[code], applies: promoApplies() };
  }
  /* A cart persisted before a price change would otherwise keep charging the
     old price — refresh stored lines from whatever product data is on the page. */
  function refreshPrices() {
    var btns = document.querySelectorAll('.order-btn[data-id]'), touched = false;
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], it = find(b.getAttribute('data-id'));
      if (!it) continue;
      var p = parseFloat(String(b.getAttribute('data-price') || '').replace(/[^0-9.]/g, ''));
      if (!p || p === it.price) continue;
      it.price = p;
      var t = b.getAttribute('data-tiers');
      if (t) {
        var out = [], parts = t.split(',');
        for (var j = 0; j < parts.length; j++) {
          var kv = parts[j].split(':');
          if (kv.length === 2) out.push({ q: parseInt(kv[0], 10), t: parseFloat(kv[1]) });
        }
        it.tiers = out.length ? out : null;
      }
      var ov = parseFloat(String(b.getAttribute('data-over') || '').replace(/[^0-9.]/g, ''));
      if (ov) it.over = ov;
      touched = true;
    }
    return touched;
  }

  function isUnlocked() { try { return !!localStorage.getItem('sb-unlocked'); } catch (e) { return false; } }
  function count() { return cart.reduce(function (n, i) { return n + i.qty; }, 0); }
  function tierTotal(it) {
    if (it.tiers && it.tiers.length && isUnlocked()) {
      var best = null;
      for (var i = 0; i < it.tiers.length; i++) if (it.qty >= it.tiers[i].q) best = it.tiers[i];
      if (best) return best.t + (it.qty - best.q) * (it.over || it.price);
    }
    return it.price * it.qty;
  }
  function lineTotal(it) {
    var base = tierTotal(it);
    var r = promoRule();
    if (r && r.id === it.id) {
      if (r.max) {
        var n = Math.min(r.max, it.qty), rest = it.qty - n, restCost = 0;
        if (rest) restCost = tierTotal({ id: it.id, qty: rest, tiers: it.tiers, over: it.over, price: it.price });
        return Math.min(base, r.unit * n + restCost);
      }
      return Math.min(base, r.unit * it.qty);
    }
    return base;
  }
  function subtotal() { return cart.reduce(function (s, i) { return s + lineTotal(i); }, 0); }
  function fullSubtotal() { return cart.reduce(function (s, i) { return s + tierTotal(i); }, 0); }
  function discount() { return Math.max(0, Math.round((fullSubtotal() - subtotal()) * 100) / 100); }
  function parseTiers(str) {
    if (!str) return null;
    var out = str.split(',').map(function (p) { var a = p.split(':'); return { q: parseInt(a[0], 10), t: parseFloat(a[1]) }; })
      .filter(function (x) { return x.q && !isNaN(x.t); }).sort(function (a, b) { return a.q - b.q; });
    return out.length ? out : null;
  }
  function money(n) { return '$' + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, ''); }
  function find(id) { for (var i = 0; i < cart.length; i++) if (cart[i].id === id) return cart[i]; return null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function track(name, params) {
    if (typeof window.gtag === 'function') { try { window.gtag('event', name, params || {}); } catch (e) {} }
  }
  function add(id, name, price, unit, tiers, over, qty, lyo) {
    var it = find(id);
    if (it) {
      it.qty += (qty || 1);
      it.name = name; it.price = price; it.unit = unit || '';
      it.tiers = tiers || null; it.over = over || 0; it.lyo = lyo || 0;
    }
    else cart.push({ id: id, name: name, price: price, unit: unit || '', qty: qty || 1, tiers: tiers || null, over: over || 0, lyo: lyo || 0 });
    track('add_to_cart', { item_id: id, item_name: name });
    save(); showCartView(); render(); openDrawer();
  }
  function setQty(id, q) {
    var it = find(id); if (!it) return;
    it.qty = q;
    if (it.qty <= 0) cart = cart.filter(function (x) { return x.id !== id; });
    save(); render();
  }

  /* ---- chrome ---- */
  var drawer, badge, listEl, emptyEl, subEl, cartView, coView, coForm, sent;

  function buildBtn() {
    var actions = document.querySelector('.nav-actions');
    if (!actions) return;
    var b = document.createElement('button');
    b.className = 'cart-btn';
    b.type = 'button';
    b.setAttribute('aria-label', 'Open cart');
    b.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M9 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM20 22a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>' +
      '<span class="cart-count" hidden>0</span>';
    var tog = actions.querySelector('.nav-toggle');
    actions.insertBefore(b, tog || null);
    b.addEventListener('click', openDrawer);
    badge = b.querySelector('.cart-count');
  }

  function buildDrawer() {
    drawer = document.createElement('div');
    drawer.className = 'cart-drawer';
    drawer.innerHTML =
      '<div class="cart-backdrop" data-cart-close></div>' +
      '<aside class="cart-panel" role="dialog" aria-modal="true" aria-label="Your cart">' +
        '<header class="cart-head">' +
          '<button class="cart-head-back" type="button" data-cart-back>\u2190 Cart</button>' +
          '<h2 class="cart-title">Your cart</h2>' +
          '<button class="cart-x" type="button" data-cart-close aria-label="Close cart">&times;</button>' +
        '</header>' +
        '<div class="cart-scroll">' +
          '<div class="cart-view">' +
            '<div class="cart-list"></div>' +
            '<p class="cart-empty">Your cart is empty.</p>' +
          '</div>' +
          '<form class="checkout-view" hidden novalidate>' +
            '<input class="hp-field" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
            '<div class="co-steps"><span class="co-step on">1 &middot; Shipping</span><span class="co-step">2 &middot; Pay</span></div>' +
            '<ul class="co-trust"><li>US-based</li><li>Third-party tested</li><li>Ships in 2 days</li><li>Secure manual payment</li></ul>' +
            '<div class="co-recon" hidden></div>' +
            '<div class="co-addon" hidden></div>' +
            '<p class="co-eyebrow">Where should we ship it?</p>' +
            '<p class="co-lede">No payment is taken on this screen. Next you\u2019ll pay by Venmo \u2014 we only ship after your payment clears.</p>' +
            '<div class="co-2col">' +
              '<label class="co-field"><span>Full name *</span><input name="name" autocomplete="name" required></label>' +
              '<label class="co-field"><span>Email *</span><input name="email" type="email" autocomplete="email" required></label>' +
            '</div>' +
            '<label class="co-field"><span>Street address *</span><input name="street" autocomplete="address-line1" placeholder="123 Main St, Apt 4" required></label>' +
            '<div class="co-row">' +
              '<label class="co-field"><span>City *</span><input name="city" autocomplete="address-level2" required></label>' +
              '<label class="co-field co-state"><span>State *</span><input name="state" autocomplete="address-level1" maxlength="2" placeholder="TX" required></label>' +
              '<label class="co-field co-zip"><span>ZIP *</span><input name="zip" autocomplete="postal-code" inputmode="numeric" maxlength="10" required></label>' +
            '</div>' +
            '<label class="co-field"><span>Referral code <i style="font-style:normal;opacity:.6;font-weight:400">(optional)</i></span>' +
              '<input name="refcode" autocomplete="off" spellcheck="false" placeholder="e.g. JD01" maxlength="32" style="text-transform:uppercase"></label>' +
            '<p class="co-note">Research use only. By placing this order you confirm you are 21+ and a qualified researcher.</p>' +
          '</form>' +
          '<div class="cart-sent" hidden>' +
            '<div class="cart-sent-ic">&#10003;</div>' +
            '<h3>Sending\u2026</h3>' +
            '<p>Sending your order\u2026</p>' +
            '<p class="cart-sent-fallback">Almost done \u2014 send your payment below to lock in your order.</p>' +
          '</div>' +
        '</div>' +
        '<footer class="cart-foot">' +
          '<div class="ship-progress" hidden><p class="sp-label"></p><div class="sp-track"><div class="sp-fill"></div></div></div>' +
          '<div class="co-recap" hidden><p class="co-recap-h">Order summary</p><div class="co-recap-list"></div><button type="button" class="co-recap-edit" data-cart-back>Edit cart</button></div>' +
          '<button type="button" class="promo-toggle">Have a discount code?</button>' +
          '<div class="cart-promo is-collapsed">' +
            '<input class="promo-input" type="text" autocomplete="off" spellcheck="false" maxlength="24" placeholder="Discount code" aria-label="Discount code">' +
            '<button class="promo-apply" type="button">Apply</button>' +
          '</div>' +
          '<p class="promo-msg" hidden></p>' +
          '<div class="cart-actions">' +
            '<div class="cart-discount" hidden><span class="cart-disc-label">Discount</span><b class="cart-disc-amt">\u2212$0</b></div>' +
          '<div class="cart-subtotal"><span>Subtotal</span><b class="cart-sub-amt">$0</b></div>' +
          '<button class="btn btn-primary cart-checkout" type="button">Continue to shipping \u2192</button>' +
          '<button class="btn btn-ghost cart-back" type="button" hidden>Back to cart</button>' +
          '<button class="btn btn-primary cart-send" type="button" hidden>Place my order \u2192</button>' +
          '<p class="cart-foot-note">Secure checkout \u00b7 no payment is taken until the next screen.</p>' +
          '</div>' +
        '</footer>' +
      '</aside>';
    document.body.appendChild(drawer);
    listEl = drawer.querySelector('.cart-list');
    emptyEl = drawer.querySelector('.cart-empty');
    subEl = drawer.querySelector('.cart-sub-amt');
    cartView = drawer.querySelector('.cart-view');
    coView = drawer.querySelector('.checkout-view');
    coForm = coView;
    sent = drawer.querySelector('.cart-sent');

    drawer.addEventListener('click', function (e) {
      if (e.target.closest('[data-cart-close]')) { closeDrawer(); return; }
      var line = e.target.closest('.cart-line');
      if (line) {
        var id = line.getAttribute('data-id');
        var it = find(id);
        if (e.target.closest('[data-inc]')) { setQty(id, (it ? it.qty : 0) + 1); return; }
        if (e.target.closest('[data-dec]')) { setQty(id, (it ? it.qty : 0) - 1); return; }
        if (e.target.closest('[data-remove]')) { setQty(id, 0); return; }
      }
      if (e.target.closest('.promo-toggle')) {
        var pw = drawer.querySelector('.cart-promo');
        pw.classList.toggle('is-collapsed');
        if (!pw.classList.contains('is-collapsed')) { var pi = pw.querySelector('.promo-input'); if (pi) pi.focus(); }
        return;
      }
      if (e.target.closest('[data-cart-back]')) { showCartView(); return; }
      if (e.target.closest('.promo-apply')) { applyPromoFromInput(); return; }
      if (e.target.closest('.cart-checkout')) { goCheckout(); return; }
      if (e.target.closest('.cart-back')) { showCartView(); return; }
      if (e.target.closest('.cart-send')) { sendOrder(); return; }
    });
    drawer.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.closest('.promo-input')) { e.preventDefault(); applyPromoFromInput(); }
    });
  }

  function lineHTML(it) {
    var bundle = it.tiers && it.tiers.length && isUnlocked()
      ? '<span class="cl-bundle">Bundle: ' + it.tiers.map(function (t) { return t.q + ' = ' + money(t.t); }).join(' \u00b7 ') + '</span>'
      : '';
    return '<div class="cart-line" data-id="' + esc(it.id) + '">' +
      '<div class="cl-info"><span class="cl-name">' + esc(it.name) + '</span>' +
      '<span class="cl-unit">' + money(it.price) + (it.unit ? ' \u00b7 ' + esc(it.unit) : '') + '</span>' + bundle + '</div>' +
      '<div class="cl-qty"><button type="button" data-dec aria-label="Decrease quantity">\u2212</button>' +
      '<span>' + it.qty + '</span><button type="button" data-inc aria-label="Increase quantity">+</button></div>' +
      '<span class="cl-total">' + money(lineTotal(it)) + '</span>' +
      '<button class="cl-remove" type="button" data-remove aria-label="Remove ' + esc(it.name) + '">&times;</button>' +
      '</div>';
  }

  var LYO_IDS = ['glp3-rt40','motsc-10','selank-10','semax-10','ss31-10','mt1-10','ghk-cu-powder','cjc-1295-ipamorelin'];
  var BAC10_COVERS = 3;   // 3 mL reconstitutes one vial, so 10 mL covers three
  function reconNeed() {
    var lyo = cart.reduce(function (s, i) { return s + (LYO_IDS.indexOf(i.id) >= 0 ? i.qty : 0) + ((i.lyo || 0) * i.qty); }, 0);
    var b3 = find('bac-water'), b10 = find('bac-water-10ml');
    return lyo - (b3 ? b3.qty : 0) - (b10 ? b10.qty * BAC10_COVERS : 0);
  }
  function addBac(n) { add('bac-water', 'Bacteriostatic Water \u2014 3 mL', 9, '3 mL vial', null, 0, n); }
  function addBac10(n) { add('bac-water-10ml', 'BAC Solution \u2014 10 mL', 19, '10 mL vial \u00b7 up to 3 vials', null, 0, n); }
  var ALT_BTN = 'background:none;border:1px solid rgba(201,162,39,.4);color:#c9a227;border-radius:9px;padding:8px 12px;font:600 12px/1.2 inherit;letter-spacing:.02em;cursor:pointer';
  function suggestHTML(lead) {
    var need = reconNeed(), tens = Math.ceil(need / BAC10_COVERS), big = need > 1;
    return '<div class="cs-txt"><b>Don\u2019t forget reconstitution solution</b><span>' + lead +
        ' One 10 mL vial reconstitutes up to ' + BAC10_COVERS + ' vials.</span></div>' +
      '<div class="cs-btns" style="display:flex;flex-direction:column;gap:6px">' +
        (big
          ? '<button type="button" class="cs-add" data-bac="10">+ Add ' + tens + ' \u00d7 10 mL BAC</button>' +
            '<button type="button" data-bac="3" style="' + ALT_BTN + '">or ' + need + ' \u00d7 3 mL instead</button>'
          : '<button type="button" class="cs-add" data-bac="10">+ Add 10 mL BAC</button>' +
            '<button type="button" data-bac="3" style="' + ALT_BTN + '">or a single 3 mL vial</button>') +
      '</div>';
  }
  function wireSuggest(box, after) {
    var need = reconNeed(), tens = Math.ceil(need / BAC10_COVERS);
    Array.prototype.forEach.call(box.querySelectorAll('[data-bac]'), function (b) {
      b.onclick = function () {
        if (b.getAttribute('data-bac') === '10') addBac10(tens); else addBac(need);
        if (after) after();
      };
    });
  }
  function renderSuggest() {
    if (!cartView) return;
    /* Two different jobs, so two boxes: the BAC reminder is functional (loose vials
       need solution and it is not free on those), the pairing card is the up-sell. */
    var need = reconNeed();
    var rec = cartView.querySelector('.cart-suggest');
    if (need > 0) {
      if (!rec) { rec = document.createElement('div'); rec.className = 'cart-suggest'; listEl.insertAdjacentElement('afterend', rec); }
      rec.innerHTML = suggestHTML('Lyophilized (freeze-dried) compounds must be reconstituted \u2014 you have ' + need + ' vial' + (need > 1 ? 's' : '') + ' with no solution.');
      wireSuggest(rec);
    } else if (rec) { rec.remove(); }

    var box = cartView.querySelector('.cart-addon');
    if (!cart.length) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.className = 'cart-addon'; listEl.insertAdjacentElement('beforeend', box); }
    mountAddons(box);
    if (box.hidden) box.remove();
  }
  /* Only fires for loose vials. Stack items carry lyo:0 because every stack already
     ships with its own BAC, so this never nags a stack buyer \u2014 it reminds the
     single-vial buyer, who does have to add solution. */
  function fillReconBanner() {
    var el = drawer && drawer.querySelector('.co-recon');
    if (!el) return;
    var need = reconNeed();
    if (need > 0) {
      el.hidden = false;
      el.innerHTML = suggestHTML('Your order has ' + need + ' lyophilized vial' + (need > 1 ? 's' : '') + ' with no bacteriostatic water.');
      wireSuggest(el, fillReconBanner);
    } else { el.hidden = true; el.innerHTML = ''; }
  }

  var ENCL_ADDON = { id: 'encl-addon', name: 'Enclomiphene \u2014 stack add-on (15% off)', price: 76, unit: 'stack add-on', full: 89,
    blurb: 'Covers the endogenous-testosterone arm. Oral solution \u2014 no reconstitution.', owns: 'enclomiphene' };
  var MT1_ADDON = { id: 'mt1-addon', name: 'Melanotan 1 \u2014 stack add-on (10% off)', price: 44, unit: 'stack add-on', full: 49,
    blurb: 'For advanced skin-pigmentation research.', owns: 'mt1-10' };
  var MT1_STACKS = ['bundle-deluxe', 'bundle-basic'];
  var GHKCU_ADDON = { id: 'ghkcu-addon', name: 'GHK-Cu aqueous \u2014 stack add-on (10% off)', price: 41, unit: 'stack add-on', full: 45,
    blurb: 'Copper peptide in solution, for skin, collagen, and tissue-repair research.', owns: 'ghk-cu' };
  var GHKCU_STACKS = ['bundle-nootropic'];
  var WOLV_ADDON = { id: 'wolv-addon', name: 'Wolverine Blend \u2014 stack add-on (10% off)', price: 71, unit: 'stack add-on', full: 79,
    blurb: 'BPC-157 + TB-500 for tissue-repair research \u2014 with the GHK-Cu in this stack it makes the GLOW pairing.', owns: 'wolverine-blend' };
  var WOLV_STACKS = ['bundle-sunset'];
  var ENCL_STACKS = ['bundle-ultimate', 'bundle-deluxe', 'bundle-basic', 'bundle-mito'];
  function hasStack() {
    for (var i = 0; i < cart.length; i++) if (ENCL_STACKS.indexOf(cart[i].id) > -1) return true;
    return false;
  }
  function addFromCheckout(a) {
    var it = find(a.id);
    if (it) it.qty += 1;
    else cart.push({ id: a.id, name: a.name, price: a.price, unit: a.unit, qty: 1, tiers: null, over: 0, lyo: 0 });
    track('add_to_cart', { item_id: a.id, item_name: a.name });
    save(); render(); fillAddonBanner(); fillReconBanner();
  }
  function hasAnyOf(ids) {
    for (var i = 0; i < cart.length; i++) if (ids.indexOf(cart[i].id) > -1) return true;
    return false;
  }
  function offerFor(a, gate) {
    if (gate && !hasAnyOf(gate)) return null;
    if (find(a.id) || find(a.owns)) return null;
    return a;
  }
  function addonOffers() {
    var offers = [];
    var e = offerFor(ENCL_ADDON, ENCL_STACKS); if (e) offers.push(e);
    var m = offerFor(MT1_ADDON, MT1_STACKS); if (m) offers.push(m);
    var g = offerFor(GHKCU_ADDON, GHKCU_STACKS); if (g) offers.push(g);
    var w = offerFor(WOLV_ADDON, WOLV_STACKS); if (w) offers.push(w);
    return offers;
  }
  /* Mounts the pairing offers into any container (the cart view and the checkout
     both use it). Replaces the old "don't forget reconstitution solution" nag,
     which is obsolete now that BAC ships free with every order. */
  function mountAddons(el) {
    if (!el) return;
    var offers = addonOffers();
    if (!offers.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    /* The first offer is the headline pairing for whatever is in the cart. It gets a
       full card with the product shot and a 46px action; any further offers stay
       compact so they don't dilute it. */
    var ADDON_IMG = {"encl-addon":"encl-rsc-bottle.webp","mt1-addon":"mt1-10-vial.webp","ghkcu-addon":"ghkcu-spray-bottle.webp","wolv-addon":"wolverine-blend-vial.webp"};
    el.innerHTML = offers.map(function (a, i) {
      var pct = Math.round((1 - a.price / a.full) * 100);
      var short = a.name.split(' \u2014')[0];
      var img = ADDON_IMG[a.id] || '';
      if (i === 0) {
        return '<div class="co-addon-hero">' +
          '<span class="cah-flag">Suggested pairing \u00b7 ' + pct + '% off</span>' +
          '<div class="cah-body">' +
            (img ? '<img class="cah-img" src="' + img + '" width="1536" height="1024" alt="" loading="lazy">' : '') +
            '<div class="cah-txt">' +
              '<b class="cah-name">' + short + '</b>' +
              '<span class="cah-blurb">' + a.blurb.replace(/^Suggested pairing \u2014 /, '') + '</span>' +
              '<span class="cah-price"><b>$' + a.price + '</b> <s>$' + a.full + '</s> <i>save $' + (a.full - a.price) + '</i></span>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="cah-add" data-addon="' + a.id + '">+ Add ' + short + ' for $' + a.price + '</button>' +
        '</div>';
      }
      return '<div class="co-addon-row">' +
        '<div class="cs-txt"><b>Add ' + short + ' \u2014 ' + pct + '% off</b>' +
        '<span>$' + a.price + ' instead of $' + a.full + '</span></div>' +
        '<button type="button" class="cs-add" data-addon="' + a.id + '">+ Add for $' + a.price + '</button></div>';
    }).join('');
    Array.prototype.forEach.call(el.querySelectorAll('[data-addon]'), function (btn) {
      btn.onclick = function () {
        var id = btn.getAttribute('data-addon');
        addFromCheckout(id === MT1_ADDON.id ? MT1_ADDON : id === GHKCU_ADDON.id ? GHKCU_ADDON : id === WOLV_ADDON.id ? WOLV_ADDON : ENCL_ADDON);
      };
    });
  }

  function applyPromoFromInput() {
    var input = drawer.querySelector('.promo-input');
    var msg = drawer.querySelector('.promo-msg');
    if (!input || !msg) return;
    var res = setPromo(input.value);
    msg.hidden = false;
    if (res.cleared) { msg.textContent = 'Code removed.'; msg.className = 'promo-msg'; }
    else if (!res.ok) { msg.textContent = res.msg; msg.className = 'promo-msg is-bad'; }
    else if (!res.applies) { msg.innerHTML = '<b>' + esc(promo) + '</b> saved \u2014 add GLP3-RT to your cart to use it.'; msg.className = 'promo-msg'; }
    else { msg.innerHTML = '<b>' + esc(promo) + '</b> applied \u2014 ' + esc(res.rule.label) + '.'; msg.className = 'promo-msg is-good'; track('promo_applied', { code: promo }); }
    render();
  }

  var SHIP_FLAT = 13.99, SHIP_FREE_AT = 150;
  function shipping() { return cart.length === 0 || subtotal() >= SHIP_FREE_AT ? 0 : SHIP_FLAT; }
  function orderTotal() { return subtotal() + shipping(); }

  function render() {
    var n = count();
    if (badge) { badge.textContent = n; badge.hidden = n === 0; }
    if (!drawer) return;
    listEl.innerHTML = cart.map(lineHTML).join('');
    emptyEl.hidden = cart.length > 0;
    renderSuggest();
    subEl.textContent = money(orderTotal());
    (function () {
      var row = drawer.querySelector('.cart-discount');
      if (!row) return;
      var d = discount();
      row.hidden = !(d > 0);
      if (d > 0) {
        row.querySelector('.cart-disc-label').textContent = 'Discount' + (promo ? ' (' + promo + ')' : '');
        row.querySelector('.cart-disc-amt').textContent = '\u2212' + money(d);
      }
      var input = drawer.querySelector('.promo-input');
      if (input && !input.value && promo) input.value = promo;
      var pm = drawer.querySelector('.promo-msg');
      if (pm && promo && d > 0 && pm.hidden) {
        pm.hidden = false; pm.className = 'promo-msg is-good';
        pm.innerHTML = '<b>' + esc(promo) + '</b> applied \u2014 ' + esc(PROMOS[promo].label) + '.';
      }
    })();
    (function () {
      var row = drawer.querySelector('.cart-subtotal');
      if (!row) return;
      var note = drawer.querySelector('.cart-ship-note');
      if (!note) {
        note = document.createElement('p');
        note.className = 'cart-ship-note';
        note.style.cssText = 'margin:2px 0 8px;font-size:12px;color:#aeb7c4;text-align:right';
        row.insertAdjacentElement('afterend', note);
      }
      if (cart.length === 0) { note.hidden = true; return; }
      note.hidden = false;
      note.innerHTML = shipping() === 0
        ? 'Includes <b style="color:#5fbe8b">free US shipping</b>'
        : 'Includes ' + money(SHIP_FLAT) + ' US shipping \u2014 free over ' + money(SHIP_FREE_AT);
    })();
    (function(){ var sp=drawer.querySelector('.ship-progress'); if(!sp) return; var TH=SHIP_FREE_AT, st=subtotal(); if(cart.length===0){ sp.hidden=true; return; } sp.hidden=false; var fl=sp.querySelector('.sp-fill'), lb=sp.querySelector('.sp-label'); if(st>=TH){ sp.classList.add('done'); fl.style.width='100%'; lb.innerHTML='\u2713 You\u2019ve unlocked <b>free US shipping</b>'; } else { sp.classList.remove('done'); fl.style.width=Math.min(100,Math.round(st/TH*100))+'%'; lb.innerHTML='You\u2019re <b>'+money(TH-st)+'</b> away from free US shipping'; } })();
    var checkoutBtn = drawer.querySelector('.cart-checkout');
    if (checkoutBtn && !coViewOpen() && !sentOpen()) checkoutBtn.disabled = cart.length === 0;
    if (coViewOpen()) fillRecap();
  }

  function coViewOpen() { return coView && !coView.hidden; }
  function sentOpen() { return sent && !sent.hidden; }

  function scrollTop() { var s = drawer && drawer.querySelector('.cart-scroll'); if (s) s.scrollTop = 0; }

  function fillRecap() {
    if (!drawer) return;
    var box = drawer.querySelector('.co-recap');
    if (!box) return;
    box.hidden = !coViewOpen();
    if (box.hidden) return;
    box.querySelector('.co-recap-list').innerHTML = cart.map(function (i) {
      return '<div class="co-recap-line"><span>' + esc(i.name) + '<i class="crl-q">\u00d7' + i.qty + '</i></span><b>' + money(lineTotal(i)) + '</b></div>';
    }).join('');
  }

  function showCartView() {
    if (!drawer) return;
    drawer.classList.remove('co-mode');
    drawer.classList.remove('pay-mode');
    cartView.hidden = false; coView.hidden = true; sent.hidden = true;
    drawer.querySelector('.cart-title').textContent = 'Your cart';
    drawer.querySelector('.cart-subtotal').hidden = false;
    drawer.querySelector('.cart-checkout').hidden = false;
    drawer.querySelector('.cart-back').hidden = true;
    drawer.querySelector('.cart-send').hidden = true;
    drawer.querySelector('.cart-foot-note').hidden = false;
    render();
    fillRecap();
    scrollTop();
  }

  /* The referral field is left blank on purpose — the customer types their own
     code or nothing at all. The code from a referral link is still captured and
     reported separately as irrp_link_code, so attribution is not lost. */
  function prefillRef() {}

  function goCheckout() {
    if (cart.length === 0) return;
    track('begin_checkout', { value: subtotal() });
    drawer.classList.remove('pay-mode');
    drawer.classList.add('co-mode');
    cartView.hidden = true; coView.hidden = false; sent.hidden = true;
    drawer.querySelector('.cart-title').textContent = 'Checkout';
    drawer.querySelector('.cart-subtotal').hidden = false;
    drawer.querySelector('.cart-checkout').hidden = true;
    drawer.querySelector('.cart-back').hidden = false;
    drawer.querySelector('.cart-send').hidden = false;
    drawer.querySelector('.cart-foot-note').hidden = false;
    fillReconBanner();
    fillAddonBanner();
    prefillRef();
    fillRecap();
    scrollTop();
    if (window.matchMedia && window.matchMedia('(min-width: 901px)').matches) {
      var f = coForm.querySelector('[name=name]');
      if (f && !f.value) setTimeout(function () { f.focus({ preventScroll: true }); }, 60);
    }
  }

  function sendOrder() {
    var _hp = coForm.querySelector('[name=website]'); if (_hp && _hp.value) { return; }
    var name = (coForm.querySelector('[name=name]').value || '').trim();
    var email = (coForm.querySelector('[name=email]').value || '').trim();
    var street = (coForm.querySelector('[name=street]').value || '').trim();
    var city = (coForm.querySelector('[name=city]').value || '').trim();
    var state = (coForm.querySelector('[name=state]').value || '').trim();
    var zip = (coForm.querySelector('[name=zip]').value || '').trim();
    var refEl = coForm.querySelector('[name=refcode]');
    var refcode = refEl ? (refEl.value || '').trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 32) : '';
    var bad = false;
    var checks = {
      name: !!name,
      email: /.+@.+\..+/.test(email),
      street: !!street,
      city: !!city,
      state: /^[A-Za-z]{2}$/.test(state),
      zip: /^\d{5}(-\d{4})?$/.test(zip)
    };
    Object.keys(checks).forEach(function (k) {
      var el = coForm.querySelector('[name=' + k + ']');
      el.classList.toggle('co-invalid', !checks[k]);
      if (!checks[k]) bad = true;
    });
    if (bad) return;
    var addr = street + ', ' + city + ', ' + state.toUpperCase() + ' ' + zip;
    var geoAddr = street + ', ' + city + ', ' + state.toUpperCase() + ' ' + zip;
    var addrEl = coForm.querySelector('[name=zip]');
    var noteEl = coForm.querySelector('.co-addr-note');
    if (!noteEl) { noteEl = document.createElement('p'); noteEl.className = 'co-addr-note'; coForm.querySelector('.co-row').insertAdjacentElement('afterend', noteEl); }
    if (window.__sbAddrPass !== geoAddr) {
      noteEl.className = 'co-addr-note'; noteEl.textContent = 'Checking address\u2026';
      var sendBtn = drawer.querySelector('.cart-send'); if (sendBtn) sendBtn.disabled = true;
      /* Address verification must NEVER block a sale. Nominatim is rate-limited and
         can stall without erroring, so we race it against a hard timeout and fall
         through to the order on anything other than a clean "not found". */
      var settled = false;
      function release() { if (sendBtn) sendBtn.disabled = false; }
      function proceed() {
        if (settled) return; settled = true;
        release();
        window.__sbAddrPass = geoAddr;
        reallySend(name, email, addr, refcode);
      }
      var geoTimer = setTimeout(function () {
        if (settled) return;
        noteEl.className = 'co-addr-note'; noteEl.textContent = '';
        proceed();
      }, 6000);
      fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=' + encodeURIComponent(geoAddr))
        .then(function (r) { return r.json(); })
        .then(function (results) {
          if (settled) return;
          clearTimeout(geoTimer);
          if (results && results.length) {
            noteEl.className = 'co-addr-note ok';
            noteEl.textContent = '\u2713 Address found: ' + results[0].display_name.slice(0, 90);
            proceed();
          } else {
            settled = true; release();
            noteEl.className = 'co-addr-note warn';
            noteEl.textContent = 'Address not verified.';
            showAddrPopup(geoAddr, function () { reallySend(name, email, addr, refcode); });
          }
        })
        .catch(function () { clearTimeout(geoTimer); proceed(); });
      return;
    }
    reallySend(name, email, addr, refcode);
  }

  function showAddrPopup(addrText, onUseAnyway) {
    var pop = document.createElement('div');
    pop.className = 'addr-pop';
    pop.innerHTML =
      '<div class="addr-pop-card" role="alertdialog" aria-labelledby="addr-pop-title">' +
        '<h3 id="addr-pop-title">We couldn\u2019t verify this address</h3>' +
        '<p class="addr-pop-addr">' + esc(addrText) + '</p>' +
        '<p class="addr-pop-sub">It may still be correct \u2014 but a typo here means your package can\u2019t be delivered. Please double-check the street, city, state, and ZIP.</p>' +
        '<div class="addr-pop-btns">' +
          '<button type="button" class="btn btn-primary addr-pop-edit">Let me fix it</button>' +
          '<button type="button" class="btn btn-ghost addr-pop-use">It\u2019s correct \u2014 use as written</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(pop);
    pop.querySelector('.addr-pop-edit').addEventListener('click', function () { pop.remove(); });
    pop.querySelector('.addr-pop-use').addEventListener('click', function () { pop.remove(); onUseAnyway(); });
    pop.addEventListener('click', function (e) { if (e.target === pop) pop.remove(); });
  }

  var submitting = false;
  function reallySend(name, email, addr, refcode, keepOrderNo) {
    if (submitting) return;                      // no double-submits
    submitting = true;
    var sendBtn0 = drawer.querySelector('.cart-send');
    if (sendBtn0) sendBtn0.disabled = true;
    refcode = (refcode || '').toUpperCase();   // only what was actually entered
    var orderNo = keepOrderNo || ('SB-' + Date.now().toString(36).toUpperCase().slice(-6) + Math.floor(Math.random() * 36).toString(36).toUpperCase());
    var shipCost = shipping();
    var orderTot = orderTotal();
    var total = money(orderTot);

    var lines = cart.map(function (i) {
      return '  \u2022 ' + i.name + '  \u00d7 ' + i.qty + '   = ' + money(lineTotal(i));
    }).join('\n');
    var recapHtml = '<div class="pay-recap"><div class="pay-recap-title">Your order</div>' +
      cart.map(function (i) { return '<div class="pay-recap-row"><span>' + esc(i.name) + ' \u00d7 ' + i.qty + '</span><span>' + money(lineTotal(i)) + '</span></div>'; }).join('') +
      (discount() > 0 ? '<div class="pay-recap-row"><span>Discount (' + esc(promo) + ')</span><span>\u2212' + money(discount()) + '</span></div>' : '') +
      '<div class="pay-recap-row"><span>US shipping</span><span>' + (shipCost ? money(shipCost) : 'FREE') + '</span></div>' +
      '<div class="pay-recap-row pay-recap-total"><span>Total due</span><span>' + total + '</span></div></div>';
    var rule = '----------------------------------------';
    var body =
      'NEW ORDER ' + orderNo + ' \u2014 Stacked Biologics\n' + rule + '\n' + lines + '\n' + rule +
      (discount() > 0 ? '\nDiscount code ' + promo + ': \u2212' + money(discount()) : '') +
      '\nSubtotal: ' + money(subtotal()) +
      '\nUS shipping: ' + (shipCost ? money(shipCost) : 'FREE (order over ' + money(SHIP_FREE_AT) + ')') +
      '\nTOTAL DUE: ' + total + '\n\n' +
      'CUSTOMER\nName: ' + name + '\nEmail: ' + email + '\nShip to:\n' + addr + '\n\n' +
      'PAYMENT: Venmo @ProjectStacked or Cash App $ProjectStacked \u2014 notes must include: ' + name + ' / ' + orderNo + '\n\n' +
      (refcode ? 'REFERRED BY (RPP): ' + refcode + '\n' + (window.sbReferral && window.sbReferral() === refcode ? '  (matched the referral link this visitor arrived on)' : '  (entered at checkout \u2014 verify against the partner list)') + '\n\n' : '') +
      'Research use only. Buyer confirms they are 21+ and a qualified researcher.';

    /* Keep a durable copy BEFORE submitting. If the request fails, times out or
       the connection drops, the order is still recoverable and the cart is not
       destroyed. */
    try {
      localStorage.setItem('sb-pending-order', JSON.stringify({
        orderNo: orderNo, name: name, email: email, addr: addr, refcode: refcode,
        items: cart.map(function (i) { return { id: i.id, name: i.name, qty: i.qty, price: i.price }; }),
        total: total, body: body, ts: Date.now(), status: 'submitting'
      }));
    } catch (e) {}

    if (window.Tawk_API) {
      try {
        if (typeof window.Tawk_API.setAttributes === 'function') window.Tawk_API.setAttributes({ name: name, email: email }, function () {});
        /* Order number + totals only — the shipping address and line items stay
           out of the chat vendor. */
        if (typeof window.Tawk_API.addEvent === 'function') window.Tawk_API.addEvent('order-submitted', {
          order_number: orderNo, items: String(count()), total: total
        }, function () {});
      } catch (ex) {}
    }
    var copied = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(body).then(function(){ copied = true; }).catch(function(){}); } } catch (ex) {}
    var subject = 'New order ' + orderNo + ' \u2014 ' + name + ' (' + count() + ' item' + (count() === 1 ? '' : 's') + ', ' + total + ')';

    /* EMAIL STATE OF PLAY (read before changing any address here)

       Web3Forms -> the order notification. This is the channel that actually works.
       Its recipient is baked into WEB3FORMS_KEY, not set in this file.

       FormSubmit -> was meant to carry the customer's receipt via _autoresponse.
       It does NOT work and cannot: FormSubmit's own docs state _autoresponse will
       not fire for AJAX submissions or when reCAPTCHA is disabled, and this call is
       both. The request still returns success:true because the form copy IS accepted
       -- that success says nothing about the customer receiving anything. Never
       surface it to the customer as "receipt sent".

       ADDRESSES: order mail goes to orders@; the general inquiry form on
       how-to-order.html stays on info@ (confirmed receiving). sales@ BOUNCES -- it
       was an alias of scott@ that never delivered, and that single fault is what
       broke FormSubmit activation and Web3Forms key verification alike. scott@ is
       the real underlying mailbox. Customer receipts stay manual (reply from the
       inbox, or the customer taps "Email me a copy") until order mail moves
       server-side. */
    var sentOk = false;
    var payload = {
      access_key: WEB3FORMS_KEY,
      subject: subject,
      from_name: 'Stacked Biologics Orders',
      replyto: email,          // reply straight to the customer from the order email
      name: name,
      email: email,
      order_number: orderNo,
      shipping_address: addr,
      discount_code: (discount() > 0 && promo) ? promo : '',
      irrp_referral: refcode || '',
      irrp_link_code: (window.sbReferral && window.sbReferral()) || '',
      message: body
    };
    function autoResponse() {
      return [
        'Thanks for your order with Stacked Biologics.',
        '',
        'ORDER NUMBER: ' + orderNo,
        'TOTAL DUE: ' + total,
        '',
        '--- HOW TO PAY (choose either) ---',
        '  Venmo:    @ProjectStacked    https://venmo.com/u/ProjectStacked',
        '  Cash App: $ProjectStacked    https://cash.app/$ProjectStacked',
        '',
        'IMPORTANT: put this exact note on the payment so we can match it to you:',
        '  ' + name + ' \u2014 ' + orderNo,
        '',
        'Once payment clears we confirm by email and ship within 2 business days,',
        'with 2-day tracked delivery. Nothing ships before payment is confirmed.',
        '',
        '--- YOUR ORDER ---',
        body,
        '',
        'All products are sold for laboratory research use only (RUO) and are not',
        'for human or veterinary use.',
        '',
        'Questions? Just reply to this email.',
        'Stacked Biologics \u2014 orders@stackedbiologics.com'
      ].join('\n');
    }
    /* No automatic customer receipt is possible on this stack today: FormSubmit's
       _autoresponse explicitly does not fire for AJAX submissions or when reCAPTCHA
       is disabled, and this call is both. So NEVER tell the customer a receipt was
       emailed. We confirm what is actually true (we received the order) and hand them
       a one-tap way to mail themselves the details. Revisit when order mail moves
       server-side (WooCommerce) or Web3Forms Pro's autoresponder is in place. */
    function setReceipt() {}
    function paintReceipt() {}
    var RECEIPT_TO = 'orders@stackedbiologics.com';   // order mail goes here and nowhere else
    function receiptPayload() {
      return JSON.stringify({
          _subject: subject + ' (customer receipt copy)',
          _captcha: 'false',
          _template: 'table',
          _autoresponse: autoResponse(),
          _replyto: email,
          name: name,
          email: email,
          order_number: orderNo,
          total_due: total,
          shipping_address: addr,
          order: body
      });
    }
    function postReceipt(to) {
      return fetch('https://formsubmit.co/ajax/' + to, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: receiptPayload()
      }).then(function (r) { return r.json(); })
        .then(function (d) { return !!(d && String(d.success) === 'true'); });
    }
    try {
      postReceipt(RECEIPT_TO).catch(function () {});
    } catch (ex) {}
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (d) {
      finish(!!(d && d.success === true));
    }).catch(function () { finish(false); });

    function finish(ok) {
      submitting = false;
      sentOk = ok;
      if (ok) {
        /* Only now is the order safely received. Clearing any earlier would wipe
           the customer's cart on a failed request. */
        cart = []; save();
        try { localStorage.removeItem('sb-pending-order'); } catch (e) {}
        track('submit_order', { value: orderTot });
        var ttl = drawer.querySelector('.cart-title');
        if (ttl) ttl.textContent = 'Thank you';
        render();
      } else {
        if (sendBtn0) sendBtn0.disabled = false;
        try {
          var s = JSON.parse(localStorage.getItem('sb-pending-order') || 'null');
          if (s) { s.status = 'failed'; localStorage.setItem('sb-pending-order', JSON.stringify(s)); }
        } catch (e) {}
      }
      showSentMsg(ok);
    }

    function showSentMsg(ok) {
      var msg = drawer.querySelector('.cart-sent p');
      var h = drawer.querySelector('.cart-sent h3');
      if (h) h.textContent = ok ? 'Order received — now submit payment' : 'Almost there';
      if (!msg) return;
      if (ok) {
        msg.innerHTML = '\u2713 Order received \u2014 <b>' + orderNo + '</b>. One last step \u2014 send your payment to lock it in:';
        var mailBody = 'Your Stacked Biologics order\n\nORDER NUMBER: ' + orderNo + '\nTotal due: ' + total +
          '\n\nTO PAY \u2014 either one:\n  \u2022 Venmo: @ProjectStacked\n  \u2022 Cash App: $ProjectStacked\n\nPayment note must read: ' + name + ' \u2014 ' + orderNo +
          '\n\nWe ship within 2 business days of cleared payment, 2-day tracked delivery.\n\n' + body;
        var mailtoSelf = 'mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent('Your Stacked Biologics order ' + orderNo) + '&body=' + encodeURIComponent(mailBody);
        var pay = document.createElement('div');
        pay.className = 'venmo-pay';
        pay.innerHTML =
          '<div class="pay-banner">\u26A0 Your order ships after payment \u2014 pay now</div>' +
          /* Two real column wrappers, not grid-column assignments: assigning columns
             on individual items still gives each one its own row, so the panel height
             stayed the sum of every item instead of the taller column. */
          '<div class="pay-col pay-col--order">' +
          recapHtml +
          '<p class="venmo-amt">Amount due<br><b>' + total + '</b></p>' +
          '<p class="venmo-order">Order <b>' + orderNo + '</b></p>' +
          '<div class="pay-note-box"><b>Put this in the payment note</b>' +
            '<div class="pay-copy-row"><code class="pay-copy-text">' + esc(name) + ' \u2014 ' + orderNo + '</code>' +
            '<button type="button" class="pay-copy-btn" data-copy="' + esc(name) + ' \u2014 ' + orderNo + '">Copy</button></div>' +
            '<span>This is how we match your payment to your order.</span></div>' +
          '<p class="pay-done">Once it lands we confirm by email and ship within 2 business days.</p>' +
          '<p class="pay-receipt is-note">Keep a copy for your records \u2014 tap <b>Email me a copy</b> below. We\u2019ve got your order either way, and we\u2019ll reply to <b>' + esc(email) + '</b> once payment clears.</p>' +
          '<a class="btn pay-mail-self" href="' + mailtoSelf + '">\u2709 Email me a copy of this order</a>' +
          '</div>' +
          '<div class="pay-col pay-col--how">' +
          '<p class="venmo-hint"><b>Pay with Venmo or Cash App</b></p>' +
          '<div class="pay-ctas">' +
            '<a class="btn pay-cta pay-cta--venmo" href="https://venmo.com/u/ProjectStacked" target="_blank" rel="noopener">Pay with Venmo \u2192</a>' +
            '<a class="btn pay-cta pay-cta--cash" href="https://cash.app/$ProjectStacked" target="_blank" rel="noopener">Pay with Cash App \u2192</a>' +
          '</div>' +
          '<p class="venmo-hint">or scan a code with your phone:</p>' +
          '<div class="pay-qrs">' +
            '<a class="pay-qr pay-qr--venmo" href="https://venmo.com/u/ProjectStacked" target="_blank" rel="noopener">' +
              '<span class="pay-qr-head"><img src="venmo.svg" alt="" width="18" height="18">Venmo</span>' +
              '<span class="pay-qr-tile"><img src="venmo-qr-code.png" alt="Venmo QR code for @ProjectStacked"></span>' +
              '<b class="pay-qr-handle">@ProjectStacked</b>' +
              '<span class="pay-qr-cta">Open Venmo \u2192</span>' +
            '</a>' +
            '<a class="pay-qr pay-qr--cash" href="https://cash.app/$ProjectStacked" target="_blank" rel="noopener">' +
              '<span class="pay-qr-head"><img src="cashapp.svg" alt="" width="18" height="18">Cash App</span>' +
              '<span class="pay-qr-tile"><img src="cashapp-qr.svg" alt="Cash App QR code for $ProjectStacked"></span>' +
              '<b class="pay-qr-handle">$ProjectStacked</b>' +
              '<span class="pay-qr-cta">Open Cash App \u2192</span>' +
            '</a>' +
          '</div>' +
          '<p class="pay-qr-note">Either app works \u2014 scan its code or tap the card.</p>' +
          '</div>' +
          '<p class="pay-privacy">\uD83D\uDD12 Your details are used only to fulfil and ship this order \u2014 never sold or shared.</p>';
        msg.insertAdjacentElement('afterend', pay);
        paintReceipt();   // the pay screen exists now — apply whatever the receipt call returned
        var copyBtn = pay.querySelector('.pay-copy-btn');
        if (copyBtn) copyBtn.addEventListener('click', function () {
          var txt = copyBtn.getAttribute('data-copy');
          function legacyCopy(t) { try { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.focus(); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); } catch (e) {} }
          function flash() { copyBtn.textContent = '\u2713 Copied'; copyBtn.classList.add('copied'); setTimeout(function () { copyBtn.textContent = 'Copy'; copyBtn.classList.remove('copied'); }, 2000); }
          if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(flash).catch(function () { legacyCopy(txt); flash(); }); }
          else { legacyCopy(txt); flash(); }
        });
      } else {
        var subj = encodeURIComponent(subject), bd = encodeURIComponent(body);
        msg.innerHTML = 'We couldn\u2019t reach the order service, so <b>nothing has been submitted yet</b> \u2014 your cart and details are still saved.' + (copied ? ' The full order is also on your clipboard.' : '');
        var old = drawer.querySelector('.send-retry'); if (old) old.remove();
        var box = document.createElement('div');
        box.className = 'send-retry';
        box.innerHTML =
          '<button type="button" class="btn btn-primary send-retry-btn">Try again</button>' +
          '<a class="btn btn-ghost" href="mailto:orders@stackedbiologics.com?subject=' + subj + '&body=' + bd + '">Email the order instead</a>' +
          '<button type="button" class="btn btn-ghost send-back-btn">Back to my cart</button>';
        msg.insertAdjacentElement('afterend', box);
        box.querySelector('.send-retry-btn').addEventListener('click', function () {
          box.remove();
          if (h) h.textContent = 'Submitting your order\u2026';
          msg.textContent = 'Sending your order\u2026';
          reallySend(name, email, addr, refcode, orderNo);
        });
        box.querySelector('.send-back-btn').addEventListener('click', function () { box.remove(); showCartView(); });
      }
    }

    /* The payment step keeps the full-page frame. Dropping straight back to the
       narrow 560px drawer forced ~1000px of scrolling on desktop while 600px of
       screen width sat unused. */
    drawer.classList.remove('co-mode');
    drawer.classList.add('pay-mode');
    var rc = drawer.querySelector('.co-recap'); if (rc) rc.hidden = true;
    cartView.hidden = true; coView.hidden = true; sent.hidden = false;
    var msg0 = drawer.querySelector('.cart-sent p');
    if (msg0) msg0.textContent = 'Sending your order\u2026';
    var h0 = drawer.querySelector('.cart-sent h3');
    if (h0) h0.textContent = 'Submitting your order\u2026';
    drawer.querySelector('.cart-title').textContent = 'Submitting\u2026';
    drawer.querySelector('.cart-subtotal').hidden = true;
    drawer.querySelector('.cart-checkout').hidden = true;
    drawer.querySelector('.cart-back').hidden = true;
    drawer.querySelector('.cart-send').hidden = true;
    drawer.querySelector('.cart-foot-note').hidden = true;
    render();
    scrollTop();
  }

  function openDrawer() {
    if (!drawer) buildDrawer();
    if (!sentOpen()) showCartView();
    drawer.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(function () { if (!drawer.classList.contains('open')) { var vp = drawer.querySelector('.venmo-pay'); if (vp) vp.remove(); showCartView(); } }, 250);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.price-tiers .tier');
    if (t) {
      var src = document.querySelector('.order-btn');
      if (src) {
        e.preventDefault();
        var tname = src.getAttribute('data-product') || 'Research compound';
        var tid = src.getAttribute('data-id') || tname;
        var tm = (src.getAttribute('data-price') || '').match(/[\d.]+/);
        var siblings = Array.prototype.slice.call(t.parentNode.querySelectorAll('.tier'));
        var qty = siblings.indexOf(t) + 1;
        var cur = find(tid);
        var target = qty;
        add(tid, tname, tm ? parseFloat(tm[0]) : 0, src.getAttribute('data-unit') || '', parseTiers(src.getAttribute('data-tiers')), parseFloat(src.getAttribute('data-over')) || 0, cur ? Math.max(1, target - cur.qty) : target);
        return;
      }
    }
    var b = e.target.closest && e.target.closest('.order-btn');
    if (!b) return;
    e.preventDefault();
    var name = b.getAttribute('data-product') || 'Research compound';
    var id = b.getAttribute('data-id') || name;
    var priceStr = b.getAttribute('data-price') || '';
    var m = priceStr.match(/[\d.]+/);
    var price = m ? parseFloat(m[0]) : 0;
    add(id, name, price, b.getAttribute('data-unit') || '', parseTiers(b.getAttribute('data-tiers')), parseFloat(b.getAttribute('data-over')) || 0, 1, parseInt(b.getAttribute('data-lyo'), 10) || 0);
  });
  document.addEventListener('click', function (e) {
    var card = e.target.closest && e.target.closest('.bundle-card[data-stack]');
    if (!card) return;
    if (e.target.closest('button, a, input, label')) return;
    window.location.href = card.getAttribute('data-stack');
  });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  // Address autosuggest on the street field (Nominatim, debounced)
  var US_ST = {'alabama':'AL','alaska':'AK','arizona':'AZ','arkansas':'AR','california':'CA','colorado':'CO','connecticut':'CT','delaware':'DE','florida':'FL','georgia':'GA','hawaii':'HI','idaho':'ID','illinois':'IL','indiana':'IN','iowa':'IA','kansas':'KS','kentucky':'KY','louisiana':'LA','maine':'ME','maryland':'MD','massachusetts':'MA','michigan':'MI','minnesota':'MN','mississippi':'MS','missouri':'MO','montana':'MT','nebraska':'NE','nevada':'NV','new hampshire':'NH','new jersey':'NJ','new mexico':'NM','new york':'NY','north carolina':'NC','north dakota':'ND','ohio':'OH','oklahoma':'OK','oregon':'OR','pennsylvania':'PA','rhode island':'RI','south carolina':'SC','south dakota':'SD','tennessee':'TN','texas':'TX','utah':'UT','vermont':'VT','virginia':'VA','washington':'WA','west virginia':'WV','wisconsin':'WI','wyoming':'WY','district of columbia':'DC'};
  var sugTimer, sugBox;
  document.addEventListener('input', function (e) {
    var st = e.target;
    if (!st.name || st.name !== 'street' || !st.closest('.checkout-view')) return;
    clearTimeout(sugTimer);
    var q = st.value.trim();
    if (q.length < 5) { if (sugBox) sugBox.hidden = true; return; }
    sugTimer = setTimeout(function () {
      fetch('https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=4&countrycodes=us&q=' + encodeURIComponent(q))
        .then(function (r) { return r.json(); })
        .then(function (results) {
          if (!sugBox) {
            sugBox = document.createElement('div');
            sugBox.className = 'addr-suggest';
            st.parentNode.style.position = 'relative';
            st.parentNode.appendChild(sugBox);
          }
          if (!results || !results.length) { sugBox.hidden = true; return; }
          sugBox.innerHTML = '';
          results.forEach(function (res) {
            var a = res.address || {};
            var road = ((a.house_number ? a.house_number + ' ' : '') + (a.road || '')).trim();
            if (!road) return;
            var cityV = a.city || a.town || a.village || a.hamlet || '';
            var stAbbr = US_ST[String(a.state || '').toLowerCase()] || '';
            var item = document.createElement('button');
            item.type = 'button';
            item.className = 'addr-suggest-item';
            item.textContent = res.display_name.length > 72 ? res.display_name.slice(0, 72) + '\u2026' : res.display_name;
            item.addEventListener('click', function () {
              var form = st.closest('.checkout-view');
              st.value = road;
              if (cityV) form.querySelector('[name=city]').value = cityV;
              if (stAbbr) form.querySelector('[name=state]').value = stAbbr;
              if (a.postcode) form.querySelector('[name=zip]').value = a.postcode.slice(0, 10);
              sugBox.hidden = true;
            });
            sugBox.appendChild(item);
          });
          sugBox.hidden = sugBox.children.length === 0;
        }).catch(function () { if (sugBox) sugBox.hidden = true; });
    }, 450);
  });
  document.addEventListener('click', function (e) {
    if (sugBox && !e.target.closest('.addr-suggest') && !(e.target.name === 'street')) sugBox.hidden = true;
  });

  buildBtn();
  if (refreshPrices()) save();
  render();
  window.addEventListener('sb-unlocked', render);
})();

// Live stock from Google Sheet (read-only; fails silent -> site shows baked-in state)
(function () {
  var SHEET = 'https://docs.google.com/spreadsheets/d/1x-R4Hz-FSXOfbepuhZ862iFHHJFiEJs6RziRlnw4-BM/gviz/tq?tqx=out:csv';
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  fetch(SHEET).then(function (r) { return r.text(); }).then(function (csv) {
    var rows = csv.trim().split('\n').map(function (line) {
      var f = []; var m; var re = /"([^"]*)"/g;
      while ((m = re.exec(line))) f.push(m[1].trim());
      return f;
    });
    var head = rows.shift().map(norm);
    var iId = head.indexOf('id'), iStock = head.indexOf('instock'), iQty = head.indexOf('quantity');
    if (iId < 0 || iStock < 0) return;
    var stock = {};
    rows.forEach(function (r) {
      if (!r[iId]) return;
      stock[norm(r[iId])] = { ok: norm(r[iStock]) === 'yes', qty: iQty >= 0 ? parseInt(r[iQty], 10) : NaN };
    });
    function lookup(id) { return stock[norm(id)]; }

    document.querySelectorAll('.order-btn').forEach(function (b) {
      var s = lookup(b.getAttribute('data-id') || b.getAttribute('data-product'));
      if (!s) return;
      if (!s.ok || s.qty === 0) {
        b.disabled = true; b.classList.add('oos-btn'); b.textContent = 'Out of stock';
      } else if (s.qty > 0 && s.qty <= 5 && !document.querySelector('.low-stock-note')) {
        var n = document.createElement('p');
        n.className = 'low-stock-note';
        n.textContent = 'Low stock \u2014 only ' + s.qty + ' left';
        var strip = document.querySelector('.price-tiers');
        if (strip) strip.insertAdjacentElement('beforebegin', n);
      }
    });

    document.querySelectorAll('a.product-card[href]').forEach(function (card) {
      var s = lookup((card.getAttribute('href') || '').replace('.html', ''));
      if (!s) return;
      if (!s.ok || s.qty === 0) {
        card.classList.add('is-soon');
        var more = card.querySelector('.pc-more'); if (more) { more.classList.add('muted'); more.textContent = 'Out of stock'; }
        var top = card.querySelector('.pc-top > div');
        if (top && !top.querySelector('.tag.soon')) {
          var t = document.createElement('span'); t.className = 'tag soon'; t.textContent = 'Out of stock';
          top.appendChild(t);
        }
      }
    });
  }).catch(function () {});
})();

// Signup band -> tawk.to Contacts
(function () {
  var form = document.getElementById('signup-form');
  if (!form) return;
  var note = document.getElementById('signup-note');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var _hp = form.querySelector('[name=website]'); if (_hp && _hp.value) { form.reset(); return; }
    var email = (form.querySelector('input[name="email"]').value || '').trim();
    if (!email) return;
    function ok() {
      form.style.display = 'none';
      if (note) {
        note.textContent = "You're on the list — thanks for subscribing.";
        note.style.color = '#e0c45a';
        note.style.fontSize = '0.95rem';
      }
    }
    function fallback() {
      window.location.href = 'mailto:orders@stackedbiologics.com?subject=Subscribe%20me&body=' + encodeURIComponent(email);
    }
    if (window.Tawk_API && typeof window.Tawk_API.setAttributes === 'function') {
      try {
        window.Tawk_API.setAttributes({ email: email }, function (err) { err ? fallback() : ok(); });
        if (typeof window.Tawk_API.addTags === 'function') window.Tawk_API.addTags(['newsletter-signup'], function () {});
        if (typeof window.Tawk_API.addEvent === 'function') window.Tawk_API.addEvent('newsletter-signup', { email: email }, function () {});
      } catch (ex) { fallback(); }
    } else {
      fallback();
    }
  });
})();

// Email discount gate — unlock multi-buy tiers by submitting an email (stored in tawk.to)
(function () {
  var KEY = 'sb-unlocked';
  function unlocked() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
  var modal, input, errEl;

  function build() {
    modal = document.createElement('div');
    modal.className = 'gate-modal';
    modal.hidden = true;
    modal.innerHTML =
      '<div class="gate-backdrop" data-gate-close></div>' +
      '<div class="gate-card" role="dialog" aria-modal="true" aria-labelledby="gate-title">' +
        '<button class="gate-x" type="button" data-gate-close aria-label="Close">&times;</button>' +
        '<p class="gate-eyebrow">Member pricing</p>' +
        '<h2 id="gate-title">Enter your email to receive up to 20% off your order</h2>' +
        '<p class="gate-sub">Unlock multi-buy discounts on every research compound \u2014 up to 20% off when you order more.</p>' +
        '<form class="gate-form" novalidate>' +
          '<input class="hp-field" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
          '<input name="email" type="email" placeholder="you@lab.com" autocomplete="email" aria-label="Email address" required>' +
          '<button class="btn btn-primary" type="submit">Unlock my discount</button>' +
        '</form>' +
        '<button class="gate-skip" type="button" data-gate-close>No thanks, show full price</button>' +
        '<p class="gate-note">Research use only. We\u2019ll only email catalog &amp; testing updates \u2014 unsubscribe anytime.</p>' +
      '</div>';
    document.body.appendChild(modal);
    input = modal.querySelector('input[name=email]');
    modal.querySelector('.gate-form').addEventListener('submit', function (e) { e.preventDefault(); var _hp = modal.querySelector('[name=website]'); if (_hp && _hp.value) { close(); return; } submit(); });
    modal.addEventListener('click', function (e) { if (e.target.closest('[data-gate-close]')) close(); });
  }
  function open() { if (!modal) build(); modal.hidden = false; setTimeout(function () { try { input.focus(); } catch (e) {} }, 60); }
  function close() { if (modal) modal.hidden = true; }

  function submit() {
    var email = (input.value || '').trim();
    if (!/.+@.+\..+/.test(email)) { input.classList.add('co-invalid'); return; }
    if (window.Tawk_API) {
      try {
        if (typeof window.Tawk_API.setAttributes === 'function') window.Tawk_API.setAttributes({ email: email }, function () {});
        if (typeof window.Tawk_API.addTags === 'function') window.Tawk_API.addTags(['discount-unlock'], function () {});
        if (typeof window.Tawk_API.addEvent === 'function') window.Tawk_API.addEvent('discount-unlock', { email: email }, function () {});
      } catch (ex) {}
    }
    try {
      fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ access_key: WEB3FORMS_KEY, subject: 'Discount signup \u2014 ' + email, from_name: 'Stacked Biologics Site', signup_email: email, message: 'Discount signup: ' + email + ' (page: ' + location.pathname + ')' })
      });
    } catch (ex) {}
    try { localStorage.setItem(KEY, email); } catch (e) {}
    document.body.classList.remove('discounts-locked');
    document.querySelectorAll('.unlock-btn').forEach(function (b) {
      var d = document.createElement('p');
      d.className = 'unlock-done';
      d.textContent = '\u2713 Up to 20% off unlocked \u2014 applied in your cart.';
      b.replaceWith(d);
    });
    window.dispatchEvent(new Event('sb-unlocked'));
    close();
  }

  function init() {
    var strip = document.querySelector('.price-tiers');
    if (unlocked()) return;
    document.body.classList.add('discounts-locked');
    if (strip) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'unlock-btn';
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' +
        'Unlock up to 20% off';
      btn.addEventListener('click', open);
      strip.insertAdjacentElement('afterend', btn);
    }
    document.addEventListener('click', function (e) {
      if (document.body.classList.contains('discounts-locked') && e.target.closest('.price-tiers .tier')) { open(); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    /* Auto-open DISABLED. This modal used to fire 60s into a session, landing on
       top of the age gate, intro video, cookie bar and welcome offer — five
       interruptions before a visitor reached a product page. The unlock is now
       user-initiated only: the "Unlock up to 20% off" button and a click on the
       price-tier strip both still open it, so multi-buy pricing is unchanged.
       To restore the popup, re-add: setTimeout(open, 60000) behind the
       'sb-gate-seen' sessionStorage check. */
  }
  init();
})();


/* Catalog carousel + category filter (index) */
(function () {
  var carousel = document.querySelector('.cat-carousel');
  if (carousel) {
    var track = carousel.querySelector('.cc-track');
    var slides = carousel.querySelectorAll('.cc-slide');
    var dotsWrap = carousel.querySelector('.cc-dots');
    var i = 0, timer = null, n = slides.length;
    var dots = [];
    if (dotsWrap) {
      dotsWrap.innerHTML = '';
      for (var _d = 0; _d < n; _d++) {
        var _b = document.createElement('button');
        _b.type = 'button';
        _b.className = 'cc-dot' + (_d === 0 ? ' active' : '');
        _b.setAttribute('data-i', _d);
        _b.setAttribute('aria-label', 'Slide ' + (_d + 1));
        dotsWrap.appendChild(_b);
      }
      dots = dotsWrap.querySelectorAll('.cc-dot');
    }
    function go(x) {
      i = (x + n) % n;
      track.style.transform = 'translateX(' + (-i * 100) + '%)';
      dots.forEach(function (d, k) { d.classList.toggle('active', k === i); });
    }
    function dwell() { return i === 0 ? 15000 : 5000; }
    function start() { stop(); timer = setTimeout(function tick() { go(i + 1); timer = setTimeout(tick, dwell()); }, dwell()); }
    function stop() { if (timer) { clearTimeout(timer); timer = null; } }
    dots.forEach(function (d) { d.addEventListener('click', function () { go(parseInt(d.getAttribute('data-i'), 10)); start(); }); });
    var prev = carousel.querySelector('.cc-prev'), next = carousel.querySelector('.cc-next');
    if (prev) prev.addEventListener('click', function (e) { e.preventDefault(); go(i - 1); start(); });
    if (next) next.addEventListener('click', function (e) { e.preventDefault(); go(i + 1); start(); });
    carousel.addEventListener('mouseenter', stop);
    carousel.addEventListener('mouseleave', start);
    start();
  }

  var filter = document.querySelector('.cat-filter');
  var grid = document.getElementById('catalog-grid');
  if (grid) {
    var chips = filter ? filter.querySelectorAll('.cf-chip') : [];
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.product-card'));
    var order = cards.slice();
    var searchInput = document.getElementById('catalog-search');
    var sortSel = document.getElementById('catalog-sort');
    var countEl = document.getElementById('catalog-count');
    var emptyEl = document.getElementById('catalog-empty');
    var activeCat = 'all';
    function priceOf(card) { var el = card.querySelector('.pc-price'); if (!el) return 0; var m = el.textContent.replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? parseFloat(m[0]) : 0; }
    function apply() {
      var q = searchInput ? searchInput.value.trim().toLowerCase() : '';
      var shown = 0;
      cards.forEach(function (card) {
        var cats = (card.getAttribute('data-category') || '').split(' ');
        var okCat = activeCat === 'all' || cats.indexOf(activeCat) >= 0;
        var okQ = !q || (card.textContent || '').toLowerCase().indexOf(q) >= 0;
        var show = okCat && okQ;
        card.classList.toggle('cat-hide', !show);
        if (show) shown++;
      });
      if (sortSel && sortSel.value !== 'featured') {
        var vis = cards.filter(function (c) { return !c.classList.contains('cat-hide'); });
        vis.sort(function (a, b) { return sortSel.value === 'price-asc' ? priceOf(a) - priceOf(b) : priceOf(b) - priceOf(a); });
        vis.forEach(function (c) { grid.appendChild(c); });
      } else {
        order.forEach(function (c) { grid.appendChild(c); });
      }
      if (countEl) countEl.textContent = shown + (shown === 1 ? ' product' : ' products');
      if (emptyEl) emptyEl.hidden = shown !== 0;
    }
    if (filter) filter.addEventListener('click', function (e) {
      var chip = e.target.closest('.cf-chip');
      if (!chip) return;
      activeCat = chip.getAttribute('data-cat');
      chips.forEach(function (c) { c.classList.toggle('active', c === chip); });
      apply();
    });
    if (searchInput) searchInput.addEventListener('input', apply);
    if (sortSel) sortSel.addEventListener('change', apply);
    apply();
  }
})();

/* Reviews — render only when real reviews exist. Add entries like:
   window.SB_REVIEWS = { "ss31-10":[{name:"J.R.",stars:5,text:"…",date:"2026-07"}] }; */
window.SB_REVIEWS = window.SB_REVIEWS || {};
(function(){ document.addEventListener('DOMContentLoaded', function(){ var btn=document.querySelector('.order-btn[data-id]'); if(!btn) return; var id=btn.getAttribute('data-id'); var list=window.SB_REVIEWS[id]; if(!list||!list.length) return; var foot=document.querySelector('.site-footer'); if(!foot) return; var sec=document.createElement('section'); sec.className='section tight'; var avg=list.reduce(function(s,r){return s+(r.stars||5);},0)/list.length; var h='<div class="container narrow reviews"><h2>What researchers say</h2>'; list.forEach(function(r){ var n=r.stars||5; var st='\u2605'.repeat(n)+'\u2606'.repeat(5-n); h+='<div class="review"><span class="r-stars">'+st+'</span><span class="r-name">'+(r.name||'Verified buyer')+'</span><p class="r-text">'+(r.text||'')+'</p></div>'; }); h+='</div>'; sec.innerHTML=h; foot.parentNode.insertBefore(sec,foot); var ld=document.createElement('script'); ld.type='application/ld+json'; ld.textContent=JSON.stringify({"@context":"https://schema.org","@type":"AggregateRating","ratingValue":avg.toFixed(1),"reviewCount":list.length}); document.head.appendChild(ld); }); })();
/* You-may-also-like carousel arrows */
(function () {
  function init() {
    document.querySelectorAll('.rel-carousel').forEach(function (c) {
      var rail = c.querySelector('.related-rail');
      var prev = c.querySelector('.rel-prev'), next = c.querySelector('.rel-next');
      if (!rail || !prev || !next) return;
      function upd() {
        prev.disabled = rail.scrollLeft < 8;
        next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 8;
      }
      prev.addEventListener('click', function () { rail.scrollBy({ left: -rail.clientWidth, behavior: 'smooth' }); });
      next.addEventListener('click', function () { rail.scrollBy({ left: rail.clientWidth, behavior: 'smooth' }); });
      rail.addEventListener('scroll', upd, { passive: true });
      window.addEventListener('resize', upd);
      upd();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();


/* ── Welcome offer ────────────────────────────────────────────────────────────
   One-time modal, shown after 30s of ACTIVE time on the site (accumulated
   across pages, paused while the tab is hidden or the age gate is up). Never
   interrupts the gate, the intro video, or an open cart. */
(function () {
  'use strict';
  var SEEN = 'sb-welcome-v1', SPENT = 'sb-welcome-ms', NEED = 30000, TICK = 1000;
  var CODE = 'SAVE50', HREF = 'glp3-rt40.html?code=' + CODE;

  function ss() { try { return window.sessionStorage; } catch (e) { return null; } }
  function seen() { try { return localStorage.getItem(SEEN) === '1'; } catch (e) { return true; } }
  function markSeen() { try { localStorage.setItem(SEEN, '1'); } catch (e) {} }
  function ev(n, p) { if (typeof window.gtag === 'function') { try { window.gtag('event', n, p || {}); } catch (e) {} } }
  function gateUp() { return document.documentElement.classList.contains('sb-gate-lock'); }
  function cartOpen() { var d = document.querySelector('.cart-drawer.open'); return !!d; }
  function already() { try { return (localStorage.getItem('sb-promo') || '') === CODE; } catch (e) { return false; } }

  if (seen() || already()) { if (already()) markSeen(); return; }

  var wrap = null, lastFocus = null;

  function close(reason) {
    if (!wrap) return;
    markSeen();
    document.documentElement.classList.remove('wo-open');
    document.removeEventListener('keydown', onKey, true);
    var w = wrap; wrap = null;
    setTimeout(function () { if (w.parentNode) w.remove(); }, 320);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    if (reason) ev('welcome_offer_' + reason, { code: CODE });
  }

  function onKey(e) {
    if (!wrap) return;
    if (e.key === 'Escape') { e.preventDefault(); close('dismissed'); return; }
    if (e.key === 'Tab') {
      var f = wrap.querySelectorAll('a[href],button');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }

  function show() {
    if (wrap || seen()) return;
    lastFocus = document.activeElement;
    wrap = document.createElement('div');
    wrap.className = 'wo-root';
    wrap.innerHTML =
      '<div class="wo-backdrop" data-wo-close></div>' +
      '<div class="wo-card" role="dialog" aria-modal="true" aria-labelledby="wo-title">' +
        '<button class="wo-x" type="button" data-wo-close aria-label="Close offer">&times;</button>' +
        '<figure class="wo-media"><img src="glp3-rt40-vial.webp" width="1280" height="720" alt="GLP3-RT 40 mg research vial" loading="lazy" decoding="async"></figure>' +
        '<div class="wo-body">' +
          '<p class="wo-eyebrow">Welcome &middot; first order</p>' +
          '<h2 id="wo-title">Take $50 off our most-requested compound</h2>' +
          '<p class="wo-copy"><b>GLP3-RT 40 mg</b> &mdash; third-party tested at <b>&gt;99.9% purity</b>, certificate published in full.</p>' +
          '<p class="wo-pricing"><s>$199</s><b class="wo-now">$149</b><span class="wo-save">save $50</span></p>' +
          '<button class="wo-code" type="button" data-wo-copy="' + CODE + '"><span class="wo-code-k">Code</span><b>' + CODE + '</b><span class="wo-code-hint">copy</span></button>' +
          '<a class="btn btn-primary wo-cta" href="' + HREF + '">Apply code &amp; view GLP3-RT</a>' +
          '<button class="wo-skip" type="button" data-wo-close>Not right now</button>' +
          '<p class="wo-fine">One vial per customer, first order, while batch dx7nhvr is in stock. Research use only &mdash; not for human consumption.</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-wo-close]')) { e.preventDefault(); close('dismissed'); return; }
      var c = e.target.closest('[data-wo-copy]');
      if (c) {
        var t = c.getAttribute('data-wo-copy');
        function flash() { c.classList.add('is-copied'); var h = c.querySelector('.wo-code-hint'); if (h) h.textContent = 'copied'; }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(flash, flash);
        else flash();
        return;
      }
      if (e.target.closest('.wo-cta')) {
        markSeen();
        if (window.sbSetPromo) { try { window.sbSetPromo(CODE); } catch (err) {} }
        ev('welcome_offer_claimed', { code: CODE });
      }
    });
    document.addEventListener('keydown', onKey, true);
    requestAnimationFrame(function () {
      document.documentElement.classList.add('wo-open');
      var cta = wrap.querySelector('.wo-cta'); if (cta) cta.focus({ preventScroll: true });
    });
    ev('welcome_offer_shown', { code: CODE });
  }

  function maybeShow() {
    if (seen()) return;
    if (gateUp() || cartOpen()) { setTimeout(maybeShow, 5000); return; }
    show();
  }

  var spent = 0;
  try { var s = ss(); spent = s ? (parseInt(s.getItem(SPENT) || '0', 10) || 0) : 0; } catch (e) {}
  var timer = setInterval(function () {
    if (document.hidden || gateUp()) return;
    spent += TICK;
    try { var st = ss(); if (st) st.setItem(SPENT, String(spent)); } catch (e) {}
    if (spent >= NEED) { clearInterval(timer); maybeShow(); }
  }, TICK);
})();

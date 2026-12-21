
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
  var WEB3FORMS_KEY = 'faaef774-7050-4340-a58c-805562ce6867';   // TODO: replace with a key created from a WORKING inbox (info@ or scott@) — the current one delivers to a personal Gmail. A 2026-12-09 search of all 155 commits never names that Gmail. The key was added in d048055 and this note in e96e506; both commits are authored by scottydangerous@gmail.com, which is the only personal Gmail in that history.
  var KEY = 'sb-cart';
  var cart = [];
  try { cart = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { cart = []; }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} }

  /* One price only — no codes, tiers, member unlocks, or sales. */
  try { localStorage.removeItem('sb-promo'); localStorage.removeItem('sb-unlocked'); } catch (e) {}

  /* A cart persisted before a price change would otherwise keep charging the
     old price — refresh stored lines from whatever product data is on the page.
     CJC sizes keep their own studio renders. The unsuffixed filename is the
     10 mg label too, so an old bookmark cannot bring back the previous art. */
  var VIAL_IMG = {
    'cjc-1295-ipamorelin-10': 'cjc-1295-ipamorelin-10mg-vial.webp?v=20261221v',
    'cjc-1295-ipamorelin': 'cjc-1295-ipamorelin-20mg-vial.webp?v=20261221v'
  };
  function vialImg(id, hinted) { return VIAL_IMG[id] || hinted || ''; }
  (function stampVials() {
    var changed = false;
    cart.forEach(function (it) {
      var img = vialImg(it && it.id);
      if (img && it.img !== img) { it.img = img; changed = true; }
    });
    if (changed) save();
    if (document.getElementById('sb-cart-thumb-style')) return;
    var css = document.createElement('style');
    css.id = 'sb-cart-thumb-style';
    css.textContent = '.cart-line.has-thumb{grid-template-columns:72px minmax(0,1fr) auto auto auto;align-items:center}' +
      '.cl-thumb-wrap{width:72px;height:72px;border-radius:8px;overflow:hidden;border:1px solid rgba(201,162,39,.35);background:#070b12}' +
      '.cl-thumb{width:72px;height:72px;object-fit:cover;object-position:center 62%;transform:scale(2.15);transform-origin:center 62%;display:block}' +
      '@media (max-width:480px){.cart-line.has-thumb{grid-template-columns:64px minmax(0,1fr) auto auto auto;gap:8px}.cl-thumb-wrap,.cl-thumb{width:64px;height:64px}}';
    document.head.appendChild(css);
  })();

  function refreshPrices() {
    var btns = document.querySelectorAll('.order-btn[data-id], .size-opt[data-id]'), touched = false;
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], it = find(b.getAttribute('data-id'));
      if (!it) continue;
      var img = vialImg(it.id, b.getAttribute('data-img') || '');
      if (img && it.img !== img) { it.img = img; touched = true; }
      var p = parseFloat(String(b.getAttribute('data-price') || '').replace(/[^0-9.]/g, ''));
      if (!p || p === it.price) continue;
      it.price = p;
      if (b.classList.contains('size-opt')) {
        var nm = b.getAttribute('data-product');
        var unit = b.getAttribute('data-unit');
        if (nm) it.name = cartName(it.id, nm);
        if (unit) it.unit = unit;
      }
      touched = true;
    }
    return touched;
  }

  function count() { return cart.reduce(function (n, i) { return n + i.qty; }, 0); }
  function lineTotal(it) { return it.price * it.qty; }
  function subtotal() { return cart.reduce(function (s, i) { return s + lineTotal(i); }, 0); }
  function money(n) { return '$' + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, ''); }
  function find(id) { for (var i = 0; i < cart.length; i++) if (cart[i].id === id) return cart[i]; return null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function track(name, params) {
    if (typeof window.gtag === 'function') { try { window.gtag('event', name, params || {}); } catch (e) {} }
  }
  function cartName(id, name) {
    if (id === 'klow') return 'KLOW \u2014 80 MG';
    return name;
  }
  var klowRenamed = false;
  cart.forEach(function (it) {
    if (it && it.id === 'klow' && it.name !== cartName(it.id, it.name)) {
      it.name = cartName(it.id, it.name);
      klowRenamed = true;
    }
  });
  if (klowRenamed) save();
  function add(id, name, price, unit, qty, lyo, img) {
    name = cartName(id, name);
    img = vialImg(id, img);
    var it = find(id);
    if (it) {
      it.qty += (qty || 1);
      it.name = name; it.price = price; it.unit = unit || ''; it.lyo = lyo || 0;
      if (img) it.img = img;
    }
    else cart.push({ id: id, name: name, price: price, unit: unit || '', qty: qty || 1, lyo: lyo || 0, img: img || '' });
    track('add_to_cart', { item_id: id, item_name: name });
    save(); showCartView(); render(); openDrawer();
    confirmAdd();
  }
  function confirmAdd() {
    if (badge) {
      badge.classList.remove('is-bump');
      void badge.offsetWidth;
      badge.classList.add('is-bump');
    }
    if (!document.getElementById('sb-cart-toast-style')) {
      var css = document.createElement('style');
      css.id = 'sb-cart-toast-style';
      css.textContent = '.cart-count.is-bump{animation:sb-cart-bump .45s ease}' +
        '@keyframes sb-cart-bump{0%{transform:scale(1)}40%{transform:scale(1.45)}100%{transform:scale(1)}}' +
        '.cart-toast{position:fixed;top:76px;right:16px;z-index:2200;margin:0;padding:12px 16px;' +
        'background:#f6ff4a;color:#070b12;font:750 0.95rem/1.3 inherit;border:3px solid #070b12;' +
        'box-shadow:4px 4px 0 #ff2bd6;pointer-events:none;opacity:0}' +
        '.cart-toast.is-on{animation:sb-cart-toast 1.8s ease forwards}' +
        '@keyframes sb-cart-toast{0%{opacity:0;transform:translateY(-8px)}12%{opacity:1;transform:none}72%{opacity:1}100%{opacity:0}}' +
        '@media (prefers-reduced-motion:reduce){.cart-count.is-bump,.cart-toast.is-on{animation:none;opacity:1}}';
      document.head.appendChild(css);
    }
    var el = document.querySelector('.cart-toast');
    if (!el) {
      el = document.createElement('p');
      el.className = 'cart-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = 'Added to cart';
    el.classList.remove('is-on');
    void el.offsetWidth;
    el.classList.add('is-on');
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
            '<p class="cart-empty"><img class="crew-cart-empty" data-scene="empty-cart" src="assets/crew/scenes/empty-cart.webp?v=crew3" width="1600" height="1000" alt="The Tan Man sitting beside an empty shopping cart in a rainy alley." loading="lazy" decoding="async"><span>Your cart is empty.</span></p>' +
          '</div>' +
          '<form class="checkout-view" hidden novalidate>' +
            '<input class="hp-field" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
            '<div class="co-steps"><span class="co-step on">1 &middot; Details</span><span class="co-step">2 &middot; Pay</span></div>' +
            '<ul class="co-trust"><li>Free 2-day shipping over $150</li><li>Local same-day before 3 PM MT</li><li>Venmo or Cash App</li><li>Ships after payment</li></ul>' +
            '<div class="co-recon" hidden></div>' +
            '<div class="co-addon" hidden></div>' +
            '<p class="co-eyebrow">Where should we send it?</p>' +
            '<p class="co-lede">No payment on this screen. Next you\u2019ll pay with <b>Venmo</b> or <b>Cash App</b> \u2014 we only ship after payment clears.</p>' +
            '<div class="co-2col">' +
              '<label class="co-field"><span>Full name *</span><input name="name" autocomplete="name" required></label>' +
              '<label class="co-field"><span>Email *</span><input name="email" type="email" autocomplete="email" required></label>' +
            '</div>' +
            '<label class="co-field"><span>Phone *</span><input name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="801-555-0199" required></label>' +
            '<label class="co-field"><span>Street address *</span><input name="street" autocomplete="address-line1" placeholder="123 Main St, Apt 4" required></label>' +
            '<div class="co-row">' +
              '<label class="co-field"><span>City *</span><input name="city" autocomplete="address-level2" required></label>' +
              '<label class="co-field co-state"><span>State *</span><input name="state" autocomplete="address-level1" maxlength="2" placeholder="UT" required></label>' +
              '<label class="co-field co-zip"><span>ZIP *</span><input name="zip" autocomplete="postal-code" inputmode="numeric" maxlength="10" required></label>' +
            '</div>' +
            '<label class="co-field"><span>Partner code</span>' +
              '<input name="refcode" autocomplete="off" spellcheck="false" placeholder="Partner code (optional)" maxlength="20" inputmode="text" autocapitalize="characters">' +
              '<p class="co-ref-note" hidden>Letters and numbers only, 20 characters max. Anything else is left out.</p></label>' +
            '<label class="co-field"><span>Order notes <i style="font-style:normal;opacity:.6;font-weight:400">(optional)</i></span>' +
              '<textarea name="notes" rows="3" maxlength="500" placeholder="Gate code, delivery notes, anything we should know"></textarea></label>' +
            '<label class="co-ack"><input type="checkbox" name="ruo" required><span>I confirm these products are for research use only and not for human consumption.</span></label>' +
          '</form>' +
          '<div class="cart-sent" hidden>' +
            '<figure class="story-scene story-scene--inline" data-story="waiting" hidden><img src="assets/crew/scenes/waiting-tan.webp?v=crew3" width="1600" height="1000" alt="The Tan Man waiting at a rainy bus stop." decoding="async"><video class="story-loop" muted playsinline loop preload="none" poster="assets/crew/scenes/waiting-tan-poster.jpg?v=crew3" autoplay><source src="assets/crew/scenes/waiting-tan-loop.webm?v=crew3" type="video/webm"><source src="assets/crew/scenes/waiting-tan-loop.mp4?v=crew3" type="video/mp4"></video></figure>' +
            '<figure class="story-scene story-scene--inline" data-story="win" hidden><img src="assets/crew/scenes/win-nad.webp?v=crew3" width="1600" height="1000" alt="NAD+ Max on a motorcycle with both fists raised." decoding="async"><video class="story-loop" muted playsinline loop preload="none" poster="assets/crew/scenes/win-nad-poster.jpg?v=crew3" autoplay><source src="assets/crew/scenes/win-nad-loop.webm?v=crew3" type="video/webm"><source src="assets/crew/scenes/win-nad-loop.mp4?v=crew3" type="video/mp4"></video></figure>' +
            '<figure class="story-scene story-scene--inline" data-story="ko" hidden><img src="assets/crew/scenes/ko-tan.webp?v=crew3" width="1600" height="1000" alt="The Tan Man on the ground in a rainy alley under a K.O. sign." decoding="async"><video class="story-loop" muted playsinline loop preload="none" poster="assets/crew/scenes/ko-tan-poster.jpg?v=crew3" autoplay><source src="assets/crew/scenes/ko-tan-loop.webm?v=crew3" type="video/webm"><source src="assets/crew/scenes/ko-tan-loop.mp4?v=crew3" type="video/mp4"></video></figure>' +
            '<div class="cart-sent-ic">&#10003;</div>' +
            '<h3>Sending\u2026</h3>' +
            '<p>Sending your order\u2026</p>' +
            '<p class="cart-sent-fallback">Almost done \u2014 send your payment below to lock in your order.</p>' +
          '</div>' +
        '</div>' +
        '<footer class="cart-foot">' +
          '<fieldset class="ship-choice">' +
            '<legend>Delivery</legend>' +
            '<label class="ship-opt"><input type="radio" name="ship-method" value="ground" checked><span>2-Day Shipping</span><b class="ship-price-ground">$13.99</b></label>' +
            '<label class="ship-opt ship-opt-local"><input type="radio" name="ship-method" value="local"><span>Local Same-Day Delivery</span><b class="ship-price-local">$35</b></label>' +
            '<p class="ship-cutoff">Order before 3 PM for same-day local delivery</p>' +
          '</fieldset>' +
          '<div class="ship-progress" hidden><p class="sp-label"></p><div class="sp-track"><div class="sp-fill"></div></div></div>' +
          '<div class="co-recap" hidden><p class="co-recap-h">Order summary</p><div class="co-recap-list"></div><button type="button" class="co-recap-edit" data-cart-back>Edit cart</button></div>' +
          '<div class="cart-actions">' +
          '<div class="cart-subtotal"><span>Total</span><b class="cart-sub-amt">$0</b></div>' +
          '<button class="btn btn-primary cart-checkout" type="button">Checkout \u2192</button>' +
          '<button class="btn btn-ghost cart-back" type="button" hidden>Back to cart</button>' +
          '<button class="btn btn-primary cart-send" type="button" hidden>Place order \u2192</button>' +
          '<p class="cart-foot-note">Next: pay with Venmo or Cash App. No card needed.</p>' +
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
    var refInput = coForm.querySelector('[name=refcode]');
    var refNote = coForm.querySelector('.co-ref-note');
    if (refInput && refNote) {
      var refWarned = false;
      function cleanRef(raw) {
        var clean = String(raw || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
        if (String(raw || '') !== clean) refWarned = true;
        if (!clean) refWarned = false;
        if (refInput.value !== clean) refInput.value = clean;
        refNote.hidden = !refWarned;
        return clean;
      }
      refInput.addEventListener('input', function () { cleanRef(refInput.value); });
      refInput.addEventListener('paste', function (e) {
        var clip = e.clipboardData || window.clipboardData;
        var text = clip ? clip.getData('text') : '';
        if (!text) return;
        if (text.length > 20 || /[^A-Za-z0-9]/.test(text)) {
          e.preventDefault();
          cleanRef(text);
        }
      });
    }
    if (window.sbWatchStories) window.sbWatchStories(drawer);
    if (!document.getElementById('sb-ship-style')) {
      var shipCss = document.createElement('style');
      shipCss.id = 'sb-ship-style';
      shipCss.textContent = '.ship-choice{border:1px solid rgba(201,162,39,.35);border-radius:10px;margin:0 0 10px;padding:8px 12px 10px;text-align:left}' +
        '.ship-choice[hidden]{display:none!important}' +
        '.ship-choice legend{font-size:.72rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#c9a227;padding:0 4px}' +
        '.ship-opt{display:flex;align-items:center;gap:8px;margin:7px 0;font-size:.9rem;color:#e8eef6;cursor:pointer}' +
        '.ship-opt b{margin-left:auto;font-variant-numeric:tabular-nums;color:#f6ff4a}' +
        '.ship-opt input{accent-color:#c9a227}' +
        '.ship-opt.is-closed{opacity:.55;cursor:not-allowed}' +
        '.ship-cutoff{margin:2px 0 0;font-size:.78rem;line-height:1.35;color:#e0894f}';
      document.head.appendChild(shipCss);
    }
    drawer.addEventListener('change', function (e) {
      if (!e.target || e.target.name !== 'ship-method') return;
      shipChoice = e.target.value === 'local' && !e.target.disabled ? 'local' : 'ground';
      render();
    });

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
      if (e.target.closest('[data-cart-back]')) { showCartView(); return; }
      if (e.target.closest('.cart-checkout')) { goCheckout(); return; }
      if (e.target.closest('.cart-back')) { showCartView(); return; }
      if (e.target.closest('.cart-send')) { sendOrder(); return; }
    });
    drawer.addEventListener('keydown', function (e) {
    });
  }

  function lineHTML(it) {
    var bundle = '';
    var thumb = it.img
      ? '<span class="cl-thumb-wrap"><img class="cl-thumb" src="' + esc(it.img) + '" alt="" width="1536" height="1024"></span>'
      : '';
    return '<div class="cart-line' + (thumb ? ' has-thumb' : '') + '" data-id="' + esc(it.id) + '">' +
      thumb +
      '<div class="cl-info"><span class="cl-name">' + esc(it.name) + '</span>' +
      '<span class="cl-unit">' + money(it.price) + (it.unit ? ' \u00b7 ' + esc(it.unit) : '') + '</span>' + bundle + '</div>' +
      '<div class="cl-qty"><button type="button" data-dec aria-label="Decrease quantity">\u2212</button>' +
      '<span>' + it.qty + '</span><button type="button" data-inc aria-label="Increase quantity">+</button></div>' +
      '<span class="cl-total">' + money(lineTotal(it)) + '</span>' +
      '<button class="cl-remove" type="button" data-remove aria-label="Remove ' + esc(it.name) + '">&times;</button>' +
      '</div>';
  }

  var LYO_IDS = ['glp3-rt30','glp3-rt10','klow','cartalax-20','motsc-40','selank-10','semax-10','ss31-10','ss31-40','mt1-10','ghk-cu-powder','cjc-1295-ipamorelin','cjc-1295-ipamorelin-10','tesamorelin-20'];
  var BAC10_COVERS = 3;   // 3 mL reconstitutes one vial, so 10 mL covers three
  function lyoCount() {
    return cart.reduce(function (s, i) { return s + (LYO_IDS.indexOf(i.id) >= 0 ? i.qty : 0); }, 0);
  }
  function reconNeed() { return 0; }
  function addBac() {}
  function addBac10() {}
  var ALT_BTN = 'background:none;border:1px solid rgba(201,162,39,.4);color:#c9a227;border-radius:9px;padding:8px 12px;font:600 12px/1.2 inherit;letter-spacing:.02em;cursor:pointer';
  function suggestHTML() {
    return '<div class="cs-txt"><b>BAC water is included.</b></div>';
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
    var need = lyoCount();
    var rec = cartView.querySelector('.cart-suggest');
    if (need > 0) {
      if (!rec) { rec = document.createElement('div'); rec.className = 'cart-suggest'; listEl.insertAdjacentElement('afterend', rec); }
      rec.innerHTML = suggestHTML();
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
    var need = lyoCount();
    if (need > 0) {
      el.hidden = false;
      el.innerHTML = suggestHTML();
    } else { el.hidden = true; el.innerHTML = ''; }
  }

  var ENCL_ADDON = { id: 'encl-addon', name: 'Enclomiphene', price: 79, unit: 'per bottle', full: 79,
    blurb: 'Oral solution. Research use only.', owns: 'enclomiphene' };
  var MT1_ADDON = { id: 'mt1-addon', name: 'Melanotan 1', price: 35, unit: '10 mg vial', full: 35,
    blurb: 'Lyophilized research vial. BAC water is included.', owns: 'mt1-10' };
  var MT1_STACKS = ['bundle-deluxe', 'bundle-basic'];
  var ENCL_STACKS = ['bundle-ultimate', 'bundle-deluxe', 'bundle-basic', 'bundle-mito'];
  function hasStack() {
    for (var i = 0; i < cart.length; i++) if (ENCL_STACKS.indexOf(cart[i].id) > -1) return true;
    return false;
  }
  function addFromCheckout(a) {
    var it = find(a.id);
    if (it) it.qty += 1;
    else cart.push({ id: a.id, name: a.name, price: a.price, unit: a.unit, qty: 1, lyo: 0 });
    track('add_to_cart', { item_id: a.id, item_name: a.name });
    save(); render(); try { fillAddonBanner(); } catch (e) {} fillReconBanner();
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
    var ADDON_IMG = {"encl-addon":"encl-rsc-bottle.webp","mt1-addon":"mt1-10-vial.webp?v=20261207"};
    el.innerHTML = offers.map(function (a, i) {
      var short = a.name.split(' \u2014')[0];
      var img = ADDON_IMG[a.id] || '';
      var priceHtml = '<span class="cah-price"><b>$' + a.price + '</b></span>';
      if (i === 0) {
        return '<div class="co-addon-hero">' +
          '<span class="cah-flag">Suggested pairing</span>' +
          '<div class="cah-body">' +
            (img ? '<img class="cah-img" src="' + img + '" width="1536" height="1024" alt="" loading="lazy">' : '') +
            '<div class="cah-txt">' +
              '<b class="cah-name">' + short + '</b>' +
              '<span class="cah-blurb">' + a.blurb.replace(/^Suggested pairing \u2014 /, '') + '</span>' +
              priceHtml +
            '</div>' +
          '</div>' +
          '<button type="button" class="cah-add" data-addon="' + a.id + '">+ Add ' + short + ' for $' + a.price + '</button>' +
        '</div>';
      }
      return '<div class="co-addon-row">' +
        '<div class="cs-txt"><b>Add ' + short + '</b>' +
        '<span>$' + a.price + '</span></div>' +
        '<button type="button" class="cs-add" data-addon="' + a.id + '">+ Add for $' + a.price + '</button></div>';
    }).join('');
    Array.prototype.forEach.call(el.querySelectorAll('[data-addon]'), function (btn) {
      btn.onclick = function () {
        var id = btn.getAttribute('data-addon');
        addFromCheckout(id === MT1_ADDON.id ? MT1_ADDON : ENCL_ADDON);
      };
    });
  }

  /* Checkout used to call this without a definition, which stopped the
     order summary from rendering. Same pairing block the cart already shows. */
  function fillAddonBanner() {
    mountAddons(drawer && drawer.querySelector('.co-addon'));
  }


  var SHIP_FLAT = 13.99, SHIP_FREE_AT = 150, SHIP_LOCAL = 35;
  var shipChoice = 'ground';
  function mountainMinutes(now) {
    var parts, h = 0, m = 0;
    try {
      parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Denver', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(now || new Date());
      parts.forEach(function (p) {
        if (p.type === 'hour') h = parseInt(p.value, 10);
        if (p.type === 'minute') m = parseInt(p.value, 10);
      });
    } catch (e) {
      var d = now || new Date();
      h = d.getHours(); m = d.getMinutes();
    }
    if (h === 24) h = 0;
    return h * 60 + m;
  }
  function sameDayOpen() { return mountainMinutes() < 15 * 60; }
  function shipIsLocal() { return shipChoice === 'local' && sameDayOpen(); }
  function shipName() { return shipIsLocal() ? 'Local Same-Day Delivery' : '2-Day Shipping'; }
  function shipping() {
    if (!cart.length) return 0;
    if (shipIsLocal()) return SHIP_LOCAL;
    return subtotal() >= SHIP_FREE_AT ? 0 : SHIP_FLAT;
  }
  function orderTotal() { return subtotal() + shipping(); }
  function paintShipChoice() {
    if (!drawer) return;
    var open = sameDayOpen();
    if (!open && shipChoice === 'local') shipChoice = 'ground';
    var box = drawer.querySelector('.ship-choice');
    var ground = drawer.querySelector('input[name="ship-method"][value="ground"]');
    var local = drawer.querySelector('input[name="ship-method"][value="local"]');
    var localLabel = drawer.querySelector('.ship-opt-local');
    var price2 = drawer.querySelector('.ship-price-ground');
    var priceL = drawer.querySelector('.ship-price-local');
    if (box) box.hidden = cart.length === 0 || drawer.classList.contains('pay-mode');
    if (local) local.disabled = !open;
    if (localLabel) localLabel.classList.toggle('is-closed', !open);
    if (ground) ground.checked = !shipIsLocal();
    if (local) local.checked = shipIsLocal();
    if (price2) price2.textContent = subtotal() >= SHIP_FREE_AT ? 'FREE' : money(SHIP_FLAT);
    if (priceL) priceL.textContent = open ? money(SHIP_LOCAL) : 'Unavailable';
  }

  function render() {
    var n = count();
    if (badge) { badge.textContent = n; badge.hidden = n === 0; }
    if (!drawer) return;
    listEl.innerHTML = cart.map(lineHTML).join('');
    emptyEl.hidden = cart.length > 0;
    renderSuggest();
    paintShipChoice();
    subEl.textContent = money(orderTotal());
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
      note.innerHTML = shipIsLocal()
        ? 'Includes <b>$35</b> Local Same-Day Delivery'
        : (shipping() === 0
          ? '<b style="color:#5fbe8b">Free 2-day shipping over $150</b>'
          : 'Includes ' + money(SHIP_FLAT) + ' 2-Day Shipping. Free 2-day shipping over $150');
    })();
    (function(){ var sp=drawer.querySelector('.ship-progress'); if(!sp) return; var TH=SHIP_FREE_AT, st=subtotal(); if(cart.length===0 || shipIsLocal()){ sp.hidden=true; return; } sp.hidden=false; var fl=sp.querySelector('.sp-fill'), lb=sp.querySelector('.sp-label'); if(st>=TH){ sp.classList.add('done'); fl.style.width='100%'; lb.innerHTML='\u2713 <b>Free 2-day shipping over $150</b>'; } else { sp.classList.remove('done'); fl.style.width=Math.min(100,Math.round(st/TH*100))+'%'; lb.innerHTML='You\u2019re <b>'+money(TH-st)+'</b> away. <b>Free 2-day shipping over $150</b>'; } })();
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
    var shipCost = shipping();
    box.querySelector('.co-recap-list').innerHTML = cart.map(function (i) {
      return '<div class="co-recap-line"><span>' + esc(i.name) + '<i class="crl-q">\u00d7' + i.qty + '</i></span><b>' + money(lineTotal(i)) + '</b></div>';
    }).join('') +
      '<div class="co-recap-line"><span>' + esc(shipName()) + '</span><b>' + (shipCost ? money(shipCost) : 'FREE') + '</b></div>';
  }

  function showStory(name) {
    if (!drawer) return;
    drawer.querySelectorAll('.cart-sent .story-scene').forEach(function (fig) {
      fig.hidden = fig.getAttribute('data-story') !== name;
    });
    if (window.sbWatchStories) window.sbWatchStories(drawer);
  }

  function meteredConnection() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    if (c.saveData) return true;
    if (c.type === 'cellular') return true;
    var eff = c.effectiveType || '';
    return eff === 'slow-2g' || eff === '2g' || eff === '3g';
  }

  function armEmptyCart() {
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (reduce || meteredConnection()) return;
    var empty = drawer && drawer.querySelector('.cart-empty');
    if (!empty || empty.hidden || empty.dataset.armed) return;
    empty.dataset.armed = '1';
    var video = document.createElement('video');
    video.className = 'crew-cart-empty';
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.loop = true;
    video.preload = 'none';
    video.poster = 'assets/crew/scenes/empty-cart-poster.jpg?v=crew3';
    video.setAttribute('aria-hidden', 'true');
    var webm = document.createElement('source');
    webm.src = 'assets/crew/scenes/empty-cart-loop.webm?v=crew3';
    webm.type = 'video/webm';
    var mp4 = document.createElement('source');
    mp4.src = 'assets/crew/scenes/empty-cart-loop.mp4?v=crew3';
    mp4.type = 'video/mp4';
    video.appendChild(webm);
    video.appendChild(mp4);
    var still = empty.querySelector('img');
    if (still) still.hidden = true;
    empty.insertBefore(video, empty.firstChild);
    var pending = video.play();
    if (pending && pending.catch) {
      pending.catch(function () {
        video.remove();
        if (still) still.hidden = false;
      });
    }
  }

  function showCartView() {
    if (!drawer) return;
    showStory('');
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
    try { fillAddonBanner(); } catch (e) {}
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
    var refcode = refEl ? (refEl.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) : '';
    if (refEl && refEl.value !== refcode) refEl.value = refcode;
    var phone = (coForm.querySelector('[name=phone]').value || '').trim();
    var notes = (coForm.querySelector('[name=notes]').value || '').trim().slice(0, 500);
    var phoneDigits = phone.replace(/\D/g, '');
    var bad = false;
    var checks = {
      name: !!name,
      email: /.+@.+\..+/.test(email),
      phone: phoneDigits.length >= 10 && phoneDigits.length <= 15,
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
    var ruoBox = coForm.querySelector('[name=ruo]');
    if (ruoBox) {
      var ruoOk = !!ruoBox.checked;
      var ruoLabel = ruoBox.closest('.co-ack');
      if (ruoLabel) ruoLabel.classList.toggle('co-invalid', !ruoOk);
      if (!ruoOk) bad = true;
    }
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
        reallySend(name, email, addr, refcode, null, phone, notes);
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
            showAddrPopup(geoAddr, function () { reallySend(name, email, addr, refcode, null, phone, notes); });
          }
        })
        .catch(function () { clearTimeout(geoTimer); proceed(); });
      return;
    }
    reallySend(name, email, addr, refcode, null, phone, notes);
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
  function reallySend(name, email, addr, refcode, keepOrderNo, phone, notes) {
    phone = (phone || '').trim();
    notes = (notes || '').trim();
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
      '<div class="pay-recap-row"><span>' + esc(shipName()) + '</span><span>' + (shipCost ? money(shipCost) : 'FREE') + '</span></div>' +
      '<div class="pay-recap-row pay-recap-total"><span>Total due</span><span>' + total + '</span></div></div>';
    var rule = '----------------------------------------';
    var body =
      'NEW ORDER ' + orderNo + ' \u2014 Stacked Biologics\n' + rule + '\n' + lines + '\n' + rule +
      '\nSubtotal: ' + money(subtotal()) +
      '\nDelivery: ' + shipName() +
      '\nUS shipping: ' + (shipCost ? money(shipCost) : 'FREE \u2014 Free 2-day shipping over $150') +
      '\nTOTAL DUE: ' + total + '\n\n' +
      'CUSTOMER\nName: ' + name + '\nEmail: ' + email + '\nPhone: ' + phone + '\nShip to:\n' + addr + '\n' +
      (notes ? 'Order notes: ' + notes + '\n' : '') + '\n' +
      'PAYMENT: Venmo @ProjectStacked or Cash App $ProjectStacked \u2014 notes must include: ' + name + ' / ' + orderNo + '\n\n' +
      (refcode ? 'REFERRED BY (RPP): ' + refcode + '\n' + (window.sbReferral && window.sbReferral() === refcode ? '  (matched the referral link this visitor arrived on)' : '  (entered at checkout \u2014 verify against the partner list)') + '\n\n' : '') +
      'Buyer confirmed: these products are for research use only and not for human consumption.';

    /* Keep a durable copy BEFORE submitting. If the request fails, times out or
       the connection drops, the order is still recoverable and the cart is not
       destroyed. */
    /* Reminder fields are stored with the order. Nothing sends the 60-minute
       email: see order-reminder.js. Payment is Venmo or Cash App, off this site. */
    try {
      localStorage.setItem('sb-pending-order', JSON.stringify({
        orderNo: orderNo, name: name, email: email, phone: phone, notes: notes, addr: addr, refcode: refcode,
        items: cart.map(function (i) { return { id: i.id, name: i.name, qty: i.qty, price: i.price }; }),
        total: total, body: body, ts: Date.now(), submittedAt: Date.now(),
        status: 'submitting', paymentStatus: 'unpaid', reminderSent: false, canceled: false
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
       server-side.

       2026-12-09 history search (all branches, 155 commits): no EmailJS IDs,
       no Apps Script URL, no Cloudflare Worker, MailChannels, Resend, SendGrid,
       Brevo, SMTP, or Formspree. The only senders are this Web3Forms key and
       FormSubmit (info@ in 8bc492e, hash cf1eadf38a23f20c76285c47d72a1ce1 in
       d048055, orders@ now). Neither can send the 60-minute unpaid reminder. */
    var sentOk = false;
    var payload = {
      access_key: WEB3FORMS_KEY,
      subject: subject,
      from_name: 'Stacked Biologics Orders',
      replyto: email,          // reply straight to the customer from the order email
      name: name,
      email: email,
      phone: phone,
      order_notes: notes,
      delivery: shipName(),
      shipping_cost: shipCost ? money(shipCost) : 'FREE',
      order_number: orderNo,
      shipping_address: addr,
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
        'Questions? Just reply to this email.',
        'Stacked Biologics \u2014 orders@stackedbiologics.com'
      ].join('\n');
    }
    /* Shop copy stays on the AJAX FormSubmit call with captcha off, so the order
       email is not held for a challenge. FormSubmit will not send _autoresponse
       on that call. The customer confirmation is a normal form post, below,
       which is the only way FormSubmit allows _autoresponse. There is no EmailJS. */
    function setReceipt() {}
    function paintReceipt() {}
    var RECEIPT_TO = 'orders@stackedbiologics.com';   // order mail goes here and nowhere else
    function receiptPayload() {
      return JSON.stringify({
          _subject: subject + ' (customer receipt copy)',
          _captcha: 'false',
          _template: 'table',
          _replyto: email,
          name: name,
          email: email,
          phone: phone,
          order_notes: notes,
          delivery: shipName(),
          shipping_cost: shipCost ? money(shipCost) : 'FREE',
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
    /* Customer confirmation. A real form submit, not fetch: FormSubmit ignores
       _autoresponse on AJAX and when _captcha is false. reCAPTCHA stays on. */
    function sendCustomerConfirmation() {
      var frame = document.getElementById('sb-receipt-frame');
      if (!frame) {
        frame = document.createElement('iframe');
        frame.id = 'sb-receipt-frame';
        frame.name = 'sb-receipt-frame';
        frame.hidden = true;
        frame.setAttribute('aria-hidden', 'true');
        document.body.appendChild(frame);
      }
      var form = document.createElement('form');
      form.method = 'POST';
      form.action = 'https://formsubmit.co/' + RECEIPT_TO;
      form.target = 'sb-receipt-frame';
      form.acceptCharset = 'UTF-8';
      var fields = {
        _subject: 'Your Stacked Biologics order ' + orderNo,
        _template: 'box',
        _replyto: email,
        email: email,
        name: name,
        phone: phone,
        order_notes: notes,
        delivery: shipName(),
        shipping_cost: shipCost ? money(shipCost) : 'FREE',
        order_number: orderNo,
        total_due: total,
        shipping_address: addr,
        _autoresponse: autoResponse()
      };
      Object.keys(fields).forEach(function (key) {
        var input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = fields[key];
        form.appendChild(input);
      });
      document.body.appendChild(form);
      try { form.submit(); } catch (ex) {}
      setTimeout(function () { form.remove(); }, 1500);
    }
    var localTest = /@(example\.com|example\.org|test\.com|mailinator\.com)$/i.test(email) || /^(test|testing)@/i.test(email) || /^TEST[-_]/i.test(name);
    function queueReminder() {
      try {
        var list = JSON.parse(localStorage.getItem('sb-reminder-queue') || '[]');
        list.push({
          orderNo: orderNo, name: name, email: email, phone: phone,
          items: cart.map(function (i) { return { id: i.id, name: i.name, qty: i.qty, price: i.price }; }),
          total: total, delivery: shipName(), submittedAt: Date.now(),
          paymentStatus: 'unpaid', reminderSent: false, test: localTest
        });
        localStorage.setItem('sb-reminder-queue', JSON.stringify(list));
      } catch (e) {}
    }
    if (localTest) {
      queueReminder();
      finish(true);
    } else {
    try {
      postReceipt(RECEIPT_TO).catch(function () {});
      sendCustomerConfirmation();
    } catch (ex) {}
    queueReminder();
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (d) {
      finish(!!(d && d.success === true));
    }).catch(function () { finish(false); });
    }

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
      showStory(ok ? 'win' : 'ko');
      var msg = drawer.querySelector('.cart-sent p');
      var h = drawer.querySelector('.cart-sent h3');
      if (h) h.textContent = ok ? 'Order received — now submit payment' : 'Almost there';
      if (!msg) return;
      if (ok) {
        msg.innerHTML = '\u2713 Order received \u2014 <b>' + orderNo + '</b>. One last step \u2014 send your payment to lock it in:';
        var mailBody = 'Your Stacked Biologics order\n\nORDER NUMBER: ' + orderNo + '\nTotal due: ' + total +
          '\nPhone: ' + phone + (notes ? '\nOrder notes: ' + notes : '') +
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
          '<p class="pay-done">We\'ll confirm your order by text or email shortly.</p>' +
          '<p class="pay-receipt is-note">A confirmation was submitted to <b>' + esc(email) + '</b>. Tap <b>Email me a copy</b> below if you want it in your own mail app too. We\u2019ll reply once payment clears.</p>' +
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
          reallySend(name, email, addr, refcode, orderNo, phone, notes);
        });
        box.querySelector('.send-back-btn').addEventListener('click', function () { box.remove(); showCartView(); });
      }
    }

    /* The payment step keeps the full-page frame. Dropping straight back to the
       narrow 560px drawer forced ~1000px of scrolling on desktop while 600px of
       screen width sat unused. */
    showStory('waiting');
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
    armEmptyCart();
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(function () { if (!drawer.classList.contains('open')) { var vp = drawer.querySelector('.venmo-pay'); if (vp) vp.remove(); showCartView(); } }, 250);
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.order-btn');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    e.preventDefault();
    var name = b.getAttribute('data-product') || 'Research compound';
    var id = b.getAttribute('data-id') || name;
    var priceStr = b.getAttribute('data-price') || '';
    var m = priceStr.match(/[\d.]+/);
    var price = m ? parseFloat(m[0]) : 0;
    var img = b.getAttribute('data-img') || '';
    if (!img) {
      var host = b.closest('.compound-hero, .product-card, .fighter-detail');
      var opt = host && host.querySelector('.size-opt[data-id="' + id + '"]');
      if (opt) img = opt.getAttribute('data-img') || '';
    }
    add(id, name, price, b.getAttribute('data-unit') || '', 1, parseInt(b.getAttribute('data-lyo'), 10) || 0, img);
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
      if (b.hasAttribute('data-size-bound')) return;
      var s = lookup(b.getAttribute('data-id') || b.getAttribute('data-product'));
      if (!s) return;
      if (!s.ok || s.qty === 0) {
        b.disabled = true; b.classList.add('oos-btn'); b.textContent = 'Out of stock';
      } else if (s.qty > 0 && s.qty <= 5 && !b.closest('.low-stock-note')) {
        var host = b.closest('.compound-hero, .product-card, .fighter-detail');
        var strip = host && host.querySelector('.price-tiers:not(.size-picker)');
        if (strip && !host.querySelector('.low-stock-note')) {
          var n = document.createElement('p');
          n.className = 'low-stock-note';
          n.textContent = 'Low stock \u2014 only ' + s.qty + ' left';
          strip.insertAdjacentElement('beforebegin', n);
        }
      }
    });

    document.querySelectorAll('.product-card').forEach(function (card) {
      if (card.querySelector('.size-picker')) return;
      var hrefEl = card.matches('a[href]') ? card : card.querySelector('a.pc-link[href], a[href]');
      var id = card.getAttribute('data-product-id') || ((hrefEl && hrefEl.getAttribute('href')) || '').replace('.html', '');
      var s = lookup(id);
      if (!s) return;
      if (!s.ok || s.qty === 0) {
        card.classList.add('is-soon');
        var more = card.querySelector('.pc-more'); if (more) { more.classList.add('muted'); more.textContent = 'Out of stock'; }
        var btn = card.querySelector('.order-btn');
        if (btn) { btn.disabled = true; btn.classList.add('oos-btn'); btn.textContent = 'Out of stock'; }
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

/* Story scenes. Video stays unloaded until it is on screen.
   Above-the-fold clips do not autoplay on a metered or slow connection. */
(function () {
  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  function metered() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    if (c.saveData) return true;
    if (c.type === "cellular") return true;
    var eff = c.effectiveType || "";
    return eff === "slow-2g" || eff === "2g" || eff === "3g";
  }

  function arm(scene) {
    if (reduce || scene.dataset.armed || scene.hidden) return;
    var top = scene.getBoundingClientRect().top;
    if (metered()) {
      if (top >= window.innerHeight - 8) return;
      if (window.scrollY < 32 && top < window.innerHeight) return;
    }
    var video = scene.querySelector("video");
    if (!video) return;
    scene.dataset.armed = "1";
    video.querySelectorAll("source").forEach(function (source) {
      var src = source.getAttribute("data-src");
      if (src && !source.getAttribute("src")) source.setAttribute("src", src);
    });
    video.hidden = false;
    video.load();
    video.addEventListener("playing", function () {
      var still = scene.querySelector("img");
      if (still) still.style.visibility = "hidden";
    }, { once: true });
    var pending = video.play();
    if (pending && pending.catch) {
      pending.catch(function () {
        video.hidden = true;
        scene.dataset.armed = "";
      });
    }
  }

  var io = null;
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) arm(entry.target);
      });
    }, { threshold: 0.35 });
  }

  window.sbWatchStories = function (root) {
    var scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll(".story-scene").forEach(function (scene) {
      if (scene.dataset.watched) {
        if (!scene.hidden) arm(scene);
        return;
      }
      scene.dataset.watched = "1";
      if (io) io.observe(scene);
      else if (!scene.hidden) arm(scene);
    });
  };

  function boot() { window.sbWatchStories(document); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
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



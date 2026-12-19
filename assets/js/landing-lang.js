/*
 * CertLedger — landing page in Spanish or French for the first-visit path (7th pass).
 * The one-click sample buttons, the line under the hero buttons and the two plan FAQ
 * entries follow a language the visitor picked in the app (same device), or ?lang=es /
 * ?lang=fr for a link shared with Spanish or French readers. The link does not change the
 * saved choice. English stays in the HTML; the rest of the landing page is English for
 * now, so each translated element gets its own lang attribute. No network, nothing sent.
 * Elements are found by their English text (the dictionary's English entry), so the
 * markup does not change. Text lives in i18n-firstrun.js.
 * 0010: the same-maker box follows too, and the links into the app and to the other two
 * tools carry ?lang= so they open in the language the visitor is reading.
 */
(function (root) {
  'use strict';

  function pickLang(I, search, saved) {
    var q = null;
    try { q = new URLSearchParams(search || '').get('lang'); } catch (e) { q = null; }
    var ok = function (l) { l = String(l || '').toLowerCase(); return I.LANGS.indexOf(l) !== -1 ? l : null; };
    return ok(q) || ok(saved) || I.DEFAULT;
  }

  function apply(doc, I, l) {
    if (!doc || !I || l === I.DEFAULT) return 0;
    var n = 0;
    var all = function (sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); };
    var put = function (el, key) {
      if (!el || !I.has(key, l)) return;
      el.textContent = I.t(key, null, l);
      el.setAttribute('lang', l);
      n++;
    };
    var en = function (key) { return I.t(key, null, 'en'); };
    /* one-click buttons: the hero button and the one under the FAQ, found by their English label */
    all('a[href="app.html#/try-sample"]').forEach(function (a) {
      var label = (a.textContent || '').trim();
      if (label === en('landing.try')) put(a, 'landing.try');
      else if (label === en('landing.open')) put(a, 'landing.open');
    });
    put(doc.querySelector('.hero p.hero-try'), 'landing.tryNote');
    ['faq.pro', 'faq.try'].forEach(function (k) {
      var q = en(k + '.q');
      all('.faq details').forEach(function (d) {
        var s = d.querySelector('summary');
        if (!s || (s.textContent || '').trim() !== q) return;
        put(s, k + '.q');
        put(d.querySelector('p'), k + '.a');
      });
    });
    /* Paid launch: the on-sale plan entry (its own <details data-paid="on">, shown by paid-launch.js once the plan is on sale) */
    all('.faq details[data-paid="on"]').forEach(function (d) {
      put(d.querySelector('summary'), 'faq.pro.qOn');
      put(d.querySelector('p'), 'faq.pro.aOn');
    });
    /* 0010: the same-maker box */
    var sib = doc.querySelector('[data-sibling-tools]');
    if (sib) {
      var sibKeys = Object.keys(I.dicts[I.DEFAULT]).filter(function (k) { return /^landing\.sib\./.test(k); });
      all('h2, span', sib).forEach(function (el) {
        var txt = (el.textContent || '').trim();
        sibKeys.forEach(function (k) { if (en(k) === txt) put(el, k); });
      });
    }
    return n;
  }

  function carryLang(doc, I, l) {
    if (!doc || !I || !I.withLang) return 0;
    var n = 0;
    var sib = doc.querySelector('[data-sibling-tools]');
    var links = Array.prototype.slice.call(doc.querySelectorAll('a[href^="app.html"]'))
      .concat(sib ? Array.prototype.slice.call(sib.querySelectorAll('a')) : []);
    links.forEach(function (a) {
      var h = a.getAttribute('href'), next = I.withLang(h, l);
      if (next !== h) { a.setAttribute('href', next); n++; }
    });
    return n;
  }

  function run() {
    var I = root.CL && root.CL.I18n;
    if (!I || !root.document) return null;
    var saved = null;
    try { saved = root.localStorage && root.localStorage.getItem(I.STORE_KEY); } catch (e) { saved = null; }
    var l = pickLang(I, root.location && root.location.search, saved);
    apply(root.document, I, l);
    if (l !== I.DEFAULT) carryLang(root.document, I, l);
    return l;
  }

  var api = { pickLang: pickLang, apply: apply, carryLang: carryLang, run: run };
  if (root.CL) root.CL.LandingLang = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  run();
})(typeof window !== 'undefined' ? window : globalThis);

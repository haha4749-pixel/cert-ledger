/*
 * CertLedger — guide pages in English, Spanish or French.
 * A guide that carries its article in all three languages has one block per language
 * ([data-guide-lang="en" | "es" | "fr"]). English is visible in the HTML, so a browser
 * without JavaScript and a search engine reading the page see the English guide; the
 * Spanish and French blocks sit in the same page, hidden. This script picks the language
 * from ?lang=es / ?lang=fr, else the language chosen in the app on this device, else
 * English, shows that block, and translates the shared boxes (the one-click and Pro
 * buttons, the card under the guide, the same-maker box). Those are found by their English
 * text (the dictionary's English entry), so the markup stays plain. Pressing a language
 * link saves the choice, like the app's switcher; a shared ?lang= link alone does not.
 * 0010: the links in those boxes (the one-click sample, Pro pricing, the other two tools)
 * carry ?lang= for Spanish or French, so the app, the landing and the sibling tools open in
 * the language the visitor is reading; English links stay as they are in the HTML.
 * No network, nothing sent.
 */
(function (root) {
  'use strict';
  var EXTRA_KEYS = ['landing.try', 'landing.tryNote'];

  function pickLang(I, search, saved) {
    var q = null;
    try { q = new URLSearchParams(search || '').get('lang'); } catch (e) { q = null; }
    var ok = function (l) { l = String(l || '').toLowerCase(); return I.LANGS.indexOf(l) !== -1 ? l : null; };
    return ok(q) || ok(saved) || I.DEFAULT;
  }

  function keysFor(I) {
    return Object.keys(I.dicts[I.DEFAULT]).filter(function (k) { return /^guide\./.test(k); }).concat(EXTRA_KEYS);
  }

  function apply(doc, I, l) {
    if (!doc || !I) return 0;
    var all = function (sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); };
    if (!all('[data-guide-lang="' + l + '"]').length) l = I.DEFAULT;
    all('[data-guide-lang]').forEach(function (b) {
      if (b.getAttribute('data-guide-lang') === l) b.removeAttribute('hidden');
      else b.setAttribute('hidden', '');
    });
    all('[data-guide-setlang]').forEach(function (a) {
      if (a.getAttribute('data-guide-setlang') === l) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    if (doc.documentElement) doc.documentElement.setAttribute('lang', l);
    var head = doc.querySelector('[data-guide-lang="' + l + '"][data-title]');
    if (head) doc.title = head.getAttribute('data-title');
    var keys = keysFor(I), n = 0;
    var swap = function (el) {
      if (el.children.length) return 0;
      var en = el.getAttribute('data-guide-en') || (el.textContent || '').trim();
      var key = null;
      for (var i = 0; i < keys.length && !key; i++) if (I.t(keys[i], null, I.DEFAULT) === en) key = keys[i];
      if (!key || !I.has(key, l)) return 0;
      el.setAttribute('data-guide-en', en);
      el.textContent = I.t(key, null, l);
      if (l === I.DEFAULT) el.removeAttribute('lang'); else el.setAttribute('lang', l);
      return 1;
    };
    all('.cta-card, [data-guide-cta]').forEach(function (box) {
      all('h2, p, a, span', box).forEach(function (el) { n += swap(el); });
    });
    /* 0015 (D-1 audit): the footnote under the article and the site footer ([data-guide-foot]) follow the
       same language, so a Spanish or French guide does not end in English. Links keep their href; the
       count returned is still the boxes only. */
    all('[data-guide-foot]').forEach(function (box) {
      all('h4, p, a, span', box).forEach(swap);
    });
    carryLang(doc, I, l);
    return n;
  }

  function carryLang(doc, I, l) {
    if (!doc || !I || !I.withLang) return 0;
    var n = 0;
    Array.prototype.forEach.call(doc.querySelectorAll('.cta-card, [data-guide-cta]'), function (box) {
      Array.prototype.forEach.call(box.querySelectorAll('a'), function (a) {
        var h = a.getAttribute('href');
        if (!h || h.charAt(0) === '#' || /^mailto:/i.test(h) || a.getAttribute('data-guide-setlang') !== null) return;
        var next = I.withLang(h, l);
        if (next !== h) { a.setAttribute('href', next); n++; }
      });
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
    root.document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('[data-guide-setlang]') : null;
      if (!a) return;
      var pick = a.getAttribute('data-guide-setlang');
      try { root.localStorage && root.localStorage.setItem(I.STORE_KEY, pick); } catch (err) { /* private mode */ }
      e.preventDefault();
      apply(root.document, I, pick);
      try { root.history.replaceState(null, '', '?lang=' + pick); } catch (err) { /* file:// */ }
    });
    return l;
  }

  var api = { pickLang: pickLang, keysFor: keysFor, apply: apply, carryLang: carryLang, run: run };
  if (root.CL) root.CL.GuideLang = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  run();
})(typeof window !== 'undefined' ? window : globalThis);

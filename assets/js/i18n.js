/*
 * CertLedger — lightweight i18n (EN default, ES, FR). No library, no network.
 *
 *   t('csv.import', { n: 3 })   → string from the active language,
 *                                 falling back to English, then to the key itself.
 *   setLang('es') / getLang()   → choice kept in localStorage on this device.
 *   apply(rootEl)               → fills [data-i18n] text and [data-i18n-attr="attr:key"] attributes.
 *
 * Dictionaries are registered by i18n-dict.js. Screens move to t() one by one;
 * anything not yet in the dictionary keeps its English text.
 */
(function (root) {
  'use strict';
  var NS = root.CL || (root.CL = {});

  var LANGS = ['en', 'es', 'fr'];
  var DEFAULT = 'en';
  var STORE_KEY = 'certledger.lang';
  var dicts = { en: {}, es: {}, fr: {} };
  var lang = DEFAULT;
  var listeners = [];

  function register(map) {
    Object.keys(map || {}).forEach(function (l) {
      if (!dicts[l]) dicts[l] = {};
      Object.keys(map[l]).forEach(function (k) { dicts[l][k] = map[l][k]; });
    });
  }

  function interpolate(str, vars) {
    if (!vars) return str;
    return String(str).replace(/\{(\w+)\}/g, function (m, name) {
      return Object.prototype.hasOwnProperty.call(vars, name) && vars[name] != null ? String(vars[name]) : m;
    });
  }

  function lookup(key, l) {
    var d = dicts[l];
    return d && Object.prototype.hasOwnProperty.call(d, key) ? d[key] : undefined;
  }

  function t(key, vars, forceLang) {
    var l = forceLang || lang;
    var s = lookup(key, l);
    if (s === undefined && l !== DEFAULT) s = lookup(key, DEFAULT);
    if (s === undefined) s = key;
    return interpolate(s, vars);
  }

  function has(key, l) { return lookup(key, l || lang) !== undefined; }

  function supported(l) { return LANGS.indexOf(String(l || '').toLowerCase()) !== -1; }

  function setLang(l, opts) {
    var next = supported(l) ? String(l).toLowerCase() : DEFAULT;
    lang = next;
    if (!(opts && opts.persist === false)) {
      try { root.localStorage && root.localStorage.setItem(STORE_KEY, next); } catch (e) { /* private mode */ }
    }
    if (root.document && root.document.documentElement) root.document.documentElement.setAttribute('lang', next);
    syncPrintStyle(next);
    listeners.slice().forEach(function (fn) { try { fn(next); } catch (e) { /* keep others */ } });
    return next;
  }

  function getLang() { return lang; }

  /* 0010: ?lang=es / ?lang=fr on a shared link (a guide, the landing, another tool from the same maker) */
  function queryLang(search) {
    var q = null;
    try { q = new URLSearchParams(search || '').get('lang'); } catch (e) { q = null; }
    return supported(q) ? String(q).toLowerCase() : null;
  }

  /* language for this page: ?lang= first, then the choice saved on this device, then English.
     A ?lang= link is used for this visit only; it never overwrites the saved choice. */
  function restore(search) {
    var saved = null;
    try { saved = root.localStorage && root.localStorage.getItem(STORE_KEY); } catch (e) { saved = null; }
    if (search === undefined) search = root.location ? root.location.search : '';
    var q = queryLang(search);
    return setLang(q || (supported(saved) ? saved : DEFAULT), { persist: false });
  }

  /* the same link with ?lang=<l> (none for English); other parameters and the #hash are kept */
  function withLang(href, l) {
    var s = String(href == null ? '' : href), hash = '', i = s.indexOf('#');
    if (i !== -1) { hash = s.slice(i); s = s.slice(0, i); }
    var j = s.indexOf('?');
    var base = j === -1 ? s : s.slice(0, j);
    var parts = (j === -1 ? '' : s.slice(j + 1)).split('&').filter(function (p) { return p && p.split('=')[0] !== 'lang'; });
    var next = supported(l) ? String(l).toLowerCase() : DEFAULT;
    if (next !== DEFAULT) parts.push('lang=' + next);
    return base + (parts.length ? '?' + parts.join('&') : '') + hash;
  }

  /* a page opened from a ?lang= link: after a pick in the switcher the address follows,
     so a reload shows the picked language (the switcher has saved it) */
  function syncUrlLang(l) {
    var loc = root.location, hist = root.history;
    if (!loc || !hist || !hist.replaceState || !queryLang(loc.search)) return false;
    try { hist.replaceState(hist.state, '', withLang(loc.pathname + loc.search + loc.hash, l)); } catch (e) { return false; }
    return true;
  }

  function onChange(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; }

  function apply(el) {
    if (!el || !el.querySelectorAll) return;
    Array.prototype.forEach.call(el.querySelectorAll('[data-i18n]'), function (n) {
      n.textContent = t(n.getAttribute('data-i18n'));
    });
    Array.prototype.forEach.call(el.querySelectorAll('[data-i18n-attr]'), function (n) {
      n.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var p = pair.split(':');
        if (p.length === 2) n.setAttribute(p[0].trim(), t(p[1].trim()));
      });
    });
  }

  /* language <select> in the app bar */
  function mountSwitcher(select, rootEl) {
    if (!select) return;
    select.innerHTML = LANGS.map(function (l) {
      return '<option value="' + l + '"' + (l === lang ? ' selected' : '') + '>' + t('lang.' + l, null, l) + '</option>';
    }).join('');
    select.addEventListener('change', function () {
      setLang(select.value);
      syncUrlLang(select.value);
      apply(rootEl || root.document);
    });
  }

  /* keys present in English but missing in another language, and the reverse (tests use this) */
  function missingKeys() {
    var out = {}, en = Object.keys(dicts[DEFAULT]);
    LANGS.forEach(function (l) {
      if (l === DEFAULT) return;
      var keys = Object.keys(dicts[l] || {});
      out[l] = {
        missing: en.filter(function (k) { return keys.indexOf(k) === -1; }),
        extra: keys.filter(function (k) { return en.indexOf(k) === -1; })
      };
    });
    return out;
  }

  /* 5th pass: the printed page number ("Page 2 of 5") follows the chosen language.
     CSS margin boxes cannot read the dictionary, so one small print-only <style> is rewritten
     whenever the language changes. The stylesheet keeps the English rule as the fallback. */
  function cssString(s) {
    return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ') + '"';
  }

  function printPageCss(l) {
    var tpl = t('print.pageOf', null, l);
    if (tpl === 'print.pageOf') tpl = 'Page {page} of {pages}';
    var parts = [], re = /\{(page|pages)\}/g, last = 0, m;
    while ((m = re.exec(tpl))) {
      if (m.index > last) parts.push(cssString(tpl.slice(last, m.index)));
      parts.push('counter(' + m[1] + ')');
      last = re.lastIndex;
    }
    if (last < tpl.length) parts.push(cssString(tpl.slice(last)));
    return '@' + 'page { @bottom-right { content: ' + parts.join(' ') + '; } }';
  }

  var PRINT_STYLE_ID = 'i18n-print-page';
  function syncPrintStyle(l) {
    var doc = root.document;
    if (!doc || !doc.head || !doc.createElement) return null;
    var el = doc.getElementById(PRINT_STYLE_ID);
    if (!el) {
      el = doc.createElement('style');
      el.id = PRINT_STYLE_ID;
      el.setAttribute('media', 'print');
      doc.head.appendChild(el);
    }
    el.textContent = printPageCss(l || lang);
    return el;
  }

  NS.I18n = {
    LANGS: LANGS, DEFAULT: DEFAULT, STORE_KEY: STORE_KEY,
    register: register, t: t, has: has, setLang: setLang, getLang: getLang, restore: restore,
    queryLang: queryLang, withLang: withLang, syncUrlLang: syncUrlLang,
    onChange: onChange, apply: apply, mountSwitcher: mountSwitcher, missingKeys: missingKeys,
    interpolate: interpolate, dicts: dicts,
    printPageCss: printPageCss, syncPrintStyle: syncPrintStyle
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.I18n;
})(typeof window !== 'undefined' ? window : globalThis);

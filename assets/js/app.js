/*
 * CertLedger — application
 *
 * Vanilla JS, no build step, no network calls. Every status is produced by
 * CL.Engine from data held in IndexedDB; the screen only presents it.
 */
(function () {
  'use strict';

  var E = CL.Engine, S = CL.Store, Docs = CL.Docs, Sample = CL.Sample;
  /* 0039: Settings → Document types, the reader's own types next to the ten standard ones (doc-types.js; absent = no editor) */
  var DT = CL.DocTypes || null;
  var I18N = CL.I18n || null;
  function tr(key, vars) { return I18N ? I18N.t(key, vars) : key; }
  /* 5th pass: English stays in the code as the fallback when a key is not in the dictionary */
  function trOr(key, fallback, vars) {
    if (I18N && I18N.has(key, 'en')) return I18N.t(key, vars);
    return I18N && vars ? I18N.interpolate(fallback, vars) : fallback;
  }
  var i18nReady = false;
  function initI18n() {
    if (i18nReady || !I18N) return;
    i18nReady = true;
    I18N.restore();
    I18N.mountSwitcher($('#lang-switch'), document);
    I18N.apply(document);
    I18N.onChange(function () { render(); });
  }

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function today() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function fmtDateTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  var state = {
    settings: null, suppliers: [], docTypes: [], documents: [], requirements: [],
    audits: [], log: [], ready: false,
    ui: { matrixStatus: '', docs: { q: '', supplier: '', type: '', status: '' } }
  };

  var PLAN_LIMITS = {
    Free: { suppliers: 5, documents: 25 },
    Pro: { suppliers: Infinity, documents: Infinity },
    Consultant: { suppliers: Infinity, documents: Infinity },
    Lite: { suppliers: Infinity, documents: Infinity },
    sample: { suppliers: Infinity, documents: Infinity }
  };
  /* 0039: document types of the reader's own on Free (the ten standard types never count). Other plans: no limit.
     Enforced like the other limits: only with PAID_LAUNCH_ENABLED (license.js canAdd). Nothing is deleted when a
     workspace holds more (a backup, or a licence removed): only adding another is held. */
  var OWN_TYPE_LIMITS = { Free: 3 };
  function ownTypeLimit() { var n = OWN_TYPE_LIMITS[currentPlan()]; return n == null ? Infinity : n; }
  function ownTypeCount() { return DT ? state.docTypes.filter(DT.isOwn).length : 0; }
  function canAddOwnType() { return !L || L.canAdd(ownTypeCount(), ownTypeLimit()).allowed; }
  /* Plan name on the chip: the loaded sample (flag on) reads 'Sample', every other plan as stored. */
  function planLabel(plan) { return plan === 'sample' ? 'Sample' : plan; }

  /* Paid-launch gate (assets/js/license.js). With PAID_LAUNCH_ENABLED = false nothing changes:
     the plan selector stays a preview and limits are not enforced, exactly as before. */
  var L = window.CertLicense;
  function currentPlan() { return L ? L.effectivePlan(state.settings || {}) : ((state.settings && state.settings.plan) || 'Free'); }
  function paidLaunch() { return !!(L && L.enabled()); }
  function planLimits() { return PLAN_LIMITS[currentPlan()] || PLAN_LIMITS.Free; }
  function workspaceCounts() { return { suppliers: state.suppliers.length, documents: state.documents.length }; }
  /* Usage bars against the plan limits (Settings and the upgrade dialog). */
  function usageHtml(limits) {
    var u = L ? L.usage(workspaceCounts(), limits) : null;
    if (!u) return '';
    function row(label, m) {
      var lim = m.limit === Infinity ? esc(pt('paid.unlimited', 'unlimited')) : String(m.limit);
      return '<div class="usage-row"><span>' + esc(label) + '</span><span class="mono">' + m.used + ' / ' + lim + '</span></div>' +
        (m.limit === Infinity ? '' : '<div class="meter' + (m.pct >= 100 ? ' full' : (m.pct >= 80 ? ' near' : '')) + '" role="progressbar" aria-label="' + esc(pt('paid.usedAria', '{label} used', { label: label })) + '" aria-valuemin="0" aria-valuemax="' + m.limit + '" aria-valuenow="' + Math.min(m.used, m.limit) + '"><i style="width:' + m.pct + '%"></i></div>');
    }
    return '<div class="usage">' + row(pt('paid.u.suppliers', 'Suppliers'), u.suppliers) + row(pt('paid.u.documents', 'Documents'), u.documents) + '</div>';
  }
  /* 0016: the Pro list in the reader's language (paid.feat.0-4 in i18n-paid.js, English = license.js PRO_FEATURES). */
  function proFeaturesHtml() {
    return '<ul class="upgrade-list">' + L.PRO_FEATURES.map(function (f, i) { return '<li>' + esc(pt('paid.feat.' + i, f)) + '</li>'; }).join('') + '</ul>';
  }
  /* Paid launch: paid-launch text follows the language switcher (i18n-paid.js); English here is the fallback. */
  function pt(key, en, vars) {
    var s = (I18N && I18N.has(key, 'en')) ? I18N.t(key, vars) : en;
    return String(s).replace(/\{(\w+)\}/g, function (m, n) { return vars && vars[n] != null ? String(vars[n]) : m; });
  }
  function limitsText(lim) { return pt('paid.limits', '{a} suppliers and {b} documents', { a: lim.suppliers, b: lim.documents }); }
  /* 0016: the Pro price in the reader's language, the same words as the first-run plan card (first-run.js
     priceText + fr.price). English, or a price written another way, stays exactly as in license.js. */
  function paidPrice() {
    var F0 = CL.FirstRun;
    return F0 && F0.priceText ? F0.priceText(L.CONFIG.PRO_PRICE, I18N ? function (k, v) { return I18N.t(k, v); } : null) : L.CONFIG.PRO_PRICE;
  }
  /* 0016: links to the pricing section keep the language the reader is using (?lang=es / ?lang=fr). */
  function pricingHref() {
    var l = I18N && I18N.getLang ? I18N.getLang() : 'en';
    return 'index.html' + (l && l !== 'en' ? '?lang=' + l : '') + '#pricing';
  }
  /* 0016: after printing from the loaded sample (flag on, no licence) one calm note per visit: the sample is
     fictional and unlimited, what Free keeps and that Pro removes the limits, and the two ways on. Printing itself
     is never held up; a Free or licensed workspace never sees this. */
  /* 0019: exporting from the sample (matrix, audit or log CSV, JSON backup) gets the same note in export words; one
     note per visit for printing and exporting together. The file is written first; nothing is held up or counted. */
  var samplePrintShown = false;
  function samplePrintNote(kind) {
    if (!paidLaunch() || samplePrintShown || currentPlan() !== 'sample' || L.isValid((state.settings || {}).licenseKey)) return false;
    samplePrintShown = true;
    var label = L.CONFIG.PRO_LABEL;
    var ex = kind === 'export';
    var own = { free: limitsText(PLAN_LIMITS.Free), label: label, price: paidPrice() };
    var body = '<p>' + esc(ex ? pt('paid.se.lead', 'You exported from the sample: the file holds the fictional suppliers and documents, not your own.') : pt('paid.sp.lead', 'You printed from the sample: fictional suppliers and documents that open without limits so all of it fits.')) + '</p>' +
      '<p class="small muted">' + esc(ex ? pt('paid.se.own', 'Your own suppliers export the same way. Free keeps {free}; {label} ({price}) removes the limits.', own) : pt('paid.sp.own', 'Your own suppliers print the same way. Free keeps {free}; {label} ({price}) removes the limits.', own)) + ' ' +
      esc(pt('paid.refund', 'Refunds within {days} days.', { days: L.CONFIG.REFUND_DAYS })) + '</p>';
    var foot = (L.showBuyButton() ? '<a class="btn btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener" data-sample-print="buy">' + esc(pt('paid.buy', 'Get {label}', { label: label })) + '</a>' : '') +
      '<button type="button" class="btn" data-act="start-own">' + esc(pt('paid.sp.startOwn', 'Start my own, free')) + '</button>';
    openModal(ex ? pt('paid.se.title', 'Exported from the sample') : pt('paid.sp.title', 'Printed from the sample'), body, foot);
    return true;
  }
  /* 0019: batch = { n, cap } when a CSV import has more ready rows than the plan has room for: the dialog gives both
     numbers, says nothing was imported and how to stay on Free. Printing and exporting are never held up by Free. */
  function upgradeModal(what, batch) {
    var f = PLAN_LIMITS.Free;
    var kind = what === 'supplier' ? 'suppliers' : (what === 'doctype' ? 'doctypes' : 'documents');
    var over = batch && batch.n > batch.cap;
    var reached = kind === 'doctypes'
      ? esc(pt('paid.reached.doctypes', 'You have reached the limit of {n} document types of your own.', { n: OWN_TYPE_LIMITS.Free }))
      : esc(pt('paid.reached.' + kind, kind === 'suppliers' ? 'You have reached the supplier limit.' : 'You have reached the document limit.'));
    var lead = over
      ? esc(pt('paid.batch.count', 'Rows ready in this file: {n}. Room left on Free: {cap}. Nothing was imported.', { n: batch.n, cap: batch.cap })) + ' ' +
        (batch.cap > 0 ? esc(pt('paid.batch.trim', 'To stay on Free, remove rows until no more than {cap} remain, then import again.', { cap: batch.cap })) : reached)
      : reached;
    if (kind === 'doctypes') lead = esc(pt('paid.dtFree', 'It also keeps {n} document types of your own; the ten standard types do not count.', { n: OWN_TYPE_LIMITS.Free })) + ' ' + lead;
    var body = '<p>' + esc(pt('paid.freeKeeps', 'The Free plan keeps {limits}.', { limits: limitsText(f) })) + ' ' + lead + '</p>' +
      usageHtml(f) +
      (kind === 'doctypes' ? '<div class="usage"><div class="usage-row"><span>' + esc(pt('paid.u.doctypes', 'Your document types')) + '</span><span class="mono">' + ownTypeCount() + ' / ' + OWN_TYPE_LIMITS.Free + '</span></div></div>' : '') +
      '<p style="margin-top:12px"><b>' + esc(L.CONFIG.PRO_LABEL) + '</b> · ' + esc(paidPrice()) + ' ' + esc(pt('paid.saves', '(the yearly price saves ${n})', { n: L.annualSaving() })) + '</p>' +
      proFeaturesHtml() +
      '<p class="small muted">' + esc(pt('paid.kept', 'Nothing you have recorded is deleted or locked: existing records stay editable, printable and exportable.')) + ' ' +
      esc(pt('paid.refund', 'Refunds within {days} days.', { days: L.CONFIG.REFUND_DAYS })) + ' <a href="refund.html" target="_blank" rel="noopener">' + esc(pt('paid.refundLink', 'Refund policy')) + '</a>. ' +
      esc(pt('paid.bought', 'Already bought? Enter your licence key in Settings.')) + '</p>';
    var foot = (L.showBuyButton() ? '<a class="btn btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener">' + esc(pt('paid.buy', 'Get {label}', { label: L.CONFIG.PRO_LABEL })) + '</a>' : '') +
      '<button type="button" class="btn" data-act="go-settings-licence">' + esc(pt('paid.enterKey', 'Enter licence key')) + '</button>' +
      '<a class="btn btn-ghost" href="' + pricingHref() + '" target="_blank" rel="noopener">' + esc(pt('paid.compare', 'Compare plans')) + '</a>';
    openModal(over ? pt('paid.batch.title', 'More rows than the Free plan has room for') : pt('paid.limit.title', 'Free plan limit reached'), body, foot);
  }
  /* Calm dashboard note when a Free workspace is close to, at or over a limit. Flag off: never shown.
     Over a limit (records kept from before the launch or after a licence was removed) it says nothing is deleted. */
  function nudgeBanner() {
    if (!L) return '';
    var n = L.upgradeNudge(state.settings || {}, workspaceCounts(), PLAN_LIMITS.Free);
    if (!n) return '';
    var noun = function (k) { return pt('paid.n.' + k, k); };
    var names = n.what.length > 1 ? pt('paid.and', '{a} and {b}', { a: noun(n.what[0]), b: noun(n.what[1]) }) : noun(n.what[0]);
    var label = L.CONFIG.PRO_LABEL;
    var msg;
    if (n.level === 'full') {
      var over = n.what.filter(function (k) { return n.usage[k].used > n.usage[k].limit; });
      msg = over.length
        ? over.map(function (k) { return pt('paid.over', 'This workspace has {count} {noun}, more than the {limit} Free keeps. Nothing is deleted or locked: you can still open, edit, print and export all of it. Adding more needs {label}.', { count: n.usage[k].used, limit: n.usage[k].limit, noun: noun(k), label: label }); }).join(' ')
        : (I18N && I18N.getLang && I18N.getLang() !== 'en' && I18N.has('paid.full')
          ? n.what.map(function (k) { return pt('paid.full', '', { limit: n.usage[k].limit, noun: noun(k), label: label }); }).join(' ')
          : 'This workspace has reached the Free ' + names + ' limit. New ' + names + ' need ' + label + '; everything already recorded stays as it is.');
    } else {
      msg = pt('paid.near', 'This workspace is close to the Free {names} limit ({detail}).', { names: names,
        detail: n.what.map(function (k) { return pt('paid.of', '{used} of {limit} {noun}', { used: n.usage[k].used, limit: n.usage[k].limit, noun: noun(k) }); }).join(', ') });
    }
    return '<div class="banner nudge" style="margin-bottom:14px"><div>' + esc(msg) + '</div><span class="spacer"></span>' +
      '<a class="btn btn-sm" href="#/settings">' + esc(pt('paid.planLink', 'Plan and licence')) + '</a></div>';
  }
  /* Activate from the button or Enter in the key field; the message says what is wrong with a refused key. */
  /* 0024: what was wrong, in the reader's language: a Gumroad code, I/O/0/1 typed by hand, part of the key missing,
     extra letters, nothing like a key. A wrong letter in a key of the right shape keeps the message it always had. */
  function keyMessage(key) {
    var d = L.keyDetail(key), v = { product: 'CertLedger', prefix: L.PREFIX, have: d.have };
    if (d.problem === 'empty') return pt('paid.err.empty', 'Paste the licence key first.');
    if (d.problem === 'other-product') return pt('paid.err.other', 'That key is for another product. {product} keys start with {prefix}-.', v);
    if (d.problem === 'gumroad') return pt('paid.err.gumroad', 'That looks like a code from Gumroad (an order code or a Gumroad licence), not your {product} key. Your key starts with {prefix}- and is in your purchase email.', v);
    if (d.problem === 'letters') return pt('paid.err.letters', 'That key has the letter I or O or the digit 0 or 1, which keys never use, so it was probably typed by hand. Copy and paste it from your purchase email.', v);
    if (d.problem === 'short') return pt('paid.err.short', 'Part of that key is missing: {have} of the 12 letters and digits after {prefix}- are there. Copy the whole key from your purchase email.', v);
    if (d.problem === 'long') return pt('paid.err.long', 'That key is longer than a {product} key, which is {prefix}- and three groups of four. Copy only the key from your purchase email.', v);
    if (d.problem === 'no-key') return pt('paid.err.nokey', 'There is no {product} key in what you pasted. The key starts with {prefix}- and is in your purchase email.', v);
    return pt('paid.err.typo', 'That licence key is not valid. Copy it again from your purchase.');
  }
  function licenceHelp() {
    return '<p class="small muted licence-help">' + esc(pt('paid.lost', 'Lost the key? It is in the email that came with your purchase. If you cannot find it, write to {email} from the address you bought with and we will send it again.', { email: 'haha4749@gmail.com' })) + '</p>' +
      '<p class="small muted licence-help">' + esc(pt('paid.device', 'The key is checked on this device only and is never sent anywhere. New computer or browser: paste the same key there and move your records with the JSON backup.')) + '</p>';
  }
  /* 0017: a refused key opens the troubleshooting list; a key inside extra pasted text (the whole email line,
     quotes, full-width letters) is picked out and used, so the buyer does not have to trim it by hand. */
  var lastKeyTry = '';
  function activateLicence(raw) {
    var lk = raw != null ? String(raw) : ($('#licence-key') ? $('#licence-key').value : '');
    var found = L.isValid(lk) ? lk : L.findKey(lk);
    if (!found) {
      lastKeyTry = lk;
      var box = $('#licence-trouble'); if (box && box.setAttribute) box.setAttribute('open', '');
      toast(keyMessage(lk), true); return;
    }
    var picked = !L.isValid(lk) && L.normalize(lk).length !== 12; /* 0024: a key written without its prefix had no text around it */
    lastKeyTry = '';
    var ls = state.settings || {};
    ls.licenseKey = L.normalize(found); ls.plan = L.CONFIG.PRO_PLAN;
    S.saveSettings(ls).then(function () {
      state.settings = ls;
      toast(picked ? pt('paid.fixed', '{label} activated on this device. The text around the key was left out.', { label: L.CONFIG.PRO_LABEL })
        : pt('paid.activated', '{label} activated on this device', { label: L.CONFIG.PRO_LABEL }));
      render();
    });
  }
  function activateFromLink(key) {
    var ls = state.settings || {};
    ls.licenseKey = L.normalize(key); ls.plan = L.CONFIG.PRO_PLAN;
    return S.saveSettings(ls).then(function () {
      state.settings = ls;
      toast(pt('paid.link.ok', '{label} activated on this device from your licence link.', { label: L.CONFIG.PRO_LABEL })); render();
    });
  }
  /* 0017: copy a line for the buyer; where the browser does not allow it, show the text to copy by hand. */
  function copyLicenceText(text, done) {
    function byHand() { openModal(pt('paid.tr.copyFail', 'Copy this by hand'), '<pre class="licence-copy" style="white-space:pre-wrap">' + esc(text) + '</pre>', ''); }
    var nav = typeof navigator !== 'undefined' ? navigator : null;
    if (nav && nav.clipboard && nav.clipboard.writeText) nav.clipboard.writeText(text).then(function () { toast(done); }, byHand);
    else byHand();
  }
  function appLink() { return String(location.href || location.pathname || '').split('#')[0] + '#/settings'; }
  /* What support needs to answer in one reply. No records, no company name, only the last four characters of a key. */
  function supportNote() {
    var k = (state.settings || {}).licenseKey, tried = L.normalize(lastKeyTry);
    var nav = typeof navigator !== 'undefined' ? navigator : {};
    return ['CertLedger licence check',
      'Plan shown: ' + planLabel(currentPlan()),
      'Licence on this device: ' + (L.isValid(k) ? 'yes, key ends ' + L.normalize(k).slice(-4) : 'no'),
      'Last key tried: ' + (tried ? 'ends ' + tried.slice(-4) + ', ' + tried.length + ' letters and digits, check: ' + (L.findKey(lastKeyTry) ? 'ok' : L.keyProblem(lastKeyTry)) : 'none'),
      'Browser keeps data: ' + (S.available && S.available() ? 'yes' : 'no'),
      'Language: ' + (I18N && I18N.getLang ? I18N.getLang() : 'en'),
      'Browser: ' + String(nav.userAgent || 'unknown').slice(0, 160),
      'Page: ' + String(location.pathname || ''),
      /* 0019: the licence and records are kept for one site address, so support can see which one this is. */
      'Site: ' + noteSite()].join('\n');
  }
  function noteSite() {
    var m = /^([a-z][a-z0-9+.-]*:)\/\/([^\/?#]*)/i.exec(String(location.href || ''));
    return m ? (m[1] + '//' + m[2]).toLowerCase() : 'unknown';
  }
  /* 0017: a browser that keeps nothing for this page (storage turned off) loses the licence when the page closes. */
  function noStoreNote() {
    return S.available && !S.available() ? '<p class="small licence-nostore">' + esc(pt('paid.tr.noStore', 'This browser is not keeping data for this page (a private window or site storage turned off): the licence and your records go away when the page closes.')) + '</p>' : '';
  }
  /* 0017: Settings, before a licence: the three usual reasons a key does not stick, each with a one-click way out. */
  function licenceTrouble() {
    var b = function (act, label) { return ' <button type="button" class="btn btn-sm" data-act="' + act + '">' + esc(label) + '</button>'; };
    return '<details class="licence-trouble" id="licence-trouble"' + (lastKeyTry ? ' open' : '') + '><summary class="small">' + esc(pt('paid.tr.title', 'Key not working? One-click fixes')) + '</summary>' +
      '<p class="small muted">' + esc(pt('paid.tr.paste', 'Copied the key from your email? Paste and activate in one step. The whole line from the email works too: the key is picked out of it.')) + b('licence-paste', pt('paid.tr.pasteBtn', 'Paste and activate')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.typo', 'Typed it by hand? Keys start with {prefix}- and never use the letters I and O or the digits 0 and 1.', { prefix: L.PREFIX })) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.expiry', 'Worked before and refused now? Keys do not expire and are not tied to a date. Paste the same key again exactly as it is in the email.')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.private', 'Licence gone after closing the window? A private (incognito) window forgets the key and your records when it closes. Open the app in a normal window and activate there.')) + b('licence-copy-link', pt('paid.tr.linkBtn', 'Copy the app link')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.browser', 'Another browser or computer? Each browser keeps its own records and its own licence. Activate the same key there and move your records with the JSON backup.')) + b('export-json', pt('paid.tr.backupBtn', 'Back up (JSON)')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.stuck', 'Still stuck? Copy a short note about this browser (no records, only the last four characters of a key) and send it to {email}.', { email: 'haha4749@gmail.com' })) + b('licence-support-note', pt('paid.tr.noteBtn', 'Copy a support note')) + '</p>' +
      '</details>';
  }
  function licenceCard() {
    var key = (state.settings || {}).licenseKey;
    var on = L.isValid(key);
    var plan = currentPlan();
    return '<div class="card" id="licence-card"><div class="card-head"><h2>' + esc(pt('paid.plan', 'Plan')) + '</h2><span class="spacer"></span><span class="plan-chip' + (plan === 'Free' ? ' free' : '') + '">' + esc(planLabel(plan)) + '</span></div><div class="card-body">' +
      (on
        ? '<p class="small muted">' + esc(pt('paid.on', 'Licensed on this device (key {key}).', { key: L.mask(key) })) + '</p><button type="button" class="btn btn-sm" data-act="remove-licence">' + esc(pt('paid.remove', 'Remove licence')) + '</button>' +
          '<p class="small muted licence-help">' + esc(pt('paid.device', 'The key is checked on this device only and is never sent anywhere. New computer or browser: paste the same key there and move your records with the JSON backup.')) + '</p>'
        : usageHtml(PLAN_LIMITS.Free) +
          '<p class="small muted">' + esc(pt('paid.free', 'Free keeps {limits}. Bought {label}? Paste the licence key from your purchase.', { limits: limitsText(PLAN_LIMITS.Free), label: L.CONFIG.PRO_LABEL })) + '</p>' +
          '<div class="row tight"><input type="text" id="licence-key" placeholder="' + L.PREFIX + '-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="' + esc(pt('paid.enterKey', 'Enter licence key')) + '" style="max-width:240px">' +
          '<button type="button" class="btn btn-sm" data-act="activate-licence">' + esc(pt('paid.activate', 'Activate')) + '</button></div>' +
          (L.showBuyButton() ? '<p><a class="btn btn-sm btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener">' + esc(pt('paid.buy', 'Get {label}', { label: L.CONFIG.PRO_LABEL })) + '</a></p>' : '') +
          licenceHelp() + licenceTrouble()) + noStoreNote() +
      '</div></div>';
  }


  /* ------------------------------------------------------------------ boot */

  /* CSV import of documents with row-level recovery (csv-import.js + csv-import-ui.js): only valid rows are saved. */
  function documentCapacity() {
    var lim = planLimits().documents;
    /* same rule as saveDocument(): L.canAdd decides whether the limit applies in this build */
    if (!L) return Infinity;
    if (L.canAdd(1e9, lim).allowed) return Infinity;
    return Math.max(0, lim - state.documents.length);
  }

  function importDocuments() {
    if (!CL.CsvImportUI || !CL.ImportSchema) return;
    if (!state.suppliers.length || !state.docTypes.length) { toast('Add suppliers and document types first: every imported row must name both.', true); return; }
    var ctx = { suppliers: state.suppliers, docTypes: state.docTypes, documents: state.documents, today: today(), newId: S.newId };
    CL.CsvImportUI.open({
      titleKey: 'csv.title.documents',
      introKey: 'csv.intro.documents',
      schema: CL.ImportSchema.documents(ctx),
      ctx: ctx,
      templateName: 'certledger-documents',
      capacity: documentCapacity(),
      onLimit: function (n, cap) { upgradeModal('document', { n: n, cap: cap }); },
      toast: toast,
      onImport: function (records) {
        return records.reduce(function (p, d) { return p.then(function () { return save('documents', d); }); }, Promise.resolve())
          .then(function () { return log('documents.imported', 'document', records.length + ' documents', 'CSV import'); })
          .then(function () { if (location.hash.indexOf('#/documents') !== 0) location.hash = '#/documents'; else render(); });
      }
    });
  }

  function boot() {
    initI18n();
    return Promise.all([
      S.getSettings(),
      S.getAll('suppliers'), S.getAll('docTypes'), S.getAll('documents'),
      S.getAll('requirements'), S.getAll('audits'), S.getAll('log')
    ]).then(function (rows) {
      state.settings = rows[0];
      state.suppliers = rows[1].sort(byName('name'));
      state.docTypes = rows[2];
      state.documents = rows[3];
      state.requirements = rows[4];
      state.audits = rows[5].sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
      state.log = rows[6].sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      state.ready = true;
      /* 0017: the licence link in the key email (app.html#/activate?key=...) turns the plan on in one click, then the
         address bar drops the key. Flag off, a licence already here, or a cut-short link: Settings opens, nothing saved. */
      if (/^#\/activate/.test(location.hash || '')) {
        var actKey = L ? L.keyFromHash(location.hash) : null;
        if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#/settings');
        else location.hash = '#/settings';
        if (paidLaunch() && !L.isValid((state.settings || {}).licenseKey)) {
          if (actKey) return activateFromLink(actKey);
          toast(pt('paid.link.bad', 'The licence link did not carry a whole key. Paste the key from your email into the box below.'), true);
        }
      }
      /* index.html "Try the sample workspace" links to app.html#/try-sample: an empty workspace gets the sample in one click.
         A workspace that already holds data is never replaced from a link. */
      if (/^#\/try-sample/.test(location.hash || '')) {
        var isEmpty = state.suppliers.length === 0 && state.docTypes.length === 0;
        /* #/try-sample/<pack> opens an industry pack (assets/js/sample-packs.js); unknown or missing pack = the original sample */
        var packId = (location.hash.match(/^#\/try-sample\/([a-z0-9-]+)/) || [])[1];
        if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#/');
        else location.hash = '#/';
        var linkKey = keptLicenceKey();
        if (isEmpty) return S.loadSample(sampleDataset(packId)).then(function () { return restoreLicenceKey(linkKey); }).then(function () { return boot(); }).then(function () { toast('Sample workspace loaded — fictional data, stored in this browser only'); });
      }
      render();
    }).catch(function (err) {
      $('#view').innerHTML = '<div class="banner err">Could not open the local database: ' + esc(err && err.message) + '</div>';
    });
  }

  function byName(field) {
    return function (a, b) { return String(a[field] || '').localeCompare(String(b[field] || '')); };
  }

  function save(store, obj) {
    return S.put(store, obj).then(function () {
      var list = state[store];
      var i = -1;
      list.forEach(function (x, idx) { if (x.id === obj.id) i = idx; });
      if (i >= 0) list[i] = obj; else list.push(obj);
      if (store === 'suppliers') list.sort(byName('name'));
      return obj;
    });
  }

  function remove(store, id) {
    return S.del(store, id).then(function () {
      state[store] = state[store].filter(function (x) { return x.id !== id; });
    });
  }

  function log(action, entity, label, detail) {
    var actor = (state.settings && state.settings.preparedBy) || 'workspace';
    return S.logEntry(action, entity, label, detail, actor).then(function (row) {
      state.log.unshift(row);
      return row;
    });
  }

  /* --------------------------------------------------------------- lookups */

  function supplierById(id) { return state.suppliers.filter(function (s) { return s.id === id; })[0] || null; }
  function typeById(id) { return state.docTypes.filter(function (t) { return t.id === id; })[0] || null; }
  function auditById(id) { return state.audits.filter(function (a) { return a.id === id; })[0] || null; }
  function docById(id) { return state.documents.filter(function (d) { return d.id === id; })[0] || null; }
  function hasRequirement(supplierId, typeId) {
    return state.requirements.some(function (r) { return r.supplierId === supplierId && r.typeId === typeId; });
  }

  /* ------------------------------------------------------------------ bits */

  function chip(status, daysLeft) {
    var cls = E.STATUS_CLASS[status] || 'v-nr';
    return '<span class="chip ' + cls + '">' + esc(E.statusText(status, daysLeft)) + '</span>';
  }

  function toast(msg, isErr) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast'; }, 3400);
  }

  function openModal(title, body, foot, wide) {
    $('#modal-root').innerHTML =
      '<div class="modal-backdrop" data-act="close-modal-bg"><div class="modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h2>' + esc(title) + '</h2><span class="spacer"></span><button type="button" class="btn btn-ghost btn-sm" data-act="close-modal">' + esc(pt('paid.close', 'Close')) + '</button></div>' +
      '<div class="modal-body">' + body + '</div>' +
      (foot ? '<div class="modal-foot">' + foot + '</div>' : '') +
      '</div></div>';
  }
  function closeModal() { $('#modal-root').innerHTML = ''; }

  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      toast(ok ? 'Draft copied to clipboard' : 'Select the text and copy it', !ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Draft copied to clipboard'); }, fallback);
    } else fallback();
  }

  /* ---------------------------------------------------------------- router */

  function safeDecode(x) { try { return decodeURIComponent(x); } catch (e) { return x; } }
  function parseHash() {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    var q = {};
    var qi = h.indexOf('?');
    if (qi >= 0) {
      h.slice(qi + 1).split('&').forEach(function (kv) {
        var p = kv.split('=');
        q[safeDecode(p[0] || '')] = safeDecode(p[1] || ''); /* 0024: a broken %-escape (#/settings?ref=50%) no longer stops the page */
      });
      h = h.slice(0, qi);
    }
    var parts = h.split('/').filter(Boolean).map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
    var name = parts[0] || 'dashboard';
    if (name === 'supplier') return { name: 'supplier', id: parts[1], q: q };
    if (name === 'audit' && parts[2] === 'print') return { name: 'audit-print', id: parts[1], q: q };
    if (name === 'audit') return { name: 'audit', id: parts[1], q: q };
    return { name: name, q: q };
  }

  function render() {
    if (!state.ready) return;
    var route = parseHash();
    var view = $('#view');
    var docRoot = $('#doc-root');

    // app bar
    $('#ws-name').textContent = (state.settings && state.settings.company) || 'Workspace';
    var plan = currentPlan();
    var chipEl = $('#plan-chip');
    chipEl.textContent = planLabel(plan);
    chipEl.className = 'plan-chip' + (plan === 'Free' ? ' free' : '');
    $$('.nav a').forEach(function (a) {
      var nav = a.getAttribute('data-nav');
      var active = (route.name === nav) ||
        (route.name === 'supplier' && nav === 'suppliers') ||
        ((route.name === 'audit' || route.name === 'audit-print') && nav === 'audits');
      a.classList.toggle('active', active);
    });

    var empty = state.suppliers.length === 0 && state.docTypes.length === 0;
    if (empty && route.name !== 'settings') {
      docRoot.innerHTML = '';
      view.innerHTML = renderEmpty();
      return;
    }

    if (route.name === 'audit-print') {
      view.innerHTML = '';
      renderAuditPrint(route.id);
      return;
    }
    docRoot.innerHTML = '';
    document.title = 'CertLedger — workspace';

    var html;
    switch (route.name) {
      case 'suppliers': html = viewSuppliers(); break;
      case 'supplier': html = viewSupplier(route.id); break;
      case 'matrix': html = viewMatrix(); break;
      case 'documents': html = viewDocuments(route.q); break;
      case 'audits': html = viewAudits(); break;
      case 'audit': html = viewAudit(route.id); break;
      case 'log': html = viewLog(); break;
      case 'settings': html = viewSettings(); break;
      case 'dashboard': default: html = viewDashboard(); break;
    }
    view.innerHTML = html;
  }

  function renderEmpty() {
    return '<div class="empty card card-pad">' +
      '<h3>No workspace data yet</h3>' +
      '<p>Add your suppliers and the documents you require from them, or open the sample workspace to see how the windows and the audit pack work.</p>' +
      '<button type="button" class="btn btn-primary" data-act="load-sample">Load the sample workspace</button>' +
      ' <button type="button" class="btn" data-act="start-own">Start with my own suppliers</button>' +
      '<p class="small muted" style="margin-top:14px">Everything is stored in this browser only. No account, no upload.</p>' +
      samplePackPicker('Or start from a sample that looks like your trade') +
      '</div>';
  }

  /* Industry sample packs (assets/js/sample-packs.js). Fictional suppliers; dates are set relative to today. */
  function sampleDataset(packId) {
    var P = window.CL && CL.SamplePacks;
    return (packId && P && P.has(packId)) ? P.build(packId, today()) : Sample.build();
  }
  function samplePackPicker(title) {
    var P = window.CL && CL.SamplePacks;
    if (!P) return '';
    return '<div class="pack-picker"><h4>' + esc(title) + '</h4><div class="pack-grid">' +
      P.list().map(function (p) {
        return '<button type="button" class="pack" data-act="load-pack" data-id="' + esc(p.id) + '"><b>' + esc(p.label) + '</b><span>' + esc(p.blurb) + '</span></button>';
      }).join('') + '</div></div>';
  }

  /* ------------------------------------------------------------- dashboard */

  function viewDashboard() {
    var d = E.dashboard(state, today());
    var c = d.counts;
    var html = '<div class="page-head"><div><h1>' + esc(state.settings.company || 'Workspace') + '</h1>' +
      '<div class="sub">' + d.suppliers + ' suppliers · ' + d.activeDocuments + ' active documents · ' + c.total + ' required items · coverage ' + c.coveragePct + '%</div></div>' +
      '<span class="spacer"></span>' +
      '<a class="btn" href="#/matrix">Open matrix</a>' +
      '<a class="btn" href="#/audits">Audit packs</a>' +
      '<a class="btn btn-primary" href="#/documents">All documents</a></div>';

    html += firstRunCard(d);
    html += nudgeBanner();

    html += '<div class="band-cards">' +
      '<a class="bc expired" href="#/documents?status=EXPIRED"><b>' + c.expired + '</b><span>Expired</span></a>' +
      '<a class="bc d30" href="#/documents?status=DUE_30"><b>' + c.due30 + '</b><span>Due in 0–30 days</span></a>' +
      '<a class="bc d60" href="#/documents?status=DUE_60"><b>' + c.due60 + '</b><span>Due in 31–60 days</span></a>' +
      '<a class="bc d90" href="#/documents?status=DUE_90"><b>' + c.due90 + '</b><span>Due in 61–90 days</span></a>' +
      '<a class="bc missing" href="#/matrix"><b>' + c.missing + '</b><span>Missing (required)</span></a>' +
      '<a class="bc current" href="#/matrix"><b>' + c.current + '</b><span>Current</span></a>' +
      '</div>';

    html += '<div class="card card-pad" style="margin-top:14px">' +
      '<div class="progress-row"><span><b>Coverage</b> — required items with an in-date document on record</span><span class="mono">' + c.current + ' / ' + c.total + ' (' + c.coveragePct + '%)</span></div>' +
      '<div class="meter" style="margin:8px 0 8px"><i style="width:' + Math.min(100, c.coveragePct) + '%"></i></div>' +
      '<div class="small muted">No expiry date: ' + c.noExpiry + ' · Date error: ' + c.dateError + ' · A missing or undated document is never counted as current (R1, R4).</div>' +
      '</div>';

    html += '<div class="grid-2" style="margin-top:16px">' +
      '<div class="card"><div class="card-head"><h2>Follow-ups</h2><span class="small muted">' + d.followUps.length + ' item' + (d.followUps.length === 1 ? '' : 's') + ' not current</span><span class="spacer"></span><a class="btn btn-sm" href="#/matrix">Matrix</a></div>' +
      '<div class="card-body" style="padding:0">' + followUpsTable(d.followUps, true) + '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Suppliers</h2><span class="spacer"></span><a class="btn btn-sm" href="#/suppliers">All suppliers</a></div>' +
      '<div class="card-body" style="padding:0"><div class="table-wrap" style="border:0;border-radius:0"><table class="data"><thead><tr><th>Supplier</th><th>Required</th><th>Current</th><th>Status</th></tr></thead><tbody>' +
      d.supplierRows.map(function (row) {
        return '<tr><td><a href="#/supplier/' + esc(row.supplier.id) + '"><b>' + esc(row.supplier.name) + '</b></a><span class="sub">' + esc(row.supplier.category || '') + '</span></td>' +
          '<td class="num">' + row.required + '</td><td class="num">' + row.current + '</td><td>' + chip(row.worst === 'NONE' ? 'NONE' : row.worst, null) + '</td></tr>';
      }).join('') +
      '</tbody></table></div></div></div></div>';

    html += '<div class="banner" style="margin-top:16px"><div><b>What this does not do.</b> CertLedger tracks the dates you enter and drafts renewal requests. It does not confirm that a document is genuine, interpret standards, or send any email.</div></div>';
    return html;
  }

  /*
   * A loaded sample opens with this guide: the document the rules flagged, the matrix and the audit pack, and what
   * Free and Pro mean for a workspace this size. Text comes from CL.FirstRun (tested) and the real limits above.
   * Nothing is tracked or sent.
   */
  function firstRunCard(d) {
    var F = window.CL && CL.FirstRun;
    if (!F || !F.shouldShow(state.settings)) return '';
    var h = F.headline(d.followUps);
    /* 7th pass: the card follows the language switcher (text in i18n-firstrun.js; English is the fallback) */
    var tx = I18N ? function (k, v) { return I18N.t(k, v); } : null;
    var say = function (k, en, v) { return F.say ? F.say(tx, k, en, v) : en; };
    var title = !h ? say('fr.title.none', 'Every required document in this sample is current')
      : h.status === 'EXPIRED' ? say('fr.title.expired', 'An expired {doc} is the first thing an auditor would find',
        { doc: /^[A-Z][a-z]/.test(h.docTypeName) ? h.docTypeName.charAt(0).toLowerCase() + h.docTypeName.slice(1) : h.docTypeName })
      : h.status === 'MISSING' ? say('fr.title.missing', 'A required document is missing')
      : say('fr.title.due', 'A document expires within 30 days');
    var n = d.followUps.length;
    var lead = (h ? esc(F.finding(h, tx)) + ' ' : '') +
      esc(n === 1 ? say('fr.notCurrent.one', '{n} item not current in this sample.', { n: n }) : say('fr.notCurrent.other', '{n} items not current in this sample.', { n: n })) +
      ' ' + esc(say('fr.where', 'Where to look:'));
    var auditId = state.audits.length ? state.audits[0].id : '';
    var stepsHtml = F.steps(h, auditId, tx).map(function (st, i) {
      return '<li><a href="' + esc(st.href) + '" data-first-run="' + esc(st.key) + '"><span class="fr-n">' + (i + 1) + '</span>' +
        '<span><b>' + esc(st.title) + '</b><span class="small muted">' + esc(st.text) + '</span></span></a></li>';
    }).join('');
    var label = L ? L.CONFIG.PRO_LABEL : 'Pro';
    var price = L ? L.CONFIG.PRO_PRICE : '';
    var planHtml;
    if (paidLaunch() && L.isValid(state.settings.licenseKey)) {
      planHtml = '<h3>' + esc(say('fr.licence.title', 'Your {label} licence', { label: label })) + '</h3>' +
        '<p class="small muted">' + esc(say('fr.licence.text', '{label} is active on this device (key {key}). Loading a sample or clearing the workspace keeps the licence.',
          { label: label, key: L.mask(state.settings.licenseKey) })) + '</p>' +
        '<div class="row tight"><button type="button" class="btn btn-primary" data-act="start-own">' + esc(say('fr.licence.startOwn', 'Start my own workspace')) + '</button></div>';
    } else {
      var fit = F.planFit(workspaceCounts(), PLAN_LIMITS.Free);
      planHtml = '<h3>' + esc(say('fr.plan.title', 'Free or {label}, for your own suppliers', { label: label })) + '</h3>' +
        '<ul class="fr-plan">' + F.planLines(fit, label, price, paidLaunch(), L ? L.PRO_FEATURES : null, tx).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
        (paidLaunch()
          ? '<p class="small muted">' + esc(say('fr.plan.note', 'The sample opens without limits so all of it fits. Clear it and your own workspace starts on Free.')) + '</p>' +
            '<div class="row tight">' +
            (L.showBuyButton() ? '<a class="btn btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener" data-first-run="pro">' + esc(say('fr.plan.buy', 'Get {label}', { label: label })) + '</a>' : '') +
            '<button type="button" class="btn" data-act="go-settings-licence">' + esc(say('fr.plan.enterKey', 'Enter licence key')) + '</button>' +
            '<button type="button" class="btn" data-act="start-own">' + esc(say('fr.plan.startOwn', 'Start my own, free')) + '</button></div>' +
            '<p class="small muted" style="margin-top:8px">' + esc(say('fr.plan.refund', '{days}-day refund. The licence key is checked on this device, no account.', { days: L.CONFIG.REFUND_DAYS })) + '</p>'
          : '<p class="small muted">' + esc(say('fr.plan.notOnSale', 'Paid plans are not on sale yet. Until checkout opens your own workspace is free to use; nothing in this build takes payment.')) + '</p>' +
            '<div class="row tight"><a class="btn" href="index.html#pricing" data-first-run="pricing">' + esc(say('fr.plan.compare', 'Compare plans')) + '</a>' +
            '<button type="button" class="btn btn-primary" data-act="start-own">' + esc(say('fr.plan.startOwn', 'Start my own, free')) + '</button></div>');
    }
    return '<section class="card first-run" id="first-run" aria-label="' + esc(say('fr.aria', 'Sample walkthrough')) + '">' +
      '<button type="button" class="btn btn-ghost btn-sm fr-close" data-act="hide-first-run" aria-label="' + esc(say('fr.hideAria', 'Hide this guide')) + '">' + esc(say('fr.hide', 'Hide')) + '</button>' +
      '<div class="fr-grid"><div class="fr-main">' +
      '<div class="eyebrow">' + esc(say('fr.eyebrow', 'Sample workspace · start here')) + '</div>' +
      '<h2>' + esc(title) + '</h2>' +
      '<p class="muted">' + lead + '</p>' +
      '<ol class="fr-steps">' + stepsHtml + '</ol>' +
      '</div><div class="fr-plan-col">' + planHtml + '</div></div>' +
      '</section>';
  }

  function followUpsTable(list, limit) {
    if (!list.length) return '<div class="empty" style="padding:26px"><b>Nothing outstanding.</b><p class="small muted" style="margin:6px 0 0">Every required item has an in-date document on record.</p></div>';
    var rows = limit ? list.slice(0, 30) : list;
    return '<div class="table-wrap" style="border:0;border-radius:0"><table class="data"><thead><tr><th>Supplier</th><th>Document</th><th>Status</th><th>Expiry</th><th></th></tr></thead><tbody>' +
      rows.map(function (f) {
        var sup = supplierById(f.supplierId) || {};
        return '<tr><td><a href="#/supplier/' + esc(f.supplierId) + '">' + esc(f.supplierName) + '</a></td>' +
          '<td>' + esc(f.docTypeName || (typeById(f.typeId) || {}).name || '') + '</td>' +
          '<td>' + chip(f.status, f.daysLeft) + '</td>' +
          '<td class="mono">' + esc(f.expiryDate || '—') + '</td>' +
          '<td><button type="button" class="btn btn-sm" data-act="draft" data-supplier="' + esc(f.supplierId) + '" data-type="' + esc(f.typeId) + '">Draft</button></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ------------------------------------------------------------- suppliers */

  function viewSuppliers() {
    var d = E.dashboard(state, today());
    var html = '<div class="page-head"><div><h1>Suppliers</h1><div class="sub">' + d.suppliers + ' suppliers · ' + d.activeDocuments + ' active documents</div></div>' +
      '<span class="spacer"></span><button type="button" class="btn btn-primary" data-act="new-supplier">Add supplier</button></div>';
    if (!state.suppliers.length) {
      return html + '<div class="empty card card-pad"><h3>No suppliers yet</h3><p>Add a supplier, then choose which document types you require from them.</p><button type="button" class="btn btn-primary" data-act="new-supplier">Add supplier</button></div>';
    }
    html += '<div class="table-wrap"><table class="data"><thead><tr><th>Supplier</th><th>Category</th><th>Country</th><th>Contact</th><th class="num">Required</th><th class="num">Current</th><th>Status</th><th></th></tr></thead><tbody>' +
      d.supplierRows.map(function (row) {
        var s = row.supplier;
        return '<tr><td><a href="#/supplier/' + esc(s.id) + '"><b>' + esc(s.name) + '</b></a>' + (s.notes ? '<span class="sub">' + esc(s.notes) + '</span>' : '') + '</td>' +
          '<td>' + esc(s.category || '—') + '</td><td>' + esc(s.country || '—') + '</td>' +
          '<td>' + esc(s.contactName || '—') + (s.contactEmail ? '<span class="sub">' + esc(s.contactEmail) + '</span>' : '') + '</td>' +
          '<td class="num">' + row.required + '</td><td class="num">' + row.current + '</td>' +
          '<td>' + chip(row.worst === 'NONE' ? 'NONE' : row.worst, null) + '</td>' +
          '<td><a class="btn btn-sm" href="#/supplier/' + esc(s.id) + '">Open</a></td></tr>';
      }).join('') + '</tbody></table></div>';
    return html;
  }

  function viewSupplier(id) {
    var s = supplierById(id);
    if (!s) return notFound('Supplier not found', '#/suppliers');
    var matrix = E.buildMatrix(state, today());
    var bs = matrix.bySupplier[s.id];
    var docsForSupplier = state.documents.filter(function (d) { return d.supplierId === s.id; });

    var html = '<div class="page-head"><div><h1>' + esc(s.name) + '</h1>' +
      '<div class="sub">' + esc([s.category, s.country].filter(Boolean).join(' · ')) + (s.contactName ? ' · ' + esc(s.contactName) : '') + (s.contactEmail ? ' · ' + esc(s.contactEmail) : '') + '</div></div>' +
      '<span class="spacer"></span><button type="button" class="btn" data-act="edit-supplier" data-id="' + esc(s.id) + '">Edit supplier</button>' +
      '<button type="button" class="btn btn-danger" data-act="delete-supplier" data-id="' + esc(s.id) + '">Delete</button>' +
      '<a class="btn" href="#/suppliers">All suppliers</a></div>';
    if (s.notes) html += '<div class="banner" style="margin-bottom:14px"><div>' + esc(s.notes) + '</div></div>';

    /* required + documented types */
    var rows = [];
    state.docTypes.forEach(function (t) {
      var cell = matrix.cellByKey[s.id + '|' + t.id];
      if (!cell) return;
      if (!cell.required && !cell.doc && !docsForSupplier.some(function (d) { return d.typeId === t.id; })) return;
      var doc = cell.doc;
      rows.push('<tr>' +
        '<td><b>' + esc(t.name) + '</b>' + (t.category ? '<span class="sub">' + esc(t.category) + '</span>' : '') + '</td>' +
        '<td>' + (cell.required
          ? '<span class="chip v-required">Required</span> <button type="button" class="btn btn-sm btn-ghost" data-act="toggle-req" data-supplier="' + esc(s.id) + '" data-type="' + esc(t.id) + '" data-required="1">Remove</button>'
          : '<span class="chip v-nr">Optional</span> <button type="button" class="btn btn-sm btn-ghost" data-act="toggle-req" data-supplier="' + esc(s.id) + '" data-type="' + esc(t.id) + '" data-required="0">Require</button>') + '</td>' +
        '<td>' + (cell.required || cell.doc ? chip(cell.status, cell.daysLeft) : '<span class="muted">—</span>') + '</td>' +
        '<td class="mono">' + esc(cell.expiryDate || '—') + (cell.expirySource === 'calculated' ? '<span class="sub">from issue date</span>' : '') + '</td>' +
        '<td>' + (doc ? esc([doc.reference, doc.issuer].filter(Boolean).join(' / ') || '—') : '<span class="muted">No document on file</span>') + '</td>' +
        '<td>' + (doc && doc.fileName ? esc(doc.fileName) : '—') + '</td>' +
        '<td class="verdict-cell">' +
          (doc
            ? '<button type="button" class="btn btn-sm" data-act="edit-doc" data-id="' + esc(doc.id) + '">Edit</button> '
            : '<button type="button" class="btn btn-sm btn-primary" data-act="add-doc" data-supplier="' + esc(s.id) + '" data-type="' + esc(t.id) + '">Add document</button> ') +
          (cell.required && cell.status !== 'CURRENT' ? '<button type="button" class="btn btn-sm" data-act="draft" data-supplier="' + esc(s.id) + '" data-type="' + esc(t.id) + '">Draft</button>' : '') +
        '</td></tr>');
    });

    html += '<div class="card"><div class="card-head"><h2>Required documents and current status</h2>' +
      '<span class="small muted">' + bs.counts.current + ' of ' + bs.counts.total + ' required items current</span><span class="spacer"></span>' +
      '<select id="add-req-select" style="width:auto;min-width:210px"><option value="">Add required document type…</option>' +
      state.docTypes.filter(function (t) { return !hasRequirement(s.id, t.id); }).map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>'; }).join('') +
      '</select><button type="button" class="btn btn-sm" data-act="add-req" data-supplier="' + esc(s.id) + '">Add</button>' +
      (DT ? '<button type="button" class="btn btn-sm btn-ghost" data-act="new-doctype">New type</button>' : '') + '</div>' +
      '<div class="card-body" style="padding:0"><div class="table-wrap" style="border:0;border-radius:0"><table class="data">' +
      '<thead><tr><th>Document type</th><th>Required</th><th>Status</th><th>Expires</th><th>Reference / issuer</th><th>File</th><th>Actions</th></tr></thead>' +
      '<tbody>' + (rows.length ? rows.join('') : '<tr><td colspan="7" class="muted">No document types required yet. Pick one above.</td></tr>') + '</tbody></table></div></div></div>';

    /* document history */
    html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Document history</h2><span class="small muted">' + docsForSupplier.length + ' record' + (docsForSupplier.length === 1 ? '' : 's') + ', including superseded and undated</span><span class="spacer"></span>' +
      '<button type="button" class="btn btn-sm" data-act="add-doc" data-supplier="' + esc(s.id) + '" data-type="">Add document</button></div>' +
      '<div class="card-body" style="padding:0"><div class="table-wrap" style="border:0;border-radius:0"><table class="data"><thead><tr><th>Document</th><th>Type</th><th>Issued</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>' +
      (docsForSupplier.length ? docsForSupplier.map(function (doc) {
        var ev = E.evaluateDocument(doc, today());
        var t = typeById(doc.typeId) || {};
        return '<tr><td>' + esc(doc.title || doc.reference || '(untitled)') + (doc.reference ? '<span class="sub">' + esc(doc.reference) + '</span>' : '') + '</td>' +
          '<td>' + esc(t.name || doc.typeId) + '</td>' +
          '<td class="mono">' + esc(doc.issuedOn || '—') + '</td>' +
          '<td class="mono">' + esc(ev.expiryDate || '—') + (ev.expirySource === 'calculated' ? '<span class="sub">calc.</span>' : '') + '</td>' +
          '<td>' + chip(ev.status, ev.daysLeft) + '</td>' +
          '<td><button type="button" class="btn btn-sm" data-act="edit-doc" data-id="' + esc(doc.id) + '">Edit</button> ' +
          '<button type="button" class="btn btn-sm btn-danger" data-act="delete-doc" data-id="' + esc(doc.id) + '">Delete</button></td></tr>';
      }).join('') : '<tr><td colspan="6" class="muted">No documents recorded for this supplier.</td></tr>') +
      '</tbody></table></div></div></div>';

    return html;
  }

  function notFound(msg, back) {
    return '<div class="empty card card-pad"><h3>' + esc(msg) + '</h3><a class="btn" href="' + esc(back) + '">Go back</a></div>';
  }

  /* ---------------------------------------------------------------- matrix */

  function viewMatrix() {
    var matrix = E.buildMatrix(state, today());
    var filter = state.ui.matrixStatus || '';
    var c = matrix.counts;

    function matches(cell) {
      if (!filter) return true;
      if (filter === 'NOT_CURRENT') return cell.status !== 'CURRENT' && cell.status !== 'NONE';
      return cell.status === filter;
    }

    var html = '<div class="page-head"><div><h1>Supplier × document matrix</h1>' +
      '<div class="sub">' + c.total + ' required items · ' + c.current + ' current · ' + c.expired + ' expired · ' + c.missing + ' missing · click a cell for details</div></div>' +
      '<span class="spacer"></span>' +
      '<select id="matrix-filter" data-change="matrix-filter" style="width:auto">' +
      '<option value="">All statuses</option>' +
      '<option value="NOT_CURRENT"' + (filter === 'NOT_CURRENT' ? ' selected' : '') + '>Not current</option>' +
      '<option value="EXPIRED"' + (filter === 'EXPIRED' ? ' selected' : '') + '>Expired</option>' +
      '<option value="DUE_30"' + (filter === 'DUE_30' ? ' selected' : '') + '>D-30</option>' +
      '<option value="DUE_60"' + (filter === 'DUE_60' ? ' selected' : '') + '>D-60</option>' +
      '<option value="DUE_90"' + (filter === 'DUE_90' ? ' selected' : '') + '>D-90</option>' +
      '<option value="MISSING"' + (filter === 'MISSING' ? ' selected' : '') + '>Missing</option>' +
      '<option value="NO_EXPIRY"' + (filter === 'NO_EXPIRY' ? ' selected' : '') + '>No expiry</option>' +
      '<option value="DATE_ERROR"' + (filter === 'DATE_ERROR' ? ' selected' : '') + '>Date error</option>' +
      '</select>' +
      '<button type="button" class="btn" data-act="export-matrix-csv">Export CSV</button></div>';

    html += '<div class="matrix-wrap"><table class="matrix"><thead><tr><th class="rowhead">Supplier</th>' +
      state.docTypes.map(function (t) { return '<th title="' + esc(t.name) + '">' + esc(t.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      state.suppliers.map(function (s) {
        var cells = state.docTypes.map(function (t) {
          var cell = matrix.cellByKey[s.id + '|' + t.id];
          if (!cell) return '<td class="cell opt">—</td>';
          var show = cell.required || cell.doc;
          if (!show) return '<td class="cell opt">—</td>';
          if (filter && !matches(cell)) return '<td class="cell opt" title="Filtered out">·</td>';
          return '<td class="cell" data-act="open-cell" data-supplier="' + esc(s.id) + '" data-type="' + esc(t.id) + '">' +
            chip(cell.status, cell.daysLeft) +
            (cell.expiryDate ? '<span class="type mono">' + esc(cell.expiryDate.slice(5)) + '</span>' : (cell.required ? '' : '<span class="type">optional</span>')) +
            '</td>';
        }).join('');
        return '<tr><td class="rowhead"><a href="#/supplier/' + esc(s.id) + '"><b>' + esc(s.name) + '</b></a><span class="sub">' + esc(s.category || '') + '</span></td>' + cells + '</tr>';
      }).join('') + '</tbody></table></div>';
    html += '<div class="row" style="margin-top:12px"><span class="small muted">Legend:</span>' +
      ['CURRENT', 'DUE_90', 'DUE_60', 'DUE_30', 'EXPIRED', 'MISSING', 'NO_EXPIRY', 'DATE_ERROR'].map(function (st) {
        return '<span class="chip ' + E.STATUS_CLASS[st] + '">' + esc(E.STATUS_LABEL[st]) + '</span>';
      }).join(' ') + '</div>';
    html += '<p class="small muted" style="margin-top:10px">Each cell shows the current document for that supplier and type. Superseded documents are ignored. A required cell with no document reads Missing.</p>';
    return html;
  }

  /* ------------------------------------------------------------- documents */

  function viewDocuments(q) {
    if (q && q.status != null) {
      state.ui.docs = { q: '', supplier: '', type: '', status: q.status || '' };
    }
    var f = state.ui.docs;
    var list = state.documents.map(function (doc) {
      var ev = E.evaluateDocument(doc, today());
      return { doc: doc, ev: ev, supplier: supplierById(doc.supplierId) || {}, type: typeById(doc.typeId) || {} };
    });
    var filtered = list.filter(function (x) {
      if (f.supplier && x.doc.supplierId !== f.supplier) return false;
      if (f.type && x.doc.typeId !== f.type) return false;
      if (f.status && x.ev.status !== f.status) return false;
      if (f.q) {
        var hay = [x.supplier.name, x.type.name, x.doc.title, x.doc.reference, x.doc.issuer, x.doc.fileName].join(' ').toLowerCase();
        if (hay.indexOf(f.q.toLowerCase()) < 0) return false;
      }
      return true;
    });

    var html = '<div class="page-head"><div><h1>Documents</h1><div class="sub">' + state.documents.length + ' document records · ' + filtered.length + ' shown · ' + list.filter(function (x) { return x.ev.status === 'SUPERSEDED'; }).length + ' superseded</div></div>' +
      '<span class="spacer"></span><button type="button" class="btn" data-act="import-docs">' + esc(tr('csv.import')) + '</button>' +
      '<a class="btn" href="#/matrix">Matrix</a></div>';

    html += '<div class="card card-pad" style="margin-bottom:14px"><div class="row">' +
      '<input type="search" id="docs-q" placeholder="Search supplier, reference, issuer…" value="' + esc(f.q) + '" style="max-width:250px">' +
      '<select id="docs-supplier" style="width:auto;max-width:190px"><option value="">All suppliers</option>' +
      state.suppliers.map(function (s) { return '<option value="' + esc(s.id) + '"' + (f.supplier === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' +
      '<select id="docs-type" style="width:auto;max-width:190px"><option value="">All types</option>' +
      state.docTypes.map(function (t) { return '<option value="' + esc(t.id) + '"' + (f.type === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>' +
      '<select id="docs-status" style="width:auto"><option value="">All statuses</option>' +
      ['CURRENT', 'DUE_90', 'DUE_60', 'DUE_30', 'EXPIRED', 'NO_EXPIRY', 'DATE_ERROR', 'SUPERSEDED'].map(function (st) {
        return '<option value="' + st + '"' + (f.status === st ? ' selected' : '') + '>' + esc(E.STATUS_LABEL[st]) + '</option>';
      }).join('') + '</select>' +
      '<button type="button" class="btn" data-act="apply-docs-filter">Apply</button>' +
      '<button type="button" class="btn btn-ghost" data-act="clear-docs-filter">Clear</button>' +
      '</div></div>';

    html += '<div class="table-wrap"><table class="data"><thead><tr><th>Supplier</th><th>Document type</th><th>Title / reference</th><th>Issuer</th><th>Issued</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>' +
      (filtered.length ? filtered.map(function (x) {
        var doc = x.doc;
        return '<tr><td><a href="#/supplier/' + esc(doc.supplierId) + '">' + esc(x.supplier.name || '—') + '</a></td>' +
          '<td>' + esc(x.type.name || '—') + '</td>' +
          '<td>' + esc(doc.title || '—') + (doc.reference ? '<span class="sub">' + esc(doc.reference) + '</span>' : '') + '</td>' +
          '<td>' + esc(doc.issuer || '—') + '</td>' +
          '<td class="mono">' + esc(doc.issuedOn || '—') + '</td>' +
          '<td class="mono">' + esc(x.ev.expiryDate || '—') + (x.ev.expirySource === 'calculated' ? '<span class="sub">calc.</span>' : '') + '</td>' +
          '<td>' + chip(x.ev.status, x.ev.daysLeft) + '</td>' +
          '<td><button type="button" class="btn btn-sm" data-act="edit-doc" data-id="' + esc(doc.id) + '">Edit</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="muted">No document matches these filters.</td></tr>') +
      '</tbody></table></div>';
    return html;
  }

  /* ---------------------------------------------------------------- audits */

  function viewAudits() {
    var html = '<div class="page-head"><div><h1>Audit packs</h1><div class="sub">One pack per customer audit, certification audit or internal check</div></div>' +
      '<span class="spacer"></span><button type="button" class="btn btn-primary" data-act="new-audit">New audit</button></div>';
    if (!state.audits.length) {
      return html + '<div class="empty card card-pad"><h3>No audit packs yet</h3><p>Create an audit to see every required supplier document in one list: current, due, expired, missing.</p><button type="button" class="btn btn-primary" data-act="new-audit">New audit</button></div>';
    }
    html += '<div class="table-wrap"><table class="data"><thead><tr><th>Audit</th><th>Type</th><th>Customer / body</th><th>Audit date</th><th class="num">Suppliers</th><th class="num">Coverage</th><th></th></tr></thead><tbody>' +
      state.audits.map(function (a) {
        var pack = E.auditPack(a, state, today());
        var t = pack.totals;
        return '<tr><td><a href="#/audit/' + esc(a.id) + '"><b>' + esc(a.name) + '</b></a>' + (a.notes ? '<span class="sub">' + esc(a.notes) + '</span>' : '') + '</td>' +
          '<td>' + esc(a.kind || '—') + '</td><td>' + esc(a.body || '—') + '</td><td class="mono">' + esc(a.date || '—') + '</td>' +
          '<td class="num">' + pack.sections.length + '</td>' +
          '<td class="num">' + t.current + '/' + t.total + ' (' + t.coveragePct + '%)</td>' +
          '<td class="verdict-cell"><a class="btn btn-sm" href="#/audit/' + esc(a.id) + '">Open</a> <a class="btn btn-sm" href="#/audit/' + esc(a.id) + '/print">Print</a></td></tr>';
      }).join('') + '</tbody></table></div>';
    return html;
  }

  function viewAudit(id) {
    var audit = auditById(id);
    if (!audit) return notFound('Audit not found', '#/audits');
    var pack = E.auditPack(audit, state, today());
    var t = pack.totals;

    var html = '<div class="page-head"><div><h1>' + esc(audit.name) + '</h1>' +
      '<div class="sub">' + esc([audit.kind, audit.body, audit.date ? 'Audit date ' + audit.date : ''].filter(Boolean).join(' · ')) + ' · ' + pack.sections.length + ' suppliers · generated ' + today() + '</div></div>' +
      '<span class="spacer"></span>' +
      '<a class="btn btn-primary" href="#/audit/' + esc(id) + '/print">Print audit pack (A4)</a>' +
      '<button type="button" class="btn" data-act="audit-csv" data-audit="' + esc(id) + '">' + esc(trOr('ui.exportCsv', 'Export CSV')) + '</button>' +
      '<button type="button" class="btn btn-danger" data-act="delete-audit" data-id="' + esc(id) + '">Delete</button>' +
      '<a class="btn" href="#/audits">All audits</a></div>';
    if (audit.notes) html += '<div class="banner" style="margin-bottom:14px"><div>' + esc(audit.notes) + '</div></div>';

    html += '<div class="stat-row" style="margin-bottom:14px">' +
      '<div class="stat"><b>' + t.total + '</b><span>Required items</span></div>' +
      '<div class="stat"><b>' + t.current + '</b><span>Current (' + t.coveragePct + '%)</span></div>' +
      '<div class="stat"><b>' + t.due + '</b><span>Due in 90 days</span></div>' +
      '<div class="stat"><b>' + (t.expired + t.missing + t.noExpiry + t.dateError) + '</b><span>Expired / missing / no date</span></div>' +
      '</div>';
    html += '<div class="card card-pad" style="margin-bottom:14px"><div class="progress-row"><span><b>Coverage</b> — only Current items count as held on file (R8)</span><span class="mono">' + t.current + ' / ' + t.total + '</span></div>' +
      '<div class="meter" style="margin-top:8px"><i style="width:' + Math.min(100, t.coveragePct) + '%"></i></div>' +
      '<div class="small muted" style="margin-top:8px">Expired ' + t.expired + ' · Missing ' + t.missing + ' · No expiry ' + t.noExpiry + ' · Date error ' + t.dateError + ' · Due ' + t.due + '</div></div>';

    html += '<div class="stack">';
    pack.sections.forEach(function (sec) {
      html += '<div class="card"><div class="card-head"><div><h2>' + esc(sec.supplier.name) + '</h2>' +
        '<div class="small muted">' + esc([sec.supplier.category, sec.supplier.country, sec.supplier.contactName].filter(Boolean).join(' · ')) + '</div></div>' +
        '<span class="spacer"></span><span class="chip ' + (sec.counts.current === sec.counts.total ? 'v-current' : 'v-d30') + '">' + sec.counts.current + ' of ' + sec.counts.total + ' current</span>' +
        '<a class="btn btn-sm" href="#/supplier/' + esc(sec.supplier.id) + '">Supplier</a></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap" style="border:0;border-radius:0"><table class="data"><thead><tr><th>Document type</th><th>Status</th><th>Expires</th><th>Reference / issuer</th><th>Evidence</th><th></th></tr></thead><tbody>' +
        sec.rows.map(function (r) {
          return '<tr><td><b>' + esc(r.typeName) + '</b></td>' +
            '<td>' + chip(r.status, r.daysLeft) + '</td>' +
            '<td class="mono">' + esc(r.expiryDate || '—') + (r.expirySource === 'calculated' ? '<span class="sub">calc.</span>' : '') + '</td>' +
            '<td>' + esc([r.reference, r.issuer].filter(Boolean).join(' / ') || '—') + '</td>' +
            '<td>' + esc(r.fileName || '—') + (r.fileLink ? ' <a href="' + esc(r.fileLink) + '" target="_blank" rel="noopener">link</a>' : '') + '</td>' +
            '<td>' + (r.status !== 'CURRENT' ? '<button type="button" class="btn btn-sm" data-act="draft" data-supplier="' + esc(sec.supplier.id) + '" data-type="' + esc(r.typeId) + '">Draft</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div></div></div>';
    });
    html += '</div>';

    html += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Follow-up list</h2><span class="small muted">' + pack.followUps.length + ' item' + (pack.followUps.length === 1 ? '' : 's') + ' to resolve before ' + esc(audit.date || 'the audit') + '</span></div>' +
      '<div class="card-body" style="padding:0"><div class="table-wrap" style="border:0;border-radius:0"><table class="data"><thead><tr><th>Supplier</th><th>Document</th><th>Status</th><th>Action</th><th></th></tr></thead><tbody>' +
      (pack.followUps.length ? pack.followUps.map(function (f) {
        return '<tr><td>' + esc(f.supplierName) + '</td><td>' + esc(f.docTypeName) + '</td><td>' + chip(f.status, f.daysLeft) + '</td><td>' + esc(f.action) + '</td>' +
          '<td><button type="button" class="btn btn-sm" data-act="draft" data-supplier="' + esc(f.supplierId) + '" data-type="' + esc(f.typeId) + '">Draft</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="muted">Every required item is current.</td></tr>') +
      '</tbody></table></div></div></div>';

    html += '<div class="banner" style="margin-top:16px"><div><b>Printing.</b> The A4 document names the audit date, every required item, its status and the follow-ups. File links and file names are recorded; the files themselves are not stored in CertLedger.</div></div>';
    return html;
  }

  function sheetHtml(pack, doc) {
    var h = '';
    h += '<div class="doc-head"><div><div class="company">' + esc(doc.company) + '</div><h1>' + esc(doc.title) + '</h1></div>' +
      '<div class="ref"><b>' + esc(doc.ref) + '</b><br>' + esc(trOr('doc.meta.generated', 'Generated')) + ' ' + esc(doc.meta.filter(function (m) { return m.key === 'generated'; })[0].value) + '</div></div>';
    h += '<div class="subline">' + esc(doc.subline) + '</div>';
    h += '<div class="meta">' + doc.meta.map(function (m) { return '<div><dt>' + esc(m.label) + '</dt><dd>' + esc(m.value) + '</dd></div>'; }).join('') + '</div>';
    h += '<h2 class="sec-title">' + esc(trOr('doc.summary', 'Summary')) + '</h2><div class="sheet-table-wrap"><table class="summary"><tbody>' +
      doc.summaryRows.map(function (r) { return '<tr><td>' + esc(r.label) + '</td><td class="n">' + esc(r.value) + '</td></tr>'; }).join('') + '</tbody></table></div>';

    doc.sections.forEach(function (sec) {
      h += '<section class="pack-section' + (sec.rows.length <= 8 ? ' short' : '') + '">';
      h += '<h2 class="sec-title">' + esc(sec.supplierName) + '</h2>';
      h += '<div class="subline">' + esc(sec.supplierMeta) + ' — ' + esc(sec.countsLine) + '</div>';
      h += '<div class="sheet-table-wrap"><table><thead><tr>' + sec.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        sec.rows.map(function (r) {
          return '<tr>' + r.cells.map(function (c, i) {
            var cls = i === 4 ? 'v' + (r.status === 'CURRENT' ? ' ok' : r.status === 'EXPIRED' || r.status === 'DATE_ERROR' ? ' bad' : ' warn') : (i === 2 || i === 3 ? 'dt' : '');
            return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(c) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></section>';
    });

    h += '<h2 class="sec-title">' + esc(trOr('doc.followUps', 'Follow-up list ({n})', { n: pack.followUps.length })) + '</h2>';
    if (pack.followUps.length) {
      h += '<div class="sheet-table-wrap"><table><thead><tr>' + [['doc.fcol.supplier', 'Supplier'], ['doc.fcol.document', 'Document'], ['doc.col.status', 'Status'], ['doc.fcol.action', 'Action']].map(function (c) { return '<th>' + esc(trOr(c[0], c[1])) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        pack.followUps.map(function (f) {
          return '<tr><td>' + esc(f.supplierName) + '</td><td>' + esc(f.docTypeName) + '</td><td class="dt">' + esc(Docs.statusText(f.status, f.daysLeft)) + '</td><td>' + esc(Docs.actionText(f)) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    } else {
      h += '<p style="font-size:9pt">' + esc(trOr('doc.allCurrent', 'Every required item in scope is current on the generated date.')) + '</p>';
    }

    h += '<div class="sign"><div><div class="line">' + esc(trOr('doc.meta.preparedBy', 'Prepared by')) + ' — ' + esc(doc.approval.preparedBy || '') + '<br>' + esc(doc.approval.preparedDate || '') + '</div></div>' +
      '<div><div class="line">' + esc(trOr('doc.reviewedBy', 'Reviewed by')) + ' —<br>' + esc(trOr('doc.date', 'Date')) + '</div></div></div>';
    h += '<div class="subline" style="margin-top:8px">' + esc(doc.approval.statement) + '</div>';
    h += '<div class="foot">' + doc.footnotes.map(function (f) { return '<p style="margin:0 0 3px">' + esc(f) + '</p>'; }).join('') +
      '<p style="margin:4px 0 0"><b>' + esc(doc.footer) + '</b></p></div>';
    return h;
  }

  function renderAuditPrint(id) {
    var audit = auditById(id);
    var docRoot = $('#doc-root');
    if (!audit) {
      docRoot.innerHTML = '<div class="docwrap"><div class="banner err">Audit not found.</div></div>';
      return;
    }
    var pack = E.auditPack(audit, state, today());
    var doc = Docs.auditPackDoc(pack, state.settings, { generatedOn: today() });
    docRoot.innerHTML = '<div class="docwrap">' +
      '<div class="doc-toolbar">' +
      '<a class="btn btn-sm" href="#/audit/' + esc(id) + '">← ' + esc(trOr('ui.backToAudit', 'Back to audit')) + '</a>' +
      '<button type="button" class="btn btn-sm btn-primary" data-act="print-doc">' + esc(trOr('ui.printPdf', 'Print / Save as PDF')) + '</button>' +
      '<button type="button" class="btn btn-sm" data-act="audit-csv" data-audit="' + esc(id) + '">' + esc(trOr('ui.exportCsv', 'Export CSV')) + '</button>' +
      '<span class="small muted">A4 · ' + esc(doc.company) + ' · ' + esc(audit.date || '') + '</span>' +
      '<p class="print-tip">' + trOr('ui.printTip', 'For a clean PDF: Destination <b>Save as PDF</b>, Paper <b>A4</b>, Margins <b>Default</b>, and untick <b>Headers and footers</b>. ' +
      'Long sections continue on the next page with their header row repeated; a row is never cut in half.') + '</p>' +
      '</div>' +
      '<div class="sheet" id="pack-sheet">' + sheetHtml(pack, doc) + '</div></div>';
    document.title = doc.title + ' — ' + (audit.name || '');
  }

  /* ------------------------------------------------------------------- log */

  function viewLog() {
    var html = '<div class="page-head"><div><h1>Change log</h1><div class="sub">' + state.log.length + ' entries · kept in this browser</div></div>' +
      '<span class="spacer"></span><button type="button" class="btn" data-act="export-log-csv">Export log CSV</button></div>';
    if (!state.log.length) return html + '<div class="empty card card-pad"><h3>No entries yet</h3></div>';
    html += '<div class="table-wrap"><table class="data"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Item</th><th>Detail</th></tr></thead><tbody>' +
      state.log.map(function (r) {
        return '<tr><td class="mono">' + esc(fmtDateTime(r.at)) + '</td><td>' + esc(r.actor || '') + '</td>' +
          '<td><span class="tag">' + esc(r.action || '') + '</span></td><td>' + esc(r.entityLabel || '') + '</td><td>' + esc(r.detail || '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    return html;
  }

  /* -------------------------------------------------------------- settings */

  function viewSettings() {
    var s = state.settings || {};
    var plan = s.plan || 'Free';
    var lim = PLAN_LIMITS[plan] || PLAN_LIMITS.Free;
    var html = '<div class="page-head"><div><h1>Settings</h1><div class="sub">Workspace details, ' + (paidLaunch() ? 'plan and licence' : 'plan preview') + ', backup and local data</div></div></div>';

    html += '<div class="grid-2">' +
      '<div class="stack">' +
      '<div class="card"><div class="card-head"><h2>Workspace details</h2></div><div class="card-body">' +
      '<label class="field"><span>Company / workspace name</span><input type="text" id="set-company" value="' + esc(s.company || '') + '" placeholder="e.g. Harbour Foods Import Co."></label>' +
      '<label class="field"><span>Prepared by (appears on drafts and the audit pack)</span><input type="text" id="set-prepared" value="' + esc(s.preparedBy || '') + '" placeholder="Name"></label>' +
      '<button type="button" class="btn btn-primary" data-act="save-settings">Save details</button>' +
      '</div></div>' +

      (paidLaunch() ? licenceCard() :
      '<div class="card"><div class="card-head"><h2>Plan preview</h2><span class="spacer"></span><span class="plan-chip' + (plan === 'Free' ? ' free' : '') + '">' + esc(plan) + '</span></div><div class="card-body">' +
      '<label class="field"><span>Planned plan</span><select id="set-plan">' +
      ['Free', 'Pro', 'Consultant', 'Lite'].map(function (p) { return '<option value="' + p + '"' + (plan === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') +
      '</select></label>' +
      usageHtml(lim) +
      '<p class="small muted">Limit shown for this plan: ' + (lim.suppliers === Infinity ? 'unlimited' : lim.suppliers) + ' suppliers, ' + (lim.documents === Infinity ? 'unlimited' : lim.documents) + ' documents. ' +
      'Nothing is charged in this build: there is no checkout and the limits are not enforced — the selector is a preview.</p>' +
      '<button type="button" class="btn" data-act="save-settings">Save plan</button>' +
      '</div></div>') +

      '<div class="card"><div class="card-head"><h2>Backup and restore</h2></div><div class="card-body">' +
      '<p class="small" style="color:var(--ink-2)">The workspace lives in this browser only. A JSON backup holds every supplier, document record, requirement, audit and log entry.</p>' +
      '<div class="row"><button type="button" class="btn btn-primary" data-act="export-json">Back up (JSON)</button>' +
      '<button type="button" class="btn" data-act="export-matrix-csv">Matrix CSV</button></div>' +
      '<label class="field" style="margin-top:12px"><span>Restore from a CertLedger JSON backup</span><input type="file" id="import-file" accept="application/json,.json" data-change="import-file"></label>' +
      '<hr class="divider">' +
      '<div class="row"><button type="button" class="btn btn-hold" data-act="load-sample">Load the sample workspace</button>' +
      '<button type="button" class="btn btn-danger" data-act="clear-workspace">Clear workspace</button></div>' +
      '<p class="small muted" style="margin-top:8px">Loading the sample or clearing replaces what is stored in this browser. Back up first if you need to keep it.</p>' +
      samplePackPicker('Sample packs by trade') +
      '</div></div>' +
      '</div>' +

      '<div class="stack">' + docTypesCard() +
      '<div class="card"><div class="card-head"><h2>What is stored</h2></div><div class="card-body"><dl class="kv">' +
      '<dt>Suppliers</dt><dd>' + state.suppliers.length + '</dd>' +
      '<dt>Document types</dt><dd>' + state.docTypes.length + '</dd>' +
      '<dt>Documents</dt><dd>' + state.documents.length + '</dd>' +
      '<dt>Requirements</dt><dd>' + state.requirements.length + '</dd>' +
      '<dt>Audit packs</dt><dd>' + state.audits.length + '</dd>' +
      '<dt>Log entries</dt><dd>' + state.log.length + '</dd>' +
      '<dt>Storage</dt><dd>' + (S.available() ? 'IndexedDB, this browser' : 'In-memory fallback (IndexedDB unavailable)') + '</dd>' +
      '</dl></div></div>' +
      '<div class="card"><div class="card-head"><h2>Not built</h2></div><div class="card-body"><ul class="notes">' +
      '<li><span>×</span><span>No certificate authenticity check and no interpretation of standards.</span></li>' +
      '<li><span>×</span><span>No original files stored — file names and links only.</span></li>' +
      '<li><span>×</span><span>No automatic emails, supplier portal or upload links.</span></li>' +
      '<li><span>×</span><span>No PDF or OCR reading — dates are typed.</span></li>' +
      (paidLaunch() ? '<li><span>×</span><span>No login, licence server or multi-user sync: the licence key is checked on this device only, and payment happens at the checkout provider.</span></li>'
        : '<li><span>×</span><span>No login, payment or licence check; no multi-user sync.</span></li>') +
      '</ul></div></div>' +
      '</div></div>';
    return html;
  }

  /* 0039: the ten standard document types and the reader's own (assets/js/doc-types.js). Standard types are listed
     read-only; an own type can be renamed (its id stays, so documents and requirements stay attached) or deleted
     while nothing uses it. Own types are kept in the docTypes store and travel in the JSON backup like the others. */
  function typeData() { return { documents: state.documents, requirements: state.requirements, audits: state.audits }; }
  function standardTypeRecords() { return JSON.parse(JSON.stringify((Sample && Sample.build().docTypes) || [])); }
  function ownDefaultMonths(typeId) {
    var t = typeById(typeId);
    var n = t && DT && DT.isOwn(t) ? Number(t.defaultValidityMonths) || 0 : 0;
    return n >= 1 && n <= 120 ? n : 0;
  }
  function docTypesCard() {
    if (!DT) return '';
    var list = DT.sorted(state.docTypes);
    var data = typeData();
    var missing = DT.missingStandard(state.docTypes, standardTypeRecords());
    var own = list.filter(DT.isOwn).length;
    var ownRows = list.filter(DT.isOwn).map(function (t) {
      var u = DT.usage(t.id, data);
      var m = Number(t.defaultValidityMonths) || 0;
      return '<tr><td><b>' + esc(t.name) + '</b><div class="small">' + esc(t.category || '') + ' · ' +
        (m ? m + (m === 1 ? ' month' : ' months') + ' default validity' : 'no default validity, type the date') + ' · ' +
        u.documents + (u.documents === 1 ? ' document' : ' documents') + ', required from ' + u.requirements + '</div>' +
        (t.note ? '<div class="small muted">' + esc(t.note) + '</div>' : '') + '</td>' +
        '<td style="white-space:nowrap;text-align:right"><button type="button" class="btn btn-sm" data-act="edit-doctype" data-id="' + esc(t.id) + '">Edit</button> ' +
        '<button type="button" class="btn btn-sm btn-danger" data-act="delete-doctype" data-id="' + esc(t.id) + '">Delete</button></td></tr>';
    });
    var std = list.filter(DT.isStandard);
    return '<div class="card" id="doc-types"><div class="card-head"><h2>Document types</h2><span class="spacer"></span>' +
      '<span class="small muted">' + list.length + (list.length === 1 ? ' type' : ' types') + ' · ' + own + ' your own</span></div><div class="card-body">' +
      '<p class="small" style="color:var(--ink-2)">The ten standard types come with every workspace and stay as they are. Add your own for anything else you collect from suppliers, such as an EUDR supplier confirmation, an FDA food facility registration, a continuing guaranty or an onsite audit report. Each type is a column in the matrix, and each supplier has one current document per type (R4).</p>' +
      '<div class="row"><button type="button" class="btn btn-primary" data-act="new-doctype">Add document type</button>' +
      (missing.length ? '<button type="button" class="btn" data-act="restore-doctypes">Add the ' + missing.length + ' missing standard ' + (missing.length === 1 ? 'type' : 'types') + '</button>' : '') +
      '</div>' +
      (paidLaunch() && ownTypeLimit() !== Infinity
        ? '<p class="small muted" data-own-limit="1" style="margin:8px 0 0">Free keeps ' + ownTypeLimit() + ' document types of your own (' + own + ' used); ' + esc(L.CONFIG.PRO_LABEL) + ' has no limit. The ten standard types do not count.</p>'
        : '') +
      '<p class="small muted" style="margin:12px 0 0"><b>Standard (' + std.length + '):</b> ' +
      (std.length ? std.map(function (t) { return '<span class="tag" data-std="1">' + esc(t.name) + '</span>'; }).join(' ') : 'none in this workspace') + '</p>' +
      (ownRows.length ? '' : '<p class="small muted" style="margin:8px 0 0">No types of your own yet.</p>') +
      '</div>' +
      (ownRows.length
        ? '<div class="table-wrap" style="border:0;border-radius:0"><table class="data"><thead><tr><th>Your type</th><th></th></tr></thead><tbody>' + ownRows.join('') + '</tbody></table></div>'
        : '') +
      '</div>';
  }

  function openDocTypeModal(type) {
    if (!DT) return;
    var t = type || {};
    var m = Number(t.defaultValidityMonths) || 0;
    var sugg = type ? [] : DT.suggestions(state.docTypes);
    openModal(type ? 'Edit document type' : 'Add document type',
      (sugg.length ? '<div class="field"><span>Start from a common record (every field can be changed)</span><div class="row tight">' +
        sugg.map(function (s) { return '<button type="button" class="btn btn-sm" data-act="doctype-suggest" data-key="' + esc(s.key) + '">' + esc(s.name) + '</button>'; }).join('') + '</div></div>' : '') +
      '<input type="hidden" id="dt-id" value="' + esc(t.id || '') + '">' +
      '<label class="field"><span>Name *</span><input type="text" id="dt-name" maxlength="' + DT.NAME_MAX + '" value="' + esc(t.name || '') + '" placeholder="e.g. EUDR supplier confirmation"></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>Category</span><select id="dt-category">' + DT.CATEGORIES.map(function (c) { return '<option' + ((t.category || 'Declaration') === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Default validity (months)</span><input type="number" id="dt-validity" min="0" max="120" value="' + (m ? m : '') + '" placeholder="none"></label></div>' +
      '<p class="field-hint" style="margin:-4px 0 10px">Filled into a new document of this type, so an issue date gives the expiry (R5). Leave it empty when each document carries its own printed date. An expiry date typed on the document is always used as typed.</p>' +
      '<label class="field"><span>Note (shown under the type in Settings)</span><textarea id="dt-note" maxlength="' + DT.NOTE_MAX + '" style="min-height:60px">' + esc(t.note || '') + '</textarea></label>' +
      (type ? '<p class="small muted">Renaming keeps every document and requirement of this type attached to it.</p>' : ''),
      '<button type="button" class="btn" data-act="close-modal">Cancel</button><button type="button" class="btn btn-primary" data-act="save-doctype">' + (type ? 'Save type' : 'Add type') + '</button>');
  }

  function saveDocType() {
    if (!DT) return;
    var id = $('#dt-id').value;
    var old = id ? typeById(id) : null;
    if (id && !old) { closeModal(); render(); return; }
    var input = { name: $('#dt-name').value, category: $('#dt-category').value, defaultValidityMonths: $('#dt-validity').value, note: $('#dt-note').value };
    if (!old && !canAddOwnType()) { upgradeModal('doctype'); return; }
    var chk = DT.validate(input, state.docTypes, id || null);
    if (!chk.ok) { toast(chk.errors[0].message, true); return; }
    var obj = old ? DT.edit(old, input) : DT.build(input, S.newId('dtu'));
    save('docTypes', obj).then(function () {
      var m = obj.defaultValidityMonths ? obj.defaultValidityMonths + ' months default validity' : 'no default validity';
      return log(old ? 'doctype.updated' : 'doctype.added', 'docType', obj.name,
        (old && old.name !== obj.name ? 'Renamed from ' + old.name + '. ' : '') + obj.category + ', ' + m + '.');
    }).then(function () { closeModal(); toast(old ? 'Document type saved' : 'Document type added'); render(); });
  }

  /* ----------------------------------------------------------------- forms */

  function openSupplierModal(supplier) {
    var s = supplier || {};
    var cats = ['Ingredient', 'Packaging', 'Co-packer', 'Service', 'Other'];
    openModal(supplier ? 'Edit supplier' : 'Add supplier',
      '<input type="hidden" id="sup-id" value="' + esc(s.id || '') + '">' +
      '<label class="field"><span>Supplier name *</span><input type="text" id="sup-name" value="' + esc(s.name || '') + '"></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>Category</span><select id="sup-category">' + cats.map(function (c) { return '<option' + ((s.category || 'Ingredient') === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Country</span><input type="text" id="sup-country" value="' + esc(s.country || '') + '"></label></div>' +
      '<div class="field-row">' +
      '<label class="field"><span>Contact name</span><input type="text" id="sup-contact-name" value="' + esc(s.contactName || '') + '"></label>' +
      '<label class="field"><span>Contact email</span><input type="text" id="sup-contact-email" value="' + esc(s.contactEmail || '') + '"></label></div>' +
      '<label class="field"><span>Notes</span><textarea id="sup-notes" style="min-height:70px">' + esc(s.notes || '') + '</textarea></label>',
      '<button type="button" class="btn" data-act="close-modal">Cancel</button><button type="button" class="btn btn-primary" data-act="save-supplier">' + (supplier ? 'Save supplier' : 'Add supplier') + '</button>');
  }

  function saveSupplier() {
    var id = $('#sup-id').value;
    var name = $('#sup-name').value.trim();
    if (!name) { toast('A supplier needs a name.', true); return; }
    if (!id && !L.canAdd(state.suppliers.length, planLimits().suppliers).allowed) { upgradeModal('supplier'); return; }
    var obj = {
      id: id || S.newId('sup'), name: name,
      category: $('#sup-category').value, country: $('#sup-country').value.trim(),
      contactName: $('#sup-contact-name').value.trim(), contactEmail: $('#sup-contact-email').value.trim(),
      notes: $('#sup-notes').value.trim()
    };
    save('suppliers', obj).then(function () {
      return log(id ? 'supplier.updated' : 'supplier.added', 'supplier', obj.name, [obj.category, obj.country].filter(Boolean).join(', ') + '.');
    }).then(function () {
      closeModal(); toast('Supplier saved'); render();
    });
  }

  function openDocumentModal(supplierId, typeId, doc) {
    var d = doc || {};
    var supId = doc ? doc.supplierId : supplierId;
    var tpId = doc ? doc.typeId : typeId;
    var tpDef = doc ? 0 : ownDefaultMonths(tpId); /* 0039: an own type's default validity, filled in for a new document only */
    openModal(doc ? 'Edit document' : 'Add document',
      '<input type="hidden" id="doc-id" value="' + esc(doc ? doc.id : '') + '">' +
      '<input type="hidden" id="doc-supplier" value="' + esc(supId || '') + '">' +
      '<div class="field-row">' +
      '<label class="field"><span>Supplier *</span><select id="doc-supplier-select">' +
      state.suppliers.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === supId ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Document type *</span><select id="doc-type"' + (doc ? '' : ' data-change="doc-type"') + '>' +
      '<option value="">Choose…</option>' +
      state.docTypes.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === tpId ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="field"><span>Title (optional)</span><input type="text" id="doc-title" value="' + esc(d.title || '') + '" placeholder="e.g. BRCGS Food Safety Issue 9 certificate"></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>Reference / certificate number</span><input type="text" id="doc-reference" value="' + esc(d.reference || '') + '"></label>' +
      '<label class="field"><span>Issuer</span><input type="text" id="doc-issuer" value="' + esc(d.issuer || '') + '"></label></div>' +
      '<div class="field-row three">' +
      '<label class="field"><span>Issue date (YYYY-MM-DD)</span><input type="text" id="doc-issued" value="' + esc(d.issuedOn || '') + '" placeholder="2026-11-30"></label>' +
      '<label class="field"><span>Expiry date (YYYY-MM-DD)</span><input type="text" id="doc-expires" value="' + esc(d.expiresOn || '') + '" placeholder="2027-11-30"></label>' +
      '<label class="field"><span>Validity (months)</span><input type="number" id="doc-validity" min="1" max="120" value="' + esc(d.validityMonths == null ? (tpDef || '') : d.validityMonths) + '"' + (tpDef ? ' data-from-type="1"' : '') + ' placeholder="12"></label></div>' +
      '<p class="field-hint" style="margin:-4px 0 10px">If the document has no expiry date, enter the issue date and a validity period in months: the expiry is calculated from them (R5). Leave both blank only if the sheet carries no date at all.' + (DT ? ' Your own document types can fill the validity in (Settings → Document types).' : '') + '</p>' +
      '<label class="field"><span>Scope / sites covered</span><input type="text" id="doc-scope" value="' + esc(d.scope || '') + '"></label>' +
      '<div class="field-row">' +
      '<label class="field"><span>File name</span><input type="text" id="doc-filename" value="' + esc(d.fileName || '') + '"></label>' +
      '<label class="field"><span>File link (optional)</span><input type="text" id="doc-filelink" value="' + esc(d.fileLink || '') + '" placeholder="https://…"></label></div>' +
      '<label class="field"><span>Notes</span><textarea id="doc-notes" style="min-height:60px">' + esc(d.notes || '') + '</textarea></label>' +
      '<label class="check"><input type="checkbox" id="doc-superseded"' + (d.status === 'superseded' ? ' checked' : '') + '><span>Mark as superseded (ignored for current status, kept as history)</span></label>',
      '<button type="button" class="btn" data-act="close-modal">Cancel</button><button type="button" class="btn btn-primary" data-act="save-doc">Save document</button>', true);
  }

  function saveDocument() {
    var id = $('#doc-id').value;
    var supplierId = $('#doc-supplier-select').value;
    var typeId = $('#doc-type').value;
    if (!typeId) { toast('Choose a document type.', true); return; }
    if (!id && !L.canAdd(state.documents.length, planLimits().documents).allowed) { upgradeModal('document'); return; }
    var issued = $('#doc-issued').value.trim();
    var expires = $('#doc-expires').value.trim();
    var validity = $('#doc-validity').value.trim();
    if (issued && !E.parseISO(issued)) { toast('Issue date must be a real date as YYYY-MM-DD.', true); return; }
    if (expires && !E.parseISO(expires)) { toast('Expiry date must be a real date as YYYY-MM-DD.', true); return; }
    if (validity && !(Number(validity) >= 1 && Number(validity) <= 120 && Math.floor(Number(validity)) === Number(validity))) {
      toast('Validity must be a whole number of months (1–120).', true); return;
    }
    if (!issued && !expires) { toast('Enter an expiry date, or an issue date with a validity period.', true); return; }

    var old = id ? docById(id) : null;
    var obj = {
      id: id || S.newId('doc'), supplierId: supplierId, typeId: typeId,
      title: $('#doc-title').value.trim(), reference: $('#doc-reference').value.trim(), issuer: $('#doc-issuer').value.trim(),
      issuedOn: issued ? E.parseISO(issued) : '', expiresOn: expires ? E.parseISO(expires) : '',
      validityMonths: validity ? Number(validity) : '',
      scope: $('#doc-scope').value.trim(), fileName: $('#doc-filename').value.trim(), fileLink: $('#doc-filelink').value.trim(),
      notes: $('#doc-notes').value.trim(), status: $('#doc-superseded').checked ? 'superseded' : 'active'
    };
    save('documents', obj).then(function () {
      var sup = supplierById(supplierId) || {};
      var tp = typeById(typeId) || {};
      var label = obj.title || tp.name || 'Document';
      var ev = E.evaluateDocument(obj, today());
      return log(old ? 'document.updated' : 'document.added', 'document', label,
        sup.name + ' · ' + (ev.expiryDate ? 'expires ' + ev.expiryDate : 'no expiry date') + (ev.status === 'DATE_ERROR' ? ' · date error' : '') + (obj.status === 'superseded' ? ' · superseded' : ''));
    }).then(function () {
      closeModal(); toast('Document saved'); render();
    });
  }

  function openDraftModal(supplierId, typeId) {
    var sup = supplierById(supplierId);
    var tp = typeById(typeId);
    if (!sup || !tp) return;
    var ev = E.evaluateRequirement(supplierId, typeId, state.documents, today());
    if (ev.status === 'CURRENT') { toast('This item is current — no renewal draft needed.'); return; }
    var draft = E.renewalDraft({
      supplierName: sup.name, contactName: sup.contactName, docTypeName: tp.name,
      reference: ev.doc ? ev.doc.reference : '', status: ev.status,
      daysLeft: ev.daysLeft == null ? null : ev.daysLeft, expiryDate: ev.expiryDate || null
    }, state.settings);
    openModal('Renewal request draft — ' + tp.name,
      '<p class="small muted">Ready to copy into your own mail. CertLedger does not send anything. Status: ' + esc(E.statusText(ev.status, ev.daysLeft)) + '</p>' +
      '<div class="field-row"><label class="field"><span>To</span><input type="text" readonly value="' + esc(sup.contactEmail || '(no email recorded)') + '"></label>' +
      '<label class="field"><span>Contact</span><input type="text" readonly value="' + esc(sup.contactName || '(no contact recorded)') + '"></label></div>' +
      '<pre class="draft-box" id="draft-text">' + esc(draft.text) + '</pre>',
      '<button type="button" class="btn btn-primary" data-act="copy-draft">Copy draft</button><button type="button" class="btn" data-act="close-modal">Close</button>', true);
  }

  function openCellModal(supplierId, typeId) {
    var sup = supplierById(supplierId), tp = typeById(typeId);
    if (!sup || !tp) return;
    var required = hasRequirement(supplierId, typeId);
    var ev = E.evaluateRequirement(supplierId, typeId, state.documents, today());
    var cell = E.buildMatrix(state, today()).cellByKey[supplierId + '|' + typeId];
    var doc = cell ? cell.doc : ev.doc;
    var body = '<p><b>' + esc(sup.name) + '</b> — ' + esc(tp.name) + '</p>' +
      '<p>' + (required ? '<span class="chip v-required">Required</span>' : '<span class="chip v-nr">Optional</span>') + ' ' +
      (ev.status === 'MISSING' && !required ? '' : chip(required ? ev.status : (cell ? cell.status : ev.status), ev.daysLeft)) + '</p>';
    if (doc) {
      body += '<dl class="kv"><dt>Title</dt><dd>' + esc(doc.title || '—') + '</dd><dt>Reference</dt><dd>' + esc(doc.reference || '—') + '</dd>' +
        '<dt>Issuer</dt><dd>' + esc(doc.issuer || '—') + '</dd><dt>Issue date</dt><dd>' + esc(doc.issuedOn || '—') + '</dd>' +
        '<dt>Expiry</dt><dd>' + esc(ev.expiryDate || '—') + (ev.expirySource === 'calculated' ? ' (calculated from issue date + ' + esc(doc.validityMonths) + ' months)' : '') + '</dd>' +
        '<dt>File</dt><dd>' + esc(doc.fileName || '—') + '</dd></dl>';
    } else if (required) {
      body += '<p class="small muted">No document on file for this required type. That is why the cell reads Missing (R1).</p>';
    } else {
      body += '<p class="small muted">Not required from this supplier and no document recorded.</p>';
    }
    if (ev.notes && ev.notes.length) body += '<ul class="notes">' + ev.notes.map(function (n) { return '<li><span class="rule">' + esc(n.rule) + '</span><span>' + esc(n.text) + '</span></li>'; }).join('') + '</ul>';

    var foot = '<button type="button" class="btn" data-act="close-modal">Close</button>';
    if (!required) foot += '<button type="button" class="btn" data-act="toggle-req" data-supplier="' + esc(supplierId) + '" data-type="' + esc(typeId) + '" data-required="0">Make required</button>';
    if (ev.status !== 'CURRENT') foot += '<button type="button" class="btn" data-act="draft" data-supplier="' + esc(supplierId) + '" data-type="' + esc(typeId) + '">Draft renewal</button>';
    if (doc) foot += '<button type="button" class="btn btn-primary" data-act="edit-doc" data-id="' + esc(doc.id) + '">Edit document</button>';
    else foot += '<button type="button" class="btn btn-primary" data-act="add-doc" data-supplier="' + esc(supplierId) + '" data-type="' + esc(typeId) + '">Add document</button>';
    openModal(tp.name + ' — ' + sup.name, body, foot);
  }

  function openAuditModal() {
    var allChecked = true;
    openModal('New audit pack',
      '<label class="field"><span>Audit name *</span><input type="text" id="aud-name" placeholder="e.g. Nordfood AB supplier audit — Q1 2027"></label>' +
      '<div class="field-row"><label class="field"><span>Audit type</span><select id="aud-kind">' +
      ['Customer audit', 'Certification audit', 'Internal check', 'Other'].map(function (k) { return '<option>' + k + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>Audit date</span><input type="text" id="aud-date" placeholder="2027-01-14" value="' + today() + '"></label></div>' +
      '<div class="field-row"><label class="field"><span>Customer / certification body</span><input type="text" id="aud-body" placeholder="e.g. Nordfood AB"></label>' +
      '<label class="field"><span>Notes</span><input type="text" id="aud-notes" placeholder="Optional"></label></div>' +
      '<div class="eyebrow" style="margin:8px 0 6px">Suppliers in scope</div>' +
      '<div class="field-row" style="grid-template-columns:1fr 1fr;gap:4px 14px">' +
      state.suppliers.map(function (s) {
        return '<label class="check"><input type="checkbox" class="aud-supplier" value="' + esc(s.id) + '"' + (allChecked ? ' checked' : '') + '><span>' + esc(s.name) + '</span></label>';
      }).join('') + '</div>',
      '<button type="button" class="btn" data-act="close-modal">Cancel</button><button type="button" class="btn btn-primary" data-act="save-audit">Create audit pack</button>', true);
  }

  function saveAudit() {
    var name = $('#aud-name').value.trim();
    if (!name) { toast('An audit needs a name.', true); return; }
    var date = $('#aud-date').value.trim();
    if (date && !E.parseISO(date)) { toast('Audit date must be YYYY-MM-DD.', true); return; }
    var ids = $$('.aud-supplier:checked').map(function (el) { return el.value; });
    if (!ids.length) { toast('Choose at least one supplier.', true); return; }
    var all = ids.length === state.suppliers.length;
    var obj = {
      id: S.newId('aud'), name: name, kind: $('#aud-kind').value, body: $('#aud-body').value.trim(),
      date: date ? E.parseISO(date) : '', supplierIds: all ? [] : ids, typeIds: [], notes: $('#aud-notes').value.trim()
    };
    save('audits', obj).then(function () {
      state.audits.sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); });
      return log('audit.created', 'audit', obj.name, obj.kind + (obj.date ? ' · ' + obj.date : '') + ' · ' + ids.length + ' suppliers in scope.');
    }).then(function () {
      closeModal(); toast('Audit pack created');
      location.hash = '#/audit/' + obj.id;
    });
  }

  /* ---------------------------------------------------------- csv / backup */

  function exportMatrixCSV() {
    var csv = E.buildMatrixCSV(state, today());
    S.download('certledger-matrix-' + today() + '.csv', csv, 'text/csv');
    log('matrix.csv_exported', 'export', 'Matrix CSV', 'Expiry matrix exported as CSV.').then(function () { toast('Matrix CSV downloaded'); render(); samplePrintNote('export'); });
  }

  function exportAuditCSV(id) {
    var audit = auditById(id);
    if (!audit) return;
    var pack = E.auditPack(audit, state, today());
    var csv = E.buildAuditCSV(pack);
    S.download('certledger-audit-' + (audit.date || today()).replace(/-/g, '') + '-' + id + '.csv', csv, 'text/csv');
    log('audit.csv_exported', 'audit', audit.name, 'Audit pack exported as CSV.').then(function () { toast('Audit CSV downloaded'); samplePrintNote('export'); });
  }

  function exportLogCSV() {
    var csv = E.buildLogCSV(state.log);
    S.download('certledger-log-' + today() + '.csv', csv, 'text/csv');
    toast('Log CSV downloaded');
    samplePrintNote('export');
  }

  function exportJSON() {
    S.exportAll().then(function (backup) {
      S.download('certledger-backup-' + today() + '.json', JSON.stringify(backup, null, 2), 'application/json');
      log('backup.exported', 'export', 'JSON backup', 'Workspace exported as JSON.').then(function () { toast('Backup downloaded'); samplePrintNote('export'); });
    });
  }

  function importFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var backup;
      try { backup = JSON.parse(String(reader.result)); }
      catch (e) { toast('That file is not valid JSON.', true); return; }
      var check = E.validateBackup(backup);
      if (!check.ok) { toast('Not a CertLedger backup: ' + check.problems[0], true); return; }
      if (state.suppliers.length && !window.confirm('Replace the current workspace with this backup?')) return;
      var importKey = keptLicenceKey();
      S.importAll(backup, 'replace').then(function () { return restoreLicenceKey(importKey); }).then(function () { return boot(); }).then(function () { toast('Backup restored'); });
    };
    reader.readAsText(file);
  }

  /* The licence belongs to this device, not to the data: loading a sample, clearing the workspace or restoring a
     backup used to wipe the settings record and drop a bought licence back to Free. The key is read before and
     written back after (license.js keepLicence). */
  function keptLicenceKey() {
    var k = state.settings && state.settings.licenseKey;
    return (L && L.isValid(k)) ? L.normalize(k) : '';
  }
  function restoreLicenceKey(key) {
    if (!key || !L) return Promise.resolve();
    return S.getSettings().then(function (s) {
      if (L.isValid(s.licenseKey)) return null;
      return S.saveSettings(L.keepLicence(s, key));
    });
  }

  /* ---------------------------------------------------------------- events */

  /* Enter in the licence key field activates it, same as the button (final pre-launch pass). */
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'licence-key') { if (ev.preventDefault) ev.preventDefault(); activateLicence(); }
  });
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (act === 'close-modal-bg') { if (ev.target === el) closeModal(); return; }

    switch (act) {
      case 'close-modal': closeModal(); break;
      case 'load-sample': {
        if (state.suppliers.length && !window.confirm('Replace the current workspace with the sample workspace?')) return;
        var sampleKey = keptLicenceKey();
        S.loadSample(Sample.build()).then(function () { return restoreLicenceKey(sampleKey); }).then(function () { return boot(); }).then(function () { toast('Sample workspace loaded'); });
        break;
      }
      case 'load-pack': {
        var pid = el.getAttribute('data-id');
        if (state.suppliers.length && !window.confirm('Replace the current workspace with this sample pack?')) return;
        var packKey = keptLicenceKey();
        S.loadSample(sampleDataset(pid)).then(function () { return restoreLicenceKey(packKey); }).then(function () { return boot(); }).then(function () { toast('Sample pack loaded — fictional data'); });
        break;
      }
      case 'new-supplier': openSupplierModal(null); break;
      case 'edit-supplier': openSupplierModal(supplierById(el.getAttribute('data-id'))); break;
      case 'save-supplier': saveSupplier(); break;
      case 'activate-licence': activateLicence(); break;
      case 'licence-paste': /* 0017: read the key from the clipboard and activate; no clipboard access = say how to paste */
        (function () {
          var nav = typeof navigator !== 'undefined' ? navigator : null;
          var noRead = function () { var f = $('#licence-key'); if (f && f.focus) f.focus(); toast(pt('paid.tr.pasteFail', 'This browser did not let the page read the clipboard. Click the key box, press Ctrl+V (Cmd+V on a Mac), then Activate.'), true); };
          if (!nav || !nav.clipboard || !nav.clipboard.readText) { noRead(); return; }
          nav.clipboard.readText().then(function (t) { var f = $('#licence-key'); if (f) f.value = String(t || '').trim(); activateLicence(t); }, noRead);
        })();
        break;
      case 'licence-copy-link': copyLicenceText(appLink(), pt('paid.tr.linkCopied', 'App link copied. Paste it into a normal (not private) window.')); break;
      case 'licence-support-note': copyLicenceText(supportNote(), pt('paid.tr.noteCopied', 'Support note copied. Paste it into your email.')); break;
      case 'remove-licence': {
        if (!window.confirm(pt('paid.removeConfirm', 'Remove the licence from this device and go back to the Free limits?'))) break;
        var rs = state.settings || {};
        delete rs.licenseKey; rs.plan = L.CONFIG.FREE_PLAN;
        S.saveSettings(rs).then(function () { state.settings = rs; toast(pt('paid.removed', 'Licence removed — back on Free')); render(); });
        break;
      }
      case 'go-settings-licence': closeModal(); location.hash = '#/settings'; render(); break;
      case 'delete-supplier': {
        var sid = el.getAttribute('data-id');
        var sup = supplierById(sid);
        if (!sup) break;
        if (!window.confirm('Delete ' + sup.name + ' and its documents, requirements and audit scopes?')) break;
        Promise.resolve()
          .then(function () { return Promise.all(state.documents.filter(function (d) { return d.supplierId === sid; }).map(function (d) { return remove('documents', d.id); })); })
          .then(function () { return Promise.all(state.requirements.filter(function (r) { return r.supplierId === sid; }).map(function (r) { return remove('requirements', r.id); })); })
          .then(function () { return remove('suppliers', sid); })
          .then(function () { return log('supplier.deleted', 'supplier', sup.name, 'Supplier and linked records removed.'); })
          .then(function () { toast('Supplier deleted'); location.hash = '#/suppliers'; render(); });
        break;
      }
      case 'add-req': {
        var sId = el.getAttribute('data-supplier');
        var sel = $('#add-req-select');
        var tId = sel ? sel.value : '';
        if (!tId) { toast('Choose a document type first.'); break; }
        if (hasRequirement(sId, tId)) break;
        var req = { id: S.newId('req'), supplierId: sId, typeId: tId };
        save('requirements', req).then(function () {
          return log('requirement.added', 'requirement', (typeById(tId) || {}).name || tId, 'Required from ' + ((supplierById(sId) || {}).name || ''));
        }).then(function () { toast('Requirement added'); render(); });
        break;
      }
      case 'toggle-req': {
        var sid2 = el.getAttribute('data-supplier'), tid2 = el.getAttribute('data-type');
        var wasRequired = el.getAttribute('data-required') === '1';
        var existing = state.requirements.filter(function (r) { return r.supplierId === sid2 && r.typeId === tid2; })[0];
        if (wasRequired) {
          if (!existing) break;
          remove('requirements', existing.id).then(function () {
            return log('requirement.removed', 'requirement', (typeById(tid2) || {}).name || tid2, 'No longer required from ' + ((supplierById(sid2) || {}).name || '') + '. Documents kept.');
          }).then(function () { closeModal(); toast('Requirement removed'); render(); });
        } else {
          if (existing) break;
          save('requirements', { id: S.newId('req'), supplierId: sid2, typeId: tid2 }).then(function () {
            return log('requirement.added', 'requirement', (typeById(tid2) || {}).name || tid2, 'Required from ' + ((supplierById(sid2) || {}).name || ''));
          }).then(function () { closeModal(); toast('Requirement added'); render(); });
        }
        break;
      }
      case 'import-docs': importDocuments(); break;
      case 'new-doctype': if (!canAddOwnType()) { upgradeModal('doctype'); break; } openDocTypeModal(null); break;
      case 'edit-doctype': { var edt = typeById(el.getAttribute('data-id')); if (edt && DT && DT.isOwn(edt)) openDocTypeModal(edt); break; }
      case 'save-doctype': saveDocType(); break;
      case 'doctype-suggest': {
        var sg = DT && DT.suggestion(el.getAttribute('data-key'));
        if (!sg) break;
        if ($('#dt-name')) $('#dt-name').value = sg.name;
        if ($('#dt-category')) $('#dt-category').value = sg.category;
        if ($('#dt-validity')) $('#dt-validity').value = sg.defaultValidityMonths ? String(sg.defaultValidityMonths) : '';
        if ($('#dt-note')) $('#dt-note').value = sg.note;
        break;
      }
      case 'delete-doctype': {
        var dtid = el.getAttribute('data-id');
        var dtt = typeById(dtid);
        if (!DT || !dtt) break;
        var can = DT.canDelete(dtt, typeData());
        if (!can.ok) { toast(can.message, true); break; }
        if (!window.confirm('Delete the document type ' + dtt.name + '? Nothing uses it.')) break;
        remove('docTypes', dtid).then(function () { return log('doctype.deleted', 'docType', dtt.name, 'Own document type deleted; no document, requirement or audit used it.'); })
          .then(function () { toast('Document type deleted'); render(); });
        break;
      }
      case 'restore-doctypes': {
        if (!DT) break;
        var miss = DT.missingStandard(state.docTypes, standardTypeRecords());
        if (!miss.length) break;
        miss.reduce(function (p, t) { return p.then(function () { return save('docTypes', t); }); }, Promise.resolve())
          .then(function () { return log('doctype.added', 'docType', miss.length === 1 ? miss[0].name : miss.length + ' standard document types', miss.map(function (t) { return t.name; }).join(', ') + '.'); })
          .then(function () { toast(miss.length === 1 ? 'Standard document type added' : miss.length + ' standard document types added'); render(); });
        break;
      }
      case 'add-doc': closeModal(); openDocumentModal(el.getAttribute('data-supplier'), el.getAttribute('data-type') || '', null); break;
      case 'edit-doc': closeModal(); openDocumentModal(null, null, docById(el.getAttribute('data-id'))); break;
      case 'save-doc': saveDocument(); break;
      case 'delete-doc': {
        var did = el.getAttribute('data-id');
        var dd = docById(did);
        if (!dd) break;
        if (!window.confirm('Delete this document record?')) break;
        remove('documents', did).then(function () {
          return log('document.deleted', 'document', dd.title || (typeById(dd.typeId) || {}).name || 'Document', 'Record deleted.');
        }).then(function () { toast('Document deleted'); render(); });
        break;
      }
      case 'draft': closeModal(); openDraftModal(el.getAttribute('data-supplier'), el.getAttribute('data-type')); break;
      case 'copy-draft': {
        var pre = $('#draft-text');
        if (pre) copyText(pre.textContent);
        break;
      }
      case 'open-cell': openCellModal(el.getAttribute('data-supplier'), el.getAttribute('data-type')); break;
      case 'new-audit': openAuditModal(); break;
      case 'save-audit': saveAudit(); break;
      case 'delete-audit': {
        var aid = el.getAttribute('data-id');
        var au = auditById(aid);
        if (!au) break;
        if (!window.confirm('Delete this audit pack? The supplier documents stay.')) break;
        remove('audits', aid).then(function () { return log('audit.deleted', 'audit', au.name, 'Audit pack deleted.'); })
          .then(function () { toast('Audit deleted'); location.hash = '#/audits'; render(); });
        break;
      }
      case 'export-matrix-csv': exportMatrixCSV(); break;
      case 'audit-csv': exportAuditCSV(el.getAttribute('data-audit')); break;
      case 'export-log-csv': exportLogCSV(); break;
      case 'export-json': exportJSON(); break;
      case 'hide-first-run': {
        var hs = state.settings || {};
        hs.firstRunHidden = true;
        S.saveSettings(hs).then(function () { state.settings = hs; render(); });
        break;
      }
      case 'start-own': {
        /* Sample guide and empty workspace: clear suppliers and documents, keep the ten standard document types (there is
           no other way to create them, and an empty workspace without them can only show the sample offer), keep the licence. */
        closeModal();
        if (state.suppliers.length && !window.confirm(pt('paid.startOwnConfirm', 'Clear the sample and start your own workspace? Suppliers, documents and audits are removed; the ten standard document types stay.'))) break;
        var ownKey = keptLicenceKey();
        var ownTypes = JSON.parse(JSON.stringify(Sample.build().docTypes || []));
        S.clearAll().then(function () { return ownTypes.length ? S.putMany('docTypes', ownTypes) : null; })
          .then(function () { return restoreLicenceKey(ownKey); })
          .then(function () {
            if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#/suppliers'); else location.hash = '#/suppliers';
            return boot();
          }).then(function () { toast(paidLaunch() && currentPlan() === 'Free' ? pt('paid.ownFree', 'Your own workspace is on Free: {limits}. Add your first supplier.', { limits: limitsText(PLAN_LIMITS.Free) }) : pt('paid.ownStart', 'Your own workspace: add your first supplier')); });
        break;
      }
      case 'clear-workspace': {
        if (!window.confirm(pt('paid.clearConfirm', 'Clear all CertLedger data in this browser?'))) break;
        var clearKey = keptLicenceKey();
        S.clearAll().then(function () { return restoreLicenceKey(clearKey); }).then(function () { return boot(); }).then(function () { toast(pt('paid.cleared', 'Workspace cleared')); });
        break;
      }
      case 'save-settings': {
        var settings = state.settings || {};
        if ($('#set-company')) settings.company = $('#set-company').value.trim();
        if ($('#set-prepared')) settings.preparedBy = $('#set-prepared').value.trim();
        if ($('#set-plan')) settings.plan = $('#set-plan').value;
        S.saveSettings(settings).then(function () { state.settings = settings; toast('Settings saved'); render(); });
        break;
      }
      case 'print-doc': window.print(); samplePrintNote(); break;
      case 'apply-docs-filter': {
        state.ui.docs = {
          q: ($('#docs-q') || {}).value || '', supplier: ($('#docs-supplier') || {}).value || '',
          type: ($('#docs-type') || {}).value || '', status: ($('#docs-status') || {}).value || ''
        };
        render();
        break;
      }
      case 'clear-docs-filter':
        state.ui.docs = { q: '', supplier: '', type: '', status: '' };
        if (String(location.hash).indexOf('?') >= 0) location.hash = '#/documents'; else render();
        break;
      default: break;
    }
  });

  document.addEventListener('change', function (ev) {
    var el = ev.target.closest ? ev.target.closest('[data-change]') : null;
    if (!el) return;
    var what = el.getAttribute('data-change');
    if (what === 'matrix-filter') { state.ui.matrixStatus = el.value; render(); }
    else if (what === 'import-file') { importFile(el.files && el.files[0]); }
    else if (what === 'doc-type') {
      /* 0039: a new document follows its type's default validity until the reader types a value of their own */
      var vf = $('#doc-validity');
      if (vf && (vf.value === '' || vf.getAttribute('data-from-type') === '1')) {
        var dm = ownDefaultMonths(el.value);
        vf.value = dm ? String(dm) : '';
        vf.setAttribute('data-from-type', dm ? '1' : '');
      }
    }
  });

  window.addEventListener('hashchange', function () {
    if (state.ready) render();
    window.scrollTo(0, 0);
  });

  document.addEventListener('DOMContentLoaded', boot);
})();

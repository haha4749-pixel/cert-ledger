/*
 * CertLedger — first-run guide for the sample workspace.
 * Pure functions (no DOM, no storage): the app hands in the follow-ups the
 * engine has already computed and gets back what to point the visitor at, so
 * the guide can only name a document the rules really flagged and plan
 * numbers that match the real limits. Tested in tests/first-run.test.js.
 *
 * 7th pass: finding(), steps() and planLines() take an optional translator
 * tx(key, vars) (the app passes CL.I18n.t). Without it, or when tx has no entry
 * for a key, the English template written here is used, so the English text is
 * exactly what it was before; i18n-firstrun.js carries the same English strings
 * plus Spanish and French.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CL = root.CL || {};
  root.CL.FirstRun = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ORDER = ['EXPIRED', 'MISSING', 'DUE_30'];

  /*
   * followUps: engine dashboard follow-ups
   *   [{ supplierId, supplierName, typeId, docTypeName, status, daysLeft, expiryDate }]
   * Returns the item to show first (expired, then missing, then due within 30 days) or null.
   */
  function headline(followUps) {
    var list = followUps || [];
    for (var i = 0; i < ORDER.length; i++) {
      var hit = list.filter(function (f) { return f.status === ORDER[i]; })[0];
      if (hit) {
        return {
          supplierId: hit.supplierId,
          supplierName: hit.supplierName,
          typeId: hit.typeId,
          docTypeName: hit.docTypeName,
          status: hit.status,
          daysLeft: typeof hit.daysLeft === 'number' ? hit.daysLeft : null,
          expiryDate: hit.expiryDate || '',
          openCount: list.length
        };
      }
    }
    return null;
  }

  function fill(str, vars) {
    if (!vars) return str;
    return String(str).replace(/\{(\w+)\}/g, function (m, name) {
      return Object.prototype.hasOwnProperty.call(vars, name) && vars[name] != null ? String(vars[name]) : m;
    });
  }

  /* translated text when tx knows the key, otherwise the English template */
  function say(tx, key, en, vars) {
    var s = typeof tx === 'function' ? tx(key, vars) : undefined;
    if (typeof s !== 'string' || s === key) s = fill(en, vars);
    return s;
  }

  /* "1 day" / "3 days"; word is 'day', 'supplier' or 'document' */
  function plural(n, word, tx) {
    var one = n === 1;
    return say(tx, 'fr.' + word + (one ? '.one' : '.other'), '{n} ' + word + (one ? '' : 's'), { n: n });
  }

  /* '$29/month or $199/year' in the chosen language; any other wording is left as written */
  function priceText(price, tx) {
    var m = /^\$(\d+(?:\.\d+)?)\/month or \$(\d+(?:\.\d+)?)\/year$/.exec(String(price || ''));
    return m ? say(tx, 'fr.price', '${monthly}/month or ${annual}/year', { monthly: m[1], annual: m[2] }) : String(price || '');
  }

  /* One plain sentence about the flagged document. tx: optional translator (7th pass). */
  function finding(h, tx) {
    if (!h) return '';
    var date = h.expiryDate ? ' (' + h.expiryDate + ')' : '';
    var v = { supplier: h.supplierName, doc: h.docTypeName, date: date };
    if (h.status === 'EXPIRED') {
      var ago = h.daysLeft != null ? -h.daysLeft : null;
      v.ago = ago === 0 ? say(tx, 'fr.ago.today', 'today')
        : ago != null ? say(tx, 'fr.ago.days', '{days} ago', { days: plural(ago, 'day', tx) }) : '';
      return say(tx, 'fr.finding.expired', '{supplier}: the {doc} expired {ago}{date}.', v);
    }
    if (h.status === 'MISSING') return say(tx, 'fr.finding.missing', '{supplier}: the {doc} is required and there is no document on record.', v);
    v.days = plural(h.daysLeft || 0, 'day', tx);
    return say(tx, 'fr.finding.due', '{supplier}: the {doc} expires in {days}{date}.', v);
  }

  /* Three places to look, in the order an auditor would. auditId: first audit in the workspace, if any. */
  function steps(h, auditId, tx) {
    var out = [];
    if (h) {
      out.push({
        key: 'supplier',
        title: say(tx, 'fr.step.supplier.title', 'Open {supplier}', { supplier: h.supplierName }),
        text: say(tx, 'fr.step.supplier.text', 'Press Draft next to the {doc} for a renewal request you can copy into your own email.', { doc: h.docTypeName }),
        href: '#/supplier/' + h.supplierId
      });
    }
    out.push({
      key: 'matrix',
      title: say(tx, 'fr.step.matrix.title', 'Open the matrix'),
      text: say(tx, 'fr.step.matrix.text', 'Every supplier against every required document, coloured by the 30, 60 and 90-day windows.'),
      href: '#/matrix'
    });
    out.push({
      key: 'audit',
      title: say(tx, 'fr.step.audit.title', 'Open the audit pack'),
      text: say(tx, 'fr.step.audit.text', 'The documents an auditor will ask for, as an A4 print or CSV.'),
      href: auditId ? '#/audit/' + auditId : '#/audits'
    });
    return out;
  }

  /*
   * How the workspace on screen compares with the Free limits (Pro is unlimited).
   * counts: { suppliers, documents }; free: { suppliers, documents }
   */
  function planFit(counts, free) {
    var s = (counts && counts.suppliers) || 0;
    var d = (counts && counts.documents) || 0;
    return {
      suppliers: s,
      documents: d,
      free: { suppliers: free.suppliers, documents: free.documents },
      fitsFree: s <= free.suppliers && d <= free.documents,
      overFree: { suppliers: Math.max(0, s - free.suppliers), documents: Math.max(0, d - free.documents) }
    };
  }

  /* What Free includes, as listed on the Free card of index.html (kept in sync by tests). */
  var FREE_FEATURES = ['Expiry dashboard and matrix', 'Audit packs — A4 print and CSV', 'Renewal request drafts', 'Change log, matrix CSV, JSON backup and restore'];

  /* 'Audit packs — …' -> 'audit packs — …', 'JSON …' stays; items joined with semicolons. */
  function joinList(items) {
    return (items || []).map(function (s) { return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }).join('; ');
  }

  /*
   * Plain lines for the plan column. label: 'Pro', price: '$29/month or $199/year', proFeatures: license.js PRO_FEATURES
   * (the Pro card on index.html). onSale: false while PAID_LAUNCH_ENABLED is false — the lines then say the paid plan
   * is planned, not on sale.
   */
  function planLines(fit, label, price, onSale, proFeatures, tx) {
    var lines = [];
    var and = ' ' + say(tx, 'fr.and', 'and') + ' ';
    lines.push(say(tx, 'fr.plan.sample', 'This sample: {suppliers}, {documents}.',
      { suppliers: plural(fit.suppliers, 'supplier', tx), documents: plural(fit.documents, 'document', tx) }));
    lines.push(say(tx, 'fr.plan.free', 'Free keeps {suppliers} and {documents}: {features}.',
      { suppliers: plural(fit.free.suppliers, 'supplier', tx), documents: plural(fit.free.documents, 'document', tx),
        features: say(tx, 'fr.features.free', joinList(FREE_FEATURES)) }));
    var hasList = !!(proFeatures && proFeatures.length);
    var feat = joinList(hasList ? proFeatures : ['Unlimited suppliers and documents']);
    lines.push(say(tx, onSale ? 'fr.plan.pro' : 'fr.plan.proSoon', onSale ? '{label} ({price}): {features}.' : '{label} ({price} once checkout opens): {features}.',
      { label: label, price: priceText(price, tx), features: say(tx, hasList ? 'fr.features.pro' : 'fr.features.unlimited', feat) }));
    if (fit.fitsFree) {
      lines.push(say(tx, 'fr.plan.fits', 'A workspace this size fits on Free.'));
    } else {
      var over = [];
      if (fit.overFree.suppliers) over.push(plural(fit.overFree.suppliers, 'supplier', tx));
      if (fit.overFree.documents) over.push(plural(fit.overFree.documents, 'document', tx));
      lines.push(say(tx, 'fr.plan.over', 'A workspace like this one is {over} over the Free limit, so it would need {label}.',
        { over: over.join(and), label: label }));
    }
    return lines;
  }

  /* Shown on the dashboard of a loaded sample workspace until the visitor hides it. */
  function shouldShow(settings) {
    return !!(settings && settings.demoLoaded === true && !settings.firstRunHidden);
  }

  return { FREE_FEATURES: FREE_FEATURES, headline: headline, finding: finding, steps: steps, planFit: planFit, planLines: planLines, shouldShow: shouldShow,
    say: say, priceText: priceText, joinList: joinList };
}));

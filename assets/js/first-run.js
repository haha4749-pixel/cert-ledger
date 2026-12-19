/*
 * CertLedger — first-run guide for the sample workspace.
 * Pure functions (no DOM, no storage): the app hands in the follow-ups the
 * engine has already computed and gets back what to point the visitor at, so
 * the guide can only name a document the rules really flagged and plan
 * numbers that match the real limits. Tested in tests/first-run.test.js.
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

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* One plain sentence about the flagged document. */
  function finding(h) {
    if (!h) return '';
    if (h.status === 'EXPIRED') {
      var ago = h.daysLeft != null ? -h.daysLeft : null;
      return h.supplierName + ': the ' + h.docTypeName + ' expired ' + (ago === 0 ? 'today' : ago != null ? plural(ago, 'day') + ' ago' : '') +
        (h.expiryDate ? ' (' + h.expiryDate + ')' : '') + '.';
    }
    if (h.status === 'MISSING') return h.supplierName + ': the ' + h.docTypeName + ' is required and there is no document on record.';
    return h.supplierName + ': the ' + h.docTypeName + ' expires in ' + plural(h.daysLeft || 0, 'day') + (h.expiryDate ? ' (' + h.expiryDate + ')' : '') + '.';
  }

  /* Three places to look, in the order an auditor would. auditId: first audit in the workspace, if any. */
  function steps(h, auditId) {
    var out = [];
    if (h) {
      out.push({
        key: 'supplier',
        title: 'Open ' + h.supplierName,
        text: 'Press Draft next to the ' + h.docTypeName + ' for a renewal request you can copy into your own email.',
        href: '#/supplier/' + h.supplierId
      });
    }
    out.push({
      key: 'matrix',
      title: 'Open the matrix',
      text: 'Every supplier against every required document, coloured by the 30, 60 and 90-day windows.',
      href: '#/matrix'
    });
    out.push({
      key: 'audit',
      title: 'Open the audit pack',
      text: 'The documents an auditor will ask for, as an A4 print or CSV.',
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
  var FREE_FEATURES = ['Expiry dashboard and matrix', 'Matrix CSV export', 'JSON backup'];

  /* 'Matrix CSV export' -> 'matrix CSV export', 'JSON backup' stays; items joined with semicolons. */
  function joinList(items) {
    return (items || []).map(function (s) { return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }).join('; ');
  }

  /*
   * Plain lines for the plan column. label: 'Pro', price: '$29/month or $199/year', proFeatures: license.js PRO_FEATURES
   * (the Pro card on index.html). onSale: false while PAID_LAUNCH_ENABLED is false — the lines then say the paid plan
   * is planned, not on sale.
   */
  function planLines(fit, label, price, onSale, proFeatures) {
    var lines = [];
    lines.push('This sample: ' + plural(fit.suppliers, 'supplier') + ', ' + plural(fit.documents, 'document') + '.');
    lines.push('Free keeps ' + plural(fit.free.suppliers, 'supplier') + ' and ' + plural(fit.free.documents, 'document') +
      ': ' + joinList(FREE_FEATURES) + '.');
    lines.push(label + ' (' + price + (onSale ? '' : ' once checkout opens') + '): ' +
      joinList(proFeatures && proFeatures.length ? proFeatures : ['Unlimited suppliers and documents']) + '.');
    if (fit.fitsFree) {
      lines.push('A workspace this size fits on Free.');
    } else {
      var over = [];
      if (fit.overFree.suppliers) over.push(plural(fit.overFree.suppliers, 'supplier'));
      if (fit.overFree.documents) over.push(plural(fit.overFree.documents, 'document'));
      lines.push('A workspace like this one is ' + over.join(' and ') + ' over the Free limit, so it would need ' + label + '.');
    }
    return lines;
  }

  /* Shown on the dashboard of a loaded sample workspace until the visitor hides it. */
  function shouldShow(settings) {
    return !!(settings && settings.demoLoaded === true && !settings.firstRunHidden);
  }

  return { FREE_FEATURES: FREE_FEATURES, headline: headline, finding: finding, steps: steps, planFit: planFit, planLines: planLines, shouldShow: shouldShow };
}));

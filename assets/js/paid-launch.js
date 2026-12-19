/*
 * CertLedger — landing and policy pages at the paid launch (final pre-launch pass).
 * The pages carry both wordings: data-paid="pre" (today: nothing on sale) and data-paid="on" hidden (on sale).
 * Only when license.js says the plan is on sale (PAID_LAUNCH_ENABLED = true and one https CHECKOUT_URL) the
 * pre-launch lines are hidden, the on-sale lines shown and every a[data-checkout] points at CHECKOUT_URL.
 * Flag off, or this script not loaded: the page stays exactly as written. No network, nothing stored.
 */
(function (root) {
  'use strict';
  function apply(doc, L) {
    if (!doc || !L || !L.showBuyButton()) return 0;
    var n = 0;
    var all = function (sel) { return Array.prototype.slice.call(doc.querySelectorAll(sel)); };
    all('[data-paid="pre"]').forEach(function (el) { el.hidden = true; n++; });
    all('[data-paid="on"]').forEach(function (el) { el.hidden = false; n++; });
    all('a[data-checkout]').forEach(function (a) {
      a.setAttribute('href', L.CONFIG.CHECKOUT_URL);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      n++;
    });
    if (doc.documentElement) doc.documentElement.setAttribute('data-paid-launch', 'on');
    return n;
  }
  var api = { apply: apply };
  if (root.CL) root.CL.PaidLaunch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document && root.CertLicense) apply(root.document, root.CertLicense);
})(typeof window !== 'undefined' ? window : globalThis);

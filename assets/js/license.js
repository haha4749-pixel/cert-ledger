/* CertLedger paid-launch preparation (local-first licence + limit gate).
   PAID_LAUNCH_ENABLED = false keeps today's behaviour exactly: free public build, plan selector is a preview,
   no checkout link, no "on sale" wording. Flip to true (and fill CHECKOUT_URL) only when the paid launch is approved.
   Offline keys: CLPRO-XXXX-XXXX-CCCC, checked on this device only (same scheme as AllergenLedger Pro). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CertLicense = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var CONFIG = {
    PAID_LAUNCH_ENABLED: false,
    CHECKOUT_URL: '',            // Gumroad product URL, filled at launch. Empty = no buy button anywhere.
    PRO_PLAN: 'Pro',
    FREE_PLAN: 'Free',
    PRO_LABEL: 'Pro',
    PRO_PRICE: '$29/month or $199/year'
  };
  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var PREFIX = 'CLPRO';
  var SALT = 'certledger-pro-v1';

  function normalize(k) { return String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function checksum(body) {
    var h = 5381, i;
    for (i = 0; i < body.length; i++) h = ((h * 33) ^ body.charCodeAt(i)) >>> 0;
    for (i = 0; i < SALT.length; i++) h = ((h * 33) ^ SALT.charCodeAt(i)) >>> 0;
    var out = '';
    for (i = 0; i < 4; i++) {
      out += ALPHABET.charAt(h % 32);
      h = (Math.floor(h / 32) + (h % 32) * 7) >>> 0;
    }
    return out;
  }
  function isValid(key) {
    var k = normalize(key);
    if (k.length !== PREFIX.length + 12 || k.indexOf(PREFIX) !== 0) return false;
    var body = k.slice(PREFIX.length);
    for (var i = 0; i < 8; i++) if (ALPHABET.indexOf(body.charAt(i)) === -1) return false;
    return checksum(body.slice(0, 8)) === body.slice(8);
  }
  function format(key) {
    var k = normalize(key);
    return PREFIX + '-' + k.slice(PREFIX.length, PREFIX.length + 4) + '-' + k.slice(PREFIX.length + 4, PREFIX.length + 8) + '-' + k.slice(PREFIX.length + 8);
  }
  function mask(key) { return PREFIX + '-••••-••••-' + normalize(key).slice(-4); }
  /* For internal key generation and tests only — the shipped page never calls this. */
  function make(body8) {
    var b = normalize(body8).slice(0, 8);
    return format(PREFIX + b + checksum(b));
  }
  function enabled(cfg) { return !!(cfg || CONFIG).PAID_LAUNCH_ENABLED; }
  /* Plan the app should use. Flag off: whatever the settings say (today's preview selector).
     Flag on: Pro only with a valid key on this device, otherwise Free (sample workspace keeps its own plan). */
  function effectivePlan(settings, cfg) {
    cfg = cfg || CONFIG; settings = settings || {};
    if (!cfg.PAID_LAUNCH_ENABLED) return settings.plan || cfg.FREE_PLAN;
    if (settings.plan === 'sample') return 'sample';
    return isValid(settings.licenseKey) ? cfg.PRO_PLAN : cfg.FREE_PLAN;
  }
  /* Limit check for adding one more record. Returns { allowed, limit, gated }.
     enforceWhenOff: whether the build already enforced limits before this patch (keeps old behaviour when the flag is off). */
  function canAdd(count, limit, cfg, enforceWhenOff) {
    cfg = cfg || CONFIG;
    var on = cfg.PAID_LAUNCH_ENABLED || !!enforceWhenOff;
    if (!on || limit === Infinity || limit == null) return { allowed: true, limit: limit, gated: false };
    var ok = count < limit;
    return { allowed: ok, limit: limit, gated: !ok && !!cfg.PAID_LAUNCH_ENABLED };
  }
  function showBuyButton(cfg) { cfg = cfg || CONFIG; return !!cfg.PAID_LAUNCH_ENABLED && /^https:\/\//.test(cfg.CHECKOUT_URL || ''); }
  return { CONFIG: CONFIG, PREFIX: PREFIX, normalize: normalize, isValid: isValid, format: format, mask: mask, make: make,
    enabled: enabled, effectivePlan: effectivePlan, canAdd: canAdd, showBuyButton: showBuyButton };
}));

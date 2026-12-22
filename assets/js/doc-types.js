/*
 * CertLedger — document types: the ten standard types and the reader's own types.
 *
 * Pure functions, no DOM, no storage and no network. app.js uses them for Settings → Document types;
 * the tests load them in Node.
 *
 * A workspace has always kept its types in the docTypes store, one record per type. An own type is a
 * record of the same shape with custom: true. Nothing is migrated: a workspace or a JSON backup made
 * before own types existed opens as it is, and a type whose id is one of the ten standard ids (and is
 * not marked custom) is a standard type. The ten standard types cannot be renamed or deleted here, so
 * the sample, the sample packs, the CSV template and the guides keep meaning the same thing.
 */
(function (root) {
  'use strict';
  var CL = root.CL || (root.CL = {});

  var STANDARD_IDS = ['dt_gfsi', 'dt_iso', 'dt_halal', 'dt_kosher', 'dt_organic', 'dt_coi', 'dt_spec', 'dt_allergen', 'dt_biz', 'dt_foodcontact'];
  var CATEGORIES = ['Certification', 'Insurance', 'Specification', 'Declaration', 'Registration', 'Audit', 'Other'];
  var NAME_MAX = 80;
  var NOTE_MAX = 240;

  /* Ready-made own types for the records the guides describe and the ten standard types do not cover.
     One click fills the form; the reader can change every field before saving. */
  var SUGGESTIONS = [
    { key: 'eudr', name: 'EUDR supplier confirmation', category: 'Declaration', defaultValidityMonths: 12,
      note: 'Supplier role per product and whether it passes reference numbers on. Confirmed once a year.',
      guide: 'guides/eudr-supplier-due-diligence-reference-numbers.html' },
    { key: 'fda-registration', name: 'FDA food facility registration', category: 'Registration', defaultValidityMonths: 0,
      note: 'Type 31 December of the next even-numbered year as the expiry: the renewal deadline, not an FDA expiry date.',
      guide: 'guides/fda-food-facility-registration-supplier-check.html' },
    { key: 'guaranty', name: 'FDA continuing guaranty', category: 'Declaration', defaultValidityMonths: 12,
      note: 'Re-sign period set by your procedure; the regulation sets no end date.',
      guide: 'guides/fda-continuing-guaranty-supplier-letter.html' },
    { key: 'fsma-audit', name: 'Supplier onsite audit (FSMA)', category: 'Audit', defaultValidityMonths: 12,
      note: 'Annual onsite audit for a serious hazard, read as 12 months from the last audit day.',
      guide: 'guides/fsma-supply-chain-program-supplier-verification.html' },
    { key: 'fsma-assurance', name: 'Supplier written assurance (FSMA)', category: 'Declaration', defaultValidityMonths: 0,
      note: 'Type the date: 31 December for the status assurance, two years after signing for the compliance assurance.',
      guide: 'guides/fsma-supply-chain-program-supplier-verification.html' }
  ];

  function str(v) { return v == null ? '' : String(v); }
  function oneLine(v) { return str(v).replace(/\s+/g, ' ').trim(); }
  function nameKey(v) { return oneLine(v).toLowerCase(); }

  function isStandard(t) { return !!t && !t.custom && STANDARD_IDS.indexOf(t.id) !== -1; }
  function isOwn(t) { return !!t && !isStandard(t); }

  /* '' or 0 = no default; otherwise a whole number of months 1–120 (the same range as the document form). */
  function readMonths(v) {
    var s = str(v).trim();
    if (s === '' || s === '0') return { ok: true, value: 0 };
    var n = Number(s);
    if (!(n >= 1 && n <= 120 && Math.floor(n) === n)) return { ok: false, value: null };
    return { ok: true, value: n };
  }

  function clean(input) {
    input = input || {};
    var cat = oneLine(input.category);
    var m = readMonths(input.defaultValidityMonths);
    return {
      name: oneLine(input.name),
      category: CATEGORIES.indexOf(cat) !== -1 ? cat : 'Other',
      note: str(input.note).trim(),
      defaultValidityMonths: m.ok ? m.value : null
    };
  }

  /* input = { name, category, note, defaultValidityMonths }; types = the workspace types; editingId = the type being
     edited (its own name does not count as a duplicate). Returns { ok, errors: [{ field, message }], value }. */
  function validate(input, types, editingId) {
    var v = clean(input);
    var errors = [];
    var editing = editingId ? (types || []).filter(function (t) { return t.id === editingId; })[0] : null;
    if (editing && isStandard(editing)) errors.push({ field: 'name', message: 'The ten standard document types cannot be changed.' });
    if (!v.name) errors.push({ field: 'name', message: 'A document type needs a name.' });
    else if (v.name.length > NAME_MAX) errors.push({ field: 'name', message: 'Keep the name to ' + NAME_MAX + ' characters or fewer.' });
    else {
      var clash = (types || []).filter(function (t) { return t.id !== editingId && nameKey(t.name) === nameKey(v.name); })[0];
      if (clash) errors.push({ field: 'name', message: 'There is already a document type called "' + oneLine(clash.name) + '".' });
    }
    if (v.defaultValidityMonths === null) errors.push({ field: 'validity', message: 'Default validity must be empty or a whole number of months (1–120).' });
    if (v.note.length > NOTE_MAX) errors.push({ field: 'note', message: 'Keep the note to ' + NOTE_MAX + ' characters or fewer.' });
    return { ok: errors.length === 0, errors: errors, value: v };
  }

  /* A new own type record (same shape as the standard records, plus custom: true). */
  function build(input, id) {
    var v = clean(input);
    return { id: id, name: v.name, category: v.category, note: v.note, defaultValidityMonths: v.defaultValidityMonths || 0, custom: true };
  }

  /* An edited own type: the id and every other field are kept, so documents and requirements stay attached. */
  function edit(type, input) {
    var v = clean(input);
    var out = {};
    Object.keys(type || {}).forEach(function (k) { out[k] = type[k]; });
    out.name = v.name; out.category = v.category; out.note = v.note;
    out.defaultValidityMonths = v.defaultValidityMonths || 0;
    out.custom = true;
    return out;
  }

  /* Where a type is used: document records (current and superseded), requirements and audit scopes. */
  function usage(typeId, data) {
    data = data || {};
    var count = function (list, fn) { return (list || []).filter(fn).length; };
    return {
      documents: count(data.documents, function (d) { return d.typeId === typeId; }),
      requirements: count(data.requirements, function (r) { return r.typeId === typeId; }),
      audits: count(data.audits, function (a) { return (a.typeIds || []).indexOf(typeId) !== -1; })
    };
  }

  /* Only an own type that nothing refers to can be deleted, so no record is ever left without its type. */
  function canDelete(type, data) {
    if (!type) return { ok: false, reason: 'missing', message: 'This document type no longer exists.' };
    if (isStandard(type)) return { ok: false, reason: 'standard', message: 'The ten standard document types stay in every workspace.' };
    var u = usage(type.id, data);
    if (u.documents || u.requirements || u.audits) {
      var parts = [];
      if (u.documents) parts.push(u.documents + (u.documents === 1 ? ' document' : ' documents'));
      if (u.requirements) parts.push(u.requirements + (u.requirements === 1 ? ' requirement' : ' requirements'));
      if (u.audits) parts.push(u.audits + (u.audits === 1 ? ' audit pack' : ' audit packs'));
      return { ok: false, reason: 'in-use', usage: u, message: 'Still used by ' + parts.join(', ') + '. Delete or move those first.' };
    }
    return { ok: true, reason: '', usage: u, message: '' };
  }

  /* The standard records (from the sample) that this workspace does not have, e.g. after Clear workspace. */
  function missingStandard(types, standardRecords) {
    var have = {};
    (types || []).forEach(function (t) { have[t.id] = true; });
    return (standardRecords || []).filter(function (t) { return STANDARD_IDS.indexOf(t.id) !== -1 && !have[t.id]; });
  }

  /* Suggestions whose name is not already a type in this workspace. */
  function suggestions(types) {
    var names = {};
    (types || []).forEach(function (t) { names[nameKey(t.name)] = true; });
    return SUGGESTIONS.filter(function (s) { return !names[nameKey(s.name)]; });
  }
  function suggestion(key) { return SUGGESTIONS.filter(function (s) { return s.key === key; })[0] || null; }

  /* Standard types first in their usual order, then own types by name. */
  function sorted(types) {
    var std = [], own = [];
    (types || []).forEach(function (t) { (isStandard(t) ? std : own).push(t); });
    std.sort(function (a, b) { return STANDARD_IDS.indexOf(a.id) - STANDARD_IDS.indexOf(b.id); });
    own.sort(function (a, b) { return str(a.name).localeCompare(str(b.name)); });
    return std.concat(own);
  }

  var DT = {
    STANDARD_IDS: STANDARD_IDS, CATEGORIES: CATEGORIES, NAME_MAX: NAME_MAX, NOTE_MAX: NOTE_MAX, SUGGESTIONS: SUGGESTIONS,
    isStandard: isStandard, isOwn: isOwn, readMonths: readMonths, clean: clean, validate: validate, build: build, edit: edit,
    usage: usage, canDelete: canDelete, missingStandard: missingStandard, suggestions: suggestions, suggestion: suggestion, sorted: sorted
  };
  CL.DocTypes = DT;
  if (typeof module !== 'undefined' && module.exports) module.exports = DT;
})(typeof window !== 'undefined' ? window : this);

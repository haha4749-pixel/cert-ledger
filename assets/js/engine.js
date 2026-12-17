/*
 * CertLedger — expiry engine (pure functions)
 *
 * No DOM, no network, no clock of its own: every function that needs "today"
 * takes it as a YYYY-MM-DD argument, so the rules can be tested at any date.
 *
 * Rules R1–R10 are described in E.RULES and rendered on methodology.html.
 */
(function (root) {
  'use strict';
  var CL = root.CL || (root.CL = {});
  var E = {};

  E.VERSION = '1.0.0';

  E.RULES = [
    { id: 'R1', title: 'A missing document is never current',
      text: 'A required document type with no active document on file is MISSING and appears on the follow-up list. An optional type with no document is left out of the counts.' },
    { id: 'R2', title: 'Dates are calendar dates',
      text: 'Days to expiry = expiry date minus today, in whole days on UTC calendar dates. There is no time-of-day drift. The expiry date itself is day 0: the document is still in date that day and sits in the D-30 window with the note "expires today".' },
    { id: 'R3', title: 'Fixed windows, no rounding',
      text: 'Expired = fewer than 0 days. D-30 = 0 to 30 days. D-60 = 31 to 60 days. D-90 = 61 to 90 days. Current = more than 90 days. A boundary belongs to the nearer window.' },
    { id: 'R4', title: 'One current document per supplier and type',
      text: 'The active document with the latest expiry is the current one. Older active documents stay as history. A document marked superseded is ignored even if its date is later. If nothing dated exists, an undated document shows as NO EXPIRY and is never current.' },
    { id: 'R5', title: 'Expiry from an issue date',
      text: 'If no expiry date is entered but an issue date and a validity period in months are, the expiry is calculated as issue date + months, clamped to the end of the month (31 Jan + 1 month = 28 or 29 Feb). The calculation is shown wherever the date is used.' },
    { id: 'R6', title: 'Impossible dates block',
      text: 'An expiry before the issue date, or a date that is not a real calendar date, is a DATE ERROR. It cannot count as current, whatever the document says.' },
    { id: 'R7', title: 'Required is set per supplier and document type',
      text: 'Requirements are a grid: the same document type can be required from one supplier and optional for another. Removing a requirement removes the cell from counts. It does not delete any document.' },
    { id: 'R8', title: 'Audit pack classification',
      text: 'Each required item is classified CURRENT, DUE (D-90 / D-60 / D-30), EXPIRED, MISSING, NO EXPIRY or DATE ERROR. Only CURRENT items count as held on file in the audit pack. Every non-current item is listed as a follow-up.' },
    { id: 'R9', title: 'Renewal requests are drafts',
      text: 'A draft is generated from the supplier contact, document type, reference and expiry date for an item that is due, expired or missing. CertLedger never sends it. You copy it into your own mail and send it yourself.' },
    { id: 'R10', title: 'No claims of compliance or authenticity',
      text: 'Outputs state that the dates were entered by the user. CertLedger does not confirm that a document is genuine, does not interpret standards and does not give regulatory advice. The wording scan refuses compliance and marketing claims.' }
  ];

  E.DISCLAIMER = 'CertLedger records the dates you entered and drafts supplier requests. It does not confirm that a document is genuine and is not regulatory advice. Follow-up decisions remain with your quality team.';

  E.STATUS_LABEL = {
    CURRENT: 'Current',
    DUE_90: 'D-90',
    DUE_60: 'D-60',
    DUE_30: 'D-30',
    EXPIRED: 'Expired',
    MISSING: 'Missing',
    NO_EXPIRY: 'No expiry',
    DATE_ERROR: 'Date error',
    SUPERSEDED: 'Superseded',
    NONE: '—'
  };

  E.STATUS_CLASS = {
    CURRENT: 'v-current',
    DUE_90: 'v-d90',
    DUE_60: 'v-d60',
    DUE_30: 'v-d30',
    EXPIRED: 'v-expired',
    MISSING: 'v-missing',
    NO_EXPIRY: 'v-noexpiry',
    DATE_ERROR: 'v-dateerr',
    SUPERSEDED: 'v-superseded',
    NONE: 'v-nr'
  };

  E.RANK = {
    NONE: 0, CURRENT: 10, DUE_90: 20, DUE_60: 30, DUE_30: 40,
    NO_EXPIRY: 50, DATE_ERROR: 55, MISSING: 60, EXPIRED: 70
  };

  E.BAND_ORDER = ['EXPIRED', 'DUE_30', 'DUE_60', 'DUE_90', 'NO_EXPIRY', 'DATE_ERROR', 'MISSING', 'CURRENT'];

  /* ---------------------------------------------------------------- dates */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  E.isRealDate = function (y, m, d) {
    if (!(y >= 1900 && y <= 2200) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };

  E.isoFromParts = function (y, m, d) {
    return String(y) + '-' + pad2(m) + '-' + pad2(d);
  };

  // Strict YYYY-MM-DD only. Returns the normalised date or null.
  E.parseISO = function (s) {
    if (s == null) return null;
    var str = String(s).trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (!E.isRealDate(y, mo, d)) return null;
    return E.isoFromParts(y, mo, d);
  };

  // Whole day index (UTC) — integer arithmetic, no time of day.
  E.dayNumber = function (iso) {
    var p = E.parseISO(iso);
    if (!p) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p);
    return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
  };

  E.daysBetween = function (fromISO, toISO) {
    var a = E.dayNumber(fromISO), b = E.dayNumber(toISO);
    if (a == null || b == null) return null;
    return b - a;
  };

  // Calendar months, clamped to the last day of the target month.
  E.addMonths = function (iso, months) {
    var p = E.parseISO(iso);
    var n = Number(months);
    if (!p || !isFinite(n) || Math.floor(n) !== n || n < 1 || n > 120) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p);
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var total = (mo - 1) + n;
    var ny = y + Math.floor(total / 12);
    var nm = (total % 12) + 1;
    var last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return E.isoFromParts(ny, nm, Math.min(d, last));
  };

  // Loose date parser for pasted lists. Returns { iso, problem, hint }.
  var MONTHS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };
  function monthNum(name) {
    var k = String(name || '').toLowerCase().replace(/\./g, '');
    return MONTHS[k] || 0;
  }
  function normYear(y) {
    var n = Number(y);
    if (y.length === 2) return n >= 70 ? 1900 + n : 2000 + n;
    return n;
  }

  E.parseDateLoose = function (value) {
    var raw = String(value == null ? '' : value).trim().replace(/[.;]+$/, '');
    if (!raw) return { iso: null, problem: 'missing', hint: 'No date on this row.' };

    // 2027-01-05, 2027/1/5, 2027.01.05
    var m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(raw);
    if (m) {
      var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (E.isRealDate(y, mo, d)) return { iso: E.isoFromParts(y, mo, d), problem: null, hint: '' };
      return { iso: null, problem: 'invalid', hint: 'Not a real calendar date: ' + raw };
    }

    // 5/1/2027 or 1/5/2027
    m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(raw);
    if (m) {
      var a = Number(m[1]), b = Number(m[2]), yr = normYear(m[3]);
      if (a > 12 && b <= 12) {
        if (E.isRealDate(yr, b, a)) return { iso: E.isoFromParts(yr, b, a), problem: null, hint: '' };
        return { iso: null, problem: 'invalid', hint: 'Not a real calendar date: ' + raw };
      }
      if (b > 12 && a <= 12) {
        if (E.isRealDate(yr, a, b)) return { iso: E.isoFromParts(yr, a, b), problem: null, hint: '' };
        return { iso: null, problem: 'invalid', hint: 'Not a real calendar date: ' + raw };
      }
      if (a <= 12 && b <= 12) {
        return { iso: null, problem: 'ambiguous', hint: 'Ambiguous date (' + raw + '): could be day/month or month/day. Write it as YYYY-MM-DD.' };
      }
      return { iso: null, problem: 'invalid', hint: 'Not a real calendar date: ' + raw };
    }

    // 5 Jan 2027 / 05-Jan-2027 / 5 January 2027
    m = /^(\d{1,2})[\s\-.]+([A-Za-z]{3,9})[\s,.\-]+(\d{4})$/.exec(raw);
    if (m) {
      var day = Number(m[1]), mon = monthNum(m[2]), yy = Number(m[3]);
      if (mon && E.isRealDate(yy, mon, day)) return { iso: E.isoFromParts(yy, mon, day), problem: null, hint: '' };
      return { iso: null, problem: 'invalid', hint: 'Not a date this checker can read: ' + raw + '. Write it as YYYY-MM-DD.' };
    }

    // Jan 5, 2027 / January 5 2027
    m = /^([A-Za-z]{3,9})[\s\-.]+(\d{1,2}),?[\s\-.]+(\d{4})$/.exec(raw);
    if (m) {
      var mon2 = monthNum(m[1]), day2 = Number(m[2]), yy2 = Number(m[3]);
      if (mon2 && E.isRealDate(yy2, mon2, day2)) return { iso: E.isoFromParts(yy2, mon2, day2), problem: null, hint: '' };
      return { iso: null, problem: 'invalid', hint: 'Not a date this checker can read: ' + raw + '. Write it as YYYY-MM-DD.' };
    }

    return { iso: null, problem: 'invalid', hint: 'Not a date this checker can read: ' + raw + '. Write it as YYYY-MM-DD.' };
  };

  /* ---------------------------------------------------------------- expiry */

  // Works out the expiry date of one document record.
  // Returns { date, source: 'entered'|'calculated'|'none', error, notes:[{rule,text}] }.
  E.resolveExpiry = function (doc) {
    doc = doc || {};
    var notes = [];
    var expires = doc.expiresOn == null ? '' : String(doc.expiresOn).trim();
    var issued = doc.issuedOn == null ? '' : String(doc.issuedOn).trim();
    var vMonths = doc.validityMonths == null ? '' : String(doc.validityMonths).trim();
    var issuedISO = issued ? E.parseISO(issued) : null;

    if (issued && !issuedISO) {
      return { date: null, source: 'none', error: 'BAD_ISSUE',
        notes: [{ rule: 'R6', text: 'Issue date "' + issued + '" is not a valid YYYY-MM-DD date.' }] };
    }

    if (expires) {
      var expISO = E.parseISO(expires);
      if (!expISO) {
        return { date: null, source: 'none', error: 'BAD_EXPIRY',
          notes: [{ rule: 'R6', text: 'Expiry date "' + expires + '" is not a valid YYYY-MM-DD date.' }] };
      }
      if (issuedISO && expISO < issuedISO) {
        return { date: expISO, source: 'entered', error: 'ISSUE_AFTER_EXPIRY',
          notes: [{ rule: 'R6', text: 'Expiry date ' + expISO + ' is before the issue date ' + issuedISO + '.' }] };
      }
      return { date: expISO, source: 'entered', error: null, notes: notes };
    }

    var n = Number(vMonths);
    if (issuedISO && isFinite(n) && Math.floor(n) === n && n >= 1 && n <= 120) {
      var calc = E.addMonths(issuedISO, n);
      notes.push({ rule: 'R5', text: 'Expiry calculated from issue date ' + issuedISO + ' + ' + n + ' month' + (n === 1 ? '' : 's') + ' = ' + calc + '.' });
      return { date: calc, source: 'calculated', error: null, notes: notes };
    }

    if (vMonths && !(isFinite(n) && Math.floor(n) === n && n >= 1 && n <= 120)) {
      notes.push({ rule: 'R5', text: 'Validity period "' + vMonths + '" is not a whole number of months between 1 and 120.' });
    }
    notes.push({ rule: 'R1', text: 'No expiry date and no issue date with a validity period. This cannot be counted as current.' });
    return { date: null, source: 'none', error: null, notes: notes };
  };

  E.statusForDays = function (daysLeft) {
    if (daysLeft == null) return 'NO_EXPIRY';
    if (daysLeft < 0) return 'EXPIRED';
    if (daysLeft <= 30) return 'DUE_30';
    if (daysLeft <= 60) return 'DUE_60';
    if (daysLeft <= 90) return 'DUE_90';
    return 'CURRENT';
  };

  // Evaluates one document record against a date.
  E.evaluateDocument = function (doc, todayISO) {
    doc = doc || {};
    if (doc.status === 'superseded') {
      return { docId: doc.id || '', status: 'SUPERSEDED', daysLeft: null, expiryDate: null,
        expirySource: 'none', error: null, notes: [{ rule: 'R4', text: 'Marked superseded; ignored for current status.' }] };
    }
    var r = E.resolveExpiry(doc);
    if (r.error) {
      return { docId: doc.id || '', status: 'DATE_ERROR', daysLeft: null, expiryDate: r.date,
        expirySource: r.source, error: r.error, notes: r.notes };
    }
    if (!r.date) {
      return { docId: doc.id || '', status: 'NO_EXPIRY', daysLeft: null, expiryDate: null,
        expirySource: 'none', error: null, notes: r.notes };
    }
    var daysLeft = E.daysBetween(todayISO, r.date);
    if (daysLeft == null) {
      return { docId: doc.id || '', status: 'DATE_ERROR', daysLeft: null, expiryDate: r.date,
        expirySource: r.source, error: 'BAD_TODAY', notes: [{ rule: 'R2', text: 'Reference date "' + todayISO + '" is not a valid YYYY-MM-DD date.' }] };
    }
    var notes = r.notes.slice();
    if (daysLeft === 0) notes.push({ rule: 'R2', text: 'Expires today (day 0).' });
    return { docId: doc.id || '', status: E.statusForDays(daysLeft), daysLeft: daysLeft,
      expiryDate: r.date, expirySource: r.source, error: null, notes: notes };
  };

  // Picks the current document among the active documents of one supplier/type (R4).
  E.pickCurrent = function (docs, todayISO) {
    var active = (docs || []).filter(function (d) { return d && d.status !== 'superseded'; });
    if (!active.length) return null;
    var evals = active.map(function (d, i) { return { doc: d, ev: E.evaluateDocument(d, todayISO), i: i }; });
    // documents with a usable expiry date win over undated or erroneous ones
    var pool = evals.filter(function (x) { return x.ev.status !== 'DATE_ERROR' && x.ev.status !== 'NO_EXPIRY'; });
    if (!pool.length) pool = evals.filter(function (x) { return x.ev.status !== 'NO_EXPIRY'; });
    if (!pool.length) pool = evals;
    pool.sort(function (a, b) {
      var ea = a.ev.expiryDate || '', eb = b.ev.expiryDate || '';
      if (ea !== eb) return ea < eb ? 1 : -1; // latest date first
      var ia = a.doc.issuedOn || '', ib = b.doc.issuedOn || '';
      if (ia !== ib) return ia < ib ? 1 : -1;
      return a.i - b.i;
    });
    return pool[0];
  };

  // Evaluates a required (or optional) supplier × document-type cell.
  E.evaluateRequirement = function (supplierId, typeId, documents, todayISO) {
    var docs = (documents || []).filter(function (d) { return d.supplierId === supplierId && d.typeId === typeId; });
    var picked = E.pickCurrent(docs, todayISO);
    if (!picked) {
      return {
        supplierId: supplierId, typeId: typeId, status: 'MISSING', daysLeft: null,
        expiryDate: null, expirySource: 'none', error: null, docId: null, doc: null,
        notes: [{ rule: 'R1', text: 'No document on file for this type.' }]
      };
    }
    var ev = picked.ev;
    return {
      supplierId: supplierId, typeId: typeId, status: ev.status, daysLeft: ev.daysLeft,
      expiryDate: ev.expiryDate, expirySource: ev.expirySource, error: ev.error,
      docId: picked.doc.id, doc: picked.doc, notes: ev.notes,
      historyCount: docs.filter(function (d) { return d.id !== picked.doc.id; }).length
    };
  };

  /* ---------------------------------------------------------------- matrix */

  function requirementKey(supplierId, typeId) { return supplierId + '|' + typeId; }

  E.buildMatrix = function (data, todayISO) {
    var suppliers = data.suppliers || [];
    var docTypes = data.docTypes || [];
    var documents = data.documents || [];
    var reqs = {};
    (data.requirements || []).forEach(function (r) { reqs[requirementKey(r.supplierId, r.typeId)] = true; });

    var counts = { total: 0, current: 0, due90: 0, due60: 0, due30: 0, expired: 0, missing: 0, noExpiry: 0, dateError: 0 };
    var cells = [];
    var bySupplier = {};
    var byType = {};
    var cellByKey = {};

    suppliers.forEach(function (s) {
      bySupplier[s.id] = { supplier: s, cells: [], counts: { total: 0, current: 0, other: 0 }, worst: 'NONE' };
    });
    docTypes.forEach(function (t) {
      byType[t.id] = { docType: t, counts: { total: 0, current: 0 } };
    });

    function bump(bucket, status) {
      if (status === 'CURRENT') bucket.current++;
      else if (status === 'DUE_90') bucket.due90++;
      else if (status === 'DUE_60') bucket.due60++;
      else if (status === 'DUE_30') bucket.due30++;
      else if (status === 'EXPIRED') bucket.expired++;
      else if (status === 'MISSING') bucket.missing++;
      else if (status === 'NO_EXPIRY') bucket.noExpiry++;
      else if (status === 'DATE_ERROR') bucket.dateError++;
    }

    suppliers.forEach(function (s) {
      docTypes.forEach(function (t) {
        var key = requirementKey(s.id, t.id);
        var required = !!reqs[key];
        var ev;
        if (required) {
          ev = E.evaluateRequirement(s.id, t.id, documents, todayISO);
        } else {
          var picked = E.pickCurrent(documents.filter(function (d) { return d.supplierId === s.id && d.typeId === t.id; }), todayISO);
          if (picked) {
            ev = E.evaluateDocument(picked.doc, todayISO);
            ev.supplierId = s.id; ev.typeId = t.id; ev.docId = picked.doc.id; ev.doc = picked.doc;
          } else {
            ev = { supplierId: s.id, typeId: t.id, status: 'NONE', daysLeft: null, expiryDate: null,
              expirySource: 'none', error: null, docId: null, doc: null, notes: [] };
          }
        }
        var cell = {
          key: key, supplierId: s.id, typeId: t.id, required: required,
          status: ev.status, daysLeft: ev.daysLeft == null ? null : ev.daysLeft,
          expiryDate: ev.expiryDate || null, expirySource: ev.expirySource || 'none',
          docId: ev.docId || null, doc: ev.doc || null, notes: ev.notes || [],
          error: ev.error || null
        };
        cells.push(cell);
        cellByKey[key] = cell;
        bySupplier[s.id].cells.push(cell);
        if (required) {
          counts.total++;
          bump(counts, cell.status);
          var bs = bySupplier[s.id];
          bs.counts.total++;
          if (cell.status === 'CURRENT') { bs.counts.current++; byType[t.id].counts.current++; }
          else bs.counts.other++;
          byType[t.id].counts.total++;
          if (E.RANK[cell.status] > E.RANK[bs.worst]) bs.worst = cell.status;
        }
      });
    });

    counts.coveragePct = counts.total ? Math.round((counts.current / counts.total) * 1000) / 10 : 0;
    counts.due = counts.due90 + counts.due60 + counts.due30;
    counts.attention = counts.expired + counts.missing + counts.due + counts.noExpiry + counts.dateError;

    return { cells: cells, cellByKey: cellByKey, bySupplier: bySupplier, byType: byType, counts: counts };
  };

  /* ---------------------------------------------------------------- dashboard */

  E.dashboard = function (data, todayISO) {
    var matrix = E.buildMatrix(data, todayISO);
    var c = matrix.counts;
    var documents = data.documents || [];
    var activeDocs = documents.filter(function (d) { return d.status !== 'superseded'; });
    var docEvals = activeDocs.map(function (d) { return { doc: d, ev: E.evaluateDocument(d, todayISO) }; });

    var followUps = [];
    (data.suppliers || []).forEach(function (s) {
      matrix.bySupplier[s.id].cells.forEach(function (cell) {
        if (!cell.required || cell.status === 'CURRENT') return;
        followUps.push({
          supplierId: s.id, supplierName: s.name, typeId: cell.typeId,
          docTypeName: (data.docTypes || []).filter(function (t) { return t.id === cell.typeId; })[0] ?
            data.docTypes.filter(function (t) { return t.id === cell.typeId; })[0].name : cell.typeId,
          status: cell.status, daysLeft: cell.daysLeft, expiryDate: cell.expiryDate,
          docId: cell.docId, reference: cell.doc ? (cell.doc.reference || '') : ''
        });
      });
    });
    followUps.sort(function (a, b) {
      var da = a.expiryDate || '9999-12-31', db = b.expiryDate || '9999-12-31';
      if (da !== db) return da < db ? -1 : 1;
      if (E.RANK[b.status] !== E.RANK[a.status]) return E.RANK[b.status] - E.RANK[a.status];
      var na = a.supplierName || '', nb = b.supplierName || '';
      return na < nb ? -1 : na > nb ? 1 : 0;
    });

    var supplierRows = (data.suppliers || []).map(function (s) {
      var bs = matrix.bySupplier[s.id];
      return { supplier: s, counts: bs.counts, worst: bs.worst, required: bs.counts.total, current: bs.counts.current };
    });

    return {
      matrix: matrix,
      counts: c,
      followUps: followUps,
      supplierRows: supplierRows,
      suppliers: (data.suppliers || []).length,
      activeDocuments: activeDocs.length,
      supersededDocuments: documents.length - activeDocs.length,
      docStatusCounts: (function () {
        var out = { CURRENT: 0, DUE_30: 0, DUE_60: 0, DUE_90: 0, EXPIRED: 0, NO_EXPIRY: 0, DATE_ERROR: 0 };
        docEvals.forEach(function (x) { if (out[x.ev.status] != null) out[x.ev.status]++; });
        return out;
      })()
    };
  };

  /* ---------------------------------------------------------------- audit pack */

  function typeById(data, id) {
    var list = data.docTypes || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function supplierById(data, id) {
    var list = data.suppliers || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  E.auditPack = function (audit, data, todayISO) {
    audit = audit || {};
    var suppliers = data.suppliers || [];
    var docTypes = data.docTypes || [];
    var documents = data.documents || [];
    var reqSet = {};
    (data.requirements || []).forEach(function (r) { reqSet[requirementKey(r.supplierId, r.typeId)] = true; });

    var scopeSuppliers = suppliers.filter(function (s) {
      if (!audit.supplierIds || !audit.supplierIds.length) return true;
      return audit.supplierIds.indexOf(s.id) >= 0;
    });
    var typeScope = (audit.typeIds && audit.typeIds.length) ? audit.typeIds : null;

    var totals = { total: 0, current: 0, due: 0, expired: 0, missing: 0, noExpiry: 0, dateError: 0 };
    var followUps = [];
    var sections = scopeSuppliers.map(function (s) {
      var rows = [];
      var sc = { total: 0, current: 0, due: 0, expired: 0, missing: 0, noExpiry: 0, dateError: 0 };
      docTypes.forEach(function (t) {
        if (!reqSet[requirementKey(s.id, t.id)]) return;
        if (typeScope && typeScope.indexOf(t.id) < 0) return;
        var ev = E.evaluateRequirement(s.id, t.id, documents, todayISO);
        var doc = ev.doc || {};
        var row = {
          supplierId: s.id, typeId: t.id, typeName: t.name, category: t.category || '',
          status: ev.status, daysLeft: ev.daysLeft == null ? null : ev.daysLeft,
          expiryDate: ev.expiryDate || null, expirySource: ev.expirySource || 'none',
          reference: doc.reference || '', issuer: doc.issuer || '',
          issuedOn: doc.issuedOn || '', fileName: doc.fileName || '', fileLink: doc.fileLink || '',
          notes: ev.notes || [], docId: ev.docId || null
        };
        rows.push(row);
        sc.total++; totals.total++;
        if (ev.status === 'CURRENT') { sc.current++; totals.current++; }
        else if (ev.status === 'DUE_30' || ev.status === 'DUE_60' || ev.status === 'DUE_90') { sc.due++; totals.due++; }
        else if (ev.status === 'EXPIRED') { sc.expired++; totals.expired++; }
        else if (ev.status === 'MISSING') { sc.missing++; totals.missing++; }
        else if (ev.status === 'NO_EXPIRY') { sc.noExpiry++; totals.noExpiry++; }
        else if (ev.status === 'DATE_ERROR') { sc.dateError++; totals.dateError++; }

        if (ev.status !== 'CURRENT') {
          var action;
          if (ev.status === 'EXPIRED') action = 'Request the renewed document now — the recorded expiry passed ' + Math.abs(ev.daysLeft) + ' day' + (Math.abs(ev.daysLeft) === 1 ? '' : 's') + ' ago.';
          else if (ev.status === 'DUE_30' || ev.status === 'DUE_60' || ev.status === 'DUE_90') action = 'Request renewal now — ' + ev.daysLeft + ' day' + (ev.daysLeft === 1 ? '' : 's') + ' left.';
          else if (ev.status === 'MISSING') action = 'Request the document — none is on file for this required type.';
          else if (ev.status === 'NO_EXPIRY') action = 'Record the expiry date, or the issue date and validity period.';
          else action = 'Correct the date on the document record.';
          followUps.push({
            supplierId: s.id, supplierName: s.name, contactName: s.contactName || '', contactEmail: s.contactEmail || '',
            typeId: t.id, docTypeName: t.name, status: ev.status, daysLeft: ev.daysLeft == null ? null : ev.daysLeft,
            expiryDate: ev.expiryDate || null, reference: doc.reference || '', action: action
          });
        }
      });
      return { supplier: s, rows: rows, counts: sc };
    });

    totals.coveragePct = totals.total ? Math.round((totals.current / totals.total) * 1000) / 10 : 0;
    return {
      audit: audit,
      today: todayISO,
      sections: sections,
      totals: totals,
      followUps: followUps
    };
  };

  /* ---------------------------------------------------------------- renewal drafts */

  function firstName(name) {
    var s = String(name || '').trim();
    if (!s) return '';
    return s;
  }

  E.renewalDraft = function (item, settings) {
    settings = settings || {};
    item = item || {};
    var contact = firstName(item.contactName || '');
    var greeting = contact ? 'Hello ' + contact + ',' : 'Hello,';
    var docType = item.docTypeName || 'document';
    var supplier = item.supplierName || 'the supplier';
    var ref = item.reference ? ' (' + item.reference + ')' : '';
    var company = settings.company || '';
    var preparedBy = settings.preparedBy || '';
    var sign = [];
    if (preparedBy) sign.push(preparedBy);
    if (company) sign.push(company);
    var signature = sign.length ? '\n\n' + sign.join('\n') : '';

    var subject, body;
    if (item.status === 'MISSING') {
      subject = 'Document request: ' + docType + ' — ' + company;
      if (!company) subject = 'Document request: ' + docType;
      body = greeting + '\n\n' +
        'We are updating our supplier files and do not have a current ' + docType + ' on record for ' + supplier + '.\n\n' +
        'Could you send the current ' + docType + ' for the site and products you supply to us? If the document covers several sites or product ranges, please confirm which ones are included.\n\n' +
        'Thank you,' + signature + '\n';
    } else {
      var when = item.expiryDate || '[expiry date]';
      var timing = '';
      if (item.status === 'EXPIRED') timing = ' (the recorded expiry ' + when + ' has passed)';
      else if (item.daysLeft === 0) timing = ' (expires today, ' + when + ')';
      else if (item.daysLeft != null) timing = ' (expires ' + when + ', ' + item.daysLeft + ' day' + (item.daysLeft === 1 ? '' : 's') + ' from today)';
      subject = 'Renewal request: ' + docType + (item.expiryDate ? ' (expires ' + item.expiryDate + ')' : '');
      body = greeting + '\n\n' +
        'Our records show that ' + supplier + '\'s ' + docType + ref + ' expires on ' + when + timing + '.\n\n' +
        'Could you arrange the renewal and send the new document once it is issued? If the renewal is already in progress, the expected issue date would help us keep the file current. Please check that the renewed document covers the same sites and product scope as the current one.\n\n' +
        'Thank you,' + signature + '\n';
    }
    return { subject: subject, body: body, text: 'Subject: ' + subject + '\n\n' + body };
  };

  /* ---------------------------------------------------------------- pasted list checker */

  function splitFields(line) {
    if (line.indexOf('\t') >= 0) return line.split('\t');
    if (line.indexOf('|') >= 0) return line.split('|');
    if (line.indexOf(';') >= 0) return line.split(';');
    if (line.indexOf(',') >= 0) return line.split(',');
    return null;
  }

  // "expires today" / "in 18 days" / "12 days ago" — the day text used by the free checker.
  E.expiryDayText = function (daysLeft) {
    if (daysLeft === null || daysLeft === undefined || daysLeft === '') return '';
    var n = Number(daysLeft);
    if (!isFinite(n)) return '';
    n = Math.round(n);
    if (n === 0) return 'expires today';
    if (n > 0) return 'in ' + n + ' day' + (n === 1 ? '' : 's');
    var back = Math.abs(n);
    return back + ' day' + (back === 1 ? '' : 's') + ' ago';
  };

  // Example list for the free checker, built from the reference date so that every
  // window (expired, 30, 60, 90, later) and both "needs a date fix" cases stay visible
  // whenever the visitor presses the button. Fictional supplier names only.
  E.exampleExpiryList = function (todayISO) {
    var start = E.parseISO(todayISO) || '2026-12-18';
    var base = E.dayNumber(start);
    function addDays(n) {
      var d = new Date((base + n) * 86400000);
      var mm = String(d.getUTCMonth() + 1), dd = String(d.getUTCDate());
      return d.getUTCFullYear() + '-' + (mm.length < 2 ? '0' + mm : mm) + '-' + (dd.length < 2 ? '0' + dd : dd);
    }
    function euro(iso) {
      var p = iso.split('-');
      return p[2] + '/' + p[1] + '/' + p[0];
    }
    var insurance = addDays(26);
    return [
      'Supplier,Document,Expiry date',
      'Andalusian Grove S.L.,BRCGS certificate,' + addDays(-12),
      'Nordic Berry Cooperative,Organic certificate,' + addDays(18),
      // one row written day-first: read where the day is above 12, never guessed
      'Alpine Dairy GmbH,Certificate of insurance,' + (Number(insurance.slice(8, 10)) > 12 ? euro(insurance) : insurance),
      'Harbour Sugar Refining,Halal certificate,' + addDays(47),
      'Anatolia Spice Trading,Allergen declaration,' + addDays(76),
      'Anatolia Spice Trading,FSSC 22000,' + addDays(210),
      'ClearPack Packaging BV,ISO 22000,' + addDays(286),
      // an ambiguous date (day and month both 12 or below) and a date that cannot exist
      'Pacific Kelp Processors Ltd,Specification sheet,05/02/2027',
      'Coastline Co-Packers,BRCGS certificate,2027-02-30'
    ].join('\n');
  };

  // Parses lines of "Supplier | Document | Expiry" for the free checker.
  E.parseExpiryList = function (text, todayISO) {
    var lines = String(text == null ? '' : text).split(/\r?\n/);
    var rows = [];
    var lineNo = 0;

    lines.forEach(function (rawLine) {
      lineNo++;
      var line = rawLine.trim();
      if (!line) return;
      // header row
      if (/supplier/i.test(line) && /(date|expir)/i.test(line) && /(document|certificate|type|item|doc\b)/i.test(line)) return;

      var supplier = '', doc = '', dateText = '';
      var fields = splitFields(line);
      if (fields) {
        fields = fields.map(function (f) { return f.trim(); }).filter(function (f, i, arr) { return !(f === '' && i === arr.length - 1); });
        if (fields.length === 1) {
          dateText = fields[0];
        } else if (fields.length === 2) {
          doc = fields[0]; dateText = fields[1];
        } else {
          supplier = fields[0];
          var dateIdx = -1;
          for (var k = fields.length - 1; k >= 2; k--) {
            if (E.parseDateLoose(fields[k]).iso) { dateIdx = k; break; }
          }
          if (dateIdx < 0) {
            dateIdx = fields.length - 1;
            dateText = fields[dateIdx];
          } else {
            dateText = fields[dateIdx];
          }
          if (dateIdx > 2) doc = fields.slice(1, dateIdx).join(' / ');
          else doc = fields[1] || '';
        }
      } else {
        // no delimiter: look for a date at the end of the line
        var m = /(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[\s\-]+[A-Za-z]{3,9}[\s,\-]+\d{4}|[A-Za-z]{3,9}[\s\-]+\d{1,2},?[\s\-]+\d{4})\s*$/.exec(line);
        if (m) {
          dateText = m[1].trim();
          doc = line.slice(0, m.index).trim();
        } else {
          doc = line;
        }
      }

      var parsed = E.parseDateLoose(dateText);
      var row = { lineNo: lineNo, raw: rawLine, supplier: supplier || '—', document: doc || '—', date: parsed.iso, problem: parsed.problem, hint: parsed.hint, daysLeft: null, band: 'NEEDS_FIX', status: 'NEEDS_FIX' };
      if (parsed.iso) {
        var d = E.daysBetween(todayISO, parsed.iso);
        row.daysLeft = d;
        row.status = E.statusForDays(d);
        if (d < 0) row.band = 'EXPIRED';
        else if (d <= 30) row.band = 'D30';
        else if (d <= 60) row.band = 'D60';
        else if (d <= 90) row.band = 'D90';
        else row.band = 'LATER';
      }
      rows.push(row);
    });

    // The same supplier, document and date pasted twice is one line. Rows with the same
    // supplier and document but different dates are both kept: that is a renewal, not a copy.
    var seen = {}, duplicates = 0;
    rows = rows.filter(function (r) {
      if (r.band === 'NEEDS_FIX') return true;
      var key = r.supplier + '\u0000' + r.document + '\u0000' + r.date;
      if (seen[key]) { duplicates++; return false; }
      seen[key] = true;
      return true;
    });

    var dated = rows.filter(function (r) { return r.band !== 'NEEDS_FIX'; });
    dated.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return a.lineNo - b.lineNo;
    });
    var needsFix = rows.filter(function (r) { return r.band === 'NEEDS_FIX'; });
    var summary = { total: rows.length, expired: 0, d30: 0, d60: 0, d90: 0, later: 0, needsFix: needsFix.length };
    dated.forEach(function (r) {
      if (r.band === 'EXPIRED') summary.expired++;
      else if (r.band === 'D30') summary.d30++;
      else if (r.band === 'D60') summary.d60++;
      else if (r.band === 'D90') summary.d90++;
      else summary.later++;
    });
    return { rows: dated.concat(needsFix), dated: dated, needsFix: needsFix, duplicates: duplicates, summary: summary };
  };

  /* ---------------------------------------------------------------- checklist model */

  E.buildChecklist = function (opts) {
    opts = opts || {};
    var suppliers = (opts.suppliers || []).map(function (s) { return String(s).trim(); }).filter(Boolean);
    var types = (opts.docTypes || []).map(function (t) { return String(t).trim(); }).filter(Boolean);
    var rows = [];
    suppliers.forEach(function (s) {
      types.forEach(function (t) {
        rows.push({ supplier: s, documentType: t, held: false, expired: false, missing: false, note: '' });
      });
    });
    return {
      auditKind: opts.auditKind || 'Customer audit',
      body: opts.body || '',
      auditDate: opts.auditDate || '',
      preparedBy: opts.preparedBy || '',
      suppliers: suppliers,
      docTypes: types,
      rows: rows,
      rowCount: rows.length
    };
  };

  /* ---------------------------------------------------------------- CSV */

  E.csvCell = function (v) {
    var s = v == null ? '' : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  function csvLine(cells) { return cells.map(E.csvCell).join(','); }

  E.buildMatrixCSV = function (data, todayISO) {
    var matrix = E.buildMatrix(data, todayISO);
    var suppliersById = {};
    (data.suppliers || []).forEach(function (s) { suppliersById[s.id] = s; });
    var typesById = {};
    (data.docTypes || []).forEach(function (t) { typesById[t.id] = t; });
    var lines = [csvLine(['Supplier', 'Document type', 'Required', 'Status', 'Days left', 'Expiry date', 'Expiry source', 'Document reference', 'Issuer', 'File name', 'File link'])];
    matrix.cells.forEach(function (cell) {
      if (!cell.required && !cell.doc) return;
      var s = suppliersById[cell.supplierId] || {};
      var t = typesById[cell.typeId] || {};
      var doc = cell.doc || {};
      lines.push(csvLine([
        s.name || '', t.name || '', cell.required ? 'yes' : 'no', E.STATUS_LABEL[cell.status] || cell.status,
        cell.daysLeft == null ? '' : cell.daysLeft, cell.expiryDate || '', cell.expirySource === 'calculated' ? 'calculated from issue date' : (cell.expiryDate ? 'entered' : ''),
        doc.reference || '', doc.issuer || '', doc.fileName || '', doc.fileLink || ''
      ]));
    });
    return lines.join('\n') + '\n';
  };

  E.buildAuditCSV = function (pack) {
    var lines = [csvLine(['Audit', 'Audit date', 'Supplier', 'Document type', 'Status', 'Days left', 'Expiry date', 'Expiry source', 'Reference', 'Issuer', 'File name', 'File link'])];
    var a = pack.audit || {};
    pack.sections.forEach(function (sec) {
      sec.rows.forEach(function (r) {
        lines.push(csvLine([
          a.name || '', a.date || '', sec.supplier.name || '', r.typeName, E.STATUS_LABEL[r.status] || r.status,
          r.daysLeft == null ? '' : r.daysLeft, r.expiryDate || '',
          r.expirySource === 'calculated' ? 'calculated from issue date' : (r.expiryDate ? 'entered' : ''),
          r.reference || '', r.issuer || '', r.fileName || '', r.fileLink || ''
        ]));
      });
    });
    return lines.join('\n') + '\n';
  };

  E.buildLogCSV = function (rows) {
    var lines = [csvLine(['Time', 'Actor', 'Action', 'Entity', 'Item', 'Detail'])];
    (rows || []).forEach(function (r) {
      lines.push(csvLine([r.at || '', r.actor || '', r.action || '', r.entity || '', r.entityLabel || '', r.detail || '']));
    });
    return lines.join('\n') + '\n';
  };

  /* ---------------------------------------------------------------- wording + backup */

  var BANNED = /\b(compliant|compliance|guarantees?|guaranteed|certified|certifies|audit-proof|world-class|best-in-class|seamless|effortless|leverage|leveraging|unlock|unlocks|empower|empowers)\b/gi;

  E.scanWording = function (text) {
    var out = [], m;
    BANNED.lastIndex = 0;
    var s = String(text == null ? '' : text);
    while ((m = BANNED.exec(s)) !== null) out.push({ word: m[0].toLowerCase(), index: m.index });
    return out;
  };

  E.validateBackup = function (backup) {
    var problems = [];
    if (!backup || typeof backup !== 'object') return { ok: false, problems: ['Not a JSON object.'] };
    if (backup.app !== 'CertLedger') problems.push('app is "' + backup.app + '", not "CertLedger".');
    if (backup.schema !== 1) problems.push('Unsupported schema: ' + backup.schema + '.');
    if (!backup.data || typeof backup.data !== 'object') problems.push('Missing data block.');
    else {
      ['suppliers', 'docTypes', 'documents', 'requirements', 'audits', 'log', 'settings'].forEach(function (s) {
        if (!Array.isArray(backup.data[s])) problems.push('Missing data.' + s + ' list.');
      });
      if (Array.isArray(backup.data.suppliers) && backup.counts && backup.counts.suppliers != null && backup.counts.suppliers !== backup.data.suppliers.length) {
        problems.push('Supplier count does not match the backup header.');
      }
    }
    return { ok: problems.length === 0, problems: problems };
  };

  E.daysText = function (daysLeft) {
    if (daysLeft == null) return '';
    if (daysLeft < 0) return Math.abs(daysLeft) + ' d ago';
    if (daysLeft === 0) return 'today';
    return daysLeft + ' d';
  };

  E.statusText = function (status, daysLeft) {
    var label = E.STATUS_LABEL[status] || status;
    if (status === 'EXPIRED' && daysLeft != null) return 'Expired ' + Math.abs(daysLeft) + ' d ago';
    if ((status === 'DUE_30' || status === 'DUE_60' || status === 'DUE_90') && daysLeft != null) {
      return daysLeft === 0 ? 'Expires today' : label + ' · ' + daysLeft + ' d';
    }
    return label;
  };

  root.CL = CL;
  CL.Engine = E;
})(typeof window !== 'undefined' ? window : this);

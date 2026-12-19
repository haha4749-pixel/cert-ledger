/*
 * CertLedger — printable documents
 *
 * Builds plain data structures (meta, summary rows, per-supplier sections,
 * follow-ups, signature block) from an audit pack. The app renders them to
 * HTML for A4 print / PDF; the test suite flattens the text to enforce R10.
 */
(function (root) {
  'use strict';
  var CL = root.CL || (root.CL = {});
  var E = CL.Engine;
  var D = {};

  /* 5th pass: printed wording follows the chosen language (doc.*, status.*, action.* keys in i18n-terms.js).
     The English text stays here as the fallback, so without i18n loaded (engine tests, R10 wording check)
     the audit pack reads exactly as before. Supplier names and document type names are user data and
     are printed as entered. */
  function L(key, en, vars) {
    var I = CL.I18n;
    var s = I && I.has(key, 'en') ? I.t(key, vars) : en;
    if (!vars || (I && I.has(key, 'en'))) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? String(vars[k]) : m; });
  }

  // E.statusText in the chosen language (same rules: expired N d ago, D-30/60/90 with days left, expires today)
  function statusText(status, daysLeft) {
    var label = L('status.' + status, E.STATUS_LABEL[status] || status);
    if (status === 'EXPIRED' && daysLeft != null) return L('status.expiredAgo', 'Expired {days} d ago', { days: Math.abs(daysLeft) });
    if ((status === 'DUE_30' || status === 'DUE_60' || status === 'DUE_90') && daysLeft != null) {
      return daysLeft === 0 ? L('status.expiresToday', 'Expires today') : L('status.dueDays', '{label} · {days} d', { label: label, days: daysLeft });
    }
    return label;
  }

  // the follow-up action the engine writes, in the chosen language
  function actionText(f) {
    if (f.daysLeft == null && f.status !== 'MISSING' && f.status !== 'NO_EXPIRY' && f.status !== 'DATE_ERROR') return f.action;
    var n = f.daysLeft == null ? null : Math.abs(f.daysLeft);
    if (f.status === 'EXPIRED') return L(n === 1 ? 'action.expired.one' : 'action.expired', n === 1 ? 'Request the renewed document now — the recorded expiry passed {days} day ago.' : 'Request the renewed document now — the recorded expiry passed {days} days ago.', { days: n });
    if (f.status === 'DUE_30' || f.status === 'DUE_60' || f.status === 'DUE_90') return L(f.daysLeft === 1 ? 'action.due.one' : 'action.due', f.daysLeft === 1 ? 'Request renewal now — {days} day left.' : 'Request renewal now — {days} days left.', { days: f.daysLeft });
    if (f.status === 'MISSING') return L('action.missing', 'Request the document — none is on file for this required type.');
    if (f.status === 'NO_EXPIRY') return L('action.noExpiry', 'Record the expiry date, or the issue date and validity period.');
    if (f.status === 'DATE_ERROR') return L('action.dateError', 'Correct the date on the document record.');
    return f.action;
  }
  D.statusText = statusText;
  D.actionText = actionText;

  function fmtDate(iso) {
    if (!iso) return '—';
    return String(iso).slice(0, 10);
  }

  function expiryText(row) {
    if (!row.expiryDate) return '—';
    return row.expirySource === 'calculated' ? L('doc.calculated', '{date} (calculated)', { date: row.expiryDate }) : row.expiryDate;
  }

  function evidenceText(row) {
    if (!row.fileName && !row.fileLink) return '—';
    var bits = [];
    if (row.fileName) bits.push(row.fileName);
    if (row.fileLink) bits.push(L('doc.linkRecorded', 'link recorded'));
    return bits.join(' · ');
  }

  D.auditPackDoc = function (pack, settings, opts) {
    opts = opts || {};
    settings = settings || {};
    var a = pack.audit || {};
    var t = pack.totals || {};
    var generatedOn = opts.generatedOn || pack.today || '';
    var preparedBy = opts.preparedBy != null ? opts.preparedBy : (settings.preparedBy || '');
    var company = opts.company != null ? opts.company : (settings.company || L('doc.yourCompany', '[your company]'));

    var sections = pack.sections.map(function (sec) {
      return {
        supplierName: sec.supplier.name || '',
        supplierMeta: [sec.supplier.category || '', sec.supplier.country || '', sec.supplier.contactName || '', sec.supplier.contactEmail || '']
          .filter(Boolean).join(' · '),
        countsLine: L('doc.countsLine', '{current} of {total} current', { current: sec.counts.current, total: sec.counts.total }) +
          (sec.counts.total - sec.counts.current ? ' · ' + L('doc.toFollowUp', '{n} to follow up', { n: sec.counts.total - sec.counts.current }) : ''),
        columns: [L('doc.col.type', 'Document type'), L('doc.col.ref', 'Reference / issuer'), L('doc.col.issued', 'Issued'), L('doc.col.expires', 'Expires'), L('doc.col.status', 'Status'), L('doc.col.evidence', 'Evidence on file')],
        rows: sec.rows.map(function (r) {
          return {
            cells: [
              r.typeName,
              [r.reference, r.issuer].filter(Boolean).join(' / ') || '—',
              fmtDate(r.issuedOn),
              expiryText(r),
              statusText(r.status, r.daysLeft),
              evidenceText(r)
            ],
            status: r.status
          };
        })
      };
    });

    var followUps = pack.followUps.map(function (f) {
      return f.supplierName + ' — ' + f.docTypeName + ': ' + statusText(f.status, f.daysLeft) + '. ' + actionText(f);
    });

    return {
      kind: 'auditpack',
      title: L('doc.title', 'Supplier Document Audit Pack'),
      ref: 'AUD-' + (a.date ? String(a.date).replace(/-/g, '') : '') + (a.id ? '-' + String(a.id).slice(-4).toUpperCase() : ''),
      company: company,
      subline: L('doc.subline', 'Supplier document status as recorded on {date}. Dates were entered by the user; file names and links only.', { date: generatedOn }),
      meta: [
        { key: 'audit', label: L('doc.meta.audit', 'Audit'), value: a.name || L('doc.untitled', 'Untitled audit') },
        { key: 'auditType', label: L('doc.meta.auditType', 'Audit type'), value: a.kind || '' },
        { key: 'body', label: L('doc.meta.body', 'Customer / body'), value: a.body || '—' },
        { key: 'auditDate', label: L('doc.meta.auditDate', 'Audit date'), value: fmtDate(a.date) },
        { key: 'suppliers', label: L('doc.meta.suppliers', 'Suppliers in scope'), value: String(pack.sections.length) },
        { key: 'preparedBy', label: L('doc.meta.preparedBy', 'Prepared by'), value: preparedBy || '—' },
        { key: 'generated', label: L('doc.meta.generated', 'Generated'), value: generatedOn },
        { key: 'coverage', label: L('doc.coverage', 'Coverage'), value: L('doc.coverageValue', '{current} of {total} required items current ({pct}%)', { current: t.current || 0, total: t.total || 0, pct: t.coveragePct || 0 }) }
      ],
      summaryRows: [
        { label: L('doc.sum.total', 'Required items in scope'), value: t.total || 0 },
        { label: L('doc.sum.current', 'Current'), value: t.current || 0 },
        { label: L('doc.sum.due', 'Due — D-90 / D-60 / D-30'), value: t.due || 0 },
        { label: L('doc.sum.expired', 'Expired'), value: t.expired || 0 },
        { label: L('doc.sum.missing', 'Missing'), value: t.missing || 0 },
        { label: L('doc.sum.noExpiry', 'No expiry date'), value: t.noExpiry || 0 },
        { label: L('doc.sum.dateError', 'Date error'), value: t.dateError || 0 }
      ],
      sections: sections,
      followUps: followUps,
      approval: {
        preparedBy: preparedBy,
        preparedDate: generatedOn,
        reviewedBy: '',
        reviewedDate: '',
        statement: L('doc.statement', 'Only items marked Current are counted as held on file. Follow-ups stay open until a new document is recorded.')
      },
      footnotes: [
        L('doc.foot1', 'Status is calculated from the expiry date on each document record against {date} (R1–R8). A document recorded as issue date plus validity is marked "calculated".', { date: generatedOn }),
        L('doc.foot2', 'A status of Current means a document record with an in-date expiry exists for the required type. It does not confirm that the document is genuine or that its scope covers every material supplied.')
      ],
      footer: L('doc.disclaimer', E.DISCLAIMER),
      totals: pack.totals
    };
  };

  // Flattens a document to plain text — used for the wording check (R10) and tests.
  D.docText = function (doc) {
    var bits = [doc.title, doc.ref, doc.company, doc.subline];
    (doc.meta || []).forEach(function (m) { bits.push(m.label + ': ' + m.value); });
    (doc.summaryRows || []).forEach(function (r) { bits.push(r.label + ': ' + r.value); });
    (doc.sections || []).forEach(function (s) {
      bits.push(s.supplierName, s.supplierMeta, s.countsLine);
      (s.columns || []).forEach(function (c) { bits.push(c); });
      (s.rows || []).forEach(function (r) { (r.cells || []).forEach(function (c) { bits.push(String(c)); }); });
    });
    (doc.followUps || []).forEach(function (f) { bits.push(f); });
    if (doc.approval) {
      bits.push('Prepared by', doc.approval.preparedBy, doc.approval.preparedDate,
        'Reviewed by', doc.approval.reviewedBy, doc.approval.reviewedDate, doc.approval.statement);
    }
    (doc.footnotes || []).forEach(function (f) { bits.push(f); });
    bits.push(doc.footer);
    return bits.filter(function (b) { return b != null && b !== ''; }).join('\n');
  };

  root.CL = CL;
  CL.Docs = D;
})(typeof window !== 'undefined' ? window : this);

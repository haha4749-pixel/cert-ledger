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

  function fmtDate(iso) {
    if (!iso) return '—';
    return String(iso).slice(0, 10);
  }

  function expiryText(row) {
    if (!row.expiryDate) return '—';
    return row.expiryDate + (row.expirySource === 'calculated' ? ' (calculated)' : '');
  }

  function evidenceText(row) {
    if (!row.fileName && !row.fileLink) return '—';
    var bits = [];
    if (row.fileName) bits.push(row.fileName);
    if (row.fileLink) bits.push('link recorded');
    return bits.join(' · ');
  }

  D.auditPackDoc = function (pack, settings, opts) {
    opts = opts || {};
    settings = settings || {};
    var a = pack.audit || {};
    var t = pack.totals || {};
    var generatedOn = opts.generatedOn || pack.today || '';
    var preparedBy = opts.preparedBy != null ? opts.preparedBy : (settings.preparedBy || '');
    var company = opts.company != null ? opts.company : (settings.company || '[your company]');

    var sections = pack.sections.map(function (sec) {
      return {
        supplierName: sec.supplier.name || '',
        supplierMeta: [sec.supplier.category || '', sec.supplier.country || '', sec.supplier.contactName || '', sec.supplier.contactEmail || '']
          .filter(Boolean).join(' · '),
        countsLine: sec.counts.current + ' of ' + sec.counts.total + ' current' +
          (sec.counts.total - sec.counts.current ? ' · ' + (sec.counts.total - sec.counts.current) + ' to follow up' : ''),
        columns: ['Document type', 'Reference / issuer', 'Issued', 'Expires', 'Status', 'Evidence on file'],
        rows: sec.rows.map(function (r) {
          return {
            cells: [
              r.typeName,
              [r.reference, r.issuer].filter(Boolean).join(' / ') || '—',
              fmtDate(r.issuedOn),
              expiryText(r),
              E.statusText(r.status, r.daysLeft),
              evidenceText(r)
            ],
            status: r.status
          };
        })
      };
    });

    var followUps = pack.followUps.map(function (f) {
      return f.supplierName + ' — ' + f.docTypeName + ': ' + E.statusText(f.status, f.daysLeft) + '. ' + f.action;
    });

    return {
      kind: 'auditpack',
      title: 'Supplier Document Audit Pack',
      ref: 'AUD-' + (a.date ? String(a.date).replace(/-/g, '') : '') + (a.id ? '-' + String(a.id).slice(-4).toUpperCase() : ''),
      company: company,
      subline: 'Supplier document status as recorded on ' + generatedOn + '. Dates were entered by the user; file names and links only.',
      meta: [
        { label: 'Audit', value: a.name || 'Untitled audit' },
        { label: 'Audit type', value: a.kind || '' },
        { label: 'Customer / body', value: a.body || '—' },
        { label: 'Audit date', value: fmtDate(a.date) },
        { label: 'Suppliers in scope', value: String(pack.sections.length) },
        { label: 'Prepared by', value: preparedBy || '—' },
        { label: 'Generated', value: generatedOn },
        { label: 'Coverage', value: (t.current || 0) + ' of ' + (t.total || 0) + ' required items current (' + (t.coveragePct || 0) + '%)' }
      ],
      summaryRows: [
        { label: 'Required items in scope', value: t.total || 0 },
        { label: 'Current', value: t.current || 0 },
        { label: 'Due — D-90 / D-60 / D-30', value: t.due || 0 },
        { label: 'Expired', value: t.expired || 0 },
        { label: 'Missing', value: t.missing || 0 },
        { label: 'No expiry date', value: t.noExpiry || 0 },
        { label: 'Date error', value: t.dateError || 0 }
      ],
      sections: sections,
      followUps: followUps,
      approval: {
        preparedBy: preparedBy,
        preparedDate: generatedOn,
        reviewedBy: '',
        reviewedDate: '',
        statement: 'Only items marked Current are counted as held on file. Follow-ups stay open until a new document is recorded.'
      },
      footnotes: [
        'Status is calculated from the expiry date on each document record against ' + generatedOn + ' (R1–R8). A document recorded as issue date plus validity is marked "calculated".',
        'A status of Current means a document record with an in-date expiry exists for the required type. It does not confirm that the document is genuine or that its scope covers every material supplied.'
      ],
      footer: E.DISCLAIMER,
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

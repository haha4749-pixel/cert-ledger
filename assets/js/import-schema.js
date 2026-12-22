/*
 * CertLedger — CSV import schema for supplier documents (pure, no DOM).
 *
 * ctx = { suppliers: [{ id, name }], docTypes: [{ id, name, custom, defaultValidityMonths }], documents: [{ supplierId, typeId, reference }],
 *         today: 'YYYY-MM-DD', newId: fn(prefix) }
 * The same rules as the document form: real YYYY-MM-DD dates, validity 1–120 whole months,
 * an expiry date or an issue date, expiry not before issue.
 * 0040: like the form, a type the user added (Settings > Document types) with a default validity fills the
 * validity of a row that has an issue date, no expiry date and no validity of its own, so the expiry is
 * calculated (R5). The ten standard types are left as they are; a value in the file always wins.
 */
(function (root) {
  'use strict';
  var CL = root.CL || (root.CL = {});

  function norm(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' '); }

  /* an own type's default validity in whole months (1-120), else 0; CL.DocTypes decides what is own when it is loaded */
  function ownDefaultMonths(t) {
    if (!t) return 0;
    var DT = CL.DocTypes;
    var own = DT && DT.isOwn ? DT.isOwn(t) : !!t.custom;
    var n = own ? Number(t.defaultValidityMonths) : 0;
    return isFinite(n) && Math.floor(n) === n && n >= 1 && n <= 120 ? n : 0;
  }

  function documents(ctx) {
    ctx = ctx || {};
    var bySupplier = {}, byType = {}, typeById = {}, existing = {};
    (ctx.suppliers || []).forEach(function (s) { if (s.name) bySupplier[norm(s.name)] = s.id; });
    (ctx.docTypes || []).forEach(function (t) { if (t.name) byType[norm(t.name)] = t.id; if (t.id) { byType[norm(t.id)] = t.id; typeById[t.id] = t; } });
    /* months the row takes from its type, or 0 when the file already settles the expiry */
    function typeMonths(c) {
      if (!c || !c.issuedOn || c.expiresOn || (c.validityMonths != null && c.validityMonths !== '')) return 0;
      return ownDefaultMonths(typeById[c.type]);
    }
    (ctx.documents || []).forEach(function (d) {
      if (d.reference && d.status !== 'superseded') existing[d.supplierId + '\u0001' + d.typeId + '\u0001' + norm(d.reference)] = true;
    });
    return {
      name: 'documents',
      fields: [
        { key: 'supplier', label: 'Supplier', aliases: ['supplier name', 'vendor'], required: true, type: 'ref', resolve: function (v) { return bySupplier[norm(v)] || null; } },
        { key: 'type', label: 'Document type', aliases: ['type', 'document', 'doc type', 'certificate'], required: true, type: 'ref', resolve: function (v) { return byType[norm(v)] || null; } },
        { key: 'title', label: 'Title', aliases: ['document title', 'name'], max: 200 },
        { key: 'reference', label: 'Reference', aliases: ['ref', 'certificate number', 'number', 'reference number'], max: 120 },
        { key: 'issuer', label: 'Issuer', aliases: ['certification body', 'issued by', 'insurer'], max: 160 },
        { key: 'issuedOn', label: 'Issued on', aliases: ['issued', 'issue date', 'valid from'], type: 'date', notFuture: true },
        { key: 'expiresOn', label: 'Expires on', aliases: ['expires', 'expiry', 'expiry date', 'valid until', 'valid to'], type: 'date' },
        { key: 'validityMonths', label: 'Validity (months)', aliases: ['validity', 'validity months', 'months'], type: 'number', integer: true, min: 1, max: 120 },
        { key: 'scope', label: 'Scope', aliases: [], max: 300 },
        { key: 'fileName', label: 'File name', aliases: ['file'], max: 200 },
        { key: 'fileLink', label: 'File link', aliases: ['link', 'url'], type: 'url' },
        { key: 'notes', label: 'Notes', aliases: ['note', 'comment'], max: 500 }
      ],
      unique: [{
        fields: ['supplier', 'type', 'reference'], field: 'reference', requireAll: true,
        exists: function (c) { return !!existing[c.supplier + '\u0001' + c.type + '\u0001' + norm(c.reference)]; }
      }],
      check: function (c) {
        var out = [];
        if (!c.issuedOn && !c.expiresOn) out.push({ field: 'expiresOn', code: 'needDate' });
        if (c.issuedOn && c.expiresOn && c.expiresOn < c.issuedOn) out.push({ field: 'expiresOn', code: 'dateOrder', params: { other: c.issuedOn } });
        return out;
      },
      defaulted: function (c) { return typeMonths(c) > 0; },
      example: { supplier: 'Anatolia Spice Trading', type: 'GFSI food safety certificate', title: 'FSSC 22000 certificate', reference: 'FSSC-2026-0001', issuer: 'Example Certification', issuedOn: '2026-10-01', expiresOn: '2027-09-30', validityMonths: '', scope: '', fileName: '', fileLink: '', notes: '' },
      toRecord: function (c) {
        var tm = typeMonths(c);
        return {
          id: ctx.newId ? ctx.newId('doc') : 'doc_' + Math.random().toString(36).slice(2),
          supplierId: c.supplier, typeId: c.type, title: c.title || '', reference: c.reference || '', issuer: c.issuer || '',
          issuedOn: c.issuedOn || '', expiresOn: c.expiresOn || '', validityMonths: tm || (c.validityMonths == null ? '' : c.validityMonths),
          scope: c.scope || '', fileName: c.fileName || '', fileLink: c.fileLink || '', notes: c.notes || '', status: 'active'
        };
      }
    };
  }

  CL.ImportSchema = { documents: documents, ownDefaultMonths: ownDefaultMonths };
})(typeof window !== 'undefined' ? window : globalThis);

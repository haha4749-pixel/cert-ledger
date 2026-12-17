/*
 * Audit Pack Checklist Generator — free tool script. No network.
 * Builds a printable checklist: supplier × document type with Held / Expired / Missing boxes.
 */
(function () {
  'use strict';
  var out = document.getElementById('out');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var DEFAULT_TYPES = [
    ['GFSI food safety certificate', true],
    ['ISO 22000 certificate', false],
    ['Halal certificate', true],
    ['Kosher certificate', true],
    ['Organic certificate', false],
    ['Certificate of insurance (COI)', true],
    ['Specification sheet', true],
    ['Allergen declaration', true],
    ['Business registration / licence', true],
    ['Food-contact declaration', false]
  ];

  var TYPES = DEFAULT_TYPES.map(function (t) { return { name: t[0], on: t[1] }; });

  var EXAMPLE_SUPPLIERS = [
    'Andalusian Grove S.L.',
    'Anatolia Spice Trading',
    'Nordic Berry Cooperative',
    'ClearPack Packaging BV',
    'Alpine Dairy GmbH'
  ].join('\n');

  function renderTypes() {
    document.getElementById('chk-types').innerHTML = TYPES.map(function (t, i) {
      return '<label class="check" style="margin-bottom:5px"><input type="checkbox" class="chk-type" data-idx="' + i + '"' + (t.on ? ' checked' : '') + '><span>' + esc(t.name) + '</span></label>';
    }).join('');
  }

  function selectedTypes() {
    return Array.prototype.slice.call(document.querySelectorAll('.chk-type:checked')).map(function (el) {
      return TYPES[Number(el.getAttribute('data-idx'))].name;
    });
  }

  function today() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function generate() {
    var suppliers = document.getElementById('chk-suppliers').value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var types = selectedTypes();
    if (!suppliers.length) {
      out.innerHTML = '<div class="banner warn">List at least one supplier (one per line).</div>';
      return;
    }
    if (!types.length) {
      out.innerHTML = '<div class="banner warn">Tick at least one document type.</div>';
      return;
    }
    var kind = document.getElementById('chk-kind').value;
    var body = document.getElementById('chk-body').value.trim();
    var date = document.getElementById('chk-date').value.trim();
    var prep = document.getElementById('chk-prep').value.trim();

    var rows = '';
    suppliers.forEach(function (sup) {
      types.forEach(function (tp, ti) {
        rows += '<tr>' +
          (ti === 0 ? '<td rowspan="' + types.length + '" class="sup-cell"><b>' + esc(sup) + '</b></td>' : '') +
          '<td>' + esc(tp) + '</td>' +
          '<td class="box">☐</td><td class="box">☐</td><td class="box">☐</td><td class="note-cell"></td></tr>';
      });
    });

    out.innerHTML =
      '<div class="checklist-doc" id="checklist-doc">' +
      '<div class="chk-head"><div><div class="chk-company">' + esc(prep || 'Supplier document file') + '</div>' +
      '<h2>Supplier Document Audit Pack — Checklist</h2></div>' +
      '<div class="chk-ref"><b>' + esc(kind) + '</b><br>' + esc(date || today()) + '</div></div>' +
      '<div class="chk-meta">' +
      '<span><b>Audit:</b> ' + esc(kind) + '</span>' +
      '<span><b>Customer / body:</b> ' + esc(body || '—') + '</span>' +
      '<span><b>Audit date:</b> ' + esc(date || '—') + '</span>' +
      '<span><b>Prepared by:</b> ' + esc(prep || '—') + '</span>' +
      '<span><b>Scope:</b> ' + suppliers.length + ' suppliers × ' + types.length + ' document types = ' + (suppliers.length * types.length) + ' checks</span>' +
      '</div>' +
      '<div class="chk-table-wrap"><table class="chk-table"><thead><tr><th>Supplier</th><th>Document type</th><th class="boxcol">Held</th><th class="boxcol">Expired</th><th class="boxcol">Missing</th><th>Notes</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<div class="chk-foot">' +
      '<p>Mark one box per supplier and document type. Attach the document or note where it is filed. A missing or expired item goes on the follow-up list with the date the request was sent. If a document type does not apply to a supplier, write N/A in Notes.</p>' +
      '<div class="chk-sign"><div>Prepared by: ____________________  Date: __________</div><div>Reviewed by: ____________________  Date: __________</div></div>' +
      '<p class="chk-disc">This checklist records what you found. It does not verify that a document is genuine and is not regulatory advice.</p>' +
      '</div></div>' +
      '<div class="tool-card no-print" style="margin-top:16px"><h3>A checklist tells you what is missing today. CertLedger tells you before it goes missing.</h3>' +
      '<p class="small" style="color:var(--ink-2);margin:0 0 10px">Record each supplier document once, see the 30/60/90-day windows every week, and print the audit pack with every status already filled in.</p>' +
      '<div class="row"><a class="btn btn-primary" href="../app.html">Open the workspace</a>' +
      '<a class="btn" href="supplier-document-expiry-checker.html">Free expiry checker</a>' +
      '<button type="button" class="btn" id="chk-print-bottom">Print / save as PDF</button></div></div>';

    document.getElementById('chk-print-bottom').addEventListener('click', function () { window.print(); });
  }

  document.getElementById('chk-generate').addEventListener('click', generate);
  document.getElementById('chk-sample').addEventListener('click', function () {
    document.getElementById('chk-suppliers').value = EXAMPLE_SUPPLIERS;
    document.getElementById('chk-prep').value = document.getElementById('chk-prep').value || 'J. Park';
    document.getElementById('chk-body').value = document.getElementById('chk-body').value || 'Nordfood AB';
    document.getElementById('chk-date').value = document.getElementById('chk-date').value || '2027-01-14';
    renderTypes();
    generate();
  });
  document.getElementById('chk-add-type-btn').addEventListener('click', function () {
    var inp = document.getElementById('chk-add-type');
    var name = inp.value.trim();
    if (!name) return;
    TYPES.push({ name: name, on: true });
    inp.value = '';
    renderTypes();
  });
  document.getElementById('chk-print').addEventListener('click', function () { window.print(); });

  renderTypes();
  document.getElementById('chk-date').value = today();
})();

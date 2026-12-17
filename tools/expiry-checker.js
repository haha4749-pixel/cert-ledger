/*
 * Supplier Document Expiry Checker — free tool script.
 * Uses the same engine as the workspace (assets/js/engine.js). No network.
 */
(function () {
  'use strict';
  var E = window.CL.Engine;
  var out = document.getElementById('out');
  var paste = document.getElementById('paste');
  var refInput = document.getElementById('refdate');
  var sampleLoaded = false;
  var lastResult = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function today() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  // The date the list is checked against: today unless the visitor set another one.
  function refDate() {
    var v = refInput ? String(refInput.value || '').trim() : '';
    return E.parseISO(v) || today();
  }

  var BANDS = [
    { key: 'EXPIRED', label: 'Expired', cls: 'v-expired', note: 'the expiry date has passed — renewal requests for these usually go first' },
    { key: 'D30', label: 'Due in 0–30 days', cls: 'v-d30', note: 'send the renewal request now' },
    { key: 'D60', label: 'Due in 31–60 days', cls: 'v-d60', note: 'open the renewal request while there is lead time' },
    { key: 'D90', label: 'Due in 61–90 days', cls: 'v-d90', note: 'first nudge — the cheapest moment to act' },
    { key: 'LATER', label: 'Later than 90 days', cls: 'v-current', note: 'no action yet' }
  ];

  document.getElementById('sample').addEventListener('click', function () {
    var ref = refDate();
    if (refInput && !E.parseISO(String(refInput.value || '').trim())) refInput.value = ref;
    paste.value = E.exampleExpiryList(ref);
    sampleLoaded = true;
    run();
  });
  document.getElementById('run').addEventListener('click', run);
  document.getElementById('clear').addEventListener('click', function () {
    paste.value = '';
    sampleLoaded = false;
    lastResult = null;
    paste.focus();
    out.innerHTML = intro();
  });
  if (refInput) {
    if (!refInput.value) refInput.value = today();
    refInput.addEventListener('change', function () {
      if (lastResult) run();
    });
  }
  document.getElementById('use-today').addEventListener('click', function () {
    if (refInput) refInput.value = today();
    if (lastResult) run();
    else paste.focus();
  });

  function intro() {
    return '<div class="tool-card"><h3>What this checks</h3>' +
      '<ul class="small" style="margin:8px 0 0;padding-left:18px;color:var(--ink-2);display:grid;gap:5px">' +
      '<li>One row per document: supplier, document, expiry date</li>' +
      '<li>Sorts rows into expired, 0–30, 31–60, 61–90 days and later</li>' +
      '<li>Keeps unreadable or ambiguous dates in a separate "needs a date fix" list</li>' +
      '<li>Runs in this page — the text you paste is not sent anywhere</li></ul>' +
      '<p class="small muted" style="margin:10px 0 0">What it does not do: it does not verify a certificate, does not know which documents you require, and keeps no record. ' +
      'That is what the <a href="../app.html">workspace</a> is for.</p></div>';
  }

  function bandRows(key) {
    return lastResult.dated.filter(function (x) { return x.band === key; });
  }

  function asTable() {
    if (!lastResult) return '';
    var lines = ['Supplier\tDocument\tExpiry date\tDays'];
    lastResult.dated.forEach(function (x) {
      lines.push([x.supplier, x.document, x.date, E.expiryDayText(x.daysLeft)].join('\t'));
    });
    lastResult.needsFix.forEach(function (x) {
      lines.push([x.supplier, x.document, x.raw.trim().replace(/\t/g, ' '), 'needs a date fix'].join('\t'));
    });
    return lines.join('\n');
  }

  function copyTable(btn) {
    var text = asTable();
    function done(ok) {
      btn.textContent = ok ? 'Copied' : 'Select the list and copy it';
      setTimeout(function () { btn.textContent = 'Copy as a table'; }, 2500);
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else fallback();
  }

  function run() {
    var text = paste.value;
    if (!text.trim()) {
      lastResult = null;
      out.innerHTML = '<div class="banner warn">Paste at least one line first — or load the example to see how it works.</div>';
      return;
    }
    var ref = refDate();
    var r = E.parseExpiryList(text, ref);
    lastResult = r;
    var s = r.summary;

    var html = '';
    if (sampleLoaded) {
      html += '<div class="banner">Sample data loaded — these are made-up suppliers. Replace them with your own list whenever you are ready.</div>';
    }
    html += '<div class="verdict-box"><b>' + s.total + ' row' + (s.total === 1 ? '' : 's') + '.</b> ' +
      s.expired + ' expired · ' + s.d30 + ' due in 30 days · ' + s.d60 + ' due in 60 days · ' + s.d90 + ' due in 90 days · ' +
      s.later + ' later' + (s.needsFix ? ' · <b>' + s.needsFix + ' need a date fix</b>' : '') + '.' +
      '<div class="small muted" style="margin-top:4px">Checked against ' + esc(ref) + '. Change the date on the left to see the same list on a planned audit date.</div></div>';

    if (r.duplicates) {
      html += '<div class="banner">Duplicate lines were merged: ' + r.duplicates + ' (same supplier, document and date counted once).</div>';
    }

    var bandHtml = '';
    BANDS.forEach(function (b) {
      var rows = bandRows(b.key);
      if (!rows.length) return;
      bandHtml += '<div class="card" style="margin-bottom:12px"><div class="card-head"><h3 style="margin:0"><span class="chip ' + b.cls + '">' + esc(b.label) + '</span></h3>' +
        '<span class="small muted">' + rows.length + ' · ' + esc(b.note) + '</span></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap" style="border:0;border-radius:0"><table class="data">' +
        '<thead><tr><th>Supplier</th><th>Document</th><th>Expires</th><th>When</th></tr></thead><tbody>' +
        rows.map(function (x) {
          return '<tr><td>' + esc(x.supplier) + '</td><td>' + esc(x.document) + '</td><td class="mono">' + esc(x.date) + '</td>' +
            '<td>' + esc(E.expiryDayText(x.daysLeft)) + ' <span class="muted">(' + (x.daysLeft < 0 ? '−' + Math.abs(x.daysLeft) : x.daysLeft) + ')</span></td></tr>';
        }).join('') + '</tbody></table></div></div></div>';
    });

    if (!r.dated.length) {
      bandHtml = '<div class="tool-card"><h3>Nothing expires in the next 90 days</h3>' +
        '<p class="small" style="color:var(--ink-2);margin:0">Every row with a readable date is more than 90 days away. That is the point of checking early — come back after your next supplier review, or move the check date to your audit date.</p></div>';
    }

    var fixHtml = '';
    if (r.needsFix.length) {
      fixHtml = '<div class="card" style="margin-bottom:12px;border-color:#eed9b4"><div class="card-head"><h3 style="margin:0"><span class="chip v-d30">Needs a date fix</span></h3>' +
        '<span class="small muted">' + r.needsFix.length + ' row' + (r.needsFix.length === 1 ? '' : 's') + ' kept, not dropped</span></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap" style="border:0;border-radius:0"><table class="data">' +
        '<thead><tr><th>Line</th><th>Row as written</th><th>Why</th></tr></thead><tbody>' +
        r.needsFix.map(function (x) {
          return '<tr><td class="mono">' + x.lineNo + '</td><td class="mono" style="overflow-wrap:anywhere">' + esc(x.raw.trim()) + '</td><td>' + esc(x.hint) + '</td></tr>';
        }).join('') + '</tbody></table></div></div></div>';
    }

    html += bandHtml + fixHtml;
    html += '<div class="tool-card no-print" style="margin-top:6px"><h3>This list is a snapshot</h3>' +
      '<p class="small" style="color:var(--ink-2);margin:0 0 10px">CertLedger keeps it current, drafts the renewal request for each expiring document, and records who renewed what, when. ' +
      'Nothing is uploaded; the workspace stores its data in this browser.</p>' +
      '<div class="row"><a class="btn btn-primary" href="../app.html">Open the workspace</a>' +
      '<a class="btn" href="audit-pack-checklist.html">Audit pack checklist</a>' +
      '<button type="button" class="btn" id="copy-table">Copy as a table</button>' +
      '<button type="button" class="btn btn-ghost" id="print-list">Print this list</button></div></div>';

    html += '<p class="print-only">Supplier document expiry list checked against ' + esc(ref) + ', printed from the free CertLedger checker. ' +
      'It sorts the dates you entered; it does not verify that a document is genuine and is not regulatory advice.</p>';

    out.innerHTML = html;
    var copyBtn = document.getElementById('copy-table');
    if (copyBtn) copyBtn.addEventListener('click', function () { copyTable(copyBtn); });
    var printBtn = document.getElementById('print-list');
    if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
  }

  out.innerHTML = intro();
})();

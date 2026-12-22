/*
 * CertLedger — CSV import dialog with row-level recovery.
 *
 * Step 1: choose a .csv file or paste rows. Step 2: every row is checked on its own;
 * only the rows with problems are listed, each cell editable in place with the reason
 * next to it. Fix → "Check again" → "Import N valid rows". Rows can be skipped, and the
 * rows still wrong can be downloaded as a CSV with an Errors column. Nothing is sent anywhere.
 */
(function (root) {
  'use strict';
  var NS = root.CL || (root.CL = {});
  var C = NS.CsvImport, I = NS.I18n;
  var MAX_SHOWN = 200;

  function t(k, v) { return I ? I.t(k, v) : k; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var cur = null; /* { opts, session, el, step } */

  function label(f) {
    var k = 'field.' + cur.opts.schema.name + '.' + f.key;
    return I && I.has(k) ? t(k) : (I && I.has(k, 'en') ? I.t(k, null, 'en') : f.label);
  }
  function message(e) { return t('csv.err.' + e.code, e.params || {}); }

  function close() {
    if (!cur) return;
    document.removeEventListener('keydown', onKey, true);
    if (cur.el && cur.el.parentNode) cur.el.parentNode.removeChild(cur.el);
    var back = cur.returnFocus;
    cur = null;
    if (back && back.focus) try { back.focus(); } catch (e) { /* gone */ }
  }

  function onKey(e) { if (e.key === 'Escape' && cur) { e.stopPropagation(); close(); } }

  function shell(body, foot) {
    return '<div class="ci-dialog" role="dialog" aria-modal="true" aria-labelledby="ci-title">' +
      '<div class="ci-head"><h2 id="ci-title">' + esc(t(cur.opts.titleKey || 'csv.title')) + '</h2><span class="ci-spacer"></span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-ci="close">' + esc(t('csv.close')) + '</button></div>' +
      '<div class="ci-body">' + body + '</div>' +
      (foot ? '<div class="ci-foot">' + foot + '</div>' : '') + '</div>';
  }

  function renderInput(text) {
    var cols = cur.opts.schema.fields.map(function (f) { return '<code>' + esc(f.label) + '</code>' + (f.required ? ' *' : ''); }).join(', ');
    cur.step = 'input';
    cur.el.innerHTML = shell(
      '<p class="ci-muted">' + esc(t(cur.opts.introKey || 'csv.intro')) + '</p>' +
      '<p class="ci-small">' + esc(t('csv.columns')) + ' ' + cols + '</p>' +
      '<div class="ci-row"><label class="btn" for="ci-file">' + esc(t('csv.chooseFile')) + '</label>' +
      '<input type="file" id="ci-file" accept=".csv,.txt,text/csv" class="ci-hidden-file">' +
      '<button type="button" class="btn btn-ghost" data-ci="template">' + esc(t('csv.template')) + '</button>' +
      '<span class="ci-small ci-muted" id="ci-file-name"></span></div>' +
      '<label class="ci-field"><span>' + esc(t('csv.paste')) + '</span>' +
      '<textarea id="ci-text" rows="9" spellcheck="false">' + esc(text || '') + '</textarea></label>' +
      '<div id="ci-msg"></div>',
      '<button type="button" class="btn" data-ci="close">' + esc(t('csv.cancel')) + '</button>' +
      '<button type="button" class="btn btn-primary" data-ci="check">' + esc(t('csv.check')) + '</button>');
    var ta = cur.el.querySelector('#ci-text');
    if (ta) ta.focus();
  }

  function summaryHtml(sm) {
    return '<div class="ci-summary" id="ci-summary" aria-live="polite">' +
      '<span class="ci-pill">' + esc(t('csv.summary.total', { n: sm.total })) + '</span>' +
      '<span class="ci-pill ci-ok">' + esc(t('csv.summary.valid', { n: sm.valid })) + '</span>' +
      '<span class="ci-pill ' + (sm.invalid ? 'ci-bad' : '') + '">' + esc(t('csv.summary.invalid', { n: sm.invalid })) + '</span>' +
      (sm.skipped ? '<span class="ci-pill">' + esc(t('csv.summary.skipped', { n: sm.skipped })) + '</span>' : '') +
      '</div>';
  }

  function rowHtml(i) {
    var s = cur.session, row = s.rows[i];
    var cells = s.schema.fields.map(function (f) {
      var errs = C.rowErrorsFor(row, f.key);
      return '<td class="' + (errs.length ? 'ci-cell-bad' : '') + '">' +
        '<input type="text" data-ci-row="' + i + '" data-ci-key="' + esc(f.key) + '" value="' + esc(row.values[f.key]) + '"' +
        ' aria-label="' + esc(t('csv.cellLabel', { line: row.line, field: label(f) })) + '"' +
        (errs.length ? ' aria-invalid="true"' : '') + (row.skipped ? ' disabled' : '') + '>' +
        errs.map(function (e) { return '<div class="ci-err">' + esc(message(e)) + '</div>'; }).join('') + '</td>';
    }).join('');
    var status = row.skipped ? '<span class="ci-muted">' + esc(t('csv.skipped')) + '</span>'
      : (row.errors.length ? '<span class="ci-err">' + esc(t('csv.problems', { n: row.errors.length })) + '</span>'
        : '<span class="ci-fixed">&#10003; ' + esc(t('csv.fixed')) + '</span>');
    return '<tr data-ci-tr="' + i + '"><td class="ci-line">' + row.line + '</td><td class="ci-status">' + status + '</td>' + cells +
      '<td><label class="ci-skip"><input type="checkbox" data-ci-skip="' + i + '"' + (row.skipped ? ' checked' : '') + '> ' + esc(t('csv.skip')) + '</label></td></tr>';
  }

  function footReview(sm) {
    var cap = cur.opts.capacity == null ? Infinity : cur.opts.capacity;
    return '<button type="button" class="btn" data-ci="back">' + esc(t('csv.back')) + '</button>' +
      (sm.invalid ? '<button type="button" class="btn btn-ghost" data-ci="errors">' + esc(t('csv.downloadErrors')) + '</button>' : '') +
      '<span class="ci-spacer"></span>' +
      (sm.ready && sm.total ? '<button type="button" class="btn" data-ci="recheck">' + esc(t('csv.recheck')) + '</button>' : '') +
      (sm.ready ? '<button type="button" class="btn btn-primary" data-ci="import"' + (sm.valid ? '' : ' disabled') + '>' +
        esc(t('csv.importN', { n: sm.valid })) + '</button>' : '') +
      (sm.ready && sm.valid > cap ? '<div class="ci-small ci-warn-text ci-cap">' + esc(t('csv.overCapacity', { n: sm.valid, cap: cap })) + '</div>' : '');
  }

  function renderReview() {
    var s = cur.session, sm = C.summary(s);
    cur.step = 'review';
    var body = summaryHtml(sm);
    if (s.headerErrors.length) {
      body += '<div class="banner err ci-banner"><b>' + esc(t('csv.headerProblem')) + '</b><ul>' +
        s.headerErrors.map(function (e) { return '<li>' + esc(t('csv.head.' + e.code, e.params || {})) + '</li>'; }).join('') + '</ul></div>';
    }
    if (s.unknown.length) body += '<p class="ci-small ci-muted">' + esc(t('csv.unknownColumns', { cols: s.unknown.join(', ') })) + '</p>';
    if (!s.headerErrors.length && sm.defaulted) body += '<p class="ci-small ci-muted" id="ci-defaulted">' + esc(t('csv.defaultValidity', { n: sm.defaulted })) + '</p>';
    if (s.truncated) body += '<p class="ci-small ci-warn-text">' + esc(t('csv.truncated', { n: C.MAX_ROWS })) + '</p>';
    if (!s.headerErrors.length) {
      var idx = C.problemRows(s, true);
      if (!sm.total) body += '<p>' + esc(t('csv.noRows')) + '</p>';
      else if (!idx.length) body += '<div class="banner ci-banner ci-good">' + esc(t('csv.allValid', { n: sm.valid })) + '</div>';
      else {
        body += '<p class="ci-small">' + esc(t('csv.fixHint')) + '</p>' +
          '<div class="ci-table-wrap"><table class="ci-table"><thead><tr><th>' + esc(t('csv.line')) + '</th><th>' + esc(t('csv.status')) + '</th>' +
          s.schema.fields.map(function (f) { return '<th>' + esc(label(f)) + (f.required ? ' *' : '') + '</th>'; }).join('') +
          '<th></th></tr></thead><tbody>' + idx.slice(0, MAX_SHOWN).map(rowHtml).join('') + '</tbody></table></div>' +
          (idx.length > MAX_SHOWN ? '<p class="ci-small ci-muted">' + esc(t('csv.moreRows', { n: idx.length - MAX_SHOWN })) + '</p>' : '');
      }
    }
    cur.el.innerHTML = shell(body, footReview(sm));
  }

  function refreshRow(i) {
    var tr = cur.el.querySelector('[data-ci-tr="' + i + '"]');
    var active = document.activeElement, key = active && active.getAttribute && active.getAttribute('data-ci-key');
    var activeRow = active && active.getAttribute && active.getAttribute('data-ci-row');
    if (tr) tr.outerHTML = rowHtml(i);
    var sm = C.summary(cur.session);
    var sEl = cur.el.querySelector('#ci-summary');
    if (sEl) sEl.outerHTML = summaryHtml(sm);
    var foot = cur.el.querySelector('.ci-foot');
    if (foot) foot.innerHTML = footReview(sm);
    if (key && activeRow === String(i)) {
      var again = cur.el.querySelector('[data-ci-row="' + i + '"][data-ci-key="' + key + '"]');
      if (again) again.focus();
    }
  }

  function syncInputs() {
    Array.prototype.forEach.call(cur.el.querySelectorAll('[data-ci-row]'), function (inp) {
      var i = +inp.getAttribute('data-ci-row'), k = inp.getAttribute('data-ci-key');
      var row = cur.session.rows[i];
      if (row && row.values[k] !== inp.value.trim()) C.setCell(cur.session, i, k, inp.value);
    });
  }

  function check() {
    var ta = cur.el.querySelector('#ci-text');
    var text = ta ? ta.value : '';
    if (!text.trim()) { cur.el.querySelector('#ci-msg').innerHTML = '<div class="banner warn ci-banner">' + esc(t('csv.empty')) + '</div>'; return; }
    cur.text = text;
    var ctx = typeof cur.opts.ctx === 'function' ? cur.opts.ctx() : cur.opts.ctx;
    cur.session = C.createSession(text, cur.opts.schema, ctx);
    renderReview();
  }

  function doImport() {
    syncInputs();
    var recs = C.records(cur.session);
    if (!recs.length) return;
    var cap = cur.opts.capacity == null ? Infinity : cur.opts.capacity;
    if (recs.length > cap) { var lim = cur.opts.onLimit; close(); if (lim) lim(recs.length, cap); return; }
    var btn = cur.el.querySelector('[data-ci="import"]');
    if (btn) { btn.disabled = true; btn.textContent = t('csv.importing'); }
    var sm = C.summary(cur.session);
    var opts = cur.opts;
    Promise.resolve(opts.onImport(recs)).then(function () {
      close();
      if (opts.toast) opts.toast(sm.invalid ? t('csv.imported', { n: recs.length, left: sm.invalid }) : t('csv.importedAll', { n: recs.length }));
    }, function (err) {
      if (btn) { btn.disabled = false; btn.textContent = t('csv.importN', { n: recs.length }); }
      if (opts.toast) opts.toast(t('csv.importFailed', { msg: err && err.message ? err.message : String(err) }), true);
    });
  }

  function download(name, text) {
    if (cur.opts.download) { cur.opts.download(name, text); return; }
    var blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function onClick(e) {
    if (!cur) return;
    if (e.target === cur.el) { close(); return; }
    var b = e.target.closest('[data-ci]');
    if (!b) return;
    var act = b.getAttribute('data-ci');
    if (act === 'close') close();
    else if (act === 'check') check();
    else if (act === 'back') renderInput(cur.text);
    else if (act === 'recheck') { syncInputs(); C.validate(cur.session); cur.session.rows.forEach(function (r) { if (!r.errors.length) r.edited = false; }); renderReview(); }
    else if (act === 'import') doImport();
    else if (act === 'template') download((cur.opts.templateName || 'import-template') + '.csv', C.template(cur.opts.schema));
    else if (act === 'errors') { syncInputs(); download((cur.opts.templateName || 'import') + '-rows-to-fix.csv', C.errorReportCsv(cur.session, message)); }
  }

  function onChange(e) {
    if (!cur) return;
    var tgt = e.target;
    if (tgt.id === 'ci-file' && tgt.files && tgt.files[0]) {
      var f = tgt.files[0];
      var reader = new FileReader();
      reader.onload = function () {
        var ta = cur && cur.el.querySelector('#ci-text');
        if (ta) ta.value = String(reader.result || '');
        var nm = cur && cur.el.querySelector('#ci-file-name');
        if (nm) nm.textContent = f.name;
      };
      reader.readAsText(f);
      return;
    }
    if (tgt.hasAttribute('data-ci-skip')) {
      var si = +tgt.getAttribute('data-ci-skip');
      C.skipRow(cur.session, si, tgt.checked);
      refreshRow(si);
      return;
    }
    if (tgt.hasAttribute('data-ci-row')) {
      var i = +tgt.getAttribute('data-ci-row');
      C.setCell(cur.session, i, tgt.getAttribute('data-ci-key'), tgt.value);
      refreshRow(i);
    }
  }

  function open(opts) {
    close();
    var el = document.createElement('div');
    el.className = 'ci-backdrop';
    document.body.appendChild(el);
    cur = { opts: opts, session: null, el: el, step: 'input', text: '', returnFocus: document.activeElement };
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    document.addEventListener('keydown', onKey, true);
    renderInput('');
    return api;
  }

  /* test/automation hooks */
  function state() { return cur ? { step: cur.step, session: cur.session } : null; }

  var api = { open: open, close: close, state: state };
  NS.CsvImportUI = api;
})(typeof window !== 'undefined' ? window : globalThis);

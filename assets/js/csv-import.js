/*
 * CertLedger — CSV bulk import with row-level recovery (pure logic, no DOM, no network)
 *
 * parse → createSession(text, schema, ctx) → each row is validated on its own,
 * so a file with three bad lines out of two hundred is not rejected as a whole:
 * the bad rows are listed, fixed in place (setCell), checked again (validate)
 * and only rows without errors are turned into records (records).
 */
(function (root) {
  'use strict';
  var NS = root.CL || (root.CL = {});

  var MAX_TEXT = 500;
  var MAX_ROWS = 5000;

  function trim(v) { return String(v == null ? '' : v).replace(/^[\s\u00a0\ufeff]+|[\s\u00a0]+$/g, ''); }
  function norm(v) { return trim(v).toLowerCase().replace(/[\s_\-]+/g, ' '); }

  /* ------------------------------------------------------------- parsing */

  function detectDelimiter(firstLine) {
    var best = ',', bestCount = 0;
    [',', ';', '\t'].forEach(function (d) {
      var n = 0, q = false;
      for (var i = 0; i < firstLine.length; i++) {
        var c = firstLine[i];
        if (c === '"') q = !q;
        else if (c === d && !q) n++;
      }
      if (n > bestCount) { best = d; bestCount = n; }
    });
    return best;
  }

  /* RFC 4180-style: quoted fields, doubled quotes, CRLF/LF, newlines inside quotes. */
  function parse(text) {
    var src = String(text == null ? '' : text).replace(/^\ufeff/, '');
    var firstLine = src.split(/\r?\n/)[0] || '';
    var d = detectDelimiter(firstLine);
    var records = [], cells = [], cell = '', q = false, line = 1, startLine = 1, i, c;
    function endCell() { cells.push(cell); cell = ''; }
    function endRecord() {
      endCell();
      var blank = cells.every(function (x) { return trim(x) === ''; });
      if (!blank) records.push({ line: startLine, cells: cells });
      cells = [];
    }
    for (i = 0; i < src.length; i++) {
      c = src[i];
      if (q) {
        if (c === '"') {
          if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
        } else {
          if (c === '\n') line++;
          cell += c;
        }
        continue;
      }
      if (c === '"' && trim(cell) === '') { cell = ''; q = true; }
      else if (c === d) endCell();
      else if (c === '\r') { /* handled with \n */ }
      else if (c === '\n') { endRecord(); line++; startLine = line; }
      else cell += c;
    }
    if (cell !== '' || cells.length) endRecord();
    var header = records.length ? records[0].cells.map(trim) : [];
    return { delimiter: d, header: header, rows: records.slice(1), unclosedQuote: q };
  }

  /* -------------------------------------------------------------- header */

  function mapHeader(header, schema) {
    var map = {}, unknown = [], used = {};
    header.forEach(function (h, idx) {
      var n = norm(h);
      if (!n) return;
      var f = schema.fields.filter(function (fd) {
        if (used[fd.key]) return false;
        var names = [fd.key, fd.label].concat(fd.aliases || []).map(norm);
        return names.indexOf(n) !== -1;
      })[0];
      if (f) { map[f.key] = idx; used[f.key] = true; } else unknown.push(h);
    });
    var missing = schema.fields.filter(function (f) { return f.required && map[f.key] == null; }).map(function (f) { return f.key; });
    return { map: map, unknown: unknown, missing: missing };
  }

  /* ---------------------------------------------------------- field types */

  function isoDate(v) {
    var m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(trim(v));
    if (!m) return null;
    var y = +m[1], mo = +m[2], da = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, da));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== da) return null;
    return y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (da < 10 ? '0' : '') + da;
  }

  function checkField(f, raw, ctx) {
    var v = trim(raw);
    if (v === '') {
      if (f.required) return { error: { field: f.key, code: 'required' } };
      return { value: f.type === 'list' ? [] : (f.type === 'number' ? null : '') };
    }
    switch (f.type) {
      case 'date': {
        var d = isoDate(v);
        if (!d) return { error: { field: f.key, code: 'date', params: { value: v } } };
        if (f.notFuture && ctx && ctx.today && d > ctx.today) return { error: { field: f.key, code: 'future', params: { value: d } } };
        return { value: d };
      }
      case 'number': {
        var s = v.replace(/,/g, '');
        if (!/^-?\d+(\.\d+)?$/.test(s)) return { error: { field: f.key, code: 'number', params: { value: v } } };
        var n = Number(s);
        if (f.integer && Math.floor(n) !== n) return { error: { field: f.key, code: 'integer', params: { value: v } } };
        if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) return { error: { field: f.key, code: 'range', params: { value: v, min: f.min, max: f.max } } };
        return { value: n };
      }
      case 'enum': {
        var hit = (f.options || []).filter(function (o) { return norm(o) === norm(v); })[0];
        if (hit == null) return { error: { field: f.key, code: 'enum', params: { value: v, options: (f.options || []).join(', ') } } };
        return { value: hit };
      }
      case 'list': {
        var parts = v.split(/[;|]/).map(trim).filter(Boolean), out = [], bad = [];
        parts.forEach(function (p) {
          var r = f.resolve ? f.resolve(p, ctx) : p;
          if (r == null) bad.push(p); else if (out.indexOf(r) === -1) out.push(r);
        });
        if (bad.length) return { error: { field: f.key, code: 'list', params: { value: bad.join(', ') } } };
        return { value: out };
      }
      case 'ref': {
        var id = f.resolve ? f.resolve(v, ctx) : null;
        if (id == null) return { error: { field: f.key, code: 'ref', params: { value: v } } };
        return { value: id };
      }
      case 'url': {
        if (!/^https?:\/\/\S+$/i.test(v)) return { error: { field: f.key, code: 'url', params: { value: v } } };
        return { value: v };
      }
      default: {
        var max = f.max || MAX_TEXT;
        if (v.length > max) return { error: { field: f.key, code: 'tooLong', params: { max: max } } };
        return { value: v };
      }
    }
  }

  /* ------------------------------------------------------------- session */

  function createSession(text, schema, ctx) {
    var parsed = parse(text);
    var head = mapHeader(parsed.header, schema);
    var s = {
      schema: schema, ctx: ctx || {},
      header: parsed.header, map: head.map, unknown: head.unknown, missing: head.missing,
      headerErrors: [], rows: [], truncated: false
    };
    if (!parsed.header.length) s.headerErrors.push({ code: 'empty' });
    head.missing.forEach(function (k) { s.headerErrors.push({ code: 'missingColumn', params: { column: fieldLabel(schema, k) } }); });
    if (parsed.unclosedQuote) s.headerErrors.push({ code: 'unclosedQuote' });
    var rows = parsed.rows;
    if (rows.length > MAX_ROWS) { rows = rows.slice(0, MAX_ROWS); s.truncated = true; }
    s.rows = rows.map(function (r) {
      var values = {};
      schema.fields.forEach(function (f) {
        var idx = head.map[f.key];
        values[f.key] = idx == null ? '' : trim(r.cells[idx]);
      });
      return { line: r.line, values: values, clean: null, errors: [], skipped: false, edited: false };
    });
    validate(s);
    return s;
  }

  function fieldLabel(schema, key) {
    var f = schema.fields.filter(function (x) { return x.key === key; })[0];
    return f ? f.label : key;
  }

  function uniqueKey(u, clean) {
    var parts = u.fields.map(function (k) { return norm(clean[k]); });
    if (parts.every(function (p) { return p === ''; })) return null;
    if (u.requireAll && parts.some(function (p) { return p === ''; })) return null;
    return parts.join('\u0001');
  }

  function validate(s) {
    var schema = s.schema, ctx = s.ctx;
    s.rows.forEach(function (row) {
      var errors = [], clean = {};
      schema.fields.forEach(function (f) {
        var r = checkField(f, row.values[f.key], ctx);
        if (r.error) errors.push(r.error); else clean[f.key] = r.value;
      });
      if (!errors.length && schema.check) {
        (schema.check(clean, ctx) || []).forEach(function (e) { errors.push(e); });
      }
      row.errors = errors;
      row.clean = errors.length ? null : clean;
    });
    /* duplicates: inside the file (first occurrence wins) and against records already in the workspace */
    (schema.unique || []).forEach(function (u) {
      var seen = {};
      s.rows.forEach(function (row) {
        if (!row.clean || row.skipped) return;
        var k = uniqueKey(u, row.clean);
        if (k == null) return;
        var field = u.field || u.fields[0];
        if (u.exists && u.exists(row.clean, ctx)) {
          row.errors.push({ field: field, code: 'duplicateExisting', params: { value: row.values[field] } });
          row.clean = null;
        } else if (seen[k] != null) {
          row.errors.push({ field: field, code: 'duplicateFile', params: { value: row.values[field], line: seen[k] } });
          row.clean = null;
        } else seen[k] = row.line;
      });
    });
    return s;
  }

  function setCell(s, index, key, value) {
    var row = s.rows[index];
    if (!row || !(key in row.values)) return null;
    row.values[key] = trim(value);
    row.edited = true;
    validate(s);
    return row;
  }

  function skipRow(s, index, skipped) {
    var row = s.rows[index];
    if (!row) return null;
    row.skipped = !!skipped;
    validate(s);
    return row;
  }

  function summary(s) {
    var out = { total: s.rows.length, valid: 0, invalid: 0, skipped: 0, fixed: 0, defaulted: 0 };
    var dflt = s.schema && s.schema.defaulted;
    s.rows.forEach(function (r) {
      if (r.skipped) out.skipped++;
      else if (r.errors.length) out.invalid++;
      else {
        out.valid++; if (r.edited) out.fixed++;
        /* valid rows the schema fills from elsewhere (CertLedger: an own type's default validity) */
        if (dflt && r.clean && dflt(r.clean, s.ctx)) out.defaulted++;
      }
    });
    out.ready = !s.headerErrors.length;
    return out;
  }

  /* indexes of rows still needing attention (or edited this round, so they stay visible) */
  function problemRows(s, keepEdited) {
    var out = [];
    s.rows.forEach(function (r, i) {
      if (r.errors.length || (keepEdited && r.edited) || r.skipped) out.push(i);
    });
    return out;
  }

  function records(s) {
    if (s.headerErrors.length) return [];
    return s.rows.filter(function (r) { return !r.skipped && !r.errors.length && r.clean; })
      .map(function (r) { return s.schema.toRecord(r.clean, s.ctx); });
  }

  function csvCell(v) {
    var t = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(t)) t = "'" + t;
    return /[",\r\n;]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }

  /* rows that are still wrong, as a CSV the user can fix in a spreadsheet and import again */
  function errorReportCsv(s, message) {
    var keys = s.schema.fields.map(function (f) { return f.key; });
    var lines = [['Line'].concat(s.schema.fields.map(function (f) { return f.label; }), ['Errors']).map(csvCell).join(',')];
    s.rows.forEach(function (r) {
      if (!r.errors.length || r.skipped) return;
      var msg = r.errors.map(function (e) { return fieldLabel(s.schema, e.field) + ': ' + (message ? message(e) : e.code); }).join(' | ');
      lines.push([r.line].concat(keys.map(function (k) { return r.values[k]; }), [msg]).map(csvCell).join(','));
    });
    return lines.join('\r\n');
  }

  function template(schema) {
    return schema.fields.map(function (f) { return csvCell(f.label); }).join(',') + '\r\n' +
      (schema.example ? schema.fields.map(function (f) { return csvCell(schema.example[f.key] || ''); }).join(',') + '\r\n' : '');
  }

  function rowErrorsFor(row, key) { return row.errors.filter(function (e) { return e.field === key; }); }

  NS.CsvImport = {
    MAX_ROWS: MAX_ROWS,
    parse: parse,
    detectDelimiter: detectDelimiter,
    mapHeader: mapHeader,
    isoDate: isoDate,
    checkField: checkField,
    createSession: createSession,
    validate: validate,
    setCell: setCell,
    skipRow: skipRow,
    summary: summary,
    problemRows: problemRows,
    records: records,
    errorReportCsv: errorReportCsv,
    template: template,
    fieldLabel: fieldLabel,
    rowErrorsFor: rowErrorsFor,
    norm: norm
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = NS.CsvImport;
})(typeof window !== 'undefined' ? window : globalThis);

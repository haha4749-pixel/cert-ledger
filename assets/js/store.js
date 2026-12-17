/*
 * CertLedger — browser storage
 *
 * IndexedDB, one database per browser profile. Nothing leaves the machine:
 * there is no fetch(), no sync and no analytics call in this file.
 *
 * Stores: suppliers, docTypes, documents, requirements, audits, log, settings
 */
(function (root) {
  'use strict';
  var CL = root.CL || (root.CL = {});
  var S = {};

  var DB_NAME = 'certledger';
  var DB_VERSION = 1;
  var STORES = ['suppliers', 'docTypes', 'documents', 'requirements', 'audits', 'log', 'settings'];
  var DATA_STORES = ['suppliers', 'docTypes', 'documents', 'requirements', 'audits', 'log'];
  var memory = null; // fallback when IndexedDB is unavailable
  var dbPromise = null;

  function hasIdb() {
    try { return typeof indexedDB !== 'undefined' && indexedDB !== null; } catch (e) { return false; }
  }

  function open() {
    if (!hasIdb()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        STORES.forEach(function (name) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: name === 'settings' ? 'key' : 'id' });
          }
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function mem() {
    if (!memory) {
      memory = {};
      STORES.forEach(function (s) { memory[s] = {}; });
    }
    return memory;
  }

  function tx(store, mode) {
    return open().then(function (db) {
      if (!db) return null;
      return db.transaction(store, mode).objectStore(store);
    });
  }

  function reqToPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  S.STORES = STORES.slice();
  S.DATA_STORES = DATA_STORES.slice();
  S.available = hasIdb;

  S.getAll = function (store) {
    return tx(store, 'readonly').then(function (os) {
      if (!os) return Object.keys(mem()[store]).map(function (k) { return mem()[store][k]; });
      return reqToPromise(os.getAll());
    });
  };

  S.get = function (store, id) {
    return tx(store, 'readonly').then(function (os) {
      if (!os) return mem()[store][id] || null;
      return reqToPromise(os.get(id));
    });
  };

  S.put = function (store, obj) {
    return tx(store, 'readwrite').then(function (os) {
      if (!os) { mem()[store][obj.id || obj.key] = obj; return obj; }
      return reqToPromise(os.put(obj)).then(function () { return obj; });
    });
  };

  S.putMany = function (store, list) {
    return open().then(function (db) {
      if (!db) { (list || []).forEach(function (o) { mem()[store][o.id || o.key] = o; }); return list; }
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, 'readwrite');
        var os = t.objectStore(store);
        (list || []).forEach(function (o) { os.put(o); });
        t.oncomplete = function () { resolve(list); };
        t.onerror = function () { reject(t.error); };
      });
    });
  };

  S.del = function (store, id) {
    return tx(store, 'readwrite').then(function (os) {
      if (!os) { delete mem()[store][id]; return true; }
      return reqToPromise(os.delete(id)).then(function () { return true; });
    });
  };

  S.clearStore = function (store) {
    return tx(store, 'readwrite').then(function (os) {
      if (!os) { mem()[store] = {}; return true; }
      return reqToPromise(os.clear()).then(function () { return true; });
    });
  };

  S.clearAll = function () {
    return Promise.all(STORES.map(function (s) { return S.clearStore(s); }));
  };

  /* ---------- settings: one record ---------- */

  S.getSettings = function () {
    return S.get('settings', 'app').then(function (row) {
      return row || {
        key: 'app', company: '', preparedBy: '', plan: 'Free',
        startedAt: new Date().toISOString(), demoLoaded: false
      };
    });
  };

  S.saveSettings = function (settings) {
    settings.key = 'app';
    return S.put('settings', settings);
  };

  /* ---------- audit log ---------- */

  S.logEntry = function (action, entity, entityLabel, detail, actor) {
    var row = {
      id: 'log_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
      at: new Date().toISOString(),
      actor: actor || 'workspace',
      action: action,
      entity: entity,
      entityLabel: entityLabel || '',
      detail: detail || ''
    };
    return S.put('log', row).then(function () { return row; });
  };

  /* ---------- backup ---------- */

  S.exportAll = function () {
    var data = {};
    return Promise.all(STORES.map(function (s) {
      return S.getAll(s).then(function (rows) { data[s] = rows; });
    })).then(function () {
      return {
        app: 'CertLedger',
        schema: 1,
        engine: (CL.Engine && CL.Engine.VERSION) || '',
        exportedAt: new Date().toISOString(),
        counts: {
          suppliers: (data.suppliers || []).length,
          docTypes: (data.docTypes || []).length,
          documents: (data.documents || []).length,
          requirements: (data.requirements || []).length,
          audits: (data.audits || []).length,
          log: (data.log || []).length
        },
        data: data
      };
    });
  };

  S.importAll = function (backup, mode) {
    var data = (backup && backup.data) || {};
    var replace = mode !== 'merge';
    return (replace ? Promise.all(DATA_STORES.map(function (s) { return S.clearStore(s); })) : Promise.resolve())
      .then(function () {
        return DATA_STORES.reduce(function (p, s) {
          var rows = Array.isArray(data[s]) ? data[s] : [];
          return p.then(function () { return rows.length ? S.putMany(s, rows) : null; });
        }, Promise.resolve());
      })
      .then(function () {
        if (Array.isArray(data.settings) && data.settings.length) return S.putMany('settings', data.settings);
        return null;
      });
  };

  S.loadSample = function (dataset) {
    return S.clearAll().then(function () {
      var order = ['suppliers', 'docTypes', 'documents', 'requirements', 'audits', 'log'];
      return order.reduce(function (p, store) {
        var rows = dataset[store] || [];
        return p.then(function () { return rows.length ? S.putMany(store, rows) : null; });
      }, Promise.resolve());
    }).then(function () {
      if (dataset.settings) return S.put('settings', dataset.settings);
      return null;
    });
  };

  S.download = function (filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 400);
  };

  S.newId = function (prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  };

  root.CL = CL;
  CL.Store = S;
})(typeof window !== 'undefined' ? window : this);

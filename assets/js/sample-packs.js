/*
 * CertLedger — industry sample packs (fictional data)
 *
 * One click opens a workspace that looks like the reviewer's own trade. The
 * importer pack is the original sample. The other packs are built relative to
 * the day they are loaded, so the D-30 / D-60 / expired / missing states are
 * always visible, whatever the date. No real company, supplier or person is
 * represented; e-mail addresses use the reserved .example domain.
 */
(function (root) {
  'use strict';
  var CL = root.CL || (root.CL = {});

  function addDays(iso, n) {
    var p = String(iso).split('-').map(Number);
    var t = Date.UTC(p[0], p[1] - 1, p[2]) + n * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }
  function localToday() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  /* Document types are the same definitions as the original sample, so a reviewer sees the same names in every pack. */
  function types(ids) {
    var all = CL.Sample.build().docTypes;
    return ids.map(function (id) {
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      throw new Error('unknown document type ' + id);
    });
  }

  /* d(id, supplier, type, title, expires-in-days or null for "no expiry date", extra) */
  function maker(today) {
    return function (id, supplierId, typeId, title, days, o) {
      o = o || {};
      var exp = days == null ? '' : addDays(today, days);
      return {
        id: id, supplierId: supplierId, typeId: typeId, title: title,
        reference: o.reference || '', issuer: o.issuer || '',
        issuedOn: o.issuedOn || (days == null ? addDays(today, -200) : addDays(today, days - 365)),
        expiresOn: exp, validityMonths: '', scope: o.scope || '', fileName: o.fileName || '', fileLink: '',
        status: 'active', notes: o.notes || ''
      };
    };
  }
  function reqs(prefix, pairs) {
    return pairs.map(function (p, i) { return { id: prefix + '_req_' + String(i + 1).padStart(2, '0'), supplierId: p[0], typeId: p[1] }; });
  }

  function bakery(today) {
    var d = maker(today);
    return {
      company: 'Brightloaf Bakeries Ltd.', preparedBy: 'R. Hughes',
      suppliers: [
        { id: 'bk_mill', name: 'Westfield Flour Mills', category: 'Ingredient', country: 'United Kingdom', contactName: 'Tom Ellis', contactEmail: 'qa@westfieldmills.example', notes: 'Bread flour, wholemeal flour. Bulk tanker.' },
        { id: 'bk_egg', name: 'Hillside Egg Products', category: 'Ingredient', country: 'United Kingdom', contactName: 'Sara Patel', contactEmail: 'technical@hillsideegg.example', notes: 'Pasteurised liquid whole egg.' },
        { id: 'bk_seed', name: 'Golden Seed Traders', category: 'Ingredient', country: 'Türkiye', contactName: 'Deniz Aydın', contactEmail: 'docs@goldenseed.example', notes: 'Hulled sesame, sunflower seeds. Sesame is an allergen on our lines.' },
        { id: 'bk_film', name: 'FlexiWrap Films', category: 'Packaging', country: 'Poland', contactName: 'Marek Nowak', contactEmail: 'quality@flexiwrap.example', notes: 'Printed bread bags and flow-wrap film.' }
      ],
      docTypes: types(['dt_gfsi', 'dt_spec', 'dt_allergen', 'dt_coi', 'dt_organic', 'dt_foodcontact']),
      documents: [
        d('bk_d01', 'bk_mill', 'dt_gfsi', 'BRCGS Food Safety certificate', 210, { reference: 'BRC-UK-70412', issuer: 'Fictional Cert Body Ltd', scope: 'Milling of wheat flour' }),
        d('bk_d02', 'bk_mill', 'dt_spec', 'Bread flour specification v6', 24, { notes: 'Annual re-sign due; protein and DON limits changed last year.' }),
        d('bk_d03', 'bk_mill', 'dt_allergen', 'Allergen declaration', -12),
        d('bk_d04', 'bk_mill', 'dt_coi', 'Product liability insurance', 300),
        d('bk_d05', 'bk_egg', 'dt_gfsi', 'BRCGS Food Safety certificate', 55, { reference: 'BRC-UK-66310' }),
        d('bk_d06', 'bk_egg', 'dt_spec', 'Liquid whole egg specification', 160),
        d('bk_d07', 'bk_seed', 'dt_gfsi', 'FSSC 22000 certificate', 140, { reference: 'FSSC-TR-2291' }),
        d('bk_d08', 'bk_seed', 'dt_allergen', 'Allergen declaration — sesame', 85),
        d('bk_d09', 'bk_seed', 'dt_spec', 'Hulled sesame specification', -40, { notes: 'Supplier sent a new draft; not signed yet.' }),
        d('bk_d10', 'bk_film', 'dt_foodcontact', 'Declaration of compliance — printed PE film', 190),
        d('bk_d11', 'bk_film', 'dt_spec', 'Bread bag specification', null, { notes: 'No expiry printed; review yearly.' }),
        d('bk_d12', 'bk_film', 'dt_coi', 'Product liability insurance', 75)
      ],
      requirements: reqs('bk', [
        ['bk_mill', 'dt_gfsi'], ['bk_mill', 'dt_spec'], ['bk_mill', 'dt_allergen'], ['bk_mill', 'dt_coi'],
        ['bk_egg', 'dt_gfsi'], ['bk_egg', 'dt_spec'], ['bk_egg', 'dt_coi'],
        ['bk_seed', 'dt_gfsi'], ['bk_seed', 'dt_allergen'], ['bk_seed', 'dt_spec'], ['bk_seed', 'dt_organic'],
        ['bk_film', 'dt_foodcontact'], ['bk_film', 'dt_spec'], ['bk_film', 'dt_coi']
      ]),
      audit: { name: 'Retailer technical audit — bakery line', kind: 'Customer audit', body: 'Fictional Retail Group', days: 35 }
    };
  }

  function dairy(today) {
    var d = maker(today);
    return {
      company: 'Meadowbrook Creamery', preparedBy: 'E. Lindqvist',
      suppliers: [
        { id: 'dy_milk', name: 'Valley Milk Cooperative', category: 'Ingredient', country: 'Sweden', contactName: 'Johan Berg', contactEmail: 'quality@valleymilk.example', notes: 'Raw milk collection, 38 farms.' },
        { id: 'dy_culture', name: 'CultureLab Starters A/S', category: 'Ingredient', country: 'Denmark', contactName: 'Mette Holm', contactEmail: 'regulatory@culturelab.example', notes: 'Yoghurt and cheese starter cultures.' },
        { id: 'dy_cups', name: 'Nordform Cups AB', category: 'Packaging', country: 'Sweden', contactName: 'Oskar Lund', contactEmail: 'qa@nordformcups.example', notes: 'PP yoghurt cups and foil lids.' }
      ],
      docTypes: types(['dt_gfsi', 'dt_spec', 'dt_allergen', 'dt_coi', 'dt_halal', 'dt_kosher', 'dt_foodcontact']),
      documents: [
        d('dy_d01', 'dy_milk', 'dt_gfsi', 'FSSC 22000 certificate', 18, { reference: 'FSSC-SE-1044', notes: 'Recertification audit booked; certificate not yet reissued.' }),
        d('dy_d02', 'dy_milk', 'dt_spec', 'Raw milk specification', 250),
        d('dy_d03', 'dy_culture', 'dt_gfsi', 'FSSC 22000 certificate', 320),
        d('dy_d04', 'dy_culture', 'dt_halal', 'Halal certificate', 50, { scope: 'Starter cultures, freeze-dried' }),
        d('dy_d05', 'dy_culture', 'dt_kosher', 'Kosher certificate', -5),
        d('dy_d06', 'dy_culture', 'dt_allergen', 'Allergen declaration', 130),
        d('dy_d07', 'dy_cups', 'dt_foodcontact', 'Declaration of compliance — PP cups', 88),
        d('dy_d08', 'dy_cups', 'dt_coi', 'Product liability insurance', 200)
      ],
      requirements: reqs('dy', [
        ['dy_milk', 'dt_gfsi'], ['dy_milk', 'dt_spec'], ['dy_milk', 'dt_coi'],
        ['dy_culture', 'dt_gfsi'], ['dy_culture', 'dt_halal'], ['dy_culture', 'dt_kosher'], ['dy_culture', 'dt_allergen'], ['dy_culture', 'dt_spec'],
        ['dy_cups', 'dt_foodcontact'], ['dy_cups', 'dt_coi'], ['dy_cups', 'dt_gfsi']
      ]),
      audit: { name: 'FSSC 22000 surveillance — supplier document review', kind: 'Certification audit', body: 'FSSC 22000', days: 42 }
    };
  }

  function beverage(today) {
    var d = maker(today);
    return {
      company: 'Clearspring Beverages Ltd.', preparedBy: 'N. Okafor',
      suppliers: [
        { id: 'bv_juice', name: 'Citrus Valley Coop', category: 'Ingredient', country: 'Spain', contactName: 'Pablo Ruiz', contactEmail: 'calidad@citrusvalley.example', notes: 'Orange and lemon concentrate.' },
        { id: 'bv_flavour', name: 'Aroma House Flavours', category: 'Ingredient', country: 'Germany', contactName: 'Lena Vogel', contactEmail: 'regulatory@aromahouse.example', notes: 'Natural flavourings.' },
        { id: 'bv_co2', name: 'PureGas CO2 Supply', category: 'Ingredient', country: 'United Kingdom', contactName: 'Gary Shaw', contactEmail: 'quality@puregas.example', notes: 'Beverage-grade CO2, bulk.' },
        { id: 'bv_pet', name: 'PrimePET Preforms', category: 'Packaging', country: 'Netherlands', contactName: 'Sanne Visser', contactEmail: 'qa@primepet.example', notes: 'PET preforms and closures.' }
      ],
      docTypes: types(['dt_gfsi', 'dt_spec', 'dt_allergen', 'dt_coi', 'dt_organic', 'dt_kosher', 'dt_halal', 'dt_foodcontact']),
      documents: [
        d('bv_d01', 'bv_juice', 'dt_gfsi', 'IFS Food certificate', 175, { reference: 'IFS-ES-30871' }),
        d('bv_d02', 'bv_juice', 'dt_organic', 'Organic certificate', 27),
        d('bv_d03', 'bv_juice', 'dt_spec', 'Orange concentrate 65 °Bx specification', 230),
        d('bv_d04', 'bv_flavour', 'dt_allergen', 'Allergen declaration', 150),
        d('bv_d05', 'bv_flavour', 'dt_halal', 'Halal certificate', -20),
        d('bv_d06', 'bv_flavour', 'dt_spec', 'Natural orange flavour specification', 65),
        d('bv_d07', 'bv_co2', 'dt_gfsi', 'FSSC 22000 certificate', 290),
        d('bv_d08', 'bv_co2', 'dt_spec', 'Beverage-grade CO2 specification (ISBT)', null),
        d('bv_d09', 'bv_pet', 'dt_foodcontact', 'Declaration of compliance — PET preforms', 45),
        d('bv_d10', 'bv_pet', 'dt_coi', 'Product liability insurance', 310)
      ],
      requirements: reqs('bv', [
        ['bv_juice', 'dt_gfsi'], ['bv_juice', 'dt_organic'], ['bv_juice', 'dt_spec'], ['bv_juice', 'dt_kosher'],
        ['bv_flavour', 'dt_allergen'], ['bv_flavour', 'dt_halal'], ['bv_flavour', 'dt_spec'],
        ['bv_co2', 'dt_gfsi'], ['bv_co2', 'dt_spec'], ['bv_co2', 'dt_coi'],
        ['bv_pet', 'dt_foodcontact'], ['bv_pet', 'dt_coi']
      ]),
      audit: { name: 'Customer audit — private-label soft drinks', kind: 'Customer audit', body: 'Fictional Grocer plc', days: 28 }
    };
  }

  var PACKS = [
    { id: 'importer', label: 'Food importer', blurb: '8 suppliers, 36 documents: every status, a date error and a superseded certificate.' },
    { id: 'bakery', label: 'Bakery and snacks', blurb: 'Flour mill, egg, sesame and film suppliers: a spec due in 24 days and an expired allergen declaration.', build: bakery },
    { id: 'dairy', label: 'Dairy processor', blurb: 'Milk co-op, cultures, cups: a GFSI certificate inside 30 days and a lapsed kosher certificate.', build: dairy },
    { id: 'beverage', label: 'Beverages', blurb: 'Concentrate, flavour, CO2 and PET: organic and halal renewals before a customer audit.', build: beverage }
  ];
  function find(id) {
    for (var i = 0; i < PACKS.length; i++) if (PACKS[i].id === id) return PACKS[i];
    return null;
  }

  CL.SamplePacks = {
    list: function () { return PACKS.map(function (p) { return { id: p.id, label: p.label, blurb: p.blurb }; }); },
    has: function (id) { return !!find(id); },
    addDays: addDays,
    /* today: 'YYYY-MM-DD' (defaults to the local date). */
    build: function (id, today) {
      var pack = find(id) || PACKS[0];
      if (pack.id === 'importer') {
        var w = CL.Sample.build();
        w.settings.samplePack = 'importer';
        return w;
      }
      today = today || localToday();
      var x = pack.build(today);
      var audit = {
        id: id + '_audit', name: x.audit.name, kind: x.audit.kind, body: x.audit.body,
        date: addDays(today, x.audit.days), supplierIds: x.suppliers.map(function (s) { return s.id; }), typeIds: [],
        notes: 'Sample audit (fictional). All suppliers in the pack are in scope.'
      };
      return {
        suppliers: x.suppliers,
        docTypes: x.docTypes,
        documents: x.documents,
        requirements: x.requirements,
        audits: [audit],
        log: [{ id: id + '_log_1', at: today + 'T09:00:00.000Z', actor: x.preparedBy, action: 'workspace.created', entity: 'workspace',
          entityLabel: 'Sample workspace — ' + pack.label, detail: 'Sample pack "' + pack.label + '" loaded (fictional data).' }],
        settings: { key: 'app', company: x.company, preparedBy: x.preparedBy, plan: 'Pro', demoLoaded: true, samplePack: pack.id, startedAt: today + 'T09:00:00.000Z' }
      };
    }
  };

  root.CL = CL;
})(typeof window !== 'undefined' ? window : this);

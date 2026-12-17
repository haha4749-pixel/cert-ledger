/*
 * CertLedger — sample workspace (fictional data)
 *
 * Harbour Foods Import Co. is a made-up small importer. Eight suppliers, ten
 * document types, thirty-five required items and thirty-six documents built
 * around 18 December 2026 so that every status is visible: current, D-90,
 * D-60, D-30, expired, missing, no expiry date, a date error and a superseded
 * document. No real company, supplier or person is represented.
 */
(function (root) {
  'use strict';
  var CL = root.CL || (root.CL = {});
  var S = {};

  S.TODAY = '2026-12-18';

  S.build = function () {
    var suppliers = [
      { id: 'sup_olive', name: 'Andalusian Grove S.L.', category: 'Ingredient', country: 'Spain',
        contactName: 'Lucía Moreno', contactEmail: 'quality@andalusiangrove.example', notes: 'Olive oil, table olives. Site: Jaén.' },
      { id: 'sup_anatolia', name: 'Anatolia Spice Trading', category: 'Ingredient', country: 'Türkiye',
        contactName: 'Emre Kaya', contactEmail: 'qa@anatoliaspice.example', notes: 'Ground cumin, oregano, chilli flakes. Site: İzmir.' },
      { id: 'sup_nordic', name: 'Nordic Berry Cooperative', category: 'Ingredient', country: 'Finland',
        contactName: 'Aino Virtanen', contactEmail: 'supplier@nordicberry.example', notes: 'Frozen berries. Two pack sites; certificates list both.' },
      { id: 'sup_seaweed', name: 'Pacific Kelp Processors Ltd', category: 'Ingredient', country: 'Canada',
        contactName: 'Mei Tanaka', contactEmail: 'documents@pacifickelp.example', notes: 'Dried kelp, flakes.' },
      { id: 'sup_pack', name: 'ClearPack Packaging BV', category: 'Packaging', country: 'Netherlands',
        contactName: 'Joost de Vries', contactEmail: 'qa@clearpack.example', notes: 'PET jars, closures, labels.' },
      { id: 'sup_sweet', name: 'Harbour Sugar Refining', category: 'Ingredient', country: 'United Kingdom',
        contactName: 'Priya Shah', contactEmail: 'certificates@harboursugar.example', notes: 'Caster sugar, icing sugar.' },
      { id: 'sup_dairy', name: 'Alpine Dairy GmbH', category: 'Ingredient', country: 'Austria',
        contactName: 'Felix Gruber', contactEmail: 'quality@alpinedairy.example', notes: 'Skimmed milk powder, butter.' },
      { id: 'sup_copack', name: 'Coastline Co-Packers', category: 'Co-packer', country: 'Portugal',
        contactName: 'Inês Costa', contactEmail: 'qa@coastlinecopack.example', notes: 'Fills the spice blends and sauces.' }
    ];

    var docTypes = [
      { id: 'dt_gfsi', name: 'GFSI food safety certificate', category: 'Certification',
        note: 'BRCGS, SQF, FSSC 22000 or IFS — whichever scheme the supplier holds.', defaultValidityMonths: 12 },
      { id: 'dt_iso', name: 'ISO 22000 certificate', category: 'Certification', note: '', defaultValidityMonths: 36 },
      { id: 'dt_halal', name: 'Halal certificate', category: 'Certification', note: 'Record the scope and the certifying body on the document.', defaultValidityMonths: 12 },
      { id: 'dt_kosher', name: 'Kosher certificate', category: 'Certification', note: '', defaultValidityMonths: 12 },
      { id: 'dt_organic', name: 'Organic certificate', category: 'Certification', note: '', defaultValidityMonths: 12 },
      { id: 'dt_coi', name: 'Certificate of insurance (COI)', category: 'Insurance', note: 'Product liability / public liability.', defaultValidityMonths: 12 },
      { id: 'dt_spec', name: 'Specification sheet', category: 'Specification', note: 'Signed product specification for the material supplied.', defaultValidityMonths: 12 },
      { id: 'dt_allergen', name: 'Allergen declaration', category: 'Declaration', note: '', defaultValidityMonths: 12 },
      { id: 'dt_biz', name: 'Business registration / licence', category: 'Registration', note: '', defaultValidityMonths: 0 },
      { id: 'dt_foodcontact', name: 'Food-contact declaration', category: 'Declaration', note: 'Declaration of food-contact suitability for packaging.', defaultValidityMonths: 12 }
    ];

    function doc(id, supplierId, typeId, title, o) {
      o = o || {};
      return {
        id: id, supplierId: supplierId, typeId: typeId, title: title || '',
        reference: o.reference || '', issuer: o.issuer || '',
        issuedOn: o.issuedOn || '', expiresOn: o.expiresOn || '',
        validityMonths: o.validityMonths == null ? '' : o.validityMonths,
        scope: o.scope || '', fileName: o.fileName || '', fileLink: o.fileLink || '',
        status: o.status || 'active', notes: o.notes || ''
      };
    }

    var documents = [
      /* Andalusian Grove */
      doc('d_olive_gfsi', 'sup_olive', 'dt_gfsi', 'BRCGS Food Safety Issue 9 certificate',
        { reference: 'BRCGS-2025-11482', issuer: 'Lloyd\'s Register', issuedOn: '2025-12-06', expiresOn: '2026-12-06',
          scope: 'Packing of olive oil and table olives — Jaén site', fileName: 'AndalusianGrove_BRCGS_2025.pdf',
          fileLink: 'https://example.com/supplier-files/andalusian-grove-brcgs-2025.pdf' }),
      doc('d_olive_halal', 'sup_olive', 'dt_halal', 'Halal certificate',
        { reference: 'HC-ES-2291', issuer: 'Halal Institute of Spain', issuedOn: '2026-01-05', expiresOn: '2027-01-05',
          scope: 'Olive oil and table olives', fileName: 'AndalusianGrove_Halal_2026.pdf' }),
      doc('d_olive_coi', 'sup_olive', 'dt_coi', 'Product liability certificate of insurance',
        { reference: 'POL-4471-ES', issuer: 'Mapfre', issuedOn: '2026-02-15', expiresOn: '2027-02-14',
          scope: 'EUR 2,000,000 product liability', fileName: 'AndalusianGrove_COI_2026.pdf' }),

      /* Anatolia Spice */
      doc('d_anatolia_gfsi', 'sup_anatolia', 'dt_gfsi', 'FSSC 22000 certificate',
        { reference: 'FSSC-22000-2026-7781', issuer: 'Bureau Veritas', issuedOn: '2026-10-01', expiresOn: '2027-09-30',
          scope: 'Cleaning, grinding and packing of spices — İzmir site', fileName: 'Anatolia_FSSC_2026.pdf' }),
      doc('d_anatolia_spec', 'sup_anatolia', 'dt_spec', 'Ground cumin — product specification',
        { reference: 'SPEC-CUM-04', issuer: 'Anatolia Spice Trading', issuedOn: '2026-06-01', validityMonths: 12,
          scope: 'Ground cumin, 25 kg', fileName: 'Anatolia_Cumin_Spec_v4.pdf',
          notes: 'No expiry printed on the signed sheet; 12-month validity from the issue date recorded.' }),
      doc('d_anatolia_allergen', 'sup_anatolia', 'dt_allergen', 'Allergen and cross-contact declaration',
        { reference: 'ALG-2026-04', issuer: 'Anatolia Spice Trading', issuedOn: '2026-03-10', expiresOn: '2027-03-10',
          fileName: 'Anatolia_Allergen_2026.pdf' }),
      doc('d_anatolia_kosher', 'sup_anatolia', 'dt_kosher', 'Kosher certificate',
        { reference: 'K-IL-8841', issuer: 'Chief Rabbinate of Israel', issuedOn: '2026-01-20', expiresOn: '2027-01-20',
          scope: 'Ground cumin and oregano', fileName: 'Anatolia_Kosher_2026.pdf' }),

      /* Nordic Berry */
      doc('d_nordic_gfsi', 'sup_nordic', 'dt_gfsi', 'SQF Food Safety Code certificate',
        { reference: 'SQF-2026-3310', issuer: 'NSF International', issuedOn: '2026-11-15', expiresOn: '2027-11-15',
          scope: 'Freezing and packing of berries — both sites', fileName: 'NordicBerry_SQF_2026.pdf' }),
      doc('d_nordic_organic', 'sup_nordic', 'dt_organic', 'EU organic certificate',
        { reference: 'FI-EKO-201-44112', issuer: 'Pro Luomu / Kiwa', issuedOn: '2026-01-12', expiresOn: '2027-01-12',
          scope: 'Organic frozen berries', fileName: 'NordicBerry_Organic_2026.pdf' }),
      doc('d_nordic_coi', 'sup_nordic', 'dt_coi', 'Product liability certificate of insurance',
        { reference: 'POL-9920-FI', issuer: 'If P&C Insurance', issuedOn: '2026-04-30', expiresOn: '2027-04-30',
          fileName: 'NordicBerry_COI_2026.pdf' }),
      doc('d_nordic_spec', 'sup_nordic', 'dt_spec', 'Frozen bilberry — product specification',
        { reference: 'SPEC-BER-11', issuer: 'Nordic Berry Cooperative', issuedOn: '2026-05-01', expiresOn: '2027-05-01',
          fileName: 'NordicBerry_Bilberry_Spec.pdf' }),

      /* Pacific Kelp */
      doc('d_seaweed_gfsi', 'sup_seaweed', 'dt_gfsi', 'SQF Food Safety Code certificate',
        { reference: 'SQF-2025-9021', issuer: 'SCS Global Services', issuedOn: '2025-11-30', expiresOn: '2026-11-30',
          scope: 'Drying and packing of kelp — Vancouver Island site', fileName: 'PacificKelp_SQF_2025.pdf' }),
      doc('d_seaweed_organic', 'sup_seaweed', 'dt_organic', 'Canada Organic Regime certificate',
        { reference: 'COR-2026-1190', issuer: 'Pro-Cert Organic Systems', issuedOn: '2026-02-28', expiresOn: '2027-02-28',
          scope: 'Organic dried kelp', fileName: 'PacificKelp_Organic_2026.pdf' }),
      doc('d_seaweed_spec', 'sup_seaweed', 'dt_spec', 'Dried kelp flakes — product specification',
        { reference: 'SPEC-KEL-02', issuer: 'Pacific Kelp Processors Ltd', issuedOn: '', expiresOn: '',
          scope: 'Dried kelp flakes, 10 kg', fileName: 'PacificKelp_Spec.pdf',
          notes: 'Unsigned copy received by email; no date on the sheet.' }),
      doc('d_seaweed_allergen', 'sup_seaweed', 'dt_allergen', 'Allergen declaration',
        { reference: 'ALG-2026-19', issuer: 'Pacific Kelp Processors Ltd', issuedOn: '2026-08-01', expiresOn: '2027-08-01',
          fileName: 'PacificKelp_Allergen_2026.pdf' }),
      doc('d_seaweed_biz', 'sup_seaweed', 'dt_biz', 'Business licence — British Columbia',
        { reference: 'BC-882103', issuer: 'Province of British Columbia', issuedOn: '2026-05-01', expiresOn: '2026-04-30',
          fileName: 'PacificKelp_BusinessLicence.pdf',
          notes: 'Entered from a screenshot; the expiry year looks like a typo.' }),

      /* ClearPack */
      doc('d_pack_iso', 'sup_pack', 'dt_iso', 'ISO 22000:2018 certificate',
        { reference: 'ISO22000-2026-554', issuer: 'TÜV Rheinland', issuedOn: '2026-08-01', expiresOn: '2027-07-31',
          scope: 'Manufacture of PET jars and closures', fileName: 'ClearPack_ISO22000_2026.pdf' }),
      doc('d_pack_coi', 'sup_pack', 'dt_coi', 'Product liability certificate of insurance',
        { reference: 'POL-2201-NL', issuer: 'Achmea', issuedOn: '2026-01-09', expiresOn: '2027-01-09',
          fileName: 'ClearPack_COI_2026.pdf' }),
      doc('d_pack_spec', 'sup_pack', 'dt_spec', 'PET jar 500 ml — specification',
        { reference: 'SPEC-JAR-500', issuer: 'ClearPack Packaging BV', issuedOn: '2026-03-01', expiresOn: '2027-03-01',
          fileName: 'ClearPack_Jar500_Spec.pdf' }),
      doc('d_pack_foodcontact', 'sup_pack', 'dt_foodcontact', 'Food-contact declaration',
        { reference: 'FCD-2026-03', issuer: 'ClearPack Packaging BV', issuedOn: '2026-10-01', expiresOn: '2027-10-01',
          fileName: 'ClearPack_FoodContact_2026.pdf' }),

      /* Harbour Sugar */
      doc('d_sweet_gfsi', 'sup_sweet', 'dt_gfsi', 'BRCGS Food Safety Issue 9 certificate',
        { reference: 'BRCGS-2026-2209', issuer: 'SGS', issuedOn: '2026-07-01', expiresOn: '2027-06-30',
          scope: 'Refining and packing of sugar — Hull site', fileName: 'HarbourSugar_BRCGS_2026.pdf' }),
      doc('d_sweet_kosher', 'sup_sweet', 'dt_kosher', 'Kosher certificate',
        { reference: 'KLBD-2026-118', issuer: 'KLBD', issuedOn: '2025-12-01', expiresOn: '2026-12-01',
          scope: 'Caster sugar, icing sugar', fileName: 'HarbourSugar_Kosher_2025.pdf' }),
      doc('d_sweet_halal', 'sup_sweet', 'dt_halal', 'Halal certificate',
        { reference: 'HFA-2026-774', issuer: 'Halal Food Authority', issuedOn: '2026-02-01', expiresOn: '2027-02-01',
          scope: 'Caster sugar, icing sugar', fileName: 'HarbourSugar_Halal_2026.pdf' }),
      doc('d_sweet_spec', 'sup_sweet', 'dt_spec', 'Caster sugar — product specification',
        { reference: 'SPEC-SUG-01', issuer: 'Harbour Sugar Refining', issuedOn: '2026-09-15', validityMonths: 12,
          fileName: 'HarbourSugar_Caster_Spec_v3.pdf' }),
      doc('d_sweet_coi', 'sup_sweet', 'dt_coi', 'Product liability certificate of insurance',
        { reference: 'POL-8801-UK', issuer: 'Aviva', issuedOn: '2026-09-01', expiresOn: '2027-09-01',
          fileName: 'HarbourSugar_COI_2026.pdf' }),

      /* Alpine Dairy */
      doc('d_dairy_gfsi', 'sup_dairy', 'dt_gfsi', 'IFS Food certificate',
        { reference: 'IFS-2026-4482', issuer: 'TÜV SÜD', issuedOn: '2026-04-15', expiresOn: '2027-04-15',
          scope: 'Spray-drying of skimmed milk powder — Tirol site', fileName: 'AlpineDairy_IFS_2026.pdf' }),
      doc('d_dairy_halal', 'sup_dairy', 'dt_halal', 'Halal certificate',
        { reference: 'HCA-AT-2026-11', issuer: 'Halal Certification Austria', issuedOn: '2026-05-20', expiresOn: '2027-05-20',
          scope: 'Skimmed milk powder, butter', fileName: 'AlpineDairy_Halal_2026.pdf' }),
      doc('d_dairy_kosher', 'sup_dairy', 'dt_kosher', 'Kosher certificate',
        { reference: 'KR-AT-2026-06', issuer: 'Vienna Jewish Community', issuedOn: '2026-05-20', expiresOn: '2027-05-20',
          scope: 'Skimmed milk powder', fileName: 'AlpineDairy_Kosher_2026.pdf' }),
      doc('d_dairy_allergen', 'sup_dairy', 'dt_allergen', 'Allergen declaration',
        { reference: 'ALG-2026-07', issuer: 'Alpine Dairy GmbH', issuedOn: '2026-02-20', expiresOn: '2027-02-20',
          fileName: 'AlpineDairy_Allergen_2026.pdf' }),
      doc('d_dairy_spec', 'sup_dairy', 'dt_spec', 'Skimmed milk powder — product specification',
        { reference: 'SPEC-SMP-03', issuer: 'Alpine Dairy GmbH', issuedOn: '2026-06-01', expiresOn: '2027-06-01',
          fileName: 'AlpineDairy_SMP_Spec.pdf' }),
      doc('d_dairy_coi', 'sup_dairy', 'dt_coi', 'Product liability certificate of insurance',
        { reference: 'POL-3310-AT', issuer: 'Wiener Städtische', issuedOn: '2025-12-31', expiresOn: '2026-12-31',
          fileName: 'AlpineDairy_COI_2025.pdf' }),

      /* Coastline Co-Packers */
      doc('d_copack_gfsi_old', 'sup_copack', 'dt_gfsi', 'BRCGS Food Safety Issue 8 certificate (old)',
        { reference: 'BRCGS-2024-8820', issuer: 'SGS', issuedOn: '2024-08-31', expiresOn: '2025-08-31',
          scope: 'Blending and filling — Porto site', fileName: 'Coastline_BRCGS_2024.pdf', status: 'superseded',
          notes: 'Replaced by the Issue 9 certificate.' }),
      doc('d_copack_gfsi', 'sup_copack', 'dt_gfsi', 'BRCGS Food Safety Issue 9 certificate',
        { reference: 'BRCGS-2026-8821', issuer: 'SGS', issuedOn: '2026-09-01', expiresOn: '2027-08-31',
          scope: 'Blending and filling of spices and sauces — Porto site', fileName: 'Coastline_BRCGS_2026.pdf' }),
      doc('d_copack_coi', 'sup_copack', 'dt_coi', 'Product liability certificate of insurance',
        { reference: 'POL-6612-PT', issuer: 'Fidelidade', issuedOn: '2026-01-25', expiresOn: '2027-01-25',
          fileName: 'Coastline_COI_2026.pdf' }),
      doc('d_copack_spec', 'sup_copack', 'dt_spec', 'Spice blend filling — process specification',
        { reference: 'SPEC-BLEND-07', issuer: 'Coastline Co-Packers', issuedOn: '2025-12-10', expiresOn: '2026-12-10',
          fileName: 'Coastline_Blend_Spec_v7.pdf' }),
      doc('d_copack_allergen', 'sup_copack', 'dt_allergen', 'Allergen change-control declaration',
        { reference: 'ALG-2026-12', issuer: 'Coastline Co-Packers', issuedOn: '2026-07-01', expiresOn: '2027-07-01',
          fileName: 'Coastline_Allergen_2026.pdf' })
    ];

    var requirements = [
      ['sup_olive', 'dt_gfsi'], ['sup_olive', 'dt_halal'], ['sup_olive', 'dt_coi'], ['sup_olive', 'dt_allergen'],
      ['sup_anatolia', 'dt_gfsi'], ['sup_anatolia', 'dt_spec'], ['sup_anatolia', 'dt_allergen'], ['sup_anatolia', 'dt_kosher'],
      ['sup_nordic', 'dt_gfsi'], ['sup_nordic', 'dt_organic'], ['sup_nordic', 'dt_coi'], ['sup_nordic', 'dt_spec'],
      ['sup_seaweed', 'dt_gfsi'], ['sup_seaweed', 'dt_organic'], ['sup_seaweed', 'dt_spec'], ['sup_seaweed', 'dt_allergen'],
      ['sup_pack', 'dt_iso'], ['sup_pack', 'dt_coi'], ['sup_pack', 'dt_spec'], ['sup_pack', 'dt_foodcontact'],
      ['sup_sweet', 'dt_gfsi'], ['sup_sweet', 'dt_kosher'], ['sup_sweet', 'dt_halal'], ['sup_sweet', 'dt_spec'], ['sup_sweet', 'dt_coi'],
      ['sup_dairy', 'dt_gfsi'], ['sup_dairy', 'dt_halal'], ['sup_dairy', 'dt_kosher'], ['sup_dairy', 'dt_allergen'], ['sup_dairy', 'dt_spec'], ['sup_dairy', 'dt_coi'],
      ['sup_copack', 'dt_gfsi'], ['sup_copack', 'dt_coi'], ['sup_copack', 'dt_spec'], ['sup_copack', 'dt_allergen']
    ].map(function (pair, i) {
      return { id: 'req_' + String(i + 1).padStart(2, '0'), supplierId: pair[0], typeId: pair[1] };
    });

    var audits = [
      { id: 'aud_nordfood', name: 'Nordfood AB supplier audit — Q1 2027', kind: 'Customer audit', body: 'Nordfood AB',
        date: '2027-01-14', supplierIds: ['sup_olive', 'sup_anatolia', 'sup_nordic', 'sup_pack'], typeIds: [],
        notes: 'Document review before the on-site day. Suppliers in scope: ingredients and packaging for the Nordfood line.' },
      { id: 'aud_brcgs', name: 'BRCGS Issue 9 recertification — document review', kind: 'Certification audit', body: 'BRCGS Issue 9',
        date: '2027-02-20', supplierIds: [], typeIds: [],
        notes: 'All approved suppliers in scope.' }
    ];

    var log = [
      { id: 'log_s1', at: '2026-12-15T09:12:00.000Z', actor: 'J. Park', action: 'supplier.added', entity: 'supplier', entityLabel: 'Andalusian Grove S.L.', detail: 'Added supplier (Spain, Ingredient).' },
      { id: 'log_s2', at: '2026-12-15T09:18:00.000Z', actor: 'J. Park', action: 'document.added', entity: 'document', entityLabel: 'BRCGS Food Safety Issue 9 certificate', detail: 'Andalusian Grove S.L. · expires 2026-12-06.' },
      { id: 'log_s3', at: '2026-12-16T10:05:00.000Z', actor: 'J. Park', action: 'requirement.added', entity: 'requirement', entityLabel: 'Halal certificate', detail: 'Required from Andalusian Grove S.L.' },
      { id: 'log_s4', at: '2026-12-17T08:40:00.000Z', actor: 'J. Park', action: 'audit.created', entity: 'audit', entityLabel: 'Nordfood AB supplier audit — Q1 2027', detail: 'Customer audit · 2027-01-14 · 4 suppliers in scope.' },
      { id: 'log_s5', at: '2026-12-17T16:22:00.000Z', actor: 'J. Park', action: 'document.superseded', entity: 'document', entityLabel: 'BRCGS Food Safety Issue 8 certificate (old)', detail: 'Coastline Co-Packers · replaced by the Issue 9 certificate.' },
      { id: 'log_s6', at: '2026-12-17T16:31:00.000Z', actor: 'J. Park', action: 'document.added', entity: 'document', entityLabel: 'BRCGS Food Safety Issue 9 certificate', detail: 'Coastline Co-Packers · expires 2027-08-31.' },
      { id: 'log_s7', at: '2026-12-17T16:44:00.000Z', actor: 'J. Park', action: 'document.added', entity: 'document', entityLabel: 'Business licence — British Columbia', detail: 'Pacific Kelp Processors Ltd · expiry entered as 2026-04-30, before the issue date.' }
    ];

    var settings = {
      key: 'app', company: 'Harbour Foods Import Co.', preparedBy: 'J. Park', plan: 'Pro',
      demoLoaded: true, startedAt: '2026-12-15T09:00:00.000Z'
    };

    return {
      suppliers: suppliers,
      docTypes: docTypes,
      documents: documents,
      requirements: requirements,
      audits: audits,
      log: log,
      settings: settings
    };
  };

  root.CL = CL;
  CL.Sample = S;
})(typeof window !== 'undefined' ? window : this);

/*
 * CertLedger — EN / ES / FR text for the shared boxes on the guide pages (guide.*):
 * the Pro button beside the one-click sample button, the call-to-action card under each
 * guide and the "other tools from the same maker" box. The one-click button and the line
 * under it reuse landing.* from i18n-firstrun.js, so a guide says exactly what the landing
 * page says. Same rules as i18n-dict.js: every language carries the same keys; the test
 * suite checks this. The article text itself is in the page, one block per language.
 */
(function (root) {
  'use strict';
  var NS = root.CL;
  if (!NS || !NS.I18n) return;
  NS.I18n.register({
    "en": {
      "guide.pro": "See Pro pricing",
      "guide.cta.h": "Run this checklist on a sample workspace",
      "guide.cta.p": "CertLedger keeps each supplier document with its dates and scope, flags what expires in the windows you set, keeps superseded versions in the history and drafts the renewal request. It runs in your browser: no account, nothing uploaded.",
      "guide.sib.h": "Other tools from the same maker",
      "guide.sib.al": "AllergenLedger: allergen matrix, supplier evidence and label audit",
      "guide.sib.coa": "CoaDesk: lot release decisions against each customer’s specification"
    },
    "es": {
      "guide.pro": "Ver el precio de Pro",
      "guide.cta.h": "Aplique esta lista en un espacio de ejemplo",
      "guide.cta.p": "CertLedger guarda cada documento de proveedor con sus fechas y alcance, señala lo que vence dentro de los plazos que usted fija, conserva las versiones sustituidas en el historial y redacta la solicitud de renovación. Funciona en su navegador: sin cuenta y sin subir nada.",
      "guide.sib.h": "Otras herramientas del mismo creador",
      "guide.sib.al": "AllergenLedger: matriz de alérgenos, evidencia de proveedores y auditoría de etiquetas",
      "guide.sib.coa": "CoaDesk: decisiones de liberación de lotes según la especificación de cada cliente"
    },
    "fr": {
      "guide.pro": "Voir le tarif Pro",
      "guide.cta.h": "Appliquez cette liste à un espace d’exemple",
      "guide.cta.p": "CertLedger conserve chaque document fournisseur avec ses dates et son périmètre, signale ce qui expire dans les délais que vous fixez, garde les versions remplacées dans l’historique et prépare la demande de renouvellement. Tout se passe dans votre navigateur : pas de compte, rien n’est envoyé.",
      "guide.sib.h": "Autres outils du même éditeur",
      "guide.sib.al": "AllergenLedger : matrice allergènes, preuves fournisseurs et contrôle d’étiquette",
      "guide.sib.coa": "CoaDesk : décisions de libération des lots selon la spécification de chaque client"
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);

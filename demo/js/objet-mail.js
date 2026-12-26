// Objet des e-mails qui envoient un document (règle de Joseph, 25/11/2026), le même partout dans le logiciel :
//   « [Type de document] [Numéro] – [Type de bien], [Ville] - [Surface] »
//   par exemple « Mandat de location ML-012 – Local d'activité, Antibes - 250 m² ».
// Le type de document et le numéro sont ceux du nom du fichier (« Mosaic - Mandat de location ML-012.pdf »).
// Une partie inconnue (pas de bien, pas de ville, pas de surface…) est retirée proprement : jamais de « XX » dans un mail envoyé.
// Un complément éventuel (« à contresigner », « rappel », « version 2 ») se met à la fin, entre parenthèses.
// Copie à l'identique côté serveur : supabase/functions/docusign/objet-mail.ts et supabase/functions/visites-mails/objet-mail.ts
// (tests/objet-mail.test.mjs vérifie que les trois donnent le même objet).
(function () {
  "use strict";

  // Texte utile : vide, « XX » ou « Bien » (valeur par défaut) ne s'écrivent pas
  const net = (t) => {
    const s = String(t ?? "").replace(/\s+/g, " ").trim();
    return /^(x{2,}|bien|-+|–)$/i.test(s) ? "" : s;
  };
  const surfaceDe = (b) => {
    const n = Number(b?.surface_totale ?? b?.surface);
    if (!Number.isFinite(n) || n <= 0) return "";
    return `${n.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })} m²`;
  };

  // objet({ document, numero, bien: { type, ville, surface_totale }, complement, max })
  function objet(o) {
    const doc = [net(o?.document), net(o?.numero)].filter(Boolean).join(" ");
    const b = o?.bien || null;
    const type = net(b?.type), ville = net(b?.ville), surface = b ? surfaceDe(b) : "";
    const complement = net(o?.complement);
    const fin = complement ? ` (${complement})` : "";
    const assembler = (t, v, s) => {
      const lieu = [t, v].filter(Boolean).join(", ");
      const bien = [lieu, s].filter(Boolean).join(" - ");
      return [doc, bien].filter(Boolean).join(" – ") + fin;
    };
    let r = assembler(type, ville, surface);
    // Objet limité (DocuSign : 100 caractères) : on retire d'abord la surface, puis le type de bien, jamais le document ni son numéro
    const max = Number(o?.max) || 0;
    if (max && r.length > max) r = assembler(type, ville, "");
    if (max && r.length > max) r = assembler("", ville, "");
    if (max && r.length > max) r = r.slice(0, max).trim();
    return r;
  }

  // Trame des mails écrits par un consultant (Outlook et DocuSign), harmonisation du 25/12/2026 :
  //   « Monsieur Dupont, » (« Madame, Monsieur, » si on ne connaît pas la personne, « Maître Dupont, » pour un notaire ou un avocat)
  //   … 2 à 4 courts paragraphes en « je » …
  //   « Bien cordialement, » (choix de Joseph du 25/12/2026, le même pour tous les mails, Outlook et DocuSign)
  //   puis la signature : Let's Sign It dans Outlook ; dans DocuSign, nom, fonction, Mosaic Immobilier, téléphone.
  const civiliteDe = (c) => c?.maitre ? "Maître" : c?.civilite === "Mme" ? "Madame" : c?.civilite === "M." ? "Monsieur" : "";
  const appel = (c) => { const civ = civiliteDe(c), nom = net(c?.nom); return civ ? `${civ}${nom ? ` ${nom}` : ""},` : "Madame, Monsieur,"; };
  // (c et nous gardés pour les appels existants : la formule ne dépend plus de la personne)
  const formule = (_c, _nous = false) => "Bien cordialement,";
  const signature = (moi) => [moi?.nom, moi?.fonction, "Mosaic Immobilier", moi?.telephone].map(net).filter(Boolean).join("\n");
  // Fin des messages DocuSign : « Bien cordialement, » puis la signature juste en dessous, comme dans un mail
  const fin = (c, moi, nous = false) => `${formule(c, nous)}\n${signature(moi)}`;

  const api = { objet, surfaceDe, appel, formule, signature, fin };
  if (typeof window !== "undefined") window.ObjetMail = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

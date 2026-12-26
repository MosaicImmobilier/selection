// Accord de fin de mandat et lettre de confirmation (1.75.0, Joseph 16/11/2026), à la charte MOSAIC comme le mandat.
// L'accord part en signature DocuSign au propriétaire (déjà signé par la direction) ; signé, il arrête le mandat tout seul.
// La lettre confirme la fin au propriétaire (date, annonces retirées, travail fait, clients présentés : clause des 18 mois).
(function () {
  "use strict";
  const { e } = window.UI;
  const ancre = (nom) => `<span class="ancre">\\${nom}\\</span>`;
  const dateLongue = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).replace(/^1 /, "1er ");
  const dateCourte = (d) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  const signeLe = (m) => ((m.mentions || []).find((x) => /^sign/i.test(x.texte))?.texte.match(/\d{2}\/\d{2}\/\d{4}/) || [""])[0] || dateCourte(m.inscrit_le);
  const LIBELLE_EX = { simple: "simple", semi_exclusif: "semi-exclusif", exclusif: "exclusif" };

  function style(nom, reference) {
    return `<style>
${Trame.css({ nom, reference })}
:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --texte: #1A2433; --ok: #1F7A4D; }
* { box-sizing: border-box; } html, body { margin: 0; background: #fff; }
body { font-family: "Figtree", sans-serif; color: var(--texte); font-size: 9.5pt; line-height: 1.4; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b { font-weight: 700; } p { margin: 0 0 3mm; }
h2 { font-weight: 700; font-size: 10pt; letter-spacing: .12em; text-transform: uppercase; color: var(--bleu); margin: 4.5mm 0 2mm; padding-left: 2.5mm; border-left: 2.5px solid var(--accent); break-after: avoid; }
.cadre { background: var(--tuile); padding: 3mm 4mm; margin-bottom: 2mm; } .cadre p { margin: 0 0 1mm; } .cadre p:last-child { margin: 0; }
.sig { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--filet); margin-top: 4mm; break-inside: avoid; }
.sig > div { padding: 3mm 3.5mm 20mm; position: relative; } .bloc-sig { break-inside: avoid; } .sig > div + div { border-left: 1px solid var(--filet); }
.sig b { color: var(--bleu); } .sig p { font-size: 9pt; margin: 1.2mm 0 0; }
.sig-img { position: absolute; left: 3.5mm; bottom: 2mm; max-height: 17mm; max-width: 60mm; }
.ancre { position: absolute; color: #fff; font-size: 2pt; }
.pointilles { display: inline-block; width: 24mm; border-bottom: 1px dotted var(--gris); }
.dest { margin: 2mm 0 10mm auto; width: 80mm; } .objet { font-weight: 700; color: var(--bleu); margin-bottom: 6mm; }
.ok { color: var(--ok); font-weight: 700; margin-right: 2mm; }
table.liste { width: 100%; border-collapse: collapse; font-size: 9pt; } .liste th, .liste td { border: 1px solid var(--filet); padding: 1.6mm 2.2mm; text-align: left; }
.liste th { background: var(--tuile); color: var(--bleu); font-size: 8.5pt; } .liste tr { break-inside: avoid; }
.saut { break-before: page; } .gris { color: var(--gris); }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; } }
</style>`;
  }

  // Clients présentés pendant le mandat (visites faites, propositions envoyées) : la clause des 18 mois porte sur eux
  function annexeClients(clients, ref) {
    return `<div class="saut"></div><div class="surtitre">Annexe · ${e(ref)}</div><h1 style="font-size:18pt">Clients présentés par Mosaic</h1>
      <p class="gris">Clients à qui Mosaic a présenté le bien pendant le mandat (visite, communication de l'adresse ou du dossier). L'article « Clients présentés par Mosaic et clause pénale » s'applique à eux pendant dix-huit mois après la fin du mandat.</p>
      ${clients.length ? `<table class="liste"><thead><tr><th>Client</th><th>Présentation</th><th>Date</th></tr></thead><tbody>${clients.map((c) =>
        `<tr><td><b>${e(c.nom)}</b></td><td>${e(c.comment)}</td><td>${e(dateCourte(c.le))}</td></tr>`).join("")}</tbody></table>` : `<p>Aucun client n'a été présenté pendant le mandat.</p>`}`;
  }

  function parties(v) {
    return `<h2>Entre</h2><div class="cadre"><p><b>SAS MOSAIC IMMOBILIER</b>, au capital de 1 500 €, RCS Cannes n° 992 079 053, 57 avenue du Docteur Raymond Picaud, 06400 Cannes, carte professionnelle « Transactions sur immeubles et fonds de commerce » n° CPI 0605 2025 000 000 187 délivrée par la CCI Nice Côte d'Azur, représentée par Joseph Conforti, Directeur Général, ci-après « Mosaic »,</p></div>
      <p style="margin:2mm 0">et</p>
      <div class="cadre"><p><b>${e(v["mandant.denomination"] || "")}</b>${UI.Identifiants.estAssociation({ forme: v["mandant.forme"] }) ? `, association déclarée, n° RNA ${e(v["mandant.rna"] || "XX")}${v["mandant.siren"] ? `, SIREN ${e(v["mandant.siren"])}` : ""}` : v["mandant.siren"] ? `, RCS ${e(v["mandant.rcs_ville"] || "")} n° ${e(v["mandant.siren"])}` : ""}${v["mandant.siege"] ? `, ${e(v["mandant.siege"])}` : ""}${v["mandant.representant"] && v["mandant.representant"] !== v["mandant.denomination"] ? `, représentée par ${e(v["mandant.representant"])}` : ""}, ci-après « le Mandant ».</p></div>`;
  }
  const designation = (v, bien) => [bien.type, bien.surface_totale ? `${String(bien.surface_totale).replace(".", ",")} m²` : "", v["bien.adresse"] || [bien.adresse, bien.code_postal, bien.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  // Accord de fin de mandat d'un commun accord : prend effet à la signature du Mandant
  function accord(m, bien, mandant, clients) {
    const v = MandatRendu.valeurs(m, bien, mandant || {}).v, V = m.operation === "vente";
    const titre = `Accord de fin du mandat n° ${m.reference}`;
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${e(titre)}</title>${style("Accord de fin de mandat", m.reference)}</head><body>
${Trame.logo()}
<div class="surtitre">Résiliation d'un commun accord</div><h1>Accord de fin de mandat</h1>
<p class="accroche">Mandat de ${V ? "vente" : "location"} n° ${e(m.reference)}</p>
${Trame.tuiles([["Mandat n°", e(m.reference)], ["Signé le", e(signeLe(m))], ["Bien", e(bien.ville || v["bien.ville"] || "XX")], ["Prend effet", "À la signature"]])}
${parties(v)}
<h2>Mandat concerné</h2>
<p>Mandat de ${V ? "vente" : "location"} ${e(LIBELLE_EX[m.exclusivite] || "")} n° <b>${e(m.reference)}</b>, inscrit au registre des mandats sous le n° ${e(m.numero)} et signé le ${e(signeLe(m))}, portant sur : <b>${e(designation(v, bien))}</b>.</p>
<h2>Accord</h2>
<p>Les parties conviennent d'un commun accord de mettre fin au mandat ci-dessus à la date de la signature du présent accord par le Mandant, sans préavis ni indemnité de part et d'autre.</p>
<p>Mosaic cesse à cette date toute recherche et toute diffusion, et retire les annonces du bien de son site et des portails immobiliers dans les meilleurs délais.</p>
<p>Conformément à l'article « Clients présentés par Mosaic et clause pénale » du mandat, le Mandant reste tenu, pendant dix-huit mois, de ne pas conclure l'opération avec un client que Mosaic lui a présenté pendant le mandat sans verser les honoraires prévus. La liste de ces clients figure en annexe.</p>
<div class="bloc-sig"><h2>Signatures</h2>
<p>Fait à Cannes, par signature électronique, le ${ancre("date_mandant")}<span class="pointilles"></span>.</p>
<div class="sig"><div><b>Le Mandant</b><p>${e(v["mandant.denomination"] || "")}</p>${v["mandant.representant"] ? `<p>représentée par ${e(v["mandant.representant"])}</p>` : ""}<p>Signature précédée de « Bon pour accord »</p>${ancre("sig_mandant")}</div>
  <div><b>Mosaic</b><p>SAS MOSAIC IMMOBILIER</p><p>représentée par Joseph Conforti, Directeur Général</p>${window.Agence?.signature_image ? `<img class="sig-img" src="${Agence.signature_image}" alt="">` : ""}</div></div></div>
${annexeClients(clients, m.reference)}
</body></html>`;
    return window.Agence?.appliquer ? Agence.appliquer(code) : code;
  }

  // Lettre de confirmation de la fin du mandat, envoyée au propriétaire
  function lettre(m, bien, mandant, { fin_le, cause, annonces, visites, propositions, clients, signataire }) {
    const c = mandant || {}, v = MandatRendu.valeurs(m, bien, c).v, V = m.operation === "vente";
    const civ = c.civilite === "Mme" ? "Madame" : c.civilite === "M." ? "Monsieur" : "Madame, Monsieur";
    const titre = `Fin du mandat n° ${m.reference}`;
    const adresse = [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean);
    const travail = [visites ? `${visites} visite${visites > 1 ? "s" : ""}` : "", propositions ? `${propositions} proposition${propositions > 1 ? "s" : ""} envoyée${propositions > 1 ? "s" : ""} à des entreprises` : ""].filter(Boolean).join(", ");
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${e(titre)}</title>${style("Fin du mandat", m.reference)}</head><body>
${Trame.logo()}
<p style="text-align:right" class="gris">Cannes, le ${e(dateLongue(new Date()))}</p>
<div class="dest"><b>${e(v["mandant.denomination"] || "")}</b>${c.societe && (c.prenom || c.nom) ? `<br>À l'attention de ${e([c.civilite, c.prenom, c.nom].filter(Boolean).join(" "))}` : ""}${adresse.map((x) => `<br>${e(x)}`).join("")}</div>
<p class="objet">Objet : confirmation de la fin du mandat de ${V ? "vente" : "location"} n° ${e(m.reference)}</p>
<p>${e(civ)},</p>
<p>Nous vous confirmons la fin du mandat de ${V ? "vente" : "location"} n° ${e(m.reference)} portant sur votre bien (${e(designation(v, bien))}), à compter du <b>${e(dateLongue(fin_le))}</b>${cause ? `, ${e(cause)}` : ""}.</p>
<div class="cadre">
  <p><span class="ok">✓</span>${annonces ? "Annonce retirée de notre site et des portails immobiliers" : "Aucune annonce en ligne : rien à retirer"}</p>
  <p><span class="ok">✓</span>Fin du mandat inscrite au registre des mandats de l'agence</p>
  ${travail ? `<p><span class="ok">✓</span>Pendant le mandat : ${e(travail)}</p>` : ""}
</div>
<p style="margin-top:4mm">Comme prévu à l'article « Clients présentés par Mosaic et clause pénale », vous trouverez en annexe la liste des clients que nous vous avons présentés.</p>
<p>Nous vous remercions de la confiance que vous nous avez accordée. Si votre projet évolue, toute l'équipe Mosaic reste à votre disposition pour en reparler.</p>
<p>Nous vous prions d'agréer, ${e(civ)}, l'expression de nos salutations distinguées.</p>
<p style="margin-top:8mm"><b>${e(signataire?.nom || "Joseph Conforti")}</b><br>${e(signataire?.fonction || "Directeur Général")}, Mosaic Immobilier</p>
${annexeClients(clients, m.reference)}
</body></html>`;
    return window.Agence?.appliquer ? Agence.appliquer(code) : code;
  }

  window.MandatFin = { accord, lettre };
})();

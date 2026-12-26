// Document de l'état des lieux (1.125.0) : le PDF validé par Joseph le 09/12/2026 (exemple EDL-LOC-000, « le document est niquel »),
// même mise en page que la lettre d'intention : logo et référence en haut, surtitre, titre, les deux sociétés, sections numérotées,
// pied de page légal, cadre de signature à 4 lignes (Mention, Nom et fonction, Signature, Signé le) pour DocuSign.
// Pas d'icône dans les cases du haut (Joseph, 09/12/2026 : nos documents n'en ont pas). Dans le texte, l'agence s'écrit « Mosaic ».
// Rien n'est inventé : ce qui manque s'écrit « XX ». Les photos sont numérotées P1, P2… dans l'ordre du document.
(function () {
  "use strict";
  const e = (t) => window.UI.e(t);
  const vide = (v) => v == null || String(v).trim() === "";
  const XX = `<span class="v manque">XX</span>`;
  const t = (v) => (vide(v) ? XX : e(v));
  const nombre = (n) => n == null || n === "" || isNaN(Number(n)) ? "" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }).replace(/[  ]/g, " ");
  const adresse = (x) => x ? [x.adresse, [x.code_postal, x.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  const jour = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
  // Date et heure de la prise de vue, à l'heure du poste : JJ/MM/AAAA · HH:MM
  const heure = (iso) => { const d = new Date(iso), p = (n) => String(n).padStart(2, "0");
    return isNaN(d) ? "" : `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const TITRES = { entree: "État des lieux d'entrée", sortie: "État des lieux de sortie" };
  const PREFIXE = { entree: "EDL", sortie: "EDS" };
  const reference = (type, d) => `${PREFIXE[type] || "EDL"}-${d.numero}`;
  const nomFichier = (type, d) => `Mosaic - ${TITRES[type] || TITRES.entree} ${reference(type, d)}.pdf`;

  function jauge(n) {
    if (n == null || n === "") return XX;
    const k = Number(n), seg = [0, 1, 2, 3].map((i) => `<i class="${i < 4 - k ? "on" : ""}"></i>`).join("");
    return `<span class="etat"><span class="jauge">${seg}</span>${e(EdlModeles.ETATS[k])}</span>`;
  }

  // Une partie : société, forme, capital, SIREN, siège, et qui la représente à l'état des lieux
  function partie(x, present) {
    const I = UI.Identifiants;
    const nom = x ? (x.societe || [x.prenom, x.nom].filter(Boolean).join(" ")) : "";
    const lignes = [
      // Association (1.176.0) : ni capital ni RCS, « Association déclarée, n° RNA … »
      I.estAssociation(x) ? `Association déclarée${x.rna ? `, n° RNA ${I.formatRna(x.rna)}` : ""}`
        : [x?.forme, x?.capital_social ? `au capital de ${nombre(String(x.capital_social).replace(/\s/g, "").replace(",", "."))} €` : ""].filter(Boolean).join(" "),
      x?.siren ? `SIREN ${I.formatSiren(x.siren)}${x.rcs && !I.estAssociation(x) ? `, RCS ${x.rcs}` : ""}` : "",
      adresse(x) ? `Siège : ${adresse(x)}` : "",
      present || "",
    ].filter(Boolean);
    return { nom: t(nom), lignes: lignes.map(e) };
  }

  // Numéros des photos dans l'ordre du document : compteurs, pièces (éléments puis vues d'ensemble), équipements, annexes
  function numeroter(D) {
    const ordre = [], vu = new Set();
    const pousser = (ids, legende, lieu) => (ids || []).forEach((id) => { if (!vu.has(id) && D.photos?.[id]) { vu.add(id); ordre.push({ id, legende, lieu }); } });
    (D.compteurs || []).forEach((c) => pousser(c.photos, `Compteur, ${c.energie.toLowerCase()}`, "Compteurs"));
    (D.pieces || []).forEach((p) => { (p.elements || []).forEach((x) => pousser(x.photos, x.nom, p.nom)); pousser(p.photos, "Vue d'ensemble", p.nom); });
    (D.equipements || []).forEach((x) => pousser(x.photos, x.nom, "Équipements"));
    (D.annexes || []).forEach((x) => pousser(x.photos, x.nom, "Annexes"));
    const num = {}; ordre.forEach((o, i) => (num[o.id] = { n: i + 1, ...o }));
    return { ordre, num };
  }

  // images : { id: url (data: ou blob:) } ; sans image, un cadre gris marque la place de la photo
  function html(o) {
    const { D, d, bien, client, proprio, images = {}, moi = {} } = o;
    const type = D.type || "entree", ref = reference(type, d), titre = TITRES[type] || TITRES.entree;
    const { ordre, num } = numeroter(D);
    const refs = (ids) => (ids || []).filter((id) => num[id]).map((id) => `P${num[id].n}`).join(", ");
    const figure = (id) => { const p = D.photos[id], x = num[id];
      return `<figure>${images[id] ? `<img class="photo" src="${images[id]}" alt="">` : `<div class="photo vide">Photo P${x.n}</div>`}<figcaption><b>P${x.n}</b> ${e(x.legende)}<span>${e(heure(p.le))}</span></figcaption></figure>`; };
    const vignettes = (ids) => { const l = (ids || []).filter((id) => num[id]); return l.length ? `<div class="vignettes">${l.map(figure).join("")}</div>` : ""; };
    const M = Etapes.motsBail(d.infos?.sous_type), dates = d.infos?.dates || {};
    const bail = `${e(Etapes.nomSousType(d))}${dates.date_signature ? ` du ${e(jour(dates.date_signature))}` : ""}${dates.date_effet ? `, prise d'effet le ${e(jour(dates.date_effet))}` : ""}`;
    const designation = (Fiches.designationBien ? Fiches.designationBien(bien, d.type) : Fiches.resumeBien(bien)) || "";
    const nbPieces = (D.pieces || []).length;
    // Fonction réelle de l'agent (profil), sinon consultant(e) : Joseph signe « Directeur Général »
    const fonction = (moi.fonction && window.Prenoms?.accorder ? Prenoms.accorder(moi.fonction, moi.civilite) : moi.fonction) || (moi.role === "admin" ? "Directeur Général" : moi.civilite === "Mme" ? "consultante" : "consultant");
    const agent = [moi.nom, fonction].filter(Boolean).join(", ");
    const P = partie(client, D.presents?.preneur), B = partie(proprio, D.presents?.bailleur);
    const horaire = D.debut ? ` de ${e(D.debut)}${D.fin ? ` à ${e(D.fin)}` : ""}` : "";
    const S = []; let n = 0; const h2 = (x, cls = "") => `<h2${cls ? ` class="${cls}"` : ""}><span>${++n}</span>${x}</h2>`;

    S.push(`${h2(`Le bien et ${M.acte === "convention" ? "la convention" : "le bail"}`)}
<table class="champs">
<tr><th>Désignation</th><td><b class="v">${t(designation)}</b></td></tr>
<tr><th>Adresse</th><td>${t(adresse(bien))}</td></tr>
${(D.annexes || []).length ? `<tr><th>Annexes</th><td>${e(D.annexes.map((x) => x.nom).join(", "))}</td></tr>` : ""}
<tr><th>${M.acte === "convention" ? "Convention" : "Bail"}</th><td>${bail}</td></tr>
<tr><th>Moment</th><td>${type === "sortie" ? "Sortie des lieux, à la restitution des clés" : "Entrée dans les lieux, à la remise des clés"}</td></tr>
<tr><th>Établi par</th><td>Mosaic, mandaté par les deux parties${agent ? `, représenté par ${e(agent)}` : ""}. L'état des lieux est établi gratuitement par Mosaic.</td></tr>
${D.conditions ? `<tr><th>Conditions</th><td>${e(D.conditions)}</td></tr>` : ""}
</table>`);

    S.push(`${h2("Comment lire cet état des lieux")}
<div class="legende">${[0, 1, 2, 3, 4].map((k) => `<div>${jauge(k)}</div>`).join("")}</div>
<p class="note">Chaque élément est noté selon ces cinq niveaux. Les photos sont prises sur place, numérotées (P1, P2…), datées à la minute près et placées sous chaque pièce ; le tableau renvoie à leur numéro. Le PDF garde les photos en pleine résolution : on peut zoomer sur chacune.${type === "entree" ? " Les références « P » serviront à comparer pièce par pièce à la sortie." : ""}</p>`);

    const compteurs = (D.compteurs || []).filter((c) => !c.absent);
    const sans = (D.compteurs || []).filter((c) => c.absent);
    S.push(`${h2("Compteurs et relevés")}
<table class="grille"><thead><tr><th>Énergie</th><th>N° du compteur</th><th>Index relevé</th><th>Observations</th><th>Photo</th></tr></thead><tbody>
${compteurs.map((c) => `<tr><th>${e(c.energie)}</th><td>${t(c.numero)}</td><td>${vide(c.index) ? XX : `<b class="v">${e(c.index)}${c.unite ? ` ${e(c.unite)}` : ""}</b>`}</td><td>${e(c.note || "")}</td><td class="refp">${refs(c.photos)}</td></tr>`).join("")}
${sans.map((c) => `<tr><th>${e(c.energie)}</th><td colspan="4">Pas de compteur dans les locaux</td></tr>`).join("")}
</tbody></table>${vignettes(compteurs.flatMap((c) => c.photos || []))}`);

    const cles = (D.cles || []).filter((c) => !vide(c.objet) && !vide(c.nombre) && Number(c.nombre) !== 0);
    S.push(`${h2(type === "sortie" ? "Clés, badges et télécommandes restitués" : "Clés, badges et télécommandes remis")}
${cles.length ? `<table class="grille"><thead><tr><th>Objet</th><th>Nombre</th><th>Ce qu'il ouvre</th></tr></thead><tbody>
${cles.map((c) => `<tr><th>${e(c.objet)}</th><td><b class="v">${e(c.nombre)}</b></td><td>${e(c.usage || "")}</td></tr>`).join("")}
</tbody></table>` : `<p>${XX}</p>`}
<p class="note">Les codes (alarme, digicode) sont remis en main propre et ne sont jamais écrits sur ce document.</p>`);

    const ligne = (x, avecNature = true) => `<tr><th>${e(x.nom)}</th>${avecNature ? `<td>${e(x.nature || x.description || "")}</td>` : ""}<td>${jauge(x.etat)}</td><td>${e(x.obs || "")}</td><td class="refp">${refs(x.photos)}</td></tr>`;
    const nPieces = ++n;
    S.push(`<h2><span>${nPieces}</span>Pièce par pièce</h2>
${(D.pieces || []).map((p, i) => `<div class="piece"><h3><span>${nPieces}.${i + 1}</span>${e(p.nom)}${p.surface ? `<small>${e(p.surface)} m²</small>` : ""}</h3>
<table class="grille"><thead><tr><th>Élément</th><th>Nature, matériau</th><th>État</th><th>Observations</th><th>Photo</th></tr></thead><tbody>
${(p.elements || []).map((x) => ligne(x)).join("")}</tbody></table>
${p.note ? `<p class="note">${e(p.note)}</p>` : ""}${vignettes([...(p.elements || []).flatMap((x) => x.photos || []), ...(p.photos || [])])}</div>`).join("")}`);

    const equip = (D.equipements || []).filter((x) => x.etat != null || x.description || x.obs || (x.photos || []).length);
    S.push(`${h2("Équipements techniques et sécurité")}
${equip.length ? `<table class="grille"><thead><tr><th>Équipement</th><th>Description</th><th>État</th><th>Observations</th><th>Photo</th></tr></thead><tbody>
${equip.map((x) => ligne(x)).join("")}</tbody></table>${vignettes(equip.flatMap((x) => x.photos || []))}` : `<p>${XX}</p>`}`);

    if ((D.annexes || []).length) S.push(`${h2("Parties communes et annexes")}
<table class="grille"><thead><tr><th>Lieu</th><th>État</th><th>Observations</th><th>Photo</th></tr></thead><tbody>
${D.annexes.map((x) => ligne(x, false)).join("")}</tbody></table>${vignettes(D.annexes.flatMap((x) => x.photos || []))}`);

    const docs = (D.documents || []).filter((x) => x.remis != null);
    if (docs.length) S.push(`${h2(type === "sortie" ? "Documents" : "Documents remis au preneur")}
<table class="grille"><thead><tr><th>Document</th><th>Remis</th><th>Date du document</th></tr></thead><tbody>
${docs.map((x) => `<tr><th>${e(x.nom)}</th><td><b class="v">${x.remis ? "Oui" : "Non"}</b></td><td>${x.remis ? (x.date ? e(jour(x.date)) : "") : ""}</td></tr>`).join("")}
</tbody></table>`);

    const R = D.reserves || {};
    S.push(`${h2("Réserves et observations des parties")}
<table class="champs">
<tr><th>Le preneur</th><td>${e(R.preneur || "Aucune réserve")}</td></tr>
<tr><th>Le bailleur</th><td>${e(R.bailleur || "Aucune réserve")}</td></tr>
${R.travaux ? `<tr><th>Travaux convenus</th><td>${e(R.travaux)}</td></tr>` : ""}
</table>`);

    const mention = `Bon pour état des lieux ${type === "sortie" ? "de sortie" : "d'entrée"}`;
    S.push(`${h2("Valeur de cet état des lieux")}
<p>Cet état des lieux est établi contradictoirement et amiablement par les parties, ou par un tiers mandaté par elles, en application de l'article L.145-40-1 du Code de commerce. Il est joint ${M.acte === "convention" ? "à la convention" : "au bail"}.${type === "entree" ? " L'état des lieux de sortie sera comparé à celui-ci, élément par élément et photo par photo." : ""}</p>
<p class="note">Chaque partie reconnaît avoir participé à la visite, vérifié les relevés et ${type === "sortie" ? "restitué" : "reçu"} les clés et documents ci-dessus. Les photos font partie de l'état des lieux.</p>
<div class="signatures"><p>Fait à ${e(bien?.ville || "Cannes")}, par signature électronique, à la date de la dernière signature ; chaque partie reçoit un exemplaire.</p>
<div class="sig es">${["Le preneur", "Le bailleur"].map((r, i) => { const k = i ? "proprio" : "client";
      return `<div><b>${r}</b><p class="es-r"><span class="es-l">Mention</span><span class="es-c"><span class="ancre">\\mention_${k}\\</span></span></p><p class="es-r"><span class="es-l">Nom et fonction</span><span class="es-c"><span class="ancre">\\nom_${k}\\</span></span></p><p class="es-r"><span class="es-l">Signature</span><span class="es-c es-sig"><span class="ancre">\\sig_${k}\\</span></span></p><p class="es-r"><span class="es-l">Signé le</span><span class="es-c"><span class="ancre">\\date_${k}\\</span></span></p></div>`; }).join("")}
</div><p class="note">Mention à taper par chaque signataire : « ${mention} ».</p></div>`);

    const assets = new URL("assets", location.href).href;
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre} ${e(ref)}</title><style>
${Trame.css({ nom: titre, reference: ref })}
${CSS}
</style></head><body>
${Trame.logo(assets)}
<div class="surtitre">Location · ${e(Etapes.nomSousType(d))}</div>
<h1>${titre}</h1>
<p class="accroche">Établi contradictoirement sur place${D.date ? `, le ${e(jour(D.date))}${horaire}` : ""}, ${type === "sortie" ? "à la restitution des clés par le preneur" : "à la remise des clés au preneur"}.</p>
<div class="tuiles">
 <div class="tuile"><div class="lbl">Date</div><div class="val">${D.date ? e(jour(D.date)) : XX}</div></div>
 <div class="tuile"><div class="lbl">Surface</div><div class="val">${bien?.surface_totale ? `${e(nombre(bien.surface_totale))} m²` : XX}</div></div>
 <div class="tuile"><div class="lbl">Pièces</div><div class="val">${nbPieces} ${nbPieces > 1 ? "espaces" : "espace"}</div></div>
 <div class="tuile"><div class="lbl">Photos</div><div class="val">${ordre.length} ${ordre.length > 1 ? "datées" : "datée"}</div></div>
</div>
<div class="parties">${[["Le preneur", P], ["Le bailleur", B]].map(([l, x]) => `<div class="partie"><div class="lbl">${l}</div><p class="nom">${x.nom}</p>${x.lignes.map((y) => `<p class="ligne">${y}</p>`).join("")}</div>`).join("")}</div>
${S.join("\n")}
</body></html>`;
    return { code: window.Agence ? Agence.appliquer(code) : code, reference: ref, titre, nom: nomFichier(type, d), photos: ordre.length };
  }

  // Ce qui manque avant de produire le document (l'aperçu le montre ; le PDF reste possible, les manques s'écrivent « XX »)
  function manques(D) {
    const l = [];
    if (!D.date) l.push("la date de l'état des lieux");
    (D.compteurs || []).filter((c) => !c.absent && vide(c.index)).forEach((c) => l.push(`l'index du compteur ${c.energie.toLowerCase()}`));
    (D.pieces || []).forEach((p) => { const k = (p.elements || []).filter((x) => x.etat == null).length; if (k) l.push(`${k} état${k > 1 ? "s" : ""} dans « ${p.nom} »`); });
    if (!(D.cles || []).some((c) => !vide(c.nombre) && Number(c.nombre) > 0)) l.push("les clés remises");
    return l;
  }

  const CSS = `:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --carte: #DCE3EC; --texte: #1A2433; }
* { box-sizing: border-box; } html, body { margin: 0; background: #fff; }
body { font-family: "Figtree", sans-serif; font-weight: 400; color: var(--texte); font-size: 9.5pt; line-height: 1.35; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b, .v { font-weight: 700; } .v { color: var(--bleu); } .v.manque { background: #FDE7E7; color: #B42318; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-bottom: 4mm; break-inside: avoid; }
.partie { border-left: 2.5px solid var(--bleu); padding-left: 5mm; } .partie p { margin: 1.2mm 0 0; }
.partie .nom { font-weight: 700; font-size: 11.5pt; color: var(--bleu); } .partie .ligne { font-size: 8.5pt; color: var(--gris); }
p { margin: 0 0 2.2mm; } .note { font-size: 8.5pt; color: var(--gris); }
h2 { font-weight: 700; font-size: 11pt; color: var(--bleu); margin: 6mm 0 2.4mm; padding-bottom: 1mm; border-bottom: 1px solid var(--filet); break-after: avoid; }
h2 span { font-size: 8.5pt; letter-spacing: .02em; color: var(--accent); margin-right: 3mm; }
h3 { font-weight: 700; font-size: 10pt; color: var(--bleu); margin: 5mm 0 2mm; display: flex; align-items: baseline; break-after: avoid; }
h3 span { font-size: 8pt; letter-spacing: .1em; color: var(--accent); margin-right: 2.5mm; } h3 small { margin-left: auto; font-weight: 400; font-size: 8.5pt; color: var(--gris); }
table { width: 100%; border-collapse: collapse; }
table.champs { margin: 1mm 0 3mm; }
.champs th, .champs td { border: 1px solid var(--filet); padding: 1.6mm 2.2mm; text-align: left; vertical-align: top; font-size: 9pt; }
.champs th { width: 28%; background: var(--tuile); font-weight: 700; color: var(--bleu); font-size: 8.5pt; } .champs tr { break-inside: avoid; }
table.grille { margin: 1mm 0 2.5mm; }
.grille th, .grille td { border: 1px solid var(--filet); padding: 1.4mm 2mm; text-align: left; vertical-align: top; font-size: 8.5pt; }
.grille thead th { background: #fff; font-size: 6.8pt; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); padding-top: 1.8mm; }
.grille thead { display: table-header-group; }
.grille tbody th { background: var(--tuile); color: var(--bleu); font-weight: 700; width: 22%; }
.grille tr { break-inside: avoid; }
.refp { white-space: nowrap; font-weight: 700; color: var(--accent) !important; width: 11mm; }
.etat { display: inline-flex; align-items: center; gap: 1.8mm; white-space: nowrap; font-weight: 700; color: var(--bleu); font-size: 8pt; line-height: 1; }
.jauge { display: inline-flex; gap: .7mm; } .jauge i { width: 2.4mm; height: 2.4mm; border: 1px solid var(--bleu); display: block; } .jauge i.on { background: var(--bleu); }
.legende { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2mm; margin: 1mm 0 2.5mm; } .legende > div { background: var(--tuile); padding: 2.4mm 2.6mm; }
.vignettes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; margin: 1mm 0 2mm; }
figure { margin: 0; break-inside: avoid; }
.photo { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border: 1px solid var(--carte); }
.photo.vide { background: var(--tuile); display: flex; align-items: center; justify-content: center; color: var(--gris); font-size: 7.5pt; }
figcaption { font-size: 7.6pt; color: var(--gris); margin-top: 1.2mm; line-height: 1.3; } figcaption b { color: var(--accent); margin-right: 1mm; } figcaption span { display: block; font-size: 7pt; }
.signatures { break-inside: avoid; margin-top: 6mm; }
.sig { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--filet); } .sig > div + div { border-left: 1px solid var(--filet); }
.sig b { color: var(--bleu); font-size: 10pt; } .sig.es > div { padding: 3mm 3.5mm; } .es-r { display: flex; align-items: flex-end; gap: 2mm; margin: 1.8mm 0 0 !important; }
.es-l { flex: 0 0 29mm; font-weight: 700; font-size: 7pt; letter-spacing: .06em; text-transform: uppercase; color: var(--gris); padding-bottom: .8mm; }
.es-c { flex: 1; position: relative; min-height: 8mm; border-bottom: 1px solid var(--filet); } .es-sig { min-height: 22mm; }
.ancre { position: absolute; left: 0; top: 50%; line-height: 1; color: #fff; font-size: 2pt; letter-spacing: 0; }
.signatures > .note { margin-top: 2mm; }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; } }`;

  window.EdlDocument = { html, manques, numeroter, reference, nomFichier, TITRES };
})();

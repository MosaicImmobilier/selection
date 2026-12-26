// Pouvoir écrit PO (1.181.0, Joseph 25/12/2026) : le dirigeant d'une société propriétaire donne pouvoir à la personne avec qui Mosaic
// échange (gestionnaire, salarié, proche, conseil) de signer pour la société les documents préparés par Mosaic. Signé par DocuSign :
// le dirigeant (« Bon pour pouvoir ») puis la personne (« Bon pour acceptation »). Mosaic ne signe pas : elle n'est pas partie au pouvoir.
// Le lien entre le dirigeant et la personne (famille, proche…) n'est JAMAIS écrit dans le document (règle de Joseph, 25/12/2026).
// Signature : pour un proche (sans fonction), la case s'appelle « Nom » et DocuSign y écrit son nom complet, sans saisie libre (relecture charte).
// Fichier : « Mosaic - Pouvoir PO-001.pdf ». Pas de localisation en en-tête, adresse en pied de page. Texte à faire relire par l'avocat.
(function () {
  "use strict";
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ancre = (nom) => `<span class="ancre">\\${nom}\\</span>`;

  // Ce que le pouvoir permet, coché par le consultant à la préparation (tout coché d'office)
  const ACTES = [
    ["mandats", "Signer les mandats de vente ou de location confiés à Mosaic, leurs avenants et leur fin"],
    ["offres", "Recevoir les lettres d'intention et les offres d'achat, et les accepter ou les refuser au nom de la société"],
    ["baux", "Signer les baux, conventions d'occupation et états des lieux préparés par Mosaic"],
    ["pieces", "Transmettre à Mosaic les pièces et informations du bien, et recevoir ses comptes rendus et factures"],
  ];
  const PROPOSITION = { mandats: true, offres: true, baux: true, pieces: true };

  const personne = (x) => [x?.civilite, x?.prenom, x?.nom].filter(Boolean).join(" ");
  const nomSociete = (c) => { const s = String(c?.societe || "").trim(), f = String(c?.forme || "").trim();
    return f && !(s.toUpperCase() + " ").startsWith(f.toUpperCase() + " ") ? `${f} ${s}`.trim() : s; };
  const siege = (c) => [c?.adresse, [c?.code_postal, c?.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const dateCourte = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "");
  const dateFr = (iso) => (/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")) || []).slice(1).reverse().join("/");
  const qualiteDirigeant = (c) => (window.Prenoms?.qualite ? Prenoms.qualite(c) : c?.fonction || "");
  // Qualité de la personne : sa fonction (salarié), « Gérant de Cabinet X » (gestionnaire externe), « Associé du cabinet Y » (conseil) ;
  // rien pour un proche : son lien avec le dirigeant reste interne à Mosaic
  function qualitePersonne(g) {
    const f = String(g?.fonction || "").trim(), fa = window.Prenoms?.accorder ? Prenoms.accorder(f, g?.civilite) : f;
    if (g?.type === "proche") return "";
    if ((g?.type === "externe" || g?.type === "conseil") && g?.societe) return `${fa || "représentant"} de ${g.societe}`;
    return fa;
  }
  const nomFichier = (reference) => `Mosaic - Pouvoir ${reference}.pdf`;

  // o : { reference, test, societe (fiche du propriétaire), mandataire (la personne), biens: [{ designation }], tous (tous les biens
  //       confiés à Mosaic), actes, fin_le (AAAA-MM-JJ ou vide : jusqu'à révocation), ds (vraies cases DocuSign) }
  function html(o) {
    const c = o.societe || {}, g = o.mandataire || {}, a = o.actes || PROPOSITION, ds = !!o.ds;
    const assets = new URL("assets", location.href).href;
    const v = (x, defaut = "XX") => e(String(x || "").trim() || defaut);
    const I = window.UI?.Identifiants;
    const asso = I?.estAssociation?.(c);
    const idSociete = [asso ? `Association déclarée${c.rna ? `, n° RNA ${e(I.formatRna(c.rna))}` : ""}` : [c.forme, c.capital_social ? `au capital de ${e(Number(String(c.capital_social).replace(/\s/g, "").replace(",", ".")).toLocaleString("fr-FR"))} €` : ""].filter(Boolean).map(e).join(" "),
      `SIREN ${v(I?.formatSiren ? I.formatSiren(c.siren) : c.siren)}${c.rcs && !asso ? `, RCS ${e(c.rcs)}` : ""}`].filter(Boolean).join("<br>");
    const qd = qualiteDirigeant(c), qp = qualitePersonne(g);
    const biens = o.tous ? "Tous les biens que la société confie ou confiera à Mosaic, à la vente ou à la location."
      : (o.biens || []).length ? `<ul class="biens">${o.biens.map((b) => `<li>${e(b.designation)}</li>`).join("")}</ul>` : `<span class="v manque">XX</span>`;
    const actes = ACTES.map(([k, l]) => `<div class="case"><span class="cb${a[k] ? " on" : ""}"></span><span>${e(l)}</span></div>`).join("");
    const duree = o.fin_le ? `jusqu'au ${e(dateFr(o.fin_le))} inclus` : "sans limite de durée, jusqu'à sa révocation";
    const col = (role, cle, libNom = "Nom et fonction") => `<div><b>${role}</b>
  <p class="es-r"><span class="es-l">Mention</span><span class="es-c">${ds ? ancre("mention_" + cle) : ""}</span></p>
  <p class="es-r"><span class="es-l">${libNom}</span><span class="es-c">${ds ? ancre("nom_" + cle) : ""}</span></p>
  <p class="es-r"><span class="es-l">Signature</span><span class="es-c es-sig">${ds ? ancre("sig_" + cle) : ""}</span></p>
  <p class="es-r"><span class="es-l">Signé le</span><span class="es-c">${ds ? ancre("date_" + cle) : ""}</span></p></div>`;
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Mosaic - Pouvoir ${e(o.reference)}</title><style>
${Trame.css({ nom: "Pouvoir", reference: o.reference })}
:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --carte: #DCE3EC; --texte: #1A2433; }
* { box-sizing: border-box; } html, body { margin: 0; background: #fff; }
body { font-family: "Figtree", sans-serif; font-weight: 400; color: var(--texte); font-size: 9.3pt; line-height: 1.36; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b, .v { font-weight: 700; } .v { color: var(--bleu); } .v.manque { background: #FDE7E7; color: #B42318; }
p { margin: 0 0 2.2mm; text-align: justify; } .note { font-size: 8.5pt; color: var(--gris); }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-bottom: 4mm; break-inside: avoid; }
.partie { border-left: 2.5px solid var(--bleu); padding-left: 5mm; } .partie p { margin: 1.2mm 0 0; text-align: left; }
.partie .nom { font-weight: 700; font-size: 11.5pt; color: var(--bleu); } .partie .ligne { font-size: 8.5pt; color: var(--gris); }
/* Le pouvoir tient sur une page, signatures comprises */
.accroche { margin-bottom: 5mm; }
h2 { font-weight: 700; font-size: 11pt; color: var(--bleu); margin: 3.4mm 0 1.6mm; padding-bottom: 1mm; border-bottom: 1px solid var(--filet); break-after: avoid; }
h2 span { font-size: 8.5pt; letter-spacing: .15em; color: var(--accent); margin-right: 3mm; }
.biens { margin: 0 0 2.2mm; padding-left: 5mm; } .biens li { margin-bottom: 1mm; }
.cases { display: grid; gap: 1.4mm; margin: 1mm 0 2.2mm; }
.case { display: flex; gap: 2.4mm; align-items: flex-start; font-size: 9.2pt; }
.cb { flex: none; width: 3.6mm; height: 3.6mm; border: .35mm solid var(--bleu); margin-top: .4mm; position: relative; } .cb.on { background: var(--bleu); }
.cb.on::after { content: ""; position: absolute; left: 1.05mm; top: .2mm; width: .95mm; height: 2mm; border: solid #fff; border-width: 0 .4mm .4mm 0; transform: rotate(45deg); }
.cadre { background: var(--tuile); padding: 2.2mm 3.5mm; margin: 1mm 0 1mm; } .cadre p { margin: 0; }
.signatures { break-inside: avoid; margin-top: 4mm; } .signatures > p { margin-bottom: 1.6mm; }
.sig { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--filet); } .sig > div { padding: 2.4mm 3.5mm 2.8mm; } .sig > div + div { border-left: 1px solid var(--filet); }
.sig b { color: var(--bleu); font-size: 10pt; }
.es-r { display: flex; align-items: flex-end; gap: 2mm; margin: 1.2mm 0 0 !important; }
.es-l { flex: 0 0 29mm; font-weight: 700; font-size: 7pt; letter-spacing: .06em; text-transform: uppercase; color: var(--gris); padding-bottom: .8mm; }
.es-c { flex: 1; position: relative; min-height: 6.4mm; border-bottom: 1px solid var(--filet); } .es-sig { min-height: 13mm; }
.ancre { position: absolute; left: 0; top: 50%; line-height: 1; color: #fff; font-size: 2pt; letter-spacing: 0; }
.test { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(-32deg); font-weight: 700; font-size: 150pt; letter-spacing: .1em; color: rgba(0, 159, 226, .08); z-index: 5; }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; } }
</style></head><body>
${o.test ? `<div class="test">TEST</div>` : ""}
${Trame.logo(assets)}
<div class="surtitre">Pouvoir · Société propriétaire</div>
<h1>Pouvoir n° ${e(o.reference)}</h1>
<p class="accroche">Préparé le ${e(dateCourte(new Date()))} · ${o.fin_le ? `valable jusqu'au ${e(dateCourte(o.fin_le))}` : "valable jusqu'à sa révocation"}</p>
<div class="parties">
  <div class="partie"><div class="lbl">La société</div><p class="nom">${v(nomSociete(c))}</p>
    <p class="ligne">${idSociete}<br>Siège : ${v(siege(c))}<br>Représentée par ${v(personne(c))}${qd ? `, ${e(qd.toLowerCase())}` : ""}</p></div>
  <div class="partie"><div class="lbl">La personne qui reçoit le pouvoir</div><p class="nom">${v(personne(g))}</p>
    <p class="ligne">${qp ? `${e(qp)}<br>` : ""}${v(g.email)}${g.portable || g.telephone ? ` · ${e(g.portable || g.telephone)}` : ""}</p></div>
</div>
<h2><span>1</span>Les biens concernés</h2>
${o.tous ? `<p>${biens}</p>` : biens}
<h2><span>2</span>Ce que la personne peut faire au nom de la société</h2>
<p>Pour ces biens, la personne représente la société auprès de Mosaic et peut :</p>
<div class="cases">${actes}</div>
<div class="cadre"><p class="note">Ce pouvoir ne permet ni de signer une promesse ou un acte de vente devant notaire, ni de recevoir des fonds pour la société : le notaire demandera, si besoin, un pouvoir distinct. Mosaic ne reçoit ni fonds, ni effets, ni valeurs.</p></div>
<h2><span>3</span>Effets du pouvoir</h2>
<p>Les documents signés par ${v(personne(g))} dans ces limites engagent la société comme s'ils étaient signés par son représentant légal. La société reçoit en copie chaque document signé et les e-mails de Mosaic, sauf demande contraire.</p>
<h2><span>4</span>Durée, révocation et preuve</h2>
<p>Ce pouvoir prend effet à la dernière signature ci-dessous, ${duree}. La société peut le révoquer à tout moment, par simple e-mail à contact@mosaicimmobilier.com ; la révocation prend effet à sa réception par Mosaic, et les documents signés avant restent valables. Ce pouvoir est signé électroniquement avec DocuSign, dont le certificat sert de preuve, et soumis au droit français.${o.test ? " Document de TEST : sans valeur." : ""}</p>
<div class="signatures"><p>Fait à Cannes, par signature électronique, à la date de la dernière signature ; chaque signataire reçoit un exemplaire.</p>
<div class="sig">${col("Pour la société, son représentant légal", "dirigeant")}${col("La personne qui reçoit le pouvoir", "mandataire", qp ? "Nom et fonction" : "Nom")}</div></div>
</body></html>`;
    return { code: window.Agence?.appliquer ? Agence.appliquer(code) : code, nom: nomFichier(o.reference) };
  }

  // ---------- Dans le logiciel : préparer, envoyer en signature DocuSign, suivre ----------
  // Le bouton est posé sous la personne dans la carte « On échange avec » (fiche du bien, fiche du contact) quand elle signe
  // pour la société. Les clics sont écoutés sur toute la page : la carte peut être redessinée à tout moment.
  const fiches = new Map(); // id du contact → { c, bien } de la dernière carte dessinée
  const EN_COURS = ["envoye", "ouvert", "signe_dirigeant"];
  const sansEspace = (t) => String(t || "").replace(/\D/g, "");
  const portable = (t) => sansEspace(t).slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 ");
  const base64 = (octets) => { let s = ""; for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000)); return btoa(s); };
  const designation = (b) => [window.FicheBien?.titre ? FicheBien.titre(b) : b.type, b.adresse, [b.code_postal, b.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const ui = () => window.UI;

  function bouton(c, g, bien) {
    if (!c?.id || !String(c.societe || "").trim()) return "";
    fiches.set(c.id, { c, bien });
    const p = g.pouvoir || {}, cle = `${c.id}|${g.id || "principal"}|${bien?.id || ""}`, ico = ui().ico;
    const couvre = p.statut === "signe" && (p.tous || !bien || (p.biens || []).includes(bien.id));
    const b = [];
    if (EN_COURS.includes(p.statut)) {
      b.push(`<span class="petit">Pouvoir ${e(p.reference || "")} envoyé en signature DocuSign.</span>`);
      b.push(`<button type="button" class="btn petit-btn" data-po-suivre="${e(p.id)}|${e(c.id)}">${ico("clock")}Actualiser</button>`);
      b.push(`<button type="button" class="btn petit-btn discret" data-po-annuler="${e(p.id)}|${e(c.id)}">${ico("x")}Annuler l'envoi</button>`);
    } else {
      if (p.statut === "signe" && p.id) b.push(`<button type="button" class="btn petit-btn" data-po-voir="${e(p.id)}">${ico("file")}Pouvoir signé</button>`);
      if (!couvre) b.push(`<button type="button" class="btn petit-btn principal" data-po-preparer="${e(cle)}">${ico("edit")}Préparer le pouvoir</button>`);
      if (["refuse", "annule", "expire"].includes(p.statut)) b.unshift(`<span class="petit">Dernier envoi ${({ refuse: "refusé", annule: "annulé", expire: "expiré" })[p.statut]}.</span>`);
    }
    return b.length ? `<div class="gest-pouvoir">${b.join("")}</div>` : "";
  }

  async function preparer(c, g, bien) {
    const { toast } = ui();
    if (!window.mosaicBureau?.genererPdf) return toast("Le pouvoir s'envoie depuis le logiciel Mosaic Center sur Mac ou Windows.", true);
    let ref, biens;
    try {
      [ref, biens] = await Promise.all([API.docusign("pouvoir_reference"), API.liste("biens", { filtre: (b) => b.proprietaire_id === c.id, rafraichir: true })]);
    } catch (err) { return toast(err.message, true); }
    let o = {
      dirigeant: { prenom: c.prenom || "", nom: c.nom || "", email: c.email || "", portable: c.portable || c.telephone || "" },
      personne: { prenom: g.prenom || "", nom: g.nom || "", email: g.email || "", portable: g.portable || g.telephone || "" },
      actes: { ...PROPOSITION }, tous: true, biens: bien?.id ? [bien.id] : [], fin_le: "",
    };
    for (;;) {
      o = await formulaire(c, g, o, ref, biens);
      if (!o) return;
      const r = await apercu(c, g, o, ref, biens);
      if (r === "retour") continue;
      if (r) {
        toast(r.sms ? "Pouvoir envoyé : le dirigeant reçoit le mail de DocuSign, puis la personne une fois qu'il a signé. Chacun ouvre le document avec un code reçu par SMS."
          : "Pouvoir envoyé (sans code SMS : vérification par téléphone non disponible sur ce compte DocuSign).");
        API.obtenir("contacts", c.id, { frais: true }).catch(() => {});
      }
      return;
    }
  }

  function formulaire(c, g, o, ref, biens) {
    const { modale, toast, section } = ui();
    const f = document.createElement("div");
    const D = o.dirigeant, P = o.personne;
    const champ = (id, lib, val, extra = "") => `<label class="champ"><span>${lib}</span><input id="${id}" value="${e(val)}" required ${extra}></label>`;
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${ref.test ? `<b>Mode test</b> : le document porte la référence PO-000 et le filigrane TEST. ` : ""}Le dirigeant reçoit d'abord le mail de DocuSign et signe « Bon pour pouvoir », puis ${e(personne(g) || "la personne")} reçoit le sien et signe « Bon pour acceptation ». Chacun ouvre le document avec un code reçu par SMS sur son propre portable. Mosaic ne signe pas.</p>
      ${window.DocuSign?.bandeauTest?.() || ""}
      ${section("Les biens concernés")}
      <div style="display:grid;gap:6px">
        <label class="case"><input type="radio" name="po_tous" value="oui"${o.tous ? " checked" : ""}> Tous les biens de la société, y compris ceux qu'elle confiera plus tard à Mosaic</label>
        <label class="case"><input type="radio" name="po_tous" value="non"${o.tous ? "" : " checked"}> Seulement certains biens</label>
        <div id="po_biens" style="display:grid;gap:6px;margin-left:26px"${o.tous ? " hidden" : ""}>${biens.length ? biens.map((b) => `<label class="case"><input type="checkbox" data-po-bien="${e(b.id)}"${o.biens.includes(b.id) ? " checked" : ""}> ${e(designation(b))}</label>`).join("") : `<p class="petit">Aucun bien enregistré pour cette société.</p>`}</div>
      </div>
      ${section("Ce que la personne peut faire")}
      <div style="display:grid;gap:6px">${ACTES.map(([k, l]) => `<label class="case"><input type="checkbox" data-po-acte="${k}"${o.actes[k] ? " checked" : ""}> ${e(l)}</label>`).join("")}</div>
      ${section("Durée")}
      <div style="display:grid;gap:6px">
        <label class="case"><input type="radio" name="po_duree" value="sans"${o.fin_le ? "" : " checked"}> Sans limite de durée, jusqu'à ce que la société le retire</label>
        <label class="case"><input type="radio" name="po_duree" value="date"${o.fin_le ? " checked" : ""}> Jusqu'à une date</label>
        <label class="champ" id="po_fin_champ" style="margin-left:26px;max-width:220px"${o.fin_le ? "" : " hidden"}><span>Jusqu'au</span><input id="po_fin" type="date" value="${e(o.fin_le)}"></label>
      </div>
      <div class="grille-champs" style="margin-top:18px">
        ${section("Le dirigeant, représentant légal de la société")}
        ${champ("po_d_prenom", "Prénom", D.prenom, 'data-format="personne"')}${champ("po_d_nom", "Nom", D.nom, 'data-format="personne"')}
        ${champ("po_d_email", "E-mail du dirigeant", D.email, 'type="email"')}${champ("po_d_tel", "Portable du dirigeant (code SMS)", portable(D.portable), 'type="tel" placeholder="06 12 34 56 78"')}
        ${section("La personne qui reçoit le pouvoir")}
        ${champ("po_p_prenom", "Prénom", P.prenom, 'data-format="personne"')}${champ("po_p_nom", "Nom", P.nom, 'data-format="personne"')}
        ${champ("po_p_email", "E-mail de la personne", P.email, 'type="email"')}${champ("po_p_tel", "Portable de la personne (code SMS)", portable(P.portable), 'type="tel" placeholder="06 12 34 56 78"')}
      </div>`;
    window.DocuSign?.mentionTest?.(f);
    const radio = (n) => f.querySelector(`[name="${n}"]:checked`).value;
    f.querySelectorAll('[name="po_tous"]').forEach((r) => (r.onchange = () => (f.querySelector("#po_biens").hidden = radio("po_tous") === "oui")));
    f.querySelectorAll('[name="po_duree"]').forEach((r) => (r.onchange = () => (f.querySelector("#po_fin_champ").hidden = radio("po_duree") !== "date")));
    return modale({ titre: "Pouvoir écrit", surtitre: `${ref.reference} · ${nomSociete(c)}`, corps: f, large: true, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Voir le document", avant: () => {
      const val = (id) => f.querySelector(id).value.trim();
      const tous = radio("po_tous") === "oui", choisis = [...f.querySelectorAll("[data-po-bien]:checked")].map((x) => x.dataset.poBien);
      if (!tous && !choisis.length) { toast("Cochez au moins un bien, ou choisissez « Tous les biens de la société ».", true); return false; }
      const actes = Object.fromEntries([...f.querySelectorAll("[data-po-acte]")].map((x) => [x.dataset.poActe, x.checked]));
      if (!Object.values(actes).some(Boolean)) { toast("Cochez au moins une chose que la personne peut faire.", true); return false; }
      const fin = radio("po_duree") === "date" ? val("#po_fin") : "";
      if (radio("po_duree") === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(fin)) { toast("Indiquez la date de fin du pouvoir.", true); return false; }
      if (fin && fin <= new Date().toISOString().slice(0, 10)) { toast("La date de fin doit être après aujourd'hui.", true); return false; }
      const dir = { prenom: val("#po_d_prenom"), nom: val("#po_d_nom"), email: val("#po_d_email"), portable: val("#po_d_tel") };
      const per = { prenom: val("#po_p_prenom"), nom: val("#po_p_nom"), email: val("#po_p_email"), portable: val("#po_p_tel") };
      for (const [x, qui] of [[dir, "du dirigeant"], [per, "de la personne"]]) {
        if (sansEspace(x.portable).length !== 10) { toast(`Portable ${qui} : 10 chiffres (06 12 34 56 78).`, true); return false; }
      }
      // Garde-fou (Joseph, 25/12/2026) : chacun signe avec son propre e-mail et son propre portable
      if (dir.email.toLowerCase() === per.email.toLowerCase()) { toast("Le dirigeant et la personne ont la même adresse e-mail : chacun doit signer avec la sienne.", true); return false; }
      if (sansEspace(dir.portable) === sansEspace(per.portable)) { toast("Le dirigeant et la personne ont le même portable : chacun reçoit son propre code SMS.", true); return false; }
      return { dirigeant: dir, personne: per, actes, tous, biens: tous ? [] : choisis, fin_le: fin };
    } }] });
  }

  // Le document tel qu'il partira, avec les noms saisis dans la fenêtre
  const donnees = (c, g, o, ref, biens) => ({
    reference: ref.reference, test: ref.test, tous: o.tous, actes: o.actes, fin_le: o.fin_le,
    societe: { ...c, prenom: o.dirigeant.prenom, nom: o.dirigeant.nom },
    mandataire: { ...g, prenom: o.personne.prenom, nom: o.personne.nom, email: o.personne.email, portable: o.personne.portable, telephone: "" },
    biens: o.tous ? [] : biens.filter((b) => o.biens.includes(b.id)).map((b) => ({ designation: designation(b) })),
  });

  function apercu(c, g, o, ref, biens) {
    const { modale, toast } = ui();
    const base = donnees(c, g, o, ref, biens);
    const nomP = [o.personne.prenom, o.personne.nom].filter(Boolean).join(" ");
    const z = document.createElement("div");
    z.innerHTML = `<p class="petit" style="margin:0 0 8px">Relisez le pouvoir. Dans DocuSign, le dirigeant recopie « Bon pour pouvoir », écrit son nom et sa fonction, puis signe ; ensuite ${e(nomP || "la personne")} recopie « Bon pour acceptation »${g.type === "proche" ? " et signe (son nom s'inscrit tout seul)" : ", écrit son nom et sa fonction, puis signe"}.</p>
      <div class="apercu-mandat"><iframe title="Aperçu du pouvoir"></iframe></div>`;
    return modale({ titre: `Pouvoir ${ref.reference}`, surtitre: nomSociete(c), corps: z, large: true,
      auMontage: () => { z.querySelector("iframe").srcdoc = html(base).code; },
      boutons: [{ texte: "Modifier", valeur: "retour" }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
        const btn = dlg.querySelector(".modale-pied .principal"); btn.disabled = true; btn.textContent = "Préparation du PDF…";
        try {
          const doc = html({ ...base, ds: true });
          const res = await window.mosaicBureau.genererPdf({ html: doc.code, nom: doc.nom, sousDossier: "Pouvoirs" });
          btn.textContent = "Envoi à DocuSign…";
          return await API.docusign("pouvoir_envoyer", { contact_id: c.id, personne_id: g.id || "principal", reference: ref.reference, pdf: base64(new Uint8Array(res.octets)),
            tous: o.tous, biens: o.biens, actes: o.actes, fin_le: o.fin_le || null,
            dirigeant: { nom: [o.dirigeant.prenom, o.dirigeant.nom].join(" "), email: o.dirigeant.email, telephone: o.dirigeant.portable },
            personne: { nom: nomP, email: o.personne.email, telephone: o.personne.portable } });
        } catch (err) { btn.disabled = false; btn.textContent = "Envoyer en signature DocuSign"; toast(err.message, true); return false; }
      } }] });
  }

  const STATUTS = { envoye: "en attente des signatures", ouvert: "ouvert par le dirigeant", signe_dirigeant: "signé par le dirigeant, en attente de la personne", signe: "signé par les deux", refuse: "refusé", annule: "annulé", expire: "expiré" };
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest?.("[data-po-preparer], [data-po-suivre], [data-po-annuler], [data-po-voir]");
    if (!b) return;
    ev.preventDefault();
    const { toast, confirmer } = ui();
    if (b.dataset.poPreparer) {
      const [cid, pid, bid] = b.dataset.poPreparer.split("|"), f = fiches.get(cid);
      if (!f) return;
      const g = window.Gestionnaire.entrees(f.c).find((x) => (x.id || "principal") === pid);
      if (g) preparer(f.c, g, bid && f.bien?.id === bid ? f.bien : null);
      return;
    }
    const [id, cid] = (b.dataset.poSuivre || b.dataset.poAnnuler || b.dataset.poVoir).split("|");
    b.disabled = true;
    try {
      if (b.dataset.poVoir) {
        const { ligne } = await API.docusign("pouvoir_suivre", { id });
        const pdf = ligne?.fichiers?.pdf;
        if (!pdf) throw new Error("Le pouvoir signé n'est pas encore rangé.");
        const url = await API.urlFichier("pieces", pdf.chemin, pdf.nom);
        window.mosaicBureau ? window.mosaicBureau.ouvrirLien(url) : window.open(url, "_blank");
      } else if (b.dataset.poSuivre) {
        const { ligne } = await API.docusign("pouvoir_suivre", { id });
        toast(`Pouvoir ${ligne.reference} : ${STATUTS[ligne.statut] || ligne.statut}.`);
        await API.obtenir("contacts", cid, { frais: true });
      } else {
        if (!(await confirmer("Annuler l'envoi DocuSign ?", "Les liens reçus par le dirigeant et la personne ne marcheront plus. Vous pourrez préparer le pouvoir à nouveau.", "Annuler l'envoi", "danger"))) { b.disabled = false; return; }
        await API.docusign("pouvoir_annuler", { id });
        toast("Envoi annulé.");
        await API.obtenir("contacts", cid, { frais: true });
      }
    } catch (err) { toast(err.message, true); }
    b.disabled = false;
  });

  window.Pouvoir = { ACTES, PROPOSITION, html, nomFichier, qualitePersonne, bouton, preparer };
})();

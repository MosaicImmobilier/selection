// Autorisation d'utilisation de logo (1.86.0, Joseph 21-22/11/2026) : une entreprise cliente autorise MOSAIC à la citer comme référence
// (nom et logo) sur les supports qu'elle coche. Gratuite, 3 ans reconductibles, révocable à tout moment. Direction seule.
// Préparée depuis la fiche d'une société cliente (au moins un dossier gagné), signée dans DocuSign : le client coche les supports,
// coche la case d'accord (obligatoire), joint son logo, signe avec un code SMS ; Joseph contresigne depuis Mosaic Center.
// Mode TEST tant que Joseph n'a pas validé le modèle (secret AUTORISATION_LOGO_MODE de la fonction « docusign ») : AL-000, filigrane TEST.
// Fichier : « Mosaic - Autorisation d'utilisation de logo AL-001.pdf ». Pas de localisation en en-tête, adresse en pied de page.
// Texte à faire relire par un juriste avant le premier envoi officiel.
(function () {
  "use strict";
  const { e, ico, modale, toast, confirmer } = window.UI;
  const ancre = (nom) => `<span class="ancre">\\${nom}\\</span>`;
  const direction = () => API.moi()?.role === "admin";
  const EN_COURS = ["envoye", "ouvert", "signe_client"];
  const SUPPORTS = [
    ["site", "Site www.mosaicimmobilier.com, section « Ils nous ont fait confiance »"],
    ["brochures", "Brochures et plaquettes de Mosaic, papier et PDF"],
    ["documents", "Présentations et documents commerciaux remis aux prospects"],
    ["reseaux", "Réseaux sociaux de Mosaic"],
  ];
  // Choix de Joseph (22/11/2026) : réseaux sociaux proposés mais décochés ; monochrome au choix du client
  const PROPOSITION = { site: true, brochures: true, documents: true, reseaux: false, monochrome: false };
  const STATUTS = {
    envoye: ["Envoyée", "bleu"], ouvert: ["Ouverte par le client", "bleu"], signe_client: ["À contresigner", "accent"], active: ["Active", "ok"],
    refuse: ["Refusée", ""], annule: ["Annulée", ""], expire: ["Expirée", ""], retiree: ["Retirée", ""],
  };
  const dateLongue = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).replace(/^1 /, "1er ");
  const dateCourte = (d) => (d ? new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }) : "");
  // Échéance en cours : 3 ans après la signature, puis reconduite d'année en année tant qu'il n'y a pas de retrait (article 8)
  const echeance = (x) => { if (!x.echeance) return null; const d = new Date(x.echeance + "T12:00:00"); while (d.getTime() < Date.now()) d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); };
  // 1.111.3 : pas de forme en double quand la dénomination la contient déjà (« SAS MOSAIC IMMOBILIER », jamais « SAS SAS MOSAIC… »)
  const nomSociete = (c) => { const s = String(c.societe || "").trim(), f = String(c.forme || "").trim();
    return f && !(s.toUpperCase() + " ").startsWith(f.toUpperCase() + " ") ? `${f} ${s}`.trim() : s; };
  const siege = (c) => [c.adresse, [c.code_postal, c.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  // ---------- Le document ----------
  // o : { reference, test, contact, signataire, proposition, marque, docusign }
  // docusign : vraies cases et pièce jointe posées par DocuSign sur les repères ; sinon (aperçu) cases dessinées
  function html(o) {
    const c = o.contact || {}, s = o.signataire || {}, p = o.proposition || PROPOSITION, ds = !!o.docusign;
    const assets = new URL("assets", location.href).href;
    const v = (x, defaut = "XX") => e(String(x || "").trim() || defaut);
    const caseA = (cle, libelle) => `<div class="case">${ds ? `<span class="cb vide">${ancre(`cb_${cle}`)}</span>` : `<span class="cb${p[cle] ? " on" : ""}"></span>`}<span>${libelle}</span></div>`;
    const signataire = [s.prenom, s.nom].filter(Boolean).join(" ");
    const marque = o.marque?.titulaire === false
      ? `Le client déclare ne pas être titulaire de la marque et du logo, et avoir obtenu de leur titulaire l'accord de consentir la présente autorisation (${v(o.marque.accord_siege)}).`
      : "Le client déclare être titulaire de la marque et du logo, ou autorisé par leur titulaire à consentir la présente autorisation.";
    const code = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Mosaic - Autorisation d'utilisation de logo ${e(o.reference)}</title><style>
${Trame.css({ nom: "Autorisation d'utilisation de logo", reference: o.reference })}
:root { --bleu: #003269; --accent: #009FE2; --tuile: #EEF3F8; --gris: #4A5A75; --filet: #C9D3E0; --carte: #DCE3EC; --texte: #1A2433; }
* { box-sizing: border-box; } html, body { margin: 0; background: #fff; }
body { font-family: "Figtree", sans-serif; color: var(--texte); font-size: 9.5pt; line-height: 1.38; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
b { font-weight: 700; } p { margin: 0; text-align: justify; }
.parties { display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; margin-bottom: 2mm; break-inside: avoid; }
.partie { border-left: 2px solid var(--carte); padding-left: 4mm; } .partie .nom { font-weight: 700; font-size: 11pt; color: var(--bleu); margin: 1mm 0 .5mm; }
.partie .ligne { font-size: 8.6pt; color: var(--gris); text-align: left; }
.art { margin-top: 3.6mm; break-inside: avoid; }
h2 { font-weight: 700; font-size: 7.8pt; letter-spacing: .18em; color: var(--accent); text-transform: uppercase; margin: 0 0 1mm; break-after: avoid; }
.cases { display: grid; grid-template-columns: 1fr 1fr; gap: 1.6mm 6mm; margin-top: 1.6mm; }
.case { display: flex; gap: 2.2mm; align-items: flex-start; font-size: 9pt; }
.cb { flex: none; width: 3.6mm; height: 3.6mm; border: .35mm solid var(--bleu); margin-top: .5mm; position: relative; }
.cb.vide { border-color: transparent; } .cb.on { background: var(--bleu); }
.cb.on::after { content: ""; position: absolute; left: 1.05mm; top: .2mm; width: .95mm; height: 2mm; border: solid #fff; border-width: 0 .4mm .4mm 0; transform: rotate(45deg); }
.accord { border: 1.5px solid var(--bleu); padding: 3.2mm 4mm; margin-top: 4mm; display: flex; gap: 3mm; align-items: flex-start; break-inside: avoid; }
.accord p { font-weight: 700; color: var(--bleu); font-size: 10pt; text-align: left; }
.annexe { border: 1px solid var(--carte); padding: 4mm; display: grid; grid-template-columns: 34mm 1fr; gap: 4mm; align-items: center; margin-top: 1.5mm; }
.joint { height: 20mm; border: 1px dashed var(--filet); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 7.5pt; letter-spacing: .12em; color: #9AA8BD; position: relative; }
.joint .ancre { left: 2mm; top: 2mm; }
.sig { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-top: 3mm; break-inside: avoid; }
.sig > div { border: 1px solid var(--carte); border-top: 2.5px solid var(--accent); padding: 3.2mm 4mm 22mm; position: relative; }
.sig .nom { font-weight: 700; font-size: 10.5pt; color: var(--bleu); margin-top: 1mm; } .sig .fn { font-size: 8.6pt; color: var(--gris); }
.sig .le { font-size: 8.6pt; color: var(--gris); margin-top: 1.5mm; }
.ancre { position: absolute; color: #fff; font-size: 2pt; letter-spacing: 0; }
.preuve { font-size: 8pt; color: var(--gris); margin-top: 3mm; }
.test { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(-32deg); font-weight: 700; font-size: 150pt; letter-spacing: .1em; color: rgba(0, 159, 226, .08); z-index: 5; }
@media screen { body { width: 210mm; margin: 0 auto; padding: 14mm 18mm; } }
</style></head><body>
${o.test ? `<div class="test">TEST</div>` : ""}
${Trame.logo(assets)}
<div class="surtitre">Autorisation · Référence client</div>
<h1>Autorisation d'utilisation de logo n° ${e(o.reference)}</h1>
<p class="accroche">Mention de la société cliente comme référence de Mosaic</p>
<div class="tuiles">
  <div class="tuile"><div class="lbl">Préparée le</div><div class="val">${e(dateCourte(new Date()))}</div></div>
  <div class="tuile"><div class="lbl">Référence</div><div class="val">${e(o.reference)}</div></div>
  <div class="tuile"><div class="lbl">Durée</div><div class="val">3 ans reconductibles</div></div>
  <div class="tuile"><div class="lbl">Contrepartie</div><div class="val">Aucune, gratuite</div></div>
</div>
<div class="parties">
  <div class="partie"><div class="lbl">Le client</div><div class="nom">${v(nomSociete(c))}</div>
    <p class="ligne">SIREN ${v(UI.Identifiants?.formatSiren ? UI.Identifiants.formatSiren(c.siren) : c.siren)}${UI.Identifiants?.estAssociation?.(c) ? ` · Association déclarée${c.rna ? `, n° RNA ${e(UI.Identifiants.formatRna(c.rna))}` : ""}` : c.rcs ? ` · RCS ${e(c.rcs)}` : ""}<br>Siège : ${v(siege(c))}<br>Représentée par ${v(signataire)}, ${v(s.fonction)},<br>dûment habilité(e)</p></div>
  <div class="partie"><div class="lbl">Mosaic</div><div class="nom">SAS MOSAIC IMMOBILIER</div>
    <p class="ligne">SIREN 992 079 053 · RCS Cannes<br>57 av. du Dr Raymond Picaud, 06400 Cannes<br>Représentée par Joseph Conforti,<br>Directeur Général</p></div>
</div>
<div class="art"><h2>Article 1 · Objet</h2><p>Le client autorise Mosaic à le mentionner comme client, en reproduisant sa dénomination et le logo joint à la présente autorisation, sur les seuls supports cochés à l'article 3. Cette autorisation est gratuite, non exclusive et ne peut être cédée ni transmise par Mosaic à un tiers. Le client conserve l'ensemble de ses droits sur sa marque et son logo.</p></div>
<div class="art"><h2>Article 2 · Éléments autorisés</h2><p>Le nom commercial du client et le logo qu'il joint à la présente autorisation, dans sa version en couleur. Toute autre version nécessite un nouvel accord écrit.</p>
  <div class="cases">${caseA("monochrome", "Version monochrome du logo (gris ou blanc) également autorisée")}</div></div>
<div class="art"><h2>Article 3 · Supports autorisés</h2><p>${ds ? "Le client coche les supports qu'il autorise (au moins un)." : "Supports cochés par le client (au moins un) :"}</p>
  <div class="cases">${SUPPORTS.map(([k, l]) => caseA(k, l)).join("")}</div>
  <p style="margin-top:1.6mm">Tout autre support est exclu, notamment la publicité payante, la presse, l'enseigne, les véhicules et les salons.</p></div>
<div class="art"><h2>Article 4 · Manière d'utiliser le logo</h2><p>Le logo est utilisé uniquement comme référence client, parmi d'autres références. Il n'est jamais déformé, recadré ni recoloré (hors version monochrome autorisée), ni associé à un slogan, un bien ou une offre. Mosaic respecte la charte graphique que le client lui communique.</p></div>
<div class="art"><h2>Article 5 · Ni recommandation, ni partenariat</h2><p>La mention du client ne vaut ni recommandation, ni partenariat, ni parrainage, ni exclusivité. Mosaic ne présente jamais le client comme partenaire ou prescripteur.</p></div>
<div class="art"><h2>Article 6 · Confidentialité de l'opération</h2><p>Seuls le nom et le logo du client sont publiés. L'adresse, le loyer, le prix, la surface et les dates de l'opération restent confidentiels, sauf accord écrit distinct du client.</p></div>
<div class="art"><h2>Article 7 · Gratuité</h2><p>L'autorisation est consentie sans contrepartie financière, dans un sens comme dans l'autre. Elle est sans lien avec les honoraires de Mosaic.</p></div>
<div class="art"><h2>Article 8 · Durée</h2><p>L'autorisation prend effet à la signature des deux parties pour 3 ans, puis se reconduit tacitement d'année en année, sauf retrait dans les conditions de l'article 9.</p></div>
<div class="art"><h2>Article 9 · Retrait de l'autorisation</h2><p>Le client peut retirer son autorisation à tout moment, sans motif ni frais, par simple e-mail à contact@mosaicimmobilier.com. Mosaic retire alors le logo de son site et de ses documents numériques sous 2 jours ouvrés, ne réimprime plus aucun support le portant et cesse de distribuer les imprimés existants sous 3 mois. Il en va de même si le client change de dénomination ou de logo.</p></div>
<div class="art"><h2>Article 10 · Garantie et pouvoir du signataire</h2><p>Le signataire déclare être habilité à engager le client. ${marque}</p></div>
<div class="art"><h2>Article 11 · Preuve, données et litiges</h2><p>La présente autorisation est signée électroniquement avec DocuSign ; le certificat de signature est conservé par Mosaic comme preuve. Les données du signataire ne servent qu'à cette preuve. La présente autorisation est soumise au droit français ; tout litige relève du Tribunal de commerce de Cannes.</p></div>
<div class="art"><h2>Annexe · Logo fourni par le client</h2>
  <div class="annexe"><div class="joint">${ds ? ancre("logo_fichier") : ""}LOGO</div>
  <p class="ligne" style="text-align:left">${ds ? "Le client joint ici le fichier de son logo (SVG, PDF ou PNG en haute définition). Le fichier joint est ajouté à la fin du présent document et fait partie de l'autorisation." : "Le fichier du logo joint par le client lors de la signature est ajouté à la fin du présent document et fait partie de l'autorisation."}</p></div></div>
<div class="accord">${ds ? `<span class="cb vide">${ancre("cb_accord")}</span>` : `<span class="cb"></span>`}<p>J'accepte les termes de la présente autorisation d'utilisation de logo et je déclare être habilité(e) à engager ${v(nomSociete(c))}.</p></div>
<p class="preuve">Fait à Cannes, en un exemplaire électronique conservé par chacune des parties.${o.test ? " Document de TEST : sans valeur." : ""}</p>
<div class="sig">
  <div><div class="lbl">Pour le client</div><div class="nom">${v(signataire, "Prénom Nom")}</div><div class="fn">${v(s.fonction)} · ${v(nomSociete(c))}</div><div class="le">Signé le ${ds ? ancre("date_client") : ""}</div>${ancre("sig_client")}</div>
  <div><div class="lbl">Pour Mosaic</div><div class="nom">Joseph Conforti</div><div class="fn">Directeur Général · SAS MOSAIC IMMOBILIER</div><div class="le">Signé le ${ds ? ancre("date_mosaic") : ""}</div>${ancre("sig_mosaic")}</div>
</div>
</body></html>`;
    return window.Agence?.appliquer ? Agence.appliquer(code) : code;
  }

  // ---------- Préparation et envoi (direction) ----------
  const appelDe = (s) => (s.civilite === "Mme" ? `Madame ${s.nom}` : s.civilite === "M." ? `Monsieur ${s.nom}` : "Madame, Monsieur").trim();
  function message(c, s, reference) {
    return [`${appelDe(s)},`,
      `Nous vous remercions de la confiance que vous accordez à Mosaic. Nous serions heureux de citer ${nomSociete(c)} parmi nos références clients. Vous trouverez ci-dessous l'autorisation d'utilisation de votre logo n° ${reference}, à signer en ligne.`,
      "Pour ouvrir le document, un code vous sera envoyé par SMS. La signature prend deux minutes :",
      "1. Supports : nous avons pré-coché ceux que nous vous proposons. Décochez ceux que vous refusez ; au moins un doit rester coché.\n2. Version monochrome : cochez la case si vous acceptez que votre logo apparaisse en gris ou en blanc.\n3. Accord : cochez la case « J'accepte… », en bas du document. Elle est obligatoire : DocuSign ne vous laissera pas terminer sans elle.\n4. Logo : cliquez sur le trombone, dans l'annexe, pour joindre le fichier de votre logo (SVG, PDF ou PNG en haute définition).\n5. Signez à l'emplacement indiqué.",
      "Cette autorisation est gratuite et vous pouvez la retirer à tout moment, par simple e-mail à contact@mosaicimmobilier.com.",
      "Nous restons à votre disposition pour toute question.",
      ObjetMail.fin(s, { nom: "Joseph Conforti", fonction: "Directeur Général" }, true)].join("\n\n");
  }

  const base64 = (octets) => { let s = ""; for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000)); return btoa(s); };

  async function preparer(c, apres) {
    if (!direction()) return toast("Réservé à la direction.", true);
    if (!window.mosaicBureau) return toast("Envoi possible depuis le logiciel Mosaic Center.", true);
    let ref;
    try { ref = await API.docusign("logo_reference"); } catch (err) { return toast(err.message, true); }
    // Signataire proposé : la personne de la fiche société
    let o = { signataire: { civilite: c.civilite || "", prenom: c.prenom || "", nom: c.nom || "", fonction: c.fonction || "", email: c.email || "", telephone: c.telephone || "" },
      proposition: { ...PROPOSITION }, marque: { titulaire: true, accord_siege: "" }, message: "" };
    for (;;) {
      o = await formulaire(c, o, ref);
      if (!o) return;
      const r = await apercu(c, o, ref);
      if (r === "retour") continue;
      if (r) { toast(r.sms ? "Autorisation envoyée : le client va recevoir le mail de DocuSign, puis un code par SMS." : "Autorisation envoyée (sans code SMS : vérification par téléphone non disponible sur ce compte DocuSign)."); apres?.(); }
      return;
    }
  }

  async function formulaire(c, o, ref) {
    const s = o.signataire, p = o.proposition;
    const f = document.createElement("div");
    f.innerHTML = `<p class="gris" style="margin:0 0 12px">${ref.test ? `<b>Mode test</b> : le document porte la référence AL-000 et le filigrane TEST. ` : ""}Le signataire reçoit un mail de DocuSign, ouvre le document avec un code reçu par SMS, coche les supports qu'il accepte et la case d'accord, joint son logo et signe. Vous contresignez ensuite depuis Références clients.</p>
      ${window.DocuSign?.bandeauTest?.() || ""}
      <div class="grille-champs">
        ${UI.section("Le signataire")}
        <label class="champ"><span>Prénom du signataire</span><input id="al_prenom" data-format="personne" required value="${e(s.prenom)}"></label>
        <label class="champ"><span>Nom du signataire</span><input id="al_nom" data-format="personne" required value="${e(s.nom)}"></label>
        <label class="champ"><span>Fonction <span class="aide">(représentant légal ou délégation : directeur marketing, communication…)</span></span><input id="al_fonction" required value="${e(s.fonction)}" placeholder="Directeur marketing"></label>
        <label class="champ"><span>E-mail du signataire</span><input id="al_email" type="email" required value="${e(s.email)}"></label>
        <label class="champ"><span>Portable du signataire (code SMS)</span><input id="al_tel" type="tel" required value="${e(String(s.telephone || "").replace(/\D/g, "").slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 "))}" placeholder="06 12 34 56 78"></label>
      </div>
      ${UI.section("Supports proposés au client", "il pourra décocher dans DocuSign")}
      <div style="display:grid;gap:6px">${SUPPORTS.map(([k, l]) => `<label class="case"><input type="checkbox" data-sup="${k}"${p[k] ? " checked" : ""}> ${e(l)}</label>`).join("")}
        <label class="case"><input type="checkbox" data-sup="monochrome"${p.monochrome ? " checked" : ""}> Proposer aussi la version monochrome (gris ou blanc)</label></div>
      ${UI.section("Propriétaire de la marque")}
      <div style="display:grid;gap:6px">
        <label class="case"><input type="radio" name="al_marque" value="oui"${o.marque.titulaire !== false ? " checked" : ""}> La société est propriétaire de cette marque</label>
        <label class="case"><input type="radio" name="al_marque" value="non"${o.marque.titulaire === false ? " checked" : ""}> Franchisé, concession ou filiale : la marque appartient au groupe</label>
        <label class="champ" id="al_siege_champ"${o.marque.titulaire === false ? "" : " hidden"}><span>Accord du siège <span class="aide">(qui l'a donné et quand, mail à garder)</span></span><input id="al_siege" value="${e(o.marque.accord_siege || "")}" placeholder="Mail de Mme Durand, direction marketing du groupe, 20/11/2026"></label>
      </div>
      ${UI.section("Le message")}
      <label class="champ large"><span>Message du mail</span><textarea id="al_message" rows="14">${e(o.message || message(c, s, ref.reference))}</textarea></label>`;
    window.DocuSign?.mentionTest?.(f);
    f.querySelectorAll('[name="al_marque"]').forEach((r) => (r.onchange = () => (f.querySelector("#al_siege_champ").hidden = f.querySelector('[name="al_marque"]:checked').value !== "non")));
    // Nom changé : la formule d'appel suit tant qu'elle n'a pas été réécrite
    let appelActuel = `${appelDe(s)},`;
    f.querySelector("#al_nom").addEventListener("input", (ev) => {
      const zone = f.querySelector("#al_message"), nouveau = `${appelDe({ ...s, nom: ev.target.value.trim() })},`;
      if (zone.value.startsWith(appelActuel)) zone.value = nouveau + zone.value.slice(appelActuel.length);
      appelActuel = nouveau;
    });
    return modale({ titre: "Autorisation d'utilisation de logo", surtitre: `${ref.reference} · ${nomSociete(c)}`, corps: f, large: true, boutons: [{ texte: "Annuler", valeur: null, formnovalidate: true }, { texte: "Voir le document", avant: () => {
      if (!UI.verifierSaisie(f)) return false;
      const val = (id) => f.querySelector(id).value.trim();
      const proposition = Object.fromEntries([...f.querySelectorAll("[data-sup]")].map((x) => [x.dataset.sup, x.checked]));
      if (!SUPPORTS.some(([k]) => proposition[k])) { toast("Proposez au moins un support.", true); return false; }
      const titulaire = f.querySelector('[name="al_marque"]:checked').value !== "non";
      if (!titulaire && !val("#al_siege")) { toast("Indiquez l'accord du siège : sans lui, le franchisé ne peut pas autoriser le logo du groupe.", true); return false; }
      return { signataire: { civilite: s.civilite, prenom: val("#al_prenom"), nom: val("#al_nom"), fonction: val("#al_fonction"), email: val("#al_email"), telephone: val("#al_tel") },
        proposition, marque: { titulaire, accord_siege: titulaire ? "" : val("#al_siege") }, message: f.querySelector("#al_message").value };
    } }] });
  }

  async function apercu(c, o, ref) {
    const base = { reference: ref.reference, test: ref.test, contact: c, signataire: o.signataire, proposition: o.proposition, marque: o.marque };
    const g = document.createElement("div");
    g.innerHTML = `<p class="petit" style="margin:0 0 8px">Relisez l'autorisation. Les cases cochées sont celles proposées au client : dans DocuSign, il pourra les changer, puis cocher la case d'accord et joindre son logo.</p>
      <div class="apercu-mandat"><iframe title="Aperçu de l'autorisation"></iframe></div>`;
    return modale({ titre: `Autorisation d'utilisation de logo ${ref.reference}`, surtitre: nomSociete(c), corps: g, large: true,
      auMontage: () => { g.querySelector("iframe").srcdoc = html(base); },
      boutons: [{ texte: "Modifier", valeur: "retour" }, { texte: "Envoyer en signature DocuSign", avant: async (dlg) => {
        const btn = dlg.querySelector(".modale-pied .principal"); btn.disabled = true; btn.textContent = "Préparation du PDF…";
        try {
          const nom = `Mosaic - Autorisation d'utilisation de logo ${ref.reference}.pdf`;
          const res = await window.mosaicBureau.genererPdf({ html: html({ ...base, docusign: true }), nom, sousDossier: "Autorisations de logo" });
          btn.textContent = "Envoi à DocuSign…";
          return await API.docusign("logo_envoyer", { contact_id: c.id, reference: ref.reference, pdf: base64(new Uint8Array(res.octets)), message: o.message,
            signataire: o.signataire, proposition: o.proposition, marque: o.marque });
        } catch (err) { btn.disabled = false; btn.textContent = "Envoyer en signature DocuSign"; toast(err.message, true); return false; }
      } }] });
  }

  // ---------- Suivi ----------
  const quand = (evts, quoi) => (evts || []).find((x) => x.quoi === quoi)?.le;
  const supportsDe = (x) => SUPPORTS.filter(([k]) => (x.accord || x.proposition || {})[k]).map(([k]) => ({ site: "site", brochures: "brochures", documents: "documents commerciaux", reseaux: "réseaux sociaux" }[k]));
  function etat(x) {
    const s = x.signataire || {}, qui = e([s.prenom, s.nom].filter(Boolean).join(" "));
    return {
      envoye: `Envoyée le ${e(dateCourte(quand(x.evenements, "envoye") || x.cree_le))} à ${qui}. Relance automatique chaque semaine, lien valable 30 jours.`,
      ouvert: `Ouverte par ${qui} le ${e(dateCourte(quand(x.evenements, "ouvert")))}. En attente de sa signature.`,
      signe_client: `Signée par ${qui} le ${e(dateCourte(quand(x.evenements, "signe_client")))}. Il reste votre contre-signature.`,
      active: `Active depuis le ${e(dateCourte(x.signe_le))}, échéance le ${e(dateCourte(echeance(x)))} (puis reconduite d'année en année). Supports : ${e(supportsDe(x).join(", ") || "aucun")}${x.accord?.monochrome ? ", monochrome autorisé" : ""}.`,
      refuse: `Refusée par ${qui} le ${e(dateCourte(quand(x.evenements, "refuse") || x.termine_le))}${(x.evenements || []).find((y) => y.quoi === "refuse")?.detail ? ` : « ${e(x.evenements.find((y) => y.quoi === "refuse").detail)} »` : ""}.`,
      annule: `Envoi annulé le ${e(dateCourte(quand(x.evenements, "annule") || x.termine_le))}.`,
      expire: `Lien expiré le ${e(dateCourte(x.termine_le))} sans signature.`,
      retiree: `Retirée le ${e(dateCourte(x.retrait?.le))}${x.retrait?.source ? ` (${e(x.retrait.source)})` : ""}. Logo à enlever du site et des documents numériques sous 2 jours ouvrés, des imprimés sous 3 mois.`,
    }[x.statut] || "";
  }
  const etiquette = (x) => `<span class="etiquette ${STATUTS[x.statut]?.[1] || ""}">${e(STATUTS[x.statut]?.[0] || x.statut)}</span>${x.test ? ` <span class="etiquette">TEST</span>` : ""}`;

  function actions(x) {
    const b = [];
    if (x.statut === "signe_client") b.push(`<button class="btn petit-btn principal" data-al-contresigner="${x.id}">${ico("edit")}Contresigner</button>`);
    if (EN_COURS.includes(x.statut) && x.statut !== "signe_client") b.push(`<button class="btn petit-btn" data-al-suivre="${x.id}">${ico("clock")}Actualiser</button>`);
    if (EN_COURS.includes(x.statut)) b.push(`<button class="btn petit-btn discret" data-al-annuler="${x.id}">${ico("x")}Annuler l'envoi</button>`);
    if (x.fichiers?.pdf) b.push(`<button class="btn petit-btn" data-al-fichier="${x.id}|pdf">${ico("file")}Autorisation signée</button>`);
    if (x.fichiers?.logo) b.push(`<button class="btn petit-btn" data-al-fichier="${x.id}|logo">${ico("image")}Logo fourni</button>`);
    if (x.fichiers?.certificat) b.push(`<button class="btn petit-btn discret" data-al-fichier="${x.id}|certificat">${ico("shield")}Certificat</button>`);
    if (x.statut === "active") b.push(`<button class="btn petit-btn discret" data-al-retirer="${x.id}">${ico("x")}Enregistrer un retrait</button>`);
    return b.join("");
  }

  function brancher(zone, lignes, recharger) {
    const L = Object.fromEntries(lignes.map((x) => [x.id, x]));
    const agir = async (b, action, donnees, ok) => {
      b.disabled = true;
      try { await API.docusign(action, donnees); if (ok) toast(ok); recharger(); } catch (err) { b.disabled = false; toast(err.message, true); }
    };
    zone.querySelectorAll("[data-al-suivre]").forEach((b) => (b.onclick = () => agir(b, "logo_suivre", { id: b.dataset.alSuivre })));
    zone.querySelectorAll("[data-al-annuler]").forEach((b) => (b.onclick = async () => {
      if (!(await confirmer("Annuler l'envoi DocuSign ?", "Le lien reçu par le client ne marchera plus. Vous pourrez renvoyer l'autorisation ensuite.", "Annuler l'envoi", "danger"))) return;
      agir(b, "logo_annuler", { id: b.dataset.alAnnuler }, "Envoi annulé.");
    }));
    zone.querySelectorAll("[data-al-contresigner]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await API.docusign("logo_contresigner", { id: b.dataset.alContresigner });
        window.open(r.url, "_blank");
        toast("Signez dans la page DocuSign qui vient de s'ouvrir. L'autorisation deviendra active toute seule.");
        const fin = Date.now() + 10 * 60 * 1000, id = b.dataset.alContresigner;
        const relire = async () => {
          if (Date.now() > fin) return;
          try { const x = await API.docusign("logo_suivre", { id }); if (x.ligne?.statut === "active") { toast("Autorisation signée par les deux parties : elle est active."); return recharger(); } } catch (_e) { /* on réessaie */ }
          setTimeout(relire, 8000);
        };
        setTimeout(relire, 15000);
      } catch (err) { toast(err.message, true); }
      b.disabled = false;
    }));
    zone.querySelectorAll("[data-al-fichier]").forEach((b) => (b.onclick = async () => {
      const [id, quoi] = b.dataset.alFichier.split("|"), f = L[id]?.fichiers?.[quoi];
      if (!f) return;
      try {
        const url = await API.urlFichier("references", f.chemin, f.nom);
        window.mosaicBureau ? window.mosaicBureau.ouvrirLien(url) : window.open(url, "_blank");
      } catch (err) { toast(err.message, true); }
    }));
    zone.querySelectorAll("[data-al-retirer]").forEach((b) => (b.onclick = async () => {
      const g = document.createElement("div");
      g.innerHTML = `<p class="gris" style="margin:0 0 12px">Le client a retiré son accord (article 9). Dès l'enregistrement, le logo ne doit plus être utilisé : à enlever du site et des documents numériques sous 2 jours ouvrés, ne plus réimprimer, cesser de distribuer les imprimés sous 3 mois.</p>
        <div class="grille-champs"><label class="champ"><span>Reçu par</span><select id="al_source"><option>E-mail à contact@</option><option>E-mail à un consultant</option><option>Téléphone</option><option>Courrier</option></select></label>
        <label class="champ large"><span>Précision <span class="aide">(facultatif)</span></span><input id="al_motif" placeholder="Mail de M. Martin du 22/11/2026"></label></div>`;
      const ok = await modale({ titre: "Enregistrer un retrait", surtitre: L[b.dataset.alRetirer]?.societe?.denomination || "", corps: g, boutons: [{ texte: "Annuler", valeur: null }, { texte: "Enregistrer le retrait", avant: () => ({ source: g.querySelector("#al_source").value, motif: g.querySelector("#al_motif").value.trim() }) }] });
      if (ok) agir(b, "logo_retirer", { id: b.dataset.alRetirer, ...ok }, "Retrait enregistré : pensez à enlever le logo des supports.");
    }));
    UI.poserIcones(zone);
  }

  // ---------- Fiche d'une société (direction) : bouton « Référence client » ----------
  // 1.111.3 (Joseph, 30/11/2026) : le grand bloc prenait trop de place. Un seul bouton en haut à droite, sous
  // « Nouvelle recherche de bien » : il lance la demande, ou ouvre le suivi de la demande en cours dans une fenêtre.
  async function blocContact(z, c, gagne, recharger) {
    if (!z || !direction() || !c.societe) return;
    let l = [];
    try { l = await API.autorisationsLogo(c.id); } catch (_e) { return; }
    // Mode TEST (Joseph, 22/11/2026) : l'essai est possible sans dossier gagné ; en officiel, un client réel seulement
    let essai = false;
    if (!gagne) { try { essai = !!(await API.docusign("logo_reference")).test; } catch (_e) { essai = false; } }
    // Une demande annulée, refusée ou expirée ne s'affiche plus : on montre la dernière en cours, active ou retirée
    const x = l.find((y) => ["envoye", "ouvert", "signe_client", "active", "retiree"].includes(y.statut)), libre = !x || !["envoye", "ouvert", "signe_client", "active"].includes(x.statut);
    const permis = gagne || essai;
    if (!x && !permis) return; // pas encore de dossier gagné : rien à proposer, l'en-tête reste léger
    const titre = x ? `Autorisation logo : ${String(STATUTS[x.statut]?.[0] || x.statut).toLowerCase()}` : "Demander l'autorisation logo";
    z.outerHTML = `<button class="btn" id="reference_client" title="Référence client : autorisation d'utiliser le logo de cette société (site, brochures, documents)${essai && !gagne ? ". Mode test : référence AL-000, filigrane TEST" : ""}">${ico(x ? "file" : "send")}${e(titre)}</button>`;
    const btn = document.getElementById("reference_client");
    UI.poserIcones(btn.parentNode);
    btn.onclick = () => {
      if (!x) return preparer(c, recharger);
      const g = document.createElement("div");
      g.innerHTML = `<p style="margin:0 0 8px"><span class="ref">${e(x.reference)}</span> ${etiquette(x)}</p><p class="petit" style="margin:0 0 12px">${etat(x)}</p><div class="mandat-actions">${actions(x)}</div>`;
      const fermer = () => { const d = document.getElementById("modale"); if (d?.open) d.close(); recharger(); };
      const boutons = libre && permis ? [{ texte: "Fermer", valeur: null }, { texte: "Nouvelle demande d'autorisation", valeur: "nouvelle" }] : [{ texte: "Fermer", valeur: null }];
      modale({ titre: "Référence client", surtitre: nomSociete(c), corps: g, boutons, auMontage: () => brancher(g, l, fermer) })
        .then((v) => { if (v === "nouvelle") preparer(c, recharger); });
    };
  }

  window.AutorisationLogo = { html, echeance, preparer, blocContact, brancher, etat, etiquette, actions, STATUTS, EN_COURS };
})();

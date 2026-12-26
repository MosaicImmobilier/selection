// Gestionnaire de biens d'un propriétaire (1.85.0, demande de Joseph du 19/11/2026) : certains propriétaires confient leurs biens à une
// société de gestion, qui s'occupe pour eux des signatures et des échanges. Sur la fiche du propriétaire, une case « Travaille avec un
// gestionnaire de biens » ouvre le bloc de la société gestionnaire (contacts.gestionnaire, maj-1.85.0-gestionnaire.sql).
// Tous les mails du logiciel adressés au propriétaire mettent alors le gestionnaire en copie (Cc), retirable au moment de l'envoi ;
// en signature DocuSign, le propriétaire reste le seul signataire et le gestionnaire reçoit une copie (Joseph, 19/11/2026).
// 1.150.0 (Joseph, 21/12/2026) : deux cas, « dans la société » (type interne : la personne est salariée du propriétaire, par exemple
// la responsable immobilier du groupe ; ni société ni SIREN) ou « société externe » (type externe, le cabinet de gestion d'avant, valeur
// par défaut des fiches déjà saisies). Choix « Qui signe ? » : le représentant de la société (le gestionnaire est en copie) ou le
// gestionnaire avec un pouvoir écrit (signe = true, pouvoir_le = date du pouvoir) : il devient le signataire DocuSign, le mandat, le bail
// et les lettres écrivent « Représentée par [lui] … en vertu d'un pouvoir écrit », la pièce « Pouvoir du signataire » devient
// obligatoire et le propriétaire passe en copie des signatures. Les mails restent adressés au propriétaire, le gestionnaire en copie.
// Bloc proposé aussi sur la fiche du bien, sous « Le propriétaire ». Tout reste dans contacts.gestionnaire (jsonb, aucun SQL).
// 1.181.0 (Joseph, 25/12/2026) : la case devient « Nous échangeons avec une autre personne que le dirigeant ». « Qui est cette
// personne ? » : gestionnaire de biens (externe), salarié de la société (interne), proche du dirigeant (proche, avec un lien Famille /
// Proche / Autre gardé pour l'équipe et JAMAIS écrit dans un mail ou un document) ou conseil (expert-comptable, avocat, notaire).
// Plusieurs personnes par société : la première est rangée à plat dans contacts.gestionnaire, les suivantes dans gestionnaire.autres ;
// chaque bien choisit la sienne (biens.details.interlocuteur = id de la personne, ou « dirigeant »), Gestionnaire.pour(contact, bien)
// rend la fiche du propriétaire telle qu'elle vaut pour ce bien. Garde-fou : la personne n'a jamais l'e-mail ni le portable du
// dirigeant (sinon la signature DocuSign du dirigeant partirait chez elle). Pouvoir écrit PO : app/js/pouvoir.js.
(function () {
  "use strict";
  const { e, ico } = window.UI;
  const CHAMPS = ["type", "lien", "signe", "pouvoir_le", "societe", "siren", "civilite", "prenom", "nom", "fonction", "telephone", "portable", "email", "adresse", "code_postal", "ville", "notes"];
  const valide = (x) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(String(x || "").trim());
  const tel = (v) => String(v || "").replace(/\D/g, "").slice(0, 10).replace(/(\d{2})(?=\d)/g, "$1 ");
  const chiffres = (v) => String(v || "").replace(/\D/g, "");

  // ---------- Qui est la personne (1.181.0) ----------
  const TYPES = {
    externe: { libelle: "Gestionnaire de biens (société externe)", carte: "Gestionnaire de biens", societe: true },
    interne: { libelle: "Salarié de la société propriétaire", carte: "Salarié de la société" },
    proche: { libelle: "Proche du dirigeant", carte: "Proche du dirigeant" },
    conseil: { libelle: "Conseil du propriétaire (expert-comptable, avocat, notaire…)", carte: "Conseil du propriétaire", societe: true },
  };
  const LIENS = ["Famille", "Proche", "Autre"];
  // Type d'une fiche : saisie d'avant la 1.150.0 = société externe ; sinon « dans la société »
  const typeDe = (g) => (TYPES[g?.type] ? g.type : g?.societe ? "externe" : "interne");
  const aSociete = (g) => !!TYPES[typeDe(g)].societe;
  const interne = (g) => !aSociete(g); // la personne n'a pas de société à elle (salarié ou proche)
  const personne = (g) => [g?.civilite, g?.prenom, g?.nom].filter(Boolean).join(" ");
  const nomCourt = (g) => (typeDe(g) === "externe" ? g.societe || personne(g) : personne(g) || g.societe || "");
  const feminin = (g) => g?.civilite === "Mme";
  // Rôle écrit dans les mails (« Mme Claire Exemple (interlocutrice) ») : jamais le lien avec le dirigeant
  const role = (g) => ({ externe: "gestionnaire de biens", conseil: "conseil du propriétaire" })[typeDe(g)] || (feminin(g) ? "interlocutrice" : "interlocuteur");
  const nomProprio = (c) => window.Fiches?.nomContact ? Fiches.nomContact(c) : c.societe || personne(c);
  const dateFr = (iso) => (/^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")) || []).slice(1).reverse().join("/");
  const accord = (f, civ) => (window.Prenoms?.accorder ? Prenoms.accorder(f, civ) : f);
  const saisie = (g) => !!String((typeDe(g) === "externe" ? g?.societe || g?.nom : g?.nom) || "").trim();

  // ---------- Les personnes d'une société ----------
  // Toutes les personnes saisies (la première d'abord) ; chacune garde un identifiant pour le choix fait sur chaque bien
  function entrees(c) {
    const g = c?.gestionnaire;
    if (!g) return [];
    const { autres, ...p } = g;
    return [{ ...p, id: p.id || "principal" }, ...(Array.isArray(autres) ? autres : [])].filter(saisie);
  }
  // La fiche du propriétaire telle qu'elle vaut pour un bien : la personne choisie sur ce bien, ou personne (« dirigeant »)
  function pour(c, bien) {
    const g = c?.gestionnaire, choix = bien?.details?.interlocuteur;
    if (!g || !choix) return c;
    if (choix === "dirigeant") return { ...c, gestionnaire: { ...g, actif: false } };
    const x = entrees(c).find((y) => y.id === choix);
    if (!x || x.id === (g.id || "principal")) return c;
    return { ...c, gestionnaire: { ...x, actif: !!g.actif, autres: g.autres } };
  }

  // La personne active d'une fiche (null sinon)
  const de = (c) => {
    const g = c?.gestionnaire;
    if (!g?.actif) return null;
    return saisie(g) ? g : null;
  };

  // Destinataire en copie des mails au propriétaire : [] si personne, case « en copie » décochée ou e-mail invalide
  function copie(c) {
    const g = de(c);
    if (!g || g.copie === false || !valide(g.email)) return [];
    return [{ email: g.email.trim(), nom: `${nomCourt(g)} (${role(g)})` }];
  }

  // ---------- À qui s'adressent les mails (1.151.0, Joseph 21/12/2026) ----------
  // « On ne parle quasiment qu'avec lui » : un mail au propriétaire part à la personne, le dirigeant en copie (case « copie » de la
  // fiche, retirable à chaque envoi). Les signatures suivent « Qui signe ? ».
  const avecMail = (c) => { const g = de(c); return g && valide(g.email) ? g : null; };
  // La personne à qui le texte du mail s'adresse (« Madame Dupont, ») : la personne, sinon le représentant du propriétaire
  function interlocuteur(c) {
    const g = avecMail(c);
    if (!c || !g) return c;
    return { ...c, civilite: g.civilite || "", prenom: g.prenom || "", nom: g.nom || "", email: g.email.trim(), telephone: g.portable || g.telephone || "" };
  }
  // Destinataires d'un mail au propriétaire : { a, cc }
  function destinataires(c) {
    const g = avecMail(c);
    if (!g) return { a: c?.email ? [{ email: c.email, nom: nomProprio(c) }] : [], cc: [] };
    const nomG = typeDe(g) === "externe" ? (personne(g) ? `${personne(g)} (${g.societe})` : g.societe) : personne(g) || nomProprio(c);
    const cc = g.copie !== false && valide(c?.email) && String(c.email).trim().toLowerCase() !== g.email.trim().toLowerCase() ? [{ email: String(c.email).trim(), nom: `${nomProprio(c)} (propriétaire)` }] : [];
    return { a: [{ email: g.email.trim(), nom: nomG }], cc };
  }

  // ---------- Qui signe pour le propriétaire (1.150.0) ----------
  // La personne qui signe avec un pouvoir écrit (null : c'est le représentant de la fiche du propriétaire)
  const signe = (c) => { const g = de(c); return g && g.signe && String(g.nom || "").trim() ? g : null; };
  // La personne qui signe, sous la forme d'une fiche de contact : celle du propriétaire, ou ses coordonnées remplacées par celles de la personne
  function signataire(c) {
    const g = signe(c);
    if (!c || !g) return c;
    return { ...c, civilite: g.civilite || "", prenom: g.prenom || "", nom: g.nom || "", fonction: typeDe(g) === "proche" ? "" : g.fonction || "", email: g.email || "", telephone: g.portable || g.telephone || "", portable: g.portable || "" };
  }
  const representant = (c) => { const s = signataire(c) || {}; return [s.civilite, s.prenom, s.nom].filter(Boolean).join(" "); };
  // Qualité écrite après le nom : « Responsable immobilier », « Gérant de Cabinet X, gestionnaire de ses biens » ; pour un proche,
  // « mandataire de la société » : son lien avec le dirigeant n'est jamais écrit dans un document (Joseph, 25/12/2026)
  function qualite(c) {
    const g = signe(c), q = (x) => (window.Prenoms?.qualite ? Prenoms.qualite(x) : x?.fonction || "");
    if (!g) return q(c);
    const t = typeDe(g);
    if (t === "proche") return "mandataire de la société";
    if (t === "externe") return `${q(g) || "représentant"} de ${g.societe}, gestionnaire de ses biens`;
    if (t === "conseil" && g.societe) return `${q(g) || "représentant"} de ${g.societe}`;
    return q(g);
  }
  // Justificatif des pouvoirs : « un pouvoir écrit du représentant légal du 12/12/2026 » (n° PO quand il a été signé dans le logiciel)
  function justificatif(c) {
    const g = signe(c);
    return g ? `un pouvoir écrit du représentant légal${g.pouvoir?.reference ? ` n° ${g.pouvoir.reference}` : ""}${g.pouvoir_le ? ` du ${dateFr(g.pouvoir_le)}` : ""}` : "";
  }
  // « en vertu d'un pouvoir écrit du … », ajouté après « Représentée par X, qualité » dans les baux et les lettres
  const mentionPouvoir = (c) => (signe(c) ? `, en vertu d'${justificatif(c)}` : "");
  // Copie des signatures DocuSign côté propriétaire : le propriétaire quand la personne signe, sinon la personne
  function copiesSignature(c) {
    if (!signe(c)) return copie(c);
    return valide(c?.email) ? [{ email: String(c.email).trim(), nom: `${nomProprio(c)} (propriétaire)` }] : [];
  }
  // Pouvoir PO signé dans le logiciel qui couvre ce bien (tous les biens de la société, ou ce bien coché)
  function pouvoirCouvre(c, bien) {
    const g = signe(c), p = g?.pouvoir;
    return !!(p && p.statut === "signe" && (p.tous || (bien?.id && (p.biens || []).includes(bien.id))));
  }

  // ---------- Garde-fou de la signature (1.181.0) ----------
  // La personne n'a jamais l'e-mail ni le portable du dirigeant : sinon la signature DocuSign du dirigeant partirait chez elle
  function memeCoordonnees(dirigeant, g) {
    const em = (x) => String(x || "").trim().toLowerCase(), t = (x) => chiffres(x).slice(-9);
    if (valide(dirigeant?.email) && valide(g?.email) && em(dirigeant.email) === em(g.email)) return "email";
    const telsD = [dirigeant?.telephone, dirigeant?.portable].map(t).filter((x) => x.length === 9);
    const telsG = [g?.portable, g?.telephone].map(t).filter((x) => x.length === 9);
    return telsG.some((x) => telsD.includes(x)) ? "telephone" : "";
  }
  // Message quand la signature du dirigeant partirait à l'adresse ou au portable d'une personne de la société (fenêtres DocuSign)
  function refusSignataire(c, s) {
    if (signe(c) || !(s?.email || s?.telephone)) return "";
    const x = entrees(c).find((g) => memeCoordonnees({ email: s.email, telephone: s.telephone }, g));
    return x ? `Ces coordonnées sont celles de ${personne(x) || "la personne avec qui vous échangez"}, pas du dirigeant : le dirigeant signe avec son propre e-mail et son propre portable. Si cette personne doit signer, choisissez « Cette personne, avec un pouvoir écrit » sur la fiche du propriétaire et faites signer le pouvoir.` : "";
  }

  // ---------- Bloc du formulaire de contact ----------
  // opts.bien : bloc posé sur la fiche d'un bien (choix de la personne pour ce bien)
  const html = (opts = {}) => `
    <label class="case large gest-case"><input type="checkbox" id="g_actif"><span><b>Nous échangeons avec une autre personne que le dirigeant</b> <span class="aide">(gestionnaire, salarié, proche, conseil : les mails lui sont adressés, le dirigeant en copie)</span></span></label>
    <div class="grille-champs large gest-bloc" id="g_bloc" hidden>
      ${opts.bien
    // Fiche du bien (Joseph, 25/12/2026 : « il faut que ça reste simple ») : une seule case, la personne choisie s'affiche dessous
    ? `<div class="champ large g-pour-bien"><span>Pour ce bien, nous échangeons avec <span class="aide">(ses coordonnées s'affichent dessous)</span></span>
        <div class="g-liste-ligne"><select id="g_pour_bien"></select><button type="button" class="lien" id="g_retirer">Retirer cette personne de la société</button></div></div>`
    : `<div class="champ large g-liste"><span>Personnes de la société <span class="aide">(on peut en ajouter plusieurs ; chaque bien choisit la sienne)</span></span>
        <div class="g-liste-ligne"><select id="g_liste" aria-label="Personne affichée"></select>
          <button type="button" class="btn petit-btn" id="g_ajouter">${ico("plus")}Ajouter une personne</button>
          <button type="button" class="lien" id="g_retirer">Retirer cette personne</button></div></div>`}
      <label class="champ"><span>Qui est cette personne ?</span><select id="g_type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${e(t.libelle)}</option>`).join("")}</select></label>
      <label class="champ g-proche"><span>Lien avec le dirigeant <span class="aide">(pour l'équipe seulement : jamais écrit ailleurs)</span></span><select id="g_lien"><option value="">—</option>${LIENS.map((x) => `<option>${x}</option>`).join("")}</select></label>
      <label class="champ"><span>Qui signe les documents ?</span><select id="g_signe"><option value="">Le dirigeant de la société</option><option value="1">Cette personne, avec un pouvoir écrit</option></select></label>
      <label class="champ g-pouvoir"><span>Date du pouvoir écrit <span class="aide">(remplie seule quand le pouvoir est signé dans le logiciel)</span></span><input id="g_pouvoir_le" type="date"></label>
      <p class="large petit g-pouvoir" style="margin:0">Cette personne signe le mandat, le bail et les lettres à la place du dirigeant, qui est mis en copie. Le pouvoir se prépare et se signe par DocuSign depuis la fiche (bouton « Préparer le pouvoir »).</p>
      <div class="champ large g-ext" id="g_reprendre_zone" hidden><span>Déjà saisi sur un autre propriétaire ?</span><select id="g_reprendre"><option value="">Choisir un gestionnaire…</option></select></div>
      <label class="champ large g-ext"><span><span class="g-lib-societe">Société gestionnaire</span> <span class="aide g-oblig-societe">(obligatoire ; 3 lettres : annuaire officiel)</span></span><input id="g_societe" placeholder="Cabinet de gestion…" autocomplete="off"></label>
      <label class="champ g-ext"><span>SIREN</span><input id="g_siren" placeholder="Rempli seul au choix de la société" inputmode="numeric" maxlength="11" data-siren></label>
      <label class="champ"><span>Civilité</span><select id="g_civilite"><option value="">—</option><option>M.</option><option>Mme</option></select></label>
      <label class="champ"><span>Prénom</span><input id="g_prenom" data-format="personne"></label>
      <label class="champ"><span>Nom <span class="aide g-oblig-nom">(obligatoire)</span></span><input id="g_nom" data-format="personne"></label>
      <label class="champ g-fonction"><span>Fonction</span><input id="g_fonction" placeholder="Responsable immobilier, gestionnaire locatif…"></label>
      <label class="champ"><span>Téléphone <span class="aide">(obligatoire)</span></span><input id="g_telephone" type="tel" placeholder="04 93 12 34 56"></label>
      <label class="champ"><span>Portable <span class="aide g-pouvoir">(obligatoire : code SMS de la signature)</span></span><input id="g_portable" type="tel" placeholder="06 12 34 56 78"></label>
      <label class="champ"><span>E-mail <span class="aide">(obligatoire : les mails lui sont adressés)</span></span><input id="g_email" type="email" placeholder="prenom.nom@societe.fr"></label>
      <label class="champ large g-ext"><span>Adresse <span class="aide">(remplie seule au choix de la société)</span></span><input id="g_adresse" placeholder="Numéro et rue"></label>
      <label class="champ g-ext"><span>Code postal</span><input id="g_code_postal" inputmode="numeric" maxlength="5"></label>
      <label class="champ g-ext"><span>Ville</span><input id="g_ville" data-format="ville"></label>
      <label class="case large"><input type="checkbox" id="g_copie" checked><span>Mettre le dirigeant en copie des mails adressés à cette personne <span class="aide">(mandat, avis de valeur, factures… : retirable à chaque envoi)</span></span></label>
      <label class="champ large"><span>Notes</span><textarea id="g_notes" rows="2" placeholder="Habitudes, disponibilités, biens suivis…"></textarea></label>
    </div>`;

  const PLACEHOLDERS = { externe: "Gestionnaire locatif, gérant…", interne: "Responsable immobilier, assistante de direction…", conseil: "Expert-comptable, avocat, notaire…" };
  const nouvelId = () => "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const libelleEntree = (g, i) => `${nomCourt(g) || (i ? "Nouvelle personne" : "Personne à saisir")} · ${TYPES[typeDe(g)].carte}`;

  // Branche le bloc sur le formulaire (f) : case, personnes de la société, type, qui signe, annuaire, adresse, reprise d'un gestionnaire
  // déjà saisi. opts.bien : le bien de la fiche (choix de la personne pour ce bien). Renvoie { lire(), erreur(), remplir(contact), pourBien() }.
  function brancher(f, contact = {}, opts = {}) {
    const $ = (id) => f.querySelector("#g_" + id);
    const cat = f.querySelector('[name="categorie"]'), caseG = $("actif"), bloc = $("bloc"), zoneCase = caseG.closest(".gest-case");
    const selListe = $("liste"), selBien = $("pour_bien");
    let courant = contact || {}, liste = [], idx = 0, choixBien = opts.bien?.details?.interlocuteur || "";
    const poser = (g) => CHAMPS.forEach((k) => {
      const el = $(k); if (!el) return;
      const v = g[k];
      el.value = v == null ? "" : k === "signe" ? (v ? "1" : "") : k === "telephone" || k === "portable" ? tel(v) : k === "siren" ? UI.Identifiants.formatSiren(v) : v;
    });
    // Ce qui est saisi pour la personne affichée (ce qui ne se voit pas, comme le pouvoir signé, est gardé)
    const lireChamps = () => {
      const g = { ...(liste[idx] || {}), copie: $("copie").checked };
      CHAMPS.forEach((k) => { g[k] = String($(k)?.value || "").trim(); });
      g.signe = g.signe === "1";
      g.siren = UI.Identifiants.chiffres(g.siren); g.email = g.email.replace(/\s/g, "");
      if (!aSociete(g)) ["societe", "siren", "adresse", "code_postal", "ville"].forEach((k) => (g[k] = ""));
      if (g.type !== "proche") g.lien = "";
      if (g.type === "proche") g.fonction = "";
      if (!g.signe) g.pouvoir_le = "";
      return g;
    };
    const garder = () => { if (liste[idx]) liste[idx] = lireChamps(); };
    const majMode = () => {
      const t = $("type").value, soc = !!TYPES[t]?.societe, ext = t === "externe", sig = $("signe").value === "1";
      bloc.querySelectorAll(".g-ext").forEach((x) => (x.hidden = !soc || (x.id === "g_reprendre_zone" && (!ext || !$("reprendre").options[1]))));
      bloc.querySelectorAll(".g-proche").forEach((x) => (x.hidden = t !== "proche"));
      bloc.querySelectorAll(".g-fonction").forEach((x) => (x.hidden = t === "proche"));
      bloc.querySelectorAll(".g-pouvoir").forEach((x) => (x.hidden = !sig));
      bloc.querySelector(".g-lib-societe").textContent = ext ? "Société gestionnaire" : "Cabinet";
      bloc.querySelector(".g-oblig-societe").textContent = ext ? "(obligatoire ; 3 lettres : annuaire officiel)" : "(facultatif ; 3 lettres : annuaire officiel)";
      bloc.querySelector(".g-oblig-nom").hidden = ext;
      $("fonction").placeholder = PLACEHOLDERS[t] || "";
      $("societe").placeholder = ext ? "Cabinet de gestion…" : "Cabinet d'expertise comptable, d'avocats…";
    };
    const afficher = (i) => { idx = i; const g = liste[idx] || {}; poser(g); $("type").value = typeDe(g); $("copie").checked = g.copie !== false; majMode(); };
    const dessinerListe = () => {
      if (selListe) {
        selListe.innerHTML = liste.map((g, i) => `<option value="${i}">${e(libelleEntree(g, i))}</option>`).join("");
        selListe.value = String(idx);
        selListe.hidden = liste.length < 2;
      }
      if (selBien) {
        const ids = liste.map((g) => g.id);
        selBien.innerHTML = liste.map((g, i) => `<option value="${e(g.id)}">${e(libelleEntree(g, i))}</option>`).join("")
          + `<option value="nouveau">+ Une autre personne (à ajouter)</option><option value="dirigeant">Le dirigeant directement</option>`;
        if (!(choixBien === "dirigeant" || ids.includes(choixBien))) choixBien = ids[0] || "dirigeant";
        selBien.value = choixBien;
        // La personne choisie pour ce bien est celle affichée dessous ; « Le dirigeant directement » : rien à saisir
        const i = ids.indexOf(choixBien);
        if (i >= 0 && i !== idx) afficher(i);
        bloc.classList.toggle("g-dirigeant", choixBien === "dirigeant");
      }
      $("retirer").hidden = liste.length < 2 || (selBien && choixBien === "dirigeant");
    };
    // Seuls les propriétaires ont ces personnes (la case reste cochée en mémoire si l'on change de catégorie puis revient)
    const maj = () => { const proprio = !cat || cat.value === "Propriétaire"; zoneCase.hidden = !proprio; bloc.hidden = !(proprio && caseG.checked); majMode(); };
    const remplir = (c) => {
      courant = c || {}; const g0 = courant.gestionnaire || {};
      const { autres, ...p } = g0;
      liste = [{ ...p, id: p.id || "principal", type: typeDe(p) }, ...(Array.isArray(autres) ? autres.map((x) => ({ ...x, type: typeDe(x) })) : [])];
      caseG.checked = !!g0.actif;
      afficher(0); dessinerListe(); maj();
    };
    caseG.addEventListener("change", () => { maj(); if (caseG.checked) ($("type").value === "externe" && !$("societe").value ? $("societe") : $("prenom")).focus(); });
    $("type").addEventListener("change", () => { majMode(); garder(); dessinerListe(); });
    $("signe").addEventListener("change", majMode);
    ["societe", "prenom", "nom", "civilite"].forEach((k) => $(k).addEventListener("change", () => { garder(); dessinerListe(); }));
    selListe?.addEventListener("change", () => { garder(); afficher(Number(selListe.value)); dessinerListe(); });
    const ajouter = () => { garder(); const n = { id: nouvelId(), type: "interne", copie: true }; liste.push(n); afficher(liste.length - 1); if (selBien) choixBien = n.id; dessinerListe(); $("prenom").focus(); };
    selBien?.addEventListener("change", () => {
      garder();
      if (selBien.value === "nouveau") return ajouter();
      choixBien = selBien.value; dessinerListe();
    });
    $("ajouter")?.addEventListener("click", ajouter);
    $("retirer").addEventListener("click", () => {
      if (liste.length < 2) return;
      const parti = liste[idx];
      liste.splice(idx, 1); if (choixBien === parti.id) choixBien = liste[0]?.id || "";
      afficher(Math.min(idx, liste.length - 1)); dessinerListe();
    });
    cat?.addEventListener("change", maj);
    remplir(courant);
    // Annuaire officiel : SIREN et siège remplis seuls (les champs du propriétaire ne sont jamais touchés)
    const sel = (k) => `#g_${k}`, absent = "#g_absent";
    window.Entreprises?.brancher(f, { champs: { societe: sel("societe"), siren: sel("siren"), tva: absent, forme: absent, capital_social: absent, rcs: absent, rna: absent, code_postal: sel("code_postal"), ville: sel("ville") },
      poserAdresse: window.Adresses?.brancher(f, { adresse: sel("adresse"), code_postal: sel("code_postal"), ville: sel("ville") }) });
    // Le même cabinet gère souvent plusieurs propriétaires : on le reprend d'un clic (gestionnaires externes seulement)
    API.liste("contacts").then((l) => {
      const vus = new Map();
      l.filter((c) => c.id !== courant.id).flatMap(entrees).filter((g) => typeDe(g) === "externe" && g.societe).forEach((g) => { const k = `${g.societe}|${g.email}`.toLowerCase(); if (!vus.has(k)) vus.set(k, g); });
      if (!vus.size) return;
      const choix = [...vus.values()].sort((a, b) => a.societe.localeCompare(b.societe, "fr"));
      $("reprendre").insertAdjacentHTML("beforeend", choix.map((g, i) => `<option value="${i}">${e([g.societe, personne(g), g.email].filter(Boolean).join(" · "))}</option>`).join(""));
      majMode();
      $("reprendre").addEventListener("change", (ev) => {
        const g = choix[ev.target.value]; if (!g) return;
        CHAMPS.filter((k) => !["notes", "type", "lien", "signe", "pouvoir_le"].includes(k)).forEach((k) => { const el = $(k); if (el) el.value = ""; });
        poser({ ...g, notes: undefined, type: undefined, lien: undefined, signe: undefined, pouvoir_le: undefined }); $("type").value = "externe"; $("copie").checked = g.copie !== false;
        garder(); dessinerListe();
      });
    }).catch(() => {});
    const remplie = (g) => CHAMPS.filter((k) => !["type", "signe", "lien"].includes(k)).some((k) => g[k]);
    return {
      remplir,
      // Le choix fait pour ce bien : id de la personne ou « dirigeant » ; "" quand la case n'est pas cochée
      pourBien: () => (selBien && caseG.checked && !bloc.hidden ? selBien.value : ""),
      // Ce qui s'enregistre dans contacts.gestionnaire ; null tant que rien n'a jamais été saisi
      lire() {
        garder();
        const pleines = liste.filter(remplie);
        const actif = caseG.checked && (!cat || cat.value === "Propriétaire");
        if (!pleines.length) return courant.gestionnaire ? { ...courant.gestionnaire, actif: false } : null;
        const [p, ...autres] = pleines;
        return { ...p, actif, autres };
      },
      // Contrôles en plus des règles de saisie (téléphone à 10 chiffres, e-mail avec @ et point) ; affiche la personne en cause
      erreur() {
        if (bloc.hidden) return "";
        garder();
        const dirigeant = { email: f.querySelector('[name="email"]')?.value, telephone: f.querySelector('[name="telephone"]')?.value, portable: f.querySelector('[name="portable"]')?.value };
        for (let i = 0; i < liste.length; i++) {
          const g = liste[i];
          if ((i > 0 || (selBien && choixBien === "dirigeant")) && !remplie(g)) continue;
          const t = typeDe(g), meme = memeCoordonnees(dirigeant, g);
          const msg = t === "externe" && !g.societe ? "Indiquez la société du gestionnaire."
            : t !== "externe" && !g.nom ? "Indiquez le nom de la personne avec qui vous échangez."
            : !g.telephone ? `Indiquez le téléphone de ${personne(g) || "cette personne"}.`
            : !valide(g.email) ? `Indiquez l'e-mail de ${personne(g) || "cette personne"} : les mails lui sont adressés.`
            : g.signe && chiffres(g.portable).length !== 10 ? `${personne(g)} signe : indiquez son portable, il reçoit le code SMS de la signature.`
            : aSociete(g) && g.siren && !UI.Identifiants.sirenValide(g.siren) ? "Le SIREN de la société de cette personne n'existe pas : vérifiez les chiffres."
            : meme === "email" ? `${personne(g)} a le même e-mail que le dirigeant : chacun doit avoir le sien, sinon la signature du dirigeant partirait chez cette personne.`
            : meme === "telephone" ? `${personne(g)} a le même téléphone que le dirigeant : chacun doit avoir le sien (code SMS de la signature).`
            : "";
          if (msg) { if (i !== idx || bloc.classList.contains("g-dirigeant")) { if (selBien) choixBien = g.id; afficher(i); dessinerListe(); } return msg; }
        }
        return "";
      },
    };
  }

  // ---------- Envois hors Outlook (DocuSign, lettre de fin de mandat) ----------
  // Case « copie », cochée d'office, décochable : la personne, ou le propriétaire quand la personne signe pour lui (1.150.0) ;
  // rien s'il n'y a personne à mettre en copie
  // signature = false : simple mail au propriétaire (lettre de fin de mandat), la personne seule en copie
  function caseCopie(c, id = "g_copie_envoi", signature = true) {
    const [x] = signature ? copiesSignature(c) : copie(c), g = de(c);
    if (!x) return "";
    const qui = signature && signe(c) ? `<b>${e(nomProprio(c))}</b>, le propriétaire` : `<b>${e(nomCourt(g))}</b>, ${role(g)}`;
    return `<label class="case large gest-copie"><input type="checkbox" id="${id}" checked><span>Copie à ${qui} <span class="aide">(${e(x.email)})</span> : reçoit le mail et le document signé, sans signer</span></label>`;
  }
  const copiesChoisies = (f, c, id = "g_copie_envoi", signature = true) => (f.querySelector("#" + id)?.checked ? (signature ? copiesSignature(c) : copie(c)).map((x) => ({ email: x.email, nom: x.nom.replace(/ \([^()]*\)$/, "") })) : []);

  // ---------- Affichage (fiche du contact, fiche du bien) ----------
  function carteUne(g) {
    const lien = (t, href) => `<a href="${e(href)}">${e(t)}</a>`;
    const ligne = (icone, valeur, detail = "") => valeur ? `<li>${ico(icone)}<span>${valeur}${detail ? `<span class="detail"> · ${e(detail)}</span>` : ""}</span></li>` : "";
    const t = typeDe(g);
    const lignes = (t === "externe" ? ligne("user", e(personne(g)), accord(g.fonction, g.civilite)) : "")
      + ligne("phone", g.telephone ? lien(g.telephone, `tel:${g.telephone.replace(/\s/g, "")}`) : "")
      + ligne("phone", g.portable ? lien(g.portable, `tel:${g.portable.replace(/\s/g, "")}`) : "", g.portable ? "portable" : "")
      + ligne("mail", g.email ? lien(g.email, `mailto:${g.email}`) : "", g.copie === false ? "reçoit les mails, sans copie au dirigeant" : "reçoit les mails, dirigeant en copie");
    const titre = t === "externe" ? g.societe : [g.prenom, g.nom].filter(Boolean).join(" ");
    const sous = t === "externe" ? [TYPES.externe.carte, g.siren ? `SIREN ${UI.Identifiants.formatSiren(g.siren)}` : "", [g.code_postal, g.ville].filter(Boolean).join(" ")].filter(Boolean).join(" · ")
      : [TYPES[t].carte, t === "proche" ? g.lien : accord(g.fonction, g.civilite), t === "conseil" ? g.societe : ""].filter(Boolean).join(" · ");
    const p = g.pouvoir;
    const sig = g.signe ? `<p class="petit gest-notes"><b>Signe les documents</b> à la place du dirigeant, avec un pouvoir écrit${p?.reference ? ` n° ${e(p.reference)}` : ""}${g.pouvoir_le ? ` du ${e(dateFr(g.pouvoir_le))}` : ""}${p?.statut === "signe" ? (p.tous ? ", pour tous les biens" : "") : ", à faire signer"}.</p>` : "";
    return `<div class="proprio-tete"><span class="case-ico">${ico("key")}</span><div><b>${e(titre || "")}</b>${sous ? `<span class="petit">${e(sous)}</span>` : ""}</div></div>
      ${lignes ? `<ul class="proprio-lignes">${lignes}</ul>` : ""}${sig}${g.notes ? `<p class="petit gest-notes">${e(g.notes)}</p>` : ""}`;
  }
  // Fiche du bien : la personne de ce bien ; fiche du contact (toutes = true) : toutes les personnes de la société
  function carte(c, { titre = true, toutes = false, bien = null } = {}) {
    const g = de(c);
    if (!g) return "";
    const autres = toutes ? entrees(c).filter((x) => x.id !== (g.id || "principal")) : [];
    const bouton = (x) => (x.signe && window.Pouvoir?.bouton ? Pouvoir.bouton(c, x, bien) : "");
    return `<div class="gest-carte">${titre ? `<div class="lbl">On échange avec</div>` : ""}
      ${carteUne(g)}${bouton(g)}
      ${autres.map((x) => `<div class="gest-autre">${carteUne(x)}${bouton(x)}</div>`).join("")}</div>`;
  }

  window.Gestionnaire = { de, pour, entrees, TYPES, typeDe, interne, aSociete, interlocuteur, destinataires, role, copie, html, brancher, carte, nomCourt, personne, caseCopie, copiesChoisies,
    signe, signataire, representant, qualite, justificatif, mentionPouvoir, copiesSignature, pouvoirCouvre, memeCoordonnees, refusSignataire };
})();

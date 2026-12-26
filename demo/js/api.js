// Accès aux données partagées de l'agence (Supabase) : comptes, contacts, biens, dossiers, documents, bibliothèque.
// Sans configuration (config.js vide), le logiciel bascule sur la démonstration locale (demo.js).
(function () {
  "use strict";
  const TABLES = ["annonces_references", "contacts", "biens", "dossiers", "documents", "ressources", "profils", "factures", "recherches", "pistes", "mandats", "pieces", "depenses", "consommations", "propositions", "selections", "rendez_vous", "bons_visite", "annonces", "passerelles", "diffusions", "signatures_docusign"];
  // Prospection (1.50.0, direction) : écoutée en direct sur un canal à part, ouvert pour la direction seulement. Tant que la mise à jour
  // de la base n'est pas passée (tables absentes), ce canal échoue seul : le direct des autres écrans n'est pas touché.
  const TABLES_DIRECTION = ["prospection_pistes", "prospection_veilles", "prospection_oppositions"];
  // Tournées de prospection (1.51.0) : chaque consultant reçoit en direct ses tournées, leurs arrêts et ses relances, sur un canal à
  // part lui aussi (tant que la base n'est pas en 1.51.0, il échoue seul)
  const TABLES_TOURNEES = ["prospection_tournees", "prospection_arrets", "prospection_relances"];
  // Colonnes de la liste des pistes : sans le texte des annonces, lu seulement à l'ouverture de la fiche
  const COLONNES_PISTES = "id, cle, source, motif, statut, priorite, priorite_auto, nouveau, societe, adresse, code_postal, commune, lat, lon, date_evenement, interlocuteurs, analyse, bien_id, cree_le, modifie_le";
  // 1.51.0 : avec l'enquête, le tri et le dernier échange (base pas encore mise à jour : la liste se lit sans eux)
  const COLONNES_PISTES_151 = COLONNES_PISTES + ", enquete, tri, dernier_echange";
  const tableAbsente = (m) => /schema cache|does not exist|relation .* not exist/i.test(String(m || ""));
  const sansAccents = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // Clé de recherche : sans accent, sans tiret ni apostrophe, « St » vaut « Saint »
  const cleRecherche = (t) => sansAccents(t).replace(/[-'’_]+/g, " ").replace(/\bst(e?)\b/g, "saint$1").replace(/\s+/g, " ").trim();

  // Recherche plein texte côté poste : tous les mots tapés doivent se retrouver dans la fiche.
  function correspond(ligne, q) {
    if (!q) return true;
    const brut = sansAccents(Object.values(ligne).map((v) => typeof v === "object" ? JSON.stringify(v) : v).join(" ")), texte = cleRecherche(brut);
    return sansAccents(q).split(/\s+/).filter(Boolean).every((mot) => brut.includes(mot) || texte.includes(cleRecherche(mot)));
  }
  // Noms, téléphones et e-mails d'un propriétaire : la société, la personne saisie, les dirigeants de l'annuaire et les personnes
  // avec qui on échange (gestionnaire, salarié, proche, conseil). Les numéros aussi sans espace : « 0612345678 » trouve « 06 12 34 56 78 ».
  function textePersonnes(c) {
    if (!c) return "";
    const g = c.gestionnaire, autres = g && Array.isArray(g.autres) ? g.autres : [];
    const gens = [c, ...(Array.isArray(c.dirigeants) ? c.dirigeants : []), ...(g ? [g] : []), ...autres];
    const t = gens.flatMap((x) => (x && typeof x === "object" ? [x.societe, x.prenom, x.nom, x.telephone, x.portable, x.email] : [])).filter((v) => v && typeof v === "string");
    return [...t, ...t.filter((v) => /\d/.test(v) && !v.includes("@")).map((v) => v.replace(/\D/g, ""))].join(" ");
  }
  // Tous les mots tapés se retrouvent dans le texte, avec ou sans tiret : « saint laurent du var » trouve « Saint-Laurent-du-Var »
  const contientMots = (texte, q) => { const t = cleRecherche(texte); return cleRecherche(q).split(" ").filter(Boolean).every((mot) => t.includes(mot)); };

  // ---------- Deux personnes sur la même fiche ----------
  // On compare trois versions : celle que j'ai ouverte (base), la mienne, celle de la base maintenant (actuel).
  // Ce que seul le collègue a changé est gardé, ce que seul moi ai changé est enregistré ;
  // il n'y a conflit que si nous avons changé tous les deux le même champ, avec des valeurs différentes.
  const vide = (v) => v == null || v === "";
  const stable = (v) => Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v;
  const pareil = (a, b) => (vide(a) && vide(b)) || JSON.stringify(stable(a)) === JSON.stringify(stable(b));
  const objet = (v) => v && typeof v === "object" && !Array.isArray(v);
  function fusionner(base, mien, actuel, chemin, conflits) {
    if (pareil(mien, base)) return actuel; // je n'y ai pas touché : on garde la version du collègue
    if (pareil(actuel, base) || pareil(actuel, mien)) return mien; // seul moi l'ai changé (ou nous avons mis la même chose)
    if (objet(base) && objet(mien) && objet(actuel)) { // détails : on descend d'un cran, clé par clé
      const r = {};
      new Set([...Object.keys(base), ...Object.keys(mien), ...Object.keys(actuel)]).forEach((k) => {
        const v = k in mien ? fusionner(base[k], mien[k], actuel[k], [...chemin, k], conflits) : actuel[k];
        if (v !== undefined) r[k] = v;
      });
      return r;
    }
    conflits.push({ chemin, mien, actuel });
    return mien;
  }

  function creerSupabase(cfg) {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "mosaic-session" },
    });
    const cache = {};
    const partiesMasquees = new Map(); // 1.184.0 : fiche sans coordonnées de l'autre partie, par identifiant de contact
    // 1.138.0 (Joseph, 18/12/2026 : « que tout soit ultra fluide ») : ce qui est déjà en mémoire sert sans relire la base.
    // Les tables suivies en direct sont effacées de la mémoire dès qu'un collègue, une passerelle ou moi-même y change quelque
    // chose : tant que la liaison en direct tient, la copie en mémoire est donc exacte. Elle est quand même relue au bout de
    // 10 minutes quand un écran demande du frais. Les biens des collègues ne sont pas annoncés en direct : leur liste est relue
    // en fond toutes les minutes, sans faire attendre l'écran.
    // Une même table demandée plusieurs fois en même temps (plusieurs blocs d'un écran) n'est lue qu'une fois.
    const SUIVIES = new Set(TABLES.filter((t) => t !== "annonces_references")); // tables diffusées en direct par la base
    const luLe = {}, enVol = new Map(), versions = {}, rpcEnVol = new Map();
    const LECTURES = new Set(["bien_diffusable", "dossier_diffusable", "visites_du_bien", "propositions_du_bien", "dossiers_des_biens", "recherches_anonymes", "pistes_anonymes", "vigilance", "mandats_a_renouveler", "archives_en_ligne", "historique"]);
    let enDirect = false;
    const oublier = (t) => { delete cache[t]; enVol.delete(t); versions[t] = (versions[t] || 0) + 1; };
    const toutOublier = () => { Object.keys(cache).forEach(oublier); [...enVol.keys()].forEach(oublier); };
    const encoreFrais = (t) => enDirect && SUIVIES.has(t) && !!cache[t] && Date.now() - (luLe[t] || 0) < 600000;
    function charger(table) {
      if (enVol.has(table)) return enVol.get(table);
      const version = versions[table] || 0;
      const p = (async () => {
        const ordre = { profils: "nom", mandats: "numero", depenses: "nom", rendez_vous: "debut" }[table] || "cree_le";
        // 1.179.1 : sb.from et non de() : l'écran qui lit la liste est déjà noté par liste(). La lecture d'avance de l'ouverture du
        // logiciel (prechauffer) ne doit pas faire croire au premier écran qu'il montre toutes ces tables : sinon le moindre
        // changement ailleurs (le coût d'un texte d'annonce noté pour Dépenses) le redessinait et effaçait le texte généré.
        let l = verifier(await sb.from(table).select("*").order(ordre, { ascending: ["profils", "depenses"].includes(table) }).limit(5000));
        // Biens des collègues (1.127.1, choix de Joseph du 10/12/2026) : visibles pour les proposer à ses clients, mais sans
        // adresse exacte, notes, cadastre ni accès ; la base les donne à part, déjà masqués (biens_equipe)
        if (table === "biens") l = [...l, ...(await biensEquipe())].sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le)));
        // Changé pendant la lecture : la réponse sert à cet écran, mais n'est pas gardée en mémoire
        if ((versions[table] || 0) === version) { cache[table] = l; luLe[table] = Date.now(); if (table === "biens") cache.biensLe = luLe.biens; }
        return l;
      })().finally(() => { if (enVol.get(table) === p) enVol.delete(table); });
      enVol.set(table, p);
      return p;
    }
    let moi = null, roleChange = false, jetonTelephone = null;
    const verifier = ({ data, error }) => { if (error) throw new Error(traduire(error.message)); return data; };
    // Mes propres enregistrements (ligne ou table, avec l'heure) : l'écran qui les a faits est déjà à jour,
    // la mise à jour en direct les ignore donc pour ne pas redessiner l'écran une deuxième fois.
    const ecrits = new Map();
    // 1.47.3 : heure de mon dernier enregistrement. Un enregistrement en déclenche souvent d'autres dans la base (statut du
    // bien recalculé après un mandat, annonces après le bien, proposition après une visite…) : ces échos-là viennent de moi aussi.
    let dernierEcrit = 0;
    const noter = (table, id) => { dernierEcrit = Date.now(); ecrits.set(id || "table:" + table, dernierEcrit); };
    const recent = (cle) => Date.now() - (ecrits.get(cle) || 0) < 4000;
    // Une ligne que je viens d'enregistrer : seul le premier écho est le mien. Ce qui arrive ensuite sur la même ligne
    // vient d'ailleurs (la passerelle Leboncoin qui répond « En ligne » ou « Retirée », un collègue) et doit s'afficher (1.43.0).
    const mienLigne = (id) => { const ok = !!id && recent(id); if (ok) { ecrits.delete(id); vus.set(id, Date.now()); } return ok; };
    // 1.103.3 : après l'enregistrement, la ligne est notée une seconde fois (son écho peut arriver après la réponse). Si l'écho
    // est déjà arrivé, on ne la note plus : sinon le changement suivant d'un collègue sur cette ligne, dans les 4 secondes,
    // était pris pour le mien et ne s'affichait pas (vu à l'essai du 25/11/2026 : direction qui modifie juste après l'agent).
    const vus = new Map();
    const confirmer = (table, id, depuis) => { if ((vus.get(id) || 0) < depuis) noter(table, id); else dernierEcrit = Date.now(); };
    let canal = null, canalDirection = null, canalTournees = null, canalSite = null, canalBaux = null, canalOffres = null, canalEdl = null;
    // 1.47.3 : tables lues par l'écran affiché (et ses fenêtres) depuis qu'on l'a ouvert. Un changement ailleurs dans une
    // autre table ne le concerne pas : rien à redessiner, pas de bandeau « Des informations ont changé ».
    const lues = new Set();
    const de = (table) => { lues.add(table); return sb.from(table); };
    // Biens des collègues, masqués par la base (adresse, notes, cadastre, accès, position) : en lecture seule
    const biensEquipe = async (ids = null) => {
      const { data, error } = await sb.rpc("biens_equipe", ids ? { p_ids: ids } : {});
      if (error) { if (/biens_equipe|PGRST202|404/.test(`${error.code} ${error.message}`)) return []; throw new Error(error.message); } // base pas encore à jour
      return (data || []).map((x) => ({ ...x, masque: true }));
    };

    // Clé secrète de cet ordinateur (1.52.0), gardée après « Se déconnecter » : c'est elle qui fait reconnaître l'ordinateur
    function cleOrdinateur(creer) {
      const CLE = "mosaic-ordinateur";
      try {
        let v = localStorage.getItem(CLE);
        if (!v && creer) { v = [...crypto.getRandomValues(new Uint8Array(32))].map((o) => o.toString(16).padStart(2, "0")).join(""); localStorage.setItem(CLE, v); }
        return v || "";
      } catch { return ""; }
    }

    async function chargerMoi(user, memoire = false) {
      if (!user) { moi = null; return null; }
      // 1.138.0 : à l'ouverture des Paramètres, fiche déjà en mémoire et à jour (équipe suivie en direct) : pas d'aller-retour
      const enMemoire = memoire && encoreFrais("profils") ? cache.profils.find((p) => p.id === user.id) : null;
      const { data } = enMemoire ? { data: enMemoire } : await de("profils").select("*").eq("id", user.id).maybeSingle();
      if (data && data.actif === false) { await sb.auth.signOut(); throw new Error("Ce compte a été désactivé. Contactez la direction."); }
      moi = { id: user.id, email: user.email, nom: data?.nom || user.email, role: data?.role || "conseiller", mdp_provisoire: !!data?.mdp_provisoire, fonction: data?.fonction || "", telephone: data?.telephone || "",
        civilite: data?.civilite || "", photo: data?.photo || "", prenom: data?.prenom || "", nom_famille: data?.nom_famille || "",
        accueil: data?.accueil ?? null }; // null tant que la base n'a pas reçu maj-1.54.0 : pas d'accueil guidé
      await chargerSansCommission();
      return moi;
    }
    // Case « Sans commission » (1.186.1, Joseph, 26/12/2026 : « je ne veux pas que les autres consultants voient ça ») : rangée à part
    // dans profils_commission. La direction lit tout, un consultant seulement sa propre ligne. null : base pas encore à jour (ancienne colonne).
    let sansCommission = null;
    async function chargerSansCommission() {
      const { data, error } = await sb.from("profils_commission").select("id, sans_commission");
      sansCommission = error ? null : new Map((data || []).map((x) => [x.id, x.sans_commission === true]));
    }

    return {
      demo: false,
      sansCommission: () => sansCommission,
      async session() { const { data } = await sb.auth.getSession(); return chargerMoi(data.session?.user); },
      moi: () => moi,
      async connexion(email, mdp) {
        const data = verifier(await sb.auth.signInWithPassword({ email, password: mdp }));
        return chargerMoi(data.user);
      },
      // 1.75.0 : compte désactivé (départ) ou session coupée par la direction → l'écran se ferme sur ce poste aussi
      async compteActif() {
        if (!moi) return true;
        const { data: u, error } = await sb.auth.getUser();
        if (error && /session|jwt|banned|not found|invalid/i.test(error.message || "") || (!error && !u?.user)) return false;
        const { data } = await sb.from("profils").select("actif, role").eq("id", moi.id).maybeSingle();
        if (data && data.actif === false) return false;
        // 1.140.0 (Joseph, 18/12/2026) : type de compte changé par la direction pendant que la personne est connectée
        // (Consultant passé en Direction, ou l'inverse) : sa fiche est relue, l'écran remet le menu à jour sans reconnexion
        if (data?.role && data.role !== moi.role && u?.user) { await chargerMoi(u.user); roleChange = true; }
        return true;
      },
      // Vrai une seule fois après un changement de type de compte vu par compteActif
      roleModifie() { const r = roleChange; roleChange = false; return r; },
      // Notifications de l'application iPhone (1.190.0) : ce téléphone est enregistré pour la personne connectée, retiré à la
      // déconnexion (un téléphone ne reçoit que les notifications de la dernière personne connectée dessus)
      async notificationsActiver() {
        const n = window.mosaicBureau?.notifications;
        if (!n || !moi) return false;
        const r = await n.activer();
        if (!r?.jeton) return false;
        verifier(await sb.rpc("appareil_enregistrer", { p_jeton: String(r.jeton), p_environnement: r.environnement === "sandbox" ? "sandbox" : "production" }));
        jetonTelephone = String(r.jeton);
        return true;
      },
      async deconnexion() {
        if (jetonTelephone) { try { await sb.rpc("appareil_retirer", { p_jeton: jetonTelephone }); } catch { /* le téléphone sera retiré par Apple ou au ménage */ } jetonTelephone = null; }
        for (const c of [canal, canalDirection, canalTournees, canalSite, canalBaux, canalOffres, canalEdl]) if (c) await sb.removeChannel(c);
        canal = canalDirection = canalTournees = canalSite = canalBaux = canalOffres = canalEdl = null;
        await sb.auth.signOut(); moi = null; toutOublier();
      },
      // Double authentification : code à 6 chiffres d'une application de codes sur le téléphone (exigé par la base pour tout lire).
      async mfaEtat() {
        const n = verifier(await sb.auth.mfa.getAuthenticatorAssuranceLevel());
        const f = verifier(await sb.auth.mfa.listFactors());
        return { ok: n.currentLevel === "aal2", facteur: (f.totp || []).find((x) => x.status === "verified")?.id || null };
      },
      async mfaInscrire() {
        // Une installation commencée puis abandonnée est effacée avant d'en refaire une
        const f = verifier(await sb.auth.mfa.listFactors());
        for (const x of (f.all || []).filter((y) => y.factor_type === "totp" && y.status !== "verified")) verifier(await sb.auth.mfa.unenroll({ factorId: x.id }));
        const d = verifier(await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Mosaic Center ${new Date().toISOString().slice(0, 10)}`, issuer: "Mosaic" }));
        return { id: d.id, uri: d.totp.uri, qr: d.totp.qr_code, secret: d.totp.secret };
      },
      // Changement de téléphone : le code actuel et les ordinateurs reconnus sont retirés, le QR code sera redemandé à la prochaine connexion
      async mfaRetirer() { verifier(await sb.rpc("retirer_mon_code")); },
      // Partage d'un document depuis l'application iPhone (AirDrop, WhatsApp, Mail…) : inscrit au journal des partages (1.80.0)
      async noterPartage(fichier, vers) { verifier(await sb.rpc("noter_partage", { p_fichier: String(fichier || ""), p_vers: String(vers || "") })); },
      async mfaVerifier(factorId, code) { verifier(await sb.auth.mfa.challengeAndVerify({ factorId, code })); },
      // 1.52.0 : ordinateur reconnu. Après un code juste, cet ordinateur est retenu (clé secrète gardée ici, empreinte seule
      // dans la base) ; aux connexions suivantes ici, la base accepte la connexion sans redemander le code.
      async mfaRetenirOrdinateur() {
        const nom = /Mac/i.test(navigator.userAgent) ? "Mac" : /Windows/i.test(navigator.userAgent) ? "PC Windows" : "Ordinateur";
        verifier(await sb.rpc("retenir_ordinateur", { p_cle: cleOrdinateur(true), p_nom: `${nom} · ${new Date().toLocaleDateString("fr-FR")}` }));
      },
      async mfaReconnaitreOrdinateur() {
        const cle = cleOrdinateur(false);
        if (!cle) return false;
        const r = await sb.rpc("reconnaitre_ordinateur", { p_cle: cle });
        return !r.error && r.data === true;
      },
      async changerMotDePasse(mdp) {
        verifier(await sb.auth.updateUser({ password: mdp }));
        verifier(await sb.rpc("mot_de_passe_change"));
        if (moi) moi.mdp_provisoire = false;
      },

      // Accueil guidé (1.54.0) : l'agent note son avancement et signale une erreur sur ses informations
      async accueilNoter(etape) { const a = verifier(await sb.rpc("accueil_noter", { p_etape: etape })); if (moi && a) moi.accueil = a; return a; },
      async accueilSignaler(texte) { verifier(await sb.rpc("accueil_signaler", { p_texte: texte })); },

      async liste(table, { q = "", filtre = null, rafraichir = false } = {}) {
        if (!TABLES.includes(table)) throw new Error("Table inconnue");
        lues.add(table); // même quand la liste vient de la mémoire du poste
        // Liaison en direct active : la mémoire est à jour, « rafraîchir » ne relit la base que si elle date (1.138.0)
        if (rafraichir && encoreFrais(table)) rafraichir = false;
        // Biens des collègues : la base ne les annonce pas en direct (masqués), la liste est donc relue toutes les minutes au plus
        // (en fond quand la liaison en direct tient : l'écran s'ouvre avec la liste en mémoire, le suivant aura la nouvelle)
        if (table === "biens" && cache.biens && Date.now() - (cache.biensLe || 0) > 60000) {
          if (encoreFrais("biens")) charger("biens").catch(() => {}); else rafraichir = true;
        }
        const lignes = cache[table] && !rafraichir ? cache[table] : await charger(table);
        return lignes.filter((l) => (!filtre || filtre(l)) && correspond(l, q));
      },
      // Recherche d'un bien (1.186.2, Joseph, 26/12/2026) : en plus de la fiche du bien, le texte tapé peut être le propriétaire (société,
      // dirigeant) ou la personne avec qui on échange (interlocuteur, gestionnaire) : nom, téléphone ou e-mail. Seuls comptent les
      // propriétaires que la base me laisse lire : un consultant ne retrouve jamais par ce moyen le propriétaire d'un bien d'un collègue.
      async chercherBiens(q, { filtre = null } = {}) {
        const qv = String(q || "").trim();
        const biens = await this.liste("biens", { filtre });
        if (!qv) return biens;
        const C = new Map((await this.liste("contacts").catch(() => [])).map((c) => [c.id, c]));
        return biens.filter((b) => correspond({ ...b, _proprietaire: textePersonnes(C.get(b.proprietaire_id)) }, qv));
      },
      // frais : relit toujours la base (avant d'enregistrer une fiche complétée à partir de sa version actuelle)
      // Fiches sans coordonnées de l'autre partie d'un dossier partagé, rendues par la base (dossier_parties)
      async obtenir(table, id, { frais = false } = {}) {
        if (!id) return null;
        // Fiche déjà en mémoire et à jour (1.138.0) : ouverte tout de suite, sans aller-retour vers la base
        if (!frais && encoreFrais(table)) { const l = cache[table].find((x) => x.id === id); if (l) { lues.add(table); return structuredClone(l); } }
        const l = verifier(await de(table).select("*").eq("id", id).maybeSingle());
        if (!l && table === "biens") return (await biensEquipe([id]))[0] || null; // bien d'un collègue : sans adresse ni notes
        if (!l && table === "contacts") return partiesMasquees.has(id) ? structuredClone(partiesMasquees.get(id)) : null; // autre partie d'une affaire à deux consultants (1.184.0)
        return l;
      },
      // Lecture d'avance (1.138.0) : juste après l'ouverture du logiciel, les listes les plus utilisées sont lues en fond,
      // pour que les écrans suivants s'ouvrent sans attendre
      prechauffer(tables) { tables.filter((t) => TABLES.includes(t) && !cache[t]).forEach((t) => charger(t).catch(() => {})); },
      // base (facultatif) : la fiche telle qu'elle était quand on l'a ouverte. Si un collègue l'a modifiée
      // entre-temps, ses changements sont gardés ; s'il a changé les mêmes champs, l'enregistrement est refusé
      // (erreur avec .conflit : champs en cause, sa version, son nom) pour que personne n'écrase le travail de l'autre.
      async enregistrer(table, obj, opts = {}) {
        // 1.142.0 : fiche d'un bien enregistrée par la direction, ses annonces en ligne suivent tout de suite (Annonces.enDirect)
        if (table === "biens" && obj.id) {
          const r = await (window.Annonces?.enDirect ? window.Annonces.enDirect(obj.id, () => this.enregistrerBrut(table, obj, opts)) : this.enregistrerBrut(table, obj, opts));
          window.Selections?.suivreBien?.(obj.id); // mini-sites déjà envoyés : ils suivent la fiche (20/12/2026)
          return r;
        }
        return this.enregistrerBrut(table, obj, opts);
      },
      async enregistrerBrut(table, obj, { base = null } = {}) {
        if (obj.id && base?.modifie_le) return this.enregistrerSansEcraser(table, obj, base);
        const o = { ...obj };
        if (!o.id) { delete o.id; o.cree_par = moi?.id; }
        const depuis = Date.now(); noter(table, o.id);
        o.modifie_le = new Date().toISOString();
        if (["documents", "ressources", "pieces"].includes(table)) delete o.modifie_le;
        // Ligne existante : une vraie mise à jour. Un upsert passe d'abord par les contrôles « nouvelle ligne » de la base
        // (déclencheurs BEFORE INSERT, avec les valeurs par défaut des colonnes absentes), qui peuvent le refuser à tort
        // (diffusions, annonces : essai Leboncoin du 04/11/2026). Rien de mis à jour : la ligne est nouvelle, on l'insère.
        let ligne = null;
        if (o.id) { const { id: cle, ...champs } = o; ligne = verifier(await de(table).update(champs).eq("id", cle).select().maybeSingle()); }
        if (!ligne) ligne = verifier(await de(table).upsert(o).select().single());
        confirmer(table, ligne.id, depuis); oublier(table);
        return ligne;
      },
      async enregistrerSansEcraser(table, obj, base) {
        const o = { ...obj };
        delete o.modifie_le; delete o.cree_par; delete o.modifie_par;
        const depuis = Date.now(); noter(table, o.id);
        let version = base.modifie_le, champs = o;
        for (let essai = 0; essai < 4; essai++) {
          const ligne = verifier(await de(table).update({ ...champs, modifie_le: new Date().toISOString() }).eq("id", o.id).eq("modifie_le", version).select().maybeSingle());
          if (ligne) { confirmer(table, o.id, depuis); oublier(table); return ligne; }
          // Personne n'a été mis à jour : la fiche a changé depuis son ouverture (ou elle n'est plus accessible)
          const actuel = verifier(await de(table).select("*").eq("id", o.id).maybeSingle());
          if (!actuel) throw new Error("Cette fiche a été supprimée, ou vous n'y avez plus accès.");
          const conflits = [];
          champs = { id: o.id };
          Object.keys(o).filter((k) => k !== "id").forEach((k) => { const v = fusionner(base[k], o[k], actuel[k], [k], conflits); if (!pareil(v, actuel[k])) champs[k] = v; });
          if (conflits.length) {
            const profils = await this.liste("profils").catch(() => []);
            const par = actuel.modifie_par === moi?.id ? "vous (depuis une autre action)" : profils.find((x) => x.id === actuel.modifie_par)?.nom || "un collègue";
            const heure = new Date(actuel.modifie_le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
            const err = new Error(`Cette fiche a été modifiée à ${heure} par ${par}, pendant que vous la modifiiez aussi.`);
            err.conflit = { conflits, actuel, par, heure };
            oublier(table);
            throw err;
          }
          if (Object.keys(champs).length === 1) { oublier(table); return actuel; } // le collègue a déjà mis exactement la même chose
          version = actuel.modifie_le; // il a changé d'autres champs : les siens sont gardés, on applique seulement les miens
        }
        throw new Error("La fiche change sans arrêt en ce moment : réessayez dans un instant.");
      },
      // Mise à jour seulement si la ligne n'a pas changé depuis sa lecture (colonne témoin, par exemple « donnees->>modifie_le »).
      // Renvoie null si quelqu'un l'a modifiée entre-temps : à relire et réunir avant de réessayer (état des lieux, 1.127.1).
      async enregistrerSi(table, id, champs, temoin, valeur) {
        const depuis = Date.now(); noter(table, id);
        const q = de(table).update(champs).eq("id", id);
        const ligne = verifier(await (valeur == null ? q.is(temoin, null) : q.eq(temoin, valeur)).select().maybeSingle());
        if (ligne) { confirmer(table, ligne.id, depuis); oublier(table); }
        return ligne;
      },
      // Mise à jour de quelques champs d'une ligne existante (factures : jamais d'insertion par ce chemin)
      async modifier(table, id, champs) {
        if (table === "biens" && !("annonce_modif" in champs)) {
          const r = await (window.Annonces?.enDirect ? window.Annonces.enDirect(id, () => this.modifierBrut(table, id, champs)) : this.modifierBrut(table, id, champs));
          window.Selections?.suivreBien?.(id);
          return r;
        }
        return this.modifierBrut(table, id, champs);
      },
      async modifierBrut(table, id, champs) {
        noter(table, id);
        const ligne = verifier(await de(table).update({ ...champs, modifie_le: new Date().toISOString() }).eq("id", id).select().single());
        oublier(table);
        return ligne;
      },
      // Fonctions de la base (liens entre conseillers, avancement d'un client) : les données changées sont relues ensuite.
      async rpc(nom, args = {}) {
        // 1.75.0 : fin de mandat et archives touchent le bien, le registre, les pièces, les annonces et les visites
        const fin = ["biens", "mandats", "pieces", "annonces", "diffusions", "rendez_vous"];
        const touchees = { mentionner_mandat: ["mandats"], avancer_piste: ["pistes", "dossiers", "biens", "recherches"], fin_de_mandat: fin, desarchiver_bien: fin, site_rafraichir: ["diffusions"] }[nom] || [];
        // 1.138.0 : une lecture déjà en route (même fonction, mêmes paramètres, demandée par deux blocs du même écran) n'est faite qu'une fois
        const cle = LECTURES.has(nom) ? nom + JSON.stringify(args) : "";
        if (cle && rpcEnVol.has(cle)) return rpcEnVol.get(cle).then((r) => structuredClone(r));
        touchees.forEach((t) => noter(t));
        const appel = (async () => verifier(await sb.rpc(nom, args)))();
        if (cle) { rpcEnVol.set(cle, appel); appel.finally(() => rpcEnVol.delete(cle)).catch(() => {}); }
        const r = await appel;
        touchees.forEach((t) => oublier(t));
        return r;
      },
      // 1.75.0 : la base refuse sans erreur une suppression non autorisée (aucune ligne) ; on le dit clairement
      async supprimer(table, id) {
        noter(table, id); const l = verifier(await de(table).delete().eq("id", id).select("id")); oublier(table);
        if (Array.isArray(l) && !l.length) throw new Error("Suppression refusée : seule la direction peut supprimer.");
      },

      // Le numéro (MOS-050, MOS-051…) est attribué par la base, sans doublon possible entre deux postes.
      async creerDossier(obj) { return this.enregistrer("dossiers", { ...obj, numero: null }); },
      // Facture : numéro FA-001-MOS-050 attribué par la base (compteur continu, réservé à la direction).
      async creerFacture(obj) {
        const o = { ...obj, cree_par: moi?.id };
        delete o.id; delete o.numero; delete o.compteur;
        noter("factures");
        const ligne = verifier(await de("factures").insert(o).select().single());
        oublier("factures");
        return ligne;
      },

      // Mandat : inscrit au registre, numéro MV-001 (ML-002…) attribué par la base dans l'ordre d'inscription. L'inscription ne se modifie plus.
      async creerMandat(obj) {
        const o = { ...obj };
        ["id", "numero", "reference", "mentions", "inscrit_le", "cree_par", "cree_par_nom"].forEach((k) => delete o[k]);
        noter("mandats");
        const ligne = verifier(await de("mandats").insert(o).select().single());
        oublier("mandats");
        return ligne;
      },

      // 1.75.0 : un avis de valeur ou une photo originale ne s'écrase pas (chemins toujours neufs) ; seules les versions
      // dérivées d'une photo (vignette « _v », version d'annonce « _a ») se refont à la place de l'ancienne
      // opts.cache : durée de cache en secondes (photos d'annonce et du site : marque des versions sans logo, voir vues/photos.js)
      async deposerFichier(bucket, chemin, blob, type, opts = {}) {
        // 1.141.0 : aussi les versions rangées du site (« _ws… », WebP), des cases de la fiche PDF (« _f… ») et la fiche du site
        const ecraser = bucket === "documents" ? false : bucket === "photos" ? /_(v|a|f\d+x\d+)(_-?\d+_-?\d+)?\.jpg$|_w(s|sm|sv|sx)(_-?\d+_-?\d+)?\.webp$|\/fiche-site-[^/]+\.pdf$/.test(chemin) : true;
        verifier(await sb.storage.from(bucket).upload(chemin, blob, { contentType: type, upsert: ecraser, ...(opts.cache ? { cacheControl: opts.cache } : {}) }));
        return chemin;
      },
      // Lien temporaire : 60 secondes pour une pièce (identité, Kbis, mandat signé), le temps de lancer le téléchargement ; chaque ouverture est notée au journal.
      // Plusieurs liens d'un coup (miniatures des biens dans les listes)
      async urlsFichiers(bucket, chemins) {
        if (!chemins.length) return [];
        const r = verifier(await sb.storage.from(bucket).createSignedUrls(chemins, 3600));
        return chemins.map((c) => r.find((x) => x.path === c)?.signedUrl || "");
      },
      // Fichier d'un compartiment public (mini-site : photos, cartes et fiches de la sélection, lisibles par le lien seul)
      urlPublique(bucket, chemin) { return sb.storage.from(bucket).getPublicUrl(chemin).data.publicUrl; },
      // telecharger : true, ou le nom du fichier à l'enregistrement (« Mosaic - Mandat signé ML-006.pdf » plutôt que le chemin du compartiment)
      async urlFichier(bucket, chemin, telecharger = false) {
        // Documents faits avant le 26/12/2026 : « MOSAIC - … » enregistré sous « Mosaic - … » (Joseph, 26/12/2026)
        if (telecharger === true) { const base = String(chemin).split("/").pop().replace(/^\d{14}_/, ""); if (/^MOSAIC - /.test(base)) telecharger = base; }
        if (typeof telecharger === "string") telecharger = telecharger.replace(/^MOSAIC - /, "Mosaic - ");
        const r = verifier(await sb.storage.from(bucket).createSignedUrl(chemin, ["pieces", "equipe", "commissions"].includes(bucket) ? 60 : 3600, telecharger ? { download: telecharger } : undefined));
        return r.signedUrl;
      },
      // Pièce du dossier : chemin unique, jamais d'écrasement (compartiment privé « pieces »)
      async deposerPiece(chemin, blob, type) { verifier(await sb.storage.from("pieces").upload(chemin, blob, { contentType: type, upsert: false })); return chemin; },
      async creerPiece(obj) { noter("pieces"); const l = verifier(await de("pieces").insert({ ...obj, cree_par: moi?.id }).select().single()); oublier("pieces"); return l; },
      // Espace client (1.154.0) : liens d'un bien et envois du client. Tant que le script SQL n'est pas collé, la base n'a pas ces
      // tables : les lectures rendent une liste vide et rien n'apparaît sur la fiche du bien.
      // Fiches de nouveaux biens en brouillon (1.163.0) : null tant que la base n'a pas reçu maj-1.163.0 (le poste garde alors le
      // brouillon pour lui seul)
      async brouillonsBiens() {
        const { data, error } = await sb.from("biens_brouillons").select("*").order("modifie_le", { ascending: false });
        if (error) { if (tableAbsente(error.message) || /biens_brouillons|PGRST205/.test(`${error.code} ${error.message}`)) return null; throw new Error(traduire(error.message)); }
        return data || [];
      },
      async brouillonBienEnregistrer({ id, contenu, modifie_le }) {
        const { data, error } = await sb.from("biens_brouillons").upsert({ id, contenu, modifie_le }).select("id, auteur_id, modifie_le").single();
        if (error) { if (tableAbsente(error.message) || /biens_brouillons|PGRST205/.test(`${error.code} ${error.message}`)) return null; throw new Error(traduire(error.message)); }
        return data;
      },
      async brouillonBienSupprimer(id) {
        const { error } = await sb.from("biens_brouillons").delete().eq("id", id);
        if (error && !tableAbsente(error.message) && !/biens_brouillons|PGRST205/.test(`${error.code} ${error.message}`)) throw new Error(traduire(error.message));
      },
      async espaces(bienId) {
        const { data, error } = await sb.from("espaces_proprietaire").select("id, bien_id, contact_id, nom, email, jeton, attendu_le, cree_le, ouvert_le, envoye_le, ferme_le, ferme_motif").eq("bien_id", bienId).order("cree_le", { ascending: false });
        return error ? [] : data || [];
      },
      async espaceDepots(bienId) {
        const { data, error } = await sb.from("espaces_depots").select("id, espace_id, bien_id, genre, cle, partie, fichier, nom_fichier, taille, valeur, statut, motif, cree_le").eq("bien_id", bienId).order("cree_le", { ascending: true });
        return error ? [] : data || [];
      },
      // Statistiques d'une annonce (1.180.0) : chiffres des portails jour par jour, compteur du site Mosaic, compte rendu envoyé chaque jeudi.
      // Tables absentes tant que la mise à jour SQL 1.180.0 n'est pas passée : listes vides, rien ne casse.
      async statsAnnonce(annonceId, diffusionIds = []) {
        const [j, s] = await Promise.all([
          diffusionIds.length ? sb.from("diffusions_stats_jours").select("diffusion_id, jour, stats").in("diffusion_id", diffusionIds).order("jour").limit(4000) : { data: [] },
          sb.from("site_stats").select("jour, evenement, n").eq("annonce_id", annonceId).order("jour").limit(4000)]);
        return { jours: j.error ? [] : j.data || [], site: s.error ? [] : s.data || [], pret: !s.error };
      },
      // Compte rendu envoyé chaque jeudi (1.180.0) : la case de l'annonce et les envois automatiques
      async compteRenduAuto(annonceId) {
        const { data, error } = await sb.from("comptes_rendus_auto").select("annonce_id, actif, arrete_par_client, modifie_le").eq("annonce_id", annonceId).maybeSingle();
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      async compteRenduAutoRegler(annonceId, actif) {
        return verifier(await sb.from("comptes_rendus_auto").upsert({ annonce_id: annonceId, actif: !!actif }, { onConflict: "annonce_id" }).select("annonce_id, actif, arrete_par_client, modifie_le").single());
      },
      async compteRenduEnvois(annonceId) {
        const { data, error } = await sb.from("comptes_rendus_envois").select("jour, reference, a, le, erreur").eq("annonce_id", annonceId).order("cree_le", { ascending: false }).limit(50);
        return error ? [] : data || [];
      },
      async espaceCreer(obj) { return verifier(await sb.from("espaces_proprietaire").insert({ ...obj, cree_par: moi?.id }).select("id, jeton, nom, email").single()); },
      async espaceModifier(id, champs) { return verifier(await sb.from("espaces_proprietaire").update(champs).eq("id", id).select("id, jeton, nom, email").single()); },
      async espaceTraiter(depot, accepte, motif = "") { return verifier(await sb.rpc("espace_traiter", { p_depot: depot, p_accepte: !!accepte, p_motif: motif })); },
      // 1.141.0 : copie faite par le serveur, d'un dépôt à l'autre (photos rangées → dépôt public du site), sans rien retélécharger
      async copierFichier(deBucket, de, versBucket, vers) { verifier(await sb.storage.from(deBucket).copy(de, vers, { destinationBucket: versBucket })); return vers; },
      async supprimerFichier(bucket, chemin) { verifier(await sb.storage.from(bucket).remove([chemin])); },
      // Noms des fichiers d'un dossier du compartiment (versions annonce des photos d'un bien)
      // opts.details : la liste complète du serveur (nom, metadata…) au lieu des seuls noms
      async listerFichiers(bucket, dossier, opts = {}) {
        const liste = verifier(await sb.storage.from(bucket).list(dossier, { limit: 1000 }));
        return opts.details ? liste : liste.map((f) => f.name);
      },
      // Leboncoin (fonction « leboncoin », direction) : « traiter » envoie tout de suite ce qui attend ; « verifier » relit l'état et les statistiques
      async leboncoin(action) {
        const r = await sb.functions.invoke("leboncoin", { body: { action } });
        if (r.error) { let m = ""; try { m = (await r.error.context?.json())?.erreur; } catch (e) { /* rien */ } throw new Error(m || "Leboncoin ne répond pas pour l'instant : l'envoi se fera au prochain passage automatique."); }
        return r.data;
      },

      // Dropbox (fonction « dropbox », 1.119.0, direction) : « connecter » donne la page Dropbox où accepter, « traiter » range ce qui
      // attend (tout, ou un seul bien avec { bien }), « tester », « deconnecter ». L'état se lit dans la base (dropbox_etat).
      async dropbox(action, plus = {}) {
        const r = await sb.functions.invoke("dropbox", { body: { action, ...plus } });
        if (r.error) { let m = ""; try { m = (await r.error.context?.json())?.erreur; } catch (e) { /* rien */ } throw new Error(m || "Dropbox ne répond pas pour l'instant : la copie se fera au prochain passage automatique."); }
        return r.data;
      },

      // Prospection (1.50.0, direction) : les pistes (sans le texte des annonces, par pages de 1 000) et les derniers passages de la veille.
      // Base pas encore mise à jour (1.50.0) : erreur avec .absente, l'écran l'explique au lieu d'afficher une erreur.
      async pistesProspection({ rafraichir = false } = {}) {
        lues.add("prospection_pistes");
        if (!cache.prospection_pistes || rafraichir) {
          const l = [];
          let colonnes = COLONNES_PISTES_151;
          for (let i = 0; i < 50000; i += 1000) {
            let { data, error } = await de("prospection_pistes").select(colonnes).order("date_evenement", { ascending: false, nullsFirst: false }).order("id").range(i, i + 999);
            // Base encore en 1.50.0 : pas de colonnes enquete, tri, dernier_echange
            if (error && colonnes === COLONNES_PISTES_151 && /column|colonne/i.test(error.message)) { colonnes = COLONNES_PISTES; i -= 1000; continue; }
            if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
            l.push(...data);
            if (data.length < 1000) break;
          }
          cache.prospection_pistes = l;
        }
        return cache.prospection_pistes.map((x) => ({ ...x }));
      },
      // ---------- Site web (1.81.0) : demandes venues du site, fiches en ligne, articles et guides ----------
      // Tant que la mise à jour de la base n'est pas passée, l'erreur porte « absente » : l'écran Site web l'explique.
      async siteDemandes({ rafraichir = false } = {}) {
        lues.add("site_demandes");
        if (!cache.site_demandes || rafraichir) {
          const { data, error } = await de("site_demandes").select("*").order("cree_le", { ascending: false }).limit(2000);
          if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
          cache.site_demandes = data;
        }
        return cache.site_demandes.map((x) => ({ ...x }));
      },
      // champs : { statut } (traitée ou rouverte) ou { conseiller_id } (la direction confie la demande à un agent)
      async siteSuivreDemande(id, champs) {
        noter("site_demandes", id); noter("contacts");
        const l = verifier(await de("site_demandes").update(champs).eq("id", id).select().single());
        oublier("site_demandes"); oublier("contacts");
        return l;
      },
      // 1.97.3 : fiche contact créée (ou retrouvée) depuis une demande du site, notée sur la demande
      async siteRelierDemande(id, contact, cree = false) {
        noter("site_demandes", id); noter("contacts");
        const l = verifier(await sb.rpc("site_demande_relier", { p_demande: id, p_contact: contact, p_cree: !!cree }));
        oublier("site_demandes"); oublier("contacts");
        return l;
      },
      async siteRelierClient(id, contact) {
        noter("contacts"); return verifier(await sb.rpc("site_client_relier", { p_client: id, p_contact: contact }));
      },
      async siteBiens() {
        const { data, error } = await sb.from("site_biens").select("annonce_id, bien_id, slug, operation, reference, type, titre, atout, ville, surface, loyer_annuel, prix, prix_fai, honoraires_payeur, details, photos, publie_le, modifie_le").order("publie_le", { ascending: false }).limit(2000);
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      // Photos de la fiche en ligne sur le site (1.138.10) : pour voir si leur ordre suit encore celui du bien
      async sitePhotos(annonce) {
        const { data, error } = await sb.from("site_biens").select("photos").eq("annonce_id", annonce).maybeSingle();
        if (error) throw new Error(traduire(error.message));
        return data?.photos || null;
      },
      // Posts Google des biens en ligne (1.148.0) : ceux que la direction a déjà publiés sur la fiche Google de l'agence
      async postsGoogle() {
        const { data, error } = await sb.from("posts_google").select("bien_id, operation, poste_le").limit(5000);
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      async postGoogleNoter(bien, operation) {
        return verifier(await sb.from("posts_google").upsert({ bien_id: bien, operation, poste_le: new Date().toISOString() }).select().single());
      },
      async siteArticles() {
        const { data, error } = await sb.from("site_contenus").select("*").order("modifie_le", { ascending: false }).limit(2000);
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      async siteEnregistrerArticle(obj) {
        const { id, ...champs } = obj;
        ["slug", "publie_le", "cree_par", "cree_le", "modifie_le", "modifie_par"].forEach((k) => delete champs[k]);
        return verifier(await (id ? sb.from("site_contenus").update(champs).eq("id", id) : sb.from("site_contenus").insert(champs)).select().single());
      },
      async siteSupprimerArticle(id) { verifier(await sb.from("site_contenus").delete().eq("id", id)); },
      // Page Équipe du site : rang et visibilité de chaque compte (aucune ligne : ordre par défaut, direction d'abord)
      async siteEquipe() {
        const { data, error } = await sb.from("site_equipe").select("profil_id, rang, visible");
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      async siteEnregistrerEquipe(lignes) {
        verifier(await sb.from("site_equipe").upsert(lignes.map((l) => ({ profil_id: l.profil_id, rang: l.rang, visible: l.visible, modifie_le: new Date().toISOString() })), { onConflict: "profil_id" }));
      },
      // Membres de l'équipe sans compte Mosaic Center (1.167.0) : montrés sur le site comme les comptes, rangés avec eux
      async membresSansCompte() {
        const { data, error } = await sb.from("equipe_sans_compte").select("*").order("cree_le");
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      async enregistrerMembreSansCompte(obj) {
        const { id, cree_le, photo, ...champs } = obj;
        champs.modifie_le = new Date().toISOString();
        return verifier(await (id ? sb.from("equipe_sans_compte").update(champs).eq("id", id) : sb.from("equipe_sans_compte").insert(champs)).select().single());
      },
      async supprimerMembreSansCompte(id) { verifier(await sb.from("equipe_sans_compte").delete().eq("id", id)); },
      async ordreMembresSansCompte(lignes) {
        for (const l of lignes) verifier(await sb.from("equipe_sans_compte").update({ rang: l.rang, visible: l.visible, modifie_le: new Date().toISOString() }).eq("id", l.id));
      },
      // Espace client du site : comptes ouverts par les visiteurs, avec leurs favoris et leurs recherches (lecture seule)
      async siteClients() {
        const [c, f, r] = await Promise.all([
          sb.from("site_clients").select("id, email, prenom, nom, telephone, societe, active_le, contact_id, connexion_le, cree_le").order("cree_le", { ascending: false }).limit(500),
          sb.from("site_favoris").select("client_id, bien_id, operation, titre, cree_le").order("cree_le", { ascending: false }).limit(5000),
          sb.from("site_recherches").select("client_id, nom, criteres, alerte, cree_le").order("cree_le", { ascending: false }).limit(5000)]);
        const err = c.error || f.error || r.error;
        if (err) throw Object.assign(new Error(traduire(err.message)), { absente: tableAbsente(err.message) });
        return c.data.map((x) => ({ ...x, favoris: f.data.filter((y) => y.client_id === x.id), recherches: r.data.filter((y) => y.client_id === x.id) }));
      },
      // Candidature : les fichiers (compartiment privé « candidatures ») partent d'abord, puis la ligne
      async siteSupprimerCandidature(d) {
        const fichiers = [d.details?.cv, d.details?.lettre].filter(Boolean);
        if (fichiers.length) verifier(await sb.storage.from("candidatures").remove(fichiers));
        verifier(await sb.rpc("site_supprimer_candidature", { p_id: d.id }));
        oublier("site_demandes");
      },
      async veillesProspection() {
        const { data, error } = await de("prospection_veilles").select("*").order("cree_le", { ascending: false }).limit(30);
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      // Fonction « prospection » : « nuit » lance la veille tout de suite (BODACC puis analyse), « analyser » l'analyse seule.
      // La réponse arrive tout de suite ; les pistes s'ajoutent ensuite, en direct, pendant une à deux minutes.
      async prospection(action, donnees = {}) {
        noter("prospection_veilles");
        const r = await sb.functions.invoke("prospection", { body: { action, ...donnees } });
        if (r.error) {
          let m = "";
          try { m = (await r.error.context?.json())?.erreur; } catch (e) { /* 404 ou réponse non JSON */ }
          throw new Error(m || (r.error.context?.status === 404 ? "La veille n'est pas encore installée sur le serveur." : "La veille ne répond pas pour l'instant : réessayez dans un instant."));
        }
        oublier("prospection_pistes");
        return r.data;
      },

      // Prospection, suite (1.51.0) : tournées et leurs arrêts, relances, liste d'opposition. Un consultant ne lit que ses tournées et
      // ses relances (règles de la base). Base pas encore mise à jour (1.51.0) : erreur avec .absente.
      async tourneesProspection() {
        const { data, error } = await de("prospection_tournees").select("*, arrets:prospection_arrets(*)").order("jour", { ascending: false, nullsFirst: true }).order("cree_le", { ascending: false }).limit(1000);
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        lues.add("prospection_arrets");
        return data.map((t) => ({ ...t, arrets: (t.arrets || []).sort((a, b) => a.ordre - b.ordre) }));
      },
      async relancesProspection({ faites = false } = {}) {
        let q = de("prospection_relances").select("*, piste:prospection_pistes(id, societe, adresse, code_postal, commune, lat, lon, motif, statut, date_evenement, interlocuteurs, enquete, tri), arret:prospection_arrets(id, tournee_id, fiche, resultat, note)");
        if (!faites) q = q.eq("statut", "a_faire");
        const { data, error } = await q.order("prevue_le").limit(3000);
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        lues.add("prospection_arrets"); lues.add("prospection_pistes");
        return data;
      },
      async oppositionsProspection() {
        const { data, error } = await de("prospection_oppositions").select("*").order("le", { ascending: false }).limit(10000);
        if (error) throw Object.assign(new Error(traduire(error.message)), { absente: tableAbsente(error.message) });
        return data;
      },
      async ajouterOpposition({ siren, nom }) {
        noter("prospection_oppositions");
        return verifier(await de("prospection_oppositions").insert({ siren, nom: nom || "", par: moi?.nom || "", origine: "direction" }).select().single());
      },
      async retirerOpposition(siren) { noter("prospection_oppositions"); verifier(await de("prospection_oppositions").delete().eq("siren", siren)); },
      // La tournée et ses arrêts d'un coup (numéro TO-001 et créneau de l'agenda donnés par la base)
      async creerTournee(p) { noter("prospection_tournees"); noter("rendez_vous"); return verifier(await sb.rpc("prospection_creer_tournee", { p })); },
      async modifierTournee(id, champs) {
        noter("prospection_tournees", id); noter("rendez_vous");
        return verifier(await de("prospection_tournees").update({ ...champs, modifie_le: new Date().toISOString() }).eq("id", id).select().single());
      },
      // Heures de passage décalées avec l'heure de départ de la tournée (direction)
      async heuresArrets(lignes) {
        noter("prospection_arrets");
        for (const l of lignes) verifier(await de("prospection_arrets").update({ heure: l.heure }).eq("id", l.id).select("id"));
      },
      // Compte rendu d'un arrêt, résultat d'une relance : la base tient la piste, l'agenda et la relance suivante
      async rapporterArret({ arret, resultat, note = "", rappel = null, rdv = null, qui = "societe" }) {
        ["prospection_arrets", "prospection_relances", "prospection_tournees", "prospection_pistes", "rendez_vous"].forEach((t) => noter(t));
        const r = verifier(await sb.rpc("prospection_rapporter", { p_arret: arret, p_resultat: resultat, p_note: note, p_rappel: rappel, p_rdv: rdv, p_qui: qui }));
        oublier("prospection_pistes"); oublier("rendez_vous");
        return r;
      },
      async faireRelance({ relance, resultat, note = "", date = null, rdv = null }) {
        ["prospection_relances", "prospection_pistes", "rendez_vous"].forEach((t) => noter(t));
        const r = verifier(await sb.rpc("prospection_relancer", { p_relance: relance, p_resultat: resultat, p_note: note, p_date: date, p_rdv: rdv }));
        oublier("prospection_pistes"); oublier("rendez_vous");
        return r;
      },

      // Comptes : seule la direction (rôle admin) peut créer, désactiver ou réinitialiser un compte.
      async comptes(action, donnees) {
        const r = await sb.functions.invoke("comptes", { body: { action, ...donnees } });
        if (r.error) {
          let msg = r.error.message;
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* réponse non JSON */ }
          throw new Error(msg);
        }
        oublier("profils");
        await chargerSansCommission().catch(() => {});
        return r.data;
      },

      // Étude de marché de l'avis de valeur (fonction « marche ») : annonces comparables cherchées sur internet, valeur et situation
      // proposées. Une à deux minutes. Renvoie { etude } ; le consultant relit tout avant de l'utiliser.
      async marche(bien) {
        const r = await sb.functions.invoke("marche", { body: bien });
        if (r.error) {
          // Fonction pas encore installée (404) ou injoignable : même message que sans clé
          let msg = "L'étude de marché automatique n'est pas encore branchée. Remplissez cette partie à la main.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        return r.data;
      },

      // Assistant de réponse (fonction « reponses », 1.42.0) : le message reçu sur une passerelle ou par e-mail, et Claude rédige
      // la réponse au ton MOSAIC. Renvoie { reponse: { objet, message, a_completer, alerte } } ; le consultant relit avant de copier.
      // Rédaction d'une transaction réalisée (fonction « transactions », 1.82.2) : rend { textes: { titre, resume, bref, bien,
      // secteur, mission, image_alt }, alerte }. Rien n'est enregistré : la direction relit puis enregistre elle-même.
      async transactionRediger(donnees) {
        const r = await sb.functions.invoke("transactions", { body: donnees });
        if (r.error) {
          let msg = "La rédaction par l'IA n'est pas encore branchée. Écrivez les textes à la main en attendant.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        return r.data;
      },
      // Demandes particulières (fonction « clauses », 1.118.0) : pour chaque demande des parties, une clause rédigée, son article et
      // un voyant (vert, orange, rouge, déjà prévue). Rien n'est enregistré par la fonction : le consultant relit dans le formulaire.
      async clausesRediger(donnees) {
        const r = await sb.functions.invoke("clauses", { body: donnees });
        if (r.error) {
          let msg = "La rédaction des clauses n'est pas encore branchée. Écrivez la clause à la main dans la carte, ou réessayez plus tard.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        return r.data;
      },
      // Paragraphe « Le bien » de l'annonce (fonction « annonce-texte », 1.155.0) : les atouts écrits par le consultant sur la fiche et
      // le texte rédigé depuis la fiche deviennent 1 à 3 paragraphes plus humains. Rien n'est enregistré par la fonction.
      async annonceTexte(donnees) {
        const r = await sb.functions.invoke("annonce-texte", { body: donnees });
        if (r.error) {
          let msg = "La rédaction par Claude n'est pas encore branchée.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        if (!r.data?.ok || !Array.isArray(r.data.paragraphes) || !r.data.paragraphes.length) throw new Error("La rédaction n'a pas abouti : réessayez.");
        return r.data;
      },
      async reponse(donnees) {
        const r = await sb.functions.invoke("reponses", { body: donnees });
        if (r.error) {
          let msg = "L'assistant n'est pas encore branché. Utilisez un modèle en attendant.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        return r.data;
      },

      // Zones d'un document d'urbanisme dont le règlement a déjà été lu par Claude : [{ zone, lu_le }] (table plu_zones)
      async pluZones(idurba) {
        const { data, error } = await sb.from("plu_zones").select("zone, lu_le").eq("idurba", idurba);
        return error ? [] : data || [];
      },
      // Lecture des règlements de PLU par Claude (fonction « urbanisme », 1.64.0) : « connu », « pages » puis « lire » (js/plu-lecture.js)
      async urbanisme(action, donnees = {}) {
        const r = await sb.functions.invoke("urbanisme", { body: { action, ...donnees } });
        if (r.error) {
          let msg = "La lecture par Claude n'est pas encore branchée. Lisez le règlement vous-même en attendant.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        return r.data;
      },

      // Documents d'un bien à la charte MOSAIC (fonction « documents-bien », 1.115.0) : « reperer » les coordonnées à masquer sur
      // chaque page, puis « verifier » les pages masquées (js/documents-generateur.js). Une erreur ici ne crée jamais de document.
      async documentsBien(action, donnees = {}) {
        const r = await sb.functions.invoke("documents-bien", { body: { action, ...donnees } });
        if (r.error) {
          let msg = "La lecture des pages n'est pas encore branchée. Rien n'a été créé.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        if (!r.data?.ok || !Array.isArray(r.data.pages)) throw new Error("La lecture des pages n'a pas abouti. Rien n'a été créé.");
        return r.data;
      },

      // Lecture du rapport du diagnostiqueur (fonction « diagnostics », 1.153.0) : un lot de 6 pages au plus, en image ; rend les
      // rapports trouvés et les valeurs lues (js/diagnostics-lecture.js). Rien n'est enregistré.
      async diagnostics(donnees = {}) {
        const r = await sb.functions.invoke("diagnostics", { body: donnees });
        if (r.error) {
          let msg = "La lecture des diagnostics n'est pas encore branchée : remplissez les cases à la main.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* 404, réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        if (!r.data?.ok) throw new Error("La lecture du document n'a pas abouti : réessayez, ou remplissez à la main.");
        return r.data;
      },

      // Taux du dollar en euros sur une période (fonction « taux », direction) : [[date, taux], …]
      // Informations de l'agence (Paramètres > Agence) : lues par toute l'équipe, modifiées par la direction
      async agence() {
        const { data } = await de("agence").select("donnees").eq("id", 1).maybeSingle();
        return data?.donnees || {};
      },
      async enregistrerAgence(donnees) {
        verifier(await de("agence").update({ donnees, modifie_par: moi?.id, modifie_le: new Date().toISOString() }).eq("id", 1));
      },
      // Mon profil relu (fonction, téléphone saisis par la direction)
      // 1.138.0 : la session est lue sur le poste (getSession) au lieu d'être redemandée au serveur à chaque ouverture des Paramètres
      async rafraichirMoi({ memoire = false } = {}) { const { data } = await sb.auth.getSession(); return chargerMoi(data.session?.user || null, memoire); },
      // État des services (direction) : contrôles faits par le serveur, qui garde les clés
      async etat() {
        const r = await sb.functions.invoke("etat", { body: {} });
        if (r.error) {
          let msg = "Le contrôle des services n'a pas répondu.";
          try { msg = (await r.error.context.json()).erreur || msg; } catch (e) { /* réseau ou réponse non JSON */ }
          throw new Error(msg);
        }
        return r.data;
      },
      // Lecture réelle dans la base, chronométrée
      async sonde() { const t = performance.now(); verifier(await de("profils").select("id").limit(1)); return Math.round(performance.now() - t); },
      // Tuiles de carte Mapbox chargées par ce poste (estimation du quota gratuit)
      async noterTuiles(n) { noter("consommations"); await sb.rpc("noter_tuiles", { n }); }, // compteur de carte : mon propre enregistrement
      // Signature Let's Sign It de l'adresse Outlook connectée (fonction « signature ») : HTML, ou erreur expliquée
      async signature(email) {
        const r = await sb.functions.invoke("signature", { body: { email } });
        if (r.error) { let m = ""; try { m = (await r.error.context?.json())?.erreur; } catch (e) { /* rien */ } throw new Error(m || "Signature Let's Sign It indisponible."); }
        return r.data.html;
      },
      // Signature électronique DocuSign (fonction « docusign ») : l'action et ses données, erreur expliquée
      // Suivi des envois DocuSign d'un bien (colonnes lisibles seulement : le jeton du retour automatique reste au serveur)
      // Mandats signés par le client, en attente de la contre-signature de la direction (Accueil et liste des biens)
      async signaturesAContresigner() {
        const { data, error } = await de("signatures_docusign").select("id, bien_id, mandat_id, document, reference, statut, signataire, evenements, envoye_par_nom, cree_le").eq("statut", "signe_client").order("cree_le", { ascending: true });
        if (error) throw new Error(error.message);
        return data || [];
      },
      // Mes envois en signature (conseiller), pour l'Accueil
      async signaturesMesEnvois() {
        const { data, error } = await de("signatures_docusign").select("id, bien_id, mandat_id, document, reference, statut, signataire, evenements, cree_le, termine_le").eq("envoye_par", moi?.id).order("cree_le", { ascending: false }).limit(50);
        if (error) throw new Error(error.message);
        return data || [];
      },
      async signaturesDocusign(bienId) {
        const { data, error } = await de("signatures_docusign").select("id, bien_id, mandat_id, document, reference, statut, signataire, evenements, envoye_par, envoye_par_nom, cree_le, termine_le").eq("bien_id", bienId).order("cree_le", { ascending: false });
        if (error) throw new Error(/does not exist|schema cache|relation/i.test(error.message) ? "Suivi DocuSign pas encore installé dans la base." : error.message);
        return data || [];
      },
      // Autorisations d'utilisation de logo (1.86.0, direction) : toutes, ou celles d'une société, la plus récente d'abord
      async autorisationsLogo(contactId = null) {
        let q = sb.from("autorisations_logo").select("id, contact_id, test, numero, reference, statut, societe, signataire, proposition, accord, marque, evenements, fichiers, signe_le, echeance, retrait, envoye_par_nom, cree_le, termine_le").order("cree_le", { ascending: false });
        if (contactId) q = q.eq("contact_id", contactId);
        const { data, error } = await q;
        if (error) throw new Error(/does not exist|schema cache|relation/i.test(error.message) ? "Autorisations de logo pas encore installées dans la base (script 1.86.0)." : error.message);
        return data || [];
      },
      // Contrats d'agents commerciaux (1.91.0) : fiches des recrues (direction ; un agent voit seulement la sienne)
      async recrues() {
        const { data, error } = await sb.from("recrues").select("id, type_contrat, statut, infos, pieces, coches, test, numero, reference, envoye, evenements, fichiers, signe_le, profil_id, compte_cree_le, abandonne_le, cree_par_nom, cree_le, termine_le").order("cree_le", { ascending: false });
        if (error) throw new Error(/does not exist|schema cache|relation/i.test(error.message) ? "Contrats de consultants pas encore installés dans la base (script 1.91.0)." : error.message);
        return data || [];
      },
      async creerRecrue({ infos }) { return verifier(await sb.from("recrues").insert({ infos, cree_par: moi?.id, cree_par_nom: moi?.nom || "" }).select("id").single()); },
      async majRecrue(id, champs) { verifier(await sb.from("recrues").update(champs).eq("id", id)); },
      // Commissions des agents (1.93.0, direction seulement) : lignes stockées, agents retenus par dossier, e-mails personnels
      async commissions() {
        const manque = (m) => /does not exist|schema cache|relation/i.test(m) ? "Commissions pas encore installées dans la base (script 1.93.0)." : traduire(m);
        const [a, b, c] = await Promise.all([sb.from("commissions").select("*").order("cree_le"), sb.from("commissions_repartitions").select("*"), sb.from("agents_prives").select("*")]);
        for (const r of [a, b, c]) if (r.error) throw new Error(manque(r.error.message));
        return { lignes: a.data || [], repartitions: b.data || [], prives: c.data || [] };
      },
      async commissionCreer(obj) { return verifier(await sb.from("commissions").insert({ ...obj, cree_par: moi?.id }).select().single()); },
      async commissionMaj(id, champs) {
        const l = verifier(await sb.from("commissions").update(champs).eq("id", id).select().maybeSingle());
        if (!l) throw new Error("Commission introuvable, ou réservée à la direction.");
        return l;
      },
      async commissionSupprimer(id) {
        const l = verifier(await sb.from("commissions").delete().eq("id", id).select("id"));
        if (!l?.length) throw new Error("Commission déjà payée : elle ne se supprime plus.");
      },
      async repartir(dossierId, agents) {
        if (!agents) return verifier(await sb.from("commissions_repartitions").delete().eq("dossier_id", dossierId));
        verifier(await sb.from("commissions_repartitions").upsert({ dossier_id: dossierId, agents, modifie_par: moi?.id, modifie_le: new Date().toISOString() }, { onConflict: "dossier_id" }));
      },
      async emailPerso(profilId, email) {
        verifier(await sb.from("agents_prives").upsert({ profil_id: profilId, email_perso: String(email || "").trim().toLowerCase() || null, modifie_le: new Date().toISOString() }, { onConflict: "profil_id" }));
      },
      // Affaire entre deux consultants (1.184.0, Joseph 26/12/2026) : les deux parties d'un dossier. La fiche complète pour qui suit
      // ce contact ; sinon la société et le signataire écrits sur les documents, sans téléphone, e-mail ni notes (masque = true).
      // Base pas encore mise à jour : null, et le dossier se lit comme avant.
      async partiesDossier(dossierId) {
        const { data, error } = await sb.rpc("dossier_parties", { p_dossier: dossierId });
        if (error || !data) return null;
        // Retenues : les écrans du dossier (lettre, bail, signature) relisent chaque fiche par son identifiant
        for (const c of [data.client, data.proprio]) if (c?.masque) partiesMasquees.set(c.id, c);
        return data;
      },
      // Pièces privées du client reçues, pour le consultant du bien : le type et la date, jamais le fichier
      async piecesReservees(dossierId) { const { data, error } = await sb.rpc("dossier_pieces_reservees", { p_dossier: dossierId }); return error ? [] : data || []; },
      // Bail définitif en signature (1.90.0) : les envois d'un dossier, le plus récent d'abord
      async signaturesBail(dossierId) {
        { const r = await sb.rpc("signatures_dossier", { p_quoi: "bail", p_dossier: dossierId }); if (!r.error && Array.isArray(r.data)) return r.data; } // 1.184.0 : coordonnées de l'autre partie masquées
        const { data, error } = await de("baux_signatures").select("id, dossier_id, reference, origine, version, statut, signataires, evenements, envoye_par, envoye_par_nom, cree_le, termine_le, signe_le, piece_id").eq("dossier_id", dossierId).order("cree_le", { ascending: false });
        if (error) throw new Error(/does not exist|schema cache|relation/i.test(error.message) ? "Suivi des baux en signature pas encore installé dans la base (script 1.90.0)." : error.message);
        return data || [];
      },
      // Lettre d'intention et offre d'achat en signature (1.124.0) : les envois d'un dossier, le plus récent d'abord
      async signaturesOffre(dossierId) {
        { const r = await sb.rpc("signatures_dossier", { p_quoi: "offre", p_dossier: dossierId }); if (!r.error && Array.isArray(r.data)) return r.data; } // 1.184.0 : coordonnées de l'autre partie masquées
        const { data, error } = await de("offres_signatures").select("id, dossier_id, type, reference, version, validite, statut, signataires, evenements, envoye_par, envoye_par_nom, cree_le, termine_le, signe_le, piece_client_id, piece_id").eq("dossier_id", dossierId).order("cree_le", { ascending: false });
        if (error) throw new Error(/does not exist|schema cache|relation/i.test(error.message) ? "Suivi des lettres et des offres en signature pas encore installé dans la base (script 1.124.0)." : error.message);
        return data || [];
      },
      // État des lieux en signature (1.125.0) : les envois d'un dossier, le plus récent d'abord
      async signaturesEdl(dossierId) {
        { const r = await sb.rpc("signatures_dossier", { p_quoi: "edl", p_dossier: dossierId }); if (!r.error && Array.isArray(r.data)) return r.data; } // 1.184.0 : coordonnées de l'autre partie masquées
        const { data, error } = await de("edl_signatures").select("id, dossier_id, type, reference, version, statut, signataires, evenements, envoye_par, envoye_par_nom, cree_le, termine_le, signe_le, piece_id").eq("dossier_id", dossierId).order("cree_le", { ascending: false });
        if (error) throw new Error(/does not exist|schema cache|relation/i.test(error.message) ? "Suivi des états des lieux en signature pas encore installé dans la base (script 1.125.0)." : error.message);
        return data || [];
      },
      async docusign(action, donnees = {}) {
        const r = await sb.functions.invoke("docusign", { body: { action, ...donnees } });
        if (r.error) { let m = ""; try { m = (await r.error.context?.json())?.erreur; } catch (e) { /* rien */ } throw new Error(m || "DocuSign ne répond pas pour l'instant."); }
        return r.data;
      },
      // Opinion System (fonction « opinion », direction, 1.48.0) : « decouvrir » lit la note, les consultants, les catégories et la forme
      // des avis chez Opinion System ; la clé reste dans les secrets de la fonction
      async opinion(action, donnees = {}) {
        const r = await sb.functions.invoke("opinion", { body: { action, ...donnees } });
        if (r.error) { let m = ""; try { m = (await r.error.context?.json())?.erreur; } catch (e) { /* rien */ } throw new Error(m || "Opinion System ne répond pas pour l'instant."); }
        return r.data;
      },
      // Parution « Ils parlent de nous » (fonction « presse », 1.147.0) : le serveur lit la page de l'article et rend ce que le média
      // publie pour la présenter { titre, media, date, accroche, lien, logo: { donnees (base64), type } | null } ; rien n'est enregistré
      async presseLire(lien) {
        const r = await sb.functions.invoke("presse", { body: { lien } });
        if (r.error) { let m = ""; try { m = (await r.error.context?.json())?.erreur; } catch (e) { /* 404, réseau */ } throw new Error(m || "La lecture automatique ne répond pas pour l'instant. Remplissez les cases à la main."); }
        return r.data;
      },
      async tauxDollar(debut, fin) {
        const r = await sb.functions.invoke("taux", { body: { debut, fin } });
        if (r.error || !r.data?.taux?.length) throw new Error("Taux du dollar indisponible.");
        return r.data.taux;
      },

      // Mise à jour en direct (Supabase Realtime) : dès qu'un collègue enregistre, ce poste l'apprend dans la seconde.
      // auChangement({ table, mien, suite }) : table changée (« * » après une coupure : tout est relu) ; etat(texte) : « direct », « coupe ».
      // Chaque poste ne reçoit que ce qu'il a le droit de lire (règles de la base), avec le jeton de la double authentification.
      nouvelEcran() { lues.clear(); },
      // Retour après une absence : ce qui est en mémoire n'est plus sûr, et la liaison en direct est relancée si elle est tombée
      reveil() { toutOublier(); enDirect = false; try { if (!sb.realtime.isConnected()) sb.realtime.connect(); } catch { /* la reconnexion automatique prendra le relais */ } },
      concerne: (table) => table === "*" || !lues.size || lues.has(table),
      async direct(auChangement, etat) {
        enDirect = false;
        if (canal) { await sb.removeChannel(canal); canal = null; }
        if (canalDirection) { await sb.removeChannel(canalDirection); canalDirection = null; }
        const { data } = await sb.auth.getSession();
        if (!data.session) return;
        sb.realtime.setAuth(data.session.access_token); // jeton validé par le code à 6 chiffres
        let dejaConnecte = false;
        canal = sb.channel("mosaic-direct");
        const recevoir = (table) => (p) => {
          const id = p.new?.id || p.old?.id;
          oublier(table);
          // 1.103.3 : « table entière » ne vaut que pour une création (son numéro n'est connu qu'au retour). Une modification
          // d'une autre ligne, faite par un collègue dans les mêmes secondes, s'affiche au lieu d'être prise pour la mienne.
          const mien = mienLigne(id) || (p.eventType !== "UPDATE" && recent("table:" + table));
          auChangement({ table, mien, suite: !mien && Date.now() - dernierEcrit < 4000 });
        };
        // 1.138.0 : seulement les tables que la base diffuse en direct. annonces_references (1.130.0) n'est pas diffusée : demandée
        // ici, elle faisait refuser tout le canal par la base (« Unable to subscribe to changes »), et plus aucun changement
        // d'un collègue n'arrivait, alors que le point « En direct » restait vert
        SUIVIES.forEach((table) => canal.on("postgres_changes", { event: "*", schema: "public", table }, recevoir(table)));
        // Canal refusé par la base : la mémoire du poste n'est plus tenue à jour, les écrans relisent la base comme avant
        canal.on("system", {}, (m) => { if (m?.status === "error") { enDirect = false; console.error("Mise à jour en direct refusée :", m.message); } });
        canal.subscribe((statut) => {
          if (statut === "SUBSCRIBED") {
            // Reconnexion après une coupure (veille, Wi-Fi) : des changements ont pu être manqués, on relit tout.
            if (dejaConnecte) { toutOublier(); auChangement({ table: "*", mien: false }); }
            dejaConnecte = true; enDirect = true; etat("direct");
          } else { enDirect = false; etat("coupe"); }
        });
        // Tournées de prospection (1.51.0) : chacun ses tournées et ses relances, sur un canal à part
        if (canalTournees) { await sb.removeChannel(canalTournees); canalTournees = null; }
        let tourneesOk = false;
        const ct = canalTournees = sb.channel("mosaic-tournees");
        TABLES_TOURNEES.forEach((table) => ct.on("postgres_changes", { event: "*", schema: "public", table }, recevoir(table)));
        ct.subscribe(async (statut) => {
          if (statut === "SUBSCRIBED") {
            if (tourneesOk) auChangement({ table: "prospection_tournees", mien: false });
            tourneesOk = true;
          } else if (statut === "CHANNEL_ERROR" && !tourneesOk) {
            const { error } = await sb.from("prospection_tournees").select("id").limit(1);
            if (error && tableAbsente(error.message) && canalTournees === ct) { canalTournees = null; await sb.removeChannel(ct); }
          }
        });
        // Site web (1.81.0) : une demande du site s'affiche chez l'agent sans recharger ; canal à part, qui échoue seul tant que
        // la base n'est pas en 1.81.0
        if (canalSite) { await sb.removeChannel(canalSite); canalSite = null; }
        let siteOk = false;
        const cs = canalSite = sb.channel("mosaic-site");
        cs.on("postgres_changes", { event: "*", schema: "public", table: "site_demandes" }, recevoir("site_demandes"));
        cs.subscribe(async (statut) => {
          if (statut === "SUBSCRIBED") {
            if (siteOk) { oublier("site_demandes"); auChangement({ table: "site_demandes", mien: false }); }
            siteOk = true;
          } else if (statut === "CHANNEL_ERROR" && !siteOk) {
            const { error } = await sb.from("site_demandes").select("id").limit(1);
            if (error && tableAbsente(error.message) && canalSite === cs) { canalSite = null; await sb.removeChannel(cs); }
          }
        });
        // 1.103.3 : bail envoyé en signature (DocuSign, 1.90.0) : quand le bailleur ou le preneur signe, le dossier ouvert chez
        // l'agent et à la direction se met à jour sans recharger. Canal à part, qui échoue seul si la table manque.
        if (canalBaux) { await sb.removeChannel(canalBaux); canalBaux = null; }
        let bauxOk = false;
        const cb = canalBaux = sb.channel("mosaic-baux");
        cb.on("postgres_changes", { event: "*", schema: "public", table: "baux_signatures" }, recevoir("baux_signatures"));
        cb.subscribe(async (statut) => {
          if (statut === "SUBSCRIBED") {
            if (bauxOk) auChangement({ table: "baux_signatures", mien: false });
            bauxOk = true;
          } else if (statut === "CHANNEL_ERROR" && !bauxOk) {
            const { error } = await sb.from("baux_signatures").select("id").limit(1);
            if (error && tableAbsente(error.message) && canalBaux === cb) { canalBaux = null; await sb.removeChannel(cb); }
          }
        });
        // 1.124.0 : lettre d'intention ou offre d'achat en signature : même suivi en direct, sur son propre canal (il échoue seul si la table manque)
        if (canalOffres) { await sb.removeChannel(canalOffres); canalOffres = null; }
        let offresOk = false;
        const co = canalOffres = sb.channel("mosaic-offres");
        co.on("postgres_changes", { event: "*", schema: "public", table: "offres_signatures" }, recevoir("offres_signatures"));
        co.subscribe(async (statut) => {
          if (statut === "SUBSCRIBED") {
            if (offresOk) auChangement({ table: "offres_signatures", mien: false });
            offresOk = true;
          } else if (statut === "CHANNEL_ERROR" && !offresOk) {
            const { error } = await sb.from("offres_signatures").select("id").limit(1);
            if (error && tableAbsente(error.message) && canalOffres === co) { canalOffres = null; await sb.removeChannel(co); }
          }
        });
        // 1.125.0 : état des lieux en signature : même suivi en direct, sur son propre canal (il échoue seul si la table manque)
        if (canalEdl) { await sb.removeChannel(canalEdl); canalEdl = null; }
        let edlOk = false;
        const ce = canalEdl = sb.channel("mosaic-edl");
        ce.on("postgres_changes", { event: "*", schema: "public", table: "edl_signatures" }, recevoir("edl_signatures"));
        ce.subscribe(async (statut) => {
          if (statut === "SUBSCRIBED") {
            if (edlOk) auChangement({ table: "edl_signatures", mien: false });
            edlOk = true;
          } else if (statut === "CHANNEL_ERROR" && !edlOk) {
            const { error } = await sb.from("edl_signatures").select("id").limit(1);
            if (error && tableAbsente(error.message) && canalEdl === ce) { canalEdl = null; await sb.removeChannel(ce); }
          }
        });
        // Prospection (1.50.0) : direction seulement, sur son propre canal (la veille de nuit écrit, l'écran suit)
        if (moi?.role !== "admin") return;
        let directionOk = false;
        const cd = canalDirection = sb.channel("mosaic-direction");
        TABLES_DIRECTION.forEach((table) => cd.on("postgres_changes", { event: "*", schema: "public", table }, recevoir(table)));
        cd.subscribe(async (statut) => {
          if (statut === "SUBSCRIBED") {
            if (directionOk) { TABLES_DIRECTION.forEach((t) => oublier(t)); auChangement({ table: "prospection_pistes", mien: false }); }
            directionOk = true;
          } else if (statut === "CHANNEL_ERROR" && !directionOk) {
            // Tables pas encore installées (mise à jour 1.50.0 de la base) : on n'insiste pas, l'écran Prospection l'explique
            const { error } = await sb.from("prospection_veilles").select("id").limit(1);
            if (error && tableAbsente(error.message) && canalDirection === cd) { canalDirection = null; await sb.removeChannel(cd); }
          }
        });
      },
    };
  }

  function traduire(m) {
    if (/Invalid login credentials/i.test(m)) return "E-mail ou mot de passe incorrect.";
    if (/Email not confirmed/i.test(m)) return "Ce compte n'est pas encore activé.";
    if (/network|fetch|load failed|connexion internet|internet connection/i.test(m)) return "Pas de connexion à Internet, ou le serveur ne répond pas.";
    if (/Password should be/i.test(m)) return "Le mot de passe doit contenir au moins 12 caractères.";
    if (/Invalid TOTP|invalid.*code|expired/i.test(m)) return "Code incorrect ou expiré : tapez le code affiché en ce moment sur le téléphone.";
    if (/AAL2 required|aal2/i.test(m)) return "Code à 6 chiffres requis : reconnectez-vous.";
    return m;
  }

  const cfg = window.MOSAIC_CONFIG || {};
  window.API = cfg.supabaseUrl ? creerSupabase(cfg) : null; // remplacé par la démonstration si vide (demo.js)
  window.APIOutils = { correspond, sansAccents, cleRecherche, contientMots, textePersonnes };
})();

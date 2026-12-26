// Fiches de nouveaux biens EN BROUILLON (1.163.0, Joseph 22/12/2026) : « le consultant peut reprendre plus tard s'il quitte le
// logiciel, et s'il sort sans faire exprès il faut que ça enregistre au fil de la saisie ».
// Trois rangements, du plus rapide au plus sûr :
//  1. cet ordinateur, à chaque frappe (localStorage) : rien n'est perdu, même sans internet ou si le logiciel se ferme d'un coup ;
//  2. la base (table biens_brouillons), quelques secondes après la dernière frappe : le brouillon se reprend depuis un autre poste ;
//  3. les photos choisies : sur cet ordinateur (IndexedDB, reprise immédiate) ET dans le compartiment privé « brouillons » de la base
//     (Joseph 22/12 : « il faut que ça reste si on change d'ordi »), sous <auteur>/<brouillon>/. Elles ne vont sur la fiche du bien
//     (photos des annonces) qu'à l'enregistrement, comme avant.
// Un brouillon n'est pas un bien : il ne va ni au site, ni aux portails, ni au rapprochement, ni chez les collègues.
// Il est effacé partout dès que la fiche du bien est enregistrée.
(function () {
  "use strict";
  const CLE = "mosaic-brouillons-biens";
  const DELAI_BASE = 1500; // envoi à la base après la dernière frappe
  const nouvelId = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

  // ---------- 1. Cet ordinateur ----------
  const lireLocal = () => { try { return JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch { return {}; } };
  const ecrireLocal = (o) => { try { localStorage.setItem(CLE, JSON.stringify(o)); return true; } catch { return false; } };
  const poserLocal = (b) => { const o = lireLocal(); o[b.id] = b; return ecrireLocal(o); };
  const oterLocal = (id) => { const o = lireLocal(); if (o[id]) { delete o[id]; ecrireLocal(o); } };

  // ---------- 3. Photos, sur cet ordinateur ----------
  let bdd = null;
  const ouvrirBdd = () => bdd || (bdd = new Promise((ok, ko) => {
    if (!window.indexedDB) { ko(new Error("Pas de rangement local")); return; }
    const r = indexedDB.open("mosaic-brouillons", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  }).catch((err) => { bdd = null; throw err; }));
  // Une photo = une entrée (gardée une seule fois, même si l'ordre change) ; l'entrée du brouillon garde l'ordre choisi :
  // la première reste la photo principale
  const cleP = (id, f) => `${id}|${f.name}|${f.size}|${f.lastModified || 0}`;
  async function opPhotos(faire) {
    const db = await ouvrirBdd();
    return new Promise((ok, ko) => {
      const t = db.transaction("photos", "readwrite"), s = t.objectStore("photos");
      let res;
      faire(s, (v) => (res = v));
      t.oncomplete = () => ok(res);
      t.onerror = () => ko(t.error);
      t.onabort = () => ko(t.error);
    });
  }
  const garderPhotos = (id, fichiers) => opPhotos((s) => {
    const r = s.get(id);
    r.onsuccess = () => {
      const avant = new Set(Array.isArray(r.result) ? r.result : []), cles = fichiers.map((f) => cleP(id, f));
      fichiers.forEach((f, i) => { if (!avant.has(cles[i])) s.put({ nom: f.name, type: f.type, date: f.lastModified || Date.now(), blob: f }, cles[i]); });
      avant.forEach((k) => { if (!cles.includes(k)) s.delete(k); });
      if (cles.length) s.put(cles, id); else s.delete(id);
    };
  }).catch(() => false);
  // Relues en mémoire (copie) : elles restent utilisables même une fois le brouillon effacé, pendant l'envoi des photos de la fiche
  async function photos(id) {
    try {
      const l = await opPhotos((s, rendre) => {
        const r = s.get(id), sortie = [];
        r.onsuccess = () => (Array.isArray(r.result) ? r.result : []).forEach((k, i) => { const x = s.get(k); x.onsuccess = () => { if (x.result) sortie[i] = x.result; }; });
        rendre(sortie);
      });
      return Promise.all((l || []).filter(Boolean).map(async (x) => new File([await x.blob.arrayBuffer()], x.nom, { type: x.type, lastModified: x.date })));
    } catch { return []; }
  }
  const oterPhotos = (id) => opPhotos((s) => {
    const r = s.get(id);
    r.onsuccess = () => { (Array.isArray(r.result) ? r.result : []).forEach((k) => s.delete(k)); s.delete(id); };
  }).catch(() => false);

  // ---------- 2. La base ----------
  let baseAbsente = false; // base pas encore en 1.163.0 : le brouillon reste sur cet ordinateur
  async function envoyer(b) {
    if (baseAbsente) return false;
    try {
      const r = await API.brouillonBienEnregistrer({ id: b.id, contenu: b.contenu, modifie_le: b.modifie_le });
      if (r === null) { baseAbsente = true; return false; }
      // Toujours la dernière version du poste ? Sinon une frappe est arrivée pendant l'envoi : elle repartira
      const o = lireLocal(), l = o[b.id];
      if (l && l.modifie_le === b.modifie_le) { l.envoye = true; l.auteur_id = l.auteur_id || r.auteur_id; ecrireLocal(o); }
      return true;
    } catch { return false; } // hors ligne : la copie de l'ordinateur suffit, renvoyée à la prochaine occasion
  }

  // Liste des brouillons : ceux de la base (les miens ; tous pour la direction) + ceux de cet ordinateur pas encore envoyés.
  // Un brouillon de cet ordinateur déjà envoyé mais disparu de la base a été terminé ou supprimé ailleurs : il est oublié ici.
  async function liste() {
    const moi = API.moi();
    let distants = null;
    try { distants = await API.brouillonsBiens(); } catch { distants = null; }
    const local = lireLocal(), parId = new Map();
    (distants || []).forEach((d) => parId.set(d.id, { ...d, envoye: true }));
    Object.values(local).forEach((l) => {
      if (l.auteur_id && moi?.id && l.auteur_id !== moi.id && moi.role !== "admin") return; // autre compte sur ce poste
      const d = parId.get(l.id);
      if (!d) {
        if (distants && l.envoye) { oterLocal(l.id); oterPhotos(l.id); return; }
        parId.set(l.id, l);
        if (!l.envoye) envoyer(l); // pas encore dans la base (hors ligne au moment de la saisie) : rattrapé maintenant
      } else if (!l.envoye && String(l.modifie_le) > String(d.modifie_le)) { parId.set(l.id, l); envoyer(l); }
    });
    return [...parId.values()].sort((a, b) => String(b.modifie_le).localeCompare(String(a.modifie_le)));
  }

  // Photos du brouillon dans la base : <auteur>/<brouillon>/<fichier>
  const BUCKET = "brouillons";
  const dossierDistant = (auteur, id) => `${auteur}/${id}`;
  async function oterDistantes(auteur, id) {
    if (!auteur) return;
    try { const l = await API.listerFichiers(BUCKET, dossierDistant(auteur, id)); await Promise.all(l.map((n) => API.supprimerFichier(BUCKET, `${dossierDistant(auteur, id)}/${n}`).catch(() => {}))); } catch { /* compartiment absent ou hors ligne */ }
  }
  // Une photo du brouillon que ce poste n'a pas (fiche commencée ailleurs) : relue depuis la base, avec son nom et sa date d'origine
  async function telecharger(meta) {
    const url = await API.urlFichier(BUCKET, meta.chemin);
    const r = await fetch(url); if (!r.ok) throw new Error("Photo du brouillon introuvable");
    return new File([await r.blob()], meta.nom, { type: meta.type || "image/jpeg", lastModified: meta.date || Date.now() });
  }

  async function supprimer(id, auteur = null) {
    oterLocal(id); oterPhotos(id);
    await Promise.all([API.brouillonBienSupprimer(id).catch(() => {}), oterDistantes(auteur, id)]);
  }

  // Suivi d'une fiche ouverte : noter() à chaque changement (copie locale immédiate, base peu après), vider() à l'enregistrement.
  // auteur_id : celui qui a commencé la fiche (la direction qui reprend le brouillon d'un consultant ne se l'approprie pas).
  function suivre({ id = null, auteur_id = null } = {}) {
    const moi = API.moi();
    const s = { id: id || nouvelId(), existe: !!id, enregistreLe: null, envoyeLe: null, surEtat: null };
    let attente = null, dernier = null, fini = false;
    const pousser = async () => {
      clearTimeout(attente); attente = null;
      if (!dernier || fini) return;
      const b = dernier;
      if (await envoyer(b)) { s.envoyeLe = b.modifie_le; s.surEtat?.(); }
    };
    s.noter = (contenu) => {
      if (fini) return;
      const b = { id: s.id, auteur_id: auteur_id || moi?.id || null, auteur_nom: moi?.nom || "", contenu, modifie_le: new Date().toISOString(), envoye: false };
      dernier = b; s.existe = true;
      s.local = poserLocal(b);
      s.enregistreLe = b.modifie_le;
      s.surEtat?.();
      clearTimeout(attente); attente = setTimeout(pousser, DELAI_BASE);
    };
    // Photos : gardées sur ce poste à chaque changement, et envoyées une à une dans la base (chemin connu une fois arrivée)
    const auteur = auteur_id || moi?.id || null, distantes = new Map(), enCours = new Set();
    let fileEnvoi = Promise.resolve(), n = 0;
    s.surPhotoEnvoyee = null;
    s.connaitre = (photos = []) => photos.forEach((m) => { if (m?.chemin) distantes.set(`${m.nom}|${m.taille}|${m.date || 0}`, m.chemin); });
    const cleF = (f) => `${f.name}|${f.size}|${f.lastModified || 0}`;
    s.cheminDe = (f) => distantes.get(cleF(f)) || null;
    s.photos = (fichiers) => {
      if (fini) return;
      garderPhotos(s.id, fichiers);
      if (!auteur) return;
      const voulues = new Set(fichiers.map(cleF));
      fichiers.forEach((f) => {
        const k = cleF(f);
        if (distantes.has(k) || enCours.has(k)) return;
        enCours.add(k);
        fileEnvoi = fileEnvoi.then(async () => {
          if (fini || !s.vouloir?.(k)) return;
          const ext = (/\.([a-z0-9]{2,5})$/i.exec(f.name)?.[1] || "jpg").toLowerCase();
          const chemin = `${dossierDistant(auteur, s.id)}/${Date.now()}-${++n}.${ext}`;
          try { await API.deposerFichier(BUCKET, chemin, f, f.type || "image/jpeg"); distantes.set(k, chemin); s.surPhotoEnvoyee?.(); }
          catch { /* hors ligne ou base pas encore à jour : la photo reste sur ce poste, renvoyée au prochain changement */ }
          finally { enCours.delete(k); }
        });
      });
      // Photos retirées du brouillon : retirées de la base aussi
      [...distantes.entries()].forEach(([k, chemin]) => { if (!voulues.has(k)) { distantes.delete(k); API.supprimerFichier(BUCKET, chemin).catch(() => {}); } });
      s.vouloir = (k) => voulues.has(k);
    };
    // Fenêtre fermée ou logiciel quitté : ce qui attend part tout de suite
    s.envoyerMaintenant = () => pousser();
    const auDepart = () => { if (attente) pousser(); };
    window.addEventListener("pagehide", auDepart);
    document.addEventListener("visibilitychange", auDepart);
    s.lacher = () => { window.removeEventListener("pagehide", auDepart); document.removeEventListener("visibilitychange", auDepart); };
    // Fiche enregistrée (ou brouillon supprimé) : plus rien ne doit repartir
    s.vider = async () => { fini = true; s.existe = false; clearTimeout(attente); s.lacher(); await supprimer(s.id, auteur); };
    return s;
  }

  // Photos d'un brouillon repris : celles de ce poste, et celles envoyées dans la base qui manquent ici (fiche commencée ailleurs),
  // dans l'ordre du brouillon. Renvoie aussi le nombre de photos qui n'ont pas pu être relues.
  async function photosBrouillon(id, metas = []) {
    const locales = await photos(id), parCle = new Map(locales.map((f) => [`${f.name}|${f.size}|${f.lastModified || 0}`, f]));
    if (!metas.length) return { fichiers: locales, manquantes: 0 };
    let manquantes = 0;
    const fichiers = (await Promise.all(metas.map(async (m) => {
      const ici = parCle.get(`${m.nom}|${m.taille}|${m.date || 0}`) || locales.find((f) => f.name === m.nom && f.size === m.taille);
      if (ici) return ici;
      if (!m.chemin) { manquantes++; return null; }
      try { return await telecharger(m); } catch { manquantes++; return null; }
    }))).filter(Boolean);
    return { fichiers, manquantes };
  }

  window.BrouillonsBiens = { liste, suivre, supprimer, photos: photosBrouillon };
})();

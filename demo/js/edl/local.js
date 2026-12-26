// État des lieux sans réseau (1.125.0) : en sous-sol, dans un entrepôt ou un parking, l'iPhone n'a souvent plus de réseau.
// Tout ce que l'agent saisit est d'abord gardé sur l'appareil (base IndexedDB du navigateur, propre à ce poste), photos
// comprises, puis envoyé dès que le réseau revient. Rien n'est jamais perdu si l'application se ferme : on reprend où on en était.
//  · « brouillons » : un par dossier et par type (entrée, sortie) : { cle, donnees, docId, modifie, envoye }
//  · « photos »    : la photo elle-même tant qu'elle n'est pas en ligne, puis gardée comme copie locale pour le PDF
(function () {
  "use strict";
  const NOM = "mosaic-etat-des-lieux";
  let ouverte = null;
  function base() {
    if (ouverte) return ouverte;
    ouverte = new Promise((ok, ko) => {
      if (!window.indexedDB) return ko(new Error("Ce poste ne sait pas garder l'état des lieux hors ligne."));
      const r = indexedDB.open(NOM, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains("brouillons")) db.createObjectStore("brouillons", { keyPath: "cle" });
        if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos", { keyPath: "id" });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { ouverte = null; ko(r.error || new Error("Mémoire du poste indisponible.")); };
    });
    return ouverte;
  }
  async function faire(magasin, mode, f) {
    const db = await base();
    return new Promise((ok, ko) => {
      const t = db.transaction(magasin, mode), s = t.objectStore(magasin);
      let res; const req = f(s);
      if (req) req.onsuccess = () => { res = req.result; };
      t.oncomplete = () => ok(res);
      t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error("Enregistrement sur le poste refusé (mémoire pleine ?)."));
    });
  }
  const cle = (dossierId, type) => `${dossierId}:${type}`;

  // Le compte connecté est noté avec le brouillon : un autre compte sur le même poste ne le reprend pas
  const lire = (dossierId, type) => faire("brouillons", "readonly", (s) => s.get(cle(dossierId, type)));
  const ecrire = (b) => faire("brouillons", "readwrite", (s) => s.put(b));
  const oublier = (dossierId, type) => faire("brouillons", "readwrite", (s) => s.delete(cle(dossierId, type)));
  const garderPhoto = (p) => faire("photos", "readwrite", (s) => s.put(p));
  const photo = (id) => faire("photos", "readonly", (s) => s.get(id));
  const oublierPhoto = (id) => faire("photos", "readwrite", (s) => s.delete(id));

  window.EdlLocal = { cle, lire, ecrire, oublier, garderPhoto, photo, oublierPhoto };
})();

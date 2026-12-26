// État des lieux à plusieurs mains (1.127.1, audit du 10/12/2026) : l'agent commence sur l'iPhone, reprend sur l'ordinateur,
// revient sur l'iPhone ; ou l'iPhone reste sans réseau pendant qu'on corrige au bureau. Avant, la dernière saisie envoyée
// remplaçait tout l'état des lieux : ce qui avait été tapé sur l'autre appareil était perdu sans prévenir.
// Désormais chaque appareil garde la version en ligne de laquelle il est parti (« base ») et, au moment d'envoyer, on réunit
// les deux saisies, case par case :
//  · une case changée d'un seul côté prend la nouvelle valeur ;
//  · une case changée des deux côtés garde la saisie de cet appareil (la plus récente), et on le signale ;
//  · pièces, éléments, clés, annexes, documents (listes avec un identifiant) : ce qui a été ajouté d'un côté est gardé,
//    ce qui a été retiré d'un côté est retiré, l'ordre est celui de cet appareil ;
//  · photos : toutes celles ajoutées des deux côtés sont gardées, une photo retirée d'un côté est retirée.
(function () {
  "use strict";
  const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);
  const pareil = (a, b) => JSON.stringify(stable(a ?? null)) === JSON.stringify(stable(b ?? null));
  const objet = (v) => v && typeof v === "object" && !Array.isArray(v);
  const avecIds = (l) => Array.isArray(l) && l.every((x) => objet(x) && x.id != null);
  const simples = (l) => Array.isArray(l) && l.every((x) => x == null || typeof x !== "object");
  const copie = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  function fusion(base, mien, actuel, conflits = [], chemin = "") {
    if (pareil(mien, base)) return copie(actuel);            // pas touché ici : la version de l'autre appareil
    if (pareil(actuel, base) || pareil(actuel, mien)) return copie(mien); // touché seulement ici
    if (objet(mien) && objet(actuel)) {
      const b = objet(base) ? base : {}, r = {};
      for (const k of new Set([...Object.keys(b), ...Object.keys(mien), ...Object.keys(actuel)])) {
        const dansB = k in b, dansM = k in mien, dansA = k in actuel;
        if (dansM && dansA) r[k] = fusion(b[k], mien[k], actuel[k], conflits, chemin ? `${chemin}.${k}` : k);
        else if (dansM && !dansA) { if (!dansB || !pareil(mien[k], b[k])) r[k] = copie(mien[k]); }  // retiré là-bas sans que je l'aie changé : retiré
        else if (!dansM && dansA) { if (!dansB || !pareil(actuel[k], b[k])) r[k] = copie(actuel[k]); } // retiré ici : retiré, sauf s'il a changé là-bas
      }
      return r;
    }
    if (avecIds(mien) && avecIds(actuel)) {
      const b = avecIds(base) ? base : [];
      const parId = (l) => new Map(l.map((x) => [String(x.id), x]));
      const B = parId(b), M = parId(mien), A = parId(actuel);
      const r = [];
      for (const x of mien) {
        const id = String(x.id);
        if (A.has(id)) r.push(fusion(B.get(id), x, A.get(id), conflits, `${chemin}[${id}]`));
        else if (!B.has(id) || !pareil(x, B.get(id))) r.push(copie(x)); // ajouté ici (ou changé ici alors que retiré là-bas)
      }
      // Ajouté sur l'autre appareil : à la suite de l'élément qui le précède là-bas
      actuel.forEach((x, i) => {
        const id = String(x.id);
        if (M.has(id) || B.has(id)) return;
        const avant = i ? String(actuel[i - 1].id) : null, pos = avant ? r.findIndex((y) => String(y.id) === avant) : -1;
        r.splice(!avant ? 0 : pos >= 0 ? pos + 1 : r.length, 0, copie(x));
      });
      return r;
    }
    if (simples(mien) && simples(actuel)) { // identifiants de photos
      const b = simples(base) ? base : [];
      const r = mien.filter((x) => actuel.includes(x) || !b.includes(x));
      actuel.forEach((x) => { if (!r.includes(x) && !b.includes(x)) r.push(x); });
      return r;
    }
    conflits.push(chemin);
    return copie(mien);
  }

  // Remplace le contenu d'une saisie sans changer l'objet (l'écran garde la même référence)
  function remplacer(cible, source) {
    Object.keys(cible).forEach((k) => delete cible[k]);
    Object.assign(cible, copie(source));
    return cible;
  }

  window.EdlFusion = { fusion, remplacer, pareil, copie };
})();

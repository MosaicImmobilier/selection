// Retouches d'un document, article par article (1.122.0, demande de Joseph du 09/12/2026).
// Les « Demandes particulières » ne font plus qu'ajouter : elles peuvent aussi REMPLACER ou RETIRER une phrase déjà écrite, et créer
// un article. Ce fichier ne connaît aucun contrat : il lit le texte d'un document tel qu'il vient d'être fabriqué (bail, mandat,
// avenant, lettre d'intention, offre d'achat), le découpe en articles et en passages, puis applique des opérations dessus.
//   · lire(html)             → les articles et leurs passages, avec ce qui est verrouillé et pourquoi
//   · appliquer(html, ops)   → le texte modifié et la liste de ce qui n'a pas pu l'être (jamais deviné : une opération qui ne
//                              retrouve pas son passage est refusée et signalée, le document ne se produit pas)
// Verrouillé = ne se modifie pas par une demande :
//   · ce qui vient d'une fiche contact (identité d'une société : règle de Joseph du 09/12, « uniquement sur la fiche contact ») ;
//   · ce qui vient de la fiche du bien (adresse, cadastre… : une seule source, la fiche) ;
//   · ce qui vient d'une case du formulaire (loyer, durée, dépôt… : on change la case) ;
//   · les honoraires et l'intervention de MOSAIC, les blocs de signature.
// Le titre, les tuiles, les parties et les signatures ne sont jamais touchés : le bail définitif en dépend (Bail.definitif).
(function () {
  "use strict";

  const norme = (t) => String(t ?? "").replace(/[   ]/g, " ").replace(/\s+/g, " ").trim();
  const cleDe = (titre) => norme(titre).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "article";
  const HORS = ".signatures, .parties, .tuiles, .surtitre, .accroche, .avert, .saut, .logo, h1, p.ref"; // p.ref : la référence légale suit son texte, elle ne se retouche pas
  const UNITE = "p, tr, .citation, .honoraires, h3";
  const NUMERO = /^(Article\s+)?(\d+)$/;

  function ouvrir(html) {
    const doc = new DOMParser().parseFromString(`<div id="retouches-racine">${String(html || "")}</div>`, "text/html");
    return doc.getElementById("retouches-racine");
  }
  const texteDe = (el) => el.matches("tr") ? norme(`${el.querySelector("th")?.textContent || ""} : ${el.querySelector("td")?.textContent || ""}`) : norme(el.textContent);

  // Pourquoi un passage ne se modifie pas ici ("" : il est libre). « quoi:libellé »
  function verrouDe(el, article) {
    const src = el.closest("[data-source]")?.getAttribute("data-source");
    if (src) return src;
    if (el.closest("[data-libre]")) return "";
    if (el.querySelector(".ancre, .pointilles")) return "signature:";
    if (el.matches("h3")) return "titre:";
    if (el.querySelector('[data-champ^="mandant."]')) return "contact:le Mandant";
    if (el.matches("tr")) {
      const lbl = norme(el.querySelector("th")?.textContent || "");
      if (el.querySelector('[data-champ^="bien."]')) return `bien:${lbl}`;
      return `case:${lbl}`;
    }
    if (el.matches(".honoraires")) return `case:${norme(el.querySelector(".lbl")?.textContent || "") || "Montant"}`;
    // Honoraires de MOSAIC : l'article qui les fixe, et toute phrase qui en parle (clause pénale d'un mandat…). Le reste est libre.
    if (/honoraires|r[ée]mun[ée]ration|intervention de mosaic/i.test(article.titre) || (/\bhonoraires\b/i.test(el.textContent) && /\bmosaic\b/i.test(el.textContent))) return "mosaic:";
    return "";
  }

  // Parcourt le document dans l'ordre : articles (h2 numérotés) et leurs passages
  function parcourir(racine) {
    const articles = []; let courant = null;
    const marcheur = racine.ownerDocument.createTreeWalker(racine, 1 /* éléments */);
    let el = marcheur.nextNode();
    const sauter = () => { let s = marcheur.nextSibling(); while (!s && marcheur.parentNode() && marcheur.currentNode !== racine) s = marcheur.nextSibling(); return s && marcheur.currentNode !== racine ? marcheur.currentNode : null; };
    while (el) {
      if (el.matches(HORS)) { el = sauter(); continue; }
      if (el.matches("h2")) {
        const span = el.querySelector("span"), num = span && NUMERO.exec(norme(span.textContent));
        if (num && !el.classList.contains("sans")) {
          const titre = norme([...el.childNodes].filter((n) => n !== span).map((n) => n.textContent).join(""));
          let cle = cleDe(titre), k = 2; while (articles.some((a) => a.cle === cle)) cle = `${cleDe(titre)}_${k++}`;
          courant = { cle, titre, numero: Number(num[2]), h2: el, span, prefixe: num[1] || "", blocs: [] };
          articles.push(courant);
        } else courant = null; // annexe, « Entre les soussignés » : hors des articles
        el = sauter(); continue;
      }
      if (courant && el.matches(UNITE)) {
        const t = texteDe(el);
        if (t) courant.blocs.push({ id: `${courant.cle}-${courant.blocs.length + 1}`, el, texte: t, puce: el.classList.contains("puce"), verrou: verrouDe(el, courant) });
        el = sauter(); continue;
      }
      el = marcheur.nextNode();
    }
    return articles;
  }

  // Ce que le logiciel (et l'IA) voient du document. Un passage qui vient d'une fiche n'est pas recopié : seul son nom est donné.
  function lire(html) {
    return parcourir(ouvrir(html)).map((a) => ({ cle: a.cle, numero: a.numero, titre: a.titre, nom: a.prefixe ? `Article ${a.numero} · ${a.titre}` : `${a.numero} · ${a.titre}`, blocs: a.blocs.map((b) => {
      const [quoi, lbl] = b.verrou ? [b.verrou.split(":")[0], b.verrou.split(":").slice(1).join(":")] : ["", ""];
      const cache = quoi === "bien" || quoi === "contact";
      return { id: b.id, texte: cache ? `[${lbl || "information"} : ${quoi === "bien" ? "fiche du bien" : "fiche contact"}]` : b.texte, verrou: quoi, libelle: lbl };
    }) }));
  }

  const RAISONS = { contact: "il reprend la fiche contact d'une société : il se corrige uniquement sur cette fiche", bien: "il reprend la fiche du bien : il se corrige sur cette fiche",
    case: "il vient d'une case du formulaire : modifiez la case", mosaic: "il porte sur les honoraires ou l'intervention de Mosaic", signature: "il sert à la signature", titre: "c'est un intertitre" };

  // Dernier élément d'un article, pris au niveau où se trouve son titre (un encadré compte pour un seul élément)
  function finDe(article) {
    const parent = article.h2.parentElement; let dernier = article.h2;
    article.blocs.forEach((b) => { let x = b.el; while (x.parentElement && x.parentElement !== parent) x = x.parentElement; if (x.parentElement === parent) dernier = x; });
    // La référence légale d'un encadré le suit toujours
    if (dernier.classList?.contains("encadre") && dernier.nextElementSibling?.classList.contains("ref")) dernier = dernier.nextElementSibling;
    return dernier;
  }

  // ops : [{ action: "ajouter" | "remplacer" | "retirer" | "nouvel_article", articleCle, articleTitre, avant, texte, titre, apresCle }]
  // « avant » : le texte du passage visé (remplacer, retirer) ou celui après lequel on ajoute ("" : à la fin de l'article).
  function appliquer(html, ops) {
    const liste = (ops || []).filter(Boolean);
    if (!liste.length) return { html: String(html || ""), erreurs: [], faits: 0 };
    const racine = ouvrir(html), doc = racine.ownerDocument, erreurs = [];
    const avantNumeros = parcourir(racine).map((a) => ({ h2: a.h2, numero: a.numero }));
    let faits = 0;
    const trouver = (cle, titre) => { const A = parcourir(racine); return A.find((a) => a.cle === cle) || (titre ? A.find((a) => cleDe(a.titre) === cleDe(titre)) : null) || null; };
    const bloc = (article, avant) => article.blocs.find((b) => b.texte === norme(avant)) || null;
    // Deux demandes rédigées ensemble peuvent viser le même passage (l'une le remplace ou le retire, l'autre ajoute une phrase juste
    // après) : on garde où était chaque passage retouché pendant cette application, pour que l'ajout retrouve sa place
    const traces = new Map(), marques = [];
    const nomArticle = (op) => op.articleTitre || op.articleCle || "?";
    const refus = (i, op, pourquoi) => erreurs.push({ i, op, message: pourquoi });
    const creer = (tag, cls, texte) => { const x = doc.createElement(tag); if (cls) x.className = cls; x.textContent = texte; x.setAttribute("data-retouche", "1"); return x; };

    liste.forEach((op, i) => {
      const texte = norme(op.texte);
      if (op.action === "nouvel_article") {
        const titre = norme(op.titre);
        if (!titre || !texte) return refus(i, op, "un nouvel article a besoin d'un titre et d'un texte");
        const existe = trouver(cleDe(titre), titre);
        if (existe) { finDe(existe).after(creer("p", existe.blocs.length && existe.blocs.every((b) => b.puce) ? "puce" : "", texte)); faits++; return; }
        const A = parcourir(racine);
        if (!A.length) return refus(i, op, "le document n'a pas d'articles");
        const apres = A.find((a) => a.cle === op.apresCle) || (op.apresTitre ? A.find((a) => cleDe(a.titre) === cleDe(op.apresTitre)) : null);
        if (!apres) return refus(i, op, `l'article après lequel placer « ${titre} » est introuvable`);
        const modele = apres.h2, h2 = doc.createElement("h2"), span = doc.createElement("span");
        span.textContent = `${apres.prefixe}0`; h2.append(span, doc.createTextNode(titre)); h2.setAttribute("data-retouche", "1");
        if (modele.className) h2.className = modele.className;
        const fin = finDe(apres); fin.after(h2); h2.after(creer("p", "", texte)); faits++; return;
      }
      const article = trouver(op.articleCle, op.articleTitre);
      if (!article) return refus(i, op, `l'article « ${nomArticle(op)} » n'existe plus dans le document`);
      if (op.action === "ajouter") {
        if (!texte) return refus(i, op, "rien à ajouter");
        const trace = op.avant ? traces.get(`${article.cle}¤${norme(op.avant)}`) : null;
        const ref = op.avant ? bloc(article, op.avant) || (trace ? { el: trace, puce: trace.nodeType === 1 && trace.classList.contains("puce") } : null) : null;
        if (op.avant && !ref) return refus(i, op, `le passage après lequel ajouter, dans « ${article.titre} », a changé`);
        const dernier = article.blocs[article.blocs.length - 1];
        const voisin = ref || dernier;
        if (voisin?.el.nodeType === 1 && voisin.el.matches("tr")) {
          const tr = doc.createElement("tr"), th = doc.createElement("th"), td = doc.createElement("td");
          th.textContent = norme(op.titre) || "Condition particulière"; td.textContent = texte; tr.append(th, td); tr.setAttribute("data-retouche", "1"); tr.setAttribute("data-libre", "1");
          voisin.el.after(tr); faits++; return;
        }
        const neuf = creer("p", voisin?.puce ? "puce" : "", texte);
        if (ref) { let x = ref.el; const boite = (x.nodeType === 1 ? x : x.parentElement)?.closest(".encadre, .honoraires"); if (boite) { x = boite; if (x.nextElementSibling?.classList.contains("ref")) x = x.nextElementSibling; } x.after(neuf); }
        else finDe(article).after(neuf);
        faits++; return;
      }
      if (op.action === "remplacer" || op.action === "retirer") {
        const b = bloc(article, op.avant);
        if (!b) return refus(i, op, `le passage à ${op.action === "retirer" ? "retirer" : "remplacer"}, dans « ${article.titre} », a changé depuis la rédaction`);
        if (b.verrou) return refus(i, op, `ce passage de « ${article.titre} » ne se modifie pas ici : ${RAISONS[b.verrou.split(":")[0]] || "il est verrouillé"}`);
        if (op.action === "remplacer") {
          if (!texte) return refus(i, op, "le nouveau texte est vide");
          const cible = b.el.matches("tr") ? b.el.querySelector("td") : b.el; // une ligne de tableau garde son libellé
          cible.textContent = texte; b.el.setAttribute("data-retouche", "1"); traces.set(`${article.cle}¤${b.texte}`, b.el); faits++; return;
        }
        const boite = b.el.closest(".encadre"), marque = doc.createComment("retouche"); b.el.before(marque); marques.push(marque); traces.set(`${article.cle}¤${b.texte}`, marque); b.el.remove();
        if (boite && !boite.querySelector("p")) { if (boite.nextElementSibling?.classList.contains("ref")) boite.nextElementSibling.remove(); boite.remove(); }
        faits++; return;
      }
      refus(i, op, "opération inconnue");
    });

    marques.forEach((m) => m.remove());
    // Un article vidé de tout son texte disparaît avec son titre
    parcourir(racine).filter((a) => !a.blocs.length && avantNumeros.some((x) => x.h2 === a.h2)).forEach((a) => {
      // seulement si plus rien ne le suit avant le titre suivant (un tableau, un encadré vide…)
      let x = a.h2.nextElementSibling, vide = true;
      const restes = [];
      while (x && !x.matches("h2") && !x.matches(".signatures")) { if (x.matches("p.ref")) restes.push(x); else if (norme(x.textContent)) { vide = false; break; } x = x.nextElementSibling; }
      if (vide) { restes.forEach((y) => y.remove()); a.h2.remove(); }
    });

    // Numéros des articles remis dans l'ordre, renvois internes (« l'article 4 ») suivis
    const apres = parcourir(racine), table = new Map();
    apres.forEach((a, k) => { const ancien = avantNumeros.find((x) => x.h2 === a.h2)?.numero; if (ancien != null && ancien !== k + 1) table.set(ancien, k + 1); a.span.textContent = `${a.prefixe}${k + 1}`; });
    if (table.size) {
      const suite = "(?![\\d.\\-])(?!\\s*(?:[A-Z]\\s+)?(?:du|de la|de l['’]|des)\\s)";
      const re = new RegExp(`\\b((?:l['’])?articles?\\s+)(\\d{1,2})${suite}((?:\\s*(?:,|et|ou)\\s*\\d{1,2}${suite})*)`, "gi");
      const nv = (n) => String(table.get(Number(n)) ?? n);
      const textes = doc.createTreeWalker(racine, 4 /* textes */); let t;
      while ((t = textes.nextNode())) {
        if (t.parentElement.closest("h2, [data-retouche]")) continue; // un texte ajouté ou remplacé cite déjà les numéros qu'il a vus
        if (/articles?\s+\d/i.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(re, (m, debut, n, reste) => `${debut}${nv(n)}${reste.replace(/\d{1,2}/g, nv)}`);
      }
    }
    return { html: racine.innerHTML, erreurs, faits };
  }

  window.Retouches = { lire, appliquer, cleDe, norme, RAISONS };
})();

// Photo d'une page prise au téléphone, rendue comme un scan (1.117.0, Joseph, 02/12/2026).
// 1. La feuille est repérée dans la photo (zone claire, sur la table), détourée et remise droite, à plat.
// 2. Le papier est blanchi : ombres et teinte de l'éclairage retirées, les couleurs du document gardées.
// Dans le doute (feuille introuvable, photo qui n'est pas celle d'une page), rien n'est touché : l'image reste telle quelle.
// Tout se fait sur le poste, sans rien envoyer.
(function () {
  "use strict";
  const PETIT = 320;      // plus grand côté de la copie de travail, pour repérer la feuille
  const SOURCE_MAX = 3200; // plus grand côté de la photo lue en pleine taille
  const A4 = Math.SQRT2;
  const toile = (l, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(l)); c.height = Math.max(1, Math.round(h)); return c; };
  const lum = (r, v, b) => 0.299 * r + 0.587 * v + 0.114 * b;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // Les quatre coins de la feuille, en part de l'image ([haut gauche, haut droite, bas droite, bas gauche]), ou null
  function coins(image) {
    const k = PETIT / Math.max(image.width, image.height), L = Math.max(8, Math.round(image.width * k)), H = Math.max(8, Math.round(image.height * k));
    const c = toile(L, H), ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, L, H);
    const d = ctx.getImageData(0, 0, L, H).data, n = L * H, gris = new Uint8Array(n);
    for (let i = 0; i < n; i++) gris[i] = Math.round(lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]));
    // Deux façons de trouver la feuille, la plus sûre d'abord ; la première qui donne une vraie feuille est retenue
    for (const methode of [() => parLeFond(true, 0.055), () => parLeFond(false, 0.08), () => parLeFond(false, 0.13), parLaClarte]) { const q = quadrilatere(methode()); if (q) return q; }
    return null;

    // 1. Par le fond : on part des bords de la photo et l'on avance tant que la teinte change en douceur (table, ombre, éclairage).
    //    Le bord de la feuille, lui, est une marche nette : on s'y arrête. Ce qui n'a pas été atteint est la feuille.
    //    Trois réglages, du plus fin au plus tolérant : table foncée et unie, table claire, table à gros grain.
    function parLeFond(lisse, PAS) {
      const lg = new Float32Array(n);
      for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
        let s = 0, m = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const X = x + ox, Y = y + oy; if (X >= 0 && Y >= 0 && X < L && Y < H) { s += gris[Y * L + X]; m++; } }
        lg[y * L + x] = Math.log((lisse ? s / m : gris[y * L + x]) + 12);
      }
      const fond = new Uint8Array(n), file = new Int32Array(n); let tete = 0, queue = 0;
      const semer = (i) => { if (!fond[i]) { fond[i] = 1; file[queue++] = i; } };
      for (let x = 0; x < L; x++) { semer(x); semer((H - 1) * L + x); }
      for (let y = 0; y < H; y++) { semer(y * L); semer(y * L + L - 1); }
      while (tete < queue) {
        const i = file[tete++], x = i % L, v = lg[i];
        if (x > 0 && !fond[i - 1] && Math.abs(lg[i - 1] - v) < PAS) semer(i - 1);
        if (x < L - 1 && !fond[i + 1] && Math.abs(lg[i + 1] - v) < PAS) semer(i + 1);
        if (i >= L && !fond[i - L] && Math.abs(lg[i - L] - v) < PAS) semer(i - L);
        if (i < n - L && !fond[i + L] && Math.abs(lg[i + L] - v) < PAS) semer(i + L);
      }
      const brut = new Uint8Array(n); for (let i = 0; i < n; i++) brut[i] = fond[i] ? 0 : 1;
      return brut;
    }
    // 2. Par la clarté : le papier est clair et peu coloré (une table en bois claire est colorée, pas le papier)
    function parLaClarte() {
      const histo = new Float64Array(256); for (let i = 0; i < n; i++) histo[gris[i]]++;
      let somme = 0; for (let i = 0; i < 256; i++) somme += i * histo[i];
      let sB = 0, wB = 0, max = -1, seuil = 128;
      for (let i = 0; i < 256; i++) {
        wB += histo[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
        sB += i * histo[i]; const ecart = sB / wB - (somme - sB) / wF, v = wB * wF * ecart * ecart;
        if (v > max) { max = v; seuil = i; }
      }
      const brut = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const r = d[i * 4], v = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, v, b), mn = Math.min(r, v, b);
        brut[i] = gris[i] > seuil && (mx - mn) / (mx || 1) < 0.3 ? 1 : 0;
      }
      return brut;
    }

    function quadrilatere(brut) {
      // Un pas d'érosion : un reflet ou un fil clair ne rattache pas un autre objet à la feuille
      const masque = new Uint8Array(n);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < L - 1; x++) { const i = y * L + x; masque[i] = brut[i] && brut[i - 1] && brut[i + 1] && brut[i - L] && brut[i + L] ? 1 : 0; }
      // La plus grande tache claire d'un seul tenant
      const vu = new Int32Array(n), pile = new Int32Array(n);
      let meilleure = 0, taille = 0, numero = 0;
      for (let s = 0; s < n; s++) {
        if (!masque[s] || vu[s]) continue;
        numero++; let haut = 0, t = 0; pile[haut++] = s; vu[s] = numero;
        while (haut) {
          const i = pile[--haut], x = i % L; t++;
          if (x > 0 && masque[i - 1] && !vu[i - 1]) { vu[i - 1] = numero; pile[haut++] = i - 1; }
          if (x < L - 1 && masque[i + 1] && !vu[i + 1]) { vu[i + 1] = numero; pile[haut++] = i + 1; }
          if (i >= L && masque[i - L] && !vu[i - L]) { vu[i - L] = numero; pile[haut++] = i - L; }
          if (i < n - L && masque[i + L] && !vu[i + L]) { vu[i + L] = numero; pile[haut++] = i + L; }
        }
        if (t > taille) { taille = t; meilleure = numero; }
      }
      if (taille < 0.2 * n) return null;
      // Son contour (premier et dernier point de chaque ligne) et sa surface, trous compris (photos imprimées sur la page)
      const lignes = new Array(H).fill(null), colonnes = new Array(L).fill(null), dedans = new Uint32Array(256), dehors = new Uint32Array(256); let surface = 0, colore = 0;
      for (let y = 0; y < H; y++) {
        let x1 = -1, x2 = -1;
        for (let x = 0; x < L; x++) if (vu[y * L + x] === meilleure) { if (x1 < 0) x1 = x; x2 = x; }
        if (x1 >= 0) { surface += x2 - x1 + 1; lignes[y] = [x1, x2]; }
        for (let x = 0; x < L; x++) {
          const i = y * L + x;
          if (x1 >= 0 && x >= x1 && x <= x2) { dedans[gris[i]]++; continue; }
          dehors[gris[i]]++;
          const mx = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), mn = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); if ((mx - mn) / (mx || 1) > 0.25) colore++;
        }
      }
      for (let x = 0; x < L; x++) {
        let y1 = -1, y2 = -1;
        for (let y = 0; y < H; y++) if (vu[y * L + x] === meilleure) { if (y1 < 0) y1 = y; y2 = y; }
        if (y1 >= 0) colonnes[x] = [y1, y2];
      }
      // Autour de la feuille, il faut une table : plus sombre que le papier, ou colorée. Un vrai scan dont le plan a un cadre
      // (blanc dehors comme dedans) n'est jamais détouré : on ne rogne pas une page déjà propre.
      const rang = (h, part) => { let t = 0; for (const v of h) t += v; let reste = t * part, i = 0; while (i < 255 && (reste -= h[i]) > 0) i++; return i; };
      const autour = n - surface;
      if (autour < 0.02 * n || (rang(dehors, 0.5) > 0.85 * rang(dedans, 0.8) && colore < 0.5 * autour)) return null;
      // Les quatre bords de la feuille : une droite par côté, posée sur les points du contour qui s'alignent le mieux.
      // Un coin corné, une feuille qui gondole ou un reflet de la table collé à la feuille ne déplacent pas la droite.
      const ys = lignes.map((r, y) => (r ? y : -1)).filter((y) => y >= 0), xs = colonnes.map((r, x) => (r ? x : -1)).filter((x) => x >= 0);
      if (ys.length < 12 || xs.length < 12) return null;
      const milieu = (l) => l.slice(Math.floor(l.length * 0.15), Math.ceil(l.length * 0.85));
      // Droite u = a·t + b (t : la coordonnée le long du côté) ; rend [a, b] ou null si les points ne s'alignent pas
      const droite = (pts) => {
        const pas = Math.max(1, Math.floor(pts.length / 40)), ech = pts.filter((_, i) => i % pas === 0);
        let mieux = null, score = 0;
        for (let i = 0; i < ech.length; i++) for (let j = i + 4; j < ech.length; j++) {
          const pa = (ech[j][1] - ech[i][1]) / (ech[j][0] - ech[i][0]), pb = ech[i][1] - pa * ech[i][0], tol = 1.6 * Math.hypot(1, pa);
          let nb = 0; for (const [t, u] of pts) if (Math.abs(u - pa * t - pb) <= tol) nb++;
          if (nb > score) { score = nb; mieux = [pa, pb]; }
        }
        if (!mieux || score < 0.5 * pts.length) return null;
        // Affinage : moindres carrés sur les points retenus
        let n1 = 0, st = 0, su = 0, stt = 0, stu = 0; const tol = 1.6 * Math.hypot(1, mieux[0]);
        for (const [t, u] of pts) if (Math.abs(u - mieux[0] * t - mieux[1]) <= tol) { n1++; st += t; su += u; stt += t * t; stu += t * u; }
        const den = n1 * stt - st * st; if (Math.abs(den) < 1e-9) return mieux;
        const pa = (n1 * stu - st * su) / den; return [pa, (su - pa * st) / n1];
      };
      const G = droite(milieu(ys).map((y) => [y, lignes[y][0]])), D = droite(milieu(ys).map((y) => [y, lignes[y][1]]));
      const Ht = droite(milieu(xs).map((x) => [x, colonnes[x][0]])), B = droite(milieu(xs).map((x) => [x, colonnes[x][1]]));
      if (!G || !D || !Ht || !B) return null;
      // Rencontre d'un côté vertical (x = a·y + b) et d'un côté horizontal (y = c·x + e)
      const coin = ([a, b2], [c, e]) => { const den = 1 - a * c; if (Math.abs(den) < 1e-6) return null; const y = (c * b2 + e) / den; return [a * y + b2, y]; };
      const q = [coin(G, Ht), coin(D, Ht), coin(D, B), coin(G, B)];
      if (q.some((p) => !p)) return null;
      const [hg, hd, bd, bg] = q;
      // Garde-fous : un vrai quadrilatère, qui épouse la tache (sinon ce n'est pas une feuille posée à plat)
      const aire = Math.abs(q.reduce((s, p, i) => { const r = q[(i + 1) % 4]; return s + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2;
      const cotes = q.map((p, i) => dist(p, q[(i + 1) % 4]));
      if (aire < 0.2 * n || Math.min(...cotes) < 0.2 * Math.min(L, H)) return null;
      if (surface < 0.82 * aire || surface > 1.2 * aire) return null;
      if (cotes[0] / cotes[2] < 0.6 || cotes[0] / cotes[2] > 1.67 || cotes[1] / cotes[3] < 0.6 || cotes[1] / cotes[3] > 1.67) return null;
      for (let i = 0; i < 4; i++) { // convexe
        const a = q[i], b = q[(i + 1) % 4], o = q[(i + 2) % 4];
        if ((b[0] - a[0]) * (o[1] - b[1]) - (b[1] - a[1]) * (o[0] - b[0]) <= 0) return null;
      }
      // La feuille remplit déjà toute la photo : rien à détourer
      const bord = 0.03 * Math.max(L, H);
      if (dist(hg, [0, 0]) < bord && dist(hd, [L - 1, 0]) < bord && dist(bd, [L - 1, H - 1]) < bord && dist(bg, [0, H - 1]) < bord) return null;
      // Un rien vers l'intérieur : pas de liseré de table sur les bords du scan
      const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4;
      return q.map((p) => [(p[0] + (cx - p[0]) * 0.002 + 0.5) / L, (p[1] + (cy - p[1]) * 0.002 + 0.5) / H]);
    }
  }

  // La feuille remise droite et à plat, à partir de ses quatre coins
  function redresser(image, q, coteMax) {
    const ks = Math.min(1, SOURCE_MAX / Math.max(image.width, image.height)), sl = Math.round(image.width * ks), sh = Math.round(image.height * ks);
    const src = toile(sl, sh), sctx = src.getContext("2d", { willReadFrequently: true });
    sctx.drawImage(image, 0, 0, sl, sh);
    const s = sctx.getImageData(0, 0, sl, sh).data, p = q.map(([x, y]) => [x * sl, y * sh]);
    let l = (dist(p[0], p[1]) + dist(p[3], p[2])) / 2, h = (dist(p[0], p[3]) + dist(p[1], p[2])) / 2;
    // Une feuille A4, à peu de chose près : au format A4 exact
    const r = Math.max(l, h) / Math.min(l, h);
    if (Math.abs(r - A4) / A4 < 0.08) { if (l > h) h = l / A4; else l = h / A4; }
    const k = Math.min(1, coteMax / Math.max(l, h)); l = Math.round(l * k); h = Math.round(h * k);
    // Passage du carré de sortie au quadrilatère de la photo (perspective)
    const [x0, y0] = p[0], [x1, y1] = p[1], [x2, y2] = p[2], [x3, y3] = p[3];
    const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1;
    const g = det ? (sx * dy2 - dx2 * sy) / det : 0, hh = det ? (dx1 * sy - sx * dy1) / det : 0;
    const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
    const c = toile(l, h), ctx = c.getContext("2d"), img = ctx.createImageData(l, h), o = img.data;
    for (let j = 0; j < h; j++) {
      const v = (j + 0.5) / h;
      for (let i = 0; i < l; i++) {
        const u = (i + 0.5) / l, w = g * u + hh * v + 1;
        let x = (a * u + b * v + x0) / w - 0.5, y = (d * u + e * v + y0) / w - 0.5;
        x = Math.max(0, Math.min(sl - 1.001, x)); y = Math.max(0, Math.min(sh - 1.001, y));
        const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i1 = (yi * sl + xi) * 4, i2 = i1 + 4, i3 = i1 + sl * 4, i4 = i3 + 4, k1 = (1 - fx) * (1 - fy), k2 = fx * (1 - fy), k3 = (1 - fx) * fy, k4 = fx * fy, z = (j * l + i) * 4;
        o[z] = s[i1] * k1 + s[i2] * k2 + s[i3] * k3 + s[i4] * k4;
        o[z + 1] = s[i1 + 1] * k1 + s[i2 + 1] * k2 + s[i3 + 1] * k3 + s[i4 + 1] * k4;
        o[z + 2] = s[i1 + 2] * k1 + s[i2 + 2] * k2 + s[i3 + 2] * k3 + s[i4 + 2] * k4;
        o[z + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // Le papier rendu blanc : on mesure sa teinte case par case (éclairage, ombres), et on la ramène au blanc.
  // Rend false sans rien toucher si l'image n'est pas celle d'une page (pas assez de papier clair et neutre).
  function blanchir(c) {
    const L = c.width, H = c.height, ctx = c.getContext("2d", { willReadFrequently: true }), img = ctx.getImageData(0, 0, L, H), d = img.data;
    const pas = Math.max(16, Math.round(Math.max(L, H) / 48)), gl = Math.ceil(L / pas), gh = Math.ceil(H / pas), ng = gl * gh;
    const fond = [new Float32Array(ng), new Float32Array(ng), new Float32Array(ng)], clair = new Float32Array(ng), teinte = new Float32Array(ng);
    const histo = new Uint32Array(256);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gl; gx++) {
      const xa = gx * pas, xb = Math.min(L, xa + pas), ya = gy * pas, yb = Math.min(H, ya + pas);
      histo.fill(0); let nb = 0;
      for (let y = ya; y < yb; y += 2) for (let x = xa; x < xb; x += 2) { const i = (y * L + x) * 4; histo[Math.round(lum(d[i], d[i + 1], d[i + 2]))]++; nb++; }
      // Le papier de la case : ses points les plus clairs (le cinquième du haut), l'encre est écartée
      let reste = nb * 0.2, niveau = 255; while (niveau > 0 && (reste -= histo[niveau]) > 0) niveau--;
      let r = 0, v = 0, b = 0, m = 0;
      for (let y = ya; y < yb; y += 2) for (let x = xa; x < xb; x += 2) { const i = (y * L + x) * 4; if (lum(d[i], d[i + 1], d[i + 2]) >= niveau) { r += d[i]; v += d[i + 1]; b += d[i + 2]; m++; } }
      const g = gy * gl + gx; r /= m || 1; v /= m || 1; b /= m || 1;
      fond[0][g] = r; fond[1][g] = v; fond[2][g] = b; clair[g] = lum(r, v, b); teinte[g] = (Math.max(r, v, b) - Math.min(r, v, b)) / (Math.max(r, v, b) || 1);
    }
    // Niveau du papier : les cases claires de la page ; une case bien plus sombre ou colorée est une photo, un aplat, un plan
    const tri = Array.from(clair).sort((x, y) => x - y), papier = tri[Math.floor(ng * 0.75)];
    const bonne = new Uint8Array(ng); let bonnes = 0;
    for (let g = 0; g < ng; g++) if (clair[g] >= 0.72 * papier && teinte[g] <= 0.3) { bonne[g] = 1; bonnes++; }
    if (papier < 105 || bonnes < 0.45 * ng) return false;
    // Les cases sans papier prennent la teinte du papier voisin
    for (let tour = 0, manque = ng - bonnes; manque > 0 && tour < gl + gh; tour++) {
      const ajout = [];
      for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gl; gx++) {
        const g = gy * gl + gx; if (bonne[g]) continue;
        let r = 0, v = 0, b = 0, m = 0;
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
          const x = gx + ox, y = gy + oy; if (x < 0 || y < 0 || x >= gl || y >= gh || !bonne[y * gl + x]) continue;
          const o = y * gl + x; r += fond[0][o]; v += fond[1][o]; b += fond[2][o]; m++;
        }
        if (m) ajout.push([g, r / m, v / m, b / m]);
      }
      for (const [g, r, v, b] of ajout) { fond[0][g] = r; fond[1][g] = v; fond[2][g] = b; bonne[g] = 1; manque--; }
    }
    // Lissage, pour qu'aucune case ne se voie
    for (const f of fond) {
      const copie = Float32Array.from(f);
      for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gl; gx++) {
        let s = 0, m = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const x = gx + ox, y = gy + oy; if (x >= 0 && y >= 0 && x < gl && y < gh) { s += copie[y * gl + x]; m++; } }
        f[gy * gl + gx] = s / m;
      }
    }
    for (let y = 0; y < H; y++) {
      const fy = Math.max(0, Math.min(gh - 1, (y + 0.5) / pas - 0.5)), ya = fy | 0, yb = Math.min(gh - 1, ya + 1), ty = fy - ya;
      for (let x = 0; x < L; x++) {
        const fx = Math.max(0, Math.min(gl - 1, (x + 0.5) / pas - 0.5)), xa = fx | 0, xb = Math.min(gl - 1, xa + 1), tx = fx - xa, i = (y * L + x) * 4;
        for (let k = 0; k < 3; k++) {
          const f = fond[k], blanc = (f[ya * gl + xa] * (1 - tx) + f[ya * gl + xb] * tx) * (1 - ty) + (f[yb * gl + xa] * (1 - tx) + f[yb * gl + xb] * tx) * ty;
          // Le papier (et ce qui en est à 6 % près) devient blanc pur
          d[i + k] = Math.min(255, (d[i + k] * 255) / (Math.max(40, blanc) * 0.94));
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  // Bords du scan : un reste de table (bord de feuille qui gondole, coin corné) est blanchi. On part du bord de l'image et l'on
  // n'avance que dans ce qui est sombre et d'un seul tenant, sur une bande étroite : un texte proche du bord, séparé par du
  // papier blanc, n'est jamais touché.
  function nettoyerBords(c) {
    const L = c.width, H = c.height, ctx = c.getContext("2d", { willReadFrequently: true }), img = ctx.getImageData(0, 0, L, H), d = img.data;
    const bande = Math.round(Math.max(L, H) * 0.025), SOMBRE = 200, vu = new Uint8Array(L * H), file = new Int32Array(2 * bande * (L + H) + 16);
    let tete = 0, queue = 0;
    const sombre = (i) => lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) < SOMBRE;
    const semer = (i) => { if (!vu[i] && sombre(i)) { vu[i] = 1; file[queue++] = i; } };
    for (let x = 0; x < L; x++) { semer(x); semer((H - 1) * L + x); }
    for (let y = 0; y < H; y++) { semer(y * L); semer(y * L + L - 1); }
    while (tete < queue) {
      const i = file[tete++], x = i % L, y = (i / L) | 0;
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
      if (x > 0 && (x - 1 < bande || x - 1 >= L - bande || y < bande || y >= H - bande)) semer(i - 1);
      if (x < L - 1 && (x + 1 < bande || x + 1 >= L - bande || y < bande || y >= H - bande)) semer(i + 1);
      if (y > 0 && (y - 1 < bande || y - 1 >= H - bande || x < bande || x >= L - bande)) semer(i - L);
      if (y < H - 1 && (y + 1 < bande || y + 1 >= H - bande || x < bande || x >= L - bande)) semer(i + L);
    }
    if (queue) ctx.putImageData(img, 0, 0);
  }

  // Image (photo, toile) rendue comme un scan : { toile, redressee, blanchie }. Rien de sûr à faire : la toile reprend l'image telle quelle.
  function page(image, coteMax) {
    let q = null;
    try { q = coins(image); } catch (err) { q = null; }
    let c;
    if (q) c = redresser(image, q, coteMax);
    else { const k = Math.min(1, coteMax / Math.max(image.width, image.height)); c = toile(image.width * k, image.height * k); c.getContext("2d").drawImage(image, 0, 0, c.width, c.height); }
    let blanchie = false;
    try { blanchie = blanchir(c); if (q && blanchie) nettoyerBords(c); } catch (err) { blanchie = false; }
    return { toile: c, redressee: !!q, blanchie };
  }

  window.Scan = { page, coins, redresser, blanchir };
})();

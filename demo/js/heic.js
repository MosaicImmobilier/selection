// Photos HEIC de l'iPhone (1.116.0, Joseph, 02/12/2026) : converties en JPEG dès le dépôt.
// Le fichier rangé est donc un JPEG, lisible partout (Windows, Outlook, le client qui le reçoit).
// La lecture du HEIC se fait sur le poste avec heic-to (libheif, licence LGPL 3.0 : js/vendor/heic-to.LICENSE.txt), chargé seulement au besoin.
(function () {
  const MARQUES = ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"];
  const parNom = (x) => /\.(heic|heif)$/i.test(String(x?.name || "")) || /^image\/hei[cf]/i.test(String(x?.type || ""));
  // Un HEIC porte « ftyp » puis sa marque aux octets 4 à 12, quel que soit le nom du fichier
  async function est(x) {
    if (!x) return false;
    if (parNom(x)) return true;
    try {
      const o = new Uint8Array(await x.slice(0, 12).arrayBuffer()), t = String.fromCharCode(...o);
      return t.slice(4, 8) === "ftyp" && MARQUES.includes(t.slice(8, 12));
    } catch (err) { return false; }
  }
  let charge = null;
  const charger = () => charge || (charge = new Promise((ok, ko) => {
    if (window.HeicTo) return ok();
    const s = document.createElement("script");
    s.src = new URL("js/vendor/heic-to.js", location.href).href; s.onload = ok;
    s.onerror = () => { charge = null; ko(new Error("lecteur HEIC introuvable")); };
    document.head.appendChild(s);
  }));
  // Rend un fichier JPEG du même nom (photo.heic devient photo.jpg), ou lève une erreur à montrer telle quelle
  async function versJpeg(x) {
    const refus = new Error("Cette photo HEIC n'a pas pu être lue. Sur l'iPhone, renvoyez-la en choisissant « Le plus compatible », ou déposez un JPG.");
    try {
      await charger();
      const blob = await window.HeicTo({ blob: x, type: "image/jpeg", quality: 0.92 });
      if (!blob || !blob.size) throw refus;
      return new File([blob], String(x.name || "photo").replace(/\.(heic|heif)$/i, "") + ".jpg", { type: "image/jpeg", lastModified: x.lastModified || Date.now() });
    } catch (err) { throw refus; }
  }
  window.Heic = { est, parNom, versJpeg };
})();

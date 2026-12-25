import { boucle, calme } from "./boucle";

/** Une arête où la neige se pose : un profil (le haut de la forme) et une hauteur de neige, tous les deux pixels. */
type Arete = { el: Element; dx: number; dy: number; profil: Float32Array; neige: Float32Array; max: number; largeur: number };
const PAS = 2;

const bloc = (el: Element, max: number): Arete => {
  const b = el.getBoundingClientRect();
  const n = Math.max(1, Math.floor(b.width / PAS));
  const rayon = Math.min(b.height / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
  const profil = Float32Array.from({ length: n }, (_, i) => {
    const bord = Math.min(i, n - 1 - i) * PAS;
    return bord >= rayon ? 0 : rayon - Math.sqrt(rayon * rayon - (rayon - bord) ** 2);
  });
  return { el, dx: 0, dy: 0, profil, neige: new Float32Array(n), max, largeur: b.width };
};

/** Une arête par ligne de titre, qui suit le dessus de chaque lettre. */
const lettres = (el: Element): Arete[] => {
  const style = getComputedStyle(el);
  const cadre = el.getBoundingClientRect();
  const aretes: Arete[] = [];
  const marche = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (marche.nextNode()) {
    const noeud = marche.currentNode as Text;
    // Les mots d'une même ligne ont le même haut : on les regroupe.
    const lignes = new Map<number, { g: number; d: number; h: number; mots: { x: number; texte: string }[] }>();
    for (const mot of noeud.data.matchAll(/\S+/g)) {
      const r = document.createRange();
      r.setStart(noeud, mot.index);
      r.setEnd(noeud, mot.index + mot[0].length);
      const b = r.getBoundingClientRect();
      const ligne = lignes.get(Math.round(b.top)) ?? { g: b.left, d: b.right, h: b.height, mots: [] };
      ligne.d = b.right;
      ligne.mots.push({ x: b.left, texte: mot[0] });
      lignes.set(Math.round(b.top), ligne);
    }
    for (const [haut, { g, d, h, mots }] of lignes) {
      const c = document.createElement("canvas");
      c.width = Math.ceil(d - g);
      c.height = Math.ceil(h);
      if (!c.width || !c.height) continue;
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      x.letterSpacing = style.letterSpacing;
      const base = x.measureText("H").fontBoundingBoxAscent;
      mots.forEach((m) => x.fillText(m.texte, m.x - g, base));
      const { data } = x.getImageData(0, 0, c.width, c.height);
      const n = Math.floor(c.width / PAS);
      const profil = Float32Array.from({ length: n }, (_, i) => {
        for (let y = 0; y < c.height; y++) if (data[(y * c.width + i * PAS) * 4 + 3]! > 120) return y;
        return -1;
      });
      aretes.push({ el, dx: g - cadre.left, dy: haut - cadre.top, profil, neige: new Float32Array(n), max: Math.min(15, parseFloat(style.fontSize) * 0.13), largeur: cadre.width });
    }
  }
  return aretes;
};

/** La neige tombe, s'accumule sur ce qui porte `data-neige` et la souris la balaie. */
export function poudreuse(toile: HTMLCanvasElement) {
  const x = toile.getContext("2d");
  if (!x) return () => {};
  let aretes: Arete[] = [];
  let l = 0;
  let h = 0;
  const taille = () => {
    const e = Math.min(1.5, window.devicePixelRatio);
    [l, h] = [toile.clientWidth, toile.clientHeight];
    toile.width = l * e;
    toile.height = h * e;
    x.setTransform(e, 0, 0, e, 0, 0);
  };
  taille();
  const flocon = (haut = false) => {
    const z = Math.random() ** 2;
    return { x: Math.random() * l, y: haut ? -5 : Math.random() * h, vx: 0, vy: 0.5 + z * 1.2, r: 0.8 + z * 2.1, p: Math.random() * 7, eclat: 0 };
  };
  const flocs = Array.from({ length: Math.min(60, l / 20) | 0 }, () => flocon());
  let eclats: { x: number; y: number; vx: number; vy: number; r: number }[] = [];

  const relever = () => {
    const vues = [...document.querySelectorAll("[data-neige]")].filter((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 40 && b.bottom > 60 && b.top < h;
    });
    const gardees = aretes.filter((a) => vues.includes(a.el) && Math.abs(a.el.getBoundingClientRect().width - a.largeur) < 1);
    const connus = new Set(gardees.map((a) => a.el));
    const neuves = vues
      .filter((el) => !connus.has(el))
      .flatMap((el) => (el.matches("h1") ? lettres(el) : [bloc(el, 7)]));
    // Une page qui s'ouvre a déjà un peu de neige : on n'attend pas pour voir le thème.
    neuves.forEach((a) => a.neige.forEach((_, i) => (a.neige[i] = a.max * (0.3 + 0.22 * Math.sin(i / 9 + a.largeur) + 0.12 * Math.sin(i / 3.7)))));
    aretes = [...gardees, ...neuves];
  };
  void document.fonts.ready.then(relever);
  const veille = setInterval(relever, 700);

  const poser = (a: Arete, i: number, q: number) => {
    for (let k = -5; k <= 5; k++) {
      const j = i + k;
      if (j < 0 || j >= a.neige.length || a.profil[j]! < 0) continue;
      const bord = Math.min(1, Math.min(j, a.neige.length - 1 - j) / 7);
      a.neige[j] = Math.min(a.max * (0.25 + 0.75 * bord), a.neige[j]! + q * Math.exp((-k * k) / 9));
    }
  };
  const balayer = (px: number, py: number, force: number, rayon = 24) => {
    for (const a of aretes) {
      const b = a.el.getBoundingClientRect();
      const [g, haut] = [b.left + a.dx, b.top + a.dy];
      if (px < g - rayon || px > g + a.neige.length * PAS + rayon) continue;
      for (let i = Math.max(0, ((px - g - rayon) / PAS) | 0); i < Math.min(a.neige.length, (px - g + rayon) / PAS); i++) {
        const y = haut + a.profil[i]! - a.neige[i]!;
        if (a.neige[i]! < 0.6 || Math.abs(y - py) > rayon) continue;
        if (i % 3 === 0 && eclats.length < 400) eclats.push({ x: g + i * PAS, y, vx: force * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 1.6, vy: -Math.random() * 2.2, r: 0.8 + Math.random() * 1.9 });
        a.neige[i] = a.neige[i]! * 0.25;
      }
    }
  };
  const souris = (e: PointerEvent) => balayer(e.clientX, e.clientY, Math.max(-6, Math.min(6, e.movementX * 0.35)));
  const clic = (e: PointerEvent) => {
    const el = (e.target as Element).closest?.("button, a");
    const b = el?.getBoundingClientRect();
    if (b) for (let i = b.left; i < b.right; i += 20) balayer(i, b.top, 0, 16);
  };
  window.addEventListener("resize", taille);
  window.addEventListener("pointermove", souris);
  window.addEventListener("pointerdown", clic);

  const dessiner = (t: number, dt: number) => {
    x.clearRect(0, 0, l, h);
    const places = aretes.map((a) => {
      const b = a.el.getBoundingClientRect();
      return { a, g: b.left + a.dx, haut: b.top + a.dy };
    });
    x.fillStyle = "#fff";
    const pas = dt / 16;
    flocs.forEach((f, k) => {
      const avant = f.y;
      f.y += f.vy * pas;
      f.x += Math.sin(t / 1500 + f.p) * 0.3 * pas;
      for (const { a, g, haut } of places) {
        const i = ((f.x - g) / PAS) | 0;
        if (f.x < g || i >= a.neige.length || a.profil[i]! < 0) continue;
        const y = haut + a.profil[i]! - a.neige[i]!;
        if (avant <= y && f.y >= y && y > 66) {
          poser(a, i, f.r * 0.9);
          flocs[k] = flocon(true);
          return;
        }
      }
      if (f.y > h + 5) flocs[k] = flocon(true);
      x.globalAlpha = Math.min(0.95, 0.35 + f.r * 0.22);
      x.beginPath();
      x.arc(f.x, f.y, f.r, 0, 7);
      x.fill();
    });
    x.globalAlpha = 1;
    for (const { a, g, haut } of places) {
      if (haut > h || haut + 200 < 64) continue;
      const n = a.neige.length;
      // Un peu de neige arrive partout, puis les pentes trop raides s'éboulent.
      for (let k = 0; k < 2; k++) poser(a, (Math.random() * n) | 0, 0.35);
      for (let i = 1; i < n; i++) {
        if (a.profil[i]! < 0 || a.profil[i - 1]! < 0) continue;
        const ecart = a.neige[i]! - a.neige[i - 1]!;
        if (Math.abs(ecart) <= 0.9) continue;
        a.neige[i] = a.neige[i]! - ecart * 0.18;
        a.neige[i - 1] = a.neige[i - 1]! + ecart * 0.18;
      }
      const trait = (debut: number, fin: number) => {
        if (fin - debut < 3) return;
        x.beginPath();
        for (let i = debut; i < fin; i++) x.lineTo(g + i * PAS, haut + a.profil[i]! - a.neige[i]!);
        // Le dessous déborde un peu sur la forme, en petites coulures.
        for (let i = fin - 1; i >= debut; i--) x.lineTo(g + i * PAS, haut + a.profil[i]! + Math.min(a.neige[i]! * 0.45, 4) * (0.6 + 0.4 * Math.sin(i / 4.3 + a.largeur)));
        x.closePath();
        x.fillStyle = "#86a5d0";
        x.fill();
        x.save();
        x.translate(0, -2);
        x.clip();
        x.fillStyle = "#fff";
        x.fill();
        x.restore();
      };
      let debut = -1;
      for (let i = 0; i <= n; i++) {
        const dedans = i < n && a.profil[i]! >= 0 && a.neige[i]! > 0.35 && haut + a.profil[i]! > 64 && (debut < 0 || i === debut || Math.abs(a.profil[i]! - a.profil[i - 1]!) < 9);
        if (dedans && debut < 0) debut = i;
        else if (!dedans && debut >= 0) {
          trait(debut, i);
          debut = i < n && a.profil[i]! >= 0 && a.neige[i]! > 0.35 && haut + a.profil[i]! > 64 ? i : -1;
        }
      }
    }
    x.fillStyle = "#fff";
    eclats = eclats.filter((e) => e.y < h + 5);
    for (const e of eclats) {
      e.vy += 0.16 * pas;
      e.x += e.vx * pas;
      e.y += e.vy * pas;
      x.beginPath();
      x.arc(e.x, e.y, e.r, 0, 7);
      x.fill();
    }
  };
  let arret = () => {};
  if (calme()) setTimeout(() => dessiner(0, 0), 900);
  else arret = boucle(dessiner);
  return () => {
    arret();
    clearInterval(veille);
    window.removeEventListener("resize", taille);
    window.removeEventListener("pointermove", souris);
    window.removeEventListener("pointerdown", clic);
  };
}

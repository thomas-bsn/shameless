import * as THREE from "three";
import { creerColonne, creerHasard, creerReserve } from "@/components/replay/decor-3d";
import { type Ruban, VOL } from "@/components/replay/effets-3d";
import type { Pose } from "@/components/replay/pions-3d";

/** Un passage à l'instant lu. Tout dépend de `p`, de 0 à 1 : on peut le lire à l'envers, et rien ne reste après un saut. */
interface Passage {
  /** D'où il part, et où il arrive. */
  de: THREE.Vector3;
  vers: THREE.Vector3;
  p: number;
  part: boolean;
  pose: Pose;
  /** Où sont ses adversaires en vie. */
  ennemis: Pose[];
}

/** Les effets communs de la carte, prêtés par la Faille. */
interface Outils {
  onde: (place: THREE.Vector3, p: number, rayon: number, couleur: number, force?: number) => void;
  grandeOnde: (place: THREE.Vector3, p: number, rayon: number, couleur: number) => void;
  etinceler: (place: THREE.Vector3, p: number, portee: number, couleur: number, vol?: number) => unknown;
  jeterDesRochers: (place: THREE.Vector3, p: number, portee: number, grosseur: number, couleur: number) => unknown;
  jeterDesCristaux: (place: THREE.Vector3, p: number, portee: number, grosseur: number, couleur: number) => unknown;
  enrouler: (place: THREE.Vector3, p: number, couleur: number, ruban: Ruban) => void;
  dresser: (place: THREE.Vector3, p: number, largeur: number, haut: number, couleur: number) => void;
  eclairer: (place: THREE.Vector3, p: number, couleur: number, force: number) => void;
}

const TOUR = 2 * Math.PI;
const borne = (v: number) => Math.max(0, Math.min(1, v));
/** L'avancée de `v` entre a et b, de 0 à 1. */
const entre = (a: number, b: number, v: number) => borne((v - a) / (b - a));
const doux = (q: number) => q * q * (3 - 2 * q);

/** Un dessin en blanc sur fond vide : la matière lui donne sa couleur. */
function dessiner(taille: number, tracer: (c: CanvasRenderingContext2D, m: number) => void): THREE.Texture {
  const toile = document.createElement("canvas");
  toile.width = toile.height = taille;
  const c = toile.getContext("2d")!;
  c.strokeStyle = c.fillStyle = "#fff";
  c.lineCap = c.lineJoin = "round";
  tracer(c, taille / 2);
  const texture = new THREE.CanvasTexture(toile);
  texture.anisotropy = 4;
  return texture;
}

const DESSINS = {
  /** Deux cercles, une étoile et douze signes inventés. */
  runes: () => dessiner(512, (c, m) => {
    c.lineWidth = 7;
    for (const r of [246, 188, 96]) c.stroke(new Path2D(`M${m + r} ${m}A${r} ${r} 0 1 1 ${m + r} ${m - 0.1}`));
    c.lineWidth = 4;
    for (const tour of [0, TOUR / 6]) {
      c.beginPath();
      for (let i = 0; i < 4; i++) c.lineTo(m + Math.cos(tour + (i * TOUR) / 3) * 188, m + Math.sin(tour + (i * TOUR) / 3) * 188);
      c.stroke();
    }
    const hasard = creerHasard(19);
    c.lineWidth = 8;
    for (let i = 0; i < 12; i++) {
      c.save();
      c.translate(m, m);
      c.rotate((i * TOUR) / 12);
      c.beginPath();
      for (let k = 0; k < 4; k++) c.lineTo((hasard() - 0.5) * 34, -217 + (hasard() - 0.5) * 34);
      c.stroke();
      c.restore();
    }
  }),
  oeil: () => dessiner(256, (c, m) => {
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(12, m);
    c.quadraticCurveTo(m, 20, 244, m);
    c.quadraticCurveTo(m, 236, 12, m);
    c.stroke();
    c.beginPath();
    c.arc(m, m, 40, 0, TOUR);
    c.stroke();
    c.beginPath();
    c.arc(m, m, 17, 0, TOUR);
    c.fill();
  }),
  carte: () => dessiner(256, (c, m) => {
    c.fillStyle = "#f4e6b8";
    c.fillRect(0, 0, 256, 256);
    c.lineWidth = 16;
    c.strokeStyle = "#6a1f8f";
    c.strokeRect(14, 14, 228, 228);
    c.fillStyle = "#c22545";
    c.beginPath();
    for (const [x, y] of [[m, 52], [186, m], [m, 204], [70, m]] as const) c.lineTo(x, y);
    c.fill();
  }),
  /** L'ombre d'un colosse ailé, vu d'en haut. */
  ailes: () => dessiner(512, (c, m) => {
    c.shadowColor = "#fff";
    c.shadowBlur = 26;
    c.beginPath();
    c.ellipse(m, m, 44, 92, 0, 0, TOUR);
    c.fill();
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(m, m - 64);
      c.quadraticCurveTo(m + s * 120, m - 168, m + s * 226, m - 60);
      c.lineTo(m + s * 184, m - 14);
      c.lineTo(m + s * 176, m + 66);
      c.lineTo(m + s * 118, m + 22);
      c.lineTo(m + s * 92, m + 92);
      c.lineTo(m, m + 40);
      c.fill();
    }
  }),
  /** Le sol fendu en étoile. */
  etoile: () => dessiner(512, (c, m) => {
    const hasard = creerHasard(67);
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * TOUR;
      let [x, y] = [m, m];
      for (let k = 0; k < 6; k++) {
        a += (hasard() - 0.5) * 0.7;
        const pas = 26 + hasard() * 20;
        c.lineWidth = 17 - k * 2.8;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo((x += Math.cos(a) * pas), (y += Math.sin(a) * pas));
        c.stroke();
      }
    }
  }),
  bande: () => dessiner(64, (c) => {
    const bord = c.createLinearGradient(0, 0, 64, 0);
    for (const [u, a] of [[0, "0"], [0.3, "c"], [0.5, "f"], [0.7, "c"], [1, "0"]] as const) bord.addColorStop(u, `#fff${a}`);
    c.fillStyle = bord;
    c.fillRect(0, 0, 64, 64);
    // Elle s'efface vers son début.
    const debut = c.createLinearGradient(0, 64, 0, 40);
    debut.addColorStop(0, "#000");
    debut.addColorStop(1, "#0000");
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = debut;
    c.fillRect(0, 0, 64, 64);
  }),
  /** Le courant que Kled laisse derrière lui a un sens. */
  chevrons: () => dessiner(128, (c) => {
    c.lineWidth = 17;
    for (const y of [38, 102]) {
      c.beginPath();
      c.moveTo(18, y + 24);
      c.lineTo(64, y - 18);
      c.lineTo(110, y + 24);
      c.stroke();
    }
  }),
};

const FEU = 0xff8a2b;
const OR = 0xffcf5c;
const PIERRE = 0xa39a8a;
const RUNE = 0x7468ff;
const ESPRIT = 0x7fe3ff;
const TENEBRE = 0x7a2bff;
const POUSSIERE = 0xd2ab72;
/** Les étincelles s'ajoutent à la lumière : une fumée se peint donc sombre. */
const FUMEE = 0x40301c;
const GRANDE_FUMEE = 0x6e5230;
const OMBRE = 0x2c0a70;
const ARGILE = 0xb8743c;
const FER = 0xff5426;
const SANG = 0xff1638;

/** Combien de jeu dure l'assombrissement de Nocturne : toujours moins d'une seconde réelle. */
const NUIT = 900;

/** Un voyage par champion. Les formes ne sont créées que pour ceux qui voyagent dans cette game, et servent à chaque fois. */
export function creerVoyages(scene: THREE.Scene, camera: THREE.Camera, champions: Set<string>, outils: Outils) {
  const { onde, grandeOnde, etinceler, jeterDesRochers, jeterDesCristaux, enrouler, dresser, eclairer } = outils;
  const reserves: { vider: () => void }[] = [];
  const textures: THREE.Texture[] = [];
  const reserver = <T extends THREE.Object3D>(nombre: number, creer: () => T) => {
    const reserve = creerReserve(nombre, scene, creer);
    reserves.push(reserve);
    return reserve;
  };
  /** Ce qui ne sert qu'à certains champions ; sans eux, rien n'est créé. */
  const pour = <T>(noms: string[], creer: () => T): T | null => (noms.some((n) => champions.has(n)) ? creer() : null);

  const auSol = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const carre = new THREE.PlaneGeometry(1, 1);
  // D'un bout à l'autre : z va de 0 au départ à 1 à l'arrivée.
  const longue = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const motif = (nombre: number, forme: THREE.BufferGeometry, nom: keyof typeof DESSINS, sombre = false) => {
    const map = DESSINS[nom]();
    if (nom === "chevrons") map.wrapT = THREE.RepeatWrapping;
    textures.push(map);
    return reserver(nombre, () => {
      const objet = new THREE.Mesh(forme, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: sombre ? THREE.NormalBlending : THREE.AdditiveBlending }));
      // Au-dessus de la rivière, elle aussi transparente.
      objet.renderOrder = 1;
      return objet;
    });
  };
  type Motif = ReturnType<typeof motif>;
  const poserMotif = (reserve: Motif | null, place: THREE.Vector3, taille: number, couleur: number, opacite: number, tour = 0) => {
    const objet = opacite > 0.01 ? reserve?.prendre(place) : null;
    if (!objet) return;
    objet.position.y += 1;
    objet.rotation.y = tour;
    objet.scale.setScalar(taille);
    objet.material.color.setHex(couleur);
    objet.material.opacity = opacite;
  };
  const poserBande = (reserve: Motif | null, de: THREE.Vector3, a: THREE.Vector3, largeur: number, couleur: number, opacite: number) => {
    const longueur = Math.hypot(a.x - de.x, a.z - de.z);
    const objet = opacite > 0.01 && longueur > 0.5 ? reserve?.prendre(de) : null;
    if (!objet) return;
    objet.position.y = 1.4;
    objet.rotation.y = Math.atan2(a.x - de.x, a.z - de.z);
    objet.scale.set(largeur, 1, longueur);
    if (reserve === chevrons) objet.material.map!.repeat.y = longueur / 24;
    objet.material.color.setHex(couleur);
    objet.material.opacity = opacite;
  };
  const solide = (couleur: number, brille = 0) => new THREE.MeshStandardMaterial({ color: couleur, emissive: couleur, emissiveIntensity: brille, roughness: 0.8, flatShading: true });

  const bandes = pour(["Pantheon", "Shen", "Briar"], () => motif(4, longue, "bande"));
  const ombres = pour(["Nocturne", "Sion"], () => motif(3, longue, "bande", true));
  const chevrons = pour(["Kled"], () => motif(2, longue, "chevrons"));
  // Opaques : de jour, une lumière ajoutée se perdrait sur l'herbe claire.
  const runes = pour(["Ryze"], () => motif(4, auSol, "runes", true));
  const yeux = pour(["TwistedFate"], () => motif(5, carre, "oeil"));
  const ailes = pour(["Galio"], () => motif(2, auSol, "ailes", true));
  const etoiles = pour(["Galio"], () => motif(2, auSol, "etoile"));
  const cartes = pour(["TwistedFate"], () => {
    const map = DESSINS.carte();
    map.colorSpace = THREE.SRGBColorSpace;
    textures.push(map);
    return reserver(10, () => new THREE.Mesh(carre, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })));
  });
  const domes = pour(["Shen", "Galio"], () =>
    reserver(3, () =>
      new THREE.Mesh(
        new THREE.SphereGeometry(1, 40, 20, 0, TOUR, 0, Math.PI / 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { couleur: { value: new THREE.Color() }, force: { value: 1 }, tisse: { value: 1 } },
          vertexShader: "varying vec3 n, o, l; void main() { l = position; vec4 v = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); o = normalize(-v.xyz); gl_Position = projectionMatrix * v; }",
          fragmentShader: /* glsl */ `uniform vec3 couleur; uniform float force, tisse; varying vec3 n, o, l;
            void main() {
              if (l.y > tisse) discard;
              float bord = pow(1.0 - abs(dot(normalize(n), normalize(o))), 2.0);
              // Des mailles d'énergie, et le bord où il se tisse.
              vec2 g = abs(fract(vec2(atan(l.z, l.x) * 2.546, l.y * 5.0)) - 0.5);
              float maille = smoothstep(0.44, 0.5, max(g.x, g.y));
              gl_FragColor = vec4(couleur * 1.6, force * (0.1 + bord * 0.8 + maille * 0.35 + 0.7 * smoothstep(tisse - 0.08, tisse, l.y) * step(tisse, 0.99)));
              #include <colorspace_fragment>
            }`,
        }),
      ),
    ),
  );
  const lances = pour(["Pantheon"], () =>
    reserver(1, () => {
      const lance = new THREE.Group();
      const matiere = solide(OR, 2.4);
      lance.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 46, 6).translate(0, 29, 0), matiere), new THREE.Mesh(new THREE.ConeGeometry(2.4, 12, 4).rotateX(Math.PI).translate(0, 6, 0), matiere));
      return lance;
    }),
  );
  const cometes = pour(["Pantheon", "Briar"], () =>
    reserver(2, () => new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1, 1, 28, 1, true).translate(0, 0.5, 0), creerColonne().material)),
  );
  const lames = pour(["Shen", "Nocturne"], () => reserver(9, () => new THREE.Mesh(new THREE.OctahedronGeometry(1).scale(0.13, 1, 0.04).translate(0, 1, 0), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))));
  const pierres = pour(["Briar"], () => reserver(1, () => new THREE.Mesh(new THREE.DodecahedronGeometry(4), solide(SANG, 1.6))));
  /** Un alignement de blocs : le mur de Taliyah, ou les mottes que Sion rejette de chaque côté. */
  const rangees = pour(["Taliyah", "Sion"], () =>
    reserver(2, () => {
      const blocs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), solide(0xffffff), 90);
      blocs.material.emissiveIntensity = 0;
      blocs.frustumCulled = false;
      blocs.castShadow = true;
      return blocs;
    }),
  );
  const hasard = creerHasard(29);
  const alea = Array.from({ length: 90 }, () => hasard());
  const bloc = new THREE.Object3D();
  const aligner = (de: THREE.Vector3, vers: THREE.Vector3, couleur: number, poser: (u: number, i: number, bloc: THREE.Object3D) => void) => {
    const objet = rangees?.prendre(new THREE.Vector3());
    if (!objet) return;
    objet.material.color.setHex(couleur);
    for (let i = 0; i < 90; i++) {
      const u = i / 89;
      bloc.position.lerpVectors(de, vers, u);
      bloc.rotation.set(alea[i]! * 6, alea[(i + 7) % 90]! * 6, 0);
      poser(u, i, bloc);
      bloc.updateMatrix();
      objet.setMatrixAt(i, bloc.matrix);
    }
    objet.instanceMatrix.needsUpdate = true;
  };

  const tisser = (place: THREE.Vector3, rayon: number, couleur: number, force: number, tisse = 1) => {
    const dome = force > 0.01 ? domes?.prendre(place) : null;
    if (!dome) return;
    dome.scale.set(rayon, rayon * 0.9, rayon);
    const { uniforms } = dome.material;
    uniforms.force!.value = force;
    uniforms.tisse!.value = tisse;
    (uniforms.couleur!.value as THREE.Color).setHex(couleur);
  };
  /** La flamme derrière ce qui file, tournée vers d'où il vient. */
  const trainer = (place: THREE.Vector3, vient: THREE.Vector3, largeur: number, longueur: number, couleur: number, opacite: number) => {
    const comete = opacite > 0.01 ? cometes?.prendre(place) : null;
    if (!comete) return;
    comete.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vient);
    comete.scale.set(largeur, longueur, largeur);
    comete.material.uniforms.force!.value = 1.6 * opacite;
    (comete.material.uniforms.couleur!.value as THREE.Color).setHex(couleur);
  };
  const planter = (place: THREE.Vector3, angle: number, penche: number, haut: number, couleur: number, opacite: number) => {
    const lame = opacite > 0.01 ? lames?.prendre(place) : null;
    if (!lame) return;
    lame.rotation.set(0, angle, penche, "YXZ");
    lame.scale.setScalar(haut);
    lame.material.color.setHex(couleur);
    lame.material.opacity = opacite;
  };
  const absent = (pose: Pose) => ({ ...pose, taille: 0.01 });
  const enHaut = new THREE.Vector3(0, 1, 0);

  const VOYAGES: Partial<Record<string, (x: Passage) => Pose>> = {
    /** Il bondit ; sa lance se plante la première, puis il tombe en comète rasante. */
    Pantheon({ de, vers, p, part, pose }) {
      const axe = vers.clone().sub(de).setY(0).normalize();
      const lance = (chute: number, opacite: number) => {
        const objet = opacite > 0 ? lances?.prendre(vers) : null;
        if (!objet) return;
        objet.position.addScaledVector(axe, -90 * (1 - chute)).y += 260 * (1 - chute) - 3;
        objet.rotation.set(0.32 * axe.z, 0, -0.32 * axe.x);
      };
      if (part) {
        onde(de, 1 - entre(0, 0.34, p), 24, OR);
        etinceler(de, entre(0.34, 0.75, p), 20, FUMEE, VOL.nuee);
        const saut = entre(0.34, 0.66, p);
        if (saut > 0) trainer(pose.sol.clone().setY(pose.sol.y + 250 * saut * saut), enHaut.clone().negate(), 6, 70 * saut, OR, 0.6 * (1 - saut));
        lance(entre(0.66, 0.78, p), p > 0.66 ? 1 : 0);
        onde(vers, entre(0.78, 1, p), 40, OR);
        etinceler(vers, entre(0.78, 1, p), 24, FEU);
        const sol = pose.sol.clone();
        sol.y += 250 * saut * saut;
        return saut >= 1 ? absent(pose) : { ...pose, sol };
      }
      const chute = entre(0, 0.3, p);
      const debut = vers.clone().addScaledVector(axe, -120);
      const sol = pose.sol.clone().addScaledVector(axe, -120 * (1 - chute));
      sol.y += 95 * (1 - chute);
      if (chute < 1) {
        lance(1, 1);
        trainer(sol.clone().setY(sol.y + 8), axe.clone().multiplyScalar(-1.2).setY(0.95).normalize(), 13, 90, FEU, 0.75);
      }
      // Le sol brûle dans l'axe de sa chute.
      poserBande(bandes, debut, debut.clone().lerp(vers, chute), 24, FEU, 0.95 * (1 - entre(0.55, 1, p)));
      for (let k = 0; k < 3; k++) etinceler(debut.clone().lerp(vers, 0.35 + k * 0.3), entre(0.1 + k * 0.08, 0.95, p), 13, FEU, VOL.braises);
      const choc = entre(0.3, 1, p);
      if (choc > 0) {
        grandeOnde(vers, choc, 85, FEU);
        jeterDesRochers(vers, choc, 24, 1.5, 0x8a6f4a);
        eclairer(vers, choc, FEU, 2400);
      }
      return { ...pose, sol };
    },

    /** Son ombre ailée grandit au sol sur l'allié qu'il protège, puis la pierre se fend en étoile. */
    Galio({ de, vers, p, part, pose }) {
      if (part) {
        tisser(vers, 15, OR, 0.5 * entre(0, 0.2, p), 1);
        poserMotif(ailes, vers, 14 + 58 * doux(entre(0.25, 1, p)), 0x000000, 0.9 * entre(0.25, 0.5, p));
        onde(de, 1 - entre(0, 0.45, p), 26, PIERRE);
        const saut = entre(0.45, 0.85, p);
        jeterDesRochers(de, saut, 14, 1.1, PIERRE);
        etinceler(de, saut, 26, FUMEE, VOL.nuee);
        const sol = pose.sol.clone();
        sol.y += 240 * saut * saut;
        return saut >= 1 ? absent(pose) : { ...pose, sol, taille: pose.taille * (1 + 0.35 * saut) };
      }
      const chute = entre(0, 0.16, p);
      poserMotif(ailes, vers, 72, 0x000000, 0.85 * (1 - entre(0.16, 0.3, p)));
      tisser(vers, 15, OR, 0.5 * (1 - entre(0.16, 0.7, p)), 1);
      const choc = entre(0.16, 1, p);
      if (choc > 0) {
        poserMotif(etoiles, vers, 46 * Math.min(1, choc * 7), OR, 1 - entre(0.55, 1, choc), 0.4);
        jeterDesRochers(vers, choc, 34, 3.4, PIERRE);
        etinceler(vers, choc, 44, FUMEE, VOL.nuee);
        grandeOnde(vers, choc, 95, PIERRE);
        eclairer(vers, choc, OR, 2600);
      }
      const sol = pose.sol.clone();
      sol.y += 200 * (1 - chute * chute);
      return { ...pose, sol, taille: pose.taille * (1 + 0.5 * (1 - entre(0.16, 0.4, p))) };
    },

    /** Un œil s'ouvre au-dessus de chaque ennemi, les cartes se referment sur lui et se rouvrent ailleurs. */
    TwistedFate({ de, vers, p, part, pose, ennemis }) {
      const ferme = part ? doux(entre(0.45, 0.92, p)) : 1 - doux(entre(0.05, 0.5, p));
      const force = part ? entre(0.1, 0.35, p) : 1 - entre(0.6, 0.95, p);
      if (part)
        for (const ennemi of ennemis.slice(0, 5)) {
          const oeil = p > 0.02 ? yeux?.prendre(ennemi.sol) : null;
          if (!oeil) continue;
          oeil.position.y += ennemi.taille * 1.75;
          oeil.quaternion.copy(camera.quaternion);
          // Il s'ouvre, puis cligne avant le départ.
          oeil.scale.set(ennemi.taille * 1.15, ennemi.taille * 1.15 * Math.max(0.05, entre(0, 0.2, p) * (1 - entre(0.93, 1, p))), 1);
          oeil.material.color.setHex(0xd58bff).multiplyScalar(1.8);
          oeil.material.opacity = 1;
        }
      const ici = part ? de : vers;
      for (let k = 0; k < 9; k++) {
        const carte = force > 0 ? cartes?.prendre(ici) : null;
        if (!carte) continue;
        const angle = (k / 9) * TOUR + (part ? p * p * 9 : -p * 5);
        const rayon = 3 + 19 * (1 - ferme);
        carte.position.add(new THREE.Vector3(Math.cos(angle) * rayon, 9 + 3 * Math.sin(k * 2 + p * 9) + (part ? 0 : 26 * entre(0.5, 1, p)), Math.sin(angle) * rayon));
        carte.rotation.set(0, -angle + Math.PI / 2 + ferme * 1.2, 0.12);
        carte.scale.set(8 * force, 12 * force, 1);
      }
      onde(ici, part ? 1 - p : p, 26, OR, 0.7);
      etinceler(ici, part ? entre(0.8, 1, p) * 0.5 : p, 22, OR, part ? VOL.tourbillon : VOL.gerbe);
      return { ...pose, taille: pose.taille * Math.max(0.01, part ? 1 - entre(0.8, 0.95, p) : entre(0.05, 0.2, p)) };
    },

    /** Deux cercles de runes s'ouvrent, il s'enfonce dans l'un et sort de l'autre. */
    Ryze({ de, vers, p, part, pose }) {
      const lieux: [THREE.Vector3, number][] = part ? [[de, entre(0, 0.5, p)], [vers, entre(0.25, 0.8, p)]] : [[vers, 1 - entre(0.55, 1, p)]];
      for (const [lieu, force] of lieux) {
        if (force <= 0) continue;
        const tour = (part ? p : p + 1) * 1.6;
        poserMotif(runes, lieu, 36 * doux(force), RUNE, force, tour);
        poserMotif(runes, lieu, 18 * doux(force), 0x4fd0ff, force * 0.8, -tour * 1.7);
        // Le puits de lumière du portail.
        for (let k = 0; k < 3; k++) enrouler(lieu, ((part ? p : p + 1) * 1.4 + k / 3) % 1, RUNE, { tours: 1.3, rayon: 12, hauteur: 16 + 14 * force, largeur: 3, phase: k * 2.1 });
      }
      if (part) dresser(de, 1 - entre(0.7, 1, p) * 0.7, 13, 60, RUNE);
      else dresser(vers, entre(0, 0.8, p), 13, 90, RUNE);
      const presence = part ? 1 - entre(0.72, 1, p) : entre(0, 0.25, p);
      const sol = pose.sol.clone();
      sol.y -= 16 * (1 - presence);
      return { ...pose, sol, taille: pose.taille * Math.max(0.01, presence) };
    },

    /** Son dôme se tisse sur l'allié, un lien les unit, et il arrive au milieu de ses lames. */
    Shen({ de, vers, p, part, pose }) {
      if (part) {
        tisser(vers, 24, ESPRIT, 0.95, 0.05 + 0.95 * entre(0, 0.6, p));
        poserBande(bandes, de, de.clone().lerp(vers, doux(entre(0.1, 0.55, p))), 2.6 + 1.2 * Math.sin(p * 40), ESPRIT, 0.8);
        for (let k = 0; k < 3; k++) onde(de, (p * 2 + k / 3) % 1, 20, ESPRIT, 0.5);
        for (let k = 0; k < 4; k++) planter(de, (k / 4) * TOUR + p * 3, 0.08, 9 * entre(0, 0.4, p), ESPRIT, 0.8);
        return { ...pose, taille: pose.taille * (1 - 0.99 * entre(0.88, 1, p)) };
      }
      tisser(vers, 24 + 10 * entre(0.4, 1, p), ESPRIT, 0.95 * (1 - entre(0.4, 0.9, p)));
      poserBande(bandes, de.clone().lerp(vers, entre(0, 0.3, p)), vers, 3, ESPRIT, 0.8 * (1 - entre(0.1, 0.35, p)));
      // Neuf lames jaillissent du sol en éventail.
      const jet = entre(0.04, 0.24, p);
      for (let k = 0; k < 9; k++) {
        const angle = (k / 9) * TOUR;
        planter(vers.clone().add(new THREE.Vector3(Math.cos(angle) * 15 * jet, 0, -Math.sin(angle) * 15 * jet)), angle, -0.5 * jet, 15 * Math.sin(jet * 1.7), ESPRIT, 1 - entre(0.5, 0.95, p));
      }
      onde(vers, entre(0.04, 0.8, p), 48, ESPRIT);
      eclairer(vers, entre(0.04, 1, p), ESPRIT, 1600);
      return { ...pose, taille: pose.taille * Math.max(0.01, entre(0, 0.08, p)) };
    },

    /** La carte s'éteint, puis il fond sur sa proie en laissant une traînée d'ombre. */
    Nocturne({ de, vers, p, part, pose }) {
      if (part) {
        for (let k = 0; k < 4; k++) enrouler(de, entre(0.1 + k * 0.06, 1, p), TENEBRE, { tours: 0.5, rayon: 17, hauteur: 32, largeur: 4, phase: (k / 4) * TOUR });
        etinceler(de, p, 24, OMBRE, VOL.nuee);
        return pose;
      }
      const q = doux(entre(0.04, 0.42, p));
      const sol = pose.sol.clone().add(de.clone().sub(vers).setY(0).multiplyScalar(1 - q));
      sol.y += 7 * Math.sin(Math.PI * q);
      const queue = de.clone().lerp(vers, entre(0.35, 0.95, p));
      const tete = de.clone().lerp(vers, q);
      poserBande(ombres, queue, tete, 38, 0x060210, 1 * (1 - entre(0.7, 1, p)));
      for (let k = 0; k < 4; k++) etinceler(queue.clone().lerp(tete, 0.15 + k * 0.25), entre(0.02, 1, p), 15, OMBRE, VOL.nuee);
      // Trois griffures sur la proie.
      const griffe = entre(0.42, 0.6, p);
      for (let k = -1; k <= 1; k++) {
        const place = vers.clone().add(new THREE.Vector3(k * 11 - 12, 2, 10));
        planter(place, 0.5, -0.75, 27 * griffe, 0xb27bff, griffe > 0 ? 1 - entre(0.62, 0.9, p) : 0);
      }
      onde(vers, entre(0.42, 0.95, p), 40, TENEBRE);
      return { ...pose, sol };
    },

    /** Au galop : il rebondit, soulève la poussière et laisse un courant fléché au sol. */
    Kled({ de, vers, p, part, pose }) {
      const sol = pose.sol.clone();
      if (part) {
        const arriere = de.clone().add(de.clone().sub(vers).setY(0).normalize().multiplyScalar(9));
        for (let k = 0; k < 3; k++) etinceler(arriere, (p * 2 + k / 3) % 1, 26, GRANDE_FUMEE, VOL.nuee);
        sol.y += 5 * Math.abs(Math.sin(p * 14)) * p;
        return { ...pose, sol };
      }
      const q = entre(0, 0.55, p) ** 1.3;
      sol.add(de.clone().sub(vers).setY(0).multiplyScalar(1 - q));
      sol.y += q < 1 ? 9 * Math.abs(Math.sin(q * 22)) : 0;
      const tete = de.clone().lerp(vers, q);
      poserBande(chevrons, de, tete, 32, POUSSIERE, 1 * (1 - entre(0.7, 1, p)));
      if (q < 1) for (let k = 0; k < 4; k++) etinceler(de.clone().lerp(vers, Math.max(0, q - 0.09 * k)), 0.25 + 0.15 * k, 32, GRANDE_FUMEE, VOL.nuee);
      onde(vers, entre(0.55, 1, p), 62, POUSSIERE);
      etinceler(vers, entre(0.55, 1, p), 40, GRANDE_FUMEE, VOL.nuee);
      jeterDesRochers(vers, entre(0.55, 1, p), 26, 1.6, POUSSIERE);
      return { ...pose, sol };
    },

    /** Un mur de roche surgit en vague ; elle le surfe jusqu'au bout, puis il s'effondre par son début. */
    Taliyah({ de, vers, p, part, pose }) {
      const sol = pose.sol.clone();
      if (part) {
        // Les pierres se lèvent et tournent autour d'elle.
        aligner(de, de, ARGILE, (_, i, b) => {
          const angle = (i / 14) * TOUR + p * 7;
          b.position.add(new THREE.Vector3(Math.cos(angle) * 15, 2 + 14 * p * alea[i]!, Math.sin(angle) * 15));
          b.scale.setScalar(i < 14 ? 3.6 * entre(0, 0.3, p) * (0.6 + alea[i]!) : 0);
        });
        onde(de, 1 - p, 22, ARGILE);
        sol.y += 6 * entre(0.6, 1, p);
        return { ...pose, sol };
      }
      const q = doux(entre(0, 0.6, p));
      const fin = entre(0.7, 1, p) * 1.2;
      const travers = new THREE.Vector3(vers.z - de.z, 0, de.x - vers.x).normalize();
      aligner(de, vers, ARGILE, (u, i, b) => {
        const leve = entre(u - 0.02, u + 0.05, q + 0.05) * (1 - entre(u, u + 0.2, fin));
        b.position.addScaledVector(travers, (alea[i]! - 0.5) * 9).y += -11 + 14 * leve + (q < 1 ? 9 * Math.exp(-(((u - q) * 16) ** 2)) : 0);
        b.scale.set(6.6, 10 + 7 * alea[i]!, 6.6).multiplyScalar(leve > 0 ? 1 : 0);
      });
      const sommet = 21 * (1 - entre(0.6, 0.72, p));
      sol.add(de.clone().sub(vers).setY(0).multiplyScalar(1 - q)).y += sommet;
      if (q < 1) etinceler(de.clone().lerp(vers, q), 0.4, 34, GRANDE_FUMEE, VOL.nuee);
      onde(vers, entre(0.6, 1, p), 60, ARGILE);
      return { ...pose, sol };
    },

    /** Lent, puis de plus en plus vite : il laboure le sol et finit dans un choc. */
    Sion({ de, vers, p, part, pose }) {
      const sol = pose.sol.clone();
      if (part) {
        sol.x += Math.sin(p * 130) * 0.9 * p;
        for (let k = 0; k < 2; k++) onde(de, (p * 3 + k / 2) % 1, 26, FER, 0.8);
        etinceler(de, p, 15, FER, VOL.braises);
        return { ...pose, sol, taille: pose.taille * (1 + 0.25 * p) };
      }
      const q = entre(0, 0.58, p) ** 2;
      sol.add(de.clone().sub(vers).setY(0).multiplyScalar(1 - q));
      const tete = de.clone().lerp(vers, q);
      const reste = 1 - entre(0.8, 1, p);
      poserBande(ombres, de, tete, 46, 0x1c0f08, 0.95 * reste);
      const travers = new THREE.Vector3(vers.z - de.z, 0, de.x - vers.x).normalize();
      aligner(de, vers, 0x6b4a30, (u, i, b) => {
        b.position.addScaledVector(travers, (i % 2 ? 1 : -1) * (18 + 5 * alea[i]!));
        b.scale.setScalar(u < q ? (2.8 + 3.2 * alea[i]!) * reste : 0);
      });
      if (q < 1) {
        etinceler(tete, 0.35, 36, FER, VOL.gerbe);
        eclairer(tete, 0.3, FER, 900);
      }
      const choc = entre(0.58, 1, p);
      if (choc > 0) {
        for (let k = 0; k < 3; k++) grandeOnde(vers, choc * 1.3 - k * 0.14, 140 - k * 34, FER);
        jeterDesRochers(vers, choc, 52, 4.4, 0x6b4a30);
        etinceler(vers, choc, 60, FER);
        eclairer(vers, choc, FER, 3200);
      }
      return { ...pose, sol, taille: pose.taille * (1.25 - 0.25 * entre(0.7, 1, p)) };
    },

    /** Elle lance sa pierre rouge ; là où elle frappe, elle bondit. */
    Briar({ de, vers, p, part, pose }) {
      const sol = pose.sol.clone();
      if (part) {
        const vol = entre(0.22, 0.72, p);
        const place = de.clone().lerp(vers, vol).setY(9 + de.y * (1 - vol) + vers.y * vol);
        poserBande(bandes, de.clone().lerp(vers, Math.max(0, vol - 0.35)), place, 3.5, SANG, vol > 0 ? 0.95 * (1 - entre(0.72, 0.95, p)) : 0);
        const pierre = vol < 1 ? pierres?.prendre(p < 0.22 ? de.clone().setY(de.y + 4) : place) : null;
        if (pierre) pierre.rotation.set(p * 20, p * 26, 0);
        const marque = entre(0.72, 1, p);
        if (marque > 0) {
          jeterDesCristaux(vers, marque * 0.7, 13, 1, SANG);
          onde(vers, 1 - marque * 0.7, 24, SANG, 2);
        }
        return { ...pose, sol };
      }
      const q = entre(0, 0.42, p) ** 1.2;
      sol.add(de.clone().sub(vers).setY(0).multiplyScalar(1 - q));
      const haut = 62 * 4 * q * (1 - q);
      sol.y += haut;
      const versArriere = de.clone().sub(vers).setY(0).normalize().setY((2 * q - 1) * 0.9).normalize();
      if (q < 1) trainer(sol.clone().setY(sol.y + 7), versArriere, 8, 60, SANG, 0.65);
      const choc = entre(0.42, 1, p);
      if (choc > 0) {
        jeterDesCristaux(vers, choc, 28, 2, SANG);
        etinceler(vers, choc, 34, SANG);
        grandeOnde(vers, choc, 70, SANG);
        eclairer(vers, choc, SANG, 2400);
      } else onde(vers, 0.55, 20, SANG, 1.6);
      return { ...pose, sol };
    },
  };

  return {
    vider: () => reserves.forEach((r) => r.vider()),
    /** Sa pose pendant ce passage, effets compris ; null si ce champion n'a pas de voyage à lui. */
    jouer: (champion: string, passage: Passage) => VOYAGES[champion]?.(passage) ?? null,
    detruire() {
      for (const t of textures) t.dispose();
      // Partagées, elles restent si aucun champion ne s'en est servi.
      for (const f of [auSol, carre, longue]) f.dispose();
    },
  };
}

/** La part de lumière qui reste à la carte pendant qu'un Nocturne ouvre la nuit : 1 hors de cet instant. */
export function lumiereSousParanoia(depuisLeSaut: number, vitesse: number): number {
  const q = (depuisLeSaut / vitesse + NUIT * 0.7) / NUIT;
  return q <= 0 || q >= 1 ? 1 : 1 - 0.85 * Math.min(1, 2.2 * Math.sin(Math.PI * q));
}

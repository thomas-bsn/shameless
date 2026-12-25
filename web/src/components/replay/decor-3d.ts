import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Hauteur } from "@/components/replay/relief";
import { COTE_CARTE, surLaCarte } from "@/lib/replay";
import { BATIMENTS } from "@/lib/replay-effets";

const MILIEU = COTE_CARTE / 2;

interface Reglages {
  fond: number;
  /** Ciel, sol, force. */
  ambiant: [number, number, number];
  soleil: { couleur: number; force: number; place: [number, number, number] };
  /** La force du halo autour de ce qui rayonne. */
  halo: number;
}

export const REGLAGES: Record<"jour" | "nuit", Reglages> = {
  jour: { fond: 0x0a0d11, ambiant: [0xc3d8f2, 0x57492f, 1.9], soleil: { couleur: 0xffdfae, force: 4.2, place: [-330, 250, -150] }, halo: 0.3 },
  nuit: { fond: 0x04050a, ambiant: [0x7f9fe0, 0x0c1020, 0.95], soleil: { couleur: 0x8fb0ff, force: 1.7, place: [280, 330, -260] }, halo: 0.42 },
};

export const COULEURS: Record<string, number> = { blue: 0x4c9aff, red: 0xff5a4f };
export const couleurDe = (side: string | null | undefined) => COULEURS[side ?? ""] ?? 0xe8e4da;

/** Toujours le même hasard : deux lectures montrent la même carte. */
export function creerHasard(graine: number) {
  return () => (graine = (graine * 16807) % 2147483647) / 2147483647;
}

/** Sème des objets là où `garder` le veut. */
export function semer(forme: THREE.BufferGeometry, nombre: number, graine: number, hauteur: Hauteur, garder: (x: number, y: number) => boolean, teintes: [number, number], tailles: [number, number]) {
  const objets = new THREE.InstancedMesh(forme, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), nombre);
  const pose = new THREE.Object3D();
  const [a, b] = teintes.map((t) => new THREE.Color(t)) as [THREE.Color, THREE.Color];
  const hasard = creerHasard(graine);
  let n = 0;
  for (let essai = 0; essai < nombre * 40 && n < nombre; essai++) {
    const [x, y] = [hasard() * COTE_CARTE, hasard() * COTE_CARTE];
    if (!garder(x, y)) continue;
    pose.position.set(x - MILIEU, hauteur(x, y) - 0.8, y - MILIEU);
    pose.rotation.set(0, hasard() * 6, 0);
    pose.scale.setScalar(tailles[0] + hasard() * (tailles[1] - tailles[0]));
    pose.scale.y *= 0.8 + hasard() * 0.5;
    pose.updateMatrix();
    objets.setMatrixAt(n, pose.matrix);
    objets.setColorAt(n++, a.clone().lerp(b, hasard()));
  }
  objets.count = n;
  objets.castShadow = objets.receiveShadow = true;
  return objets;
}

const PIERRE = 0x70737e;

/** Un bâtiment fait de morceaux : quand il tombe, chacun part de son côté. */
export function creerBatiments(hauteur: Hauteur) {
  const roche = new THREE.MeshStandardMaterial({ color: PIERRE, roughness: 0.85, flatShading: true });
  const gravats = new THREE.MeshStandardMaterial({ color: new THREE.Color(PIERRE).multiplyScalar(0.4), roughness: 1, flatShading: true });
  const verre = Object.fromEntries(Object.entries(COULEURS).map(([side, couleur]) => [side, new THREE.MeshStandardMaterial({ color: new THREE.Color(couleur).multiplyScalar(0.35), emissive: side === "blue" ? 0x2f86ff : 0xff3b2e, roughness: 0.25, flatShading: true })]));
  const fusion = (...formes: THREE.BufferGeometry[]) => mergeGeometries(formes.map((f) => (f.index ? f.toNonIndexed() : f)))!;
  const griffes = (n: number, rayon: number, y: number, taille: number) =>
    Array.from({ length: n }, (_, i) => new THREE.ConeGeometry(taille, taille * 4.4, 4).rotateZ(-0.2).translate(rayon, y, 0).rotateY((i / n) * 2 * Math.PI));
  const formes = {
    pied: fusion(new THREE.CylinderGeometry(4.6, 5.8, 2.4, 8).translate(0, 1.2, 0), new THREE.CylinderGeometry(3.6, 4.4, 2, 8).translate(0, 3.2, 0)),
    bas: new THREE.CylinderGeometry(2.6, 3.4, 6.5, 8).translate(0, 7.2, 0),
    milieu: fusion(new THREE.CylinderGeometry(3.1, 3.1, 1, 8).translate(0, 10.6, 0), new THREE.CylinderGeometry(2.3, 2.6, 5, 8).translate(0, 13.4, 0)),
    tete: fusion(new THREE.CylinderGeometry(4.3, 2.4, 2.4, 8).translate(0, 17, 0), ...griffes(4, 3.7, 20.2, 0.95)),
    pointe: new THREE.OctahedronGeometry(2.7).scale(1, 1.65, 1).translate(0, 23.5, 0),
    socle: fusion(new THREE.CylinderGeometry(7, 8.4, 2, 10).translate(0, 1, 0), new THREE.CylinderGeometry(5.4, 6.4, 1.6, 10).translate(0, 2.7, 0)),
    arc: fusion(...griffes(5, 5.6, 6.6, 1.15)),
    coeur: new THREE.OctahedronGeometry(3.9).scale(1, 1.45, 1).translate(0, 10, 0),
    grandSocle: fusion(new THREE.CylinderGeometry(13, 15, 2.6, 12).translate(0, 1.3, 0), new THREE.CylinderGeometry(10, 12, 2.2, 12).translate(0, 3.6, 0)),
    grandArc: fusion(...griffes(6, 10.4, 11, 1.9)),
    grandCoeur: new THREE.OctahedronGeometry(7).scale(1, 1.6, 1).translate(0, 18, 0),
    ruines: fusion(
      new THREE.CylinderGeometry(4.4, 5.8, 1.8, 8).translate(0, 0.9, 0),
      ...Array.from({ length: 7 }, (_, i) => new THREE.DodecahedronGeometry(1 + (i % 3) * 0.6).rotateX(i).translate(Math.cos(i * 2.4) * (3 + (i % 3) * 1.7), 1.5, Math.sin(i * 2.4) * (3 + (i % 3) * 1.7))),
    ),
  };
  const PLANS = {
    tour: [["pied", 0], ["bas", 0], ["milieu", 0], ["tete", 0], ["pointe", 1]],
    inhibiteur: [["socle", 0], ["arc", 0], ["coeur", 1]],
    nexus: [["grandSocle", 0], ["grandArc", 0], ["grandCoeur", 1]],
  } as const;
  const batiments = BATIMENTS.map(({ type, side, x, y }) => {
    const [cx, cy] = surLaCarte(x, y);
    const groupe = new THREE.Group();
    groupe.position.set(cx - MILIEU, hauteur(cx, cy) - 0.4, cy - MILIEU);
    groupe.scale.setScalar(0.95);
    const morceaux = PLANS[type].map(([nom, brillant]) => {
      const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(formes[nom], brillant ? verre[side]! : roche);
      mesh.castShadow = true;
      mesh.receiveShadow = !brillant;
      return { mesh, brillant: brillant === 1 };
    });
    const ruines = new THREE.Mesh(formes.ruines, gravats);
    ruines.castShadow = true;
    groupe.add(...morceaux.map((m) => m.mesh), ruines);
    return { groupe, morceaux, ruines };
  });
  return {
    /** Règle la force des cristaux. */
    briller(force: number) {
      for (const matiere of Object.values(verre)) matiere.emissiveIntensity = force;
    },
    groupes: batiments.map((b) => b.groupe),
    /** `p` va de 0 à 1 pendant le changement ; `temps` fait tourner les cristaux debout. */
    poser(i: number, debout: boolean, p: number, temps: number) {
      const { morceaux, ruines } = batiments[i]!;
      morceaux.forEach(({ mesh, brillant }, k) => {
        mesh.visible = debout || p < 1;
        mesh.scale.setScalar(debout ? p : brillant ? 1 - p : 1);
        const angle = i * 1.7 + k * 2.1;
        const loin = debout ? 0 : p * (3 + k * 5);
        mesh.position.set(Math.cos(angle) * loin, debout ? 0 : -(4 + k * 6) * p * p + 5 * p * (1 - p), Math.sin(angle) * loin);
        mesh.rotation.set(debout ? 0 : p * 0.5 * k, debout && brillant ? temps * 0.7 : 0, debout ? 0 : p * 0.7 * k);
      });
      ruines.visible = !debout;
      ruines.scale.setScalar(debout ? 1 : Math.min(1, p * 1.6));
    },
  };
}

/** Une réserve d'objets réutilisés d'une image à l'autre. */
export function creerReserve<T extends THREE.Object3D>(taille: number, scene: THREE.Scene, creer: () => T) {
  const objets = Array.from({ length: taille }, creer);
  scene.add(...objets);
  let pris = 0;
  return {
    vider() {
      pris = 0;
      for (const o of objets) o.visible = false;
    },
    prendre(place: THREE.Vector3): T | null {
      const objet = objets[pris];
      if (!objet) return null;
      pris++;
      objet.visible = true;
      objet.position.copy(place);
      return objet;
    },
  };
}

/** Une colonne de lumière qui s'éteint vers le haut. */
export const creerColonne = () =>
  new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { force: { value: 1 }, couleur: { value: new THREE.Color() } },
      vertexShader: "varying float h, face; void main() { h = position.y; face = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 couleur; uniform float force; varying float h, face; void main() { gl_FragColor = vec4(couleur, 1.5 * force * pow(1.0 - h, 2.2) * face * face);\n#include <colorspace_fragment>\n }",
    }),
  );

export function creerDisque(interieur: number, additif: boolean) {
  const disque = new THREE.Mesh(new THREE.RingGeometry(interieur, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending }));
  // Au-dessus de la rivière, elle aussi transparente.
  disque.renderOrder = 1;
  return disque;
}

/** Une lueur posée au sol, qui s'éteint vers son bord. */
export function creerLueur() {
  const toile = document.createElement("canvas");
  toile.width = toile.height = 64;
  const c = toile.getContext("2d")!;
  const rond = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  rond.addColorStop(0, "#fff");
  rond.addColorStop(0.4, "#555");
  rond.addColorStop(1, "#000");
  c.fillStyle = rond;
  c.fillRect(0, 0, 64, 64);
  return new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(toile), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}

/** Le rendu commun : le monde, son halo, puis les pions. Il baisse sa qualité tout seul si la machine peine. */
export function creerRenduFinal(rendu: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, pions: THREE.Scene) {
  const lueurs = new UnrealBloomPass(new THREE.Vector2(1, 1), REGLAGES.nuit.halo, 0.55, 0.95);
  // Le monde, puis son halo, puis les pions par-dessus, toujours nets.
  const cible = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const chaine = new EffectComposer(rendu, cible);
  chaine.addPass(new RenderPass(scene, camera));
  chaine.addPass(lueurs);
  const devant = new RenderPass(pions, camera);
  devant.clear = false;
  devant.clearDepth = true;
  chaine.addPass(devant);
  chaine.addPass(new OutputPass());

  let repli = false;
  let lents = 0;
  let mesurees = 0;
  return {
    lueurs,
    rendre(ecoule: number) {
      if (!repli) chaine.render(ecoule / 1000);
      else {
        rendu.autoClear = true;
        rendu.render(scene, camera);
        rendu.autoClear = false;
        rendu.clearDepth();
        rendu.render(pions, camera);
      }
      // Si la machine peine, on perd d'abord en finesse, puis le halo.
      if (ecoule <= 0 || ecoule >= 100) return;
      if (++mesurees < 40) return;
      lents = lents * 0.96 + ecoule * 0.04;
      if (mesurees < 140 || lents < 23) return;
      [mesurees, lents] = [0, 0];
      if (rendu.getPixelRatio() > 1) {
        rendu.setPixelRatio(1);
        chaine.setPixelRatio(1);
      } else repli = true;
    },
    redimensionner(l: number, h: number) {
      chaine.setPixelRatio(rendu.getPixelRatio());
      chaine.setSize(l, h);
    },
    detruire() {
      for (const passe of chaine.passes) passe.dispose();
      chaine.dispose();
    },
  };
}

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COULEURS, couleurDe, creerBatiments, creerColonne, creerDisque, creerHasard, creerLueur, creerRenduFinal, creerReserve, REGLAGES, semer } from "@/components/replay/decor-3d";
import { creerEclats, creerEtincelles, creerFissures, creerRuban, type Ruban, VOL } from "@/components/replay/effets-3d";
import { aUnSegment, BUISSONS, CAMPS, FOSSES, MURETS, pres } from "@/components/replay/geographie";
import type { Monde } from "@/components/replay/monde";
import { creerPions, type Pose } from "@/components/replay/pions-3d";
import { type Hauteur, type Relief, TERRAIN } from "@/components/replay/relief";
import { creerBrume, creerEau, creerMasque, creerTerrain, hauteurDe } from "@/components/replay/terrain-3d";
import { creerTrainee } from "@/components/replay/trainee-3d";
import { creerVoyages, lumiereSousParanoia } from "@/components/replay/voyages-3d";
import { reduireLesAnimations } from "@/lib/anime";
import { donneLAme, dragonsA, ELEMENTS } from "@/lib/objectifs";
import type { Lecteur } from "@/lib/lecteur-de-replay";
import type { Regie } from "@/lib/regie";
import { COTE_CARTE, type EvenementDeReplay, type Replay, surLaCarte, type Troncon } from "@/lib/replay";
import { BATIMENTS, chutes, etatDuBatiment, trainee } from "@/lib/replay-effets";
import { type Saut, voyageA } from "@/lib/sauts";
import { LENTE } from "@/lib/use-regie";

const MILIEU = COTE_CARTE / 2;
const VIOLET = 0xa65cff;

/** Ce qu'un élément fait dans la fosse : son vol d'étincelles, ses rubans, ses ondes. */
const DRAGONS: Record<string, { vol: number; rubans: Ruban[]; ondes: number; eclats?: boolean }> = {
  fire: { vol: VOL.braises, rubans: [{ tours: 1.6, rayon: 15, hauteur: 62, largeur: 5 }], ondes: 1 },
  water: { vol: VOL.fontaine, rubans: [{ tours: 1.1, rayon: 17, hauteur: 42, largeur: 6 }], ondes: 4 },
  earth: { vol: VOL.gerbe, rubans: [{ tours: 0.7, rayon: 15, hauteur: 34, largeur: 7 }], ondes: 2, eclats: true },
  air: { vol: VOL.tourbillon, rubans: [0, 2.1, 4.2].map((phase) => ({ tours: 2.4, rayon: 17, hauteur: 58, largeur: 2.4, phase })), ondes: 1 },
  hextech: { vol: VOL.gerbe, rubans: [0, 1.6, 3.1, 4.7].map((phase) => ({ tours: 0.1, rayon: 13, hauteur: 60, largeur: 1.5, casse: 1, phase })), ondes: 2 },
  chemtech: { vol: VOL.nuee, rubans: [{ tours: 1.3, rayon: 15, hauteur: 40, largeur: 5 }], ondes: 1 },
  elder: { vol: VOL.braises, rubans: [0, 3.14].map((phase) => ({ tours: 1.8, rayon: 20, hauteur: 92, largeur: 5, phase })), ondes: 3 },
};
const DRAGON_SIMPLE = { vol: VOL.gerbe, rubans: [{ tours: 1.5, rayon: 15, hauteur: 50, largeur: 5 }], ondes: 2 };

/** Ce qu'on peut régler sans reconstruire la carte. */
export interface ReglagesVifs {
  jour: boolean;
  trainees: boolean;
  teleportations: boolean;
  buissons: boolean;
  noms: boolean;
}

/** Des touffes d'herbes hautes le long de chaque buisson. */
function creerBuissons(hauteur: Hauteur, relief: Relief, etroit: boolean) {
  const brin = (i: number) => {
    const angle = i * 2.4;
    const loin = 0.35 + (i % 3) * 0.35;
    return new THREE.ConeGeometry(0.34, 3.2 + (i % 4) * 0.5, 3)
      .translate(0, 1.6, 0)
      .rotateZ(0.3)
      .rotateY(angle)
      .translate(Math.cos(angle) * loin, 0, -Math.sin(angle) * loin);
  };
  const touffe = mergeGeometries(Array.from({ length: etroit ? 6 : 9 }, (_, i) => brin(i)))!;
  const hasard = creerHasard(11);
  const lieux = BUISSONS.flatMap((b) => {
    const [x1, y1, x2, y2, r] = b;
    const pas = etroit ? 2 : 1.45;
    const lieuxDuBuisson: [number, number][] = [];
    for (let x = Math.min(x1, x2) - r; x <= Math.max(x1, x2) + r; x += pas)
      for (let y = Math.min(y1, y2) - r; y <= Math.max(y1, y2) + r; y += pas) {
        const [px, py] = [x + (hasard() - 0.5) * pas, y + (hasard() - 0.5) * pas];
        if (aUnSegment(px, py, b) < r - 0.6 && relief.part(TERRAIN.mur, px, py) < 0.3) lieuxDuBuisson.push([px, py]);
      }
    return lieuxDuBuisson;
  });
  const touffes = new THREE.InstancedMesh(touffe, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, side: THREE.DoubleSide }), lieux.length);
  const pose = new THREE.Object3D();
  const [a, b] = [0x5f9229, 0xa2c648].map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color];
  lieux.forEach(([x, y], i) => {
    pose.position.set(x - MILIEU, hauteur(x, y) - 0.2, y - MILIEU);
    pose.rotation.y = hasard() * 6;
    pose.scale.setScalar(0.8 + hasard() * 0.4);
    pose.updateMatrix();
    touffes.setMatrixAt(i, pose.matrix);
    touffes.setColorAt(i, a.clone().lerp(b, hasard()));
  });
  touffes.castShadow = touffes.receiveShadow = true;
  return touffes;
}

/** Un cercle de pierres autour de chaque camp de la jungle. */
function creerCamps(hauteur: Hauteur) {
  const pierres = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.9), new THREE.MeshStandardMaterial({ color: 0x8b8474, roughness: 1, flatShading: true }), CAMPS.length * 8);
  const pose = new THREE.Object3D();
  CAMPS.forEach(([x, y], i) => {
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * 2 * Math.PI + i;
      const [px, py] = [x + Math.cos(angle) * 8, y + Math.sin(angle) * 8];
      pose.position.set(px - MILIEU, hauteur(px, py) + 0.1, py - MILIEU);
      pose.rotation.set(k, i, 0);
      pose.scale.set(1, 0.7, 1).multiplyScalar(0.7 + ((k * 7) % 5) * 0.12);
      pose.updateMatrix();
      pierres.setMatrixAt(i * 8 + k, pose.matrix);
    }
  });
  pierres.castShadow = pierres.receiveShadow = true;
  return pierres;
}

/** Les murets des bases, bas et crénelés. */
function creerMurets(hauteur: Hauteur) {
  const blocs = MURETS.flatMap((ligne) =>
    ligne.slice(1).flatMap(([bx, by], i) => {
      const [ax, ay] = ligne[i]!;
      const longueur = Math.hypot(bx - ax, by - ay);
      const n = Math.ceil(longueur / 4.2);
      return Array.from({ length: n }, (_, k) => ({ x: ax + ((bx - ax) * (k + 0.5)) / n, y: ay + ((by - ay) * (k + 0.5)) / n, angle: Math.atan2(by - ay, bx - ax), haut: k % 2 ? 1 : 1.25 }));
    }),
  );
  const murets = new THREE.InstancedMesh(new THREE.BoxGeometry(4.1, 4, 2.8).translate(0, 2, 0), new THREE.MeshStandardMaterial({ color: 0x7d8188, roughness: 0.9, flatShading: true }), blocs.length);
  const pose = new THREE.Object3D();
  blocs.forEach(({ x, y, angle, haut }, i) => {
    pose.position.set(x - MILIEU, hauteur(x, y) - 0.4, y - MILIEU);
    pose.rotation.set(0, -angle, 0);
    pose.scale.set(1, haut, 1);
    pose.updateMatrix();
    murets.setMatrixAt(i, pose.matrix);
  });
  murets.castShadow = murets.receiveShadow = true;
  return murets;
}

const enScene = ([x, y]: readonly [number, number], hauteur: Hauteur) => new THREE.Vector3(x - MILIEU, hauteur(x, y), y - MILIEU);

/** Plus rose que le portail de Ryze. */
const MAUVE = 0xb23cff;

interface OptionsDeFaille {
  rendu: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  relief: Relief;
  replay: Replay;
  pistes: Troncon[][];
  lecteur: Lecteur;
  regie: (t: number) => Regie;
  sauts: Saut[][];
  etroit: boolean;
  salir: () => void;
}

/** La Faille : murs bas, buissons, camps et fosses à leur place, et une animation par objectif. */
export function creerFaille({ rendu, scene, camera, relief, replay, pistes, lecteur, regie, sauts, etroit, salir }: OptionsDeFaille): Monde {
  const hauteur = hauteurDe(relief);
  rendu.toneMapping = THREE.NeutralToneMapping;
  const ciel = new THREE.HemisphereLight();
  const soleil = new THREE.DirectionalLight();
  soleil.castShadow = true;
  soleil.shadow.mapSize.setScalar(etroit ? 1536 : 4096);
  Object.assign(soleil.shadow.camera, { left: -370, right: 370, top: 370, bottom: -370, near: 10, far: 1000 });
  soleil.shadow.bias = -0.0004;
  soleil.shadow.normalBias = 0.4;
  soleil.shadow.radius = 2;
  scene.add(ciel, soleil);

  const masque = creerMasque(relief);
  scene.add(creerTerrain(hauteur, masque, etroit ? 256 : 512, !etroit));
  const batiments = creerBatiments(hauteur);
  const buissons = creerBuissons(hauteur, relief, etroit);
  const eau = creerEau(masque);
  const brume = creerBrume();
  scene.add(...batiments.groupes, buissons, creerCamps(hauteur), creerMurets(hauteur), eau.mesh, brume.mesh);
  const surUnMur = (x: number, y: number) => relief.part(TERRAIN.mur, x, y) > 0.92;
  const arbuste = mergeGeometries([new THREE.ConeGeometry(1.5, 2.2, 6).translate(0, 1.2, 0), new THREE.ConeGeometry(1, 1.8, 6).translate(0, 2.4, 0)])!;
  scene.add(
    semer(arbuste, etroit ? 500 : 1500, 7, hauteur, surUnMur, [0x223a20, 0x4f6530], [0.6, 1.2]),
    semer(new THREE.DodecahedronGeometry(1.5), etroit ? 150 : 420, 23, hauteur, (x, y) => relief.part(TERRAIN.mur, x, y) > 0.5 && !pres(x, y, 9), [0x5b5a52, 0x8a877c], [0.5, 1.2]),
  );

  // Sous chaque bâtiment debout, une lueur de son équipe ; sous un inhibiteur tombé, l'ombre.
  const lueurs = BATIMENTS.map((b, i) => {
    const poser = (couleur: number, taille: number, ombre: boolean) => {
      const disque = creerLueur();
      disque.position.copy(batiments.groupes[i]!.position).y += 0.8;
      disque.scale.setScalar(taille);
      disque.material.color.setHex(couleur);
      if (ombre) {
        // En soustraction, une lueur blanche devient une ombre.
        disque.material.blending = THREE.CustomBlending;
        disque.material.blendEquation = THREE.ReverseSubtractEquation;
        disque.material.blendSrc = THREE.OneFactor;
        disque.material.blendDst = THREE.OneFactor;
        disque.material.depthTest = false;
      }
      scene.add(disque);
      return disque;
    };
    return { lueur: poser(couleurDe(b.side), b.type === "nexus" ? 40 : 26, false), ombre: b.type === "inhibiteur" ? poser(0x2e2e2e, 74, true) : null };
  });
  const fissures = creerReserve(3, scene, creerFissures);

  const pions = creerPions(replay.joueurs, COULEURS, salir);
  const trainees = replay.joueurs.map((j) => creerTrainee(new THREE.Color(couleurDe(j.side)).multiplyScalar(2.2)));
  scene.add(...trainees.map((t) => t.mesh));

  const ondes = creerReserve(40, scene, () => creerDisque(0.9, true));
  const grandesOndes = creerReserve(6, scene, () => creerDisque(0.975, true));
  const etincelles = creerReserve(12, scene, creerEtincelles(etroit ? 60 : 170));
  const colonnes = creerReserve(8, scene, creerColonne);
  const rubans = creerReserve(26, scene, creerRuban);
  const cristaux = creerReserve(6, scene, creerEclats(26, new THREE.OctahedronGeometry(1).scale(0.7, 1.5, 0.7)));
  const rochers = creerReserve(6, scene, creerEclats(26, new THREE.DodecahedronGeometry(1)));
  const tranchants = creerReserve(8, pions.scene, () => new THREE.Mesh(new THREE.PlaneGeometry(1, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false })));
  // Leur nombre ne change jamais : en ajouter une en route recompilerait tout.
  const lampes = [0, 1, 2].map(() => new THREE.PointLight(0xffffff, 0, 190, 1.5));
  scene.add(...lampes);
  const rendu3d = creerRenduFinal(rendu, scene, camera, pions.scene);

  const reglages: ReglagesVifs = { jour: false, trainees: true, teleportations: true, buissons: true, noms: false };
  const base = { ciel: 0, soleil: 0 };
  const eclairer = (jour: boolean) => {
    const { fond, ambiant, soleil: astre, halo } = jour ? REGLAGES.jour : REGLAGES.nuit;
    scene.background = new THREE.Color(fond);
    ciel.color.setHex(ambiant[0]);
    ciel.groundColor.setHex(ambiant[1]);
    base.ciel = ambiant[2] * (jour ? 1 : 1.5);
    soleil.color.setHex(astre.couleur);
    base.soleil = astre.force * (jour ? 0.95 : 1.35);
    soleil.position.set(...astre.place);
    batiments.briller(jour ? 1.1 : 2);
    for (const { lueur } of lueurs) lueur.material.opacity = jour ? 0.12 : 0.42;
    brume.uniforms.nuit.value = Number(!jour);
    eau.uniforms.nuit.value = Number(!jour);
    eau.uniforms.soleil.value.set(...astre.place).normalize();
    rendu3d.lueurs.strength = halo;
    rendu.shadowMap.needsUpdate = true;
  };
  eclairer(false);

  const tombeesA = chutes(replay.evenements);
  const ames = new Set(replay.evenements.filter((e) => donneLAme(replay.evenements, e)));
  let temps = 0;
  let ombre = "";
  let lampe = 1;

  const teinter = (materiau: THREE.MeshBasicMaterial, couleur: number, opacite: number) => {
    materiau.color.setHex(couleur);
    materiau.opacity = opacite;
  };
  const onde = (place: THREE.Vector3, p: number, rayon: number, couleur: number, force = 0.9, reserve = ondes) => {
    if (p < 0 || p >= 1) return;
    const objet = reserve.prendre(place);
    if (!objet) return;
    objet.position.y += 0.8;
    objet.scale.setScalar(rayon * (1 - (1 - p) ** 3));
    teinter(objet.material, couleur, (1 - p) * force);
  };
  const etinceler = (place: THREE.Vector3, p: number, portee: number, couleur: number, vol: number = VOL.gerbe) => {
    if (p < 0 || p >= 1) return;
    const uniforms = etincelles.prendre(place)?.material.uniforms;
    if (!uniforms) return;
    uniforms.p!.value = p;
    uniforms.portee!.value = portee;
    uniforms.vol!.value = vol;
    uniforms.grain!.value = (etroit ? 5 : 8) * rendu.getPixelRatio();
    (uniforms.couleur!.value as THREE.Color).setHex(couleur);
  };
  const eclater = (reserve: typeof cristaux, place: THREE.Vector3, p: number, portee: number, grosseur: number, couleur: number, brille: number) => {
    if (p < 0 || p >= 1) return;
    const objet = reserve.prendre(place);
    if (!objet) return;
    objet.material.color.setHex(couleur);
    objet.material.emissive.setHex(couleur);
    objet.material.emissiveIntensity = brille;
    objet.lancer(p, portee, grosseur);
  };
  const enrouler = (place: THREE.Vector3, p: number, couleur: number, ruban: Ruban) => {
    if (p >= 0 && p < 1) rubans.prendre(place)?.regler(p, couleur, ruban);
  };
  const dresser = (place: THREE.Vector3, p: number, largeur: number, haut: number, couleur: number) => {
    if (p < 0 || p >= 1) return;
    const objet = colonnes.prendre(place);
    if (!objet) return;
    objet.scale.set(largeur * (1 - p * 0.4), haut, largeur * (1 - p * 0.4));
    objet.material.uniforms.force!.value = 0.5 * (1 - p);
    (objet.material.uniforms.couleur!.value as THREE.Color).setHex(couleur);
  };
  const eclairerAction = (place: THREE.Vector3, p: number, couleur: number, force: number) => {
    const objet = p >= 0 && p < 1 ? lampes[lampe] : undefined;
    if (!objet) return;
    lampe++;
    objet.position.copy(place).y += 26;
    objet.color.setHex(couleur);
    objet.intensity = (1 - p) ** 2 * force;
  };

  /** L'esprit du dragon s'élève de sa fosse. Pour l'âme, tous ceux de l'équipe montent ensemble et l'onde traverse la carte. */
  const montrerDragon = (e: EvenementDeReplay, place: THREE.Vector3, p: number) => {
    const { vol, rubans: tours, ondes: n, eclats } = DRAGONS[e.element ?? ""] ?? { ...DRAGON_SIMPLE, eclats: false };
    const couleur = ELEMENTS[e.element ?? ""]?.couleur ?? couleurDe(e.side);
    const ame = ames.has(e);
    for (const ruban of tours) enrouler(place, p, couleur, ame ? { ...ruban, hauteur: ruban.hauteur * 1.7, largeur: ruban.largeur * 1.5 } : ruban);
    for (let k = 0; k < n; k++) onde(place, p * 1.3 - k * 0.14, 54 - k * 7, couleur);
    etinceler(place, p, ame ? 52 : 34, couleur, vol);
    if (eclats) eclater(rochers, place, p * 1.2, 30, 1.8, 0x8a6f4a, 0);
    onde(place, p * 1.2, ame ? 420 : 120, couleurDe(e.side), 0.8, grandesOndes);
    dresser(place, p, ame ? 20 : 9, ame ? 320 : 150, couleur);
    eclairerAction(place, p, couleur, ame ? 5200 : 2400);
    if (!ame) return;
    const freres = dragonsA(replay.evenements, e.side as "blue" | "red", e.t).pris.slice(0, 3);
    freres.forEach((element, k) => enrouler(place, p * 1.15 - 0.08 * (k + 1), ELEMENTS[element ?? ""]?.couleur ?? couleur, { tours: 1.5, rayon: 30, hauteur: 105, largeur: 3.5, phase: k * 2.1 }));
    onde(place, p * 1.2 - 0.2, 420, couleur, 0.7, grandesOndes);
  };

  /** Le Baron, Atakhan et le Héraut : leurs tentacules sortent de la fosse avant l'onde de choc. */
  const montrerMonstre = (e: EvenementDeReplay, place: THREE.Vector3, p: number) => {
    const baron = e.detail !== "herald";
    const n = baron ? 7 : 3;
    for (let k = 0; k < n; k++) enrouler(place, p * 1.25 - (k % 3) * 0.05, VIOLET, { tours: baron ? 0.35 : 0.8, rayon: baron ? 19 : 12, hauteur: baron ? 58 : 34, largeur: baron ? 4 : 5, phase: (k / n) * 2 * Math.PI });
    const choc = (p - 0.28) / 0.72;
    onde(place, choc, baron ? 400 : 150, couleurDe(e.side), 0.9, grandesOndes);
    onde(place, choc - 0.1, baron ? 260 : 90, VIOLET, 0.8, grandesOndes);
    onde(place, p * 1.8, 34, VIOLET);
    etinceler(place, choc, baron ? 62 : 38, VIOLET, baron ? VOL.gerbe : VOL.tourbillon);
    dresser(place, choc, baron ? 15 : 8, baron ? 240 : 110, VIOLET);
    eclairerAction(place, p, VIOLET, baron ? 4600 : 2200);
  };

  const montrer = (e: EvenementDeReplay, cadence: number, taille: number) => {
    const depuis = lecteur.t - e.t;
    // Un objectif prend son temps ; un kill claque.
    const duree = cadence * (e.type === "objectif" && e.detail !== "grubs" ? 2900 : 1300);
    const p = depuis / duree;
    if (p < 0 || p >= 1 || e.x === null || e.y === null || e.type === "batiment") return;
    const place = enScene(surLaCarte(e.x, e.y), hauteur);
    const couleur = couleurDe(e.side);
    if (e.type === "kill") {
      onde(place, p, 34, couleur);
      etinceler(place, p, 26, couleur);
      eclairerAction(place, p, couleur, 650);
      const coup = p < 0.4 ? tranchants.prendre(place) : null;
      if (!coup) return;
      const largeur = 1.7 * taille;
      coup.position.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), largeur * 0.28);
      coup.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.62));
      coup.scale.set(largeur * (1 - (1 - p / 0.4) ** 4), largeur * (1 - p / 0.4), 1);
    } else if (e.detail === "dragon") montrerDragon(e, enScene(FOSSES.dragon, hauteur), p);
    else if (e.detail === "grubs") {
      eclater(cristaux, place, p, 20, 1.5, VIOLET, 1.6);
      etinceler(place, p, 24, VIOLET, VOL.nuee);
      onde(place, p, 30, VIOLET);
      onde(place, p - 0.12, 40, couleur);
      eclairerAction(place, p, VIOLET, 900);
    } else montrerMonstre(e, enScene(FOSSES.baron, hauteur), p);
  };

  const nommes = sauts.map((liste) => liste.filter((s) => s.type === "ultime"));
  /** Quand un Nocturne éteint la carte. */
  const teintes = nommes.flatMap((liste, i) => (replay.joueurs[i]!.championId === "Nocturne" ? liste : []));
  const voyages = creerVoyages(scene, camera, new Set(nommes.flatMap((liste, i) => (liste.length > 0 ? [replay.joueurs[i]!.championId!] : []))), {
    onde,
    grandeOnde: (place, p, rayon, couleur) => onde(place, p, rayon, couleur, 0.9, grandesOndes),
    // À zéro, le geste n'a pas commencé.
    etinceler: (place, p, ...reste) => p > 0 && etinceler(place, p, ...reste),
    jeterDesRochers: (place, p, portee, grosseur, couleur) => p > 0 && eclater(rochers, place, p, portee, grosseur, couleur, 0),
    jeterDesCristaux: (place, p, portee, grosseur, couleur) => p > 0 && eclater(cristaux, place, p, portee, grosseur, couleur, 1.4),
    enrouler,
    dresser,
    eclairer: eclairerAction,
  });

  /** Un pion qui part ou arrive sans marcher : chaque façon de voyager a son geste. La Téléportation est violette, le reste prend la couleur de l'équipe. */
  const voyager = (pose: Pose | null, i: number, cadence: number, poses: (Pose | null)[]): Pose | null => {
    const voyage = pose && pose.chute === 0 && reglages.teleportations && sauts[i] ? voyageA(sauts[i], lecteur.t, cadence) : null;
    if (!pose || !voyage) return pose;
    const { saut, phase, p } = voyage;
    const part = phase === "depart";
    const couleur = saut.type === "teleportation" ? MAUVE : couleurDe(replay.joueurs[i]!.side);
    const vers = enScene(surLaCarte(saut.vers.x, saut.vers.y), hauteur);
    const ici = part ? enScene(surLaCarte(saut.de!.x, saut.de!.y), hauteur) : vers;
    if (reduireLesAnimations()) {
      onde(ici, p, 18, couleur, 0.6);
      return pose;
    }
    const joueur = replay.joueurs[i]!;
    // En accéléré, on n'aurait pas le temps de lire le geste : seuls les cercles et l'absence du pion restent.
    if (saut.type === "ultime" && cadence < 20) {
      const ennemis = poses.filter((autre, k): autre is Pose => !!autre && autre.chute === 0 && replay.joueurs[k]!.side !== joueur.side);
      const de = enScene(surLaCarte(saut.de!.x, saut.de!.y), hauteur);
      return voyages.jouer(joueur.championId!, { de, vers, p, part, pose, ennemis }) ?? pose;
    }
    /** Le pion disparaît à la fin du départ et reparaît au début de l'arrivée. */
    const presence = part ? 1 - Math.max(0, (p - 0.7) / 0.3) ** 2 : Math.min(1, p * 4);
    const sol = pose.sol.clone();
    const rubansAutour = (n: number, ruban: Ruban) => {
      for (let k = 0; k < n; k++) enrouler(ici, part ? p : p * 1.3, couleur, { ...ruban, phase: (k / n) * 2 * Math.PI });
    };
    /** Un cercle qui se resserre au départ et s'ouvre à l'arrivée. */
    const cercle = (rayon: number, n: number) => {
      for (let k = 0; k < n; k++) {
        const q = part ? 1 - ((p * n + k / n) % 1) : p * 1.4 - k * 0.14;
        if (part) onde(ici, Math.min(0.98, q), rayon, couleur, 0.9 * q + 0.5);
        else onde(ici, q, rayon * 1.5, couleur);
      }
    };
    /** Où il va tomber se voit avant qu'il n'arrive. */
    const viser = (rayon: number) => part && onde(vers, (p * 3) % 1, rayon, couleur);
    const choc = (q: number, rayon: number) => {
      onde(vers, q, rayon, couleur, 0.9, grandesOndes);
      etinceler(vers, q, rayon * 0.6, couleur);
      eclairerAction(vers, q, couleur, 1800);
    };
    switch (saut.type) {
      case "reapparition":
      case "rappel":
        rubansAutour(2, { tours: 1.4, rayon: 8, hauteur: 18, largeur: 1.4 });
        onde(ici, p, 17, couleur, 0.7);
        break;
      case "teleportation":
        cercle(24, 3);
        viser(26);
        rubansAutour(3, { tours: 1.2, rayon: 11, hauteur: 60, largeur: 2.6 });
        dresser(ici, part ? 1 - p : p, 8, 190, couleur);
        etinceler(ici, p, 26, couleur, VOL.tourbillon);
        if (!part) choc(p, 80);
        break;
      default:
        cercle(18, 1);
        etinceler(ici, p, 14, couleur);
    }
    return { ...pose, sol, taille: pose.taille * Math.max(0.01, presence) };
  };

  /** Une tourelle se fissure et tremble, puis tombe ; le cristal d'un inhibiteur éclate d'un coup. */
  const poserBatiment = (groupe: THREE.Group, i: number, cadence: number) => {
    const { type, side } = BATIMENTS[i]!;
    const { debout, depuis } = etatDuBatiment(BATIMENTS[i]!, tombeesA[i]!, lecteur.t);
    const p = depuis === null ? 1 : Math.min(1, depuis / (cadence * 1900));
    const tour = type === "tour" && !debout;
    const chute = tour ? Math.max(0, (p - 0.32) / 0.68) : p;
    batiments.poser(i, debout, tour ? chute : Math.min(1, p * 1.5), temps + i);
    const { place, base } = attaches[i]!;
    groupe.position.copy(base);
    if (tour && p < 0.32) {
      groupe.position.x += Math.sin(p * 190) * 0.45;
      const lignes = fissures.prendre(place);
      if (lignes) {
        lignes.scale.setScalar(0.95);
        lignes.material.opacity = Math.min(1, p * 6);
      }
    } else if (tour && p < 1) {
      eclater(rochers, place, chute, 15, 1.5, 0x8d8a84, 0);
      etinceler(place, chute, 26, 0xb8ab96, VOL.nuee);
      onde(place, chute, 40, 0xd8d2c4, 0.7);
    } else if (type === "inhibiteur" && p < 1) {
      if (!debout) {
        eclater(cristaux, place, p, 34, 2, couleurDe(side), 2);
        etinceler(place, p, 36, couleurDe(side));
        onde(place, p, 130, couleurDe(side), 0.9, grandesOndes);
      } else onde(place, p, 40, couleurDe(side));
      eclairerAction(place, p, couleurDe(side), debout ? 700 : 2600);
    }
    const { lueur, ombre: voile } = lueurs[i]!;
    lueur.visible = debout;
    if (voile) voile.visible = !debout;
    return p < 1 ? p.toFixed(2) : debout ? "1" : "0";
  };
  const attaches = batiments.groupes.map((g) => ({ base: g.position.clone(), place: g.position.clone() }));

  return {
    hauteur,
    ecart: 0.98,
    regler(nouveaux) {
      if (nouveaux.jour !== reglages.jour) eclairer(nouveaux.jour);
      Object.assign(reglages, nouveaux);
      if (buissons.visible !== nouveaux.buissons) rendu.shadowMap.needsUpdate = true;
      buissons.visible = nouveaux.buissons;
      pions.montrerNoms(nouveaux.noms);
      salir();
    },
    animer(poses: (Pose | null)[], azimut: number, ecoule: number) {
      // Au ralenti, les effets durent plus longtemps eux aussi : leur durée se compte à la vitesse d'une action.
      const cadence = Math.max(LENTE, lecteur.vitesse);
      const { t } = lecteur;
      if (!reduireLesAnimations()) temps += ecoule / 1000;
      eau.uniforms.temps.value = temps;
      brume.uniforms.temps.value = temps;
      for (const reserve of [ondes, grandesOndes, etincelles, colonnes, rubans, cristaux, rochers, tranchants, fissures, voyages]) reserve.vider();
      lampe = 1;
      for (const l of lampes) l.intensity = 0;

      const nuit = teintes.reduce((s, { t: saut }) => s * lumiereSousParanoia(t - saut, lecteur.vitesse), 1);
      const voile = reglages.teleportations && lecteur.enLecture && lecteur.vitesse < 20 && !reduireLesAnimations() ? nuit : 1;
      ciel.intensity = base.ciel * voile;
      soleil.intensity = base.soleil * voile;
      pions.poser(poses.map((pose, i) => voyager(pose, i, cadence, poses)), camera, azimut);
      const avecTrainees = reglages.trainees && !reduireLesAnimations();
      trainees.forEach((trace, i) => trace.poser(avecTrainees && poses[i]?.chute === 0 ? trainee(pistes[i]!, t, 9000 + cadence * 250) : [], hauteur));
      const taille = poses.find((pose) => pose)?.taille ?? 20;
      for (const e of replay.evenements) montrer(e, cadence, taille);
      const etats = batiments.groupes.map((groupe, i) => poserBatiment(groupe, i, cadence)).join();

      const action = regie(t).principale;
      if (action?.centre) {
        // Le projecteur du combat : blanc tant qu'il se joue, puis à la couleur du camp qui l'emporte.
        const projecteur = lampes[0]!;
        projecteur.position.copy(enScene(surLaCarte(action.centre.x, action.centre.y), hauteur)).y += 58;
        projecteur.intensity = (reglages.jour ? 350 : 1300) * Math.min(1, Math.max(0, (t - action.de + 9000) / 6000));
        projecteur.color.setHex(t > action.a ? couleurDe(action.side) : 0xffe6c4);
      }
      if (etats !== ombre) {
        ombre = etats;
        rendu.shadowMap.needsUpdate = true;
      }
    },
    rendre: rendu3d.rendre,
    redimensionner: rendu3d.redimensionner,
    detruire() {
      pions.detruire();
      masque.dispose();
      voyages.detruire();
      soleil.dispose();
      for (const l of lampes) l.dispose();
      rendu3d.detruire();
    },
  };
}

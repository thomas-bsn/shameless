import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { creerFaille } from "@/components/replay/faille-3d";
import type { Pose } from "@/components/replay/pions-3d";
import { chargerRelief } from "@/components/replay/relief";
import { reduireLesAnimations } from "@/lib/anime";
import type { Lecteur } from "@/lib/lecteur-de-replay";
import type { Regie } from "@/lib/regie";
import { COTE_CARTE, ecarter, type Place, placeA, type Replay, surLaCarte, type Troncon } from "@/lib/replay";
import type { Saut } from "@/lib/sauts";
import { changementA } from "@/lib/replay-effets";

/** La caméra : le point visé (sur la carte, 0 à 512), la distance, l'angle autour et la hauteur, en radians. */
export interface Vue {
  x: number;
  y: number;
  distance: number;
  azimut: number;
  elevation: number;
}

const MILIEU = COTE_CARTE / 2;
const ELEVATION = 0.96;
interface OptionsDeScene {
  conteneur: HTMLElement;
  replay: Replay;
  pistes: Troncon[][];
  lecteur: Lecteur;
  /** Ce que montre la régie : une lumière éclaire l'action en cours. */
  regie: (t: number) => Regie;
  /** Les sauts de chaque joueur, dans l'ordre de `replay.joueurs`. */
  sauts: Saut[][];
  /** Le joueur vient de prendre la caméra en main. */
  surPriseEnMain: () => void;
  /** Le contexte WebGL est perdu : il faut passer à la carte 2D. */
  surPerte: () => void;
  /** Vrai si on n'en veut plus : le relief a mis trop longtemps à se construire. */
  annule: () => boolean;
}
export type Scene3D = NonNullable<Awaited<ReturnType<typeof creerScene>>>;

/** La Faille en 3D. Elle ne dessine que quand quelque chose bouge. Lève une erreur si WebGL manque. */
export async function creerScene({ conteneur, replay, pistes, lecteur, regie, sauts, surPriseEnMain, surPerte, annule }: OptionsDeScene) {
  const etroit = conteneur.clientWidth < 640;
  const relief = await chargerRelief();
  if (annule()) return null;
  const rendu = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio, etroit ? 1.5 : 2));
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = THREE.PCFShadowMap;
  // Les ombres ne sont recalculées que quand un bâtiment change.
  rendu.shadowMap.autoUpdate = false;
  rendu.shadowMap.needsUpdate = true;
  const toile = rendu.domElement;
  toile.className = "block size-full";
  toile.setAttribute("aria-hidden", "true");
  conteneur.prepend(toile);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 5, 4000);
  const monde = creerFaille({ rendu, scene, camera, relief, replay, pistes, lecteur, regie, sauts, etroit, salir: () => salir() });
  const commandes = new OrbitControls(camera, toile);
  commandes.minPolarAngle = 0.12;
  commandes.maxPolarAngle = 1.3;
  commandes.minDistance = 130;
  commandes.maxDistance = 2200;
  commandes.zoomToCursor = false;
  commandes.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  // Un glissé vertical au doigt reste à la page ; horizontal, il tourne la carte.
  toile.style.touchAction = "pan-y";
  // La molette seule fait défiler la page ; avec Ctrl, ou en pinçant, elle zoome.
  const filtrerMolette = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  };
  conteneur.addEventListener("wheel", filtrerMolette, { capture: true });

  const direction = (v: Vue) => new THREE.Vector3(Math.sin(v.azimut) * Math.cos(v.elevation), Math.sin(v.elevation), Math.cos(v.azimut) * Math.cos(v.elevation));
  const placer = (v: Vue) => {
    commandes.target.set(v.x - MILIEU, 0, v.y - MILIEU);
    camera.position.copy(commandes.target).addScaledVector(direction(v), v.distance);
    camera.lookAt(commandes.target);
    camera.updateMatrixWorld();
  };
  const lireVue = (): Vue => {
    const d = camera.position.clone().sub(commandes.target);
    const distance = d.length();
    return { x: commandes.target.x + MILIEU, y: commandes.target.z + MILIEU, distance, azimut: Math.atan2(d.x, d.z), elevation: Math.asin(d.y / distance) };
  };

  /** La plus petite distance d'où l'on voit toute la carte. */
  const vueDeDepart = (): Vue => {
    const vue: Vue = { x: MILIEU, y: MILIEU + 6, distance: 400, azimut: 0, elevation: ELEVATION };
    const bords = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * 2 * Math.PI;
      const etendue = Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)));
      return new THREE.Vector3((Math.sin(a) / etendue) * 250, 0, (Math.cos(a) / etendue) * 250);
    });
    for (; vue.distance < 2200; vue.distance *= 1.03) {
      placer(vue);
      if (bords.every((b) => {
        const p = b.clone().project(camera);
        return Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.97;
      })) break;
    }
    return vue;
  };

  let but: Vue | null = null;
  let image = 0;
  let avant = 0;
  let derniere = 0;
  let visible = true;
  let detruite = false;
  let repere: number | null = null;
  const salir = () => {
    if (!image && visible && !detruite) image = requestAnimationFrame(dessiner);
  };

  /** Où dessiner chaque pion sur la carte : les vivants sont écartés tels que la caméra les voit, puis ramenés au sol. */
  const etaler = (places: (Place | null)[], cote: number): ([number, number] | null)[] => {
    const { azimut, elevation } = lireVue();
    const [cos, sin, ecrase] = [Math.cos(azimut), Math.sin(azimut), Math.sin(elevation)];
    const vivants = places.flatMap((p, i) => (p && !p.mort ? [i] : []));
    const vus = ecarter(
      vivants.map((i): [number, number] => {
        const [x, y] = surLaCarte(places[i]!.x, places[i]!.y);
        return [x * cos - y * sin, (x * sin + y * cos) * ecrase];
      }),
      cote * monde.ecart,
    );
    return places.map((place, i) => {
      if (!place) return null;
      if (place.mort) return surLaCarte(place.x, place.y);
      const [u, v] = vus[vivants.indexOf(i)]!;
      return [u * cos + (v / ecrase) * sin, -u * sin + (v / ecrase) * cos];
    });
  };

  /** Les pions, avec leur chute et leur retour. */
  const poserPions = (places: (Place | null)[], cote: number): (Pose | null)[] => {
    const lieux = etaler(places, cote);
    const cadence = Math.max(4, lecteur.vitesse);
    return places.map((place, i) => {
      if (!place) return null;
      const [x, y] = lieux[i]!;
      const suivi = repere === replay.joueurs[i]!.joueur;
      const change = changementA(pistes[i]!, lecteur.t);
      const p = change ? Math.min(1, change.depuis / (cadence * 450)) : 1;
      return {
        sol: new THREE.Vector3(x - MILIEU, monde.hauteur(x, y), y - MILIEU),
        taille: cote * (suivi ? 1.3 : 1) * (change?.type === "retour" ? 0.2 + 0.8 * p : 1),
        opacite: repere === null || suivi ? 1 : 0.35,
        chute: place.mort ? Math.max(0.001, p * p) : 0,
      };
    });
  };

  function dessiner(maintenant: number) {
    image = 0;
    if (detruite) return;
    const ecoule = Math.min(100, maintenant - (avant || maintenant));
    avant = maintenant;
    if (but) {
      const v = lireVue();
      const part = reduireLesAnimations() ? 1 : 1 - Math.exp(-ecoule / 330);
      const tour = Math.atan2(Math.sin(but.azimut - v.azimut), Math.cos(but.azimut - v.azimut));
      const reste = Math.abs(but.x - v.x) + Math.abs(but.y - v.y) + Math.abs(but.distance - v.distance) + 100 * (Math.abs(tour) + Math.abs(but.elevation - v.elevation));
      placer({
        x: v.x + (but.x - v.x) * part,
        y: v.y + (but.y - v.y) * part,
        distance: v.distance * (but.distance / v.distance) ** part,
        azimut: v.azimut + tour * part,
        elevation: v.elevation + (but.elevation - v.elevation) * part,
      });
      if (reste < 0.3) but = null;
      salir();
    }
    // Combien d'unités de la carte tiennent dans un pixel, au centre de l'écran.
    const unite = (2 * camera.position.distanceTo(commandes.target) * Math.tan((camera.fov * Math.PI) / 360)) / (conteneur.clientHeight || 1);
    // À l'écran, un pion garde une taille lisible, de près comme de loin.
    const cote = Math.min(etroit ? 46 : 62, Math.max(etroit ? 26 : 36, 24 / unite)) * unite;
    const places = pistes.map((piste) => placeA(piste, lecteur.t));
    const depuis = derniere ? maintenant - derniere : 0;
    derniere = maintenant;
    monde.animer(poserPions(places, cote), lireVue().azimut, Math.min(100, depuis));
    monde.rendre(depuis);
    if (!image) avant = 0;
  }

  const prendreEnMain = () => {
    but = null;
    surPriseEnMain();
  };
  const bouger = () => {
    // On ne perd pas la carte de vue en la déplaçant.
    commandes.target.clamp(new THREE.Vector3(-MILIEU, 0, -MILIEU), new THREE.Vector3(MILIEU, 0, MILIEU));
    salir();
  };
  commandes.addEventListener("start", prendreEnMain);
  commandes.addEventListener("change", bouger);

  let depart: Vue;
  const mesurer = () => {
    const { clientWidth: l, clientHeight: h } = conteneur;
    if (!l || !h) return;
    const vue = lireVue();
    const auDepart = !depart || (Math.abs(vue.distance - depart.distance) < 1 && Math.abs(vue.azimut) < 0.01);
    rendu.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    monde.redimensionner(l, h);
    depart = vueDeDepart();
    placer(auDepart ? depart : vue);
    // Redessiner tout de suite : changer la taille efface la toile.
    cancelAnimationFrame(image);
    dessiner(performance.now());
  };
  const tailles = new ResizeObserver(mesurer);
  tailles.observe(conteneur);
  const vues = new IntersectionObserver(([entree]) => {
    visible = entree!.isIntersecting;
    salir();
  });
  vues.observe(conteneur);
  const perdre = (e: Event) => {
    e.preventDefault();
    if (!detruite) surPerte();
  };
  toile.addEventListener("webglcontextlost", perdre);
  const oublier = lecteur.abonner(salir);
  mesurer();

  return {
    /** Emmène la caméra vers cette vue ; sans vue, elle revient au départ. `net` coupe au lieu de voyager. */
    viser(vue: Partial<Vue> | null, net = false) {
      but = { ...depart, ...vue };
      if (net) placer(but);
      salir();
    },
    get depart() {
      return depart;
    },
    zoomer(facteur: number) {
      prendreEnMain();
      const vue = lireVue();
      but = { ...vue, distance: Math.max(commandes.minDistance, Math.min(depart.distance * 1.3, vue.distance * facteur)) };
      salir();
    },
    tourner(angle: number) {
      prendreEnMain();
      const vue = lireVue();
      but = { ...vue, azimut: vue.azimut + angle };
      salir();
    },
    regler: monde.regler,
    reperer(joueur: number | null) {
      repere = joueur;
      salir();
    },
    detruire() {
      detruite = true;
      cancelAnimationFrame(image);
      oublier();
      tailles.disconnect();
      vues.disconnect();
      conteneur.removeEventListener("wheel", filtrerMolette, { capture: true });
      toile.removeEventListener("webglcontextlost", perdre);
      commandes.dispose();
      scene.traverse((objet) => {
        if (!(objet instanceof THREE.Mesh || objet instanceof THREE.Sprite || objet instanceof THREE.Points)) return;
        objet.geometry.dispose();
        for (const matiere of [objet.material].flat() as (THREE.Material & { map?: THREE.Texture | null })[]) {
          matiere.map?.dispose();
          matiere.dispose();
        }
        if (objet instanceof THREE.InstancedMesh) objet.dispose();
      });
      monde.detruire();
      rendu.dispose();
      rendu.forceContextLoss();
      toile.remove();
    },
  };
}

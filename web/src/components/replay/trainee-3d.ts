import * as THREE from "three";
import { COTE_CARTE, type Lieu, surLaCarte } from "@/lib/replay";
import { POINTS_DE_TRAINEE } from "@/lib/replay-effets";

const MILIEU = COTE_CARTE / 2;

/** Le ruban qui suit un joueur au sol, de plus en plus large et net jusqu'à lui. */
export function creerTrainee(couleur: THREE.Color) {
  const ruban = new THREE.BufferGeometry();
  ruban.setAttribute("position", new THREE.BufferAttribute(new Float32Array(POINTS_DE_TRAINEE * 6), 3).setUsage(THREE.DynamicDrawUsage));
  const teintes = new Float32Array(POINTS_DE_TRAINEE * 8);
  for (let i = 0; i < POINTS_DE_TRAINEE * 2; i++) teintes.set([couleur.r, couleur.g, couleur.b, (0.75 * Math.floor(i / 2)) / (POINTS_DE_TRAINEE - 1)], i * 4);
  ruban.setAttribute("color", new THREE.BufferAttribute(teintes, 4));
  ruban.setIndex(Array.from({ length: POINTS_DE_TRAINEE - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
  const mesh = new THREE.Mesh(ruban, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  mesh.frustumCulled = false;
  return {
    mesh,
    /** Sans point (mort, à l'arrêt), le ruban disparaît. */
    poser(points: Lieu[], hauteur: (x: number, y: number) => number) {
      mesh.visible = points.length > 0;
      if (!mesh.visible) return;
      const places = ruban.attributes.position as THREE.BufferAttribute;
      const carte = points.map((p) => surLaCarte(p.x, p.y));
      carte.forEach(([x, y], k) => {
        const [ax, ay] = carte[Math.max(0, k - 1)]!;
        const [bx, by] = carte[Math.min(carte.length - 1, k + 1)]!;
        const longueur = Math.hypot(bx - ax, by - ay) || 1;
        const demi = k / (carte.length - 1);
        const [dx, dy] = [(-(by - ay) / longueur) * demi, ((bx - ax) / longueur) * demi];
        const h = hauteur(x, y) + 1.5;
        places.setXYZ(2 * k, x + dx - MILIEU, h, y + dy - MILIEU);
        places.setXYZ(2 * k + 1, x - dx - MILIEU, h, y - dy - MILIEU);
      });
      places.needsUpdate = true;
    },
  };
}

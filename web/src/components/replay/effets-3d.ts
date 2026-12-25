import * as THREE from "three";
import { creerHasard } from "@/components/replay/decor-3d";

const SORTIE = "\n#include <colorspace_fragment>\n";

/** Comment volent les étincelles : en gerbe, en braises qui montent, en fontaine, en tourbillon, en nuée lente. */
export const VOL = { gerbe: 0, braises: 1, fontaine: 2, tourbillon: 3, nuee: 4 } as const;

/** Des étincelles dont tout le vol dépend de l'instant p, de 0 à 1 : on peut les lire à l'envers. */
export function creerEtincelles(nombre: number) {
  const hasard = creerHasard(91);
  const forme = new THREE.BufferGeometry();
  forme.setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: nombre * 3 }, hasard), 3));
  return () => {
    const points = new THREE.Points(
      forme,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { p: { value: 0 }, portee: { value: 20 }, grain: { value: 1 }, vol: { value: 0 }, couleur: { value: new THREE.Color() } },
        vertexShader: /* glsl */ `uniform float p, portee, grain, vol; varying float vie;
          void main() {
            float a = position.x * 6.2832, f = 0.35 + position.y * 0.65, z = position.z, e = 1.0 - pow(1.0 - p, 2.5);
            // Chaque étincelle part à son heure, sauf dans une gerbe.
            float q = vol < 0.5 ? p : clamp((p - z * 0.35) / 0.65, 0.0, 1.0);
            vec3 l = vec3(cos(a) * f * e, (0.5 + z) * 1.5 * (p - p * p * 1.25), sin(a) * f * e);
            if (vol > 0.5 && vol < 1.5) l = vec3(cos(a + q * 3.0) * f * (0.5 - q * 0.3), q * 2.2 * (0.5 + z * 0.5), sin(a + q * 3.0) * f * (0.5 - q * 0.3));
            else if (vol > 1.5 && vol < 2.5) l = vec3(cos(a) * f * q, 4.6 * q * (1.0 - q) * (0.6 + z * 0.4), sin(a) * f * q);
            else if (vol > 2.5 && vol < 3.5) l = vec3(cos(a + q * 9.0) * (0.25 + q) * f, 0.25 + z * 1.1 * q, sin(a + q * 9.0) * (0.25 + q) * f);
            else if (vol > 3.5) l = vec3(cos(a + q) * f * (0.3 + q * 0.7), 0.1 + z * 0.55 * q, sin(a + q) * f * (0.3 + q * 0.7));
            vie = vol < 0.5 ? 1.0 - p : sin(3.1416 * q);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(l * portee, 1.0);
            gl_PointSize = grain * (0.5 + z * 0.7) * vie * (vol > 3.5 ? 3.0 : 1.0);
          }`,
        fragmentShader: /* glsl */ `uniform vec3 couleur; uniform float vol; varying float vie;
          void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vie <= 0.0) discard; gl_FragColor = vec4(couleur * (1.0 + vie), vie * (1.0 - d * 2.0) * (vol > 3.5 ? 0.3 : 1.0));${SORTIE} }`,
      }),
    );
    points.frustumCulled = false;
    return points;
  };
}

/** Des morceaux solides projetés d'un point, qui retombent en tournant. */
export function creerEclats(nombre: number, forme: THREE.BufferGeometry) {
  const hasard = creerHasard(37);
  const elans = Array.from({ length: nombre }, () => ({ angle: hasard() * 2 * Math.PI, loin: 0.3 + hasard() * 0.7, haut: 0.5 + hasard() * 0.9, tour: hasard() * 9 - 4.5, taille: 0.5 + hasard() * 0.9 }));
  const pose = new THREE.Object3D();
  return () => {
    const eclats = new THREE.InstancedMesh(forme, new THREE.MeshStandardMaterial({ roughness: 0.4, flatShading: true }), nombre);
    eclats.frustumCulled = false;
    return Object.assign(eclats, {
      lancer(p: number, portee: number, grosseur: number) {
        elans.forEach(({ angle, loin, haut, tour, taille }, i) => {
          const e = 1 - (1 - p) ** 2;
          pose.position.set(Math.cos(angle) * loin * portee * e, Math.max(0.2, 4 * haut * portee * p * (0.85 - p)), Math.sin(angle) * loin * portee * e);
          pose.rotation.set(tour * p * 2, tour * p * 3, tour * p);
          pose.scale.setScalar(grosseur * taille * Math.min(1, (1 - p) * 4));
          pose.updateMatrix();
          eclats.setMatrixAt(i, pose.matrix);
        });
        eclats.instanceMatrix.needsUpdate = true;
      },
    });
  };
}

export interface Ruban {
  /** Combien de tours il fait en montant. */
  tours: number;
  rayon: number;
  hauteur: number;
  largeur: number;
  /** De 0 (souple) à 1 (brisé comme un éclair). */
  casse?: number;
  phase?: number;
}

/** Un ruban de lumière qui s'enroule en montant : l'esprit d'un dragon, un éclair ou un tentacule selon ses réglages. */
export function creerRuban() {
  const POINTS = 90;
  const forme = new THREE.BufferGeometry();
  forme.setAttribute("position", new THREE.BufferAttribute(Float32Array.from({ length: POINTS * 6 }, (_, i) => (i % 3 === 0 ? Math.floor(i / 6) / (POINTS - 1) : i % 3 === 1 ? (Math.floor(i / 3) % 2 ? 1 : -1) : 0)), 3));
  forme.setIndex(Array.from({ length: POINTS - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
  const ruban = new THREE.Mesh(
    forme,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { p: { value: 0 }, tours: { value: 2 }, rayon: { value: 10 }, hauteur: { value: 60 }, largeur: { value: 3 }, casse: { value: 0 }, phase: { value: 0 }, couleur: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `uniform float tours, rayon, hauteur, largeur, casse, phase, p; varying float u, bord;
        float alea(float x) { return fract(sin(x * 91.7 + phase * 13.1) * 43758.5) - 0.5; }
        void main() {
          u = position.x; bord = position.y;
          float a = phase + tours * 6.2832 * u + p, r = rayon * (1.0 - u * 0.55);
          vec3 l = vec3(cos(a) * r, hauteur * u, sin(a) * r);
          float k = floor(u * 13.0), m = fract(u * 13.0);
          l.xz += casse * rayon * 1.6 * mix(vec2(alea(k), alea(k + 50.0)), vec2(alea(k + 1.0), alea(k + 51.0)), m);
          l.y += bord * largeur * (0.35 + 0.65 * sin(3.1416 * min(u * 1.4, 1.0)));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(l, 1.0);
        }`,
      fragmentShader: /* glsl */ `uniform vec3 couleur; uniform float p, casse; varying float u, bord;
        void main() {
          float tete = p * 1.7, queue = mix(0.55, 1.4, casse);
          float a = smoothstep(tete - queue, tete, u) * (1.0 - smoothstep(tete, tete + 0.02, u)) * (1.0 - smoothstep(0.75, 1.0, p));
          float coeur = 1.0 - abs(bord);
          gl_FragColor = vec4(couleur * (0.8 + 2.0 * coeur * coeur), a * coeur);${SORTIE}
        }`,
    }),
  );
  ruban.frustumCulled = false;
  return Object.assign(ruban, {
    regler(p: number, couleur: number, { tours, rayon, hauteur, largeur, casse = 0, phase = 0 }: Ruban) {
      const u = ruban.material.uniforms as Record<string, { value: unknown }>;
      for (const [nom, valeur] of Object.entries({ p, tours, rayon, hauteur, largeur, casse, phase })) u[nom]!.value = valeur;
      (u.couleur!.value as THREE.Color).setHex(couleur);
    },
  });
}

/** Les fissures d'une tourelle : des lignes brisées, du pied au sommet. */
export function creerFissures() {
  const hasard = creerHasard(53);
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * 2 * Math.PI;
    let y = 2 + hasard() * 4;
    for (let k = 0; k < 5; k++) {
      const de = new THREE.Vector3(Math.cos(a), y, Math.sin(a));
      a += (hasard() - 0.5) * 0.9;
      y += 1.4 + hasard() * 1.8;
      const vers = new THREE.Vector3(Math.cos(a), y, Math.sin(a));
      for (const v of [de, vers]) points.push(v.multiply(new THREE.Vector3(v.y < 6 ? 4.4 : 3.3, 1, v.y < 6 ? 4.4 : 3.3)));
    }
  }
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: new THREE.Color(0xffb45a).multiplyScalar(2.2), transparent: true }));
}

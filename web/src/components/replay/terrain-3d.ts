import * as THREE from "three";
import { FOSSES } from "@/components/replay/geographie";
import { type Hauteur, type Relief, TERRAIN } from "@/components/replay/relief";
import { COTE_CARTE } from "@/lib/replay";

const MILIEU = COTE_CARTE / 2;
const seuil = (a: number, b: number, v: number) => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** La hauteur du sol. Un mur du jeu dépasse à peine un champion : ils restent bas partout. */
export const hauteurDe = (relief: Relief): Hauteur => (x, y) => {
  const bosse = 0.8 + 0.2 * Math.sin(x * 0.31 + Math.sin(y * 0.23) * 2) * Math.sin(y * 0.27);
  return 5 * seuil(0.2, 0.85, relief.part(TERRAIN.mur, x, y)) * bosse - 1.8 * relief.part(TERRAIN.riviere, x, y) - 30 * seuil(0.4, 0.9, relief.part(TERRAIN.vide, x, y));
};

const BRUIT = /* glsl */ `
float alea(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bruit(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(alea(i), alea(i + vec2(1, 0)), f.x), mix(alea(i + vec2(0, 1)), alea(i + vec2(1, 1)), f.x), f.y);
}
float nuage(vec2 p) { return bruit(p) * 0.55 + bruit(p * 2.1 + 7.0) * 0.3 + bruit(p * 4.3 + 3.0) * 0.15; }
`;

/** Ce que devient `couleur` au point `p`, avec `m` (mur, rivière, base, lane) et `pente`. */
const MATIERE = /* glsl */ `
    float grand = nuage(p * 0.03), fin = nuage(p * 0.4);
    vec3 herbe = mix(vec3(0.09, 0.13, 0.045), vec3(0.2, 0.235, 0.085), grand * 0.7 + fin * 0.45);
    // Chaque quart de jungle a sa teinte, comme dans le jeu.
    float haut = smoothstep(-40.0, 40.0, ${COTE_CARTE.toFixed(1)} - p.x - p.y), rouge = smoothstep(-30.0, 30.0, p.x - p.y);
    herbe *= mix(mix(vec3(0.95, 1.08, 0.9), vec3(0.72, 1.05, 1.3), rouge), mix(vec3(1.0, 0.95, 1.35), vec3(1.28, 0.98, 0.72), rouge), haut);
    vec3 terre = mix(vec3(0.25, 0.185, 0.115), vec3(0.42, 0.33, 0.215), fin);
    float sentier = smoothstep(0.45, 0.85, m.a + (fin - 0.5) * 0.5) * 0.85 + 0.3 * smoothstep(0.5, 0.75, grand);
    vec3 sol = mix(herbe, terre, min(sentier, 1.0));
    vec2 d = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p / 6.0;
    d.x += step(1.0, mod(d.y, 2.0)) * 0.5;
    vec2 j = abs(fract(d) - 0.5);
    vec3 pierre = mix(vec3(0.24, 0.26, 0.27), vec3(0.37, 0.38, 0.38), alea(floor(d)) * 0.7 + fin * 0.4) * (1.0 - 0.5 * smoothstep(0.44, 0.5, max(j.x, j.y)));
    pierre = mix(pierre, herbe * 1.1, smoothstep(0.52, 0.75, grand) * 0.6);
    pierre *= p.x < p.y ? vec3(0.88, 0.98, 1.12) : vec3(1.1, 0.97, 0.93);
    sol = mix(sol, pierre, smoothstep(0.4, 0.75, m.b + (fin - 0.5) * 0.3));
    sol = mix(sol, vec3(0.055, 0.09, 0.1) + fin * 0.05, smoothstep(0.15, 0.6, m.g));
    float baron = distance(p, vec2(${FOSSES.baron.join(".0, ")}.0)), drake = distance(p, vec2(${FOSSES.dragon.join(".0, ")}.0));
    float f = min(baron, drake);
    vec3 fosse = mix(vec3(0.1, 0.17, 0.155), vec3(0.135, 0.11, 0.2), step(baron, drake)) * (0.75 + 0.5 * fin);
    fosse *= 1.0 + 0.7 * smoothstep(0.7, 0.0, abs(f - 11.0)) + 0.5 * smoothstep(0.6, 0.0, abs(f - 5.0));
    sol = mix(sol, fosse, 1.0 - smoothstep(16.5, 19.0, f));
    vec3 cime = mix(vec3(0.13, 0.135, 0.12), vec3(0.27, 0.265, 0.24), fin);
    cime = mix(cime, herbe * 0.8, smoothstep(0.4, 0.62, nuage(p * 0.12 + 9.0)));
    vec3 roche = mix(vec3(0.12, 0.115, 0.11), vec3(0.3, 0.285, 0.26), nuage(vec2(vMonde.y * 0.9 + grand * 5.0, (p.x + p.y) * 0.16)));
    couleur = mix(mix(sol, cime, smoothstep(0.35, 0.75, m.r)), roche, smoothstep(0.2, 0.5, pente) * step(0.06, m.r));
    couleur *= 1.0 - 0.45 * smoothstep(0.02, 0.3, m.r) * (1.0 - smoothstep(0.3, 0.6, m.r));
    rugosite = 0.95;`;

export function creerMasque(relief: Relief): THREE.DataTexture {
  const masque = new THREE.DataTexture(relief.masque, COTE_CARTE, COTE_CARTE);
  masque.magFilter = masque.minFilter = THREE.LinearFilter;
  masque.needsUpdate = true;
  return masque;
}

/** Le sol, peint par le calcul : aucune texture, donc net de près comme de loin. */
export function creerTerrain(hauteur: Hauteur, masque: THREE.Texture, segments: number, grenu: boolean): THREE.Mesh {
  const geometrie = new THREE.PlaneGeometry(COTE_CARTE, COTE_CARTE, segments, segments).rotateX(-Math.PI / 2);
  const places = geometrie.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < places.count; i++) places.setY(i, hauteur(places.getX(i) + MILIEU, places.getZ(i) + MILIEU));
  geometrie.computeVertexNormals();
  // Le vide autour de la carte n'est pas dessiné : la Faille flotte, bordée de falaises.
  const fond = Math.min(...[0, 1, 2].map((i) => places.getY(i))) + 4;
  const sommets = geometrie.index!.array;
  const gardes: number[] = [];
  for (let i = 0; i < sommets.length; i += 3) if ([0, 1, 2].some((k) => places.getY(sommets[i + k]!) > fond)) gardes.push(sommets[i]!, sommets[i + 1]!, sommets[i + 2]!);
  geometrie.setIndex(gardes);

  const matiere = new THREE.MeshStandardMaterial({ roughness: 1 });
  matiere.onBeforeCompile = (shader) => {
    shader.uniforms.masque = { value: masque };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMonde;\nvarying vec3 vHaut;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMonde = position;\nvHaut = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vMonde;\nvarying vec3 vHaut;\nuniform sampler2D masque;\n${BRUIT}`)
      .replace(
        "#include <color_fragment>",
        `vec2 p = vMonde.xz + ${MILIEU.toFixed(1)};
        vec4 m = texture2D(masque, p / ${COTE_CARTE.toFixed(1)});
        float pente = 1.0 - normalize(vHaut).y;
        vec3 couleur = vec3(0.0);
        float rugosite = 1.0;
        { ${MATIERE} }
        diffuseColor.rgb = couleur;`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rugosite;");
    if (grenu)
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `vec2 pas = vec2(0.35, 0.0);
        vec2 q = p * 0.55 + vMonde.y * 0.4;
        vec2 bosse = vec2(nuage(q + pas.xy) - nuage(q - pas.xy), nuage(q + pas.yx) - nuage(q - pas.yx)) * (1.0 - m.g);
        normal = normalize(normal - mat3(viewMatrix) * vec3(bosse.x, 0.0, bosse.y) * 0.9);`,
      );
  };
  const sol = new THREE.Mesh(geometrie, matiere);
  sol.receiveShadow = sol.castShadow = true;
  return sol;
}

const VERTEX = /* glsl */ `varying vec3 vMonde; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vMonde = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SORTIE = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>";

/** La rivière : deux couches de vagues qui se croisent, le reflet du soleil et l'écume au bord. */
export function creerEau(masque: THREE.Texture) {
  const uniforms = { nuit: { value: 1 }, masque: { value: masque }, temps: { value: 0 }, soleil: { value: new THREE.Vector3() } };
  const matiere = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vMonde; uniform sampler2D masque; uniform float temps, nuit; uniform vec3 soleil;
      ${BRUIT}
      float vague(vec2 p) { return nuage(p * 0.11 + temps * vec2(0.10, 0.07)) + 0.6 * nuage(p * 0.27 - temps * vec2(0.13, -0.05)); }
      void main() {
        vec2 p = vMonde.xz + ${MILIEU.toFixed(1)};
        float eau = texture2D(masque, p / ${COTE_CARTE.toFixed(1)}).g;
        // Les fosses restent à sec.
        eau *= smoothstep(17.0, 20.0, min(distance(p, vec2(${FOSSES.baron.join(".0, ")}.0)), distance(p, vec2(${FOSSES.dragon.join(".0, ")}.0))));
        if (eau < 0.12) discard;
        vec2 e = vec2(0.6, 0.0);
        vec3 n = normalize(vec3(vague(p - e.xy) - vague(p + e.xy), 0.55, vague(p - e.yx) - vague(p + e.yx)));
        vec3 oeil = normalize(cameraPosition - vMonde);
        float rasant = pow(1.0 - max(dot(n, oeil), 0.0), 3.0);
        float eclat = pow(max(dot(n, normalize(soleil + oeil)), 0.0), 140.0);
        vec3 fond = mix(vec3(0.02, 0.15, 0.17), vec3(0.008, 0.035, 0.06), nuit);
        vec3 ciel = mix(vec3(0.3, 0.52, 0.58), vec3(0.05, 0.12, 0.24), nuit);
        vec3 c = mix(fond, ciel, rasant * 0.85 + 0.12 * vague(p)) + eclat * mix(vec3(1.6, 1.4, 1.0), vec3(0.5, 0.65, 1.0), nuit);
        float bord = 1.0 - smoothstep(0.3, 0.62, eau + 0.16 * (vague(p * 1.6) - 0.8));
        c += bord * smoothstep(0.12, 0.3, eau) * mix(0.22, 0.05, nuit);
        gl_FragColor = vec4(c, smoothstep(0.12, 0.42, eau) * 0.92);${SORTIE}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(COTE_CARTE, COTE_CARTE).rotateX(-Math.PI / 2), matiere);
  mesh.position.y = -0.75;
  return { mesh, uniforms };
}

/** La mer de brume sous la carte : elle se perd dans le fond de la page. */
export function creerBrume() {
  const uniforms = { temps: { value: 0 }, nuit: { value: 1 } };
  const matiere = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vMonde; uniform float temps, nuit;
      ${BRUIT}
      void main() {
        vec2 p = vMonde.xz * 0.0075;
        float n = nuage(p + temps * 0.03 + nuage(p * 1.7 - temps * 0.02) * 1.2);
        float loin = length(vMonde.xz) / 620.0;
        float a = smoothstep(0.25, 0.8, n) * (1.0 - smoothstep(0.35, 1.0, loin));
        gl_FragColor = vec4(mix(vec3(0.36, 0.42, 0.48), vec3(0.045, 0.075, 0.15), nuit) * (0.5 + 0.7 * n), a * mix(0.8, 0.75, nuit));${SORTIE}
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2), matiere);
  mesh.position.y = -46;
  mesh.renderOrder = -1;
  return { mesh, uniforms };
}

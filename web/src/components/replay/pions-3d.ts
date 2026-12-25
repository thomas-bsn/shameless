import * as THREE from "three";
import { carreUrl } from "@/lib/images-de-champion";
import type { JoueurDeReplay } from "@/lib/replay";

/** Un pion posé : au sol en (x, y, z), large de `taille`. */
export interface Pose {
  sol: THREE.Vector3;
  taille: number;
  opacite: number;
  /** De 0 (debout) à 1 (tombé). */
  chute: number;
}

/** Le portrait d'un champion, vivant puis mort, recadré sur le visage. */
function peindre(joueur: JoueurDeReplay, couleur: string, pret: () => void) {
  const cote = 256;
  const textures = [false, true].map((mort) => {
    const toile = document.createElement("canvas");
    toile.width = toile.height = cote;
    const texture = new THREE.CanvasTexture(toile);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const dessiner = (image?: HTMLImageElement) => {
      const c = toile.getContext("2d")!;
      c.fillStyle = "#1f1f24";
      c.fillRect(0, 0, cote, cote);
      if (mort) c.filter = "grayscale(1) brightness(0.42)";
      if (image) {
        const part = image.width * 0.94;
        c.drawImage(image, (image.width - part) / 2, (image.height - part) / 2, part, part, 0, 0, cote, cote);
      } else {
        c.fillStyle = "#fff";
        c.font = "900 130px sans-serif";
        c.textAlign = "center";
        c.fillText(joueur.prenom[0] ?? "", cote / 2, cote / 2 + 46);
      }
      c.filter = "none";
      if (mort) {
        c.strokeStyle = couleur;
        c.lineWidth = cote * 0.13;
        c.lineCap = "round";
        const [x, y, r] = [cote / 2, cote / 2, cote * 0.22];
        c.beginPath();
        c.moveTo(x - r, y - r);
        c.lineTo(x + r, y + r);
        c.moveTo(x + r, y - r);
        c.lineTo(x - r, y + r);
        c.stroke();
      }
      texture.needsUpdate = true;
    };
    dessiner();
    return { texture, dessiner };
  });
  if (joueur.championId) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      textures.forEach((t) => t.dessiner(image));
      pret();
    };
    image.src = carreUrl(joueur.championId);
  }
  return textures.map((t) => t.texture);
}

const HAUT = new THREE.Vector3(0, 1, 0);

/** Les dix pions, dans leur propre scène : toujours devant le relief, pour rester lisibles. */
export function creerPions(joueurs: JoueurDeReplay[], couleurs: Record<string, number>, pret: () => void) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x50505a, 1.6));
  const lampe = new THREE.DirectionalLight(0xffffff, 2.4);
  lampe.position.set(-1, 2, 1.4);
  scene.add(lampe);
  const formes = {
    corps: new THREE.CylinderGeometry(0.485, 0.485, 0.13, 48).rotateX(Math.PI / 2).translate(0, 0.5, -0.03),
    face: new THREE.CircleGeometry(0.44, 48).translate(0, 0.5, 0.05),
    marque: new THREE.TorusGeometry(0.455, 0.045, 12, 48).translate(0, 0.5, 0.05),
  };
  const plat = (forme: THREE.BufferGeometry) => forme.rotateX(-Math.PI / 2);
  const formeAnneau = plat(new THREE.RingGeometry(0.4, 0.5, 40));
  const formeOmbre = plat(new THREE.CircleGeometry(0.62, 32));
  const degrade = document.createElement("canvas");
  degrade.width = degrade.height = 64;
  const c = degrade.getContext("2d")!;
  const rond = c.createRadialGradient(32, 32, 4, 32, 32, 32);
  rond.addColorStop(0, "#000");
  rond.addColorStop(1, "#0000");
  c.fillStyle = rond;
  c.fillRect(0, 0, 64, 64);
  const flou = new THREE.CanvasTexture(degrade);

  const pions = joueurs.map((joueur) => {
    const couleur = couleurs[joueur.side ?? ""] ?? 0xa6a6b0;
    const textures = peindre(joueur, `#${couleur.toString(16).padStart(6, "0")}`, pret);
    const tranche = new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.6, transparent: true });
    const marque = new THREE.MeshStandardMaterial({ color: couleur, emissive: couleur, emissiveIntensity: 0.25, roughness: 0.4, transparent: true });
    const face = new THREE.MeshBasicMaterial({ map: textures[0], transparent: true });
    const debout = new THREE.Group();
    debout.add(new THREE.Mesh(formes.corps, tranche), new THREE.Mesh(formes.face, face), new THREE.Mesh(formes.marque, marque));
    const auSol = { transparent: true, depthTest: false, depthWrite: false } as const;
    const ombre = new THREE.Mesh(formeOmbre, new THREE.MeshBasicMaterial({ map: flou, opacity: 0.6, ...auSol }));
    const anneau = new THREE.Mesh(formeAnneau, new THREE.MeshBasicMaterial({ color: couleur, opacity: 0.9, ...auSol }));
    ombre.renderOrder = -2;
    anneau.renderOrder = -1;
    scene.add(ombre, anneau, debout);
    return { debout, ombre, anneau, tranche, marque, face, textures, couleur };
  });

  /** Le prénom sous un pion, dessiné la première fois qu'on le demande. */
  const etiquettes = joueurs.map((joueur, i) => {
    let etiquette: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
    return (montrer: boolean) => {
      if (montrer && !etiquette) {
        const toile = document.createElement("canvas");
        [toile.width, toile.height] = [384, 96];
        const c = toile.getContext("2d")!;
        c.font = "900 76px 'Sofia Sans Extra Condensed Variable', 'Arial Narrow', sans-serif";
        c.textAlign = "center";
        c.lineWidth = 14;
        c.lineJoin = "round";
        c.strokeStyle = "#000c";
        c.strokeText(joueur.prenom, 192, 72);
        c.fillStyle = "#fff";
        c.fillText(joueur.prenom, 192, 72);
        const texture = new THREE.CanvasTexture(toile);
        texture.colorSpace = THREE.SRGBColorSpace;
        etiquette = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.425).translate(0, -0.2, 0.12), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: false }));
        etiquette.renderOrder = 5;
        pions[i]!.debout.add(etiquette);
      }
      if (etiquette) etiquette.visible = montrer;
    };
  });
  let noms = false;

  const couche = new THREE.Quaternion();
  const haut = new THREE.Vector3();
  return {
    scene,
    montrerNoms(montrer: boolean) {
      noms = montrer;
    },
    poser(poses: (Pose | null)[], camera: THREE.Camera, azimut: number) {
      couche.setFromEuler(new THREE.Euler(-Math.PI / 2, azimut, 0, "YXZ"));
      poses.forEach((pose, i) => {
        const pion = pions[i]!;
        pion.debout.visible = pion.ombre.visible = !!pose;
        pion.anneau.visible = !!pose && pose.chute === 0;
        if (!pose) return;
        const { sol, taille, opacite, chute } = pose;
        const mort = chute > 0;
        etiquettes[i]!(noms && !mort);
        const cote = taille * (1 - 0.3 * chute);
        haut.copy(HAUT).multiplyScalar(taille * 0.03);
        pion.debout.position.copy(sol).add(haut);
        // Un mort bascule en arrière et reste couché, centré sur l'endroit de sa mort.
        pion.debout.quaternion.copy(camera.quaternion).slerp(couche, chute);
        if (mort) pion.debout.position.addScaledVector(haut.set(0, 1, 0).applyQuaternion(pion.debout.quaternion), -cote * 0.5 * chute);
        pion.debout.scale.setScalar(cote);
        pion.ombre.position.copy(sol);
        pion.anneau.position.copy(sol);
        pion.ombre.scale.setScalar(taille);
        pion.anneau.scale.setScalar(taille * 0.9);
        for (const matiere of [pion.tranche, pion.marque, pion.face]) matiere.opacity = opacite;
        pion.tranche.color.setHex(mort ? 0x26262c : pion.couleur);
        pion.marque.emissiveIntensity = mort ? 0 : 0.25;
        pion.marque.color.setHex(pion.couleur).multiplyScalar(mort ? 0.45 : 1);
        pion.face.map = pion.textures[mort ? 1 : 0]!;
      });
    },
    detruire() {
      scene.traverse((objet) => {
        if (!(objet instanceof THREE.Mesh)) return;
        (objet.geometry as THREE.BufferGeometry).dispose();
        const matiere = objet.material as THREE.Material & { map?: THREE.Texture | null };
        matiere.map?.dispose();
        matiere.dispose();
      });
      pions.forEach((p) => p.textures.forEach((t) => t.dispose()));
      flou.dispose();
      lampe.dispose();
    },
  };
}

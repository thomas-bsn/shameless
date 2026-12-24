import type { Schemas } from "@/api/client";
import { carreUrl, splashUrl } from "@/lib/images-de-champion";

export type Partie = Schemas["PartieDuProfil"];

export type ChoixDImage =
  | { source: "Riot" }
  | { source: "Discord" }
  | { source: "Champion"; championId: string; skin: number }
  | { source: "Image"; url: string };

/** Les images qui viennent des comptes liés, pour une partie. */
export type DesComptes = { Riot: string | null; Discord: string | null };

/** Le choix derrière une image déjà enregistrée ; null si c'est le réglage de départ. */
export function choixDe(url: string | null | undefined, comptes: DesComptes): ChoixDImage | null {
  if (!url) return null;
  if (url === comptes.Riot) return { source: "Riot" };
  if (url === comptes.Discord) return { source: "Discord" };
  const champion = /\/(?:tiles|centered)\/([^/]+)_(\d+)\.jpg$/.exec(url);
  return champion ? { source: "Champion", championId: champion[1]!, skin: Number(champion[2]) } : { source: "Image", url };
}

export function imageDe(partie: Partie, choix: ChoixDImage | null, comptes: DesComptes): string | null {
  if (!choix) return null;
  if (choix.source === "Riot" || choix.source === "Discord") return comptes[choix.source];
  return choix.source === "Image" ? choix.url : (partie === "Photo" ? carreUrl : splashUrl)(choix.championId, choix.skin);
}

const LARGEUR_MAX: Record<Partie, number> = { Photo: 512, Banniere: 1920 };

/** Réduit l'image choisie à la taille utile, en JPEG ; rejette un fichier qui n'est pas une image lisible. */
export async function preparerImage(fichier: File, partie: Partie): Promise<string> {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, LARGEUR_MAX[partie] / image.width);
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  return toile.toDataURL("image/jpeg", 0.85);
}

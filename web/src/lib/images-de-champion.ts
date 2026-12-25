/** Les illustrations officielles d'un champion (id Data Dragon, « LeeSin »), servies par Riot sans version. */
const CDN = "https://ddragon.leagueoflegends.com/cdn/img/champion";

/** La tenue d'hiver de chaque champion qui en a une (numéro de skin Data Dragon). */
const HIVER: Record<string, number> = { Ahri: 76, Alistar: 22, Anivia: 5, Annie: 40, Bard: 5, Caitlyn: 30, Camille: 31, Diana: 47, Ezreal: 3, Gnar: 3, Graves: 7, Hecarim: 31, Hwei: 1, Illaoi: 18, Irelia: 4, Janna: 3, Karma: 6, Kassadin: 1, Kayn: 15, KogMaw: 4, Lucian: 52, Lulu: 4, Malphite: 5, Malzahar: 5, Maokai: 3, MasterYi: 17, Mel: 10, Milio: 20, Morgana: 60, Nami: 69, Neeko: 1, Nidalee: 1, Nocturne: 1, Olaf: 2, Orianna: 5, Poppy: 14, RekSai: 9, Renekton: 18, Senna: 56, Shaco: 33, Shen: 1, Shyvana: 4, Singed: 6, Sion: 22, Smolder: 11, Soraka: 9, Swain: 21, Sylas: 36, Syndra: 4, Thresh: 49, Twitch: 12, Varus: 44, Veigar: 4, Velkoz: 11, Volibear: 38, Warwick: 45, Zeri: 40, Ziggs: 4, Zilean: 14, Zoe: 22 };
/** Ceux dont la tenue est « Élu de l'hiver », assortie à l'aurore : le fond de « Ce soir ». */
export const ELUS = ["Annie", "Camille", "Diana", "Hecarim", "Hwei", "Lucian", "Mel", "Senna", "Shaco", "Swain", "Sylas", "Thresh", "Warwick", "Zilean", "Zoe"];
let noel = false;
/** Allumé par la racine avant de rendre les pages : les images et le décor le lisent sans passer par le réseau. */
export const reglerNoel = (actif: boolean) => {
  noel = actif;
  document.documentElement.classList.toggle("noel", actif);
};
export const estNoel = () => noel;
const tenue = (championId: string) => (noel ? (HIVER[championId] ?? 0) : 0);

/** En hauteur, pour une carte ou une lame. */
export const portraitUrl = (championId: string, skin = tenue(championId)) => `${CDN}/loading/${championId}_${skin}.jpg`;
/** En carré, pour une photo de profil. */
export const carreUrl = (championId: string, skin = 0) => `${CDN}/tiles/${championId}_${skin}.jpg`;
/** En largeur, cadrée sur le champion, pour un fond ou une scène. */
export const splashUrl = (championId: string, skin = tenue(championId)) => `${CDN}/centered/${championId}_${skin}.jpg`;

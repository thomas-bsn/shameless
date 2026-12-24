/** Les illustrations officielles d'un champion (id Data Dragon, « LeeSin »), servies par Riot sans version. */
const CDN = "https://ddragon.leagueoflegends.com/cdn/img/champion";

/** En hauteur, pour une carte ou une lame. */
export const portraitUrl = (championId: string, skin = 0) => `${CDN}/loading/${championId}_${skin}.jpg`;
/** En carré, pour une photo de profil. */
export const carreUrl = (championId: string, skin = 0) => `${CDN}/tiles/${championId}_${skin}.jpg`;
/** En largeur, cadrée sur le champion, pour un fond ou une scène. */
export const splashUrl = (championId: string, skin = 0) => `${CDN}/centered/${championId}_${skin}.jpg`;

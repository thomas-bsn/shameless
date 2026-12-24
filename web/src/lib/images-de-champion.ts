/** Les illustrations officielles d'un champion (id Data Dragon, « LeeSin »), servies par Riot sans version. */
const CDN = "https://ddragon.leagueoflegends.com/cdn/img/champion";

/** En hauteur, pour une carte ou une lame. */
export const portraitUrl = (championId: string) => `${CDN}/loading/${championId}_0.jpg`;
/** En largeur, cadrée sur le champion, pour un fond ou une scène. */
export const splashUrl = (championId: string) => `${CDN}/centered/${championId}_0.jpg`;

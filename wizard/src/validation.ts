/**
 * Validation des champs facultatifs du wizard d'installation (#71).
 * Fonctions pures : elles ne font aucun appel réseau et ne répètent jamais la valeur saisie
 * dans leurs messages (la clé Riot est un secret).
 */

export type Validation<T> = { ok: true; valeur: T } | { ok: false; erreur: string };

/** Identifiant Discord : 17 à 20 chiffres. Motif et formulation uniques pour tout le wizard. */
export const ID_DISCORD = /^\d{17,20}$/;
export const FORMAT_ID_DISCORD = "un nombre de 17 à 20 chiffres";
export const estIdDiscord = (valeur: string): boolean => ID_DISCORD.test(valeur);

export const FUSEAU_PAR_DEFAUT = "Europe/Paris";

/** La clé Riot est facultative : vide = les fonctions qui en dépendent sont désactivées. */
export function validerCleRiot(saisie: string): Validation<string> {
  const cle = saisie.trim();
  if (cle === "") return { ok: true, valeur: "" };
  if (!cle.startsWith("RGAPI-")) return { ok: false, erreur: "Une clé Riot commence par « RGAPI- »." };
  if (!/^RGAPI-[0-9A-Za-z]+(-[0-9A-Za-z]+)*$/.test(cle)) {
    return { ok: false, erreur: "Cette clé Riot est incomplète ou contient des caractères non valides (espaces, symboles)." };
  }
  return { ok: true, valeur: cle };
}

/** Fuseau IANA de l'Instance ; vide = Europe/Paris. Renvoie la casse canonique. */
export function validerFuseau(saisie: string): Validation<string> {
  const fuseau = saisie.trim();
  if (fuseau === "") return { ok: true, valeur: FUSEAU_PAR_DEFAUT };
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(fuseau)) {
    return { ok: false, erreur: "Ce fuseau horaire n'est pas valide. Exemple : Europe/Paris" };
  }
  try {
    return { ok: true, valeur: new Intl.DateTimeFormat("en-US", { timeZone: fuseau }).resolvedOptions().timeZone };
  } catch {
    return { ok: false, erreur: "Ce fuseau horaire est inconnu. Utilisez un nom IANA, par exemple Europe/Paris." };
  }
}

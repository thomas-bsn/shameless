const CLE = "shameless-guide-vu";

/** Vrai quand la page « Comment ça marche » a déjà été ouverte sur ce navigateur ; sans stockage, on ne propose plus rien. */
export function guideVu(): boolean {
  try {
    return localStorage.getItem(CLE) === "oui";
  } catch {
    return true;
  }
}

export function marquerGuideVu(): void {
  try {
    localStorage.setItem(CLE, "oui");
  } catch {
    // Sans stockage, l'invitation n'apparaît pas : rien à retenir.
  }
}

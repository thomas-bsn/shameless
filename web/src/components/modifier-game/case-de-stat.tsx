import { Undo2Icon } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { type ChampCorrigeable, VOIES } from "@/lib/champs-corrigeables";
import { cn } from "@/lib/utils";
import { ChoisirUneEntree } from "./choisir-une-entree";
import type { EntreeDuCatalogue } from "./use-catalogue";

interface Props {
  champ: ChampCorrigeable;
  prenom: string;
  valeur: string;
  /** La valeur du Companion ; null s'il n'a rien envoyé. */
  origine: string | null;
  /** La valeur affichée n'est plus celle du Companion, ou plus celle enregistrée. */
  modifie: boolean;
  /** Une valeur connue a été vidée : elle ne peut pas être enregistrée. */
  vide: boolean;
  /** Les choix du catalogue pour cette case ; absents : l'identifiant se saisit. */
  entrees?: EntreeDuCatalogue[];
  onChange: (valeur: string) => void;
  onRetablir: () => void;
  occupe: boolean;
}

/** Entrée et les flèches passent au joueur du dessous ou du dessus, dans la même colonne. */
function suivreLaColonne(e: KeyboardEvent<HTMLInputElement>) {
  const pas = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (!pas) return;
  e.preventDefault();
  const colonne = [...document.querySelectorAll<HTMLInputElement>(`input[data-colonne="${e.currentTarget.dataset.colonne}"]`)];
  const voisin = colonne[colonne.indexOf(e.currentTarget) + pas];
  voisin?.focus();
  voisin?.select();
}

/** Une case du tableau : la valeur, modifiable sur place, et dessous le retour à celle du Companion. */
export function CaseDeStat({ champ, prenom, valeur, origine, modifie, vide, entrees, onChange, onRetablir, occupe }: Props) {
  const [choix, setChoix] = useState(false);
  const nom = `${champ.label} de ${prenom}`;
  const nomDe = (id: string) => (id === "" ? "–" : id === "0" && entrees ? "vide" : (entrees?.find((e) => e.id === id)?.name ?? id));
  const entree = entrees?.find((e) => e.id === valeur);
  const contour = vide ? "ring-2 ring-rouge" : modifie ? "text-or ring-2 ring-or" : "ring-1 ring-trait hover:ring-doux";

  return (
    <td data-champ={champ.nom} data-modifie={modifie} className="p-1 align-top">
      <div className="flex flex-col items-center">
        {champ.type === "voie" ? (
          <select
            aria-label={nom}
            value={valeur}
            onChange={(e) => onChange(e.target.value)}
            className={cn("h-11 w-full min-w-24 rounded-md bg-fond px-2 ring-inset", contour)}
          >
            {valeur === "" && <option value="">–</option>}
            {VOIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        ) : entrees ? (
          <button
            type="button"
            aria-label={`${nom} : ${nomDe(valeur)}`}
            title={nomDe(valeur)}
            onClick={() => setChoix(true)}
            className={cn("flex size-11 items-center justify-center overflow-hidden rounded-md bg-fond text-xs transition-transform hover:scale-110", contour)}
          >
            {entree ? <img src={entree.iconUrl} alt="" className="size-full object-cover object-top" /> : nomDe(valeur).replace("vide", "–")}
          </button>
        ) : (
          <input
            data-colonne={champ.nom}
            aria-label={nom}
            aria-invalid={vide}
            inputMode={champ.type === "champion" ? "text" : "numeric"}
            value={valeur}
            onFocus={(e) => e.target.select()}
            onKeyDown={suivreLaColonne}
            onChange={(e) => onChange(champ.type === "champion" ? e.target.value : e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))}
            className={cn("chiffre h-11 w-full min-w-15 rounded-md bg-fond px-1 text-center ring-inset", contour)}
          />
        )}
        {modifie && (
          <button
            type="button"
            aria-label={`Rétablir ${nom}`}
            title={origine === null ? "Revenir à la valeur enregistrée" : `Companion : ${nomDe(origine)}`}
            disabled={occupe}
            onClick={onRetablir}
            className="mt-0.5 flex min-h-6 max-w-24 items-center gap-1 text-xs text-doux hover:text-white disabled:opacity-50"
          >
            <Undo2Icon aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">{origine === null ? "annuler" : nomDe(origine)}</span>
          </button>
        )}
      </div>
      {choix && entrees && (
        <ChoisirUneEntree
          titre={nom}
          entrees={entrees}
          avecVide={champ.type !== "champion"}
          actuel={valeur}
          onFermer={() => setChoix(false)}
          onChoisir={(id) => {
            onChange(id);
            setChoix(false);
          }}
        />
      )}
    </td>
  );
}

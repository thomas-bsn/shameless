import { ArrowLeftIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const FORME =
  "group mb-4 flex min-h-11 w-fit items-center gap-2.5 rounded-full bg-gris py-1 pr-5 pl-1.5 font-semibold text-white transition hover:brightness-125 disabled:opacity-40";

/** Le contenu d'un retour : la flèche dans sa pastille, toujours au même endroit, au-dessus du titre. */
function Fleche() {
  return (
    <span className="flex size-8 items-center justify-center rounded-full bg-white text-black transition-transform group-hover:-translate-x-0.5">
      <ArrowLeftIcon aria-hidden className="size-5" strokeWidth={2.5} />
    </span>
  );
}

export function BoutonRetour({ children, className, ...props }: ComponentProps<"button">) {
  return (
    <button type="button" className={cn(FORME, className)} {...props}>
      <Fleche />
      {children}
    </button>
  );
}

/** La même forme pour un lien : `<Link className={formeDeRetour}><FlecheDeRetour />…</Link>`. */
export { FORME as formeDeRetour, Fleche as FlecheDeRetour };

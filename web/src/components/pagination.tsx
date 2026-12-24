import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Le bouton carré d'un filtre ou d'une page : le choisi est en blanc. */
export const puce = (choisi: boolean) =>
  cn("flex h-11 min-w-11 items-center justify-center rounded-lg px-2 disabled:opacity-30", choisi ? "bg-white text-black" : "bg-plan enabled:hover:bg-plan2");

/** Les pages d'une liste, comptées à partir de 0. Rien à afficher quand il n'y en a qu'une. */
export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-1">
      <button type="button" aria-label="Page précédente" disabled={page === 0} onClick={() => onPage(page - 1)} className={puce(false)}>
        <ChevronLeftIcon className="size-5" />
      </button>
      {Array.from({ length: pages }, (_, n) => (
        <button
          key={n}
          type="button"
          aria-label={`Page ${n + 1}`}
          aria-current={n === page ? "page" : undefined}
          onClick={() => onPage(n)}
          className={cn("titre text-xl", puce(n === page))}
        >
          {n + 1}
        </button>
      ))}
      <button type="button" aria-label="Page suivante" disabled={page === pages - 1} onClick={() => onPage(page + 1)} className={puce(false)}>
        <ChevronRightIcon className="size-5" />
      </button>
    </nav>
  );
}

import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Le résumé d'une game, entièrement cliquable vers sa page. */
export function GameLinkCard({
  gameId,
  label,
  header,
  badge,
  children,
  className,
}: {
  gameId: number;
  label: string;
  header: ReactNode;
  badge: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      to="/games/$gameId"
      params={{ gameId: String(gameId) }}
      aria-label={label}
      className={cn(
        "group block overflow-hidden rounded-xl bg-plan transition-colors hover:bg-plan2",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-sm text-doux">
        <span>{header}</span>
        <span className="flex items-center gap-3">
          {badge}
          <span className="flex items-center gap-1 font-medium text-white">
            Voir la game
            <ChevronRightIcon aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </span>
      </div>
      {children}
    </Link>
  );
}

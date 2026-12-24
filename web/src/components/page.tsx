import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** La largeur et les marges d'une page de contenu ; une scène plein écran s'en passe. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-3 pt-8 pb-24 sm:px-6", className)}>{children}</div>;
}

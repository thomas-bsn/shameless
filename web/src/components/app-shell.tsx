import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { CalendarDaysIcon, CircleHelpIcon, ClapperboardIcon, MonitorDownIcon, ShieldIcon, SwordsIcon, UsersIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useATraiter } from "@/components/administration/use-a-traiter";
import { Decor } from "@/components/noel";
import { Ciel } from "@/components/ramadan";
import { PiedDePage } from "@/components/pied-de-page";
import { SessionMenu } from "@/components/session-menu";
import { estNoel, estRamadan } from "@/lib/images-de-champion";
import { instanceQuery } from "@/lib/instance";
import { sessionQuery } from "@/lib/session";
import { cn } from "@/lib/utils";

/** `aussi` : les pages qui dépendent d'une entrée sans être sous son adresse. */
const navigation = [
  { to: "/soiree", label: "Ce soir", icone: SwordsIcon, aussi: ["/series"] },
  { to: "/historique", label: "Soirées", icone: CalendarDaysIcon, aussi: ["/games"] },
  { to: "/clips", label: "Clips", icone: ClapperboardIcon, aussi: [] },
  { to: "/joueurs", label: "Joueurs", icone: UsersIcon, aussi: ["/classements"] },
  { to: "/companion", label: "Companion", icone: MonitorDownIcon, aussi: [] },
  { to: "/tutoriel", label: "Comment ça marche", icone: CircleHelpIcon, aussi: [] },
] as const;

export function Marque() {
  return (
    <Link to="/" aria-label="Shameless, accueil" className="flex shrink-0 items-center gap-3">
      <img src="/logo.png" alt="" className="size-8 rounded-full object-cover transition-transform duration-500 hover:rotate-[360deg] sm:size-10" />
      <span className="titre hidden text-3xl sm:block">Shameless</span>
    </Link>
  );
}

/** Le shell des pages à session : un en-tête, et toute la largeur pour la page. */
export function AppShell({ children }: { children: ReactNode }) {
  const session = useQuery(sessionQuery);
  const { total: aTraiter } = useATraiter({ enabled: session.data?.isAdmin === true });
  const chemin = useRouterState({ select: (state) => state.location.pathname });
  const ici = (to: string, aussi: readonly string[]) => [to, ...aussi].some((p) => chemin === p || chemin.startsWith(`${p}/`));
  const instance = useQuery(instanceQuery);
  const visiteur = session.data === null;
  // Sur un site privé, un visiteur n'a que l'aide et la page du Companion : pas de navigation.
  const ferme = visiteur && !instance.data?.sitePublic;
  if (visiteur && (ici("/connexion", []) || (ferme && !ici("/tutoriel", ["/companion"])))) return <main>{children}</main>;

  return (
    <>
      <header className="sticky top-0 z-40 flex h-16 items-center gap-1 bg-fond px-3 sm:gap-6 sm:px-6">
        <Marque />
        <nav aria-label="Navigation principale" className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
          {!ferme &&
            navigation.map(({ to, label, icone: Icone, aussi }) => {
              const actif = ici(to, aussi);
              const aide = to === "/tutoriel";
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={actif ? "page" : undefined}
                  className={cn(
                    "relative flex h-16 items-center px-1.5 text-[15px] font-medium whitespace-nowrap sm:px-4",
                    actif ? "text-white after:absolute after:inset-x-2.5 after:bottom-0 after:h-1 after:bg-white" : "text-doux hover:text-white",
                  )}
                >
                  <Icone aria-hidden className={aide ? "size-5 md:mr-2 md:size-4.5" : "mr-2 hidden size-4.5 md:block"} />
                  <span className={aide ? "sr-only md:not-sr-only" : undefined}>{label}</span>
                </Link>
              );
            })}
        </nav>
        {session.data?.isAdmin && (
          <Link
            to="/administration"
            aria-label="Administration"
            aria-current={ici("/administration", []) ? "page" : undefined}
            className={cn(
              "flex h-11 shrink-0 items-center gap-2 rounded-lg px-2 text-[15px] font-medium sm:px-3",
              ici("/administration", []) ? "bg-plan2 text-white" : "text-doux hover:text-white",
            )}
          >
            <ShieldIcon aria-hidden className="size-4.5" />
            <span className="hidden sm:inline">Admin</span>
            {aTraiter > 0 && (
              <span title="À régler" className="chiffre rounded-full bg-or px-2 text-xs font-bold text-black">
                {aTraiter}
              </span>
            )}
          </Link>
        )}
        <SessionMenu />
      </header>
      {estNoel() && <Decor />}
      {estRamadan() && <Ciel />}
      <main key={chemin} className="min-h-[calc(100svh-4rem)]">{children}</main>
      <PiedDePage />
    </>
  );
}

/** Les pages ouvertes par un lien d'accès (ADR 0010) : ni navigation ni session, la Draft prend tout l'écran. */
export function MinimalShell({ children }: { children: ReactNode }) {
  return <main>{children}</main>;
}

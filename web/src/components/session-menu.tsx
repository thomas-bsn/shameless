import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { LogOutIcon, MoonIcon, SettingsIcon, SunIcon, UserRoundIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { BoutonDiscord } from "@/components/accueil-visiteur";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSonCoupe } from "@/lib/draft-sons";
import { myPlayerQuery } from "@/lib/players";
import { sessionQuery } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { useDeconnexion } from "@/lib/use-deconnexion";

/** Le menu de l'utilisateur connecté (sa fiche, ses paramètres, le thème, les sons, la déconnexion), ou le bouton de connexion. */
export function SessionMenu() {
  const session = useQuery(sessionQuery);
  const location = useLocation();
  const [theme, setTheme] = useTheme();
  const { coupe, basculer } = useSonCoupe();
  const logout = useDeconnexion();
  const user = session.data;
  const joueur = useQuery({ ...myPlayerQuery, enabled: !!user });

  if (session.isPending) return null;
  if (!user) return <BoutonDiscord retour={location.href} court />;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Compte de ${user.username}`} className="shrink-0 rounded-full">
          <Avatar className="size-9 sm:size-11">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
            <AvatarFallback>{user.username?.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <div className="px-3 py-2">
          <p className="truncate font-semibold">{joueur.data?.prenom ?? user.username}</p>
          <p className="truncate text-sm text-doux">{joueur.data?.riotId ?? "Connecté avec Discord"}</p>
        </div>
        {joueur.data && (
          <DropdownMenuItem asChild>
            <Link to="/joueurs/$playerId" params={{ playerId: String(joueur.data.id) }}>
              <UserRoundIcon className="size-5" />
              Ma fiche
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link to="/compte">
            <SettingsIcon className="size-5" />
            Paramètres
          </Link>
        </DropdownMenuItem>
        {/* Un clic bascule le thème ; le menu reste ouvert et montre le nouveau réglage. */}
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            setTheme(theme === "dark" ? "light" : "dark");
          }}
        >
          {theme === "dark" ? <MoonIcon className="size-5" /> : <SunIcon className="size-5" />}
          Thème <span className="ml-auto text-doux">{theme === "dark" ? "Sombre" : "Clair"}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            basculer();
          }}
        >
          {coupe ? <VolumeXIcon className="size-5" /> : <Volume2Icon className="size-5" />}
          Sons <span className="ml-auto text-doux">{coupe ? "Coupés" : "Activés"}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={logout.isPending} onSelect={() => logout.mutate({})}>
          <LogOutIcon className="size-5" />
          Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

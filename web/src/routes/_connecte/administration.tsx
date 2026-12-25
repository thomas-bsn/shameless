import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BotIcon, ClapperboardIcon, KeyRoundIcon, ListVideoIcon, SettingsIcon, SirenIcon, UsersIcon } from "lucide-react";
import { AdministrateursAdmin } from "@/components/administration/administrateurs-admin";
import { BotAdmin } from "@/components/administration/bot-admin";
import { ClipsAdmin } from "@/components/administration/clips-admin";
import { GamesAdmin } from "@/components/administration/games-admin";
import { JoueursAdmin } from "@/components/administration/joueurs-admin";
import { Maintenant } from "@/components/administration/maintenant";
import { ReglagesAdmin } from "@/components/administration/reglages-admin";
import { useATraiter } from "@/components/administration/use-a-traiter";
import { Page } from "@/components/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { exigerSession } from "@/lib/session";

/** Les onglets, dans l'ordre. Le premier est celui par défaut (pas de paramètre dans l'adresse). */
const ONGLETS = [
  { id: "maintenant", label: "Maintenant", icone: SirenIcon },
  { id: "joueurs", label: "Joueurs", icone: UsersIcon },
  { id: "games", label: "Games", icone: ListVideoIcon },
  { id: "clips", label: "Clips", icone: ClapperboardIcon },
  { id: "bot", label: "Bot", icone: BotIcon },
  { id: "reglages", label: "Réglages", icone: SettingsIcon },
  { id: "administrateurs", label: "Admins", icone: KeyRoundIcon },
] as const;

const onglets: string[] = ONGLETS.map((o) => o.id);
const ONGLET_PAR_DEFAUT = ONGLETS[0].id;

export const Route = createFileRoute("/_connecte/administration")({
  beforeLoad: exigerSession,
  validateSearch: (search: Record<string, unknown>): { onglet?: string } =>
    typeof search.onglet === "string" && search.onglet !== ONGLET_PAR_DEFAUT && onglets.includes(search.onglet)
      ? { onglet: search.onglet }
      : {},
  component: Administration,
});

function Administration() {
  const { user } = Route.useRouteContext();
  return (
    <Page className="flex flex-col gap-8">
      {user.isAdmin ? (
        <PageAdministration />
      ) : (
        <Alert variant="destructive">
          <AlertTitle>Accès refusé</AlertTitle>
          <AlertDescription>L'administration est réservée aux administrateurs de l'Instance.</AlertDescription>
        </Alert>
      )}
    </Page>
  );
}

function PageAdministration() {
  const { user } = Route.useRouteContext();
  const { onglet = ONGLET_PAR_DEFAUT } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { total } = useATraiter();
  return (
    <Tabs value={onglet} onValueChange={(value) => navigate({ search: value === ONGLET_PAR_DEFAUT ? {} : { onglet: value } })} className="gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="titre text-6xl">Administration</h1>
        <TabsList>
          {ONGLETS.map(({ id, label, icone: Icone }) => (
            <TabsTrigger key={id} value={id}>
              <Icone aria-hidden className="size-4.5" />
              {label}
              {id === "maintenant" && total > 0 && <span className="chiffre rounded-full bg-or px-2 text-xs font-bold text-black">{total}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value="maintenant">
        <Maintenant />
      </TabsContent>
      <TabsContent value="joueurs">
        <JoueursAdmin />
      </TabsContent>
      <TabsContent value="games">
        <GamesAdmin />
      </TabsContent>
      <TabsContent value="clips">
        <ClipsAdmin />
      </TabsContent>
      <TabsContent value="bot">
        <BotAdmin superadmin={user.role === "Superadministrateur"} />
      </TabsContent>
      <TabsContent value="reglages">
        <ReglagesAdmin superadmin={user.role === "Superadministrateur"} />
      </TabsContent>
      <TabsContent value="administrateurs">
        <AdministrateursAdmin moiDiscordId={user.discordUserId} />
      </TabsContent>
    </Tabs>
  );
}

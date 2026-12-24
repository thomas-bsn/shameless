import { useQueryClient } from "@tanstack/react-query";
import { SearchIcon, ShieldCheckIcon, ShieldOffIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateLabel } from "@/lib/dates";

type Utilisateur = Schemas["UtilisateurResponse"];

const pseudoDe = (u: Utilisateur) => u.username ?? `Compte ${u.discordUserId}`;

/** L'onglet Admins : ceux qui ont le rôle, et les Utilisateurs à qui le donner (ADR 0017). */
export function AdministrateursAdmin({ moiDiscordId }: { moiDiscordId: string | null | undefined }) {
  const queryClient = useQueryClient();
  const utilisateurs = $api.useQuery("get", "/utilisateurs");
  const [recherche, setRecherche] = useState("");
  const options = { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["get", "/utilisateurs"] }) };
  const promouvoir = $api.useMutation("put", "/utilisateurs/{discordId}/administrateur", options);
  const retirer = $api.useMutation("delete", "/utilisateurs/{discordId}/administrateur", options);

  if (utilisateurs.isPending) return <LoadingRows />;
  if (utilisateurs.isError) return <ErrorAlert error={utilisateurs.error} />;

  const enCours = promouvoir.isPending || retirer.isPending;
  const params = (u: Utilisateur) => ({ params: { path: { discordId: u.discordUserId } } });
  const terme = recherche.trim().toLowerCase();
  const admins = utilisateurs.data
    .filter((u) => u.role !== "Utilisateur")
    .sort((a, b) => Number(b.role === "Superadministrateur") - Number(a.role === "Superadministrateur"));
  const autres = utilisateurs.data.filter((u) => u.role === "Utilisateur" && pseudoDe(u).toLowerCase().includes(terme));

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section aria-labelledby="admins" className="flex flex-col gap-3">
        <h2 id="admins" className="titre text-4xl">
          Ils ont les clés
        </h2>
        <ul className="flex flex-col gap-2">
          {admins.map((u) => (
            <Ligne key={u.discordUserId} utilisateur={u} sous={sousTitre(u, u.discordUserId === moiDiscordId)}>
              {u.role === "Administrateur" && u.discordUserId !== moiDiscordId && (
                <Button variant="ghost" aria-label={`Retirer le rôle de ${pseudoDe(u)}`} disabled={enCours} onClick={() => retirer.mutate(params(u))}>
                  <ShieldOffIcon />
                  Retirer
                </Button>
              )}
            </Ligne>
          ))}
        </ul>
        {retirer.isError && <ErrorAlert error={retirer.error} />}
      </section>

      <section aria-labelledby="nommer" className="flex flex-col gap-3">
        <h2 id="nommer" className="titre text-4xl">
          Nommer quelqu'un
        </h2>
        <label className="relative">
          <SearchIcon aria-hidden className="absolute top-3 left-3.5 size-5 text-doux" />
          <Input
            type="search"
            aria-label="Rechercher un utilisateur"
            placeholder="Pseudo Discord"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            className="pl-11"
          />
        </label>
        {promouvoir.isError && <ErrorAlert error={promouvoir.error} />}
        {autres.length === 0 && <p className="text-doux">Aucun utilisateur.</p>}
        <ul className="flex flex-col gap-2">
          {autres.map((u) => (
            <Ligne key={u.discordUserId} utilisateur={u}>
              <Button variant="outline" aria-label={`Promouvoir ${pseudoDe(u)}`} disabled={enCours} onClick={() => promouvoir.mutate(params(u))}>
                <ShieldCheckIcon />
                Nommer admin
              </Button>
            </Ligne>
          ))}
        </ul>
        <p className="text-sm text-doux">Seuls ceux qui se sont déjà connectés au site apparaissent ici.</p>
      </section>
    </div>
  );
}

const sousTitre = (u: Utilisateur, estMoi: boolean) => {
  if (u.role === "Superadministrateur") return "Superadmin, défini en ligne de commande";
  const promotion = u.promotedBy && u.promotedAt ? `Admin, promu par ${u.promotedBy} le ${dateLabel(u.promotedAt)}` : "Admin";
  return estMoi ? `${promotion}. Tu ne peux pas te retirer ton propre rôle.` : promotion;
};

function Ligne({ utilisateur: u, sous, children }: { utilisateur: Utilisateur; sous?: string; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-4 rounded-xl bg-plan p-3">
      <Avatar className="size-12">
        {u.avatarUrl && <AvatarImage src={u.avatarUrl} alt="" />}
        <AvatarFallback>{pseudoDe(u).slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{pseudoDe(u)}</span>
        {sous && <span className="text-sm text-doux">{sous}</span>}
      </span>
      {children}
    </li>
  );
}

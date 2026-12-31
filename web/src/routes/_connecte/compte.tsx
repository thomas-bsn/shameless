import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRightIcon, CameraIcon, CrownIcon, ImageIcon, LinkIcon, MoonIcon, RefreshCwIcon, ShieldIcon, SunIcon, UnlinkIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { $api, type Schemas } from "@/api/client";
import { AddPlayerDialog } from "@/components/add-player-dialog";
import { EmblemeDeRang } from "@/components/emblemes-de-rang";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { Seg } from "@/components/seg";
import { SelecteurDePeak, type Peak } from "@/components/selecteur-de-peak";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApparenceDialog } from "@/components/apparence-dialog";
import type { Partie } from "@/lib/apparence";
import { splashUrl } from "@/lib/images-de-champion";
import { matchesPlayer, myPlayerQuery } from "@/lib/players";
import { problemMessage } from "@/lib/problem";
import { normalizeTier, rankLabel, roleDeJeu, roleLabel } from "@/lib/ranks";
import { useTheme } from "@/lib/theme";
import { useDeconnexion, useSuppressionDuCompte } from "@/lib/use-deconnexion";
import { useJoueurs } from "@/lib/use-joueurs";
import { cn } from "@/lib/utils";
import { exigerSession } from "@/lib/session";

export const Route = createFileRoute("/_connecte/compte")({
  beforeLoad: exigerSession,
  component: Compte,
});

type Player = Schemas["PlayerDto"];

const ROLES = ["Top", "Jungle", "Mid", "Adc", "Support"] as const;

function Compte() {
  const myPlayer = useQuery(myPlayerQuery);

  return (
    <div className="flex flex-col gap-2 overflow-x-clip pb-20">
      <CompteDiscord />
      {/* Le mur déborde de chaque côté : la pente ne découvre jamais le bord de l'écran. */}
      <div className="cascade grid gap-2 lg:-mx-16 lg:grid-cols-[minmax(0,50fr)_minmax(0,13fr)_minmax(0,37fr)]">
        {myPlayer.data ? (
          <>
            <JoueurLie player={myPlayer.data} />
            <RolePrincipal mainRole={myPlayer.data.mainRole} />
            <PeakDuJoueur player={myPlayer.data} />
          </>
        ) : myPlayer.isPending ? (
          <Skeleton className="h-96 rounded-none lg:col-span-2 lg:-skew-x-7" />
        ) : (
          <Lame titre="Joueur lié" cote="gauche" large>
            {myPlayer.isError ? (
              <Alert variant="destructive">
                <AlertDescription>{problemMessage(myPlayer.error)}</AlertDescription>
              </Alert>
            ) : (
              <>
                <p className="text-doux">Aucun joueur n'est lié à ton compte Discord.</p>
                <p>Lie ton compte Riot pour retrouver tes games, tes stats et ton cost.</p>
                <FormulaireDeLiaison />
              </>
            )}
          </Lame>
        )}
        <Preferences large={!!myPlayer.data} />
      </div>
    </div>
  );
}

/** Un morceau du mur penché, repéré comme région par son titre. Deux par rangée ; droits et empilés sur un écran étroit. */
function Lame({
  titre,
  cote,
  large = false,
  fond,
  className,
  children,
}: {
  titre: string;
  cote: "gauche" | "droite";
  large?: boolean;
  /** Une image derrière le contenu : la lame garde alors les couleurs sombres dans les deux thèmes. */
  fond?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={titre} className={cn("relative min-w-0 overflow-hidden bg-plan lg:-skew-x-7", large && "lg:col-span-2", fond && "scene")}>
      {fond && <div aria-hidden className="absolute inset-0 lg:-inset-x-16 lg:skew-x-7">{fond}</div>}
      <div
        className={cn(
          "relative flex h-full flex-col items-start gap-4 px-4 py-7 lg:skew-x-7 lg:px-16",
          cote === "gauche" ? "lg:pl-[calc(4vw+64px)]" : "lg:pr-[calc(4vw+64px)]",
          className,
        )}
      >
        <h2 className="titre text-[34px]">{titre}</h2>
        {children}
      </div>
    </section>
  );
}

/** Photo, pseudo, bannière et rôle du Compte Discord, avec le rafraîchissement à la demande. */
function CompteDiscord() {
  const { user } = Route.useRouteContext();
  const { data: player, isPending } = useQuery(myPlayerQuery);
  const [aModifier, setAModifier] = useState<Partie | null>(null);
  const nom = user.username ?? "";

  // Le rafraîchissement passe par l'API puis Discord : il demande une vraie navigation, pas un fetch.
  const rafraichir = () =>
    window.location.assign(`/api/auth/discord/refresh?returnUrl=${encodeURIComponent("/compte")}`);

  return (
    <div className="scene relative flex min-h-105 items-end overflow-hidden bg-fond px-4 pt-48 pb-6 lg:h-[50vh] lg:px-[4vw] lg:pt-0 lg:pb-8">
      {user.banniereChoisieUrl ? (
        <img src={user.banniereChoisieUrl} alt="Ma bannière" className="portrait object-[50%_22%]" />
      ) : user.bannerUrl ? (
        <img src={user.bannerUrl} alt="Bannière Discord" className="portrait" />
      ) : player ? (
        <PortraitJoueur large playerId={player.id} prenom={player.prenom} className="object-[50%_22%]" />
      ) : (
        !isPending && <FondSansJoueur couleur={user.bannerColor} />
      )}
      <div className="absolute inset-0 bg-linear-to-t from-fond from-3% via-fond/40 via-40% to-transparent to-75%" />
      <div className="relative flex w-full flex-wrap items-end gap-4 lg:gap-7">
        <button type="button" aria-label="Changer la photo" onClick={() => setAModifier("Photo")} className="group relative rounded-full">
          <Avatar className="size-28 ring-5 ring-white lg:size-41">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
            <AvatarFallback className="titre text-6xl">{nom.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="absolute right-0 bottom-0 flex size-11 items-center justify-center rounded-full bg-white text-black ring-5 ring-fond transition group-hover:scale-110">
            <CameraIcon aria-hidden className="size-4.5" />
          </span>
        </button>
        <div className="min-w-60 flex-1">
          {/* Un pseudo Discord va jusqu'à 32 caractères : un long rétrécit au lieu de prendre tout l'écran. */}
          <h1 className={cn("titre wrap-anywhere", nom.length > 10 ? "text-[clamp(44px,5vw,80px)]" : "text-[clamp(76px,10vw,164px)]")}>{nom}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3">
            <span className="text-zinc-300">Compte Discord</span>
            {user.role === "Superadministrateur" && (
              <Badge className="text-sm [&>svg]:size-4">
                <CrownIcon aria-hidden />
                Superadmin
              </Badge>
            )}
            {user.role === "Administrateur" && (
              <Badge variant="secondary" className="text-sm [&>svg]:size-4">
                <ShieldIcon aria-hidden />
                Admin
              </Badge>
            )}
            {player && (
              <Link
                to="/joueurs/$playerId"
                params={{ playerId: String(player.id) }}
                className="inline-flex min-h-11 items-center gap-1.5 text-zinc-300 underline-offset-4 hover:text-white hover:underline"
              >
                Voir mon profil public
                <ArrowRightIcon aria-hidden className="size-4" />
              </Link>
            )}
          </div>
        </div>
        <div className="flex w-full flex-wrap gap-2 lg:w-auto">
          <Button variant="outline" onClick={() => setAModifier("Banniere")}>
            <ImageIcon />
            Changer la bannière
          </Button>
          <Button variant="outline" onClick={rafraichir}>
            <RefreshCwIcon />
            Rafraîchir depuis Discord
          </Button>
        </div>
      </div>
      {aModifier && <ApparenceDialog partieInitiale={aModifier} user={user} onFermer={() => setAModifier(null)} />}
    </div>
  );
}

/** Ni bannière ni Joueur : la couleur d'accent du Compte Discord, à défaut l'illustration fixe de « Ce soir ». */
function FondSansJoueur({ couleur }: { couleur: string | null }) {
  if (!couleur || !/^#[0-9a-f]{6}$/i.test(couleur)) {
    return <img src={splashUrl("Caitlyn", 19)} alt="" className="portrait object-[50%_22%]" />;
  }
  return (
    <svg aria-hidden className="absolute inset-0 size-full">
      <rect width="100%" height="100%" fill={couleur} />
    </svg>
  );
}

/** Le Joueur lié : RiotId, Comptes Discord, changement et déliage. */
function JoueurLie({ player }: { player: Player }) {
  const { user } = Route.useRouteContext();
  const fiche = $api.useQuery("get", "/players/{playerId}/fiche", { params: { path: { playerId: player.id } } });
  const joueur = useJoueurs().get(player.id);
  const [changement, setChangement] = useState(false);
  const [delier, setDelier] = useState(false);
  const changer = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const unlink = $api.useMutation("delete", "/players/link", {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: myPlayerQuery.queryKey });
      setDelier(false);
    },
  });
  // Le champion favori est déjà en haut de page quand il n'y a pas de bannière : ici, un autre des siens.
  const champion = joueur?.meilleursChampions.find((c) => c !== joueur.championFavori) ?? player.championFavori;

  return (
    <>
      <Lame
        titre="Joueur lié"
        cote="gauche"
        large
        fond={
          <>
            <PortraitJoueur large playerId={player.id} prenom={player.prenom} champion={champion} className="object-[50%_24%]" />
            <div className="absolute inset-0 bg-linear-to-r from-fond/95 from-30% to-fond/50" />
          </>
        }
      >
        <p className="titre text-[clamp(46px,5vw,76px)] wrap-anywhere">{player.riotId}</p>
        <div className="flex flex-wrap gap-2">
          <Button ref={changer} variant="outline" aria-expanded={changement} onClick={() => setChangement((v) => !v)}>
            <LinkIcon />
            Changer de joueur
          </Button>
          <Button variant="outline" className="text-rouge" onClick={() => setDelier(true)}>
            <UnlinkIcon />
            Me délier
          </Button>
        </div>
        {changement && (
          <FormulaireDeLiaison
            joueurLieId={player.id}
            onLie={() => {
              setChangement(false);
              changer.current?.focus();
            }}
          />
        )}
        <ComptesDiscordLies comptes={fiche.data?.comptesDiscord ?? []} moi={user.discordUserId} />
        <AvertissementLiaison />
      </Lame>
      <Dialog open={delier} onOpenChange={setDelier}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Délier mon joueur ?</DialogTitle>
            <DialogDescription>
              Seul le lien avec {player.prenom} disparaît. Le joueur et ses stats restent, ton compte Discord aussi, et tu
              pourras te relier ensuite.
            </DialogDescription>
          </DialogHeader>
          {unlink.isError && (
            <Alert variant="destructive">
              <AlertDescription>{problemMessage(unlink.error)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDelier(false)}>
              Annuler
            </Button>
            <Button variant="destructive" disabled={unlink.isPending} onClick={() => unlink.mutate({})}>
              Délier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Le rôle principal, en grand ; pas encore connu, les cinq rôles éteints. */
function RolePrincipal({ mainRole }: { mainRole: string | null }) {
  const role = roleDeJeu(mainRole);

  return (
    <Lame
      titre="Rôle principal"
      cote="droite"
      fond={role && <IconeRole role={role} decoratif className="absolute -right-10 -bottom-16 size-72 opacity-10 lg:right-0 lg:-bottom-24 lg:size-112" />}
    >
      {role ? (
        <div className="flex items-center gap-5 lg:flex-col lg:items-start">
          {/* L'icône de Support touche les bords de son cadre, les autres non. */}
          <IconeRole role={role} decoratif className={cn("size-24 drop-shadow-[0_0_28px_#c8aa6e66] lg:size-40", role !== "Support" && "-ml-2.5 lg:-ml-4")} />
          <p className="titre text-7xl lg:text-8xl">{roleLabel(mainRole)}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 lg:pt-6">
          <div aria-hidden className="flex gap-3 opacity-35 grayscale">
            {ROLES.map((r) => (
              <IconeRole key={r} role={r} decoratif className="size-11" />
            ))}
          </div>
          <p className="titre text-4xl">Pas encore connu</p>
          <p className="text-sm text-doux">Ce sera la voie la plus jouée sur tes 15 dernières SoloQ.</p>
        </div>
      )}
    </Lame>
  );
}

/** Le peak déclaré par le Joueur : son emblème en grand, à régler ou effacer. */
function PeakDuJoueur({ player }: { player: Player }) {
  const [ouvert, setOuvert] = useState(false);
  const [effacer, setEffacer] = useState(false);
  const regler = useRef<HTMLButtonElement>(null);
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: myPlayerQuery.queryKey });
  const fermer = () => {
    setOuvert(false);
    regler.current?.focus();
  };
  const peakEfface = $api.useMutation("delete", "/players/peak", {
    onSuccess: async () => {
      await refresh();
      setEffacer(false);
    },
  });
  const peak = $api.useMutation("post", "/players/peak", {
    onSuccess: async () => {
      await refresh();
      fermer();
    },
  });
  const aUnPeak = normalizeTier(player.peakTier) !== "UNRANKED";

  return (
    <>
      <Lame titre="Peak" cote="gauche">
        {aUnPeak ? (
          <div className="flex items-center gap-5">
            <EmblemeDeRang tier={player.peakTier} className="size-23 shrink-0 lg:size-29" />
            <div className="flex flex-col gap-2">
              <p className="titre text-[clamp(32px,3.2vw,46px)]">{rankLabel(player.peakTier, player.peakDivision, player.peakLp)}</p>
              {player.peakSeason && <Badge variant="secondary">{player.peakSeason}</Badge>}
            </div>
          </div>
        ) : (
          <p className="text-doux">Le plus haut rang que tu as atteint. Tu ne l'as pas encore réglé.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button ref={regler} variant="outline" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
            Régler mon peak
          </Button>
          {!ouvert && aUnPeak && (
            <Button variant="outline" className="text-rouge" onClick={() => setEffacer(true)}>
              Effacer mon peak
            </Button>
          )}
        </div>
        {ouvert && (
          <SelecteurDePeak
            initial={aUnPeak ? (player as Peak) : null}
            enCours={peak.isPending}
            erreur={peak.error}
            onAnnuler={fermer}
            onValider={(valeur) => peak.mutate({ body: valeur })}
          />
        )}
      </Lame>
      <Dialog open={effacer} onOpenChange={setEffacer}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Effacer mon peak ?</DialogTitle>
            <DialogDescription>Ton peak manuel disparaît. Tu pourras en saisir un autre ensuite.</DialogDescription>
          </DialogHeader>
          {peakEfface.isError && (
            <Alert variant="destructive">
              <AlertDescription>{problemMessage(peakEfface.error)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEffacer(false)}>
              Annuler
            </Button>
            <Button variant="destructive" disabled={peakEfface.isPending} onClick={() => peakEfface.mutate({})}>
              Effacer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Tous les Comptes Discord liés au Joueur, le principal (celui de la photo et de l'identité affichées) marqué. */
function ComptesDiscordLies({ comptes, moi }: { comptes: Schemas["CompteDiscordLie"][]; moi: string | null | undefined }) {
  if (comptes.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <p className="text-doux">Comptes Discord liés à ce joueur</p>
      <ul aria-label="Comptes Discord liés" className="flex flex-col gap-1.5">
        {comptes.map((c) => (
          <li key={c.discordId} className="flex flex-wrap items-center gap-2">
            <Avatar className="size-6">
              {c.avatarUrl && <AvatarImage src={c.avatarUrl} alt="" />}
              <AvatarFallback className="text-xs">{c.username?.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="font-medium">{c.username ?? c.discordId}</span>
            {c.principal && <Badge variant="secondary">Principal</Badge>}
            {c.discordId === moi && <span className="text-doux">(toi)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Le lien est libre : personne ne vérifie qui se lie à qui (ADR 0018). */
function AvertissementLiaison() {
  return (
    <p className="max-w-[62ch] text-sm text-doux">
      Le lien n'est pas vérifié : n'importe quel compte Discord peut se lier à n'importe quel joueur. Le premier Discord
      lié donne la photo et l'identité affichées.
    </p>
  );
}

function FormulaireDeLiaison({ joueurLieId, onLie }: { joueurLieId?: number; onLie?: () => void }) {
  const [search, setSearch] = useState("");
  const [ajout, setAjout] = useState(false);
  const queryClient = useQueryClient();
  const players = $api.useQuery("get", "/players");
  const link = $api.useMutation("post", "/players/link", {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: myPlayerQuery.queryKey });
      onLie?.();
    },
  });

  const candidates = (players.data ?? []).filter((p) => p.id !== joueurLieId && matchesPlayer(p, search));

  return (
    <div className="flex w-full max-w-2xl flex-col gap-3">
        <h3 className="titre text-2xl">{joueurLieId ? "Changer de joueur" : "Lier mon compte à un joueur"}</h3>
        {joueurLieId === undefined && <AvertissementLiaison />}
        <Input
          type="search"
          aria-label="Chercher un joueur"
          placeholder="Prénom ou RiotId"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {link.isError && (
          <Alert variant="destructive">
            <AlertDescription>{problemMessage(link.error)}</AlertDescription>
          </Alert>
        )}
        {players.isError && (
          <Alert variant="destructive">
            <AlertDescription>{problemMessage(players.error)}</AlertDescription>
          </Alert>
        )}
        <ul className="flex max-h-80 flex-col divide-y overflow-y-auto">
          {candidates.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 py-2">
              <div>
                <p className="font-medium">{p.prenom}</p>
                <p className="text-xs text-doux">{p.riotId}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                aria-label={`Lier ${p.prenom}`}
                disabled={link.isPending}
                onClick={() => link.mutate({ body: { playerId: p.id } })}
              >
                Lier
              </Button>
            </li>
          ))}
        </ul>
        {joueurLieId === undefined && (
          <Button variant="outline" className="self-start" onClick={() => setAjout(true)}>
            Je ne suis pas dans la liste
          </Button>
        )}
        <AddPlayerDialog open={ajout} onOpenChange={setAjout} onAjoute={(playerId) => link.mutate({ body: { playerId } })} />
    </div>
  );
}

function Preferences({ large }: { large?: boolean }) {
  const [theme, setTheme] = useTheme();
  const logout = useDeconnexion();

  return (
    <Lame titre="Préférences" cote="droite" large={large}>
      <div className="flex w-full flex-col divide-y divide-trait">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
          <span className="text-doux">Thème</span>
          <Seg
            label="Thème"
            valeur={theme}
            onChange={setTheme}
            options={[
              [
                "dark",
                <>
                  <MoonIcon className="size-4.5" />
                  Sombre
                </>,
              ],
              [
                "light",
                <>
                  <SunIcon className="size-4.5" />
                  Clair
                </>,
              ],
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
          <span className="text-doux">Session</span>
          <Button variant="outline" disabled={logout.isPending} onClick={() => logout.mutate({})}>
            Se déconnecter
          </Button>
        </div>
        <SupprimerMonCompte />
      </div>
    </Lame>
  );
}

function SupprimerMonCompte() {
  const [ouvert, setOuvert] = useState(false);
  const supprimer = useSuppressionDuCompte();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
      <span className="text-doux">Compte</span>
      <Button variant="outline" onClick={() => setOuvert(true)}>
        Supprimer mon compte
      </Button>
      <Dialog open={ouvert} onOpenChange={setOuvert}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Supprimer ton compte ?</DialogTitle>
            <DialogDescription>
              Ton profil, tes images, ton rôle sur le site et le lien avec ton joueur sont effacés, sans retour possible. Ton joueur, ses games et ses stats restent, comme tes clips, tes votes et tes pronostics.
            </DialogDescription>
          </DialogHeader>
          {supprimer.isError && (
            <Alert variant="destructive">
              <AlertDescription>{problemMessage(supprimer.error)}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOuvert(false)}>
              Annuler
            </Button>
            <Button variant="destructive" disabled={supprimer.isPending} onClick={() => supprimer.mutate({})}>
              Supprimer définitivement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

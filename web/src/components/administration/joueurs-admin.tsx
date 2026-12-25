import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ImageOffIcon, LinkIcon, PencilIcon, PlusIcon, SearchIcon, Undo2Icon, UserMinusIcon, XIcon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ActualisationRiotPanel, BoutonActualiserJoueur } from "@/components/administration/actualisation-riot";
import { EmblemeDeRang } from "@/components/emblemes-de-rang";
import { Pagination } from "@/components/pagination";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { LogoDuCost } from "@/components/rank";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { SelecteurDePeak } from "@/components/selecteur-de-peak";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { COST_TIERS, costText, costTier } from "@/lib/cost";
import { matchesPlayer } from "@/lib/players";
import { rankLabel } from "@/lib/ranks";
import { costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";

type Joueur = Schemas["PlayerDto"];

const COST_MIN = 1;
const COST_MAX = 6;
const PALIERS = [...COST_TIERS].reverse();
const PAR_PAGE = 15;

/** Les joueurs : le cost se règle sur la barre de chacun, le reste de sa fiche en ouvrant sa ligne. */
export function JoueursAdmin() {
  const players = $api.useQuery("get", "/players");
  if (players.isPending) return <LoadingRows />;
  if (players.isError) return <ErrorAlert error={players.error} />;
  if (players.data.length === 0) return <p className="text-doux">Aucun joueur.</p>;
  return <Barres joueurs={players.data} />;
}

function Barres({ joueurs }: { joueurs: Joueur[] }) {
  const queryClient = useQueryClient();
  const costs = useQueries({
    queries: joueurs.map((p) => $api.queryOptions("get", "/players/{playerId}/cost", { params: { path: { playerId: p.id } } })),
  });
  const etats = new Map(joueurs.map((p, i) => [p.id, costs[i]]));
  const [regles, setRegles] = useState<Record<number, number>>({});
  const [recherche, setRecherche] = useState("");
  const [page, setPage] = useState(0);
  const [ouvert, setOuvert] = useState<number | null>(null);
  const [enregistrement, setEnregistrement] = useState<{ enCours: boolean; erreur: unknown }>({ enCours: false, erreur: null });
  const enregistrer = $api.useMutation("put", "/players/{playerId}/cost");

  const depart = (p: Joueur) => etats.get(p.id)?.data?.costDeDepart ?? p.currentCost;
  const cost = (p: Joueur) => regles[p.id] ?? depart(p);
  const modifies = joueurs.filter((p) => cost(p) !== depart(p));

  const enregistrerTout = async () => {
    setEnregistrement({ enCours: true, erreur: null });
    let erreur: unknown = null;
    try {
      for (const p of modifies) {
        await enregistrer.mutateAsync({ params: { path: { playerId: p.id } }, body: { cost: cost(p) } });
      }
    } catch (e) {
      erreur = e;
    }
    // Un réglage enregistré devient le cost de départ : seuls ceux qui ont échoué restent « modifiés ».
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["get", "/players/{playerId}/cost"] }),
      queryClient.invalidateQueries({ queryKey: ["get", "/players"] }),
    ]);
    if (erreur === null) setRegles({});
    setEnregistrement({ enCours: false, erreur });
  };

  // Rangés par cost enregistré : une ligne ne saute pas pendant qu'on la règle.
  const liste = joueurs
    .filter((p) => matchesPlayer(p, recherche))
    .sort((a, b) => depart(b) - depart(a) || a.prenom.localeCompare(b.prenom, "fr", { numeric: true }));
  const pages = Math.ceil(liste.length / PAR_PAGE);
  const pageVue = Math.min(page, Math.max(0, pages - 1));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-doux">Glisse la barre d'un joueur pour fixer son cost de départ : les games suivantes ne l'écrasent plus. Clique sur lui pour modifier sa fiche.</p>
        <label className="relative">
          <SearchIcon aria-hidden className="absolute top-3 left-3.5 size-5 text-doux" />
          <Input
            type="search"
            aria-label="Rechercher un joueur"
            placeholder="Chercher un joueur"
            value={recherche}
            onChange={(e) => {
              setRecherche(e.target.value);
              setPage(0);
            }}
            className="w-56 pl-11"
          />
        </label>
      </div>
      <ActualisationRiotPanel />

      {liste.length === 0 && <p className="text-doux">Aucun joueur ne correspond.</p>}
      <ul aria-label="Joueurs" className="flex flex-col gap-1.5">
        {liste.slice(pageVue * PAR_PAGE, (pageVue + 1) * PAR_PAGE).map((p) => (
          <Ligne
            key={p.id}
            joueur={p}
            cost={cost(p)}
            depart={depart(p)}
            etat={etats.get(p.id)}
            ouvert={ouvert === p.id}
            onOuvrir={() => setOuvert(ouvert === p.id ? null : p.id)}
            onRegler={(valeur) => setRegles((tous) => ({ ...tous, [p.id]: valeur }))}
          />
        ))}
      </ul>
      <Pagination page={pageVue} pages={pages} onPage={setPage} />

      {modifies.length > 0 && (
        <div role="region" aria-label="Costs modifiés" className="surgit sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3 pl-5 text-black shadow-2xl">
          <span>
            {modifies.length > 5 ? (
              <strong>{modifies.length} joueurs modifiés</strong>
            ) : (
              modifies.map((p) => (
                <span key={p.id} className="mr-4 inline-block">
                  <strong>{p.prenom}</strong> {costText(depart(p))} devient {costText(cost(p))}
                </span>
              ))
            )}
          </span>
          <span className="flex gap-2">
            <button type="button" className="min-h-11 px-4 font-medium" disabled={enregistrement.enCours} onClick={() => setRegles({})}>
              Annuler
            </button>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-black px-5 font-semibold text-white disabled:opacity-40"
              disabled={enregistrement.enCours}
              onClick={() => void enregistrerTout()}
            >
              Enregistrer
            </button>
          </span>
        </div>
      )}
      {enregistrement.erreur !== null && <ErrorAlert error={enregistrement.erreur} />}

    </div>
  );
}

function Ligne({
  joueur,
  cost,
  depart,
  etat,
  ouvert,
  onOuvrir,
  onRegler,
}: {
  joueur: Joueur;
  cost: number;
  depart: number;
  etat: { data?: Schemas["PlayerCostResponse"]; error: unknown } | undefined;
  ouvert: boolean;
  onOuvrir: () => void;
  onRegler: (cost: number) => void;
}) {
  const palier = costTier(cost);
  const modifie = cost !== depart;
  const peak = joueur.peakTier !== null && joueur.peakTier !== "UNRANKED" ? rankLabel(joueur.peakTier, joueur.peakDivision, null) : null;
  return (
    <li aria-label={joueur.prenom} className={cn("group/ligne overflow-hidden rounded-xl bg-plan transition-shadow", modifie && "ring-2 ring-or ring-inset")}>
      <div className="grid grid-cols-[92px_minmax(0,1fr)_auto] items-center gap-x-4 pr-3 md:grid-cols-[320px_170px_minmax(0,1fr)_auto_auto] md:gap-x-5">
        <button
          type="button"
          aria-label={`Modifier la fiche de ${joueur.prenom}`}
          aria-expanded={ouvert}
          onClick={onOuvrir}
          className="col-span-2 flex min-w-0 items-center gap-4 self-stretch pr-2 text-left md:col-span-1 md:gap-5"
        >
          <span className="relative -ml-3 h-18 w-26 shrink-0 skew-x-[-7deg] overflow-hidden border-r-3 border-fond md:w-34">
            <span className="absolute inset-y-0 -inset-x-3 skew-x-[7deg]">
              <PortraitJoueur large playerId={joueur.id} prenom={joueur.prenom} className="object-[50%_18%] transition-transform duration-500 group-hover/ligne:scale-110" />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="titre truncate text-3xl">{joueur.prenom}</span>
              <PencilIcon aria-hidden className={cn("size-4 shrink-0", ouvert ? "text-white" : "text-doux")} />
            </span>
            <span className="block truncate text-sm text-doux">{joueur.riotId}</span>
          </span>
        </button>
        <button
          type="button"
          aria-label={`Peak de ${joueur.prenom} : ${peak ?? "à renseigner"}`}
          aria-expanded={ouvert}
          onClick={onOuvrir}
          className={cn(
            "order-1 col-span-2 mb-1 ml-3 flex min-h-12 items-center gap-2.5 rounded-lg px-2 text-left hover:bg-plan2 md:order-none md:col-span-1 md:m-0",
            ouvert && "bg-plan2",
          )}
        >
          {peak ? <EmblemeDeRang tier={joueur.peakTier} className="size-10 shrink-0" /> : <PlusIcon aria-hidden className="mx-2.5 size-5 shrink-0 text-doux" />}
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-medium">{peak ?? "Ajouter"}</span>
            <span className="text-sm text-doux">Peak{peak && joueur.peakSeason ? ` ${joueur.peakSeason}` : ""}</span>
          </span>
        </button>
        <Barre joueur={joueur} cost={cost} onRegler={onRegler} />
        <output aria-label={`Cost de départ de ${joueur.prenom}`} className="flex flex-col items-end md:w-36">
          <span className="flex items-center gap-2">
            <LogoDuCost tier={palier} className="size-9" />
            <span className={cn("titre text-3xl", costTierTexte[palier])}>{palier}</span>
            <span className="titre text-4xl">{costText(cost)}</span>
          </span>
          {etat?.data && <span className="text-xs whitespace-nowrap text-doux">{etat.data.sourceDuCostDeDepart === "FixeParAdmin" ? "Fixé à la main" : "Calculé"}</span>}
        </output>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remettre ${joueur.prenom} à ${costText(depart)}`}
          title={`Remettre à ${costText(depart)}`}
          className={cn("order-2 justify-self-end md:order-none", !modifie && "invisible")}
          onClick={() => onRegler(depart)}
        >
          <Undo2Icon />
        </Button>
      </div>
      {etat?.error != null && <ErrorAlert error={etat.error} />}
      {ouvert && <FicheAModifier joueur={joueur} />}
    </li>
  );
}

/** Les bornes des paliers en dixièmes de cost au-dessus de 1, sur les 50 de l'échelle. */
const BORNES = [5, 15, 25, 35, 45];
/** Le cost au milieu de chaque palier : au-delà, sa lettre est sur la partie remplie. */
const MILIEUX = [1.25, 2, 3, 4, 5, 5.75];

/**
 * La barre se remplit jusqu'au cost, dans la couleur du palier, sous un curseur natif. Les paliers sont à l'échelle :
 * D et SS n'ont qu'un demi-point (1 à 1,4 et 5,5 à 6).
 */
function Barre({ joueur, cost, onRegler }: { joueur: Joueur; cost: number; onRegler: (cost: number) => void }) {
  const degrade = useId();
  const palier = costTier(cost);
  return (
    <span className="relative order-3 col-span-full mx-3 mb-3 block h-11 skew-x-[-7deg] md:order-none md:col-span-1 md:m-0">
      <span aria-hidden className="absolute inset-x-1.5 inset-y-1 overflow-hidden rounded-sm bg-fond">
        <svg viewBox="0 0 50 1" preserveAspectRatio="none" className={cn("absolute inset-0 size-full", costTierTexte[palier])}>
          <linearGradient id={degrade}>
            <stop offset="0" stopColor="currentColor" stopOpacity="0.12" />
            <stop offset="1" stopColor="currentColor" />
          </linearGradient>
          <rect width={(cost - COST_MIN) * 10} height="1" fill={`url(#${degrade})`} />
          {BORNES.map((x) => (
            <line key={x} x1={x} x2={x} y1="0" y2="1" strokeWidth="2" vectorEffect="non-scaling-stroke" className="stroke-plan" />
          ))}
        </svg>
        <span className="absolute inset-0 grid grid-cols-[1fr_2fr_2fr_2fr_2fr_1fr]">
          {PALIERS.map((t, i) => (
            <span
              key={t}
              className={cn("titre flex skew-x-[7deg] items-center justify-center text-xl", cost <= MILIEUX[i]! ? "text-doux" : t === palier ? "text-black" : "text-white")}
            >
              {t}
            </span>
          ))}
        </span>
      </span>
      <input
        type="range"
        aria-label={`Cost de ${joueur.prenom}`}
        aria-valuetext={`${costText(cost)}, palier ${palier}`}
        min={COST_MIN}
        max={COST_MAX}
        step={0.1}
        value={cost}
        onChange={(e) => onRegler(Number(e.target.value))}
        className="curseur absolute inset-0 size-full"
      />
    </span>
  );
}

/** La fiche ouverte sous la ligne. Chaque partie s'enregistre seule, et la fiche reste ouverte. */
function FicheAModifier({ joueur }: { joueur: Joueur }) {
  return (
    <div role="region" aria-label={`Fiche de ${joueur.prenom}`} className="deplie flex flex-col gap-7 border-t border-trait p-4 sm:p-5">
      <div className="grid gap-x-10 gap-y-7 lg:grid-cols-3">
        <Identite key={`${joueur.prenom} ${joueur.riotId}`} joueur={joueur} />
        <ComptesDiscord joueur={joueur} />
        <section className="flex flex-col items-start gap-3">
          <h3 className="titre text-3xl">Rang actuel</h3>
          <span className="flex items-center gap-3">
            <EmblemeDeRang tier={joueur.rankTier} className="size-12" />
            {rankLabel(joueur.rankTier, joueur.rankDivision, joueur.lp)}
          </span>
          <BoutonActualiserJoueur playerId={joueur.id} prenom={joueur.prenom} />
        </section>
      </div>
      <Peak key={`${joueur.peakTier} ${joueur.peakDivision} ${joueur.peakLp} ${joueur.peakSeason}`} joueur={joueur} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/joueurs/$playerId" params={{ playerId: String(joueur.id) }} className="underline underline-offset-4 hover:text-doux">
          Voir sa page publique
        </Link>
        <Retirer joueur={joueur} />
      </div>
    </div>
  );
}

/** Retirer le joueur, après confirmation : ses games restent, et l'ajouter de nouveau le fait revenir. */
function Retirer({ joueur }: { joueur: Joueur }) {
  const queryClient = useQueryClient();
  // Sa fiche, ses comptes Discord et les classements changent : tout est relu, et sa ligne disparaît avec ce dialogue.
  const retirer = $api.useMutation("delete", "/players/{playerId}", { onSuccess: () => queryClient.invalidateQueries() });
  return (
    <Dialog onOpenChange={() => retirer.reset()}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="text-rouge">
          <UserMinusIcon /> Retirer ce joueur
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Retirer {joueur.prenom} ?</DialogTitle>
          <DialogDescription>
            Sa fiche disparaît, et on ne peut plus le choisir pour une série. Ses comptes Discord sont déliés.
          </DialogDescription>
        </DialogHeader>
        <p>Ses games et ses stats restent. Pour le faire revenir, ajoute de nouveau son compte Riot.</p>
        {retirer.isError && <ErrorAlert error={retirer.error} />}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Annuler</Button>
          </DialogClose>
          <Button variant="destructive" disabled={retirer.isPending} onClick={() => retirer.mutate({ params: { path: { playerId: joueur.id } } })}>
            {retirer.isPending ? "Retrait…" : `Retirer ${joueur.prenom}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Identite({ joueur }: { joueur: Joueur }) {
  const queryClient = useQueryClient();
  const [prenom, setPrenom] = useState(joueur.prenom);
  const [riotId, setRiotId] = useState(joueur.riotId);
  // Le prénom s'affiche partout (games, classements, séries) : tout est relu.
  const modifier = $api.useMutation("put", "/players/{playerId}", { onSuccess: () => queryClient.invalidateQueries() });
  const autreCompte = riotId.trim() !== joueur.riotId;
  const change = prenom.trim() !== joueur.prenom || autreCompte;

  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    modifier.mutate({ params: { path: { playerId: joueur.id } }, body: { prenom, riotId } });
  };
  return (
    <form onSubmit={enregistrer} className="flex flex-col gap-3">
      <h3 className="titre text-3xl">Identité</h3>
      <label className="flex flex-col gap-1.5 text-sm text-doux">
        Prénom
        <Input required maxLength={50} value={prenom} onChange={(e) => setPrenom(e.target.value)} className="text-base text-white" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm text-doux">
        Compte Riot
        <Input required maxLength={50} placeholder="Pseudo#TAG" value={riotId} onChange={(e) => setRiotId(e.target.value)} className="text-base text-white" />
      </label>
      {autreCompte && <p className="text-sm text-doux">Le compte est vérifié chez Riot. Ses games et son cost restent.</p>}
      {modifier.isError && <ErrorAlert error={modifier.error} />}
      {change && (
        <Button type="submit" className="self-start" disabled={modifier.isPending || !prenom.trim() || !riotId.trim()}>
          {modifier.isPending ? "Vérification…" : "Enregistrer l'identité"}
        </Button>
      )}
    </form>
  );
}

const pseudoDe = (u: Schemas["UtilisateurResponse"]) => u.username ?? `Compte ${u.discordUserId}`;

/** Les Comptes Discord du joueur. Seuls ceux qui se sont déjà connectés, et sans joueur, peuvent être ajoutés. */
function ComptesDiscord({ joueur }: { joueur: Joueur }) {
  const queryClient = useQueryClient();
  const utilisateurs = $api.useQuery("get", "/utilisateurs");
  const options = {
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["get", "/utilisateurs"] }),
        // La photo du joueur suit son Discord principal ; sa fiche et « mon joueur » aussi.
        queryClient.invalidateQueries({ queryKey: ["get", "/players"] }),
        queryClient.invalidateQueries({ queryKey: ["get", "/players/{playerId}/fiche"] }),
        queryClient.invalidateQueries({ queryKey: ["get", "/players/me"] }),
      ]),
  };
  const lier = $api.useMutation("put", "/players/{playerId}/discords/{discordId}", options);
  const delier = $api.useMutation("delete", "/players/{playerId}/discords/{discordId}", options);
  const params = (discordId: string) => ({ params: { path: { playerId: joueur.id, discordId } } });
  const retirerImages = $api.useMutation("delete", "/utilisateurs/{discordId}/images", options);
  const enCours = lier.isPending || delier.isPending || retirerImages.isPending;
  const lies = utilisateurs.data?.filter((u) => u.playerId === joueur.id) ?? [];
  const libres = (utilisateurs.data?.filter((u) => u.playerId === null) ?? []).sort((a, b) => pseudoDe(a).localeCompare(pseudoDe(b), "fr"));
  const erreur = utilisateurs.error ?? lier.error ?? delier.error ?? retirerImages.error;

  return (
    <section className="flex flex-col gap-3">
      <h3 className="titre text-3xl">Discord</h3>
      {utilisateurs.isSuccess && lies.length === 0 && <p className="text-doux">Aucun compte lié.</p>}
      <ul aria-label={`Comptes Discord de ${joueur.prenom}`} className="flex flex-col gap-1.5">
        {lies.map((u) => (
          <li key={u.discordUserId} className="flex items-center gap-3 rounded-lg bg-plan2 pl-3">
            <Avatar className="size-7">
              {u.avatarUrl && <AvatarImage src={u.avatarUrl} alt="" />}
              <AvatarFallback className="text-xs">{pseudoDe(u).charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 truncate">{pseudoDe(u)}</span>
            {u.imagesChoisies && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Retirer la photo et la bannière de ${pseudoDe(u)}`}
                title="Retirer sa photo et sa bannière"
                disabled={enCours}
                onClick={() => retirerImages.mutate({ params: { path: { discordId: u.discordUserId } } })}
              >
                <ImageOffIcon />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Délier ${pseudoDe(u)}`}
              title="Délier"
              disabled={enCours}
              onClick={() => {
                lier.reset();
                delier.mutate(params(u.discordUserId));
              }}
            >
              <XIcon />
            </Button>
          </li>
        ))}
      </ul>
      {libres.length > 0 && (
        <label className="relative">
          <LinkIcon aria-hidden className="pointer-events-none absolute top-3.5 left-3.5 size-4.5 text-doux" />
          <select
            aria-label={`Lier un compte Discord à ${joueur.prenom}`}
            className="champ-saisie w-full pl-11"
            value=""
            disabled={enCours}
            onChange={(e) => {
              delier.reset();
              lier.mutate(params(e.target.value));
            }}
          >
            <option value="" disabled>
              Lier un compte
            </option>
            {libres.map((u) => (
              <option key={u.discordUserId} value={u.discordUserId}>
                {pseudoDe(u)}
              </option>
            ))}
          </select>
        </label>
      )}
      {erreur != null && <ErrorAlert error={erreur} />}
    </section>
  );
}

function Peak({ joueur }: { joueur: Joueur }) {
  const queryClient = useQueryClient();
  const path = { playerId: joueur.id };
  const apres = { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["get", "/players"] }) };
  const renseigner = $api.useMutation("post", "/players/{playerId}/peak", apres);
  const effacer = $api.useMutation("delete", "/players/{playerId}/peak", apres);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <h3 className="titre text-3xl">Peak</h3>
        {joueur.peakTier !== null && joueur.peakTier !== "UNRANKED" && (
          <Button variant="ghost" size="sm" className="text-rouge" disabled={effacer.isPending} onClick={() => effacer.mutate({ params: { path } })}>
            Effacer le peak
          </Button>
        )}
      </div>
      <SelecteurDePeak
        initial={joueur}
        enCours={renseigner.isPending || effacer.isPending}
        erreur={renseigner.error ?? effacer.error}
        onValider={(peak) => renseigner.mutate({ params: { path }, body: peak })}
      />
    </section>
  );
}

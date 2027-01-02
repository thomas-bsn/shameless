import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeftRightIcon, CheckIcon, CrownIcon, DicesIcon, HeadphonesIcon, PencilIcon, ScaleIcon, SearchIcon, SwordsIcon, UserPlusIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { AddPlayerDialog } from "@/components/add-player-dialog";
import { IconeRole } from "@/components/icones-de-jeu/icone-role";
import { Page } from "@/components/page";
import { DraftDesJoueurs, PileOuFace } from "@/components/picker-draft";
import { Tirage, TirageDeRole } from "@/components/picker-tirage";
import { PortraitJoueur } from "@/components/portrait-joueur";
import { EtiquettePlacement, LogoDuCost } from "@/components/rank";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { ReperesDeSoiree } from "@/components/reperes-de-soiree";
import { BoutonRetour } from "@/components/retour";
import { Seg } from "@/components/seg";
import { SeriesOptionsForm, useOuvrirLaNouvelleSerie } from "@/components/series-options-form";
import { TeamCard } from "@/components/team-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { anime, reduireLesAnimations } from "@/lib/anime";
import { costText, costTier } from "@/lib/cost";
import { splashUrl } from "@/lib/images-de-champion";
import { ajouterCandidats, plusGrosCost, pickerStep } from "@/lib/picker";
import { matchesPlayer } from "@/lib/players";
import { roleDeJeu } from "@/lib/ranks";
import { costTierTexte } from "@/lib/tier-styles";
import { cn } from "@/lib/utils";
import { exigerSession } from "@/lib/session";

// « soiree_ » : la page n'est pas imbriquée dans le layout de l'écran Soirée.
export const Route = createFileRoute("/_connecte/soiree_/picker")({
  beforeLoad: exigerSession,
  component: PickerPage,
});

type Picker = Schemas["PickerResponse"];
type Joueur = Schemas["PlayerDto"];
type Equipe = "A" | "B";

const SELECTION_SIZE = 10;
/** Au-delà, les moins présents attendent derrière « Voir les autres ». */
const TOUS_VISIBLES = 24;
const HABITUES = 11;

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Toute commande du Picker renvoie l'état à jour : on relit la Soirée ouverte qui le porte. */
function usePickerRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["get", "/soirees/open"] });
}

function PickerPage() {
  const soiree = $api.useQuery("get", "/soirees/open");

  if (soiree.isPending) return <Page><LoadingRows /></Page>;
  if (soiree.isError) return <Page><ErrorAlert error={soiree.error} /></Page>;
  if (!soiree.data.soiree) return <SoireeFermee />;
  return <PickerSession picker={soiree.data.soiree.picker} />;
}

/** La Soirée s'est fermée (toute seule, ou à la main) pendant le Picker : on l'explique. */
function SoireeFermee() {
  const refresh = usePickerRefresh();
  const ouvrir = $api.useMutation("post", "/soirees", { onSuccess: () => refresh() });

  return (
    <Page className="flex flex-col items-start gap-5">
      <h1 className="titre text-6xl">La soirée s'est fermée</h1>
      <p className="max-w-xl text-lg text-zinc-300">
        Elle se ferme toute seule après un moment sans game, et les équipes en cours partent avec elle. Ouvre une nouvelle soirée pour les
        refaire.
      </p>
      {ouvrir.isError && <ErrorAlert error={ouvrir.error} />}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" disabled={ouvrir.isPending} onClick={() => ouvrir.mutate({})}>
          Ouvrir une nouvelle soirée
        </Button>
        <Button asChild size="lg" variant="ghost">
          <Link to="/soiree">Retour à Ce soir</Link>
        </Button>
      </div>
    </Page>
  );
}

function PickerSession({ picker }: { picker: Picker | null }) {
  // Un retour en arrière montre une étape déjà passée sans rien défaire tant que l'organisateur n'a pas rechoisi.
  const [retour, setRetour] = useState<"selection" | "methode" | null>(null);
  const [tirage, setTirage] = useState(false);
  const [pileOuFace, setPileOuFace] = useState(false);
  const step = retour ?? pickerStep(picker);
  const revenir = (vers: "selection" | "methode" | null) => anime(() => setRetour(vers));

  return (
    <>
      <ReperesDeSoiree actuel={step === "selection" ? "joueurs" : "equipes"} />
      <Page className="pt-2">
        {step === "selection" || !picker ? (
          <Selection picker={picker} onDone={() => setRetour(picker ? "methode" : null)} onCancel={picker ? () => revenir(null) : undefined} />
        ) : step === "methode" ? (
          <Methode
            picker={picker}
            onRetour={() => revenir("selection")}
            onGarder={picker.methode ? () => revenir(null) : undefined}
            onDraft={(auSort) => {
              setPileOuFace(auSort);
              revenir(null);
            }}
            onRoulette={() => {
              setTirage(!reduireLesAnimations());
              revenir(null);
            }}
          />
        ) : step === "draft" ? (
          pileOuFace ? (
            <PileOuFace picker={picker} onFin={() => setPileOuFace(false)} />
          ) : (
            <>
              <BoutonRetour onClick={() => revenir("methode")}>Retour au choix roulette ou draft</BoutonRetour>
              <DraftDesJoueurs picker={picker} />
            </>
          )
        ) : tirage ? (
          <Tirage picker={picker} onFin={() => setTirage(false)} />
        ) : (
          <EquipesFormees
            picker={picker}
            onRetour={() => revenir("methode")}
            onTirage={() => setTirage(!reduireLesAnimations())}
          />
        )}
      </Page>
    </>
  );
}

// --- Les dix joueurs ---------------------------------------------------------------------------

function Selection({ picker, onDone, onCancel }: { picker: Picker | null; onDone: () => void; onCancel?: () => void }) {
  const players = $api.useQuery("get", "/players");
  const classement = $api.useQuery("get", "/classements/5v5");
  const [selected, setSelected] = useState<number[]>(picker?.players.map((p) => p.playerId) ?? []);
  const [search, setSearch] = useState("");
  const [tous, setTous] = useState(false);
  const [ajout, setAjout] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const refresh = usePickerRefresh();
  const select = $api.useMutation("put", "/soirees/open/picker/selection", {
    onSuccess: async () => {
      await refresh();
      onDone();
    },
  });

  // Le navigateur demande à l'API, qui interroge le bot Discord avec sa propre clé.
  const vocal = $api.useMutation("get", "/soirees/open/picker/candidats-vocaux", {
    onSuccess: (candidats) =>
      setSelected((current) => ajouterCandidats(current, candidats.joueurs.map((j) => j.playerId), SELECTION_SIZE)),
  });

  const plein = selected.length >= SELECTION_SIZE;
  const toggle = (id: number) =>
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : plein ? current : [...current, id]));
  const choisir = (id: number) => {
    toggle(id);
    if (search) {
      setSearch("");
      champ.current?.focus();
    }
  };

  const parNom = [...(players.data ?? [])].sort((a, b) => a.prenom.localeCompare(b.prenom, "fr", { numeric: true }));
  const trouves = parNom.filter((p) => matchesPlayer(p, search));
  const enVocal = new Set(vocal.data?.joueurs.map((j) => j.playerId));
  const hors = parNom.filter((p) => !enVocal.has(p.id));
  const games = new Map(classement.data?.joueurs.map((l) => [l.playerId, l.gamesJouees]));
  const habitues = hors.length <= TOUS_VISIBLES ? hors : [...hors].sort((a, b) => (games.get(b.id) ?? 0) - (games.get(a.id) ?? 0)).slice(0, HABITUES);
  const autres = hors.filter((p) => !habitues.includes(p));

  const groupe = (titre: string, joueurs: Joueur[], icone?: ReactNode) =>
    joueurs.length > 0 && (
      <section aria-label={titre} className="flex flex-col gap-2">
        <h2 className="titre flex items-center gap-2 text-3xl">
          {icone}
          {titre}
        </h2>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
          {joueurs.map((p) => (
            <li key={p.id}>
              <CarteACocher joueur={p} coche={selected.includes(p.id)} bloque={plein && !selected.includes(p.id)} onClick={() => choisir(p.id)} />
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="titre text-6xl">Qui joue ?</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={vocal.isPending || plein} onClick={() => vocal.mutate({})}>
            <HeadphonesIcon />
            Ajouter ceux en vocal
          </Button>
          <Button variant="outline" onClick={() => setAjout(true)}>
            <UserPlusIcon />
            Nouveau joueur
          </Button>
          <div className="relative">
            <SearchIcon aria-hidden className="pointer-events-none absolute top-3 left-3.5 size-5 text-doux" />
            <Input
              ref={champ}
              type="search"
              aria-label="Rechercher un joueur"
              placeholder="Chercher un joueur"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                const premier = trouves.find((p) => !selected.includes(p.id));
                if (e.key === "Enter" && search && premier && !plein) choisir(premier.id);
              }}
              className="w-56 pl-11"
            />
          </div>
        </div>
      </div>
      {/* Le nouveau venu est coché d'office, s'il reste une place. */}
      <AddPlayerDialog open={ajout} onOpenChange={setAjout} onAjoute={(id) => setSelected((current) => ajouterCandidats(current, [id], SELECTION_SIZE))} />
      {vocal.isError && <ErrorAlert error={vocal.error} />}
      {vocal.data && <CandidatsVocauxAjoutes candidats={vocal.data} />}
      {players.isPending ? (
        <LoadingRows />
      ) : players.isError ? (
        <ErrorAlert error={players.error} onRetry={() => players.refetch()} />
      ) : search ? (
        groupe("Résultats", trouves) || <p className="text-doux">Personne à ce nom.</p>
      ) : (
        <>
          {groupe("En vocal", parNom.filter((p) => enVocal.has(p.id)), <HeadphonesIcon aria-hidden className="size-6 text-vert" />)}
          {groupe(autres.length > 0 ? "Les habitués" : "Les joueurs", habitues)}
          {tous
            ? groupe("Les autres", autres)
            : autres.length > 0 && (
                <Button variant="outline" className="self-center" onClick={() => setTous(true)}>
                  Voir les {autres.length} autres joueurs
                </Button>
              )}
        </>
      )}
      {select.isError && <ErrorAlert error={select.error} />}
      <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-plan2 p-3 shadow-2xl">
        <div className="flex items-center gap-3">
          <span role="status" className={cn("titre w-16 text-4xl", plein && "text-vert")}>
            {selected.length}/{SELECTION_SIZE}
          </span>
          <ol aria-label="Joueurs choisis" className="hidden gap-1 md:flex">
            {Array.from({ length: SELECTION_SIZE }, (_, i) => {
              const joueur = parNom.find((p) => p.id === selected[i]);
              return (
                <li key={i} className="relative size-10 overflow-hidden rounded-md bg-fond">
                  {joueur && (
                    <button
                      type="button"
                      aria-label={`Retirer ${joueur.prenom}`}
                      title={`Retirer ${joueur.prenom}`}
                      onClick={() => toggle(joueur.id)}
                      className="tampon absolute inset-0"
                    >
                      <PortraitJoueur playerId={joueur.id} prenom={joueur.prenom} />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <span className="flex flex-wrap gap-2">
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              Annuler
            </Button>
          )}
          {selected.length > 0 && (
            <Button variant="ghost" onClick={() => setSelected([])}>
              Vider
            </Button>
          )}
          <Button disabled={!plein || select.isPending} onClick={() => select.mutate({ body: { playerIds: selected } })}>
            {plein ? "Former les équipes" : `Encore ${pluriel(SELECTION_SIZE - selected.length, "joueur")}`}
          </Button>
        </span>
      </div>
    </div>
  );
}

function CarteACocher({ joueur, coche, bloque, onClick }: { joueur: Joueur; coche: boolean; bloque: boolean; onClick: () => void }) {
  const tier = costTier(joueur.currentCost);
  const role = roleDeJeu(joueur.mainRole);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={coche}
      aria-label={`${joueur.prenom}, cost ${costText(joueur.currentCost)}${joueur.isPlacement ? ", en placement" : ""}`}
      disabled={bloque}
      onClick={onClick}
      className={cn(
        "group relative block aspect-[4/5] w-full overflow-hidden rounded-lg text-left transition duration-200",
        coche ? "ring-3 ring-white" : "opacity-55 grayscale enabled:hover:opacity-100 enabled:hover:grayscale-0",
      )}
    >
      <PortraitJoueur playerId={joueur.id} prenom={joueur.prenom} className={cn("transition-transform duration-500", coche && "scale-110")} />
      <span className="absolute inset-0 bg-linear-to-t from-black/90 to-transparent to-65%" />
      {coche && (
        <span className="tampon absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-white text-black">
          <CheckIcon className="size-4.5" strokeWidth={3} />
        </span>
      )}
      <span className="absolute inset-x-2 bottom-2">
        <span className="titre block truncate text-[26px]">{joueur.prenom}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
          {role && <IconeRole role={role} className="size-4" />}
          <LogoDuCost tier={tier} className="size-6" />
          <span className={cn("titre text-lg", costTierTexte[tier])}>{tier}</span>
          <span className="chiffre text-xs text-zinc-300">{costText(joueur.currentCost)}</span>
          <EtiquettePlacement joueur={joueur} />
        </span>
      </span>
    </button>
  );
}

function CandidatsVocauxAjoutes({ candidats }: { candidats: Schemas["CandidatsVocaux"] }) {
  const n = candidats.joueurs.length;
  return (
    <p role="status" className="surgit flex items-center gap-2 text-doux">
      <img src="/logos/discord.svg" alt="" className="size-4.5" />
      {!candidats.channelId
        ? "Personne n'est en vocal."
        : `${pluriel(n, "joueur")} en vocal${candidats.membresNonLies > 0 ? `, ${pluriel(candidats.membresNonLies, "membre")} en vocal sans joueur lié` : ""}`}
    </p>
  );
}

// --- Roulette ou draft ---------------------------------------------------------------------------

function Scene({ image, titre, texte, children }: { image: string; titre: string; texte: string; children: ReactNode }) {
  return (
    <section aria-label={titre} className="relative flex min-h-[400px] flex-col justify-end overflow-hidden rounded-xl p-6">
      <img src={image} alt="" className="zoom-lent absolute inset-0 size-full object-cover object-[50%_15%]" />
      <span className="absolute inset-0 bg-linear-to-t from-black via-black/75 to-black/10" />
      <div className="relative flex flex-col gap-4">
        <h2 className="titre text-6xl">{titre}</h2>
        <p className="max-w-md text-zinc-200">{texte}</p>
        {children}
      </div>
    </section>
  );
}

function useRoulette(onDone: () => void) {
  const refresh = usePickerRefresh();
  return $api.useMutation("post", "/soirees/open/picker/roulette", {
    onSuccess: async () => {
      await refresh();
      onDone();
    },
  });
}

function Methode({
  picker,
  onRetour,
  onGarder,
  onDraft,
  onRoulette,
}: {
  picker: Picker;
  onRetour: () => void;
  onGarder?: () => void;
  onDraft: (auSort: boolean) => void;
  onRoulette: () => void;
}) {
  const roulette = useRoulette(onRoulette);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BoutonRetour onClick={onRetour}>Retour aux joueurs</BoutonRetour>
          <h1 className="titre text-6xl">On fait les équipes comment ?</h1>
        </div>
        {onGarder && (
          <Button variant="outline" onClick={onGarder}>
            Garder les équipes actuelles
          </Button>
        )}
      </div>
      <ul aria-label="Les dix joueurs" className="flex flex-wrap gap-1.5">
        {picker.players.map((p) => (
          <li key={p.playerId} className="flex items-center gap-2 rounded-lg bg-plan py-1 pr-3 pl-1">
            <span className="relative size-8 overflow-hidden rounded-md">
              <PortraitJoueur playerId={p.playerId} prenom={p.prenom} />
            </span>
            {p.prenom}
          </li>
        ))}
      </ul>
      {roulette.isError && <ErrorAlert error={roulette.error} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <Scene image={splashUrl("TwistedFate", 11)} titre="La roulette" texte="Équilibrée : au plus 1 point de cost d'écart. Au hasard : aucune pitié.">
          <div className="flex flex-wrap gap-2">
            <Button disabled={roulette.isPending} onClick={() => roulette.mutate({ body: { variante: "Equilibree" } })}>
              <ScaleIcon />
              Équilibrée
            </Button>
            <Button variant="outline" disabled={roulette.isPending} onClick={() => roulette.mutate({ body: { variante: "Aleatoire" } })}>
              <DicesIcon />
              Au hasard
            </Button>
          </div>
        </Scene>
        <Scene image={splashUrl("Azir", 14)} titre="La draft" texte="Deux capitaines choisissent leurs joueurs, un par un, chacun son tour.">
          <LancerDraft picker={picker} onDone={onDraft} />
        </Scene>
      </div>
    </div>
  );
}

function LancerDraft({ picker, onDone }: { picker: Picker; onDone: (auSort: boolean) => void }) {
  const [designation, setDesignation] = useState<Schemas["DesignationCapitaines"]>("PlusGrosCosts");
  const [capitaines, setCapitaines] = useState<Record<Equipe, string>>({ A: "", B: "" });
  const [premier, setPremier] = useState<"sort" | Equipe>("sort");
  const refresh = usePickerRefresh();
  const draft = $api.useMutation("post", "/soirees/open/picker/draft", {
    onSuccess: async () => {
      await refresh();
      onDone(premier === "sort");
    },
  });
  const manuels = designation === "Manuels";
  const pret = !manuels || (capitaines.A !== "" && capitaines.B !== "");

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-28 text-zinc-300">Capitaines</span>
        <Seg
          label="Capitaines"
          valeur={designation}
          onChange={setDesignation}
          options={[
            ["PlusGrosCosts", "Plus gros costs"],
            ["AuHasard", "Au hasard"],
            ["Manuels", "À la main"],
          ]}
        />
      </div>
      {manuels && (
        <div className="surgit grid grid-cols-2 gap-2">
          {(["A", "B"] as const).map((equipe) => (
            <Select key={equipe} value={capitaines[equipe]} onValueChange={(v) => setCapitaines({ ...capitaines, [equipe]: v })}>
              <SelectTrigger aria-label={`Capitaine ${equipe}`} className="w-full">
                <SelectValue placeholder={`Capitaine ${equipe}`} />
              </SelectTrigger>
              <SelectContent>
                {picker.players.map((p) => (
                  <SelectItem key={p.playerId} value={String(p.playerId)} disabled={String(p.playerId) === capitaines[equipe === "A" ? "B" : "A"]}>
                    {p.prenom}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-28 text-zinc-300">Premier choix</span>
        <Seg
          label="Premier choix"
          valeur={premier}
          onChange={setPremier}
          options={[
            ["sort", "Pile ou face"],
            ["A", "Équipe A"],
            ["B", "Équipe B"],
          ]}
        />
      </div>
      {draft.isError && <ErrorAlert error={draft.error} />}
      <Button
        className="self-start"
        disabled={!pret || draft.isPending}
        onClick={() =>
          draft.mutate({
            body: {
              capitaines: designation,
              capitaineA: manuels ? Number(capitaines.A) : null,
              capitaineB: manuels ? Number(capitaines.B) : null,
              premierPick: premier === "sort" ? null : premier,
            },
          })
        }
      >
        <CrownIcon />
        Lancer la draft
      </Button>
    </>
  );
}

// --- Les équipes formées : couronnes, rôles et options de la Série --------------------------------

function EquipesFormees({ picker, onRetour, onTirage }: { picker: Picker; onRetour: () => void; onTirage: () => void }) {
  const refresh = usePickerRefresh();
  const parRoulette = picker.methode === "Roulette";
  // Après une Draft, les Capitaines sont déjà désignés ; après une Roulette, le plus gros cost de chaque Équipe, au choix.
  const [choisis, setChoisis] = useState<Record<Equipe, number | null>>({ A: null, B: null });
  const capitaine = (equipe: Equipe) => {
    if (!parRoulette) return equipe === "A" ? picker.capitaineA : picker.capitaineB;
    const joueurs = equipe === "A" ? picker.teamA : picker.teamB;
    // Parti dans l'autre Équipe ou remplacé, il rend la couronne.
    return joueurs.find((p) => p.playerId === choisis[equipe])?.playerId ?? plusGrosCost(joueurs);
  };
  const [modifie, setModifie] = useState(false);
  const [sortant, setSortant] = useState<number | null>(null);
  const [rolesEnTirage, setRolesEnTirage] = useState(0);

  const roulette = useRoulette(() => {
    // Un nouveau tirage repart de ses propres Capitaines.
    setChoisis({ A: null, B: null });
    setSortant(null);
    onTirage();
  });
  const remplacement = $api.useMutation("post", "/soirees/open/picker/roulette/remplacement", {
    onSuccess: async () => {
      await refresh();
      setSortant(null);
    },
  });
  const remplacer = (entrantId: number) => remplacement.mutate({ body: { sortantId: sortant!, entrantId } });
  const autorole = $api.useMutation("post", "/soirees/open/picker/autorole", {
    onSuccess: async () => {
      await refresh();
      if (!reduireLesAnimations()) setRolesEnTirage(picker.players.length);
    },
  });
  const effacerRoles = $api.useMutation("delete", "/soirees/open/picker/autorole", { onSuccess: () => refresh() });
  const ouvrir = useOuvrirLaNouvelleSerie();
  const validate = $api.useMutation("post", "/soirees/open/picker/validate");

  const tirerLesRoles = () => autorole.mutate({ body: { variante: "Aleatoire" } });
  const rolesTires = [...picker.teamA, ...picker.teamB].some((p) => p.role);
  const occupe = roulette.isPending || autorole.isPending || effacerRoles.isPending || remplacement.isPending || rolesEnTirage > 0;
  const equipeDuSortant = picker.teamA.some((p) => p.playerId === sortant) ? "A" : "B";
  const nomDuSortant = picker.players.find((p) => p.playerId === sortant)?.prenom;
  const surJoueur = (equipe: Equipe) => (joueur: Schemas["GameParticipantDto"], rang: number) => (
    <>
      {rolesEnTirage > 0 && joueur.role && (
        <TirageDeRole role={joueur.role} rang={rang * 2 + (equipe === "B" ? 1 : 0)} onFin={() => setRolesEnTirage((n) => n - 1)} />
      )}
      {modifie && (
        <button
          type="button"
          aria-label={sortant !== null && equipe !== equipeDuSortant ? `Échanger ${nomDuSortant} avec ${joueur.prenom}` : `Changer ${joueur.prenom}`}
          aria-pressed={joueur.playerId === sortant}
          disabled={occupe}
          onClick={() => {
            if (sortant !== null && equipe !== equipeDuSortant) remplacer(joueur.playerId);
            else setSortant(joueur.playerId === sortant ? null : joueur.playerId);
          }}
          className={cn(
            "absolute inset-0 flex items-start justify-end rounded-lg p-1.5 ring-white/50 transition hover:ring-3 focus-visible:ring-3",
            joueur.playerId === sortant && "ring-3 ring-white",
            sortant !== null && equipe === equipeDuSortant && joueur.playerId !== sortant && "bg-black/55",
          )}
        >
          {sortant !== null && (equipe !== equipeDuSortant || joueur.playerId === sortant) && (
            <span aria-hidden className={cn("tampon flex size-7 items-center justify-center rounded-full", joueur.playerId === sortant ? "bg-white text-black" : "bg-black/80 text-white")}>
              {joueur.playerId === sortant ? <CheckIcon className="size-4.5" strokeWidth={3} /> : <ArrowLeftRightIcon className="size-4" />}
            </span>
          )}
        </button>
      )}
      {parRoulette && !modifie && joueur.playerId !== capitaine(equipe) && (
        <button
          type="button"
          aria-label={`${joueur.prenom} capitaine de l'équipe ${equipe}`}
          title="Donner la couronne"
          onClick={() => setChoisis({ ...choisis, [equipe]: joueur.playerId })}
          className="absolute top-0 left-0 flex size-11 items-start p-1.5 text-[#fff] opacity-60 hover:text-or hover:opacity-100 focus-visible:opacity-100"
        >
          <span className="flex size-7 items-center justify-center rounded-md bg-[#000]/70">
            <CrownIcon className="size-4.5" />
          </span>
        </button>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BoutonRetour onClick={onRetour}>Retour au choix roulette ou draft</BoutonRetour>
          <h1 className="titre text-6xl">Voilà les équipes</h1>
        </div>
        {parRoulette && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant={modifie ? "default" : "outline"}
              aria-pressed={modifie}
              onClick={() => {
                setModifie(!modifie);
                setSortant(null);
              }}
            >
              {modifie ? <CheckIcon /> : <PencilIcon />}
              {modifie ? "Terminé" : "Modifier les équipes"}
            </Button>
            {(["Equilibree", "Aleatoire"] as const).map((variante) => (
              <Button key={variante} variant="outline" disabled={occupe} onClick={() => roulette.mutate({ body: { variante } })}>
                {variante === "Equilibree" ? <ScaleIcon /> : <DicesIcon />}
                {picker.variante === variante ? "Relancer" : variante === "Equilibree" ? "Tirer en équilibrée" : "Tirer au hasard"}
              </Button>
            ))}
          </div>
        )}
      </div>
      {roulette.isError && <ErrorAlert error={roulette.error} />}
      <section aria-label="Équipes" className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
        <TeamCard equipe="A" players={picker.teamA} cost={picker.teamACost} capitaine={capitaine("A")} surJoueur={surJoueur("A")} />
        <TeamCard equipe="B" players={picker.teamB} cost={picker.teamBCost} capitaine={capitaine("B")} surJoueur={surJoueur("B")} />
      </section>
      {remplacement.isError && <ErrorAlert error={remplacement.error} />}
      {modifie && sortant === null && <p role="status" className="text-center text-zinc-300">Clique le joueur à échanger ou à remplacer.</p>}
      {modifie && sortant !== null && (
        <Remplacants key={sortant} sortant={nomDuSortant ?? ""} autreEquipe={equipeDuSortant === "A" ? "B" : "A"} dix={picker.players} occupe={occupe} onChoisir={remplacer} />
      )}
      <Balance a={picker.teamACost} b={picker.teamBCost} ecart={picker.ecartCost} />
      <section aria-labelledby="choix-des-roles" className="flex flex-col gap-2 rounded-xl border border-white/10 bg-plan/90 p-4">
        <h3 id="choix-des-roles" className="mb-1 text-xs font-semibold tracking-wider text-doux uppercase">
          Rôles
        </h3>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {(
            [
              ["jeu", "Choisis en draft", "Chaque capitaine règle ceux de son équipe sur son lien.", SwordsIcon],
              ["hasard", "Au hasard", "Tirés au sort, modifiables ensuite.", DicesIcon],
            ] as const
          ).map(([choix, label, aide, Icone]) => (
            <button
              key={choix}
              type="button"
              aria-pressed={(choix === "hasard") === rolesTires}
              disabled={occupe}
              onClick={() => {
                if (choix === "jeu") effacerRoles.mutate({});
                else if (!rolesTires) tirerLesRoles();
              }}
              className="flex items-start gap-3 rounded-lg border border-white/10 px-3 py-2.5 text-left text-doux transition-colors hover:border-white/40 hover:text-white disabled:opacity-50 aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-black"
            >
              <Icone aria-hidden className={cn("mt-0.5 size-5 shrink-0", choix === "hasard" && rolesEnTirage > 0 && "animate-spin")} />
              <span className="flex flex-col">
                <span className="font-semibold">{label}</span>
                <span aria-hidden className="text-xs opacity-70">{aide}</span>
              </span>
            </button>
          ))}
        </div>
        {rolesTires && (
          <Button variant="outline" disabled={occupe} onClick={tirerLesRoles} className="self-start">
            <DicesIcon className={cn(rolesEnTirage > 0 && "animate-spin")} />
            Relancer les rôles
          </Button>
        )}
      {parRoulette && (
        <p className="flex items-center gap-2 text-sm text-doux">
          <CrownIcon aria-hidden className="size-4 shrink-0 text-or" />
          Clique une couronne pour changer de capitaine.
        </p>
      )}
      </section>
      {autorole.isError && <ErrorAlert error={autorole.error} />}
      {effacerRoles.isError && <ErrorAlert error={effacerRoles.error} />}
      <SeriesOptionsForm
        submitLabel="Créer la série"
        pending={validate.isPending || occupe}
        error={validate.isError ? validate.error : null}
        onSubmit={(options, side) =>
          validate.mutate(
            { body: { ...options, capitaineA: parRoulette ? capitaine("A") : null, capitaineB: parRoulette ? capitaine("B") : null } },
            {
              onSuccess: async ({ seriesId }) => {
                await refresh();
                await ouvrir(seriesId, side);
              },
            },
          )
        }
      />
    </div>
  );
}

/** Les joueurs hors des dix, qui peuvent prendre la place du joueur choisi. */
function Remplacants({ sortant, autreEquipe, dix, occupe, onChoisir }: {
  sortant: string;
  autreEquipe: Equipe;
  dix: Picker["players"];
  occupe: boolean;
  onChoisir: (id: number) => void;
}) {
  const players = $api.useQuery("get", "/players");
  const [search, setSearch] = useState("");
  const pris = new Set(dix.map((p) => p.playerId));
  const libres = (players.data ?? [])
    .filter((p) => !pris.has(p.id) && matchesPlayer(p, search))
    .sort((a, b) => a.prenom.localeCompare(b.prenom, "fr", { numeric: true }));

  return (
    <section aria-label={`Changer ${sortant}`} className="surgit flex flex-col gap-3 rounded-xl border border-white/10 bg-plan/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-zinc-300">
          Clique un joueur de l'équipe {autreEquipe} pour l'échanger avec <strong className="text-white">{sortant}</strong>, ou choisis son remplaçant :
        </p>
        <Input type="search" aria-label="Rechercher un remplaçant" placeholder="Chercher un joueur" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
      </div>
      {players.isPending ? (
        <LoadingRows />
      ) : players.isError ? (
        <ErrorAlert error={players.error} onRetry={() => players.refetch()} />
      ) : libres.length === 0 ? (
        <p className="text-doux">{search ? "Personne à ce nom." : "Aucun autre joueur."}</p>
      ) : (
        <ul aria-label="Remplaçants" className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
          {libres.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-label={`Remplacer ${sortant} par ${p.prenom}`}
                disabled={occupe}
                onClick={() => onChoisir(p.id)}
                className="flex items-center gap-2 rounded-lg bg-plan2 py-1 pr-3 pl-1 transition-colors hover:bg-white hover:text-black disabled:opacity-50"
              >
                <span className="relative size-9 overflow-hidden rounded-md">
                  <PortraitJoueur playerId={p.id} prenom={p.prenom} />
                </span>
                {p.prenom}
                <span className="chiffre text-xs opacity-70">{costText(p.currentCost)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** L'écart entre les deux Équipes, qui penche du côté le plus fort. */
function Balance({ a, b, ecart }: { a: number; b: number; ecart: number }) {
  const equilibre = ecart <= 1;
  const penche = ecart < 0.1 ? "" : `${ecart > 2.5 ? "tres" : "vers"}-${a > b ? "a" : "b"}`;
  return (
    <div className="flex flex-col items-center gap-1 py-1">
      <div aria-hidden className={cn("balance flex w-full max-w-md items-center", penche)}>
        <span className="size-4 rounded-full bg-white" />
        <span className="h-1 flex-1 bg-white" />
        <span className="size-4 rounded-full bg-white" />
      </div>
      <span aria-hidden className="size-0 border-x-[10px] border-b-[16px] border-x-transparent border-b-white" />
      <p role="status" className={equilibre ? "text-vert" : "text-or"}>
        {equilibre ? `Équilibré, ${costText(ecart)} d'écart` : `${costText(ecart)} d'écart, équipe ${a > b ? "A" : "B"} favorite`}
      </p>
    </div>
  );
}

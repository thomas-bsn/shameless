import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ImageUpIcon, SearchIcon, SwordsIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Seg } from "@/components/seg";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { choixDe, type ChoixDImage, type DesComptes, imageDe, type Partie, preparerImage } from "@/lib/apparence";
import { portraitUrl } from "@/lib/images-de-champion";
import { cn } from "@/lib/utils";

type Champion = Schemas["ChampionResponse"];
type Source = ChoixDImage["source"];

const PARTIES: [Partie, string][] = [
  ["Photo", "Photo"],
  ["Banniere", "Bannière"],
];

/** Choisir sa photo et sa bannière : son icône Riot, celles de Discord, un champion et son skin, ou une image à soi. L'aperçu suit chaque clic. */
export function ApparenceDialog({
  partieInitiale,
  user,
  onFermer,
}: {
  partieInitiale: Partie;
  user: Schemas["AuthUserResponse"];
  onFermer: () => void;
}) {
  const [partie, setPartie] = useState(partieInitiale);
  const comptes: Record<Partie, DesComptes> = {
    Photo: { Riot: user.iconeRiotUrl, Discord: user.discordAvatarUrl },
    Banniere: { Riot: null, Discord: user.bannerUrl },
  };
  const [depart] = useState<Record<Partie, ChoixDImage | null>>({
    Photo: choixDe(user.avatarUrl, comptes.Photo),
    Banniere: choixDe(user.banniereChoisieUrl, comptes.Banniere),
  });
  const [apparence, setApparence] = useState(depart);
  const [sources, setSources] = useState<Record<Partie, Source>>({
    Photo: depart.Photo?.source ?? "Champion",
    Banniere: depart.Banniere?.source ?? "Champion",
  });
  const queryClient = useQueryClient();
  const router = useRouter();
  const enregistrer = $api.useMutation("put", "/profil/images/{partie}");
  const choix = apparence[partie];
  const source = sources[partie];
  const photo = imageDe("Photo", apparence.Photo, comptes.Photo);
  const banniere = imageDe("Banniere", apparence.Banniere, comptes.Banniere);
  const duCompte = comptes[partie];
  const fichier = useRef<HTMLInputElement>(null);
  const [illisible, setIllisible] = useState(false);
  const prendre = (c: ChoixDImage) => {
    setApparence((a) => ({ ...a, [partie]: c }));
    setSources((s) => ({ ...s, [partie]: c.source }));
  };

  const valider = async () => {
    try {
      for (const p of ["Photo", "Banniere"] as const) {
        const c = apparence[p];
        if (!c || c === depart[p]) continue;
        const body = {
          source: c.source,
          championId: c.source === "Champion" ? c.championId : null,
          skin: c.source === "Champion" ? c.skin : 0,
          image: c.source === "Image" ? c.url.slice(c.url.indexOf(",") + 1) : null,
        };
        await enregistrer.mutateAsync({ params: { path: { partie: p } }, body });
      }
    } catch {
      return; // L'erreur est affichée au-dessus des boutons.
    }
    // La photo se montre partout : tout est relu.
    await queryClient.invalidateQueries();
    await router.invalidate();
    onFermer();
  };

  return (
    <Dialog open onOpenChange={(ouvert) => !ouvert && onFermer()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] gap-5 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Photo et bannière</DialogTitle>
          <DialogDescription>Ce que les autres voient sur ta page de joueur.</DialogDescription>
        </DialogHeader>

        <div className="scene relative h-44 overflow-hidden rounded-lg bg-plan2 sm:h-56">
          {banniere && <img key={banniere} src={banniere} alt="Aperçu de la bannière" className="croise absolute inset-0 size-full object-cover object-[50%_22%]" />}
          <div className="absolute inset-0 bg-linear-to-t from-fond via-fond/30 to-transparent" />
          <div className="absolute inset-x-5 bottom-4 flex items-end gap-4">
            <Avatar className="size-20 ring-4 ring-fond">
              {photo && <AvatarImage src={photo} alt="Aperçu de la photo" />}
              <AvatarFallback className="titre text-3xl">{user.username?.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="titre truncate text-5xl">{user.username}</span>
          </div>
        </div>

        <Seg label="À modifier" valeur={partie} onChange={setPartie} options={PARTIES} />

        <div role="group" aria-label="Source de l'image" className={cn("grid gap-3", partie === "Photo" ? "grid-cols-4" : "grid-cols-3")}>
          {partie === "Photo" && (
            <Vignette nom="Icône Riot" image={duCompte.Riot} actif={source === "Riot"} disabled={!duCompte.Riot} onClick={() => prendre({ source: "Riot" })} />
          )}
          <Vignette nom="Discord" image={duCompte.Discord} actif={source === "Discord"} disabled={!duCompte.Discord} onClick={() => prendre({ source: "Discord" })} />
          <Vignette
            nom="Un champion"
            image={choix?.source === "Champion" ? imageDe(partie, choix, duCompte) : null}
            icone={<SwordsIcon />}
            actif={source === "Champion"}
            onClick={() => setSources({ ...sources, [partie]: "Champion" })}
          />
          <Vignette
            nom="Mon image"
            image={choix?.source === "Image" ? choix.url : null}
            icone={<ImageUpIcon />}
            actif={source === "Image"}
            onClick={() => fichier.current?.click()}
          />
        </div>
        <input
          ref={fichier}
          type="file"
          aria-label="Fichier de l'image"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={async (e) => {
            const choisi = e.target.files?.[0];
            e.target.value = ""; // Reprendre le même fichier doit marcher.
            if (!choisi) return;
            try {
              const url = await preparerImage(choisi, partie);
              prendre({ source: "Image", url });
              setIllisible(false);
            } catch {
              setIllisible(true);
            }
          }}
        />
        {illisible && <p className="text-rouge">Cette image est illisible. Essaie un PNG, un JPEG ou un WebP.</p>}

        {source === "Champion" && <ChoixDuChampion key={partie} choix={choix?.source === "Champion" ? choix : null} onChoisir={prendre} />}

        {enregistrer.error != null && <ErrorAlert error={enregistrer.error} />}
        <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 border-t border-trait bg-plan px-6 py-4">
          <Button variant="outline" onClick={onFermer}>
            Annuler
          </Button>
          <Button onClick={valider} disabled={enregistrer.isPending}>
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function ChoixDuChampion({
  choix,
  onChoisir,
}: {
  choix: Extract<ChoixDImage, { source: "Champion" }> | null;
  onChoisir: (choix: ChoixDImage) => void;
}) {
  const champions = $api.useQuery("get", "/champions");
  const [recherche, setRecherche] = useState("");
  const [enListe, setEnListe] = useState(choix === null);

  if (champions.isPending) return <LoadingRows />;
  if (champions.isError) return <ErrorAlert error={champions.error} />;

  const champion = champions.data.find((c) => c.id === choix?.championId);
  if (champion && !enListe)
    return <Skins champion={champion} skin={choix!.skin} onRetour={() => setEnListe(true)} onChoisir={(skin) => onChoisir({ source: "Champion", championId: champion.id, skin })} />;

  const trouves = champions.data.filter((c) => sansAccent(c.name).includes(sansAccent(recherche.trim())));
  return (
    <div className="flex flex-col gap-3">
      <label className="relative">
        <SearchIcon aria-hidden className="absolute top-3 left-3.5 size-5 text-doux" />
        <Input type="search" aria-label="Chercher un champion" placeholder="Chercher un champion" value={recherche} onChange={(e) => setRecherche(e.target.value)} className="pl-11" />
      </label>
      {trouves.length === 0 && <p className="text-doux">Aucun champion.</p>}
      <ul aria-label="Champions" className="grid max-h-72 grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-2 overflow-y-auto p-1">
        {trouves.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              aria-label={c.name}
              onClick={() => {
                onChoisir({ source: "Champion", championId: c.id, skin: 0 });
                setEnListe(false);
              }}
              className="group flex w-full flex-col items-center gap-1"
            >
              <img src={c.imageUrl} alt="" loading="lazy" className="aspect-square w-full rounded-lg transition group-hover:scale-105 group-hover:ring-2 group-hover:ring-white" />
              <span className="w-full truncate text-center text-xs text-doux group-hover:text-white">{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Skin = { num: number; name: string; parentSkin?: number };

/** Les skins d'un champion, lus chez Data Dragon (même version que sa vignette) ; les chromas n'ont pas d'illustration. */
function Skins({ champion, skin, onRetour, onChoisir }: { champion: Champion; skin: number; onRetour: () => void; onChoisir: (skin: number) => void }) {
  const version = /\/cdn\/([^/]+)\//.exec(champion.imageUrl)?.[1];
  const skins = useQuery({
    queryKey: ["skins", version, champion.id],
    staleTime: Infinity,
    queryFn: async (): Promise<Skin[]> => {
      const reponse = await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/fr_FR/champion/${champion.id}.json`);
      if (!reponse.ok) throw new Error("Les skins de ce champion n'ont pas pu être lus.");
      const { data } = (await reponse.json()) as { data: Record<string, { skins: Skin[] }> };
      return data[champion.id].skins.filter((s) => s.parentSkin === undefined);
    },
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={onRetour}>
          <ArrowLeftIcon />
          Autre champion
        </Button>
        <span className="titre text-3xl">{champion.name}</span>
      </div>
      {skins.isPending && <LoadingRows />}
      {skins.isError && <ErrorAlert error={skins.error} />}
      <ul aria-label={`Skins de ${champion.name}`} className="flex gap-3 overflow-x-auto p-1 pb-3">
        {skins.data?.map((s) => {
          const nom = s.num === 0 ? "Classique" : s.name;
          return (
            <li key={s.num} className="shrink-0">
              <button
                type="button"
                aria-label={nom}
                aria-pressed={s.num === skin}
                onClick={() => onChoisir(s.num)}
                className={cn("scene group relative block h-52 w-29 overflow-hidden rounded-lg", s.num === skin ? "ring-3 ring-white" : "opacity-75 hover:opacity-100")}
              >
                <img src={portraitUrl(champion.id, s.num)} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-fond to-transparent px-2 pt-8 pb-2 text-left text-sm leading-tight">{nom}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Une source d'image, montrée par l'image qu'elle donne. */
function Vignette({
  nom,
  image,
  icone,
  actif,
  disabled,
  onClick,
}: {
  nom: string;
  image: string | null;
  icone?: ReactNode;
  actif: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-pressed={actif} disabled={disabled} onClick={onClick} className="group flex min-w-0 flex-col gap-2 disabled:opacity-40">
      <span
        className={cn(
          "relative grid h-24 w-full place-items-center overflow-hidden rounded-lg bg-plan2 text-doux transition [&_svg]:size-8",
          actif ? "ring-3 ring-white" : "group-enabled:group-hover:ring-2 group-enabled:group-hover:ring-doux",
        )}
      >
        {image ? <img src={image} alt="" className="absolute inset-0 size-full object-cover" /> : icone}
      </span>
      <span className={cn("w-full truncate text-center text-sm", actif ? "font-semibold" : "text-doux")}>{nom}</span>
    </button>
  );
}

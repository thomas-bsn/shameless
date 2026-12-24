import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, ImageUpIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Seg } from "@/components/seg";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { choixDe, type ChoixDImage, imageDe, type Partie, preparerImage } from "@/lib/apparence";
import { portraitUrl } from "@/lib/images-de-champion";
import { cn } from "@/lib/utils";

type Champion = Schemas["ChampionResponse"];
type Source = ChoixDImage["source"];

const PARTIES: [Partie, string][] = [
  ["Photo", "Photo"],
  ["Banniere", "Bannière"],
];

/** Choisir sa photo et sa bannière : celles de Discord, un champion et son skin, ou une image à soi. L'aperçu suit chaque clic. */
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
  const discord: Record<Partie, string | null> = { Photo: user.discordAvatarUrl, Banniere: user.bannerUrl };
  const [depart] = useState<Record<Partie, ChoixDImage | null>>({
    Photo: choixDe(user.avatarUrl, discord.Photo),
    Banniere: choixDe(user.banniereChoisieUrl, discord.Banniere),
  });
  const [apparence, setApparence] = useState(depart);
  const [sources, setSources] = useState<Record<Partie, Source>>({
    Photo: depart.Photo?.source ?? "Discord",
    Banniere: depart.Banniere?.source ?? "Champion",
  });
  const queryClient = useQueryClient();
  const router = useRouter();
  const enregistrer = $api.useMutation("put", "/profil/images/{partie}");
  const choix = apparence[partie];
  const source = sources[partie];
  const photo = imageDe("Photo", apparence.Photo, discord.Photo);
  const banniere = imageDe("Banniere", apparence.Banniere, discord.Banniere);
  const discordUrl = discord[partie];
  const choisir = (c: ChoixDImage) => setApparence((a) => ({ ...a, [partie]: c }));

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
      <DialogContent className="grid-cols-[minmax(0,1fr)] gap-5 sm:max-w-4xl">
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

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Seg label="À modifier" valeur={partie} onChange={setPartie} options={PARTIES} />
          <Seg
            label="Source de l'image"
            valeur={source}
            onChange={(s) => {
              setSources({ ...sources, [partie]: s });
              if (s === "Discord") choisir({ source: "Discord" });
            }}
            options={[
              ["Discord", "Discord"],
              ["Champion", "Un champion"],
              ["Image", "Mon image"],
            ]}
          />
        </div>

        {source === "Champion" && <ChoixDuChampion key={partie} choix={choix?.source === "Champion" ? choix : null} onChoisir={choisir} />}
        {source === "Image" && <ChoixDeLImage partie={partie} onChoisir={(url) => choisir({ source: "Image", url })} />}
        {source === "Discord" && (
          <p className="text-doux">
            {discordUrl
              ? `${partie === "Photo" ? "La photo" : "La bannière"} de ton compte Discord.`
              : `Ton compte Discord n'a pas de ${partie === "Photo" ? "photo" : "bannière"} : choisis plutôt un champion ou une image.`}
          </p>
        )}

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

function ChoixDeLImage({ partie, onChoisir }: { partie: Partie; onChoisir: (url: string) => void }) {
  const [erreur, setErreur] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-trait p-8 text-center focus-within:ring-2 focus-within:ring-ring hover:bg-plan2">
        <ImageUpIcon aria-hidden className="size-8 text-doux" />
        <span className="font-medium">Choisir une image</span>
        <span className="text-sm text-doux">{partie === "Photo" ? "Carrée de préférence : elle est affichée en rond." : "En largeur de préférence, 1920 pixels ou plus pour rester nette."}</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={async (e) => {
            const fichier = e.target.files?.[0];
            if (!fichier) return;
            try {
              onChoisir(await preparerImage(fichier, partie));
              setErreur(false);
            } catch {
              setErreur(true);
            }
          }}
        />
      </label>
      {erreur && <p className="text-rouge">Cette image est illisible. Essaie un PNG, un JPEG ou un WebP.</p>}
    </div>
  );
}

import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon, KeyRoundIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Confirmer } from "@/components/confirmer";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { splashUrl } from "@/lib/images-de-champion";
import { instanceQuery } from "@/lib/instance";

type Reglages = Schemas["ReglagesDeLInstance"];
type Voulus = Schemas["ReglagesVoulus"];

const CLE_DES_REGLAGES = ["get", "/administration/reglages"];

/** L'onglet Réglages : la clé Riot et ce qui se change sans redéployer (ADR 0025). */
export function ReglagesAdmin({ superadmin }: { superadmin: boolean }) {
  const reglages = $api.useQuery("get", "/administration/reglages", undefined, { staleTime: 0 });

  // Une relecture ratée garde le formulaire, et la saisie en cours.
  if (!reglages.data) return reglages.isError ? <ErrorAlert error={reglages.error} /> : <LoadingRows />;

  return (
    <div className="flex flex-col gap-10">
      {!superadmin && <p className="rounded-xl bg-plan p-4 text-doux">Seul un Superadmin peut changer ces réglages.</p>}
      <CleRiot cle={reglages.data.cleRiot} superadmin={superadmin} />
      <Valeurs reglages={reglages.data} relire={async () => (await reglages.refetch()).data} superadmin={superadmin} />
    </div>
  );
}

/** Garde la réponse d'une commande, et relit ce qui dépend des réglages. */
function useGarder() {
  const queryClient = useQueryClient();
  return async (reglages: Reglages) => {
    queryClient.setQueriesData({ queryKey: CLE_DES_REGLAGES }, reglages);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["get", "/administration/reglages/cle-riot/sante"] }),
      queryClient.invalidateQueries({ queryKey: ["get", "/admin/riot"] }),
      queryClient.invalidateQueries({ queryKey: instanceQuery.queryKey }),
    ]);
  };
}

const ORIGINE = {
  Aucune: "Sans clé, les rangs et les rôles des joueurs ne sont pas actualisés.",
  Variable: "Donnée par la variable d'environnement de l'API.",
  Reglages: "Enregistrée ici, chiffrée. Elle ne peut pas être relue.",
};

const SANTE = {
  Absente: null,
  Valide: { texte: "La clé marche", couleur: "text-vert" },
  Refusee: { texte: "Riot refuse cette clé : elle est fausse ou expirée", couleur: "text-rouge" },
  NonVerifiee: { texte: "Riot ne répond pas, impossible de vérifier la clé", couleur: "text-or" },
};

function CleRiot({ cle, superadmin }: { cle: Reglages["cleRiot"]; superadmin: boolean }) {
  const [saisie, setSaisie] = useState("");
  const [demande, setDemande] = useState(false);
  const garder = useGarder();
  const sante = $api.useQuery("get", "/administration/reglages/cle-riot/sante", undefined, { enabled: cle.enPlace });
  const enregistrer = $api.useMutation("put", "/administration/reglages/cle-riot", {
    onSuccess: async (data: Reglages) => {
      setSaisie("");
      await garder(data);
    },
  });
  const retirer = $api.useMutation("delete", "/administration/reglages/cle-riot", { onSuccess: garder });
  const reprendre = $api.useMutation("post", "/administration/reglages/cle-riot/variable", { onSuccess: garder });
  const enCours = enregistrer.isPending || retirer.isPending || reprendre.isPending;
  const etat = cle.enPlace && sante.data ? SANTE[sante.data.etat] : null;

  return (
    <section aria-labelledby="cle-riot" className="flex flex-col gap-3">
      <h2 id="cle-riot" className="titre text-4xl">
        Clé Riot
      </h2>
      <div className="flex flex-col gap-4 rounded-xl bg-plan p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-56 flex-1">
            <p className="font-semibold">{cle.enPlace ? "Une clé est en place" : "Aucune clé"}</p>
            <p className="text-doux">{ORIGINE[cle.source]}</p>
            {cle.enPlace && sante.isFetching && <p className="text-doux">Vérification auprès de Riot…</p>}
            {!sante.isFetching && etat && (
              <p role="status" className={etat.couleur}>
                {etat.texte}
              </p>
            )}
          </div>
          {superadmin && cle.variableDisponible && cle.source !== "Variable" && (
            <Button variant="outline" disabled={enCours} onClick={() => reprendre.mutate({})}>
              <Undo2Icon />
              Reprendre la clé de la variable
            </Button>
          )}
          {superadmin && cle.enPlace && (
            <Button variant="ghost" className="text-rouge" disabled={enCours} onClick={() => setDemande(true)}>
              <Trash2Icon />
              Retirer la clé
            </Button>
          )}
        </div>
        {superadmin && (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              enregistrer.mutate({ body: { cle: saisie } });
            }}
          >
            <Label htmlFor="nouvelle-cle-riot" className="text-doux">
              Nouvelle clé Riot
            </Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="nouvelle-cle-riot"
                type="password"
                autoComplete="new-password"
                placeholder="RGAPI-…"
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
                className="min-w-48 flex-1"
              />
              <Button type="submit" variant="outline" disabled={enCours || saisie.trim() === ""}>
                <KeyRoundIcon />
                {enregistrer.isPending ? "Test en cours…" : "Tester et enregistrer"}
              </Button>
            </div>
            <p className="text-sm text-doux">
              Elle se crée sur{" "}
              <a href="https://developer.riotgames.com" target="_blank" rel="noreferrer" className="underline underline-offset-4">
                developer.riotgames.com
              </a>
              . Une clé de développement expire au bout de 24 h, une clé personnelle non.
            </p>
          </form>
        )}
        {[enregistrer, retirer, reprendre, sante].map((q, i) => q.isError && <ErrorAlert key={i} error={q.error} />)}
      </div>
      {demande && (
        <Confirmer
          titre="Retirer la clé Riot ?"
          texte="Les rangs et les rôles ne seront plus actualisés, ni tout seuls ni à la demande, et il ne sera plus possible d'ajouter un joueur. Les valeurs déjà lues restent."
          bouton="Retirer la clé"
          onNon={() => setDemande(false)}
          onOui={() => {
            setDemande(false);
            retirer.mutate({});
          }}
        />
      )}
    </section>
  );
}

const INTERRUPTEURS = [
  { champ: "sitePublic", nom: "Site public", aide: "Tout le monde peut tout regarder sans compte. Coupé, il faut se connecter avec Discord. Ajouter un joueur ou lancer une soirée demande toujours un compte." },
  { champ: "fondEnClips", nom: "Clips en fond de « Ce soir »", aide: "Coupé, des illustrations de champions défilent au hasard, tous skins confondus." },
  { champ: "actualisationActive", nom: "Actualiser les joueurs tout seul", aide: "Coupé, il reste le bouton « Tout actualiser » de l'onglet Joueurs. Il faut une clé Riot." },
] as const;

/** Les tenues de saison, une seule à la fois. */
const THEMES = [
  { theme: "Aucun", nom: "Aucun", aide: "Le site de tous les jours.", image: splashUrl("Yasuo", 0) },
  { theme: "Noel", nom: "Noël", aide: "Aurore boréale, neige et skins d'hiver sur tout le site, sauf la draft.", image: splashUrl("Lulu", 4) },
  { theme: "Ramadan", nom: "Ramadan", aide: "La nuit sur la médina, des lanternes et les champions du désert, sauf la draft.", image: splashUrl("Azir", 0) },
] as const satisfies readonly { theme: Theme; nom: string; aide: string; image: string }[];

const NOMBRES = [
  { champ: "actualisationHeures", nom: "Actualiser les joueurs toutes les", unite: "heures", aide: "Rangs et pseudos Riot à chaque passage, rôles une fois par semaine." },
  { champ: "fermetureSoireeMinutes", nom: "Fermer une soirée sans game après", unite: "minutes", aide: "La soirée ouverte se ferme toute seule." },
  { champ: "dureeDuVoteMinutes", nom: "Durée du vote", unite: "minutes", aide: "Le vote de LA GROSSE MERDE, à la fin d'une game. Une game déjà finie garde sa durée." },
  { champ: "tailleMaxClipMo", nom: "Taille maximale d'un clip", unite: "Mo", aide: "Uchuu suit cette limite." },
] as const;

type Theme = Schemas["ThemeDuSite"];
type Champ = (typeof NOMBRES)[number]["champ"];
type Interrupteur = (typeof INTERRUPTEURS)[number]["champ"];
/** Ce qui est réglé ici ; un champ absent laisse la valeur par défaut. Les nombres restent en texte pendant la saisie. */
type Brouillon = Partial<Record<Champ | "fuseauHoraire", string> & Record<Interrupteur, boolean> & { theme: Theme }>;

const brouillonDe = (r: Reglages): Brouillon => ({
  ...Object.fromEntries(NOMBRES.filter(({ champ }) => r[champ].personnalise).map(({ champ }) => [champ, String(r[champ].valeur)])),
  ...(r.fuseauHoraire.personnalise && { fuseauHoraire: r.fuseauHoraire.valeur ?? "" }),
  ...(r.theme.personnalise && { theme: r.theme.valeur }),
  ...Object.fromEntries(INTERRUPTEURS.filter(({ champ }) => r[champ].personnalise).map(({ champ }) => [champ, r[champ].valeur])),
});

const nombre = (texte: string | undefined) => (texte === undefined ? null : Number(texte));
const voulus = (b: Brouillon): Voulus => ({
  actualisationActive: b.actualisationActive ?? null,
  actualisationHeures: nombre(b.actualisationHeures),
  fermetureSoireeMinutes: nombre(b.fermetureSoireeMinutes),
  dureeDuVoteMinutes: nombre(b.dureeDuVoteMinutes),
  tailleMaxClipMo: nombre(b.tailleMaxClipMo),
  fuseauHoraire: b.fuseauHoraire?.trim() ?? null,
  sitePublic: b.sitePublic ?? null,
  fondEnClips: b.fondEnClips ?? null,
  theme: b.theme ?? null,
});

function Valeurs({ reglages, relire, superadmin }: { reglages: Reglages; relire: () => Promise<Reglages | undefined>; superadmin: boolean }) {
  // Seulement les champs touchés : les autres suivent la dernière lecture.
  const [saisie, setSaisie] = useState<Brouillon>({});
  const brouillon = { ...brouillonDe(reglages), ...saisie };
  const garder = useGarder();
  const enregistrer = $api.useMutation("put", "/administration/reglages", {
    onSuccess: async (data: Reglages) => {
      const garde = garder(data);
      setSaisie({});
      await garde;
    },
  });
  const change = JSON.stringify(voulus(brouillon)) !== JSON.stringify(voulus(brouillonDe(reglages)));
  const regler = (valeurs: Brouillon) => {
    enregistrer.reset();
    setSaisie({ ...saisie, ...valeurs });
  };

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    // L'envoi remplace tout : les champs non touchés partent d'une lecture fraîche.
    const frais = (await relire()) ?? reglages;
    enregistrer.mutate({ body: voulus({ ...brouillonDe(frais), ...saisie }) });
  };

  return (
    <form aria-labelledby="valeurs" className="flex flex-col gap-3" onSubmit={envoyer}>
      <fieldset disabled={!superadmin} className="mb-6">
        <legend className="titre mb-3 text-4xl">Thème</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {THEMES.map(({ theme, nom, aide, image }) => (
            <label
              key={theme}
              className="group relative flex h-40 cursor-pointer flex-col justify-end overflow-hidden rounded-xl bg-plan p-4 outline-offset-2 has-checked:outline-2 has-checked:outline-white has-focus-visible:outline-2 has-focus-visible:outline-ring has-disabled:cursor-default"
            >
              <img src={image} alt="" className="absolute inset-0 size-full object-cover opacity-45 group-has-checked:opacity-80" />
              <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/90 to-transparent" />
              <input
                type="radio"
                name="theme"
                className="sr-only"
                aria-label={nom}
                aria-describedby={`theme-${theme}`}
                checked={(brouillon.theme ?? reglages.theme.repli) === theme}
                onChange={() => regler({ theme: theme === reglages.theme.repli ? undefined : theme })}
              />
              <span aria-hidden className="titre relative flex items-center gap-2 text-3xl">
                {nom}
                <CheckIcon className="hidden size-6 group-has-checked:block" />
              </span>
              <span id={`theme-${theme}`} className="relative text-sm text-zinc-200">
                {aide}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <h2 id="valeurs" className="titre text-4xl">
        L'Instance
      </h2>
      <ul className="grid gap-2 lg:grid-cols-2">
        {INTERRUPTEURS.map(({ champ, nom, aide }) => {
          const { repli } = reglages[champ];
          return (
            <Ligne key={champ} id={champ} nom={nom} aide={aide}>
              <Switch
                id={champ}
                disabled={!superadmin}
                checked={brouillon[champ] ?? repli}
                onCheckedChange={(coche) => regler({ [champ]: coche === repli ? undefined : coche })}
              />
            </Ligne>
          );
        })}
        {NOMBRES.map(({ champ, nom, unite, aide }) => {
          const { repli, min, max } = reglages[champ];
          const regle = brouillon[champ] !== undefined;
          return (
            <Ligne
              key={champ}
              id={champ}
              nom={nom}
              aide={`${aide} De ${min} à ${max}.`}
              retour={superadmin && regle ? `${repli} ${unite}` : null}
              onRetour={() => regler({ [champ]: undefined })}
            >
              <Input
                id={champ}
                type="number"
                required
                // Une valeur par défaut hors bornes ne doit pas bloquer l'envoi.
                min={regle ? min : undefined}
                max={regle ? max : undefined}
                disabled={!superadmin}
                value={brouillon[champ] ?? repli}
                onChange={(e) => regler({ [champ]: e.target.value })}
                className="chiffre w-24"
              />
              <span className="w-16 text-doux">{unite}</span>
            </Ligne>
          );
        })}
        <Ligne
          id="fuseauHoraire"
          nom="Fuseau horaire"
          aide="Il découpe les jours, pour ranger les clips et l'activité."
          retour={superadmin && brouillon.fuseauHoraire !== undefined ? reglages.fuseauHoraire.repli : null}
          onRetour={() => regler({ fuseauHoraire: undefined })}
        >
          <Input
            id="fuseauHoraire"
            list="fuseaux"
            required
            disabled={!superadmin}
            value={brouillon.fuseauHoraire ?? reglages.fuseauHoraire.repli ?? ""}
            onChange={(e) => regler({ fuseauHoraire: e.target.value })}
            className="w-44"
          />
          <datalist id="fuseaux">
            {Intl.supportedValuesOf("timeZone").map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </Ligne>
      </ul>
      {enregistrer.isError && <ErrorAlert error={enregistrer.error} />}
      {superadmin && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!change || enregistrer.isPending}>
            Enregistrer
          </Button>
          {enregistrer.isSuccess && !change && (
            <p role="status" className="flex items-center gap-2">
              <CheckIcon aria-hidden className="size-5 text-vert" />
              Enregistré
            </p>
          )}
        </div>
      )}
      <p className="text-sm text-doux">
        La connexion Discord, l'adresse publique, la base de données et les dossiers se règlent sur le serveur : une erreur ici couperait l'accès au site.
      </p>
    </form>
  );
}

/** Un réglage : son nom, à quoi il sert, son champ, et le retour à la valeur par défaut quand il est changé ici. */
function Ligne({ id, nom, aide, retour, onRetour, children }: { id: string; nom: string; aide: string; retour?: string | null; onRetour?: () => void; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-plan p-4">
      <div className="min-w-52 flex-1">
        <Label htmlFor={id} className="text-base font-semibold">
          {nom}
        </Label>
        <p className="text-sm text-doux">{aide}</p>
        {retour && (
          <Button type="button" variant="link" size="sm" className="h-auto min-h-0 p-0" aria-label={`${nom} : revenir à ${retour}`} onClick={onRetour}>
            Revenir à {retour}
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </li>
  );
}

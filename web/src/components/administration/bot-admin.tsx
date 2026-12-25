import { useQueryClient } from "@tanstack/react-query";
import { CheckIcon, KeyRoundIcon, MinusIcon, RefreshCwIcon, UnlinkIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { $api, type Schemas } from "@/api/client";
import { Confirmer } from "@/components/confirmer";
import { CopyField } from "@/components/copy-field";
import { useMaintenant } from "@/components/draft-champions-view";
import { ErrorAlert, LoadingRows } from "@/components/query-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { dateLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";

const POLLING_MS = 30_000;
/** Pendant qu'un code attend d'être collé dans Uchuu, pour passer à « lié » dès l'échange. */
const POLLING_CODE_MS = 3000;

type Etat = Schemas["EtatDeLaLiaison"];

/** L'onglet Bot : lier Uchuu par un code, voir s'il va bien, le délier (ADR 0024). */
export function BotAdmin({ superadmin }: { superadmin: boolean }) {
  const etat = $api.useQuery("get", "/administration/bot", undefined, {
    refetchInterval: (query) => (query.state.data?.codeExpireLe ? POLLING_CODE_MS : POLLING_MS),
  });

  if (etat.isPending) return <LoadingRows />;
  if (etat.isError) return <ErrorAlert error={etat.error} />;

  return (
    <div className="flex flex-col gap-10">
      <Liaison etat={etat.data} superadmin={superadmin} />
      {/* Une nouvelle liaison relance la vérification aussitôt. */}
      {etat.data.source !== "Aucune" && <Sante key={etat.data.lieeLe ?? etat.data.source} />}
    </div>
  );
}

const origine = (etat: Etat) => {
  if (etat.source === "Aucune")
    return "Sans bot, pas d'annonces sur Discord : les liens des Capitaines se copient à la main.";
  if (etat.source === "Variables")
    return "Réglé par les variables d'environnement de l'API. Un code les remplace, sans les effacer.";
  return `Lié depuis cet onglet${etat.lieeLe ? ` le ${dateLabel(etat.lieeLe)}` : ""}.`;
};

function Liaison({ etat, superadmin }: { etat: Etat; superadmin: boolean }) {
  const queryClient = useQueryClient();
  const [demande, setDemande] = useState(false);
  const relire = { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["get", "/administration/bot"] }) };
  const creer = $api.useMutation("post", "/administration/bot/code", relire);
  const delier = $api.useMutation("delete", "/administration/bot", relire);
  // Échangé, expiré ou remplacé ailleurs, le code n'est plus celui que l'API attend : il disparaît.
  const code = creer.data && creer.data.expireLe === etat.codeExpireLe ? creer.data : null;

  return (
    <section aria-labelledby="liaison" className="flex flex-col gap-3">
      <h2 id="liaison" className="titre text-4xl">
        {etat.source === "Aucune" ? "Uchuu n'est pas lié" : "Uchuu est lié"}
      </h2>
      <div className="flex flex-col gap-4 rounded-xl bg-plan p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-64 flex-1">
            {etat.url && <p className="font-semibold break-all">{etat.url}</p>}
            <p className="text-doux">{origine(etat)}</p>
            {!superadmin && <p className="text-doux">Seul un Superadmin peut lier ou délier le bot.</p>}
          </div>
          {superadmin && (
            <Button variant="outline" disabled={creer.isPending} onClick={() => creer.mutate({})}>
              <KeyRoundIcon />
              Créer un code
            </Button>
          )}
          {superadmin && etat.source === "Onglet" && (
            <Button variant="ghost" className="text-rouge" disabled={delier.isPending} onClick={() => setDemande(true)}>
              <UnlinkIcon />
              Délier
            </Button>
          )}
        </div>
        {code && (
          <div className="flex flex-col gap-2">
            <CopyField id="code-de-liaison" label="Code à coller dans Uchuu : /admin, page Shameless" value={code.code} />
            <TempsRestant expireLe={code.expireLe} />
          </div>
        )}
        {creer.isError && <ErrorAlert error={creer.error} />}
        {delier.isError && <ErrorAlert error={delier.error} />}
      </div>
      {demande && (
        <Confirmer
          titre="Délier Uchuu ?"
          texte="Uchuu ne recevra plus rien de Shameless et ne pourra plus l'appeler. Si des variables d'environnement sont réglées, elles reprennent. Pour le lier à nouveau, il faudra un nouveau code."
          bouton="Délier"
          onNon={() => setDemande(false)}
          onOui={() => {
            setDemande(false);
            delier.mutate({});
          }}
        />
      )}
    </section>
  );
}

function TempsRestant({ expireLe }: { expireLe: string }) {
  const secondes = Math.max(0, Math.ceil((new Date(expireLe).getTime() - useMaintenant(1000)) / 1000));
  return (
    <p className="text-sm text-doux">
      Encore {Math.floor(secondes / 60)} min {secondes % 60} s. Il ne sert qu'une fois, et un nouveau code l'annule.
    </p>
  );
}

/** La santé du bot dans les deux sens, relue toutes les 30 s et à la demande. */
function Sante() {
  const sante = $api.useQuery("get", "/administration/bot/sante", undefined, { refetchInterval: POLLING_MS, staleTime: 0 });
  const detail = sante.data?.detail;

  return (
    <section aria-labelledby="sante" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sante" className="titre text-4xl">
          Est-ce qu'il va bien ?
        </h2>
        <Button variant="outline" disabled={sante.isFetching} onClick={() => void sante.refetch()}>
          <RefreshCwIcon />
          Vérifier maintenant
        </Button>
      </div>
      {sante.isPending && <LoadingRows />}
      {sante.isError && <ErrorAlert error={sante.error} />}
      {sante.data?.probleme && (
        <Alert variant="destructive">
          <AlertDescription>{sante.data.probleme}</AlertDescription>
        </Alert>
      )}
      {sante.data && (
        <ul className="grid gap-2 lg:grid-cols-2">
          <Ligne nom="Adresse" ok={sante.data.joignable} texte={sante.data.joignable ? "Uchuu répond" : "Uchuu ne répond pas"} />
          {sante.data.cleAcceptee !== null && (
            <Ligne nom="Clé" ok={sante.data.cleAcceptee} texte={sante.data.cleAcceptee ? "Uchuu reconnaît Shameless" : "Uchuu refuse la clé"} />
          )}
          {detail && (
            <>
              <Ligne
                nom="Signature"
                ok={detail.signatureOk}
                texte={detail.signatureOk ? "Les messages envoyés à Uchuu sont acceptés" : "Uchuu refuse les messages signés : refais la liaison"}
              />
              <Ligne
                nom="Discord"
                ok={detail.discordConnecte}
                texte={
                  detail.discordConnecte
                    ? `Connecté${detail.discordLatenceMs === null ? "" : `, ${detail.discordLatenceMs} ms`}`
                    : "Uchuu n'est pas connecté à Discord"
                }
              />
              <Ligne nom="Serveur" ok={detail.serveur !== null} texte={detail.serveur ?? "Aucun serveur choisi dans Uchuu"} />
              <Ligne
                nom="Retour vers Shameless"
                ok={detail.retourOk}
                texte={detail.retourOk ? "Uchuu arrive à appeler Shameless" : `Uchuu n'arrive pas à appeler Shameless${detail.retourErreur ? ` : ${detail.retourErreur}` : ""}`}
              />
            </>
          )}
        </ul>
      )}
      {detail && detail.fonctions.length > 0 && (
        <>
          <h3 className="titre mt-4 text-3xl">Ses fonctions</h3>
          <ul className="grid gap-2 lg:grid-cols-2">
            {detail.fonctions.map((f) => (
              <Ligne
                key={f.cle}
                nom={f.nom}
                ok={f.active ? f.ok : null}
                texte={f.salon ? `#${f.salon}` : undefined}
                probleme={f.probleme}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Un point vérifié. `ok` null : une fonction désactivée, ni bonne ni mauvaise. */
function Ligne({ nom, ok, texte, probleme }: { nom: string; ok: boolean | null; texte?: string; probleme?: string | null }) {
  const Icone = ok === null ? MinusIcon : ok ? CheckIcon : XIcon;
  return (
    <li className="flex items-center gap-3 rounded-xl bg-plan p-3">
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full",
          ok === null ? "bg-plan2 text-doux" : ok ? "bg-vert text-black" : "bg-rouge text-white",
        )}
      >
        <Icone aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1 text-doux">
        <strong className="block font-semibold text-white">{nom}</strong>
        {texte && <span className="block break-words">{texte}</span>}
        {probleme && <span className="block break-words text-or">{probleme}</span>}
      </span>
      <span className="text-sm text-doux">{ok === null ? "Désactivée" : ok ? "OK" : "Problème"}</span>
    </li>
  );
}

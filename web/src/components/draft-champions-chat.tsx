import { useQueryClient } from "@tanstack/react-query";
import { ChevronsRightIcon, MessageSquareIcon, SendIcon } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { $api } from "@/api/client";
import { AvatarJoueur } from "@/components/avatar-joueur";
import { ErrorAlert } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { POLLING_DRAFT_MS } from "@/lib/draft-champions-queries";
import { ding } from "@/lib/draft-sons";
import { cn } from "@/lib/utils";

/** Longueur maximale d'un message, la même que côté API. */
const LONGUEUR_MAX = 300;

const CLE_SPECTATEUR = "shameless:spectateur-id";
const CLE_CHAT_OUVERT = "shameless:chat-ouvert";

let idEnMemoire: string | null = null;

/**
 * Le jeton qui garde le pseudo « Spectateur N » d'un spectateur sans connexion d'un message à l'autre.
 * Conservé dans le navigateur ; en mémoire seulement si le stockage est indisponible.
 */
export function spectateurId(): string {
  try {
    const existant = localStorage.getItem(CLE_SPECTATEUR);
    if (existant) return existant;
    const nouveau = crypto.randomUUID();
    localStorage.setItem(CLE_SPECTATEUR, nouveau);
    return nouveau;
  } catch {
    return (idEnMemoire ??= crypto.randomUUID());
  }
}

/** Ouvert d'office seulement là où il tient à côté de la draft ; ensuite, le dernier choix fait. */
function ouvertAuDepart(): boolean {
  const large = window.innerWidth >= 1280;
  try {
    return (localStorage.getItem(CLE_CHAT_OUVERT) ?? (large ? "oui" : "non")) === "oui";
  } catch {
    return large;
  }
}

/**
 * Le chat de la draft : ses messages, relus régulièrement, et son volet ouvert ou rabattu. Un message d'un autre fait
 * sonner ; volet rabattu, il compte comme non lu. `actif` : la draft est ouverte et pas terminée.
 */
export function useChatDeLaDraft(lien: string, actif: boolean) {
  const [ouvert, setOuvert] = useState(ouvertAuDepart);
  const messages = $api.useQuery(
    "get",
    "/liens/{lien}/draft-champions/messages",
    { params: { path: { lien } } },
    { refetchInterval: POLLING_DRAFT_MS, retry: false, enabled: actif },
  );
  const liste = messages.data?.messages ?? [];
  const total = messages.data ? liste.length : null;
  // Les messages déjà là à l'arrivée ne sont ni sonnés ni comptés.
  const [lus, setLus] = useState<number | null>(null);
  if (total !== null && (lus === null || lus > total || (ouvert && lus !== total))) setLus(total);

  const entendus = useRef<number | null>(null);
  const ecrits = useRef(0);
  useEffect(() => {
    if (total === null) return;
    const nouveaux = entendus.current === null ? 0 : total - entendus.current;
    if (nouveaux > ecrits.current) ding();
    if (nouveaux !== 0) ecrits.current = Math.max(0, ecrits.current - Math.max(0, nouveaux));
    entendus.current = total;
  }, [total]);

  return {
    liste,
    ouvert,
    nonLus: ouvert || total === null || lus === null ? 0 : total - lus,
    /** À appeler quand on écrit soi-même : ce message-là ne sonne pas. */
    noterEcrit: () => void ecrits.current++,
    basculer: () => {
      try {
        localStorage.setItem(CLE_CHAT_OUVERT, ouvert ? "non" : "oui");
      } catch {
        // Sans stockage, le choix vaut pour cette page.
      }
      setOuvert(!ouvert);
    },
  };
}

type Chat = ReturnType<typeof useChatDeLaDraft>;

/** Le bouton de l'en-tête quand le chat est rabattu, avec le nombre de messages non lus. */
export function BoutonDuChat({ chat: { nonLus, basculer } }: { chat: Chat }) {
  return (
    <Button variant="ghost" aria-expanded={false} aria-label={nonLus ? `Ouvrir le chat, ${nonLus} non lus` : "Ouvrir le chat"} onClick={basculer}>
      <span key={nonLus} className={cn("relative", nonLus > 0 && "sonne mr-1.5")}>
        <MessageSquareIcon className="size-5" />
        {nonLus > 0 && (
          <span className="tampon absolute -top-2.5 -right-2.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rouge px-1 text-xs font-bold text-black">
            {nonLus > 9 ? "9+" : nonLus}
          </span>
        )}
      </span>
      <span className="hidden sm:inline">Chat</span>
    </Button>
  );
}

/** Le volet du chat : à droite de la draft sur un grand écran, en bas sinon. */
export function ChatDeLaDraft({ lien, chat }: { lien: string; chat: Chat }) {
  const { liste, basculer, noterEcrit } = chat;
  const queryClient = useQueryClient();
  const [texte, setTexte] = useState("");
  const fil = useRef<HTMLUListElement>(null);
  const ecrire = $api.useMutation("post", "/liens/{lien}/draft-champions/messages", {
    onSuccess: () => {
      noterEcrit();
      setTexte("");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["get", "/liens/{lien}/draft-champions/messages"] }),
  });

  useEffect(() => {
    if (fil.current) fil.current.scrollTop = fil.current.scrollHeight;
  }, [liste.length]);

  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    const contenu = texte.trim();
    if (contenu) ecrire.mutate({ params: { path: { lien } }, body: { contenu, spectateurId: spectateurId() } });
  };

  return (
    <section
      aria-label="Chat"
      className="chat fixed inset-x-0 bottom-0 z-40 flex h-[55vh] flex-col rounded-t-2xl bg-plan shadow-2xl xl:absolute xl:inset-y-0 xl:right-0 xl:left-auto xl:h-auto xl:w-72 xl:rounded-none xl:bg-black/60 xl:shadow-none"
    >
      <div className="flex items-center justify-between py-2 pr-2 pl-4">
        <h2 className="titre text-2xl">Chat</h2>
        <Button variant="ghost" size="icon" aria-label="Rabattre le chat" title="Rabattre le chat" aria-expanded onClick={basculer}>
          <ChevronsRightIcon className="size-5 rotate-90 xl:rotate-0" />
        </Button>
      </div>
      <ul ref={fil} role="log" aria-label="Messages" tabIndex={0} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-2">
        {liste.length === 0 && <li className="mt-auto text-doux">Aucun message.</li>}
        {liste.map((m, i) => (
          <li key={m.id} className={cn("surgit flex items-start gap-2 text-[15px] leading-snug", i === 0 && "mt-auto")}>
            <AvatarJoueur prenom={m.auteur} avatarUrl={m.avatarUrl} className="mt-0.5 size-6 text-xs" />
            <div className="min-w-0">
              <strong className={cn("block text-sm", m.equipe ? "text-white" : "text-doux")}>{m.auteur}</strong>
              <span className="break-words">{m.contenu}</span>
            </div>
          </li>
        ))}
      </ul>
      {ecrire.isError && (
        <div className="px-3">
          <ErrorAlert error={ecrire.error} />
        </div>
      )}
      <form onSubmit={envoyer} className="flex gap-2 p-3">
        <Input
          aria-label="Message"
          placeholder="Écrire à tous"
          value={texte}
          maxLength={LONGUEUR_MAX}
          onChange={(e) => setTexte(e.target.value)}
          className="min-w-0 flex-1"
        />
        <Button type="submit" size="icon" aria-label="Envoyer" disabled={ecrire.isPending || !texte.trim()}>
          <SendIcon />
        </Button>
      </form>
    </section>
  );
}

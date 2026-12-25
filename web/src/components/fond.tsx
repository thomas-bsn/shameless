import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ClapperboardIcon, SkipForwardIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { $api } from "@/api/client";
import { clipVideoUrl } from "@/components/clip-video";
import { Button } from "@/components/ui/button";
import { splashUrl } from "@/lib/images-de-champion";
import { sessionQuery } from "@/lib/session";

/** Écran étroit : sous le point de rupture `md` de Tailwind. Pas de vidéo sur la connexion d'un téléphone. */
const ECRAN_ETROIT = "(max-width: 767px)";
const MOINS_D_ANIMATIONS = "(prefers-reduced-motion: reduce)";

function useMediaQuery(query: string): boolean {
  const subscribe = (onChange: () => void) => {
    const media = window.matchMedia?.(query);
    media?.addEventListener("change", onChange);
    return () => media?.removeEventListener("change", onChange);
  };
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false, () => false);
}

/**
 * Le Fond de « Ce soir » : des Clips de l'Instance qui s'enchaînent. Une seule vidéo est chargée, nette dans la carte et
 * recopiée floue derrière la page, donc toujours synchronisée. Une image fixe prend le relais sans Clip, sur écran
 * étroit, avec la réduction des animations, ou quand aucun clip ne se lit.
 */
export function useFond(): { fond: ReactNode; carte: ReactNode } {
  const session = useQuery(sessionQuery);
  const etroit = useMediaQuery(ECRAN_ETROIT);
  const mouvementReduit = useMediaQuery(MOINS_D_ANIMATIONS);
  const actif = !!session.data && !etroit && !mouvementReduit;

  const clips = $api.useQuery("get", "/clips/fond", {}, { enabled: actif, staleTime: Infinity, refetchOnWindowFocus: false });
  const [illisibles, setIllisibles] = useState<number[]>([]);
  const [rang, setRang] = useState(0);
  const video = useRef<HTMLVideoElement>(null);

  const lisibles = (clips.data ?? []).filter((clip) => !illisibles.includes(clip.id));
  const courant = actif && lisibles.length > 0 ? lisibles[rang % lisibles.length] : undefined;

  // La lecture s'arrête quand la page est cachée, et ne reprend que si le Fond est actif.
  useEffect(() => {
    if (!actif) return;
    const surVisibilite = () => {
      if (document.hidden) video.current?.pause?.();
      else void video.current?.play?.()?.catch(() => {});
    };
    document.addEventListener("visibilitychange", surVisibilite);
    return () => document.removeEventListener("visibilitychange", surVisibilite);
  }, [actif]);

  // 640 px de large suffisent : le flou cache le reste, et la copie ne coûte presque rien.
  const toile = useRef<HTMLCanvasElement>(null);
  const avecVideo = courant !== undefined;
  useEffect(() => {
    if (!avecVideo) return;
    let id = 0;
    let avant = 0;
    const peindre = (t: number) => {
      id = requestAnimationFrame(peindre);
      const source = video.current;
      const copie = toile.current;
      if (!source || !copie || t - avant < 33 || source.readyState < 2) return;
      avant = t;
      copie.getContext("2d")?.drawImage(source, 0, 0, copie.width, copie.height);
    };
    id = requestAnimationFrame(peindre);
    return () => cancelAnimationFrame(id);
  }, [avecVideo]);

  // Le clip suivant n'est préchargé qu'en métadonnées, hors de l'écran : un seul clip est chargé en entier.
  const suivantId = courant && lisibles.length > 1 ? lisibles[(rang + 1) % lisibles.length].id : undefined;
  useEffect(() => {
    if (suivantId === undefined) return;
    const precharge = document.createElement("video");
    precharge.preload = "metadata";
    precharge.muted = true;
    precharge.src = clipVideoUrl(suivantId);
    return () => {
      precharge.removeAttribute("src");
      precharge.load?.();
    };
  }, [suivantId]);

  const suivant = () => setRang((r) => r + 1);

  return {
    fond: (
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        <img data-testid="fond-fixe" src={splashUrl("Caitlyn", 19)} alt="" className="absolute inset-0 size-full scale-110 object-cover blur-[4px]" />
        {courant && (
          <canvas ref={toile} width={640} height={360} className="absolute inset-0 size-full scale-110 object-cover blur-[4px] brightness-125 saturate-125" />
        )}
        <span className="absolute inset-0 bg-[#000]/15" />
      </div>
    ),
    carte: courant && (
      <div className="flex w-full max-w-md flex-col gap-3">
        <video
          key={courant.id}
          ref={video}
          src={clipVideoUrl(courant.id)}
          autoPlay
          muted
          playsInline
          loop={lisibles.length === 1}
          preload="metadata"
          onEnded={suivant}
          // Un clip illisible est sauté : le suivant prend sa place dans la liste.
          onError={() => setIllisibles((ids) => [...ids, courant.id])}
          className="croise aspect-video w-full rounded-xl bg-[#000] object-cover shadow-2xl"
        />
        <div className="flex items-center justify-between gap-3">
          <p>
            Clip de <strong>{courant.auteurNom}</strong>
            {courant.gameId != null && (
              <>
                ,{" "}
                <Link to="/games/$gameId" params={{ gameId: String(courant.gameId) }} className="underline underline-offset-4">
                  Game {courant.gameId}
                </Link>
              </>
            )}
          </p>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link to="/clips" search={{ clip: courant.id }}>
                <ClapperboardIcon />
                Regarder
              </Link>
            </Button>
            {lisibles.length > 1 && (
              <Button variant="outline" onClick={suivant}>
                <SkipForwardIcon />
                Suivant
              </Button>
            )}
          </div>
        </div>
      </div>
    ),
  };
}

# 0026 — Le Replay vient de la timeline du client LoL, gardée brute

Statut : acceptée — 2026-12-25 ; nuance l'ADR 0022

## Contexte
L'onglet Replay doit remontrer une custom sur une carte : positions, kills, objectifs. L'ADR 0022
dit qu'en custom aucune timeline n'existe. C'est vrai de l'API de Riot (match-v5, sans clé
Production), mais le client LoL garde la sienne : `GET /lol-match-history/v1/game-timelines/{gameId}`,
sur l'API locale que le Companion lit déjà. Elle donne une frame par minute (position, or, CS) et les
kills et objectifs datés et placés. Elle n'est pas documentée, peut arriver en retard, et ne dit pas
qui est le participant n° 1 à 10 : ni PUUID, ni champion.

## Décision
- Le Companion lit la timeline à la fin de la game et l'envoie **telle quelle**
  (`POST /companion/{code}/replays`), une fois le Rapport reçu par l'API (accepté ou en revue), avec
  le même identifiant Riot et le même Code. Il y joint, par liste blanche, ce qui relie un participant
  à son joueur dans `/lol-match-history/v1/games/{gameId}` : numéro, PUUID, `teamId`, `championId`.
- Le replay est un bonus : essais espacés en arrière-plan, puis abandon avec une ligne de journal. Il
  ne passe ni par le Rapport, ni par sa file, et ne montre rien.
- (2026-12-28) Le Fichier de Rapport, lui, porte tout : le Companion y ajoute le replay (`replay`) dès
  qu'il l'a lu, et complète au démarrage les anciens fichiers tant que le client LoL a encore la partie.
  Un import (ADR 0020) garde ce replay ; réimporter un fichier complété le donne à une game déjà importée.
- L'API garde le brut dans une table à part (`replays`), sans navigation depuis la game : aucune liste
  de games ne le charge. Un seul replay par identifiant Riot, le premier reçu.
- Un replay est accepté si la Série du code a reçu le Rapport de cette partie, même si elle est
  terminée depuis. Il se **lit par l'identifiant Riot de la game** : il apparaît quand un Rapport en
  revue est accepté, et ne s'accroche pas à la game si ce Rapport est rejeté puis remplacé.
- La conversion se fait à la lecture (`GET /games/{id}/replay`), avec la game telle qu'elle est alors.
  Un participant est relié par son PUUID ; si le client n'en donne pas un propre au joueur, par son
  champion quand il est unique dans la game ; jamais par son ordre. L'Équipe et le Side viennent de
  la game. Un joueur introuvable (retiré par une correction) garde son trajet, sans Joueur.
- Le format de lecture ne dépend pas de la source ; `trajetsEstimes` dit si les trajets entre deux
  positions sont devinés. Une donnée absente n'a pas de ligne, jamais un zéro.

- Le type d'un dragon et son âme se lisent dans la timeline (`monsterSubType`) ; absents, l'événement
  reste « Dragon », sans élément inventé.
- La carte est une scène three.js dessinée par nous : relief, buissons et bâtiments aux vraies places,
  murs volontairement bas, aucun modèle ni texture du jeu. Le relief se déduit de l'image de la carte servie par Data
  Dragon. three.js est utilisé sans react-three-fiber : l'horloge du lecteur dessine hors de React. Il
  ne se télécharge qu'à l'ouverture de l'onglet. Sans WebGL, la carte est à plat.
- Téléportations, rappels et ultimes de voyage ne sont pas dans la timeline : ils sont déduits d'un
  déplacement impossible à pied, avec des règles prudentes, et toujours annoncés « probable ».

Alternatives écartées : joindre la timeline au Rapport (un retard ou un JSON inattendu toucherait les
stats) ; convertir à la réception (une meilleure conversion ne profiterait pas aux games déjà
reçues) ; remplacer la Chronologie, qui reste la source des Courbes.

## Conséquences
- Pas de replay pour les games d'avant, les games saisies à la main, ni avec un ancien Companion,
  sauf si leur Fichier de Rapport, complété depuis, est importé.
- Une position par minute : le lecteur passe exactement par chacune, et estime les trajets entre elles. (2026-12-30) Le lieu
  d'un kill place aussi ses assistants, et la réapparition suit le niveau du mort.
- Avec un relevé par minute, la plupart des Téléportations restent invisibles : rien ne les prouve.
- Le retour des inhibiteurs est estimé à cinq minutes.
- Pas encore vérifié sur une custom à dix joueurs humains.

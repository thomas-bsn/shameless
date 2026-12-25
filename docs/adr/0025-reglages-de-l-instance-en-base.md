# 0025 — Les réglages de l'Instance en base, la variable en repli

Statut : acceptée — 2026-12-25 (complète les ADR 0013, 0014 et 0024)

## Contexte
Changer la clé Riot, la durée du vote ou la taille des clips demandait de modifier une variable, ou le
code, puis de redéployer. Une clé Riot expirée arrêtait l'actualisation jusqu'à ce que l'Opérateur soit
devant le serveur.

## Décision
**Une ligne en base.** `reglages_instance` a une colonne par réglage ; null laisse le repli en service :
la variable d'environnement, sinon la valeur par défaut. Comme pour la liaison du bot (ADR 0024), les
options sont des objets uniques que `ReglagesEnService` modifie au démarrage et à chaque changement, sans
redémarrage. Cela suppose une seule instance de l'API. Les valeurs sont bornées par l'API.

**La clé Riot** est chiffrée par DataProtection et n'est jamais renvoyée, même masquée : l'onglet dit si
une clé est en place, d'où elle vient et si Riot l'accepte. Une clé n'est gardée qu'après un appel réussi
à Riot ; si Riot est en panne, elle n'est pas gardée et le message le dit. Une chaîne vide en base veut
dire « retirée exprès » : elle passe avant la variable, à laquelle on peut revenir. Une clé indéchiffrable
(volume `/keys` perdu) est ignorée avec une erreur dans les logs.

**L'actualisation automatique** tourne toujours et regarde chaque minute s'il est l'heure : la clé,
l'interrupteur et l'intervalle peuvent donc changer à tout moment. Les rôles restent relus une fois par
semaine.

**La fin du vote est gardée par game** (`votes_ferment_le`), calculée quand la game se termine. Changer la
durée ne rouvre ni ne raccourcit aucun vote. `GET /bot/games/{id}` donne cette heure dans
`votesFermentLe` : Shameless fait foi, le bot n'a plus de durée à connaître.

Une game terminée par une ancienne API, sans cette heure, ferme ses votes 10 minutes après sa fin.

**Valeurs invalides.** Une valeur en base hors bornes, ou un fuseau disparu, est ignorée avec une erreur
dans les logs : son repli sert. Le repli, lui, peut être hors des bornes de l'onglet.

**Droits.** Un Administrateur lit, seul un Superadministrateur change.

**Hors de l'onglet** : la connexion Discord, l'adresse publique, la base de données et les dossiers. Une
erreur sur l'un d'eux couperait l'accès à l'onglet qui permettrait de la corriger.

## Conséquences
- Une valeur réglée dans l'onglet cache la variable : la changer sur le serveur n'a plus d'effet tant
  que l'onglet ne revient pas à la valeur par défaut.
- Uchuu lit la taille maximale d'un clip en vigueur dans `GET /bot/sante` (`tailleMaxClipOctets`).

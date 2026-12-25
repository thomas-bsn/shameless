# Site public ou privé

**Statut** : accepté

## Contexte
Toute l'Instance demandait une connexion Discord, même pour regarder une game ou un classement.

## Décision
**Public par défaut.** Un réglage de l'Instance (`site_public`, ADR 0025) ouvre la lecture à tout le monde.
Coupé dans Admin > Réglages, le site redemande une connexion pour tout.

**Une liste explicite.** Seules les routes marquées `Policies.Lecture` s'ouvrent. Toute autre route garde la
règle d'origine : une session. Une nouvelle route est donc fermée tant que personne n'a décidé du contraire.

**Restent fermés dans les deux cas** : toutes les commandes (ouvrir une Soirée, ajouter un Joueur, rattacher
un Clip…), les liens d'accès, le code Companion, la liste des Utilisateurs et l'administration.

`GET /instance` est ouvert : le site y lit s'il doit demander une connexion.

## Conséquences
- En public, les prénoms, les RiotId, les pseudos et identifiants Discord et les Clips sont lisibles par n'importe qui.
- Une Instance mise à jour devient publique sans autre action. `Instance__SitePublic=false` change ce défaut.

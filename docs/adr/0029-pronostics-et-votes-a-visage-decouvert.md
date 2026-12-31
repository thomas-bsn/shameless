# 0029 — Pronostics à visage découvert, votes lisibles par tous à la clôture

Statut : acceptée — 2026-12-30 (révise l'ADR 0013 sur qui pronostique et sur l'anonymat des votes) ; révisée le
2026-12-31 : qui a voté pour qui se lit par tous, et non plus par les seuls Administrateurs

## Contexte
Les pronostics étaient réservés aux Spectateurs et ne se lisaient qu'après la game, dans son récap. Les votes DOFD ne
montraient que le décompte : personne ne savait qui avait voté pour qui. Le groupe veut les pronostics et les votes à visage
découvert.

## Décision
- **Tout le monde pronostique**, Joueurs de la Série compris. Rien d'autre ne change : verrouillage au début de la game,
  ni points ni classement.
- **Les pronostics se lisent dès leur dépôt** : `GET /series/{id}/pronostics` donne ceux de la prochaine game, par nom,
  et la page Soirée les montre sous la Série en cours.
- **Les votes se lisent par tous une fois clos.** `GET /games/{id}/votes` donne alors qui a voté pour qui à tous ceux qui
  voient la game (visiteurs compris sur un site public), y compris pour les bulletins nominatifs déposés avant la révision. Le bulletin garde le nom du votant au moment du vote (`votant_nom`) : le
  prénom de son Joueur s'il joue la game, sinon le nom Discord envoyé par le bot (`votantNom`, facultatif), sinon
  « Spectateur » et la fin de son ID. Tant que les votes sont ouverts, rien n'est dévoilé, comme avant.
- **Les bulletins d'avant restent anonymes** : sans nom, ils sont comptés à part (`anonymes`). Leurs votants ont voté en
  se croyant anonymes.

## Conséquences
- Le bot peut envoyer `votantNom` pour nommer un Spectateur ; sans lui, le Spectateur apparaît par la fin de son ID.
- Le bot envoie aussi la photo Discord du votant et du pronostiqueur (`votantAvatarUrl`, `pronostiqueurAvatarUrl`,
  facultatives) ; l'API ne garde que les images du CDN de Discord (`cdn.discordapp.com`), pour qu'aucune autre adresse
  n'arrive dans une image du site. Le récap montre les votes en anneau, avec les votants (photo et
  nom) sous chaque joueur voté, et les pronostics en cartes, chacun avec sa photo et son « justes / faits ».
- Le bot n'a plus à écarter les Joueurs de la Série des pronostics.

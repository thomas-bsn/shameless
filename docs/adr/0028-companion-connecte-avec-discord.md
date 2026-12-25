# 0028 — Le Companion se connecte une fois avec Discord

Statut : acceptée — 2026-12-25 (révise l'ADR 0010 sur la saisie du code Companion)

## Contexte
Il fallait copier un code depuis la page de la Série et le coller dans le Companion, à chaque Série. Lier son Joueur à son
Discord se faisait à part, sur le site. Le Companion connaît pourtant le compte LoL ouvert.

## Décision
- La connexion Discord est obligatoire, une seule fois. Le Companion ouvre `GET /auth/companion` dans le navigateur et écoute sur
  un port libre de `127.0.0.1`. L'API passe par la connexion habituelle (ADR 0005) puis redirige vers ce port, jamais ailleurs.
- L'URL ne porte qu'un billet de deux minutes, lié à un secret resté dans l'app (même principe que PKCE). L'app l'échange contre
  un jeton d'un an, gardé chiffré par Windows (DPAPI).
- Billet et jeton sont chiffrés avec les clés du cookie de session : aucune table.
- Avec le jeton, `POST /companion/moi` lie l'Utilisateur au Joueur du compte LoL ouvert, s'il n'est lié à personne et que ce
  Joueur n'a pas de Discord. Sinon l'app demande « Tu es X ? ». « Ce n'est pas moi » retire le lien et n'en propose plus.
- La même route rend le code de la Série en cours où joue ce Joueur. Le reste (rapports, présence, replay) utilise ce code comme
  avant ; il n'est plus montré à personne.

Alternatives écartées :
- Garder la saisie du code en secours : deux chemins à expliquer et à tester, pour un cas que la connexion couvre.
- Une table de jetons : utile pour révoquer un seul appareil, pas nécessaire à un groupe d'amis.

## Conséquences
- Un jeton volé ne se révoque pas seul : il faut attendre un an, ou renouveler les clés de Data Protection, ce qui déconnecte
  tout le monde. Il ne donne accès qu'à trois choses : lier son Joueur, retirer ce lien, lire le code de sa Série.
- Un Companion d'une ancienne version demande encore un code que le site ne montre plus : il faut le retélécharger.
- Une custom jouée hors de Shameless est ignorée : l'app sait qu'aucune Série n'est en cours.

# 0036 — Peak automatique avec OP.GG

Statut : proposée — 2026-12-30.

## Contexte
Le Peak relève le cost de départ (ADR 0035), mais les joueurs oublient de le déclarer. L'API Riot ne donne que le rang
actuel. Le serveur MCP public d'OP.GG donne le meilleur rang SoloQ des saisons récentes, sans clé.

## Décision
- **À l'ajout**, juste après, l'API lit les peaks sur OP.GG. Elle garde le meilleur de la saison courante et de la précédente.
- **Ensuite**, chaque actualisation des rangs relève le Peak si le rang actuel le dépasse. OP.GG n'est relu que pour un
  Joueur sans Peak récent, ou quand un Administrateur actualise.
- Un Peak récent n'est remplacé que par un meilleur, même s'il a été déclaré à la main. Un Peak plus ancien est remplacé.
- **De la première game notée à la fin du placement**, le Peak se remplit et se relève, mais seulement pour l'affichage : le
  cost de départ ne bouge pas, car monter en SoloQ le relèverait sans jouer. Déclarer son Peak à la main compte toujours.
- Un autre Compte Riot efface le Peak, puis le relit, même en plein placement.
- Un rang que Riot n'a pas redonné ne relève pas le Peak : il peut être celui de l'ancien Compte Riot.
- Du 1er au 14 janvier, le rang actuel ne relève pas le Peak : la saison de LoL ne change pas le 1er.
- OP.GG en panne, joueur inconnu ou format inattendu : rien ne change, et l'actualisation suivante réessaie.

## Conséquences
- Les règles du cost ne changent pas : après cinq games notées, le Peak n'est plus que de l'affichage.
- Un Peak effacé à la main revient à l'actualisation suivante si OP.GG en connaît un.
- **Chaque année**, ajouter le numéro de la nouvelle saison d'OP.GG dans `PeaksOpggService`. Un numéro inconnu est ignoré et
  signalé dans les logs.
- OP.GG peut avoir plusieurs jours de retard, et manquer un pic court.
- Ce service est fait pour les assistants IA et ne documente ni limite ni conditions d'usage : demander l'accord d'OP.GG. Le
  RiotId des joueurs lui est envoyé.

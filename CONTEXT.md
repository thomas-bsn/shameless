# Shameless — Contexte du domaine

Shameless est une app open source (MIT) pour organiser des parties personnalisées 5v5  
de League of Legends entre amis : former les équipes, jouer des séries, récupérer les  
stats, garder l'historique et voter le DOFD. Chaque communauté héberge sa propre  
instance.

Ce fichier est le vocabulaire du projet. Le code, les issues et les specs utilisent ces  
mots, avec ce sens-là. Un terme nouveau ou qui change de sens est ajouté ici.

## Acteurs

- **Utilisateur** : une personne connectée avec son compte Discord. Seul moyen de  
connexion. Entité `User` (DiscordId, DiscordUsername, AvatarUrl, bannière, rôle), créée à  
la première connexion, qui mène à son Profil pour lier son Compte Riot (sauf depuis le Companion).
- **Visiteur** : une personne sans session. Quand le site est **public** (réglage de l'Instance, par  
défaut), il lit tout, sauf l'administration et les liens d'une Série ; agir demande toujours une  
session. Quand il est **privé**, il ne voit que l'aide et la page du Companion (ADR 0027).
- **Compte Discord** : ce qu'un Utilisateur présente de lui : pseudo, photo, bannière.  
Ils sont relus depuis Discord à chaque connexion, et à la demande depuis le Profil.
Sans choix de sa part, sa photo est l'icône du Compte Riot de son Joueur, à défaut celle de
Discord. Sur le Profil, il peut choisir à la place Discord, un champion (et son skin) ou son
image, et de même pour la bannière ; un Administrateur peut les retirer.
- **Compte Riot** : le compte LoL d'un Joueur, identifié par son RiotId et son PUUID.
- **Lier** : associer son Compte Discord à un Joueur, c'est-à-dire à son Compte Riot. Un  
Utilisateur n'a qu'un Joueur, mais plusieurs Utilisateurs peuvent se lier au même Joueur,  
sans aucune vérification (ADR 0018). **Délier** retire l'association de cet Utilisateur ;  
le Joueur, ses stats et les autres liens restent.
- **Discord principal** : parmi les Comptes Discord liés à un Joueur, celui lié depuis le  
plus longtemps. Sa photo et son identité s'affichent partout pour le Joueur. S'il se  
délie, le suivant devient principal (ADR 0018).
- **Profil** : la page où un Utilisateur voit et gère son Compte Discord et son Joueur  
lié. Il peut y **supprimer son compte** : l'Utilisateur, ses images, son rôle et son lien sont effacés ;  
le Joueur, les games, clips, votes et pronostics restent. Le dernier Superadministrateur ne le peut pas.
- **Administrateur** : un Utilisateur qui a reçu ce rôle d'un autre Administrateur ou d'un  
Superadministrateur (ADR 0017). Il corrige les games, fixe les costs et les peaks,  
modifie le prénom, le Compte Riot et les Comptes Discord liés des Joueurs, gère les  
clips du Fond, relance l'actualisation des rangs et nomme d'autres Administrateurs.
- **Superadministrateur** : l'Administrateur défini en ligne de commande ou par le Wizard,  
d'ordinaire l'Opérateur. Il est le seul à lier Uchuu et à changer les réglages de  
l'Instance, dont la clé Riot (Admin > Réglages, ADR 0025). Aucun Administrateur ne peut lui retirer ses droits ; il en  
existe toujours au moins un.
- **Joueur** : une personne qui joue les customs, identifiée par son compte Riot  
(RiotId, PUUID). Entité `Player`. Un utilisateur peut lier son compte Discord à un  
joueur ; un joueur peut avoir plusieurs Comptes Discord liés (le Discord principal fait foi  
pour l'identité affichée) ou aucun.  
Un Administrateur peut le **retirer** : sa Fiche, sa place dans le Picker et les classements
disparaissent et ses Comptes Discord sont déliés, mais ses games et ses stats restent.
Ajouter de nouveau son Compte Riot le fait revenir.
- **Spectateur** : un membre du serveur Discord qui regarde une game sans jouer. Il fait  
des pronostics ; identifié par le bot comme présent en vocal pendant la game, il vote  
aussi pour le DOFD.
- **Instance** : un déploiement de Shameless pour une communauté, avec son serveur  
Discord, sa base de données et sa propre clé Riot.
- **Opérateur** : la personne qui installe et héberge l'Instance de sa communauté.  
Elle n'est pas forcément Utilisateur ni administrateur de l'Instance.
- **Wizard** : l'interface web temporaire, distincte du site, qui guide l'Opérateur  
pour configurer une Instance neuve au premier démarrage de Docker Compose. Protégé par  
un code d'accès à usage unique lu dans ses logs ; l'Opérateur s'y connecte avec Discord pour
devenir le premier Superadministrateur ; il s'arrête après l'installation et  
ne se rouvre jamais (ADR 0015).
- **Uchuu** : le bot Discord de l'Instance (dépôt `Uchuu`), intégration facultative.  
Le wizard ne le demande pas : il se lie ensuite depuis l'Administration.
- **Lier Uchuu** : relier le bot à l'Instance depuis Admin > Bot, par un code à usage unique  
valable 10 minutes que le Superadministrateur colle dans Uchuu (ADR 0024). Cette liaison passe  
avant les variables d'environnement ; **Délier** l'oublie et y revient. À ne pas confondre avec  
**Lier** un Compte Discord à un Joueur.

## Jeu

- **Game** : une partie personnalisée 5v5 jouée par dix joueurs. Entité `CustomGame`.  
Statut : `pending`, `completed`, `error`. Son numéro dans la Série (« Game 2 ») suit l'ordre où elle a été
jouée, sauf si un Administrateur a changé cet ordre.
- **Équipe** : les cinq joueurs d'un même camp dans une série. Une équipe garde son  
identité d'une game à l'autre, même si elle change de side.
- **Side** : le camp sur la carte pour une game donnée, `blue` ou `red`. À ne pas  
confondre avec l'équipe. Choisi avant la draft de chaque game (ADR 0030) : pour la game 1 par  
l'organisateur (Équipe A blue, Équipe A red ou pile ou face tiré par le serveur), ensuite par le  
perdant de la game précédente depuis son Lien capitaine, ou par l'organisateur à sa place. Le Rapport  
du Companion fait foi après la partie.
- **Rôle déclaré** : le rôle (Top, Jungle, Mid, Adc, Support) d'un joueur pour la prochaine game,  
pré-rempli par l'Autorole sinon par son rôle principal, modifiable par l'organisateur et par le  
Capitaine de son Équipe entre deux games (figé après la game 1 en Fearless). Copié sur la game à sa  
création, il ne sert à la note et à la fiche que si le Companion n'a pas vu la position (ADR 0030).
- **Série** : une suite de games entre les deux mêmes équipes. Entité `BestOfSeries`.  
Formats : BO1, BO2, BO3, BO5. Une série finit **gagnée** (une équipe atteint le nombre  
de victoires du format), **nulle** (BO2 terminé à 1-1) ou **interrompue**.
- **Interrompre une série** : arrêter une série en cours qui a au moins une game  
terminée, sans vainqueur. Ses games terminées restent et comptent (stats, cost, votes,  
clips).
- **Annuler une série** : effacer une série en cours qui n'a aucune game terminée,  
typiquement créée par erreur. Comme si elle n'avait jamais existé. Une série terminée  
ou interrompue ne peut pas être annulée.
- **Revanche** : une nouvelle série lancée avec les mêmes équipes, sans repasser par  
le Picker. Le format peut changer.
- **Remplacement** : un joueur d'une équipe est remplacé par un autre en cours de série.  
L'équipe et la série restent les mêmes ; la composition est connue game par game.
- **Fearless** : option d'une série. Un champion joué dans une game ne peut plus être  
joué dans les games suivantes de la série, par aucune des deux équipes. L'app affiche  
les champions déjà joués ; ils ne se bannissent plus (un ban perdu), leur pick n'est pas bloqué.  
Si un champion manque au Rapport (ou sans Rapport), les picks de la draft de la game comptent.
En Blind pick, Fearless veut seulement dire : rôles figés après la game 1.
- **Mode de draft** : option d'une série, choisie à sa création (et pour la revanche).  
**Tournament** (défaut) : une Draft de champions avant chaque game. **Blind pick** : aucune  
Draft de champions sur le site ; la game démarre quand les deux capitaines sont prêts et  
chacun choisit son champion dans le client LoL (ADR 0032).
- **Soirée** : une session de jeu qui regroupe des séries. Toute série appartient à une  
soirée. Une seule soirée ouverte à la fois par instance. Ouverte à la main, fermée à la  
main ou automatiquement après une période sans game. Peut passer minuit : dans le  
calendrier, une game jouée avant 6 h (heure de l'Instance) compte pour la veille. Son  
état est sauvegardé côté API.
- **Récap** : le résumé d'une game terminée (vainqueur, stats des dix joueurs, votes),  
affiché sur le site et posté par le bot.
- **Page de la Série** : le récap d'une Série, à lien stable et joignable à tout moment :  
format et options, score, les deux Équipes, la liste des Games avec leur vainqueur. Elle  
ne montre ni Capitaine, ni lien, ni code, ni commande.
- **Écran de préparation** : l'écran réservé à l'organisateur, affiché juste après la  
création de la Série. Il montre les Équipes, affiche les Capitaines en lecture seule (ils se  
désignent dans le Picker), donne les deux Liens capitaine (chaque Capitaine y vérifie les rôles de son Équipe ; le Side de la game 1 se choisit à la création de la Série), et le Lien spectateur, et montre pour chaque  
Capitaine s'il a rejoint et s'il est prêt, relu régulièrement sans recharger. Il n'a aucun bouton  
pour lancer la draft : elle démarre toute seule quand les deux Capitaines sont prêts. Il se rouvre  
depuis l'Espace organisateur.
- **Espace organisateur** : l'écran de pilotage d'une Série en cours, réservé à  
l'organisateur connecté : game en cours, Rapport en revue, Remplacement, Interruption, accès  
à l'Écran de préparation.

## Former les équipes : le Picker

- **Picker** : l'écran qui transforme dix joueurs choisis en deux équipes, par Draft  
ou par Roulette.
- **Draft** : deux capitaines choisissent les joueurs à tour de rôle, un par un. Les  
capitaines sont désignés à la main, au hasard, ou ce sont les deux plus gros costs.  
Ils font partie des dix joueurs. Le premier à choisir est tiré à pile ou face ou  
désigné à la main.
- **Roulette** : tirage des équipes, en deux variantes au choix. **Aléatoire** :  
hasard pur. **Équilibrée** : tirage au hasard parmi les compositions dont les équipes  
ont un cost total proche ; relancer donne d'autres équipes. Un tirage se retouche à la main :  
échanger deux joueurs d'Équipes différentes, ou remplacer un des dix par un joueur de l'extérieur,  
qui prend sa place et son rôle. Les équipes d'une Draft, non.
- **Autorole** : étape facultative après la formation des équipes. Attribue  
automatiquement un rôle (top, jungle, mid, ADC, support) à chaque joueur, en deux  
variantes au choix. **Hors rôle** : personne ne joue son rôle principal. **Aléatoire** :  
hasard pur. Ne forme pas les équipes.
- **Draft de champions** : avant chaque game (mode Tournament), les deux capitaines bannissent puis  
choisissent cinq champions pour leur Équipe, dans l'ordre fixe du mode Tournament.  
Les champions sont choisis pour l'Équipe, pas pour un joueur : qui joue quoi se  
décide en vocal. À ne pas confondre avec la **Draft**, qui forme les équipes.
- **Seuil anti-OTP** : dans une Série, une Équipe ne bannit pas un même champion plus de  
N fois, N = (format + 1) / 2 : BO2 1, BO3 2, BO5 3 (sans objet en BO1). Compté par Équipe : les  
bans de l'autre Équipe ne comptent pas. Au-delà, le champion est « plus bannissable » pour elle ;  
il reste pickable. Calculé, non réglable (ADR 0033).
- **Capitaine** : le joueur qui mène une Équipe dans une Draft ou une Draft de  
champions. Ceux de la Draft le restent pour la Draft de champions ; après une  
Roulette, l'organisateur en désigne un par Équipe dans le Picker (étape « Capitaines »). Un joueur  
ne peut pas être Capitaine des deux Équipes. Le Capitaine n'est affiché ni sur la Page de  
la Série ni sur le récap du Picker.
- **Capitaine rejoint** : un Capitaine a rejoint dès que son Lien capitaine a été ouvert  
une première fois ; la mémoire en est conservée côté API.
- **Prêt** : l'état d'un Capitaine qui a rejoint et se déclare là, sur sa page de draft. Il ne  
peut l'être qu'après avoir rejoint, une fois le Side de la game choisi et les cinq rôles de son Équipe  
déclarés, et se remet « pas prêt » tant que l'autre ne l'est pas. Quand  
les deux sont prêts, la Game est créée et la Draft de champions démarre sans autre clic. Cela vaut  
pour chaque game de la Série, la première comme les suivantes (l'API dit au lien si « prêt » est encore  
possible : Série en cours et aucune draft ouverte). Changer de Capitaine, renouveler son lien ou  
terminer la game remet « pas prêt » : les Capitaines se redéclarent prêts pour la game suivante.
- **Reset de la draft** : un Capitaine demande à remettre la Draft de champions à zéro, l'autre accepte
ou refuse. Accepté : bans, picks et chrono sont effacés, les deux Capitaines redeviennent « pas prêts »
et la draft repart quand ils se remettent prêts, dans la même Game. Refusé, ou sans réponse sous 60 s :
rien ne change. Ni l'organisateur ni l'Administrateur n'ont de Reset direct, et il est impossible une
fois la draft terminée. Les spectateurs voient « Reset demandé » puis « Draft remise à zéro ».
- **Pause** : arrêt de la Draft de champions demandé par un Capitaine et soumis au vote de l'autre : celui-ci
accepte (la pause démarre alors, et le temps restant du tour est gelé à ce moment) ou refuse ; sans réponse
sous 60 s la demande tombe. Une demande refusée ou tombée ne consomme pas la pause du demandeur : seule une
pause qui démarre compte, une par Capitaine et par draft. Personne ne joue pendant la pause, qui dure 5
minutes au plus : passé ce délai la draft reprend toute seule avec le temps gelé. Pour reprendre avant, un
Capitaine envoie une demande de reprise que l'autre accepte (reprise immédiate) ou refuse ; sans réponse
sous 60 s elle tombe et la pause continue. Une seule demande (pause, reprise ou Reset) peut attendre une
réponse à la fois par draft : les autres sont refusées (409). Le Capitaine qui doit répondre voit la demande
dans une fenêtre modale au centre de l'écran ; le demandeur et les spectateurs voient un avis centré
(« Pause demandée », puis « Draft en pause » avec le décompte).
- **Chat de la draft** : les Capitaines et les spectateurs écrivent pendant la Draft de champions, et tous
voient les messages en direct. Un Capitaine écrit sous le prénom de son Joueur, un spectateur connecté sous
son nom Discord, un spectateur sans connexion sous « Spectateur N ». Un message fait 300 caractères au plus,
et chaque personne écrit 5 messages par 10 secondes au plus. Les messages se relisent après un rechargement,
disparaissent quand la draft est terminée (et avec un Reset). Pas de modération.
- **Lien capitaine** : lien privé qui permet à un capitaine de jouer la Draft de  
champions de son Équipe pendant toute la Série, sans se connecter. Le bot l'envoie en DM  
au Capitaine ; sans bot, ou si le DM échoue, l'organisateur le copie à la main.
- **Game ou Série privée** : une Game et une Série sont publiques au départ. Un Administrateur peut les rendre privées :
  il faut alors un compte pour les voir, même sur un site public (page, replay, clips, historique, fiches). Une Série
  privée cache toutes ses Games. Les classements comptent toujours toutes les Games.
- **Lien public** : ouvre à tous, sans compte, une Game ou une Série terminée, même sur un site privé. La rendre
  privée tue ce lien.
- **Lien spectateur** : lien public, en lecture seule, pour regarder les Drafts de  
champions d'une Série. Disponible dès la création de la Série ; le bot le poste dans le  
salon général.

## Niveau des joueurs

- **Rang SoloQ** : le rang classé d'un joueur en solo, lu via l'API Riot.
- **Rôle principal** : la voie qu'un joueur a le plus jouée sur ses 15 dernières parties  
de SoloQ, lue via l'API Riot. Un Administrateur peut relancer son calcul et celui des  
Rangs, pour un joueur ou pour tous.
- **Flex** : la file classée en groupe (`RANKED_FLEX_SR`), distincte de la SoloQ. Son  
rang actuel est lu via l'API Riot et affiché à part ; il n'entre pas dans le cost.
- **Peak** : le meilleur rang SoloQ d'un joueur (tier, division, saison). Relevé tout seul avec OP.GG et le  
rang actuel (ADR 0036) ; un joueur ou un Administrateur peut aussi le déclarer, sans vérification. Il s'affiche avec sa saison dans les classements et peut relever le cost de départ. Les saisons  
proposées vont de S24 à la saison courante.
- **Cost** : la valeur d'un joueur pour équilibrer les équipes, de 1 à 6, calculée et affichée au  
centième, et en tiers D, C, B, A, S, SS. Chaque game notée le fait bouger dès qu'elle  
se termine : 70 % pour la note de performance, comparée à la note attendue à ce cost, 30 % pour le  
résultat. Une game sans note ne change rien (ADR 0035). Il n'est jamais remis à zéro.
- **Cost de départ** : le cost avant la première game notée. Celui du Rang SoloQ actuel, division  
comprise, relevé par le Peak : 30 % d'un Peak de la saison courante ou précédente pour un joueur  
classé, le Peak moins 0,5 pour un non classé. Le Peak ne le fait jamais baisser. Le rang est figé à  
la première game notée, le Peak à la fin du placement. Pour un mois : le cost au début du mois, ou  
celui fixé par un admin, que les games du mois font ensuite bouger.
- **Placement** : l'état d'un joueur tant qu'il n'a pas cinq games notées, tous mois confondus. Son  
cost est provisoire : ses games pèsent plus et changer son Peak le met à jour. Une étiquette le dit à  
côté de son cost ; elle ne revient que si une correction le fait repasser sous cinq games notées.
- **Gain** (d'une game) : les points qu'une game notée a fait gagner ou perdre au cost d'un joueur,  
au centième, enregistrés avec la game et affichés sur sa fiche. Au plus 0,40 à la première game  
notée, il tend vers 0,05 avec le nombre de games.
- **Bonus d'affilée** : ce qui multiplie le gain à partir de la troisième victoire, ou défaite,  
d'affilée d'un joueur (1,25, puis 1,5 dès la quatrième), si le gain va dans le même sens. À ne pas  
confondre avec une Série, qui oppose deux Équipes.
- **Cost mensuel** : le cost d'un joueur à la fin d'un mois, conservé mois par mois dans  
`PlayerMonthlyCost` pour la courbe de sa fiche.
- **Note de performance** : le score façon dpm.lol d'un joueur pour une game, bornée de 0 à 100  
(50 pour une game moyenne du rôle), calculé depuis ses stats envoyées par le Companion : la  
somme des points de ses stats, rangées en cinq catégories (Global, Vs adversaire, Objectifs,  
Équipe, Rôle) avec une lettre chacune (S+ à D). Les morts retirent des points. Barèmes par rôle  
(ADR 0031) ; une stat absente est omise et les autres remises à l'échelle ; la victoire n'y entre  
pas. Une game saisie à la main n'a pas de note.
- **Adversaire direct** : pour un joueur d'une game, le seul joueur de l'autre Équipe au même rôle ;  
la catégorie Vs adversaire de la note compare leurs XP, or, vision et CS.
- **Impact** : le face-à-face d'un joueur pour une game, à six axes (Survie, Utilité, Combat,  
Objectifs, Vision, Économie), contre son adversaire direct (ADR 0011). Calculé à la lecture ; une  
stat absente masque son axe.
- **Fiche Joueur** : la page d'un joueur : ses stats de customs sur ses games terminées  
(winrate, KDA, CS/min, KP, dégâts, note de performance moyenne), par champion et par  
rôle joué, l'historique de ses games avec leur note, son compte Discord lié, son cost  
actuel et ses rangs SoloQ et Flex actuels.
- **Classement 5v5** : le classement des joueurs de l'instance sur les customs : par  
winrate sur les games terminées (Séries interrompues comprises), puis par games jouées.  
Un joueur sans game terminée y figure, en fin de classement.
- **Classement SoloQ** : le classement des joueurs de l'instance par rang Riot actuel,  
une liste par file classée (SoloQ et Flex). Le Peak n'y entre pas ; un joueur non  
classé dans une file y figure, en fin de liste.

## Votes et titres

- **Vote** : à la fin d'une game, ses dix joueurs et les spectateurs présents en vocal  
votent dans Discord, pendant 10 minutes (durée réglable, figée à la fin de la game), pour au plus un joueur de la game,  
le DOFD, jamais pour eux-mêmes. Voter est facultatif. Les joueurs ayant le plus de  
voix remportent le titre, tous en cas d'égalité. Les voix restent secrètes jusqu'à la  
clôture ; résultats ensuite, avec qui a voté pour qui, dans le récap et l'historique, titres comptés sur la fiche du joueur.
- **DOFD** : « Dick of the Day », le joueur le plus nul ou le plus toxique d'une game,  
élu par vote ; son badge sur la page d'une game vient des votes clos. Illustré par une bouse de cheval.
- **Honte** *(à valider)* : mention attribuée automatiquement par les stats (pire KDA,  
plus de morts, plus faible participation aux kills), sans vote.
- **Hall de la Honte** : classement historique du cumul des titres de DOFD (votes clos de toutes  
les Games terminées, sans remise à zéro mensuelle) ; les ex æquo partagent le même rang (1, 1, 3).  
Il partage avec le Hall des MVP la vue « MVP et Honte » de Joueurs.
- **Hall des MVP** : classement historique du cumul des MVP (meilleure note de l'Équipe gagnante) de toutes les  
Games terminées, face au Hall de la Honte ; ex æquo au même rang. Une game sans stats n'a pas de MVP.
- **Pronostic** : le pari d'un membre du serveur, dans Discord, sur la prochaine game d'une  
série : l'équipe gagnante et le DOFD, chacun facultatif. Les joueurs de la  
série pronostiquent aussi. Chacun voit qui a parié quoi, dès le dépôt. Verrouillé au lancement de la game. Chaque choix est jugé  
séparément dès que son résultat est connu (le vainqueur à la fin de la game, le  
DOFD à la clôture des votes ; un joueur à égalité parmi les gagnants rend le choix  
juste). Les pronostics justes se lisent dans le récap, avec pour chacun ses choix justes sur ses choix faits (« 1/2 »). Ni points cumulés, ni classement, ni  
titre : il n'y a pas de Doyen, et aucune voix ne compte double aux votes.

## Modes de jeu

- **Mode classique** : une série normale.
- **Undercover** : un traître est tiré au sort dans chaque équipe et prévenu en  
message privé. Son objectif est de faire perdre son équipe sans se faire repérer. À  
la fin, chaque équipe vote pour désigner son traître.
- **Mode Proxchat** : la série se joue avec le chat vocal de proximité activé.

## Logiciels

- **Web** : l'interface Shameless (Vite, React).
- **API** : le backend Shameless (.NET). Source de vérité des données.
- **Companion** : l'app PC qui lit les stats de fin de game dans le client LoL et les  
envoie à l'API. Un seul joueur équipé par game suffit. L'exécutable publié ne connaît que son  
Instance (ADR 0008). Le joueur s'y connecte une seule fois avec Discord ; l'app le lie au Joueur de  
son compte LoL et trouve seule la Série où il joue (ADR 0028). Rien d'autre à saisir.
- **Code Companion** : le secret long, propre à une Série, que l'API donne au Companion  
connecté du joueur (ADR 0028). Personne ne le voit ni ne le saisit. Il ne sert qu'à envoyer les  
rapports de sa Série, tant qu'elle est en cours : il ne vaut ni Lien capitaine, ni Lien  
spectateur, ni commande d'organisateur. Renouvelé, l'ancien est  
refusé. Porté par la Série (`BestOfSeries.CodeCompanion`).
- **Rapport** : ce que le Companion envoie avec le Code Companion à la fin d'une game :  
l'identifiant Riot stable de la partie et, pour les dix joueurs, leur RiotId, PUUID, Side,  
champion joué, victoire et stats brutes. La Série vient du code, jamais du rapport. Les  
joueurs sont reconnus par leur RiotId : Riot chiffre les PUUID de l'Instance avec sa clé,  
ceux du client LoL n'y correspondent jamais. Un  
rapport **conforme** (au moins huit des dix participants de la game en attente, chacun dans  
son Équipe, Remplacements compris) termine cette game comme une saisie manuelle, qui reste  
le secours ; la game garde alors ses données Riot et le champion joué de chaque joueur.  
Un rapport qui n'est pas conforme est **en revue** ; un joueur détecté que  
l'Instance ne connaît pas (PUUID inconnu) y est signalé à l'organisateur avec son RiotId. Sans game en attente, le rapport est  
refusé (`RapportDeGame`).
- **Rapport en revue** : un rapport qui s'écarte de plus de deux joueurs de la composition  
de la game en attente (participants absents, joueurs inattendus, participants sur l'autre  
Side). Il n'est ni accepté ni rejeté en silence : la game reste en attente et la page de  
la Série montre l'écart. L'organisateur connecté (pas le Code Companion) l'**accepte**  
(la game est terminée avec ce rapport ; l'Équipe gagnante est celle des participants  
détectés sur le Side gagnant) ou le **rejette** (la game attend un autre rapport ou une  
saisie manuelle ; le même rapport renvoyé répond « rejeté », sans rien créer). Tant qu'il est en revue, ni game suivante, ni Draft de champions, ni  
saisie manuelle, ni autre rapport (le même renvoyé répond « en revue »). Il disparaît avec  
la game en attente si la Série est interrompue ou annulée (`RapportCompanion`).
- **Companion connecté** : un Companion lancé, dont le client LoL est détecté et la Série  
reconnue, qui envoie à intervalle régulier un signal de présence avec le PUUID du compte  
connecté au client. L'Administration liste ces joueurs (« vu il y a X s ») ; sans signal  
récent, « aucun Companion détecté ».
- **Game de test** : une custom contre des bots, lancée depuis Administration > Tests pour vérifier ce que  
le Companion récupère. Elle a son propre Code Companion, donné au Companion du Joueur de l'Administrateur à  
la place de celui de sa Série ; les bots (qui partagent un PUUID) y sont acceptés. Son Rapport se lit sur la  
même page qu'une game, sans votes, pronostics, clips ni correction. Privée au départ, un Administrateur peut la  
rendre publique : son lien l'ouvre à tous, sans compte ; la rendre privée tue ce lien. Elle ne compte nulle part : ni  
classement, ni stats, ni cost, ni bot (`GameDeTest`).
- **MVP**, **ACE** et **DOFD** (badges) : les trois badges de la page d'une Game. « MVP » est le badge de  
la plus haute note de l'Équipe gagnante (`MeilleurePerf` dans l'API), « ACE » celui de la plus haute note  
de l'Équipe perdante, « DOFD » vient des votes clos.
- **Rôle joué** : le rôle qu'un Joueur a réellement tenu dans une Game, tel que le client LoL  
le détecte et le transmet dans le Rapport (`teamPosition`, ADR 0021) : il fait foi. À défaut, le rôle  
déclaré avant la draft (ADR 0030), puis celui de la composition de la Série, puis le rôle principal du Joueur. Un Administrateur peut le corriger.
- **Objet de rôle** : l'objet de quête propre au rôle d'un joueur, à côté de ses six objets et de sa  
babiole. Quête en cours (objets 1200 à 1204) ou terminée (récompenses 1205 à 1208 et 1221).
- **Fichier de Rapport** : le corps JSON exact d'un Rapport, gardé par le Companion tant  
que l'envoi n'a pas abouti (`rapport-<riotMatchId>.json`). Si l'API est injoignable ou  
refuse définitivement le Rapport, ou si le Companion est passé à une autre Série depuis la game  
(il n'envoie jamais un Rapport à une autre Série que la sienne), le Companion le garde et dit à son utilisateur de le  
remettre à un Superadministrateur ou à un Administrateur, dont il affiche les pseudos Discord  
(lus à la connexion, gardés en cache) ; rien ne part tout seul vers Discord (ADR 0020).
Le Companion y ajoute aussi le Replay, que l'Import garde (ADR 0026).
- **Import d'un Rapport** : un Administrateur dépose un Fichier de Rapport sur une Game  
terminée, depuis l'Administration, pour y ajouter ses données Riot (stats, champion joué) et  
recalculer les costs. Il est refusé en entier, avec la liste des écarts, si les participants,  
leurs Sides ou le vainqueur du fichier diffèrent de la Game ; il ne change jamais le  
vainqueur ni la composition. Une Série en cours ou interrompue se complète aussi avec les Fichiers  
de Rapport des games qui lui manquent.
- **Chronologie** : la partie dans le temps, partie facultative du Rapport : des points datés  
(secondes depuis le début) avec, par joueur, kills, morts, assists, CS, niveau, vision, valeur  
des objets et état mort ou vivant, et des événements d'objectifs datés (dragon, héraut, baron,  
tourelle, inhibiteur, avec le side). Chaque série porte sa **nature** : réelle, **estimée**  
(l'or : valeur des objets remise à l'échelle sur l'or total final, calculée par l'API) ou  
indisponible (dégâts, XP). Une game sans chronologie reste valide (ADR 0022).
- **Replay** : une game terminée remontrée sur la carte : positions, or et CS de chaque joueur,
kills, objectifs et bâtiments. Il vient de la timeline du client LoL, que le Companion envoie après le
Rapport, en arrière-plan et sans rien montrer ; l'API la garde brute et la convertit à la lecture.
Avec une position par minute, les trajets sont **estimés**. Une game peut ne pas en avoir (ADR 0026).
- **Saut** (du Replay) : un déplacement trop long pour avoir été fait à pied : réapparition, rappel,
Téléportation ou ultime de voyage (Pantheon, Galio, Shen, etc.). La timeline ne le dit pas : il est déduit, et annoncé
« probable ». Sans preuve suffisante, il est montré sans nom.
- **Courbes** : l'onglet de la page d'une Game qui trace la Chronologie, une série à la fois (or,
kills, CS, niveau, etc.), avec les objectifs en repères.
- **Cible** (ou **Vue en cibles**) : la vue de l'onglet Performance d'une Game où les dix joueurs
sont placés en anneaux autour d'un centre selon leur note, avec leur badge MVP ou ACE.
- **Bot** : le bot Discord global, dans un repo séparé. Pour Shameless, il annonce les  
séries, poste les récaps, gère les votes, rattache les clips et donne à chaque Compte Discord lié un rôle
à son tier de cost. Il annonce aussi un Joueur qu'une Game fait changer de tier. Il échange avec l'API  
par deux identités machine distinctes (ADR 0013) : l'API l'appelle (candidats vocaux,  
webhooks `teams_formed`, `captain_link`, `spectator_link`, `game_started`, `game_completed`, `cost_tier_changed`), et il appelle les routes  
`/bot/…` de l'API avec sa propre clé. Ce n'est jamais un utilisateur connecté.
- **Lancement de la Game** : sa création dans la Série, quand les deux Capitaines sont prêts  
(`PUT /liens/{lien}/pret`), pour la première game comme pour les suivantes. Elle porte alors la Draft  
de champions, ouverte dans la foulée. L'organisateur n'a aucun moyen de la lancer : ni bouton, ni route.
- **Début de la Game** : la fin de la Draft de champions (tous les bans et picks faits). C'est  
là que part `game_started` et que les pronostics se closent ; ils restent ouverts pendant la  
draft (ADR 0017, qui révise l'ADR 0013). Ni le Companion ni l'organisateur ne le signalent.
- **Fin de la Game** : le Rapport du Companion à la fin de la partie ; l'organisateur  
n'a pas à revenir sur le site, sauf pour consulter ou pour un Remplacement entre deux  
games.
- **Rift Voice** (ou proxchat) : le logiciel de chat vocal de proximité, dans un repo séparé (`thomas-bsn/riftvoice`).
- **Clip** : une vidéo d'un moment de game, postée dans le salon `#clips` de Discord ou importée depuis le site.  
Pour Discord, le bot la télécharge et la dépose à l'API, qui la conserve sur l'Instance (le lien  
Discord n'est pas la source durable). Elle est rattachée automatiquement à sa Game  
seulement s'il existe une unique **Game plausible** : une Game lancée le jour de  
publication du clip, dans le fuseau de l'Instance, avant sa publication. Sinon le clip  
reste **sans Game**, jusqu'à ce qu'un Utilisateur connecté le rattache. Les clips  
rattachés se lisent sur la page de leur Game (ADR 0014). Entité `Clip`.
- **Fond** : la vidéo qui tourne derrière toutes les pages du site, Administration  
comprise. Elle enchaîne des Clips tirés au hasard parmi tous ceux de l'Instance, avec  
ou sans Game, flouée sous un voile sombre. Un Administrateur peut **masquer** un Clip  
du Fond sans le supprimer ; il reste visible dans l'onglet Clips, où les Clips se  
regardent nets. Le réglage se fait dans l'onglet Clips de l'Administration. Sans Clip, le Fond est un décor fixe.

## Données Riot

- **Clé Personal** : la clé API Riot dont dispose chaque instance. Elle donne les  
rangs SoloQ, mais pas les données des parties personnalisées.
- **Clé Production** : clé qui donne accès à la Tournament API et aux games créées  
avec un tournament code. Demandée, en attente.
- **RiotId** : l'identifiant visible d'un compte Riot, `Nom#TAG`. Peut changer.
- **PUUID** : l'identifiant permanent d'un compte Riot. Sert de clé stable. Il y en a deux par compte :
  celui de l'API Riot, chiffré avec la clé de l'Instance, et celui du client LoL, que l'Instance retient
  (`PuuidClient`) quand un Rapport accepté donne aussi le RiotId.


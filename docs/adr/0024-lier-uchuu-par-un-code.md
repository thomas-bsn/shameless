# 0024 — Lier Uchuu par un code depuis l'Administration

Statut : acceptée — 2026-12-25 (complète les ADR 0013 et 0016)

## Contexte
Lier Shameless à Uchuu demandait de copier trois secrets dans les variables d'environnement des deux
côtés, puis de redémarrer (ADR 0016). Une erreur de copie ne se voyait nulle part : l'organisateur
découvrait en pleine soirée que rien n'arrivait sur Discord.

## Décision
**Un code, un échange.** Dans Admin > Bot, un Superadministrateur crée un code
(`POST /administration/bot/code`) : le base64url de `{"v":1,"api":"<site>/api","code":"<32 octets hex>"}`,
valable 10 minutes et une seule fois. Il le colle dans Uchuu, qui appelle `POST /liaison-bot` avec ce
secret et sa propre adresse, et reçoit trois secrets neufs. Cette route est publique : le code est la
preuve. Un nouveau code annule l'ancien ; la liaison en place reste valable jusqu'à un échange réussi.

**Une ligne en base.** `liaison_bot` garde l'empreinte SHA-256 du code, jamais le code, et les trois
secrets chiffrés par DataProtection (clés de `/keys`). Le code est consommé et la liaison enregistrée
par une seule instruction SQL : deux échanges simultanés ne réussissent pas tous les deux.

**À chaud.** `BotOptions` est un objet unique, partagé par tous ses lecteurs ; `ReglagesDuBot` y écrit
la liaison au démarrage, lors d'un échange et au « Délier ». Le job des webhooks tourne donc même sans
bot lié. Cela suppose une seule instance de l'API, comme le prévoit le compose.

**Les variables restent un secours.** La liaison de l'onglet passe avant elles ; « Délier » y revient.
Si les secrets sont indéchiffrables (volume `/keys` perdu), la liaison est ignorée avec une erreur dans
les logs, et l'API démarre. L'onglet dit d'où vient la liaison.

**L'adresse du site** est `Bot:WebUrl` (`SHAMELESS_WEB_URL`), sinon la première origine de
`Auth:AllowedReturnOrigins`. Elle sert au code et aux liens envoyés au bot, qui ne sont donc plus vides
quand seule la seconde est réglée.

**Santé dans les deux sens.** `GET /administration/bot/sante` interroge
`GET {bot}/internal/shameless/health`, avec la clé et une signature du corps vide ; pour répondre, le bot
appelle `GET /bot/sante`. Un bot en panne est une réponse avec son problème en clair, pas une erreur, et
aucun secret n'y figure. Un Administrateur lit l'état et la santé ; lier et délier est réservé au
Superadministrateur.

**Le wizard ne parle plus du bot.** Il générait les trois secrets et affichait un bloc à recopier (ADR 0016) :
il renvoie maintenant vers Admin > Bot une fois l'Instance prête. Une Instance installée avant garde ses
variables dans `instance.env`.

## Conséquences
- Changer les secrets ne demande plus de redémarrage : il suffit d'échanger un nouveau code.
- Sauvegarder la base sans le volume `/keys` oblige à refaire la liaison.
- « Délier » ne prévient pas Uchuu : il garde des secrets qui n'ouvrent plus rien.

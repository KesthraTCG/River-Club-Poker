# River Club — Poker

Application web française, à jetons fictifs uniquement. Aucun dépôt, retrait ni paiement.
## Démarrage (Node.js 22.13+)
```sh
npm start
```
Ouvrir http://localhost:3000. Aucune dépendance npm externe. La base SQLite est créée automatiquement dans le répertoire courant.
Pour des joueurs sur le même réseau, ils ouvrent http://<IP du serveur>:3000. Pour Internet, déployer sur un VPS Node derrière un reverse proxy HTTPS (ex. Caddy ou Nginx). Définir PORT et POKER_DB si nécessaire. Ne pas exposer la base SQLite ni un répertoire de fichiers. Le code d'un salon est communiqué aux joueurs; chaque navigateur reçoit un jeton de session distinct.

## Production

Le site est servi par Nginx sur `poker.studio-karasu.nc` et par le service systemd `river-club-poker`, lié à `127.0.0.1:3107`. Chaque push sur `main` déclenche les vérifications GitHub Actions puis déploie le commit courant via une clé SSH limitée à cette opération. Les releases sont dans `/var/www/river-club-poker/releases`, la configuration Firebase dans `/etc/river-club-poker/environment` et la base persistante dans `/var/lib/river-club-poker/`. Sauvegarder cette base et la configuration séparément. Un échec du contrôle de démarrage restaure la release précédente ; les migrations de base de données ne sont pas annulées automatiquement. Les scripts système sous `/usr/local/sbin/river-club-*` sont installés séparément et ne se mettent pas à jour automatiquement avec le dépôt.

## Authentification et tournois classés

Les tournois multi-tables exigent Firebase Authentication, avec e-mail/mot de passe ou Google. Les tables existantes restent accessibles sans compte. Le navigateur télécharge le SDK Firebase depuis `gstatic.com` ; une connexion Internet est nécessaire. Le serveur vérifie la signature et les attributs des jetons Firebase à l'aide des certificats publics Google.

Pour configurer une autre installation, activer les deux fournisseurs dans Firebase Authentication, puis récupérer la configuration de l'application web dans un fichier `.env` local (non versionné) :

```sh
npm run firebase:configure -- <project-id> <app-id> [compte-google]
```

Cette commande utilise la CLI Firebase et refuse d'écraser un `.env` existant. On peut aussi remplir `.env.example` manuellement et le copier en `.env`. Redémarrer le serveur après toute modification. Le projet créé pour River Club est `river-club-poker-eli0uce`. Ajouter le domaine HTTPS de production dans les domaines autorisés de Firebase Authentication et dans la configuration OAuth ; `localhost` est autorisé pour le développement. Le réseau local en HTTP ne permet pas nécessairement la connexion Google : utiliser HTTPS hors de localhost.

Créer un tournoi privé, partager son code, puis lancer les inscriptions closes avec davantage de participants que de places par table. Les joueurs sont répartis sur des tables de taille équilibrée ; après chaque main, toutes les tables attendent la fin de leur main avant la redistribution des survivants. Les blindes sont synchronisées sur le temps écoulé depuis le début du tournoi. Seul le vainqueur d'un tournoi multi-tables ajoute une victoire au classement global, stocké dans SQLite. Une reconnexion avec le même compte permet de retrouver son tournoi.
## Fonctionnalités
- Tables privées, 2 à 8 joueurs (Five Card Draw : 6 max), bots facultatifs, mélange cryptographique côté serveur.
- Texas Hold'em no-limit, Omaha pot-limit, Five Card Draw (échange de 0 à 3 cartes), Short Deck (couleur supérieure au full).
- Sit & Go monotable à élimination, ou partie libre avec rechargement fictif en cas de tapis perdu.
- Tournois privés multi-tables de 3 à 128 joueurs, avec authentification et classement global par victoires.
- Mise minimale, relance, tapis, égalités et pots secondaires, classement, historique.
- Tapis, grosse blinde initiale, durée et facteur de hausse configurables, changement du montant de base en cours de partie.
- Synchronisation par requêtes HTTP régulières et contrôle de concurrence en base. Le passage de niveau s'applique à la prochaine main; le son peut être activé dans l'interface.
- La table indique le tour, les dernières actions, les mises et les gains. Les boutons de mise rapide règlent le montant total engagé pour le tour ; en Five Card Draw, les cartes à échanger sont aussi sélectionnables au clavier.
## Développement
Après une modification de `worker/engine.js`, `worker/tournaments.js`, `worker/api.js` ou `worker/page.html`, lancer `npm run build`, redémarrer `npm start` puis actualiser l’onglet. Le serveur charge la version compilée au démarrage.
`npm test` valide les quatre variantes, la distribution des jetons, la confidentialité des cartes, les transitions multi-tables, le classement et la vérification des jetons Firebase.
## Limites V1
Bots simples, uniquement dans les salons classiques. Les tournois ne permettent ni inscriptions tardives ni réactions. La progression et les délais de déconnexion dépendent du polling : après 45 secondes, un joueur absent check ou fold lorsqu'un navigateur interroge le serveur. La synchronisation entre les mains peut faire attendre les tables rapides. Les jetons Firebase révoqués restent utilisables jusqu'à leur expiration. Les salons classiques conservent leur session dans l'onglet. Pas de certification de conformité aux règles de toutes les salles ni de test de charge. Pour un service public, prévoir expiration des salons, limitation de débit, surveillance, mesures anti-triche et audit du moteur.

### Docker
```sh
docker compose up -d --build
```
Le service écoute sur le port 3000. Pour un VPS public, ajouter HTTPS et limiter les accès au port interne. Le volume poker-data conserve les salons.

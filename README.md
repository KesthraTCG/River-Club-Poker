# River Club — Poker

Application web française, à jetons fictifs uniquement. Aucun dépôt, retrait ni paiement.
## Démarrage (Node.js 22.13+)
```sh
npm start
```
Ouvrir http://localhost:3000. Aucune dépendance npm externe. La base SQLite est créée automatiquement dans le répertoire courant.
Pour des joueurs sur le même réseau, ils ouvrent http://<IP du serveur>:3000. Pour Internet, déployer sur un VPS Node derrière un reverse proxy HTTPS (ex. Caddy ou Nginx). Définir PORT et POKER_DB si nécessaire. Ne pas exposer la base SQLite ni un répertoire de fichiers. Le code d'un salon est communiqué aux joueurs; chaque navigateur reçoit un jeton de session distinct.
## Fonctionnalités
- Tables privées, 2 à 8 joueurs (Five Card Draw : 6 max), bots facultatifs, mélange cryptographique côté serveur.
- Texas Hold'em no-limit, Omaha pot-limit, Five Card Draw (échange de 0 à 3 cartes), Short Deck (couleur supérieure au full).
- Sit & Go monotable à élimination, ou partie libre avec rechargement fictif en cas de tapis perdu.
- Mise minimale, relance, tapis, égalités et pots secondaires, classement, historique.
- Tapis, grosse blinde initiale, durée et facteur de hausse configurables, changement du montant de base en cours de partie.
- Synchronisation par requêtes HTTP régulières et contrôle de concurrence en base. Le passage de niveau s'applique à la prochaine main; le son peut être activé dans l'interface.
- La table indique le tour, les dernières actions, les mises et les gains. Les boutons de mise rapide règlent le montant total engagé pour le tour ; en Five Card Draw, les cartes à échanger sont aussi sélectionnables au clavier.
## Développement
Après une modification de `worker/engine.js`, `worker/api.js` ou `worker/page.html`, lancer `npm run build`, redémarrer `npm start` puis actualiser l’onglet. Le serveur charge la version compilée au démarrage.
npm test valide les quatre variantes, la distribution des jetons, la confidentialité des cartes et la concurrence de base.
## Limites V1
Bots simples, pas d'authentification par compte, pas de tournois multi-tables ni de classement global, sessions conservées dans l'onglet. En cas de déconnexion prolongée, un joueur check ou fold après 45 secondes lorsqu'un autre navigateur interroge le serveur. Les bots et la progression se déclenchent également au polling. Pas de certification de conformité aux règles de toutes les salles ni de test de charge. Pour un service public, prévoir expiration des salons, limitation de débit, surveillance, contrôle d'accès, récupération des sessions et audit du moteur.

### Docker
```sh
docker compose up -d --build
```
Le service écoute sur le port 3000. Pour un VPS public, ajouter HTTPS et limiter les accès au port interne. Le volume poker-data conserve les salons.

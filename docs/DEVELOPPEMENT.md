# Développement UNICA
Première version du 6 novembre 2026. Le suivi de référence est TODO.md à la racine.

## Application Next.js
Le portage vit dans `web/`, sur la branche `portage-next-payload`. Les sources Astro restent à la racine. Node.js 24.22.2 est utilisé pour cette application, sans remplacer le Node du système. Le binaire local est `%LOCALAPPDATA%\\node-versions\\node-v24.22.2-win-x64`. Le fichier `.node-version` indique `24.22.2`.

PostgreSQL local dédié, port 5433, base `unica_mosaic_local`. Les binaires et les données sont dans `%LOCALAPPDATA%\\unica-postgres`. Ce n'est pas un service Windows et ce n'est pas le dossier `C:\\Program Files\\PostgreSQL`.
```sh
powershell -File web/scripts/postgres-local.ps1 status
powershell -File web/scripts/postgres-local.ps1 start
powershell -File web/scripts/postgres-local.ps1 stop
```
Copier `web/.env.example` vers `web/.env`, puis renseigner l'URL, le secret Payload et, une seule fois en local, l'identifiant administrateur. Le démarrage ne crée aucun compte. `npm run seed:admin` refuse de s'exécuter quand `NODE_ENV=production`.

Depuis `web/`, avec Node 24.22.2 en tête du PATH :
```sh
npm ci
npm run migrate
npm run dev
```
`npm run migrate` applique les migrations PostgreSQL. La base locale créée avant ces migrations a déjà le socle utilisateurs et médias : la première migration est enregistrée ; les suivantes ajoutent ateliers/sessions puis réservations. Une base vide exécute toute la chaîne. Le schéma n'est plus poussé automatiquement au démarrage. `npm run seed:workshops` prépare les quatre fiches existantes en brouillon, sans tarif, sans date et sans écraser une fiche déjà présente. Publier une seule fiche ne retire pas les autres du site. Les places restantes se calculent depuis les réservations confirmées et les retenues actives ; l’inscription manuelle se fait dans Payload (collection Réservations). Le parcours public `/reserver` crée une retenue puis Stripe Checkout (clés `sk_test_` uniquement). Webhook : `POST /api/stripe/webhook`. Variables documentées dans `web/.env.example`.
Adresse : http://127.0.0.1:3000/. Administration : http://127.0.0.1:3000/admin/. `npm run dev`, `npm run build` et `npm run start` synchronisent `public/` vers `web/public`. Cette copie est ignorée par Git. Les originaux restent dans `public/`.
```sh
npm run build
npm run verify
npm run start
```

## Back-office et mode magasin

Dans `/admin/`, le menu **Pages du site** ouvre les formulaires de l’accueil, des ateliers, des créations, de la boutique, du contact et des éléments communs. Enregistrer applique les modifications au site. Un champ texte vide ou un média non renseigné rétablit le contenu d’origine. Les blocs complémentaires se réordonnent en bas des cinq pages.

Dans `/admin/magasin/`, un membre de l’équipe peut publier une date pour un atelier publié, confirmer une inscription manuelle (le solde reste à encaisser) et ajouter ou retirer du stock sur un kit publié. Le stock initial est repris au premier mouvement. Les ajustements sont indépendants des brouillons de la fiche produit.

Après avoir appliqué les migrations, vérifier le mode magasin depuis `web/` avec `node --env-file=.env --import tsx scripts/verify-store.ts`. Ce test est réservé à la base locale et nettoie ses données de contrôle.

## Galerie Réalisations

La page affiche les œuvres publiées dans Payload par ordre croissant. Sans œuvre publiée ni photo exploitable, elle affiche la galerie historique. Les éditeurs peuvent ajouter, réordonner et publier les œuvres ; la suppression est réservée à l’administration. Le texte alternatif est renseigné dans Médias.

Après migration, préparer les 11 œuvres historiques dans la base locale depuis `web/` avec `node --env-file=.env --import tsx ./scripts/seed-realisations.ts`. Le script conserve les fichiers sources et refuse les bases hors environnement local. Avant la première publication en préproduction, prévoir la reprise des photos historiques pour conserver l’ensemble du portfolio lors du passage de la galerie de secours à Payload.

## Démarrage Astro
Ouvrir ce dépôt dans Cursor. Node.js 24 et npm sont requis.
```sh
npm install
npm run dev
```
Adresse habituelle : http://127.0.0.1:4321/. Utiliser npm ci pour une installation reproductible.
```sh
npm run build
npm run verify
npm run preview
```
Build statique dans dist/. Dépendances verrouillées dans package-lock.json.

## Organisation
- src/data/site.ts : ateliers, galerie, e-mail à confirmer.
- src/components/ : photos, cartes, appels à contact.
- src/layouts/Layout.astro : navigation, métadonnées, pied de page.
- src/styles/global.css : palette, typographie et responsive.
- public/images/ : 33 WebP, 3 SVG et manifeste de provenance/poids.
- scripts/prepare-assets.mjs : génération reproductible depuis les originaux.

## Images
11 photos en 480, 960, 1600 px, WebP qualité 80, sans agrandissement. Originaux conservés dans Documents/Unica-Mosaic/Assets-Classes. Logos : espace vide ajusté, tracés et couleurs intacts.
```sh
npm run assets -- "C:/chemin/vers/Assets-Classes"
```
Montserrat et Cormorant Garamond sont hébergées localement via Fontsource (licences dans leurs packages). Cormorant remplace provisoirement Arsenica.

## VPS de Marie

Le site n’accepte sa base que si `UNICA_RUNTIME=production` et que `DATABASE_URL` vise `unica_mosaic` sur `127.0.0.1:5432`. Une adresse distante, la base de préproduction et les autres bases du serveur sont refusées. Le modèle est `deploy/production/env.example`, le service `deploy/production/unica-mosaic.service` écoute sur `127.0.0.1:3030`.

Avant de démarrer, `npm run check:reception` dans `web/` liste les clés manquantes sans les afficher. Stripe a besoin de `STRIPE_SECRET_KEY`, de `STRIPE_WEBHOOK_SECRET` pour les ateliers et de `STRIPE_PRODUCT_WEBHOOK_SECRET` pour les kits. Une clé `sk_live_` n’est prise que si `NODE_ENV=production` et `STRIPE_ALLOW_LIVE=true`. Les deux webhooks Stripe reçoivent `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` et `checkout.session.expired`, sur `/api/stripe/webhook` et `/api/stripe/product-webhook`.

Resend a besoin de `RESEND_API_KEY`, d’un expéditeur (`BOOKING_FROM_EMAIL` ou `CONTACT_FROM_EMAIL`), de `BOOKING_NOTIFY_EMAIL`, et pour le formulaire privé de `CONTACT_FROM_EMAIL`, `CONTACT_TO_EMAIL` et `CONTACT_PUBLIC_ORIGIN`. Sans ces valeurs, aucun paiement ni aucun e-mail n’est annoncé comme réussi.

Le premier compte Marie se crée une fois, avec `npm run seed:admin`, après avoir posé `PAYLOAD_ADMIN_EMAIL` et un mot de passe d’au moins 12 caractères. `noindex` reste jusqu’au lancement validé.

## Contact et publication
Le formulaire privé envoie par Resend seulement lorsque la clé, l’expéditeur et le destinataire sont présents. Sinon il reste un brouillon local, sans succès annoncé. Les réservations d’atelier et les kits passent par Stripe Checkout.
Version locale avec noindex et robots bloquant l'indexation. Domaine, SEO final, coordonnées, mentions légales et contenus à valider.

La préproduction est `https://unica-preview.versatech-dev.fr`. Les pages du site sont accessibles sans connexion, avec `noindex` et `robots.txt` conservés. Le back-office `/admin/` utilise les comptes Payload. Le service systemd `unica-mosaic-preview` écoute seulement sur `127.0.0.1:3028`. Son dossier est `/var/www/unica-mosaic-preview`, son environnement `/etc/unica-mosaic-preview.env`, et les identifiants Payload sont dans `/etc/unica-mosaic-preview.access`, lisible seulement par root. Node 24.22.2 est isolé dans `/opt/node-v24.22.2` ; le Node déjà présent n’a pas été remplacé.

La base locale de développement reste `unica_mosaic_local` sur `127.0.0.1:5433`. La préproduction utilise uniquement `unica_mosaic_preview` sur `127.0.0.1:5432`, avec le rôle `unica_preview`, et seulement si `UNICA_RUNTIME=preview`. Toute autre adresse est refusée. PostgreSQL n’écoute pas sur le réseau. La base `versatech_os` et le service Maro Créa ne sont pas utilisés.

Les sauvegardes de cette seule base vont dans `/var/backups/unica-mosaic-preview/`. Après avoir copié une nouvelle version dans le dossier, sans fichier `.env` local :

```sh
sudo bash /var/www/unica-mosaic-preview/deploy/preview/redeploy.sh
```

Le script sauvegarde, réinstalle, reconstruit et redémarre uniquement `unica-mosaic-preview`. Pour revenir en arrière, restaurer la sauvegarde SQL et l’arborescence précédente, puis redémarrer ce service. Le compte administrateur de préproduction n’est pas `admin@unica.local`.

## Vérifications
Build de 9 pages. Contrôles des liens/ressources via npm run verify. Inspection navigateur des pages principales en 320, 768 et 1440 px ; parcours mobile en 390 px. Menu, filtre Sur mesure, visionneuse, préremplissage Pixel Kids, préparation/copie/téléchargement validés. Aucun envoi externe.
Tests tous navigateurs, audit accessibilité complet et performance restent ouverts dans TODO.md.
Documentation : https://docs.astro.build/en/basics/project-structure/

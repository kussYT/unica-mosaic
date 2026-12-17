# UNICA — Suivi du projet
Mis à jour le 17 décembre 2026. Lire et mettre à jour ce fichier à chaque intervention. Ne cocher qu'après vérification.

## Déploiement Marie — 17 décembre
- [x] `main` `0a01e5a` poussé. Sauvegarde `unica-mosaic-20261217T080316Z.dump`, 252 428 octets, empreinte `ff86069ef946c461368f920246cd828c2d1be2493a8fc0bcc029910d4537f5b1`, retirée de `/tmp`. Migrations `20261217_090000` et `20261217_100000` appliquées. Service actif. Vente ouverte, durée 6. Une carte, annulée, sans date. Réservation 20 confirmée, payée, 4 000. Réservation 26 retenue, à vérifier, 0. Séances 19, 23, 25, 26, 35 toujours fermées à la main. « les meufs » dans le source servi.

## Courriers Marie — 17 décembre
- [x] Branche `feat/marie-mails` depuis `d886e5a`, worktree `unica-worktrees/marie-mails`. Pas de déploiement, pas de push. Réservation 26, Stripe live et le VPS non touchés.
- [x] Le bouton magasin renvoie exactement « Cette session est complète. » (Payload ou déclencheur SQL). Une séance pleine ou fermée à la main refuse une nouvelle inscription. `assertCanOccupy`, `manualFull` et `keepOwnHold` inchangés.
- [x] `verify:manual-confirmation` exit 0, Resend simulé : création avec e-mail, e-mail ajouté ensuite, sans e-mail, sauvegarde répétée, refus 403. Paiement intégral, partiel et règlement à l’atelier sur les vrais modèles. « les meufs » seulement si le titre contient Recolle-toi meuf. Un 200 est journalisé comme accepté, pas livré.
- [ ] Envoi réel vers mariusfranck20@gmail.com non fait : `web/.env` local vise `unica_mosaic_local` mais n’a ni `RESEND_API_KEY`, ni `BOOKING_FROM_EMAIL`, ni `CONTACT_FROM_EMAIL`.

## Durée des cartes — 17 décembre
- [x] Branche `feat/marie-cartes` depuis `d886e5a`, worktree `unica-worktrees/marie-cartes`. Pas de push, pas de déploiement. `enabled` non modifié.
- [x] Nouvelles cartes, achat en ligne et comptoir : 6 mois lus dans « Vente des cartes cadeaux » (`validityMonths`). 0 ou vide : pas de date. `expires_at` des cartes déjà émises n’est pas réécrit. Les deux formulaires existants sont inchangés : sans date saisie, ils prennent `shop.validityMonths`.
- [x] Migration `20261217_090000` conservée : `UPDATE gift_shop` seulement, `WHERE validity_months = 12`. Un `defaultValue` ne change pas la ligne déjà enregistrée. Lecture production : 1 carte, statut `cancelled`, sans `expires_at`, vente ouverte, durée 12. Migration non appliquée en production. L’essai local a remis la durée vide et la vente fermée.
- [x] `verify:gift-cards`, `verify:gift-public`, `verify:gift-stripe` : exit 0 sur `unica_mosaic_local`. Stripe simulé, aucun e-mail client. Carte fictive à date fixe inchangée après le passage 12 → 6 ; cartes comptoir et déjà vendue créées ensuite : 6 mois. Cartes d’essai supprimées.

## Prénoms Pixel Kids — 17 décembre
- [x] Branche `feat/marie-pixel`. Champ facultatif `childFirstNames`, un prénom par ligne. Formulaires public et magasin : les champs n’apparaissent que si le titre contient « Pixel Kids ». Autant de prénoms que de places. Refus si un prénom manque, contient un espace, un chiffre ou une adresse. Ligne « Enfants » dans la confirmation parent et le courrier staff. Rien sur la carte cadeau. Anciennes fiches laissées vides. `node --import tsx ./scripts/verify-pixel-kids.ts` exit 0, sans e-mail. Postgres local 5433 injoignable, migration non appliquée. Pas de déploiement.

## Intégration des cartes cadeaux — 16 décembre
- [x] Branche `release/gift-cards` depuis `main` (`4c41658`, qui contient `dbdf80a`). Ordre : achat `e66ff3b`, réservation `cfde53d`, parcours `260adc1`, QA `6939716`. Le débit, la retenue et le complément Stripe viennent de la réservation. L’écran d’achat vient du parcours. `enabled` reste faux. Pas de nouveau webhook. Le paiement intégral n’est pas fermé.
- [x] `npm run verify`, `verify:gift-cards`, `verify:gift-public`, `verify:encaissement-manuel` et `verify:gift-stripe` : exit 0 sur `unica_mosaic_local`. Stripe simulé, aucune clé `sk_test_`. Aucun e-mail client. Build `web` réussi.
- [x] Durée décidée par Marius : 12 mois par défaut, modifiable dans Vente des cartes cadeaux. 0 ou vide : pas de date. Une carte achetée ou créée ensuite prend la durée en vigueur à l’activation. Les cartes déjà émises ne sont pas réécrites. `enabled` reste faux.
- [x] Déployé : `379b382`. Sauvegarde `C:\Users\mariu\AndroidStudioProjects\unica-backups\unica-mosaic-20261216T122054Z.dump`, 251 861 octets, empreinte `4c0c5ef4e2d7c7768967ee516a3bc1fa24049c0d854384c60b345c75b5cecc24`, retirée de `/tmp`. Migrations `20261216_120000_gift_purchase` et `20261216_130000_gift_validity_default`. `enabled` faux, durée 12 mois. Réservation 20 confirmée, payée, 4 000. Réservation 26 retenue, à vérifier, 0. Séances 19, 23, 25, 26, 35 fermées à la main. Accueil 200. `/cartes-cadeaux/` 404, aucun lien. Les deux POST webhook sans signature : 400. `online_full` ouvert. Aucune carte en base, donc aucune date réécrite. Aucun e-mail, aucun événement rejoué.

## Achat des cartes cadeaux — 16 décembre
- [x] Branche `feat/gift-achat` depuis `origin/main` (`4c41658`, qui contient `dbdf80a`). Pas de déploiement, pas d’écriture production, pas de merge dans `main`. `enabled` reste faux. Pas de nouveau webhook : le dispatch `purpose: gift-card` de `/api/stripe/webhook` est réutilisé. Le paiement intégral des ateliers n’est pas fermé. Les réservations 20 et 26, les séances fermées, Stripe live et les remboursements ne sont pas touchés.
- [x] Carte atelier : le prix est le tarif actuel lu en base, en centimes. Le montant envoyé par le navigateur est ignoré. L’achat ne retient aucune place. Montant libre : minimum réglable, défaut 2 000 centimes. Raccourcis 30, 50, 75 et 100 €, saisie libre au-dessus du minimum, refus serveur en dessous. Durée : champ `validityMonths` vide par défaut, libellé « Proposition : 12 mois, à valider ». Vide : pas de date d’expiration.
- [x] `checkout.session.completed` payé : activation idempotente, code déjà unique de 28 signes (un code d’au moins 8 signes reste débitable), PDF et courriers existants une seule fois, fiche Payload. Test local simulé `verify:gift-cards`, sans Stripe live ni Resend.

## Carte cadeau sur la réservation publique — 16 décembre
- [x] Branche `feat/gift-resa` depuis `origin/main` (`4c41658`, qui contient `dbdf80a`). Worktree `unica-worktrees/gift-resa`. Pas de déploiement, pas de paiement réel. Réservations 20 et 26 et séances 19, 23, 25, 26, 35 non touchées. Paiement intégral laissé ouvert.
- [x] Le formulaire `/reserver` prend un code avant paiement et affiche le prix initial, le montant couvert, le reste à payer et le solde de la carte après usage.
- [x] Couverture totale : pas de Stripe, place confirmée, un seul débit, puis les e-mails de confirmation déjà en place. Sans clé d’envoi, rien ne part ; la tentative est notée sur la fiche.
- [x] Couverture partielle : session Stripe pour le complément seulement. Débit définitif une fois après paiement réussi. Abandon ou paiement non abouti : crédit et places libérés, réservation non confirmée.
- [x] Carte plus grande que le prix : on débite le prix de la séance, le solde reste sur la carte.
- [x] Carte liée à un atelier : seulement une séance de cet atelier. L’enregistrement de la carte ne retient pas de place.
- [x] Si le tarif de l’atelier a changé depuis l’achat, la carte vaut les centimes stockés à l’achat (`initialCents`, puis le solde), pas le nouveau prix.
- [x] Refus en français : inexistant, expiré, non payée, déjà vide, solde insuffisant, atelier incompatible, séance complète. Deux demandes simultanées sur le même solde : une seule retenue.
- [x] `verify:gift-public` réussi sur `unica_mosaic_local` (5433). Stripe simulé. Aucun e-mail.

## Parcours cartes cadeaux — 16 décembre
- [x] Branche `feat/gift-parcours` depuis `origin/main` (`4c41658`, qui note `dbdf80a`). Worktree `unica-worktrees/gift-parcours`. Pas de déploiement. `enabled` reste faux dans le code et a été remis à faux sur `unica_mosaic_local` après l’essai. PDF officiels non touchés.
- [x] Page d’achat, quand la vente est ouverte : visuel Kids ou Adultes, atelier au prix lu sur le serveur, ou montant libre. Minimum affiché 20 € (réglable dans Payload), raccourcis 30/50/75/100 et saisie libre. Bénéficiaire, message, envoi, récapitulatif, bouton Payer. Captures `docs/preview/cadeaux-parcours/` en 390 et 1440, vente forcée seulement en local. La base locale n’a aucun atelier publié : la liste d’ateliers n’apparaît donc pas sur ces captures ; elle s’affiche dès qu’un prix serveur est présent.
- [x] Menu, accueil, encart ateliers et pied : déjà derrière `enabled`. Avec la vente ouverte en local, le lien est dans le menu (bureau et menu mobile), l’accueil contient « Offrir une carte cadeau », l’encart ateliers aussi, le pied aussi. Rien n’est forcé en production.
- [x] Réservation publique : le libellé « Code carte cadeau » vient du parcours. Le bouton appelle l’aperçu de `feat/gift-resa` (`/api/carte-cadeau/apercu/`), puis la confirmation passe par la retenue, le complément Stripe et le débit. Ce n’est pas un simple `POST /api/cartes-cadeaux/verifier`.
- [x] Payload : cartes, solde, utilisations, recherche par code, création au comptoir, case de vente, montant minimum, aide « Proposition : 12 mois, à valider ». Le champ durée reste vide.
- [x] E-mails déjà en place : achat, bénéficiaire, confirmation de réservation avec la ligne « Carte cadeau » si un montant de carte est enregistré. Pas de nouveau design.

## QA Stripe cartes cadeaux — 16 décembre
- [x] Branche `qa/gift-stripe` depuis `dbdf80a`. Worktree `unica-worktrees/qa-gift-stripe`. Pas de déploiement, pas d’écriture production, pas de paiement live.
- [x] Aucune clé `sk_test_` dans l’environnement ni dans `web/.env`. Checkout simulé. `node --import tsx ./scripts/verify-gift-stripe-scenarios.ts` : exit 0. Vingt scénarios passés sur les fonctions déjà dans `gift-cards.ts` (réservation, atelier, 20 €, 47 € listés, refus hors liste, paiement échoué, webhook, webhook deux fois, PDF, e-mail simulé, couverture, complément, complément échoué, solde, atelier incompatible, concurrence, séance complète, carte manuelle, code ≥ 8, annulation de retenue).
- [x] Aucune clé test Resend. Aucun e-mail, y compris vers mariusfranck20@gmail.com.
- [x] À l’intégration : le plancher 20 € refuse un raccourci publié en dessous, et 47 € hors raccourci est accepté. L’expiration automatique d’une retenue n’est pas ajoutée.

## Intégration finale — 16 décembre
- [x] Branche `release/final` depuis `origin/main` (`9ca085a`), mergée dans `main` (`dbdf80a`). Ordre : encaissement manuel (`2ca5da2`, `1baedc5`), visuel cadeaux (`9ea195e`), fermer une séance (`050521c`), QA (`b815e5f`). Conflits seulement dans `TODO.md` : les deux côtés sont gardés. Le type généré `PageCour` est renommé `PageCours`, la carte d’import admin reprend les composants déjà en place et « Fermer la séance ».
- [x] `npm run verify`, les sept `verify:*`, `verify:encaissement-manuel` et `verify:fermer-seance` : exit 0 sur `unica_mosaic_local`. Stripe et Resend simulés. Build `web` réussi. Acompte et paiement sur place non rouverts. Paiement intégral non fermé. `enabled` des cartes non passé à vrai. Aucun `noindex` ajouté.
- [x] Déployé : `dbdf80a`. Sauvegarde `C:\Users\mariu\AndroidStudioProjects\unica-backups\unica-mosaic-20261216T103943Z.dump`, 251 774 octets, empreinte `68f7b28cb746232600ef7448b1f88efd103e0b8819f7e4c2b2881f2f435d25fb`, retirée de `/tmp`. Migration `20261216_110000` : valeur `partial` seulement. Séances 19, 23, 25, 26, 35 toujours fermées à la main. Réservation 20 confirmée, payée, 4 000. Réservation 26 retenue, à vérifier, 0. Service actif. Accueil, ateliers, cours : 200. POST webhook sans signature : 400. `/cartes-cadeaux/` : 404. `?cadeaux=1` : pas de lien. `online_full` ouvert. Vente des cartes fermée. Aucun e-mail, aucun événement rejoué.

## Encaissement manuel — 16 décembre
- [x] Branche `feat/encaissement-manuel` depuis `9ca085a`, worktree isolé. Correctif `e135f3c` repris seul (codes carte 28 signes, codes déjà émis d’au moins 8 signes toujours débitables, aucun code régénéré). Pas de déploiement, pas d’écriture production.
- [x] « Déjà encaissé » avec un montant met la fiche en payé si le solde est nul, en partiel s’il reste un solde. L’acompte et le paiement sur place public ne sont pas rouverts. Le paiement intégral en ligne n’est pas fermé. Vérifié sur `unica_mosaic_local` (5433), Stripe simulé, sans e-mail : intégral 70 €, partiel 30 €, bon 20 €, carte manuelle, code déjà émis de 8 signes ou plus, carte en ligne, bon + carte, solde restant, pas de double comptage. Réglages de paiement inchangés.
- [x] Complément après carte : solde de réservation, pas une seconde session Stripe. Parcours public inchangé. Un client ne peut pas confirmer sans payer ce complément : le formulaire public n’a pas de code, la confirmation n’accepte que l’intégralité Stripe (ou l’acompte, fermé), et le paiement sur place public reste refusé tant que sa case est fermée. Ce n’est pas un blocage d’ouverture des cartes tant que l’usage du code reste au comptoir. Trois options si le code devait être saisi par le client, non implémentées : laisser l’usage au comptoir ; ne pas confirmer un solde tant que le paiement sur place est fermé, comme le fait déjà la réservation publique sur place ; ne pas compter un paiement Stripe du seul reliquat, le règlement actuel ne confirme que l’intégralité ou l’acompte et classerait un autre montant « à vérifier ».

## Visuel cartes cadeaux — 16 décembre
- [x] Branche `feat/cadeaux-visuel` depuis `origin/main` (`9ca085a`), worktree `unica-worktrees/cadeaux-visuel`. Pas de déploiement, pas d’écriture VPS, pas de merge dans `main`. Vente laissée fermée (`enabled` remis à faux). Aucun prix inventé.
- [x] Le « q » de « Mosaïque » : Cormorant substitue `q.long` (calt) et pdf-lib n’inscrit pas sa largeur. Le lecteur avance d’un cadratin et le mot se coupe. Fichier entier conservé, alternates et ligatures coupées. Fonds Kids et Adultes non redessinés. PNG lus : Kids, Adultes, accents, nom long. `docs/preview/cadeaux-visuel/`.
- [x] `?cadeaux=1` reste sur les liens internes en aperçu local. `/cartes-cadeaux/` sans paramètre : 404. Avec le paramètre, en local : 200. Sur unica-mosaic.com le paramètre ne montre pas le menu et la page reste 404.
- [x] Flag réel `enabled` passé à vrai sur `unica_mosaic_local` (seule base acceptée en local), puis remis à faux. Pendant l’essai : menu, accueil, encart ateliers, pied, page 200, liens sans le paramètre. Après : page de nouveau 404.
- [x] Bouton « Parlons de votre projet » sur une ligne quand « Cartes cadeaux » est visible. 375, 390, 430, 768, 1024, 1280, 1440. Cartes ateliers non refaites.

## Fermer une séance — 16 décembre
- [x] Branche `feat/fermer-seance` depuis `origin/main` (`9ca085a`). Bouton « Fermer la séance » sur la fiche de la date et dans le calendrier. Trois états : ouverte, complète (places prises), fermée à la main. Rouvrir seulement s’il reste de la place. Une place libérée ne rouvre pas une fermeture manuelle. Aucune migration, les séances déjà `manual_full` ne sont pas réécrites. Test local `verify:fermer-seance` sur `unica_mosaic_local` (5433) : fermer refuse une réservation, rouvrir si la place est libre, capacité tenue. Pas de déploiement.

## QA locale — branche qa/verify
- [x] Worktree `unica-worktrees/qa-verify` depuis `origin/main` (`9ca085a`). Aucun déploiement, aucun merge dans `main`.
- [x] `npm run verify` passe sur `127.0.0.1:3000` et `unica_mosaic_local`. Noindex exigé seulement si `VERIFY_EXPECT_NOINDEX=1` (local ou préproduction). Le HTML publié ne doit pas le contenir. Galerie : `npm run seed:realisations` (11 photos historiques, base locale). Phrase de fiche alignée sur le texte actuel, l’ancienne phrase Stripe reste interdite. Compte admin local hors Git (`web/.env`, puis `npm run seed:admin`).
- [x] Catalogue, réservations, Stripe simulé (pas de clé `sk_test_`, aucun appel réseau annoncé), admin, puis les sept `verify:*` : exit 0. Resend simulé.

## Déploiement du 16 décembre
- [x] `main` et le VPS sont sur `13aa3f7`. Sauvegarde `C:\Users\mariu\AndroidStudioProjects\unica-backups\unica-mosaic-20261216T091847Z.dump`, empreinte `bb303ba0b5908190114942a7eb72e1a6166e59d29409c805bced27f2117b2572`, 230 512 octets, retirée de `/tmp`. Retour arrière : ce dump, puis `git checkout 217a6ee`, rebuild, redémarrage, sans migration inverse.
- [x] Migrations appliquées : cartes cadeaux, encart, lien de réservation, consigne d’arrivée. Garde de paiement déjà en place, non rejouée. Vente des cartes décochée, aucun montant, table `gift_cards` vide. La page publique répond 404.
- [x] Réservation 26 inchangée (retenue, à vérifier, 0 €). Réservation 28 inchangée (confirmée, 6 000 / 0, courriers du 14 décembre). Cinq séances 19, 23, 25, 26 et 35 toujours fermées à la main. Aucun e-mail Resend au redémarrage.
- [x] Webhook Kits : l’événement `evt_1UmZS4KReb5uY4GDjGwBdTwk` a répondu 200, ignoré (pas une commande de kit), une seule ligne dans `product_webhook_events`. `orders` reste vide.
- [x] Paiement intégral en ligne rouvert. Acompte et paiement sur place restent fermés. `RESERVATION_REVIEW_NOTIFY` non activée.
- [x] Pages publiques 200 (accueil, ateliers, cours, créations, privatisation, boutique, contact). Réservation de la séance 33 : arrivée 18:15, 60 €, bouton de paiement. Cartes ateliers en 390 px : 350 × 158, photo 147 px à gauche. Menu sans « Cartes cadeaux ».

## Cartes ateliers mobile et aperçu cadeaux — 16 décembre
- [x] Cartes ateliers : une par ligne, horizontale, seulement sous 760 px (158 px, visuel 42 %). Bureau inchangé : 4 colonnes, photo 280 px, `src/styles/global.css` non modifié. Emplacements cartes cadeaux (menu, accueil après les ateliers, encadré ateliers, pied) seulement si `enabled` ou aperçu local `?cadeaux=1`. Défaut du flag toujours faux. Page sans montant : message sans prix inventé. Pas de déploiement, pas d’écriture VPS, pas de paiement réel. Captures : `docs/preview/cadeaux/`.

## Intégration suite — 15 décembre, nuit
- [x] Branche `integrate/suite` depuis `origin/main` (`217a6ee`), worktree dédié. `sprint/cartes-cadeaux` (`d0caf3e`) et `feat/arrivee-15-min` (`20546e2`) sont mergés sans réécriture. Les correctifs de `0d59524` et `e71fcaf` restent dans l’historique de `main`. Pas de merge dans `main`. Pas de push forcé. Aucun accès en écriture au VPS, aucun déploiement, aucun webhook réactivé, aucun e-mail à un client ni à Marie, aucun appel Stripe live.
- [x] Conflits gardés des deux côtés : migrations du 11 et 12 décembre et garde de paiement `20261215_170000` ; cartes cadeaux (PDF, e-mails, admin, code en caisse débité seulement à la confirmation) ; consigne d’arrivée. La case « Vente ouverte » reste décochée par défaut. Le paiement intégral en ligne n’est pas réouvert dans le code : la case Payload reste celle déjà servie.
- [x] Fonds PDF officiels (Kids et Adultes) ajoutés : ils étaient hors Git, le build ne pouvait pas composer les cartes. Build `web` réussi. `verify:webhook-slash`, `verify:gift-cards`, `verify:manual-confirmation`, `verify:mail-resend`, `verify:seat-guard`, `verify:historical-webhooks` et `verify:kit-order` réussis sur `unica_mosaic_local`. Stripe et Resend simulés. La fixture 26 reste retenue, « à vérifier », 0 €, sans e-mail. Les cinq séances 19, 23, 25, 26 et 35 ne sont pas dans cette base locale ; aucune base de production modifiée.
- [x] Déployé le 16 décembre, voir la section du haut. Prix et durée de validité des cartes : toujours à valider par Marius. Vente toujours fermée.

## Intégration réservations et paiement — 15 décembre
- [x] Branche `integrate/reservations-paiement` ouverte depuis `origin/main` (`e71fcaf`), worktree dédié. `e71fcaf` (mails manuels, bonjour prénom, un seul envoi, bon cadeau) est conservé. Les correctifs de places et de webhooks de `1377e9d` et `72430ac` sont repris. Le commit `bf6ea65`, qui retire ces mails, n’est pas repris. Pas de merge dans `main`. Pas de déploiement. Aucune réservation de production modifiée, aucun e-mail, aucun remboursement, aucun appel Stripe live.
- [x] Un `checkout.session.completed` déjà reflété ne reconfirme pas et ne change pas les montants, même si `stripe_webhook_events` est vide. Une réservation confirmée et payée dont un courrier n’est pas marqué envoyé est rattrapée une fois ; si l’envoi échoue, l’événement reste retentable et l’endpoint ateliers répond 500. La 26 (retenue, « à vérifier », même PaymentIntent, retenue échue, séance complète) n’est pas confirmée, y compris avec 6 places prises sur 8.
- [x] Alerte Payload « Paiement encaissé, réservation non confirmée. » La notification à Marie existe et ne part que si `RESERVATION_REVIEW_NOTIFY` vaut exactement `true`. Cette variable est absente en production : l’incident 26 n’a rien envoyé.
- [x] Sauvegarde du 15 décembre : dump, médias et configuration copiés hors du VPS, empreintes identiques, restauration d’essai sur `unica_restore_20261215` puis suppression de cette base. Production relue : la 26 est toujours retenue, « à vérifier », 0 € marqué. Service resté sur `9ffa696`.
- [x] Neuf réservations relues. La 20 est payée, courriers non partis (Resend 403). Les 23, 24, 25, 28 et 32 sont payées et déjà marquées envoyées. Les 27 et 30 sont expirées, sans PaymentIntent. Sept `checkout.session.completed` ont encore deux livraisons en attente. Aucun renvoi, aucun remboursement.
- [x] `manual_full` couvre les cinq séances complètes sous la capacité, y compris la 25 (version encore programmée, 6/8). La migration aligne la dernière version. Une annulation ne les rouvre pas. Aucune donnée de production modifiée. Vérifié sur la copie restaurée.
- [x] Dump du 15 décembre au soir hors du VPS : `C:\Users\mariu\AndroidStudioProjects\unica-backups\unica-mosaic-20261215T183101Z.dump`, 228 359 octets. Restauré sur un Postgres 18 isolé (`unica_mosaic_restore`, port 5434), pas en production. 32 réservations, ids 20, 23, 24, 25, 26, 27, 28, 30, 32, la 26 toujours retenue et « à vérifier ». Fichier retiré de `/tmp` sur le VPS. Non commité.
- [x] Aucune commande de kit payée absente de `orders` (table vide, aucun Checkout `mosaic-kit` depuis le 1er décembre). Aucune réservation nouvelle depuis le 15 décembre 18 h. Un renvoi n’envoie que le courrier manquant de la 20 ; la 26 n’est pas confirmée.
- [x] `verify:mail-resend` passé : le courrier client du kit suit le modèle (« Kit : », remise), « Commande Mosaic Kids » reste la notification atelier. `verify:kit-order` et `verify:historical-webhooks` réussis sur `unica_mosaic_local`. Rejeu des neuf événements sur la copie restaurée réussi, sans appel Stripe ni Resend.
- [x] Déploiement du 15 décembre au soir : `0d59524` sert unica-mosaic.com. Les webhooks étaient encore activés au contrôle ; ils ont été désactivés avant le redémarrage, URLs inchangées. Paiement intégral en ligne décoché. Dump final `C:\Users\mariu\AndroidStudioProjects\unica-backups\unica-mosaic-20261215T185232Z.dump` (228 372 octets), restauration d’essai isolée réussie. Migration `20261215_170000` appliquée. Les deux POST sans signature répondent 400. Les cinq séances sont `manual_full`. La 26 reste retenue, « à vérifier », 0 €. Les cases de la 20 ne sont pas cochées. `RESERVATION_REVIEW_NOTIFY` absente. Aucun événement rejoué, aucun remboursement. Les fichiers déjà en production et absents du commit (prix au duo, recadrage, cours) ont été conservés.
- [x] Après réactivation annoncée : les deux endpoints live sont encore `disabled`. Aucun POST webhook dans les journaux. Aucune réservation modifiée depuis 18:50 UTC. La 20 reste payée 40 €, cases décochées. La 26 reste retenue, « à vérifier », 0 €. Les cinq séances restent fermées à la main. Les réservations manuelles n’ont pas bougé. Paiement en ligne laissé fermé. Aucun remboursement, aucun rejeu.
- [x] Les fichiers déjà servis et absents de Git (prix au duo, recadrage, cours, réseaux, migrations du 11 et 12 décembre) sont repris sur la branche, migrations enregistrées. Déjà appliquées en base : un redémarrage ne les rejoue pas. Cartes cadeaux non développées au-delà de ce schéma déjà en place.

## Hotfix places et paiement — 15 décembre
- [x] Branche `hotfix/reservations-paiement` depuis `e71fcaf`, worktree `unica-worktrees/hotfix-reservations`. Pas de merge dans main. Pas de déploiement. Aucune réservation de production modifiée, aucun e-mail, aucun remboursement, aucun webhook rejoué.
- [x] Une date complète à la main refuse un nouveau paiement avant Stripe. La dernière place ne part qu’une fois, y compris face à une inscription manuelle. Une retenue abandonnée libère la place. Un paiement arrivé après expiration reste « à vérifier », sans montant marqué encaissé et sans second paiement. Le webhook échoué reste retentable, le doublon non. Tests locaux sur `unica_mosaic_local` (port 5433), Stripe simulé. Confirmation manuelle et bon cadeau : Resend simulé, 30 € + bon 20 € sur 70 € laissent 20 €. Aucun envoi réel.
- [ ] Déploiement : pas fait. Sauvegarde `pg_dump` avant tout redémarrage. Ne pas activer `RESERVATION_REVIEW_NOTIFY` tant que Marius n’a pas validé le texte. Le cas réel du 21 décembre n’a pas été modifié.

## Cartes cadeaux — intégration, 15 décembre
- [x] Branche `sprint/cartes-cadeaux` depuis `e71fcaf` : serveur, PDF et e-mails, page publique (vente éteinte, pas de lien tant que `enabled` est faux), back-office. Le débit magasin passe par la retenue puis la confirmation du serveur. Le bon cadeau `giftCents` reste. La consigne des 15 minutes n’est pas dans cette branche. Build `web` réussi. Test local `verify-gift-cards.ts` réussi, sans Stripe live.
- [x] Aperçus Resend uniquement vers mariusfranck20@gmail.com, code fictif TEST-APERCU, sujets `[Aperçu] carte cadeau`. Achat `01a27a46-7729-7eba-966e-a478e249a267`. Livraison kids `01a27a46-787c-7d37-a447-3012095a5e81`. Livraison adultes `01a27a46-7a36-74e6-b7da-509728af2b21`. Notification Marie (redirigée vers l’adresse de test) `01a27a46-7b98-714f-93a1-f67212f3c57a`. Aucun envoi à Marie ni à un client. Service non redémarré.
- [x] PDF recomposés sur les modèles officiels, sans redessiner le fond. Montserrat SemiBold et Cormorant Garamond SemiBold (OFL) remplacent Montserrat Thin. Les deux zones de texte sont blanches : valeurs en bordeaux. Date, bénéficiaire, atelier ou montant, et code dans un encadré. Message personnel seulement dans l’e-mail. Cinq aperçus lus en PNG, plus un code long de 28 signes. E-mails : parenthèse créative, confirmation d’achat, notification Marie. Aperçus du 15 décembre, uniquement vers mariusfranck20@gmail.com, sans carte en base : kids `01a27a66-fdf1-7122-be52-1bd4325ab56b`, adultes `01a27a66-ff6c-71ac-afd7-425dabed7ad1`, montant `01a27a67-03d5-749d-bc20-41f66cafd018`, nom long `01a27a67-06a3-74c0-aa73-bcf9661f90fb`, message `01a27a67-0832-7e0e-b4d0-25969e6a04be`, achat pour soi `01a27a67-09ae-7a69-9b11-bfd1b008f9a3`, achat vers le bénéficiaire `01a27a67-0b03-7c8d-8259-5817b6cf321e`, Marie `01a27a67-0b9d-77a9-8ce0-c447751ad8b9`. Vente toujours fermée. Pas de déploiement.
- [ ] Prix, durée de validité et ouverture de la vente : à valider par Marius. Pas de mise en production.

## Arrivée 15 minutes — 15 décembre
- [x] Texte et délai (15 minutes par défaut) dans Réglages des réservations. L’heure affichée est le début moins ce délai, Europe/Paris (14:00 → 13:45 ; 30 minutes → 13:30 ; été 10:00 → 09:45). Visible sur la fiche près des dates, dans le récapitulatif avant paiement, et dans les confirmations en ligne et manuelles. Pas d’e-mail de rappel existant. Test local simulé : un envoi manuel, pas de doublon, Stripe une fois, bonjour, règlement une seule fois, signature Marie. Aucun envoi Resend. Pas encore déployé.

## Confirmation manuelle — 15 décembre
- [x] Une réservation manuelle confirmée envoie la confirmation client (et la notification atelier, comme le renvoi déjà en place), sans nouvel envoi si les cases sont déjà cochées. Bouton « Renvoyer l’e-mail » valable aussi sans paiement en ligne. Les anciennes réservations manuelles non envoyées n’ont pas été relancées. Aperçu accepté par Resend (200, `01a27a0b-c887-7bdc-95dc-1dd4567e3b0f`) vers l’adresse de test seulement. En production le 15 décembre.
- [x] Mail corrigé : bonjour avec le prénom, règlement une seule fois s’il reste à payer, lignes de paiement seulement si le montant est positif, reste à payer mis en avant, signature Marie. Horaires déjà en Europe/Paris, couverts par le test (20 décembre 13:00 UTC → 14:00). Marie complète l’e-mail sur la fiche ou dans la liste, puis la confirmation part une fois ; « Renvoyer l’e-mail » peut renvoyer. Filtres « Sans adresse e-mail » et « Confirmation non envoyée ». Test local simulé : création un envoi, seconde sauvegarde rien, sans e-mail rien puis ajout un envoi, Stripe une fois. Aperçu Resend `01a27a19-703c-70b0-93fb-ad2b1e9318c7` vers l’adresse de test seulement. Aucune ancienne réservation relancée. Service actif le 15 décembre.

## Fiches atelier — 12 décembre
- [x] La phrase « Les places ne sont retenues qu’après démarrage du paiement Stripe. » n’apparaît plus sous le bouton Réserver des fiches publiques. Prix, durée et bouton inchangés. Vérifié en production le 12 décembre sur les sept ateliers, dont https://unica-mosaic.com/ateliers/atelier-noel-parent-enfant/ : phrase absente, « Réserver » toujours présent.

## Prix par duo — 12 décembre
- [x] Ateliers : champ « Unité du prix », « Par personne » par défaut ou « Par duo ». Le montant stocké ne change pas. Carte de session : « 60 € / duo ». Fiche et carte d’atelier : « 60,00 € / duo ». Les autres ateliers restent « / personne ». En production, seul `atelier-noel-parent-enfant` (6 000 centimes, dimanche 20 décembre) est en duo. Vérifié le 12 décembre sur https://unica-mosaic.com/ateliers/atelier-noel-parent-enfant/ et sur la liste des ateliers.

## Réalisations du 11 décembre
- [x] Page Cours : même enchaînement qu’une fiche atelier. Carte rose (photo, « Prochaine session : Février », règlement, bouton), puis « À votre rythme » à gauche (colonne pleine tant qu’aucun média n’est choisi), puis galerie large (3 photos, 436 px au bureau, une colonne de 350 px en 390 px), puis le formulaire. Bouton vers `#demande` vérifié au bureau et en 390 px. Champ « Photo à droite du texte » ajouté, avec recadrage ; la vidéo existante a la priorité. Migration `20261211_210000_cours_aside_photo`. Aucune photo retirée. En production le 11 décembre.


- [x] Page Cours : la photo de gauche est la Photo principale (média 63, déjà choisi par Marie, non remplacé). Recadrage sous ce champ, au format de la colonne (670×620), y compris si le champ est vide : le flyer rose reste le secours. Cadrage public vérifié avec un décalage temporaire (object-position 50 % 18 %), puis remis à 50 / 50 / 1. Colonnes déjà présentes. En production le 11 décembre.


- [x] Galerie : la légende de l’aperçu ne montre plus de compteur. Une seule photo par réalisation à l’écran (la première si plusieurs sont déjà liées). L’ordre d’affichage est masqué dans l’admin ; la page classe par date de création, la plus récente en premier. Marie ne peut plus ajouter une seconde photo (plafond d’une ligne). Fiche 1 conservée, une photo liée, médias non réécrits. Vérifié en production le 11 décembre : https://unica-mosaic.com/realisations/, titre et description seuls, sans « 1/1 » ni flèches.
- [x] Page Privatisation : l’écran noir venait d’une exception Payload au chargement des photos (`flattenedFields`), non rattrapée par la page, HTTP 500. Les colonnes de recadrage étaient déjà en base. Après le build de 11 h 18 (Paris), la page répond 200 : quatre cartes, photos et formulaire. Vérifié dans le navigateur le 11 décembre.
- [x] Menu admin : « Page Cours » est dans le groupe « Pages du site », plus sous Globals à côté des réglages de réservation. Slug `page-cours` inchangé. Build production réussi, service actif. Le menu n’a pas été ouvert connecté.
- [x] Contrôle production : une seule fiche en base, id 1, « Logo Boulangerie "Au petit Monsieur" », publiée à 10 h 58 (Paris), photo téléphone, texte alternatif « logo boulangerie ». Pas un titre d’essai. Conservée. Aucun média supprimé. La page publique affiche toujours la galerie statique du site, avec la classe d’espacement. Vérifié le 11 décembre.

## Médias du back-office — 11 décembre
- [x] La liste Médias répond à nouveau : 58 documents en base, `/api/media` renvoie `totalDocs` 58. Le hook d’optimisation HEIC renvoyait le contexte Payload à la place des arguments de lecture, ce qui vidait la collection avant la requête. Les fichiers déjà en base ne sont pas réécrits. Vidéos et SVG inchangés.
- [x] Colonne « Optimisation Photo » retirée de la liste (elle affichait « Pas de Optimisation Photo »). Le rappel dans le formulaire d’un média est conservé. La conversion WebP / HEIC à l’import aussi. Après déploiement, `/api/media` répond 200, `totalDocs` 59. Aucun fichier média réécrit.

## Audit du 11 décembre
- [x] Page Créations : écarts entre photos (56 px au bureau, 32 px en 390 px), 72 px puis 80 px entre la dernière photo et « Parler de mon projet sur mesure », 140 px puis 96 px entre le bouton et le pied de page. Règles limitées à `.works-gallery-page`. Vérifié en production le 11 décembre, bureau 1920 et mobile 390.
- [x] Créations vide : plus de consigne pour agrandir une photo, un seul bouton de contact. Boutique et Cours portent « bientôt » tant qu’ils ne sont pas publiés. L’intro ne couvre plus l’accueil. L’ancre « L’univers UNICA » arrive sur « Marie, à l’atelier UNICA ». La privatisation emploie le même verbe que le bouton. Vérifié en production.
- [x] Page Cours : même composition qu’une fiche atelier, photo à gauche et titre à droite. Sessions février, mars, avril, modifiables dans Page Cours. Formulaire de demande, sans réservation ni paiement en ligne, sans tarif. En production le 11 décembre.
- [x] Pied de page : Instagram et Facebook, pastilles bordeaux sur crème, survol rose, nouvel onglet. Liens dans Menu et pied de page. Même pied dans les e-mails. Vérifié en production le 11 décembre, bureau et mobile 390. Aperçu envoyé seulement à l’adresse de test.
- [x] Recadrage des photos : bouton Recadrer sous chaque photo des pages, des ateliers, des réalisations, des kits et du cours. Le cadre reprend le format publié. Vérifié : migration en production, page Privatisation toujours en ligne.
- [x] Photos à l’import : JPEG, PNG, WebP, HEIC et HEIF acceptés, convertis en WebP (qualité 85, côté long 2 560 px, sans agrandir, orientation corrigée, sans GPS). SVG, GIF et MP4 inchangés. Vidéos toujours 30 Mo. Limite photo 50 Mo : Payload était à 20 Mo par fichier, Next à 10 Mo (proxy) et 32 Mo (server actions), Caddy sans plafond. Aligné à 52 Mo pour le formulaire. Sharp du VPS ne décode pas le HEVC : `heif-convert` et libde265 installés, service non interrompu pour ça. Essai réel sur le VPS : HEIC public 294 Ko, 1 440×960, devenu WebP 449 Ko, mêmes dimensions, sans EXIF. En production le 11 décembre, accueil HTTP 200. Les médias déjà en base ne sont pas réécrits.

## Textes de la page Cours — 11 décembre
- [x] Une seule ligne « Prochaine session : Février » (session 1 de Payload, défaut Février). Titre du formulaire « Demander votre session au trimestre ». Le bloc « À votre rythme » est une liste des phrases déjà publiées. Phrase de règlement conservée. Vérifié en production, bureau et mobile 390.

## Aperçu en direct — page Cours — 11 décembre
- [x] Le global `page-cours` a le même aperçu que les autres pages du site : ouvert par défaut, URL `/cours-de-mosaique/?apercu=page-cours`, mobile 390. La page publique écoute les messages Payload seulement avec `?apercu=page-cours`. Sans ce paramètre, le rendu publié reste le même. Vérifié en production : config sur le serveur, les deux URLs répondent 200, titre, photo, « Prochaine session : Février », « À votre rythme » et « Faire ma demande » visibles. Admin non ouvert.

## Galerie de la page Cours — 11 décembre
- [x] Le champ Galerie (`gallery`) s’affiche sous le bloc d’introduction, avant « À votre rythme ». Trois photos déjà en base (IMG_8316, IMG_8311, IMG_8312) visibles sur https://unica-mosaic.com/cours-de-mosaique/. Galerie vide : rien. La photo principale reste à gauche, avec son recadrage. Aucun média réécrit. Vérifié en production le 11 décembre, HTTP 200.

## Bouton de demande — 11 décembre
- [x] Sous la phrase de règlement, bouton jaune « Faire ma demande » vers `#demande`. Pas de nouvelle page, pas de réservation, pas de paiement. Photo, rose pastel et textes Payload inchangés. Vérifié en production, bureau 1440 et mobile 390 : le clic arrive sur « Demander votre session au trimestre ».

## Intro de la page Cours — 11 décembre
- [x] Encadré d’introduction : une seule pastille, la première session (février). Libellé « Prochaine session ». Mars et Avril restent proposés dans le formulaire. Titre « Demander votre session au trimestre ». Règlement inchangé. Vérifié en production le 11 décembre.
- [x] Bloc d’introduction seulement : espace sous la barre (40 px bureau, 24 px mobile), fond rose pastel `#F6D3E4`, textes bordeaux `#59003D`. Contrastes mesurés en production : 10,29:1 (titre, paragraphes, phrase de règlement), 12,34:1 (libellé des sessions), 14,07:1 (pastilles Février, Mars, Avril). Cormorant pour le titre et le libellé, Montserrat pour les textes. Phrase exacte « Le règlement s’effectue directement à l’atelier. » Photo à gauche au bureau, au-dessus du texte en 390 px, sans débordement. Formulaire inchangé. En production.

## Navigation
- [x] La barre reste montée entre les pages, sans rechargement complet, sans glissement et sans saut de scrollbar. Vérifié en production le 11 décembre : bureau 1440 et mobile 390, enchaînement accueil, ateliers, créations, privatisation, boutique, cours, contact. La barre garde 110 px / 84 px, sans translation.

## Corrections graphiques du 11 décembre
- [x] Calendrier d’accueil : la case et la carte prennent le ton Payload de l’atelier. Une date complète est seulement grisée. Deux ateliers le même jour gardent deux pastilles. Tesselles et flèches jaunes conservées. En production.
- [x] Le bloc Infos pratiques n’est plus affiché. Une vidéo Payload s’affiche seule ; sans vidéo, la colonne disparaît. Recolle garde sa vidéo déjà en ligne. En production.
- [x] Le sélecteur de fiche est une rangée de dates, plus un calendrier mensuel. Le bloc reprend le plum de la maquette, centré vers 1 050 px, sans la couleur de l’atelier. En production.

## Accueil
- [x] Quatre ateliers seulement, classés du plus grand nombre de dates au plus petit. Vérifié sur l’accueil : Pixel Kids, Recolle-toi Meuf, Dimanche Café Mosaïque, Ma croix.
- [x] La photo de la date choisie dans le calendrier est préchargée pour le mois affiché, à la taille de la carte, avec un fondu de 150 ms sur la couleur de l’atelier. Vérifié en production le 11 décembre, bureau et mobile 390 : la carte ne change pas de hauteur, l’image est déjà opaque 50 ms après le clic.

## Sélecteur de dates
- [x] La fiche atelier remplace la pile de cartes par un calendrier mensuel et une carte de la date choisie. La couleur vient du ton de l’atelier. Une date complète reste visible, marquée Complet, sans bouton de réservation. Vérifié sur Recolle, bureau et mobile.

## Doublons d’ateliers
- [x] Les fiches statiques Pixel Kids et Numéro de maison ne s’affichent plus dès que Payload a des ateliers. On garde les six ateliers créés par Marie, avec leurs dates et réservations. Vérifié sur la page Ateliers en production.

## Fiche Recolle — vidéo seule
- [x] La vidéo pratique n’est plus dans la carte rose. Dates, tarif et lieu de cette carte sont retirés quand une vidéo remplace le bloc. La première image s’affiche, puis la lecture démarre au défilement. Vérifié sur la fiche Recolle en production.

## Déploiement production du 11 décembre
- [x] Production sur le commit `c4704ce`, qui contient `40c0978` et le code déjà en ligne du 5 décembre. Migrations `20261210_220000_payment_settings` et `20261211_001000_workshop_pages` appliquées. Les 20 réservations sont intactes. Paiement intégral ouvert, acompte et paiement sur place fermés.
- [x] Sauvegarde hors VPS : `C:\Users\Marius\AppData\Local\unica-backups\unica-prod-20261210235031.tar.gz`. Sur le VPS : `/var/backups/unica-mosaic/20261210235031`.
- [x] E-mails : le domaine `unica-mosaic.com` est accepté par Resend. Expéditeur `atelier@unica-mosaic.com`, notification `unica.ateliermosaique@gmail.com`. Les deux modèles (confirmation client et notification atelier) ont été acceptés par Resend le 11 décembre, envoyés seulement à l’adresse de test, sans réservation ni paiement. La clé actuelle peut envoyer, pas consulter le statut. La réservation 20 (Tom Delvalée) n’a pas reçu ses e-mails : Resend avait répondu 403, domaine non vérifié. Les deux cases d’envoi sont restées décochées, donc un renvoi manuel n’enverra pas de doublon. Pas encore renvoyé.
- [x] E-mails de réservation : la ligne Lieu reprend le lieu de la session. S’il ne contient pas déjà l’adresse postale publiée « UNICA 8 Rue Jean Jaurès 59770 MARLY », elle est ajoutée à la suite. Les 19 sessions publiées ont déjà cette adresse (une variante d’orthographe sur la session 29 est conservée). Kits et demandes privées inchangés. Déployé le 11 décembre. Deux aperçus seulement vers l’adresse de test, acceptés par Resend. Aucun envoi à un client ni à Marie.
- [ ] Marie : publier la page Cours, choisir le paiement sur place, et valider les textes des fiches. L’acompte reste éteint.
- [x] Bon cadeau sur une réservation manuelle : montant en euros, stocké en centimes, déduit du total. 30 € sur 70 € laisse 40 € ; bon égal au total laisse 0 ; bon supérieur au total est refusé. Vérifié par le calcul, sans e-mail et sans réservation de production.
- [x] Bon cadeau visible à la création, en production le 11 décembre. Tableau de bord → Ajouter une réservation (En magasin) : après le choix de la date, champ « Bon cadeau, en euros ». Même champ sur la fiche Réservation. Colonne `gift_cents` ajoutée, défaut 0, réservations existantes non réécrites. Reste à payer = total − déjà payé − bon, jamais négatif. Le libellé est dans le JavaScript servi. Session admin non ouverte : pas de saisie réelle. Aucun e-mail.
- [x] Note privée à la création, en production le 11 décembre. Même formulaire « Inscrire un client », sous le bon cadeau : case « Note (facultatif) ». La fiche Réservation a le champ « Note ». Le suivi automatique reste dans « Suivi interne ». Colonne `staff_note`, vide pour les 21 réservations déjà en base. Absente des e-mails et du site public. Session admin non ouverte : pas de saisie réelle.
- [x] Note privée à la création, en production le 11 décembre. Même formulaire « Inscrire un client », sous le bon cadeau : case « Note (facultatif) ». La fiche Réservation a le champ « Note » (pense-bête). Le suivi automatique reste dans « Suivi interne ». Colonne `staff_note`, vide pour les 21 réservations déjà en base. Absente des e-mails et du site public. Session admin non ouverte : pas de saisie réelle.

## Retours du 10 décembre — avant la réunion du 11
- [x] Les trois branches sont réunies sur `integration/preproduction-marie`. Build Next réussi. Catalogue, réservations, Stripe simulé, e-mails simulés et limite vidéo 30 Mo vérifiés en local.
- [x] Une réservation payée sur place envoie la confirmation client et la notification de Marie dès l’enregistrement, sans dire que le paiement est déjà encaissé. Un second passage ne renvoie pas.
- [x] Toutes les fiches lisent le bloc pratique depuis Payload. Recolle-toi meuf, en base locale, masque le texte et montre la vidéo déjà en ligne. Ma croix garde le bloc texte.
- [x] La page Cours se prépare dans Payload et n’affiche aucun tarif tant qu’elle n’est pas publiée.
- [x] Préproduction écartée. Production déployée le 11 décembre, voir la section du haut. Le port 22 répond.
- [x] E-mails de réservation : le client part même si l’adresse de Marie manque ; Marie est notifiée à part. Le message cite la référence, le lieu, le total, le payé, le solde et, pour Marie, les coordonnées et le lien du back-office. Un refus temporaire de Resend est retenté trois fois. Un webhook déjà traité ne renvoie pas un message accepté. Les cases « envoyé » et la note interne montrent l’échec. Le bouton de renvoi existant reste le renvoi manuel. Vérifié par `npm run verify:mail-resend`, sans appel réel à Resend et sans message à un client.
- [x] Les nouvelles réservations en ligne règlent l’intégralité. L’acompte n’est proposé que si « Proposer un acompte » est coché dans Réglages des réservations. Le paiement sur place est préparé et éteint par défaut. Les anciennes réservations avec acompte ne sont pas réécrites. Vérifié en local : catalogue, réservations, Stripe simulé (acompte refusé, intégralité acceptée). Migration appliquée seulement sur `unica_mosaic_local`. Aucun déploiement.
- [x] La fiche Recolle-toi meuf peut remplacer le bloc « Infos pratiques » par la vidéo déjà fournie. « Préparer ma demande » explique qu’aucune date n’est ouverte. L’agenda de la page Ateliers se filtre par atelier et par mois. La page Cours est au menu, sans tarif inventé. Le calendrier en tesselles de l’accueil n’est pas modifié.
- [x] Champs d’administration plus explicites pour les tarifs, les dates et les modes de règlement. Aucun déploiement production tant que ce n’est pas demandé.

## 1. Première version
- [x] Dépôt relié à GitHub ; base Astro, composants et contenu centralisé.
- [x] Accueil avec « L’art de recoller les morceaux », univers, créations et ateliers.
- [x] Palette de la charte, logos SVG et Montserrat hébergée localement.
- [x] Catalogue ateliers et quatre fiches : Recolle-toi meuf, Pixel Kids, Ma croix mes couleurs, Numéro de maison.
- [x] Galerie : six créations, filtres et agrandissement.
- [x] Contact : choix atelier prérempli, champs validés, brouillon copiable et téléchargeable.
- [x] Page 404, menu mobile, focus visible, lien d'évitement et mouvement réduit.
- [x] Onze photos en trois tailles WebP ; manifeste de provenance et originaux préservés.
- [x] Build de neuf pages réussi.
- [x] Contrôle navigateur en 320, 768 et 1440 px ; menu et parcours mobile en 390 px.
- [x] Filtre, visionneuse, préremplissage, copie et téléchargement du brouillon testés.
- [x] Contrôle final des liens et fichiers du build.

## 1b. Socle Next.js + Payload — lot 1
- [x] Commit local sur `main` : `Conserver la version Astro de référence avant le portage`. Tag local `reference-astro`. Branche `portage-next-payload`. Aucun push.
- [x] Node.js 24.22.2 installé à côté du Node système 24.19.0, sans le remplacer.
- [x] PostgreSQL local dédié, base `unica_mosaic_local` sur 127.0.0.1:5433. Aucune base existante ni le VPS modifié.
- [x] Next.js 16.4.5 et Payload 3.93.0 dans `web/`. Les sources Astro restent à la racine.
- [x] Comptes administrateur et éditeur, droits séparés, médias avec texte alternatif obligatoire.
- [x] Secrets uniquement dans `web/.env`, ignoré par Git.
- [x] Pages portées : accueil, ateliers, fiches, réalisations, contact en brouillon, 404. noindex conservé.
- [x] Build Next, build Astro et vérifications locales réussis. Contrôle navigateur en 1440, 768 et 390 px.
- [x] Assets de `public/` synchronisés vers `web/public` à chaque dev, build et start. La copie n'est pas versionnée. Installation propre `npm ci` vérifiée.
- [x] `web/.env.example` ne contient aucun secret. Le script administrateur refuse `NODE_ENV=production`.
- [x] Démarrage Node 24.22.2, PostgreSQL local et application documenté dans `docs/DEVELOPPEMENT.md`.
- [x] Agenda public des sessions publiées. Aucune réservation ni paiement.

## 1c. Catalogue des ateliers — lot 2
- [x] Collections Payload Ateliers et Sessions, avec brouillon et publication.
- [x] Tarif non négatif, acompte entre zéro et le tarif, fin de session après le début.
- [x] Publication d’un atelier refusée tant que le tarif et l’acompte ne sont pas des nombres.
- [x] Marie, via un compte éditeur, peut créer et modifier ; la suppression reste réservée à l’administrateur. Les visiteurs ne peuvent pas écrire.
- [x] Migrations PostgreSQL appliquées sur `unica_mosaic_local`. Aucun tarif, aucune date et aucune capacité inventés.
- [x] Le site public reprend les ateliers publiés et conserve le catalogue statique en secours. L’agenda reste vide sans session confirmée.
- [x] Build Next et vérifications réussis. Contrôle visuel en 1440, 768 et 390 px. Administration en français contrôlée.
- [ ] Paiement et Stripe : non commencés.

## 1d. Calendrier dynamique — lot 3
- [x] Une session ne peut pas être publiée si la capacité est absente, nulle, négative ou non entière. Un brouillon peut rester sans capacité.
- [x] Les quatre ateliers existants sont préparés en brouillons Payload, sans tarif, sans date et sans écrasement. Publier une fiche ne retire pas les autres.
- [x] Calendrier sur l’accueil : mois, jours identifiables, sélection, horaires, tarif, photo, description et capacité. Journée sans atelier et état vide contrôlés.
- [x] Contrôle visuel en 1440, 768 et 390 px, avec des sessions temporaires ensuite supprimées. Aucune place restante ni bouton de réservation.
- [x] Build Next et vérifications réussis après retrait des données de contrôle. Aucune session ni média de test en base.

## 1e. Préproduction — 6 novembre 2026
- [x] Commit `2128621` vérifié localement, puis garde de base adapté : locale sur le port 5433, préproduction seulement sur `127.0.0.1:5432/unica_mosaic_preview`.
- [x] Préproduction en ligne sur `https://unica-preview.versatech-dev.fr`, HTTPS Let’s Encrypt, accès protégé, service `unica-mosaic-preview` sur `127.0.0.1:3028`.
- [x] Base dédiée, quatre brouillons sans tarif ni date, aucune session ni média. Les autres sites du VPS répondent comme avant.
- [ ] Paiement et Stripe : non commencés.

## 1f. Réservations et disponibilités — lot 4A
- [x] Branche `feature/reservations`. Collection Payload Réservations (session, identité, participants, statuts, origine, montants, dates, report prévu).
- [x] Statuts : en attente, retenue temporaire, confirmée, expirée, annulée. Aucun paiement réel ; le montant payé reste à 0 tant qu’il n’est pas saisi.
- [x] Places restantes calculées depuis les confirmées et les retenues actives. Déclencheurs PostgreSQL anti-survente (`FOR UPDATE`) et resynchronisation de l’état de session.
- [x] Admin : inscription manuelle, annulation, places restantes en lecture seule, note et session de report. Éditeur OK ; suppression réservée à l’admin ; visiteur refusé.
- [x] Calendrier branché sur les places réelles. Pas de bouton de réservation public. Design inchangé.
- [x] Migrations appliquées sur `unica_mosaic_local` sans réinitialisation. Tests isolés nettoyés (`verify-reservations`). Build Next et `npm run verify` réussis.
- [x] Validation bout-en-bout (capacité 8, SQL, course, statuts, droits) et commit local `b7a2872` sur `feature/reservations`. Aucun push ni déploiement.

## 1g. Parcours public + Stripe Checkout — lot 4B
- [x] Parcours `/reserver` : session, participants, identité, acompte ou intégralité, récapitulatif serveur, Checkout hébergé (carte, EUR, 30 min).
- [x] Retenues alignées sur Checkout 30 min ; réconciliation Stripe avant libération ; webhook signé (`completed`, `expired`, async) idempotent.
- [x] Admin : mode/statut de paiement, montants, références Stripe ; inscriptions manuelles non marquées payées sans encaissement.
- [x] E-mails préparés sans faux succès tant que SMTP/Resend n’est pas branché.
- [x] Build Next et `npm run verify` (dont `verify-stripe-booking`) réussis en local. Checkout réel Stripe test non rejoué ici : clé `sk_test_` absente de l’environnement.
- [ ] Brancher le compte Stripe test de Marie (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `stripe listen`).
- [ ] Commit / push / déploiement du lot 4B : en attente de validation.

## 1h. Refonte éditoriale — lot A
- [x] État Git conservé et point de sauvegarde local `backup/pre-unica-home-20261109-104155` créé avant intervention. Aucun push ni déploiement.
- [x] Intro non bloquante issue d'une vraie vidéo fournie : 3,8 s, muette, affiche WebP, bouton « Passer l’intro », Échap, une fois par session et désactivation avec mouvement réduit.
- [x] Nouveau hero sans collage de tesselles ni rond jaune : photo de geste, logo officiel, pinces et signature « L’esprit de la tradition » issus de la charte.
- [x] Carte « Réalisations » renommée « Créations sur mesure » et textes trop petits agrandis.
- [x] Page Créations sur mesure simplifiée, sans filtres, avec les six réalisations déjà qualifiées et sans contenu inventé.
- [x] Build Next réussi ; contrôle navigateur desktop/mobile, passage de l’intro, menu mobile, galerie et absence d’erreur console vérifiés.
- [ ] Identifier avec Marie la photo exacte correspondant à la « tapisserie UNICA » avant de la nommer ou de la mettre en avant.
- [ ] Lot suivant : vidéo en tête et carrousel sur les fiches ateliers ; cartes cadeaux sans faux commerce.

## 1i. Accueil V2 — corrections graphiques (9 nov. 2026)
- [x] Branche `feature/reservations` conservée ; stash `backup/pre-unica-home-20261109-104155` intact ; aucun commit / push / déploiement ; Stripe et réservations inchangés.
- [x] Intro : logo officiel rose/prune (`/images/logo-unica-h.svg`), séquence continue ~5,53 s depuis `IMG_8045.mov` (sans ralentissement), skip / Échap / session / `prefers-reduced-motion` conservés.
- [x] Hero épuré : surtitre et paragraphe retirés ; titre + CTA + photo conservés ; composition charte (motif d’outils p.19, formes irrégulières, marteau / pinces officiels).
- [x] Bandeau Tradition centré sur le SVG officiel ; texte « L’énergie d’aujourd’hui » retiré ; cartouche jaune studio retiré.
- [x] Paragraphe calendrier « Seules les sessions… » retiré ; calendrier fonctionnel inchangé.
- [x] Build Next réussi. Contrôle 1440 / 768 / 390 : pas de débordement horizontal.
- [x] `verify-catalog`, `verify-reservations`, `verify-stripe-booking` OK.
- [ ] `npm run verify` (verify.mjs) échoue encore sur l’assertion Lot 3 « La fiche atelier promet une réservation » / absence de « Réserver » — attendu tant que le lot 4B public est présent ; Stripe non modifié pour forcer le passage.
- [x] Page Créations : fond aligné sur le rosé navbar (`--cream`), bordure d’en-tête retirée pour supprimer la démarcation.
- [ ] Enrichir la galerie Créations avec davantage de photos (fonds locaux `Assets-Classes` disponibles ; sélection et textes à valider avec Marie).

## 1j. Correction visuelle ciblée V3 (9 nov. 2026)
- [x] Hero nettoyé : panneau rose, outils flottants, motifs d’outils et légende superposée retirés ; photo, titre et CTA conservés dans une composition sobre.
- [x] Texte « La mosaïque sort du cadre… » supprimé des deux frontends.
- [x] Page « Créations sur mesure » réduite à la galerie et sa visionneuse, sur le motif multicolore UNICA officiel optimisé pour le web.
- [x] Bandeau Tradition conservé avec le SVG officiel, sans décor d’outils répété.
- [x] Build Next réussi ; contrôles 1440 / 390 sans débordement, six vraies photos présentes et visionneuse fonctionnelle.

## 1k. Galerie photo et hero V4 (9 nov. 2026)
- [x] Page Réalisations passée sur fond uni : mur photo en trois colonnes égales, hauteurs originales conservées, sans titres, catégories ni flèches jaunes.
- [x] Visionneuse conservée sans légende visible.
- [x] Hero d’accueil compacté : image moins imposante, grille rééquilibrée, vide vertical réduit à gauche.
- [x] Build Next réussi ; contrôles 1440 / 390 sans débordement, galerie 3/2/1 colonnes selon la largeur et visionneuse conservée.

## 1l. Accueil V5 — continuité hero / entrées (9 nov. 2026)
- [x] Grand bandeau Tradition rose retiré de l’accueil.
- [x] Trois cartes d’entrée remontées directement sous le hero, avec léger chevauchement, ombre discrète et décalage central sur ordinateur.
- [x] Taille du texte du CTA mobile augmentée.
- [x] Build Next réussi ; contrôles 1440 / 390 sans débordement, trois cartes présentes et CTA mobile à 12 px.

## 1f. Branche graphique sécurisée — 9 novembre 2026
- [x] Accueil final, introduction vidéo réelle de 5,53 s, hero compact et trois cartes d’entrée vérifiés sur `feature/unica-visuel`.
- [x] Page Réalisations réduite à une galerie de 11 vraies photos, en trois colonnes sur ordinateur et une colonne sur téléphone, sur le même fond que la navigation.
- [x] Code de réservation retiré de cette branche graphique ; build Next et contrôles navigateur réussis.
- [x] Aucun déploiement ni accès aux données PostgreSQL.

## 1m. Audit mobile-first et correction P1 — 18 novembre 2026
- [x] Audit navigateur réel à 360, 390, 430 et 768 px : accueil, ateliers, quatre fiches, réalisations, contact et `/reserver`.
- [x] Textes courants mobiles remontés à 16 px ; libellés secondaires, formulaire, FAQ et informations d’atelier agrandis.
- [x] Cibles tactiles du fil d’Ariane, des CTA et du pied de page portées à 44 px minimum.
- [x] Calendrier élargi sur téléphone : sept colonnes conservées et jours d’au moins 44 × 48 px à 360/390/430 px.
- [x] Aucun débordement horizontal constaté après correction ; contrôle visuel du contact, des fiches et du calendrier réussi.
- [x] Build Next réussi ; vérifications catalogue, réservations et Stripe réussies.
- [x] Suite `npm run verify` repassée après correction de l’assertion sur le titre de carte avec saut de ligne.
- [x] Mise en page mobile de la réservation ajustée et build réussi. Paiement Stripe de test et envoi réel de la confirmation restent à vérifier avec les services configurés.
- [x] Trois issues mobiles créées sur GitHub : #8 lisibilité/ergonomie, #9 accueil/décor, #10 médias/pages secondaires.

Passe mobile ciblée : alignement des flèches de mois et masquage des décors du hero, des CTA, des cartes ateliers et du calendrier.

Suivi mobile : masquer l’ornement des trois cartes d’accueil, rétablir les tesselles des cases hors mois et remettre une marge intérieure au calendrier.

Passe accueil : flèches des ateliers agrandies, espace réservé à la flèche des cartes Univers, marges mobiles harmonisées et pinces du hero rétablies.

Calendrier : cinq sessions de démonstration dans la base locale, dont trois rattachées aux fiches d’origine. Le script `web/scripts/seed-calendar-demo.ts` vérifie dates, capacité, places restantes, tarifs et calcul de l’acompte ou du paiement intégral.
Les cartes du calendrier permettent de choisir le paiement avant d’ouvrir la réservation.
L’accueil montre les quatre premiers ateliers, le catalogue complet reste accessible par « Tous les ateliers ».

Catalogue et fiches : accès direct aux dates, tarif et durée sur les cartes, présentation de l’atelier avant son média sur téléphone. Le titre du calendrier reprend la marge des autres sections de l’accueil.

Réalisations et contact : titre et navigation dans la visionneuse, lien vers un projet sur mesure, champs dédiés aux ateliers privés dans le brouillon.

Galerie Payload : collection Réalisations, photos et textes alternatifs repris des médias, ordre et publication. Import des œuvres historiques vérifiable en local. Validation du compte de Marie et reprise sur la préproduction à planifier.

Parcours éditorial : infos structurées sur les fiches et présentation de Marie. Le formulaire privé peut utiliser Resend une fois l’expéditeur, le destinataire et la clé configurés. Portrait, avis et réseaux restent à valider avec Marie.

Suite audit visuel : intro ignorée sur les ancres, actions adaptées à la disponibilité de Stripe, formulaire remonté, vignettes Payload redimensionnées et corrections mobile/tablette.

## 2. Validation avec Marie — prochain lot
- [ ] Valider le rendu réel sur ordinateur et téléphone.
- [ ] Valider les textes et titres de galerie, actuellement des propositions éditoriales.
- [ ] Obtenir Arsenica avec licence web ; Cormorant Garamond est provisoire.
- [ ] Confirmer e-mail, téléphone, adresse, horaires et réseaux sociaux.
- [ ] Confirmer Pixel Kids / Mosaic Kids et la distinction ateliers/kits.
- [ ] Pour chaque atelier : tarif, durée, âge, accompagnement, capacité, matériel, lieu, dates et conditions.
- [ ] Recevoir une photo dédiée Numéro de maison ; la photo actuelle illustre seulement le geste.
- [ ] Valider l'utilisation du reportage anniversaire pour illustrer les ateliers.
- [ ] Confirmer les autorisations de publication des photos de personnes, notamment des enfants.
- [ ] Compléter noms, dimensions, matières et contexte des réalisations ; valider les références de marques visibles.
- [ ] Compléter la présentation de Marie avec son histoire validée.

## 3. Contact et réservation
- [ ] Configurer la vraie adresse de réception et le service d'envoi serveur.
- [ ] Ajouter anti-spam, validation serveur, limites de débit et états d'erreur.
- [ ] Tester envoi/réception de bout en bout ; aucun succès fictif.
- [ ] Choisir avec Marie l'outil de réservation et la gestion des disponibilités/places.
- [ ] Ajouter calendrier, confirmations, annulations et paiement si prévu.
- [ ] Tester places épuisées, double réservation, paiement échoué et remboursements.

## 4. Boutique, kits et contenus complémentaires

Catalogue Mosaic Kids : collection Kits dans Payload, brouillons, pages boutique et fiches, prix et stock. Mise en vente et contenus réels à valider avec Marie.
Démo locale : un seul kit Pixel Kids. Les autres exemples restent en brouillon.
Administration Marie : tableau de bord par tâche, groupes Ateliers et inscriptions, Galerie et Boutique, et tarifs visibles dans la liste des ateliers.
Thème de l’administration : logo UNICA, palette crème et prune, actions roses, états colorés et raccourci d’ajout d’une date.
- [ ] Valider le périmètre marchand prévu au devis.
- [ ] Obtenir catalogue, prix, photos, variantes, stocks et contenu des kits.
- [ ] Créer catégories et fiches produit ; panier/commande si vente en ligne retenue.
- [ ] Définir livraison, retrait, frais, retours et moyens de paiement.
- [ ] Tester commandes, e-mails et gestion administrative.
- [ ] Ajouter des témoignages réels approuvés.
- [ ] Choisir les vidéos, préparer compression, affiches et sous-titres utiles.

## 5. Qualité et lancement
- [ ] Confirmer domaine, hébergement, comptes et accès.
- [ ] Compléter mentions légales, confidentialité et conditions commerciales adaptées.
- [ ] Définir conservation des messages et consentements ; cookies si services non essentiels.
- [ ] Configurer URL publique, canonicals, sitemap, Open Graph absolu et données structurées exactes.
- [ ] Retirer noindex et Disallow uniquement au lancement validé.
- [ ] Audit complet contraste, clavier, lecteur d'écran et zoom 200 %.
- [ ] Tester iOS/Android et Safari, Firefox, Edge/Chrome.
- [ ] Mesurer la performance avec les contenus finaux.
- [ ] Ajouter intégration continue (build et vérifications).
- [ ] Revue finale, commit et push de la version validée.
- [ ] Déployer et vérifier HTTPS, redirections, 404, formulaires, sauvegardes.
- [ ] Préparer un guide de mise à jour pour Marie.

## Journal
- 4 décembre 2026 : le serveur de Marie accepte uniquement la base `unica_mosaic` sur `127.0.0.1:5432` quand `UNICA_RUNTIME=production`. `npm run check:reception` liste les clés Stripe, Resend et Payload manquantes sans les afficher. Le paiement d’un kit reste fermé tant que son webhook manque. `noindex` conservé. Aucun déploiement.
- 1 décembre 2026 : version `596857b` déployée sur la préproduction UNICA. Migration du nom d’utilisateur appliquée, accueil accessible directement, noindex conservé et connexion Payload vérifiée après renouvellement du mot de passe admin. Stripe de test reste à configurer.
- 1 décembre 2026 : bouton Réserver depuis le calendrier, l’agenda et la fiche. Quantité, acompte et paiement intégral vérifiés dans le navigateur, création Checkout simulée et capacité contrôlée par les tests. Paiement Stripe hébergé à vérifier lorsque la clé de test et le secret webhook seront configurés.
- 1 décembre 2026 : tableau de bord en widgets, jauge des places de la prochaine date et menu rose translucide replié à l’ouverture. Contrôle navigateur sur ordinateur et à 390 px, y compris retour depuis Ateliers.
- 1 décembre 2026 : raccourci Tableau de bord en haut du menu de l’administration, retour depuis la rubrique Ateliers vérifié dans le navigateur.
- 1 décembre 2026 : aperçu en direct des pages éditoriales, tableau de bord dates/réservations/paiements, fiches clients, mode magasin en trois actions et cartes d’activité compactes. Démonstration isolée en local avant validation.
- 30 novembre 2026 : thème clair UNICA appliqué à tout Payload, y compris avec une préférence sombre enregistrée. Menu, tableau de bord et formulaire Accueil vérifiés en local.
- 30 novembre 2026 : back-office par page, textes et médias éditables, blocs complémentaires et mode magasin pour les dates, réservations manuelles et stocks. Migration locale, build, verify, contrôles HTTP authentifiés et tests de concurrence réussis.
- 9 novembre 2026 : l’introduction vidéo se rejoue à chaque chargement ou actualisation de l’accueil. Elle ne revient pas pendant une navigation interne. Durée 5,53 s, bouton « Passer l’intro », Échap, fondu et mouvement réduit conservés. Contrôle local : F5 relance la vidéo, le retour depuis les ateliers ne la relance pas.
- 9 novembre 2026 : préproduction `unica-preview.versatech-dev.fr` mise à jour avec le commit `ac5b570` de `feature/reservations`. Service actif, accès protégé, noindex conservé, Stripe non configuré. Aucune session ni réservation en base, comme avant.
- 9 novembre 2026 : flèches des trois cartes d’accueil réduites d’environ 27 %, titres augmentés d’environ 15 %. Sur les cartes ateliers, flèche du rond réduite, titre et surtitre un peu plus grands. Nom affiché corrigé en « Recolle-toi meuf », slugs inchangés. Contrôle 1440 et 390 px. Build Next réussi.
- 9 novembre 2026 : les tesselles décoratives de l’accueil sont remplacées par deux petites pinces issues des assets officiels. Les photos du hero, des univers, des cartes ateliers et du studio alternent désormais avec des rythmes décalés pour éviter un changement simultané. Chaque fiche atelier affiche une vidéo locale adaptée avec poster et contrôles, sans modification de Payload ni des réservations. Contrôle visuel ordinateur et mobile 390 px ; build Next réussi.
- 9 novembre 2026 : cartes d’entrée alignées. Titre « Créations sur mesure » sur deux lignes, un peu plus petit ; flèches un peu plus grandes. Quatre tesselles de la charte autour de la photo d’accueil. Contrôle en 1440, 1100 et 390 px, sans débordement.
- 6 novembre 2026 : sauvegarde pour changement d’ordinateur. Guide `docs/INSTALLATION_NOUVEAU_PC.md`. Build Astro, `npm run verify` Astro, synchronisation des 49 assets et build Next réussis. `web/.env` est absent : migrations, ateliers, compte admin et `verify` Next non rejoués. Commit sur `portage-next-payload` seulement. Aucun déploiement.
- 6 novembre 2026 : logo de navigation recomposé à l’horizontale à partir des tracés officiels, pictogramme à gauche et UNICA à droite, sans redessin. Le footer reprend le même fichier sur pastille crème. Les tesselles du hero sont réduites à trois bandes jointives, en partie derrière les photos. L’indicateur « 1 Issue » venait de l’appel Payload sans `web/.env` ; la page publique n’appelle plus Payload tant que le secret et l’adresse de base sont absents, et conserve le catalogue statique. Contrôle en 1440 et 390 px, sans débordement. Build Astro et `npm run verify` réussis. Aucun commit ni déploiement.
- 6 novembre 2026 : logo officiel intégré tel quel (SVG navbar, footer sur pastille crème, pictogramme en favicon et métadonnées). Les tesselles du hero sont regroupées en bandes SVG jointives autour des deux photos. Grandes surfaces passées du crème #FCF4F1 au crème rosé #F4E2DA ; ateliers et panneau de contact en rose poudré #F6D4DF. Rose #F00087 et violet #59003D inchangés. Flèches et astérisques déjà en SVG. Contrôle visuel en 1440, 768 et 390 px, sans débordement horizontal. Build Astro, `npm run verify` Astro et build Next réussis. Le `verify` Next n’a pas été relancé : `web/.env` est absent. Aucun commit, aucun push, aucune mise en préproduction.
- 6 novembre 2026 : tesselles du hero reprises sur le logo « Unica news.ai ». Quatre tracés réels (tuile principale, contour concave, coin en coin, facette) dans `public/tesserae/`, colorés par la charte. Découpes photo anguleuses, rond « Chaque pièce est unique » inchangé, trois cartes inchangées. Contrôle visuel en 1440, 768 et 390 px. Build Astro et `npm run verify` réussis. Build Next réussi. Le `verify` Next des pages publiques passe ; l’API Payload, l’admin et le catalogue n’ont pas pu être rejoués ici : `web/.env` et PostgreSQL local sont absents. Aucun commit ni push.
- 6 novembre 2026 : accueil resserré. Navbar sans filet sur l’accueil seulement, hero plus compact, trois entrées Réalisations / Ateliers / Mosaic Kids, ruban violet déplacé sous les cartes. « Mosaic Kids » mène à l’atelier Pixel Kids, le nom reste à confirmer.
- 6 novembre 2026 : flèche des pastilles jaunes recentrée. Le glyphe ↗ de Montserrat est masqué ; un tracé SVG géométrique le remplace dans tous les ronds (univers, cartes ateliers, galerie).
- 6 novembre 2026 : la variante géométrique du collage et des cartes a été retirée. Retour à la composition précédente : trois cartes de même famille, rond « Chaque pièce est unique » rétabli. Trois petits éclats ajoutés au contact des photos du hero. Mosaic Kids mène toujours à l’atelier Pixel Kids.
- 6 novembre 2026 : copie de sauvegarde de la version Astro, hors du dossier de travail, 102 fichiers, sans node_modules, dist ni .astro. Aucun commit ni push effectué.
- 6 novembre 2026 : version Astro commitée localement (`f59469a`), taguée `reference-astro`, puis branche `portage-next-payload`. Socle Next.js 16.4.5, Payload 3.93.0 et PostgreSQL `unica_mosaic_local`. Pages existantes portées dans `web/`. Builds et vérifications réussis. Aucun push.
- 6 novembre 2026 : finalisation du lot 1. Synchronisation reproductible des assets, exemple d'environnement sans secret, création d'administrateur refusée en production. `npm ci`, builds et vérifications relancés.
- 6 novembre 2026 : lot 2 commité localement sur `portage-next-payload`. Collections Ateliers et Sessions, migrations PostgreSQL, agenda public vide tant qu’aucune session n’est publiée. Aucun push.
- 6 novembre 2026 : lot 3. Calendrier de l’accueil branché sur les sessions publiées. Capacité entière exigée pour publier. Quatre fiches préparées en brouillon. Les sessions de contrôle et leur photo ont été supprimées. Aucune place restante affichée. Aucun push.
- 6 novembre 2026 : audit de préproduction interrompu avant toute installation. Le VPS n’a pas été modifié. Le sous-domaine proposé n’a pas d’enregistrement DNS.
- 6 novembre 2026 : préproduction installée sur `unica-preview.versatech-dev.fr`. Service, base et compte séparés de Maro Créa et de VersaTech OS. Aucun push.
- 6 novembre 2026 : la photo du hero n’apparaît plus deux fois. La petite copie, bougie comprise, a été retirée. Le grand visuel léopard et le blason restent. Vérifié en local, puis repris sur la préproduction.
- 6 novembre 2026 : la bougie est replacée devant le blason. Le grand visuel léopard ne la reprend plus. Vérifié en local sur ordinateur et téléphone, puis repris en préproduction.
- 6 novembre 2026 : la bougie devant le blason est retirée. La photo de droite passe devant le blason, sur ordinateur et téléphone, puis en préproduction.
- 6 novembre 2026 : les flèches et les astérisques décoratifs sont des tracés SVG, pour éviter les emojis colorés d’iOS. Contrôlé en local à 1440, 768 et 390 px, puis repris en préproduction. Safari iOS n’a pas été ouvert ici.
- 6 novembre 2026 : les icônes SVG sont réduites. Flèches de bouton à 13 px, flèches de carte à 16 px, astérisque plus petit. Vérifié sur l’accueil local, puis repris en préproduction.
- 6 novembre 2026 : accueil rapproché de la maquette avec le pack Tesselles V2. Quatre groupes autour du blason et du léopard, un accent par carte, deux groupes seulement sur mobile. Découpes photo anguleuses. Logo, titre, bouton et tampon jaune inchangés. Aucune tesselle V1. Contrôle en 1440, 768 et 390 px, sans débordement horizontal. Build Next et build Astro réussis. `verify` Astro réussi. Le `verify` Next s’arrête sur l’API Payload : PostgreSQL local 127.0.0.1:5433 est arrêté. Aucun commit, aucun push, aucun déploiement.
- 6 novembre 2026 : hero et trois cartes reconstruits comme une composition SVG. Photos découpées par clipPath, joints crème entre les formes, tesselles dans les joints. Version mobile séparée pour le hero. Titre, bouton, logo et tampon jaune inchangés. Contrôle en 1440, 768 et 390 px, sans débordement. Build Next et build Astro réussis, `verify` Astro réussi. Aucun commit, aucun push, aucun déploiement.
- 6 novembre 2026 : la composition épouse la maquette. Fenêtres arrondies sur le blason, les mains, la bougie, le léopard et la sculpture d’écrous, tesselles dans les joints. Cartes en chevrons prune, rose et rose pâle. Titre, bouton, logo et tampon jaune inchangés. Contrôle en 1440, 768, 390 et 360 px, sans débordement, titres dans la pastille. Build Next, build Astro et `verify` Astro réussis. Aucun commit, aucun push, aucun déploiement.
- 8 novembre 2026 : lot 4B développé sur `feature/reservations` (Checkout, webhooks, parcours public). Build et verify OK sans clé Stripe test. Aucun commit 4B.
- 8 novembre 2026 : lot 4A commité localement (`b7a2872`) sur `feature/reservations`. Aucun push ni déploiement.
- 8 novembre 2026 : lot 4A sur `feature/reservations`. Moteur de réservation Payload + PostgreSQL, places restantes réelles, admin manuel, calendrier connecté, sans Stripe ni réservation publique. Build et `verify` OK. Aucun commit, push ni déploiement.
- 8 novembre 2026 : états du calendrier repris sur `main` et en préproduction. Service actif, page d’accueil en 200.
- 8 novembre 2026 : états du calendrier. Aujourd’hui contour jaune, sélection rose poudré et filet prune, atelier disponible en fuchsia avec point jaune, jour complet distinct. Uniquement d’après les sessions Payload. Contrôle 1440, 768 et 390 px. Build Next, test des états, build Astro et `verify` réussis.
- 8 novembre 2026 : polish du calendrier. Fond du bloc un peu plus clair, filet rose très léger et ombre douce. Cases blanches un peu mieux séparées. Jour sélectionné avec contour jaune plus net. Contrôle en 1440 et 390 px. Aucun commit, aucun push, aucun déploiement.
- 8 novembre 2026 : commit `a78ea11` poussé, puis repris en préproduction sur `unica-preview.versatech-dev.fr`. Service `unica-mosaic-preview` actif, page d’accueil en 200.
- 7 novembre 2026 : les trois cartes de l’accueil ont la même taille. Ateliers n’est plus la colonne étroite du milieu. Contrôle en 1440 et 390 px : 430×212 px puis 350×173 px, sans débordement.
- 6 novembre 2026 : cases vides du calendrier en huit tesselles pâles, dans un ordre fixe. Jour sélectionné avec contour jaune et ombre légère. Flèches recentrées, grille un peu plus aérée. Jours chiffrés, sessions et sélection inchangés. Contrôle en 1440 et 390 px, sans débordement. Build Next réussi. Aucun commit, aucun déploiement.
- 6 novembre 2026 : finition du hero conservé. Les trois cartes reprennent le format panoramique, avec un joint crème fin et une tesselle dans la frontière. Les tesselles roses suivent le contour gauche du blason. L’espace sous le hero est resserré, sans chevauchement. Contrôle en 1440, 768 et 390 px, sans débordement. Build Next, build Astro et `verify` Astro réussis. Aucun commit, aucun push, aucun déploiement.
- 6 novembre 2026 : cadrage des deux fenêtres du hero. La photo du haut montre la mosaïque en cours, et le blason laisse un mince bord au-dessus des lettres. Le reste de la composition est inchangé. Contrôle en 1440 et 390 px, sans débordement. Build Next, build Astro et `verify` Astro réussis. Aucun commit, aucun push, aucun déploiement.
- 6 novembre 2026 : hero et cartes retracés sur les contours de la maquette, dans un même repère. Joints crème issus des frontières réelles, tampon jaune entouré d’un anneau crème, deux petites tesselles à gauche du bouton. Cartes à séparation organique, plus en chevron symétrique. Même collage à 1440, 768 et 390 px, sans débordement. La version précédente est conservée dans `tmp/geometry-backup`. Build Next, build Astro et `verify` Astro réussis. Aucun commit, aucun push, aucun déploiement.

## Décisions de cette version
- La branche `portage-next-payload` est publiée sur GitHub. Le site reste en noindex. Aucun déploiement VPS depuis cette sauvegarde.
- Astro statique pour la présentation ; aucun compte client ni paiement ajouté.
- Le portage validé vit sur `portage-next-payload` : une application Next.js + Payload 3 + PostgreSQL. La référence visuelle reste le tag `reference-astro`.
- Rose #F00087, violet #59003D. Le crème des grandes surfaces est #F4E2DA, parti de #FCF4F1. Les ateliers et le panneau de contact utilisent le rose poudré #F6D4DF. Rose clair selon RVB ; jaune de la campagne Recolle-toi meuf et des maquettes.
- La charte répète le code violet sur deux autres couleurs : utiliser les valeurs RVB et les exports.
- Aucun âge, tarif, durée, date ou témoignage inventé à partir des maquettes.
- Un atelier publié dans Payload remplace la fiche statique du même slug. Sans atelier publié, le catalogue statique reste affiché. Une session n’apparaît que si elle est publiée, à venir et non annulée.
- Les places restantes du calendrier se calculent depuis les réservations confirmées et les retenues actives. Aucun bouton de réservation public tant que Stripe n’est pas en place.
- Images réelles fournies ; aucune image générée présentée comme réalisation.
- Le contact prépare un brouillon local et ne transmet rien par défaut.

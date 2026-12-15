# Hotfix réservations et paiement

Branche `hotfix/reservations-paiement`. Le code utile est celui de la production (`9ffa696`) plus ce correctif. `e71fcaf` (mails de confirmation manuelle) est sur `origin/main`, pas sur le VPS. Il n’est pas dans le code livré par cette branche : le déployer ici élargirait le hotfix. Aucun déploiement, aucune réservation de production modifiée, aucun e-mail, aucun webhook rejoué.

L’historique de la branche contient encore `e71fcaf`, parce qu’elle a d’abord été ouverte sur `origin/main`. Le commit de tête retire ce code. Déployer la tête sur une production restée à `9ffa696`. Ne pas merger cette branche dans `main` : ce merge retirerait le correctif de mails déjà présent sur `main`.

## Failles

- Les deux endpoints Stripe live sont enregistrés sans slash final : `/api/stripe/webhook` (`we_1UjExfKReb5uY4GDSsTtkESj`) et `/api/stripe/product-webhook` (`we_1UjF0CKReb5uY4GDDIe8wp1r`). `trailingSlash: true` répond 308 vers l’URL avec slash. Stripe ne compte pas ce 308 comme un succès. Les `checkout.session` depuis le 9 décembre restent avec `pending_webhooks=2`. La signature n’est jamais vérifiée. `stripe_webhook_events` est vide. Les réservations 20, 23, 24, 25, 28 et 32 ont été confirmées par la page de retour, pas par le webhook.
- Confirmer la retenue qui vient de remplir la séance (réservation 26, PIXEL KIDS) est refusé : le déclencheur marque la séance complète, puis le contrôle applicatif refuse toute occupation sur une séance complète, y compris la retenue qui occupe déjà les places.
- Le déclencheur SQL rouvre une séance marquée complète à la main dès que l’occupation redescend.
- L’identifiant d’événement Stripe est écrit avant le traitement. Un échec est ensuite vu comme un doublon et n’est plus rejoué utilement.
- Un paiement arrivé après la fin de la retenue pouvait encore confirmer la place.
- Une ancienne page de réservation pouvait encore proposer une séance déjà complète.

## Correctifs

- `skipTrailingSlashRedirect` et `src/proxy.ts`. Les deux chemins Stripe, avec ou sans slash, sont servis. Tout le reste sans slash continue de répondre 308. La vérification de signature reste dans les routes actuelles. L’URL du tableau de bord Stripe n’est pas changée. Le traitement des kits n’est pas modifié.
- Une retenue déjà en place peut être confirmée même si la séance est complète. Un nouveau paiement est refusé si la séance est complète ou fermée à la main.
- Colonne `manual_full`, et `version_manual_full` sur les brouillons. Cocher « Complète » ferme les nouveaux paiements. Le déclencheur ne rouvre pas cette fermeture.
- Le déclencheur verrouille la séance, expire les retenues échues, puis refuse une nouvelle occupation si la séance est complète ou s’il n’y a plus de place.
- Même e-mail et même séance : un paiement en cours ou « à vérifier » bloque une seconde session Stripe, avant l’appel à Stripe.
- `succeeded_at` n’est posé qu’après succès. Un échec reste retentable. Les lignes déjà présentes sont marquées réussies, pour ne pas être rejouées au démarrage. La table de production est vide : ce marquage ne rejoue rien.
- Paiement après expiration : « à vérifier », place non confirmée, `paidCents` inchangé. Si la retenue est encore active et que la confirmation échoue, la place n’est pas relâchée. Le texte client ne dit pas que l’argent est encaissé.
- Alerte française dans Payload. La notification à Marie n’est envoyée que si `RESERVATION_REVIEW_NOTIFY` vaut exactement `true`. Cette variable reste absente : rien n’est envoyé.
- Les pages de réservation et le checkout envoient `Cache-Control: private, no-store`. La séance est relue après expiration des retenues, avant d’ouvrir un paiement.

## Ce qui n’est pas dans ce hotfix

- Le correctif des mails manuels (`e71fcaf`) : personnalisation, bon cadeau, filtres d’admin. Il n’est pas en production. L’essai isolé « 70 €, 30 € payés, bon 20 €, reste 20 € » n’a pas été rejoué ici, parce qu’il appartient à ce commit exclu.
- Aucune réécriture des réservations 20, 23, 24, 25, 26, 28, 32.

## Tests locaux

Base `unica_mosaic_local` sur `127.0.0.1:5433`. Stripe simulé, aucune clé live. Aucun e-mail. `RESERVATION_REVIEW_NOTIFY` absent.

- `verify:webhook-slash` : les deux chemins Stripe sont servis, les autres chemins sans slash sont à rediriger, la notification à Marie n’appelle pas Resend.
- `verify:seat-guard` : séance complète refusée avant Stripe ; deux clients sur la dernière place, une seule retenue, et cette retenue peut être confirmée ; inscription manuelle concurrente, une seule place ; retenue échue libérée ; paiement après expiration non confirmé, « à vérifier », montant non marqué encaissé, second paiement refusé ; webhook échoué puis réussi une seule fois ; un échec sans réservation reste retentable.
- `verify-stripe-booking.ts` : calculs, idempotence et places, sans appel réseau (Stripe test non configuré).
- Serveur local : POST `/api/stripe/webhook` et `/api/stripe/product-webhook` répondent 503 `Stripe non configuré.`, sans redirection. POST `/ateliers` et GET `/reserver` répondent 308 vers l’URL avec slash. La signature n’a pas été rejouée : aucune clé webhook locale.

## Déploiement — à ne pas lancer

Stripe retentera tout seul les événements encore en attente dès que l’URL répondra 2xx. Ne pas redémarrer tant que Marius n’a pas décidé. Ne pas rejouer à la main : un renvoi enverrait les e-mails des réservations déjà confirmées par la page de retour (20, 23, 24, 25, 28, 32) si leurs cases d’envoi ne sont pas cochées, et retenterait la 26 sur une séance complète. Avant d’ouvrir l’endpoint, vérifier ces cases et que la 26 est déjà « à vérifier » avec le même PaymentIntent : dans ce cas le nouveau code ne la confirme pas et n’envoie rien. Sinon, désactiver l’endpoint dans le tableau de bord Stripe jusqu’à cette vérification. Ne pas changer l’URL enregistrée.

Le service applique les migrations au démarrage. Redémarrer, c’est migrer.

1. `pg_dump` de `unica_mosaic` avant tout redémarrage, copie hors du VPS, puis seulement le déploiement.
2. Migrer avant le redémarrage du processus qui reçoit les webhooks. Sans la colonne `succeeded_at`, les webhooks répondent 500 et Stripe recommence.
3. Ne pas définir `RESERVATION_REVIEW_NOTIFY`.
4. Ne pas rembourser, ne pas rejouer, ne pas réécrire une réservation.

Migration `20261215_170000_reservation_payment_guard`, non appliquée en production : ajoute `manual_full`, `version_manual_full` et `succeeded_at` si elles manquent, marque les webhooks déjà enregistrés comme réussis, remplace deux fonctions SQL. Elle ne modifie pas les lignes de réservation. Elle n’ajoute pas `gift_cents` ni `staff_note`.

## Retour arrière

Revenir au code `9ffa696`. Le `down` de la migration restaure les deux fonctions SQL précédentes et retire `manual_full`, `version_manual_full` et `succeeded_at`. Il ne touche pas aux réservations. Ne le lancer que si la migration a été appliquée, et préférer laisser les colonnes si un doute reste. Si les données ont bougé, restaurer le `pg_dump` pris avant le redémarrage.

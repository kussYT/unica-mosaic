# Intégration réservations et paiement

Branche `integrate/reservations-paiement`, ouverte depuis `origin/main` (`e71fcaf`), pas depuis la production `9ffa696`.

`e71fcaf` est conservé : confirmation manuelle, bonjour avec le prénom, un seul envoi, bon cadeau. La branche hotfix `bf6ea65` contient ce commit puis le retire. Elle n’est pas mergée dans `main`. Un merge de `hotfix/reservations-paiement` dans `main` retirerait les mails manuels.

Aucun déploiement. Aucune réservation de production modifiée. Aucun remboursement. Aucun e-mail à un client ni à Marie (`unica.ateliermosaique@gmail.com`). Aucun appel à l’API Stripe live. L’incident 26 n’a pas déclenché d’envoi pendant ce travail.

## Trois références

| Référence | Commit | Rôle |
| --- | --- | --- |
| Production | `9ffa696` | Code servi sur unica-mosaic.com. Ne pas `git pull`, ne pas redémarrer. |
| `origin/main` | `e71fcaf` | Production plus la note `909af35` et les mails manuels. |
| `origin/hotfix/reservations-paiement` | `bf6ea65` | `e71fcaf`, puis les places et les webhooks, puis le retrait des mails manuels. |

Commits de hotfix absents de `main` : `1377e9d`, `72430ac`, `bf6ea65`. L’intégration reprend `1377e9d` et `72430ac`, plus le correctif d’URL du proxy présent dans `bf6ea65`, sans le retrait des mails.

## Correctifs repris

- `/api/stripe/webhook` et `/api/stripe/product-webhook` sont servis sans slash. Les autres chemins sans slash restent en 308. `skipTrailingSlashRedirect` est activé. Le proxy construit la redirection avec `new URL`, parce que `NextURL` retirait le slash ajouté.
- Une retenue encore valide qui a rendu la séance complète peut être confirmée. Un nouveau paiement sur une séance complète est refusé.
- Une séance cochée complète (`manual_full`) ne se rouvre pas toute seule.
- Un paiement arrivé après la fin de la retenue passe « à vérifier ». La place n’est pas confirmée. `paidCents` ne change pas.
- `succeeded_at` n’est écrit qu’après un traitement réussi. Un échec reste retentable.
- Alerte jaune dans Payload : « Paiement encaissé, réservation non confirmée. » Elle vise au moins une réservation en retenue, paiement « à vérifier », avec un paiement déjà lié.

## Idempotence métier

Elle ne dépend pas de `stripe_webhook_events`. Si la table est vide, un `checkout.session.completed` déjà reflété ne renvoie pas les e-mails et ne reconfirme pas. « Déjà reflété » veut dire : `payment_status` payé, ou e-mail client déjà envoyé, ou notification atelier déjà envoyée, ou le même PaymentIntent déjà lié, ou paiement déjà « à vérifier ».

Un événement `expired` ne réécrit pas une réservation confirmée, expirée, annulée, payée, échouée ou déjà « à vérifier ».

La réservation 26 (Marie Henneuse, PIXEL KIDS, PaymentIntent `pi_3UlsvjKReb5uY4GD1KhT7DRS`, 70 € encaissés chez Stripe, statut retenue, paiement « à vérifier », retenue échue le 12 décembre à 17:43 heure de Paris) n’est pas confirmée par un nouvel événement. La ligne de production n’a pas été modifiée.

## Notification de Marie

Le texte est préparé dans `maybeNotifyPaymentReview`. Il part seulement si `RESERVATION_REVIEW_NOTIFY` vaut exactement `true`, via Resend, vers `BOOKING_NOTIFY_EMAIL`. Sujet : « UNICA — paiement à vérifier ». Le message dit que la place n’est pas confirmée et que le montant n’est pas enregistré comme encaissé.

Cette variable n’est pas définie ici. Le retraitement local n’a appelé ni Resend ni Stripe. L’incident 26, déjà « à vérifier » avec le même PaymentIntent, ne passe pas par cette notification : le webhook ne réécrit pas la fiche et n’envoie rien.

Au prochain incident nouveau (paiement reçu, retenue plus valide, séance plus ouverte), l’alerte Payload s’affiche tout de suite. L’e-mail à Marie part seulement après avoir posé `RESERVATION_REVIEW_NOTIFY=true` en connaissance de cause. Ne pas le poser pour rattraper la 26.

## Migration `20261215_170000_reservation_payment_guard`

Non appliquée en production. Non destructive pour les réservations : pas de suppression, pas de changement de statut, de montant, de bon cadeau ou de note.

Elle ajoute, seulement s’ils manquent : `sessions.manual_full` (défaut faux), `_sessions_v.version_manual_full`, `stripe_webhook_events.succeeded_at`, `reservations.gift_cents` (défaut 0), `reservations.staff_note`. En production, `gift_cents` et `staff_note` sont déjà là : `IF NOT EXISTS` ne les réécrit pas.

Elle marque `succeeded_at` avec `processed_at` pour les événements déjà enregistrés. La table de production est vide : ce passage ne rejoue rien et n’en marque aucun.

Elle peut poser `manual_full` sur une séance déjà « complète » dont les places comptées (confirmées et retenues encore valides) sont sous la capacité. Elle ne change pas la colonne `state`. C’est le classement d’une fermeture déjà visible, pas une réécriture des inscrits. À contrôler en lecture seule avant toute mise en service : quelles séances recevraient ce drapeau.

Le `down` retire `manual_full`, `version_manual_full` et `succeeded_at`. Il ne retire pas `gift_cents` ni `staff_note`. Il remet les deux fonctions SQL telles qu’elles sont sur `9ffa696`.

## Retour arrière vers `9ffa696`

1. Ne rien redémarrer tant que le `pg_dump` d’avant migration n’est pas copié hors du VPS.
2. Remettre le code servi sur `9ffa696`. Ne pas laisser l’intégration en place avec l’ancien schéma, ni l’ancien code avec `succeeded_at` manquant si des webhooks répondent déjà 2xx.
3. Si la migration a été appliquée et qu’aucune réservation n’a bougé : exécuter le `down` de `20261215_170000_reservation_payment_guard`. Il ne touche pas aux lignes de réservation.
4. Si une réservation, une séance ou un paiement a changé : restaurer le `pg_dump`, puis seulement ensuite le code `9ffa696`. Ne pas compter sur le `down` pour retrouver les données.
5. `systemctl restart unica-mosaic` seulement après ce retour. Vérifier que les deux URLs Stripe répondent encore 308, donc que Stripe ne reçoit pas de 2xx avec l’ancien code.

## Déploiement — à ne pas lancer

Stripe retentera seul les événements encore en attente dès qu’une URL répondra 2xx. L’ordre compte.

1. `pg_dump` de `unica_mosaic` avant tout redémarrage, copie hors du VPS. Ne pas redémarrer pour faire cette sauvegarde.
2. Lecture seule, juste avant : les réservations 20, 23, 24, 25, 28 et 32 sont confirmées et payées, ou leur e-mail est déjà marqué envoyé, ou leur PaymentIntent est déjà lié. La 26 est toujours retenue, « à vérifier », avec `pi_3UlsvjKReb5uY4GD1KhT7DRS`, retenue échue. Les 27 et 30 sont expirées, non payées, échouées. Lister les séances que `manual_full` marquerait.
3. Pour empêcher Stripe de retraiter pendant le basculement, une des deux voies, décidée par Marius :
   - désactiver l’endpoint dans le tableau de bord Stripe le temps du déploiement, puis le réactiver seulement quand le nouveau processus répond ;
   - ou laisser l’endpoint, mais ne le rendre 2xx qu’avec le code d’intégration déjà en mémoire et la migration déjà appliquée. L’idempotence métier est évaluée avant la réponse 2xx : une réservation déjà reflétée est marquée traitée sans e-mail et sans confirmation.
   Ne pas changer l’URL enregistrée. Ne pas désactiver l’endpoint depuis ce travail.
4. Déployer le commit de `integrate/reservations-paiement`, pas `bf6ea65`, pas seulement `9ffa696`.
5. Appliquer la migration avant que le processus qui reçoit les webhooks réponde 2xx. Sans `succeeded_at`, le traitement répond en erreur et Stripe recommence. Ne pas définir `RESERVATION_REVIEW_NOTIFY`.
6. Contrôle immédiat : la 26 est toujours non confirmée, aucun e-mail parti, les six confirmées inchangées.

## Résultat local du 15 décembre

Base neuve `unica_mosaic_local` sur `127.0.0.1:5433`, créée pour ce contrôle. La migration a été appliquée seulement là. Stripe et Resend n’ont pas été appelés.

- `verify:webhook-slash` : les deux webhooks sans slash sont servis, `/ateliers` part en 308, la notification à Marie n’appelle pas Resend.
- `verify:seat-guard` : séance complète, course sur la dernière place, retenue qui peut encore être confirmée, paiement tardif « à vérifier », `succeeded_at` seulement après succès.
- `verify:manual-confirmation` : bonjour prénom, bon cadeau 20 €, 30 € payés sur 70 €, reste 20 €, un seul envoi, Resend simulé vers l’adresse de test du script.
- `verify:historical-webhooks` : les neuf fixtures restent dans l’état décrit plus haut. La 26 reste « retenue » et « à vérifier ». Zéro appel externe.
- `verify:mail-resend` a une seule assertion en échec, déjà présente dans `e71fcaf` et non modifiée ici : le texte client d’un kit ne contient pas « Commande Mosaic Kids », parce qu’il vient du modèle de courrier. Les autres contrôles de ce script, y compris les réservations, sont passés.

## Conditions pour remettre les webhooks

Non. Toutes les conditions ne sont pas réunies.

Le code local refuse la confirmation automatique de la 26 et n’envoie pas les e-mails des réservations déjà reflétées. Ce n’est pas suffisant pour dire oui :

- rien n’est déployé, la migration n’est pas appliquée en production, le `pg_dump` de ce changement n’est pas pris ;
- les neuf lignes n’ont pas été relues en production dans ce tour ;
- dès le premier 2xx, Stripe renverra les événements en attente. Si une des six confirmées n’a ni paiement « payé », ni e-mail déjà marqué, ni le même PaymentIntent lié, le webhook peut encore confirmer et écrire un e-mail ;
- un incident nouveau, avec la variable de notification allumée, écrirait à Marie. Elle doit rester éteinte tant que cet envoi n’est pas voulu ;
- le classement `manual_full` des séances déjà complètes n’a pas été listé en lecture seule.

Tant qu’un de ces points reste ouvert, ne pas remettre les webhooks en service.

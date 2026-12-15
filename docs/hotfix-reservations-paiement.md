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

Elle ne dépend pas de `stripe_webhook_events`. Si la table est vide, un `checkout.session.completed` déjà reflété ne reconfirme pas et ne change pas les montants. « Déjà reflété » veut dire : paiement déjà payé, ou e-mail client déjà marqué envoyé, ou notification atelier déjà marquée envoyée, ou le même PaymentIntent déjà lié, ou paiement déjà « à vérifier ».

Le PaymentIntent n’est pas enregistré à l’ouverture du checkout. Le retrouver sur la fiche veut dire que le paiement a déjà été traité, comme encaissé ou comme « à vérifier ».

Une réservation confirmée et payée dont une des deux cases d’e-mail est encore décochée n’est pas reconfirmée. Le webhook tente alors le courrier manquant, une fois. Si l’envoi n’aboutit pas, les cases restent décochées, `succeeded_at` reste vide, et l’endpoint ateliers répond 500 pour que Stripe retente cet événement. Les autres réservations déjà marquées envoyées ne reçoivent rien.

Un événement `expired` ne réécrit pas une réservation confirmée, expirée, annulée, payée, échouée ou déjà « à vérifier ».

La réservation 26 (Marie Henneuse, séance 25 PIXEL KIDS du 21 décembre, PaymentIntent `pi_3UlsvjKReb5uY4GD1KhT7DRS`, 70 € encaissés chez Stripe, statut retenue, paiement « à vérifier », 0 € marqué encaissé, retenue échue le 12 décembre à 17:43 heure de Paris, deux participants) n’est pas confirmée par un nouvel événement. La note de production dit déjà : confirmation impossible, séance complète. Le retraitement ne réécrit pas la fiche, n’envoie rien, et ne passe pas par la notification. La ligne de production n’a pas été modifiée.

## Notification de Marie

Le texte est préparé dans `maybeNotifyPaymentReview`. Il part seulement si `RESERVATION_REVIEW_NOTIFY` vaut exactement `true`, via Resend, vers `BOOKING_NOTIFY_EMAIL`. Sujet : « UNICA — paiement à vérifier ». Le message dit que la place n’est pas confirmée et que le montant n’est pas enregistré comme encaissé.

Cette variable n’est pas définie ici. Le retraitement local n’a appelé ni Resend ni Stripe. L’incident 26, déjà « à vérifier » avec le même PaymentIntent, ne passe pas par cette notification : le webhook ne réécrit pas la fiche et n’envoie rien.

Au prochain incident nouveau (paiement reçu, retenue plus valide, séance plus ouverte), l’alerte Payload s’affiche tout de suite. L’e-mail à Marie part seulement après avoir posé `RESERVATION_REVIEW_NOTIFY=true` en connaissance de cause. Ne pas le poser pour rattraper la 26.

## Migration `20261215_170000_reservation_payment_guard`

Non appliquée en production. Non destructive pour les réservations : pas de suppression, pas de changement de statut, de montant, de bon cadeau ou de note.

Elle ajoute, seulement s’ils manquent : `sessions.manual_full` (défaut faux), `_sessions_v.version_manual_full`, `stripe_webhook_events.succeeded_at`, `reservations.gift_cents` (défaut 0), `reservations.staff_note`. En production, `gift_cents` et `staff_note` sont déjà là : `IF NOT EXISTS` ne les réécrit pas.

Elle marque `succeeded_at` avec `processed_at` pour les événements déjà enregistrés. La table de production est vide : ce passage ne rejoue rien et n’en marque aucun.

Elle pose `manual_full` dans deux cas : la dernière version publiée est déjà « complète », ou l’état en ligne est « complète » alors que les places comptées sont sous la capacité. Elle aligne aussi la dernière version (`version_state` et `version_manual_full`) sur cette fermeture, pour qu’une sauvegarde Payload ne rouvre pas la date. Elle ne change pas `sessions.state` : ces séances sont déjà « complète ».

Lecture seule du 15 décembre au soir, cinq séances dont l’état en ligne est « complète ». Aucune autre séance n’est dans ce cas. Aucune n’est pleine par le nombre d’inscrits.

| Séance | Date (Paris) | Capacité | Inscrits comptés | Dernière version | `manual_full` à la migration |
| --- | --- | --- | --- | --- | --- |
| 23 AFTERWORK | 18 décembre 20:00 | 8 | 0 | complète | oui |
| 35 Dimanche Café | 27 décembre 10:00 | 6 | 0 | complète | oui |
| 26 PIXEL KIDS | 30 décembre 14:00 | 8 | 0 | complète | oui |
| 19 AFTERWORK | 7 janvier 2027 18:30 | 8 | 7 | complète | oui |
| 25 PIXEL KIDS | 21 décembre 14:00 | 8 | 6 | programmée avant migration | oui |

Les cinq restent fermées à la main après la migration. Une annulation ne les rouvre pas. La séance 25 avait été publiée « programmée » ; son état « complète » venait du déclencheur. La migration coche la fermeture manuelle et passe la dernière version à « complète », sans changer les inscrits.

Aucune donnée réelle n’a été modifiée pour ce classement.

Le `down` retire `manual_full`, `version_manual_full` et `succeeded_at`. Il ne retire pas `gift_cents` ni `staff_note`. Il remet les deux fonctions SQL telles qu’elles sont sur `9ffa696`.

## Sauvegarde du 15 décembre au soir

Prise en lecture, service laissé actif sur `9ffa696`. Aucune restauration n’a touché `unica_mosaic`. Le fichier a été retiré de `/tmp` sur le VPS après copie. Il n’est pas dans Git.

- Dump custom : `C:\Users\mariu\AndroidStudioProjects\unica-backups\unica-mosaic-20261215T183101Z.dump`, 228 359 octets, sha256 `c706e9f09d4355a8655a7ad845f7640f1e31f5bd3fd947ad5fe19fcf2b450aba`.
- Le PostgreSQL local du poste est en version 15. Le serveur de production est en 18.6 : `pg_restore` 15 ne lit pas ce format. La restauration d’essai a été faite dans un Postgres 18 isolé, base `unica_mosaic_restore`, écoute `127.0.0.1:5434`, puis ce conteneur a été arrêté. Contrôle avant migration : 32 réservations, les ids 20, 23, 24, 25, 26, 27, 28, 30 et 32 présents, la 26 toujours retenue et « à vérifier », `orders` vide.
- La migration `20261215_170000` a été appliquée seulement sur cette copie. Les cinq séances 19, 23, 25, 26 et 35 sont `manual_full`, état « complète ». La 26 est restée retenue, « à vérifier », 0 € marqué.

La sauvegarde du 15 décembre en journée (`C:\Users\mariu\AppData\Local\unica-backups\20261215-pre-webhook\`) reste à part.

Prise en lecture plus tôt le même jour, service laissé actif sur `9ffa696`. Aucune restauration n’avait touché `unica_mosaic`.

- Dump custom : `/var/backups/unica-mosaic/20261215-pre-webhook/unica-mosaic.dump` (sha256 `e81cd2644dbd6beaa7f431a332827abed5dd39272a69c1bd298f46cb90f45771`).
- Médias : `media.tgz` (`1669834411b377e9187dce37d27fea8c086fd2e63cbc1899d817cfbd735262a1`) et `public-media.tgz` (`7677ae8a28a408e3f02326e49414b8b824b433676b3a837c29e140eb67a4f927`).
- Copie hors du VPS, mêmes empreintes : `C:\Users\mariu\AppData\Local\unica-backups\20261215-pre-webhook\`. Elle contient aussi `unica-mosaic.env`, l’unité systemd et `restore-list.txt`. Ne pas commiter cette copie.
- Restauration d’essai sur le VPS, base `unica_restore_20261215`, puis suppression de cette base seulement. Contrôle : 32 réservations, 25 séances, 84 médias, réservation 26 toujours retenue et « à vérifier ». La base de production, relue ensuite, est restée identique sur cette ligne.

Relecture SQL du 15 décembre au soir, après 18 h heure de Paris : toujours 32 réservations, dernier id 32, dernière mise à jour le 15 décembre à 15:52 heure de Paris. Aucune ligne nouvelle depuis l’audit de 18 h. `orders` vide, `product_webhook_events` vide, `stripe_webhook_events` vide. `RESERVATION_REVIEW_NOTIFY` absente. Les deux endpoints Stripe sont encore activés ; ils n’ont pas été modifiés.

## Audit de production, lecture seule

`stripe_webhook_events` : 0 ligne, et pas encore de colonne `succeeded_at`. `RESERVATION_REVIEW_NOTIFY` est absente. `BOOKING_NOTIFY_EMAIL` est l’adresse de l’atelier. Réglages : paiement intégral en ligne coché, acompte et paiement sur place décochés.

| Id | Statut | Paiement | Mode | Total / payé / reste | E-mails | PaymentIntent |
| --- | --- | --- | --- | --- | --- | --- |
| 20 Tom Delvalée | confirmée | payé | acompte | 70 / 40 / 30 | non / non | `pi_3Uki8LKReb5uY4GD0ItfwqAQ` |
| 23 Amandine Humann | confirmée | payé | intégral | 60 / 60 / 0 | oui / oui | `pi_3UlmdUKReb5uY4GD1jpEAQiu` |
| 24 Pauline Delannoy | confirmée | payé | intégral | 60 / 60 / 0 | oui / oui | `pi_3UlqPWKReb5uY4GD10hBt7sR` |
| 25 Florine Schmidt | confirmée | payé | intégral | 60 / 60 / 0 | oui / oui | `pi_3UlrMPKReb5uY4GD1b3O6P6p` |
| 26 Marie Henneuse | retenue | à vérifier | intégral | 70 / 0 / 70 | non / non | `pi_3UlsvjKReb5uY4GD1KhT7DRS` |
| 27 Aurore Faniart | expirée | échoué | intégral | 60 / 0 / 60 | non / non | aucun |
| 28 Caroline Nicoletti | confirmée | payé | intégral | 60 / 60 / 0 | oui / oui | `pi_3UmZS3KReb5uY4GD13vF5LjE` |
| 30 Marius Franck | expirée | échoué | intégral | 60 / 0 / 60 | non / non | aucun |
| 32 Laurence EMIOT | confirmée | payé | intégral | 60 / 60 / 0 | oui / oui | `pi_3Umx4kKReb5uY4GD033hm74V` |

La 20 est un paiement déjà traité. La note dit que Resend a refusé le courrier client et la notification (403, domaine non vérifié). Ce n’est pas un paiement oublié. Le rattrapage ne doit pas être masqué : au prochain `completed` de cet acompte, un seul courrier client et une seule notification partent, si Resend les accepte. Sinon l’événement reste retentable.

Les 23, 24, 25, 28 et 32 ont les deux cases cochées. Aucun second courrier. Les 27 et 30 n’ont pas de PaymentIntent et ne sont pas payées. La 26 ne peut pas être confirmée : paiement « à vérifier », même PaymentIntent, retenue échue, séance encore « complète ». Même avec 6 places prises sur 8, le retraitement ne la confirme pas et ne marque pas les 70 € encaissés.

Stripe, lecture seule, sept `checkout.session.completed` depuis le 9 décembre, un par paiement ci-dessus qui a un PaymentIntent. Chacun a `pending_webhooks = 2` : les deux endpoints sont encore en attente. Aucun n’a été renvoyé depuis ici.

Les deux endpoints sont activés :

- ateliers `we_1UjExfKReb5uY4GDSsTtkESj`, `https://unica-mosaic.com/api/stripe/webhook`
- kits `we_1UjF0CKReb5uY4GDDIe8wp1r`, `https://unica-mosaic.com/api/stripe/product-webhook`

L’API Resend a répondu 403 à la liste des domaines. Le domaine n’a pas pu être relu. Avant de laisser partir le courrier de la 20, ouvrir Resend et vérifier que `unica-mosaic.com` est bien vérifié.

## Kits

Lecture Stripe du 15 décembre au soir, sans afficher de clé. L’API Search des Checkout a répondu 400. La liste des Checkout depuis le 1er décembre est complète : 9 sessions, une seule page, `has_more` faux. Aucune n’a `metadata.kind = mosaic-kit`. Les événements `checkout.session.completed`, `async_payment_succeeded`, `async_payment_failed` et `expired` depuis le 9 décembre sont aussi complets : 7 paiements d’atelier et 2 expirations, chacun avec `pending_webhooks = 2`. Aucun événement kit. `orders` est vide. Il n’y a pas de commande de kit payée chez Stripe et absente de `orders`.

Les 32 tentatives annoncées sur chaque endpoint sont des renvois de ces livraisons, pas 32 commandes. Fenêtres données par Stripe : kits `we_1UjF0CKReb5uY4GDDIe8wp1r` depuis le 12 décembre 14:33:21 UTC jusqu’au 21 décembre 14:33:21 UTC ; ateliers `we_1UjExfKReb5uY4GDSsTtkESj` depuis le 12 décembre 16:13:55 UTC jusqu’au 21 décembre 16:13:55 UTC. Les URL enregistrées restent sans slash.

Un renvoi sur l’endpoint kits ignore un Checkout d’atelier : pas de commande, pas d’e-mail kit. Une commande de kit déjà payée et déjà envoyée n’est pas recréée, le montant ne change pas, le courrier ne repart pas. Si le courrier kit manque encore, une seule tentative part ; en cas d’échec l’événement n’est pas marqué et l’endpoint répond 500.

## Effet d’un renvoi avec le code de cette branche

| Id | E-mail | Statut et montants |
| --- | --- | --- |
| 20 | oui, une fois, client et atelier, tant que les cases sont décochées | inchangés |
| 23, 24, 25, 28, 32 | non | inchangés |
| 26 | non | reste retenue, à vérifier, 0 € marqué |
| 27, 30 | non | restent expirées, échouées |
| kit | non | aucune commande créée |

Vérifié sur la copie restaurée, fetch simulé, sans appel Stripe ni Resend. Un second passage des mêmes événements est ignoré.

## Déploiement — à ne pas lancer tant que Marius ne l’a pas validé

Rien n’est déployé. Le service reste sur `9ffa696`. Ne pas définir `RESERVATION_REVIEW_NOTIFY`. Ne pas rembourser `pi_3UlsvjKReb5uY4GD1KhT7DRS`. Ne pas cliquer sur « Renvoyer » dans Stripe.

L’ordre est obligatoire. `ExecStartPre` lance `payload migrate` au redémarrage : le premier processus qui écoute peut répondre 2xx. Les endpoints doivent déjà être coupés avant ce redémarrage.

1. Pour la réservation 20, choisir avant toute réactivation. Cocher les deux cases d’e-mail dans Payload si aucun courrier ne doit partir. Les laisser décochées envoie une fois à Tom Delvalée et une fois à l’atelier, au premier webhook réussi. Si Resend refuse encore le domaine, l’endpoint ateliers répond 500 et Stripe retente. Ne pas toucher aux autres réservations. Ne pas définir `RESERVATION_REVIEW_NOTIFY`.
2. Dans le tableau de bord Stripe, Développeurs → Webhooks. Ne pas supprimer les endpoints. Ne pas changer les URL (elles restent sans slash). Ne pas cliquer sur « Renvoyer ». Désactiver les deux endpoints avant le redémarrage :
   - kits `we_1UjF0CKReb5uY4GDDIe8wp1r` ;
   - ateliers `we_1UjExfKReb5uY4GDSsTtkESj`.
3. Le `pg_dump` du 15 décembre au soir est déjà hors du VPS. En refaire un seulement si une réservation a été créée entre-temps.
4. Déployer le commit de `integrate/reservations-paiement`, pas la branche cartes cadeaux, pas `bf6ea65`, pas `9ffa696`. `chown` pour l’utilisateur `unica`. Le redémarrage de `unica-mosaic` lance `payload migrate` (`20261215_170000_reservation_payment_guard`) avant d’écouter. `RESERVATION_REVIEW_NOTIFY` reste absente.
5. Avant de réactiver : un POST sans slash et sans signature sur `/api/stripe/webhook` et `/api/stripe/product-webhook` doit répondre 400 (signature), pas 308. Ne pas rejouer un vrai événement. Contrôler aussi : service actif ; la 26 toujours retenue, « à vérifier », `paid_cents` 0, même PaymentIntent ; les 23, 24, 25, 28 et 32 inchangées ; `manual_full` vrai pour 19, 23, 25, 26 et 35 ; `succeeded_at` présente ; aucun e-mail client parti pendant le redémarrage.
6. Seulement ensuite, réactiver les kits puis les ateliers. Stripe retentera. Le code absorbe ces tentatives : pas de seconde commande kit, pas de second courrier pour les réservations déjà marquées, la 26 n’est pas confirmée. Le seul courrier possible est celui de la 20, si les cases sont encore décochées. Surveiller que `pending_webhooks` retombe à 0, sauf cet événement si l’envoi est encore refusé.

## Retour arrière vers `9ffa696`

1. Désactiver à nouveau les deux endpoints Stripe avant tout redémarrage.
2. Remettre le code servi sur `9ffa696`.
3. Les colonnes ajoutées peuvent rester (`manual_full`, `version_manual_full`, `succeeded_at`, et `gift_cents` / `staff_note` déjà présents). Le `down` n’est pas nécessaire pour retrouver un site qui démarre. L’exécuter remet les anciennes fonctions SQL et retire `manual_full` et `succeeded_at` : la séance 25 pourrait alors se rouvrir à la prochaine écriture. Il ne remet pas `version_state` de la séance 25 à « programmée ». Il ne touche pas aux lignes de réservation.
4. Si une réservation, un montant ou une case d’e-mail a changé et qu’il faut revenir à l’état du dump : restaurer `unica-mosaic-20261215T183101Z.dump`, puis le code `9ffa696`. Ne pas compter sur le `down` pour retrouver les données.
5. Redémarrer seulement ensuite. Les deux URL doivent à nouveau répondre 308. Laisser les endpoints Stripe désactivés tant que ce 308 n’est pas vérifié, puis les réactiver seulement si l’on assume le comportement de `9ffa696`.

## Résultat local du 15 décembre

Base `unica_mosaic_local` sur `127.0.0.1:5433`. La migration y était déjà appliquée. Les essais d’e-mail passent par un faux Resend. Aucun appel Stripe live. Aucun e-mail client.

- `verify:reservations` et `verify:stripe-booking` : disponibilités, calculs, webhook idempotent, places. La clé Stripe de test n’est pas configurée, le script le dit et ne sort pas sur le réseau.
- `verify:seat-guard` : séance fermée à la main, course sur la dernière place, inscription manuelle contre paiement, paiement tardif « à vérifier ». Une séance remplie par les inscrits se rouvre à l’annulation. Une séance cochée complète ne se rouvre pas.
- `verify:webhook-slash` : les deux endpoints sans slash sont servis, `/ateliers` part en 308, la notification à Marie n’appelle pas Resend.
- `verify:kit-order` : stock, concurrence, montant refusé, webhook kits. Une signature invalide est refusée. Une image locale a été ajoutée à cette base vide pour pouvoir publier le kit de contrôle.
- `verify:mail-resend` : passé. Le courrier client du kit est celui du modèle (« Kit : », « Remise : à confirmer avec l’atelier. »). « Commande Mosaic Kids » reste le début de la notification atelier, pas du courrier client. Le libellé n’a pas été remis dans le modèle.
- `verify:manual-confirmation` : un envoi, pas de doublon, bon cadeau, Stripe simulé.
- `verify:historical-webhooks` : la 20 rattrape exactement deux envois simulés vers des adresses de fixture. Les cinq déjà marquées n’envoient rien. La 26 reste retenue, « à vérifier », 0 € marqué. Une séance complète sous la capacité, une fois fermée à la main, ne se rouvre pas après une annulation.
- `verify-restored-replay` sur `unica_mosaic_restore` : les neuf événements réels, fetch simulé. Seule la 20 produit deux sujets de réservation. La 26 reste retenue et « à vérifier ». Les cinq séances restent fermées à la main. Aucune commande kit. Le second passage est ignoré.

`verify:catalog` échoue sur cette base vide : les quatre ateliers publics n’y ont jamais été insérés, et une séance publiée sans capacité est acceptée. Le garde-fou le dit déjà : le champ peut rester vide. Ce n’est pas un changement de cette branche. `verify.mjs` interroge un site sur le port 3000 avec un agenda vide ; ce serveur n’était pas lancé, et cette base locale n’est pas un agenda vide.

## Conditions pour remettre les webhooks

Les blocages techniques de cette branche sont levés : sauvegarde restaurée, aucun kit payé manquant, idempotence des deux webhooks essayée, `verify:mail-resend` passé, aucune réservation nouvelle depuis le 15 décembre 18 h, la 26 et les cinq séances fermées tenues sur la copie. Il reste la validation de Marius pour déployer. Les endpoints sont encore activés chez Stripe : ne pas les réactiver sur le code actuel, et ne pas les laisser actifs pendant le redémarrage.

Suivre l’ordre ci-dessus. `RESERVATION_REVIEW_NOTIFY` reste absente. Les cartes cadeaux restent de côté. Le seul envoi possible au moment de la réactivation est le courrier manquant de la réservation 20, si ses cases restent décochées.

# Hotfix places et paiement

Branche `hotfix/reservations-paiement`, base `e71fcaf`. Non mergée, non déployée. Aucune réservation de production n’a été modifiée, aucun e-mail n’est parti, aucun remboursement, aucun webhook rejoué.

## Failles

- Le déclencheur SQL remettait une date « complète » à « programmée » dès qu’une réservation changeait, si des places restaient. Un nouveau paiement pouvait alors démarrer.
- Deux demandes simultanées étaient relues avant l’insertion. Le verrou de session existait, mais une date complète à la main n’était pas refusée dans la base.
- Un webhook enregistré puis échoué était considéré comme déjà traité. Stripe ne le rejouait plus utilement.
- Un paiement arrivé après la fin de la retenue pouvait encore être confirmé si la ligne n’était pas déjà expirée.
- `trailingSlash: true` répond 308 sur `/api/stripe/webhook`. Stripe ne suit pas cette redirection.
- Les colonnes `gift_cents` et `staff_note` sont utilisées par le code de `e71fcaf` sans migration commitée. Un schéma neuf cassait la lecture des réservations.

## Correctifs

- Contrôle avant toute session Stripe : date publiée, non annulée, non complète, places restantes, puis insertion de la retenue. Stripe n’est appelé qu’ensuite.
- Colonne `manual_full`. Cocher « Complète » ferme les nouveaux paiements. Une retenue déjà prise peut encore être confirmée. Une annulation ne rouvre pas une fermeture manuelle.
- Le déclencheur verrouille la session, expire les retenues échues, puis refuse une nouvelle occupation si la date est complète ou s’il n’y a plus de place.
- Même e-mail et même séance : un paiement en cours ou « à vérifier » bloque une seconde session Stripe.
- Webhook : `succeeded_at` n’est posé qu’après succès. Un échec reste retentable. Un succès déjà enregistré ne confirme pas deux fois. Les événements déjà en base sont marqués réussis pour ne pas être rejoués.
- Paiement après expiration : statut « à vérifier », place non confirmée, `paidCents` inchangé. Le texte client ne dit pas que l’argent est encaissé.
- Alerte française dans Payload (liste, fiche, tableau de bord). La notification à Marie est écrite, et n’est envoyée que si `RESERVATION_REVIEW_NOTIFY=true`. Cette variable reste absente.
- Les pages de réservation et le checkout envoient `Cache-Control: private, no-store`.
- Le correctif de confirmation manuelle de `e71fcaf` est conservé. Bon cadeau et reste à payer restent calculés ensemble.

## Tests locaux

Base jetable `unica_mosaic_local` sur `127.0.0.1:5433`. Stripe simulé. Resend simulé, aucun appel réel.

- Date complète : checkout refusé, Stripe non appelé.
- Deux clients sur la dernière place : une seule retenue, une seule session Stripe. Cette retenue peut encore être confirmée.
- Inscription manuelle en parallèle : une seule place prise. Stripe n’est pas appelé si le magasin a gagné.
- Retenue échue : place libérée.
- Paiement après expiration : pas confirmé, « à vérifier », montant non marqué encaissé, second paiement refusé.
- Webhook échoué puis retry : une confirmation. Le même événement ensuite est ignoré, sans double montant. Un événement sans réservation reste retentable.
- Flux Stripe déjà en place (`verify-stripe-booking`) : toujours vert.
- Confirmation manuelle, Resend simulé : 70 €, 30 € payés, bon 20 €, reste 20 €. Un seul envoi, pas de second passage. Aucun autre destinataire que l’adresse de test simulée.

## Déploiement — à ne pas lancer tant que Marius n’a pas validé

Le service `unica-mosaic` applique les migrations au démarrage (`ExecStartPre`). Redémarrer, c’est appliquer la migration. Ne pas le faire maintenant.

1. Sauvegarde avant tout redémarrage, hors du redémarrage :

```bash
pg_dump -h 127.0.0.1 -p 5432 -d unica_mosaic -Fc -f /var/backups/unica-mosaic/unica-mosaic-before-reservations-paiement.dump
```

Copier ce fichier hors du VPS avant de continuer.

2. Déployer le commit de `hotfix/reservations-paiement` sans le merger dans `main` tant que le cas du 21 décembre n’est pas relu.
3. Ne pas définir `RESERVATION_REVIEW_NOTIFY`. L’alerte Payload suffit. Aucun e-mail ne part pour le cas réel.
4. Ne pas rembourser, ne pas rejouer le webhook, ne pas réécrire la réservation existante.
5. Au redémarrage validé seulement : `systemctl restart unica-mosaic`. La migration `20261215_170000_reservation_payment_guard` ajoute des colonnes si elles manquent (`manual_full`, `version_manual_full`, `gift_cents` défaut 0, `staff_note`, `succeeded_at`). Elle ne modifie pas les montants des réservations. Elle marque les webhooks déjà enregistrés comme traités, pour ne pas les rejouer.

## Retour arrière

1. Ne pas redémarrer si le dump n’est pas copié hors du VPS.
2. Revenir au code `e71fcaf`, puis, seulement si la migration a été appliquée, exécuter son `down` : il restaure les deux fonctions SQL précédentes et retire `manual_full`, `version_manual_full` et `succeeded_at`. Il ne retire pas `gift_cents` ni `staff_note`.
3. Si les données ont bougé, restaurer le `pg_dump` pris avant le redémarrage, puis revenir au code `e71fcaf`.
4. `systemctl restart unica-mosaic` seulement après ce retour.

## Encore à valider

- Le texte de l’alerte et l’éventuel e-mail à Marie (`RESERVATION_REVIEW_NOTIFY`), avant tout envoi.
- Le cas réel du 21 décembre, par les enquêtes en lecture seule. Ce correctif ne le modifie pas.
- Un paiement Stripe test réel (`sk_test_`) après déploiement de préproduction, si Marius le demande. Pas de clé live ici.

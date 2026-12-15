# Contrat — cartes cadeaux UNICA

15 décembre 2026. Base git : `e71fcafd817d9731a9590372cfe7281edff97ef2` (confirmations manuelles, déjà sur `origin/main`). Ce document est le contrat des agents du sprint. Ne pas redéployer les cartes en production tant que Marius n’a pas validé. Ne pas inventer de prix, de durée de validité, de témoignage ni de condition commerciale.

## Déjà en place — ne pas le casser

Le « bon cadeau » actuel n’est pas une carte. C’est un montant saisi par Marie sur une réservation, stocké en centimes, déduit du total.

- Champ `reservations.giftCents` (colonne `gift_cents`, migration `web/src/migrations/20261211_171500_reservation_gift.ts`). Libellé admin « Bon cadeau ». Description : en euros, déduit du total, 0 s’il n’y a pas de bon. Affiché via `EurosField`.
- Calcul : `remainderAfterGift` dans `web/src/lib/gift.ts`. Reste = total − déjà payé − bon cadeau. Refus si un montant est négatif, si le bon dépasse le total, ou si payé + bon dépassent le total (`GiftAmountError`).
- Le hook `normalizeMoney` de `web/src/collections/Reservations.ts` réécrit `balanceCents` avec cette fonction. Si Marie ne change que le reste à payer, le total est recalculé en payé + bon + reste.
- Saisie magasin : `createStoreReservation` dans `web/src/lib/store.ts` lit le champ formulaire `gift` (`StoreForms.tsx`, libellé « Bon cadeau, en euros (facultatif) »). La réservation part `origin: 'manual'`, `status: 'confirmed'`.
- E-mails : `giftMailLine` dans `web/src/lib/mail.ts` ajoute une ligne « Bon cadeau » seulement si `giftCents > 0`. Le total affiché réintègre ce montant. `stripe-fulfillment.ts` et `onsite-payment.ts` lisent `reservation.giftCents`.

Ce champ reste. La carte cadeau est un objet séparé. Une réservation pourra le référencer plus tard (relation facultative), sans remplacer `giftCents`.

## PDF officiels — ne pas les redessiner

Copies binaires, mêmes empreintes SHA-256 que les originaux de Téléchargements. Non commitées.

| Fichier | SHA-256 | Pages | Format |
| --- | --- | --- | --- |
| `web/assets/gift-cards/carte-cadeau-kids.pdf` | `26718bdb…f0743a5a` | 1 | 595,28 × 283,46 pt, soit 210 × 100 mm |
| `web/assets/gift-cards/carte-cadeau-adultes.pdf` | `91f67319…5c1a3918` | 1 | identique |

Illustrator 30.8, aucune annotation PDF, aucun champ de formulaire. Le texte est dessiné, pas un formulaire à remplir.

- Kids : « CARTE CADEAU » (Montserrat Thin 26 pt, vers x 229–450, y 73–111), « Offert par : » et « Date de validité : » (12 pt, x ≈ 229). La valeur se place après les deux-points. Fond vectoriel, pas d’image.
- Adultes : une image pleine page plus les deux mêmes libellés (12 pt, x ≈ 293). Pas de titre texte « CARTE CADEAU » (il est dans l’image). Le titre PDF interne est « Carte cadeau 2 copie » : on ne le réécrit pas.

Présents dans le dépôt principal et dans chaque worktree de ce sprint, dossier `web/assets/gift-cards/`. Ne pas recompresser.

## Vocabulaire

Deux axes distincts.

- **Univers graphique** `theme`: `kids` | `adults`. Choisit le PDF. Indépendant du produit vendu.
- **Type commercial** `kind`: `workshop` | `amount`. Atelier précis, ou montant libre. Pas de troisième type tant que Marius ne l’a pas nommé.

## Collection Payload `gift-cards`

Slug `gift-cards`. Montants en centimes, libellés admin en euros (`EurosField`), comme les réservations. Français simple. Pas d’accès public en lecture de liste.

| Champ | Type | Notes |
| --- | --- | --- |
| `code` | texte, unique, indexé | Voir « Code cadeau ». Jamais dans une URL publique listable. |
| `theme` | select `kids` \| `adults` | Univers graphique. |
| `kind` | select `workshop` \| `amount` | Type commercial. |
| `workshop` | relation `workshops`, facultatif | Renseigné si `kind = workshop`. |
| `initialCents` | nombre ≥ 0 | Montant d’achat. 0 interdit au passage `active` tant qu’un tarif n’est pas validé. |
| `balanceCents` | nombre ≥ 0 | Solde. Au plus `initialCents`. |
| `buyerName` | texte | Acheteur. |
| `recipientName` | texte | Bénéficiaire, imprimé après « Offert par : » si c’est bien le nom à offrir — sinon le champ acheteur/offrant dédié ci-dessous. |
| `fromName` | texte | Nom après « Offert par : ». |
| `deliveryEmail` | e-mail | Destinataire de l’envoi. |
| `message` | texte, facultatif | Message. Pas imprimé sur le PDF officiel tant que la maquette n’a pas de zone pour ça. |
| `purchasedAt` | date | Achat confirmé. |
| `expiresAt` | date, facultatif | Vide tant que la validité du global n’est pas réglée. Le PDF a une zone « Date de validité : ». |
| `status` | select | `draft` \| `pending` \| `active` \| `redeemed` \| `expired` \| `refunded` \| `cancelled`. |
| `stripeCheckoutSessionId` | texte, facultatif | Idempotence. |
| `stripePaymentIntentId` | texte, facultatif | Idempotence. |
| `redemptions` | tableau | Chaque ligne : date, `reservation` (relation), `cents`, note interne. |
| `deliveries` | tableau | Chaque ligne : date, destinataire, statut d’envoi, identifiant Resend. Pas de case « envoyé » cochée sans réponse réelle. |
| `origin` | select `online` \| `manual` | Achat en ligne ou saisie Marie. |

`draft` : brouillon admin, pas de code public, pas d’e-mail. `pending` : paiement Stripe commencé, carte non utilisable. `active` : payée ou saisie manuelle validée, solde > 0. `redeemed` : solde 0 après utilisations. `expired` : date dépassée, plus de débit. `refunded` et `cancelled` : plus de débit.

## Global `gift-shop`

Slug `gift-shop`. Vente publique **éteinte par défaut**.

- `enabled`: booléen, défaut `false`.
- `amounts`: liste de montants en centimes. **Vide** jusqu’à validation de Marie. Aucun prix d’exemple dans le code, les seeds ou l’interface.
- `validity`: texte ou durée **vide** par défaut. Marie la configure. Ne pas poser 12 mois ni une autre durée.
- `howToUse`: texte riche ou textarea, éditable, vide ou une phrase neutre sans tarif. Marie le rédige.

Tant que `enabled` est faux : pas de lien dans le menu, la page `/cartes-cadeaux/` répond comme une page non publiée (404 ou équivalent déjà utilisé pour une page éteinte), aucun bouton d’achat.

## Code cadeau

- Aléatoire, cryptographique (`crypto.randomBytes` ou équivalent), assez long pour n’être pas devinable (au moins 128 bits d’entropie), alphabet sans ambiguïté visuelle si on l’imprime.
- Unicité en base. Nouvelle tentative si collision.
- Jamais listé sur une page publique, un sitemap, un e-mail de log, ni une réponse d’API qui énumère les cartes.
- La vérification (saisie du code en caisse ou sur le site) est rate-limitée. Réponse identique si le code est inconnu, déjà vide, ou expiré : pas d’oracle qui confirme l’existence.
- L’admin peut afficher le code à Marie, pas au public.

## Paiement et création

- Une carte `online` ne passe `active` qu’après confirmation Stripe (webhook `checkout.session.completed` ou équivalent déjà utilisé pour les réservations).
- Le webhook est idempotent : le même événement ou le même `stripeCheckoutSessionId` ne crée pas une deuxième carte et ne renvoie pas un deuxième e-mail.
- Paiement abandonné, expiré ou en échec : la carte reste `pending` ou repasse `cancelled`. **Aucune consommation**, aucun débit de solde.
- Saisie `manual` par Marie : pas de Stripe. Elle fixe le montant. Pas d’e-mail client tant que l’aperçu n’a pas été validé sur l’adresse de test.

## Déduction

- Débit dans une transaction SQL : lire le solde, vérifier `status = active`, `balanceCents >= montant`, date non dépassée, puis écrire le nouveau solde et une ligne `redemptions` ensemble. Échec = rien n’est écrit.
- Le montant déduit sur la réservation continue d’alimenter `giftCents` (ou s’additionne au bon déjà saisi) pour que le reste à payer reste cohérent avec `remainderAfterGift`.
- Deux utilisations simultanées ne peuvent pas faire passer le solde sous zéro.
- Remboursement d’une réservation : règle à trancher avec Marius avant de recréditer. D’ici là, ne pas recréditer automatiquement.

## E-mails

Même direction artistique que `web/src/lib/mail-html.ts` : logo, fond crème, texte bordeaux, tesselles, couleur d’atelier s’il y a un atelier, adresse de l’atelier dans le lieu. PDF officiel en pièce jointe, non recompressé.

Aperçus **uniquement** vers `mariusfranck20@gmail.com`. Aucun envoi à un client, à un bénéficiaire réel, ni à Marie, tant que Marius n’a pas validé l’aperçu.

## Page publique

Route prévue : `/cartes-cadeaux/`. Masquée et non liée tant que `gift-shop.enabled` est faux. Pas de prix affiché tant que la liste des montants est vide.

## Branches et worktrees

Toutes partent de `e71fcaf`. Worktrees : `C:\Users\mariu\AndroidStudioProjects\unica-worktrees\`.

| Branche | Dossier | Rôle |
| --- | --- | --- |
| `feat/arrivee-15-min` | `arrivee-15-min` | Autre agent. Ponctualité. Ne pas y coder les cartes. |
| `feat/gift-cards-backend` | `gift-cards-backend` | Collection, global, webhook, débit atomique. |
| `feat/gift-cards-public` | `gift-cards-public` | Page et achat, éteints par défaut. |
| `feat/gift-cards-pdf-mail` | `gift-cards-pdf-mail` | Remplissage des zones PDF et e-mail. |
| `feat/gift-cards-admin` | `gift-cards-admin` | Écrans Marie, saisie manuelle. |
| `sprint/cartes-cadeaux-contrat` | `cartes-cadeaux-contrat` | Ce document seulement. |

Ne pas committer les PDF, les `.tmp-*`, ni les fichiers déjà modifiés sur `main` dans le dépôt principal. Le dépôt de travail `Unica-Mosaic` reste sur `main` avec le travail non commité : ne pas le reset.

## Hors de ce sprint

Pas de mise en production des cartes. Pas de `git pull` ni de redéploiement VPS pour ce sujet. Service production consulté le 15 décembre : actif, non modifié par ce tour.

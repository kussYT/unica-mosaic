import { site } from './site'

export const editorial = {
  'page-accueil': {
    label: 'Accueil',
    sections: [
      { label: 'Ouverture', fields: {
        heroTitle: ['Titre principal', 'L’art de\nrecoller'],
        heroAccent: ['Titre principal · en italique', 'les morceaux.'],
        heroLink: ['Bouton des créations', 'Découvrir les créations sur mesure'],
        heroPhotos: ['Photos principales', 'photos'],
        introVideo: ['Vidéo d’introduction (MP4 ou WebM)', 'video'],
        introPoster: ['Image de couverture de la vidéo', 'photo'],
      } },
      { label: 'Cartes et créations', fields: {
        creationsCard: ['Carte Créations', 'Créations sur mesure'],
        creationsCardPhoto: ['Photo de la carte Créations', 'photo'],
        workshopsCard: ['Carte Ateliers', 'Ateliers'],
        workshopsCardPhoto: ['Photo de la carte Ateliers', 'photo'],
        kidsCard: ['Carte Mosaic Kids', 'Mosaic Kids'],
        kidsCardPhoto: ['Photo de la carte Mosaic Kids', 'photo'],
        ribbon: ['Mots du ruban (un par ligne)', 'FAIT MAIN\nPIÈCES UNIQUES\nSUR MESURE\nATELIERS CRÉATIFS'],
        universeEyebrow: ['Surtitre de l’univers', 'BIENVENUE DANS L’UNIVERS UNICA'],
        universeTitle: ['Titre de l’univers', 'De petits morceaux.'],
        universeAccent: ['Titre de l’univers · en italique', 'De grandes possibilités.'],
        creationsEyebrow: ['Surtitre des créations', 'IMAGINER L’UNIQUE'],
        creationsTitle: ['Titre des créations', 'Vos envies,\nen mosaïque.'],
        creationsPhotos: ['Photos des créations', 'photos'],
        workshopsEyebrow: ['Surtitre des ateliers', 'FAIRE DE SES MAINS'],
        workshopsTitle: ['Titre des ateliers', 'Le plaisir\nde créer ensemble.'],
        workshopsPhotos: ['Photos des ateliers', 'photos'],
      } },
      { label: 'Ateliers et calendrier', fields: {
        catalogueEyebrow: ['Surtitre des quatre ateliers', 'ON SE RETROUVE À L’ATELIER ?'],
        catalogueTitle: ['Titre des quatre ateliers', 'Un moment pour soi.'],
        catalogueAccent: ['Titre des quatre ateliers · en italique', 'Une création à soi.'],
        catalogueLink: ['Lien vers le catalogue', 'Tous les ateliers'],
        calendarEyebrow: ['Surtitre du calendrier', 'QUAND ON SE RETROUVE'],
        calendarTitle: ['Titre du calendrier', 'Le calendrier'],
        calendarAccent: ['Titre du calendrier · en italique', 'de l’atelier.'],
      } },
      { label: 'Marie et contact', fields: {
        studioEyebrow: ['Surtitre', 'MARIE, À L’ATELIER UNICA'],
        studioTitle: ['Titre', 'La tradition\na de beaux'],
        studioAccent: ['Titre · en italique', 'jours devant elle.'],
        studioIntroduction: ['Présentation de Marie', site.studio.introduction],
        studioText: ['Présentation de l’atelier', 'Une pièce décorative, un projet sur mesure ou un atelier : chaque création commence par l’envie d’assembler autrement.'],
        studioLink: ['Lien vers les créations', 'Entrer dans l’univers UNICA'],
        studioPhotos: ['Photos du studio', 'photos'],
        contactTitle: ['Titre de l’invitation', 'Et si on créait quelque chose ensemble ?'],
        contactText: ['Texte de l’invitation', 'Une idée, une envie, un projet encore un peu flou ? Tout commence par une conversation.'],
      } },
    ],
  },
  'page-ateliers': {
    label: 'Page Ateliers',
    sections: [
      { label: 'Présentation', fields: {
        eyebrow: ['Surtitre', 'DU TEMPS POUR CRÉER. DU PLAISIR À PARTAGER.'],
        title: ['Titre', 'On recolle.\nOn crée.'],
        accent: ['Titre · en italique', 'On se retrouve.'],
        introduction: ['Introduction', 'Choisir ses couleurs, assembler ses idées et voir naître quelque chose de ses mains. Bienvenue aux ateliers UNICA.'],
        photo: ['Photo d’ouverture', 'photo'],
        listEyebrow: ['Surtitre du catalogue', 'LES ATELIERS UNICA'],
        listTitle: ['Titre du catalogue', 'À chacun'],
        listAccent: ['Titre du catalogue · en italique', 'son petit morceau.'],
        listText: ['Introduction du catalogue', 'Des univers différents, un même plaisir : faire de ses mains. Découvrez l’esprit de chaque atelier.'],
      } },
      { label: 'Déroulement', fields: {
        stepsEyebrow: ['Surtitre', 'L’ESPRIT D’UN ATELIER'],
        stepsTitle: ['Titre', 'Un morceau après l’autre.'],
        stepOne: ['Première étape', 'On s’inspire'],
        stepOneText: ['Texte de la première étape', 'Des matières, des couleurs et des exemples pour laisser venir les idées.'],
        stepTwo: ['Deuxième étape', 'On compose'],
        stepTwoText: ['Texte de la deuxième étape', 'On découvre le geste, on assemble et on donne sa propre personnalité à la création.'],
        stepThree: ['Troisième étape', 'On partage'],
        stepThreeText: ['Texte de la troisième étape', 'Un moment autour de la table, des échanges et le plaisir de voir son idée prendre forme.'],
      } },
      { label: 'Questions et groupes', fields: {
        faqEyebrow: ['Surtitre des questions', 'AVANT DE SE LANCER'],
        faqTitle: ['Titre des questions', 'Les petites'],
        faqAccent: ['Titre des questions · en italique', 'questions.'],
        dateQuestion: ['Question sur les dates', 'Comment connaître les prochaines dates ?'],
        dateAnswer: ['Réponse sur les dates', 'Les dates confirmées sont listées dans l’agenda de cette page. S’il est vide, aucune session n’est programmée.'],
        kidsQuestion: ['Question sur les enfants', 'Quel atelier choisir pour un enfant ?'],
        kidsAnswer: ['Réponse sur les enfants', 'Pixel Kids est l’univers dédié aux enfants. L’âge conseillé et les conditions d’accompagnement seront précisés pour chaque séance.'],
        groupQuestion: ['Question sur les groupes', 'Peut-on imaginer un atelier en groupe ?'],
        groupAnswer: ['Réponse sur les groupes', 'Une envie de moment créatif à plusieurs ? Préparez votre demande en indiquant l’occasion, le nombre de participants et la période souhaitée.'],
        contactTitle: ['Titre de l’invitation', 'Une envie de créer à plusieurs ?'],
        contactText: ['Texte de l’invitation', 'Un anniversaire, une occasion particulière ou simplement le plaisir de se retrouver autour d’une table.'],
      } },
    ],
  },
  'page-creations': {
    label: 'Page Créations',
    sections: [{ label: 'Présentation', fields: {
      title: ['Titre', 'Créations sur mesure'],
      introduction: ['Introduction', 'Sélectionnez une photo pour l’agrandir.'],
      contactLink: ['Bouton de contact', 'Parler de mon projet sur mesure'],
    } }],
  },
  'page-boutique': {
    label: 'Page Boutique',
    sections: [{ label: 'Présentation', fields: {
      eyebrow: ['Surtitre', 'LA BOUTIQUE UNICA'],
      title: ['Titre', 'Mosaic Kids'],
      introduction: ['Introduction', 'Des kits pour créer une mosaïque à la maison.'],
      emptyTitle: ['Titre si aucun produit publié', 'Les kits arrivent.'],
      emptyText: ['Texte si aucun produit publié', 'Les kits Mosaic Kids seront présentés ici dès leur publication.'],
    } }],
  },
  'page-contact': {
    label: 'Page Contact',
    sections: [{ label: 'Présentation', fields: {
      eyebrow: ['Surtitre', 'TOUT COMMENCE PAR UNE ENVIE'],
      title: ['Titre', 'Une idée ?'],
      accent: ['Titre · en italique', 'Parlons-en.'],
      introduction: ['Introduction', 'Une pièce pour chez vous, un cadeau à imaginer, un moment à partager… Racontez-nous le petit morceau d’histoire que vous avez en tête.'],
      formTitle: ['Titre du formulaire', 'Votre projet, en quelques mots.'],
      photo: ['Photo', 'photo'],
      caption: ['Légende de la photo', 'LES BELLES HISTOIRES COMMENCENT PAR UN PREMIER MORCEAU.'],
    } }],
  },
  navigation: {
    label: 'Menu et pied de page',
    sections: [
      { label: 'Menu', fields: {
        creations: ['Lien Créations', 'Les créations'],
        workshops: ['Lien Ateliers', 'Les ateliers'],
        shop: ['Lien Boutique', 'Boutique'],
        studio: ['Lien vers l’atelier de Marie', 'L’univers UNICA'],
        contact: ['Bouton Contact', 'Parlons de votre projet'],
      } },
      { label: 'Pied de page', fields: {
        footerTitle: ['Première ligne', 'Des mains, de la matière.'],
        footerAccent: ['Deuxième ligne · en italique', 'Et beaucoup de caractère.'],
        footerContact: ['Lien Contact', 'Écrivons la suite ensemble'],
        footerSignature: ['Signature', 'Fait de petits morceaux. Et de grandes idées.'],
      } },
    ],
  },
} as const

export type EditorialPage = keyof typeof editorial

const [menu, footer] = editorial.navigation.sections
export const frameDefaults = Object.fromEntries(
  Object.entries({ ...menu.fields, ...footer.fields }).map(([key, [, value]]) => [key, value]),
) as Record<keyof typeof menu.fields | keyof typeof footer.fields, string>

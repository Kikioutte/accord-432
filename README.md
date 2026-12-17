# Accord 432

Lecteur web hors ligne pour fichiers audio locaux. Les imports restent dans le navigateur. Les deux épisodes de pluie sont lus en ligne depuis leurs hébergeurs uniquement sur demande. Aucun MP3 n’est publié dans le dépôt. La lecture peut utiliser le réseau mobile et le cache temporaire du navigateur.

Sur iPhone : ouvrir le site dans Safari, ajouter à l’écran d’accueil, ouvrir l’app, puis importer les morceaux ou un pack compatible depuis Fichiers.

## Ma collection · 49 titres

Choisir un filtre puis « Écouter à la suite ». Une recherche limite aussi la file. Le lecteur lit les titres disponibles dans l’ordre et s’arrête après le dernier. Toucher un morceau démarre la file à cet endroit.

Les 49 titres sont reconnus par empreinte dans les imports. On peut également ouvrir le ZIP original depuis Fichiers pour la session. Cette option lit les morceaux directement dans le ZIP sans les recopier dans IndexedDB. Le système peut télécharger le ZIP si celui-ci est dans le cloud. Il faut le rouvrir après un rechargement.

En l’absence de fichiers locaux, huit flux publics sont disponibles auprès des artistes. Aucun MP3 privé ni ZIP ne figure sur le site. Les fiches des artistes restent accessibles volontairement dans les informations. Les deux ambiances de pluie restent indépendantes de la file musicale.

## Comment lire les mesures

Les mesures portent sur les MP3 de référence. Une version en streaming peut différer. Le filtre « La ≈ 432 Hz » est une estimation de l’accordage et ne certifie pas l’intention du musicien. Le filtre « Non confirmé » inclut aussi les cas ambigus, les tempéraments différents et les morceaux avec peu de notes stables.

- Analyse mono à 4 kHz par fenêtres de dix secondes complètes. Sur chaque seconde, jusqu’à huit pics dominants entre 75 et 1 250 Hz sont comparés à la grille tempérée du la à 432 Hz. Les écarts, exprimés en centièmes de demi-ton, sont regroupés modulo 100 et pondérés par la racine de l’amplitude relative.
- Le groupe « La ≈ 432 Hz » exige un mode lissé à ±5 cents, au moins 40 % du poids à ±8 cents et au moins 65 % de fenêtres cohérentes (mode à ±9 cents et plus de 32 % du poids à ±8 cents).
- Le filtre de pic est indépendant. À chaque fenêtre complète, le niveau à 432 Hz doit dépasser la médiane de 424 à 440 Hz de 15 dB et être à moins de 60 dB du maximum spectral. Ce test ne prouve pas une tonalité continue seconde par seconde.

## Activer la lecture privée

Dans « Ma collection », toucher « Activer les 49 titres », sélectionner le fichier de clé JSON privé et saisir une seule fois son mot de passe. Utiliser directement l’app installée sur l’écran d’accueil. La clé non exportable est mémorisée dans IndexedDB sur cet appareil lorsque le navigateur le permet. Après effacement du stockage, changement de navigateur ou réinstallation, réutiliser le fichier et le mot de passe. « Oublier la clé » retire cet accès du lecteur. Cela ne verrouille pas les imports locaux ni les flux publics.

Le site sert des fichiers chiffrés AES-256-GCM. Chaque morceau possède son propre vecteur d’initialisation et son identifiant est authentifié. Le fichier privé contient la clé protégée par mot de passe. Ne jamais le commettre. Les fichiers chiffrés sont publics, comme les titres et les artistes. L’application déchiffre un morceau complet en mémoire et prépare le suivant, sans ajouter les morceaux au cache hors connexion. La durée du démarrage dépend du débit. Le navigateur peut utiliser des fichiers temporaires.

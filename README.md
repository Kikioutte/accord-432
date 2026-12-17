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

Dans « Ma collection », toucher « Activer les 49 titres » et entrer le mot de passe. Ouvrir directement l’app depuis l’écran d’accueil sur iPhone. Les accès déjà activés restent valables. La clé non exportable est mémorisée dans IndexedDB si le navigateur le permet. Après effacement des données, réinstallation ou changement d’appareil, saisir de nouveau le mot de passe. Le verrouillage retire l’accès privé de ce navigateur. Les imports locaux et les flux publics restent accessibles.

Les morceaux et la clé audio sont chiffrés avec AES-256-GCM. Le mot de passe sert à dériver une clé de protection par PBKDF2-SHA-256 (2 400 000 itérations). Le site ne reçoit pas le mot de passe. Le dépôt public permet les essais hors ligne sur les données chiffrées. Utiliser un mot de passe long, aléatoire et réservé au lecteur. Le lecteur prépare le titre suivant en mémoire sans enregistrer les MP3 dans le cache hors connexion.

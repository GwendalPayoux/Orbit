# Orbit 0.6 — Gaming Library

Orbit réunit les jeux installés sur vos disques dans une bibliothèque de bureau. Interface en nuances de gris, pochettes, fond animé en parallaxe, tri, favoris, évaluations personnelles et carnet de suivi. Windows est la plateforme de détection la plus complète ; Steam et Epic sont aussi recherchés dans leurs emplacements macOS, Steam sous Linux.

## Utiliser Orbit

- Synchronisation automatique au démarrage, désactivable dans les préférences, et bouton **Synchroniser mes jeux**.
- Filtres par plateforme, favoris, jeux terminés et jeux récemment lancés.
- Tri par dernier lancement, ordre alphabétique dans les deux sens, note et temps de jeu.
- Une fiche par titre ; lorsque plusieurs plateformes possèdent le même titre installé, choisir l’installation à utiliser dans sa fiche.
- Évaluation de 1 à 5 étoiles et statut À jouer / En cours / Terminé / En pause / Abandonné.
- Carnet de notes enregistré automatiquement après la saisie et avant la fermeture normale de la fiche ou d’Orbit.
- Ajout manuel d’un jeu et sélection d’un autre exécutable pour les configurations non reconnues.

Les jeux sont lancés par leur protocole Steam, Epic ou Ubisoft lorsqu’il est disponible, par leur identifiant de package Xbox ou par un exécutable installé. Les launchers d’origine peuvent rester nécessaires à l’authentification, aux mises à jour et au DRM. Orbit ne contourne pas ces mécanismes et ne se connecte à aucun compte de jeu.

## Détection des bibliothèques

| Source | Informations utilisées |
| --- | --- |
| Steam | `libraryfolders.vdf`, `appmanifest_*.acf`, répertoires installés ; suivi des bibliothèques placées sur d’autres disques |
| Epic Games | Manifestes `.item` avec emplacement et exécutable installés ; exclusion des DLC et installations incomplètes |
| Xbox | Packages Windows et fichiers `MicrosoftGame.config` dans `XboxGames` ; activation par AUMID si disponible |
| Ubisoft Connect / Uplay | Enregistrements d’installation Windows et identifiants de lancement Ubisoft |
| EA / Origin | Enregistrements Windows et dossiers d’installation EA Games / Origin Games |
| Battle.net | Enregistrements Windows et dossiers Blizzard identifiés par `.build.info` |
| GOG | Enregistrements d’installation Windows lorsqu’ils sont disponibles |

Le scan parcourt les métadonnées et emplacements de bibliothèques connus sur les volumes montés et accessibles. Il n’importe plus tous les `.exe` du PC. Les launchers eux-mêmes, outils courants et composants techniques sont exclus. Les bibliothèques Steam personnalisées peuvent être ajoutées via **Préférences → Ajouter un dossier de jeux**.

Cette détection ne garantit pas la prise en charge exhaustive de toutes les versions de clients, installations portables, jeux protégés ou montages réseau. EA, Battle.net et certains jeux Ubisoft utilisent un exécutable détecté dans le dossier du jeu : la fiche permet de le corriger. Les plateformes Windows ne sont pas annoncées comme nativement détectées sous Linux/macOS.

L’historique local Steam (`userdata/*/config/localconfig.vdf`) fournit la dernière partie et le temps de jeu lorsqu’ils sont disponibles. Si plusieurs profils Steam locaux existent, les valeurs les plus récentes/grandes sont retenues ; aucun identifiant de compte n’est envoyé en ligne. Pour les autres plateformes, l’historique commence avec Orbit ou reprend le temps enregistré par les versions précédentes.

Un jeu absent après un scan réussi sort de la collection installée, mais ses notes et son évaluation sont conservées pour une réinstallation. En cas d’informations Windows inaccessibles, les anciennes installations encore présentes sont conservées plutôt que supprimées arbitrairement.

## Pochettes

Orbit privilégie les images déjà présentes dans l’installation, puis les visuels publics Steam. Un identifiant Steam connu donne accès à son image ; pour les autres titres, une recherche publique est effectuée et seule une correspondance exacte du nom est acceptée. Une absence de résultat conserve une présentation avec initiales. Une image personnelle PNG/JPEG/WebP peut être choisie dans la fiche.

Les pochettes sont mises en cache dans `userData/covers`. Seuls le titre du jeu et, le cas échéant, son identifiant Steam sont utilisés pour les recherches ; vos notes, évaluations et chemins de fichiers ne sont pas envoyés. L’accès aux pochettes en ligne est désactivable. Les images doivent avoir une signature d’image reconnue et ne pas dépasser 5 Mo. Les visuels appartiennent à leurs ayants droit ; leur source est indiquée dans la fiche.

## Mouvement et données personnelles

Le fond combine des couches animées et un déplacement discret au pointeur. Le mouvement peut être désactivé et respecte `prefers-reduced-motion`. Les thèmes gris profond, gris clair et système sont disponibles.

Les notes, favoris, statuts et temps sont conservés dans le fichier local `library.json` du répertoire Electron `userData`. Le suivi automatique des processus reste actif tant qu’Orbit est ouvert, y compris minimisé ; il mesure la présence d’un processus, pas exclusivement le temps au premier plan. Les fichiers de lancement intermédiaires, jeux Wine/Proton et processus protégés peuvent limiter ce suivi.

## Migration depuis Orbit 0.5

La première ouverture crée `library-before-gaming.json` sans écraser une sauvegarde existante. Les jeux et leurs informations compatibles sont repris ; l’ancienne collection généraliste, les rubriques et les routines restent archivées dans `legacy` du fichier de données. Elles ne sont plus affichées dans l’interface gaming. Aucun logiciel ni fichier de jeu n’est désinstallé ou supprimé.

## Développement et distribution

```sh
npm install
npm start
npm test
npm run dist
```

Node.js 22+ est nécessaire. Ouvrir `ui/index.html` dans un navigateur affiche un aperçu avec des jeux d’exemple, sans analyser ni lancer les logiciels du PC. Les pochettes de cet aperçu proviennent de Steam lorsque l’accès réseau est disponible.

L’installateur Windows local est `dist/Orbit Setup 0.12.1.exe`. Le moteur de mise à jour utilise les Releases publiques de [GwendalPayoux/Orbit](https://github.com/GwendalPayoux/Orbit). Les versions publiées sont détectées dans le panneau **Mises à jour** ; le téléchargement et le redémarrage nécessitent un clic. Le workflow GitHub construit les cibles Windows NSIS, macOS DMG/ZIP et Linux AppImage. Voir [le guide de publication](docs/updates.md) pour les signatures et les manifestes. Le certificat de signature Windows et la signature/notarisation Apple ne sont pas configurés par ces sources.

## Vérifications

81 tests unitaires et d’intégration couvrent les anciens modèles de données, la migration gaming, Steam multi-bibliothèques, les manifestes Epic et Xbox, les sources Windows, les évaluations, la conservation des notes, l’état installé, les pochettes et les mises à jour. Le script `scripts/verify-gaming-ui.cjs` teste le tri, la recherche, les plateformes, les notes, les étoiles, les favoris, le lancement simulé et les préférences ; `scripts/verify-updates-ui.cjs` conserve la vérification du panneau de mise à jour. Ces scripts nécessitent Playwright.

`scripts/verify-desktop.cjs` vérifie Electron réel dans un profil temporaire : sauvegarde de migration, bibliothèque limitée aux jeux, notes/évaluations persistantes, processus Windows et enregistrement avant fermeture. La détection réelle du poste de développement a trouvé 52 jeux sur trois volumes et six plateformes, ainsi qu’un historique pour les 34 jeux Steam. Un aperçu natif a été rendu avec de vraies pochettes récupérées en ligne ; aucun jeu tiers n’a été lancé par les tests.

Les lancements effectifs sur chaque client, la mise à jour complète sur un poste propre et l’interface sur de vraies machines macOS/Linux restent à valider.

## Dashboard (0.9.1)

Orbit s’ouvre sur un dashboard adapté aux écrans portrait : horloge, derniers jeux, notes, tâches et événements locaux. Les données sont sauvegardées dans la bibliothèque et les notes sont enregistrées avant la fermeture et la mise à jour. Le fond est fixe, les panneaux translucides et les images des jeux monochromes.

Collez un lien Spotify dans le widget musique pour afficher le lecteur officiel. Gmail et Google Agenda sont accessibles par des boutons vers le navigateur ; aucune synchronisation Google n’est encore configurée et aucun compteur de mails fictif n’est affiché. Une application OAuth Google est nécessaire pour lire ces données dans Orbit.

Les doublons existants sont fusionnés au démarrage et après synchronisation, en privilégiant la fiche officielle. La sauvegarde `library-before-dashboard.json` conserve les données précédentes. Les pochettes manquantes sont recherchées aussi sur Wikipedia (titre correspondant), puis remplacées par l’icône locale quand elle est disponible. Les sources sont indiquées dans la fiche.

Vérifications supplémentaires : `node scripts/verify-dashboard-ui.cjs` (Playwright), portrait 1080 × 1920 et fenêtre 480 × 900, persistance des notes/tâches/événements et nuances de gris.

### Interface native (0.9.1)

La fenêtre est translucide et sans barre de titre système. Ses contrôles personnalisés conservent les commandes de réduction, agrandissement/restauration et fermeture avec sauvegarde des notes. Windows 10 utilise une transparence simple ; le flou Acrylic nécessite Windows 11 22H2+, et macOS utilise vibrancy. La transparence Linux dépend du compositeur. Aucun réglage d’opacité globale n’est appliqué au texte.

La police [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) est intégrée dans `ui/fonts` avec sa licence OFL. La navigation comprend accueil, bibliothèque et paramètres ; ajout de jeux et mises à jour se trouvent dans les paramètres. L’heure précède les widgets musique et agenda.

## Google et favoris (0.9.1)

Le dashboard réunit les derniers jeux joués et une section Favoris (huit accès rapides, avec accès à la collection complète). Les étoiles des lignes du dashboard modifient les favoris existants de la bibliothèque.

Les paramètres Google permettent d’importer un client OAuth Desktop, de se connecter dans le navigateur, d’actualiser et de déconnecter le compte. Le dashboard lit les métadonnées des huit derniers messages de la boîte de réception et les événements des agendas sélectionnés sur les trente prochains jours. Aucun envoi de mail ni modification d’événement n’est implémenté. Les accès demandés sont `gmail.metadata`, `calendar.events.readonly` et `calendar.calendarlist.readonly`.

Voir [la configuration Google](docs/google-setup.md). Aucun client OAuth commun n’est fourni dans le dépôt. La configuration et les jetons importés restent chiffrés dans le profil utilisateur (`google/client.enc` et `google/session.enc`), hors de `library.json`. Les données Google affichées restent en mémoire. La suppression de la connexion locale n’annule pas à elle seule l’autorisation côté Google : le bouton de gestion des autorisations permet aussi de la révoquer. Sous Linux, le stockage de secours `basic_text` est refusé.

Le client utilise PKCE S256, une valeur state aléatoire et un serveur temporaire lié à `127.0.0.1` pour le retour OAuth. La session n’est jamais transmise au renderer. Les erreurs d’API sont séparées par service, et une réponse ancienne ne peut pas restaurer des mails après une déconnexion. Les tests incluent le retour OAuth local, le stockage chiffré, l’expiration, les consentements partiels, l’annulation, les réponses 401/403 et la déconnexion pendant synchronisation. La connexion à un compte Google réel nécessite encore la configuration initiale et le consentement de son titulaire.

Vérification UI complémentaire : `node scripts/verify-google-ui.cjs` (Playwright), ajout/retrait des favoris, configuration/connexion simulées, affichage textuel des métadonnées, liens et déconnexion. Aucun mail personnel n’est utilisé par les tests.

### Playlists Spotify (0.10.1)

Les playlists du compte sont affichées sous le lecteur. Les liens manuels et le choix d’appareil ont été retirés du dashboard. Le bouton Lire prépare le moteur intégré et dirige la lecture vers Orbit ; les commandes de dépannage se trouvent dans les paramètres Spotify. Les anciennes données de liens restent conservées dans le profil, sans interface de saisie.

## Lecteur Spotify personnalisé et autonome (0.10.0)

Le dashboard propose un lecteur propre à Orbit : pochette, métadonnées et lien vers Spotify, état de lecture, progression, précédent/suivant, volume/muet, aléatoire et répétition. Son habillage gris et sa base organique sont inspirés de la référence de design. Les pochettes ne sont ni filtrées ni recadrées et les logos monochromes sont les ressources officielles Spotify, avec attribution dans `ui/assets/spotify-attribution.txt`.

Le lecteur utilise le Web Playback SDK officiel dans Electron for Content Security avec Widevine. Le son peut être lu directement dans Orbit, ou sur un autre appareil Spotify Connect. Aucun fichier audio n’est extrait et la lecture hors ligne n’est pas prise en charge. Les commandes nécessitent Spotify Premium, une application Spotify et le consentement de l’utilisateur. Voir [la configuration Spotify](docs/spotify-setup.md). Les autorisations sont `streaming`, `user-read-email`, `user-read-private`, `user-read-playback-state`, `user-modify-playback-state`, `playlist-read-private` et `playlist-read-collaborative` ; aucune modification de playlist n’est demandée.

Les jetons et la configuration sont chiffrés dans le profil utilisateur (`spotify/client.enc`, `spotify/session.enc`) avec le stockage sécurisé du système. Le dashboard ne reçoit aucun jeton ; seul le processus audio isolé reçoit un jeton d’accès de courte durée nécessaire au SDK, jamais le jeton de renouvellement. Un fichier d’amorçage local `spotify/pending-client-id.json` peut contenir uniquement un Client ID public ; Orbit l’importe et le chiffre au démarrage puis retire le fichier d’amorçage. Un Client ID différent n’écrase pas une configuration existante. Aucune valeur personnelle n’est intégrée au dépôt.

La progression est extrapolée visuellement entre les états confirmés par Spotify. L’état est actualisé toutes les quinze secondes lorsque la fenêtre est visible, les appareils environ toutes les minutes et les playlists environ toutes les dix minutes ; les commandes sont confirmées par une lecture d’état et une vérification complémentaire après leur exécution. Les réponses 204, 401, 403, 404 et 429 sont prises en compte, le délai Retry-After est respecté et une déconnexion empêche les réponses anciennes de restaurer les données.

Vérifications : `node --test` (81 tests), `node scripts/verify-spotify-player-ui.cjs` (contrôles et appareils simulés, portrait et fenêtre étroite), `node scripts/verify-spotify-native.cjs` (import du Client ID, chiffrement réel du système, contrôles déconnectés et persistance), disposition des playlists sous le lecteur et absence des anciennes commandes. Ces tests n’utilisent ni compte Spotify personnel ni lecture audio réelle.

### Moteur audio et signature DRM

La version 0.10.1 utilise directement le lecteur intégré au clic sur Lire. Widevine est installé au premier démarrage du lecteur et le reste du dashboard demeure utilisable pendant cette opération. Une reconnexion Spotify est nécessaire pour autoriser le streaming. Voir [le guide DRM](docs/spotify-drm-signing.md) pour le compte Castlabs EVS et les secrets GitHub requis avant une publication Windows/macOS. La lecture réelle reste à valider avec un compte Premium et une version signée.

`node scripts/verify-spotify-drm.cjs` vérifie le chargement réel de Widevine et MediaKeys. `node scripts/verify-spotify-audio-native.cjs` vérifie le processus isolé avec le vrai moteur DRM et un SDK simulé. Ces scripts nécessitent Playwright.



## Dashboard et préférences (0.11.0)

La colonne gauche contient Spotify, Google Agenda et les mails ; la colonne droite contient les jeux récents, favoris, notes puis tâches. Les numéros de semaine Google sont exclus. Les préférences sont divisées en Général, Bibliothèque, Spotify et Google, avec navigation au clavier et configuration avancée repliée.

Les commandes locales disponibles (lecture/pause, précédent/suivant, position et volume) passent par le SDK. Les états du lecteur portent un numéro de révision pour rejeter les événements tardifs. Les réponses HTTP de commandes réussies ne sont pas analysées comme des données JSON. L’API reste utilisée pour les playlists, le démarrage d’un contexte, l’aléatoire et la répétition.


### Widgets compacts (0.11.1)

La sélection d’une playlist dans le lecteur gris, entre le volume et le logo Spotify, lance directement la lecture. Le filtre, le compteur et le bouton Lire la playlist sont retirés. Les listes Gmail et Google Agenda montrent trois lignes à la fois, avec défilement vers les autres éléments. L’agenda local n’est plus affiché. Le lien Gmail figure dans l’en-tête du widget. Les titres Notes et Tâches remplacent les anciens intitulés.

## Écran de démarrage (0.12.0)

Dans Préférences → Général, choisissez un écran et l’option Démarrer agrandi. Le bouton Appliquer maintenant utilise immédiatement ces réglages. Le choix est enregistré dans le profil et s’applique aussi au lancement par le système. Un écran déconnecté entraîne un repli sur l’écran principal. La fenêtre est centrée dans l’espace de travail avant son agrandissement ; la barre des tâches reste accessible.

`node scripts/verify-window-placement-native.cjs` vérifie les écrans réels, la persistance et le placement au relancement avec un profil temporaire. Les tests unitaires couvrent également un écran portrait à coordonnées négatives, le repli et les petits espaces de travail.


### Présentation du dashboard (0.12.1)

Le lecteur Spotify apparaît sans cadre en verre ni en-tête extérieur. L’agenda présente le mois, la semaine actuelle et des pastilles de date pour les rendez-vous. Le bloc Accès rapides, au-dessus des jeux récents, ouvre YouTube, ChatGPT, Canva et Crunchyroll dans le navigateur par défaut via la liste de services autorisés du processus principal.


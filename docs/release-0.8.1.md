# Orbit 0.8.1 — Dashboard et liens Spotify

- Deux colonnes indépendantes : agenda, puis liste des mails à gauche ; derniers jeux joués, puis favoris à droite. Les tâches et les notes suivent dans leurs colonnes respectives.
- Sur une fenêtre étroite, chaque groupe reste dans le même ordre de lecture, sans débordement horizontal.
- Jusqu’à 50 liens Spotify enregistrés et nommés : playlists, albums, titres et épisodes.
- Sélecteur pour retrouver un lien, renommage, suppression du raccourci local et ouverture du lien sélectionné dans Spotify via le navigateur.
- L’ancien lien Spotify est conservé automatiquement. La dernière sélection est retrouvée après redémarrage ; les variantes de partage d’un même lien ne créent pas de doublon.

La sélection charge le lecteur officiel correspondant ; lancez ensuite la lecture dans Spotify. Cette version utilise les liens enregistrés, sans connexion OAuth Spotify dans Orbit. Une intégration complète nécessiterait un client Spotify et les autorisations appropriées ; le contrôle de lecture par API nécessite Premium. Les possibilités du lecteur intégré restent celles proposées par Spotify.

55 tests automatisés réussis, avec vérifications d’interface supplémentaires : ordre des blocs, enregistrement et sélection des liens, renommage, suppression, dédoublonnage des URL et persistance après rechargement.

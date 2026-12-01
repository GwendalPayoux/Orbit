# Orbit 0.7.0 — Votre espace personnel

- Dashboard pensé pour les écrans portrait, panneaux translucides arrondis et fond fixe.
- Toutes les illustrations de jeux sont affichées en nuances de gris, y compris au survol.
- Horloge locale, reprise des derniers jeux, notes personnelles, tâches et agenda local persistants.
- Lecteur officiel Spotify à partir d’un lien de playlist, album, titre ou épisode. Les fonctionnalités de lecture dépendent de Spotify et de la connexion de l’utilisateur.
- Accès directs à Gmail et Google Agenda dans le navigateur. Les messages et les événements Google ne sont pas synchronisés dans cette version : une application OAuth Google reste à configurer pour activer cette intégration.
- Fusion des doublons par identité de plateforme, variantes typographiques du titre, exécutable ou emplacement manuel situé dans le dossier officiel. Priorité au jeu du launcher, conservation des notes, favoris et historique. Les suites et éditions distinctes restent séparées.
- Sauvegarde de la bibliothèque avant la migration dans `library-before-dashboard.json`.
- Pochettes Steam, puis images de référence Wikipedia avec titre correspondant, puis icône du jeu installé. Une image Internet ne peut pas être garantie pour chaque titre ; l’image personnelle reste disponible.

Les données du dashboard restent sur cet ordinateur. Le lecteur Spotify charge du contenu depuis Spotify. Les recherches d’images en ligne envoient le titre du jeu à Steam/Wikipedia et peuvent être désactivées dans les préférences.

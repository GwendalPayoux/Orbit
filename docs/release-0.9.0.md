# Orbit 0.9.0 — Votre lecteur Spotify

- Lecteur personnalisé aux formes arrondies et à la base organique, inspiré de votre référence : pochette, titre, artiste, appareil, progression et volume.
- Connexion Spotify Premium via le navigateur, PKCE S256, jetons chiffrés sur le PC, reconnexion et déconnexion.
- Commandes : lecture/pause, titre précédent/suivant, déplacement dans le morceau, volume/muet, aléatoire et répétition de la playlist ou du titre.
- Choix et transfert vers un appareil Spotify Connect disponible, avec respect des commandes et du volume pris en charge par cet appareil.
- Playlists du compte avec filtre et lecture directe. Les liens déjà enregistrés sont conservés et peuvent être lancés sur l’appareil sélectionné.
- Gestion des appareils absents ou restreints, des permissions refusées, des sessions expirées et des limites Spotify avec Retry-After.
- Les jetons restent dans le processus principal et les données de lecture ne sont pas ajoutées à la bibliothèque de jeux.

## Première connexion

Une application Spotify configurée avec Web API est nécessaire. Ajoutez la Redirect URI `http://127.0.0.1:43821/spotify/callback`, enregistrez son Client ID dans les paramètres d’Orbit, puis connectez votre compte Premium. Aucun Client Secret n’est utilisé. [Guide Spotify](https://github.com/GwendalPayoux/Orbit/blob/main/docs/spotify-setup.md).

Ouvrez Spotify sur le PC, dans un navigateur compatible ou sur un appareil Spotify Connect, puis actualisez les appareils dans Orbit. Le son reste lu par Spotify sur l’appareil choisi ; Orbit fournit son interface de commande personnalisée. Cette version ne crée pas de moteur de streaming audio intégré à Electron. Le lecteur web officiel reste disponible en repli lorsque le compte n’est pas connecté.

Les pochettes et le logo Spotify sont affichés sans modification, conformément aux règles d’attribution et d’affichage de Spotify. L’habillage et les commandes d’Orbit restent en nuances de gris.

67 tests automatisés réussis et vérifications UI/natives complémentaires. Les scénarios de lecture et OAuth sont vérifiés avec des données et appareils simulés ; la validation sur un compte Spotify personnel exige la connexion et le consentement de son titulaire après installation.

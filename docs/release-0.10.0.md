# Orbit 0.10.0 — Lecteur Spotify autonome

- Intégration du SDK officiel Spotify Web Playback dans un processus audio isolé du dashboard.
- Moteur Electron for Content Security 44.10.1+wvcus et installation de Widevine au premier démarrage du lecteur.
- Bouton « Écouter dans Orbit », sélection de l’appareil Orbit et commandes du lecteur existant, sans application Spotify externe nécessaire pour ce mode.
- Nouvelle autorisation de streaming Premium à confirmer pour les sessions existantes. Gestion de l’initialisation, des erreurs DRM, des comptes non autorisés et de l’arrêt du lecteur.
- Aucun accès aux données Google, aux fichiers et aux jeux depuis le processus du SDK. Seul un jeton d’accès de courte durée est fourni au lecteur audio ; les jetons de renouvellement restent dans le processus principal.
- Signature VMP de production exigée pour les builds Windows/macOS publiés.

Validation de développement : 73 tests automatisés, tests UI/natifs, chargement réel de Widevine et création réelle de MediaKeys. Les tests de cycle de vie du lecteur utilisent un SDK et un compte simulés. La lecture effective sur Spotify doit être validée sur une version signée avec le compte Premium de l’utilisateur.

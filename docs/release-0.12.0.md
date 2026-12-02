# Orbit 0.12.0 — Votre dashboard, sur le bon écran

- Dans Préférences → Général, choisissez l’écran utilisé au démarrage et l’option « Démarrer agrandi ». Le bouton « Appliquer maintenant » permet de déplacer la fenêtre sans relancer Orbit.
- Le choix est conservé sur ce PC. Si l’écran enregistré est débranché, Orbit revient sur l’écran principal. L’ouverture agrandie est activée par défaut ; elle conserve la barre des tâches et ne force pas le plein écran.
- Le réglage s’applique aussi lorsque votre système lance déjà Orbit au démarrage de la session.
- Lecteur Spotify plus compact, avec sélection de playlist entre le volume et le logo. Changer de playlist lance sa lecture, sans filtre, compteur ni bouton séparé.
- Agenda et mails : trois lignes visibles avec défilement pour consulter les suivantes. Suppression de l’agenda local et du compteur de mails non lus ; le lien Gmail rejoint l’en-tête du bloc.
- Titres « Notes » et « Tâches », sans phrase lorsque la liste de tâches est vide.

81 tests automatisés, vérifications UI portrait/fenêtre étroite, défilement des listes Google et lecture au changement de playlist. Vérification Electron de l’énumération des écrans réels, de l’enregistrement des préférences et du placement au relancement. Les scénarios multi-écran portrait, coordonnées négatives et écran débranché sont également couverts par des tests simulés.

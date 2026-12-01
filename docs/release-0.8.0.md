# Orbit 0.8.0 — Google et vos jeux favoris

- Une section Favoris est affichée sur le dashboard en plus des derniers jeux joués. Les étoiles permettent d’ajouter ou retirer un favori ; les jeux se lancent depuis les deux sections.
- Connexion Google OAuth dans le navigateur, avec retour automatique dans Orbit. Une configuration OAuth Google de type « Application de bureau » doit d’abord être importée dans les paramètres.
- Gmail : huit messages récents de la boîte de réception, expéditeur, objet, date et nombre de messages non lus. Le corps et les pièces jointes ne sont pas téléchargés. Un clic ouvre le message dans Gmail.
- Google Agenda : événements à venir sur trente jours, agendas principal et partagés sélectionnés, journées entières et liens vers Google Agenda. L’agenda local reste accessible séparément.
- Synchronisation au démarrage puis toutes les cinq minutes, actualisation manuelle, renouvellement des jetons et déconnexion locale.
- Configuration et jetons chiffrés avec le stockage sécurisé du système, sans jetons transmis à l’interface et sans mails/événements copiés dans la bibliothèque de jeux.

## Configuration Google nécessaire

Le projet Google Cloud et son client OAuth ne sont pas préconfigurés dans cette version. Votre session Gmail dans le navigateur ne les remplace pas. Activez Gmail API et Google Calendar API, créez un client OAuth « Application de bureau », ajoutez votre compte parmi les utilisateurs de test et importez son JSON dans Orbit. Voir [le guide de configuration](https://github.com/GwendalPayoux/Orbit/blob/main/docs/google-setup.md).

L’intégration est vérifiée avec des API simulées et un véritable retour OAuth local de test. La connexion à un compte personnel réel reste à valider après création du client Google et consentement de l’utilisateur. Les autorisations Gmail utilisées sont restreintes : la distribution générale nécessite la procédure Google applicable ; en mode test, la durée de session peut nécessiter une reconnexion après sept jours.

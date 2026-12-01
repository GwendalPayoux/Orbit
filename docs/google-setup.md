# Connecter Google à Orbit

Une connexion Gmail dans le navigateur ne donne pas accès à vos données à une autre application. Google demande un projet et un client OAuth pour identifier Orbit, puis votre consentement dans le navigateur. Orbit ne vous demande jamais votre mot de passe.

## Configuration initiale (une seule fois)

1. Ouvrez [Google Cloud Console](https://console.cloud.google.com/projectcreate), connectez-vous et créez un projet nommé **Orbit**.
2. Sélectionnez ce projet. Dans **API et services → Bibliothèque**, activez [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) et [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com).
3. Dans [Google Auth Platform](https://console.cloud.google.com/auth/overview), configurez le nom **Orbit**, votre adresse d’assistance et votre adresse de contact. Choisissez une audience **Externe** si vous utilisez un compte Gmail personnel.
4. Dans **Audience**, laissez l’application en mode **Test** et ajoutez votre adresse Gmail à la liste des utilisateurs de test.
5. Dans **Accès aux données**, ajoutez ces autorisations en lecture seule :
   - `https://www.googleapis.com/auth/gmail.metadata` : expéditeur, objet et dates, sans corps du message ni pièce jointe.
   - `https://www.googleapis.com/auth/calendar.events.readonly` : événements.
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly` : liste des agendas.
6. Dans **Clients → Créer un client**, choisissez **Application de bureau** (pas application Web), nommez-le **Orbit Desktop**, puis téléchargez le fichier JSON. Ne publiez pas ce fichier sur GitHub.
7. Dans Orbit, **Paramètres → Google → Importer la configuration**, sélectionnez ce JSON. Cliquez sur **Se connecter à Google**, choisissez votre compte et les accès souhaités dans le navigateur. Le retour vers Orbit est automatique.

Vous pouvez m’indiquer uniquement le chemin local du fichier JSON si vous souhaitez que je vérifie son format ; ne copiez pas son contenu dans le chat. Si Google affiche un blocage, indiquez le texte exact du message sans transmettre de code de connexion.

## À savoir

En mode test, seuls les utilisateurs ajoutés sont autorisés et Google peut imposer une reconnexion après sept jours. La distribution générale d’une application demandant l’accès aux métadonnées Gmail nécessite la procédure de vérification appropriée auprès de Google ; se connecter avec son compte ne remplace pas cette configuration.

Orbit conserve les jetons et la configuration chiffrés avec le stockage sécurisé du système, séparément de la bibliothèque de jeux et du code source. Les mails et événements affichés restent en mémoire et ne sont pas ajoutés à `library.json`. Une déconnexion efface les jetons locaux et propose un accès à la page Google pour révoquer également l’autorisation. Sous Linux, un trousseau sécurisé est nécessaire : Orbit refuse le stockage en clair.

Sources : [OAuth pour applications de bureau](https://developers.google.com/identity/protocols/oauth2/native-app), [autorisations Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes), [applications en test](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance).

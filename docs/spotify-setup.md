# Connecter Spotify Premium à Orbit

1. Ouvrez [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) avec votre compte Premium.
2. Créez une application **Orbit**, sélectionnez **Web API** et **Web Playback SDK**. Si Spotify demande un site, indiquez le dépôt public d’Orbit : `https://github.com/GwendalPayoux/Orbit`.
3. Dans les paramètres de l’application, ajoutez exactement cette Redirect URI :
   `http://127.0.0.1:43821/spotify/callback`
4. Copiez le **Client ID** (identifiant public). Le Client Secret n’est pas utilisé et ne doit pas être transmis.
5. Si nécessaire, dans la gestion des utilisateurs de l’application Spotify, autorisez le compte Spotify Premium à utiliser Orbit en mode développement.
6. Dans **Orbit → Paramètres → Spotify**, collez le Client ID et enregistrez-le. Cliquez sur **Se connecter à Spotify**, puis choisissez votre compte et confirmez les autorisations dans le navigateur.
7. Choisissez une playlist dans le sélecteur intégré au lecteur gris, entre le volume et le logo Spotify : la sélection lance directement la lecture. Orbit prépare et active automatiquement son lecteur intégré. Widevine est installé au premier démarrage du lecteur. Aucune autre application Spotify ne doit rester ouverte. Une session créée avant la version 0.10 doit être reconnectée pour autoriser le streaming.

Le dashboard affiche le sélecteur des playlists du compte dans le lecteur, sans saisie de liens ni sélecteur d’appareil. Les commandes de relance et d’arrêt du moteur sont accessibles dans **Paramètres → Spotify**. Le SDK officiel effectue la lecture protégée dans le moteur audio d’Orbit, sans extraction des fichiers audio ni prise en charge hors ligne. Les accès demandés permettent le streaming, la consultation du titre en cours, des appareils et des playlists, et le contrôle de lecture. La configuration et les jetons sont conservés chiffrés sur ce PC, hors de GitHub. Le jeton d’accès de courte durée est fourni uniquement au processus isolé du SDK ; le dashboard ne reçoit aucun jeton.

Sources : [PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow), [Redirect URIs](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri), [contrôle de lecture](https://developer.spotify.com/documentation/web-api/reference/start-a-users-playback).

## Moteur audio et distribution

La version 0.10 intègre le [Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk) et [Electron for Content Security](https://github.com/castlabs/electron-releases), version figée 44.10.1+wvcus. Widevine est installé et mis à jour par le composant officiel. Sur Linux, un redémarrage peut être nécessaire après sa première installation. Le dashboard reste disponible si le téléchargement échoue.

Les installateurs Windows/macOS doivent posséder une [signature VMP de production](https://github.com/castlabs/electron-releases/wiki/EVS), distincte de la signature Windows ou Apple. Voir [le guide de signature DRM](spotify-drm-signing.md). Une compilation de développement ne constitue pas une preuve de lecture sur un compte Spotify : la validation finale exige une version signée, Premium et le consentement de l’utilisateur.

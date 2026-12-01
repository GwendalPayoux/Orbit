# Connecter Spotify Premium à Orbit

1. Ouvrez [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) avec votre compte Premium.
2. Créez une application **Orbit**, sélectionnez **Web API**. Si Spotify demande un site, indiquez le dépôt public d’Orbit : `https://github.com/GwendalPayoux/Orbit`.
3. Dans les paramètres de l’application, ajoutez exactement cette Redirect URI :
   `http://127.0.0.1:43821/spotify/callback`
4. Copiez le **Client ID** (identifiant public). Le Client Secret n’est pas utilisé et ne doit pas être transmis.
5. Si nécessaire, dans la gestion des utilisateurs de l’application Spotify, autorisez le compte Spotify Premium à utiliser Orbit en mode développement.
6. Dans **Orbit → Paramètres → Spotify**, collez le Client ID et enregistrez-le. Cliquez sur **Se connecter à Spotify**, puis choisissez votre compte et confirmez les autorisations dans le navigateur.
7. Ouvrez [le lecteur web Spotify](https://open.spotify.com) dans Chrome, Edge, Firefox ou Safari, ou utilisez l’application Spotify ou un autre appareil Spotify Connect. Lancez une première lecture si nécessaire, puis sélectionnez cet appareil dans le lecteur d’Orbit. L’installation de l’application Spotify sur le PC est facultative ; le lecteur web doit rester ouvert si c’est lui qui joue la musique.

Le lecteur personnalisé commande la lecture sur un appareil Spotify Connect (application Spotify du PC, navigateur Spotify ou autre appareil autorisé). Orbit ne décode pas et ne télécharge pas les fichiers audio Spotify lui-même. Les accès demandés permettent de consulter le titre en cours, les appareils et vos playlists, et de commander la lecture. La configuration et les jetons sont conservés chiffrés sur ce PC, hors de GitHub. Les liens enregistrés de vos playlists restent disponibles.

Sources : [PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow), [Redirect URIs](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri), [contrôle de lecture](https://developer.spotify.com/documentation/web-api/reference/start-a-users-playback).

## Écouter avec uniquement Orbit ouvert

Le [Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk) permet de créer un lecteur audio avec un compte Premium dans un navigateur compatible. L’API de commande utilisée par Orbit ne remplit pas ce rôle. Orbit utilise actuellement Electron standard et ne fournit pas de lecteur DRM intégré.

Une intégration entièrement autonome demanderait un moteur compatible Widevine, une intégration du SDK et la validation de la lecture réelle. [Electron for Content Security](https://github.com/castlabs/electron-releases) est une piste technique ; sa [signature VMP de production](https://github.com/castlabs/electron-releases/wiki/EVS) nécessite un compte distinct sur Windows et macOS. Cette piste n’est pas intégrée ni validée dans Orbit 0.9.1.

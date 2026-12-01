# Signature DRM du moteur Spotify

Le moteur ECS inclut une signature de développement. La signature VMP de production est nécessaire pour distribuer la lecture protégée sous Windows et macOS. Le service officiel gratuit est [Castlabs EVS](https://github.com/castlabs/electron-releases/wiki/EVS).

## Sur le PC de développement

L’environnement local isolé a été préparé dans `.tools/evs-python`, ignoré par Git. Depuis PowerShell dans le dossier du projet :

```powershell
& '.\.tools\evs-python\Scripts\python.exe' -m castlabs_evs.account signup
```

L’assistant officiel demande une adresse mail valide, le prénom, le nom, l’organisation, un nom de compte et un mot de passe, puis le code reçu par mail. Pour une utilisation personnelle, l’organisation peut être le nom du projet. Si le compte existe déjà, utilisez `reauth` à la place de `signup`. Ne transmettez aucun mot de passe ou code dans un chat ou dans Git. L’outil met l’authentification en cache dans le profil utilisateur.

Pour compiler et signer localement :

```powershell
$env:ORBIT_REQUIRE_VMP='1'
$env:ORBIT_EVS_PYTHON=(Resolve-Path '.\.tools\evs-python\Scripts\python.exe').Path
node node_modules/electron-builder/cli.js --config electron-builder.config.cjs --win --publish never
```

Le hook signe puis vérifie la signature avec `castlabs_evs.vmp`. Il s’exécute après la signature Windows et avant la signature Apple. En développement, une compilation sans `ORBIT_REQUIRE_VMP` peut être utilisée pour tester l’interface et le moteur, mais ne doit pas être publiée comme lecteur Spotify validé.

## GitHub Actions

Dans les paramètres du dépôt → Secrets and variables → Actions, créez `EVS_ACCOUNT_NAME` et `EVS_PASSWD` avec le compte confirmé. Ne créez pas de variables publiques. Le workflow installe la version 1.3.3 de l’outil officiel et transmet ces secrets uniquement au build. Ils ne sont jamais intégrés à l’application.

Le script de publication impose `ORBIT_REQUIRE_VMP=1` sur Windows et macOS ; un échec de signature arrête le build. Linux ne fournit pas la même attestation VMP : son accès final dépend du serveur de licences Spotify et doit être vérifié séparément.

La signature VMP ne remplace ni Authenticode, ni la signature Apple, ni la notarisation. Les certificats correspondants conservent leurs secrets habituels.

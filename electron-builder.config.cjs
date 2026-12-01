const { updatePublishing } = require('./desktop/update-config.cjs');
module.exports = {
  ...require('./package.json').build,
  electronVersion: require('electron/package.json').version,
  electronDownload: { mirror: 'https://github.com/castlabs/electron-releases/releases/download/' },
  afterPack: require('./scripts/vmp-sign.cjs').afterPack,
  afterSign: require('./scripts/vmp-sign.cjs').afterSign,
  ...(process.env.ORBIT_UPDATE_URL ? updatePublishing(process.env.ORBIT_UPDATE_URL) : {
    publish: [{ provider: 'github', owner: 'GwendalPayoux', repo: 'Orbit', releaseType: 'draft' }],
    extraMetadata: { orbitUpdates: { configured: true } }
  })
};

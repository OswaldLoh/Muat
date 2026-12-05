// electron-builder drops every node_modules folder from extraResources, which would strip the Next server's
// dependencies. Copy the prepared server into the app's resources folder ourselves, after packing.
const { cp } = require('node:fs/promises')
const path = require('node:path')

exports.default = async function afterPack(context) {
  const resources =
    context.electronPlatformName === 'darwin'
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
      : path.join(context.appOutDir, 'resources')
  await cp(path.join(context.packager.projectDir, 'dist-server'), path.join(resources, 'app-server'), { recursive: true })
}

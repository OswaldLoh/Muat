// Electron main process: starts the bundled Next.js server on loopback and shows it in a locked-down window.
const { app, BrowserWindow, session, shell } = require('electron')
const { fork } = require('node:child_process')
const http = require('node:http')
const net = require('node:net')
const path = require('node:path')

// `npm run electron:dev` points this at the running `next dev` server instead of the bundled one.
const DEV_URL = process.env.MUAT_DEV_URL
let server = null
let origin = null

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

function waitForServer(port, exited, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  const poll = new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/status' }, res => {
        res.resume()
        resolve()
      })
      req.on('error', () => (Date.now() > deadline ? reject(new Error('Muat server did not start')) : setTimeout(attempt, 250)))
    }
    attempt()
  })
  // Stop waiting as soon as the server process dies instead of running out the clock.
  return Promise.race([poll, exited])
}

async function startServer() {
  const port = await freePort()
  const serverDir = app.isPackaged ? path.join(process.resourcesPath, 'app-server') : path.join(__dirname, '..', 'dist-server')
  server = fork(path.join(serverDir, 'server.js'), [], {
    cwd: serverDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      MUAT_DATA_DIR: path.join(app.getPath('userData'), 'data'),
    },
  })
  const exited = new Promise((_resolve, reject) => server.once('exit', code => reject(new Error(`Muat server exited during startup (code ${code})`))))
  exited.catch(() => {}) // handled by the race below; avoids an unhandled rejection after startup
  server.once('exit', code => {
    if (BrowserWindow.getAllWindows().length === 0) return
    console.error(`Muat server exited (${code})`)
    app.quit()
  })
  await waitForServer(port, exited)
  return `http://127.0.0.1:${port}`
}

function createWindow(url) {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#f4f7f5',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true },
  })
  // Nothing outside the local app loads in this window; external links open in the user's browser.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:\/\//.test(target)) void shell.openExternal(target)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, target) => {
    if (new URL(target).origin !== origin) {
      event.preventDefault()
      if (/^https?:\/\//.test(target)) void shell.openExternal(target)
    }
  })
  void win.loadURL(url)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.whenReady().then(async () => {
    // Muat needs no camera, microphone, location or notifications; Electron would grant them by default.
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    session.defaultSession.setPermissionCheckHandler(() => false)
    try {
      const url = DEV_URL || (await startServer())
      origin = new URL(url).origin
      createWindow(url)
    } catch (error) {
      console.error(error)
      app.quit()
    }
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => server?.kill())
}

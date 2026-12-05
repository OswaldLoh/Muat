// Electron main process: starts the bundled Next.js server on loopback and shows it in a locked-down window.
const { app, BrowserWindow, ipcMain, safeStorage, session, shell } = require('electron')
const { fork } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const net = require('node:net')
const path = require('node:path')

// `npm run electron:dev` points this at the running `next dev` server instead of the bundled one.
const DEV_URL = process.env.MUAT_DEV_URL
let server = null
let serverPort = null
let origin = null
let restarting = false

// Third-party keys the user enters on the Settings page. Stored encrypted (Windows DPAPI via safeStorage),
// then passed to the bundled server as environment variables at launch.
const SECRET_KEYS = ['HI3D_ACCESS_KEY', 'HI3D_SECRET_KEY', 'LLM_API_KEY']
// Session of the user's Muat web account (set from Settings), used to publish shared rooms under that account.
const WEB_KEYS = ['MUAT_WEB_TOKEN', 'MUAT_WEB_EMAIL']
// Rooms are published here so a share link and QR code work for anyone, and for the web version.
const WEB_URL = process.env.MUAT_WEB_URL || 'https://muat3d.vercel.app'
// Hi3D model quality is a preference, not a secret, but it lives in the same encrypted file and is handed
// to the server as the HI3D_* variables it already understands (credits per model: docs.hi3d.ai).
const QUALITY_ENV = {
  cheapest: { HI3D_MODEL: 'hitem3dv1.5', HI3D_RESOLUTION: '512', HI3D_PBR: '0' },
  balanced: { HI3D_MODEL: 'hitem3dv2.1', HI3D_RESOLUTION: '1536fast', HI3D_PBR: '0' },
  best: { HI3D_MODEL: '', HI3D_RESOLUTION: '', HI3D_PBR: '' },
}
const DEFAULT_QUALITY = 'best'
const secretsFile = () => path.join(app.getPath('userData'), 'secrets.bin')

function readSecrets() {
  try {
    if (!safeStorage.isEncryptionAvailable() || !fs.existsSync(secretsFile())) return {}
    const parsed = JSON.parse(safeStorage.decryptString(fs.readFileSync(secretsFile())))
    return Object.fromEntries([...SECRET_KEYS, ...WEB_KEYS, 'AUTH_SECRET', 'HI3D_QUALITY'].filter(k => typeof parsed[k] === 'string' && parsed[k]).map(k => [k, parsed[k]]))
  } catch {
    return {} // unreadable (for example another Windows user): behave as if no keys were saved
  }
}

/** Secrets plus the Hi3D settings for the chosen quality, as environment variables for the server. */
function serverEnv(stored) {
  const { HI3D_QUALITY, ...secrets } = stored
  return { ...secrets, ...(QUALITY_ENV[HI3D_QUALITY] ?? QUALITY_ENV[DEFAULT_QUALITY]) }
}

/** Signs this computer's local accounts. Random per install, kept encrypted beside the other secrets. */
function ensureAuthSecret() {
  const secrets = readSecrets()
  if (secrets.AUTH_SECRET || !safeStorage.isEncryptionAvailable()) return secrets
  const next = { ...secrets, AUTH_SECRET: crypto.randomBytes(32).toString('hex') }
  writeSecrets(next)
  return next
}

function writeSecrets(secrets) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is not available on this computer, so keys cannot be saved')
  fs.mkdirSync(app.getPath('userData'), { recursive: true })
  fs.writeFileSync(secretsFile(), safeStorage.encryptString(JSON.stringify(secrets)), { mode: 0o600 })
}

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

/** Forks the bundled server on `port` and returns a promise that rejects if it exits. */
function launchServer(port) {
  const serverDir = app.isPackaged ? path.join(process.resourcesPath, 'app-server') : path.join(__dirname, '..', 'dist-server')
  const child = fork(path.join(serverDir, 'server.js'), [], {
    cwd: serverDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      MUAT_WEB_URL: WEB_URL,
      ...serverEnv(ensureAuthSecret()),
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      MUAT_DATA_DIR: path.join(app.getPath('userData'), 'data'),
    },
  })
  server = child
  const exited = new Promise((_resolve, reject) => child.once('exit', code => reject(new Error(`Muat server exited during startup (code ${code})`))))
  exited.catch(() => {}) // handled by the race in waitForServer; avoids an unhandled rejection after startup
  child.once('exit', code => {
    if (child !== server || restarting || BrowserWindow.getAllWindows().length === 0) return
    console.error(`Muat server exited (${code})`)
    app.quit()
  })
  return exited
}

async function startServer() {
  serverPort = await freePort()
  await waitForServer(serverPort, launchServer(serverPort))
  return `http://127.0.0.1:${serverPort}`
}

/** Restarts the server on the same port so it picks up new keys; the window then reloads. */
async function restartServer() {
  restarting = true
  try {
    const old = server
    if (old && old.exitCode === null) {
      const gone = new Promise(resolve => old.once('exit', resolve))
      old.kill()
      await gone
    }
    await waitForServer(serverPort, launchServer(serverPort))
  } finally {
    restarting = false
  }
}

/** Only the app's own pages may use the bridge. */
function trusted(event) {
  try {
    return new URL(event.senderFrame.url).origin === origin
  } catch {
    return false
  }
}

function registerKeyHandlers() {
  const guard = handler => async (event, ...args) => {
    if (!trusted(event)) return { ok: false, error: 'Request refused' }
    try {
      return await handler(...args)
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Something went wrong' }
    }
  }
  const apply = async () => {
    if (DEV_URL) return { ok: true, restarted: false }
    await restartServer()
    return { ok: true, restarted: true }
  }

  ipcMain.handle(
    'muat:key-status',
    guard(async () => {
      const secrets = readSecrets()
      return {
        ok: true,
        secureStorage: safeStorage.isEncryptionAvailable(),
        hi3d: Boolean(secrets.HI3D_ACCESS_KEY && secrets.HI3D_SECRET_KEY),
        llm: Boolean(secrets.LLM_API_KEY),
        share: Boolean(secrets.MUAT_WEB_TOKEN),
        webEmail: secrets.MUAT_WEB_EMAIL ?? null,
        webUrl: WEB_URL,
        quality: QUALITY_ENV[secrets.HI3D_QUALITY] ? secrets.HI3D_QUALITY : DEFAULT_QUALITY,
        devServer: Boolean(DEV_URL),
      }
    }),
  )

  ipcMain.handle(
    'muat:save-keys',
    guard(async input => {
      const next = { ...readSecrets() }
      for (const key of SECRET_KEYS) {
        const value = input?.[key]
        if (value === undefined || value === null || value === '') continue // blank keeps the saved value
        if (typeof value !== 'string') throw new Error(`${key} must be text`)
        const trimmed = value.trim()
        if (!trimmed || trimmed.length > 512 || /[\s\u0000-\u001f]/.test(trimmed)) throw new Error('A key looks invalid: check for spaces or line breaks')
        next[key] = trimmed
      }
      if (input?.HI3D_QUALITY !== undefined && input?.HI3D_QUALITY !== '') {
        if (!QUALITY_ENV[input.HI3D_QUALITY]) throw new Error('Unknown model quality')
        next.HI3D_QUALITY = input.HI3D_QUALITY
      }
      if (Boolean(next.HI3D_ACCESS_KEY) !== Boolean(next.HI3D_SECRET_KEY)) throw new Error('Enter both Hi3D keys: access key and secret key')
      writeSecrets(next)
      return apply()
    }),
  )

  ipcMain.handle(
    'muat:clear-keys',
    guard(async () => {
      // Removing keys keeps the quality choice and the key that signs local accounts in.
      const { HI3D_QUALITY, AUTH_SECRET } = readSecrets()
      fs.rmSync(secretsFile(), { force: true })
      const keep = { ...(HI3D_QUALITY ? { HI3D_QUALITY } : {}), ...(AUTH_SECRET ? { AUTH_SECRET } : {}) }
      if (Object.keys(keep).length) writeSecrets(keep)
      return apply()
    }),
  )

  // Web account: Settings signs in on the web version and hands the session token here, to be stored encrypted.
  ipcMain.handle(
    'muat:save-web-account',
    guard(async input => {
      const token = typeof input?.token === 'string' ? input.token.trim() : ''
      const email = typeof input?.email === 'string' ? input.email.trim() : ''
      if (!token || token.length > 512 || /\s/.test(token) || !email || email.length > 254) throw new Error('The web account details look invalid')
      writeSecrets({ ...readSecrets(), MUAT_WEB_TOKEN: token, MUAT_WEB_EMAIL: email })
      return apply()
    }),
  )

  ipcMain.handle(
    'muat:forget-web-account',
    guard(async () => {
      const { MUAT_WEB_TOKEN, MUAT_WEB_EMAIL, ...rest } = readSecrets()
      writeSecrets(rest)
      return apply()
    }),
  )
}

function createWindow(url) {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#f4f7f5',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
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
    // The one exception is pointer lock, which Walk mode uses to look around with the mouse (own pages only).
    const allowed = new Set(['pointerLock'])
    const ownPage = url => {
      try {
        return Boolean(origin) && new URL(url).origin === origin
      } catch {
        return false
      }
    }
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => callback(allowed.has(permission) && ownPage(details.requestingUrl)))
    session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) => allowed.has(permission) && ownPage(requestingOrigin))
    try {
      const url = DEV_URL || (await startServer())
      origin = new URL(url).origin
      registerKeyHandlers()
      createWindow(url)
    } catch (error) {
      console.error(error)
      app.quit()
    }
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => server?.kill())
}

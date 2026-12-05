// Assembles dist-server/ from the Next standalone output: server + static assets + public files.
import { cp, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'

const standalone = '.next/standalone'
if (!existsSync(`${standalone}/server.js`)) throw new Error('Run `next build` first (expected .next/standalone/server.js)')
await rm('dist-server', { recursive: true, force: true })
// Turbopack externals are symlinks; Windows blocks creating them without admin rights, so copy the real files.
// Never copy local user data or earlier build output into the app, whatever the tracer picked up.
const excluded = /[\\/](\.data|dist-server|release)([\\/]|$)/
await cp(standalone, 'dist-server', { recursive: true, dereference: true, filter: src => !excluded.test(src.slice(standalone.length)) })
await cp('.next/static', 'dist-server/.next/static', { recursive: true })
if (existsSync('public')) await cp('public', 'dist-server/public', { recursive: true })
if (existsSync('dist-server/.data')) throw new Error('dist-server/.data must not exist: it would ship user data')
console.log('dist-server ready')

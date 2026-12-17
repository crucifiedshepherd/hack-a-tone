import {existsSync, mkdirSync} from 'node:fs'

function port(name, fallback) {
  const value = Number(process.env[name] ?? fallback)
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw Error('Invalid '+name)
  return value
}
export const botId = process.env.BOT_ID || '9254790419'
export const gamePort = port('GAME_PORT', 38764)
export const demoPort = port('DEMO_PORT', 8787)
export const adminPort = port('ADMIN_PORT', 38765)
export const authMaxAge = 3600

export function databaseFile(demo, root = new URL('../', import.meta.url)) {
  const name = demo ? 'local.sqlite' : 'players.sqlite'
  const legacy = new URL(name, root)
  const dir = new URL('data/', root)
  const current = new URL(name, dir)
  if (existsSync(legacy)) {
    if (existsSync(current)) throw Error('Найдены две базы '+name+' в server/ и server/data/. Проверьте копии перед запуском.')
    return legacy
  }
  mkdirSync(dir, {recursive:true})
  return current
}

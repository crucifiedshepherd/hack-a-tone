import { backup, DatabaseSync } from 'node:sqlite'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { InvalidFarm, readFarm } from '../src/game/saves.js'

// Inspect the copy, including legacy migration in memory. Never print player data.
export function audit(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    db.exec('BEGIN')
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') {
      throw Error('SQLite integrity check failed')
    }
    const report = { players: 0, invalid: 0, issues: {} }
    for (const { farm } of db.prepare('SELECT farm FROM players').iterate()) {
      report.players++
      try {
        readFarm(farm)
      } catch (error) {
        if (!(error instanceof InvalidFarm)) throw error
        report.invalid++
        const reason = error.message
        report.issues[reason] = (report.issues[reason] ?? 0) + 1
      }
    }
    return report
  } finally {
    db.close()
  }
}

export async function makeBackup(source, directory) {
  const db = new DatabaseSync(source, { readOnly: true })
  try {
    // A new private directory prevents overwriting an earlier snapshot.
    const file = join(mkdtempSync(join(directory, 'farm-')), 'snapshot.sqlite')
    await backup(db, file)
    return { file, ...audit(file) }
  } finally {
    db.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , source, directory] = process.argv
  if (!source || process.argv.length > 4) {
    console.error('Usage: node scripts/farm-backup.js <database> [existing-backup-directory]')
    process.exitCode = 1
  } else {
    const report = directory ? await makeBackup(source, directory) : audit(source)
    console.log(JSON.stringify(report))
    if (report.invalid) process.exitCode = 1
  }
}

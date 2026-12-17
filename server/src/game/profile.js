import {readFarm} from './saves.js'
import {migrate} from './placement.js'
export const universities = [
  { id: 1, name: 'Финуниверситет' },
  { id: 2, name: 'ВШЭ' },
  { id: 3, name: 'МГТУ' },
  { id: 4, name: 'Другой вуз' }
]

export function newFarm(now) {
  const farm = {
    coins: 500, xp: 0, version: 0, lastCycleAt: now, cycleSeconds: 60,
    openSlots: [1, 3, 4, 5, 7],
    buildings: [[1, 'field'], [4, 'office'], [5, 'warehouse']]
      .map(([slot, kind]) => ({ slot, kind, level: 1, enabled: true })),
    capacity: 100, inventory: { wheat: 0, milk: 0, flour: 0, cheese: 0 }
  }
  migrate(farm)
  return farm
}

export async function loadState(db, ctx, now, selection) {
  const result = await loadSnapshot(db, ctx, now, selection)
  return result.state ?? result
}

// Keep the exact pre-migration text for conditional writes, outside the public state.
export async function loadSnapshot(db, ctx, now, selection) {
  const id = ctx?.initData?.user?.id
  if (!Number.isSafeInteger(id) || id <= 0) return { error: 'UNAUTHORIZED' }
  if (selection !== undefined && !universities.some(u => u.id === selection)) {
    return { error: 'UNKNOWN_UNIVERSITY' }
  }
  const key = { ':id': id }
  const read = () => db.get(
    'SELECT id, university_id, farm, points FROM players WHERE telegram_id = :id', key)
  let row = await read()
  if (!row) {
    await db.run(
      'INSERT INTO players (telegram_id, farm) VALUES (:id, :farm) ON CONFLICT(telegram_id) DO NOTHING',
      { ...key, ':farm': JSON.stringify(newFarm(now)) })
    row = await read()
  }
  let farm = readFarm(row.farm)
  if (selection !== undefined && row.university_id == null) {
    const before = row.farm
    await db.run(
      'UPDATE players SET university_id = :uni WHERE telegram_id = :id AND university_id IS NULL',
      { ...key, ':uni': selection })
    row = await read()
    if (row.farm !== before) farm = readFarm(row.farm)
  }
  if (selection !== undefined && row.university_id !== selection) {
    return { error: 'UNIVERSITY_ALREADY_SET' }
  }
  const { rank } = await db.get('SELECT COUNT(*) + 1 AS rank FROM players WHERE points > :points',
    { ':points': row.points })
  const state = {
    serverTime: now,
    player: { id: row.id, nickname: 'Игрок ' + row.id, universityId: row.university_id,
      points: row.points, rank },
    farm,
    quiz: null, contracts: [],
    market: { period: Math.floor(now / 900), prices: { wheat: 5, milk: 8, flour: 12, cheese: 24 } }
  }
  return { state, raw: row.farm }
}

import { migrate, sizes } from './map.js'

export class InvalidFarm extends Error {}

function check(ok, section) {
  if (!ok) throw new InvalidFarm(section)
}
const natural = n => Number.isSafeInteger(n) && n >= 0
const products = ['wheat', 'milk', 'flour', 'cheese']

// Validate values before the simulation and again before committing an action.
export function validateFarm(f) {
  check(f?.mapVersion === 1 && [16, 20, 24, 28, 32].includes(f.landSize), 'map')
  check([f.coins, f.xp, f.version, f.lastCycleAt, f.nextId].every(natural) &&
    f.cycleSeconds === 60, 'counters')
  if (f.progress !== undefined) {
    const p = f.progress, d = p?.today
    check(d && typeof p.season === 'string' && Array.isArray(p.trophies) &&
      p.trophies.every(natural) && Array.isArray(d.claimed) && d.claimed.every(k => typeof k === 'string') &&
      [p.visits,p.days,p.streak,p.freezes,p.boosts,p.boostUntil,p.prestige,
       p.pending?.coins,p.pending?.wheat,p.pending?.milk,d.day,d.xp,d.giftXP,
       d.used,d.harvest,d.sold,d.processed].every(natural), 'progress')
  }
  const inv = f.inventory
  check(inv && Object.keys(inv).length === products.length &&
    products.every(p => natural(inv[p])) &&
    products.reduce((sum, p) => sum + inv[p], 0) <= f.capacity, 'inventory')

  check(Array.isArray(f.buildings) && f.buildings.length <= f.landSize ** 2, 'buildings')
  const ids = new Set()
  const occupied = new Set()
  const edge = (40 - f.landSize) / 2
  let office, warehouse
  for (const b of f.buildings) {
    check(natural(b?.id) && b.id > 0 && b.id < f.nextId && !ids.has(b.id), 'id')
    ids.add(b.id)
    check(typeof b.kind === 'string' && Object.hasOwn(sizes, b.kind) &&
      b.width === sizes[b.kind] && b.height === sizes[b.kind] &&
      natural(b.level) && b.level >= 1 && b.level <= 5 && typeof b.enabled === 'boolean', 'building')
    if (b.kind === 'office') {
      check(!office, 'duplicate office')
      office = b
    }
    if (b.kind === 'warehouse') {
      check(!warehouse, 'duplicate warehouse')
      warehouse = b
    }
    check(natural(b.x) && natural(b.y) && b.x >= edge && b.y >= edge &&
      b.x + b.width <= 40 - edge && b.y + b.height <= 40 - edge, 'bounds')
    for (let x = b.x; x < b.x + b.width; x++) {
      for (let y = b.y; y < b.y + b.height; y++) {
        const cell = y * 40 + x
        check(!occupied.has(cell), 'overlap')
        occupied.add(cell)
      }
    }
  }
  check(office && f.landSize === 12 + 4 * office.level, 'office')
  check(warehouse && f.capacity === 100 * warehouse.level, 'warehouse')
}

export function readFarm(raw) {
  let farm
  try {
    farm = JSON.parse(raw)
  } catch {
    // Invalid database JSON is a server error, not a malformed HTTP request.
    throw new InvalidFarm('json')
  }
  if (farm?.mapVersion === undefined) {
    check(Array.isArray(farm?.openSlots) && Array.isArray(farm.buildings) &&
      farm.buildings.length <= 9 && farm.buildings.every(b =>
        natural(b?.slot) && b.slot <= 8 && farm.openSlots.includes(b.slot)), 'slots')
    try {
      migrate(farm)
    } catch {
      throw new InvalidFarm('migration')
    }
  }
  validateFarm(farm)
  return farm
}

import {balance} from './balance.js'
// Shared by server settlement and the read-only preview of the next cycle.
export const recipes = { mill: ['wheat', 'flour', 5], cheese_factory: ['milk', 'cheese', 3] }
const fieldOutput = [0, 10, 18, 30, 48, 75]

export function productionCycle(farm, pauses) {
  // Position and decorations do not determine the production queue.
  const producers = [], processors = []
  for (const b of farm.buildings) {
    if (!b.enabled) pauses?.set(b.id, 'Остановлено')
    else if (b.kind === 'field' || b.kind === 'dairy') producers.push(b)
    else if (Object.hasOwn(recipes, b.kind)) processors.push(b)
  }
  producers.sort((a, b) => a.id - b.id)
  processors.sort((a, b) => a.id - b.id)
  const percent = (farm.progress?.prestige ?? 0) * balance.prestigePercent
  let tick = Math.floor(farm.lastCycleAt / farm.cycleSeconds)
  let time = farm.lastCycleAt
  // Fractional prestige output carries across ticks, including offline batches.
  function capacity(base) {
    const extra = Math.floor(tick*base*percent/100) - Math.floor((tick-1)*base*percent/100)
    return (base + extra) * (time <= farm.progress?.boostUntil ? balance.boostFactor : 1)
  }
  return function cycle(inv) {
    tick++
    time += farm.cycleSeconds
    let changed = false
    for (const b of processors) {
      const [input, product, limit] = recipes[b.kind]
      const n = Math.min(Math.floor(inv[input] / 2), capacity(limit * b.level))
      if (!n) {
        pauses?.set(b.id, input === 'wheat' ? 'Нужно 2 пшеницы' : 'Нужно 2 молока')
        continue
      }
      inv[input] -= 2 * n
      inv[product] += n
      changed = true
    }
    let space = farm.capacity - Object.values(inv).reduce((a, b) => a + b, 0)
    for (const b of producers) {
      if (space <= 0) {
        if (!pauses) break
        pauses.set(b.id, 'Нет места на складе')
        continue
      }
      const wheat = b.kind === 'field'
      const n = Math.min(space, capacity(wheat ? fieldOutput[b.level] : 6 * b.level))
      inv[wheat ? 'wheat' : 'milk'] += n
      space -= n
      changed = true
    }
    return changed
  }
}

export function productionPauses(farm) {
  const pauses = new Map()
  productionCycle(farm, pauses)({ ...farm.inventory })
  return pauses
}

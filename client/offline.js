// Display only. The server has already applied all production to the farm.
const products = ['wheat', 'milk', 'flour', 'cheese']

export function snapshot({ player, farm, serverTime }) {
  return {
    playerId: player.id, version: farm.version, serverTime,
    lastCycleAt: farm.lastCycleAt, inventory: { ...farm.inventory }
  }
}

export function productionReport(previous, state) {
  const { player, farm, serverTime, market } = state
  // A build, sale or toggle (including on another device) breaks comparability.
  if (previous?.playerId !== player.id || previous.version !== farm.version ||
      !Number.isSafeInteger(previous.serverTime) || previous.serverTime >= serverTime ||
      !Number.isSafeInteger(previous.lastCycleAt) || previous.lastCycleAt > previous.serverTime) return null
  const cycles = (farm.lastCycleAt - previous.lastCycleAt) / farm.cycleSeconds
  if (!Number.isSafeInteger(cycles) || cycles < 1) return null

  const delta = {}
  let used = 0, stockValue = 0, valueChange = 0
  for (const key of products) {
    const before = previous.inventory?.[key]
    if (!Number.isSafeInteger(before) || before < 0 || before > farm.capacity) return null
    const quantity = farm.inventory[key]
    delta[key] = quantity - before
    used += quantity
    stockValue += quantity * market.prices[key]
    valueChange += delta[key] * market.prices[key]
  }
  // With the same version, only processing can consume raw material.
  const consumed = { wheat: 2 * delta.flour, milk: 2 * delta.cheese }
  const produced = { ...delta, wheat: delta.wheat + consumed.wheat, milk: delta.milk + consumed.milk }
  if (Object.values(produced).some(n => n < 0)) return null
  return { seconds: serverTime - previous.serverTime, cycles, produced, consumed,
    delta, used, capacity: farm.capacity, stockValue, valueChange }
}

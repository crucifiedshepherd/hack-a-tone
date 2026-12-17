import { balance as B } from '../../../shared/balance.js'
import { newFarm } from './profile.js'

export const moscowDay = now => Math.floor((now + 10800) / 86400)
function season(day) {
  const date = new Date(day * 86400000)
  const month = date.getUTCMonth() + 1
  const range = B.seasons.find(([first,last]) => month >= first && month <= last)
  return range ? range[2] + ' ' + date.getUTCFullYear() : ''
}

export function threshold(level) {
  const n = level - 1
  return n * B.firstLevelXP + B.extraXP * n * (n - 1) / 2
}

export function levelOf(xp) {
  let level = 1
  while (level < B.maxLevel && xp >= threshold(level + 1)) level++
  return level
}

export function upgradeAt(building) {
  return (building.kind === 'office' ? B.officeAt : B.upgradeAt)[building.level]
}

export function earn(f, amount, milestone = false) {
  const p = f.progress
  const gain = Math.min(amount, milestone ? amount : B.dailyXP - p.today.xp,
    threshold(B.maxLevel) - f.xp)
  if (gain <= 0) return 0
  const previous = levelOf(f.xp)
  f.xp += gain
  for (const [level, coins] of Object.entries(B.levelCoins)) {
    if (previous < Number(level) && levelOf(f.xp) >= Number(level)) p.pending.coins += coins
  }
  if (!milestone) p.today.xp += gain
  return gain
}

function bonus(streak) {
  return B.streakBonus.findLast(([days]) => streak >= days)?.[1] ?? 0
}

function gift(reward, level, extra) {
  const coins = Math.round((reward.coins || 0) * (1 + (level-1)*B.coinGrowthPercent/100) * (1 + extra/100))
  return coins ? { ...reward, coins } : { ...reward }
}

function deliver(f, reward, seasonal) {
  const p = f.progress
  for (const key of ['wheat','milk','coins']) p.pending[key] += reward[key] ?? 0
  p.boosts += reward.boosts ?? 0
  p.freezes = Math.min(B.maxFreezes, p.freezes + (reward.freeze ?? 0))
  p.today.giftXP += earn(f, reward.xp ?? 0, seasonal)
}

// A visit is saved in the same conditional write as the farm. Missing off-season
// dates cost no freezes. A missed day never counts towards either reward track.
export function visit(f, now) {
  const day = moscowDay(now)
  const p = f.progress ??= {
    visits: 0, season: '', days: 0, streak: 0, freezes: 0, boosts: 0, boostUntil: 0,
    pending: { coins: 0, wheat: 0, milk: 0 }, prestige: 0, trophies: []
  }
  if (p.today && p.today.day >= day) return
  const active = season(day)
  let missed = 0
  for (let d = (p.today?.day ?? day) + 1; d < day && missed <= p.freezes; d++) {
    if (season(d)) missed++
  }
  const used = Math.min(missed, p.freezes)
  p.freezes -= used
  if (missed > used) p.streak = 0
  p.streak++
  p.visits++
  if (active && active !== p.season) {
    p.days = 0
    p.season = active
  }
  if (active) p.days++
  const index = (p.visits-1) % B.week.length
  const level = levelOf(f.xp)
  p.today = {
    day, xp: 0, giftXP: 0, used, harvest: 0, processed: 0, sold: 0, claimed: [],
    gift: gift(B.week[index], level, bonus(p.streak))
  }
  deliver(f, p.today.gift, false)
  if (active && B.milestones[p.days]) {
    p.today.special = gift(B.milestones[p.days], level, 0)
    deliver(f, p.today.special, true)
  }
}

function available(p) {
  return B.tasks.filter(t => p.today[t.key] >= t.target && !p.today.claimed.includes(t.key))
}

export function collect(f) {
  const p = f.progress, bag = p.pending
  let space = f.capacity - Object.values(f.inventory).reduce((a,b) => a+b, 0)
  let changed = false
  for (const key of ['wheat','milk']) {
    const n = Math.min(space, bag[key])
    if (n) changed = true
    bag[key] -= n
    f.inventory[key] += n
    space -= n
  }
  for (const task of available(p)) {
    if (earn(f, task.xp) || levelOf(f.xp) === B.maxLevel) {
      p.today.claimed.push(task.key)
      changed = true
    }
  }
  if (bag.coins) {
    f.coins += bag.coins
    bag.coins = 0
    changed = true
  }
  if (!changed) return bag.wheat || bag.milk ? 'STORAGE_FULL' : 'NOTHING_TO_COLLECT'
}

export function activate(f, now) {
  const p = f.progress
  if (!p.boosts) return 'NO_BOOST'
  p.boosts--
  p.boostUntil = Math.max(now, p.boostUntil) + B.boostMinutes * 60
}

export function prestige(f, now) {
  const p = f.progress
  if (levelOf(f.xp) < B.maxLevel || p.prestige >= B.prestigeTitles.length-1) return 'PRESTIGE_LOCKED'
  p.prestige++
  // Preserve account rewards and today's cap. Old requests must remain stale.
  const version = f.version
  Object.assign(f, newFarm(now), { version, progress: p })
}

// Only a paid upgrade, a new productive building or a completed task can trigger RP.
export function trophies(f) {
  const p = f.progress
  let points = 0
  for (const [level, rp] of Object.entries(B.trophies)) {
    if (levelOf(f.xp) >= Number(level) && !p.trophies.includes(Number(level))) {
      p.trophies.push(Number(level))
      points += rp
    }
  }
  return points
}

export function progression(f) {
  const p = f.progress
  const level = levelOf(f.xp)
  const active = season(p.today.day)
  return {
    level, maxLevel: B.maxLevel, startXP: threshold(level),
    nextXP: level < B.maxLevel ? threshold(level+1) : null, dailyLimit: B.dailyXP,
    season: active, streakBonus: bonus(p.streak), weekDay: (p.visits-1)%B.week.length+1,
    week: B.week.map(r => gift(r, level, bonus(p.streak))),
    levelCoins: B.levelCoins, milestones: B.milestones, tasks: B.tasks, trophies: B.trophies,
    title: B.prestigeTitles[p.prestige], maxPrestige: B.prestigeTitles.length-1,
    prestigePercent: B.prestigePercent, boostMinutes: B.boostMinutes, boostFactor: B.boostFactor,
    officeAt: B.officeAt, upgradeAt: B.upgradeAt
  }
}

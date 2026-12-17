// Initial tuning. XP, trophy thresholds and reward amounts are independent of tournament rules.
export const balance = {
  maxLevel: 50, firstLevelXP: 50, extraXP: 15, dailyXP: 350, developmentXP: 20,
  // Index is the current building level. The opening demo keeps both chains available.
  upgradeAt: [0, 1, 15, 25, 35],
  officeAt: [0, 10, 20, 30, 40],
  levelCoins: { 20: 1000, 40: 2000 },
  trophies: { 15: 1, 30: 3, 50: 6 },
  prestigeTitles: ['Новичок','Опытный фермер','Предприниматель','Агромагнат','Промышленник','Агробарон'],
  prestigePercent: 5, boostMinutes: 30, boostFactor: 2,
  championship: {
    threshold: 1800, best: 4, perWeek: 2,
    quiz: {max: 100, power: 2}, case: {max: 1000, power: 1.5}
  },
  seasons: [[2,4,'Весна'], [9,11,'Осень']],
  streakBonus: [[3,5],[7,10],[14,15],[21,20],[30,25]],
  maxFreezes: 2, coinGrowthPercent: 2,
  week: [
    { coins: 50 }, { xp: 30 }, { wheat: 15, milk: 10 }, { coins: 100, xp: 20 },
    { boosts: 1 }, { coins: 150 }, { chest: 'Фермерский', coins: 200, wheat: 20, freeze: 1 }
  ],
  milestones: {
    7: { coins: 200 }, 14: { xp: 100 }, 21: { boosts: 2 },
    30: { chest: 'Бронзовый', coins: 300, xp: 100 },
    45: { coins: 400, xp: 150 },
    60: { chest: 'Серебряный', coins: 500, xp: 200, boosts: 2 },
    75: { chest: 'Золотой', coins: 1000, xp: 300, boosts: 4 }
  },
  tasks: [
    { key: 'harvest', title: 'Собрать сырьё', target: 50, xp: 100 },
    { key: 'sold', title: 'Продать товары', target: 50, xp: 100 },
    { key: 'processed', title: 'Выпустить муку или сыр', target: 5, xp: 100 }
  ]
}

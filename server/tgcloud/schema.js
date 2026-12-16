import { table, integer, text } from 'sdk/db'

export const players = table('players', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  telegramId: integer('telegram_id').notNull().unique(),
  universityId: integer('university_id'),
  farm: text('farm').notNull(),
  points: integer('points').notNull().default(0)
})

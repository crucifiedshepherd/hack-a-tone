import { DatabaseSync } from 'node:sqlite'
import { prepareQuiz } from '../mac/quiz.js'

// Same initialization as both game servers, isolated per test or simulation.
export function gameMemory() {
  const sql = new DatabaseSync(':memory:')
  try {
    sql.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id INTEGER UNIQUE NOT NULL, university_id INTEGER,
      farm TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0)`)
    prepareQuiz(sql)
    return {
      sql,
      get: (query, params) => sql.prepare(query).get(params),
      run: (query, params) => sql.prepare(query).run(params)
    }
  } catch (error) {
    sql.close()
    throw error
  }
}

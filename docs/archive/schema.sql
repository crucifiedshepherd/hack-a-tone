-- АРХИВ. Проект этапа 0. Актуальный снимок находится в docs/schema.sql.
PRAGMA foreign_keys = ON;
CREATE TABLE universities(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE users(id INTEGER PRIMARY KEY, telegram_id TEXT UNIQUE NOT NULL, nickname TEXT NOT NULL, university_id INTEGER REFERENCES universities);
CREATE TABLE farms(user_id INTEGER PRIMARY KEY REFERENCES users, coins INTEGER NOT NULL DEFAULT 500 CHECK(coins>=0), xp INTEGER NOT NULL DEFAULT 0 CHECK(xp>=0), last_cycle_at INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 0);
CREATE TABLE buildings(user_id INTEGER REFERENCES farms, slot INTEGER CHECK(slot BETWEEN 0 AND 8), kind TEXT NOT NULL CHECK(kind IN ('office','warehouse','field','dairy','mill','cheese_factory')), level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 5), enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), PRIMARY KEY(user_id,slot)) WITHOUT ROWID;
CREATE UNIQUE INDEX unique_facilities ON buildings(user_id,kind) WHERE kind IN ('warehouse','office');
CREATE TABLE inventory(user_id INTEGER REFERENCES farms, product TEXT CHECK(product IN ('wheat','milk','flour','cheese')), quantity INTEGER NOT NULL CHECK(quantity>=0), PRIMARY KEY(user_id,product)) WITHOUT ROWID;
CREATE TABLE prices(period INTEGER, product TEXT, price INTEGER NOT NULL CHECK(price>0), PRIMARY KEY(period,product)) WITHOUT ROWID;
CREATE TABLE contracts(id INTEGER PRIMARY KEY, product TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0), coins INTEGER NOT NULL CHECK(coins>=0), rp INTEGER NOT NULL CHECK(rp>=0), expires_at INTEGER NOT NULL);
CREATE TABLE deliveries(user_id INTEGER REFERENCES farms, contract_id INTEGER REFERENCES contracts, delivered_at INTEGER NOT NULL, PRIMARY KEY(user_id,contract_id)) WITHOUT ROWID;
CREATE TABLE quizzes(id INTEGER PRIMARY KEY, title TEXT NOT NULL, starts_at INTEGER NOT NULL, settled_at INTEGER);
CREATE TABLE questions(quiz_id INTEGER REFERENCES quizzes, pos INTEGER CHECK(pos BETWEEN 0 AND 4), prompt TEXT NOT NULL, options_json TEXT NOT NULL, correct INTEGER NOT NULL CHECK(correct BETWEEN 0 AND 3), PRIMARY KEY(quiz_id,pos)) WITHOUT ROWID;
CREATE TABLE answers(user_id INTEGER REFERENCES users, quiz_id INTEGER, pos INTEGER, choice INTEGER NOT NULL CHECK(choice BETWEEN 0 AND 3), received_at INTEGER NOT NULL, PRIMARY KEY(user_id,quiz_id,pos), FOREIGN KEY(quiz_id,pos) REFERENCES questions) WITHOUT ROWID;
CREATE TABLE scores(user_id INTEGER REFERENCES users, source TEXT CHECK(source IN ('level','contract','chain','quiz','daily')), source_id TEXT, points INTEGER NOT NULL CHECK(points>=0), created_at INTEGER NOT NULL, PRIMARY KEY(user_id,source,source_id)) WITHOUT ROWID;

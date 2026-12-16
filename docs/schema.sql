-- Снимок пустой SQLite по реализации e8a2894. Для сверки, не миграция.
CREATE TABLE players(id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_id INTEGER UNIQUE NOT NULL, university_id INTEGER, farm TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0);

CREATE TABLE teams(
   id INTEGER PRIMARY KEY,name TEXT NOT NULL,slug TEXT UNIQUE,invite TEXT UNIQUE,captain INTEGER, archived INTEGER DEFAULT 0);

CREATE TABLE members(player INTEGER PRIMARY KEY,team INTEGER NOT NULL);

CREATE INDEX members_team ON members(team);

CREATE TABLE team_rewards(event INTEGER,team INTEGER,points INTEGER,PRIMARY KEY(event,team));

CREATE TABLE cases(id INTEGER PRIMARY KEY, title TEXT NOT NULL, mode TEXT NOT NULL,
   task TEXT NOT NULL, maxRP INTEGER NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL);

CREATE TABLE plans(id INTEGER PRIMARY KEY,event INTEGER,team INTEGER,author INTEGER,
   data TEXT NOT NULL,points INTEGER,submitted INTEGER,UNIQUE(event,team));

CREATE TABLE entrants(event INTEGER,player INTEGER,plan INTEGER,PRIMARY KEY(event,player));

CREATE TABLE round_config(id INTEGER PRIMARY KEY, config TEXT NOT NULL);

CREATE TABLE drafts(id INTEGER PRIMARY KEY, config TEXT NOT NULL, revision INTEGER NOT NULL);

CREATE TABLE activity(player INTEGER PRIMARY KEY, seen INTEGER NOT NULL);

CREATE TABLE rounds(
      id INTEGER PRIMARY KEY, starts INTEGER NOT NULL, ends INTEGER NOT NULL, settled INTEGER DEFAULT 0);

CREATE TABLE responses(
      round INTEGER, player INTEGER, pos INTEGER, choice INTEGER, correct INTEGER,
      PRIMARY KEY(round,player,pos));

CREATE TABLE rewards(
      round INTEGER, player INTEGER, correct INTEGER, rank INTEGER, bonus INTEGER, points INTEGER,
      PRIMARY KEY(round,player));

CREATE TABLE IF NOT EXISTS player_details(player INTEGER PRIMARY KEY, name TEXT NOT NULL, studyGroup TEXT NOT NULL);

# Игровой API

В [src/api.js](../server/src/api.js) перечислены доступные пути. Все маршруты ниже принимают POST с JSON, пустой запрос — `{}`. В Telegram используйте относительный путь и `X-Telegram-Init-Data`. В dev базовый адрес http://127.0.0.1:8787, второй игрок задаётся суффиксом `?demo=2`. Время в Unix-секундах. Идентификаторы объектов и игроков — числа.

```js
async function api(path, body = {}) {
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-Init-Data': window.Telegram.WebApp.initData
    },
    body: JSON.stringify(body)
  })
  const value = await response.json()
  if (!response.ok) throw new Error(value.error)
  return value
}
const state = await api('/api/state')
```

## Вход и профиль

| Путь | Вход | Результат |
|---|---|---|
| `/api/state` | {} | Создаёт игрока при первом входе. [Пример ответа](../server/tests/fixtures/state.json) |
| `/api/universities` | {} | Список id и name. Дублируется в state.universities |
| `/api/profile` | {"universityId":1} | Полное состояние. Повтор того же выбора разрешён, смена вуза запрещена |
| `/api/stats` | {} | Состояние и stats с played, completed, wins, answered, correct, accuracy, skills, history |
| `/api/ratings` | {} | personal, schools, teams, свои rank и points. Поле me отмечает свою строку |
| `/api/leaderboard` | {} | Совместимый с ранним клиентом массив личного топ-50 |

Если player.universityId равен null, сначала покажите выбор вуза. После выбора используйте полученное состояние. Сохраните приглашение до завершения регистрации. Личные поля другого пользователя выбирать по переданному ID нельзя.

## Ферма и рынок

В примерах значения version, id, period иллюстративные. Брать их из последнего state. После успешной записи заменять локальное состояние всем ответом. Действия меняют farm.version. Расчёт времени сам по себе версию не увеличивает. Если при записи ферма уже изменилась, сервер один раз перечитывает сохранение и повторяет расчёт с исходной версией из запроса. Если другое действие уже повысило версию или запись снова не удалась из-за конфликта, сервер возвращает STALE_VERSION.

| Путь | Пример тела |
|---|---|
| `/api/farm/build` | {"version":0,"kind":"mill","x":13,"y":18} |
| `/api/farm/move` | {"version":1,"id":16,"x":12,"y":18} |
| `/api/farm/upgrade` | {"version":2,"id":16} |
| `/api/farm/toggle` | {"version":3,"id":16,"enabled":false} |
| `/api/market/sell` | {"version":4,"period":2000000,"product":"flour","quantity":5} |

Каталог получаем из buildPrices и sizes по kind. upgradePrices индексируется по id. Значение null означает, что улучшение недоступно. Условия размещения в [MAP](GAMEPLAY.md#map). Продаются wheat, milk, flour, cheese. Перед продажей проверяются целое положительное количество, запасы и период.

## Развитие и награды

Всего 26 игровых POST-маршрутов. После выбора вуза в ответах с фермой есть [фрагмент состояния](../server/tests/fixtures/progression.json) для первого осеннего визита. До выбора вуза этих полей нет.

| Маршрут | Тело | Действие |
|---|---|---|
| `/api/farm/collect` | `{"version":0}` | Зачислить отложенные монеты, ресурсы в пределах склада и XP выполненных дневных заданий |
| `/api/farm/boost` | `{"version":1}` | Потратить один ускоритель, начать или продлить действие |
| `/api/farm/prestige` | `{"version":2}` | После подтверждения в клиенте начать новую ферму с постоянным бонусом |

В каждом примере подставьте текущую farm.version. Возвращается полное состояние. При выдаче редкой награды поле awardedRP показывает прибавку, player.points уже включает её. Визит и расчёт циклов не меняют версию. Успешные действия увеличивают её на единицу.

- farm.progress.today содержит московский номер дня, обычный XP за день, задания и награды. pending хранит невыданные монеты и ресурсы, boostUntil задаётся в Unix-секундах. Сезонные дни доступны в days и относятся к сохранённому season. В межсезонье progression.season пуст.
- progression содержит текущий уровень, границы опыта, параметры циклов наград и пороги улучшений. Для офиса берите officeAt, для остальных зданий upgradeAt. Индекс равен текущей ступени здания. [Полные правила](PROGRESSION.md).
- HTTP 400 LEVEL_REQUIRED означает нехватку уровня, PRESTIGE_LOCKED — недоступный сброс, NO_BOOST — нет ускорителей. NOTHING_TO_COLLECT означает отсутствие доступных наград, STORAGE_FULL — ресурсы остаются в копилке. При 409 STALE_VERSION обновите состояние.

## Личный квиз

| Путь | Вход | Результат |
|---|---|---|
| `/api/quiz` | {} | Последний раунд или null. Поле state.quiz содержит ту же структуру |
| `/api/quiz/answer` | {"id":7,"pos":0,"choice":2} | Текущий раунд с зафиксированным выбором |
| `/api/quiz/result` | {"id":7} | Указанный раунд, включая предыдущие |

Статусы scheduled, live, finished. Таймер строится по serverTime, startsAt, endsAt и question.closesAt. Индексы вопроса pos и варианта choice начинаются с 0. В live возвращаются prompt, options и свой choice либо null. После завершения result содержит correct, rank, bonus, points. Если игрок не отвечал, result равен null. При пропуске переходить к текущему вопросу. Перечитывать раунд при смене вопроса и возвращении из фона.

## Команды и кейсы

| Путь | Вход | Результат |
|---|---|---|
| `/api/team` | {} или {"code":"…"} | team, members, limit, locked, preview. Просмотр приглашения не меняет состав |
| `/api/team/create` | {"name":"Зелёный курс"} | Создатель становится капитаном, получает team.link |
| `/api/team/join` | {"code":"…"} | Вступление по ссылке или 32-значному коду без префикса team_ |
| `/api/team/rotate` | {} | Новая ссылка капитана, прежняя сразу недействительна |
| `/api/team/leave` | {"id":1} | Выход из указанной команды |
| `/api/cases` | {} | events с task, closed, plan, results и краткое описание своей команды |
| `/api/cases/try` | Решение ниже | tests с x, y, actual, expected, pass только по открытым примерам |
| `/api/cases/submit` | То же решение | Обновлённый список. У сданного кейса plan содержит passed, total, points и открытые tests |

Пример решения для шаблона «Приоритет заявок». Замените id на ID кейса. Поля и классы в API индексируются с нуля. Допустимые операции — `>=`, `<=`, `=`, `>`, `<`.

```json
{
  "id": 1,
  "rules": [
    {"field": 0, "op": ">=", "value": 100, "label": 0},
    {"field": 1, "op": ">=", "value": 30, "label": 1}
  ],
  "fallback": 2
}
```

## Ошибки

Ответ вида `{"error":"STALE_VERSION"}`. Игровой сервер ограничивает тело 4096 символами при чтении.

| Код | Реакция клиента |
|---|---|
| 401 UNAUTHORIZED | Переоткрыть Mini App, получить свежий initData |
| 409 STALE_VERSION, STALE_MARKET | Перечитать состояние и предложить заново подтвердить действие |
| 409 STALE_QUESTION, STALE_ANSWER, STALE_TEAM | Запросить актуальный раунд или состав команды |
| 400 SELECT_UNIVERSITY, UNKNOWN_UNIVERSITY, UNIVERSITY_ALREADY_SET | Проверить профиль и список вузов |
| 400 OUTSIDE_LAND, RIVER, ROAD, BRIDGE, BANK, ROADSIDE, OCCUPIED, NO_FUNDS, INVALID_SALE | Показать причину, дать изменить выбор |
| 400 BAD_INVITE, TEAM_FULL, ALREADY_MEMBER, ROSTER_LOCKED | Проверить ссылку и актуальный состав |
| 400 TEAM_REQUIRED, CAPTAIN_ONLY, CASE_CLOSED, BAD_RULES, ALREADY_SUBMITTED | Проверить права, срок, поля решения и результат своей команды |
| 404 NOT_FOUND, 413 TOO_LARGE, 500 REQUEST_FAILED | Проверить маршрут, размер запроса или сервер. При сетевом сбое сначала перечитать данные |

## Организатор

Отдельный процесс обслуживает GET / и POST /manage только на 127.0.0.1:38765. Используется тот же Origin и Content-Type application/json. Действия overview, save, publish, cancel, case реализованы в [service.js](../server/admin/service.js). Это внутренний интерфейс панели. В overview содержатся ключи ответов и скрытые проверки. Не подключать его к Mini App.

## Сезонный отбор

POST `/api/ratings` дополнительно возвращает `championship`. В нём season (title, starts, ends, active, next), rules, participants, qualified (число прошедших), table (топ-50) и me. Строка содержит id, caseRP, quizRP, total, qualified (флаг), rank. У me также есть cases и quizzes, квизы упорядочены по убыванию сезонных RP. До первого результата rank равен null. Общая сумма points не меняется.

Игровые квизы и кейсы содержат флаг qualifying. В POST /manage организатор задаёт config.qualifying при save квиза и qualifying на верхнем уровне при action=case. Значение по умолчанию false. Ошибки OUT_OF_SEASON, WEEK_FULL, MONTH_FULL и SOLO_ONLY отклоняют публикацию. В overview поле championship содержит полную таблицу без me. [Условия](TOURNAMENTS.md#championship).

## Данные профиля

POST `/api/profile/details` принимает строки `name` (до 80) и `studyGroup` (до 32). Пустые строки очищают поля. Игрок определяется по текущему входу. Ответ возвращает оба поля, также доступные владельцу в `details` ответа `/api/stats`. Ошибка формата — `INVALID_DETAILS`. Telegram-ник и фото отображаются клиентом без записи в базу.

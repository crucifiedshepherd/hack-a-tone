# Сервер на Mac · @rshb_play_bot

[Структура Mini App](../docs/INTERFACE.md) — пять отдельных экранов с нижней навигацией. Ферма, рынок, турниры, рейтинг и профиль.

Из server/ на Node 24+ выполнить npm ci, npm test, npm start. Сервер слушает 127.0.0.1:38764, БД players.sqlite. Для временного HTTPS в другом терминале можно запустить `ssh -T -o IdentityAgent=none -o IdentityFile=none -o ServerAliveInterval=30 -R 80:127.0.0.1:38764 nokey@localhost.run`. Адрес указать в BotFather для Main Mini App. При смене адреса обновить настройку. Оба процесса и Mac должны оставаться активными. Туннель завершает TLS у провайдера, использовать только для демо.

Для фронтенда POST /api/state, /api/universities и /api/profile с JSON как в локальном режиме. Передавать заголовок X-Telegram-Init-Data со значением Telegram.WebApp.initData. Сервер проверяет подпись Telegram, ID бота и возраст до часа. На 401 переоткрыть Mini App. Запросы к серверу идут с того же домена. Пока на / временный экран входа и выбора вуза. При интеграции заменить его сборкой клиента. Бот не отвечает на /start в этом режиме.

## Локальный режим без Telegram · не публиковать

В server/ выполнить npm ci на Node 24+ и npm test. Для локального фронтенда выполнить npm run dev. Тестовый сервер доступен только на 127.0.0.1:8787, хранит данные в local.sqlite. Суффикс ?demo=2 выбирает второго вымышленного игрока. В Telegram код из dev/ не загружается.

## Ане

Имена функций — state (вход или восстановление), universities (список), profile (выбор вуза один раз). Для первых двух передавать {}, для profile передавать {universityId: 1}. Первый вход возвращает player.universityId = null. После profile приходит полное состояние. Повтор того же выбора разрешён. Код ошибки в поле error.

```js
// На Mac с официальным telegram-web-app.js
const state = await fetch('/api/state', {
  method: 'POST', headers: {'X-Telegram-Init-Data': Telegram.WebApp.initData}
}).then(r => r.json())
// Только локально
const response = await fetch('http://127.0.0.1:8787/api/state', {
  method: 'POST', headers: {'Content-Type':'application/json'}, body: '{}'
})
```

## Владу

Стартовая структура — tgcloud/lib/profile.js, функция newFarm. Для игровых расчётов использовать чистые JS-модули в tgcloud/lib/game/ с расширением .js в импортах, без Node API и npm-зависимостей. Сейчас ферма хранится как JSON одной записью игрока. На Mac работает базовое производство. Изменение цен и контракты пока не подключены. Согласовать запись изменений с проверкой версии перед подключением игровых действий.

## Резервный вариант Telegram Serverless, пока недоступен

Из server/ выполнить npx tgcloud login. Ввести локально CLI Access token из BotFather → бот → Serverless → CLI Access. Секреты в Git не добавлять. Для нового пустого проекта проверить npx tgcloud status, затем npx tgcloud push и npx tgcloud migrate после проверки плана создания players. Если у бота уже есть модули, сначала сверить удалённые изменения. Проверить state из Mini App дважды. До появления сборки клиента размещение фронтенда и URL Main Mini App не настроены.

[Документация Telegram Serverless](https://core.telegram.org/bots/serverless/)

## Первый игровой цикл на Mac и в dev

POST /api/state и /api/profile возвращают также universities, buildPrices (по kind), upgradePrices (по slot). Отдельно запрашивать вузы необязательно. Действия возвращают обновлённое состояние. Для всех действий передавать актуальный farm.version в поле version. При HTTP 409 запросить state заново. Не повторять действия автоматически.

- /api/farm/build — slot и kind (field, mill, dairy, cheese_factory).
- /api/farm/upgrade — slot.
- /api/farm/toggle — slot переработчика и enabled (boolean).
- /api/market/sell — product, quantity, period из market.period.

Расчёт выполняется при обращении к серверу. Обновлять экран вручную или при возврате. Временные чистые функции в mac/farm.js можно заменить модулем Влада через mac/actions.js. Цены пока постоянные. Контракты пока не подключены.

## Онлайн-квиз и рейтинг на Mac и в dev

POST с тем же заголовком Telegram, что и у state. В демо любой участник с выбранным вузом может запустить раунд. Банк вопросов фиксированный. Результаты реальных турниров на этих данных оценивать нельзя.

- /api/quiz — текущий или последний квиз, до первого запуска null. Этот же объект есть в state.quiz.
- /api/quiz/start — {previousId: null} для первого запуска, затем ID предыдущего раунда. Если турнир уже идёт, вернётся он же. Старт через 10 секунд.
- /api/quiz/answer — {id, pos, choice}, индексы с нуля. Пять вопросов по 20 секунд, время сервера, опоздавшие подключаются к текущему. При 409 перечитать раунд. Первый принятый ответ окончательный.
- /api/quiz/result — {id}. Пока идёт квиз, возвращает текущий вопрос с closesAt. После завершения result содержит correct, rank, bonus, points или null для наблюдателя.
- /api/leaderboard — первые 50 участников с выбранным вузом по убыванию RP. При равенстве места делятся.

Итог фиксируется при обращении к серверу после окончания раунда в одной транзакции SQLite. За участие даём 10 RP при хотя бы одном ответе, ещё 10 за каждый верный ответ. Бонус 40, 20 или 10 за первые три места при ненулевом результате.

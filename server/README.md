# Сервер · Telegram Serverless

В server/ выполнить npm ci на Node 24+ и npm test. Для локального фронтенда выполнить npm run dev. Тестовый сервер доступен только на 127.0.0.1:8787, хранит данные в local.sqlite. Суффикс ?demo=2 выбирает второго вымышленного игрока. В Telegram код из dev/ не загружается.

## Ане

Имена функций — state (вход или восстановление), universities (список), profile (выбор вуза один раз). Для первых двух передавать {}, для profile передавать {universityId: 1}. Первый вход возвращает player.universityId = null. После profile приходит полное состояние. Повтор того же выбора разрешён. В Telegram код ошибки находится в err.parameters?.code, локально в error.

```js
// В Telegram с официальным telegram-web-app.js
Telegram.WebApp.Serverless.call('state', {}, (err, state) => {
  if (err) return console.error(err.type, err.parameters?.code)
  console.log(state.farm)
})
// Только локально
const response = await fetch('http://127.0.0.1:8787/api/state', {
  method: 'POST', headers: {'Content-Type':'application/json'}, body: '{}'
})
```

## Владу

Стартовая структура — tgcloud/lib/profile.js, функция newFarm. Для игровых расчётов использовать чистые JS-модули в tgcloud/lib/game/ с расширением .js в импортах, без Node API и npm-зависимостей. Сейчас ферма хранится как JSON одной записью игрока. Производство, изменение рынка, контракты и квизы ещё не подключены. Согласовать запись изменений с проверкой версии перед подключением игровых действий.

## Подключение бота

Из server/ выполнить npx tgcloud login. Ввести локально CLI Access token из BotFather → бот → Serverless → CLI Access. Секреты в Git не добавлять. Для нового пустого проекта проверить npx tgcloud status, затем npx tgcloud push и npx tgcloud migrate после проверки плана создания players. Если у бота уже есть модули, сначала сверить удалённые изменения. Проверить state из Mini App дважды. До появления сборки клиента размещение фронтенда и URL Main Mini App не настроены.

[Документация Telegram Serverless](https://core.telegram.org/bots/serverless/)

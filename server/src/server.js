import {gameServer} from './game-http.js'
import {botId, databaseFile, gamePort} from './config.js'

gameServer({file:databaseFile(false), botId})
  .listen(gamePort, '127.0.0.1', () => console.log('Mini App on 127.0.0.1:'+gamePort))

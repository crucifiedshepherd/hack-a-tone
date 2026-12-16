import {gameServer} from './game-http.js'

const file = new URL('../players.sqlite', import.meta.url)
gameServer({file, botId: '9254790419'})
  .listen(38764, '127.0.0.1', () => console.log('Mini App on 127.0.0.1:38764'))

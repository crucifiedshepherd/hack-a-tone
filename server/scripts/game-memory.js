import {openDatabase} from '../src/database.js'
export const gameMemory = () => openDatabase(':memory:')

import { createServer } from 'node:http';
import { handle } from './app.mjs';
import { localStore } from './store.mjs';
const store = await localStore(process.env.FAMILY_GIFT_DB || '.data/family-gift.sqlite');
createServer((req,res) => handle(req,res,store)).listen(4173, '127.0.0.1', () => console.log('Family Gift: http://localhost:4173'));

import { createServer } from 'node:http';
import { handle } from '../../server/app.mjs';
import { productionStore } from '../../server/store.mjs';
const store = await productionStore();
export default createServer((req, res) => handle(req, res, store));

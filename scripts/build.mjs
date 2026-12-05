import { mkdir, cp } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
console.log('Built Family Gift frontend. Netlify bundles netlify/server/index.mjs separately.');

import { readFile, mkdir, writeFile } from 'node:fs/promises';

const iikoMap = (await readFile(new URL('./src/iiko-item-map.js', import.meta.url), 'utf8'))
  .replace('export const defaultIikoItemMap', 'const defaultIikoItemMap');
const orders = (await readFile(new URL('./src/index.js', import.meta.url), 'utf8'))
  .replace("import { defaultIikoItemMap } from './iiko-item-map.js';\n", '');
const output = new URL('./dist/worker.js', import.meta.url);
await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(output, `// Generated from src/iiko-item-map.js and src/index.js.\n${iikoMap}\n${orders}`);

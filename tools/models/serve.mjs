// Sirve la escena y guarda los fotogramas que envía el navegador. Uso: node serve.mjs <carpeta con node_modules> <salida>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [deps, out] = process.argv.slice(2);
const three = join(deps, 'node_modules/three');
const html = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><body><script type="module" src="/models.js"></script>`;

createServer((req, res) => {
  res.setHeader('cache-control', 'no-store');
  const path = new URL(req.url, 'http://x').pathname;
  if (req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const [, kind, name, n] = path.split('/');
      if (kind === 'frame' && /^\w+$/.test(name) && /^\d+$/.test(n)) {
        mkdirSync(join(out, name), { recursive: true });
        writeFileSync(join(out, name, `${n}.png`), Buffer.from(Buffer.concat(chunks).toString().split(',')[1], 'base64'));
      }
      res.end();
      if (kind === 'done') process.exit(0);
    });
    return;
  }
  if (path === '/') return res.setHeader('content-type', 'text/html').end(html);
  res.setHeader('content-type', 'text/javascript');
  try {
    if (path === '/models.js') return res.end(readFileSync(join(here, 'models.js')));
    if (path.startsWith('/three/') && !path.includes('..')) return res.end(readFileSync(join(three, path.slice(7))));
  } catch {
    // cae al 404
  }
  res.writeHead(404).end();
}).listen(4173, '127.0.0.1');

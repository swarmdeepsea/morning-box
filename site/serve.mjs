// Serves dist/ under a subpath, the way GitHub Pages does. Run: npm run serve, then open the printed address.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
export function serve({ dir = fileURLToPath(new URL('../dist', import.meta.url)), base = '/morning-box/', port = 0 } = {}) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const file = path.join(dir, path.normalize(decodeURIComponent(url.pathname.slice(base.length - 1))));
    try {
      if (!url.pathname.startsWith(base) || !file.startsWith(dir)) throw new Error('outside');
      const at = (await stat(file)).isDirectory() ? path.join(file, 'index.html') : file;
      const type = TYPES[path.extname(at)] ?? 'application/octet-stream', body = await readFile(at);
      const zip = /text|json/.test(type);
      res.writeHead(200, { 'content-type': type, ...(zip && { 'content-encoding': 'gzip' }) }).end(zip ? gzipSync(body) : body);
    } catch { res.writeHead(404).end('Not found'); }
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({ server, url: `http://127.0.0.1:${server.address().port}${base}` })));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log((await serve({ port: 4173 })).url);

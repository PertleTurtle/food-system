// Tiny local web server: `node serve.js`, then open http://localhost:5173
// Phones on the same Wi-Fi can use the "phone" address it prints.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif',
};
const port = process.env.PORT || 5173;

http.createServer((req, res) => {
  let name;
  try { name = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400).end(); return; }
  const file = path.join(__dirname, name === '/' ? 'index.html' : name);
  const rel = path.relative(__dirname, file);
  if (rel.startsWith('.') || path.isAbsolute(rel)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(port, () => {
  console.log(`On this computer: http://localhost:${port}`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`On your phone:    http://${a.address}:${port}`);
});

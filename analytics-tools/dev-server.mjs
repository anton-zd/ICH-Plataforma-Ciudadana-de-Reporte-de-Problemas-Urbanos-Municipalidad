import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('public');
const logs = path.resolve('analytics-tools', 'logs');
fs.mkdirSync(logs, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const allowedLogPaths = new Set(['/', '/index.html', '/ciudadano.html', '/dashboard.html', '/sereno.html']);

http.createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { pathname = ''; }
  const file = path.resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
  const safePath = allowedLogPaths.has(pathname) ? pathname : '/resource';
  const method = ['GET', 'HEAD'].includes(request.method) ? request.method : 'OTHER';
  let status = 200;
  let data;
  try {
    if (!pathname || (file !== root && !file.startsWith(root + path.sep))) status = 400;
    else if (!['GET', 'HEAD'].includes(request.method)) status = 405;
    else data = fs.readFileSync(file);
  } catch (error) {
    status = error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 500;
  }
  const bytes = data && data.length < 10000000 ? data.length : '-';
  response.writeHead(status, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  response.end(method === 'HEAD' || !data ? undefined : data);
  const now = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = n => String(n).padStart(2, '0');
  const date = `${pad(now.getUTCDate())}/${months[now.getUTCMonth()]}/${now.getUTCFullYear()}:${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())} +0000`;
  fs.appendFileSync(path.join(logs, 'access.log'), `- - - [${date}] "${method} ${safePath} HTTP/1.1" ${status} ${bytes}\n`);
  if (status >= 400) fs.appendFileSync(path.join(logs, 'error.log'), `[${date}] HTTP ${status}\n`);
}).listen(8080, '127.0.0.1', () => console.log('Servidor local: http://localhost:8080'));

import fs from 'node:fs';
import path from 'node:path';

const input = path.resolve('analytics-tools', 'logs', 'access.log');
const output = path.resolve('analytics-tools', 'data', 'server.jsonl');
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const rows = fs.readFileSync(input, 'utf8').split(/\r?\n/).filter(Boolean).map((line, index) => {
  const match = line.match(/^- - - \[(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) \+0000\] "(?:GET|HEAD|OTHER) \/(?:index\.html|ciudadano\.html|dashboard\.html|sereno\.html|resource)? HTTP\/1\.1" (\d{3}) (?:\d{1,7}|-)$/);
  if (!match || !months.includes(match[2])) throw new Error(`Línea de acceso inválida: ${index + 1}`);
  const timestamp = new Date(Date.UTC(+match[3], months.indexOf(match[2]), +match[1], +match[4], +match[5], +match[6])).toISOString();
  return { timestamp, source: 'server', event: 'http_request', status: +match[7] < 400 ? 'ok' : 'error', duration_ms: null, request_id: '' };
});
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, rows.map(row => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : ''));
console.log(`${rows.length} registros procesados.`);

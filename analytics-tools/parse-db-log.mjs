import fs from 'node:fs';
import path from 'node:path';

const input = path.resolve('analytics-tools', 'logs', 'db-queries.csv');
const output = path.resolve('analytics-tools', 'data', 'database.jsonl');
const lines = fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
const headers = (lines.shift() || '').split(',').map(value => value.trim());
const required = ['timestamp', 'event', 'status', 'duration_ms', 'request_id'];
if (!required.every(name => headers.includes(name))) throw new Error('Faltan columnas requeridas en el CSV.');
const rows = lines.map((line, index) => {
  const values = line.split(',');
  if (values.length !== headers.length) throw new Error(`CSV inválido en línea ${index + 2}.`);
  const item = Object.fromEntries(headers.map((name, i) => [name, values[i].trim()]));
  const duration = item.duration_ms === '' ? null : Number(item.duration_ms);
  if (item.event !== 'db_query' || !['ok', 'error', 'inicio'].includes(item.status) ||
      !Number.isFinite(Date.parse(item.timestamp)) || !/^(?:[0-9a-f-]{36})?$/i.test(item.request_id) ||
      /\d{8}/.test(item.request_id) ||
      !(duration === null || (Number.isInteger(duration) && duration >= 0 && duration <= 3600000))) {
    throw new Error(`Registro inválido en línea ${index + 2}.`);
  }
  return { timestamp: new Date(item.timestamp).toISOString(), source: 'database', event: 'db_query',
    status: item.status, duration_ms: duration, request_id: item.request_id };
});
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, rows.map(row => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : ''));
console.log(`${rows.length} registros procesados.`);

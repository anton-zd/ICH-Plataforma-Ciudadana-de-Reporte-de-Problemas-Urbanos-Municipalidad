import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('analytics-tools', 'data');
const sources = ['frontend', 'server', 'backend', 'database'];
const frontend = new Set(['clic_reportar_emergencia', 'clic_probar_modo_accesible', 'clic_acceso_rol',
  'clic_pedir_ayuda', 'seleccion_tipo_emergencia', 'confirmar_ubicacion_gps', 'confirmar_ubicacion_manual',
  'enviar_reporte_emergencia', 'consultar_seguimiento', 'confirmar_atencion_ciudadano',
  'despachar_unidad', 'cerrar_incidente_operador', 'filtrar_historial', 'exportar_historial_excel',
  'ver_mapa_calor', 'sereno_marcar_en_camino', 'sereno_cerrar_atencion', 'sereno_cambiar_estado_operativo',
  'accesibilidad_tamano_texto', 'accesibilidad_alto_contraste', 'accesibilidad_lectura_voz', 'error_frontend_js']);
const permitted = { frontend, server: new Set(['http_request']),
  backend: new Set(['auth_ciudadano_inicio', 'auth_ciudadano_exitoso', 'auth_ciudadano_rechazado']),
  database: new Set(['db_query']) };
const records = new Map();
fs.mkdirSync(dir, { recursive: true });
for (const source of sources) {
  const file = path.join(dir, `${source}.jsonl`);
  if (!fs.existsSync(file)) { console.warn(`No existe ${source}.jsonl; fuente omitida.`); continue; }
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  lines.forEach((line, i) => {
    const row = JSON.parse(line);
    if (row.source !== source || !permitted[source].has(row.event) ||
        !['ok', 'error', 'inicio'].includes(row.status) || !Number.isFinite(Date.parse(row.timestamp)) ||
        !/^(?:[0-9a-f-]{36})?$/i.test(row.request_id || '') || /\d{8}/.test(row.request_id || '') ||
        !(row.duration_ms == null || (Number.isInteger(row.duration_ms) && row.duration_ms >= 0 && row.duration_ms <= 3600000))) {
      throw new Error(`Registro inválido en ${source}.jsonl:${i + 1}`);
    }
    const clean = { timestamp: new Date(row.timestamp).toISOString(), source, event: row.event,
      status: row.status, duration_ms: row.duration_ms ?? null, request_id: row.request_id || '' };
    records.set(JSON.stringify(clean), clean);
  });
}
const result = [...records.values()].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
const fields = ['timestamp', 'source', 'event', 'status', 'duration_ms', 'request_id'];
const csv = [fields.join(','), ...result.map(row => fields.map(field => `"${String(row[field] ?? '').replace(/"/g, '""')}"`).join(','))].join('\r\n');
fs.writeFileSync(path.join(dir, 'registros_consolidados.csv'), csv + '\r\n');
fs.writeFileSync(path.join(dir, 'resultados.json'), JSON.stringify({
  total: result.length, fuentes: Object.fromEntries(sources.map(source => [source, result.filter(row => row.source === source).length]))
}, null, 2) + '\n');
console.log(`${result.length} registros consolidados.`);

import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@^2/cors';

const ALLOWED_EVENTS = new Set([
  'clic_reportar_emergencia', 'clic_probar_modo_accesible', 'clic_acceso_rol',
  'clic_pedir_ayuda', 'seleccion_tipo_emergencia', 'confirmar_ubicacion_gps',
  'confirmar_ubicacion_manual', 'enviar_reporte_emergencia', 'consultar_seguimiento',
  'confirmar_atencion_ciudadano', 'despachar_unidad', 'cerrar_incidente_operador',
  'filtrar_historial', 'exportar_historial_excel', 'ver_mapa_calor',
  'sereno_marcar_en_camino', 'sereno_cerrar_atencion', 'sereno_cambiar_estado_operativo',
  'accesibilidad_tamano_texto', 'accesibilidad_alto_contraste',
  'accesibilidad_lectura_voz', 'error_frontend_js',
  'auth_ciudadano_inicio', 'auth_ciudadano_exitoso', 'auth_ciudadano_rechazado',
  'http_request', 'db_query'
]);
const FRONTEND_EVENTS = new Set([...ALLOWED_EVENTS].filter(event =>
  !event.startsWith('auth_') && event !== 'http_request' && event !== 'db_query'));
const PAGES = new Set(['/', '/index.html', '/ciudadano.html', '/dashboard.html', '/sereno.html']);
const ELEMENTS = new Set(['', 'violencia', 'robo', 'accidente', 'auxilio', 'otros',
  'ciudadano', 'operador', 'sereno', 'Error', 'TypeError', 'ReferenceError',
  'SyntaxError', 'RangeError', 'SecurityError', 'NetworkError', 'otro']);
const SOURCES = new Set(['frontend', 'server', 'backend', 'database']);
const STATUSES = new Set(['ok', 'error', 'inicio']);

function respond(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return respond({ error: 'Método no permitido.' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return respond({ error: 'Servicio no configurado.' }, 500);
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 4096) return respond({ error: 'Solicitud demasiado grande.' }, 413);
  let value: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return respond({ error: 'Solicitud demasiado grande.' }, 413);
    value = JSON.parse(raw);
  } catch {
    return respond({ error: 'JSON inválido.' }, 400);
  }
  if (!value || typeof value !== 'object' ||
      typeof value.source !== 'string' || !SOURCES.has(value.source) ||
      typeof value.event !== 'string' || !ALLOWED_EVENTS.has(value.event)) {
    return respond({ error: 'Fuente o evento inválido.' }, 400);
  }
  if (value.source !== 'frontend' || !FRONTEND_EVENTS.has(value.event)) {
    return respond({ error: 'Fuente no autorizada.' }, 403);
  }
  if (typeof value.status !== 'string' || !STATUSES.has(value.status) ||
      typeof value.pagina !== 'string' || !PAGES.has(value.pagina) ||
      typeof value.elemento !== 'string' || !ELEMENTS.has(value.elemento) ||
      typeof value.request_id !== 'string' || !/^(?:[0-9a-f-]{36})?$/i.test(value.request_id) ||
      /\d{8}/.test(value.request_id) ||
      !(value.duration_ms === null ||
        (typeof value.duration_ms === 'number' && Number.isInteger(value.duration_ms) &&
          value.duration_ms >= 0 && value.duration_ms <= 3600000))) {
    return respond({ error: 'Campos de analítica inválidos.' }, 400);
  }
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error } = await admin.from('eventos_analitica').insert({
    source: value.source, event: value.event, status: value.status,
    duration_ms: value.duration_ms, request_id: value.request_id,
    pagina: value.pagina, elemento: value.elemento
  });
  if (error) {
    console.error('No se pudo guardar un evento de analítica.');
    return respond({ error: 'No se pudo registrar el evento.' }, 500);
  }
  return respond({ ok: true }, 201);
});

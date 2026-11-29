'use strict';

(() => {
  const url = 'https://lipzgvzhiznoebmzjmwi.supabase.co';
  const key = 'sb_publishable_HdsFY1neo8q0nRCp-Wog1A_ideexOdx';
  const events = new Set([
    'clic_reportar_emergencia', 'clic_probar_modo_accesible', 'clic_acceso_rol',
    'clic_pedir_ayuda', 'seleccion_tipo_emergencia', 'confirmar_ubicacion_gps',
    'confirmar_ubicacion_manual', 'enviar_reporte_emergencia', 'consultar_seguimiento',
    'confirmar_atencion_ciudadano', 'despachar_unidad', 'cerrar_incidente_operador',
    'filtrar_historial', 'exportar_historial_excel', 'ver_mapa_calor',
    'sereno_marcar_en_camino', 'sereno_cerrar_atencion', 'sereno_cambiar_estado_operativo',
    'accesibilidad_tamano_texto', 'accesibilidad_alto_contraste',
    'accesibilidad_lectura_voz', 'error_frontend_js'
  ]);
  const pages = new Set(['/', '/index.html', '/ciudadano.html', '/dashboard.html', '/sereno.html']);
  const elements = new Set(['', 'violencia', 'robo', 'accidente', 'auxilio', 'otros',
    'ciudadano', 'operador', 'sereno', 'Error', 'TypeError', 'ReferenceError',
    'SyntaxError', 'RangeError', 'SecurityError', 'NetworkError', 'otro']);
  const statuses = new Set(['ok', 'error', 'inicio']);
  if (typeof window.gtag !== 'function') {
    console.warn('GA4 no está habilitado; la analítica propia sigue activa.');
  }
  function track(eventName, { elemento = '', status = 'ok', duration_ms = null, request_id = '' } = {}) {
    if (!events.has(eventName)) {
      console.warn('Evento de analítica no permitido.');
      return;
    }
    const pagina = pages.has(location.pathname) ? location.pathname : '/';
    const safeElement = elements.has(elemento) ? elemento : '';
    const safeStatus = statuses.has(status) ? status : 'error';
    const duration = Number.isFinite(duration_ms) && duration_ms >= 0 && duration_ms <= 3600000
      ? Math.round(duration_ms) : null;
    const requestId = typeof request_id === 'string' &&
      /^[0-9a-f-]{36}$/i.test(request_id) && !/\d{8}/.test(request_id) ? request_id : '';
    if (request_id && !requestId) console.warn('Identificador de analítica inválido o no permitido.');
    const record = { source: 'frontend', event: eventName, status: safeStatus,
      duration_ms: duration, request_id: requestId, pagina, elemento: safeElement };
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, {
        page_path: pagina, ui_element: safeElement, event_status: safeStatus, debug_mode: true,
        page_location: location.origin + pagina, page_referrer: ''
      });
    }
    void fetch(`${url}/functions/v1/analytics-ingest`, {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: key },
      body: JSON.stringify(record), referrerPolicy: 'no-referrer'
    }).then(response => {
      if (!response.ok) console.warn('No se pudo registrar el evento de analítica:', response.status);
    }).catch(() => console.warn('No se pudo conectar al servicio de analítica.'));
  }
  window.SerenazgoAnalytics = { track };
  window.addEventListener('error', event => {
    const name = event.error?.name;
    track('error_frontend_js', { elemento: elements.has(name) ? name : 'otro', status: 'error' });
  });
  const clickEvents = {
    'btn-pedir-ayuda': 'clic_pedir_ayuda',
    'btn-enviar-reporte': 'enviar_reporte_emergencia',
    'btn-confirmar-atencion-si': 'confirmar_atencion_ciudadano',
    'btn-confirmar-atencion-no': 'confirmar_atencion_ciudadano',
    'btn-confirmar-asignacion': 'despachar_unidad',
    'btn-confirmar-cierre': 'cerrar_incidente_operador',
    'btn-exportar-excel': 'exportar_historial_excel',
    'btn-en-camino': 'sereno_marcar_en_camino',
    'btn-confirmar-cierre-sereno': 'sereno_cerrar_atencion',
    'btn-actualizar-estado-sereno': 'sereno_cambiar_estado_operativo'
  };
  document.addEventListener('click', event => {
    const target = event.target.closest('button, a');
    if (!target || target.disabled) return;
    if (clickEvents[target.id]) track(clickEvents[target.id], { status: 'inicio' });
    if (target.dataset.view === 'mapa-calor') track('ver_mapa_calor');
    if (target.dataset.accessibilityToggle === 'highContrast') track('accesibilidad_alto_contraste');
    if (target.dataset.accessibilityToggle === 'voiceGuide') track('accesibilidad_lectura_voz');
    if (location.pathname === '/' || location.pathname === '/index.html') {
      if (target.matches('.btn-cta-hero, .btn-nav-emergency, .service-card')) track('clic_reportar_emergencia');
      if (target.matches('.btn-beneficiary, a[href="/dashboard.html"], a[href="/sereno.html"]')) {
        const path = new URL(target.href, location.href).pathname;
        const role = path === '/dashboard.html' ? 'operador' : path === '/sereno.html' ? 'sereno' : 'ciudadano';
        track('clic_acceso_rol', { elemento: role });
      }
    }
  });
  document.addEventListener('submit', event => {
    if (event.target.id === 'form-buscar-ticket') track('consultar_seguimiento', { status: 'inicio' });
  });
  document.addEventListener('input', event => {
    if (event.target.id === 'accessibility-font-range') track('accesibilidad_tamano_texto');
    if (event.target.id === 'historial-filtro-buscar') track('filtrar_historial');
  });
  document.addEventListener('change', event => {
    if (['historial-filtro-tipo', 'historial-filtro-estado', 'historial-filtro-patrulla'].includes(event.target.id)) {
      track('filtrar_historial');
    }
  });
})();

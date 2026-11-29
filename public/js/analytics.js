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
  const consentKey = 'serenazgo-ga-consent';
  let gaFrame = null;
  let gaReady = false;
  const pending = [];

  function setConsent(accepted) {
    try { localStorage.setItem(consentKey, accepted ? 'yes' : 'no'); }
    catch (error) { console.warn('No se pudo guardar la preferencia de analítica.', error); }
    if (!accepted) {
      gaFrame?.remove();
      gaFrame = null;
      gaReady = false;
      pending.length = 0;
      return;
    }
    if (gaFrame) return;
    gaFrame = document.createElement('iframe');
    gaFrame.hidden = true;
    gaFrame.title = 'Analítica anónima';
    gaFrame.sandbox = 'allow-scripts';
    gaFrame.referrerPolicy = 'no-referrer';
    gaFrame.src = '/analytics-ga.html';
    document.body.appendChild(gaFrame);
  }

  window.addEventListener('message', event => {
    if (event.source !== gaFrame?.contentWindow || event.data !== 'serenazgo-ga-ready') return;
    gaReady = true;
    pending.splice(0).forEach(item => gaFrame.contentWindow.postMessage(item, '*'));
  });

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
      /^[a-f-]{36}$/.test(request_id) ? request_id : '';
    const record = { source: 'frontend', event: eventName, status: safeStatus,
      duration_ms: duration, request_id: requestId, pagina, elemento: safeElement };
    if (gaFrame) {
      const message = { event: eventName, pagina, elemento: safeElement, status: safeStatus };
      if (gaReady) gaFrame.contentWindow.postMessage(message, '*');
      else if (pending.length < 50) pending.push(message);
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
  document.addEventListener('DOMContentLoaded', () => {
    let consent;
    try { consent = localStorage.getItem(consentKey); }
    catch (error) { console.warn('No se pudo leer la preferencia de analítica.', error); }
    const panel = document.createElement('div');
    panel.className = 'card p-3 shadow position-fixed bottom-0 end-0 m-3';
    panel.style.cssText = 'z-index:1100;max-width:min(24rem,calc(100vw - 2rem));';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Preferencia de Google Analytics');
    panel.innerHTML = '<p class="mb-2">¿Permites Google Analytics para medir el uso? No se envían formularios ni direcciones completas.</p><div class="d-flex flex-wrap gap-2"><button type="button" class="btn btn-primary" data-ga="yes">Permitir</button><button type="button" class="btn btn-outline-secondary" data-ga="no">No permitir</button></div>';
    panel.addEventListener('click', event => {
      const choice = event.target.closest('button[data-ga]');
      if (!choice) return;
      setConsent(choice.dataset.ga === 'yes');
      panel.classList.add('hidden');
    });
    document.body.appendChild(panel);
    if (consent === 'yes') setConsent(true);
    if (consent === 'yes' || consent === 'no') panel.classList.add('hidden');
    const settings = document.createElement('button');
    settings.type = 'button';
    settings.className = 'btn btn-sm btn-outline-secondary';
    settings.textContent = 'Preferencias de analítica';
    settings.addEventListener('click', () => { panel.classList.remove('hidden'); panel.querySelector('button').focus(); });
    document.body.appendChild(settings);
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
    'btn-actualizar-estado-sereno': 'sereno_cambiar_estado_operativo',
    'btn-probar-accesibilidad': 'clic_probar_modo_accesible'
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

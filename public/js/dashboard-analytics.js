'use strict';

(() => {
  const sources = ['frontend', 'server', 'backend', 'database'];
  let records = [];
  let channel = null;
  let generation = 0;
  let loadVersion = 0;
  let pending = null;
  const charts = new Map();
  const byId = id => document.getElementById(id);

  function render() {
    const filter = byId('analitica-fuente').value;
    const search = byId('analitica-buscar').value.trim().toLowerCase();
    const tbody = byId('analitica-tabla');
    tbody.replaceChildren();
    records.filter(row => (!filter || row.source === filter) &&
      `${row.event} ${row.request_id}`.toLowerCase().includes(search)).slice(0, 100).forEach(row => {
      const tr = document.createElement('tr');
      [new Date(row.timestamp).toLocaleString('es-PE'), row.source, row.event, row.status,
        row.duration_ms ?? '—', row.request_id || '—', row.pagina || '—', row.elemento || '—']
        .forEach(value => { const td = document.createElement('td'); td.textContent = String(value); tr.appendChild(td); });
      tbody.appendChild(tr);
    });
    if (!tbody.children.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'No hay registros para mostrar.';
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    byId('analitica-chart-error').classList.toggle('hidden', typeof Chart !== 'undefined');
    sources.forEach(source => {
      const rows = records.filter(row => row.source === source);
      byId(`kpi-an-${source}`).textContent = String(rows.length);
      const counts = new Map();
      rows.forEach(row => counts.set(row.event, (counts.get(row.event) || 0) + 1));
      const list = document.createElement('ul');
      if (!counts.size) {
        const li = document.createElement('li');
        li.textContent = 'Sin eventos.';
        list.appendChild(li);
      }
      counts.forEach((count, event) => {
        const li = document.createElement('li');
        li.textContent = `${event}: ${count}`;
        list.appendChild(li);
      });
      byId(`texto-an-${source}`).replaceChildren(list);
      if (typeof Chart === 'undefined') return;
      charts.get(source)?.destroy();
      const highContrast = document.documentElement.classList.contains('high-contrast');
      charts.set(source, new Chart(byId(`grafico-an-${source}`), {
        type: 'bar',
        data: { labels: [...counts.keys()], datasets: [{ label: 'Eventos', data: [...counts.values()], backgroundColor: highContrast ? '#ffff00' : '#1565c0' }] },
        options: { responsive: true, maintainAspectRatio: false,
          plugins: { legend: { labels: { color: highContrast ? '#ffffff' : '#475569' } } },
          scales: {
            x: { ticks: { color: highContrast ? '#ffffff' : '#475569' } },
            y: { beginAtZero: true, ticks: { precision: 0, color: highContrast ? '#ffffff' : '#475569' } }
          } }
      }));
    });
  }

  function merge(rows) {
    const merged = new Map(records.map(row => [row.id, row]));
    rows.forEach(row => merged.set(row.id, row));
    records = [...merged.values()].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 200);
  }

  async function load() {
    if (!dashboardState.usuarioActual) return;
    const version = generation;
    const currentLoad = ++loadVersion;
    const arriving = [];
    pending = arriving;
    try {
      const { data, error } = await supabaseClient.from('eventos_analitica')
        .select('id,timestamp,source,event,status,duration_ms,request_id,pagina,elemento')
        .order('timestamp', { ascending: false }).limit(200);
      if (version !== generation || currentLoad !== loadVersion) return;
      if (error) throw error;
      records = data || [];
      merge(arriving);
      render();
    } catch (error) {
      if (version !== generation || currentLoad !== loadVersion) return;
      console.error('No se pudo cargar la analítica:', error);
      notify('No se pudo cargar la analítica.', 'error');
    } finally {
      if (pending === arriving) pending = null;
    }
  }

  function subscribe() {
    if (channel || !dashboardState.usuarioActual) return;
    const version = generation;
    channel = supabaseClient.channel('analitica-operador')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'eventos_analitica' }, payload => {
        if (version !== generation) return;
        pending?.push(payload.new);
        merge([payload.new]);
        render();
      }).subscribe(status => {
        if (version !== generation) return;
        const badge = byId('analitica-realtime');
        badge.textContent = status === 'SUBSCRIBED' ? 'Clics en tiempo real activo' :
          status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' ? 'Realtime no disponible' : 'Conectando Realtime…';
        badge.classList.toggle('bg-success', status === 'SUBSCRIBED');
        badge.classList.toggle('bg-secondary', status !== 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') void load();
      });
  }

  function parseCsv(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
    const parse = line => {
      const fields = [];
      let value = '', quoted = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') {
          if (quoted && line[i + 1] === '"') { value += '"'; i++; }
          else quoted = !quoted;
        } else if (line[i] === ',' && !quoted) { fields.push(value); value = ''; }
        else value += line[i];
      }
      if (quoted) throw new Error('CSV inválido.');
      fields.push(value);
      return fields;
    };
    const headers = parse(lines.shift() || '');
    return lines.map(line => {
      const fields = parse(line);
      if (fields.length !== headers.length) throw new Error('CSV inválido.');
      return Object.fromEntries(headers.map((key, index) => [key, fields[index]]));
    });
  }

  async function importar(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 1048576) throw new Error('El archivo supera 1 MB.');
      const text = await file.text();
      const input = file.name.toLowerCase().endsWith('.jsonl')
        ? text.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)) : parseCsv(text);
      if (!input.length || input.length > 200) throw new Error('Importa entre 1 y 200 registros.');
      const rows = input.map(row => {
        const eventName = row.source === 'server' ? 'http_request' : row.source === 'database' ? 'db_query' : '';
        const duration = row.duration_ms === '' || row.duration_ms == null ? null : Number(row.duration_ms);
        if (!eventName || row.event !== eventName || !['ok', 'error', 'inicio'].includes(row.status) ||
            !Number.isFinite(Date.parse(row.timestamp)) ||
            !(duration === null || (Number.isInteger(duration) && duration >= 0 && duration <= 3600000)) ||
            !/^(?:[0-9a-f-]{36})?$/i.test(row.request_id || '') ||
            /\d{8}/.test(row.request_id || '')) throw new Error('Archivo con registro inválido.');
        return { timestamp: new Date(row.timestamp).toISOString(), source: row.source, event: eventName,
          status: row.status, duration_ms: duration, request_id: row.request_id || '', pagina: '', elemento: '' };
      });
      const { error } = await supabaseClient.from('eventos_analitica').insert(rows);
      if (error) throw error;
      notify('Registros importados.', 'success');
      await load();
    } catch {
      console.error('No se pudo importar el archivo de analítica.');
      notify('No se pudo importar el archivo. Verifica el formato y los permisos.', 'error');
    } finally { event.target.value = ''; }
  }

  function exportar() {
    if (!records.length) { notify('No hay registros para exportar.', 'info'); return; }
    const fields = ['timestamp', 'source', 'event', 'status', 'duration_ms', 'request_id', 'pagina', 'elemento'];
    const csv = [fields.join(','), ...records.map(row => fields.map(field =>
      `"${String(row[field] ?? '').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'analitica.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('[data-view="analitica"]').addEventListener('click', () => {
      subscribe();
      void load();
    });
    byId('analitica-actualizar').addEventListener('click', () => void load());
    byId('analitica-importar').addEventListener('click', () => byId('analitica-archivo').click());
    byId('analitica-archivo').addEventListener('change', importar);
    byId('analitica-exportar').addEventListener('click', exportar);
    byId('analitica-fuente').addEventListener('change', render);
    byId('analitica-buscar').addEventListener('input', render);
    document.addEventListener('accessibilitypreferenceschange', () => {
      if (byId('view-analitica').classList.contains('active')) render();
    });
    byId('btn-logout').addEventListener('click', () => {
      generation++;
      pending = null;
      records = [];
      charts.forEach(chart => chart.destroy());
      charts.clear();
      if (channel) void supabaseClient.removeChannel(channel);
      channel = null;
    });
  });
})();

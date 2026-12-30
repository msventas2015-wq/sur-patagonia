import application from './index.mjs';
import {readPageviewRequest} from './qr/pageview-http.mjs';
import {qaServiceHeaders} from './qr/qa-api-key.mjs';

const SITE = Object.freeze({
  origin: 'https://surpatagonian.com',
  host: 'surpatagonian.com',
  databaseOrigin: 'https://wajkfydxutptcvvfwrvq.supabase.co',
});

// Sólo se excluyen las dos URL del control de salida, durante su ventana.
// Una marca libre de QA no excluye tráfico de producción.
async function ensayoDeSalida(referer) {
  if (!referer || Date.now() >= Date.parse('2026-12-30T20:00:00Z') ||
      !referer.startsWith(SITE.origin + '/') || !referer.includes('?ensayo=')) return false;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(referer));
  const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
  return hash === 'a1e6c6c629ab3b7a315aa3e3c1a87351b7860d6586d0dc5e1c8a4dc892be7df0' ||
         hash === '54eed6cb1d199b764013c9d346306a1032deb1ffdd913bc2baa6ad4cc54b2051';
}

// El módulo original decide la respuesta. No se editan pedidos ni respuestas.
// La copia usa el lector de 2 KiB y sólo se completa para navegaciones aceptadas.
export default {async fetch(request, env, ctx) {
  if (request.method !== 'POST' || request.url !== SITE.origin + '/api/qr/pageview' ||
      env.QR_ENVIRONMENT !== 'prod' || env.PUBLIC_ORIGIN !== SITE.origin ||
      env.SUPABASE_URL !== SITE.databaseOrigin || !ctx?.waitUntil) {
    return application.fetch(request, env);
  }
  let copia;
  try {
    copia = readPageviewRequest(request.clone(), SITE).catch(() => null);
  } catch { console.warn('vistas:copia_fallida'); }
  const response = await application.fetch(request, env);
  if (response.status === 200 && copia) {
    try {
      ctx.waitUntil(guardarVista(copia, env, request.headers.get('referer'))
        .catch(() => console.warn('vistas:registro_fallido')));
    } catch { console.warn('vistas:espera_fallida'); }
  }
  return response;
}};

async function guardarVista(copia, env, referer) {
  const lectura = await copia;
  if (!lectura?.accepted) { console.warn('vistas:lectura_fallida'); return; }
  const vista = lectura.payload;
  // Los aterrizajes ya se cuentan desde la confirmación existente.
  if (vista.path !== '/proyecto-mini' || vista.landing_id !== null) return;
  const url = SITE.databaseOrigin + '/rest/v1/rpc/rpc_registrar_visualizacion_proyecto_v1';
  const headers = {...qaServiceHeaders(env.SUPABASE_SERVICE_ROLE_KEY), 'Content-Type':'application/json'};
  const body = JSON.stringify({p_request_id:vista.request_id, p_slug:vista.proyecto_slug, p_prueba_qa:await ensayoDeSalida(referer)});
  for (let i=0; i<2; i++) {
    try {
      // Nunca seguir redirecciones con la clave de servicio.
      const res = await fetch(url, {method:'POST', headers, body, redirect:'manual', signal:AbortSignal.timeout(4000)});
      if (res.ok && await res.json() === true) return;
      if (res.status < 500 && res.status !== 429) break;
    } catch { /* Un reintento con el mismo ID no multiplica la carga. */ }
  }
  console.warn('vistas:sin_confirmacion');
}

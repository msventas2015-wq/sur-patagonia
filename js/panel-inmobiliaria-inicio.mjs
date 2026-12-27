
import { COHORT_PALETTE_24, COHORT_COLOR_NEUTRAL, colorCohorteMes } from '../js/paleta-cohortes.mjs'

import { canalVisible, canalEnCatalogo, crearFiltroDeCatalogo } from '../js/admin-canal-visibilidad.js?v=catalogo-20261001-57'
  import { aplicarConfigVisual, leerConfigVisual } from '../js/panel-config.js'
  import QRCode,{urlQR,enlazar} from '../js/qr-asignado.mjs'

export async function iniciarPiloto(supabase) {
  leerConfigVisual(supabase).then(aplicarConfigVisual).catch(error => {
    console.warn('[config visual] Se usa la configuración visual incorporada:', error?.message || error)
  })

  const PAGE_SIZE = 500
  const MAX_PAGES = 200
  const MAX_ROWS = PAGE_SIZE * MAX_PAGES
  const IN_CHUNK_SIZE = 100
  const REFRESH_MS = 30000
  const CAMPOS_CONTACTO_PASIVO = new Set(['fila_key','sujeto_key','created_at','fecha','estado','origen','canal_ref','canal_via'])

  const partirEnBloques = (valores, tam = IN_CHUNK_SIZE) => {
    const unicos = [...new Set((valores || []).filter(v => v !== null && v !== undefined && v !== ''))]
    return Array.from({length:Math.ceil(unicos.length / tam)}, (_, i) => unicos.slice(i * tam, (i + 1) * tam))
  }

  async function cargarTrazabilidadSnapshot(rpc) {
    const respuesta = await supabase.rpc(rpc)
    if (respuesta?.error) throw new Error(`trazabilidad: ${respuesta.error.message || respuesta.error}`)
    let payload = respuesta?.data
    if (typeof payload === 'string') {
      try { payload = JSON.parse(payload) } catch (_) { throw new Error('trazabilidad: snapshot JSON inválido') }
    }
    const total = Number(payload?.total_filas)
    const filas = payload?.filas
    if (!Array.isArray(filas) || !Number.isSafeInteger(total) || total < 0 || filas.length !== total) {
      throw new Error('trazabilidad: snapshot incompleto o mal formado')
    }
    if (total > MAX_ROWS) throw new Error(`trazabilidad: superó el máximo seguro de ${MAX_ROWS} filas`)
    if (!payload?.snapshot_at || !Number.isFinite(Date.parse(payload.snapshot_at))) {
      throw new Error('trazabilidad: snapshot sin fecha válida')
    }
    return filas
  }

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

  async function cargarRelacionesPropiedadActiva() {
    const { data, error } = await supabase.rpc('rpc_activo_referencias_propiedad_v1')
    if (error) throw new Error(`relaciones propiedad: ${error.message || error}`)
    const total = Number(data?.total_filas)
    const filas = data?.filas
    if (!Number.isSafeInteger(total) || total < 0 || !Array.isArray(filas) || filas.length !== total) {
      throw new Error('relaciones propiedad: respuesta incompleta o mal formada')
    }
    if (total > MAX_ROWS) throw new Error(`relaciones propiedad: superó el máximo seguro de ${MAX_ROWS} filas`)
    const referenciasVistas = new Set()
    filas.forEach(fila => {
      const referenciaId = String(fila?.referencia_id || '').toLowerCase()
      const propiedadId = String(fila?.propiedad_id || '').toLowerCase()
      if (!UUID_RE.test(referenciaId) || !UUID_RE.test(propiedadId) || !fila?.referencia_codigo || referenciasVistas.has(referenciaId)) {
        throw new Error('relaciones propiedad: fila inválida o referencia repetida')
      }
      referenciasVistas.add(referenciaId)
    })
    return filas
  }

  function validarRelacionesPropiedad(filas, referencias) {
    const porId = new Map((referencias || []).map(ref => [String(ref?.id || '').toLowerCase(), String(ref?.codigo || '')]))
    ;(filas || []).forEach(fila => {
      const referenciaId = String(fila?.referencia_id || '').toLowerCase()
      if (!porId.has(referenciaId) || porId.get(referenciaId) !== String(fila?.referencia_codigo || '')) {
        throw new Error('relaciones propiedad: la RPC devolvió una referencia ajena o con código inconsistente')
      }
    })
    return filas
  }

  const literalPostgrest = valor => `"${String(valor).replace(/\\/g,'\\\\').replace(/"/g,'\\"')}"`
  const despuesAsc = (query, a, va, b, vb) => query.or(`${a}.gt.${literalPostgrest(va)},and(${a}.eq.${literalPostgrest(va)},${b}.gt.${literalPostgrest(vb)})`)
  const despuesDesc = (query, a, va, b, vb) => query.or(`${a}.lt.${literalPostgrest(va)},and(${a}.eq.${literalPostgrest(va)},${b}.lt.${literalPostgrest(vb)})`)

  async function cargarKeyset(etiqueta, crearConsulta, cursorDeFila, claveDeFila = fila => fila?.id) {
    const filas = []
    const claves = new Set()
    let cursor = null, cursorAnterior = null, total = null
    for (let pagina = 0; pagina < MAX_PAGES; pagina++) {
      const respuesta = await crearConsulta(cursor, pagina === 0)
      if (respuesta?.error) throw new Error(`${etiqueta}: ${respuesta.error.message || respuesta.error}`)
      if (pagina === 0) {
        const count = respuesta?.count
        if (!Number.isInteger(count) || count < 0) throw new Error(`${etiqueta}: count exacto ausente o inválido`)
        total = count
      }
      if (total !== null && total > MAX_ROWS) throw new Error(`${etiqueta}: superó el máximo seguro de ${MAX_ROWS} filas`)
      const bloque = respuesta?.data || []
      bloque.forEach(fila => {
        const clave = String(claveDeFila(fila) || '')
        if (!clave || claves.has(clave)) throw new Error(`${etiqueta}: fila sin clave o repetida`)
        claves.add(clave)
        filas.push(fila)
      })
      if (bloque.length < PAGE_SIZE) break
      cursor = cursorDeFila(bloque[bloque.length - 1])
      if (!cursor || Object.values(cursor).some(valor => valor === null || valor === undefined || valor === '')) {
        throw new Error(`${etiqueta}: cursor incompleto`)
      }
      const cursorSerializado = JSON.stringify(cursor)
      if (!cursor || cursorSerializado === cursorAnterior) throw new Error(`${etiqueta}: el cursor no avanzó`)
      cursorAnterior = cursorSerializado
      if (pagina === MAX_PAGES - 1) throw new Error(`${etiqueta}: barrido incompleto (${filas.length}${total === null ? '' : ` de ${total}`})`)
    }
    if (total !== null && filas.length !== total) throw new Error(`${etiqueta}: barrido parcial (${filas.length} de ${total})`)
    return filas
  }

  async function cargarPorBloques(etiqueta, valores, crearConsulta) {
    const bloques = partirEnBloques(valores)
    if (!bloques.length) return []
    const resultados = []
    for (let i = 0; i < bloques.length; i++) {
      resultados.push(...await crearConsulta(bloques[i], i))
    }
    return resultados
  }

  window.salir = async function() {
    await supabase.auth.signOut()
    location.href = 'login.html'
  }

  const esc  = s => !s ? '' : String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
  const clasificarVia = fila => {
    if (fila?.origen === 'manual') return 'manual'
    if (fila?.canal_via === 'qr') return 'qr'
    if (fila?.canal_via === 'link') return 'link'
    if (fila?.canal_via === 'directo' || fila?.canal_via === 'directa') return 'directo'
    return fila?.canal_ref ? 'sin_via' : 'directo'
  }
  const esEntrada = v => ['qr','link'].includes(clasificarVia(v))
  const esConsultaAtribuida = c => c?.origen === 'web' && Boolean(c?.canal_ref)
  // Días y horas del negocio en Argentina (UTC−3 fijo), como el desarrollador y Tráfico,
  // aunque el navegador esté en otro huso.
  const AR_OFFSET_MS = 3 * 3600000
  const TZ_AR = 'America/Argentina/Buenos_Aires'
  const fijarHoraAR = (fecha, h = 0, m = 0, s = 0, ms = 0) => {
    const pared = new Date(fecha.getTime() - AR_OFFSET_MS)
    pared.setUTCHours(h, m, s, ms)
    return fecha.setTime(pared.getTime() + AR_OFFSET_MS)
  }
  const minutoDelDiaAR = fecha => { const pared = new Date(new Date(fecha).getTime() - AR_OFFSET_MS); return pared.getUTCHours() * 60 + pared.getUTCMinutes() }
  const claveDiaAR = fecha => new Date(new Date(fecha).getTime() - AR_OFFSET_MS).toISOString().slice(0, 10)
  const fechaInputAR = (valor, hora = '00:00:00') => new Date(`${valor}T${hora}-03:00`)
  const esOportunidadAbierta = contacto => !['descartado','cerrado'].includes(contacto?.estado || 'nueva') && !contacto?.fecha_cierre
  const fmt  = iso => iso ? new Date(iso).toLocaleDateString('es-AR', { day:'2-digit', month:'2-digit', year:'numeric' }) : '—'
  const ESTADO_LABEL = { nueva:'Sin avance', contactado:'Contactado', visita:'Visita', visita_realizada:'Visita realizada', oferta:'Oferta', cerrado:'Cerrado', descartado:'Descartado' }
  const ESTADO_LABEL_PASIVO = { nueva:'Sin avance', contactado:'Contactado', visita:'En visita', visita_realizada:'Visita realizada', oferta:'Oferta', cerrado:'Cerrada', descartado:'Descartado' }

  const RECORRIDO_ENABLED = true;
  const REC_ESTADO_ORDEN = {
    nueva: 0,
    contactado: 1,
    visita: 2,
    visita_realizada: 2.5,
    oferta: 3,
    cerrado: 4,
    descartado: -1
  };

  const REC_ESTADO_LABEL = {
    nueva: 'Sin avance',
    contactado: 'En contacto',
    visita: 'Visita programada',
    visita_realizada: 'Visita realizada',
    oferta: 'Oferta enviada',
    cerrado: 'Cerrado'
  };


  function normalizarEstadoRecorrido(estado) {
    const key = String(estado || 'nueva').toLowerCase();
    const map = {
      en_contacto: 'contactado',
      en_negociacion: 'visita',
      cerrada: 'cerrado',
      descartada: 'descartado'
    };
    const normalizado = map[key] || key;
    return Object.prototype.hasOwnProperty.call(REC_ESTADO_ORDEN, normalizado) ? normalizado : 'nueva';
  }

  function obtenerClavePersonaRecorrido(c, index = 0) {
    if (c?.sujeto_key) return `s:${c.sujeto_key}`;
    if (c?.persona_id) return `p:${c.persona_id}`;
    return 'id:' + String(c?.fila_key || c?.id || `fila-${index}`);
  }

  function fechaIngresoRecorrido(c) {
    return c?.fecha || c?.created_at || null;
  }

  function mesKeyRecorrido(value) {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return 'sin-fecha';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function renderRecorridoSeguro(contactos, canal, filasTraza) {
    if (!RECORRIDO_ENABLED) return '';

    try {
      return renderRecorrido(contactos || [], canal || {}, filasTraza || []);
    } catch (error) {
      console.warn('[recorrido] fallback:', error);
      return '';
    }
  }

  function renderRecorrido(contactos, canal, filasTraza = []) {
    const lista = Array.isArray(contactos) ? contactos : [];
    const personasMap = new Map();

    lista.forEach((c, index) => {
      const clave = obtenerClavePersonaRecorrido(c, index);
      const estado = normalizarEstadoRecorrido(c?.estado);
      const ingreso = fechaIngresoRecorrido(c);
      const ingresoTime = ingreso ? new Date(ingreso).getTime() : Number.POSITIVE_INFINITY;
      const actual = personasMap.get(clave);

      if (!actual) {
        personasMap.set(clave, { clave, estado, ingresoTime, mesKey: mesKeyRecorrido(ingreso) });
        return;
      }

      if ((REC_ESTADO_ORDEN[estado] ?? 0) > (REC_ESTADO_ORDEN[actual.estado] ?? 0)) actual.estado = estado;
      if (ingresoTime < actual.ingresoTime) {
        actual.ingresoTime = ingresoTime;
        actual.mesKey = mesKeyRecorrido(ingreso);
      }
    });

    const personas = [...personasMap.values()].sort((a, b) => {
      const ta = Number.isFinite(a.ingresoTime) ? a.ingresoTime : 0;
      const tb = Number.isFinite(b.ingresoTime) ? b.ingresoTime : 0;
      return ta - tb;
    }).filter(p => p.estado !== 'descartado');

    personas.forEach(p => { p.color = colorCohorteMes(p.mesKey); });

    const local = personas.filter(p => p.estado === 'nueva' || p.estado === 'contactado');
    const visita = personas.filter(p => p.estado === 'visita' || p.estado === 'visita_realizada');
    const oferta = personas.filter(p => p.estado === 'oferta');
    const cerrado = personas.filter(p => p.estado === 'cerrado');
    const localMax = 15;
    const localVisibles = local.slice(0, localMax);
    const localExtra = Math.max(0, local.length - localVisibles.length);
    const nombreCanal = canal?.nombre ? esc(canal.nombre) : 'TU LOCAL';
    const total = personas.length;

    const estrellas = Array.from({ length: 70 }, (_, i) => {
      const x = ((i * 137.508) % 1000).toFixed(1);
      const y = ((i * 53.173) % 175).toFixed(1);
      const r = ((i % 7) * 0.13 + 0.35).toFixed(2);
      const delay = ((i % 17) * 0.17).toFixed(2);
      const dur = (2.2 + (i % 11) * 0.22).toFixed(2);
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="#dde2ee" class="estrella" style="opacity:.45;animation-delay:${delay}s;animation-duration:${dur}s"/>`;
    }).join('');

    const localSlots = [
      [-54,-11],[-36,-8],[-18,-11],[0,-8],[18,-11],[36,-8],[54,-11],
      [-45,-28],[-27,-31],[-9,-28],[9,-31],[27,-28],[45,-31],
      [-35,-48],[-17,-51]
    ];

    const localTipitos = localVisibles.map((p, i) => {
      const [x, y] = localSlots[i % localSlots.length];
      const delay = (i * 0.09 % .55).toFixed(2);
      return `<g class="anx" style="animation-delay:${delay}s" color="${p.color}">
        <ellipse cx="${x}" cy="${y + 7}" rx="6" ry="1.6" fill="url(#sombraGrad)" opacity=".65"/>
        <g transform="translate(${x},${y})" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round">
          <circle cx="0" cy="-12" r="2.9" fill="currentColor" stroke="none"/>
          <line x1="0" y1="-8.6" x2="0" y2="-1"/>
          <line x1="-3.8" y1="-5.8" x2="3.8" y2="-5.8"/>
          <line x1="0" y1="-1" x2="-3.4" y2="5.4"/>
          <line x1="0" y1="-1" x2="3.4" y2="5.4"/>
        </g>
      </g>`;
    }).join('');

    const visitaColor = visita[0]?.color || COHORT_COLOR_NEUTRAL;
    const ofertaColor = oferta[0]?.color || COHORT_COLOR_NEUTRAL;
    const cerradoColor = cerrado[0]?.color || COHORT_COLOR_NEUTRAL;
    const stationCount = (x, y, n, color) => `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}" font-size="13" font-weight="800" font-family="Inter">${Number(n || 0).toLocaleString('es-AR')}</text>`;
    const tipoWalkInline = () => `<g stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round">
      <circle cx="0" cy="-12" r="2.9" fill="currentColor" stroke="none"/>
      <line x1="0" y1="-8.6" x2="0" y2="-1"/>
      <line class="aS" x1="0" y1="-5.8" x2="3.8" y2="-2.4"/>
      <line class="lA" x1="0" y1="-1" x2="0" y2="6.4"/>
      <line class="lB" x1="0" y1="-1" x2="0" y2="6.4"/>
    </g>`;
    const tipoFiestaInline = () => `<g stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round">
      <circle cx="0" cy="-12" r="2.9" fill="currentColor" stroke="none"/>
      <line x1="0" y1="-8.6" x2="0" y2="-1"/>
      <line class="fA" x1="0" y1="-5.8" x2="3.8" y2="-2.4"/>
      <line class="fB" x1="0" y1="-5.8" x2="-3.8" y2="-2.4"/>
      <line x1="0" y1="-1" x2="-3.4" y2="5.4"/>
      <line x1="0" y1="-1" x2="3.4" y2="5.4"/>
    </g>`;
    const visitaTipitos = visita.length > 0 ? Array.from({ length: Math.min(visita.length, 3) }, (_, p) => {
      const delay = (p * 1.2).toFixed(1);
      const offsetX = p * 18;
      const alpha = p === 0 ? 1 : (p === 1 ? 0.72 : 0.5);
      const color = visita[p]?.color || visitaColor;
      return `<g class="pareja" style="animation-delay:${delay}s;opacity:${alpha}">
        <g transform="translate(${368 + offsetX},265)" color="${color}">
          <ellipse cx="0" cy="7" rx="6" ry="1.6" fill="url(#sombraGrad)"/>
          ${tipoWalkInline()}
        </g>
        <g transform="translate(${385 + offsetX},265)" color="#f5f3f0" opacity=".92">
          <ellipse cx="0" cy="7" rx="6" ry="1.6" fill="url(#sombraGrad)"/>
          ${tipoWalkInline()}
        </g>
      </g>`;
    }).join('') : '';
    const ofertaTipitos = oferta.length > 0 ? Array.from({ length: Math.min(oferta.length, 3) }, (_, s) => {
      const delay = (s * 1.1 + 2).toFixed(1);
      const offsetX = s * 16;
      const alpha = s === 0 ? 1 : (s === 1 ? 0.72 : 0.5);
      const color = oferta[s]?.color || ofertaColor;
      return `<g class="solo" style="animation-delay:${delay}s;opacity:${alpha}">
        <g transform="translate(${660 + offsetX},265)" color="${color}">
          <ellipse cx="0" cy="7" rx="6" ry="1.6" fill="url(#sombraGrad)"/>
          ${tipoWalkInline()}
          <g class="bill"><rect x="4.5" y="-15" width="11" height="6.5" rx="1" fill="#3bbf88"/><text x="10" y="-9.8" text-anchor="middle" fill="#06251a" font-size="5.5" font-weight="700" font-family="Inter">$</text></g>
        </g>
      </g>`;
    }).join('') : '';
    const cerradoTipitos = cerrado.length > 0 ? Array.from({ length: Math.min(cerrado.length, 3) }, (_, c) => {
      const delay = (c * 0.8).toFixed(1);
      const offsetX = c * 14;
      const alpha = c === 0 ? 1 : (c === 1 ? 0.72 : 0.5);
      const color = cerrado[c]?.color || cerradoColor;
      return `<g class="fiesta" style="animation-delay:${delay}s;opacity:${alpha}">
        <g transform="translate(${offsetX},-7)" color="${color}">
          ${tipoFiestaInline()}
        </g>
      </g>`;
    }).join('') : '';

    return `<section class="pv-recorrido-card">
      <div class="pv-recorrido-head">
        <div>
          <h3>El recorrido de tu gente</h3>
          <p>De tu local a su casa — Sur Patagonian los acompaña en cada paso.</p>
        </div>
        <div class="pv-recorrido-canal">${total.toLocaleString('es-AR')} recorridos anónimos · ${nombreCanal}</div>
      </div>
      <svg class="pv-recorrido-svg" viewBox="0 0 1000 330" role="img" aria-label="Camino animado desde el local hasta la casita">
        <defs>
          <radialGradient id="sombraGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(0,0,0,.55)"/>
            <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
          </radialGradient>
          <radialGradient id="luzLocal" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(255,180,80,.22)"/>
            <stop offset="60%" stop-color="rgba(255,180,80,.06)"/>
            <stop offset="100%" stop-color="rgba(255,180,80,0)"/>
          </radialGradient>
          <linearGradient id="horizonte" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="rgba(70,90,140,0)"/>
            <stop offset="70%" stop-color="rgba(70,90,140,.08)"/>
            <stop offset="100%" stop-color="rgba(110,130,170,.16)"/>
          </linearGradient>
          <radialGradient id="haloLuna" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(220,225,240,.4)"/>
            <stop offset="40%" stop-color="rgba(220,225,240,.08)"/>
            <stop offset="100%" stop-color="rgba(220,225,240,0)"/>
          </radialGradient>
          <g id="tipo" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round">
            <circle cx="0" cy="-12" r="2.9" fill="currentColor" stroke="none"/>
            <line x1="0" y1="-8.6" x2="0" y2="-1"/>
            <line x1="-3.8" y1="-5.8" x2="3.8" y2="-5.8"/>
            <line x1="0" y1="-1" x2="-3.4" y2="5.4"/>
            <line x1="0" y1="-1" x2="3.4" y2="5.4"/>
          </g>
          <g id="tipoWalk" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round">
            <circle cx="0" cy="-12" r="2.9" fill="currentColor" stroke="none"/>
            <line x1="0" y1="-8.6" x2="0" y2="-1"/>
            <line class="aS" x1="0" y1="-5.8" x2="3.8" y2="-2.4"/>
            <line class="lA" x1="0" y1="-1" x2="0" y2="6.4"/>
            <line class="lB" x1="0" y1="-1" x2="0" y2="6.4"/>
          </g>
        </defs>

        <rect x="0" y="0" width="1000" height="330" fill="#05060a"/>
        <rect x="0" y="180" width="1000" height="92" fill="url(#horizonte)"/>
        <g id="estrellas">${estrellas}</g>
        <g transform="translate(845,52)">
          <circle r="34" fill="url(#haloLuna)"/>
          <circle r="14" fill="#dde2ee" opacity=".95"/>
          <circle cx="-4" cy="-3" r="3" fill="#c8cdd9" opacity=".6"/>
          <circle cx="5" cy="4" r="2.4" fill="#c8cdd9" opacity=".5"/>
          <circle cx="-2" cy="6" r="1.8" fill="#c8cdd9" opacity=".4"/>
        </g>
        <path d="M 0 150 L 90 95 L 180 140 L 290 70 L 410 130 L 530 62 L 660 120 L 790 78 L 900 130 L 1000 104 L 1000 272 L 0 272 Z" fill="#0d1018" opacity=".85"/>
        <path d="M 0 200 L 120 150 L 260 195 L 400 135 L 540 185 L 690 140 L 830 185 L 1000 158 L 1000 272 L 0 272 Z" fill="#0a0c12" opacity=".9"/>
        <path d="M 0 238 L 140 205 L 300 235 L 460 198 L 620 232 L 780 210 L 1000 238 L 1000 272 L 0 272 Z" fill="#070809"/>

        <line x1="30" y1="272" x2="970" y2="272" stroke="#2a2a2a" stroke-width="3"/>
        <line x1="42" y1="272" x2="958" y2="272" stroke="#3a3a36" stroke-width="1" stroke-dasharray="9 11"/>
        <ellipse cx="130" cy="274" rx="150" ry="52" fill="url(#luzLocal)"/>

        <g transform="translate(130,272)">
          <rect x="-88" y="-232" width="176" height="24" rx="4" fill="rgba(255,255,255,.06)" stroke="#c9a84c" stroke-width="1.5"/>
          <text x="0" y="-215" text-anchor="middle" fill="#c9a84c" font-size="13" font-weight="700" letter-spacing="2.5" font-family="Inter">${nombreCanal}</text>
          <rect x="-80" y="-208" width="160" height="208" rx="3" fill="rgba(255,255,255,.028)" stroke="#8a8f99" stroke-opacity=".5" stroke-width="1.5"/>
          <rect x="-69" y="-196" width="138" height="196" rx="2" fill="rgba(255,255,255,.014)" stroke="#8a8f99" stroke-opacity=".28" stroke-width="1"/>
          <line x1="-69" y1="-49" x2="69" y2="-49" stroke="#ffffff" stroke-opacity=".04"/>
          <line x1="-69" y1="-98" x2="69" y2="-98" stroke="#ffffff" stroke-opacity=".04"/>
          <line x1="-69" y1="-147" x2="69" y2="-147" stroke="#ffffff" stroke-opacity=".04"/>
          <text x="0" y="-176" text-anchor="middle" fill="#5f6068" font-size="9.5" font-family="Inter" opacity=".8">lugar para muchos más…</text>
          <ellipse cx="0" cy="-2" rx="64" ry="3" fill="url(#sombraGrad)" opacity=".5"/>
          ${localTipitos}
          ${localExtra > 0 ? `<text x="76" y="-38" text-anchor="middle" fill="#8a8f99" font-size="9" font-family="Inter">+${localExtra}</text>` : ''}
          <text x="0" y="26" text-anchor="middle" fill="#8a8f99" font-size="9.5" letter-spacing="1.8" font-family="Inter">TUS CONTACTOS GENERADOS</text>
          <text x="0" y="44" text-anchor="middle" fill="#8a8f99" font-size="13" font-weight="800" font-family="Inter">${total.toLocaleString('es-AR')}</text>
        </g>

        <g transform="translate(340,272)">
          <text x="0" y="-64" text-anchor="middle" fill="#8a8f99" font-size="8.5" letter-spacing="2.6" font-family="Inter" opacity=".8">SUR PATAGONIAN</text>
          <line x1="0" y1="0" x2="0" y2="-28" stroke="#35c6b4" stroke-opacity=".5" stroke-width="1.5"/>
          <circle cx="0" cy="-35" r="5.5" fill="none" stroke="#35c6b4" stroke-opacity=".7" stroke-width="1.5"/>
          <circle cx="0" cy="-35" r="2" fill="#35c6b4" opacity=".7"/>
          <text x="0" y="24" text-anchor="middle" fill="#35c6b4" font-size="9" letter-spacing="1.6" font-family="Inter" opacity=".85">PROCESO DE CONTACTO</text>
        </g>

        ${visitaTipitos}
        <g transform="translate(590,272)">
          <path d="M -32 0 L -32 -36 L 0 -56 L 32 -36 L 32 0 Z" fill="rgba(242,154,90,.07)" stroke="#f29a5a" stroke-width="1.6"/>
          <rect x="-9" y="-21" width="18" height="21" fill="#f29a5a" opacity=".4"/>
          <line x1="42" y1="0" x2="42" y2="-30" stroke="#f29a5a" stroke-width="1.5"/>
          <rect x="42" y="-30" width="27" height="13" rx="2" fill="rgba(242,154,90,.14)" stroke="#f29a5a" stroke-width="1.2"/>
          <text x="55.5" y="-20.5" text-anchor="middle" fill="#f29a5a" font-size="6.5" font-family="Inter">VENTA</text>
          <text x="0" y="24" text-anchor="middle" fill="#f29a5a" font-size="9" letter-spacing="1.6" font-family="Inter">VISITA PROGRAMADA</text>
        </g>
        ${stationCount(590, 314, visita.length, '#f29a5a')}

        ${ofertaTipitos}
        <text x="735" y="296" text-anchor="middle" fill="#3bbf88" font-size="9" letter-spacing="1.6" font-family="Inter" opacity=".85">OFERTA ENVIADA</text>
        ${stationCount(735, 314, oferta.length, '#3bbf88')}

        <g transform="translate(880,272)">
          <path d="M -30 0 L -30 -34 L 0 -54 L 30 -34 L 30 0 Z" fill="rgba(201,168,76,.12)" stroke="#c9a84c" stroke-width="2"/>
          <rect x="14" y="-49" width="7" height="13" fill="rgba(201,168,76,.45)"/>
          ${cerrado.length > 0 ? `<circle class="humo1" cx="17.5" cy="-54" r="2.6" fill="#8a8f99"/><circle class="humo2" cx="17.5" cy="-54" r="2.1" fill="#8a8f99"/>` : ''}
          <rect x="-10" y="-25" width="20" height="25" rx="1" fill="rgba(201,168,76,.16)" stroke="#c9a84c" stroke-width="1"/>
          ${cerradoTipitos}
          <text x="0" y="24" text-anchor="middle" fill="#c9a84c" font-size="9" letter-spacing="1.6" font-family="Inter">SU CASA</text>
        </g>
        ${stationCount(880, 314, cerrado.length, '#c9a84c')}
      </svg>
      <div class="pv-recorrido-note">Lectura agregada y anónima. No muestra nombre, teléfono, email ni mensajes.</div>
    </section>`;
  }

  return (async () => {
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) {
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">No se pudo verificar tu sesión. Recargá la página o volvé a ingresar.</div>'
      return
    }
    if (!session) { location.href = 'login.html'; return }

    // Validar el rol vigente antes de elegir el panel. Conservar la sesión si cambió.
    const actual = await supabase.auth.getUser()
    const meta = actual.data?.user?.app_metadata || {}
    if (actual.error || actual.data?.user?.id !== session.user.id ||
        meta.rol !== session.user.app_metadata?.rol || meta.tipo_acceso !== session.user.app_metadata?.tipo_acceso) {
      document.getElementById('mainContent').textContent = 'No se pudo validar el acceso actual. Volvé a ingresar para continuar.'
      return
    }
    if (meta.rol !== 'colaborador') {
      await supabase.auth.signOut()
      location.href = 'login.html'
      return
    }
    if (meta.tipo_acceso === 'desarrollador') {
      location.href = 'desarrollador.html'
      return
    }
    if (meta.tipo_acceso === 'propietario') {
      location.href = 'propietario.html'
      return
    }
    if (!['activo','pasivo'].includes(meta.tipo_acceso)) {
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">Tu tipo de acceso no está configurado. Contactá a Sur Patagonian.</div>'
      return
    }

    const userId = session.user.id

    // ── Cargar TODOS los canales del usuario ───────
    let canales
    try {
      canales = await cargarKeyset('canales', (cursor, contar) => {
        let q = supabase.from('canales')
          .select('id,codigo,nombre,activo,ciudad,provincia,latitud,longitud,color_index,destino', { count: contar ? 'exact' : undefined })
          .eq('user_id', userId).order('nombre').order('id').limit(PAGE_SIZE)
        if (cursor) q = despuesAsc(q, 'nombre', cursor.nombre, 'id', cursor.id)
        return q
      }, fila => ({nombre:fila.nombre,id:fila.id}))
    } catch (error) {
      console.error(error)
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">No pudimos cargar tus datos. Probá de nuevo en unos segundos.<p><button class="pv-aplicar" onclick="location.reload()">Reintentar</button></p></div>'
      return
    }

    if (!canales?.length) {
      document.getElementById('mainContent').innerHTML =
        '<div class="empty-msg">No tenés canales asignados. Contactá a Sur Patagonian.</div>'
      return
    }

    const esPasivo  = meta.tipo_acceso === 'pasivo'
    if (esPasivo || canales.length !== 1 || canales[0].codigo !== 'neo' || !canales[0].activo) {
      document.getElementById('mainContent').textContent = 'La cuenta cambió. Volvé a ingresar.'
      return
    }
    const panelActivo = !esPasivo && (location.origin === 'https://surpatagonian.com' && supabase.supabaseUrl === 'https://wajkfydxutptcvvfwrvq.supabase.co')
    // Si el rol sólo puede leer las columnas anteriores se mantiene la cartera.
    // Nunca se infiere el lote por el mensaje ni se cambia de sesión.
    const lecturaInmobiliaria = crear => async (cursor,contar) => {
      const ampliar = panelActivo
      const respuesta = await crear(cursor,contar,ampliar)
      if (!ampliar || !['42703','42501','PGRST204'].includes(respuesta?.error?.code)) return respuesta
      console.warn('No se pudo ampliar el detalle comercial. Se comprueba la lectura original.')
      return crear(cursor,contar,false)
    }
    const canalesVisiblesPanel = () => canales.filter(c => canalVisible(c))
    let codigos   = canales.map(c => c.codigo)
    let ahora     = new Date()

    // Header
    const headerCanalEl = document.getElementById('headerCanal')
    headerCanalEl.hidden = esPasivo
    if (esPasivo) {
      headerCanalEl.innerHTML = ''
    } else {
      headerCanalEl.innerHTML =
        `<div style="display:flex;align-items:center;gap:.65rem;"><div><strong>${esc(canalesVisiblesPanel()[0]?.nombre || 'Sin canales activos')}</strong>${canalesVisiblesPanel().length > 1 ? ` <span style="font-size:.65rem;opacity:.6;">+${canalesVisiblesPanel().length - 1} canales</span>` : ''}</div></div>`
    }

    // ── Cargar métricas globales + mensajes ───────
    let canalIds    = canales.map(c => c.id)

    // canal_ref almacena el codigo de la REFERENCIA (no del canal).
    // El admin lo resuelve por prefijo: canal_ref.startsWith(canal.codigo + '-').
    // Acá buscamos primero todas las referencias del canal y filtramos por esos códigos.
    // También incluimos canal.codigo directamente como fallback (links sin referencia).
    let misRefs
    try {
      misRefs = await cargarPorBloques('referencias', canalIds, (ids, bloque) => cargarKeyset(`referencias [${bloque + 1}]`, (cursor, contar) => {
        let q = supabase.from('referencias')
          .select('id,codigo,nombre,destino,activo,proyecto_slug,canal_id,punto_tipo,created_at', { count: contar ? 'exact' : undefined })
          .in('canal_id', ids).order('created_at').order('id').limit(PAGE_SIZE)
        if (cursor) q = despuesAsc(q, 'created_at', cursor.created_at, 'id', cursor.id)
        return q
      }, fila => ({created_at:fila.created_at,id:fila.id})))
    } catch (error) {
      console.error(error)
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">No pudimos cargar las referencias de tus canales. El panel se detuvo para no mostrar datos incompletos.</div>'
      return
    }
    let refCodigos = misRefs.map(r => r.codigo)
    // codigos de filtrado = referencia codes + canal codes (fallback)
    let codigosRef = [...new Set([...refCodigos, ...codigos])]

    let visitas = [], contactos = [], campanasRows = [], misMensajes = [], relacionesPropiedadRows = []
    let misSlots = misRefs.filter(canalEnCatalogo)
    try {
      const cargas = [
        cargarPorBloques('visitas', codigosRef, (refs, bloque) => cargarKeyset(`visitas [${bloque + 1}]`, (cursor, contar) => {
          let q = supabase.from('visitas')
            .select('id,created_at,canal_via,canal_ref', { count: contar ? 'exact' : undefined })
            .in('canal_ref', refs).order('created_at', {ascending:false}).order('id', {ascending:false}).limit(PAGE_SIZE)
          if (cursor) q = despuesDesc(q, 'created_at', cursor.created_at, 'id', cursor.id)
          return q
        }, fila => ({created_at:fila.created_at,id:fila.id}))),
        esPasivo ? cargarContactosPasivos() : cargarPorBloques('contactos', codigosRef, (refs, bloque) => cargarKeyset(`contactos [${bloque + 1}]`, lecturaInmobiliaria((cursor, contar, camposInmobiliaria) => {
          let q = supabase.from('contactos')
            .select('id,created_at,fecha,nombre,mensaje,estado,origen,canal_ref,canal_via,propiedad_id,proyecto_slug,'+(camposInmobiliaria?'lote_id,':'')+'persona_id,fecha_cierre,propiedades(titulo)', { count: contar ? 'exact' : undefined })
            .in('canal_ref', refs).order('created_at', {ascending:false}).order('id', {ascending:false}).limit(PAGE_SIZE)
          if (cursor) q = despuesDesc(q, 'created_at', cursor.created_at, 'id', cursor.id)
          return q
        }), fila => ({created_at:fila.created_at,id:fila.id}))),
        cargarPorBloques('campañas', canalIds, (ids, bloque) => cargarKeyset(`campañas [${bloque + 1}]`, (cursor, contar) => {
          let q = supabase.from('campanas_canales')
            .select('canal_id,campana_id,campanas(nombre,url_destino,activa,fecha_inicio,fecha_fin)', { count: contar ? 'exact' : undefined })
            .in('canal_id', ids).order('campana_id').order('canal_id').limit(PAGE_SIZE)
          if (cursor) q = despuesAsc(q, 'campana_id', cursor.campana_id, 'canal_id', cursor.canal_id)
          return q
        }, fila => ({campana_id:fila.campana_id,canal_id:fila.canal_id}), fila => `${fila.campana_id}:${fila.canal_id}`)),
        cargarKeyset('mensajes', (cursor, contar) => {
          let q = supabase.from('mensajes')
            .select('id,asunto,cuerpo,created_at', { count: contar ? 'exact' : undefined })
            .order('created_at', {ascending:false}).order('id', {ascending:false}).limit(PAGE_SIZE)
          if (cursor) q = despuesDesc(q, 'created_at', cursor.created_at, 'id', cursor.id)
          return q
        }, fila => ({created_at:fila.created_at,id:fila.id})),
        esPasivo ? Promise.resolve([]) : cargarRelacionesPropiedadActiva()
      ]
      ;[visitas, contactos, campanasRows, misMensajes, relacionesPropiedadRows] = await Promise.all(cargas)
      const enCatalogo = crearFiltroDeCatalogo(canales, misRefs)
      visitas = visitas.filter(enCatalogo)
      contactos = contactos.filter(enCatalogo)
      campanasRows = campanasRows.filter(canalEnCatalogo)
      validarRelacionesPropiedad(relacionesPropiedadRows, misRefs)
      const mensajeIds = misMensajes.map(m => m.id)
      const respuestas = mensajeIds.length ? await cargarPorBloques('respuestas', mensajeIds, (ids, bloque) => cargarKeyset(`respuestas [${bloque + 1}]`, (cursor, contar) => {
        let q = supabase.from('mensajes_respuestas')
          .select('id,mensaje_id,cuerpo,created_at', { count: contar ? 'exact' : undefined })
          .in('mensaje_id', ids).order('created_at').order('id').limit(PAGE_SIZE)
        if (cursor) q = despuesAsc(q, 'created_at', cursor.created_at, 'id', cursor.id)
        return q
      }, fila => ({created_at:fila.created_at,id:fila.id}))) : []
      const respuestasPorMensaje = new Map()
      respuestas.forEach(r => {
        if (!respuestasPorMensaje.has(r.mensaje_id)) respuestasPorMensaje.set(r.mensaje_id, [])
        respuestasPorMensaje.get(r.mensaje_id).push(r)
      })
      misMensajes.forEach(m => { m.mensajes_respuestas = respuestasPorMensaje.get(m.id) || [] })
    } catch (error) {
      console.error(error)
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">No pudimos completar la carga del panel. Se detuvo antes de publicar métricas parciales. Probá actualizar.</div>'
      return
    }

    async function cargarContactosPasivos() {
      const acumuladas = []
      const claves = new Set()
      const cursores = new Set()
      let corte = null, cursorTs = null, cursorKey = null, total = null
      for (let pagina = 0; pagina < MAX_PAGES; pagina++) {
        const { data, error } = await supabase.rpc('rpc_pasivo_contactos_anon', {
          p_corte: corte,
          p_cursor_ts: cursorTs,
          p_cursor_key: cursorKey,
          p_limit: PAGE_SIZE
        })
        if (error) throw new Error(`contactos pasivos: ${error.message}`)
        const respuesta = data || {}
        const cortePagina = respuesta.corte_created_at || null
        if (typeof cortePagina !== 'string' || !Number.isFinite(Date.parse(cortePagina))) {
          throw new Error('contactos pasivos: corte_created_at ausente o inválido')
        }
        if (respuesta.total_filas === null || respuesta.total_filas === undefined || respuesta.total_filas === '') {
          throw new Error('contactos pasivos: total_filas ausente o inválido')
        }
        const totalPagina = Number(respuesta.total_filas)
        if (!Number.isInteger(totalPagina) || totalPagina < 0) throw new Error('contactos pasivos: total_filas ausente o inválido')
        if (!corte) corte = cortePagina
        else if (cortePagina !== corte) throw new Error('contactos pasivos: cambió el corte durante el barrido')
        if (total === null) total = totalPagina
        else if (totalPagina !== total) throw new Error('contactos pasivos: cambió el total durante el barrido')
        if (total > MAX_ROWS) throw new Error(`contactos pasivos: superó el máximo seguro de ${MAX_ROWS} filas`)
        if (!Array.isArray(respuesta.filas)) throw new Error('contactos pasivos: filas ausentes o inválidas')
        const filas = respuesta.filas
        filas.forEach(fila => {
          const campos = Object.keys(fila || {})
          if (campos.length !== CAMPOS_CONTACTO_PASIVO.size
              || campos.some(campo => !CAMPOS_CONTACTO_PASIVO.has(campo))
              || [...CAMPOS_CONTACTO_PASIVO].some(campo => !Object.prototype.hasOwnProperty.call(fila, campo))) {
            throw new Error('contactos pasivos: la RPC no respetó el contrato anónimo exacto')
          }
          if (!fila.fila_key || claves.has(fila.fila_key)) throw new Error('contactos pasivos: fila repetida o sin clave')
          claves.add(fila.fila_key)
          acumuladas.push(fila)
        })
        if (!respuesta.next_cursor) break
        const ultima = filas[filas.length - 1]
        cursorTs = respuesta.next_cursor.created_at
        cursorKey = respuesta.next_cursor.fila_key
        if (!ultima || !cursorTs || !cursorKey) throw new Error('contactos pasivos: cursor incompleto o sin fila final')
        if (String(cursorTs) !== String(ultima.created_at) || String(cursorKey) !== String(ultima.fila_key)) {
          throw new Error('contactos pasivos: el cursor no coincide con la última fila')
        }
        const cursorSerializado = `${cursorTs}\u0000${cursorKey}`
        if (cursores.has(cursorSerializado)) throw new Error('contactos pasivos: el cursor se repitió')
        cursores.add(cursorSerializado)
        if (pagina === MAX_PAGES - 1) throw new Error(`contactos pasivos: barrido incompleto (${acumuladas.length} de ${total})`)
      }
      if (acumuladas.length !== total) throw new Error(`contactos pasivos: barrido parcial (${acumuladas.length} de ${total})`)
      return acumuladas
    }
    // Derivar proyecto_slug desde el código cuando no está seteado en BD
    const slugify = s => (s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
    const canalCodigoMap = {}; canales.forEach(c => { canalCodigoMap[c.id] = c.codigo })
    // ── Color determinístico por slot.id (hash estable) ──────────────
    // Paleta de slots: excluye colores reservados de líneas generales (total, QR, link).
    const COLOR_TOTAL_GENERAL    = '#f5f3f0'
    const COLOR_TOTAL_GRAFICO    = '#7aaeff'
    const COLOR_QR_FISICO        = '#50c878'
    const COLOR_LINK_COMPARTIDO  = '#6495ed'
    const COLORES_RESERVADOS = [COLOR_TOTAL_GENERAL, COLOR_TOTAL_GRAFICO, COLOR_QR_FISICO, COLOR_LINK_COMPARTIDO]
    // PALETA_PROPIEDADES — fuente: docs/gobernanza/gobernanza-visual.md §8 (canon v03, firmado 2-sep-2026). NO editar acá: se edita en el canon primero.
    const PALETA_PROPIEDADES = [
      '#ff4088',
      '#ccff00',
      '#8820c0',
      '#ff9500',
      '#8e1f63',
      '#7dff36',
      '#ff6830',
      '#00c8ff',
      '#d030c0',
      '#ffd428',
      '#c890f0',
      '#00ffd5',
      '#ff4a5a',
      '#9d4eff',
      '#eaff5c',
      '#b840e0',
      '#00e676',
      '#ff6bd6',
      '#ff3d3d',
      '#14e6e6',
      '#0097a7',
      '#155e5e',
      '#ff6d00',
      '#d4a017',
      '#e574a0',
    ]
    const slotColorMap = {} // slot.codigo → hex
    const DIST_MIN = 80
    function colorDist(a, b) {
      const ah = a.replace('#',''), bh = b.replace('#','')
      const ar=parseInt(ah.slice(0,2),16),ag=parseInt(ah.slice(2,4),16),ab=parseInt(ah.slice(4,6),16)
      const br=parseInt(bh.slice(0,2),16),bg=parseInt(bh.slice(2,4),16),bb=parseInt(bh.slice(4,6),16)
      return Math.sqrt((ar-br)**2+(ag-bg)**2+(ab-bb)**2)
    }
    function colorDeSlot(codigo) {
      if (slotColorMap[codigo]) return slotColorMap[codigo]
      // FNV-1a hash del código → índice de paleta estable
      let h = 0x811c9dc5
      for (let i = 0; i < codigo.length; i++) { h ^= codigo.charCodeAt(i); h = (h * 0x01000193) >>> 0 }
      const usados = Object.values(slotColorMap)
      const libres = PALETA_PROPIEDADES.filter(c => !COLORES_RESERVADOS.includes(c) && !usados.includes(c))
      const distanciaMinima = (c, base) => base.length ? Math.min(...base.map(b => colorDist(c, b))) : 999
      let color = null
      // Paso 1: no reservado, no usado, dist >= DIST_MIN con todos los ya asignados Y con reservados
      for (let i = 0; i < PALETA_PROPIEDADES.length; i++) {
        const c = PALETA_PROPIEDADES[(h + i) % PALETA_PROPIEDADES.length]
        if (!COLORES_RESERVADOS.includes(c)
          && !usados.includes(c)
          && usados.every(u => colorDist(c, u) >= DIST_MIN)
          && COLORES_RESERVADOS.every(r => colorDist(c, r) >= DIST_MIN)) {
          color = c; break
        }
      }
      // Paso 2: fallback — si DIST_MIN deja sin candidatos, usar el color libre más lejano disponible antes de repetir
      if (!color && libres.length) {
        const base = [...usados, ...COLORES_RESERVADOS]
        let mejorScore = -1
        for (let i = 0; i < PALETA_PROPIEDADES.length; i++) {
          const c = PALETA_PROPIEDADES[(h + i) % PALETA_PROPIEDADES.length]
          if (!libres.includes(c)) continue
          const score = distanciaMinima(c, base)
          if (score > mejorScore) {
            color = c
            mejorScore = score
          }
        }
        if (color) console.warn('[colorDeSlot] DIST_MIN sin candidato: usando color libre más lejano', { codigo, color })
      }
      // Paso 3: solo si se agotaron los 25 colores, repetir de forma estable
      if (!color) color = PALETA_PROPIEDADES.find(c => !COLORES_RESERVADOS.includes(c)) || '#ff4088'
      slotColorMap[codigo] = color
      return color
    }
    misSlots.forEach(slot => {
      if (!slot.proyecto_slug) {
        const pfx = (canalCodigoMap[slot.canal_id] || '') + '-'
        slot.proyecto_slug = slot.codigo.startsWith(pfx) ? slot.codigo.slice(pfx.length) : slot.codigo
      }
    })
    // Pre-warm de colores en orden alfabético → asignación determinística e independiente del orden de render
    ;[...misSlots].sort((a,b) => a.codigo.localeCompare(b.codigo)).forEach(s => colorDeSlot(s.codigo))

    // ── UNA LINEA POR COMERCIO (canal), NUNCA por punto QR ──────────────
    // Los puntos QR son segmentacion interna de administracion y no se
    // exponen al aliado. Cada comercio suma las visitas de todos sus puntos.
    let comerciosDelAliado = canalesVisiblesPanel().map(c => {
      const refs = misSlots.filter(s => s.canal_id === c.id && s.activo !== false)
      const principal = refs.find(r => r.punto_tipo === 'principal') || refs[0]
      return {
        codigo: c.codigo,
        nombre: c.nombre,
        codigos: new Set([c.codigo, ...refs.map(r => r.codigo)]),
        // Color canonico del canal (paleta aprobada). Fallback al color de slot.
        color: (window.SPCanalColors && window.SPCanalColors.colorCanalDesdeIndex
                 ? window.SPCanalColors.colorCanalDesdeIndex(c.color_index)
                 : null) || colorDeSlot(principal ? principal.codigo : c.codigo)
      }
    })

    const crearMapaRelacionesPropiedad = filas => new Map(
      (filas || []).map(fila => [String(fila.referencia_id).toLowerCase(), String(fila.propiedad_id).toLowerCase()])
    )
    let propiedadPorReferenciaId = crearMapaRelacionesPropiedad(relacionesPropiedadRows)
    const propiedadIdDeSlot = (slot, mapa = propiedadPorReferenciaId) => {
      const referenciaId = String(slot?.id || '').toLowerCase()
      return referenciaId ? (mapa.get(referenciaId) || null) : null
    }

    let derivedSlugs = [...new Set(misSlots.map(s => s.proyecto_slug).filter(Boolean))]
    const propiedadIdsVinculadas = [...new Set(misSlots
      .filter(s => s.activo !== false)
      .map(s => propiedadIdDeSlot(s))
      .filter(Boolean))]
    let proyectosRows = [], propiedadesRows = []
    try {
      ;[proyectosRows, propiedadesRows] = await Promise.all([
        derivedSlugs.length ? cargarPorBloques('proyectos referenciados', derivedSlugs, (slugs, bloque) => cargarKeyset(`proyectos referenciados [${bloque + 1}]`, lecturaInmobiliaria((cursor, contar, camposInmobiliaria) => {
          let q = supabase.from('proyectos')
            .select('id,slug,nombre,foto_portada'+(camposInmobiliaria?',ciudad':''), { count: contar ? 'exact' : undefined })
            .in('slug', slugs).order('id').limit(PAGE_SIZE)
          if (cursor) q = q.gt('id', cursor.id)
          return q
        }), fila => ({id:fila.id}))) : [],
        propiedadIdsVinculadas.length ? cargarPorBloques('propiedades vinculadas', propiedadIdsVinculadas, (ids, bloque) => cargarKeyset(`propiedades vinculadas [${bloque + 1}]`, (cursor, contar) => {
          let q = supabase.from('propiedades')
            .select('id,titulo,imagenes,dormitorios,banos,superficie_cubierta,superficie_total', { count: contar ? 'exact' : undefined })
            .in('id', ids).eq('activa', true).order('id').limit(PAGE_SIZE)
          if (cursor) q = q.gt('id', cursor.id)
          return q
        }, fila => ({id:fila.id}))) : []
      ])
    } catch (error) {
      console.error(error)
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">No pudimos completar propiedades y proyectos. El panel se detuvo para no mostrar métricas parciales.</div>'
      return
    }
    const proyImgs = {}
    proyectosRows.forEach(p => { proyImgs[p.slug] = p })
    const propDataMap = {}
    const propDataById = {}
    propiedadesRows.forEach(p => {
      propDataMap[slugify(p.titulo)] = p
      propDataById[String(p.id).toLowerCase()] = p
    })
    function findPropData(slotOslug) {
      const slot = slotOslug && typeof slotOslug === 'object' ? slotOslug : null
      const id = slot ? propiedadIdDeSlot(slot) : null
      if (id && propDataById[id]) return propDataById[id]
      const slug = slot ? slot.proyecto_slug : slotOslug
      if (!slug) return null
      if (propDataMap[slug]) return propDataMap[slug]
      for (const [k, v] of Object.entries(propDataMap)) { if (k.startsWith(slug) || slug.startsWith(k)) return v }
      return null
    }
    // Fuente única de las líneas del gráfico. El pasivo agrupa por negocio;
    // el activo agrupa por propiedad real vinculada a sus referencias.
    const usaPanelActivo = panelActivo
    function unidadesGrafico() {
      if (esPasivo) return comerciosDelAliado.map(com => ({
        key: `canal:${com.codigo}`,
        codigo: com.codigo,
        nombre: com.nombre,
        color: com.color,
        codigos: com.codigos
      }))
      const porPropiedad = new Map()
      propiedadesRows.forEach(propiedad => {
        const propiedadId = String(propiedad.id).toLowerCase()
        porPropiedad.set(`propiedad:${propiedadId}`, {
          key: `propiedad:${propiedadId}`,
          codigo: `propiedad:${propiedadId}`,
          propiedadId,
          nombre: propiedad.titulo || 'Propiedad sin título',
          color: colorDeSlot(propiedadId),
          codigos: new Set()
        })
      })
      misSlots.filter(s => s.activo !== false).forEach(slot => {
        const propiedadId = propiedadIdDeSlot(slot)
        const propiedad = propiedadId ? propDataById[propiedadId] : null
        if (!propiedad) return
        const key = `propiedad:${propiedadId}`
        if (!porPropiedad.has(key)) porPropiedad.set(key, {
          key,
          codigo: key,
          propiedadId,
          nombre: propiedad.titulo || slot.nombre || slot.codigo,
          color: colorDeSlot(slot.codigo),
          codigos: new Set()
        })
        porPropiedad.get(key).codigos.add(slot.codigo)
      })
      // En el informe se conservan las series por inmueble. También entran los
      // puntos generales y desarrollos, que no tienen una propiedad asociada.
      if (usaPanelActivo) for (const r of misSlots) {
        if (!r.activo || propiedadIdDeSlot(r)) continue
        const key = 'referencia:' + r.id
        porPropiedad.set(key, {key,codigo:r.codigo,nombre:r.nombre || r.codigo,
          color:colorDeSlot(r.codigo),codigos:new Set([r.codigo])})
      }
      return [...porPropiedad.values()].sort((a,b) => a.nombre.localeCompare(b.nombre, 'es'))
    }

    function unidadesTarjetaActiva() {
      const slotsActivos = misSlots.filter(slot => slot.activo !== false)
      const propiedades = unidadesGrafico()
        .filter(unidad => unidad.propiedadId && unidad.codigos.size > 0)
        .flatMap(unidad => {
          const puntos = slotsActivos.filter(slot => propiedadIdDeSlot(slot) === unidad.propiedadId)
          if (!usaPanelActivo) return [{...unidad, slot:puntos[0] || null}]
          return puntos.map(slot => ({...unidad, key:'referencia:'+slot.id, codigo:slot.codigo,
            codigos:new Set([slot.codigo]), slot, nombre:unidad.nombre+' · '+slot.codigo}))
        })
        .filter(unidad => unidad.slot)
      const generales = slotsActivos
        .filter(slot => !propiedadIdDeSlot(slot))
        .map(slot => ({
          key: `referencia:${slot.id}`,
          codigo: slot.codigo,
          propiedadId: null,
          nombre: slot.nombre || slot.codigo,
          color: colorDeSlot(slot.codigo),
          codigos: new Set([slot.codigo]),
          slot
        }))
      return [...propiedades, ...generales]
    }
    function contactoPerteneceUnidad(contacto, unidad, unidades) {
      if (!contacto?.canal_ref) return false
      const candidatas = (unidades || unidadesTarjetaActiva())
        .filter(candidata => candidata.codigos.has(contacto.canal_ref))
      return candidatas.length === 1 && candidatas[0].key === unidad.key
    }
    // ── Trazabilidad CRM ─────────────────────────────────────────────────────
    // Lee crm_eventos SOLO via RPC con SECURITY DEFINER — nunca directo.
    // Pasivo: anónimo. Activo: nombres reales de sus propios leads.
    let filasTraza = []
    try {
      const rpcTraza = esPasivo ? 'rpc_pasivo_trazabilidad_comercial_snapshot_v1' : 'rpc_activo_trazabilidad_comercial_snapshot_v1'
      filasTraza = await cargarTrazabilidadSnapshot(rpcTraza)
    } catch (error) {
      console.error('[trazabilidad] No se pudo completar:', error)
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">No pudimos completar la trazabilidad. El panel se detuvo para no mostrar un recorrido parcial.</div>'
      return
    }

    let _pvChart4 = null
    let _pvPanelAct = null, _pvPanelConv = null  // charts de los paneles nuevos (Actividad 30d, Conversión 30d)
    let _pvMiniMap = null
    let _pvLiveRAF = null   // loop de animación del "pulso en vivo"
    // La segmentación y el aislamiento de respuestas viven en RLS.
    const mensajesVacioHtml = texto => `<div class="pv-empty"><div class="pv-empty-mark"></div><div class="pv-msg-empty-title">Todo al día</div><div>${texto}</div></div>`
    const mensajesAbiertos = new Set()
    const mensajeDomId = id => `msg-${String(id).replace(/[^a-zA-Z0-9_-]/g, '')}`
    function renderMensajes(textoVacio, tituloRespuesta = 'Tu respuesta') {
      if (!misMensajes.length) return mensajesVacioHtml(textoVacio)
      return misMensajes.map(m => {
        const domId = mensajeDomId(m.id)
        const abierto = mensajesAbiertos.has(m.id)
        return `<div class="msg-card" id="${domId}-card">
          <button type="button" class="msg-card-head" id="${domId}-head" aria-expanded="${abierto}" aria-controls="${domId}-body" onclick="toggleMsg('${esc(m.id)}')">
            <span class="msg-unread-dot${abierto ? ' leido' : ''}" id="${domId}-dot"></span>
            <span class="msg-card-asunto">${esc(m.asunto)}</span>
            <span class="msg-card-fecha">${fmt(m.created_at)}</span>
          </button>
          <div class="msg-card-body${abierto ? ' open' : ''}" id="${domId}-body" role="region" aria-labelledby="${domId}-head">
            <div class="msg-card-cuerpo">${esc(m.cuerpo)}</div>
            <div class="reply-area">
              <div class="reply-titulo">${esc(tituloRespuesta)}</div>
              ${(m.mensajes_respuestas || []).map(r => `<div class="reply-item-colab"><div class="reply-cuerpo">${esc(r.cuerpo)}</div><div class="reply-meta">${fmt(r.created_at)}</div></div>`).join('')}
              <textarea class="reply-input" id="${domId}-input" placeholder="Escribí tu respuesta..."></textarea>
              <button type="button" class="btn-reply" onclick="enviarRespuesta(this, '${esc(m.id)}')">Enviar respuesta</button>
              <div id="${domId}-status" role="status" aria-live="polite" style="margin-top:.35rem;font-size:.65rem;color:var(--gris)"></div>
            </div>
          </div>
        </div>`
      }).join('')
    }
    let totalScans = visitas.filter(esEntrada).length

    // Campaña activa por canal
    const campanaActiva = {}
    const campanaDestino = {}
    campanasRows.forEach(row => {
      const c = row.campanas
      if (!c?.activa) return
      const ini = c.fecha_inicio ? new Date(c.fecha_inicio) : null
      const fin = c.fecha_fin    ? new Date(c.fecha_fin)    : null
      if ((!ini || ini <= ahora) && (!fin || fin >= ahora)) {
        campanaActiva[row.canal_id] = c.nombre
        campanaDestino[row.canal_id] = c.url_destino || null
      }
    })

    // Mapa refCodigo → canalId (canal_id viene en misRefs)
    const refACanal = {}
    ;(misRefs || []).forEach(r => { refACanal[r.codigo] = r.canal_id })

    async function generarQRCanvases() {
      for (const slot of misSlots) {
        const canvas = document.getElementById(`qr-canvas-${slot.id}`)
        if (!canvas) continue
        const url = linkQrCanonico(slot.codigo)
        try {
          await QRCode.toCanvas(canvas, url, {
            width: canvas.width || 70, margin: 1, errorCorrectionLevel: 'H',
            color: { dark: '#000000', light: '#ffffff' }
          })
        } catch (e) { console.warn('QR error', slot.codigo, e) }
      }
    }

    const QR_DOWNLOAD_SIZE = 4000
    const QR_DOWNLOAD_FALLBACK_SIZE = 1024
    let qrDownloadEnCurso = false

    function canvasTieneQR(canvas) {
      if (!canvas || canvas.width < 1 || canvas.height < 1) return false
      const muestra = document.createElement('canvas')
      muestra.width = 64
      muestra.height = 64
      const ctx = muestra.getContext('2d', { willReadFrequently: true })
      if (!ctx) return false
      ctx.drawImage(canvas, 0, 0, muestra.width, muestra.height)
      const pixeles = ctx.getImageData(0, 0, muestra.width, muestra.height).data
      let oscuros = 0
      let claros = 0
      for (let i = 0; i < pixeles.length; i += 4) {
        if (pixeles[i + 3] < 200) continue
        const luminancia = 0.2126 * pixeles[i] + 0.7152 * pixeles[i + 1] + 0.0722 * pixeles[i + 2]
        if (luminancia < 80) oscuros++
        if (luminancia > 220) claros++
      }
      return oscuros >= 16 && claros >= 16
    }

    function canvasABlobPng(canvas) {
      if (typeof canvas.toBlob !== 'function') return Promise.reject(new Error('Canvas sin soporte para PNG Blob'))
      return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
          if (blob && blob.size >= 100) resolve(blob)
          else reject(new Error('PNG vacío o inválido'))
        }, 'image/png')
      })
    }

    async function generarPngQR(url, size, color) {
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      await QRCode.toCanvas(canvas, url, {
        width: size, margin: 4, errorCorrectionLevel: 'H', color
      })
      if (canvas.width !== size || canvas.height !== size || !canvasTieneQR(canvas)) {
        throw new Error(`Canvas QR ${size}×${size} vacío o incompleto`)
      }
      return canvasABlobPng(canvas)
    }

    async function descargarPngQR(url, nombreArchivo, color, autorizar) {
      if (qrDownloadEnCurso) return
      qrDownloadEnCurso = true
      try {
        let blob, reducido = false
        try {
          blob = await generarPngQR(url, QR_DOWNLOAD_SIZE, color)
        } catch (error4000) {
          console.warn('[QR] Falló la generación 4000×4000; se intenta 1024×1024:', error4000)
          try {
            blob = await generarPngQR(url, QR_DOWNLOAD_FALLBACK_SIZE, color)
          } catch (error1024) {
            console.error('[QR] No se generó un PNG válido:', error1024)
            alert('No se pudo generar un QR válido. No se descargó ningún archivo.')
            return
          }
          reducido = true
          if (!autorizar) alert('Tu dispositivo no pudo generar el QR en 4000 × 4000. Se descargará una versión segura de 1024 × 1024.')
        }

        // En el panel activo, comprobar el punto original justo antes de entregar el archivo.
        if (autorizar && !await autorizar()) return false
        const blobUrl = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.download = nombreArchivo
        a.href = blobUrl
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
        if (autorizar && reducido) alert('Se inició la descarga del QR en 1024 × 1024 porque este dispositivo no pudo generar la versión de 4000 × 4000.')
        if (autorizar) return true
      } finally {
        qrDownloadEnCurso = false
      }
    }

    const QR_BASE_URL_CANONICA = 'https://surpatagonian.com' // FUENTE: js/config.js PUBLIC_BASE_URL — mantener sincronizado
    const linkQrCanonico = codigo => urlQR(QR_BASE_URL_CANONICA,codigo)
    const slotActivoPorCodigo = codigo => misSlots.find(slot => slot.codigo === codigo && slot.activo !== false) || null

    async function descargarQR(canvasId, codigo) {
      if (!slotActivoPorCodigo(codigo) || !document.getElementById(canvasId)) {
        console.warn('[QR] Descarga rechazada: el slot no está activo', codigo)
        return
      }
      const url = linkQrCanonico(codigo)
      await descargarPngQR(url, `qr-${codigo}.png`, { dark: '#000000', light: '#ffffff' })
    }
    window.descargarQR = descargarQR

    const codigoQrCanonicoPasivo = canal => canal.codigo

    async function descargarQRPasivo(codigo) {
      if (!codigo || typeof QRCode === 'undefined') return
      const url = linkQrCanonico(codigo)
      await descargarPngQR(url, `qr-${codigo}.png`, { dark: '#000000', light: '#ffffff' })
    }
    window.descargarQRPasivo = descargarQRPasivo

    function copiarLink(url, btn) {
      navigator.clipboard.writeText(url).then(() => {
        const orig = btn.textContent
        btn.textContent = '¡Copiado!'
        setTimeout(() => { btn.textContent = orig }, 1800)
      }).catch(() => {
        prompt('Copiá el link:', url)
      })
    }
    window.copiarLink = copiarLink
    window.copiarLinkSlot = (codigo, btn) => {
      if (!slotActivoPorCodigo(codigo)) {
        console.warn('[QR] Copia rechazada: el slot no está activo', codigo)
        return
      }
      copiarLink(usaPanelActivo?enlazar(linkQrCanonico(codigo)):linkQrCanonico(codigo), btn)
    }

    // ── Cards de canales (activo) ──────────────────
    const renderCards = () => canalesVisiblesPanel().map(c => {
      // Todos los codigos (referencia o canal directo) que pertenecen a este canal
      const misCodigos = new Set([c.codigo, ...(misRefs || []).filter(r => r.canal_id === c.id).map(r => r.codigo)])
      const cScans    = visitas.filter(v => misCodigos.has(v.canal_ref) && esEntrada(v)).length
      const cContacts = contactos.filter(x => misCodigos.has(x.canal_ref)).length
      const estado    = !c.activo ? 'inactivo' : campanaActiva[c.id] ? 'campana' : 'activo'
      const estadoLabel = estado === 'inactivo' ? 'QR inactivo'
        : campanaActiva[c.id] ? `Campaña: ${campanaActiva[c.id]}`
        : 'QR activo'
      return `
      <div class="qr-status" style="flex-direction:column;align-items:flex-start;gap:.6rem;padding:1rem 1.2rem;">
        <div style="display:flex;align-items:center;gap:.6rem;width:100%;">
          <div class="qr-dot ${estado}"></div>
          <div class="qr-info" style="flex:1;">
            <div class="qr-label" style="font-weight:600;font-size:.8rem;">${esc(c.nombre)}</div>
            <div class="qr-valor" style="font-size:.68rem;">${esc(estadoLabel)}</div>
          </div>
          <div class="qr-codigo">${esc(c.codigo)}</div>
        </div>
        <div style="display:flex;gap:1.5rem;font-size:.72rem;color:var(--gris);">
          <span><strong style="color:var(--blanco);font-size:.9rem;">${cScans}</strong> scans</span>
          <span><strong style="color:var(--dorado);font-size:.9rem;">${cContacts}</strong> consultas</span>
        </div>
      </div>`
    }).join('')

    // ── PUNTO B: unidades pasivas separadas para un mismo titular ──────────
    const datosComercioPasivo = canal => {
      const referenciasCanal = (misSlots || []).filter(r => r.canal_id === canal.id)
      const codigosCanal = new Set([canal.codigo, ...referenciasCanal.map(r => r.codigo)])
      const visitasCanal = visitas.filter(v => codigosCanal.has(v.canal_ref) && esEntrada(v))
      const contactosCanal = contactos.filter(c => codigosCanal.has(c.canal_ref))
      const principal = referenciasCanal.find(r => r.codigo === canal.codigo && r.punto_tipo === 'principal')
        || referenciasCanal.find(r => r.activo !== false)
      const destinoBase = principal?.destino || canal.destino || '/'
      const destinoEfectivo = campanaDestino[canal.id] || destinoBase
      const estado = !canal.activo ? 'inactivo' : campanaActiva[canal.id] ? 'campana' : 'activo'
      const estadoLabel = estado === 'inactivo' ? 'QR inactivo'
        : estado === 'campana' ? `Campaña: ${campanaActiva[canal.id]}`
        : 'QR activo'
      return { canal, visitasCanal, contactosCanal, destinoEfectivo, estado, estadoLabel }
    }

    const renderUnidadesPasivas = () => {
      const cards = canalesVisiblesPanel().map(canal => {
        const d = datosComercioPasivo(canal)
        const color = window.SPCanalColors?.colorCanalDesdeIndex?.(canal.color_index) || '#8a8a82'
        const geo = [canal.ciudad, canal.provincia].filter(Boolean).join(', ') || 'Ubicación no informada'
        return `<article class="pv-comercio-card${d.estado === 'inactivo' ? ' is-inactivo' : ''}" style="--canal-color:${color}">
          <div class="pv-comercio-main">
            <div class="pv-comercio-identidad"><span class="pv-comercio-color"></span><div class="pv-comercio-nombre">${esc(canal.nombre)}</div></div>
            <div class="pv-comercio-geo">${esc(geo)}</div>
            <div class="pv-comercio-metricas">
              <div class="pv-comercio-metrica"><strong>${d.visitasCanal.length.toLocaleString('es-AR')}</strong><span>Clics</span></div>
              <div class="pv-comercio-metrica"><strong>${d.contactosCanal.length.toLocaleString('es-AR')}</strong><span>Consultas</span></div>
            </div>
            <div class="pv-comercio-destino">
              <div class="pv-comercio-destino-label">Qué está mostrando${campanaDestino[canal.id] ? '<span class="pv-comercio-campana">Campaña</span>' : ''}</div>
              <div class="pv-comercio-destino-valor" title="${esc(d.destinoEfectivo)}">${esc(d.destinoEfectivo)}</div>
            </div>
          </div>
          <div class="pv-comercio-qr">
            <canvas id="pvComercioQr-${canal.id}" width="112" height="112" aria-label="QR de ${esc(canal.nombre)}"></canvas>
            <div class="pv-comercio-codigo" title="${esc(canal.codigo)}">${esc(canal.codigo)}</div>
            <div class="pv-comercio-estado">${esc(d.estadoLabel)}</div>
            <div class="pv-comercio-acciones">
              <button class="pv-comercio-btn" data-canal-id="${esc(canal.id)}" onclick="copiarLinkComercioPasivo(this)">Link</button>
              <button class="pv-comercio-btn" data-canal-id="${esc(canal.id)}" onclick="descargarQrComercioPasivo(this)">Descargar QR</button>
            </div>
          </div>
        </article>`
      }).join('')
      return `<section class="pv-multi-unidades" aria-labelledby="pvMultiUnidadesTitulo">
        <div class="pv-multi-unidades-head"><div><div class="pv-sec-titulo" id="pvMultiUnidadesTitulo">Tus comercios</div><div class="pv-sec-sub">Cada local conserva su identidad, destino, enlace y código QR.</div></div></div>
        <div class="pv-multi-unidades-grid">${cards}</div>
      </section>`
    }

    function canalDesdeBotonPasivo(btn) {
      return canales.find(c => c.id === btn?.dataset?.canalId) || null
    }

    window.copiarLinkComercioPasivo = btn => {
      const canal = canalDesdeBotonPasivo(btn)
      if (canal?.codigo) copiarLink(linkQrCanonico(canal.codigo), btn)
    }

    window.descargarQrComercioPasivo = btn => {
      const canal = canalDesdeBotonPasivo(btn)
      if (canal?.codigo) descargarQRPasivo(canal.codigo)
    }

    async function generarQrUnidadesPasivas() {
      if (typeof QRCode === 'undefined') return
      for (const canal of canales) {
        const canvas = document.getElementById(`pvComercioQr-${canal.id}`)
        if (!canvas) continue
        try {
          await QRCode.toCanvas(canvas, linkQrCanonico(canal.codigo), {
            width:112, margin:1, errorCorrectionLevel:'H', color:{ dark: '#000000', light:'#ffffff' }
          })
        } catch (e) { console.warn('[Punto B] QR no generado:', canal.codigo, e) }
      }
    }

    // ── Render completo desde el snapshot publicado ────────────────────────
    function renderizarPanelCompleto(estadoVisual = null, refreshActive = true) {
    const main = document.getElementById('mainContent')
    if (!canalesVisiblesPanel().length) {main.innerHTML='<div class="empty-msg">No hay canales activos asignados.</div>';return}
    if (esPasivo && canalesVisiblesPanel().length > 1) {
      main.classList.add('pv-main')
      const totalRegistrosActivos = contactos.filter(c => c.estado !== 'descartado').length
      const mkFlip = (num, color) => String(num).split('').map((d, i) =>
        `<span class="pv-flip-digit" style="--fc:${color};animation-delay:${(i * 0.07).toFixed(2)}s">${d}</span>`
      ).join('')

      main.innerHTML = `
        <div class="pv-multi-head">
          <div>
            <h1>Tus comercios</h1>
            <div class="pv-sec-sub">Resultados combinados de todos tus espacios.</div>
          </div>
          <div class="pv-multi-count"><strong>${canalesVisiblesPanel().length.toLocaleString('es-AR')}</strong><span>comercios</span></div>
        </div>

        <div class="pv-titular-grid">
          <div class="pv-titular-card" style="--pv-c:#6495ed">
            <div class="pv-titular-label">Interacciones totales</div>
            <div class="pv-titular-n pv-flip-num">${mkFlip(totalScans, '#7aaeff')}</div>
            <div class="pv-titular-sub">QR, enlaces y entradas directas combinadas de todos tus comercios.</div>
          </div>
          <div class="pv-titular-card" style="--pv-c:#c9a84c">
            <div class="pv-titular-label">Consultas totales</div>
            <div class="pv-titular-n pv-flip-num">${mkFlip(contactos.length, '#e8c96a')}</div>
            <div class="pv-titular-sub">${totalRegistrosActivos.toLocaleString('es-AR')} registros activos.</div>
          </div>
        </div>

        ${renderUnidadesPasivas()}
        ${renderPasivo(contactos, filasTraza, { nombre: 'TUS COMERCIOS' })}

        <div class="pv-sec pv-msg-sec" id="secMensajes">
          <div class="pv-sec-head"><div><div class="pv-sec-titulo">Novedades de la red${misMensajes.length ? ` <span class="badge-nuevo" style="margin-left:.4rem">${misMensajes.length}</span>` : ''}</div><div class="pv-sec-sub">Actualizaciones de Sur Patagonian para tus espacios.</div></div></div>
          <div class="msg-inbox" id="msgInbox">
            ${renderMensajes('Cuando Sur Patagonian tenga novedades para tus canales, las vas a encontrar acá.', 'Tu respuesta como titular')}
          </div>
        </div>

        <div class="pv-logout-bottom">
          <button class="pv-logout-card" onclick="salir()">Salir</button>
        </div>`

      return new Promise((resolve, reject) => requestAnimationFrame(() => {
        try {
          if (estadoVisual?.periodo) restaurarEstadoVisual(estadoVisual)
          else window.pvSetPeriodo(document.querySelector('.pv-flt-btn.activo'))
          generarQrUnidadesPasivas()
          resolve()
        } catch (error) { reject(error) }
      }))
    } else if (esPasivo) {
      main.classList.add('pv-main')
      const canal = canalesVisiblesPanel()[0]
      const geo = [canal.ciudad, canal.provincia].filter(Boolean).join(', ')
      const estadoQR = !canal.activo ? 'inactivo' : campanaActiva[canal.id] ? 'campana' : 'activo'
      const dotColor = estadoQR === 'activo' ? '#50c878' : estadoQR === 'campana' ? '#c9a84c' : '#444'
      const dotGlow = estadoQR === 'activo' ? `box-shadow:0 0 10px ${dotColor}88` : ''
      const dotLabel = estadoQR === 'inactivo' ? 'QR inactivo' : estadoQR === 'campana' ? `Campaña: ${campanaActiva[canal.id]}` : 'QR activo'
      const m = metricasPasivo(contactos)
      const monograma = (canal.nombre || 'SP').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()

      // Flip clock — datos: totalScans (clics), registrosActivos — sin queries adicionales
      const totalRegistrosActivos = contactos.filter(c => c.estado !== 'descartado').length
      const mkFlip = (num, color) => String(num).split('').map((d, i) =>
        `<span class="pv-flip-digit" style="--fc:${color};animation-delay:${(i * 0.07).toFixed(2)}s">${d}</span>`
      ).join('')

      const pvQrCodigo = codigoQrCanonicoPasivo(canal)
      const pvQrUrl = linkQrCanonico(pvQrCodigo)
      const alianzaGold = '#e8c96a'
      const alianzaReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false
      const alianzaHexRgb = hex => {
        const clean = String(hex || '').replace('#', '')
        if (!/^[0-9a-f]{6}$/i.test(clean)) return null
        return [
          parseInt(clean.slice(0, 2), 16),
          parseInt(clean.slice(2, 4), 16),
          parseInt(clean.slice(4, 6), 16)
        ]
      }
      const alianzaDist = (a, b) => {
        const ar = alianzaHexRgb(a), br = alianzaHexRgb(b)
        if (!ar || !br) return 999
        return Math.sqrt((ar[0] - br[0]) ** 2 + (ar[1] - br[1]) ** 2 + (ar[2] - br[2]) ** 2)
      }
      const alianzaPaletaCanal = Array.isArray(window.SPCanalColors?.PALETA_CANALES)
        ? window.SPCanalColors.PALETA_CANALES
            .filter(c => /^#[0-9a-f]{6}$/i.test(String(c || '')))
            .filter(c => alianzaDist(c, alianzaGold) >= 90)
        : []
      const alianzaCanalLoop = alianzaPaletaCanal.length ? [...alianzaPaletaCanal, alianzaPaletaCanal[0]] : ['#9d4eff']
      const alianzaCanalValues = alianzaCanalLoop.join(';')
      const alianzaCanalDur = '56s'
      const alianzaCanalAnimate = alianzaReducedMotion ? '' : `<animate attributeName="stroke" values="${alianzaCanalValues}" dur="${alianzaCanalDur}" repeatCount="indefinite"></animate>`

      main.innerHTML = `
        <div class="pv-hero-header">
          <div class="pv-hero-title">
            <h1>${esc(canal.nombre)}</h1>
            <div class="pv-hero-meta-actions">
              <div class="pv-hero-sub-bar">
                <span style="width:8px;height:8px;border-radius:50%;background:${dotColor};${dotGlow};flex-shrink:0;display:inline-block;"></span>
                <span>${geo ? esc(geo) + ' · ' : ''}${esc(dotLabel)}</span>
              </div>
              <div class="pv-hero-actions-row">
                <button class="pv-btn-refresh" onclick="actualizarPanelSeguro()">Actualizar</button>
                <button class="pv-btn-link-canal" onclick="copiarLink('${pvQrUrl}', this)">Link</button>
                <button class="pv-btn-qr-dl" onclick="descargarQRPasivo('${pvQrCodigo}')">Descargar QR</button>
              </div>
            </div>
          </div>
          <div class="pv-alianza-hero" aria-label="Alianza Sur Patagonian y red de aliados">
            <svg class="pv-alianza-rings" viewBox="0 0 92 52" aria-hidden="true">
              <defs>
                <filter id="alianzaBlur" x="-45%" y="-45%" width="190%" height="190%">
                  <feGaussianBlur stdDeviation="4"></feGaussianBlur>
                </filter>
              </defs>
              <circle class="pv-alianza-glow gold" cx="31" cy="26" r="21"></circle>
              <circle class="pv-alianza-glow channel" cx="61" cy="26" r="21" stroke="${alianzaPaletaCanal[0] || '#9d4eff'}">
                ${alianzaCanalAnimate}
              </circle>
              <circle class="pv-alianza-ring channel pv-alianza-channel-back" cx="61" cy="26" r="21" stroke="${alianzaPaletaCanal[0] || '#9d4eff'}">
                ${alianzaCanalAnimate}
              </circle>
              <circle class="pv-alianza-ring gold" cx="31" cy="26" r="21"></circle>
              <path class="pv-alianza-ring channel pv-alianza-channel-front" d="M 40 26 C 40 38 49 47 61 47 C 73 47 82 38 82 26" stroke="${alianzaPaletaCanal[0] || '#9d4eff'}">
                ${alianzaCanalAnimate}
              </path>
            </svg>
            <div class="pv-alianza-kicker">GRACIAS POR SER PARTE DE NUESTRA RED</div>
            <div class="pv-alianza-lema">Si nosotros ganamos, vos también.</div>
          </div>
          <div class="pv-hero-right-cluster">
            ${canal.latitud && canal.longitud ? `
            <div class="pv-mini-mapa-wrap">
              <div class="pv-mini-mapa" id="pvMiniMapa"></div>
              <div class="pv-mini-mapa-label">${esc(geo)}</div>
            </div>` : ''}
          </div>
        </div>

        <div class="pv-titular-grid">
          <div class="pv-titular-card" style="--pv-c:#6495ed">
            <div class="pv-titular-label">Interacciones</div>
            <div class="pv-titular-n pv-flip-num">${mkFlip(totalScans, '#7aaeff')}</div>
            <div class="pv-titular-sub">QR, enlace y entradas directas atribuidas a tu canal.</div>
          </div>
          <div class="pv-titular-card" style="--pv-c:#c9a84c">
            <div class="pv-titular-label">Consultas</div>
            <div class="pv-titular-n pv-flip-num">${mkFlip(contactos.length, '#e8c96a')}</div>
            <div class="pv-titular-sub">Registros atribuidos a tu canal.</div>
          </div>
        </div>

        ${renderPasivo(contactos, filasTraza, canal)}

        <div class="pv-sec pv-msg-sec" id="secMensajes">
          <div class="pv-sec-head"><div><div class="pv-sec-titulo">Novedades de la red${misMensajes.length ? ` <span class="badge-nuevo" style="margin-left:.4rem">${misMensajes.length}</span>` : ''}</div><div class="pv-sec-sub">Actualizaciones de Sur Patagonian para tu espacio.</div></div></div>
          <div class="msg-inbox" id="msgInbox">
            ${renderMensajes('Cuando Sur Patagonian tenga novedades para tu canal, las vas a encontrar acá.', 'Tu respuesta como titular')}
          </div>
        </div>

        <div class="pv-logout-bottom">
          <button class="pv-logout-card" onclick="salir()">Salir</button>
        </div>`

      return new Promise((resolve, reject) => requestAnimationFrame(() => {
        try {
          if (estadoVisual?.periodo) restaurarEstadoVisual(estadoVisual)
          else window.pvSetPeriodo(document.querySelector('.pv-flt-btn.activo'))
          renderMiniMapaPasivo(canal)
          resolve()
        } catch (error) { reject(error) }
      }))
    } else {
      const primerC    = canalesVisiblesPanel()[0]
      const geoAct     = [primerC.ciudad, primerC.provincia].filter(Boolean).join(', ')
      const estadoAct  = !primerC.activo ? 'inactivo' : campanaActiva[primerC.id] ? 'campana' : 'activo'
      const dotColorAct = estadoAct === 'activo' ? '#52d68c' : estadoAct === 'campana' ? '#c9a84c' : '#444'
      const dotLabelAct = estadoAct === 'inactivo' ? 'Canal inactivo' : estadoAct === 'campana' ? `Campaña: ${esc(campanaActiva[primerC.id])}` : 'Canal activo'
      const nombreDisplay = canalesVisiblesPanel().length > 1 ? `${primerC.nombre} +${canalesVisiblesPanel().length - 1}` : primerC.nombre

      // La espera de la página incluye el menú y termina al estar listo Leads.
      const cargaInicial=usaPanelActivo&&!document.querySelector('.pa-sidebar');
      if(cargaInicial)main.setAttribute('aria-busy','true');
      main.classList.add('pv-main')
      main.innerHTML = `
        <div class="pv-hero-title">
          <h1>${esc(nombreDisplay)}</h1>
          <div class="pv-hero-sub-bar">
            <span style="width:8px;height:8px;border-radius:50%;background:${dotColorAct};${estadoAct==='activo'?`box-shadow:0 0 10px ${dotColorAct}88`:''};flex-shrink:0;display:inline-block;"></span>
            <span>${geoAct ? esc(geoAct) + ' · ' : ''}${esc(dotLabelAct)}</span>
          </div>
          <div class="pv-periodo-bar-hero">
            <button class="pv-btn-refresh" onclick="actualizarPanelSeguro()">Actualizar</button>
          </div>
        </div>

        <div class="pv-kpi-grid">
          <div class="pv-kpi" style="--pv-c:#6495ed">
            <div class="pv-kpi-label">Interacciones atribuibles</div>
            <div class="pv-kpi-n" id="pvKpi1N">—</div>
            <div class="pv-kpi-sub" id="pvKpi1Sub">Calculando el período…</div>
          </div>
          <div class="pv-kpi" style="--pv-c:#89b4f7">
            <div class="pv-kpi-label">Escaneos QR del período</div>
            <div class="pv-kpi-n" id="pvKpi2N">—</div>
            <div id="pvKpi2Delta"></div>
            <div class="pv-kpi-sub" id="pvKpi2Sub">Calculando el período…</div>
          </div>
          <div class="pv-kpi" style="--pv-c:#c9a84c">
            <div class="pv-kpi-label">Consultas atribuibles</div>
            <div class="pv-kpi-n pv-dorado" id="pvKpi3N">—</div>
            <div id="pvKpi3Delta"></div>
            <div class="pv-kpi-sub" id="pvKpi3Sub">Calculando el período…</div>
          </div>
          <div class="pv-kpi" style="--pv-c:#3bbf88">
            <div class="pv-kpi-label">Conversión del período</div>
            <div class="pv-kpi-n" id="pvKpi4N">—</div>
            <div id="pvKpi4Delta"></div>
            <div class="pv-kpi-sub" id="pvKpi4Sub">Calculando el período…</div>
          </div>
          <div class="pv-kpi kpi-prop">
            <div class="pv-kpi-label">Propiedades activas</div>
            <div class="pv-kpi-n">${unidadesGrafico().filter(u => u.propiedadId).length}</div>
            <div class="pv-kpi-sub">Propiedades reales vinculadas a tu canal.</div>
          </div>
        </div>

        ${renderActivoRico(contactos)}
        ${renderSlotCards()}
        ${renderContactosActivo_pv(contactos)}

        <div class="pv-sec pv-msg-sec" id="secMensajes">
          <div class="pv-sec-head"><div>
            <div class="pv-sec-titulo">Novedades de la red${misMensajes.length ? ` <span class="badge-nuevo" style="margin-left:.4rem">${misMensajes.length}</span>` : ''}</div>
            <div class="pv-sec-sub">Actualizaciones de Sur Patagonian para tu espacio.</div>
          </div></div>
          <div class="msg-inbox" id="msgInbox">
            ${renderMensajes('Cuando Sur Patagonian tenga novedades para tu canal, las vas a encontrar acá.')}
          </div>
        </div>

        <div class="pv-logout-bottom">
          <button class="pv-logout-card" onclick="salir()">Salir</button>
        </div>`

      // Un único render temporal: el período elegido es la fuente de verdad.
      return new Promise((resolve, reject) => requestAnimationFrame(async () => {
        try {
          // En Mi canal, actividadCanal aplica el rango vigente también al refrescar.
          if (estadoVisual) restaurarEstadoVisual(estadoVisual)
          if (misSlots.length) generarQRCanvases()
          if (panelActivo) {
            main.dataset.canalPanel = canales[0].codigo
            await import('../js/panel-activo.mjs?v=2712periodo').then(({mountActive}) => mountActive(supabase, {
              uid:userId, name:nombreDisplay, monthColor:colorCohorteMes, propertyLink:linkQrCanonico, refreshData:refreshActive,
              consultations:contactos.map(c=>({
                id:c.id,persona_id:c.persona_id,nombre:c.nombre,fecha:c.fecha,estado:c.estado,origen:c.origen,canal_via:c.canal_via,
                canal_ref:c.canal_ref,canal_id:refACanal[c.canal_ref]||canales.find(ca=>ca.codigo===c.canal_ref)?.id,
                lote_id:c.lote_id,propiedad_id:c.propiedad_id,proyecto_slug:c.proyecto_slug,created_at:c.created_at,propiedad:c.propiedades?.titulo||proyImgs[c.proyecto_slug]?.nombre||c.proyecto_slug||''
              }))
            })).then(async onConfirmar => {
              const {mountInmobiliaria} = await import('../js/panel-inmobiliaria/index.mjs?v=elegir-domicilio-22dic')
              await mountInmobiliaria(supabase, {uid:userId,onConfirmar})
              if (cargaInicial && !document.querySelector('link[data-ld-css]')?.sheet) {
                throw Error('No se pudo cargar la hoja de estilos de Leads.')
              }
            }).catch(error => {
              if (cargaInicial) throw error
              const notice = document.createElement('p')
              notice.textContent = 'No se pudo abrir la herramienta de la inmobiliaria. Actualizá antes de registrar solicitudes.'
              main.prepend(notice)
            })
          }
          resolve()
        } catch (error) { reject(error) }
        finally {
          if(cargaInicial)main.removeAttribute('aria-busy')
        }
      }))
    }
    }
    const errorPrimerRender = error => {
      const panel=document.getElementById('mainContent')
      panel.removeAttribute('aria-busy')
      // Leads oculta los hijos de main distintos de #piRoot, también los errores.
      document.body.classList.remove('ld-active', 'pa-active')
      document.body.setAttribute('data-error-panel', '')
      console.error('[panel] No se pudo publicar la primera carga completa:', error)
      document.getElementById('mainContent').innerHTML = '<div class="empty-msg">Los datos se cargaron, pero el panel no pudo dibujarse completo. No se publicaron métricas parciales. Probá actualizar.</div>'
    }
    // No esperar el RAF aquí: las funciones de período se registran más abajo
    // en este mismo módulo antes de que el navegador pinte el primer frame.
    let primeraCarga
    try { primeraCarga = Promise.resolve(renderizarPanelCompleto()).catch(errorPrimerRender) }
    catch (error) { errorPrimerRender(error); return }

    function compararPeriodo(actual, anterior) {
      if (anterior === 0) return { valor:null, nueva:actual > 0 }
      return { valor:Math.round((actual - anterior) / anterior * 100), nueva:false }
    }

    function metricasPasivo(contactos) {
      const hoy0 = new Date(); fijarHoraAR(hoy0)
      const corte30 = new Date(hoy0.getTime() - 29 * 86400000)
      const corte60 = new Date(hoy0.getTime() - 59 * 86400000)
      const finActual = new Date(hoy0.getTime() + 86400000)
      const enActual = fila => { const d = new Date(fila.created_at); return d >= corte30 && d < finActual }
      const enAnterior = fila => { const d = new Date(fila.created_at); return d >= corte60 && d < corte30 }
      const v30 = visitas.filter(v => esEntrada(v) && enActual(v)).length
      const v30Digital = visitas.filter(v => esEntrada(v) && enActual(v)).length
      const qr30 = visitas.filter(v => clasificarVia(v) === 'qr' && enActual(v)).length
      const c30 = contactos.filter(enActual).length
      const vAnt = visitas.filter(v => esEntrada(v) && enAnterior(v)).length
      const vAntDigital = visitas.filter(v => esEntrada(v) && enAnterior(v)).length
      const cAnt = contactos.filter(enAnterior).length
      const c30Web = contactos.filter(c => esConsultaAtribuida(c) && enActual(c)).length
      const cAntWeb = contactos.filter(c => esConsultaAtribuida(c) && enAnterior(c)).length
      const conv30 = v30Digital > 0 ? Number((c30Web / v30Digital * 100).toFixed(1)) : 0
      const convAnt = vAntDigital > 0 ? Number((cAntWeb / vAntDigital * 100).toFixed(1)) : 0
      return {
        v30, qr30, c30, vAnt, cAnt, conv30,
        deltaV: compararPeriodo(v30, vAnt),
        deltaC: compararPeriodo(c30, cAnt),
        deltaConv: vAntDigital > 0 ? { valor:Number((conv30 - convAnt).toFixed(1)), nueva:false } : { valor:null, nueva:conv30 > 0 },
      }
    }

    function renderDelta(delta, etiqueta = 'vs período anterior') {
      if (delta.nueva) return '<div class="pv-kpi-delta pv-delta-pos">Actividad nueva</div>'
      if (delta.valor === null) return '<div class="pv-kpi-delta pv-delta-neu">Sin comparación previa</div>'
      if (delta.valor === 0) return `<div class="pv-kpi-delta pv-delta-neu">Sin variación ${esc(etiqueta)}</div>`
      const positivo = delta.valor > 0
      return `<div class="pv-kpi-delta ${positivo ? 'pv-delta-pos' : 'pv-delta-neg'}">${positivo ? '↑' : '↓'} ${Math.abs(delta.valor)}${etiqueta.startsWith('puntos') ? '' : '%'} ${esc(etiqueta)}</div>`
    }

    function fechaRelativa(dateStr) {
      const diff = Math.max(0, Date.now() - new Date(dateStr).getTime())
      const min = Math.floor(diff / 60000)
      if (min < 1) return 'ahora'
      if (min < 60) return `hace ${min} min`
      const hs = Math.floor(min / 60)
      if (hs < 24) return `hace ${hs} h`
      const ds = Math.floor(hs / 24)
      return `hace ${ds} día${ds === 1 ? '' : 's'}`
    }

    function renderActividadReciente(contactos, limite = 8) {
      const eventos = [
        ...visitas.filter(esEntrada).map(v => {
          const via = clasificarVia(v)
          return { fecha:v.created_at, tipo:via === 'qr' ? 'qr' : via === 'link' ? 'link' : '', texto:via === 'qr' ? 'Clic desde QR físico' : via === 'link' ? 'Clic desde enlace digital' : via === 'sin_via' ? 'Interacción sin vía registrada' : 'Interacción directa' }
        }),
        ...contactos.map(c => ({ fecha:c.created_at, tipo:'lead', texto:'Nueva consulta generada' })),
      ].filter(e => e.fecha).sort((a,b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, limite)

      if (!eventos.length) return '<div class="pv-empty">Todavía no hay actividad registrada.</div>'
      return `<div class="pv-feed">${eventos.map(e => `
        <div class="pv-feed-row">
          <span class="pv-feed-dot ${e.tipo}"></span>
          <span class="pv-feed-desc">${esc(e.texto)}</span>
          <span class="pv-feed-fecha">${fechaRelativa(e.fecha)}</span>
        </div>`).join('')}</div>`
    }

    function renderMiniMapaPasivo(canal) {
      if (_pvMiniMap) { try { _pvMiniMap.remove() } catch (_) {} ; _pvMiniMap = null }
      const lat = Number(canal.latitud)
      const lng = Number(canal.longitud)
      const contenedor = document.getElementById('pvMiniMapa')
      const leaflet = window.L
      if (!contenedor || !Number.isFinite(lat) || !Number.isFinite(lng) || window.innerWidth <= 560 || !leaflet) return

      const miniMap = leaflet.map(contenedor, {
        zoomControl: false,
        attributionControl: true,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        touchZoom: false,
        keyboard: false,
      }).setView([lat, lng], 13)
      _pvMiniMap = miniMap

      miniMap.attributionControl.setPrefix(false)

      leaflet.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_2i41_1_93e1ef0ea048d3569ec15d42', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      }).addTo(miniMap)

      const icon = leaflet.divIcon({
        className: '',
        html: '<div style="width:14px;height:14px;background:#c9a84c;border:2px solid rgba(201,168,76,.5);border-radius:50%"></div>',
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      })

      leaflet.marker([lat, lng], { icon }).addTo(miniMap)
      setTimeout(() => { if (_pvMiniMap === miniMap) miniMap.invalidateSize() }, 100)
    }

    function renderFunnelCRM(contactos) {
      const totalInteracciones = visitas.filter(esEntrada).length
      const contactosFunnel = contactos.filter(c => esConsultaAtribuida(c) && c.estado !== 'descartado')
      const totalConsultas = contactosFunnel.length
      const totalDescartadas = contactos.filter(c => esConsultaAtribuida(c) && c.estado === 'descartado').length
      const ordenEstado = {
        nueva: 0,
        contactado: 1,
        visita: 2,
        visita_realizada: 3,
        oferta: 4,
        cerrado: 5,
      }
      const nivel = estado => ordenEstado[estado] ?? 0
      const totalContactadas = contactosFunnel.filter(c => nivel(c.estado) >= ordenEstado.contactado).length
      const totalVisitas = contactosFunnel.filter(c => nivel(c.estado) >= ordenEstado.visita).length
      const totalVisitasRealizadas = contactosFunnel.filter(c => nivel(c.estado) >= ordenEstado.visita_realizada).length
      const totalOfertas = contactosFunnel.filter(c => nivel(c.estado) >= ordenEstado.oferta).length
      const totalCerrados = contactosFunnel.filter(c => c.estado === 'cerrado').length

      const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : null
      const fmtPct = (a, b) => { const v = pct(a, b); return v !== null ? `${v}% convirtió` : null }

      const convC = fmtPct(totalConsultas, totalInteracciones)
      const convCo = fmtPct(totalContactadas, totalConsultas)
      const convV = fmtPct(totalVisitas, totalContactadas)
      const convO = fmtPct(totalOfertas, totalVisitas)
      const convCe = fmtPct(totalCerrados, totalOfertas)

      const arrow = `<div class="pv-pipe-arrow">›</div>`

      const paso = (cls, n, label, conv) => `
        <div class="pv-pipe-step ${cls}">
          <div class="pv-pipe-ico"><span class="pv-pipe-dot"></span></div>
          <div class="pv-pipe-n">${n.toLocaleString('es-AR')}</div>
          <div class="pv-pipe-label">${label}</div>
          ${conv ? `<div class="pv-pipe-conv">${conv}</div>` : '<div class="pv-pipe-conv">&nbsp;</div>'}
        </div>`

      return `<div class="pv-sec">
        <div class="pv-sec-head">
          <div>
            <div class="pv-sec-titulo">Tu trayectoria comercial · histórico acumulado</div>
            <div class="pv-sec-sub">Cada etapa que avanza acerca una operación al cierre, independientemente del filtro superior.</div>
          </div>
        </div>
        <div class="pv-pipeline">
          ${paso('p0',totalInteracciones,'Interacciones atribuibles',null)}
          ${arrow}
          ${paso('p1',totalConsultas,'Consultas atribuibles',convC)}
          ${arrow}
          ${paso('p2',totalContactadas,'Contactados',convCo)}
          ${arrow}
          ${paso('p3',totalVisitas,`Visitas<br><span style="font-weight:600;letter-spacing:.04em;text-transform:none;color:rgba(255,255,255,.28)">${totalVisitasRealizadas.toLocaleString('es-AR')} realizadas</span>`,convV)}
          ${arrow}
          ${paso('p4',totalOfertas,'Ofertas',convO)}
          ${arrow}
          ${paso('p5',totalCerrados,'Cerrados',convCe)}
        </div>
        ${totalDescartadas > 0 ? `<div class="pv-funnel-descartadas">${totalDescartadas} descartado${totalDescartadas === 1 ? '' : 's'} — no avanzaron</div>` : ''}
        ${totalInteracciones === 0 ? '<div class="pv-funnel-sin-actividad">Tu canal todavía no registra actividad. Cuando alguien escanee tu QR o visite tu enlace, lo vas a ver acá.</div>' : ''}
      </div>`
    }

    function renderCarteraAcumulada(contactos) {
      // Campos permitidos: estado, fecha, created_at, canal_via
      // NO se expone: nombre, email, teléfono, mensaje, notas, notas_log, crm_eventos, propiedad_id, proyecto_slug
      const total        = contactos.length
      const totalNueva   = contactos.filter(c => c.estado === 'nueva').length
      const totalContact = contactos.filter(c => c.estado === 'contactado').length
      const totalVisita  = contactos.filter(c => c.estado === 'visita' || c.estado === 'visita_realizada').length
      const totalOferta  = contactos.filter(c => c.estado === 'oferta').length
      const totalCerrado = contactos.filter(c => c.estado === 'cerrado').length
      const totalDescar  = contactos.filter(c => c.estado === 'descartado').length

      const nombresMes = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']

      // Agrupar por mes de ingreso (c.fecha || c.created_at — sin leer crm_eventos)
      const porMes = {}
      const porMesEstado = {}
      contactos.forEach(c => {
        const d = new Date(c.fecha || c.created_at)
        if (isNaN(d.getTime())) return
        const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
        porMes[key] = (porMes[key] || 0) + 1
        if (!porMesEstado[key]) porMesEstado[key] = { nueva: 0, contactado: 0, visita: 0, visita_realizada: 0, oferta: 0, cerrado: 0, descartado: 0 }
        const est = c.estado || 'nueva'
        if (porMesEstado[key][est] !== undefined) porMesEstado[key][est]++
      })

      const mesesOrdenados = Object.keys(porMes).sort()
      const anioVisible = mesesOrdenados.length
        ? Number(mesesOrdenados[mesesOrdenados.length - 1].split('-')[0])
        : new Date().getFullYear()
      const mesesAnio = Array.from({ length: 12 }, (_, i) =>
        `${anioVisible}-${String(i + 1).padStart(2, '0')}`
      )
      const MAX_BAR_H = 82
      const maxMes = mesesOrdenados.length ? Math.max(...mesesOrdenados.map(k => porMes[k])) : 1
      const mesesGridCount = 12
      // Barras: Registros por mes — color de cohorte por mes (no color semántico de estado)
      const barrasMes = mesesAnio.map(k => {
        const activo = (porMes[k] || 0) > 0
        const color = activo ? colorCohorteMes(k) : 'rgba(255,255,255,.16)'
        const h = activo ? Math.max(2, Math.round(porMes[k] / maxMes * MAX_BAR_H)) : 14
        const [y, m] = k.split('-')
        const label = nombresMes[parseInt(m) - 1] + ' ' + y.slice(2)
        return `<div class="pv-carta-mes-col${activo ? '' : ' is-locked'}">
          <div class="pv-carta-mes-n"${activo ? ` style="color:${color}"` : ''}>${porMes[k] || 0}</div>
          <div class="pv-carta-mes-bar"${activo ? ` style="height:${h}px;background:linear-gradient(to top,${color}cc,${color}44)"` : ` style="height:${h}px"`}></div>
          <div class="pv-carta-mes-label">${label}</div>
        </div>`
      }).join('')

      return `<div class="pv-sec pv-cartera-sec">
        <div class="pv-sec-head">
          <div>
            <div class="pv-sec-titulo">Leads acumulados por mes de ingreso</div>
            <div class="pv-sec-sub">Cuántos registros ingresaron cada mes desde el inicio.</div>
          </div>
        </div>

        <div class="pv-carta-evol" style="--mes-count:${mesesGridCount}">${barrasMes}</div>
      </div>`
    }

    // ── Trazabilidad CRM ────────────────────────────────────────────────────────
    // Recibe filasTraza desde RPCs SECURITY DEFINER. NO lee crm_eventos directo.
    // Pasivo mantiene anonimato; activo muestra nombre/propiedad de sus propios leads.
    function renderTrazabilidad(filasTraza, { anonimo = true } = {}) {
      if (!filasTraza || filasTraza.length === 0) return ''

      const NOMBRES_MES_T    = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']

      const fmtMesDesdeFecha = dateStr => {
        if (!dateStr) return '—'
        const d = new Date(dateStr + 'T00:00:00')
        if (isNaN(d.getTime())) return '—'
        return NOMBRES_MES_T[d.getMonth()] + ' ' + d.getFullYear()
      }

      // Separar por fila_tipo — cada sección usa SOLO su tipo correspondiente
      const bloques      = filasTraza.filter(f => f.fila_tipo === 'bloque_estado_actual')
      const movimientos  = filasTraza.filter(f => f.fila_tipo === 'movimiento_registro_anonimo')
      const legacySinFec = filasTraza.filter(f => f.fila_tipo === 'estado_actual_sin_fecha_historica')

      // Paleta de cohortes: color = mes de ingreso (nunca = estado CRM)
      const todosLosKeys = [...new Set(filasTraza.map(f => f.mes_ingreso_key).filter(Boolean))].sort()
      const cohortColorMap = {}
      todosLosKeys.forEach(k => { cohortColorMap[k] = colorCohorteMes(k) })

      const labelDeMesKey = k => {
        if (!k) return '—'
        const [y, m] = k.split('-')
        return NOMBRES_MES_T[parseInt(m, 10) - 1] + ' ' + y
      }

      // ── Bloque: estado actual por cohorte (bloque_estado_actual) ─────────────
      // Columnas = estados CRM con datos; filas = mes de ingreso (cohorte)
      // color visual = cohorte — posición = estado actual
      const EST_CLR = {
        contactado: '#35c6b4', visita: '#f29a5a', oferta: '#3bbf88',
        visita_realizada: '#7fd1c6', cerrado: '#a9dc7a', descartado: '#7b7f88', nueva: '#b39ddb'
      }
      const ETAPAS_ORDEN = [
        { key: 'nueva',      col: 1  },
        { key: 'contactado', col: 2  },
        { key: 'visita',     col: 3  },
        { key: 'visita_realizada', col: 3  },
        { key: 'oferta',     col: 4  },
        { key: 'cerrado',    col: 5  },
        { key: 'descartado', col: 90 }
      ]
      // Solo mostrar etapas con al menos 1 bloque con cantidad > 0
      const etapasConDatos = ETAPAS_ORDEN.filter(e =>
        bloques.some(b => b.estado_publico === e.key && (b.cantidad || 0) > 0)
      )
      // Acumular cantidad por (mes_key, estado_publico)
      const bloqueMap = {}
      bloques.forEach(b => {
        if (!bloqueMap[b.mes_ingreso_key]) bloqueMap[b.mes_ingreso_key] = {}
        const prev = bloqueMap[b.mes_ingreso_key][b.estado_publico] || 0
        bloqueMap[b.mes_ingreso_key][b.estado_publico] = prev + (b.cantidad || 0)
      })

      let bloqueHTML = ''
      if (etapasConDatos.length > 0 && todosLosKeys.length > 0) {
        const headerCols = etapasConDatos.map(e =>
          `<th style="color:${EST_CLR[e.key]};font-size:.58rem;letter-spacing:.1em;text-transform:uppercase;padding:.38rem .6rem;white-space:nowrap;font-weight:700">${esc((bloques.find(b => b.estado_publico === e.key) || {}).estado_label || e.key)}</th>`
        ).join('')
        const filasBloques = todosLosKeys.map(k => {
          const color = cohortColorMap[k]
          const celdas = etapasConDatos.map(e => {
            const n = (bloqueMap[k] || {})[e.key] || 0
            return `<td style="text-align:center;padding:.38rem .6rem">
              ${n > 0
                ? `<span class="pv-traza-bloque" style="background:${color}1e;color:${color};border-color:${color}55">${n}</span>`
                : `<span style="color:rgba(255,255,255,.12)">—</span>`}
            </td>`
          }).join('')
          return `<tr>
            <td style="padding:.38rem .6rem;white-space:nowrap">
              <span class="pv-traza-cohorte-dot" style="background:${color}"></span>
              <span style="color:rgba(255,255,255,.62);font-size:.72rem">${labelDeMesKey(k)}</span>
            </td>
            ${celdas}
          </tr>`
        }).join('')
        bloqueHTML = `
          <div class="pv-traza-sub-titulo">Estado actual por mes de ingreso</div>
          <div style="overflow-x:auto;margin-bottom:1.1rem">
            <table class="pv-traza-tabla">
              <thead><tr>
                <th style="font-size:.58rem;letter-spacing:.1em;text-transform:uppercase;padding:.38rem .6rem;color:rgba(255,255,255,.3);white-space:nowrap">Mes de ingreso</th>
                ${headerCols}
              </tr></thead>
              <tbody>${filasBloques}</tbody>
            </table>
          </div>`
      }

      // ── Timeline: movimiento_registro_anonimo ─────────────────────────────────
      // Agrupar por (mes_ingreso_key + registro_anon_n) → una card por lead
      const timelineMap = {}
      movimientos.forEach(mv => {
        const cardKey = anonimo
          ? (mv.mes_ingreso_key || '') + '|' + (mv.registro_anon_n || 0)
          : (mv.contacto_id || ((mv.mes_ingreso_key || '') + '|' + (mv.registro_anon_n || 0)))
        if (!timelineMap[cardKey]) timelineMap[cardKey] = {
          mes_ingreso_key: mv.mes_ingreso_key,
          registro_anon_n: mv.registro_anon_n,
          contacto_id: mv.contacto_id,
          lead_nombre: mv.lead_nombre,
          lead_propiedad: mv.lead_propiedad,
          eventos: []
        }
        timelineMap[cardKey].eventos.push(mv)
      })
      const cards = Object.values(timelineMap).sort((a, b) => {
        if (b.mes_ingreso_key > a.mes_ingreso_key) return 1
        if (b.mes_ingreso_key < a.mes_ingreso_key) return -1
        return (a.registro_anon_n || 0) - (b.registro_anon_n || 0)
      })
      // Contar cuántos leads hay por mes para saber si agregar número
      const countPorMes = {}
      cards.forEach(c => { countPorMes[c.mes_ingreso_key] = (countPorMes[c.mes_ingreso_key] || 0) + 1 })

      let timelineHTML = ''
      if (cards.length > 0) {
        const cardEls = cards.map(card => {
          const color = cohortColorMap[card.mes_ingreso_key] || COHORT_COLOR_NEUTRAL
          const numLabel = countPorMes[card.mes_ingreso_key] > 1 ? ` (${card.registro_anon_n})` : ''
          const leadTitulo = anonimo
            ? `Lead de ${labelDeMesKey(card.mes_ingreso_key)}${numLabel}`
            : (card.lead_nombre || 'Lead sin nombre')
          const leadSub = anonimo
            ? ''
            : `<div style="font-size:.62rem;color:rgba(255,255,255,.34);margin-top:.18rem;line-height:1.35">${esc(card.lead_propiedad || 'Sin propiedad asociada')} · Ingresó en ${esc(labelDeMesKey(card.mes_ingreso_key))}</div>`
          const eventoEls = card.eventos
            .slice()
            .sort((a, b) => (a.orden_evento || 0) - (b.orden_evento || 0))
            .map(ev => {
              const evColor = EST_CLR[ev.estado_publico] || '#888'
              // Mostrar solo mes — nunca día exacto
              const mesEvLabel = fmtMesDesdeFecha(ev.fecha_evento_publica || ev.mes_evento)
              return `<div class="pv-traza-evento">
                <span class="pv-traza-arrow">→</span>
                <span class="pv-traza-mes-evento">${esc(mesEvLabel)}</span>
                <span class="pv-traza-estado-label" style="color:${evColor}">${esc(ev.estado_label || ev.estado_publico || '')}</span>
              </div>`
            }).join('')
          return `<div class="pv-traza-card" style="border-left-color:${color}">
            <div class="pv-traza-card-head">
              <span class="pv-traza-cohorte-dot" style="background:${color}"></span>
              <span>
                <span class="pv-traza-card-titulo">${esc(leadTitulo)}</span>
                ${leadSub}
              </span>
            </div>
            ${eventoEls}
          </div>`
        }).join('')
        timelineHTML = `
          <div class="pv-traza-sub-titulo" style="margin-top:.75rem">Recorrido comercial</div>
          <div class="pv-traza-cards">${cardEls}</div>`
      } else {
        // Sin movimientos todavía — mensaje claro, no es error
        timelineHTML = `
          <div class="pv-traza-empty">
            <span class="pv-traza-empty-icon">⏳</span>
            <span>Los avances comerciales se mostrarán a medida que el equipo actualice el CRM.</span>
          </div>`
      }

      // ── Legacy sin fecha histórica (estado_actual_sin_fecha_historica) ────────
      // Leads que avanzaron antes de que existiera el historial de eventos
      let legacyHTML = ''
      if (legacySinFec.length > 0) {
        const legacyEls = legacySinFec.map(lf => {
          const color    = cohortColorMap[lf.mes_ingreso_key] || COHORT_COLOR_NEUTRAL
          const estColor = EST_CLR[lf.estado_publico] || '#888'
          return `<div class="pv-traza-legacy-row">
            <span class="pv-traza-cohorte-dot" style="background:${color}"></span>
            <span class="pv-traza-legacy-mes">${labelDeMesKey(lf.mes_ingreso_key)}</span>
            <span class="pv-traza-arrow">·</span>
            <span class="pv-traza-legacy-n" style="color:${estColor}">${lf.cantidad} ${esc(lf.estado_label || lf.estado_publico || '')}</span>
            <span class="pv-traza-legacy-hint">(sin fecha de avance registrada)</span>
          </div>`
        }).join('')
        legacyHTML = `
          <div class="pv-traza-sub-titulo" style="margin-top:.85rem">Estado actual sin fecha histórica</div>
          <div class="pv-traza-legacy-hint-global">Registros que ya tenían un estado avanzado cuando se activó el historial de eventos.</div>
          <div class="pv-traza-legacy">${legacyEls}</div>`
      }

      return `<div class="pv-sec pv-traza-sec">
        <div class="pv-sec-head">
          <div>
            <div class="pv-sec-titulo">${anonimo ? 'Trayectoria comercial de tu canal' : 'Movimientos de tus leads'}</div>
            <div class="pv-sec-sub">${anonimo ? 'Seguimiento anónimo del recorrido CRM de los registros generados desde tu QR.' : 'Trazabilidad en el tiempo de las oportunidades de tus canales — un lead viejo puede avanzar meses después.'}</div>
          </div>
        </div>
        ${bloqueHTML}
        ${timelineHTML}
        ${legacyHTML}
      </div>`
    }

    function renderRecorridoLeadsActivo(filasTraza = []) {
      if (!filasTraza || filasTraza.length === 0) return ''

      const NOMBRES_MES_A    = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC']
      const NOMBRES_MES_CORTO = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
      const EST_COLOR_A = {
        nueva: 'rgba(255,255,255,.5)',
        contactado: '#35c6b4',
        visita: '#f29a5a',
        visita_realizada: '#7fd1c6',
        oferta: '#3bbf88',
        cerrado: '#a9dc7a',
        descartado: '#7b7f88'
      }
      const EST_ORDEN_A = { nueva:1, contactado:2, visita:3, visita_realizada:3.5, oferta:4, cerrado:5, descartado:0 }
      const EST_LABEL_A = {
        nueva:'Sin avance',
        contactado:'Contactado',
        visita:'Visita',
        visita_realizada:'Visita realizada',
        oferta:'Oferta',
        cerrado:'Cerrado',
        descartado:'Descartado'
      }

      const hoy = new Date()
      const yearActual = hoy.getFullYear()
      const currentMesKey = `${yearActual}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
      const bloques = filasTraza.filter(f => f.fila_tipo === 'bloque_estado_actual')
      const movimientos = filasTraza.filter(f =>
        f.fila_tipo === 'movimiento_registro_activo' || f.fila_tipo === 'movimiento_registro_anonimo'
      )

      const keysConDatos = [...new Set(filasTraza.map(f => f.mes_ingreso_key).filter(Boolean))].sort()
      const anioVisible = keysConDatos.length
        ? Number(keysConDatos[keysConDatos.length - 1].split('-')[0])
        : yearActual
      const colorMes = colorCohorteMes

      const fmtMesKey = k => {
        if (!k) return '—'
        const [y, m] = String(k).split('-')
        const mi = parseInt(m, 10) - 1
        return `${NOMBRES_MES_CORTO[mi] || m} ${String(y || '').slice(2)}`
      }
      const fechaObj = v => {
        if (!v) return null
        const d = new Date(v)
        return isNaN(d.getTime()) ? null : d
      }
      const fmtDia = v => {
        const d = fechaObj(v)
        if (!d) return '—'
        return `${String(d.getDate()).padStart(2, '0')} ${NOMBRES_MES_CORTO[d.getMonth()] || ''}`
      }
      const diasDesde = v => {
        const d = fechaObj(v)
        if (!d) return 'sin fecha'
        const base = new Date(hoy); fijarHoraAR(base)
        const target = new Date(d); fijarHoraAR(target)
        const diff = Math.max(0, Math.round((base - target) / 86400000))
        if (diff === 0) return 'hoy'
        if (diff === 1) return 'ayer'
        return `hace ${diff} días`
      }

      const ingresoPorMes = {}
      bloques.forEach(b => {
        if (!b.mes_ingreso_key) return
        ingresoPorMes[b.mes_ingreso_key] = (ingresoPorMes[b.mes_ingreso_key] || 0) + (b.cantidad || 0)
      })
      const totalLeads = Object.values(ingresoPorMes).reduce((s, n) => s + n, 0)
      const sumaEstado = estados => bloques
        .filter(b => estados.includes(b.estado_publico))
        .reduce((s, b) => s + (b.cantidad || 0), 0)
      const porMesEstado = estados => {
        const out = {}
        bloques.forEach(b => {
          if (!estados.includes(b.estado_publico) || !b.mes_ingreso_key) return
          out[b.mes_ingreso_key] = (out[b.mes_ingreso_key] || 0) + (b.cantidad || 0)
        })
        return Object.entries(out).sort(([a], [b]) => a.localeCompare(b))
      }

      const renderStationCards = (entries, maxWidth = 150) => {
        if (!entries.length) return ''
        const gap = entries.length <= 1 ? 0 : Math.min(44, Math.max(26, Math.floor((maxWidth - 34) / Math.max(1, entries.length - 1))))
        const start = -((entries.length - 1) * gap) / 2
        return entries.map(([key, n], idx) => {
          const x = Math.round(start + idx * gap)
          const color = colorMes(key)
          return `<g transform="translate(${x},-42)" color="${color}">
            <use href="#cardChica"/>
            <text x="0" y="-10" text-anchor="middle" fill="#f5f3f0" font-size="13" font-weight="700" font-family="Inter">${n}</text>
          </g>`
        }).join('')
      }

      const mesCells = Array.from({ length: 12 }, (_, i) => {
        const m = i + 1
        const key = `${anioVisible}-${String(m).padStart(2, '0')}`
        const row = Math.floor(i / 4)
        const col = i % 4
        const x = [-69, -23, 23, 69][col]
        const y = [-160, -98, -36][row]
        const n = ingresoPorMes[key] || 0
        const activo = n > 0
        const isCurrent = key === currentMesKey
        const color = activo ? colorMes(key) : 'rgba(255,255,255,.18)'
        const label = NOMBRES_MES_A[i]
        const dash = isCurrent && !activo ? ' stroke-dasharray="4 3"' : ''
        return `<g transform="translate(${x},${y})" color="${color}">
          <rect x="-18" y="-20" width="36" height="40" rx="4" fill="color-mix(in srgb, currentColor ${activo ? 24 : 8}%, transparent)" stroke="currentColor" stroke-width="${activo ? '1.5' : '1'}"${dash}/>
          <rect x="-18" y="-20" width="36" height="40" rx="4" fill="url(#gradTarjeta)" opacity="${activo ? '1' : '.35'}"/>
          <text x="0" y="5" text-anchor="middle" fill="${activo ? '#f5f3f0' : 'rgba(255,255,255,.22)'}" font-size="14" font-weight="700" font-family="Inter">${n}</text>
          <text x="0" y="30" text-anchor="middle" fill="${activo ? 'currentColor' : 'rgba(255,255,255,.22)'}" font-size="7" letter-spacing="1" font-family="Inter">${label}</text>
        </g>`
      }).join('')

      const seguimientoN = sumaEstado(['nueva', 'contactado'])
      const visitaN = sumaEstado(['visita', 'visita_realizada'])
      const ofertaN = sumaEstado(['oferta'])
      const cerradoN = sumaEstado(['cerrado'])
      const agenciaNombre = (() => {
        if (typeof canales !== 'undefined' && canales?.length) {
          const primero = canalesVisiblesPanel()[0]?.nombre || 'Tus canales'
          return canalesVisiblesPanel().length > 1 ? `${primero} +${canalesVisiblesPanel().length - 1}` : primero
        }
        return 'TUS CANALES'
      })()
      const vendidoStroke = cerradoN > 0 ? 'rgba(169,220,122,.75)' : '#6f6b72'
      const vendidoFilter = ''
      const vendidoText = cerradoN > 0 ? 'rgba(169,220,122,.8)' : '#6f6b72'

      const svg = `<svg class="pv-activo-recorrido-svg" viewBox="0 0 1000 360" role="img" aria-label="Recorrido de leads desde la agencia hasta el cierre">
        <defs>
          <linearGradient id="gradEstacionActivo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="rgba(255,255,255,.05)"/><stop offset="100%" stop-color="rgba(255,255,255,.012)"/>
          </linearGradient>
          <linearGradient id="gradTarjeta" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="rgba(255,255,255,.22)"/><stop offset="100%" stop-color="rgba(255,255,255,0)"/>
          </linearGradient>
          <g id="cardChica">
            <rect x="-16" y="-36" width="32" height="42" rx="4" fill="color-mix(in srgb, currentColor 30%, transparent)" stroke="currentColor" stroke-width="1.5"/>
            <rect x="-16" y="-36" width="32" height="42" rx="4" fill="url(#gradTarjeta)"/>
          </g>
          <g id="mesVacio">
            <rect x="-18" y="-20" width="36" height="40" rx="4" fill="rgba(255,255,255,.015)" stroke="rgba(255,255,255,.09)" stroke-width="1" stroke-dasharray="3 3"/>
          </g>
        </defs>
        <rect x="0" y="0" width="1000" height="360" fill="#070709"/>
        <line x1="30" y1="288" x2="970" y2="288" stroke="#2a2a2a" stroke-width="3"/>
        <line x1="42" y1="288" x2="958" y2="288" stroke="#3a3a36" stroke-width="1" stroke-dasharray="9 11"/>
        <g stroke="rgba(255,255,255,.14)" stroke-width="1.6" fill="none">
          <path d="M 268 282 l 6 6 l -6 6"/><path d="M 645 282 l 6 6 l -6 6"/><path d="M 838 282 l 6 6 l -6 6"/>
        </g>
        <g transform="translate(140,272)">
          <rect x="-105" y="-228" width="210" height="228" rx="10" fill="url(#gradEstacionActivo)" stroke="rgba(255,255,255,.16)" stroke-width="1.4"/>
          <text x="0" y="-206" text-anchor="middle" fill="rgba(255,255,255,.75)" font-size="12" font-weight="700" letter-spacing="2.4" font-family="Inter">${esc(agenciaNombre).toUpperCase()}</text>
          <line x1="-80" y1="-195" x2="80" y2="-195" stroke="rgba(255,255,255,.08)" stroke-width="1"/>
          ${mesCells}
          <text x="0" y="42" text-anchor="middle" fill="#8a8f99" font-size="9.5" letter-spacing="1.8" font-family="Inter">TUS LEADS · ${totalLeads.toLocaleString('es-AR')} Y SUMANDO</text>
        </g>
        <g transform="translate(325,272)">
          <image href="../assets/logos/picos-blanco.png" x="-19" y="-92" width="38" height="20.8" opacity=".13" preserveAspectRatio="xMidYMid meet"/>
          <text x="0" y="-64" text-anchor="middle" fill="#8a8f99" font-size="8.5" letter-spacing="2.6" font-family="Inter" opacity=".8">SUR PATAGONIAN</text>
          <line x1="0" y1="0" x2="0" y2="-28" stroke="#35c6b4" stroke-opacity=".5" stroke-width="1.5"/>
          <circle cx="0" cy="-35" r="5.5" fill="none" stroke="#35c6b4" stroke-opacity=".7" stroke-width="1.5"/>
          <circle cx="0" cy="-35" r="2" fill="#35c6b4" opacity=".7"/>
          <text x="0" y="42" text-anchor="middle" fill="#35c6b4" font-size="9" letter-spacing="1.6" font-family="Inter" opacity=".85">PROCESO DE CONTACTO</text>
          <text x="0" y="56" text-anchor="middle" fill="#8a8f99" font-size="8" font-family="Inter" opacity=".7">${seguimientoN.toLocaleString('es-AR')} en seguimiento</text>
        </g>
        <g transform="translate(510,272)">
          <path d="M -100 0 L -100 -124 L 0 -204 L 100 -124 L 100 0 Z" fill="url(#gradEstacionActivo)" stroke="rgba(242,154,90,.4)" stroke-width="1.6"/>
          <text x="0" y="-140" text-anchor="middle" fill="rgba(255,255,255,.55)" font-size="9" letter-spacing="1.8" font-family="Inter">PROPIEDAD EN VENTA</text>
          <line x1="-72" y1="-128" x2="72" y2="-128" stroke="rgba(255,255,255,.07)" stroke-width="1"/>
          ${renderStationCards(porMesEstado(['visita', 'visita_realizada']), 160)}
          <text x="0" y="42" text-anchor="middle" fill="#f29a5a" font-size="9.5" letter-spacing="1.8" font-weight="700" font-family="Inter">VISITA PROGRAMADA · ${visitaN.toLocaleString('es-AR')}</text>
        </g>
        <g transform="translate(735,272)">
          <image href="../assets/logos/picos-blanco.png" x="-19" y="-190" width="38" height="20.8" opacity=".13" preserveAspectRatio="xMidYMid meet"/>
          <text x="0" y="-162" text-anchor="middle" fill="#8a8f99" font-size="8.5" letter-spacing="2.6" font-family="Inter" opacity=".8">SUR PATAGONIAN</text>
          <rect x="-72" y="-152" width="144" height="152" rx="10" fill="url(#gradEstacionActivo)" stroke="rgba(59,191,136,.4)" stroke-width="1.5"/>
          <text x="0" y="-130" text-anchor="middle" fill="rgba(255,255,255,.55)" font-size="9" letter-spacing="1.8" font-family="Inter">OFERTA ENVIADA</text>
          <line x1="-52" y1="-120" x2="52" y2="-120" stroke="rgba(255,255,255,.07)" stroke-width="1"/>
          <g transform="translate(0,-94)">
            <circle r="13" fill="rgba(59,191,136,.1)" stroke="#3bbf88" stroke-opacity=".6" stroke-width="1.4"/>
            <text x="0" y="4.5" text-anchor="middle" fill="#3bbf88" font-size="13" font-weight="700" font-family="Inter">$</text>
          </g>
          ${renderStationCards(porMesEstado(['oferta']), 110)}
          <text x="0" y="42" text-anchor="middle" fill="#3bbf88" font-size="9.5" letter-spacing="1.8" font-weight="700" font-family="Inter">OFERTA · ${ofertaN.toLocaleString('es-AR')}</text>
        </g>
        <g transform="translate(918,272)">
          <path d="M -55 0 L -55 -104 L 0 -164 L 55 -104 L 55 0 Z" fill="url(#gradEstacionActivo)" stroke="${vendidoStroke}" stroke-width="1.8" style="${vendidoFilter}"/>
          <text x="0" y="-174" text-anchor="middle" fill="${vendidoText}" font-size="9" letter-spacing="1.8" font-family="Inter">PROPIEDAD VENDIDA</text>
          ${renderStationCards(porMesEstado(['cerrado']), 80)}
          <text x="0" y="42" text-anchor="middle" fill="#a9dc7a" font-size="9.5" letter-spacing="1.8" font-weight="700" font-family="Inter">CERRADO · ${cerradoN.toLocaleString('es-AR')}</text>
        </g>
      </svg>`

      const movimientosPorLead = {}
      movimientos.forEach(mv => {
        const key = mv.contacto_id || `${mv.mes_ingreso_key || ''}|${mv.registro_anon_n || 0}`
        if (!movimientosPorLead[key]) movimientosPorLead[key] = {
          mes_ingreso_key: mv.mes_ingreso_key,
          registro_anon_n: mv.registro_anon_n,
          contacto_id: mv.contacto_id,
          lead_nombre: mv.lead_nombre,
          lead_propiedad: mv.lead_propiedad,
          eventos: []
        }
        movimientosPorLead[key].eventos.push(mv)
      })
      const leadRowsCompletas = Object.values(movimientosPorLead)
        .map(card => {
          const eventos = card.eventos.slice().sort((a, b) => {
            const da = fechaObj(a.fecha_evento || a.fecha_evento_publica)?.getTime() || 0
            const db = fechaObj(b.fecha_evento || b.fecha_evento_publica)?.getTime() || 0
            if (da !== db) return da - db
            return (a.orden_evento || 0) - (b.orden_evento || 0)
          })
          const ultimo = eventos[eventos.length - 1]
          const fechaUltima = ultimo?.fecha_evento || ultimo?.fecha_evento_publica
          return { ...card, eventos, fechaUltima }
        })
        .sort((a, b) => (fechaObj(b.fechaUltima)?.getTime() || 0) - (fechaObj(a.fechaUltima)?.getTime() || 0))
      const limiteRegistro = 30
      const leadRows = leadRowsCompletas.slice(0, limiteRegistro)

      const registroHtml = leadRows.length ? leadRows.map(card => {
        const color = colorMes(card.mes_ingreso_key)
        const nombre = card.lead_nombre || 'Lead sin nombre'
        const propiedad = card.lead_propiedad || 'Sin propiedad asociada'
        let estadoPrevioOrden = 1
        const nodos = [
          `<div class="pv-activo-tl-nodo">
            <span class="pv-activo-tl-estado" style="color:rgba(255,255,255,.5)">Ingresó</span>
            <span class="pv-activo-tl-fecha">${esc(fmtMesKey(card.mes_ingreso_key))}</span>
          </div>`
        ]
        card.eventos.forEach((ev, idx) => {
          const estado = ev.estado_publico || ev.estado_nuevo || 'nueva'
          const orden = EST_ORDEN_A[estado] ?? estadoPrevioOrden
          const retro = orden < estadoPrevioOrden
          estadoPrevioOrden = orden
          const isLast = idx === card.eventos.length - 1
          const label = retro && (estado === 'nueva' || estado === 'contactado')
            ? 'Volvió a seguimiento'
            : (ev.estado_label || EST_LABEL_A[estado] || estado)
          const colorEstado = retro ? 'rgba(255,255,255,.45)' : (EST_COLOR_A[estado] || '#888')
          nodos.push(`<div class="pv-activo-tl-nodo${retro ? ' retro' : ''}${isLast ? ' ultimo' : ''}">
            <span class="pv-activo-tl-estado" style="color:${colorEstado}">${esc(label)}</span>
            <span class="pv-activo-tl-fecha">${esc(fmtDia(ev.fecha_evento || ev.fecha_evento_publica))}</span>
          </div>`)
        })
        const timeline = nodos.map((n, i) => i === 0 ? n : `<span class="pv-activo-tl-linea"></span>${n}`).join('')
        return `<div class="pv-activo-lead">
          <div>
            <span class="pv-activo-chip-mes" style="color:${color}">Lead de ${esc(fmtMesKey(card.mes_ingreso_key))}</span>
            <div class="pv-activo-lead-nombre">${esc(nombre)}</div>
            <div class="pv-activo-lead-prop">${esc(propiedad)}</div>
          </div>
          <div class="pv-activo-timeline">${timeline}</div>
          <div class="pv-activo-mov-reciente">se movió ${esc(diasDesde(card.fechaUltima))}</div>
        </div>`
      }).join('') : `<div class="pv-activo-empty">Sin movimientos en el período.</div>`

      return `<div class="pv-sec pv-activo-recorrido-sec">
        <div class="pv-sec-head">
          <div>
            <div class="pv-sec-titulo">El recorrido de tus leads · histórico acumulado</div>
            <div class="pv-sec-sub">Cada color es un mes de ingreso. El número dice cuántos leads de ese mes están en esa etapa, independientemente del filtro superior.</div>
          </div>
          <span class="pv-activo-hoy-ancla">HOY · ${fmtDia(hoy.toISOString())}</span>
        </div>
        ${svg}
      </div>
      <div class="pv-sec pv-activo-registro-sec">
        <div class="pv-sec-head">
          <div>
            <div class="pv-sec-titulo">Registro de movimientos · histórico acumulado</div>
            <div class="pv-sec-sub">El detalle de cada tarjeta del gráfico — quién es, qué propiedad y su camino con fechas, independientemente del filtro superior.</div>
          </div>
        </div>
        <div class="pv-activo-registro">${registroHtml}</div>
        ${leadRowsCompletas.length > limiteRegistro ? `<div class="pv-sec-sub" style="margin-top:.55rem">Mostrando los ${limiteRegistro.toLocaleString('es-AR')} movimientos más recientes de ${leadRowsCompletas.length.toLocaleString('es-AR')}.</div>` : ''}
      </div>`
    }

    function renderEstadosConsultasPasivo(contactos) {
      const personasMap = new Map()
      ;(Array.isArray(contactos) ? contactos : []).forEach((c, index) => {
        const clave = obtenerClavePersonaRecorrido(c, index)
        const estado = normalizarEstadoRecorrido(c?.estado)
        const actual = personasMap.get(clave)
        if (!actual || (REC_ESTADO_ORDEN[estado] ?? 0) > (REC_ESTADO_ORDEN[actual] ?? 0)) {
          personasMap.set(clave, estado)
        }
      })
      const estadosPersona = [...personasMap.values()].filter(estado => estado !== 'descartado')
      const cuenta = estado => estadosPersona.filter(e => e === estado).length
      const total = estadosPersona.length
      const items = [
        { n: total, label: 'Total', color: '#cdd2da' },
        { n: cuenta('visita') + cuenta('visita_realizada'), label: 'En visita', color: '#f29a5a' },
        { n: cuenta('oferta'), label: 'Oferta', color: '#3bbf88' },
        { n: cuenta('cerrado'), label: 'Cerrado', color: '#a9dc7a' },
      ]
      return `<div class="pv-estado-simple-grid">
        ${items.map(i => `<div class="pv-estado-simple" style="--sc:${i.color}"><span>${i.n.toLocaleString('es-AR')}</span><small>${esc(i.label)}</small></div>`).join('')}
      </div>`
    }

    function renderDetallePasivo(contactos, filasTraza) {
      return `
        <details class="pv-detalle">
          <summary class="pv-detalle-summary">Ver el recorrido de cada consulta <span>Leads acumulados por mes y su recorrido</span></summary>
          <div class="pv-detalle-body">
            ${renderCarteraAcumulada(contactos)}
            ${renderTrazabilidad(filasTraza, { anonimo: true })}
          </div>
        </details>`
    }

    // Chips de origen de las consultas: mismo período que el gráfico que tienen encima.
    function chipsOrigenPasivoHtml(contactos, desde, hasta) {
      const ini = new Date(desde); fijarHoraAR(ini)
      const fin = new Date(hasta); fijarHoraAR(fin, 23,59,59,999)
      const delPeriodo = contactos.filter(c => { const d = new Date(c.created_at); return d >= ini && d <= fin })
      const total = via => delPeriodo.filter(c => clasificarVia(c) === via).length
      const qrTotal = total('qr'), linkTotal = total('link'), directoTotal = total('directo'), sinViaTotal = total('sin_via'), manualTotal = total('manual')
      return `
            <span class="pv-origin-chip" style="--oc:#50c878"><span class="dot"></span>QR físico · ${qrTotal.toLocaleString('es-AR')}</span>
            <span class="pv-origin-chip" style="--oc:#6495ed"><span class="dot"></span>Enlace digital · ${linkTotal.toLocaleString('es-AR')}</span>
            ${directoTotal > 0 ? `<span class="pv-origin-chip" style="--oc:rgba(245,243,240,.55)"><span class="dot"></span>Directo · ${directoTotal.toLocaleString('es-AR')}</span>` : ''}
            ${sinViaTotal > 0 ? `<span class="pv-origin-chip" style="--oc:#8a8a82"><span class="dot"></span>Sin vía · ${sinViaTotal.toLocaleString('es-AR')}</span>` : ''}
            ${manualTotal > 0 ? `<span class="pv-origin-chip" style="--oc:rgba(245,243,240,.55)"><span class="dot"></span>Manual · ${manualTotal.toLocaleString('es-AR')}</span>` : ''}
          `
    }
    function actualizarChipsOrigenPasivo(contactos, desde, hasta) {
      const host = document.getElementById('pvOrigenChips')
      if (host) host.innerHTML = chipsOrigenPasivoHtml(contactos, desde, hasta)
    }

    function renderPasivo(contactos, filasTraza = [], canal = null) {
      // Período inicial = botón activo «7 días»; pvSetPeriodo lo actualiza al cambiar.
      const hastaChips = new Date()
      const desdeChips = new Date(hastaChips.getTime() - 6 * 86400000)

      return `
        <div class="pv-sec">
          <div class="pv-sec-head pv-actividad-head">
            <div class="pv-periodo-bar-chart">
              <button class="pv-flt-btn" data-dias="hoy" onclick="pvSetPeriodo(this)">Hoy</button>
              <button class="pv-flt-btn activo" data-dias="7" onclick="pvSetPeriodo(this)">7 días</button>
              <button class="pv-flt-btn" data-dias="30" onclick="pvSetPeriodo(this)">30 días</button>
              <button class="pv-flt-btn" data-dias="custom" onclick="pvSetPeriodo(this)">Personalizado</button>
            </div>
            <div class="pv-actividad-copy">
              <div class="pv-sec-titulo">Actividad en el tiempo</div>
              <div class="pv-sec-sub">Clics y consultas reales generadas por tu QR y enlace.</div>
            </div>
          </div>
          <div class="pv-flt-custom" id="pvFltCustom" style="display:none;">
            <label>Desde<input type="date" id="pvEvolDesde" class="pv-fecha-input"></label>
            <label>Hasta<input type="date" id="pvEvolHasta" class="pv-fecha-input"></label>
            <button class="pv-aplicar" onclick="pvAplicarFechas()">Aplicar</button>
          </div>
          <div id="pvLiveBar4" class="pv-live-bar">
            <div class="pv-live-left">
              <span class="pv-live-dot"></span>
              <span class="pv-live-tag" id="pvLiveTag">En vivo · minuto a minuto</span>
            </div>
            <div class="pv-live-right">
              <div class="pv-live-stat">
                <div class="pv-live-stat-n blue" id="pvLiveScans4">0</div>
                <div class="pv-live-stat-l" id="pvLiveScansL">Hoy · clics</div>
              </div>
              <div class="pv-live-stat">
                <div class="pv-live-stat-n gold" id="pvLiveConsultas4">0</div>
                <div class="pv-live-stat-l" id="pvLiveConsultasL">Hoy · consultas</div>
              </div>
            </div>
          </div>
          <div class="pv-live-wrap"><canvas id="pvChartEvol4"></canvas></div>
          <div class="pv-chart-origin-chips" id="pvOrigenChips">${chipsOrigenPasivoHtml(contactos, desdeChips, hastaChips)}</div>
        </div>

        <div class="pv-sec">
          <div class="pv-sec-head">
            <div>
              <div class="pv-sec-titulo">Movimiento de las consultas</div>
              <div class="pv-sec-sub">Cómo avanzan las consultas generadas por tu canal.</div>
            </div>
          </div>
          ${RECORRIDO_ENABLED ? renderRecorridoSeguro(contactos, canal, filasTraza) : ''}
          ${renderEstadosConsultasPasivo(contactos)}
        </div>

        ${renderDetallePasivo(contactos, filasTraza)}

        <div class="pv-sec">
          <div class="pv-sec-head"><div><div class="pv-sec-titulo">Actividad reciente</div><div class="pv-sec-sub">Últimos movimientos registrados.</div></div></div>
          ${renderActividadReciente(contactos, 5)}
        </div>`
    }

    function datosEvolucionPasivo(contactos, desde, hasta) {
      const inicio = new Date(desde)
      fijarHoraAR(inicio)
      const fin = new Date(hasta)
      fijarHoraAR(fin, 23,59,59,999)
      const dias = Math.max(1, Math.ceil((fin - inicio) / 86400000))
      const bloqueDias = dias <= 180 ? 1 : 7
      const labelsEvol = [], dataScans = [], dataConsultas = []

      for (let cursor = new Date(inicio); cursor <= fin; cursor = new Date(cursor.getTime() + bloqueDias * 86400000)) {
        const bloqueIni = new Date(cursor)
        const bloqueFin = new Date(Math.min(fin.getTime() + 1, bloqueIni.getTime() + bloqueDias * 86400000))
        labelsEvol.push(bloqueIni.toLocaleDateString('es-AR', { day:'2-digit', month:'2-digit', timeZone:TZ_AR }))
        dataScans.push(visitas.filter(v => { if (!esEntrada(v)) return false; const d = new Date(v.created_at); return d >= bloqueIni && d < bloqueFin }).length)
        dataConsultas.push(contactos.filter(c => { if (!esConsultaAtribuida(c)) return false; const d = new Date(c.created_at); return d >= bloqueIni && d < bloqueFin }).length)
      }
      return { labelsEvol, dataScans, dataConsultas }
    }

    // datosEvolucionActivo — igual que datosEvolucionPasivo pero con bloqueDias del panel activo:
    // ≤180d → 1 punto por día, >180d → 7d
    // NO modificar datosEvolucionPasivo para no afectar panel pasivo.
    function datosEvolucionActivo(contactos, desde, hasta) {
      const inicio = new Date(desde)
      fijarHoraAR(inicio)
      const fin = new Date(hasta)
      fijarHoraAR(fin, 23,59,59,999)
      const dias = Math.max(1, Math.ceil((fin - inicio) / 86400000))
      const bloqueDias = dias <= 180 ? 1 : 7
      const labelsEvol = [], dataScans = [], dataConsultas = []
      for (let cursor = new Date(inicio); cursor <= fin; cursor = new Date(cursor.getTime() + bloqueDias * 86400000)) {
        const bloqueIni = new Date(cursor)
        const bloqueFin = new Date(Math.min(fin.getTime() + 1, bloqueIni.getTime() + bloqueDias * 86400000))
        labelsEvol.push(bloqueIni.toLocaleDateString('es-AR', { day:'2-digit', month:'2-digit', timeZone:TZ_AR }))
        dataScans.push(visitas.filter(v => { if (!esEntrada(v)) return false; const d = new Date(v.created_at); return d >= bloqueIni && d < bloqueFin }).length)
        dataConsultas.push(contactos.filter(c => { if (!esConsultaAtribuida(c)) return false; const d = new Date(c.created_at); return d >= bloqueIni && d < bloqueFin }).length)
      }
      return { labelsEvol, dataScans, dataConsultas }
    }

    function pvGrad(ctx, rgb, alto = .45) {
      const h = ctx.canvas.height || 260
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0,   rgb.replace('rgb','rgba').replace(')',`, ${alto})`))
      g.addColorStop(0.6, rgb.replace('rgb','rgba').replace(')',`, ${+(alto * .22).toFixed(2)})`))
      g.addColorStop(1,   rgb.replace('rgb','rgba').replace(')',', 0)'))
      return g
    }

    // ── Leyenda interactiva del gráfico principal (modo multi-slot) ──
    // Total y Consultas siempre visibles (locked). Cada propiedad se oculta/muestra con click.
    function renderLeyendaMultiSlot() {
      const host = document.getElementById('pvLegendHost')
      if (!host) return
      const chips = []
      // Total de interacciones (locked)
      chips.push(`<div class="pv-legend-chip locked" title="Siempre visible">
        <span class="pv-legend-dot" style="background:#7aaeff;color:#7aaeff;box-shadow:none"></span>
        <span class="pv-legend-name">Total interacciones</span>
      </div>`)
      // Consultas (locked)
      chips.push(`<div class="pv-legend-chip locked" title="Siempre visible">
        <span class="pv-legend-dot" style="background:#e8c96a;color:#e8c96a;box-shadow:none"></span>
        <span class="pv-legend-name">Consultas</span>
      </div>`)
      unidadesGrafico().forEach(unidad => {
        const off = window._pvSlotHidden[unidad.key] === true ? ' off' : ''
        chips.push(`<button type="button" class="pv-legend-chip${off}" data-series-key="${esc(unidad.key)}" aria-pressed="${off ? 'false' : 'true'}" title="Mostrar u ocultar ${esc(unidad.nombre)}">
          <span class="pv-legend-dot" style="background:${unidad.color};color:${unidad.color};box-shadow:none"></span>
          <span class="pv-legend-name">${esc(unidad.nombre)}</span>
        </button>`)
      })
      host.innerHTML = `<div class="pv-legend">${chips.join('')}</div>`
      host.querySelectorAll('.pv-legend-chip[data-series-key]').forEach(chip => {
        const alternar = () => {
          const key = chip.dataset.seriesKey
          window._pvSlotHidden[key] = !(window._pvSlotHidden[key] === true)
          // Re-render solo el chart sin recalcular datos
          if (_pvChart4) {
            _pvChart4.data.datasets.forEach(ds => {
              if (ds._seriesKey === key) ds.hidden = window._pvSlotHidden[key] === true
            })
            _pvChart4.update('none')
          }
          chip.classList.toggle('off')
          chip.setAttribute('aria-pressed', window._pvSlotHidden[key] === true ? 'false' : 'true')
        }
        chip.addEventListener('click', alternar)
        chip.addEventListener('keydown', ev => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); alternar() }
        })
      })
    }

    function renderGraficoPasivo(contactos, dias, desdeCustom = null, hastaCustom = null, opciones = {}) {
      if (typeof Chart === 'undefined') return

      const unidades = unidadesGrafico()
      const multiSlot = opciones.multiSlot === true && unidades.length >= 2
      const modoHoy = dias === 0 && !desdeCustom
      const fechaHasta = opciones.hasta ? new Date(opciones.hasta) : new Date()

      // ── Cleanup ──
      if (_pvChart4) { _pvChart4.destroy(); _pvChart4 = null }
      if (_pvLiveRAF) { cancelAnimationFrame(_pvLiveRAF); _pvLiveRAF = null }

      const ctx4 = document.getElementById('pvChartEvol4')?.getContext('2d')
      if (!ctx4) return

      const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = typeof v === 'number' ? v.toLocaleString('es-AR') : v }

      // ── Visibilidad de slots en el gráfico (persiste entre renders) ──
      // El total SIEMPRE visible. Cada slot es togglable desde la leyenda.
      if (typeof window._pvSlotHidden !== 'object' || window._pvSlotHidden === null) window._pvSlotHidden = {}

      // ── Estilos comunes Z-Code ──
      const tooltipBase = {
        backgroundColor:'rgba(18,18,21,.96)', borderColor:'rgba(255,255,255,.12)', borderWidth:1,
        titleColor:'#fff', bodyColor:'rgba(255,255,255,.76)',
        titleFont:{size:12,weight:'600'}, bodyFont:{size:12},
        displayColors:true, usePointStyle:true, padding:12, cornerRadius:10, caretSize:6
      }
      const legendBase = {
        position:'top', align:'end',
        labels:{ color:'rgba(255,255,255,.7)', usePointStyle:true, pointStyle:'circle', boxWidth:7, boxHeight:7, padding:16, font:{size:11,weight:'500',family:'Inter'} }
      }
      const scalesBase = {
        x:{ offset:true, border:{display:false}, grid:{display:false},
            ticks:{color:'rgba(255,255,255,.4)', maxRotation:0, autoSkip:true, maxTicksLimit:10, padding:10, font:{size:10,family:'Inter'}} },
        y:{ beginAtZero:true, grace:'8%', border:{display:false},
            grid:{color:'rgba(255,255,255,.05)', drawTicks:false},
            ticks:{color:'rgba(255,255,255,.35)', precision:0, padding:10, font:{size:10,family:'Inter'}, callback:(v) => Number(v).toLocaleString('es-AR')} }
      }
      const gradAzul = (c) => { const {ctx:cc,chartArea}=c.chart; if(!chartArea) return 'rgba(122,174,255,.32)'; const g=cc.createLinearGradient(0,chartArea.top,0,chartArea.bottom); g.addColorStop(0,'rgba(122,174,255,.72)'); g.addColorStop(0.45,'rgba(122,174,255,.34)'); g.addColorStop(1,'rgba(122,174,255,0)'); return g }
      // datasetsBase ahora recibe también el array de líneas por propiedad (opcional)
      const datasetsBase = (lblsData, slotLines = []) => {
        const base = [
          {
            label:'Interacciones', data:lblsData[0], order:2,
            borderColor:'#7aaeff', borderWidth: multiSlot ? 2 : 1.8, tension:0.4, fill: true,
            cubicInterpolationMode:'monotone',
            backgroundColor: gradAzul,
            pointRadius:0, pointHoverRadius:6,
            pointHoverBackgroundColor:'#7aaeff', pointHoverBorderColor:'#fff', pointHoverBorderWidth:2
          },
          {
            label:'Consultas', data:lblsData[1], order:1,
            borderColor:'#e8c96a', borderWidth: 1.6, tension:0.4, fill:false,
            cubicInterpolationMode:'monotone', spanGaps:true,
            pointRadius:0, pointHoverRadius:7,
            pointBackgroundColor:'#0c0c0e', pointBorderColor:'#e8c96a', pointBorderWidth:2,
            pointHoverBackgroundColor:'#e8c96a', pointHoverBorderColor:'#fff4c4', pointHoverBorderWidth:3
          }
        ]
        if (multiSlot) {
          base[0].label = 'Total de interacciones'
          slotLines.forEach((ln, i) => {
            base.push({
              label: ln.nombre, _seriesKey: ln.key, data: ln.data, order: 10 + i,
              borderColor: ln.color, borderWidth: 1.4, tension: 0.4, fill: false,
              cubicInterpolationMode: 'monotone', spanGaps: true,
              pointRadius: 0, pointHoverRadius: 4,
              pointHoverBackgroundColor: ln.color, pointHoverBorderColor: '#fff', pointHoverBorderWidth: 1.5,
              hidden: window._pvSlotHidden[ln.key] === true
            })
          })
        }
        return base
      }

      // ── MODO HOY: actividad real por ventana de 15 minutos (sube y baja) ──
      if (modoHoy) {
        const tagEl = document.getElementById('pvLiveTag')
        const scansLEl = document.getElementById('pvLiveScansL')
        const consultasLEl = document.getElementById('pvLiveConsultasL')
        if (tagEl) tagEl.textContent = 'En vivo · actividad del día'
        if (scansLEl) scansLEl.textContent = 'Hoy · clics'
        if (consultasLEl) consultasLEl.textContent = 'Hoy · consultas'

        const VENTANA = 15 // minutos por bucket
        const hoyB0 = new Date(fechaHasta); fijarHoraAR(hoyB0)
        const ahoraMin = fechaHasta
        const minutosDelDia = minutoDelDiaAR(ahoraMin) + 1
        actualizarChipsOrigenPasivo(contactos, hoyB0, ahoraMin)
        const numBuckets = Math.ceil(minutosDelDia / VENTANA)

        const bucketScans = new Array(numBuckets).fill(0)
        const bucketCons  = new Array(numBuckets).fill(0)
        const inHoy = (iso) => { const d=new Date(iso); return d>=hoyB0&&d<=ahoraMin }
        visitas.forEach(v => {
          if (!esEntrada(v)) return
          if (!inHoy(v.created_at)) return
          const m=minutoDelDiaAR(v.created_at)
          const b=Math.floor(m/VENTANA); if(b<numBuckets) bucketScans[b]++
        })
        contactos.forEach(c => {
          if (!esConsultaAtribuida(c)) return
          if (!inHoy(c.created_at)) return
          const m=minutoDelDiaAR(c.created_at)
          const b=Math.floor(m/VENTANA); if(b<numBuckets) bucketCons[b]++
        })

        const lbls = Array.from({length:numBuckets}, (_,i) => {
          const m = i * VENTANA
          const hh=String(Math.floor(m/60)).padStart(2,'0'), mm=String(m%60).padStart(2,'0')
          return (i * VENTANA) % 360 === 0 ? `${hh}:00` : ''
        })

        // Líneas individuales por negocio (pasivo) o propiedad (activo).
        // Las series en cero se conservan para que la leyenda no cambie al cambiar período.
        const slotLinesHoy = []
        if (multiSlot) {
          unidades.forEach(unidad => {
            const visCom = visitas.filter(v => esEntrada(v) && unidad.codigos.has(v.canal_ref) && inHoy(v.created_at))
            const arr = new Array(numBuckets).fill(0)
            visCom.forEach(v => { const m=minutoDelDiaAR(v.created_at); const b=Math.floor(m/VENTANA); if(b<numBuckets) arr[b]++ })
            slotLinesHoy.push({ key: unidad.key, codigo: unidad.codigo, nombre: unidad.nombre, color: unidad.color, data: arr })
          })
        }

        const _dsHoy = datasetsBase([bucketScans, bucketCons], slotLinesHoy)
        _dsHoy[1].pointRadius = bucketCons.map(v => v > 0 ? 6 : 0)
        _dsHoy[1].pointBackgroundColor = '#e8c96a'
        _pvChart4 = new Chart(ctx4, {
          type:'line',
          data:{ labels:lbls, datasets:_dsHoy },
          plugins:[
            {
              id:'pvLivePulse4',
              afterDatasetsDraw(chart) {
                const {ctx:c,data}=chart
                const t=(Date.now()%1600)/1600
                const pulse=(1-t)*14, alpha=(1-t)*0.55
                const drawPulse=(di,color)=>{
                  const meta=chart.getDatasetMeta(di)
                  const valores=chart.data.datasets[di]?.data||[]
                  let lastIdx=-1
                  for(let i=valores.length-1;i>=0;i--){ if(Number(valores[i])>0){ lastIdx=i; break } }
                  if(lastIdx<0||!meta?.data?.length) return
                  const pt=meta.data[lastIdx]; if(!pt) return
                  c.save()
                  c.beginPath(); c.arc(pt.x,pt.y,pulse,0,Math.PI*2)
                  c.strokeStyle=color.replace('ALPHA',alpha.toFixed(3)); c.lineWidth=1.5; c.stroke()
                  c.beginPath(); c.arc(pt.x,pt.y,4,0,Math.PI*2)
                  c.fillStyle=color.replace('ALPHA','1'); c.fill()
                  c.restore()
                }
                drawPulse(0,'rgba(122,174,255,ALPHA)')
                drawPulse(1,'rgba(232,201,106,ALPHA)')
              }
            },
          ],
          options:{
            responsive:true, maintainAspectRatio:false,
            animation:{duration:900,easing:'easeOutQuart'},
            interaction:{mode:'index',intersect:false},
            layout:{padding:{top:14,right:16,bottom:2,left:2}},
            plugins:{
              legend: multiSlot ? {display:false} : legendBase,
              tooltip:{
                ...tooltipBase,
                filter: item => item.datasetIndex === 0 || Number(item.raw) > 0,
                callbacks:{
                  title(items){ const i=items[0]?.dataIndex||0; const m=i*VENTANA; const hh=String(Math.floor(m/60)).padStart(2,'0'); const mm=String(m%60).padStart(2,'0'); return `${hh}:${mm} – ${hh}:${String(m%60+VENTANA-1).padStart(2,'0')}` },
                  label(ctx){ return ` ${ctx.dataset.label}: ${Number(ctx.raw||0).toLocaleString('es-AR')}` }
                }
              }
            },
            scales:{
              x:{...scalesBase.x, ticks:{...scalesBase.x.ticks, autoSkip:false, callback:(_,i)=>lbls[i]||''}},
              y:scalesBase.y
            }
          }
        })

        // Contadores en vivo
        const refrescarContadores = () => {
          setText('pvLiveScans4', visitas.filter(v=>esEntrada(v)&&new Date(v.created_at)>=hoyB0&&new Date(v.created_at)<=fechaHasta).length)
          setText('pvLiveConsultas4', contactos.filter(c=>esConsultaAtribuida(c)&&new Date(c.created_at)>=hoyB0&&new Date(c.created_at)<=fechaHasta).length)
        }
        refrescarContadores()

        // RAF loop para el pulso
        const loopLive = () => { if(_pvChart4&&_pvChart4.canvas){_pvChart4.draw();_pvLiveRAF=requestAnimationFrame(loopLive)}else{_pvLiveRAF=null} }
        setTimeout(() => { if(_pvChart4&&!_pvLiveRAF) loopLive() }, 950)

      } else {
        // ── MODO PERÍODO: diario acumulado ───────────────────────────────
        const hasta = opciones.hasta ? new Date(opciones.hasta) : hastaCustom ? fechaInputAR(hastaCustom, '23:59:59') : fechaHasta
        const desde = opciones.desde ? new Date(opciones.desde) : desdeCustom ? fechaInputAR(desdeCustom) : new Date(hasta.getTime()-(dias-1)*86400000)
        if (!opciones.desde && !desdeCustom) fijarHoraAR(desde)
        actualizarChipsOrigenPasivo(contactos, desde, hasta)
        const { labelsEvol, dataScans, dataConsultas } = (esPasivo ? datosEvolucionPasivo : datosEvolucionActivo)(contactos, desde, hasta)

        // Líneas individuales con los mismos buckets que el total.
        const slotLinesPeriodo = []
        if (multiSlot) {
          const _ini = new Date(desde); fijarHoraAR(_ini)
          const _fin = new Date(hasta);  fijarHoraAR(_fin, 23,59,59,999)
          const _dias = Math.max(1, Math.ceil((_fin - _ini) / 86400000))
          const bloqueDias = _dias <= 180 ? 1 : 7
          const _buckets = []
          for (let _c = new Date(_ini); _c <= _fin; _c = new Date(_c.getTime() + bloqueDias * 86400000)) {
            const bIni = new Date(_c)
            const bFin = new Date(Math.min(_fin.getTime() + 1, bIni.getTime() + bloqueDias * 86400000))
            _buckets.push({ bIni, bFin })
          }
          unidades.forEach(unidad => {
            const visCom = visitas.filter(v => esEntrada(v) && unidad.codigos.has(v.canal_ref))
            const arr = _buckets.map(({ bIni, bFin }) =>
              visCom.filter(v => { const d = new Date(v.created_at); return d >= bIni && d < bFin }).length
            )
            slotLinesPeriodo.push({ key: unidad.key, codigo: unidad.codigo, nombre: unidad.nombre, color: unidad.color, data: arr })
          })
        }

        const tagEl = document.getElementById('pvLiveTag')
        const scansLEl = document.getElementById('pvLiveScansL')
        const consultasLEl = document.getElementById('pvLiveConsultasL')
        if (tagEl) tagEl.textContent = desdeCustom ? `${desdeCustom.replace(/-/g,'/')} → ${hastaCustom.replace(/-/g,'/')}` : `Últimos ${dias} días`
        if (scansLEl) scansLEl.textContent = 'período · interacciones'
        if (consultasLEl) consultasLEl.textContent = 'período · consultas'
        setText('pvLiveScans4', dataScans.reduce((s,v)=>s+v,0))
        setText('pvLiveConsultas4', dataConsultas.reduce((s,v)=>s+v,0))

        const _dsPer = datasetsBase([dataScans, dataConsultas], slotLinesPeriodo)
        _dsPer[1].pointRadius = dataConsultas.map(v => v > 0 ? 6 : 0)
        _dsPer[1].pointBackgroundColor = '#e8c96a'
        _pvChart4 = new Chart(ctx4, {
          type:'line',
          data:{ labels:labelsEvol, datasets:_dsPer },
          plugins:[],
          options:{
            responsive:true, maintainAspectRatio:false,
            animation:{duration:900,easing:'easeOutQuart'},
            interaction:{mode:'index',intersect:false},
            layout:{padding:{top:14,right:16,bottom:2,left:2}},
            plugins:{
              legend: multiSlot ? {display:false} : legendBase,
              tooltip:{
                ...tooltipBase,
                filter: item => item.datasetIndex === 0 || Number(item.raw) > 0,
                callbacks:{ label(ctx){ return ` ${ctx.dataset.label}: ${Number(ctx.raw||0).toLocaleString('es-AR')}` } }
              }
            },
            scales:scalesBase
          }
        })
      }

      // ── Leyenda interactiva (solo modo multi-slot) ──
      if (multiSlot) renderLeyendaMultiSlot()
      else { const host=document.getElementById('pvLegendHost'); if(host) host.innerHTML='' }
    }


    // El modo multi-slot aplica solo al canal activo (cuando hay slots asignados)
    const _modoMultiSlot = () => unidadesGrafico().length >= 2

    // ── ETAPA 2: Actualizar KPI superiores según el período seleccionado ──
    function actualizarKpisActivo(desde, hasta) {
      const d0 = new Date(desde); fijarHoraAR(d0)
      const d1 = new Date(hasta); fijarHoraAR(d1, 23,59,59,999)

      const vDigitalP = visitas.filter(v => { if (!esEntrada(v)) return false; const d=new Date(v.created_at); return d>=d0 && d<=d1 }).length
      const qrP = visitas.filter(v  => { const d=new Date(v.created_at);  return d>=d0 && d<=d1 && clasificarVia(v)==='qr' }).length
      const cWebP = contactos.filter(c => { const d=new Date(c.created_at); return d>=d0 && d<=d1 && esConsultaAtribuida(c) }).length
      const cManualP = contactos.filter(c => { const d=new Date(c.created_at); return d>=d0 && d<=d1 && clasificarVia(c)==='manual' }).length
      const cDirectaP = contactos.filter(c => { const d=new Date(c.created_at); return d>=d0 && d<=d1 && clasificarVia(c)==='directo' }).length
      const cSinViaP = contactos.filter(c => { const d=new Date(c.created_at); return d>=d0 && d<=d1 && clasificarVia(c)==='sin_via' }).length
      const conv = vDigitalP > 0 ? Number((cWebP / vDigitalP * 100).toFixed(1)) : null
      const oportunidadesAbiertas = contactos.filter(esOportunidadAbierta).length

      const setEl   = (id, v) => { const el=document.getElementById(id); if(el) el.textContent=v }
      const clearEl = (id)    => { const el=document.getElementById(id); if(el) el.innerHTML='' }

      setEl('pvKpi1N',   vDigitalP.toLocaleString('es-AR'))
      setEl('pvKpi1Sub', 'Entradas por QR o enlace en el período.')
      setEl('pvKpi2N',   qrP.toLocaleString('es-AR'))
      clearEl('pvKpi2Delta')
      setEl('pvKpi2Sub', usaPanelActivo?'Entradas registradas como QR.':'Escaneos desde QR físico en el período.')
      setEl('pvKpi3N',   cWebP.toLocaleString('es-AR'))
      clearEl('pvKpi3Delta')
      setEl('pvKpi3Sub', `${cManualP} manual${cManualP===1?'':'es'} · ${cDirectaP} directa${cDirectaP===1?'':'s'} separadas${cSinViaP ? ` · incluye ${cSinViaP} sin vía` : ''}.`)
      setEl('pvKpi4N',   conv === null ? '—' : `${conv}%`)
      clearEl('pvKpi4Delta')
      setEl('pvKpi4Sub', 'Consultas atribuibles ÷ interacciones atribuibles.')
      setEl('pvLiveComisiones4', oportunidadesAbiertas.toLocaleString('es-AR'))
    }

    window.pvSetPeriodo = function(btn) {
      const valor = btn.dataset.dias
      if (valor === 'custom') {
        document.getElementById('pvFltCustom').style.display = ''
        return // abrir el selector no aplica fechas ni cambia el período vigente
      }
      document.querySelectorAll('.pv-flt-btn').forEach(b => b.classList.remove('activo'))
      btn.classList.add('activo')
      window._pvPeriodoSeleccionado = valor
      window._pvPeriodoAplicado = valor
      document.getElementById('pvFltCustom').style.display = 'none'
      const dias = valor === 'hoy' ? 0 : parseInt(valor, 10)
      const hasta = new Date()
      const desde = new Date(hasta)
      if (dias === 0) {
        fijarHoraAR(desde)
      } else {
        desde.setTime(hasta.getTime() - (dias - 1) * 86400000)
        fijarHoraAR(desde)
      }
      const _lbl = valor === 'hoy' ? 'hoy' : `últimos ${dias} días`
      renderGraficoPasivo(contactos, dias, null, null, { multiSlot: _modoMultiSlot(), desde, hasta })
      if (esPasivo) return
      actualizarPanelesResumenActivo(desde, hasta, _lbl)
      actualizarKpisActivo(desde, hasta)
      actualizarSlotCards(desde, hasta)
      if (misSlots.length) renderSlotMiniCharts(desde, hasta, _lbl)
    }

    window.pvAplicarFechas = function() {
      const desde = document.getElementById('pvEvolDesde').value
      const hasta = document.getElementById('pvEvolHasta').value
      if (!desde || !hasta) { alert('Seleccioná una fecha desde y una hasta.'); return }
      if (desde > hasta) { alert('La fecha desde no puede ser posterior a la fecha hasta.'); return }
      window._pvPeriodoSeleccionado = 'custom'
      window._pvPeriodoAplicado = 'custom'
      window._pvCustomAplicadoDesde = desde
      window._pvCustomAplicadoHasta = hasta
      document.querySelectorAll('.pv-flt-btn').forEach(b => b.classList.toggle('activo', b.dataset.dias === 'custom'))
      const fechaLocal = val => fechaInputAR(val)
      renderGraficoPasivo(contactos, 30, desde, hasta, { multiSlot: _modoMultiSlot() })
      if (esPasivo) return
      const desdeLocal = fechaLocal(desde)
      const hastaLocal = fechaLocal(hasta)
      actualizarPanelesResumenActivo(desdeLocal, hastaLocal, 'período seleccionado')
      actualizarKpisActivo(desdeLocal, hastaLocal)
      actualizarSlotCards(desdeLocal, hastaLocal)
      if (misSlots.length) renderSlotMiniCharts(fechaLocal(desde), fechaLocal(hasta), 'período seleccionado')
    }

    // ── ETAPA 3A.1: actualizar métricas de cards por período (sin regenerar HTML) ──
    function actualizarSlotCards(desde, hasta) {
      const d0 = new Date(desde); fijarHoraAR(d0)
      const d1 = new Date(hasta); fijarHoraAR(d1, 23,59,59,999)
      const en  = t => { const d = new Date(t); return d >= d0 && d <= d1 }
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v }
      const unidadesActivas = unidadesTarjetaActiva()
      unidadesActivas.forEach(unidad => {
        const slot = unidad.slot
        const vSlotDigital = visitas.filter(v => esEntrada(v) && unidad.codigos.has(v.canal_ref) && en(v.created_at))
        const int   = vSlotDigital.length
        const qrN   = vSlotDigital.filter(v => clasificarVia(v) === 'qr').length
        const lnkN  = vSlotDigital.filter(v => clasificarVia(v) === 'link').length
        const consultasAtribuibles = contactos.filter(c => contactoPerteneceUnidad(c, unidad, unidadesActivas) && esConsultaAtribuida(c) && en(c.created_at))
        const cons  = consultasAtribuibles.length
        const conv  = vSlotDigital.length > 0 ? (cons / vSlotDigital.length * 100).toFixed(1) + '%' : '—'
        set(`slot-n-int-${slot.id}`,  int)
        set(`slot-n-cons-${slot.id}`, cons)
        set(`slot-n-conv-${slot.id}`, conv)
        set(`slot-n-qr-${slot.id}`,   qrN)
        set(`slot-n-lnk-${slot.id}`,  lnkN)
      })
    }

    // ── Canal activo: propiedades con mini-chart individual ──────────────────
    function renderSlotCards() {
      if (!misSlots.length) return `
        <div class="pv-sec">
          <div class="pv-sec-head"><div>
            <div class="pv-sec-titulo">Mis canales activos</div>
            <div class="pv-sec-sub">Aún no tenés slots asignados. El administrador te los va a asignar.</div>
          </div></div>
        </div>`

      // ── ETAPA 1C: separar propiedades reales de canales generales ──
      const unidadesActivas = unidadesTarjetaActiva()
      const propUnits   = unidadesActivas.filter(unidad => unidad.propiedadId)
      const slotsActivos = misSlots.filter(s => s.activo !== false)
      const canalSlots   = slotsActivos.filter(slot => !propiedadIdDeSlot(slot))
      const activosCount = propUnits.length

      // ── Sección A: Propiedades activas (código sin cambios) ──
      const cards = propUnits.map(unidad => {
        const slot       = unidad.slot
        const proy       = proyImgs[slot.proyecto_slug]
        const prop       = findPropData(slot)
        const fotoUrl    = proy?.foto_portada || prop?.imagenes?.[0] || ''
        const proyNombre = proy?.nombre || prop?.titulo || slot.nombre || slot.codigo
        const attrSrc    = prop || proy
        const esActivo   = slot.activo !== false
        const imgStyle = fotoUrl ? `background-image:url('${fotoUrl.replace(/'/g,"\\'")}')` : ''
        const ptrOff = !esActivo ? 'pointer-events:none' : ''
        const colorHex = colorDeSlot(slot.codigo)

        // Atributos de propiedad (preferir propiedades sobre proyectos)
        const attrs = []
        if (attrSrc?.dormitorios)         attrs.push({ v: attrSrc.dormitorios,                     l: 'DORM.' })
        if (attrSrc?.banos)               attrs.push({ v: attrSrc.banos,                            l: 'BAÑOS' })
        if (attrSrc?.superficie_cubierta) attrs.push({ v: attrSrc.superficie_cubierta + ' m²',     l: 'M² CUB.' })
        if (attrSrc?.superficie_total)    attrs.push({ v: attrSrc.superficie_total + ' m²',        l: 'M² TOT.' })
        const attrsHtml = attrs.length ? `
          <div class="slot-attrs">
            ${attrs.map(a => `<div class="slot-attr"><span class="slot-attr-v">${a.v}</span><span class="slot-attr-l">${a.l}</span></div>`).join('')}
          </div>` : ''

        return `
        <div class="slot-full-card${esActivo ? '' : ' slot-full-inactivo'}" data-pa-prop="${esc(unidad.propiedadId)}" data-pa-ref="${esc(slot.id)}">
          <div class="slot-full-left">
            <div class="slot-full-img"${imgStyle ? ` style="${imgStyle}"` : ''}>
              <div class="slot-full-img-overlay"></div>
              <div class="slot-img-top">
                <div class="slot-full-eyebrow">${esc(slot.codigo)}</div>
                <div class="qr-slot-estado-badge ${esActivo?'activo':'inactivo'}">${esActivo?'● ACTIVO':'● INACTIVO'}</div>
              </div>
              <div class="slot-img-bottom">
                <div class="slot-full-nombre">${esc(proyNombre)}</div>
                ${attrsHtml}
              </div>
            </div>
            <div class="slot-full-body">
              <div class="slot-full-stats">
                <div class="slot-stat">
                  <span class="slot-stat-n" id="slot-n-int-${slot.id}" style="color:${colorHex};">—</span>
                  <span class="slot-stat-l">INTERACCIONES</span>
                </div>
                <div class="slot-stat">
                  <span class="slot-stat-n" id="slot-n-cons-${slot.id}" style="color:#e8c96a;">—</span>
                  <span class="slot-stat-l">CONSULTAS</span>
                </div>
                <div class="slot-stat">
                  <span class="slot-stat-n" id="slot-n-conv-${slot.id}">—</span>
                  <span class="slot-stat-l">CONVERSIÓN</span>
                </div>
              </div>
              <div style="display:flex;gap:.8rem;margin-top:.4rem;padding-top:.38rem;border-top:1px solid rgba(255,255,255,.07);">
                <span style="font-size:.6rem;color:rgba(255,255,255,.42);display:flex;align-items:center;gap:.25rem;letter-spacing:.04em;text-transform:uppercase;"><span style="color:#50c878;">●</span> QR&nbsp;<strong id="slot-n-qr-${slot.id}" style="color:#50c878;font-weight:700;">—</strong></span>
                <span style="font-size:.6rem;color:rgba(255,255,255,.42);display:flex;align-items:center;gap:.25rem;letter-spacing:.04em;text-transform:uppercase;"><span style="color:#6495ed;">●</span> Link&nbsp;<strong id="slot-n-lnk-${slot.id}" style="color:#6495ed;font-weight:700;">—</strong></span>
              </div>
              <div class="slot-full-qr-footer" style="${ptrOff}">
                <div class="qr-slot-canvas-wrap" style="padding:5px;">
                  <canvas id="qr-canvas-${slot.id}" width="70" height="70"></canvas>
                </div>
                <div style="display:flex;flex-direction:column;gap:.35rem;">
                  <button class="qr-slot-btn" onclick="descargarQR('qr-canvas-${slot.id}','${slot.codigo}')">Descargar QR</button>
                  <button class="qr-slot-btn" onclick="copiarLinkSlot('${slot.codigo}',this)">Copiar link</button>
                </div>
              </div>
              ${!esActivo ? '<div class="qr-slot-inactivo-banner">Esta propiedad ya no está disponible · Retirá el material impreso.</div>' : ''}
            </div>
          </div>
          <div class="slot-full-right">
            <div class="slot-chart-label" id="slot-chart-lbl-${slot.id}" style="color:${colorHex};opacity:.8;">Calculando el período…</div>
            <div class="slot-chart-wrap"><canvas id="slot-chart-${slot.id}"></canvas></div>
            <div class="slot-chart-total" id="slot-chart-tot-${slot.id}">—</div>
          </div>
        </div>`
      }).join('')

      // ── Sección B: Canales generales (ETAPA 1C) ──
      const canalCards = canalSlots.map(slot => {
        const esActivo   = slot.activo !== false
        const dest       = slot.destino || '/'
        const esExterno  = dest.startsWith('http://') || dest.startsWith('https://')
        const colorHex   = colorDeSlot(slot.codigo)
        const rgb        = colorHex.replace('#','').match(/.{2}/g).map(x=>parseInt(x,16)).join(',')
        const ptrOff     = !esActivo ? 'pointer-events:none' : ''
        const badgeTxt   = esExterno ? 'Destino externo' : 'Canal general'
        const badgeStyle = esExterno
          ? 'background:rgba(232,140,106,.12);color:#f0956a;border:1px solid rgba(232,140,106,.25)'
          : 'background:rgba(100,149,237,.10);color:#6495ed;border:1px solid rgba(100,149,237,.22)'
        const destLabel  = esExterno ? dest.replace(/^https?:\/\//, '') : dest

        return `
        <div class="slot-full-card${esActivo ? '' : ' slot-full-inactivo'}">
          <div class="slot-full-left">
            <div class="slot-full-img" style="background:linear-gradient(135deg,rgba(${rgb},0.18),rgba(17,16,14,0.95))">
              <div class="slot-full-img-overlay"></div>
              <div class="slot-img-top">
                <div class="slot-full-eyebrow">${esc(slot.codigo)}</div>
                <div class="qr-slot-estado-badge ${esActivo?'activo':'inactivo'}">${esActivo?'● ACTIVO':'● INACTIVO'}</div>
              </div>
              <div class="slot-img-bottom">
                <div class="slot-full-nombre">${esc(slot.nombre || slot.codigo)}</div>
                <div style="margin-top:.35rem;">
                  <span style="font-size:.58rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:.18rem .5rem;border-radius:999px;${badgeStyle}">${badgeTxt}</span>
                </div>
              </div>
            </div>
            <div class="slot-full-body">
              <div style="font-size:.68rem;color:rgba(255,255,255,.38);letter-spacing:.03em;margin-bottom:.65rem;word-break:break-all;">${esc(destLabel)}</div>
              <div class="slot-full-stats">
                <div class="slot-stat">
                  <span class="slot-stat-n" id="slot-n-int-${slot.id}" style="color:${colorHex};">—</span>
                  <span class="slot-stat-l">INTERACCIONES</span>
                </div>
                <div class="slot-stat">
                  <span class="slot-stat-n" id="slot-n-cons-${slot.id}" style="color:#e8c96a;">—</span>
                  <span class="slot-stat-l">CONSULTAS</span>
                </div>
                <div class="slot-stat">
                  <span class="slot-stat-n" id="slot-n-conv-${slot.id}">—</span>
                  <span class="slot-stat-l">CONVERSIÓN</span>
                </div>
              </div>
              <div style="display:flex;gap:.8rem;margin-top:.4rem;padding-top:.38rem;border-top:1px solid rgba(255,255,255,.07);">
                <span style="font-size:.6rem;color:rgba(255,255,255,.42);display:flex;align-items:center;gap:.25rem;letter-spacing:.04em;text-transform:uppercase;"><span style="color:#50c878;">●</span> QR&nbsp;<strong id="slot-n-qr-${slot.id}" style="color:#50c878;font-weight:700;">—</strong></span>
                <span style="font-size:.6rem;color:rgba(255,255,255,.42);display:flex;align-items:center;gap:.25rem;letter-spacing:.04em;text-transform:uppercase;"><span style="color:#6495ed;">●</span> Link&nbsp;<strong id="slot-n-lnk-${slot.id}" style="color:#6495ed;font-weight:700;">—</strong></span>
              </div>
              <div class="slot-full-qr-footer" style="${ptrOff}">
                <div class="qr-slot-canvas-wrap" style="padding:5px;">
                  <canvas id="qr-canvas-${slot.id}" width="70" height="70"></canvas>
                </div>
                <div style="display:flex;flex-direction:column;gap:.35rem;">
                  <button class="qr-slot-btn" onclick="descargarQR('qr-canvas-${slot.id}','${slot.codigo}')">Descargar QR</button>
                  <button class="qr-slot-btn" onclick="copiarLinkSlot('${slot.codigo}',this)">Copiar link</button>
                </div>
              </div>
              ${!esActivo ? '<div class="qr-slot-inactivo-banner">Este canal ya no está disponible · Retirá el material impreso.</div>' : ''}
            </div>
          </div>
          <div class="slot-full-right">
            <div class="slot-chart-label" id="slot-chart-lbl-${slot.id}" style="color:${colorHex};opacity:.8;">Calculando el período…</div>
            <div class="slot-chart-wrap"><canvas id="slot-chart-${slot.id}"></canvas></div>
            <div class="slot-chart-total" id="slot-chart-tot-${slot.id}">—</div>
          </div>
        </div>`
      }).join('')

      const secPropiedades = propUnits.length ? `
        <div class="pv-sec">
          <div class="pv-sec-head">
            <div>
              <div class="pv-sec-titulo">Mis propiedades activas</div>
              <div class="pv-sec-sub">QR, estadísticas y actividad individual de cada propiedad.</div>
            </div>
            <span style="font-size:.65rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#c9a84c;background:rgba(255,255,255,.06);border:1px solid rgba(201,168,76,.22);border-radius:999px;padding:.28rem .85rem;">${activosCount} activa${activosCount!==1?'s':''}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:.85rem;">${cards}</div>
        </div>` : ''

      const secCanales = canalSlots.length ? `
        <div class="pv-sec">
          <div class="pv-sec-head">
            <div>
              <div class="pv-sec-titulo">Canales generales</div>
              <div class="pv-sec-sub">QR y estadísticas de tus canales de difusión.</div>
            </div>
            <span style="font-size:.65rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#6495ed;background:rgba(100,149,237,.10);border:1px solid rgba(100,149,237,.22);border-radius:999px;padding:.28rem .85rem;">${canalSlots.length} canal${canalSlots.length!==1?'es':''}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:.85rem;">${canalCards}</div>
        </div>` : ''

      return secPropiedades + secCanales
    }

    // ETAPA 3A.2: registro de instancias para destroy antes de recrear
    const _slotCharts = {}

    function renderSlotMiniCharts(desde, hasta, labelPeriodo) {
      if (typeof Chart === 'undefined') return
      const d0 = desde ? new Date(desde) : new Date(Date.now() - 30 * 86400000)
      const d1 = hasta ? new Date(hasta) : new Date()
      fijarHoraAR(d0); fijarHoraAR(d1, 23,59,59,999)
      const totalDias = Math.max(1, Math.ceil((d1 - d0) / 86400000))
      // HOY o período de 1 día → buckets horarios (24h); más días → buckets diarios
      const isSingleDay = totalDias === 1
      const diasArr = isSingleDay ? [] : Array.from({length: totalDias}, (_, i) => {
        const d = new Date(d0.getTime() + i * 86400000); fijarHoraAR(d); return d
      })
      const labels = isSingleDay
        ? Array.from({length: 24}, (_, h) => `${String(h).padStart(2,'0')}:00`)
        : diasArr.map(d => d.toLocaleDateString('es-AR', {day:'2-digit', month:'2-digit', timeZone:TZ_AR}))
      const lblPeriodo = labelPeriodo || 'últimos 30 días'

      const unidadesActivas = unidadesTarjetaActiva()
      unidadesActivas.forEach(unidad => {
        const slot = unidad.slot
        const canvas = document.getElementById(`slot-chart-${slot.id}`)
        if (!canvas) return
        // Destroy instancia anterior antes de recrear
        if (_slotCharts[slot.id]) { try { _slotCharts[slot.id].destroy() } catch(e){} ; _slotCharts[slot.id] = null }
        const colorHex = colorDeSlot(slot.codigo)
        const rgba = (a) => colorHex.replace('#','').match(/.{2}/g).map(x=>parseInt(x,16)).join(',')+`,${a}`
        const slotVis  = visitas.filter(v => esEntrada(v) && unidad.codigos.has(v.canal_ref))
        const slotCons = contactos.filter(c => contactoPerteneceUnidad(c, unidad, unidadesActivas) && esConsultaAtribuida(c))
        // HOY → contar por hora; multiday → contar por día
        let data, dataCons
        if (isSingleDay) {
          data     = Array.from({length:24}, (_, h) => { const hI=new Date(d0); fijarHoraAR(hI,h,0,0,0); const hF=new Date(d0); fijarHoraAR(hF,h,59,59,999); return slotVis.filter(v=>{const d=new Date(v.created_at);return d>=hI&&d<=hF}).length })
          dataCons = Array.from({length:24}, (_, h) => { const hI=new Date(d0); fijarHoraAR(hI,h,0,0,0); const hF=new Date(d0); fijarHoraAR(hF,h,59,59,999); return slotCons.filter(c=>{const d=new Date(c.created_at);return d>=hI&&d<=hF}).length })
        } else {
          data     = diasArr.map(dIni => { const dFin=new Date(dIni.getTime()+86400000); return slotVis.filter(v=>{const d=new Date(v.created_at);return d>=dIni&&d<dFin}).length })
          dataCons = diasArr.map(dIni => { const dFin=new Date(dIni.getTime()+86400000); return slotCons.filter(c=>{const d=new Date(c.created_at);return d>=dIni&&d<dFin}).length })
        }
        const ctx2d = canvas.getContext('2d')
        _slotCharts[slot.id] = new Chart(ctx2d, {
          type: 'line',
          data: {
            labels,
            datasets: [
              {
                data,
                borderColor: colorHex,
                borderWidth: 2.5,
                tension: 0.4,
                cubicInterpolationMode: 'monotone',
                fill: true,
                backgroundColor: (context) => {
                  const chart = context.chart
                  const { ctx: c, chartArea } = chart
                  if (!chartArea) return `rgba(${rgba(0.2)})`
                  const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
                  g.addColorStop(0,   `rgba(${rgba(0.50)})`)
                  g.addColorStop(0.5, `rgba(${rgba(0.15)})`)
                  g.addColorStop(1,   `rgba(${rgba(0.00)})`)
                  return g
                },
                pointRadius: 0,
                pointHoverRadius: 5,
                pointHoverBackgroundColor: colorHex,
                pointHoverBorderColor: '#fff',
                pointHoverBorderWidth: 2,
              },
              {
                data: dataCons,
                borderColor: '#e8c96a',
                borderWidth: 1.5,
                tension: 0.4,
                cubicInterpolationMode: 'monotone',
                fill: false,
                spanGaps: true,
                pointRadius: dataCons.map(v => v > 0 ? 5 : 0),
                pointBackgroundColor: '#e8c96a',
                pointHoverRadius: 6,
                pointHoverBackgroundColor: '#e8c96a',
                pointHoverBorderColor: '#fff',
                pointHoverBorderWidth: 2,
              }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            animation: { duration: 800, easing: 'easeOutQuart' },
            interaction: { mode: 'index', intersect: false },
            layout: { padding: { top: 6, right: 4, bottom: 0, left: 0 } },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: 'rgba(18,18,21,.96)',
                borderColor: 'rgba(255,255,255,.12)', borderWidth: 1,
                titleColor: 'rgba(255,255,255,.55)', titleFont: { size: 10 },
                bodyColor: colorHex, bodyFont: { size: 12, weight: '600' },
                padding: 10, cornerRadius: 6,
                filter: item => item.datasetIndex === 0 || Number(item.raw) > 0,
                callbacks: {
                  title: ctx => ctx[0].label,
                  label: ctx => ctx.datasetIndex === 0
                    ? ` ${ctx.raw} interacción${ctx.raw !== 1 ? 'es' : ''}`
                    : ` ${ctx.raw} consulta${ctx.raw !== 1 ? 's' : ''}`
                }
              }
            },
            scales: {
              x: {
                offset: true,
                border: { display: false },
                grid: { display: false },
                ticks: {
                  color: 'rgba(255,255,255,.28)',
                  maxRotation: 0,
                  autoSkip: true,
                  maxTicksLimit: 6,
                  padding: 4,
                  font: { size: 9, family: 'Inter' },
                  callback: (_, i) => labels[i] || ''
                }
              },
              y: {
                beginAtZero: true,
                suggestedMax: Math.max(...data, 3),
                border: { display: false },
                grid: { color: 'rgba(255,255,255,.05)', drawTicks: false },
                ticks: {
                  color: 'rgba(255,255,255,.28)',
                  precision: 0,
                  maxTicksLimit: 4,
                  padding: 6,
                  font: { size: 9, family: 'Inter' },
                  callback: v => Number(v).toLocaleString('es-AR')
                }
              }
            }
          }
        })
        // Actualizar etiqueta y total por período vía DOM
        const lblEl = document.getElementById(`slot-chart-lbl-${slot.id}`)
        if (lblEl) lblEl.textContent = `Interacciones digitales · ${lblPeriodo}`
        const totEl = document.getElementById(`slot-chart-tot-${slot.id}`)
        if (totEl) totEl.textContent = `${data.reduce((s,v)=>s+v,0)} total`
      })
    }

    // ── Canal activo: sección de gráfico + funnel (sin tabla de contactos) ──
    // Paneles inferiores: obedecen el mismo período que KPI, gráfico principal y tarjetas.
    function renderPanelesActivos(contactos, desde, hasta, etiqueta) {
      if (typeof Chart === 'undefined') return
      if (_pvPanelAct) { _pvPanelAct.destroy(); _pvPanelAct = null }
      if (_pvPanelConv) { _pvPanelConv.destroy(); _pvPanelConv = null }

      const datos = datosPanelPeriodo(contactos, desde, hasta, etiqueta)
      const labels = datos.labels
      const dataScans = datos.dataScans
      const dataCons = datos.dataCons
      const slotLines = unidadesGrafico().map(unidad => {
        const arr = datos.buckets.map(bucket => datos.visitasAtribuibles.filter(v => unidad.codigos.has(v.canal_ref) && (()=>{const d=new Date(v.created_at);return d>=bucket.inicio&&d<bucket.fin})()).length)
        return { key:unidad.key, codigo:unidad.codigo, nombre:unidad.nombre, color:unidad.color, data:arr }
      })

      const ctxAct = document.getElementById('pvPanelAct30')?.getContext('2d')
      if (ctxAct && (dataScans.some(x=>x>0) || dataCons.some(x=>x>0))) {
        const datasets = [
          { label:'Total interacciones digitales', data:dataScans, order:2, borderColor:'#7aaeff', borderWidth:3.5, tension:0.4, fill:true, cubicInterpolationMode:'monotone', pointRadius:0, pointHoverRadius:5, pointHoverBackgroundColor:'#7aaeff', pointHoverBorderColor:'#fff', pointHoverBorderWidth:2,
            backgroundColor:(c)=>{ const {ctx:cc,chartArea}=c.chart; if(!chartArea) return 'rgba(122,174,255,.32)'; const g=cc.createLinearGradient(0,chartArea.top,0,chartArea.bottom); g.addColorStop(0,'rgba(122,174,255,.72)'); g.addColorStop(0.45,'rgba(122,174,255,.34)'); g.addColorStop(1,'rgba(122,174,255,0)'); return g } },
          { label:'Consultas', data:dataCons, order:1, borderColor:'#e8c96a', borderWidth:2.5, tension:0.4, fill:false, cubicInterpolationMode:'monotone', spanGaps:true, pointRadius:0, pointHoverRadius:5, pointHoverBackgroundColor:'#e8c96a', pointHoverBorderColor:'#fff', pointHoverBorderWidth:2 }
        ]
        slotLines.forEach((ln,i) => datasets.push({ label:ln.nombre, _seriesKey:ln.key, data:ln.data, order:10+i, borderColor:ln.color, borderWidth:1.4, tension:0.4, fill:false, cubicInterpolationMode:'monotone', spanGaps:true, pointRadius:0, pointHoverRadius:4, pointHoverBackgroundColor:ln.color, pointHoverBorderColor:'#fff', pointHoverBorderWidth:1.5, hidden: window._pvPanelHidden?.[ln.key] === true }))
        _pvPanelAct = new Chart(ctxAct, {
          type:'line', data:{labels, datasets},
          options:{ responsive:true, layout:{padding:{right:document.body.classList.contains("pa-active")?10:0}}, maintainAspectRatio:false, animation:{duration:700,easing:'easeOutQuart'}, interaction:{mode:'index',intersect:false}, plugins:{ legend:{display:false}, tooltip:{ backgroundColor:'rgba(18,18,21,.96)', borderColor:'rgba(255,255,255,.12)', borderWidth:1, titleColor:'#fff', bodyColor:'rgba(255,255,255,.76)', titleFont:{size:11,weight:'600'}, bodyFont:{size:11}, displayColors:true, usePointStyle:true, padding:10, cornerRadius:8, callbacks:{ label(ctx){ return ` ${ctx.dataset.label}: ${Number(ctx.raw||0).toLocaleString('es-AR')}` } } } }, scales:{ x:{display:true,border:{display:false},grid:{display:false},ticks:{color:'rgba(255,255,255,.34)',maxTicksLimit:6,maxRotation:0,font:{size:9,family:'Inter'}}}, y:{beginAtZero:true,display:true,grace:'10%',border:{display:false},grid:{color:'rgba(255,255,255,.05)'},ticks:{color:'rgba(255,255,255,.34)',precision:0,maxTicksLimit:4,font:{size:9,family:'Inter'}}} } }
        })
        // Leyenda interactiva del panel (solo slots; total y consultas siempre visibles)
        const legendHost = document.getElementById('pvPanelActLegend')
        if (legendHost) {
          if (typeof window._pvPanelHidden !== 'object' || window._pvPanelHidden === null) window._pvPanelHidden = {}
          const chips = [`<div class="pv-legend-chip locked"><span class="pv-legend-dot" style="background:#7aaeff;color:#7aaeff;box-shadow:none"></span><span class="pv-legend-name">Total</span></div>`,
                         `<div class="pv-legend-chip locked"><span class="pv-legend-dot" style="background:#e8c96a;color:#e8c96a;box-shadow:none"></span><span class="pv-legend-name">Consultas</span></div>`]
          slotLines.forEach(ln => {
            const off = window._pvPanelHidden[ln.key] === true ? ' off' : ''
            chips.push(`<button type="button" class="pv-legend-chip${off}" data-series-key="${esc(ln.key)}" aria-pressed="${off ? 'false' : 'true'}" title="Mostrar u ocultar ${esc(ln.nombre)}"><span class="pv-legend-dot" style="background:${ln.color};color:${ln.color};box-shadow:none"></span><span class="pv-legend-name">${esc(ln.nombre)}</span></button>`)
          })
          legendHost.innerHTML = `<div class="pv-legend">${chips.join('')}</div>`
          legendHost.querySelectorAll('.pv-legend-chip[data-series-key]').forEach(chip => {
            const alternar = () => {
              const key = chip.dataset.seriesKey
              window._pvPanelHidden[key] = !(window._pvPanelHidden[key] === true)
              if (_pvPanelAct) {
                _pvPanelAct.data.datasets.forEach(ds => { if (ds._seriesKey === key) ds.hidden = window._pvPanelHidden[key] === true })
                _pvPanelAct.update('none')
              }
              chip.classList.toggle('off')
              chip.setAttribute('aria-pressed', window._pvPanelHidden[key] === true ? 'false' : 'true')
            }
            chip.addEventListener('click', alternar)
            chip.addEventListener('keydown', ev => {
              if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); alternar() }
            })
          })
        }
      }

      // ── Panel 2: Conversión atribuible del período ──
      const convDiaria = datos.convDiaria
      const ctxConv = document.getElementById('pvPanelConv30')?.getContext('2d')
      if (ctxConv && convDiaria.some(x=>x !== null)) {
        _pvPanelConv = new Chart(ctxConv, {
          type:'line',
          data:{ labels, datasets:[{ label:'Conversión diaria', data:convDiaria, borderColor:'#ffa050', borderWidth:2.5, tension:0.4, fill:true, cubicInterpolationMode:'monotone', pointRadius:0, pointHoverRadius:5, pointHoverBackgroundColor:'#ffa050', pointHoverBorderColor:'#fff', pointHoverBorderWidth:2, backgroundColor:(c)=>{ const {ctx:cc,chartArea}=c.chart; if(!chartArea) return 'rgba(255,160,80,.2)'; const g=cc.createLinearGradient(0,chartArea.top,0,chartArea.bottom); g.addColorStop(0,'rgba(255,160,80,.4)'); g.addColorStop(1,'rgba(255,160,80,0)'); return g } }] },
          options:{ responsive:true, maintainAspectRatio:false, animation:{duration:700,easing:'easeOutQuart'}, interaction:{mode:'index',intersect:false}, plugins:{ legend:{display:false}, tooltip:{ backgroundColor:'rgba(18,18,21,.96)', borderColor:'rgba(255,255,255,.12)', borderWidth:1, titleColor:'#fff', bodyColor:'#ffa050', titleFont:{size:11,weight:'600'}, bodyFont:{size:11,weight:'600'}, padding:10, cornerRadius:8, callbacks:{ label(ctx){ return ctx.raw === null ? ' Sin base de cálculo' : ` ${ctx.raw}% conversión` } } } }, scales:{ x:{display:true,border:{display:false},grid:{display:false},ticks:{color:'rgba(255,255,255,.34)',maxTicksLimit:6,maxRotation:0,font:{size:9,family:'Inter'}}}, y:{beginAtZero:true,display:true,grace:'15%',border:{display:false},grid:{color:'rgba(255,255,255,.05)'},ticks:{color:'rgba(255,255,255,.34)',maxTicksLimit:4,font:{size:9,family:'Inter'},callback:v=>v+'%'}} } }
        })
      }
    }

    function renderActivoRico(contactos) {
      return `
        <div class="pv-sec">
          <div class="pv-sec-head">
            <div>
              <div class="pv-sec-titulo">Evolución de la actividad digital</div>
              <div class="pv-sec-sub">Interacciones y consultas desde QR o enlace de todos tus destinos.</div>
            </div>
          </div>
          <div id="pvLiveBar4" class="pv-live-bar">
            <div class="pv-live-left">
              <span class="pv-live-dot"></span>
              <span class="pv-live-tag" id="pvLiveTag">En vivo · minuto a minuto</span>
            </div>
            <div class="pv-live-right">
              <div class="pv-live-stat">
                <div class="pv-live-stat-n blue" id="pvLiveScans4">0</div>
                <div class="pv-live-stat-l" id="pvLiveScansL">Hoy · interacciones</div>
              </div>
              <div class="pv-live-stat">
                <div class="pv-live-stat-n gold" id="pvLiveConsultas4">0</div>
                <div class="pv-live-stat-l" id="pvLiveConsultasL">Hoy · consultas</div>
              </div>
              <div class="pv-live-stat com">
                <div class="pv-live-stat-n com" id="pvLiveComisiones4">0</div>
                <div class="pv-live-stat-l">Actual · oportunidades abiertas</div>
              </div>
            </div>
          </div>
          <div class="pv-live-wrap"><canvas id="pvChartEvol4"></canvas></div>
          <div id="pvLegendHost"></div>
          <div class="pv-live-hint">Cada persona registrada es una <strong>oportunidad en seguimiento comercial</strong>. Los registros pueden avanzar durante los meses siguientes. Mientras más registres, más base de trabajo tiene el equipo.</div>
        </div>

        <div id="pvPanelesActivosHost"></div>

        <div class="pv-impact-grid">
          <div>${renderFunnelCRM(contactos)}</div>
          <div class="pv-sec" style="margin-bottom:0">
            <div class="pv-sec-head"><div><div class="pv-sec-titulo">Actividad reciente · histórico acumulado</div><div class="pv-sec-sub">Últimos movimientos registrados, independientemente del filtro superior.</div></div></div>
            ${renderActividadReciente(contactos)}
          </div>
        </div>

        ${renderRecorridoLeadsActivo(filasTraza)}`
    }

    function periodoActivo(desde, hasta, etiqueta = 'período seleccionado') {
      const inicio = new Date(desde || new Date())
      const fin = new Date(hasta || new Date())
      fijarHoraAR(inicio)
      fijarHoraAR(fin, 23,59,59,999)
      return { inicio, fin, etiqueta }
    }

    const enPeriodoActivo = (fila, periodo) => {
      const fecha = new Date(fila?.created_at)
      return fecha >= periodo.inicio && fecha <= periodo.fin
    }

    function bucketsPeriodoActivo(periodo) {
      const mismoDia = claveDiaAR(periodo.inicio) === claveDiaAR(periodo.fin)
      if (mismoDia) {
        return Array.from({length:24}, (_, hora) => {
          const inicio = new Date(periodo.inicio); fijarHoraAR(inicio, hora,0,0,0)
          const fin = new Date(periodo.inicio); fijarHoraAR(fin, hora + 1,0,0,0)
          return { inicio, fin, label:`${String(hora).padStart(2,'0')}:00` }
        })
      }
      const totalDias = Math.max(1, Math.floor((periodo.fin - periodo.inicio) / 86400000) + 1)
      const bloqueDias = totalDias <= 180 ? 1 : 7
      const buckets = []
      for (let cursor = new Date(periodo.inicio); cursor <= periodo.fin;) {
        const inicio = new Date(cursor)
        const fin = new Date(cursor.getTime() + bloqueDias * 86400000)
        buckets.push({ inicio, fin, label:inicio.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',timeZone:TZ_AR}) })
        cursor = fin
      }
      return buckets
    }

    function datosPanelPeriodo(contactos, desde, hasta, etiqueta) {
      const periodo = periodoActivo(desde, hasta, etiqueta)
      const buckets = bucketsPeriodoActivo(periodo)
      const visitasPeriodo = visitas.filter(v => enPeriodoActivo(v, periodo))
      const contactosPeriodo = contactos.filter(c => enPeriodoActivo(c, periodo))
      const visitasAtribuibles = visitasPeriodo.filter(esEntrada)
      const consultasAtribuibles = contactosPeriodo.filter(esConsultaAtribuida)
      const dataScans = buckets.map(bucket => visitasAtribuibles.filter(v => { const d=new Date(v.created_at); return d>=bucket.inicio && d<bucket.fin }).length)
      const dataCons = buckets.map(bucket => consultasAtribuibles.filter(c => { const d=new Date(c.created_at); return d>=bucket.inicio && d<bucket.fin }).length)
      const convDiaria = dataScans.map((total, i) => total > 0 ? Number((dataCons[i] / total * 100).toFixed(1)) : null)
      return { periodo, buckets, labels:buckets.map(b => b.label), visitasPeriodo, contactosPeriodo, visitasAtribuibles, consultasAtribuibles, dataScans, dataCons, convDiaria }
    }

    function actualizarPanelesResumenActivo(desde, hasta, etiqueta) {
      const host = document.getElementById('pvPanelesActivosHost')
      if (!host) return
      host.innerHTML = renderCuatroPaneles(contactos, desde, hasta, etiqueta)
      renderPanelesActivos(contactos, desde, hasta, etiqueta)
    }

    // ── 4 paneles inferiores: todos obedecen el selector superior ──
    function renderCuatroPaneles(contactos, desde, hasta, etiqueta) {
      const datos = datosPanelPeriodo(contactos, desde, hasta, etiqueta)
      return `
        <div class="pv-panels-grid">
          ${panelActividadPeriodo(datos)}
          ${panelConversionPeriodo(contactos, datos)}
          ${panelOrigenConsultas(datos)}
          ${panelRendimientoPeriodo(datos)}
        </div>`
    }

    function panelActividadPeriodo(datos) {
      const hayDatos = datos.dataScans.some(v => v > 0) || datos.dataCons.some(v => v > 0)
      return `
        <div class="pv-panel">
          <div class="pv-panel-head">
            <div>
              <div class="pv-panel-titulo" id="pvPanelAct30Tit">Actividad digital · ${esc(datos.periodo.etiqueta)}</div>
              <div class="pv-panel-sub">Interacciones y consultas desde QR o enlace, totales y por propiedad.</div>
            </div>
          </div>
          ${hayDatos ? `<div class="pv-panel-chart"><canvas id="pvPanelAct30"></canvas></div>
            <div class="pv-panel-foot"><div id="pvPanelActLegend"></div></div>`
            : `<div class="pv-panel-empty"><div><div class="pv-panel-empty-mark"></div>Sin actividad en ${esc(datos.periodo.etiqueta)}.</div></div>`}
        </div>`
    }

    function panelConversionPeriodo(contactos, datos) {
      const totalInteracciones = datos.visitasAtribuibles.length
      const totalConsultas = datos.consultasAtribuibles.length
      const conversion = totalInteracciones > 0 ? Number((totalConsultas / totalInteracciones * 100).toFixed(1)) : null
      const duracion = datos.periodo.fin.getTime() - datos.periodo.inicio.getTime() + 1
      const finAnterior = new Date(datos.periodo.inicio.getTime() - 1)
      const inicioAnterior = new Date(finAnterior.getTime() - duracion + 1)
      const vAnterior = visitas.filter(v => esEntrada(v) && new Date(v.created_at) >= inicioAnterior && new Date(v.created_at) <= finAnterior).length
      const cAnterior = contactos.filter(c => esConsultaAtribuida(c) && new Date(c.created_at) >= inicioAnterior && new Date(c.created_at) <= finAnterior).length
      const convAnterior = vAnterior > 0 ? Number((cAnterior / vAnterior * 100).toFixed(1)) : null
      const delta = conversion === null || convAnterior === null ? null : Number((conversion - convAnterior).toFixed(1))
      const deltaHtml = delta === 0
        ? '<div style="font-size:.58rem;color:rgba(255,255,255,.45);margin-top:.2rem;">Sin variación vs período anterior</div>'
        : delta !== null
          ? `<div style="font-size:.58rem;color:${delta>0?'#6ee89a':'#d9825b'};margin-top:.2rem;">${delta>0?'↑':'↓'} ${Math.abs(delta)} pts vs período anterior</div>`
          : (conversion !== null && conversion > 0 ? '<div style="font-size:.58rem;color:#6ee89a;margin-top:.2rem;">Actividad nueva</div>' : '')
      return `
        <div class="pv-panel">
          <div class="pv-panel-head">
            <div>
              <div class="pv-panel-titulo" id="pvPanelConv30Tit">Conversión atribuible · ${esc(datos.periodo.etiqueta)}</div>
              <div class="pv-panel-sub">Consultas QR/link ÷ interacciones QR/link × 100.</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:1.6rem;font-weight:300;color:#e8c96a;line-height:1;">${conversion === null ? '—' : `${conversion}%`}</div>
              ${deltaHtml}
            </div>
          </div>
          ${totalInteracciones > 0 ? `<div class="pv-panel-chart"><canvas id="pvPanelConv30"></canvas></div>
            <div class="pv-panel-foot" style="display:flex;gap:1.2rem;font-size:.62rem;color:rgba(255,255,255,.4);">
              <span><strong style="color:#7aaeff;">${totalInteracciones}</strong> interacciones</span>
              <span><strong style="color:#e8c96a;">${totalConsultas}</strong> consultas</span>
            </div>`
            : `<div class="pv-panel-empty"><div><div class="pv-panel-empty-mark"></div>Sin interacciones en el período.</div></div>`}
        </div>`
    }

    function panelOrigenConsultas(datos) {
      const qr = datos.contactosPeriodo.filter(v => clasificarVia(v) === 'qr').length
      const link = datos.contactosPeriodo.filter(v => clasificarVia(v) === 'link').length
      const directo = datos.contactosPeriodo.filter(v => clasificarVia(v) === 'directo').length
      const manual = datos.contactosPeriodo.filter(v => clasificarVia(v) === 'manual').length
      const sinVia = datos.contactosPeriodo.filter(v => clasificarVia(v) === 'sin_via').length
      const total = qr + link + directo + manual + sinVia
      const items = [
        { key:'qr', label:'QR físico', color:'#50c878', n: qr },
        { key:'link', label:'Link compartido', color:'#6495ed', n: link },
        { key:'directo', label:'Directo', color:'rgba(245,243,240,.55)', n: directo },
        { key:'sin_via', label:'Sin vía', color:'#8a8a82', n: sinVia },
        { key:'manual', label:'Carga manual', color:'#c9a84c', n: manual },
      ].filter(i => i.n > 0)
      if (total === 0) return `
        <div class="pv-panel">
          <div class="pv-panel-head"><div>
            <div class="pv-panel-titulo">Origen de las consultas · ${esc(datos.periodo.etiqueta)}</div>
            <div class="pv-panel-sub">QR, enlace, directa, sin vía y carga manual sin mezclar.</div>
          </div></div>
          <div class="pv-panel-empty"><div><div class="pv-panel-empty-mark"></div>Todavía no hay consultas en el período.</div></div>
        </div>`
      const filas = items.map(i => {
        const pct = total > 0 ? (i.n / total * 100) : 0
        return `<div class="pv-origen-row">
          <div>
            <div class="pv-origen-label"><span class="pv-origen-dot" style="background:${i.color};color:${i.color};"></span>${esc(i.label)}</div>
            <div class="pv-origen-bar-wrap"><div class="pv-origen-bar" style="width:${pct.toFixed(1)}%;background:${i.color};"></div></div>
          </div>
          <div class="pv-origen-val">
            <div class="pv-origen-val-n">${i.n.toLocaleString('es-AR')}</div>
            <div class="pv-origen-val-p">${pct.toFixed(1)}%</div>
          </div>
        </div>`
      }).join('')
      return `
        <div class="pv-panel">
          <div class="pv-panel-head"><div>
            <div class="pv-panel-titulo">Origen de las consultas · ${esc(datos.periodo.etiqueta)}</div>
            <div class="pv-panel-sub">${total.toLocaleString('es-AR')} consultas, separadas por origen.</div>
          </div></div>
          <div class="pv-origen-list">${filas}</div>
        </div>`
    }

    function panelRendimientoPeriodo(datos) {
      const unidades = unidadesTarjetaActiva()
      if (usaPanelActivo) {
        const cubiertos=new Set(unidades.flatMap(u=>[...u.codigos]))
        const historicos=new Set([...datos.visitasAtribuibles,...datos.consultasAtribuibles].map(v=>v.canal_ref).filter(x=>x&&!cubiertos.has(x)))
        if (historicos.size) unidades.push({nombre:'Otros códigos históricos',codigo:'',color:'#8a8a82',codigos:historicos})
      }
      if (!unidades.length) return `
        <div class="pv-panel">
          <div class="pv-panel-head"><div>
            <div class="pv-panel-titulo">Rendimiento por destino · ${esc(datos.periodo.etiqueta)}</div>
            <div class="pv-panel-sub">Propiedades y canales generales, identificados por tipo.</div>
          </div></div>
          <div class="pv-panel-empty"><div><div class="pv-panel-empty-mark"></div>Aún no tenés canales asignados.</div></div>
        </div>`
      const rows = unidades.map(unidad => {
        const scansDigitales = datos.visitasAtribuibles.filter(v => unidad.codigos.has(v.canal_ref)).length
        const slotConsWeb = datos.consultasAtribuibles.filter(c => contactoPerteneceUnidad(c, unidad, unidades)).length
        const conv = scansDigitales > 0 ? Number((slotConsWeb/scansDigitales*100).toFixed(1)) : 0
        return { codigo: unidad.codigo, nombre: unidad.nombre, tipo:unidad.propiedadId?'Propiedad':usaPanelActivo?(unidad.codigo||'Histórico'):'Canal general', color: unidad.color, scansDigitales, consultas: slotConsWeb, conv }
      }).sort((a,b) => b.scansDigitales - a.scansDigitales || b.consultas - a.consultas)
      return `
        <div class="pv-panel">
          <div class="pv-panel-head"><div>
            <div class="pv-panel-titulo">Rendimiento por destino · ${esc(datos.periodo.etiqueta)}</div>
            <div class="pv-panel-sub">Ordenado por interacciones atribuibles.</div>
          </div></div>
          <div class="pv-rank-head"><span>#</span><span>Destino</span><span class="r">Int.</span><span class="r">Cons.</span><span class="r">Conv.</span></div>
          ${rows.map((r,i) => `
            <div class="pv-rank-row">
              <div class="pv-rank-pos">${i+1}</div>
              <div class="pv-rank-nombre"><span class="pv-rank-dot" style="background:${r.color};color:${r.color};"></span><span>${esc(r.nombre)}<small style="display:block;color:rgba(255,255,255,.35);font-size:.55rem;margin-top:.1rem;">${esc(r.tipo)}</small></span></div>
              <div class="pv-rank-num" style="color:${r.color};">${r.scansDigitales}</div>
              <div class="pv-rank-num" style="color:#e8c96a;">${r.consultas}</div>
              <div class="pv-rank-conv">${r.scansDigitales>0?r.conv+'%':'—'}</div>
            </div>`).join('')}
        </div>`
    }

    // ── Canal activo: derivación manual ───────────────────────────────────────
    let _derFocoAnterior = null

    function canalesElegiblesParaDerivar() {
      return principalesElegiblesPropias().filter(({ canal }) => canal.activo === true)
    }

    function principalesElegiblesPropias() {
      return canales.map(canal => {
        const principales = misSlots.filter(r =>
          r.canal_id === canal.id && r.punto_tipo === 'principal' && r.activo && r.codigo === canal.codigo)
        return principales.length === 1 ? { canal, principal: principales[0] } : null
      }).filter(Boolean)
    }

    window.cerrarDerivar = function() {
      const modal = document.getElementById('derModal')
      if (!modal) return
      modal.hidden = true
      document.body.style.overflow = ''
      const errorEl = document.getElementById('derError')
      if (errorEl) errorEl.textContent = ''
      if (_derFocoAnterior?.focus) _derFocoAnterior.focus()
    }

    window.abrirDerivar = async function() {
      const elegibles = canalesElegiblesParaDerivar()
      if (!elegibles.length) {
        alert('No hay una referencia principal elegible en tus canales. Pedile al administrador que revise las guardas.')
        return
      }

      let proyectosActivos, propiedadesActivas
      try {
        ;[proyectosActivos, propiedadesActivas] = await Promise.all([
          cargarKeyset('proyectos activos', (cursor, contar) => {
            let q = supabase.from('proyectos')
              .select('id,nombre,slug,estado', { count: contar ? 'exact' : undefined })
              .eq('estado', 'activo').order('id').limit(PAGE_SIZE)
            if (cursor) q = q.gt('id', cursor.id)
            return q
          }, fila => ({id:fila.id})),
          cargarKeyset('propiedades activas para derivación', (cursor, contar) => {
            let q = supabase.from('propiedades')
              .select('id,titulo', { count: contar ? 'exact' : undefined })
              .eq('activa', true).order('id').limit(PAGE_SIZE)
            if (cursor) q = q.gt('id', cursor.id)
            return q
          }, fila => ({id:fila.id}))
        ])
      } catch (error) {
        alert('No se pudo cargar el catálogo de destinos: ' + error.message)
        return
      }

      _derFocoAnterior = document.activeElement
      ;['derNombre','derEmail','derTel','derNota'].forEach(id => { document.getElementById(id).value = '' })
      document.getElementById('derError').textContent = ''

      const canalSelect = document.getElementById('derCanal')
      canalSelect.innerHTML = elegibles.map(({ canal }) => `<option value="${esc(canal.id)}">${esc(canal.nombre)}</option>`).join('')
      canalSelect.disabled = elegibles.length === 1

      document.getElementById('derDestino').innerHTML = '<option value="">Sin destino — consulta general</option>'
        + propiedadesActivas.map(p => `<option value="prop:${esc(p.id)}">Propiedad · ${esc(p.titulo)}</option>`).join('')
        + (proyectosActivos || []).filter(p => p.slug).map(p => `<option value="proy:${esc(p.slug)}">Proyecto · ${esc(p.nombre)}</option>`).join('')

      document.getElementById('derModal').hidden = false
      document.body.style.overflow = 'hidden'
      requestAnimationFrame(() => document.getElementById('derNombre').focus())
    }

    window.guardarDerivacion = async function() {
      const btn = document.getElementById('derGuardar')
      if (btn.disabled) return
      const nombre = document.getElementById('derNombre').value.trim()
      const email = document.getElementById('derEmail').value.trim()
      const telefono = document.getElementById('derTel').value.trim()
      const canalId = document.getElementById('derCanal').value
      const destino = document.getElementById('derDestino').value
      const nota = document.getElementById('derNota').value.trim()
      const errorEl = document.getElementById('derError')
      errorEl.textContent = ''

      if (!nombre || !email || !telefono) {
        errorEl.textContent = 'Nombre, email y teléfono son obligatorios.'
        return
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        errorEl.textContent = 'Ingresá un email válido.'
        return
      }

      const elegibles = canalesElegiblesParaDerivar()
      const seleccion = elegibles.find(({ canal }) => canal.id === canalId)
      if (!seleccion) {
        errorEl.textContent = 'El canal elegido ya no tiene una principal elegible.'
        return
      }

      const fila = {
        nombre,
        email,
        telefono,
        mensaje: nota || null,
        propiedad_id: destino.startsWith('prop:') ? destino.slice(5) : null,
        proyecto_slug: destino.startsWith('proy:') ? destino.slice(5) : null,
        canal_ref: seleccion.principal.codigo,
        canal_via: null,
        origen: 'manual',
        estado: 'nueva',
      }

      btn.disabled = true
      btn.textContent = 'Guardando…'
      try {
        const { error } = await supabase.from('contactos').insert(fila)
        if (error) {
          errorEl.textContent = 'No se pudo guardar: ' + (error.message || 'error desconocido')
          return
        }
        window.cerrarDerivar()
        await window.actualizarPanelSeguro({ automatico:false })
      } catch (error) {
        errorEl.textContent = 'No se pudo guardar: ' + (error?.message || 'error de conexión')
      } finally {
        btn.disabled = false
        btn.textContent = 'Guardar'
      }
    }

    document.addEventListener('keydown', event => {
      const modal = document.getElementById('derModal')
      if (event.key === 'Escape' && modal && !modal.hidden) window.cerrarDerivar()
    })

    // ── Canal activo: tabla de contactos enriquecida ─────────────────────────
    function renderContactosActivo_pv(contactos) {
      const limiteVisible = 50
      const contactosOrdenados = [...contactos].sort((a, b) => {
        const porFecha = new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        return porFecha || String(b.id || '').localeCompare(String(a.id || ''))
      })
      const nombreSlot = {}
      ;(misSlots || []).forEach(s => {
        // El aliado ve el nombre del COMERCIO, nunca el del punto QR (interno).
        const _canalDelSlot = canales.find(c => c.id === s.canal_id)
        nombreSlot[s.codigo] = _canalDelSlot ? _canalDelSlot.nombre : s.codigo
      })
      canales.forEach(c => { if (!nombreSlot[c.codigo]) nombreSlot[c.codigo] = c.nombre })

      const filas = contactosOrdenados.length
        ? contactosOrdenados.slice(0, limiteVisible).map(c => `
          <tr data-contacto-id="${esc(c.id)}">
            <td style="width:10px">${(c.estado||'nueva')==='nueva' ? '<div class="pv-dot-nueva"></div>' : ''}</td>
            <td class="pv-fecha">${fmt(c.created_at)}</td>
            <td>
              <span style="font-weight:500">${esc(c.nombre)}</span>
              ${c.mensaje ? `<span style="display:block;font-size:.62rem;color:rgba(255,255,255,.35);margin-top:.1rem;">${esc(c.mensaje.slice(0,60))}${c.mensaje.length > 60 ? '…':''}</span>` : ''}
            </td>
            <td style="font-size:.7rem;color:rgba(255,255,255,.55);">${esc(c.propiedades?.titulo || c.proyecto_slug || '—')}</td>
            <td><span style="font-family:monospace;font-size:.65rem;color:#c9a84c;">${esc(nombreSlot[c.canal_ref] || c.canal_ref || '—')}</span></td>
            <td><span class="pv-via ${c.origen==='manual' ? '' : (c.canal_via==='qr'?'qr':c.canal_via==='link'?'link':'')}"${(c.origen==='manual'||(c.canal_via!=='qr'&&c.canal_via!=='link')) ? ' style="color:rgba(245,243,240,.6)"' : ''}><span class="pv-via-mark"${(c.origen==='manual'||(c.canal_via!=='qr'&&c.canal_via!=='link')) ? ' style="background:rgba(245,243,240,.45)"' : ''}></span>${c.origen==='manual'?'Manual':(c.canal_via==='qr'?'QR':c.canal_via==='link'?'Link':c.canal_via==='directo'||c.canal_via==='directa'||!c.canal_ref?'Directo':'Sin vía')}</span></td>
            <td><span class="estado-badge estado-${esc(c.estado||'nueva')}">${esc(ESTADO_LABEL[c.estado]||'Nueva')}</span></td>
          </tr>`).join('')
        : '<tr><td colspan="7"><div class="pv-empty"><div class="pv-empty-mark"></div>Aún no hay consultas generadas desde tus slots.</div></td></tr>'

      return `
        <div class="pv-sec">
          <div class="pv-sec-head">
            <div>
              <div class="pv-sec-titulo">Consultas generadas</div>
              <div class="pv-sec-sub">Oportunidades de comisión vinculadas a tu actividad comercial.</div>
            </div>
            <button class="qr-slot-btn" onclick="abrirDerivar()">＋ Derivar cliente</button>
          </div>
          <div style="overflow-x:auto">
            <table class="pv-tabla">
              <thead><tr>
                <th></th><th>Fecha</th><th>Consulta</th><th>Propiedad</th><th>Slot</th><th>Origen</th><th>Estado</th>
              </tr></thead>
              <tbody>${filas}</tbody>
            </table>
          </div>
          ${contactos.length > limiteVisible ? `<div class="pv-sec-sub" style="margin-top:.55rem">Mostrando ${limiteVisible.toLocaleString('es-AR')} de ${contactos.length.toLocaleString('es-AR')} consultas. Los totales y gráficos incluyen todas.</div>` : ''}
        </div>
        <div class="der-modal" id="derModal" hidden onclick="if(event.target===this) cerrarDerivar()">
          <section class="der-card" role="dialog" aria-modal="true" aria-labelledby="derTitulo">
            <div class="der-head">
              <div><div class="der-title" id="derTitulo">Derivar cliente</div><div class="der-sub">Crea una consulta nueva vinculada a uno de tus canales.</div></div>
              <button class="der-close" type="button" onclick="cerrarDerivar()" aria-label="Cerrar">✕</button>
            </div>
            <div class="der-grid">
              <label class="der-field">Nombre *<input class="der-input" id="derNombre" autocomplete="name"></label>
              <label class="der-field">Email *<input class="der-input" id="derEmail" type="email" autocomplete="email"></label>
              <label class="der-field">Teléfono *<input class="der-input" id="derTel" autocomplete="tel"></label>
              <label class="der-field">Canal<select class="der-input" id="derCanal"></select></label>
              <label class="der-field full">Destino<select class="der-input" id="derDestino"></select></label>
              <label class="der-field full">Nota<textarea class="der-input" id="derNota" placeholder="Observación opcional"></textarea></label>
            </div>
            <div class="der-error" id="derError" aria-live="polite"></div>
            <div class="der-actions">
              <button class="qr-slot-btn" type="button" onclick="cerrarDerivar()">Cancelar</button>
              <button class="qr-slot-btn" id="derGuardar" type="button" onclick="guardarDerivacion()">Guardar</button>
            </div>
          </section>
        </div>`
    }

    // ── Mensajes: toggle y respuesta ──
    window.toggleMsg = mensajeId => {
      const domId = mensajeDomId(mensajeId)
      const body = document.getElementById(`${domId}-body`)
      const head = document.getElementById(`${domId}-head`)
      if (!body || !head) return
      const abrir = !body.classList.contains('open')
      body.classList.toggle('open', abrir)
      head.setAttribute('aria-expanded', String(abrir))
      if (abrir) mensajesAbiertos.add(mensajeId); else mensajesAbiertos.delete(mensajeId)
      document.getElementById(`${domId}-dot`)?.classList.add('leido')
    }

    window.enviarRespuesta = async (btn, mensajeId) => {
      const domId = mensajeDomId(mensajeId)
      const input = document.getElementById(`${domId}-input`)
      const status = document.getElementById(`${domId}-status`)
      if (!input || !btn) return
      const cuerpo = input.value.trim()
      if (!cuerpo) return
      // Una respuesta del usuario invalida cualquier snapshot que ya estuviera
      // viajando: ese resultado no puede borrar una confirmación más nueva.
      refreshGeneration++
      btn.disabled = true
      btn.textContent = 'Enviando...'
      if (status) status.textContent = ''
      try {
        const { error } = await supabase.from('mensajes_respuestas').insert({
          mensaje_id: mensajeId,
          usuario_id: userId,
          cuerpo
        })
        if (error) throw error
        input.value = ''
        const mensaje = misMensajes.find(item => item.id === mensajeId)
        if (mensaje) {
          if (!Array.isArray(mensaje.mensajes_respuestas)) mensaje.mensajes_respuestas = []
          mensaje.mensajes_respuestas.push({
            id:`local-${Date.now()}`,
            mensaje_id:mensajeId,
            cuerpo,
            created_at:new Date().toISOString()
          })
        }
        const replyArea = input.parentNode
        const newItem = document.createElement('div')
        newItem.className = 'reply-item-colab'
        newItem.innerHTML = `<div class="reply-cuerpo">${esc(cuerpo)}</div><div class="reply-meta">Ahora</div>`
        replyArea.insertBefore(newItem, input)
        if (status) status.textContent = 'Respuesta enviada.'
      } catch (error) {
        console.error('[mensajes] No se pudo confirmar la respuesta:', error)
        if (status) status.textContent = 'No pudimos confirmar el envío. Conservamos tu texto; verificá Mensajes antes de reintentar.'
      } finally {
        btn.textContent = 'Enviar respuesta'
        btn.disabled = false
        if (!input.value) queueMicrotask(() => window.actualizarPanelSeguro({ automatico:false }))
      }
    }

    // Refresco único y atómico: arma una generación completa en memoria y recién
    // entonces la publica. Ante error conserva el último snapshot sano y su DOM.
    let refreshEnCurso = false
    let refreshPendiente = false
    let refreshTimer = null
    let refreshGeneration = 0

    function capturarEstadoVisual() {
      const borradores = {}
      document.querySelectorAll('.reply-input[id]').forEach(el => { if (el.value) borradores[el.id] = el.value })
      return {
        periodo: window._pvPeriodoAplicado || document.querySelector('.pv-flt-btn.activo')?.dataset?.dias || null,
        desde: window._pvCustomAplicadoDesde || '',
        hasta: window._pvCustomAplicadoHasta || '',
        borradorDesde: document.getElementById('pvEvolDesde')?.value || '',
        borradorHasta: document.getElementById('pvEvolHasta')?.value || '',
        customAbierto: document.getElementById('pvFltCustom')?.style.display !== 'none',
        seriesOcultas: window._pvSlotHidden || {},
        seriesPanelOcultas: window._pvPanelHidden || {},
        mensajesAbiertos: [...mensajesAbiertos],
        borradores,
        detalleAbierto: document.querySelector('.pv-detalle')?.open === true,
        foco: document.activeElement?.id || null,
        scrollY: window.scrollY
      }
    }

    function hayEdicionEnCurso() {
      if (document.body.classList.contains('pa-active') && document.querySelector('.pa-dialog[open],#paWork [data-tool-form]')) return true
      const modal = document.getElementById('derModal')
      if (modal && !modal.hidden) return true
      return [...document.querySelectorAll('.reply-input')].some(el => el.value.trim())
    }

    function adjuntarRespuestas(mensajes, respuestas) {
      const porMensaje = new Map()
      respuestas.forEach(r => {
        if (!porMensaje.has(r.mensaje_id)) porMensaje.set(r.mensaje_id, [])
        porMensaje.get(r.mensaje_id).push(r)
      })
      mensajes.forEach(m => { m.mensajes_respuestas = porMensaje.get(m.id) || [] })
      return mensajes
    }

    async function cargarSnapshotActualizado() {
      const canalesNuevos = await cargarKeyset('canales', (cursor, contar) => {
        let q = supabase.from('canales')
          .select('id,codigo,nombre,activo,ciudad,provincia,latitud,longitud,color_index,destino', { count: contar ? 'exact' : undefined })
          .eq('user_id', userId).order('nombre').order('id').limit(PAGE_SIZE)
        if (cursor) q = despuesAsc(q, 'nombre', cursor.nombre, 'id', cursor.id)
        return q
      }, fila => ({nombre:fila.nombre,id:fila.id}))
      if (!canalesNuevos.length) throw new Error('La actualización no devolvió canales asignados.')

      const idsNuevos = canalesNuevos.map(c => c.id)
      const codigosNuevos = canalesNuevos.map(c => c.codigo)
      const referenciasNuevas = await cargarPorBloques('referencias', idsNuevos, (ids, bloque) => cargarKeyset(`referencias [${bloque + 1}]`, (cursor, contar) => {
        let q = supabase.from('referencias')
          .select('id,codigo,nombre,destino,activo,proyecto_slug,canal_id,punto_tipo,created_at', { count: contar ? 'exact' : undefined })
          .in('canal_id', ids).order('created_at').order('id').limit(PAGE_SIZE)
        if (cursor) q = despuesAsc(q, 'created_at', cursor.created_at, 'id', cursor.id)
        return q
      }, fila => ({created_at:fila.created_at,id:fila.id})))
      const relacionesPropiedadNuevas = esPasivo ? [] : await cargarRelacionesPropiedadActiva()
      validarRelacionesPropiedad(relacionesPropiedadNuevas, referenciasNuevas)
      const mapaRelacionesPropiedadNuevo = crearMapaRelacionesPropiedad(relacionesPropiedadNuevas)

      const codigoCanalNuevo = Object.fromEntries(canalesNuevos.map(c => [c.id, c.codigo]))
      referenciasNuevas.forEach(ref => {
        if (ref.proyecto_slug) return
        const prefijo = `${codigoCanalNuevo[ref.canal_id] || ''}-`
        ref.proyecto_slug = ref.codigo.startsWith(prefijo) ? ref.codigo.slice(prefijo.length) : ref.codigo
      })
      const codigosFiltro = [...new Set([...referenciasNuevas.map(r => r.codigo), ...codigosNuevos])]
      const slugs = [...new Set(referenciasNuevas.map(r => r.proyecto_slug).filter(Boolean))]
      const propiedadIds = [...new Set(referenciasNuevas
        .filter(r => r.activo !== false)
        .map(r => propiedadIdDeSlot(r, mapaRelacionesPropiedadNuevo))
        .filter(Boolean))]

      const cargarVisitas = () => cargarPorBloques('visitas', codigosFiltro, (refs, bloque) => cargarKeyset(`visitas [${bloque + 1}]`, (cursor, contar) => {
        let q = supabase.from('visitas')
          .select('id,created_at,canal_via,canal_ref', { count: contar ? 'exact' : undefined })
          .in('canal_ref', refs).order('created_at', {ascending:false}).order('id', {ascending:false}).limit(PAGE_SIZE)
        if (cursor) q = despuesDesc(q, 'created_at', cursor.created_at, 'id', cursor.id)
        return q
      }, fila => ({created_at:fila.created_at,id:fila.id})))
      const cargarContactos = () => esPasivo ? cargarContactosPasivos() : cargarPorBloques('contactos', codigosFiltro, (refs, bloque) => cargarKeyset(`contactos [${bloque + 1}]`, lecturaInmobiliaria((cursor, contar, camposInmobiliaria) => {
        let q = supabase.from('contactos')
          .select('id,created_at,fecha,nombre,mensaje,estado,origen,canal_ref,canal_via,propiedad_id,proyecto_slug,'+(camposInmobiliaria?'lote_id,':'')+'persona_id,fecha_cierre,propiedades(titulo)', { count: contar ? 'exact' : undefined })
          .in('canal_ref', refs).order('created_at', {ascending:false}).order('id', {ascending:false}).limit(PAGE_SIZE)
        if (cursor) q = despuesDesc(q, 'created_at', cursor.created_at, 'id', cursor.id)
        return q
      }), fila => ({created_at:fila.created_at,id:fila.id})))
      const cargarCampanas = () => cargarPorBloques('campañas', idsNuevos, (ids, bloque) => cargarKeyset(`campañas [${bloque + 1}]`, (cursor, contar) => {
        let q = supabase.from('campanas_canales')
          .select('canal_id,campana_id,campanas(nombre,url_destino,activa,fecha_inicio,fecha_fin)', { count: contar ? 'exact' : undefined })
          .in('canal_id', ids).order('campana_id').order('canal_id').limit(PAGE_SIZE)
        if (cursor) q = despuesAsc(q, 'campana_id', cursor.campana_id, 'canal_id', cursor.canal_id)
        return q
      }, fila => ({campana_id:fila.campana_id,canal_id:fila.canal_id}), fila => `${fila.campana_id}:${fila.canal_id}`))
      const cargarMensajes = () => cargarKeyset('mensajes', (cursor, contar) => {
        let q = supabase.from('mensajes')
          .select('id,asunto,cuerpo,created_at', { count: contar ? 'exact' : undefined })
          .order('created_at', {ascending:false}).order('id', {ascending:false}).limit(PAGE_SIZE)
        if (cursor) q = despuesDesc(q, 'created_at', cursor.created_at, 'id', cursor.id)
        return q
      }, fila => ({created_at:fila.created_at,id:fila.id}))
      const cargarPropiedades = () => propiedadIds.length ? cargarPorBloques('propiedades vinculadas', propiedadIds, (ids, bloque) => cargarKeyset(`propiedades vinculadas [${bloque + 1}]`, (cursor, contar) => {
        let q = supabase.from('propiedades')
          .select('id,titulo,imagenes,dormitorios,banos,superficie_cubierta,superficie_total', { count: contar ? 'exact' : undefined })
          .in('id', ids).eq('activa', true).order('id').limit(PAGE_SIZE)
        if (cursor) q = q.gt('id', cursor.id)
        return q
      }, fila => ({id:fila.id}))) : Promise.resolve([])
      const cargarProyectos = () => slugs.length ? cargarPorBloques('proyectos referenciados', slugs, (grupo, bloque) => cargarKeyset(`proyectos referenciados [${bloque + 1}]`, lecturaInmobiliaria((cursor, contar, camposInmobiliaria) => {
        let q = supabase.from('proyectos')
          .select('id,slug,nombre,foto_portada'+(camposInmobiliaria?',ciudad':''), { count: contar ? 'exact' : undefined })
          .in('slug', grupo).order('id').limit(PAGE_SIZE)
        if (cursor) q = q.gt('id', cursor.id)
        return q
      }), fila => ({id:fila.id}))) : Promise.resolve([])
      const rpcTraza = esPasivo ? 'rpc_pasivo_trazabilidad_comercial_snapshot_v1' : 'rpc_activo_trazabilidad_comercial_snapshot_v1'
      const cargarTraza = () => cargarTrazabilidadSnapshot(rpcTraza)

      const [visitasNuevas, contactosNuevos, campanasNuevas, mensajesNuevos, propiedadesNuevas, proyectosNuevos, trazaNueva] = await Promise.all([
        cargarVisitas(), cargarContactos(), cargarCampanas(), cargarMensajes(), cargarPropiedades(), cargarProyectos(), cargarTraza()
      ])
      const idsMensajes = mensajesNuevos.map(m => m.id)
      const respuestasNuevas = idsMensajes.length ? await cargarPorBloques('respuestas', idsMensajes, (ids, bloque) => cargarKeyset(`respuestas [${bloque + 1}]`, (cursor, contar) => {
        let q = supabase.from('mensajes_respuestas')
          .select('id,mensaje_id,cuerpo,created_at', { count: contar ? 'exact' : undefined })
          .in('mensaje_id', ids).order('created_at').order('id').limit(PAGE_SIZE)
        if (cursor) q = despuesAsc(q, 'created_at', cursor.created_at, 'id', cursor.id)
        return q
      }, fila => ({created_at:fila.created_at,id:fila.id}))) : []

      const enCatalogo = crearFiltroDeCatalogo(canalesNuevos, referenciasNuevas)
      return {
        canales: canalesNuevos,
        referencias: referenciasNuevas,
        visitas: visitasNuevas.filter(enCatalogo),
        contactos: contactosNuevos.filter(enCatalogo),
        campanas: campanasNuevas.filter(canalEnCatalogo),
        mensajes: adjuntarRespuestas(mensajesNuevos, respuestasNuevas),
        propiedades: propiedadesNuevas,
        proyectos: proyectosNuevos,
        relacionesPropiedad: relacionesPropiedadNuevas,
        traza: trazaNueva
      }
    }

    const vaciarObjeto = objeto => Object.keys(objeto).forEach(clave => { delete objeto[clave] })

    function destruirVisualizaciones() {
      if (_pvChart4) { try { _pvChart4.destroy() } catch (_) {} ; _pvChart4 = null }
      if (_pvPanelAct) { try { _pvPanelAct.destroy() } catch (_) {} ; _pvPanelAct = null }
      if (_pvPanelConv) { try { _pvPanelConv.destroy() } catch (_) {} ; _pvPanelConv = null }
      if (_pvMiniMap) { try { _pvMiniMap.remove() } catch (_) {} ; _pvMiniMap = null }
      if (_pvLiveRAF) { cancelAnimationFrame(_pvLiveRAF); _pvLiveRAF = null }
      Object.keys(_slotCharts).forEach(id => {
        if (_slotCharts[id]) { try { _slotCharts[id].destroy() } catch (_) {} }
        delete _slotCharts[id]
      })
    }

    function publicarSnapshot(snapshot, estado, refreshActive = true) {
      destruirVisualizaciones()
      canales = snapshot.canales
      codigos = canales.map(c => c.codigo)
      canalIds = canales.map(c => c.id)
      misRefs = snapshot.referencias
      misSlots = misRefs.filter(canalEnCatalogo)
      refCodigos = misRefs.map(r => r.codigo)
      codigosRef = [...new Set([...refCodigos, ...codigos])]
      visitas = snapshot.visitas
      contactos = snapshot.contactos
      campanasRows = snapshot.campanas
      misMensajes = snapshot.mensajes
      propiedadesRows = snapshot.propiedades
      proyectosRows = snapshot.proyectos
      relacionesPropiedadRows = snapshot.relacionesPropiedad
      propiedadPorReferenciaId = crearMapaRelacionesPropiedad(relacionesPropiedadRows)
      filasTraza = snapshot.traza
      ahora = new Date()

      vaciarObjeto(canalCodigoMap)
      canales.forEach(c => { canalCodigoMap[c.id] = c.codigo })
      misSlots.forEach(slot => {
        if (!slot.proyecto_slug) {
          const prefijo = `${canalCodigoMap[slot.canal_id] || ''}-`
          slot.proyecto_slug = slot.codigo.startsWith(prefijo) ? slot.codigo.slice(prefijo.length) : slot.codigo
        }
      })
      ;[...misSlots].sort((a,b) => a.codigo.localeCompare(b.codigo)).forEach(s => colorDeSlot(s.codigo))

      comerciosDelAliado = canalesVisiblesPanel().map(c => {
        const refs = misSlots.filter(s => s.canal_id === c.id && s.activo !== false)
        const principal = refs.find(r => r.punto_tipo === 'principal') || refs[0]
        return {
          codigo:c.codigo,
          nombre:c.nombre,
          codigos:new Set([c.codigo, ...refs.map(r => r.codigo)]),
          color:(window.SPCanalColors?.colorCanalDesdeIndex ? window.SPCanalColors.colorCanalDesdeIndex(c.color_index) : null) || colorDeSlot(principal ? principal.codigo : c.codigo)
        }
      })
      derivedSlugs = [...new Set(misSlots.map(s => s.proyecto_slug).filter(Boolean))]

      vaciarObjeto(proyImgs)
      proyectosRows.forEach(p => { proyImgs[p.slug] = p })
      vaciarObjeto(propDataMap)
      vaciarObjeto(propDataById)
      propiedadesRows.forEach(p => {
        propDataMap[slugify(p.titulo)] = p
        propDataById[String(p.id).toLowerCase()] = p
      })

      totalScans = visitas.filter(esEntrada).length
      vaciarObjeto(campanaActiva)
      vaciarObjeto(campanaDestino)
      campanasRows.forEach(row => {
        const campana = row.campanas
        if (!campana?.activa) return
        const inicio = campana.fecha_inicio ? new Date(campana.fecha_inicio) : null
        const fin = campana.fecha_fin ? new Date(campana.fecha_fin) : null
        if ((!inicio || inicio <= ahora) && (!fin || fin >= ahora)) {
          campanaActiva[row.canal_id] = campana.nombre
          campanaDestino[row.canal_id] = campana.url_destino || null
        }
      })
      vaciarObjeto(refACanal)
      misRefs.forEach(r => { refACanal[r.codigo] = r.canal_id })

      headerCanalEl.hidden = esPasivo
      if (esPasivo) headerCanalEl.innerHTML = ''
      else headerCanalEl.innerHTML = `<div style="display:flex;align-items:center;gap:.65rem;"><div><strong>${esc(canalesVisiblesPanel()[0]?.nombre || 'Sin canales activos')}</strong>${canalesVisiblesPanel().length > 1 ? ` <span style="font-size:.65rem;opacity:.6;">+${canalesVisiblesPanel().length - 1} canales</span>` : ''}</div></div>`

      mensajesAbiertos.clear()
      const idsVigentes = new Set(misMensajes.map(m => m.id))
      ;(estado.mensajesAbiertos || []).forEach(id => { if (idsVigentes.has(id)) mensajesAbiertos.add(id) })
      window._pvSlotHidden = estado.seriesOcultas || {}
      window._pvPanelHidden = estado.seriesPanelOcultas || {}
      return renderizarPanelCompleto(estado, refreshActive)
    }

    const capturarSnapshotPublicado = () => ({
      canales,
      referencias:misRefs,
      visitas,
      contactos,
      campanas:campanasRows,
      mensajes:misMensajes,
      propiedades:propiedadesRows,
      proyectos:proyectosRows,
      relacionesPropiedad:relacionesPropiedadRows,
      traza:filasTraza
    })

    // El activo consulta métricas y cartera en un solo ciclo. El remontaje usa
    // los datos ya leídos por el módulo y no dispara una lectura recursiva.
    window.panelActivoCanal = {
      aplicarPeriodo({a, b}, hoy, etiqueta) {
        if (!usaPanelActivo) return
        // «Desde el inicio» incluye el primer registro de cualquier punto, aun inactivo.
        let desde = a
        if (!desde) {
          let primero = fechaInputAR(b).getTime()
          for (const filas of [visitas, contactos]) {
            for (const fila of filas) {
              const t = Date.parse(fila.created_at)
              if (t < primero) primero = t
            }
          }
          desde = claveDiaAR(primero)
        }
        const inicio = fechaInputAR(desde)
        const fin = hoy ? new Date() : fechaInputAR(b, '23:59:59.999')
        const dias = hoy ? 0 : Math.ceil((fin - inicio) / 86400000)
        renderGraficoPasivo(contactos, dias, null, null, { multiSlot: _modoMultiSlot(), desde:inicio, hasta:fin })
        const tag = document.getElementById('pvLiveTag')
        if (tag && !hoy) tag.textContent = etiqueta
        actualizarPanelesResumenActivo(inicio, fin, etiqueta)
        actualizarKpisActivo(inicio, fin)
        actualizarSlotCards(inicio, fin)
        if (misSlots.length) renderSlotMiniCharts(inicio, fin, etiqueta)
      },
      puntos() {
        const ids = new Set(canalesVisiblesPanel().map(c=>c.id))
        return {referencias:misSlots.filter(r=>ids.has(r.canal_id)).map(r=>({
          id:r.id,canal_id:r.canal_id,codigo:r.codigo,nombre:r.nombre,activo:r.activo,
          propiedad_id:propiedadIdDeSlot(r),destino:r.destino
        })),visitas,zonas:new Map(proyectosRows.map(p=>[p.slug,p.ciudad]))}
      },
      principal(canalId) {
        if (!usaPanelActivo || !canalesVisiblesPanel().some(c => c.id === canalId)) return null
        const r = canalesElegiblesParaDerivar().find(x => x.canal.id === canalId)?.principal
        if (!r || !/^[\w-]+$/.test(r.codigo)) return null
        return {id:r.id, canal_id:r.canal_id, codigo:r.codigo, destino:r.destino, url:linkQrCanonico(r.codigo)}
      },
      async principalVigente(punto) {
        const mismo = () => {
          const r = this.principal(punto.canal_id)
          return r?.id === punto.id && r.codigo === punto.codigo && r.destino === punto.destino
        }
        if (!mismo()) return false
        const [c,r] = await Promise.all([
          supabase.from('canales').select('id,codigo').eq('id',punto.canal_id).eq('user_id',userId).eq('activo',true).maybeSingle(),
          supabase.from('referencias').select('id,codigo,destino').eq('canal_id',punto.canal_id)
            .eq('punto_tipo','principal').eq('codigo',punto.codigo).eq('activo',true).maybeSingle()
        ])
        return !c.error && !r.error && c.data?.codigo === punto.codigo && r.data?.id === punto.id &&
          r.data.destino === punto.destino && mismo()
      },
      cuenta() {
        return {correo:session.user.email}
      },
      async referenciaVigente(punto) {
        if(!usaPanelActivo || slotActivoPorCodigo(punto.codigo)?.id!==punto.id)return false
        const {data:r,error}=await supabase.from('referencias').select('id,codigo,canal_id,destino,activo')
          .eq('id',punto.id).eq('canal_id',punto.canal_id).maybeSingle()
        return !error && r?.activo===true && r.codigo===punto.codigo && r.destino===punto.destino
      },
      async descargarQR(punto, autorizar) {
        if (!usaPanelActivo || typeof autorizar !== 'function') return false
        const {id,codigo,canal_id,destino} = punto
        const coincide = () => {
          const slot = slotActivoPorCodigo(codigo)
          return slot && slot.id === id && slot.canal_id === canal_id && slot.destino === destino
        }
        if (!coincide()) return false
        return descargarPngQR(linkQrCanonico(codigo), `qr-${codigo}.png`,
          { dark: '#000000', light: '#ffffff' }, async () => await autorizar() && coincide())
      },
      async prepararQR(id,codigo,canvas,width=144) {
        if (!usaPanelActivo || slotActivoPorCodigo(codigo)?.id!==id) throw Error('Punto no disponible')
        await QRCode.toCanvas(canvas,linkQrCanonico(codigo),{
          width,margin:4,errorCorrectionLevel:'H',color:{dark:'#000000',light:'#ffffff'}
        })
        if (width !== 144) { canvas.style.removeProperty('width'); canvas.style.removeProperty('height') }
      },
      read: cargarSnapshotActualizado,
      current: capturarSnapshotPublicado,
      async apply(snapshot) {
        const key=value=>JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
        if(key(snapshot)===key(capturarSnapshotPublicado()))return
        const estado=capturarEstadoVisual(),previous=capturarSnapshotPublicado()
        const restore=(await import('../js/panel-activo.mjs?v=2712periodo')).preserveActiveView()
        try {await publicarSnapshot(snapshot,estado,false)}
        catch(error){await publicarSnapshot(previous,estado,false);throw error}
        finally {restore?.()}
      }
    }

    function mostrarErrorRefresco(error) {
      let aviso = document.getElementById('pvRefreshError')
      if (!aviso) {
        aviso = document.createElement('div')
        aviso.id = 'pvRefreshError'
        aviso.className = 'empty-msg'
        aviso.setAttribute('role', 'alert')
        document.getElementById('mainContent')?.prepend(aviso)
      }
      aviso.textContent = `No se pudo actualizar el panel. Conservamos los últimos datos completos. ${error?.message || 'Error de conexión.'}`
    }

    window.actualizarPanelSeguro = async function({automatico = false} = {}) {
      // Una carga fallida sólo debe salir del aviso al reintentar la página.
      if (document.body.hasAttribute('data-error-panel')) return false
      // El panel activo montado tiene su propio sondeo sin repintado ciego.
      // El temporizador heredado conserva su comportamiento en los otros paneles.
      if (document.body.classList.contains('pa-active')) {
        if(automatico)return false
        await (await import('../js/panel-activo.mjs?v=2712periodo')).refreshActivePanel()
        return true
      }
      if (refreshEnCurso) {
        refreshPendiente = true
        return false
      }
      if (hayEdicionEnCurso()) return false
      refreshEnCurso = true
      const generacion = ++refreshGeneration
      try {
        const snapshot = await cargarSnapshotActualizado()
        if (generacion !== refreshGeneration) return false
        if (automatico && document.body.classList.contains('pa-active')) return false
        // Si el usuario empezó a editar durante la carga, se descarta esta
        // generación completa: nunca se pisa un borrador ni un modal abierto.
        if (hayEdicionEnCurso()) return false
        const estado = capturarEstadoVisual()
        const snapshotAnterior = capturarSnapshotPublicado()
        const restaurarActivo = document.body.classList.contains('pa-active')
          ? (await import('../js/panel-activo.mjs?v=2712periodo')).preserveActiveView() : null
        try {
          await publicarSnapshot(snapshot, estado)
        } catch (errorPublicacion) {
          try {
            await publicarSnapshot(snapshotAnterior, estado)
          } catch (errorRestauracion) {
            throw new Error(`Falló la publicación y también la restauración del panel: ${errorRestauracion?.message || errorRestauracion}`)
          }
          throw errorPublicacion
        } finally {
          restaurarActivo?.()
        }
        return true
      } catch (error) {
        console.error('[actualización] Se conserva el último snapshot sano:', error)
        if (generacion === refreshGeneration) mostrarErrorRefresco(error)
        return false
      } finally {
        refreshEnCurso = false
        if (refreshPendiente) {
          refreshPendiente = false
          if (!hayEdicionEnCurso()) queueMicrotask(() => window.actualizarPanelSeguro({ automatico:true }))
        }
      }
    }

    const restaurarEstadoVisual = estado => {
      if (!estado) return
      window._pvSlotHidden = estado.seriesOcultas || {}
      window._pvPanelHidden = estado.seriesPanelOcultas || {}
      const boton = estado.periodo ? document.querySelector(`.pv-flt-btn[data-dias="${estado.periodo}"]`) : null
      if (boton && estado.periodo === 'custom') {
        const desde = document.getElementById('pvEvolDesde'), hasta = document.getElementById('pvEvolHasta')
        if (desde) desde.value = estado.desde || ''
        if (hasta) hasta.value = estado.hasta || ''
        if (desde?.value && hasta?.value) window.pvAplicarFechas()
      } else if (boton) boton.click()
      const customForm = document.getElementById('pvFltCustom')
      if (customForm) customForm.style.display = estado.customAbierto ? '' : 'none'
      const borradorDesde = document.getElementById('pvEvolDesde'), borradorHasta = document.getElementById('pvEvolHasta')
      if (borradorDesde) borradorDesde.value = estado.borradorDesde || ''
      if (borradorHasta) borradorHasta.value = estado.borradorHasta || ''
      Object.entries(estado.borradores || {}).forEach(([id, valor]) => { const el=document.getElementById(id); if(el) el.value=valor })
      const detalle = document.querySelector('.pv-detalle')
      if (detalle) detalle.open = estado.detalleAbierto === true
      requestAnimationFrame(() => {
        window.scrollTo(0, Number(estado.scrollY) || 0)
        if (estado.foco) document.getElementById(estado.foco)?.focus()
      })
    }

    refreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible') window.actualizarPanelSeguro({ automatico:true })
    }, REFRESH_MS)
    window.addEventListener('pagehide', () => {
      refreshGeneration++
      if (refreshTimer) clearInterval(refreshTimer)
      destruirVisualizaciones()
    }, { once:true })

    // Recién aquí están registrados los controles que usa el primer render.
    return primeraCarga
  })()

}

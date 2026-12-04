import { instalarControlesMoviles, mobile } from './movil.mjs?v=12';
import { instalarSatelites } from './satelites.mjs?v=6';
import { Viewer } from '@photo-sphere-viewer/core';
import { MarkersPlugin } from '@photo-sphere-viewer/markers-plugin';
import { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';
import { RADIO_CATALOGO, propiedadesPublicas, proyectosPublicos, normalizar, agruparPropiedades } from './catalogo.mjs?v=2';
import { cargarRelieve, creditoRelieve } from './relieve.mjs';

/* ================= Datos ================= */
const D = await (await fetch('/assets/recorridos/comarca/datos.json?v=dique-las-plumas-1')).json();
D.props = [];
D.loteos = [];
const RAD = Math.PI / 180, DEG = 180 / Math.PI, R = 6371008.8;
// Altura de referencia de las cámaras de Álamos (m s.n.m.). Valor de trabajo: NO VERIFICADO.
const DATUM = 300;
const DISTANCIA_CARTEL_COMPACTO = 4000;
// Isotipo blanco de la oficina, el mismo del recorrido de Álamos
const PICOS = '/assets/logos/picos-blanco.png';
// Oficina Sur Patagonian: mismo dato que el recorrido de Álamos (js/recorrido-aereo.mjs, OFFICE).
// Punto de la dirección en Google Maps, que el propio mapa marca como no preciso: UBICACIÓN APROXIMADA.
const OFFICE = { name: 'Oficina Sur Patagonian', addr: 'Av. San Martín 3229', ll: [-71.533981, -41.9591174], ele: 318, aprox: true };
// Coordenada del desarrollo usada en la maqueta aprobada. El catálogo
// público determina si además corresponde ofrecer una ficha y contarla.
const ALAMOS = { id: 'c7bdb818-d0d7-4291-bd7b-f219d5e2ee15', name: 'Álamos Productivo',
  city: 'El Bolsón', ll: [-71.536403, -41.9889966], ele: 282 };
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Fotos en alta (8k) sólo en pantallas grandes con textura suficiente
const gl = document.createElement('canvas').getContext('webgl');
const HI = matchMedia('(min-width: 900px)').matches && (gl?.getParameter(gl.MAX_TEXTURE_SIZE) || 0) >= 8192;

const stations = D.stations.map(s => ({
  ...s,
  // La 0316 mide su altura desde el despegue; las de Álamos desde el plano de referencia
  asl: s.asl ?? (s.id === 'v19' ? s.ground + s.h : s.h + DATUM),
}));
const byId = Object.fromEntries(stations.map(s => [s.id, s]));
const paradasDeLugar = new Set(D.places.map(p => p.stationId).filter(Boolean));
const q = new URLSearchParams(location.search);
// Variantes para comparar en el ensayo local, sobre la misma panorámica.
const cartelesLejanos = {
  sutil: { letra: 12, opacidad: 0.70 },
  equilibrado: { letra: 13, opacidad: 0.80 },
  destacado: { letra: 15, opacidad: 0.90 },
};
const compararCarteles = ['localhost', '127.0.0.1'].includes(location.hostname) && q.has('cartel');
let opcionCartel = compararCarteles && Object.hasOwn(cartelesLejanos, q.get('cartel')) ? q.get('cartel') : 'sutil';
const selectorCarteles = $('cartelPicker');
if (compararCarteles) {
  const marcarOpcion = () => selectorCarteles.querySelectorAll('button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.cartel === opcionCartel));
  });
  selectorCarteles.hidden = false;
  document.body.classList.add('comparando-carteles');
  marcarOpcion();
  selectorCarteles.addEventListener('click', event => {
    const boton = event.target.closest('button[data-cartel]');
    if (!boton || opcionCartel === boton.dataset.cartel) return;
    opcionCartel = boton.dataset.cartel;
    marcarOpcion();
    closePop(true);
    buildMarkers();
    fitLabels();
    saveUrl();
  });
}
let blue = q.get('h') === '1';
let photoRevision = 0;
const assetRoot = '/assets/recorridos/comarca';
// Las URLs canónicas pueden estar en la caché con la edición fotográfica anterior.
const mediaVersions = { v23: 3, v24: 2, v30: 2 };
const blueVersions = { ...mediaVersions, v18: 1, v24: 3, v26: 1, v27: 1, v28: 1, v30: 2, v35: 1, v40: 1, v41: 1, v42: 1, v43: 1 };
const mediaUrl = (s, url, night = false) => {
  const version = (night ? blueVersions : mediaVersions)[s.id];
  return version ? url + '?v=' + version : url;
};
const enHoraAzul = s => blue && s.horaAzul !== false;
const fastOf = s => mediaUrl(s, enHoraAzul(s) ? `${assetRoot}/media-2k-azul/${s.id}.jpg` : s.imgFast, enHoraAzul(s));
const midOf = s => mediaUrl(s, enHoraAzul(s) ? `${assetRoot}/cielo-web/${s.id}-hora-azul-4k.webp` : s.img, enHoraAzul(s));
const hiOf = s => mediaUrl(s, enHoraAzul(s) ? `${assetRoot}/cielo-web/${s.id}-hora-azul-8k.webp` : s.imgHi, enHoraAzul(s));

/* Propiedades: una dirección con varias unidades es un edificio */
let sites = [];
const TYPES = [
  ['casa', 'Casas'], ['departamento', 'Departamentos'], ['local', 'Locales'],
  ['campo', 'Campos y chacras'], ['terreno', 'Terrenos'], ['lote', 'Lotes'], ['oficina', 'Oficinas'],
  ['galpon', 'Galpones'], ['loteo', 'Loteos'], ['proyecto', 'Otros desarrollos'],
];

/* ================= Geometría ================= */
function distance([lo1, la1], [lo2, la2]) {
  const p1 = la1 * RAD, p2 = la2 * RAD, dp = p2 - p1, dl = (lo2 - lo1) * RAD;
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2));
}
function bearing([lo1, la1], [lo2, la2]) {
  const p1 = la1 * RAD, p2 = la2 * RAD, dl = (lo2 - lo1) * RAD;
  return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * DEG + 360) % 360;
}
const elevation = (d, dh) => Math.atan2(dh - (d * d) / (2 * R) * 0.87, d);
const wrap = a => ((a % 360) + 540) % 360 - 180;
const km = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString('es-AR', { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`;
const correction = s => ({ pan: -s.heading * RAD, tilt: (s.tilt || 0) * RAD, roll: (s.roll || 0) * RAD });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Posición de un punto del terreno vista desde la cámara actual
function aim(ll, ele) {
  const d = Math.max(1, distance(current.ll, ll));
  return { d, yaw: bearing(current.ll, ll), pitch: elevation(d, ele - current.asl) };
}

/* ================= Estado ================= */
const brandFace = () => `<span class="brand-face"><img src="${PICOS}" alt="" aria-hidden="true"></span>`;
const requestedStation = q.get('e');
// Enlaces compartidos antes de la selección. La Usina abre en San José, la toma conservada más cercana.
const retiredStations = new Map([
  ['v5', 'v9'], ['v6', 'v7'], ['v8', 'v7'], ['v10', 'v11'],
  ['v16', 'v17'], ['v21', 'v20'], ['v22', 'v20'],
]);
const stationId = retiredStations.get(requestedStation) ?? requestedStation;
let current = Object.hasOwn(byId, stationId) ? byId[stationId] : byId.v18;
const visitas = [];
const estacionAnterior = () => visitas.at(-1)?.estacion;
const officeButton = $('officeBtn');
const lens = { paisaje: q.get('paisaje') !== '0', propiedades: q.get('l') === 'p' };
const filter = { op: '', types: new Set(), city: '', beds: 0, fin: false };
let busy = false;
function enLocalidad(item) {
  return Boolean(current.locality && item.city) && normalizar(item.city) === normalizar(current.locality)
    && distance(current.ll, item.ll) <= RADIO_CATALOGO;
}

/* ================= Visor ================= */
const viewer = new Viewer({
  container: 'pano',
  panorama: fastOf(current),   // abre al instante en 2k y pasa a la foto nítida al terminar de cargar
  sphereCorrection: correction(current),
  defaultYaw: (q.has('y') ? +q.get('y') : current.entrada?.yaw ?? 150) * RAD,
  defaultPitch: (q.has('p') ? +q.get('p') : current.entrada?.pitch ?? -10) * RAD,
  defaultZoomLvl: q.has('z') ? +q.get('z') : 0,   // arranca abierto: el zoom lo decide la persona
  minFov: 25, maxFov: 90,
  navbar: false, loadingTxt: '', mousewheelCtrlKey: false, moveInertia: true,
  plugins: [
    [MarkersPlugin, {}],
    [GyroscopePlugin, { touchmove: true, absolutePosition: false }],
  ],
});
const markers = viewer.getPlugin(MarkersPlugin);
const gyro = viewer.getPlugin(GyroscopePlugin);

// moveSpeed también regula el ratón y el teclado. El ajuste dura sólo un arrastre con un dedo.
const giroBase = viewer.config.moveSpeed;
const giroConUnDedo = giroBase * 1.13;
function ajustarGiroPorEntrada(evento) {
  const arrastreTactil = evento.type === 'touchstart' && evento.touches.length === 1
    && viewer.container.contains(evento.target) && !gyro.isEnabled();
  const velocidad = arrastreTactil ? giroConUnDedo : giroBase;
  if (viewer.config.moveSpeed !== velocidad) viewer.setOption('moveSpeed', velocidad);
}
for (const tipo of ['touchstart', 'touchend', 'touchcancel', 'mousedown', 'keydown']) {
  window.addEventListener(tipo, ajustarGiroPorEntrada, { capture: true, passive: true });
}

/* ===== Brújula en cinta, como en el recorrido de Álamos: rumbo arriba al centro
   y marcas doradas hacia las otras fotos ===== */
const PX_DEG = 2;
function buildTape() {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  let h = '';
  for (let d = -360; d <= 720; d += 45) {
    const nm = names[((d / 45) % 8 + 8) % 8];
    h += `<span class="${nm === 'N' ? 'n' : ''}" style="left:${(d + 360) * PX_DEG}px">${nm}</span>`;
  }
  $('tape').innerHTML = h;
  updateTape();
}
function updateTape() {
  const yaw = viewer.getPosition().yaw * DEG;
  $('tape').style.transform = `translateX(${-(((yaw % 360) + 360) % 360 + 360) * PX_DEG + $('tapeWin').clientWidth / 2}px)`;
}
viewer.addEventListener('position-updated', updateTape);

// Etiquetas que se saldrían por la derecha se dan vuelta hacia la izquierda del tallo
let fitQueued = false;
function fitLabels() {
  if (fitQueued) return; fitQueued = true;
  requestAnimationFrame(() => {
    fitQueued = false;
    $('pano').querySelectorAll('.dev,.poi,.office').forEach(el => {
      const t = el.querySelector('.dev-t,.poi-t,.office-t'); if (!t) return;
      const bounds = el.getBoundingClientRect();
      const anchor = bounds.left + bounds.width / 2;
      const brand = t.querySelector('.label-brand');
      if (brand) {
        // Al alcanzar un borde se desplaza el rótulo completo, conservando el logo a la izquierda.
        const naturalLeft = anchor - brand.offsetWidth / 2;
        const visibleLeft = Math.max(12, Math.min(naturalLeft, innerWidth - 12 - t.offsetWidth));
        t.style.setProperty('--label-shift', (visibleLeft - naturalLeft) + 'px');
        return;
      }
      const reach = t.offsetWidth - 7;
      const fitsRight = anchor + reach <= innerWidth - 16, fitsLeft = anchor - reach >= 16;
      el.classList.toggle('flip', !fitsRight && fitsLeft);
      // si no entra de ningún lado (pantallas angostas), el texto se centra sobre el tallo
      el.classList.toggle('mid', !fitsRight && !fitsLeft);
    });
    const pano = $('pano');
    const marco = pano.getBoundingClientRect();
    const visibles = selector => Array.from(pano.querySelectorAll(selector)).filter(el => {
      const marcoMarcador = el.closest('.psv-marker');
      return marcoMarcador && getComputedStyle(marcoMarcador).display !== 'none'
        && getComputedStyle(marcoMarcador).visibility !== 'hidden' && marcoMarcador.getClientRects().length;
    });
    const ocupados = visibles('.office-t,.pin .brand-face,.bldg .h,.ring').map(el => el.getBoundingClientRect());
    const margen = 6;
    const cruzaX = (a, b) => a.left < b.right + margen && a.right > b.left - margen;
    // Se conserva el rombo en su coordenada. Las marcas cercanas entre sí se
    // distribuyen hacia el suelo; sólo usan el otro lado si se salen de la foto.
    for (const etiqueta of visibles('.dev-t')) {
      const dev = etiqueta.parentElement;
      const ancla = dev.getBoundingClientRect();
      const r = etiqueta.getBoundingClientRect();
      const tallo = parseFloat(dev.style.getPropertyValue('--stem'));
      const vecinos = ocupados.filter(b => cruzaX(r, b)).sort((a, b) => a.top - b.top);
      let top = ancla.bottom + tallo;
      for (const b of vecinos) {
        if (top + r.height > b.top - margen && top < b.bottom + margen) top = b.bottom + margen;
      }
      const arriba = top + r.height > marco.bottom && ancla.bottom <= marco.bottom;
      if (arriba) {
        top = ancla.top - tallo - r.height;
        for (const b of vecinos.reverse()) {
          if (top + r.height > b.top - margen && top < b.bottom + margen) top = b.top - margen - r.height;
        }
      }
      dev.classList.toggle('hacia-arriba', arriba);
      const salto = arriba ? ancla.top - tallo - r.height - top : top - ancla.bottom - tallo;
      dev.style.setProperty('--salto', Math.max(0, salto) + 'px');
      ocupados.push({left:r.left, right:r.right, top, bottom:top + r.height});
    }
    for (const etiqueta of visibles('.road,.poi-t,.peak')) {
      const r = etiqueta.getBoundingClientRect();
      const tapada = ocupados.some(b => cruzaX(r, b) && r.top < b.bottom + margen && r.bottom > b.top - margen);
      (etiqueta.closest('.poi') || etiqueta).classList.toggle('rotulo-oculto', tapada);
      if (!tapada) ocupados.push(r);
    }
  });
}
viewer.addEventListener('render', fitLabels);

// En pantallas táctiles, destacar el rótulo que se está mirando al detener el giro.
const touchPointer = matchMedia('(pointer:coarse)');
let centeredDevelopment = null, centerTimer;
function scheduleCenterHighlight() {
  clearTimeout(centerTimer);
  centeredDevelopment?.classList.remove('in-view');
  centeredDevelopment = null;
  if (!touchPointer.matches) return;
  centerTimer = setTimeout(() => {
    const view = $('pano').getBoundingClientRect();
    const middle = document.elementFromPoint(view.left + view.width / 2, view.top + view.height / 2);
    centeredDevelopment = middle?.closest('.dev-t')?.closest('.dev');
    centeredDevelopment?.classList.add('in-view');
  }, 180);
}
viewer.addEventListener('position-updated', scheduleCenterHighlight);
viewer.addEventListener('zoom-updated', scheduleCenterHighlight);
window.addEventListener('resize', scheduleCenterHighlight);
touchPointer.addEventListener('change', scheduleCenterHighlight);

/* ================= Iconos ================= */
const ICON = {
  lodging: '<path d="M3 19V9m18 10v-5H3m2-4V6h14v4M3 14v-4h18v4M7 10V8h4v2m2 0V8h4v2"/>',
  lake: '<path d="M3 14c2 0 2-1.5 4-1.5S9 14 11 14s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 2-1.5M3 18c2 0 2-1.5 4-1.5S9 18 11 18s2-1.5 4-1.5 2 1.5 4 1.5"/><path d="M8 10l3-5 3 5"/>',
  river: '<path d="M7 3c4 3-2 6 2 9s-2 6 2 9M13 3c4 3-2 6 2 9s-2 6 2 9"/>',
  hut: '<path d="M3 20h18M5 20V11l7-6 7 6v9"/><path d="M10 20v-5h4v5"/>',
  waterfall: '<path d="M4 4h16M7 4v12M12 4v14M17 4v10"/><path d="M4 20c2-1 4-1 6 0s4 1 6 0 4-1 4-1"/>',
  walk: '<path d="M4 20l5-9 3 4 3-6 5 11z"/><circle cx="17" cy="5" r="1.6"/>',
  ski: '<path d="M4 20 20 4M8 20 20 8"/><circle cx="7" cy="6" r="1.8"/>',
  park: '<path d="M12 3l-5 8h3l-4 6h12l-4-6h3z"/><path d="M12 17v4"/>',
  building: '<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M11 21v-3h2v3"/>',
};
const KIND = { lodging: 'Alojamiento', lake: 'Lago', river: 'Río', hut: 'Refugio', waterfall: 'Cascada', walk: 'Paseo', ski: 'Centro de esquí', park: 'Parque Nacional' };
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

/* ================= Marcadores ================= */
// Ocupación en pantalla medida en grados, según el ancho real del texto con el zoom actual
const occupied = [];
const pxPerDeg = () => innerWidth / (viewer.state.hFov || 90);
const box = (yaw, pitch, wPx, hPx, align = 'center') => {
  const k = pxPerDeg(), w = wPx / k, h = hPx / k;
  const y0 = align === 'left' ? yaw - 14 / k : yaw - w / 2;
  return { y0, y1: y0 + w, p0: pitch * DEG - h / 2, p1: pitch * DEG + h / 2 };
};
const hits = b => occupied.some(o => wrap(b.y0 - o.y1) < 0 && wrap(o.y0 - b.y1) < 0 && b.p0 < o.p1 && o.p0 < b.p1);
const textPx = (s, size = 13) => s.length * size * 0.58;
// compatibilidad con las llamadas simples (aros): caja cuadrada en píxeles
const free = (yaw, pitch, dy = 3.2, dp = 2.4) => !hits({ y0: yaw - dy / 2, y1: yaw + dy / 2, p0: pitch * DEG - dp / 2, p1: pitch * DEG + dp / 2 });
const occupy = (yaw, pitch, b) => occupied.push(b || { y0: yaw - 1.5, y1: yaw + 1.5, p0: pitch * DEG - 1.5, p1: pitch * DEG + 1.5 });

// El centro del rombo y la raya comparten el eje del punto geográfico.
function markerAnchor(length, radius = 4.5) {
  const tip = length - radius;
  return `<svg class="marker-anchor" width="12" height="${length + 6}" viewBox="0 0 12 ${length + 6}" aria-hidden="true" focusable="false">
    <path d="M6 0V${tip}"/><polygon points="6,${tip} ${6 + radius},${length} 6,${length + radius} ${6 - radius},${length}"/>
  </svg>`;
}

function mismaVertical(s) {
  return Boolean(current.serieVertical) && s.serieVertical === current.serieVertical;
}
function distanciaDeVista(s, d) {
  if (!mismaVertical(s)) return km(d);
  const desnivel = s.asl - current.asl;
  return Math.round(Math.abs(desnivel)) + (desnivel > 0 ? ' m más arriba' : ' m más abajo');
}

function buildMarkers() {
  const list = [], hotspots = [];
  occupied.length = 0;

  // La oficina tiene su propio control, independiente de Propiedades y Paisaje.
  if (officeButton.getAttribute('aria-pressed') === 'true') {
    const a = aim(OFFICE.ll, OFFICE.ele);
    if (a.d > 60 && a.d < 20000) {
      const w = 64 + textPx(OFFICE.name, 13), h = 52, stem = a.d < 3000 ? 70 : 44;
      const ob = box(a.yaw + (w / 2 - 12) / pxPerDeg(), a.pitch + (stem + h / 2) / pxPerDeg() * RAD, w, h + 8);
      occupy(a.yaw, a.pitch, ob);
      list.push({
        id: 'office', position: { yaw: a.yaw * RAD, pitch: a.pitch }, anchor: 'bottom left', zIndex: 45,
        html: `<div class="office" style="--stem:${stem}px" tabindex="0" role="button" aria-label="${OFFICE.name}, ${OFFICE.addr}, a ${km(a.d)}">
          <div class="office-t"><span class="label-brand"><img src="${PICOS}" alt="" aria-hidden="true"></span><span><b>${OFFICE.name}</b><span>${OFFICE.addr}</span>${OFFICE.aprox ? '<small>Ubicación aproximada</small>' : ''}</span></div>
          ${markerAnchor(stem)}</div>`,
        data: { kind: 'office' },
      });
    }
  }

  // 1. Desarrollos: mismo alcance geográfico que las propiedades.
  const hayFichaAlamos = D.loteos.some(l => l.id === ALAMOS.id);
  const desarrollos = hayFichaAlamos ? D.loteos : [...D.loteos, ALAMOS];
  for (const [i, l] of desarrollos.entries()) {
    const referencia = l === ALAMOS;
    if (!lens.propiedades || !coincide(l)) continue;
    const a = aim(l.ll, l.ele);
    if (!enLocalidad(l)) continue;
    const lejano = a.d > DISTANCIA_CARTEL_COMPACTO;
    // (Contorno de manzanas desactivado por ahora: Mariano pidió no mostrar el plano en este paso)
    // La marca se ubica sobre el terreno, debajo del punto de la foto.
    const cartelLejano = cartelesLejanos[opcionCartel];
    const big = a.d < 1200;
    const fs = lejano ? cartelLejano.letra : big ? 34 : 22;
    const w = (lejano ? fs * 2.8 + 14 : 70) + textPx(l.name.toUpperCase(), fs) * 1.02;
    const h = lejano ? 32 : big ? 64 : 48;
    const clase = lejano ? ' far' : big ? ' big' : '';
    const estilo = lejano ? `--far-name:${fs}px;--far-opacity:${cartelLejano.opacidad};` : '';
    const stem = lejano ? 9 : 16;
    const lb = box(a.yaw + (w / 2 - 12) / pxPerDeg(), a.pitch - (stem + h / 2) / pxPerDeg() * RAD, w, h + 8);
    occupy(a.yaw, a.pitch, lb);
    list.push({
      id: referencia ? 'ref-alamos' : 'lt-' + i, position: { yaw: a.yaw * RAD, pitch: a.pitch }, anchor: 'bottom left', zIndex: 40 + i,
      className: referencia ? 'referencia-geografica' : '',
      html: `<div class="dev${clase}${referencia ? ' referencia' : ''}" style="${estilo}--stem:${stem}px" ${referencia ? 'role="img"' : 'tabindex="0" role="button"'} aria-label="Desarrollo ${esc(l.name)}, a ${km(a.d)}">
        <div class="dev-t"><span class="label-brand"><img src="${PICOS}" alt="" aria-hidden="true"></span><span><small>Desarrollo</small><b>${esc(l.name)}</b></span></div>
        ${markerAnchor(6)}</div>`,
      data: referencia ? { kind: 'referencia' } : { kind: 'loteo', index: i },
    });
  }

  // 1b. Rutas 40 y 16: sólo el rótulo con su rayita, sobre un punto real del trazado (sin dibujar la ruta)
  if (lens.paisaje || lens.propiedades) {
    const best = {};
    for (const w of D.roads) {
      for (const [lo, la, e] of w.g) {
        const p = aim([lo, la], e);
        // el rótulo va en el punto más cercano, ni pegado a la cámara ni en el horizonte
        if (p.d > 600 && p.d < 9000 && (!best[w.r] || p.d < best[w.r].d)) best[w.r] = p;
      }
    }
    for (const [r, p] of Object.entries(best)) {
      const rb = box(p.yaw + 40 / pxPerDeg(), p.pitch + 34 / pxPerDeg() * RAD, 130, 40);
      if (hits(rb)) continue;
      occupy(p.yaw, p.pitch, rb);
      list.push({
        id: 'rl-' + r, position: { yaw: p.yaw * RAD, pitch: p.pitch }, anchor: 'bottom left', zIndex: 12,
        html: `<div class="road"><b>${r === '40' ? 'RN 40' : 'RP 16'}</b><small>${r === '40' ? 'Ruta Nacional 40' : 'Ruta Provincial 16'} · ${km(p.d)}</small></div>`,
        data: { kind: 'road' },
      });
    }
  }

  // 2. Otras fotos: aros para moverse
  const others = stations.filter(s => s !== current).map(s => ({ s, d: distance(current.ll, s.ll) })).sort((a, b) => a.d - b.d);
  const niveles = current.serieVertical ? stations.filter(mismaVertical).sort((a, b) => a.asl - b.asl) : [];
  const nivel = niveles.indexOf(current);
  for (const { s, d } of others) {
    const vertical = mismaVertical(s);
    if (vertical && Math.abs(niveles.indexOf(s) - nivel) !== 1) continue;
    const sentido = Math.sign(s.asl - current.asl);
    // En la misma vertical, diferencias de GPS de un metro no definen el rumbo.
    // Acercar ambas flechas al encuadre del pueblo permite elegir subir o bajar.
    const yaw = vertical ? current.entrada.yaw - sentido * 14 : bearing(current.ll, s.ll);
    const pitch = vertical ? (current.entrada.pitch + sentido * 13) * RAD : elevation(d, s.asl - current.asl);
    hotspots.push({ yaw: yaw * RAD, pitch: 0, color: 'rgba(255,255,255,.9)' });
    const rb = box(yaw, pitch, 54, 54);
    if (hits(rb)) continue;
    occupy(yaw, pitch, rb);
    const size = Math.round(Math.max(26, Math.min(46, 46 - d / 700)));
    list.push({
      id: 'st-' + s.id, position: { yaw: yaw * RAD, pitch }, anchor: 'center center', zIndex: vertical ? 29 : 20,
      html: `<div class="ring-wrap" tabindex="0" role="button" aria-label="Moverse a ${esc(s.name)}, ${distanciaDeVista(s, d)}"><div class="ring" style="--s:${Math.round(size * 0.6)}px"></div><div class="lbl">${esc(s.name)}<small>${distanciaDeVista(s, d)}</small></div></div>`,
      data: { kind: 'station', id: s.id },
    });
  }

  // 3. Paisaje: lugares turísticos con nombre y cerros sobre el horizonte
  if (lens.paisaje) {
    const near = D.places.map(p => ({ p, ...aim(p.ll, p.ele) }))
      .filter(({p, d}) => p.kind === 'lodging' ? p.city === current.locality && d < 16000 : (d > 300 || p.stationId === current.id) && d < 16000)
      .sort((a, b) => Number(b.p.kind === 'lodging') - Number(a.p.kind === 'lodging') || a.d - b.d);
    // Indicador sutil: ícono de línea, nombre y distancia, tallo fino y rombito en el lugar.
    // Si el nombre no entra sin pisar otro, no se dibuja (nada de íconos sueltos).
    for (const x of near) {
      const alojamiento = x.p.kind === 'lodging';
      const w = 30 + Math.max(textPx(x.p.name, 12), textPx('a 10,5 km', 10));
      const pb = box(x.yaw + (w / 2 - 8) / pxPerDeg(), x.pitch + (26 + 18) / pxPerDeg() * RAD, w, 36);
      if (!alojamiento && x.p.stationId !== current.id && hits(pb)) continue;
      occupy(x.yaw, x.pitch, pb);
      list.push({
        id: 'pl-' + x.p.name, position: { yaw: x.yaw * RAD, pitch: x.pitch }, anchor: 'bottom left', zIndex: 15,
        html: `<div class="poi${alojamiento ? ' alojamiento-pin' : ''}" tabindex="0" role="button" aria-label="${esc(x.p.name)}, ${KIND[x.p.kind] || 'lugar'} a ${km(x.d)}">
          <div class="poi-t">${svg(x.p.kind)}<span>${alojamiento ? '<small>Alojamiento</small>' : ''}${esc(x.p.name)}${alojamiento ? '' : '<small>a ' + km(x.d) + '</small>'}</span></div>
          ${markerAnchor(26)}</div>`,
        data: { kind: 'place', name: x.p.name },
      });
    }
    const pk = D.peaks.map(p => ({ p, ...aim(p.ll, p.ele) })).filter(x => x.d > 1500 && x.d < 35000 && x.pitch > -4 * RAD).sort((a, b) => b.p.ele - a.p.ele);
    let n = 0;
    for (const x of pk) {
      // Caja del nombre del cerro, que se dibuja por encima de la cumbre
      const pb = box(x.yaw, x.pitch + 40 / pxPerDeg() * RAD, textPx(x.p.name.toUpperCase(), 11) * 1.25 + 16, 44);
      if (hits(pb) || n > 8) continue;
      occupy(x.yaw, x.pitch, pb); n++;
      list.push({
        id: 'pk-' + x.p.name, position: { yaw: x.yaw * RAD, pitch: x.pitch }, anchor: 'bottom center', zIndex: 5,
        html: `<div class="peak"><span>${esc(x.p.name)}</span><small>${x.p.ele.toLocaleString('es-AR')} m · ${km(x.d)}</small><i></i></div>`,
        data: { kind: 'peak' },
      });
    }
  }

  // 4. Propiedades: casas con pin y edificios con su ícono
  if (lens.propiedades) {
    for (const [i, site] of sites.entries()) {
      const units = unitsOf(site);
      if (!units.length) continue;
      const a = aim(site.ll, site.ele + 6);
      if (a.d < 60 || a.d > RADIO_CATALOGO) continue;
      const multi = units.length > 1;
      const len = Math.round(Math.max(16, Math.min(44, 44 - a.d / 400)));
      list.push({
        id: 'pr-' + i, position: { yaw: a.yaw * RAD, pitch: a.pitch }, anchor: 'bottom center', zIndex: 30,
        html: multi
          ? `<div class="bldg" tabindex="0" role="button" aria-label="Edificio en ${esc(site.addr)}, ${units.length} unidades" style="--len:${len}px"><span class="h">${svg('building')}</span>${markerAnchor(len, 3.5)}</div>`
          : `<div class="pin" tabindex="0" role="button" aria-label="${esc(units[0].name)}" style="--len:${len}px"><span class="h">${brandFace()}</span>${markerAnchor(len, 3.5)}</div>`,
        data: { kind: 'site', index: i },
      });
    }
  }

  aplicarMarcas(list);
  scheduleCenterHighlight();
  updateCount();
}
// Sólo se tocan las marcas que cambiaron. Reemplazarlas todas en cada pasada
// las recreaba y los rótulos fijos, como el de la ruta, parpadeaban.
const marcasPuestas = new Map();
function aplicarMarcas(list) {
  const firmas = new Map(list.map(m => [m.id, JSON.stringify(m)]));
  for (const id of [...marcasPuestas.keys()]) {
    if (firmas.has(id)) continue;
    markers.removeMarker(id, false);
    marcasPuestas.delete(id);
  }
  for (const m of list) {
    const firma = firmas.get(m.id);
    if (marcasPuestas.get(m.id) === firma) continue;
    if (marcasPuestas.has(m.id)) markers.updateMarker(m, false);
    else markers.addMarker(m, false);
    marcasPuestas.set(m.id, firma);
  }
  markers.renderMarkers();
}

/* ================= Filtros ================= */
const passType = t => !filter.types.size || filter.types.has(t);
const coincide = (u, usarTipo = true) =>
  enLocalidad(u) && (!filter.op || u.op === filter.op) && (!usarTipo || passType(u.type)) &&
  (!filter.city || normalizar(u.city) === filter.city) &&
  (!filter.beds || (u.beds || 0) >= filter.beds) &&
  (!filter.fin || u.financiacion);
const unitsOf = site => site.units.filter(u => coincide(u));
function actualizarFiltros() {
  renderTypes();
  closePop(true);
  buildMarkers();
}
// Más filtros: localidad, dormitorios mínimos y financiación
function actualizarLocalidades() {
  $('fCity').replaceChildren(new Option('Todas', ''));
  if ([...D.props, ...D.loteos].some(enLocalidad)) {
    $('fCity').add(new Option(current.locality, normalizar(current.locality)));
  }
  $('fCity').value = filter.city;
}
$('fCity').onchange = e => { filter.city = e.target.value; actualizarFiltros(); };
$('fBeds').onchange = e => { filter.beds = +e.target.value; actualizarFiltros(); };
$('fFin').onchange = e => { filter.fin = e.target.checked; actualizarFiltros(); };
function updateCount() {
  const n = sites.reduce((a, s) => a + unitsOf(s).length, 0);
  const proyectos = D.loteos.filter(l => coincide(l));
  const l = proyectos.length;
  const soloLoteos = l && proyectos.every(p => p.type === 'loteo');
  const partes = [];
  if (propiedadesDisponibles) partes.push(`${n} ${n === 1 ? 'propiedad' : 'propiedades'}`);
  if (proyectosDisponibles && (l || !propiedadesDisponibles)) {
    const nombre = soloLoteos ? 'loteo' : 'desarrollo';
    partes.push(`${l} ${nombre}${l === 1 ? '' : 's'}`);
  }
  $('count').textContent = catalogoInicial ? 'Cargando…' : partes.join(' · ') || 'Sin conexión';
}
function renderTypes() {
  const catalogo = [...D.props, ...D.loteos].filter(enLocalidad);
  const typeCount = tipo => catalogo.filter(p => p.type === tipo && coincide(p, false)).length;
  $('types').innerHTML = TYPES.filter(([t]) => filter.types.has(t) || catalogo.some(p => p.type === t)).map(([t, n]) =>
    `<label class="trow${t === 'loteo' ? ' dev-row' : ''}"><input type="checkbox" data-type="${t}" ${filter.types.has(t) ? 'checked' : ''}><span class="box" aria-hidden="true"></span><span class="tn">${n}</span><span class="tc">${typeCount(t)}</span></label>`).join('');
  $('types').querySelectorAll('input').forEach(b => b.onchange = () => {
    const t = b.dataset.type;
    b.checked ? filter.types.add(t) : filter.types.delete(t);
    closePop(true); buildMarkers();
  });
}
$('ops').querySelectorAll('button').forEach(b => b.onclick = () => {
  filter.op = b.dataset.op;
  $('ops').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  actualizarFiltros();
});
$('clear').onclick = () => {
  filter.op = ''; filter.types.clear(); filter.city = ''; filter.beds = 0; filter.fin = false;
  $('fCity').value = ''; $('fBeds').value = '0'; $('fFin').checked = false;
  $('ops').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.op === '')));
  renderTypes(); closePop(true); buildMarkers();
};
/* ================= Fichas (al pasar el mouse o al tocar) ================= */
const LOGO = '<img class="brand" src="/logohorizontal.webp" alt="Sur Patagonian">';
const opName = { venta: 'Venta', alquiler: 'Alquiler', temporario: 'Temporario' };
const money = u => Number(u.price) > 0 && u.currency ? `${esc(u.currency)} ${Number(u.price).toLocaleString('es-AR')}` : 'Consultar';
const facts = u => [u.beds ? `${u.beds} dorm.` : '', u.area ? `${u.area} m²` : ''].filter(Boolean).join(' · ');
const typeName = t => ({ casa: 'Casa', departamento: 'Departamento', local: 'Local', campo: 'Campo', terreno: 'Terreno', lote: 'Lote', oficina: 'Oficina', galpon: 'Galpón' })[t] || 'Propiedad';
function unitCard(u, back) {
  return `
    <div class="ph" style="background-image:url('${esc(u.image)}')">${LOGO}<button class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="bd">
      ${back ? `<button class="back" data-back>‹ ${esc(back)}</button>` : ''}
      <div class="meta">${[typeName(u.type), esc(u.addr || u.city)].filter(Boolean).join(' · ')}</div>
      <h3>${esc(u.name)}</h3>
      <div class="price">${opName[u.op] || ''} · ${money(u)}</div>
      ${facts(u) ? `<div class="facts">${facts(u)}</div>` : ''}
      <a class="go" href="${esc(u.url)}" target="_blank" rel="noopener">Ver ficha completa ↗</a>
    </div>`;
}
function buildingCard(site) {
  const units = unitsOf(site);
  const counts = Object.entries(units.reduce((a, u) => (a[u.type] = (a[u.type] || 0) + 1, a), {}))
    .map(([t, n]) => `${n} ${n === 1 ? typeName(t).toLowerCase() : ({ departamento: 'departamentos', local: 'locales', casa: 'casas' })[t] || 'unidades'}`).join(' · ');
  return `
    <div class="ph short" style="background-image:url('${esc(units[0].image)}')">${LOGO}<button class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="bd">
      <div class="meta">Edificio · ${esc(site.city)}</div>
      <h3>${esc(site.addr)}</h3>
      <div class="facts">${counts}</div>
      <ul class="units">${units.map((u, k) => `<li><button data-unit="${k}">
        <span class="th" style="background-image:url('${esc(u.image)}')"></span>
        <span class="tx"><b>${esc(u.name)}</b><small>${opName[u.op] || ''} · ${money(u)}${facts(u) ? ' · ' + facts(u) : ''}</small></span>
        <span class="ar">›</span></button></li>`).join('')}</ul>
    </div>`;
}
function loteoCard(l) {
  return `
    <div class="ph loteo-ph">${l.image ? `<img class="loteo-cover" src="${esc(l.image)}" alt="${esc(l.imageAlt)}">` : ''}
      <button class="x" data-close aria-label="Cerrar">×</button>
      <div class="dev-t"><small>Desarrollo</small><b>${esc(l.name)}</b></div></div>
    <div class="bd">
      <h3>${esc(l.headline)}</h3>
      <p class="note">${esc(l.description)}</p>
      <a class="go gold" href="${esc(l.url)}" target="_blank" rel="noopener">Ingresar al desarrollo <span aria-hidden="true">↗</span></a>
    </div>`;
}
function officeCard() {
  const a = aim(OFFICE.ll, OFFICE.ele);
  const maps = `https://www.google.com/maps/dir/?api=1&destination=${OFFICE.ll[1]},${OFFICE.ll[0]}`;
  return `
    <div class="ph loteo-ph"><button class="x" data-close aria-label="Cerrar">×</button>
      <div class="dev-t"><img src="${PICOS}" alt="" aria-hidden="true"><span><small>Nuestra oficina</small><b>Sur Patagonian</b></span></div></div>
    <div class="bd">
      <div class="meta">${OFFICE.addr} · El Bolsón</div>
      <div class="facts">A ${km(a.d)} de esta vista${OFFICE.aprox ? ' · ubicación aproximada' : ''}</div>
      <a class="go" href="${maps}" target="_blank" rel="noopener">Cómo llegar ↗</a>
    </div>`;
}
function placeCard(p) {
  const a = aim(p.ll, p.ele);
  const best = estacionParaLugar(p);
  const maps = new URLSearchParams({api: '1', query: p.googlePlaceId ? p.name : `${p.ll[1]},${p.ll[0]}`});
  if (p.googlePlaceId) maps.set('query_place_id', p.googlePlaceId);
  const esAlojamiento = p.kind === 'lodging';
  const enElLugar = p.stationId === current.id;
  const ubicacion = enElLugar ? (esAlojamiento ? 'Estás en el jardín' : 'Estás en este lugar') : 'A ' + km(a.d) + ' de esta vista';
  const enlaces = esAlojamiento ? [
    [p.instagramUrl, 'Ver en Instagram'],
    [p.websiteUrl, 'Visitar la web'],
  ].filter(([url]) => url?.startsWith('https://')) : [];
  return `
    <div class="bd">
      <div class="phead"><span class="ic">${svg(p.kind)}</span><span class="meta">${KIND[p.kind] || 'Lugar'}</span><button class="x" data-close aria-label="Cerrar">×</button></div>
      <h3>${esc(p.name)}</h3>
      <div class="facts">${ubicacion}${p.address ? ' · ' + esc(p.address) + ', ' + esc(p.city) : ' · ' + p.ele.toLocaleString('es-AR') + ' m de altura'}</div>
      <div class="${esAlojamiento ? 'alojamiento-enlaces' : 'row'}">
        <a class="go" href="https://www.google.com/maps/search/?${esc(maps)}" target="_blank" rel="noopener noreferrer">${p.googlePlaceId ? 'Ver en Google Maps' : 'Ver ubicación en Maps'} ↗</a>
        ${enlaces.map(([url, texto]) => `<a class="go" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${texto} <span aria-hidden="true">↗</span></a>`).join('')}
        ${p.stationId === best.id && (esAlojamiento || !enElLugar) ? `<button class="go" data-goto="${best.id}">${esAlojamiento ? 'Ver el exterior en 360°' : 'Ver en 360°'}</button>` : best !== current ? `<button class="go" data-goto="${best.id}" data-look="${esc(p.name)}">Ver de más cerca</button>` : ''}
      </div>
      <div class="foot">${LOGO}</div>
    </div>`;
}

let popState = null, hideTimer = 0, showTimer = 0, pendingMarker = null;
const isTouch = () => matchMedia('(pointer:coarse), (max-width:720px)').matches;
function cancelPendingOpen() {
  clearTimeout(showTimer);
  pendingMarker = null;
}
function openPop(kind, data, anchorEl, pinned) {
  cancelPendingOpen();
  clearTimeout(hideTimer);
  const pop = $('pop');
  pop.className = 'pop ' + kind;
  if (kind === 'site') {
    const site = sites[data.index], units = unitsOf(site);
    pop.innerHTML = units.length > 1 && data.unit == null ? buildingCard(site) : unitCard(units[data.unit ?? 0], units.length > 1 ? 'Edificio' : '');
  } else if (kind === 'loteo') pop.innerHTML = loteoCard(D.loteos[data.index]);
  else if (kind === 'place') pop.innerHTML = placeCard(D.places.find(p => p.name === data.name));
  else if (kind === 'office') pop.innerHTML = officeCard();
  pop.hidden = false;
  popState = { kind, data, anchorEl, pinned };
  placePop();
  pop.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closePop(true));
  pop.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => openPop('site', { ...data, unit: +b.dataset.unit }, anchorEl, true));
  pop.querySelectorAll('[data-back]').forEach(b => b.onclick = () => openPop('site', { index: data.index }, anchorEl, true));
  pop.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { const look = D.places.find(p => p.name === b.dataset.look); closePop(true); moveTo(byId[b.dataset.goto], look); });
}
function placePop() {
  const pop = $('pop');
  if (!popState || pop.hidden) return;
  if (isTouch() || !popState.anchorEl?.isConnected) { pop.classList.add('sheet-mode'); pop.style.left = pop.style.top = ''; return; }
  pop.classList.remove('sheet-mode');
  const label = popState.kind === 'loteo' && popState.anchorEl.querySelector('.dev-t');
  const r = (label || popState.anchorEl).getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight, gap = 12;
  let left = r.right + gap;
  let top = Math.max(88, Math.min(innerHeight - h - 104, r.top + r.height / 2 - h / 2));
  if (left + w > innerWidth - 24) left = r.left - gap - w;
  if (label && left < 24) {
    left = (r.left + r.right - w) / 2;
    top = r.top - gap >= h + 16 || r.top > innerHeight - r.bottom
      ? Math.max(0, r.top - gap - h) : Math.min(innerHeight - h, r.bottom + gap);
  }
  left = Math.max(24, Math.min(innerWidth - w - 24, left));
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
}
function closePop(force) {
  if (!force && popState?.pinned) return;
  cancelPendingOpen();
  clearTimeout(hideTimer);
  $('pop').hidden = true; popState = null;
}
function schedulePopClose() {
  clearTimeout(hideTimer);
  if (!popState || popState.pinned) return;
  hideTimer = setTimeout(() => {
    if (!$('pop').matches(':hover') && !popState?.anchorEl?.matches(':hover')) closePop();
  }, 320);
}
$('pop').addEventListener('pointerenter', () => clearTimeout(hideTimer));
$('pop').addEventListener('pointerleave', schedulePopClose);

const markerEl = m => m?.domElement || m?.element || document.querySelector(`[data-marker-id="${m?.id}"]`);
markers.addEventListener('enter-marker', ({ marker }) => {
  const d = marker.data || {};
  if (d.kind === 'station') prefetch(byId[d.id]);
  if (isTouch() || !['site', 'loteo', 'place', 'office'].includes(d.kind)) return;
  if (popState?.pinned) return;
  clearTimeout(hideTimer); cancelPendingOpen();
  const anchor = markerEl(marker);
  if (popState?.anchorEl === anchor) return;
  pendingMarker = marker;
  showTimer = setTimeout(() => openPop(d.kind, d, anchor, false), 120);
});
markers.addEventListener('leave-marker', ({ marker }) => {
  if (pendingMarker === marker) cancelPendingOpen();
  if (!pendingMarker) schedulePopClose();
});
markers.addEventListener('select-marker', ({ marker }) => {
  const d = marker.data || {};
  if (d.kind === 'station') return moveTo(byId[d.id]);
  if (['site', 'loteo', 'place', 'office'].includes(d.kind)) openPop(d.kind, d, markerEl(marker), true);
});
viewer.addEventListener('position-updated', placePop);

/* ================= Transición entre fotos =================
   1) gira rápido hacia la otra foto, 2) avanza con un empuje de zoom y desenfoque,
   3) funde con la foto nueva que llega acercada y se abre. Menos de un segundo y medio. */
const prefetched = new Map();
function prefetch(s) {
  if (!s) return Promise.resolve();
  const src = fastOf(s);   // el traslado usa 2k: se decodifica al instante; la alta llega después
  if (!prefetched.has(src)) prefetched.set(src, new Promise(res => { const i = new Image(); i.onload = i.onerror = res; i.src = src; }));
  return prefetched.get(src);
}
function prefetchNear() {
  stations.filter(s => s !== current).sort((a, b) => distance(current.ll, a.ll) - distance(current.ll, b.ll)).slice(0, 4).forEach(prefetch);
}

// Algunas paradas tienen un encuadre de entrada elegido para el lugar.
function encuadreExterior(s) {
  return { yaw: s.entrada.yaw * RAD, pitch: s.entrada.pitch * RAD };
}

async function moveTo(target, lookAt, volver = false) {
  const regreso = volver ? visitas.at(-1) : null;
  if (busy || !target || (volver && regreso?.estacion !== target)) return;
  if (target === current) {
    if (lookAt) faceTo(lookAt);
    else if (target.entrada) viewer.animate({ ...encuadreExterior(target), speed: 400 });
    return;
  }
  busy = true; ++photoRevision; clearTimeout(upgradeTimer); closePop(true); closeDest(); firstGesture();
  const stage = $('stage');
  const d = Math.max(1, distance(current.ll, target.ll));
  const vertical = mismaVertical(target);
  const posicion = viewer.getPosition();
  const course = vertical ? posicion.yaw * DEG : bearing(current.ll, target.ll);
  const look = vertical
    ? Math.max(-75, Math.min(75, posicion.pitch * DEG + 9 * Math.sign(target.asl - current.asl)))
    : Math.max(-60, Math.min(-4, elevation(d, target.asl - current.asl) * DEG));
  const ready = prefetch(target);
  const t0 = performance.now(), mark = k => (window.__tm = window.__tm || {}, window.__tm[k] = Math.round(performance.now() - t0));
  try {
    // Giro y empuje hacia adelante al mismo tiempo
    const turn = Math.abs(wrap(course - viewer.getPosition().yaw * DEG));
    stage.classList.add('moving');
    const salida = { estacion: current, posicion: viewer.getPosition(), zoom: viewer.getZoomLevel() };
    await Promise.all([
      viewer.animate({ yaw: course * RAD, pitch: look * RAD, zoom: Math.min(100, salida.zoom + 40), speed: Math.max(420, Math.min(620, 300 + turn * 1.8)) }),
      ready,
    ]);
    mark('empuje');
    const arrivalYaw = lookAt ? bearing(target.ll, lookAt.ll) : course;
    const cargada = await viewer.setPanorama(fastOf(target), {
      sphereCorrection: correction(target),
      position: regreso?.posicion ?? (target.entrada ? encuadreExterior(target) : { yaw: arrivalYaw * RAD, pitch: -8 * RAD }),
      zoom: regreso?.zoom ?? 30,
      transition: { speed: 320, rotation: false, effect: 'fade' },
      showLoader: false,
    });
    if (cargada === false) return;
    if (volver) visitas.pop();
    else visitas.push(salida);
    mark('fundido');
    const cambiaLocalidad = current.locality !== target.locality;
    current = target;
    paintBlue();
    if (cambiaLocalidad) filter.city = '';
    actualizarLocalidades();
    renderTypes();
    stage.classList.remove('moving');
    buildMarkers(); buildTape(); setHere(target); saveUrl(); prefetchNear();
    // La vista se abre sola, sin bloquear: ya se puede seguir navegando
    if (volver) upgrade(target);
    else viewer.animate({ zoom: 0, speed: 700 }).then(() => upgrade(target));
    if (lookAt) openPlaceAfterMove(lookAt);
  } finally {
    stage.classList.remove('moving');
    busy = false;
  }
}
function faceTo(place) {
  const vista = place.stationId === current.id && current.entrada ? encuadreExterior(current)
    : { yaw: bearing(current.ll, place.ll) * RAD, pitch: aim(place.ll, place.ele).pitch };
  viewer.animate({ ...vista, speed: 500 }).then(() => openPlaceAfterMove(place));
}
function openPlaceAfterMove(place) {
  const m = markers.getMarkers?.().find(x => x.id === 'pl-' + place.name);
  setTimeout(() => openPop('place', { name: place.name }, m ? markerEl(m) : null, true), 60);
}
// Después de llegar pasa a 4k; la 8k (escritorio) sólo si la persona se queda mirando,
// porque decodificarla frena la pantalla un instante y no debe coincidir con un traslado.
let upgradeTimer = 0;
async function swapTo(s, src) {
  const revision = photoRevision;
  await new Promise(res => { const i = new Image(); i.onload = i.onerror = res; i.src = src; });
  if (revision !== photoRevision || current !== s || busy || viewer.config.panorama === src) return false;
  return viewer.setPanorama(src, { sphereCorrection: correction(s), transition: { speed: 300, rotation: false, effect: 'fade' }, showLoader: false });
}
async function upgrade(s) {
  const revision = photoRevision;
  clearTimeout(upgradeTimer);
  await swapTo(s, midOf(s));
  if (HI && s.imgHi && revision === photoRevision && current === s && !busy) upgradeTimer = setTimeout(() => swapTo(s, hiOf(s)), 2500);
}

/* ================= Lugar actual ================= */
function setHere(s) {
  const tag = document.querySelector('.place-tag');
  tag.replaceChildren(s.locality || '', document.createElement('br'), s.country === 'Chile' ? 'Patagonia chilena' : 'Patagonia argentina');
  const el = $('here');
  el.classList.add('out');
  setTimeout(() => {
    $('hereKind').textContent = s.kind;
    $('hereName').textContent = s.name;
    el.classList.remove('out');
  }, 220);
}

/* ================= URL ================= */
let urlTimer;
function saveUrl() {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    const p = viewer.getPosition();
    const u = new URLSearchParams({ e: current.id, y: (p.yaw * DEG).toFixed(1), p: (p.pitch * DEG).toFixed(1), z: Math.round(viewer.getZoomLevel()) });
    if (lens.propiedades) u.set('l', 'p');
    if (!lens.paisaje) u.set('paisaje', '0');
    if (blue) u.set('h', '1');
    if (compararCarteles) u.set('cartel', opcionCartel);
    history.replaceState(null, '', '?' + u);
  }, 250);
}
viewer.addEventListener('position-updated', saveUrl);
viewer.addEventListener('zoom-updated', saveUrl);
// Al acercar hay más lugar: se recalculan qué nombres entran sin pisarse
let zoomTimer;
viewer.addEventListener('zoom-updated', () => { if (busy) return; clearTimeout(zoomTimer); zoomTimer = setTimeout(buildMarkers, 220); });

function firstGesture() { $('hint').classList.add('gone'); }
['pointerdown', 'wheel', 'keydown'].forEach(e => window.addEventListener(e, firstGesture, { once: true }));

/* ================= Destinos ================= */
function estacionParaLugar(p) {
  if (p.stationId && byId[p.stationId]) return byId[p.stationId];
  const candidatas = stations.filter(s => !paradasDeLugar.has(s.id) && (p.kind !== 'lodging' || s.locality === p.city));
  return candidatas.reduce((best, s) => distance(s.ll, p.ll) < distance(best.ll, p.ll) ? s : best);
}
function abrirLugar(nombre) {
  const p = D.places.find(lugar => lugar.name === nombre);
  if (!p || busy) return;
  if (!lens.paisaje) toggleLens('paisaje', true);
  cerrarTurismo();
  closeDest();
  moveTo(estacionParaLugar(p), p);
}
// Las lentes pueden convivir sobre la foto. Sus filtros comparten una cabecera
// y un solo cuerpo para que abrir uno no mueva ni tape al otro.
const paneles = {
  propiedades: { head: $('filtersHead'), body: $('propertyFilters'), nombre: 'Propiedades' },
  paisaje: { head: $('turismoHead'), body: $('turismoPanel'), nombre: 'Turismo' },
};
let panelAbierto = null;
function mostrarPanel(panel) {
  const doble = lens.propiedades && lens.paisaje;
  const cambiar = panel !== panelAbierto;
  panelAbierto = panel;
  $('filters').hidden = !lens.propiedades && !lens.paisaje;
  $('filtersBody').hidden = !panel;
  for (const [clave, { head, body, nombre }] of Object.entries(paneles)) {
    const abierto = panel === clave;
    const accion = abierto ? 'Cerrar filtro' : 'Abrir filtro';
    head.hidden = !lens[clave];
    body.hidden = !abierto;
    head.setAttribute('aria-expanded', String(abierto));
    head.setAttribute('aria-label', accion + ' de ' + nombre);
    head.querySelector('span').textContent = mobile.matches && !doble ? accion : nombre;
  }
  const count = $('count');
  if (mobile.matches || doble) {
    if (count.parentElement !== $('propertyFilters')) $('propertyFilters').prepend(count);
  } else if (count.parentElement !== $('filtersHead')) {
    $('filtersHead').insertBefore(count, $('filtersHead').querySelector('svg'));
  }
  if (cambiar) $('filtersBody').scrollTop = 0;
}
function cerrarTurismo() {
  if (panelAbierto === 'paisaje') mostrarPanel(null);
}
for (const [clave, { head }] of Object.entries(paneles)) {
  head.onclick = () => {
    closeDest();
    closePop(true);
    mostrarPanel(panelAbierto === clave ? null : clave);
  };
}
mobile.addEventListener('change', () => {
  mostrarPanel(mobile.matches ? null : panelAbierto || (lens.propiedades ? 'propiedades' : null));
});
const lugaresOrdenados = [...D.places].sort((a, b) => a.name.localeCompare(b.name, 'es'));
for (const p of lugaresOrdenados) {
  const fila = document.createElement('button');
  fila.type = 'button';
  fila.className = 'trow turismo-lugar';
  fila.innerHTML = `${svg(p.kind)}<span>${esc(p.name)}</span><span aria-hidden="true">›</span>`;
  fila.addEventListener('click', () => abrirLugar(p.name));
  $(p.kind === 'lodging' ? 'alojamientos' : 'intereses').append(fila);
}
function renderDest() {
  const st = stations.map(s => ({ s, d: distance(current.ll, s.ll) })).sort((a, b) => a.d - b.d);
  const pl = D.places.map(p => ({ p, d: distance(current.ll, p.ll) })).sort((a, b) => a.d - b.d);
  $('destList').innerHTML = `
    <h4>Lugares para conocer</h4>
    ${pl.map(({ p, d }) => `<button class="dest" data-pl="${esc(p.name)}"><span class="thumb ic">${svg(p.kind)}</span>
      <span><b>${esc(p.name)}</b><small>${KIND[p.kind] || 'Lugar'}</small></span><span class="km">${km(d)}</span></button>`).join('')}
    <h4>Fotos 360</h4>
    ${st.map(({ s, d }) => `<button class="dest" data-st="${s.id}" ${s === current ? 'aria-current="true"' : ''}>
      <span class="thumb" style="background-image:url('${mediaUrl(s, s.imgFast)}')"></span>
      <span><b>${esc(s.name)}</b><small>${esc(s.kind)}</small></span>
      <span class="km">${s === current ? 'Estás acá' : distanciaDeVista(s, d)}</span></button>`).join('')}`;
  $('destList').querySelectorAll('[data-st]').forEach(b => b.onclick = () => moveTo(byId[b.dataset.st]));
  $('destList').querySelectorAll('[data-pl]').forEach(b => b.onclick = () => abrirLugar(b.dataset.pl));
}
function openDest() { cerrarTurismo(); renderDest(); $('dest').hidden = false; $('destBtn').setAttribute('aria-expanded', 'true'); closePop(true); }
function closeDest() { $('dest').hidden = true; $('destBtn').setAttribute('aria-expanded', 'false'); }
$('destBtn').onclick = () => $('dest').hidden ? openDest() : closeDest();
$('destClose').onclick = closeDest;
window.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('turismoPanel').hidden) $('turismoHead').focus(); cerrarTurismo(); closeDest(); closePop(true); } });

/* ================= Lentes ================= */
function toggleLens(k, on = !lens[k]) {
  lens[k] = on;
  document.querySelector(`[data-lens="${k}"]`).setAttribute('aria-pressed', String(on));
  document.body.classList.toggle('props', lens.propiedades);
  if (on) mostrarPanel(k === 'propiedades' && mobile.matches ? null : k);
  else if (panelAbierto === k) mostrarPanel(lens.propiedades && !mobile.matches ? 'propiedades' : null);
  else mostrarPanel(panelAbierto);
  closePop(true); buildMarkers(); saveUrl();
}
officeButton.addEventListener('click', () => {
  const mostrar = officeButton.getAttribute('aria-pressed') !== 'true';
  officeButton.setAttribute('aria-pressed', String(mostrar));
  officeButton.title = mostrar ? 'Ocultar la oficina' : 'Mostrar la oficina';
  if (popState?.kind === 'office' || pendingMarker?.data?.kind === 'office') closePop(true);
  if (viewer.state.ready) buildMarkers();
});

document.querySelectorAll('.lens').forEach(b => b.onclick = () => toggleLens(b.dataset.lens));
document.querySelector('[data-lens="paisaje"]').setAttribute('aria-pressed', String(lens.paisaje));
if (lens.propiedades) { document.querySelector('[data-lens="propiedades"]').setAttribute('aria-pressed', 'true'); document.body.classList.add('props'); }
mostrarPanel(lens.propiedades && !mobile.matches ? 'propiedades' : null);
renderTypes();

/* ================= Hora azul ================= */
function paintBlue() {
  const activa = enHoraAzul(current);
  document.body.classList.toggle('blue', activa);
  $('blueBtn').hidden = current.horaAzul === false;
  $('blueBtn').setAttribute('aria-pressed', String(activa));
  $('blueBtn').querySelector('span').textContent = activa ? 'Original' : 'Hora azul';
}
$('blueBtn').onclick = async () => {
  if (busy) return;
  const revision = ++photoRevision;
  blue = !blue; paintBlue(); saveUrl();
  // misma vista, fundido a la versión de hora azul (u original) y luego la nítida
  clearTimeout(upgradeTimer);
  prefetched.clear(); prefetchNear();
  await swapTo(current, fastOf(current));
  if (revision === photoRevision) upgrade(current);
};
paintBlue();

/* ================= Arranque ================= */
let visorListo = false, catalogoInicial = true, consultando = false, ultimaLectura = 0;
let propiedadesDisponibles = false, proyectosDisponibles = false;
let terreno;
async function actualizarCatalogo() {
  if (consultando) return;
  consultando = true;
  let faltantes = [];
  try {
    const [config, relieve] = await Promise.all([import('/js/config.js'), terreno || cargarRelieve()]);
    terreno = relieve;
    const [propiedades, proyectos] = await Promise.allSettled([
      propiedadesPublicas(config, stations, distance, terreno),
      proyectosPublicos(config, stations, distance, terreno, D.portadas),
    ]);
    propiedadesDisponibles = propiedades.status === 'fulfilled';
    proyectosDisponibles = proyectos.status === 'fulfilled';
    if (!propiedadesDisponibles) faltantes.push('las propiedades');
    if (!proyectosDisponibles) faltantes.push('los desarrollos');
    aplicarCatalogo(propiedades.value || [], proyectos.value || []);
  } catch {
    propiedadesDisponibles = proyectosDisponibles = false;
    faltantes = ['las propiedades y los desarrollos'];
    aplicarCatalogo([], []);
  } finally {
    consultando = false;
    catalogoInicial = false;
    ultimaLectura = Date.now();
    $('catalogoAviso').hidden = !faltantes.length;
    $('catalogoMensaje').textContent = faltantes.length ? 'No se pudieron cargar ' + faltantes.join(' y ') + '.' : '';
    updateCount();
  }
}
function aplicarCatalogo(propiedades, proyectos) {
  if (!catalogoInicial && JSON.stringify([propiedades, proyectos]) === JSON.stringify([D.props, D.loteos])) return;
  closePop(true);
  D.props = propiedades;
  D.loteos = proyectos;
  sites = agruparPropiedades(propiedades, distance);
  actualizarLocalidades();
  renderTypes();
  if (visorListo && !busy) buildMarkers();
}
$('reintentarCatalogo').onclick = actualizarCatalogo;
$('creditoRelieve').textContent = creditoRelieve;
function refrescarSiCorresponde() {
  if (!document.hidden && Date.now() - ultimaLectura >= 60000) actualizarCatalogo();
}
document.addEventListener('visibilitychange', refrescarSiCorresponde);
window.addEventListener('pageshow', refrescarSiCorresponde);
setInterval(refrescarSiCorresponde, 60000);
actualizarCatalogo();
viewer.addEventListener('ready', () => {
  visorListo = true;
  buildMarkers(); buildTape(); setHere(current); prefetchNear(); upgrade(current);
}, { once: true });

if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.__recorrido = { viewer, markers, stations, moveTo, openPop, get sites() { return sites; }, data: D, get current() { return current; } };
}

const estacionActual = () => current;
instalarControlesMoviles({ viewer, markers, stations, moveTo, current: estacionActual, estacionAnterior, gyroscope: gyro });
viewer.addEventListener('ready', () => instalarSatelites(viewer, estacionActual), { once: true });

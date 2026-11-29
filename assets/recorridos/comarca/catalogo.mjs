// Las consultas usan exclusivamente la clave pública del entorno, también si
// la persona tiene una sesión de administración abierta en otra pestaña.
export const RADIO_CATALOGO = 25000;
const camposPropiedad = 'id,titulo,tipo,operacion,ubicacion,ciudad,latitud,longitud,precio,moneda,dormitorios,superficie_total,superficie_cubierta,financiacion,imagenes';
const camposProyecto = 'id,nombre,slug,ciudad,latitud,longitud,financiacion,condiciones_venta,precio_desde,precio_hasta,foto_portada,sup_min_m2,sup_max_m2,tagline,categoria';

async function leerPaginas(config, tabla, campos, filtros) {
  const url = new URL('/rest/v1/' + tabla, config.SUPABASE_URL);
  url.search = new URLSearchParams({ select: campos, order: 'id.asc', limit: '200',
    latitud: 'not.is.null', longitud: 'not.is.null', ...filtros });
  const filas = [];
  for (;;) {
    const response = await fetch(url, { headers: { apikey: config.SUPABASE_KEY },
      credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Catálogo no disponible');
    const pagina = await response.json();
    if (!Array.isArray(pagina)) throw new Error('Respuesta de catálogo inválida');
    filas.push(...pagina);
    if (pagina.length < 200) return filas;
    const cursor = 'gt.' + pagina.at(-1).id;
    if (url.searchParams.get('id') === cursor) throw new Error('Página de catálogo repetida');
    url.searchParams.set('id', cursor);
  }
}

const numero = v => (typeof v === 'number' || (typeof v === 'string' && v.trim())) ? Number(v) : NaN;
export const normalizar = v => String(v ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function posicion(fila, estaciones, radio, distancia, terreno) {
  const ll = [numero(fila.longitud), numero(fila.latitud)];
  if (!ll.every(Number.isFinite) || Math.abs(ll[0]) > 180 || Math.abs(ll[1]) > 90 ||
      !estaciones.some(s => distancia(ll, s.ll) <= radio)) return null;
  const ele = terreno(...ll);
  return Number.isFinite(ele) ? { ll, ele } : null;
}

function imagenPublica(valor) {
  if (!valor) return '';
  try {
    const url = new URL(valor, location.origin);
    if (url.username || url.password || (url.origin !== location.origin && url.protocol !== 'https:')) return '';
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    // El valor también se usa como URL entre comillas en fondos CSS.
    return url.href.replace(/['"()\\]/g, c => '%' + c.charCodeAt(0).toString(16));
  } catch { return ''; }
}

export async function propiedadesPublicas(config, estaciones, distancia, terreno) {
  const filas = await leerPaginas(config, 'propiedades', camposPropiedad, { activa: 'eq.true' });
  await terreno.preparar?.(filas);
  return filas.flatMap(f => {
    const punto = posicion(f, estaciones, RADIO_CATALOGO, distancia, terreno);
    if (!punto || !f.id || !f.titulo) return [];
    return [{ ...punto, id: f.id, name: f.titulo, type: f.tipo, city: f.ciudad, addr: f.ubicacion,
      op: f.operacion === 'alquiler_temporario' ? 'temporario' : f.operacion,
      price: f.precio, currency: f.moneda, beds: f.dormitorios, area: f.superficie_total || f.superficie_cubierta,
      financiacion: f.financiacion === true, image: imagenPublica(f.imagenes?.[0]),
      url: '/propiedad.html?id=' + encodeURIComponent(f.id) }];
  });
}

export async function proyectosPublicos(config, estaciones, distancia, terreno, portadas) {
  const filas = await leerPaginas(config, 'proyectos_publicos_v1', camposProyecto, { estado: 'eq.activo' });
  await terreno.preparar?.(filas);
  return filas.flatMap(f => {
    const punto = posicion(f, estaciones, RADIO_CATALOGO, distancia, terreno);
    if (!punto || !f.nombre || !/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i.test(f.slug ?? '')) return [];
    const editorial = portadas[f.id];
    const name = editorial && normalizar(editorial.name) === normalizar(f.nombre) ? editorial.name : f.nombre;
    const condicion = String(f.financiacion ?? '').trim();
    const texto = normalizar(condicion);
    const sinFinanciacion = /\bsin (?:financiacion|cuotas)|\bno (?:se )?(?:ofrece|financia|disponible)|\b(?:solo|unicamente) (?:al )?contado/.test(texto);
    const ofreceFinanciacion = !sinFinanciacion && (/^(?:si|true)$/.test(texto) || /\b(?:\d+\s+cuotas?|financiacion disponible|saldo (?:financiado|en))\b/.test(texto));
    const rango = Number(f.sup_min_m2) > 0 && Number(f.sup_max_m2) >= Number(f.sup_min_m2);
    const esLoteo = ['loteo', 'loteo_rural', 'loteo_turistico'].includes(f.categoria);
    const enVenta = Number(f.precio_desde) > 0 || Number(f.precio_hasta) > 0 || !!f.condiciones_venta?.trim();
    const headline = esLoteo && rango
      ? `Lotes de ${Number(f.sup_min_m2).toLocaleString('es-AR')} a ${Number(f.sup_max_m2).toLocaleString('es-AR')} m²`
      : (f.tagline || name);
    return [{ ...punto, id: f.id, name, headline, city: f.ciudad, type: esLoteo ? 'loteo' : 'proyecto', op: enVenta ? 'venta' : '',
      financiacion: ofreceFinanciacion, description: condicion || (headline !== f.tagline ? f.tagline : ''),
      image: imagenPublica(editorial?.image || f.foto_portada), imageAlt: editorial?.imageAlt || name,
      url: '/' + encodeURIComponent(f.slug) }];
  });
}

export function agruparPropiedades(props, distancia) {
  const sitios = [];
  for (const p of props) {
    const direccion = normalizar(p.addr).replace(/^avenida\s+|^av\.\s*/, 'av ').replace(/\s+/g, ' ');
    const ciudad = normalizar(p.city);
    // Una dirección sin número o sin localidad nunca identifica un edificio.
    const key = ciudad && /\d/.test(direccion) && !/\bs\s*\/\s*n\b/.test(direccion) && ciudad + '|' + direccion;
    let sitio = key && sitios.find(s => s.key === key && distancia(s.ll, p.ll) <= 20);
    if (!sitio) {
      sitio = { key, ll: p.ll, ele: p.ele, addr: p.addr, city: p.city, units: [] };
      sitios.push(sitio);
    }
    sitio.units.push(p);
  }
  return sitios;
}

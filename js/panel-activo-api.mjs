import {rotuloComercialTerrazas, SLUG_TERRAZAS} from './ficha-lote-recorrido.mjs';

// El inventario valida el número original. Sólo adaptamos la lectura y nunca
// interpretamos un texto de un cliente ni un número catastral como identidad.
export function loteComercial(row) {
  if (!row.lote_id) return '';
  if (row.proyecto_slug && row.proyecto_slug !== SLUG_TERRAZAS) return row.lote_numero || '';
  return rotuloComercialTerrazas(row.lote_id) ||
    (row.proyecto_slug === SLUG_TERRAZAS ? 'Número comercial pendiente' : row.lote_numero || '');
}

// La referencia compartida se asigna en QA una vez por consulta. 1=A, 26=Z, 27=AA.
export function letraConsulta(orden) {
  if(!Number.isSafeInteger(orden)||orden<1)return '';
  let letra='';
  for(let n=orden;n>0;n=Math.floor((n-1)/26))letra=String.fromCharCode(65+(n-1)%26)+letra;
  return letra;
}

function destinoVisible(section,row) {
  if(section==='casos' && row.perfil_id && !Object.hasOwn(row,'orden_consulta'))row={...row,orden_consulta:null};
  if (!['casos','lotes_asignados','pedidos','notas_compartidas','notas_consulta'].includes(section) || !row.lote_id) return row;
  if (row.proyecto_slug && row.proyecto_slug !== SLUG_TERRAZAS) return row;
  const label = rotuloComercialTerrazas(row.lote_id);
  if (!label && row.proyecto_slug !== SLUG_TERRAZAS) return row;
  const lote_numero = loteComercial(row);
  const visible = {...row,lote_numero};
  if (section !== 'lotes_asignados') {
    visible.propiedad = (row.proyecto_nombre || 'Terrazas del Piltri')+' · '+lote_numero;
  }
  return visible;
}

// Acceso de la herramienta comercial; reutiliza la sesión del panel llamador.
// No almacena clientes, contraseñas ni tokens. Sólo ID/acción/huella para conciliar.
export function qaPanel(client) {
  return location.origin === 'https://surpatagonian.com' &&
    client.supabaseUrl === 'https://wajkfydxutptcvvfwrvq.supabase.co';
}

export const errorText = error => {
  const code = String(error?.message || '');
  const known = {
    PANEL_NOTA_INTERNA_INVALIDA: 'Revisá la nota de Sur. Debe tener hasta 2000 caracteres y solo se admite al aprobar.',
    PANEL_NOTA_INTERNA_FALLO: 'No se guardó la nota de Sur. El ingreso sigue pendiente.',
    PANEL_ACCION_INVALIDA: 'Esta versión no admite la operación. Conservá el texto y actualizá la pantalla.',
    PANEL_LOTE_NO_DISPONIBLE: 'El lote ya no está disponible. Revisá la consulta con la inmobiliaria.',
    PANEL_LOTE_CAMBIO: 'La identificación del lote cambió. Verificá con la inmobiliaria qué lote confirmó el cliente.',
    PANEL_PROPIEDAD_INVALIDA: 'Elegí una propiedad del catálogo de Sur.',
    PANEL_NOTA_REQUERIDA: 'Escribí la nota o el resultado antes de guardar.',
    PANEL_EMAIL_FICHA: 'El email debe coincidir con el de la ficha del cliente.',
    PANEL_GESTION_EXISTENTE: 'Ya existe una gestión de este interesado para esta propiedad. Abrila desde su ficha.',
    PANEL_EMAIL_INVALIDO: 'Ingresá un email válido.',
    PANEL_EMAIL_EXISTENTE: 'Este email ya está registrado. Abrí la ficha desde Leads.',
    PANEL_CONTACTO_REQUERIDO: 'Completá al menos un email o un teléfono.',
    PANEL_CONFIRMACION_REQUERIDA: 'Confirmá que contactaste a la persona y verificaste esta consulta por esta propiedad.',
    PANEL_FECHA_REQUERIDA: 'Revisá la fecha: los hechos deben haber ocurrido; las próximas acciones necesitan una fecha futura.',
    PANEL_NO_AUTORIZADO: 'La herramienta está cerrada o tu acceso cambió. Volvé a ingresar.',
    PANEL_ACCION_NO_AUTORIZADA: 'Tu rol no puede realizar esta acción.',
    PANEL_VERSION_CAMBIO: 'Otro cambio llegó antes. Actualizá y revisá la ficha.',
    PANEL_ASIGNACION_NO_VIGENTE: 'La propiedad ya no está asignada o disponible. Consultá a Sur.',
    PANEL_PRINCIPAL_NO_VIGENTE: 'El canal cambió. Sur debe revisar la asignación.',
    PANEL_IDENTIDAD_REQUIERE_REVISION: 'Hay más de una ficha con el mismo email. Revisá el CRM.',
    PANEL_IDENTIDAD_CAMBIO: 'La identidad cambió. Revisá nuevamente las coincidencias antes de aprobar.',
    PANEL_TRANSICION_INVALIDA: 'Esta acción ya no corresponde al estado actual. Actualizá.',
    PANEL_REQUIERE_INGRESO_APROBADO: 'Sur debe aprobar el ingreso antes de coordinar una visita.',
    PANEL_OPERACION_PREVIA_RECUPERADA: 'El envío anterior ya estaba guardado. Revisá su ficha antes de volver a enviar; no se creó otra solicitud.',
    PANEL_INTENTO_CERRADO: 'Este intento se cerró sin aplicarse. Volvé a abrir el formulario.',
    PANEL_OPERACION_REUTILIZADA: 'Ese intento ya se utilizó con otros datos. Revisá el resultado guardado.',
    PANEL_OPERACION_PENDIENTE: 'Hay una operación pendiente de verificar. Conservá los datos y usá Revisar resultado.',
    PANEL_RESULTADO_INCIERTO: 'No recibimos confirmación. Conservá el formulario y reintentá: se usará el mismo número de operación.'
  };
  return known[code] || 'No se pudo guardar. Revisá los campos y actualizá antes de intentarlo nuevamente.';
};

// El catálogo autorizado determina las asignaciones. Sólo se completa la
// operación pública que las versiones anteriores de la RPC no entregan.
async function completarOperacion(client,filas){
  const faltan=[...new Set(filas.filter(p=>p.propiedad_id&&!p.operacion).map(p=>p.propiedad_id))];
  if(!faltan.length)return filas;
  const operaciones=new Map();
  for(let i=0;i<faltan.length;i+=50){
    try{
      const {data,error}=await client.from('propiedades').select('id,operacion')
        .eq('activa',true).in('id',faltan.slice(i,i+50));
      if(!error)for(const p of data||[])operaciones.set(p.id,p.operacion);
    }catch{ /* Si falla la lectura no presentar un alquiler como precio de venta. */ }
  }
  return filas.map(p=>p.operacion?p:{...p,operacion:operaciones.get(p.propiedad_id)||null});
}

export function panelAPI(client, uid, storage = sessionStorage) {
  const key = `sp-panel-operacion-v1:${uid}`;
  let busy = false;
  const pending = () => { try { return JSON.parse(storage.getItem(key) || 'null'); } catch { return null; } };
  async function read(section, id = null) {
    const rows = [], seen = new Set();
    let cursor = null, cut = null;
    for (;;) {
      const {data, error} = await client.rpc('rpc_panel_activo_leer_v1', {
        p_seccion: section, p_id: id, p_cursor: cursor, p_corte: cut, p_limite: 200
      });
      if (error) throw error;
      if (['identidad','operacion'].includes(section)) return data;
      if (!data || !Array.isArray(data.filas)) throw Error('PANEL_RESPUESTA_INVALIDA');
      for (const row of data.filas) {
        if (seen.has(row.id)) throw Error('PANEL_PAGINACION_INVALIDA');
        seen.add(row.id); rows.push(destinoVisible(section,row));
      }
      if (!data.hay_mas) return section==='catalogo'?completarOperacion(client,rows):rows;
      if (!data.cursor || data.cursor === cursor || !data.corte) throw Error('PANEL_PAGINACION_INVALIDA');
      cursor = data.cursor; cut = data.corte;
    }
  }
  async function recover() {
    const p = pending();
    if (!p) return null;
    const result = await read('operacion', p.id);
    if (result.recibo) storage.removeItem(key);
    return result.recibo;
  }
  async function closePending() {
    if (busy) throw Error('PANEL_OPERACION_PENDIENTE');
    const p=pending();if(!p)return null;
    busy=true;
    try {
      const {data,error}=await client.rpc('rpc_panel_activo_escribir_v1',{p_operacion:p.id,p_accion:'cerrar_intento',p_datos:{}});
      if(error)throw error;
      if(data?.operacion_id!==p.id)throw Error('PANEL_RESULTADO_INCIERTO');
      storage.removeItem(key);return data;
    } finally {busy=false;}
  }
  async function write(action, data) {
    if (busy) throw Error('PANEL_OPERACION_PENDIENTE');
    busy = true;
    try {
      const payload = JSON.stringify({action,data});
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
      const hash = [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
      let p = pending();
      if (p && (p.action !== action || p.hash !== hash)) {
        const previous=await recover();
        if (pending()) throw Error('PANEL_OPERACION_PENDIENTE');
        throw Error(previous?.cancelada?'PANEL_INTENTO_CERRADO':'PANEL_OPERACION_PREVIA_RECUPERADA');
      }
      if (!p) {
        p = {id:crypto.randomUUID(), action, hash};
        storage.setItem(key,JSON.stringify(p));
      }
      let result;
      try { result = await client.rpc('rpc_panel_activo_escribir_v1', {p_operacion:p.id,p_accion:action,p_datos:data}); }
      catch { throw Error('PANEL_RESULTADO_INCIERTO'); }
      if (result.error) {
        // SQL rejection is atomic. Transport failures retain the original ID.
        if (/^(P\d{4}|22\w{3}|23\w{3}|42501)$/.test(String(result.error.code))) storage.removeItem(key);
        throw result.error;
      }
      if (!result.data || result.data.operacion_id !== p.id) throw Error('PANEL_RESULTADO_INCIERTO');
      storage.removeItem(key);
      return result.data;
    } finally { busy = false; }
  }
  // La lectura es idempotente por nota. No ocupa el intento de un formulario en curso.
  async function marcarNotasLeidas(datos) {
    for (let i=0;i<datos.ids.length;i+=200) {
      const ids=datos.ids.slice(i,i+200);
      const operacion=crypto.randomUUID();
      const {data,error}=await client.rpc('rpc_panel_activo_escribir_v1',{
        p_accion:'leer_notas_sur',p_operacion:operacion,p_datos:{...datos,ids}
      });
      if (error) throw error;
      if (data?.operacion_id!==operacion || data.leidas!==ids.length) throw Error('PANEL_RESULTADO_INCIERTO');
    }
  }
  return {read, write, recover, pending, closePending, marcarNotasLeidas};
}


// El aviso es efímero y sin datos. La única fuente de contenido es la lectura
// autenticada del panel. Descartar siempre el contenido entrante de Realtime.
async function temaRespuestas(id){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('sp-respuesta-v1/'+id));
  return 'sp-r-'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function avisarRespuesta(client,id){
  if(!id||!client.channel)return;
  let canal;
  try{
    canal=client.channel(await temaRespuestas(id));
    if(canal.httpSend)await canal.httpSend('actualizar',{});
    else await canal.send({type:'broadcast',event:'actualizar',payload:{}});
  }catch{
    // La escritura ya fue confirmada. Un fallo de transporte no debe duplicarla.
  }finally{
    if(canal)try{await client.removeChannel(canal);}catch{}
  }
}

export function escucharRespuestas(client,uid,leer){
  const canales=new Map();
  let cerrado=false,leyendo=false,pendiente=false,timer,proxima=0,reintentos=0;
  function programar(){
    if(cerrado||!pendiente||document.hidden||leyendo||timer)return;
    timer=setTimeout(async()=>{
      timer=null;
      if(cerrado||document.hidden)return;
      leyendo=true;
      pendiente=false;
      proxima=Date.now()+1000;
      try{
        if(!await leer()&&reintentos++<3){
          pendiente=true;
          proxima=Date.now()+1000*reintentos;
        }
      }finally{leyendo=false;programar();}
    },Math.max(0,proxima-Date.now()));
  }
  function avisado(){pendiente=true;reintentos=0;programar();}
  function volver(){if(!document.hidden&&canales.size)avisado();}
  function quitar(id){
    const c=canales.get(id);
    canales.delete(id);
    if(c?.canal)void client.removeChannel(c.canal).catch(()=>{});
  }
  async function agregar(id){
    const registro={};
    canales.set(id,registro);
    try{
      const tema=await temaRespuestas(id);
      if(canales.get(id)!==registro)return;
      const canal=registro.canal=client.channel(tema);
      canal.on('broadcast',{event:'actualizar'},()=>{
        if(canales.get(id)===registro)avisado();
      }).subscribe(estado=>{
        if(estado==='SUBSCRIBED'&&canales.get(id)===registro)avisado();
      });
    }catch{if(canales.get(id)===registro)quitar(id);}
  }
  function actualizar(filas){
    if(cerrado||!client.channel)return;
    const ids=new Set(filas.map(c=>c.id).filter(Boolean));
    for(const id of canales.keys())if(!ids.has(id))quitar(id);
    for(const id of ids)if(!canales.has(id))void agregar(id);
  }
  function cerrar(){
    cerrado=true;clearTimeout(timer);
    for(const id of canales.keys())quitar(id);
    window.removeEventListener('online',volver);
    window.removeEventListener('pagehide',salir);
    document.removeEventListener('visibilitychange',volver);
    auth?.data?.subscription?.unsubscribe();
  }
  function salir(e){if(!e.persisted)cerrar();}
  let auth;
  auth=client.auth.onAuthStateChange((evento,sesion)=>{
    if(evento==='SIGNED_OUT'||sesion?.user?.id&&sesion.user.id!==uid)cerrar();
  });
  window.addEventListener('online',volver);
  window.addEventListener('pagehide',salir);
  document.addEventListener('visibilitychange',volver);
  return {actualizar,cerrar,activo:()=>!cerrado};
}

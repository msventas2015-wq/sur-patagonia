import {letraConsulta,panelAPI,qaPanel,errorText,avisarRespuesta} from './panel-activo-api.mjs?v=respuestas-2812';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v&&Number.isFinite(+new Date(v))?new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Salta'}).format(new Date(v)):'Sin fecha';
const input=(label,name,type='text',value='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" required></label>`;
const textarea=(label,name)=>`<label>${label}<textarea name="${name}" maxlength="4000" required></textarea></label>`;
let installed;

export {loteComercial} from './panel-activo-api.mjs';
export {letraConsulta};

export function referenciaVisible(c) {
  const letra=letraConsulta(c?.orden_consulta);
  return [c?.canal_nombre,letra&&'Manual '+letra].filter(Boolean).join(' · ');
}

// Sólo el vínculo de aprobación acredita esta derivación. Un QR del mismo canal no la hereda.
export function referenciasCRM(casos) {
  const porContacto=new Map();
  for(const c of casos){
    if(c.estado!=='aprobada'||!c.contacto_id)continue;
    if(porContacto.has(c.contacto_id))throw Error('PANEL_RESPUESTA_INVALIDA');
    const letra=letraConsulta(c.orden_consulta);
    porContacto.set(c.contacto_id,{caso:c.id,letra:letra||'—',canal:c.canal_nombre,orden:c.orden_consulta,
      rotulo:letra?referenciaVisible(c):'Referencia pendiente'});
  }
  return porContacto;
}
const porAlta=contactos=>contactos.slice().sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||String(a.id).localeCompare(String(b.id)));
// La paleta existente pertenece a la ficha completa. Web · A y NEO · A ocupan posiciones distintas.
export function indicesColorCRM(contactos){
  const indices=new Map(),totales=new Map();
  for(const c of porAlta(contactos)){
    const persona=c.persona_id||c.id, pos=totales.get(persona)||0;
    indices.set(c.id,pos);
    totales.set(persona,pos+1);
  }
  return indices;
}
// Sur conserva su secuencia por persona antes de ocultar canales. NEO usa la que ya reservó.
export function referenciasDeSur(contactos,panel){
  const mapa=new Map(),totales=new Map(),pendientes=new Set();
  for(const c of porAlta(contactos)){
    if(panel?.has(c.id))continue;
    const persona=c.persona_id||c.id;
    if(!panel&&c.origen==='manual'&&c.canal_ref)pendientes.add(persona);
    if(pendientes.has(persona)){
      mapa.set(c.id,{letra:'—',rotulo:'Referencia pendiente'});
      continue;
    }
    const orden=(totales.get(persona)||0)+1;
    totales.set(persona,orden);
    const letra=letraConsulta(orden);
    const canal=c.origen==='manual'?'Sur':c.canal_via==='qr'?'QR':c.canal_via==='link'?'Enlace':c.origen==='web'?'Web':'Sur';
    mapa.set(c.id,{orden,letra,canal,rotulo:canal+' · '+letra});
  }
  return mapa;
}
export async function domicilioCRM(api,personaId) {
  const filas=await api.read('domicilio_persona',personaId);
  if(filas.length!==1||filas[0].id!==personaId||!Number.isInteger(filas[0].version))throw Error('PANEL_RESPUESTA_INVALIDA');
  return filas[0];
}
export async function guardarDomicilioCRM(api,d,datos){
  const domicilio={version:d.version};
  for(const key of ['direccion','ciudad','provincia'])domicilio[key]=String(datos[key]??'').trim();
  return api.write('domicilio_sur',{persona_id:d.id,perfil_id:d.perfil_id,domicilio});
}

// Se monta una sola vez por apertura, fuera de las pestañas de cada consulta.
// Una respuesta tardía sólo puede modificar el nodo de la persona que la inició.
export async function montarDomicilioCRM(client,uid,root,personaId){
  if(!qaPanel(client))return;
  const api=panelAPI(client,uid);
  const campos=[['direccion','Dirección',240],['ciudad','Ciudad',100],['provincia','Provincia',100]];
  const leer=async()=>{
    root.textContent='Cargando domicilio…';
    try{
      const d=await domicilioCRM(api,personaId);
      if(root.isConnected)mostrar(d);
    }catch{
      root.innerHTML='<span role="alert">No se pudo leer el domicilio.</span> <button type="button">Reintentar</button>';
      root.querySelector('button').onclick=leer;
    }
  };
  function mostrar(d){
    root.innerHTML=`<div class="fx-dom-grid">${campos.map(([k,label])=>
      `<div><span class="cc-rot">${label}</span><div class="fx-val">${esc(d[k])||'—'}</div></div>`).join('')}
      <button type="button">Editar domicilio</button></div>`;
    root.querySelector('button').onclick=()=>{
      root.innerHTML=`<form><div class="fx-dom-grid">${campos.map(([k,label,max])=>
        `<label><span class="cc-rot">${label}</span><input type="text" maxlength="${max}" name="${k}" value="${esc(d[k])}"></label>`).join('')}</div>
        <div class="fx-dom-acciones"><span>${d.canal_nombre?'Visible para '+esc(d.canal_nombre):'Solo Sur Patagonian'}</span>
        <button type="button">Cancelar</button><button type="submit">Guardar domicilio</button></div>
        <div role="alert"></div></form>`;
      const form=root.querySelector('form'),error=form.querySelector('[role=alert]');
      form.elements.direccion.focus();
      form.querySelector('[type=button]').onclick=()=>{mostrar(d);root.querySelector('button').focus();};
      form.onsubmit=async e=>{
        e.preventDefault();
        if(form.dataset.busy)return;
        const valores=Object.fromEntries(new FormData(form));
        form.dataset.busy='1';
        for(const control of form.elements)control.disabled=true;
        try{
          await guardarDomicilioCRM(api,d,valores);
          await leer();
          root.querySelector('button')?.focus({preventScroll:true});
        }catch(err){
          delete form.dataset.busy;
          for(const control of form.elements)control.disabled=false;
          error.textContent=err.message==='PANEL_VERSION_CAMBIO'?'El domicilio cambió. Volvé a abrir la ficha antes de guardar.':errorText(err);
        }
      };
    };
  }
  await leer();
}

export async function leerReferenciasCRM(client,uid) {
  if(!qaPanel(client))return null;
  return referenciasCRM(await panelAPI(client,uid).read('casos'));
}
const sinAcentos=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
// Sólo para encontrar una ficha. La identidad sigue resolviéndose por correo.
function telefonoBusqueda(valor) {
  let n=String(valor??'').replace(/\D/g,'');
  if(n.length>=12)n=n.replace(/^549?/,'');
  if(n.length>=11)n=n.replace(/^0/,'');
  if(n.length===12)n=n.replace(/^(\d{2,4})15/,'$1');
  return n;
}
export function coincideCliente(row,valor) {
  const q=String(valor??'').trim().toLowerCase();
  if(!q||String(row.email??'').trim().toLowerCase().includes(q))return true;
  const nombre=sinAcentos(row.nombre);
  if(sinAcentos(q).split(/\s+/).every(p=>nombre.includes(p)))return true;
  if(!/^[+()0-9.\s-]+$/.test(q))return false;
  const t=telefonoBusqueda(q);
  return t.length>=4 && (telefonoBusqueda(row.telefono).includes(t) ||
    String(row.telefono??'').replace(/\D/g,'').includes(q.replace(/\D/g,'')));
}

export function decisionIngreso(c,v,persona=null) {
  const base={id:c.id,version:c.version};
  if(v.accion!=='aprobar')return [v.accion,{...base,motivo:v.motivo}];
  const interna=(v.nota_interna||'').trim();
  const data={...base,identidad_revisada:v.identidad_revisada==='on',consulta_confirmada:v.consulta_confirmada==='on',persona_id:persona};
  // El servidor anterior rechaza la acción nueva, incluso si quedó una pestaña abierta.
  return interna?['aprobar_con_nota',{...data,nota_interna:interna}]:['aprobar',data];
}

export const pendienteDeNota=n=>n.pedir_respuesta===true&&!n.respondida_at;
export function notasEnContacto(notas,casos,id){
  if(!id)return [];
  const candidatos=casos.filter(c=>c.contacto_id===id&&c.estado==='aprobada');
  if(!candidatos.length)return notas.filter(n=>n.web_id===id&&n.contacto_id===id&&!n.caso_id);
  if(candidatos.length!==1)return [];
  const [c]=candidatos;
  return notas.filter(n=>!n.web_id&&n.caso_id===c.id&&n.perfil_id===c.perfil_id&&n.canal_id===c.canal_id);
}
function juntarNotas(anteriores,consultas){
  const porId=new Map(consultas.map(n=>[n.id,n]));
  const anterioresIds=new Set(anteriores.map(n=>n.id));
  return [...anteriores.map(n=>{
    const actual=porId.get(n.id);
    return actual&&actual.caso_id===n.caso_id&&actual.perfil_id===n.perfil_id&&actual.canal_id===n.canal_id
      ?{...n,...actual,propiedad:n.propiedad}:n;
  }),...consultas.filter(n=>!anterioresIds.has(n.id))].sort((a,b)=>Number(pendienteDeNota(b))-Number(pendienteDeNota(a))||Date.parse(b.created_at)-Date.parse(a.created_at));
}
const fase=n=>({nueva:'Nueva',contactado:'Contactado',visita:'Visita',visita_realizada:'Visita realizada',oferta:'Oferta',cerrado:'Cerrado',descartado:'Descartado',rechazada:'Rechazada',borrador:'Cargada',enviada:'Derivada',corregir:'En corrección'})[n.etapa]||'';
function estadoNota(n){
  if(pendienteDeNota(n))return `<button class="pa-button pa-responder-nota" type="button" data-responder-nota="${esc(n.id)}">Responder a ${esc(n.canal_nombre||'la inmobiliaria')}</button>`;
  if(!n.respondida_at)return '';
  return `<div class="pa-respuesta-nota"><small>Sur Patagonian · ${date(n.respondida_at)}</small><p>${esc(n.respuesta)}</p></div>`;
}
function bloqueNotas(notas,nombre,destino){
  if(!notas.length&&!destino)return '';
  const canal=esc(nombre);
  const editor=destino?`<form class="fx-publicar" data-contacto="${esc(destino.id)}" data-canal="${esc(destino.canal_id)}" data-caso="${esc(destino.caso_id)}" data-etapa="${esc(destino.etapa)}">
    <textarea class="crm-nota-input" name="texto" aria-label="Nota para ${canal}" placeholder="Escribí una nota para ${canal}" maxlength="4000" required></textarea>
    <div class="fx-nota-pie">
      <span class="crm-nota-ayuda">Visible para ${canal} en esta consulta</span>
      <button class="crm-nota-save" type="submit">Publicar para ${canal}</button>
    </div>
    <div class="crm-nota-status" role="status"></div>
  </form>`:'';

  return `<details open class="pa-ante" data-notas-consulta><summary>Notas con ${esc(nombre)} <span>${notas.length}</span></summary>
    ${editor}<ol>${notas.map(n=>`<li><time datetime="${esc(n.created_at)}">${date(n.created_at)}</time><div><small>${esc([n.es_sur?'Sur Patagonian':n.canal_nombre||nombre,fase(n)].filter(Boolean).join(' · '))}</small><p>${esc(n.texto)}</p>${estadoNota(n)}</div></li>`).join('')}</ol></details>`;
}
async function antecedentesCaso(api,c,separarNotas=false,actuales=[],destino=null) {
  if(!c.perfil_id||!c.id||!c.canal_id)throw Error('PANEL_RESPUESTA_INVALIDA');
  const [notas,eventos]=await Promise.all([api.read('notas_compartidas',c.perfil_id),api.read('eventos',c.id)]);
  const rows=[],deConsulta=[];
  const add=(n,asunto,texto,notaDelCaso=false)=>{
    if(texto?.trim())rows.push({fecha:n.created_at,asunto,texto,notaDelCaso,delCliente:!n.caso_id});
  };
  for(const n of juntarNotas(notas,actuales)){
    if(n.web_id)continue;
    if(!n.canal_id)throw Error('PANEL_RESPUESTA_INVALIDA');
    if(n.perfil_id!==c.perfil_id||n.canal_id!==c.canal_id||(n.caso_id&&n.caso_id!==c.id))continue;
    if(separarNotas&&n.caso_id===c.id){deConsulta.push(n);continue;}
    const destino=n.caso_id?(c.lote_numero||c.propiedad||'Esta consulta'):n.pedido_id?'Búsqueda del cliente':'General del cliente';
    const letra=n.caso_id&&letraConsulta(c.orden_consulta);
    add(n,letra?'Manual '+letra+' · '+destino:destino,n.texto,separarNotas&&n.caso_id===c.id);
  }
  // La derivación vigente ya está en la ficha. Incluir las alternativas mostradas en esta consulta.
  const historial=eventos.filter(e=>e.caso_id===c.id&&e.perfil_id===c.perfil_id).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
  let actual=true;
  for(const e of historial){
    if(['enviar','enviar_borrador','reenviar'].includes(e.accion)){
      if(actual&&e.detalle?.mensaje?.trim()===c.mensaje?.trim()){actual=false;continue;}
      add(e,'Derivación anterior',e.detalle?.mensaje);
    }else if(e.accion==='mostrar_propiedad'){
      const d=e.detalle||{};
      add({...e,created_at:d.fecha||e.created_at},'Sur · Propiedad mostrada',[d.propiedad_titulo,d.texto].filter(Boolean).join(' · '));
    }else if(e.accion==='corregir')add(e,'Sur · Pedido de corrección',e.detalle?.motivo);
    else if(e.accion==='contacto_validacion')add(e,'Sur · Intento de contacto',e.detalle?.motivo);
  }
  rows.sort((a,b)=>Date.parse(b.fecha)-Date.parse(a.fecha));
  const interes=separarNotas&&c.interes_inicial?.trim();
  const original=interes?`<p data-interes-inicial>${esc(interes)}</p>`:'';
  const row=x=>`<li><time datetime="${esc(x.fecha)}">${esc(date(x.fecha))}</time><div><small>${esc(x.asunto)}</small><p>${esc(x.texto)}</p></div></li>`;
  const bloque=(lista,titulo,atributo='',unidad='')=>lista.length?`<details open class="pa-ante"${atributo}><summary>${titulo} <span>${lista.length}${unidad}</span></summary>
    <ol>${lista.map(row).join('')}</ol></details>`:'';
  const nombre=esc(c.canal_nombre||'la inmobiliaria');
  return original+bloque(rows.filter(x=>!x.notaDelCaso&&!x.delCliente),'Antecedentes de '+nombre,'',' de la consulta')
    +bloque(rows.filter(x=>x.delCliente),'Del cliente · '+nombre)
    +bloqueNotas(deConsulta,c.canal_nombre||'la inmobiliaria',
      destino?.id===c.contacto_id&&destino?.caso_id===c.id&&destino?.canal_id===c.canal_id?destino:null);
}
export async function antecedentesCRM(api,contactoId,casos,actuales=[],destino=null) {
  if(!contactoId)return '';
  const casoVinculado=c=>c.contacto_id===contactoId&&c.estado==='aprobada';
  let matches=casos?.filter(casoVinculado)||[];
  if(!matches.length) matches=(await api.read('casos')).filter(casoVinculado);
  if(matches.length>1)throw Error('PANEL_RESPUESTA_INVALIDA');
  if(!matches.length)return '';
  const html=await antecedentesCaso(api,matches[0],true,actuales,destino);
  return html+`<button type="button" class="pa-button" data-bs-mostrar="${esc(matches[0].id)}">Registrar otra propiedad mostrada</button>`;
}

export async function mostrarAntecedentesIngreso(target,api,c) {
  target.textContent='Consultando antecedentes de la inmobiliaria…';
  try {
    target.innerHTML=await antecedentesCaso(api,c);
    target.querySelectorAll('details[open]').forEach(el=>el.open=false);
  }
  catch {
    target.innerHTML='No se pudieron leer los antecedentes. <button type="button" class="pa-button">Reintentar</button>';
    target.querySelector('button').onclick=()=>mostrarAntecedentesIngreso(target,api,c);
  }
}

export async function leerAntecedentes(client,uid,contactoId,origen) {
  if(!qaPanel(client))return '';
  const api=panelAPI(client,uid);
  const [actuales,destinos]=await Promise.all([api.read('notas_consulta',contactoId),api.read('destino_nota',contactoId)]);
  const destino=destinos.length===1&&destinos[0].id===contactoId?destinos[0]:null;
  if(origen==='web'){
    const web=notasEnContacto(actuales,[],contactoId);
    return bloqueNotas(juntarNotas([],web),destino?.canal_nombre||web[0]?.canal_nombre||'la inmobiliaria',
      destino&&!destino.caso_id&&web.every(n=>n.canal_id===destino.canal_id)?destino:null);
  }
  return antecedentesCRM(api,contactoId,installed?.casosListos(),actuales,destino);
}


// Cada aviso abre el formulario de la solicitud real, dentro de su consulta.
export function notasCompartidasCRM(contactoId){
  return installed?.notasDeConsulta(contactoId);
}
export function avisosCRM(contactoId){
  return installed?.avisos(contactoId)||[];
}
export async function publicarNotaCRM(datos){
  if(!installed)throw Error('PANEL_VERSION_CAMBIO');
  await installed.publicarNota(datos);
}
export {errorText};
export async function responderNotaCRM(contactoId,notaId){
  if(!installed)throw Error('PANEL_VERSION_CAMBIO');
  await installed.responderNota(notaId,contactoId);
}
export async function registrarOtraPropiedad(id){
  if(!installed)throw Error('PANEL_VERSION_CAMBIO');
  return installed.mostrar(id);
}
export async function abrirAvisoCRM(contactoId,pedidoId){
  const aviso=avisosCRM(contactoId).find(x=>x.id===pedidoId);
  if(!aviso)throw Error('PANEL_VERSION_CAMBIO');
  return installed.abrirAviso(aviso);
}


const tipos=['Ingresos','Notas','Visitas','Pedidos'];
const titulos=['Solicitud de ingreso','Preguntas de la inmobiliaria','Solicitud de visita','Pedido de la inmobiliaria'];
const horaArgentina=t=>new Date(+new Date(t)-10800000).toISOString().slice(0,16);
const filtroInicial=()=>({q:'',canal:'',tipo:'',estado:'',desde:'',hasta:'',pagina:0});
const porId=rows=>new Map(rows.map(r=>[r.id,r]));
const reciente=(a,b)=>b.t-a.t||String(a.key).localeCompare(String(b.key));
const grupoNota=n=>JSON.stringify([n.canal_id,n.web_id?'web':'manual',n.web_id||n.caso_id||n.id,n.perfil_id||'']);
const pasoVisita=(r,ahora)=>r.tipo==='visita'&&r.estado==='coordinada'&&Date.parse(r.fecha_confirmada)<=ahora;

// El historial sigue los eventos, aun cuando una misma derivación se corrija varias veces.
// Los avisos y las respuestas se vinculan por consulta y canal, nunca por persona + inmueble.
function armarBandeja(casos,pedidos,notas,eventos,ahora){
  const casosId=porId(casos),pedidosId=porId(pedidos),ultimos=new Map(),grupos=new Map();
  const cola=[],agenda=[],historial=[],porAsunto=new Map();
  const agregar=(r,tipo,key,t,label,texto,pregunta='')=>{
    const entry={r,tipo,key,t:Date.parse(t),label,texto,pregunta};
    historial.push(entry);
    const asunto=clave(r,tipo);
    if(!porAsunto.has(asunto))porAsunto.set(asunto,[]);
    porAsunto.get(asunto).push(entry);
  };
  function clave(r,tipo){
    if(r.web_id)return 'web/'+r.canal_id+'/'+r.web_id;
    if(tipo===0||r.caso_id)return 'manual/'+r.canal_id+'/'+(r.caso_id||r.id);
    return 'otro/'+r.canal_id+'/'+(r.pedido_id||r.id);
  }
  const etiquetas={contacto_validacion:'Intento de contacto',corregir:'Corrección solicitada',reenviar:'Solicitud reenviada',
    aprobar:'Ingreso aprobado',rechazar:'Ingreso rechazado',mostrar_propiedad:'Propiedad mostrada',
    responder:'Pedido respondido',coordinar:'Visita confirmada',realizar:'Visita realizada',
    declinar:'Visita declinada',cancelar_pedido:'Pedido cancelado'};
  const mensajes=new Map();
  for(const e of eventos.slice().sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at))){
    const d=e.detalle||{},p=pedidosId.get(e.pedido_id),c=casosId.get(e.caso_id);
    if(c&&['enviar','enviar_borrador','reenviar','contacto_validacion'].includes(e.accion)){
      ultimos.set(c.id,{accion:e.accion,created_at:e.accion==='contacto_validacion'?ultimos.get(c.id)?.created_at||c.created_at:e.created_at});
      if(e.accion!=='contacto_validacion')mensajes.set(c.id,d.mensaje);
    }
    if(!Object.hasOwn(etiquetas,e.accion))continue;
    const dePedido=['responder','coordinar','realizar','declinar','cancelar_pedido'].includes(e.accion);
    const r=dePedido?p:c;
    if(!r||e.caso_id&&p&&p.caso_id!==e.caso_id||e.perfil_id&&r.perfil_id!==e.perfil_id)continue;
    let label=etiquetas[e.accion];
    if(e.accion==='coordinar'&&d.estado_anterior==='coordinada')label='Visita reprogramada';
    if(p?.tipo==='visita'&&(e.accion==='cancelar_pedido'||e.accion==='declinar'&&d.estado_anterior==='coordinada'))label='Visita cancelada';
    const texto=[d.propiedad_titulo,d.fecha&&date(d.fecha),d.motivo||d.respuesta||d.texto||d.mensaje].filter(Boolean).join(' · ');
    agregar(r,dePedido?(p.tipo==='visita'?2:3):0,e.id,e.created_at,label,texto,
      dePedido?r.detalle:e.accion==='reenviar'?'':mensajes.get(r.id)||r.mensaje);
  }
  for(const r of casos){
    if(r.estado!=='enviada')continue;
    const e=ultimos.get(r.id);
    const label=e?.accion==='contacto_validacion'?'Contacto pendiente':e?.accion==='reenviar'?'Corregida':'Validar ingreso';
    cola.push({r,tipo:0,key:r.id,t:Date.parse(e?.created_at||r.updated_at||r.created_at),label,texto:r.mensaje});
  }
  for(const n of notas){
    if(pendienteDeNota(n)){
      const key=grupoNota(n);
      if(!grupos.has(key))grupos.set(key,[]);
      grupos.get(key).push(n);
    }else if(n.respondida_at)agregar(n,1,n.id,n.respondida_at,'Nota respondida',n.respuesta,n.texto);
    else agregar(n,1,n.id,n.created_at,n.es_sur?'Nota de Sur':'Nota compartida',n.texto);
  }
  for(const [key,qs] of grupos){
    qs.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||a.id.localeCompare(b.id));
    const r=qs[0];
    cola.push({r,tipo:1,key,t:Date.parse(r.created_at),qs,label:qs.length===1?'1 pregunta':qs.length+' preguntas',texto:r.texto});
  }
  for(const r of pedidos){
    const visita=r.tipo==='visita',vencida=pasoVisita(r,ahora);
    const item={r,tipo:visita?2:3,key:r.id,t:Date.parse(r.created_at),texto:r.detalle,
      label:visita?'Por coordinar':r.nombre?'Pedido de cliente':r.propiedad?'Material de venta':'Pedido general'};
    if(r.estado==='enviado')cola.push(item);
    else if(visita&&r.estado==='coordinada'){
      item.t=Date.parse(r.fecha_confirmada);
      if(vencida||!Number.isFinite(item.t))cola.push({...item,vencida:true,label:vencida?'Falta el resultado':'Revisar fecha'});
      else agenda.push({...item,label:'Visita programada'});
    }
  }
  return {cola,agenda:agenda.sort((a,b)=>a.t-b.t),historial:historial.sort(reciente),casosId,pedidosId,grupos,
    relacionados:(r,tipo)=>(porAsunto.get(clave(r,tipo))||[]).slice().sort(reciente)};
}

const svg=d=>`<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const flecha=svg('M9 6l6 6-6 6'),atras=svg('M15 6l-6 6 6 6'),cruz=svg('M6 6l12 12M6 18 18 6');
const reloj=svg('M3 4v6h6M3.5 10a9 9 0 1 1 1.5 7M12 7v5l3 2');
const lupa=svg('M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5');
const calendario=svg('M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M3 10h18M8 3v4m8-4v4M8 14h2m4 0h2');
const cerrar=`<button type="button" data-close aria-label="Cerrar" class="bs-icon">${cruz}</button>`;
const buscar=(q='',agencias=false)=>`<label class="bs-search">${lupa}<input type="search" autocomplete="off" placeholder="${agencias?'Buscar inmobiliaria':'Cliente, propiedad o mensaje'}" aria-label="${agencias?'Buscar inmobiliaria':'Buscar por cliente, propiedad, mensaje o inmobiliaria'}" value="${esc(q)}"></label>`;
const vacio=(texto,limpiar)=>`<div class="bs-empty">${esc(texto)}${limpiar?'<button data-clear>Limpiar filtros</button>':''}</div>`;
function paginar(pagina,total,n,unidad=''){
  if(!total)return '';
  return `<div class="bs-pager"><span>${pagina*n+1}–${Math.min(total,(pagina+1)*n)} de ${total}${unidad}</span>${total<=n?'':`<button class="bs-icon" aria-label="Página anterior" data-page="${pagina-1}" ${!pagina?'disabled':''}>${atras}</button><button class="bs-icon" aria-label="Página siguiente" data-page="${pagina+1}" ${(pagina+1)*n>=total?'disabled':''}>${flecha}</button>`}</div>`;
}

export async function mountAdmin(client,{uid,reload,referenciaWeb,revisionCRM,canalesCRM=()=>[],verFicha=()=>false}) {
  if(!qaPanel(client))return;
  if(!installed)installed=createAdmin(client,uid,reload,referenciaWeb,canalesCRM,verFicha);
  installed.attach();await installed.sincronizar(revisionCRM);
}
function createAdmin(client,uid,reload,referenciaWeb,canalesCRM,verFicha) {
  const api=panelAPI(client,uid);let cases=[],requests=[],shared=[],tab='Ingresos',busy=false,lastResult='';
  let apertura=0,loaded=false,recientes=[],anteriores=[],leyendo=false,activo=true;
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/css/panel-activo.css';document.head.append(sheet);
  const dialog=document.createElement('dialog');dialog.className='pa-dialog';dialog.setAttribute('aria-labelledby','bsTitulo');document.body.append(dialog);
  const find=s=>document.querySelector(s);
  const note=(message,sticky=false)=>{if(sticky)lastResult=message;const n=find('#paAdminNotice');if(n)n.textContent=message;};

  let eventos=[],datos,agencias=new Map(),orden=1,filtro=filtroInicial(),paginas=[0,0,0,0],posiciones=[0,0,0,0];
  const libro=document.createElement('dialog'),selector=document.createElement('dialog');
  libro.setAttribute('aria-label','Solicitudes de inmobiliarias');selector.setAttribute('aria-label','Elegir inmobiliaria');
  libro.className='bs-ui bs-book';selector.className='bs-ui bs-picker';dialog.classList.add('bs-ui','bs-detail');
  document.body.append(libro,selector);
  let archivo,filas=[],resultados=[];
  const total=item=>item.qs?.length||1;
  const caso=r=>r.caso_id?datos.casosId.get(r.caso_id):datos.casosId.get(r.id);
  function identificar(r){
    const c=caso(r);
    return {nombre:r.web_id?nombreNota(r):r.nombre||c?.nombre,email:r.email||c?.email,telefono:r.telefono||c?.telefono};
  }
  const nombre=r=>agencias.get(r.canal_id)?.nombre||r.canal_nombre||'Canal sin nombre';
  const punto=r=>`<i class="bs-dot" style="--canal:${agencias.get(r.canal_id)?.color||'#8a8a82'}"></i>`;
  const canal=r=>`${punto(r)}<strong>${esc(nombre(r))}</strong>`;
  const cliente=r=>identificar(r).nombre||r.propiedad||'Pedido general';
  const elegir=f=>`<button type="button" data-agency aria-label="Filtrar por inmobiliaria" aria-haspopup="dialog">
      ${f.canal?punto({canal_id:f.canal}):svg('M3 21h18M5 21V4h10v17m0-12h4v12M9 8h2m-2 4h2m-2 4h2')}
      <span>${f.canal?esc(nombre({canal_id:f.canal})):'Todas ('+agencias.size+')'}</span>${svg('M6 9l6 6 6-6')}</button>`;
  function indexar(){
    datos=armarBandeja(cases,requests,shared,eventos,Date.now());
    const canales=canalesCRM();
    agencias=new Map(canales.filter(c=>c.activo&&c.tipo_acceso==='activo').map(c=>[c.id,c]));
    const colores=porId(canales);
    for(const r of [...cases,...requests,...shared]){
      if(r.canal_id&&!agencias.has(r.canal_id))agencias.set(r.canal_id,colores.get(r.canal_id)||{id:r.canal_id,nombre:r.canal_nombre});
    }
    for(const item of [...datos.cola,...datos.historial,...datos.agenda]){
      const {r,qs}=item,p=identificar(r);
      item.busqueda=sinAcentos([nombre(r),p.nombre,p.telefono,p.email,destinationLabel(r),r.detalle,r.mensaje,item.texto,item.pregunta,item.label,...(qs||[]).map(n=>n.texto)].filter(Boolean).join(' '));
    }
  }
  function coincide(item,f,sinCanal=false){
    if(!sinCanal&&f.canal&&item.r.canal_id!==f.canal)return false;
    if(f.q&&!item.busqueda.includes(sinAcentos(f.q)))return false;
    if(f.tipo!==''&&item.tipo!==Number(f.tipo)||f.estado&&item.label!==f.estado)return false;
    if(!f.desde&&!f.hasta)return true;
    if(!Number.isFinite(item.t))return false;
    const dia=horaArgentina(item.t).slice(0,10);
    return (!f.desde||dia>=f.desde)&&(!f.hasta||dia<=f.hasta);
  }
  function picker(f,base,cambiar){
    const counts=new Map();
    for(const x of base)if(coincide(x,f,true))counts.set(x.r.canal_id,(counts.get(x.r.canal_id)||0)+total(x));
    selector.innerHTML=`<header><h2>Inmobiliarias · ${agencias.size}</h2>${cerrar}</header>${buscar('',true)}<section></section>`;
    const campo=selector.querySelector('input'),lista=selector.querySelector('section');
    const pintar=()=>{
      const keys=[...agencias.keys()].filter(k=>sinAcentos(nombre({canal_id:k})).includes(sinAcentos(campo.value))).sort((a,b)=>nombre({canal_id:a}).localeCompare(nombre({canal_id:b}),'es'));
      lista.innerHTML=['',...keys].map(k=>`<button data-pick="${esc(k)}" aria-pressed="${k===f.canal}">${k?canal({canal_id:k}):'<strong>Todas las inmobiliarias</strong>'}${k?' <small>'+(counts.get(k)||0)+(f===filtro?' pend.':'')+'</small>':''}${k===f.canal?svg('M4 12l5 5 11-11'):''}</button>`).join('')+(!keys.length?vacio('Sin coincidencias',false):'');
      lista.scrollTop=0;
    };
    campo.oninput=pintar;
    selector.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      selector.close();
      if(b.hasAttribute('data-pick')){f.canal=b.dataset.pick;cambiar();}
    };
    pintar();selector.showModal();campo.focus();
  }
  function tarjeta(x,i){
    const {r,tipo,t,label,vencida,texto}=x;
    const preview=tipo===2&&!vencida&&r.fecha_tentativa?'Fecha propuesta para el '+date(r.fecha_tentativa):texto;
    return `<button data-open="${i}" class="bs-card" style="--canal:${agencias.get(r.canal_id)?.color||'#8a8a82'}">
      <span class="bs-sender">${canal(r)}${flecha}</span>
      <strong>${esc(cliente(r))}</strong>${identificar(r).nombre?`<span>${esc(destinationLabel(r))}</span>`:''}
      <span class="bs-preview">${esc(preview)}</span>
      <span class="bs-meta"><b class="${vencida?'bs-warn':''}">${esc(label)}</b><time>${date(t)}</time></span></button>`;
  }
  function lista(){
    const root=find('#paAdminContent');
    if(!root||!loaded)return;
    const k=tipos.indexOf(tab),counts=[0,0,0,0];
    const coinciden=datos.cola.filter(x=>coincide(x,filtro));
    for(const x of coinciden)counts[x.tipo]+=total(x);
    filas=coinciden.filter(x=>x.tipo===k).sort((a,b)=>Number(!!b.vencida)-Number(!!a.vencida)||orden*reciente(b,a));
    const pag=paginas[k]=Math.min(paginas[k],Math.max(0,Math.ceil(filas.length/10)-1));
    const filtrado=filtro.q||filtro.canal;
    const n=counts.reduce((a,b)=>a+b,0);
    find('#paAdminCount').textContent=n+(n===1?' pendiente':' pendientes')+(filtrado?(n===1?' filtrado':' filtrados'):'');
    root.querySelector('.bs-tabs').innerHTML=tipos.map((label,i)=>`<button data-tab="${i}" aria-pressed="${i===k}">${label} <em>${counts[i]}</em></button>`).join('');
    root.querySelector('[data-picker]').innerHTML=elegir(filtro);
    root.querySelector('.bs-sort').innerHTML=`<button data-order title="Cambiar orden" aria-label="Orden actual, ${orden===1?'más antiguos':'más recientes'}. Cambiar orden">${svg(orden===1?'M4 4h6M4 9h9M4 14h12M19 4v16m-4-4 4 4 4-4':'M4 4h12M4 9h9M4 14h6M19 20V4m-4 4 4-4 4 4')}<span>${orden===1?'Más antiguos':'Más recientes'}</span></button>
      ${filtrado?`<button data-clear class="bs-icon" aria-label="Limpiar filtros">${cruz}</button>`:''}
      ${k===2?`<button data-book="agenda">${calendario}Agenda</button>`:''}
      ${filas.length>1?paginar(pag,filas.length,10,k===1?' consultas':''):''}`;
    const deck=root.querySelector('.bs-deck');
    deck.innerHTML=filas.slice(pag*10,pag*10+10).map((x,i)=>tarjeta(x,pag*10+i)).join('')||vacio(filtrado?'Sin coincidencias':'Sin pendientes en '+tab,filtrado);
    deck.scrollTop=posiciones[k];
    deck.onscroll=()=>{posiciones[k]=deck.scrollTop;};
  }
  function abrirLibro(modo){
    archivo={...filtroInicial(),canal:filtro.canal,q:filtro.q,modo};
    pintarLibro();
    libro.showModal();
  }
  function pintarLibro(){
    const f=archivo,h=f.modo==='historial',base=h?datos.historial:datos.agenda;
    const opciones=(campo,titulo,valores)=>`<label>${titulo}<select data-filter="${campo}"><option value="">Todos</option>${valores.map(([id,v])=>`<option value="${esc(id)}" ${f[campo]===String(id)?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
    const labels=[...new Set(datos.historial.map(e=>e.label))].sort();
    libro.innerHTML=`<header><div><button data-close>${atras} Volver al CRM</button><h2>${h?'Historial de solicitudes':'Agenda de visitas'}</h2></div>${cerrar}</header>
      <div class="bs-filters"><div>Buscar${buscar(f.q)}</div><div>Inmobiliaria${elegir(f)}</div>
      <details ${innerWidth>700||f.tipo||f.estado||f.desde||f.hasta?'open':''}><summary>Más filtros</summary><div>
      ${h?opciones('tipo','Tipo',tipos.map((n,i)=>[i,n]))+opciones('estado','Movimiento',labels.map(x=>[x,x])):''}
      ${['desde','hasta'].map(k=>`<label>${k==='desde'?'Desde':'Hasta'}<input type="date" data-filter="${k}" value="${esc(f[k])}"></label>`).join('')}</div></details>
      <button data-clear>Limpiar</button></div><div class="bs-pages"></div><section></section>`;
    const actualizar=(inicio=true)=>{
      resultados=base.filter(item=>coincide(item,f));
      f.pagina=inicio?0:Math.min(f.pagina,Math.max(0,Math.ceil(resultados.length/12)-1));
      const n=resultados.length;
      libro.querySelector('.bs-pages').innerHTML=`<span role="status">${n} ${h?(n===1?'movimiento':'movimientos'):(n===1?'visita programada':'visitas programadas')}</span>${paginar(f.pagina,n,12)}`;
      const list=libro.querySelector('section');
      list.innerHTML=resultados.slice(f.pagina*12,f.pagina*12+12).map(({r,t,label,pregunta,texto},i)=>`<button class="bs-event" data-entry="${f.pagina*12+i}">
        <span><span class="bs-sender">${canal(r)}</span><time>${date(t)}</time></span><span><strong>${esc(cliente(r))}</strong><small>${esc(destinationLabel(r))}</small></span>
        <span><b>${esc(label)}</b><small>${esc(pregunta||texto)}</small></span>${flecha}</button>`).join('')||vacio(f.hasta&&f.desde>f.hasta?'Revisá el intervalo de fechas':'Sin resultados',true);
      list.scrollTop=0;
    };
    libro.oninput=e=>{f[e.target.dataset.filter||'q']=e.target.value;actualizar();};
    libro.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-close'))libro.close();
      else if(b.hasAttribute('data-clear')){archivo={...filtroInicial(),modo:f.modo};pintarLibro();}
      else if(b.hasAttribute('data-agency'))picker(f,base,()=>{f.pagina=0;pintarLibro();libro.querySelector('[data-agency]').focus();});
      else if(b.dataset.page){f.pagina=Number(b.dataset.page);actualizar(false);}
      else if(b.dataset.entry){
        const x=resultados[Number(b.dataset.entry)];
        if(h)detalleHistorico(x);
        else try{await open(x.r.id,'Visitas');}catch(error){window.alert(errorText(error));}
      }
    };
    actualizar(false);
  }
  // El nombre de la ficha sólo se resuelve en el CRM y para las web presentes en Notas.
  let nombresWeb=new Map();
  async function nombresDeFichas(notas){
    const map=new Map();
    const ids=[...new Set(notas.filter(n=>n.web_id).map(n=>referenciaWeb?.(n.web_id,n.canal_id)?.personaId).filter(Boolean))];
    try{
      for(let i=0;i<ids.length;i+=100){
        const {data,error}=await client.from('personas').select('id,nombre').in('id',ids.slice(i,i+100));
        if(!error)for(const p of data||[])if(p.nombre?.trim())map.set(p.id,p.nombre.trim());
      }
    }catch{ /* Sin ficha se conserva el nombre de la consulta. */ }
    return map;
  }
  function nombreNota(n){
    const ref=n.web_id&&referenciaWeb?.(n.web_id,n.canal_id);
    return nombresWeb.get(ref?.personaId)||n.nombre;
  }
  function origen(row) {
    if(row.web_id){
      const ref=referenciaWeb?.(row.web_id,row.canal_id)?.rotulo;
      const via=row.canal_via==='qr'?'QR':row.canal_via==='link'?'Enlace':null;
      return [row.canal_nombre,ref,via||(!ref?'Web':''),date(row.alta_web)].filter(Boolean).join(' · ');
    }
    const caso=row.caso_id&&cases.find(c=>c.id===row.caso_id);
    return referenciaVisible(caso||row);
  }
  function destinationLabel(row) {
    const caso = row.caso_id && datos?.casosId.get(row.caso_id);
    if (caso?.lote_id) return caso.propiedad;
    if (row.propiedad) return row.propiedad;
    if (row.caso_id) return caso?.propiedad || 'Consulta vinculada';
    if (row.pedido_id) {
      const pedido=datos?.pedidosId.get(row.pedido_id);
      const motivo=pedido?.detalle?.replace(/^Búsqueda de propiedades\s*/,'').trim();
      return motivo?'Búsqueda · '+motivo.slice(0,100)+(motivo.length>100?'…':'')+' · '+date(pedido.created_at):'Búsqueda del cliente';
    }
    if (row.texto) return 'General del cliente';
    if (row.tipo === 'pedido') return row.perfil_id ? 'Pedido sobre el cliente' : 'Pedido general';
    return 'Búsqueda de propiedad';
  }

  const titulo=(r,tipo,cuando)=>`<header><div><h2 tabindex="-1" id="bsTitulo" class="bs-sender">${canal(r)}</h2>
    <small>${esc(tipo)} · ${esc(r.web_id?origen(r).slice((r.canal_nombre||'').length).replace(/^ · /,''):referenciaVisible(caso(r)||r).split(' · ').slice(1).join(' · '))} ${date(cuando||r.created_at)}</small></div>${cerrar}</header>`;
  const mensaje=(label,body)=>body?`<section class="bs-msg"><small>${esc(label)}</small><p>${esc(body)}</p></section>`:'';
  function contexto(r){
    const p=identificar(r);
    return `<div class="bs-context"><div><small>${p.nombre?'Cliente':'Alcance'}</small><strong>${esc(p.nombre||(r.propiedad?'Material de venta':'Pedido general'))}</strong>${esc([p.email,p.telefono].filter(Boolean).join('\n')||(!p.nombre?'Sin cliente asociado':''))}</div>
      <div><small>${r.propiedad||caso(r)?.propiedad?'Propiedad':'Referencia'}</small><strong>${esc(destinationLabel(r))}</strong></div></div>`;
  }
  const movimiento=x=>`<article class="bs-mov"><strong>${esc(x.label)}</strong> · ${date(x.t)}${x.pregunta?`<p>${esc(x.pregunta)}</p>`:''}<p>${esc(x.texto)}</p></article>`;
  function previos(r,tipo,omit){
    const rows=datos.relacionados(r,tipo).filter(x=>x!==omit);
    return rows.length?`<details class="bs-prev"><summary>Antecedentes · ${rows.length}</summary>${rows.map(movimiento).join('')}</details>`:'';
  }
  function detalleHistorico(x){
    const {r,tipo}=x,c=caso(r);
    const contacto=r.web_id||c?.contacto_id;
    const destino=contacto&&verFicha(contacto,false);
    dialog.innerHTML=titulo(r,'Historial · '+tipos[tipo],x.t)+`<div class="pa-form-body">${contexto(r)}${movimiento(x)}${previos(r,tipo,x)}</div><footer>
      <button data-close>Volver</button>
      ${c?.estado==='rechazada'&&!c.contacto_id?'<button data-new>Nueva nota para '+esc(nombre(r))+'</button>':''}
      ${r.tipo==='visita'&&r.estado==='coordinada'?'<button data-visit>Gestionar visita</button>':''}
      ${destino?'<button data-crm>Ver consulta en CRM</button>':''}</footer>`;
    dialog.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-crm')){dialog.close();libro.close();verFicha(contacto,true);}
      else if(b.hasAttribute('data-visit')){try{await open(r.id,'Visitas');}catch(error){window.alert(errorText(error));}}
      else if(b.hasAttribute('data-new'))notaRechazada(c);
      else dialog.close();
    };
    dialog.showModal();dialog.querySelector('h2').focus();
  }
  function notaRechazada(c){
    if(!c||c.estado!=='rechazada'||c.contacto_id)throw Error('PANEL_VERSION_CAMBIO');
    form('Nueva nota',contexto(c)+textarea('Nota para '+esc(nombre(c)),'texto'),
      v=>api.write('nota_sur',{canal_id:c.canal_id,caso_id:c.id,etapa:c.estado,texto:v.texto.trim()}),c);
    dialog.querySelector('[type=submit]').textContent='Publicar para '+nombre(c);
  }
  function adjuntarNavegacion(board){
    if(find('#bsNav'))return;
    board.insertAdjacentHTML('beforebegin',`<nav id="bsNav" class="bs-ui" aria-label="Columnas del CRM"><span id="paAdminCount" role="status">—</span>
      <span data-column></span><button class="bs-icon" data-move="-1" aria-label="Columna anterior">${atras}</button>
      <button class="bs-icon" data-move="1" aria-label="Columna siguiente">${flecha}</button></nav>`);
    const nav=find('#bsNav');
    const offsets=()=>Array.from(board.children,x=>x.getBoundingClientRect().left-board.firstElementChild.getBoundingClientRect().left);
    const actualizar=()=>{
      const i=offsets().findLastIndex(x=>x<=board.scrollLeft+60);
      nav.querySelector('[data-column]').textContent=i>0?board.children[i]?.querySelector('.crm-col-title')?.textContent:'Solicitudes';
      nav.querySelector('[data-move="-1"]').disabled=board.scrollLeft<2;
      nav.querySelector('[data-move="1"]').disabled=board.scrollLeft>=board.scrollWidth-board.clientWidth-2;
    };
    nav.onclick=e=>{
      const d=Number(e.target.closest('button')?.dataset.move);if(!d)return;
      const pos=offsets(),x=board.scrollLeft;
      board.scrollTo({left:d===1?pos.find(v=>v>x+10)??board.scrollWidth:pos.reverse().find(v=>v<x-10)??0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    };
    board.addEventListener('scroll',actualizar,{passive:true});
    window.addEventListener('resize',actualizar);
    document.addEventListener('crm-solicitudes-actualizadas',actualizar);
    actualizar();
  }
  function attach(){
    const board=find('#crmBoard');if(!board||find('#paAdmin'))return;
    board.insertAdjacentHTML('afterbegin',`<section class="crm-col bs-ui" id="paAdmin" aria-label="Solicitudes de inmobiliarias">
      <header><h2>Solicitudes de inmobiliarias</h2><button type="button" data-book="historial">${reloj} Historial</button></header>
      <div id="paAdminContent"></div></section>`);
    adjuntarNavegacion(board);
    find('#paAdmin').onclick=accion;
    render();
  }
  function render(){
    const root=find('#paAdminContent');if(!root)return;
    const foco=root.querySelector('input:focus'),pos=foco?.selectionStart;
    const pestanaActiva=root.querySelector('[data-tab]:focus')?.dataset.tab;
    root.innerHTML=`<div class="bs-tabs" role="group" aria-label="Solicitudes pendientes"></div>
    <div class="bs-tools">${buscar(filtro.q)}<div data-picker></div></div>
    <div class="bs-sort"></div><div id="paAdminNotice" role="status"></div>
    <div class="bs-recovery">${api.pending()?'<button data-recover>Revisar resultado</button><button data-close-attempt>Resolver intento pendiente</button>':''}
    <button data-refresh>Actualizar</button></div>
    <div class="bs-deck">${loaded?'':'Cargando solicitudes…'}</div>`;
    const search=root.querySelector('input');
    if(root.clientWidth<436)search.placeholder=root.clientWidth<315?'Buscar':'Cliente o propiedad';
    search.oninput=()=>{filtro.q=search.value;reiniciar();};
    if(foco){search.focus({preventScroll:true});search.setSelectionRange(pos,pos);}
    if(!loaded){find('#paAdminCount').textContent='—';return;}
    indexar();lista();
    if(pestanaActiva!==undefined)root.querySelectorAll('[data-tab]')[pestanaActiva]?.focus({preventScroll:true});
    if(libro.open)pintarLibro();
  }
  function reiniciar(){paginas.fill(0);posiciones.fill(0);lista();}
  async function accion(e){
    const b=e.target.closest('button');if(!b||!activo)return;
    if(busy){note('Actualizando solicitudes. Volvé a intentar en unos segundos.');return;}
    const d=b.dataset;
    try{
      if('refresh' in d){lastResult='';await refresh();return;}
      if('recover' in d){await refresh();return;}
      if('closeAttempt' in d){form('Resolver intento pendiente','<p>Se recuperará el resultado si ya se guardó. Si no se aplicó, se cerrará el intento sin duplicarlo.</p>',()=>api.closePending());return;}
      if(!loaded)return;
      if(d.book)abrirLibro(d.book);
      else if('agency' in d)picker(filtro,datos.cola,()=>{reiniciar();find('#paAdmin [data-agency]').focus();});
      else if('tab' in d){tab=tipos[Number(d.tab)];lista();find('#paAdmin [aria-pressed=true]').focus({preventScroll:true});}
      else if('order' in d){orden*=-1;reiniciar();find('#paAdmin [data-order]').focus({preventScroll:true});}
      else if('clear' in d){filtro=filtroInicial();reiniciar();render();find('#paAdmin input').focus();}
      else if('page' in d){const k=tipos.indexOf(tab);paginas[k]=Number(d.page);posiciones[k]=0;lista();find('#paAdmin .bs-card')?.focus({preventScroll:true});}
      else if('open' in d){
        const {r,tipo}=filas[Number(d.open)];
        lastResult='';
        if(tipo===1)await responderNota(r.id);
        else await open(r.id,tipos[tipo]);
      }
    }catch(error){note(errorText(error));}
  }

  // Cambiar un filtro del tablero vuelve a dibujar la columna, pero los datos no cambiaron.
  let ultimaCarga,recargandoCRM=false;
  async function sincronizar(revision){
    const mismo=revision!==undefined&&revision===ultimaCarga;
    ultimaCarga=revision;
    if(loaded&&(mismo||recargandoCRM)){
      note(api.pending()?'Hay una operación pendiente de confirmar.':lastResult);
      document.dispatchEvent(new Event('crm-solicitudes-actualizadas'));
      return;
    }
    await refresh();
  }
  async function refresh(){
    if(busy||!activo)return;
    busy=true;
    try{
      const recovered=await api.recover();
      const lecturas=await Promise.all(['casos','pedidos','notas_compartidas','notas_consulta','eventos'].map(k=>api.read(k)));
      const nombres=await nombresDeFichas(lecturas[3]);
      if(!activo)return;
      [cases,requests,anteriores,recientes,eventos]=lecturas;
      nombresWeb=nombres;shared=juntarNotas(anteriores,recientes);loaded=true;
      render();
      document.dispatchEvent(new Event('crm-solicitudes-actualizadas'));
      note(api.pending()?'Hay una operación pendiente de confirmar.':recovered?.cancelada?'El intento anterior se cerró sin aplicarse.':recovered?'Se confirmó el envío anterior.':lastResult);
    }catch(error){
      if(!activo)return;
      cases=[];requests=[];shared=[];eventos=[];loaded=false;datos=null;lastResult='';
      selector.close();dialog.close();libro.close();render();
      find('#paAdminContent .bs-deck').textContent='No se pudo cargar la bandeja. Volvé a actualizar.';
      note(errorText(error));
    }finally{busy=false;}
  }
  // Refrescar sólo las notas. No cerrar formularios, alterar el borrador privado ni marcar como respondido al consultar.
  async function comprobarNotas(){
    if(!activo||document.hidden||busy||!loaded||leyendo||dialog.open||libro.open||selector.open||api.pending()||!find('#paAdmin'))return;
    leyendo=true;
    const base=recientes;
    try{
      const nuevas=await api.read('notas_consulta');
      if(!activo||busy||!loaded||dialog.open||libro.open||selector.open||base!==recientes||JSON.stringify(base)===JSON.stringify(nuevas))return;
      const viejas=porId(base);
      const diferentes=nuevas.filter(n=>!viejas.has(n.id)||viejas.get(n.id).respondida_at!==n.respondida_at);
      const nuevosPedidos=diferentes.filter(pendienteDeNota);
      const nombres=await nombresDeFichas(nuevas);
      if(!activo||busy||!loaded||dialog.open||libro.open||selector.open||base!==recientes)return;
      nombresWeb=nombres;
      recientes=nuevas;
      shared=juntarNotas(anteriores,recientes);
      render();
      document.dispatchEvent(new Event('crm-solicitudes-actualizadas'));
      document.dispatchEvent(new CustomEvent('crm-notas-actualizadas',{detail:diferentes.map(n=>n.contacto_id)}));
      if(nuevosPedidos.length)note(nuevosPedidos.length===1?'Una nota espera respuesta.':'Hay '+nuevosPedidos.length+' notas por responder.');
    }catch{note('No se pudieron actualizar las notas. Reintentá con Actualizar.');}
    finally{leyendo=false;}
  }
  function actualizarHora(){
    if(!activo||!loaded||busy||document.hidden||dialog.open||selector.open)return;
    if(datos.agenda.some(x=>x.t<=Date.now())||datos.cola.some(x=>x.vencida&&x.t>Date.now())){
      indexar();lista();
      if(libro.open&&archivo.modo==='agenda')pintarLibro();
      document.dispatchEvent(new Event('crm-solicitudes-actualizadas'));
    }
  }
  const intervalo=setInterval(()=>{actualizarHora();comprobarNotas();},30000);
  window.addEventListener('focus',actualizarHora);
  window.addEventListener('focus',comprobarNotas);
  document.addEventListener('visibilitychange',comprobarNotas);

  const borradores=new Map();
  async function responderNota(id,contactoId,seguir=false){
    if(!loaded||!activo||dialog.open&&!seguir)throw Error('PANEL_VERSION_CAMBIO');
    const lista=contactoId?notasEnContacto(shared,cases,contactoId):shared;
    const n=lista.find(x=>x.id===id&&pendienteDeNota(x));
    if(!n)throw Error('PANEL_VERSION_CAMBIO');
    const destino=n.web_id?{contacto_id:n.web_id}:{caso_id:n.caso_id};
    const grupo=grupoNota(n),qs=datos.grupos.get(grupo)||[n];
    const seleccion=qs.indexOf(n);
    const tabs=`<div class="bs-preguntas"><strong>${qs.length===1?'1 pregunta pendiente':qs.length+' preguntas pendientes'}</strong>
      ${qs.map((q,i)=>`<button type="button" data-q="${i}" aria-label="Pregunta ${i+1}" aria-pressed="${q===n}">${i+1}</button>`).join('')}</div>`;
    form(titulos[1],contexto(n)+(!n.contacto_id&&!n.web_id?'<small>Consulta sin ficha en el CRM</small>':'')+tabs+
      mensaje('Pregunta '+(seleccion+1)+' · '+date(n.created_at),n.texto)+previos(n,1)+textarea('Respuesta visible para '+esc(nombre(n)),'texto'),async v=>{
      const recibo=await api.write('responder_nota',{id:n.id,canal_id:n.canal_id,...destino,texto:v.texto.trim()});
      borradores.delete(n.id);
      document.dispatchEvent(new CustomEvent('crm-notas-actualizadas',{detail:[n.contacto_id]}));
      return recibo;
    },n,grupo);
    const campo=dialog.querySelector('textarea');
    campo.value=borradores.get(n.id)||'';
    campo.oninput=()=>borradores.set(n.id,campo.value);
    dialog.querySelector('[type=submit]').textContent='Responder';
    for(const b of dialog.querySelectorAll('[data-q]'))b.onclick=()=>responderNota(qs[Number(b.dataset.q)].id,contactoId,true);
  }
  function form(title,body,onSubmit,row,grupo){
    dialog.innerHTML=`<form>${row?titulo(row,title):`<header><h2 id="bsTitulo">${esc(title)}</h2>${cerrar}</header>`}
      <div class="pa-form-body">${body}<p class="pa-form-error" role="alert"></p></div>
      <footer><button type="button" data-close>${atras} Volver</button><button class="pa-primary" type="submit">Guardar</button></footer></form>`;
    dialog.onclick=e=>{if(e.target.closest('[data-close]'))dialog.close();};
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('h2').focus({preventScroll:true});
    dialog.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      const f=e.target;
      if(f.dataset.busy||!activo)return;
      if(busy){f.querySelector('.pa-form-error').textContent='Esperá que termine la actualización y volvé a guardar.';return;}
      const valores=Object.fromEntries(new FormData(f));
      if(Object.values(valores).some(v=>v&&!v.trim())){
        f.querySelector('.pa-form-error').textContent='Revisá los campos que solo tienen espacios.';return;
      }
      const controls=Array.from(f.elements).filter(el=>!el.disabled);
      f.dataset.busy='1';
      controls.forEach(el=>el.disabled=true);
      const stop=ev=>ev.preventDefault();
      dialog.addEventListener('cancel',stop);
      let guardado=false;
      try{
        const result=await onSubmit(valores);
        if(row?.canal_id&&!result?.cancelada)void avisarRespuesta(client,row.canal_id);
        if(!activo)return;
        guardado=true;
        dialog.close();
        lastResult=result?.cancelada?'Intento cerrado sin aplicarse.':grupo?'Respuesta guardada.':'Cambio guardado.';
        await refresh();
        recargandoCRM=true;
        try{await reload();}finally{recargandoCRM=false;}
        if(!activo||!loaded)return;
        const next=grupo&&datos.grupos.get(grupo)?.[0];
        if(next&&!dialog.open){
          await responderNota(next.id);
          dialog.querySelector('.bs-preguntas').insertAdjacentHTML('beforebegin','<p role="status">Respuesta guardada.</p>');
        }
      }catch(error){
        if(!activo)return;
        if(guardado){note('Se guardó el cambio. Actualizá para ver el resultado.');return;}
        if(error.message==='PANEL_OPERACION_PREVIA_RECUPERADA'){dialog.close();await refresh();note(errorText(error));}
        else {
          f.querySelector('.pa-form-error').textContent=errorText(error);
          if(api.pending())render();
        }
      }finally{
        delete f.dataset.busy;
        controls.forEach(el=>el.disabled=false);
        dialog.removeEventListener('cancel',stop);
      }
    };
  }
  async function open(id,kind){
    const turno=++apertura;
    lastResult='';
    if(kind==='Clientes') {
      const anterior=datos?.casosId.get(id),[c]=await api.read('casos',id);
      if(!activo||turno!==apertura)return;
      if(!anterior||c?.id!==id||c.estado!=='aprobada'||!c.contacto_id||anterior.contacto_id!==c.contacto_id||anterior.canal_id!==c.canal_id)throw Error('PANEL_VERSION_CAMBIO');
      const properties=(await api.read('propiedades_admin')).filter(p=>p.id!==c.propiedad_id).sort((a,b)=>String(a.titulo).localeCompare(String(b.titulo),'es'));
      if(!activo||turno!==apertura||dialog.open)return;
      const notes=shared.filter(n=>n.perfil_id===c.perfil_id&&n.canal_id===c.canal_id&&!n.pedido_id&&(!n.caso_id||n.caso_id===c.id));
      form('Registrar otra propiedad mostrada',contexto(c)+`${notes.length?'<details><summary>Notas compartidas · '+notes.length+'</summary>'+notes.map(n=>'<p>'+esc(n.texto)+'<small> · '+date(n.created_at)+'</small></p>').join('')+'</details>':''}<label>Propiedad mostrada<select name="propiedad_mostrada_id" required><option value="">Elegir propiedad</option>${properties.map(p=>`<option value="${p.id}">${esc(p.titulo)}</option>`).join('')}</select></label>${input('Cuándo se mostró · Argentina','fecha','datetime-local')}${textarea('Qué pasó y cómo sigue · visible para la inmobiliaria','texto')}`,
        async v=>{
          const recibo=await api.write('mostrar_propiedad',{id:c.id,version:c.version,...v,fecha:new Date(v.fecha+'-03:00').toISOString()});
          if(activo)document.dispatchEvent(new CustomEvent('crm-propiedad-mostrada',{detail:{contactoId:c.contacto_id,casoId:c.id}}));
          return recibo;
        },c);
      dialog.querySelector('[type=submit]').textContent='Guardar propiedad';
    } else if(kind==='Ingresos') {
      const [rows,identity]=await Promise.all([api.read('casos',id),api.read('identidad',id)]),c=rows[0];
      if(!activo||!c||c.id!==id||c.estado!=='enviada'||c.version!==identity.version)throw Error('PANEL_VERSION_CAMBIO');
      const matched=(identity.filas||[]).filter(p=>p.coincide_email===true),exact=matched;
      const ambiguous=matched.length>1;
      const previas='<div data-antecedentes aria-live="polite"></div>';
      if(turno!==apertura)return;
      form(titulos[0],contexto(c)+mensaje('Mensaje de derivación',c.mensaje)+`${previas}<h3>Identidad en el CRM</h3>${matched.length?matched.map(p=>`<p>${esc(p.nombre)} · ${esc(p.email)} · ${esc(p.telefono)}</p>`).join(''):'<p>El email todavía no está registrado. Al aprobar se creará la ficha.</p>'}${ambiguous?'<p>Hay más de una persona con el mismo email. Revisar las fichas del CRM antes de aprobar.</p>':''}<label>Decisión<select name="accion"><option value="contacto_validacion">Registrar intento: todavía sin respuesta</option><option value="corregir">Pedir corrección</option><option value="rechazar">Rechazar: niega esta consulta</option>${!ambiguous?'<option value="aprobar">Aprobar e ingresar al CRM</option>':''}</select></label><div data-aprobacion hidden><label><input type="checkbox" name="identidad_revisada">Revisé los datos y ${exact.length?'confirmo vincular a la persona indicada':'confirmo el alta de una persona nueva'}.</label><label><input type="checkbox" name="consulta_confirmada">Contacté a la persona y confirmó esta consulta por ${c.lote_id?'este lote':'esta propiedad'}.</label><label class="pa-interna">Nota interna de Sur · opcional<textarea name="nota_interna" maxlength="2000" placeholder="Lo que acordaste con el cliente"></textarea></label></div><label data-motivo>Resultado del contacto o motivo · visible para la inmobiliaria<textarea name="motivo" maxlength="2000"></textarea></label>`,
        v=>api.write(...decisionIngreso(c,v,exact[0]?.id||null)),c);
      void mostrarAntecedentesIngreso(dialog.querySelector('[data-antecedentes]'),api,c);
      const decision=dialog.querySelector('[name=accion]'),aprobacion=dialog.querySelector('[data-aprobacion]'),motivo=dialog.querySelector('[data-motivo]');
      decision.onchange=()=>{
        const aprobar=decision.value==='aprobar';
        dialog.querySelector('[type=submit]').classList.toggle('bs-cancelar',decision.value==='rechazar');
        aprobacion.hidden=!aprobar;
        motivo.hidden=aprobar;
        for(const field of aprobacion.querySelectorAll('input,textarea')){
          field.disabled=!aprobar;
          field.required=aprobar&&field.type==='checkbox';
        }
        const reason=motivo.querySelector('textarea');
        reason.disabled=aprobar;
        reason.required=!aprobar;
        dialog.querySelector('[type=submit]').textContent=({aprobar:'Aprobar e ingresar al CRM',contacto_validacion:'Registrar intento',corregir:'Pedir corrección',rechazar:'Rechazar consulta'})[decision.value];
      };
      decision.onchange();
    } else {
      let p=datos?.pedidosId.get(id);
      if(p?.caso_id){
        const fresh=(await api.read('pedidos',p.caso_id)).find(q=>q.id===id);
        if(!activo||turno!==apertura)return;
        if(!fresh||fresh.caso_id!==p.caso_id||fresh.canal_id!==p.canal_id||fresh.tipo!==p.tipo)throw Error('PANEL_VERSION_CAMBIO');
        p=fresh;
      }
      if(!p||!['enviado','coordinada'].includes(p.estado))throw Error('PANEL_VERSION_CAMBIO');
      const tipo=p.tipo==='visita'?2:3;
      if(tipo===2){
        const c=datos.casosId.get(p.caso_id);
        if(!c?.contacto_id||c.estado!=='aprobada'||c.canal_id!==p.canal_id||c.perfil_id!==p.perfil_id)throw Error('PANEL_VERSION_CAMBIO');
      }
      const programada=p.estado==='coordinada',vencida=pasoVisita(p,Date.now());
      const mover=['coordinar','Reprogramar visita'];
      const actions=tipo===3?[['responder','Responder pedido']]:[
        ...(!programada?[['coordinar','Confirmar fecha']]:!vencida?[mover]:[]),
        ['realizar',programada?'Registrar resultado de la visita':'Registrar visita ya realizada sin coordinación previa'],
        ...(vencida?[mover]:[]),['declinar','Declinar o cancelar la visita con un motivo']
      ];
      const etapa=cases.find(c=>c.id===p.caso_id)?.estado_crm;
      const avisoVisita=['cerrado','descartado'].includes(etapa)
        ? 'La consulta figura como '+(etapa==='cerrado'?'cerrada':'descartada')+'. La visita queda registrada y la etapa se conserva.'
        : 'Al confirmar o registrar la visita, el CRM avanza si corresponde. Se conservan las etapas posteriores.';
      const tituloPedido=vencida?'Visita sin resultado':programada?'Visita programada':titulos[tipo];
      const fecha=p.fecha_confirmada||p.fecha_tentativa;
      form(tituloPedido,contexto(p)+mensaje(tipo===2?'Solicitud':'Pedido',p.detalle)+
        (tipo===2?mensaje(programada?'Fecha acordada':'Fecha propuesta',date(fecha)):'')+previos(p,tipo)+
        `<label ${tipo===3?'hidden':''}>Acción<select name="accion">${actions.map(([a,t])=>`<option value="${a}">${t}</option>`).join('')}</select></label>`+
        (tipo===2?'<p>'+avisoVisita+'</p>'+input('Fecha y hora · Argentina','fecha','datetime-local'):'')+
        textarea('Respuesta o resultado · visible para '+esc(nombre(p)),'respuesta'),
        v=>api.write(v.accion,{id:p.id,version:p.version,respuesta:v.respuesta,...(['coordinar','realizar'].includes(v.accion)?{fecha:new Date(v.fecha+'-03:00').toISOString()}:{}),...(v.accion==='realizar'&&p.estado==='enviado'?{sin_coordinacion:true}:{})}),p);
      const select=dialog.querySelector('[name=accion]'),when=dialog.querySelector('[name=fecha]');
      if(!when)dialog.querySelector('[type=submit]').textContent='Responder pedido';
      if(when){
        select.onchange=()=>{
          dialog.querySelector('[type=submit]').textContent=({realizar:'Guardar resultado',coordinar:p.estado==='coordinada'?'Reprogramar':'Confirmar visita',declinar:'Cancelar visita'})[select.value];
          dialog.querySelector('[type=submit]').classList.toggle('bs-cancelar',select.value==='declinar');
          const t=Date.parse(p.fecha_confirmada||p.fecha_tentativa);
          when.value=(select.value==='realizar'?t<=Date.now():t>Date.now())?horaArgentina(t):'';
          when.required=select.value!=='declinar';
          const label=when.closest('label');
          label.hidden=!when.required;
          // La hoja de Admin fuerza display:block aun cuando el label está oculto.
          label.style.display=when.required?'':'none';
          when.disabled=!when.required;
          label.firstChild.textContent=(select.value==='realizar'?'Cuándo se realizó':'Fecha y hora acordadas')+' · Argentina';
        };
        select.onchange();
      }
    }
  }
  client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==uid){apertura++;activo=false;clearInterval(intervalo);window.removeEventListener('focus',actualizarHora);window.removeEventListener('focus',comprobarNotas);document.removeEventListener('visibilitychange',comprobarNotas);nombresWeb.clear();recientes=[];anteriores=[];loaded=false;cases=[];requests=[];shared=[];dialog.close();find('#paAdmin')?.remove();find('#bsNav')?.remove();libro.close();selector.close();[selector,dialog,libro].forEach(el=>el.remove());borradores.clear();agencias.clear();datos=null;filas=[];resultados=[];eventos=[];}});
  function avisos(contactoId){
    if(!loaded||!contactoId)return [];
    const asociados=cases.filter(c=>c.contacto_id===contactoId&&c.estado==='aprobada');
    const notas=notasEnContacto(shared,cases,contactoId).filter(pendienteDeNota).map(n=>({id:n.id,tipo:'nota'}));
    if(asociados.length!==1)return notas;
    const [c]=asociados;
    return requests.filter(p=>p.caso_id===c.id&&(p.estado==='enviado'||pasoVisita(p,Date.now()))&&p.canal_id===c.canal_id&&p.perfil_id===c.perfil_id)
      .map(({id,tipo})=>({id,tipo})).concat(notas);
  }
  function notasDeConsulta(contactoId){
    if(!loaded||!contactoId)return;
    return notasEnContacto(shared,cases,contactoId).filter(n=>n.texto?.trim()).length;
  }
  async function publicarNota(datos){
    if(!activo||busy||dialog.open)throw Error('PANEL_VERSION_CAMBIO');
    await api.write('nota_sur',datos);
    void avisarRespuesta(client,datos.canal_id);
    await refresh();
  }
  return {attach,sincronizar,mostrar:id=>open(id,'Clientes'),publicarNota,notasDeConsulta,casosListos:()=>loaded?cases:null,avisos,responderNota,
    abrirAviso:p=>p.tipo==='nota'?responderNota(p.id):open(p.id,p.tipo==='visita'?'Visitas':'Pedidos')};

}

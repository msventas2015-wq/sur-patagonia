import {leerLotesAsignados,tituloLote} from './panel-inmobiliaria/tablero.mjs?v=respuestas-2812';
import {hcEstado,hcAbrir,hcRango,gestionAgencia,textoAgencia,identidadCanal,resumenCanal,puntosCanal,renderCanal,renderConsultasCanal} from './panel-inmobiliaria/canal.mjs';
import {letraConsulta,panelAPI, errorText, qaPanel} from './panel-activo-api.mjs?v=respuestas-2812';
import {renderRecorrido} from './panel-activo-recorrido.mjs';
import * as pd from './panel-inmobiliaria/propiedades.mjs?v=canal-2712';
import {fichaVenta,gruposFicha,montarFicha} from './panel-inmobiliaria/ficha.mjs';
import {montarPerfil} from './panel-inmobiliaria/perfil.mjs?v=altas-2812';
import {montarGaleria} from './panel-inmobiliaria/galeria.mjs';
import {crearVistaPDF} from './panel-inmobiliaria/vista-pdf.mjs';
import {rotuloComercialTerrazas} from './ficha-lote-recorrido.mjs';
function cierreCRM(c){return (c?.estado_crm??c?.estado)==='cerrado'}
function disponibleParaGestion(c){return !cierreCRM(c)}
function visitaHabilitada(c){return c?.estado==='aprobada'&&disponibleParaGestion(c)}
function esBusquedaDePerfil(p,id){
 return !!id&&p?.perfil_id===id&&!p.caso_id&&p.tipo==='pedido'&&/^Búsqueda de propiedades/.test(p.detalle||'');
}
function firmaAgencia(datos,seccion,id,compacta=false){
 const {nombre,logo}=identidadCanal(datos,id);
 if(!nombre&&!logo)return '';
 const tag=compacta?'div':'h1';
 return `<div class="sp-firma${compacta?' sp-compacta':''}">${logo?`<span class="sp-placa" data-marca="${esc(nombre)}"><img alt="" src="${esc(logo)}"></span>`:''}<div class="sp-titular">${nombre?`<b dir="auto">${esc(nombre)}</b>`:''}${seccion?`<${tag} class="sp-seccion" aria-label="${esc(nombre?nombre+' · '+seccion:seccion)}">${esc(seccion)}</${tag}>`:''}</div></div>`;
}
const picosSur='/assets/logos/picos-blanco.png';
function insigniaSur(clase){
 return '<img class="neo-new sp-picos '+clase+'" src="'+picosSur+'" width="309" height="169" aria-hidden="true" alt="" draggable="false">';
}

const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shortText = (value,limit=75) => {const text=String(value??'');if(text.length<=limit)return text;const head=text.slice(0,limit),space=head.lastIndexOf(' ');return (space>0?head.slice(0,space):head).trimEnd()+'…';};
const $ = (s,r=document) => r.querySelector(s);
const $$ = (s,r=document) => [...r.querySelectorAll(s)];
const date = v => v ? new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Salta'}).format(new Date(v)) : 'Sin fecha';
const iso = v => v ? new Date(v+'-03:00').toISOString() : null;
const local = v => v ? new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Salta',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v)).replace(' ','T') : '';
const field = (label,name,value='',type='text',required=true) => `<label>${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''} maxlength="4000"></label>`;
const area = (label,name,value='',required=true) => `<label>${esc(label)}<textarea name="${name}" rows="3" maxlength="4000" ${required?'required':''}>${esc(value)}</textarea></label>`;
const button = (action,label,id='',primary=false) => `<button type="button" class="pa-button ${primary?'pa-primary':''}" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
const status = v => `<span class="pa-state">${esc(v)}</span>`;
// Una lectura automática nunca reemplaza la pantalla mientras se está usando.
export function createPanelRefresher({read,apply,canRefresh,onError}) {
  let running=null,pending=null,lastJSON=null,revision=0,retorno=null;
  const json=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)
    ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
  async function refresh(background=false,alVolver=false){
    if(running){
      if(background&&!alVolver)return running;
      await running;
      return refresh(background,alVolver);
    }
    if(alVolver)pending=null;
    if(background&&!canRefresh(alVolver))return false;
    const turno=++revision;
    running=(async()=>{
      try{
        const snapshot=background&&pending?pending:await read();
        if(turno!==revision)return;
        if(background&&!canRefresh(alVolver)){
          if(!alVolver)pending=snapshot;
          return false;
        }
        pending=null;
        const nextJSON=json({data:snapshot.data,channel:snapshot.channel,contactos:snapshot.contactos});
        if(!background||nextJSON!==lastJSON){await apply(snapshot,background);if(turno===revision)lastJSON=nextJSON;}
        return true;
      }catch(error){if(turno===revision)onError(error,background,alVolver);}
    })();
    try{return await running;}finally{running=null;}
  }
  // focus y visibilitychange pueden anunciar el mismo regreso.
  refresh.alVolver=()=>retorno??=refresh(true,true).finally(()=>{retorno=null;});
  refresh.revision=()=>running?null:revision;
  refresh.invalidar=()=>{revision++;pending=null;lastJSON=null;};
  return refresh;
}
// Presentación compartida por QA y la maqueta. No consulta ni modifica datos.
export const CRM_VISUAL_STAGES = [
  ['nueva','Nueva','#b39ddb'],['contactado','Contactado','#35c6b4'],
  ['visita','Visita coordinada','#f29a5a'],['visita_realizada','Visita realizada','#7fd1c6'],
  ['oferta','Oferta enviada','#3bbf88'],['cerrado','Cerrado','#a9dc7a'],['descartado','Descartado','#7b7f88']
];
const crmStage = value => CRM_VISUAL_STAGES.some(s=>s[0]===value) ? value : 'sin_estado';
export function consultationMap(rows, selected='', title='Mis consultas en el CRM de Sur', monthColor=()=> '#8a8a82') {
  const stages=[...CRM_VISUAL_STAGES];
  if(rows.some(r=>crmStage(r.estado)==='sin_estado'))stages.push(['sin_estado','Sin estado informado','#6f6b72']);
  const month=r=>local(r.created_at).slice(0,7), months=[...new Set(rows.map(month).filter(Boolean))].sort();
  const person='<svg viewBox="0 0 20 32" aria-hidden="true"><circle cx="10" cy="5" r="3" fill="currentColor"/><path d="M10 11v10m-6-8h12M10 21l-5 8m5-8 5 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  return `<section class="pa-visual" aria-label="Único gráfico CRM: color por mes de consulta"><header><div><h2>${esc(title)}</h2></div><div class="pa-map-total"><strong>${rows.length}</strong><span>consultas</span></div></header><div class="pa-month-legend" aria-label="Colores por mes y año">${months.map(m=>`<span style="--cohort:${monthColor(m)}"><i></i>${esc(monthLabel(m))}</span>`).join('')||'Sin consultas aprobadas'}</div><div class="pa-map-scroll" tabindex="0" role="region" aria-label="Estados del CRM; desplazamiento horizontal"><div class="pa-stations" style="--stages:${stages.length}">${stages.map(([key,label,color],index)=>{const group=rows.filter(r=>crmStage(r.estado)===key);return `<section class="pa-station ${selected===key?'is-selected':''}" style="--stage:${color}"><button type="button" class="pa-stage-head" data-crm-stage="${key}" aria-pressed="${selected===key}" aria-label="${esc(label)}: ${group.length} consultas"><strong>${group.length}</strong><span>${label}</span></button><div class="pa-people">${group.slice(0,12).map(r=>`<button type="button" class="pa-person" style="--cohort:${monthColor(month(r))}" data-crm-id="${esc(r.id)}" aria-label="${esc(r.nombre||'Consulta')} · ${esc(r.propiedad||'')} · ${esc(monthLabel(month(r)))} · ${esc(label)}" title="${esc(r.nombre||'Consulta')} · ${esc(r.propiedad||'')} · Registro: ${date(r.created_at)}">${person}</button>`).join('')||'<span class="pa-no-people">—</span>'}${group.length>12?`<button type="button" class="pa-person-more" data-crm-stage="${key}" aria-label="Ver las ${group.length} consultas de ${label}">+${group.length-12}</button>`:''}</div></section>`}).join('')}</div></div><footer><button type="button" class="pa-map-link" data-crm-stage="todas">Ver todas las consultas</button></footer></section>`;
}
// Una fase por cliente; las gestiones mantienen sus estados independientes.
export function clientPhase(cases){
  if(cases.some(c=>c.estado==='aprobada'&&!['cerrado','descartado'].includes(c.estado_crm)))return 'En Sur';
  if(cases.some(c=>['enviada','corregir'].includes(c.estado)))return 'En validación';
  if(!cases.length||cases.some(c=>c.estado==='borrador'&&c.seguimiento!=='finalizado'))return 'Trabajando';
  return cases.every(c=>c.estado==='rechazada')?'Rechazadas':'Sin actividad';
}
const monthLabel = m => m ? new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'America/Argentina/Salta'}).format(new Date(m+'-15T12:00:00-03:00')) : 'Sin fecha';
export function shiftDay(day,delta){return new Date(new Date(day+'T12:00:00Z').getTime()+delta*86400000).toISOString().slice(0,10);}
export function calendarDays(anchor,mode='mes'){
 const d=new Date(anchor+'T12:00:00Z'), start=mode==='semana'?anchor:anchor.slice(0,7)+'-01';
 const weekday=(new Date(start+'T12:00:00Z').getUTCDay()+6)%7;
 const first=shiftDay(start,-weekday);
 const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 const length=mode==='semana'?7:Math.ceil((weekday+end)/7)*7;
 return Array.from({length},(_,i)=>shiftDay(first,i));
}

const views = {
 agenda:['Agenda',''],
 propiedades:['Propiedades',''],
 cartera:['Leads',''],
  herramientas:['Material de venta',''],
 comunicacion:['Mensajería con Sur','Tus pedidos a Sur y sus respuestas'],
 canal:['Mi canal','QR, enlaces y mediciones de tu actividad.'],
 novedades:['Mensajes','Conversaciones generales con Sur.'],
 config:['Mi perfil',''],
 guia:['Cómo trabajar','El recorrido de tus interesados.']
};
const tabs = {cartera:['Situación','Agenda']};
const ingressLabels={borrador:'Sin enviar',enviada:'Sur está verificando',corregir:'Corregir datos',rechazada:'Ingreso rechazado',aprobada:'En CRM de Sur'};
const ownColors={activo:'#7aaeff',pausa:'#f29a5a',finalizado:'#aaa'};
const eventLabels={perfil_crear:'Interesado registrado',perfil_editar:'Búsqueda actualizada',gestion_crear:'Interés por propiedad',enviar:'Consulta enviada a Sur',enviar_borrador:'Consulta enviada a Sur',reenviar:'Corrección enviada',aprobar:'Sur aprobó el ingreso',rechazar:'Sur rechazó el ingreso',corregir:'Sur pidió corregir',contacto_validacion:'Sur intentó contactar',seguimiento:'Seguimiento propio',nota:'Nota privada',nota_perfil:'Nota privada de la búsqueda',nota_compartida:'Nota para Sur',nota_compartida_perfil:'Nota para Sur',mostrar_propiedad:'Sur mostró otra propiedad',tarea_crear:'Próximo paso registrado',tarea_perfil:'Próximo paso registrado',tarea_completar:'Acción realizada',tarea_reprogramar:'Acción reprogramada',tarea_cancelar:'Acción cancelada',pedido:'Pedido a Sur',responder:'Respuesta de Sur',coordinar:'Visita confirmada',realizar:'Visita realizada',cancelar_pedido:'Pedido cancelado',declinar:'Visita cancelada',estado_crm:'Cambio oficial del CRM'};
export function calendarItems(source,events,historical=false){
 const stateLabel=v=>CRM_VISUAL_STAGES.find(s=>s[0]===v)?.[1]||v||'Sin estado';
 const previous=new Map();
 const items=[...events].filter(e=>source.casos.some(c=>c.id===e.caso_id)||source.perfiles.some(p=>p.id===e.perfil_id)).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)).map(e=>{
  const c=source.casos.find(c=>c.id===e.caso_id),p=source.perfiles.find(p=>p.id===(e.perfil_id||c?.perfil_id)),d=e.detalle||{};
  let label=eventLabels[e.accion]||e.accion;
  if(e.accion==='estado_crm'){const before=previous.get(e.caso_id);label='CRM: '+(before?stateLabel(before)+' → ':'')+stateLabel(e.estado_nuevo);previous.set(e.caso_id,e.estado_nuevo);}
  if(e.accion==='seguimiento')label=({activo:'Retomó el seguimiento',pausa:'Seguimiento en pausa',finalizado:'Seguimiento finalizado'})[d.seguimiento]||label;
  if(e.accion==='mostrar_propiedad')label='Sur mostró '+(d.propiedad_titulo||'otra propiedad');
  return {id:'hecho:'+e.id,recordedAt:e.created_at,at:['mostrar_propiedad','realizar'].includes(e.accion)&&d.fecha?d.fecha:e.created_at,caseId:c?.id,profileId:p?.id,propertyId:c?.propiedad_id,name:p?.nombre||c?.nombre||'Interesado',property:c?.propiedad||'Búsqueda general',origin:c?.created_at||p?.created_at||e.created_at,label,action:e.accion,kind:e.accion==='estado_crm'?'oficial':['enviar','enviar_borrador','reenviar','aprobar','rechazar','corregir','contacto_validacion'].includes(e.accion)?'ingreso':'propio',actor:e.autor||'Autor no informado',detail:(e.accion==='mostrar_propiedad'?(d.propiedad_titulo+' · Mostrada el '+date(d.fecha)+' · '+d.texto):d.texto)||d.resultado||d.respuesta||d.motivo||d.mensaje||d.detalle||d.titulo||d.busqueda||''};
 });
 if(!historical){
  const add=(id,at,c,p,label,tag,actor,taskId)=>{if(!at)return;items.push({id,at,caseId:c?.id,profileId:p?.id,propertyId:c?.propiedad_id,name:p?.nombre||c?.nombre||'Interesado',property:c?.propiedad||'Búsqueda general',origin:c?.created_at||p?.created_at||at,label,kind:'compromiso',tag,actor,taskId,detail:'Compromiso guardado; no implica que se haya realizado.'});};
  for(const t of source.tareas.filter(t=>t.estado==='pendiente')){const c=source.casos.find(c=>c.id===t.caso_id),p=source.perfiles.find(p=>p.id===(t.perfil_id||c?.perfil_id));add('tarea:'+t.id,t.vence_at,c,p,t.titulo,'Pendiente','Inmobiliaria',t.id);}
  for(const q of source.pedidos.filter(q=>q.tipo==='visita'&&q.estado==='coordinada')){const c=source.casos.find(c=>c.id===q.caso_id),p=source.perfiles.find(p=>p.id===(q.perfil_id||c?.perfil_id));add('visita:'+q.id,q.fecha_confirmada,c,p,'Visita con Sur','Confirmada','Sur Patagonian');}
  for(const c of source.casos.filter(c=>c.seguimiento==='pausa'&&c.revisar_at))add('revision:'+c.id,c.revisar_at,c,source.perfiles.find(p=>p.id===c.perfil_id),'Revisar pausa','Revisión','Inmobiliaria');
 }
 return items.sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
}
export function atDate(history,cut=Infinity,official=[]){
 const latest=new Map();
 for(const h of [...history].sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id))){
  if(new Date(h.created_at).getTime()>cut||h.entidad==='evento')continue;
  latest.set(h.entidad+':'+h.entidad_id,h);
 }
 const rows=type=>[...latest.values()].filter(h=>h.entidad===type).map(h=>({...h.datos,id:h.entidad_id}));
 const cases=rows('caso');
 for(const event of [...official].filter(e=>new Date(e.created_at).getTime()<=cut).sort((a,b)=>a.created_at.localeCompare(b.created_at))){const c=cases.find(c=>c.id===event.caso_id);if(c?.estado==='aprobada')c.estado_crm=event.estado_nuevo;}
 return {perfiles:rows('perfil'),casos:cases,tareas:rows('tarea'),pedidos:rows('pedido')};
}
// Recorridos derivados de registros disponibles; nunca retrofechar una fotografía inicial.
export function journeyTracks(source,c,p,until=Date.now(),requests){
 const history=(source.historia||[]).filter(h=>new Date(h.created_at).getTime()<=until);
 const snapshots=(entity,id)=>history.filter(h=>h.entidad===entity&&h.entidad_id===id).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id));
 const changes=(rows,key)=>{let last;return rows.flatMap(h=>{const value=h.datos[key];if(value==null||value===last)return [];last=value;return [{value,at:h.created_at,known:!h.inicial,detail:h.datos.motivo||h.datos.motivo_seguimiento||'',actor:h.autor}];});};
 const caseRows=c?snapshots('caso',c.id):[],ingress=changes(caseRows,'estado'),own=c?changes(caseRows,'seguimiento'):[];
 const main=[];
 for(const point of ingress){
  if(point.value!=='aprobada')main.push({...point,key:'ingreso:'+point.value,label:ingressLabels[point.value]||point.value,terminal:point.value==='rechazada',pattern:['enviada','corregir'].includes(point.value),soft:point.value==='borrador'});
  else {const snapshot=caseRows.find(h=>h.created_at===point.at&&h.datos.estado==='aprobada');if(snapshot?.datos.estado_crm)main.push({...point,key:'crm:'+snapshot.datos.estado_crm,label:(point.known?'Al ingresar al CRM: ':'CRM conocido: ')+(CRM_VISUAL_STAGES.find(s=>s[0]===snapshot.datos.estado_crm)?.[1]||snapshot.datos.estado_crm),known:point.known,terminal:['cerrado','descartado'].includes(snapshot.datos.estado_crm)});}
 }
 const approved=ingress.find(x=>x.value==='aprobada');
 if(approved)for(const h of source.crm_historia||[])if(h.caso_id===c.id&&h.created_at>=approved.at&&new Date(h.created_at).getTime()<=until)main.push({key:'crm:'+h.estado_nuevo,at:h.created_at,label:'CRM: '+(CRM_VISUAL_STAGES.find(s=>s[0]===h.estado_nuevo)?.[1]||h.estado_nuevo),known:true,actor:h.autor,terminal:['cerrado','descartado'].includes(h.estado_nuevo)});
 main.sort((a,b)=>a.at.localeCompare(b.at));
 const band=[];for(const point of main)if(band.at(-1)?.key!==point.key)band.push(point);
 const waits=[];
 ingress.forEach((point,index)=>{if(point.value==='enviada')waits.push({id:'validacion:'+index,label:'Validación de la consulta',actor:'Sur',at:point.at,end:ingress[index+1]?.at,known:point.known});});
 const related=requests||source.pedidos.filter(q=>c?q.caso_id===c.id:q.perfil_id===p?.id&&!q.caso_id);
 for(const q of related){
  const rows=changes(snapshots('pedido',q.id),'estado');
  rows.forEach((point,index)=>{if(point.value==='enviado')waits.push({id:'pedido:'+q.id+':'+index,label:(q.tipo==='visita'?'Coordinar visita: ':'')+q.detalle,actor:'Sur',at:point.at,end:rows[index+1]?.at,known:point.known,context:!q.caso_id&&!q.perfil_id?'Propiedad · '+(q.propiedad||'Pedido general'):''});});
  if(!rows.length&&q.estado==='enviado')waits.push({id:'pedido:'+q.id,label:q.detalle,actor:'Sur',at:q.created_at,known:false});
 }
 const first=c?caseRows[0]:snapshots('perfil',p?.id)[0];
 return {band,own,waits,knownFrom:first?.created_at,initial:!!first?.inicial};
}
let instance;
export function preserveActiveView(){return instance?.preserveView();}
export function refreshActivePanel(){return instance?.refresh();}

function classify(el) {
  const t=$('.pv-sec-titulo',el)?.textContent||'';
  if(el.classList.contains('pv-hero-title')) return 'hero';
  if(el.classList.contains('pv-kpi-grid')) return 'kpis';
  if(el.id==='paDigitalActivity'||el.id==='aporte') return 'actividad';
  if(el.id==='pvPanelesActivosHost') return 'detalle';
  if(el.classList.contains('pv-impact-grid')) return 'trayectoria';
  if(el.classList.contains('pv-activo-recorrido-sec')) return 'recorrido';
  if(el.classList.contains('pv-activo-registro-sec')) return 'movimientos';
  if(t.includes('Evolución de la actividad')) return 'evolucion';
  if(t.includes('Mis propiedades activas')) return 'propiedades';
  if(t.includes('Canales generales')||t.includes('Mis canales activos')) return 'canal';
  if(t.includes('Consultas generadas')) return 'clientes_anteriores';
  if(el.id==='secMensajes') return 'novedades';
  return 'heredado';
}

const limpiarCampo=v=>String(v??'').trim().replace(/\s+/gu,' ');
const claveCampo=v=>limpiarCampo(v).toLowerCase().normalize('NFD').replace(/[\u0300\u0301\u0308]/g,'').normalize('NFC');
export function coincidePropiedad(p,f){
  return (!f.q||claveCampo([p.titulo,p.ciudad,p.tipo].join(' ')).includes(claveCampo(f.q)))&&
    (!f.tipo||claveCampo(f.tipo)===claveCampo(p.tipo))&&(!f.ciudad||claveCampo(f.ciudad)===claveCampo(p.ciudad))&&
    (!f.moneda||f.moneda===p.moneda)&&(!f.max||(p.precio!=null&&Number(p.precio)<=Number(f.max)));
}
export function opcionesPropiedad(catalogo,key,elegida){
  const opciones=new Map();
  for(const p of catalogo){
    const texto=limpiarCampo(p[key]),clave=claveCampo(texto);
    if(clave&&!opciones.has(clave))opciones.set(clave,texto);
  }
  return [...opciones].map(([k,v])=>`<option value="${esc(v)}"${k===claveCampo(elegida)?' selected':''}>${esc(v)}</option>`).join('');
}

export function opcionesPedido(inicial='Pregunta'){
  return ['Pregunta','Material','Zona','Condiciones','Búsqueda de propiedades'].map(tipo=>
    `<option value="${tipo}"${tipo===inicial?' selected':''}>${tipo==='Búsqueda de propiedades'?'Buscar propiedades':tipo}</option>`
  ).join('');
}

// Leads carga las secciones compartidas. Las tareas del recorrido se leen
// desde el panel de gestión y quedan vigentes al confirmar una operación.
export function integrarLecturaLeads(cartera,leads){
  return {...cartera,...leads};
}

// El canal surge de la referencia autorizada. Un contacto de Sur enlazado
// a un caso propio sigue siendo una sola consulta en la ficha del inmueble.
export function actividadPropiedad(p,data,canal){
  const pertenece=x=>x.canal_id===p.canal_id&&x.propiedad_id===p.propiedad_id;
  const casos=data.casos.filter(pertenece);
  const vinculados=new Set(casos.map(c=>c.contacto_id).filter(Boolean));
  const digitales=new Map();
  for(const q of canal){
    if(q.id&&pertenece(q)&&q.origen==='web'&&q.canal_ref&&!vinculados.has(q.id))digitales.set(q.id,q);
  }
  return {casos,digitales:[...digitales.values()]};
}

export function rotuloCartera(p,actividad){
  const t=p.totales_cartera;
  if(!t||![t.clientes,t.consultas,t.provisionales,t.sin_correo].every(n=>Number.isSafeInteger(n)&&n>=0)||
      t.consultas!==actividad.casos.length+actividad.digitales.length||t.clientes+t.provisionales+t.sin_correo>t.consultas)
    return 'Actualizá para verificar los totales';
  const numeros=[];
  if(t.clientes||!t.consultas)numeros.push(t.clientes===1?'1 cliente':t.clientes+' clientes');
  if(t.provisionales)numeros.push(t.provisionales===1?'1 provisional':t.provisionales+' provisionales');
  if(t.sin_correo)numeros.push(t.sin_correo+' sin correo');
  numeros.push(t.consultas===1?'1 consulta':t.consultas+' consultas');
  return numeros.join(' · ');
}

// Una ficha por inmueble y canal. El origen de la entrada y el bien consultado pueden diferir.
export function carteraAsignada(data,puntos,consultas=[]){
   const casas=new Map(),proyectos=new Map(),porRuta=new Map();
   const clave=(canal,id)=>JSON.stringify([canal,id]);
   function vincular(grupo,r){
     if(r.conflicto||grupo.conflicto||(grupo.punto&&grupo.punto.id!==r.id)){
       grupo.punto=null;
       grupo.conflicto=true;
     }else grupo.punto=r;
   }
   for(const p of data.catalogo||[]){
     const key=clave(p.canal_id,p.propiedad_id);
     if(!casas.has(key))casas.set(key,{...p,punto:null});
     const casa=casas.get(key);
     const punto=puntos.find(r=>(r.compartir||r.conflicto)&&r.ficha===p.id&&r.canal_id===p.canal_id&&r.propiedad_id===p.propiedad_id&&r.codigo===p.codigo);
     if(!punto)continue;
     if(!casa.punto&&!casa.conflicto)Object.assign(casa,p);
     vincular(casa,punto);
   }
   function desarrollo(canal,id,slug,nombre){
     const key=clave(canal,slug?'/'+slug:id);
     if(!proyectos.has(key)){
       const d={key,canal_id:canal,proyecto_id:id,slug,nombre,punto:null,lotes:[]};
       proyectos.set(key,d);
       if(slug)porRuta.set(clave(canal,slug),d);
     }
     return proyectos.get(key);
   }
   for(const l of data.lotes_asignados||[]){
     if(!l.referencia_id||!l.proyecto_id)continue;
     const d=desarrollo(l.canal_id,l.proyecto_id,l.proyecto_slug,l.proyecto_nombre||l.proyecto_slug);
     if(!d.lotes.some(x=>x.id===l.id))d.lotes.push(l);
   }
   for(const r of puntos){
     if((!r.compartir&&!r.conflicto)||r.tipo!=='Desarrollo'||r.propiedad_id)continue;
     const vinculo=[...proyectos.values()].find(d=>d.canal_id===r.canal_id&&d.lotes.some(l=>l.referencia_id===r.id&&l.codigo===r.codigo&&l.enlace_proyecto_disponible===true));
     if(vinculo?.slug&&r.slug&&vinculo.slug!==r.slug)continue;
     if(!vinculo&&!r.slug)continue;
     const d=vinculo||porRuta.get(clave(r.canal_id,r.slug))||desarrollo(r.canal_id,null,r.slug,r.nombre);
     vincular(d,r);
   }
   const vinculados=new Set((data.casos||[]).filter(c=>c.contacto_id).map(c=>clave(c.canal_id,c.contacto_id)));
   for(const d of proyectos.values()){
     d.casos=(data.casos||[]).filter(c=>c.lote_id&&c.canal_id===d.canal_id&&(
       c.proyecto_id&&d.proyecto_id?c.proyecto_id===d.proyecto_id:
       d.lotes.some(l=>l.id===c.lote_id)||Boolean(d.slug&&c.proyecto_slug===d.slug)));
     const digitales=consultas.filter(q=>q.id&&q.origen==='web'&&q.canal_ref&&!q.propiedad_id&&d.slug&&q.proyecto_slug===d.slug&&q.canal_id===d.canal_id&&!vinculados.has(clave(q.canal_id,q.id)));
     d.digitales=[...new Map(digitales.map(q=>[q.id,q])).values()];
   }
   return {propiedades:[...casas.values()],desarrollos:[...proyectos.values()]};
 }

export function loteDeCartera(lote,vigentes,proyecto,fila,projectSaleInventory){
   if(!lote?.id||!proyecto||!fila||proyecto.id!==lote.proyecto_id||proyecto.slug!==lote.proyecto_slug||
     fila.proyecto_id!==proyecto.id||fila.id!==lote.id||fila.estado!=='disponible')return null;
   const vigente=vigentes.find(l=>l.canal_id===lote.canal_id&&l.proyecto_id===proyecto.id&&l.id===fila.id&&nombreUnidad(l)===nombreUnidad(lote));
   if(!vigente)return null;
   const {lots}=projectSaleInventory(proyecto,[fila]);
   const visible=lots.find(x=>x.id===fila.id&&x.estado==='disponible');
   // El campo libre de inventario y los rótulos internos pueden incluir la nomenclatura catastral.
   if(!visible)return null;
   const {id,estado,superficie_m2,precio_usd,frente_agua}=visible;
   return {id,estado,superficie_m2,precio_usd,frente_agua,numero:nombreUnidad(vigente)};
 }

export function mismaOferta(anterior,actual){
  return Boolean(anterior&&actual&&['titulo','ciudad','precio','moneda','operacion'].every(k=>anterior[k]===actual[k]));
}

export function publicacionConEnlace(texto,url){
   if(!url)throw Error('Falta el enlace asignado.');
   const mensaje=String(texto||'').split(/(\s+)/).filter(t=>t.replace(/[.,;!]+$/,'')!==url).join('').trim();
   const sinCorreos=mensaje.replace(/(^|\s)[\w.+-]+@surpatagonian\.com(?=\s|$|[.,;!]($|\s))/gi,'');
   if(/\/r\/|[?&]canal=|\bsurpatagonian\.com\b/i.test(sinCorreos))throw Error('Quitá el otro enlace de seguimiento. Se adjunta el de esta ficha.');
   return [mensaje,url].filter(Boolean).join('\n');
 }

 const nombreCanalExtra=(data,id)=>data.canales?.length>1?' · '+esc(data.canales.find(c=>c.id===id)?.nombre):'';
 const unidadesDisponibles=d=>d.lotes.length===1?'1 lote disponible':d.lotes.length?d.lotes.length+' lotes disponibles':'Sin lotes disponibles en el panel';
 const nombreUnidad=l=>l.lote_numero==='Número comercial pendiente'?l.lote_numero:tituloLote({...l,proyecto_nombre:'Proyecto'}).slice('Proyecto · '.length);
 function interesadosDesarrollo(d,data){
   return d.casos.map(c=>{
     const perfil=data.perfiles.find(p=>p.id===c.perfil_id&&p.canal_id===c.canal_id);
     const lote=d.lotes.find(l=>l.id===c.lote_id);
     return perfil?button('consulta_leads',esc(perfil.nombre+' · '+nombreUnidad(lote||c)+' · '+date(c.created_at)),c.id):'';
   }).join('');
 }
export function renderDesarrollosAsignados(data,propertyLink,grupos){
   // Una vista sin el adaptador del canal sólo admite el enlace que certifica la RPC de lotes.
   if(!grupos){
     const refs=(data.lotes_asignados||[]).filter(l=>l.enlace_proyecto_disponible===true&&/^[a-z0-9-]{2,80}$/.test(l.codigo||''))
       .map(l=>({id:l.referencia_id,codigo:l.codigo,canal_id:l.canal_id,tipo:'Desarrollo',compartir:true,slug:l.proyecto_slug}));
     grupos=carteraAsignada(data,refs).desarrollos;
   }
   if(!grupos.length)return '';
   const filas=grupos.map(d=>{
     const punto=d.punto;
     const enlace=punto&&propertyLink?propertyLink(punto.codigo)+'?via=link':'';
     const interesados=interesadosDesarrollo(d,data);
     const total=d.casos.length+d.digitales.length;
     return `<article class="pa-desarrollo" data-asignacion-desarrollo data-proyecto-id="${esc(d.proyecto_id)}">
       <button type="button" data-action="desarrollo_open" data-id="${esc(d.key)}" class="pa-proyecto-abrir">
         <strong>${esc(d.nombre)}${nombreCanalExtra(data,d.canal_id)}</strong><span>${d.lotes.length?unidadesDisponibles(d)+' · ':''}${total===1?'1 consulta':total+' consultas'}</span>
         <span class="pa-ver-ficha">Ver desarrollo <span aria-hidden="true">→</span></span>
       </button>
       ${enlace?`<div class="pa-publicar-rapido" data-enlace-desarrollo="${esc(enlace)}"><canvas hidden id="paRapido-${esc(punto.id)}"></canvas>${button('copiar_desarrollo','Copiar enlace',punto.id)}${button('bajar_punto','Descargar QR',punto.id)}</div>`:d.conflicto?'<p>Sur debe revisar la asignación antes de compartir.</p>':'<p>Sin enlace directo asignado.</p>'}
       ${interesados?`<details><summary>Consultas de lotes en Leads</summary>${interesados}</details>`:''}</article>`;
   }).join('');
   return `<section class="pa-proyectos"><h2>Desarrollos asignados</h2><div class="pa-grupo-proyectos">${filas}</div></section>`;
 }
export async function mountActive(client, {uid, name, consultations=[], monthColor, propertyLink, refreshData=true}) {
  if (!qaPanel(client)) return;
  if (!instance) instance=createPanel(client,uid,name,monthColor,propertyLink);
  instance.setConsultations(consultations);
  instance.attach();
  if(refreshData)await instance.refresh();
  if(!await instance.estilosListos)throw Error('No se pudo cargar el estilo del menú del panel.');
  instance.markChannelUpdated();
  const confirmar=(datos,vivo)=>instance?.recibirCartera(uid,datos,vivo);
  confirmar.revision=instance.refresh.revision;
  return confirmar;
}

const shortDate=v=>v?new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short',timeZone:'America/Argentina/Salta'}).format(new Date(v)):'Sin fecha';
// Lista explícita de campos públicos. La nota interna y su clave de
// reintento nunca se pasan al generador.
export function camposPublicosPDF(f,cotizar){
  return {destinatario:f.destinatario.value.trim(),mensaje:f.mensaje.value.trim(),
    contacto:f.contacto.value.trim(),precio:!!cotizar||!!f.precio?.checked};
}

export function opcionesFichaPDF(p,anterior) {
  const clave=JSON.stringify([p.canal_id,p.propiedad_id,p.id]);
  return anterior?.clave===clave ? anterior : {clave,destinatario:'',mensaje:'',contacto:'',precio:true};
}

export function hojaFichaPDF(p,m,anterior,cotizacion=null) {
    const options=opcionesFichaPDF(p,anterior);
    const superficie=v=>v==null||v===''?'No informada':esc(v)+' m²';
    const photos=[...new Set((Array.isArray(p.imagenes)?p.imagenes:[]).filter(url=>typeof url==='string'&&url.startsWith('https://')))].slice(0,2);
    const detalle=p.esDesarrollo?(p.datos?'<p>'+esc(p.datos)+'</p>':''):
      `<p>Superficie total: ${superficie(p.superficie_total)} · Cubierta: ${superficie(p.superficie_cubierta)}<br>Dormitorios: ${esc(p.dormitorios??'No informados')} · Baños: ${esc(p.banos??'No informados')}</p>`;
    const ubicacion=p.esDesarrollo?['Desarrollo',p.ciudad].filter(Boolean).join(' · '):
      (p.tipo||'Tipo por confirmar')+' · '+(p.ciudad||'Zona por confirmar');
    const fotoCompleta=!p.esDesarrollo&&claveCampo(p.tipo)==='galpon';
    const tipo=cotizacion?'Cotización de lote':p.esDesarrollo?'Ficha del desarrollo':'Ficha de propiedad';
    const fecha=new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeZone:'America/Argentina/Salta'}).format(new Date());
    const pruebas=globalThis.location?.hostname==='staging.surpatagonian.com'?'PRUEBAS · ':'';
    const nombre=esc(m?.nombre||'Inmobiliaria');
    const logo=m?.logo?`<img src="${esc(m.logo)}" alt="${nombre}">`:'<span>Logo de la inmobiliaria pendiente</span>';
    return `<article class="pa-pdf-sheet"><header>${logo}<img src="/assets/logos/logo-vertical-negro.png" alt="Sur Patagonian"></header><strong>${nombre}</strong><small>${pruebas}${tipo} · ${fecha}</small>${options.destinatario?`<p>Para ${esc(options.destinatario)}</p>`:''}<h1>${esc(p.titulo)}</h1><p>${esc(ubicacion)}</p>${photos.length?`<div class="pa-pdf-photos">${photos.map(src=>`<img src="${esc(src)}"${fotoCompleta?' style="object-fit:contain"':''} alt="${p.esDesarrollo?'Desarrollo':'Propiedad'}">`).join('')}</div>`:''}${!p.esDesarrollo&&options.precio?`<h2>${esc(pd.precioComercial(p))}</h2>`:''}${detalle}${cotizacion?`<h2>${esc(cotizacion.precio)}</h2>`:''}${options.mensaje?`<p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(options.mensaje)}</p>`:''}<footer>${nombre} · Representante autorizado de Sur Patagonian.<br>${options.contacto?'Contacto: '+esc(options.contacto)+'<br>':''}${esc(globalThis.location?.hostname?.replace(/^staging[.]/,'')||'')}</footer></article>`;
  }

// El resumen HTML anterior sólo se usa para contrastar datos. La vista
// previa y la emisión componen el PDF en el dispositivo.
let pdfLib;
function cargarPDF(){
  if(!pdfLib)pdfLib=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js';
    script.integrity='sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3';
    script.crossOrigin='anonymous';
    script.referrerPolicy='no-referrer';
    script.onload=()=>window.jspdf?.jsPDF?resolve(window.jspdf.jsPDF):reject(Error('PDF'));
    script.onerror=()=>reject(Error('PDF'));
    document.head.append(script);
  }).catch(e=>{pdfLib=null;throw e;});
  return pdfLib;
}

// Ajusta solo el espacio vacío de la copia para impresión. La imagen guardada no se toca.
async function ajustarMarcaPDF(img){
  if(!img?.src.startsWith('data:image/png'))return;
  const w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h||w*h>2000000)return;
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(img,0,0);
  const {data}=ctx.getImageData(0,0,w,h);
  let x0=w,y0=h,x1=-1,y1=-1;
  for(let i=0;i<w*h;i++){
    const k=i*4;
    if(data[k+3]<8||Math.min(data[k],data[k+1],data[k+2])>248)continue;
    const x=i%w,y=Math.floor(i/w);
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  if(x1<=x0||y1<=y0)return;
  x0=Math.max(0,x0-2);y0=Math.max(0,y0-2);
  canvas.width=Math.min(w,x1+3)-x0;canvas.height=Math.min(h,y1+3)-y0;
  ctx.drawImage(img,-x0,-y0);
  img.src=canvas.toDataURL('image/png');
  await img.decode();
}

function imagenFicha(img,w,h,completa){
  const c=document.createElement('canvas');
  c.width=Math.round(w*10);c.height=Math.round(h*10);
  const ctx=c.getContext('2d'),escala=(completa?Math.min:Math.max)(c.width/img.naturalWidth,c.height/img.naturalHeight);
  const ancho=img.naturalWidth*escala,alto=img.naturalHeight*escala;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  ctx.drawImage(img,(c.width-ancho)/2,(c.height-alto)/2,ancho,alto);
  return c.toDataURL('image/jpeg',0.94);
}

// Las dos marcas son obligatorias. Una foto publicada puede haber dejado de estar disponible.
export async function prepararImagenesFicha(imagenes){
  const omitidas=await Promise.all([...imagenes].map(async img=>{
    try{await img.decode();return 0;}
    catch(e){
      if(!img.closest('.pa-pdf-photos'))throw e;
      img.remove();
      return 1;
    }
  }));
  return omitidas.reduce((n,v)=>n+v,0);
}

export function componerFichaPDF(doc,hoja){
  const margen=18,ancho=174,fin=279;
  let y=margen;
  function espacio(alto){
    if(y+alto>fin&&y>margen){doc.addPage();y=margen;}
  }
  function filete(color,espesor){
    doc.setDrawColor(color);doc.setLineWidth(espesor);doc.line(margen,y,192,y);
  }
  for(const bloque of hoja.children){
    const tag=bloque.tagName;
    if(tag==='HEADER'||bloque.classList?.contains('pa-pdf-photos')){
      const logo=tag==='HEADER',h=logo?28:48;
      espacio(h+10);
      [...bloque.querySelectorAll('img')].forEach((img,i)=>{
        const alto=logo&&i?16:h;
        const w=logo?Math.min(i?46:78,alto*img.naturalWidth/img.naturalHeight):85;
        doc.addImage(imagenFicha(img,w,alto,logo||img.style.objectFit==='contain'),'JPEG',i?192-w:margen,y+(h-alto)/2,w,alto);
      });
      y+=h+4;
      if(logo){filete('#c9a84c',0.45);y+=3;}
      continue;
    }
    const marca=tag==='STRONG',titulo=tag==='H1',precio=tag==='H2',pie=tag==='FOOTER',fecha=tag==='SMALL';
    const tam=marca?13:titulo?19:precio?16:pie?9:fecha?9.5:11,paso=tam*0.51;
    doc.setFont('helvetica',marca||titulo||precio?'bold':'normal');
    doc.setFontSize(tam);
    doc.setTextColor(fecha||pie?'#495460':'#18202a');
    const lineas=doc.splitTextToSize(bloque.innerText,ancho-2);
    espacio((pie?9:0)+paso*Math.min(lineas.length,pie?6:2));
    if(pie){y+=4;filete('#cccccc',0.25);y+=3;}
    for(const texto of lineas){
      espacio(paso);
      if(/[^\x20-\xff€–—‘’“”…]/u.test(texto)){
        // Los caracteres fuera de la fuente PDF estándar se dibujan con la fuente del navegador.
        const c=document.createElement('canvas');
        c.width=ancho*10;c.height=Math.round(paso*10);
        const ctx=c.getContext('2d');
        ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#18202a';
        ctx.font=(marca||titulo||precio?'bold ':'')+(tam*25.4/7.2)+'px Arial';
        ctx.fillText(texto,0,c.height*0.77,c.width);
        doc.addImage(c.toDataURL('image/png'),'PNG',margen,y,ancho,paso);
      }else doc.text(texto,margen,y+paso*0.77);
      y+=paso;
    }
    y+=titulo?1:4;
  }
  return doc;
}

// El botón sólo inicia el pedido. La navegación no cambia el QR ya elegido.
// Una sola generación a la vez, también al alternar Propiedades y Mi canal.
export function crearDescargaQR({enSesion,actuales,verificar,descargar,avisar,plazo=15000}){
  let preparando=null;
  return async function pedir(punto,boton){
    if(!enSesion()||!boton?.isConnected||boton.disabled||!punto?.compartir||!punto.codigo)return;
    if(preparando){
      // Un segundo archivo automático puede bloquear las descargas del sitio.
      // Guardar sólo el nombre para el aviso, nunca otro pedido de descarga.
      if(preparando.id!==punto.id)preparando.siguiente=punto.nombre;
      avisar('Preparando QR de '+preparando.nombre+'. Esperá a que termine.');
      return;
    }
    const elegido=Object.freeze({...punto});
    const {id,codigo,nombre}=elegido;
    preparando={id,nombre};
    boton.disabled=true;
    const coincide=()=>enSesion()&&actuales().some(p=>p.compartir&&p.id===id&&p.codigo===codigo&&
      p.canal_id===elegido.canal_id&&p.destino===elegido.destino&&p.tipo===elegido.tipo&&
      p.propiedad_id===elegido.propiedad_id&&p.ficha===elegido.ficha&&p.slug===elegido.slug);
    // Sólo se limita la validación. Una lectura tardía ya no tiene acceso a la entrega.
    const autorizar=async()=>{
      if(!coincide())return false;
      const vence=Date.now()+plazo;
      let timer;
      try{
        const vencimiento=new Promise((_,fallar)=>{
          timer=setTimeout(()=>fallar(new Error('QR_VALIDACION_AGOTADA')),plazo);
        });
        const valido=await Promise.race([verificar(elegido),vencimiento]);
        return valido&&Date.now()<vence&&coincide();
      }finally{clearTimeout(timer);}
    };
    try{
      avisar('Preparando QR de '+nombre+'…');
      const iniciado=coincide()&&await descargar(elegido,autorizar);
      const otro=preparando.siguiente;
      const mensaje=iniciado?'QR de '+nombre+' enviado al navegador.':'No se pudo descargar el QR de '+nombre+'. Actualizá la cartera.';
      if(enSesion())avisar(mensaje+(otro?' Para bajar el de '+otro+', volvé a tocar Descargar QR.':''));
    }catch{
      if(enSesion())avisar('No se pudo verificar el QR de '+nombre+'. Volvé a intentar.');
    }finally{
      preparando=null;
      boton.disabled=false;
    }
  };
}

export function inicioFicha(hoy=pd.hoyAR()){
  return {tab:'activity',period:'all',from:hoy,to:hoy,oculta:'',source:'',cohort:'',lotQ:'',
    recorrido:{modo:'todo',fecha:hoy}};
}

export function elegirMesIngreso(ficha,mes,hoy=pd.hoyAR()){
  ficha.cohort=mes==='all'?'':mes;
  ficha.recorrido.fecha=ficha.cohort?ficha.cohort+'-01':hoy;
}

function createPanel(client,uid,name,monthColor=()=> '#8a8a82',propertyLink) {
  const api=panelAPI(client,uid);
  let view='cartera', tab='', group='Todas', data={casos:[],tareas:[],pedidos:[],eventos:[],catalogo:[],canales:[],perfiles:[],historia:[],marca:[],crm_historia:[],notas_consulta:[]};
  let detailProfile='',detailProperty='',selectedInterest='',phaseFilter='',clientReturn='';
  let detailDevelopment='',carteraY=0,fichaY=0,regresoCartera=false;
  let turnoAgenda='todos';
  const hilosPlegados=new Set();
  const openSections=new Map();
  let restoringView=null,restoringJourneyLeft=null;
  let forceRecord='', situation='', workProperty='', expanded=new Set(), tool='', toolProperty='', toolProfile='', requestFilter='todos', pdfOptions=null,printRevision=0;
  const filtrosIniciales=()=>({q:'',tipo:'',ciudad:'',moneda:'',max:'',page:0,expanded:false,sort:'orden'});
  let ready=false, modal, currentCase=null, propertyFilters=filtrosIniciales();
  let channelConsultations=[], selectedStage='', selectedConsultation='', requestState='', cutoff='', search='', ownFilter='todos';
  const calendarioGeneral={modo:'trimestre',fecha:pd.hoyAR()};
  let calendarOrigin='', calendarDay=calendarioGeneral.fecha, calendarPerson='', calendarProperty='', calendarClass='', lastUpdated='';
  const mobileJourneyScroll=new Map();
  let journeyRows=[],journeyFrame=null,journeyItems=new Map(),journeyScrollDay='',journeyPaint=0,journeyAnchor=null;
  function setConsultations(rows){channelConsultations=rows;}
  const inicialCanal={buscar:'',codigo:'',via:'',anio:'',mes:'',etapa:'',figura:'',pagina:0};
  const filtroCanal={...inicialCanal};

  function consultaNota(n){
    const rows=n.web_id?channelConsultations:data.casos;
    return rows.find(c=>c.canal_id===n.canal_id&&c.id===(n.web_id||n.caso_id));
  }
  function notasBandeja(modo){
    return (data.notas_consulta||[]).filter(n=>n.pedir_respuesta&&!n.es_sur&&consultaNota(n)&&
      (modo==='todos'||(modo==='respondidos')===Boolean(n.respondida_at)))
      .sort((a,b)=>b.created_at.localeCompare(a.created_at));
  }
  function bandejaNotas(modo){
    const notas=notasBandeja(modo);
    if(!notas.length)return '';
    const {filas,hc}=resumenCanal(data,channelConsultations);
    const porWeb=new Map(filas.filter(f=>f.webId).map(f=>[f.webId,f]));
    const horaNota=new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',hourCycle:'h23',timeZone:'America/Argentina/Buenos_Aires'});
    return '<section class="pa-card pa-notas-pedidas"><h2><span>Notas con pedido de respuesta</span> <span>('+notas.length+')</span></h2>'+notas.map(n=>{
      const c=consultaNota(n);
      const web=n.web_id&&porWeb.get('web:'+n.canal_id+'|'+n.web_id);
      const via=c.canal_via==='qr'?'QR':c.canal_via==='link'?'Enlace':'';
      const origen=n.web_id?via||'Vía no registrada':'Carga manual';
      const lote=c.lote_id&&data.lotes_asignados?.find(l=>l.lote_id===c.lote_id&&l.canal_id===c.canal_id);
      const destino=lote?tituloLote(lote):web?.destino||c.propiedad||c.canal_ref;
      const ficha=hc.porFila.get(n.web_id?web?.clave:'caso:'+n.caso_id);
      const cliente=ficha&&!ficha.digital&&ficha.nombre?ficha.nombre:c.nombre;
      const nombre=[cliente,origen,destino,c.created_at&&diaConsulta(c)?horaNota.format(new Date(c.created_at)):diaConsulta(c)].filter(Boolean).join(' · ');
      return `<div class="pa-pending"><div><strong>${esc(nombre)}</strong><p>${esc(n.texto)}</p><small>${esc(horaNota.format(new Date(n.created_at)))} · ${n.respondida_at?'Respondida':'Pendiente'}</small></div>${button('abrir_nota','Ver consulta',n.id)}</div>`;
    }).join('')+'</section>';
  }
  function abrirDesdeCanal(id,origen,reabrir){
    const web=channelConsultations.find(q=>'web:'+q.canal_id+'|'+q.id===id);
    return consultaEnLeads(web||data.casos.find(c=>c.id===id),origen,!!web,reabrir);
  }

  const compararActivos=new Set(),fechasHistoria={canal:true,comparar:compararActivos,oculta:''};
  let observadorMC;
  const pct=(c,n)=>n?((c/n)*100).toLocaleString('es-AR',{maximumFractionDigits:1})+' %':'—';
  const desglosa=items=>{
   const ee=items.filter(x=>x[2]==='e'),cc=items.filter(x=>x[2]==='w');
   const via=(xs,k)=>xs.filter(x=>x[3]===k).length;
   return {e:ee.length,c:cc.length,qe:via(ee,'qr'),qc:via(cc,'qr'),le:via(ee,'link'),lc:via(cc,'link'),cc,ratio:ee.length?cc.length/ee.length:null};
  };
  let ordenMC='e',signoMC=-1;
  const abiertasMC=new Set();
  function rendimiento(refs,ev){
   const punto=filtroCanal.codigo;
   const eventos=pd.periodoDigital(ev,fechasHistoria).ev;
   const rows=refs.filter(r=>!punto||punto===r.codigo).map(r=>({...r,...desglosa(eventos.filter(x=>x[1]===r.codigo))}));
   rows.sort((a,b)=>a[ordenMC]===null&&b[ordenMC]!==null?1:b[ordenMC]===null&&a[ordenMC]!==null?-1:signoMC*(a[ordenMC]-b[ordenMC])||b.e-a.e||b.c-a.c);
   const cabeza=(k,t)=>'<th scope="col" aria-sort="'+(ordenMC===k?(signoMC<0?'descending':'ascending'):'none')+'"><button type="button" data-order="'+k+'">'+t+(ordenMC===k?(signoMC<0?' ↓':' ↑'):'')+'</button></th>';
   const vias=(a,b,total)=>'<span class="r-qr">'+a+' QR</span><span class="r-link">'+b+' '+(b===1?'enlace':'enlaces')+'</span>'+(total>a+b?'<span>'+(total-a-b)+' sin vía confirmada</span>':'');
   function linea(x){
     const objetos=new Map();
     x.cc.forEach(r=>objetos.set(r[5],(objetos.get(r[5])||0)+1));
     const breakdown=[...objetos.entries()].sort((a,b)=>b[1]-a[1]).map(([n,c])=>'<li><span>'+esc(n)+'</span><b>'+c+'</b></li>').join('');
     const open=abiertasMC.has(x.codigo);
     const id='exp'+refs.findIndex(r=>r.codigo===x.codigo);
     return '<tr class="r-main"><th scope="row"><button type="button" data-open="'+esc(x.codigo)+'" aria-controls="'+id+'" aria-expanded="'+open+'"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span>'+esc(x.nombre)+'<small>'+(x.activo?esc(x.tipo):'Inactivo · Histórico')+'</small></span></button></th><td>'+x.e+'</td><td>'+x.c+'</td><td>'+pct(x.c,x.e)+'</td></tr>'+
     '<tr id="'+id+'" class="r-sub" '+(open?'':'hidden')+'><td colspan="4"><div class="r-split"><div><h4>Por dónde entraron</h4><p>'+vias(x.qe,x.le,x.e)+'</p><h4>Origen de las consultas</h4><p>'+vias(x.qc,x.lc,x.c)+'</p></div><div><h4>Qué consultaron</h4>'+(breakdown?'<ul>'+breakdown+'</ul>':'<p>Sin consultas digitales en el período.</p>')+'</div></div></td></tr>';
   }

   const panel=$('#aporte');
   panel.hidden=Boolean(punto)||!eventos.length;
   if(panel.hidden){panel.innerHTML='';return}
   const abierto=$('details',panel)?.open;
   panel.innerHTML='<details'+(abierto?' open':'')+'><summary>Rendimiento por punto de entrada</summary>'+
   '<table><thead><tr><th scope="col">Punto de entrada</th>'+cabeza('e','Entradas')+cabeza('c','Consultas')+cabeza('ratio','Conversión')+'</tr></thead><tbody>'+rows.map(linea).join('')+'</tbody></table>'+
   '<p class="r-note">Conversión = consultas digitales ÷ entradas. Sin entradas se muestra un guion.</p></details>';
  }

  // El mismo período alimenta la cabecera, la curva y la tabla. Sin repetir los totales de cartera.
  function filaActividad(t,registros,leyenda){
   const {qe,qc,le,lc}=desglosa(registros);
   const vias=(n,k,l)=>'<span class="vias"><span class="viaqr">'+k+' por QR</span><span class="vialink">'+l+' por enlace</span>'+(n>k+l?'<span>'+(n-k-l)+' sin vía confirmada</span>':'')+'</span>';
   return '<div class="resumen-vias"><div>'+leyenda('e','Ingresos')+vias(t.e,qe,le)+'</div><div>'+leyenda('w','Consultas')+vias(t.w,qc,lc)+'</div><div class="tasa"><span>Conversión</span><strong>'+pct(t.w,t.e)+'</strong>'+(t.e?'':'<small>Sin entradas</small>')+'</div></div>';
  }
  const filtrosInmo={texto:'',tipo:'',abierto:true};
  const limpioInmo=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();
  const tipoInmo=x=>x.tipo==='Desarrollo'?'Loteo':x.tipo;
  const coincideInmo=x=>{
   const clave=limpioInmo([x.nombre,x.localidad,tipoInmo(x)+'s',x.tipo+'s'].join(' '));
   return (!filtrosInmo.tipo||x.tipo===filtrosInmo.tipo)&&limpioInmo(filtrosInmo.texto).split(/\s+/).every(t=>clave.includes(t));
  };
  function actualizarListaInmo(){
   const host=$('#inmoCompare');if(!host)return;
   const todos=fechasHistoria.disponibles;
   const marcados=fechasHistoria.comparar;
   const visibles=todos.filter(coincideInmo);
   const incluidos=new Set(visibles.map(r=>r.id));
   const lista=$('.cv-opciones',host);
   for(const b of $$('[data-cv-serie]',lista)){
    b.hidden=!incluidos.has(b.dataset.cvSerie);
    b.setAttribute('aria-pressed',String(marcados.has(b.dataset.cvSerie)));
   }
   for(const b of $$('[data-inmo-tipo]',host))b.setAttribute('aria-pressed',String(filtrosInmo.tipo===b.dataset.inmoTipo));
   const total=incluidos.size,agrupados=total>0&&visibles.every(x=>marcados.has(x.id));
   const enUso=marcados.size;
   const multi=$('[data-inmo-todos]',host);
   multi.hidden=!total;
   multi.textContent=(agrupados?'Quitar ':'Seleccionar ')+total;
   multi.setAttribute('aria-label',(agrupados?'Quitar ':'Seleccionar ')+total+(total===1?' resultado':' resultados'));
   const limpiar=$('[data-inmo-limpiar]',host);
   if(limpiar)limpiar.hidden=!filtrosInmo.texto;
   $('[data-inmo-vaciar]',host).hidden=!enUso||agrupados&&total===enUso;
   $('.empty-cmp',host).hidden=!!total;
   lista.hidden=!total;
   $('.cmp-total',host).textContent=enUso?enUso+' en el gráfico':'';
   $('.cmp-status',host).textContent=total+(total===1?' resultado. ':' resultados. ')+enUso+' en el gráfico.';
  }
  function montarComparador(entradas){
   const host=$('#inmoCompare');if(!host)return;
   const opciones=fechasHistoria.disponibles,sel=fechasHistoria.comparar;
   const campo=opciones.length>8;
   if(!campo)filtrosInmo.texto='';
   const elegidos=opciones.filter(g=>sel.has(g.id));
   const el=(x,leyenda=false)=>{
    const marcada=sel.has(x.id),id=esc(x.id),nombre=esc(x.nombre);
    const sinDatos=!entradas.get(x.codigo);
    return '<button type="button" class="cv-serie" style="--cv-color:'+x.color+'" data-cv-serie="'+id+'" aria-pressed="'+marcada+'" aria-label="'+(leyenda?'Quitar ':'')+nombre+(sinDatos?' · Sin ingresos':'')+'"><span>'+nombre+(sinDatos?'<small>Sin ingresos</small>':'')+'</span></button>';
   };
   const tipos=[['','Todos'],['Propiedad','Propiedades'],['Desarrollo','Loteos']];
   host.innerHTML='<details class="cv-comparar"'+(filtrosInmo.abierto?' open':'')+'><summary>Comparar ingresos por inmueble <span class="cmp-total"></span></summary>'+
   '<div class="cmp-tools">'+(campo?'<div class="cmp-field"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input type="search" aria-label="Buscar inmueble para comparar" placeholder="Buscar por nombre o localidad" autocomplete="off" aria-controls="opcionesInmo" value="'+esc(filtrosInmo.texto)+'"><button type="button" data-inmo-limpiar aria-label="Borrar búsqueda" hidden>×</button></div>':'')+
   '<div class="cmp-tipos" role="group" aria-label="Tipo de inmueble">'+tipos.map(([v,t])=>'<button type="button" data-inmo-tipo="'+v+'">'+t+'</button>').join('')+'</div>'+
   '<div class="cmp-group"><button type="button" data-inmo-todos></button><button type="button" data-inmo-vaciar hidden>Quitar selección</button></div></div>'+
   '<div class="cmp-status" role="status" aria-live="polite" aria-atomic="true"></div>'+
   '<div id="opcionesInmo" class="cv-opciones" role="group" aria-label="Inmuebles asignados">'+opciones.map(x=>el(x)).join('')+'</div>'+
   '<div class="empty-cmp" hidden>Sin coincidencias.<button type="button" data-inmo-reiniciar>Ver todos los inmuebles</button></div></details>'+
   (elegidos.length?'<div class="cv-activos" role="group" aria-label="Inmuebles en el gráfico">'+elegidos.map(x=>el(x,true)).join('')+'</div>':'');
   const d=$('details',host);
   d.ontoggle=()=>{if(d.isConnected)filtrosInmo.abierto=d.open};
   actualizarListaInmo();
  }
  function seriesEntrada(refs,zonas){
    const general=new Map();
    // Sólo asignaciones vigentes. Los puntos generales e inactivos siguen en el historial.
    for(const p of refs){
      if(!p.compartir||!p.activo||(!p.propiedad_id&&!p.slug))continue;
      const id=String(p.id);
      const localidad=p.slug?zonas?.get(p.slug):data.catalogo.find(c=>c.id===p.ficha&&c.canal_id===p.canal_id)?.ciudad;
      general.set(id,{id,nombre:p.nombre||p.codigo,tipo:p.tipo,localidad,codigo:p.codigo,codigos:new Set([p.codigo])});
    }
    for(const key of compararActivos)if(!general.has(key))compararActivos.delete(key);
    const paleta=["#0097a7","#c890f0","#9d4eff","#ff4a5a","#ee92bd","#bcdf63","#fa9666","#00d1e8","#f5b3ff","#f67383","#94ceff","#ffc163","#58d4ae","#f878bf","#a8a1ff","#97e89e","#e08854","#87c7ff","#e7ceb5"];
    return [...general.values()].sort((x,y)=>x.nombre.localeCompare(y.nombre,'es')).map((g,i)=>({
      ...g,color:paleta[i%paleta.length],trazo:['','7 3','2 3'][Math.floor(i/paleta.length)%3]
    }));
  }
function sincronizarActividad(){
 const {a,b}=hcRango();
 Object.assign(fechasHistoria,{period:a?'own':'all',from:a,to:b});
 return {a,b};
}
sincronizarActividad();
  function actividadCanal(codigo){
    const contenedor=$('#paDigitalActivity');if(!contenedor)return;
    let wrap=$('#actividadCanal');
    if(!wrap){
      wrap=document.createElement('div');wrap.id='actividadCanal';
      contenedor.querySelector('summary').after(wrap);
    }
    const fechasMC=fechasHistoria;
    sincronizarActividad();
    const refs=puntosActuales(),{visitas,zonas}=window.panelActivoCanal.puntos();
    const ev=refs.flatMap(p=>pd.actividadDigital({...p,compartir:true},visitas,channelConsultations,{nombrarDestino:true,lotes:data.lotes_asignados||[]})).sort((a,b)=>a[0].localeCompare(b[0])||a[4].localeCompare(b[4]));
 const punto=refs.find(x=>x.codigo===codigo);
 if(codigo&&!punto){
   // La asignación dejó de estar disponible mientras el filtro estaba abierto.
   contenedor.hidden=true;
   wrap.replaceChildren();
   const tabla=$('#aporte');
   tabla.hidden=true;
   tabla.replaceChildren();
   return;
 }
 const escogidos=punto?ev.filter(x=>x[1]===codigo):ev;
 // Desde el inicio usa el mismo horizonte digital del canal aunque el punto se active después.
 if(punto&&fechasMC.period==='all'&&ev.length){
   Object.assign(fechasMC,{period:'own',from:ev[0][0]});
 }
 const salto=$('#paPropertyChart');
 if(salto&&punto){
   salto.insertAdjacentHTML('beforeend','<button type="button" class="pa-text-link" id="irActividad">Ver ingresos y consultas por fecha ↓</button>');
   salto.querySelector('#irActividad').onclick=()=>{contenedor.open=true;wrap.scrollIntoView({block:'start'});};
 }
    fechasMC.disponibles=punto?[]:seriesEntrada(refs,zonas);
    fechasMC.filaActividad=filaActividad;
    function actividad(soloGrafico=false){
     const box=wrap,p=punto,cfg=fechasMC;
     const abiertos=$$('details[open]',box).map(x=>x.classList[0]);
     const anterior=$('.cv-comparar',box);
     if(anterior)filtrosInmo.abierto=anterior.open;
     const desplazamiento=$('.cv-opciones',box)?.scrollTop||0;
     $('#paDigitalActivity summary').textContent='Actividad digital · '+(p?.nombre||'todos los puntos');
     const eventos=escogidos;
     box.innerHTML='<div class="pd" id="localActivity">'+pd.panelDigital({punto:{compartir:true},name:p?.nombre||identidadCanal(data).nombre||name},cfg)+'</div>';
     observadorMC?.disconnect();
     observadorMC=pd.montarGrafico($('.digital',box),eventos,cfg);
     const porInmueble=new Map();
     for(const r of pd.periodoDigital(eventos,cfg).ev)if(r[2]==='e')porInmueble.set(r[1],1+(porInmueble.get(r[1])||0));
     montarComparador(porInmueble);
     $$('details:not(.cv-comparar)',box).forEach(x=>x.open=abiertos.includes(x.classList[0]));
     const lista=$('.cv-opciones',box);if(lista)lista.scrollTop=desplazamiento;
     if(!soloGrafico)rendimiento(refs,ev);
    }

    const panelGrafico=wrap;
    function filtrarComparador(){
     actualizarListaInmo();
     const lista=$('#opcionesInmo');if(lista)lista.scrollTop=0;
    }
    panelGrafico.oninput=e=>{
     if(!e.target.matches('.cmp-field input'))return;
     filtrosInmo.texto=e.target.value;filtrarComparador();
    };
    panelGrafico.onkeydown=e=>{
     if(!e.target.matches('.cmp-field input'))return;
     if(e.key==='Escape'&&e.target.value){
      e.preventDefault();e.target.value=filtrosInmo.texto='';filtrarComparador();return;
     }
     const filas=$$('#opcionesInmo button:not([hidden])');
     if(e.key==='ArrowDown'&&filas.length){e.preventDefault();filas[0].focus()}
     if(e.key==='Enter'&&filas.length===1){
      e.preventDefault();filas[0].click();
      const input=$('.cmp-field input');input?.focus({preventScroll:true});input?.select();
     }
    };
    panelGrafico.onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
     const key=b.dataset.cvSerie,sel=fechasHistoria.comparar;
     const input=$('.cmp-field input');
     let focus;
     if(b.hasAttribute('data-inmo-tipo')){
       filtrosInmo.tipo=b.dataset.inmoTipo;filtrarComparador();return;
     }else if(b.hasAttribute('data-inmo-limpiar')||b.hasAttribute('data-inmo-reiniciar')){
       if(b.hasAttribute('data-inmo-reiniciar'))filtrosInmo.tipo='';
       filtrosInmo.texto='';if(input)input.value='';filtrarComparador();
       (input||$('.cmp-tipos button')).focus({preventScroll:true});return;
     }else if(b.hasAttribute('data-inmo-vaciar')){
       sel.clear();focus='[data-inmo-todos]:not([hidden])';
     }else if(b.hasAttribute('data-inmo-todos')){
       const ids=fechasHistoria.disponibles.filter(coincideInmo).map(x=>x.id);
       const quitar=ids.every(id=>sel.has(id));
       for(const id of ids)quitar?sel.delete(id):sel.add(id);
       focus='[data-inmo-todos]';
     }else if(key){
       sel.has(key)?sel.delete(key):sel.add(key);
       focus=b.closest('.cv-comparar')?'#opcionesInmo [data-cv-serie="'+CSS.escape(key)+'"]':'.cv-activos button';
     }else if(b.dataset.pd){
       const [accion,k]=b.dataset.pd.split(':');
       if(accion==='ampliar')return $('[data-hc-reset]')?.click();
       if(accion==='serie')fechasHistoria.oculta=fechasHistoria.oculta===k?'':k;
       if(accion==='refresh')return refresh();
       focus='[data-pd="'+b.dataset.pd+'"]';
     }else return;
     const y=$('.chartArea',wrap)?.getBoundingClientRect().top;
     actividad(true);
     ($(focus,wrap)||$('.cv-comparar summary',wrap))?.focus({preventScroll:true});
     if(y!=null&&$('.chartArea',wrap))window.scrollBy(0,$('.chartArea',wrap).getBoundingClientRect().top-y);
    };
    $('#aporte').onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
     if(b.dataset.open){
      const key=b.dataset.open;
      if(abiertasMC.has(key))abiertasMC.delete(key);else abiertasMC.add(key);
      b.setAttribute('aria-expanded',String(abiertasMC.has(key)));
      document.getElementById(b.getAttribute('aria-controls')).hidden=!abiertasMC.has(key);
     }else if(b.dataset.order){
      signoMC=ordenMC===b.dataset.order?-signoMC:-1;
      ordenMC=b.dataset.order;rendimiento(refs,ev);$('[data-order="'+ordenMC+'"]').focus({preventScroll:true});
     }
    };
    actividad();
  }
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-neo-ir],[data-neo-ampliar]');
   if(!b)return;
   if(b.hasAttribute('data-neo-ampliar')){
     const abierta=b.getAttribute('aria-pressed')!=='true';
     const fila=b.closest('.mc-crm').querySelector('.mc-recta');
     fila.classList.toggle('neo-volumen',!abierta && b.dataset.neoAmpliar==='densa');
     fila.classList.toggle('neo-abierta',abierta);
     fila.parentElement.scrollLeft=0;
     {
       const elegida=fila.querySelector('.mc-persona[aria-pressed=true]');
       if(elegida){
         const caja=elegida.parentElement;
         caja.scrollTop=Math.floor(elegida.offsetTop/caja.clientHeight)*caja.clientHeight;
       }
     }
     b.setAttribute('aria-pressed',String(abierta));
     b.textContent=abierta?'Ver todas las etapas':'Ampliar figuras';
   }else if(b.dataset.neoIr){
     const dest=document.querySelector(b.dataset.neoIr);
     if(!dest)return;
     dest.open=true;
     dest.querySelector('summary')?.focus({preventScroll:true});
     dest.scrollIntoView({block:'start'});
   }
 });

  function abrirHistorico(estado,origen){
    const m=resumenCanal(data,channelConsultations);
    if(!m.totales||m.totales.clientes!==m.hc.todos.filter(p=>p.mail||p.identificada).length)return notify('Actualizá el panel para verificar los clientes.');
    hcAbrir(m.hc,{...estado,volverLeads:(id,regreso)=>abrirDesdeCanal(id,origen,()=>abrirHistorico(regreso,origen))});
  }
  function aplicarFechas(periodo,desde='',hasta=''){
    Object.assign(hcEstado,{periodo,desde,hasta});
    sincronizarActividad();
    Object.assign(filtroCanal,{mes:'',anio:'',figura:'',pagina:0});
    render();resize();
    $('[data-hc-periodo]')?.focus({preventScroll:true});
  }
  document.addEventListener('submit',e=>{
    if(!e.target.matches('.hc-rango-form'))return;
    e.preventDefault();const form=e.target;
    const a=form.elements.desde.value,b=form.elements.hasta.value;
    if(!a||!b||a>b||b>pd.hoyAR()){
      form.querySelector('[role=alert]').textContent='Revisá el intervalo. Desde tiene que ser anterior o igual a Hasta.';return;
    }
    aplicarFechas('own',a,b);
  });
  document.addEventListener('change',e=>{
    if(!e.target.matches('[data-hc-periodo]'))return;
    const periodo=e.target.value;
    if(periodo==='own'){
      const form=$('.hc-rango-form');form.hidden=false;form.elements.desde.focus();return;
    }
    aplicarFechas(periodo);
  });

  // En pantallas táctiles la zona compacta abre la lista de la etapa.
  // Con el gráfico ampliado se elige la figura individual a tamaño táctil.
  document.addEventListener('click',e=>{
    if(view!=='canal')return;
    const control=e.target.closest('[data-cv-lista]');
    const grupo=e.target.closest('.mc-recta:not(.neo-abierta) .mc-personas');
    if(!control&&!(grupo&&grupo.childElementCount>1&&e.pointerType==='touch'))return;
    const etapa=(control||grupo).closest('[data-mc-etapa]')?.dataset.mcEtapa;
    if(!etapa)return;
    e.preventDefault();e.stopPropagation();
    Object.assign(filtroCanal,{etapa,figura:'',pagina:0,buscar:''});
    actualizarCanal('etapa');
    const detalle=$('.mc-casos');
    detalle.open=true;
    detalle.querySelector('summary').focus({preventScroll:true});
    ($('.mc-seleccion')||detalle).scrollIntoView({block:'start'});
  },true);
  document.addEventListener('click',e=>{
    if(view!=='canal')return;

    if(e.target.closest('[data-cv-lado]')){
      const lado=e.target.closest('[data-cv-lado]').dataset.cvLado;
      const zona=$('.mc-desplazar'), destino=$('.cv-'+lado,zona);
      if(zona.scrollWidth<=zona.clientWidth+1)destino.scrollIntoView({block:'start'});
      else zona.scrollLeft=lado==='previo'?0:destino.offsetLeft;
      zona.focus({preventScroll:true});
      return;
    }
    if(e.target.closest('[data-cv-todo]')){
      Object.assign(filtroCanal,inicialCanal);hcEstado.situacion='';aplicarFechas('all');return;
    }
    if(e.target.closest('[data-cv-fecha]')){
      const el=$('[data-hc-periodo]');el.focus({preventScroll:true});el.scrollIntoView({block:'center'});return;
    }
    const b=e.target.closest('[data-hc-grupo],[data-hc-recorrido],[data-hc-situacion],[data-hc-reset]');
    if(!b)return;
    if(b.hasAttribute('data-hc-reset'))return aplicarFechas('all');
    if(b.hasAttribute('data-hc-situacion')){
      hcEstado.situacion=b.dataset.hcSituacion;
      Object.assign(filtroCanal,{etapa:'',mes:'',figura:'',pagina:0});
      actualizarCanal('situacion');
      $('.hc-estados [aria-pressed=true]')?.focus({preventScroll:true});
      return;
    }
    const grupo=b.dataset.hcGrupo;
    if(grupo==='consultas'||grupo==='crm'){
      Object.assign(filtroCanal,inicialCanal);hcEstado.situacion=grupo==='crm'?'crm':'';
      render();resize();
      const lista=$('.mc-casos');lista.open=true;
      lista.querySelector('summary').focus({preventScroll:true});lista.scrollIntoView({block:'start'});return;
    }
    abrirHistorico({grupo,fila:b.dataset.hcRecorrido},b);
  });

  const enlaceDigital=codigo=>codigo&&propertyLink?propertyLink(codigo)+'?via=link':'';
  function puntosActuales(){
    const {referencias,visitas}=window.panelActivoCanal.puntos();
    return puntosCanal(data,referencias,visitas);
  }
  // El gráfico conserva una figura por consulta. Sólo se desplaza la parte de
  // la etapa que desborda. La leyenda y el total no dependen de la fila visible.
  let observadorFiguras;
  function ventanaFiguras(grupo){
    const control=grupo.parentElement.querySelector('.cv-paso');
    if(!control || !grupo.clientWidth)return;
    const n=grupo.childElementCount;
    const alto=grupo.firstElementChild.offsetHeight;
    const columnas=Math.max(1,Math.floor(grupo.clientWidth/grupo.firstElementChild.offsetWidth));
    const filas=Math.max(1,Math.round(parseFloat(getComputedStyle(grupo).maxHeight)/alto));
    const totalFilas=Math.ceil(n/columnas);
    const desborda=totalFilas>filas;
    // Al llegar al final, completar el hueco con espacio, sin repetir consultas de la tanda anterior.
    const hueco=desborda?(filas-totalFilas%filas)%filas:0;
    const relleno=hueco?alto*hueco+'px':'';
    if(grupo.style.paddingBottom!==relleno)grupo.style.paddingBottom=relleno;
    if(control.hidden===desborda)control.hidden=!desborda;
    if(!desborda)return;
    control.classList.toggle('cv-estrecho',control.clientWidth<142);
    const inicio=Math.max(0,Math.round(grupo.scrollTop/alto));
    const hasta=Math.min(n,(inicio+filas)*columnas);
    const texto=(inicio*columnas+1)+'–'+hasta;
    const out=control.querySelector('output');
    if(out.textContent!==texto)out.textContent=texto;
    control.firstElementChild.disabled=inicio===0;
    control.lastElementChild.disabled=inicio+filas>=totalFilas;
  }
  function activarFiguras(posiciones=new Map()){
    observadorFiguras?.disconnect();
    if(view!=='canal')return;
    observadorFiguras=new ResizeObserver(items=>items.forEach(({target})=>ventanaFiguras(target)));
    for(const c of $$('.mc-recta .cv-paso')){
      const grupo=c.parentElement.querySelector('.mc-personas');
      const elegida=grupo.querySelector('[aria-pressed=true]');
      ventanaFiguras(grupo);
      const y=posiciones.get(grupo.firstElementChild.dataset.id);
      if(y!=null)grupo.scrollTop=y;
      if(elegida&&grupo.clientHeight&&(elegida.offsetTop<grupo.scrollTop||elegida.offsetTop+elegida.offsetHeight>grupo.scrollTop+grupo.clientHeight))
        grupo.scrollTop=Math.floor(elegida.offsetTop/grupo.clientHeight)*grupo.clientHeight;
      grupo.onscroll=()=>ventanaFiguras(grupo);
      observadorFiguras.observe(grupo);
    }
  }
  document.addEventListener('click',e=>{
    const boton=e.target.closest('[data-cv-paso]');
    if(!boton)return;
    const grupo=boton.closest('[data-mc-etapa]').querySelector('.mc-personas');
    const activo=boton===document.activeElement;
    const alto=grupo.clientHeight;
    const pagina=Math.round(grupo.scrollTop)/alto;
    const siguiente=Number(boton.dataset.cvPaso)>0?Math.floor(pagina)+1:Math.ceil(pagina)-1;
    grupo.scrollTop=siguiente*alto;
    ventanaFiguras(grupo);
    if(activo&&boton.disabled)boton.parentElement.querySelector('button:enabled')?.focus({preventScroll:true});
  });
  function animarMes(){
    const recta=$('.mc-recta'),inicio=$('.mc-inicio');
    if(!recta||!inicio||!window.matchMedia('(prefers-reduced-motion:no-preference)').matches)return;
    if(!(recta.matches('html[data-version-neo=despues] .neo-volumen')||innerWidth<961))return;
    const figuras=$$('.mc-persona',recta);
    if(!figuras.length)return;

    {
      for(const grupo of recta.querySelectorAll('.mc-personas')){
        grupo.animate([{opacity:.55,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});
      }
      return;
    }
    // Agrupar primero las consultas ingresadas y luego mostrar su etapa actual.
    // Las situaciones fuera de la recta mantienen sus propios indicadores.
    const posiciones=figuras.map(b=>b.getBoundingClientRect().left);
    const ancho=Math.min(17,(recta.clientWidth-10)/figuras.length);
    const x=recta.getBoundingClientRect().left+4;
    $('b',inicio).textContent=figuras.length;
    inicio.style.width=Math.max(88,figuras.length*ancho)+'px';
    const mover=(el,frames)=>{
      el.getAnimations().forEach(a=>a.cancel());
      el.animate(frames,{duration:2040});
    };
    mover(inicio,[{opacity:0},{opacity:1,offset:.08},{opacity:1,offset:.37},{opacity:0,offset:.5},{opacity:0}]);
    figuras.forEach((b,i)=>{
      const transform=`translateX(${x+i*ancho-posiciones[i]}px)`;
      mover(b,[{transform,opacity:0},{transform,opacity:1,offset:.08},
        {transform,offset:.39,easing:'cubic-bezier(.5,0,.2,1)'},{transform:'none',opacity:1,offset:.86},{transform:'none',opacity:1}]);
    });
    for(const el of $$('.mc-rotulo,.mc-tramo',recta))mover(el,[{opacity:0},{opacity:0,offset:.85},{opacity:1}]);
  }
  function guiarMes(figura){
    const mes=figura?.dataset.mes;
    for(const b of $$('[data-action="mc_mes"]'))b.classList.toggle('mc-guia',b.dataset.id===mes);
  }
  function focoGrafico(el){
    if(!el)return;
    const {action,id}=el.dataset;
    const zona=el.closest('.mc-lista')?'.mc-lista':'.mc-seguimiento';
    const destino=$$(zona+' button').find(b=>b.dataset.action===action&&b.dataset.id===id);
    if(destino?.classList.contains('mc-persona')){
      for(const b of $$('.mc-persona',destino.parentElement))b.tabIndex=b===destino?0:-1;
    }
    return destino;
  }
  function teclaCanal(e){
    if(view!=='canal'||!e.target.closest('.mc-seguimiento')||modal.open||document.body.classList.contains('ld-active'))return;
    if(e.key==='Escape'){
      const boton=$('[data-action="mc_quitar"]');
      if(boton){e.preventDefault();boton.click();}
      return;
    }
    const b=e.target.closest('.mc-persona');
    if(!b||!['ArrowLeft','ArrowRight','Home','End',...(['ArrowUp','ArrowDown'])].includes(e.key))return;
    const grupo=$$('.mc-persona',b.parentElement);
    const columnas=Math.max(1,Math.floor(b.parentElement.clientWidth/b.offsetWidth));
    const i=e.key==='Home'?0:e.key==='End'?grupo.length-1:grupo.indexOf(b)+({ArrowLeft:-1,ArrowRight:1,ArrowDown:columnas,ArrowUp:-columnas})[e.key];
    e.preventDefault();
    if(grupo[i]){b.tabIndex=-1;grupo[i].tabIndex=0;grupo[i].focus();}
  }
  function limpiarCanal(){

    Object.assign(filtroCanal,inicialCanal,{codigo:filtroCanal.codigo});
  }
  function actualizarCanal(campo,boton){
    // Filtrar la recta y la lista no reconstruye el QR ni reinicia la actividad digital.
    const zona=$('.mc-seguimiento'),lista=$('.mc-casos');
    const abierta=lista?.open,antes=lista?.getBoundingClientRect().top;
    const ampliado=$('.mc-recta')?.classList.contains('neo-abierta');
    const posiciones=new Map($$('.mc-recta .mc-personas').map(g=>[g.firstElementChild?.dataset.id,g.scrollTop]));
    const desplazamiento=$('.mc-desplazar')?.scrollLeft||0;
    if(campo==='codigo'||!zona){render();resize();}
    else {
      zona.innerHTML=renderConsultasCanal(resumenCanal(data,channelConsultations),filtroCanal);
      $('.mc-casos').open=abierta;
      if(ampliado)$('[data-neo-ampliar]')?.click();
      $('.mc-desplazar').scrollLeft=desplazamiento;
      activarFiguras(posiciones);
    }
    const recta=$('.mc-desplazar');
    const foco=boton?focoGrafico(boton):
      campo?document.querySelector('[data-canal-filtro="'+campo+'"]'):$('.mc-casos summary');
    (foco||recta)?.focus({preventScroll:true});
    if(!campo&&!boton)foco?.scrollIntoView({block:'start'});
    else if(abierta&&['etapa','mes'].includes(campo))window.scrollBy(0,$('.mc-casos').getBoundingClientRect().top-antes);
    else if(boton&&filtroCanal.figura)$('.mc-seleccion')?.scrollIntoView({block:'nearest'});
  }
  document.addEventListener('input',e=>{
    if(!e.target.matches('[data-cv-buscar]')||e.isComposing)return;
    const input=e.target;
    filtroCanal.buscar=input.value;filtroCanal.pagina=0;
    const tpl=document.createElement('template');
    tpl.innerHTML=renderConsultasCanal(resumenCanal(data,channelConsultations),filtroCanal);
    const destino=$('.mc-casos'),actualizada=tpl.content.querySelector('.mc-casos');
    destino.querySelector('summary').textContent=actualizada.querySelector('summary').textContent;
    const controles=destino.querySelector('.mc-filtros');
    while(controles.nextElementSibling)controles.nextElementSibling.remove();
    controles.after(...Array.from(actualizada.children).slice(2));
  });
  function seleccionarCanal(accion,id,boton){
    const f=filtroCanal;
    if(accion==='mc_figura')f.buscar='';
    if(accion==='mc_origen'){
      const anio=f.anio;
      Object.assign(f,{via:id,figura:''});
    }else if(accion==='mc_figura'){
      const fila=resumenCanal(data,channelConsultations).filas.find(r=>r.clave===id);
      if(!fila)return;
      if(fila.mes!==f.mes)f.mes='';
      if(fila.etapa!==f.etapa)f.etapa='';
      f.figura=f.figura===id?'':id;
    }else{
      const campo=accion==='mc_mes'?'mes':'etapa';
      f[campo]=f[campo]===id?'':id;
      f.figura='';
    }
    f.pagina=0;
    actualizarCanal('',boton);
    if(accion==='mc_mes'&&f.mes&&!f.etapa)animarMes();
  }
  function mostrarPunto(){
    const canvas=$('#mcQR');
    const punto=puntosActuales().find(p=>p.codigo===filtroCanal.codigo);
    if(!punto)return;
    if(!canvas||!punto.compartir)return;
    window.panelActivoCanal.prepararQR(punto.id,punto.codigo,canvas).then(()=>{
      if(canvas.isConnected)$('#paWork [data-action="mc_descargar"]').disabled=false;
    }).catch(()=>{if(canvas.isConnected){canvas.hidden=true;notify('No se pudo preparar el QR. Podés copiar el enlace.');}});
  }
  function officialRows(){
    return data.casos.filter(c=>c.estado==='aprobada'&&c.contacto_id).map(c=>({id:c.contacto_id,nombre:c.nombre,propiedad:c.propiedad,estado:c.estado_crm,created_at:c.created_at,mensaje:c.mensaje,caseId:c.id,since:stateSince(c,'estado_crm')?sinceText(stateSince(c,'estado_crm')):''}));
  }
  function visualOverview(){
    if(!ready)return '<p class="pa-empty">Cargando las consultas…</p>';
    const own=officialRows(),all=new Map(channelConsultations.map(c=>[c.id,c]));for(const c of own)all.set(c.id,{...all.get(c.id),...c,created_at:all.get(c.id)?.created_at||c.created_at});
    const rows=[...all.values()], chosen=selectedConsultation?rows.filter(r=>r.id===selectedConsultation):selectedStage==='todas'?rows:rows.filter(r=>crmStage(r.estado)===selectedStage);
    return consultationMap(rows,selectedStage,'Consultas en el CRM de Sur',monthColor)+((selectedStage||selectedConsultation)?`<section class="pa-card"><div class="pa-toolbar"><h2>Detalle de consultas</h2><button class="pa-button" data-crm-clear>Cerrar detalle</button></div>${chosen.map(c=>`<article class="pa-row"><div><strong>${esc(c.nombre||'Consulta')}</strong><p>${esc(c.propiedad||'Propiedad no informada')}</p><small>Consulta registrada: ${date(c.created_at)}</small>${c.since?`<small>Estado ${esc(c.since)}</small>`:''}${c.mensaje?`<p>${esc(c.mensaje)}</p>`:''}</div><span class="pa-crm-badge" style="--stage:${CRM_VISUAL_STAGES.find(s=>s[0]===c.estado)?.[2]||'#6f6b72'}">${esc(CRM_VISUAL_STAGES.find(s=>s[0]===c.estado)?.[1]||'Sin estado informado')}</span>${c.caseId?button('caso','Abrir gestión',c.caseId):'<small>Atiende Sur</small>'}</article>`).join('')||'<p class="pa-empty">No hay consultas en esta etapa.</p>'}</section>`:'');
  }
  function nextStep(c,source=data) {
    if(c.seguimiento==='finalizado')return {label:'Seguimiento finalizado',color:'#aaa'};
    if(c.seguimiento==='pausa')return {label:c.revisar_at?'Revisar pausa · '+date(c.revisar_at)+' · Inmobiliaria':'Pausa · sin fecha acordada',color:'#f29a5a'};
    const commitments=[...source.tareas.filter(t=>t.caso_id===c.id&&t.estado==='pendiente').map(t=>({at:t.vence_at,label:t.titulo,actor:'Inmobiliaria'})),...source.pedidos.filter(p=>p.caso_id===c.id&&p.estado==='coordinada'&&p.fecha_confirmada).map(p=>({at:p.fecha_confirmada,label:'Visita con Sur',actor:'Sur Patagonian'}))].sort((a,b)=>a.at.localeCompare(b.at));
    const next=commitments[0];
    if(next)return {label:next.label+' · '+date(next.at)+' · '+next.actor+(new Date(next.at)<new Date()?' · vencido, falta registrar resultado':''),color:new Date(next.at)<new Date()?'#e05c5c':'#7aaeff'};
    if(c.estado==='corregir')return {label:'Completar corrección para Sur',color:'#f29a5a'};
    if(c.estado==='enviada'||source.pedidos.some(p=>p.caso_id===c.id&&p.estado==='enviado'))return {label:'Esperando a Sur · sin plazo confirmado',color:'#b39ddb'};
    return {label:'Sin próximo paso',color:'#e05c5c'};
  }
  function ownMap(){
    return '<div class="pa-own-map">'+[['activo','En seguimiento'],['pausa','En pausa'],['finalizado','Finalizadas']].map(([key,label])=>'<button type="button" data-own="'+key+'" aria-pressed="'+(ownFilter===key)+'"><strong>'+data.casos.filter(c=>c.seguimiento===key).length+'</strong><span>'+label+'</span></button>').join('')+'</div>';
  }
  const daysSince=(v,until=Date.now())=>Math.max(0,Math.floor((until-new Date(v).getTime())/86400000));
  const crmLabel=v=>CRM_VISUAL_STAGES.find(s=>s[0]===v)?.[1]||'Sin estado informado';
  function stateSince(c,key,source=data){
    const rows=key==='estado_crm'?source.crm_historia.filter(h=>h.caso_id===c.id).map(h=>({value:h.estado_nuevo,at:h.created_at,known:true})):source.historia.filter(h=>h.entidad==='caso'&&h.entidad_id===c.id).map(h=>({value:h.datos[key],at:h.created_at,known:!h.inicial}));
    rows.sort((a,b)=>a.at.localeCompare(b.at));let previous,start;
    for(const row of rows){if(row.value!==previous){start=row;previous=row.value;}}
    if(start?.value===c[key])return start;
    if(key==='estado_crm'){
      const snapshot=source.historia.filter(h=>h.entidad==='caso'&&h.entidad_id===c.id&&h.datos.estado_crm===c.estado_crm).sort((a,b)=>a.created_at.localeCompare(b.created_at))[0];
      if(snapshot)return {at:snapshot.created_at,known:false};
    }
    return null;
  }
  function sinceText(s,until=Date.now()){return s?`${s.known?'desde':'conocido desde'} ${daysSince(s.at,until)===0?'hoy':shortDate(s.at)+' · '+daysSince(s.at,until)+(daysSince(s.at,until)===1?' día':' días')}`:'fecha de cambio no disponible';}
  function stateChips(c,full=false,source=data,until=Date.now()){
    if(!c)return '<span class="pa-axis">BÚSQUEDA GENERAL · sin propiedad ni CRM</span>';
    return [['PROPIO',({activo:'Activo',pausa:'En pausa',finalizado:'Finalizado'})[c.seguimiento], 'seguimiento'],['INGRESO',ingressLabels[c.estado],'estado'],['CRM',c.estado==='aprobada'?crmLabel(c.estado_crm):'Todavía sin ingresar','estado_crm']].map(([label,value,key])=>{
      const s=key==='estado_crm'&&c.estado!=='aprobada'?null:stateSince(c,key,source),clock=s?(s.known?'':'≥ ')+daysSince(s.at,until)+' d':'fecha s/d';
      return `<span class="pa-axis"><small>${label}</small>${key==='estado_crm'&&c.estado==='aprobada'?`<i style="--stage:${CRM_VISUAL_STAGES.find(x=>x[0]===c.estado_crm)?.[2]||'#6f6b72'}"></i>`:''}<b>${esc(value)}</b>${s||!(key==='estado_crm'&&c.estado!=='aprobada')?`<span>${esc(full?sinceText(s,until):clock)}</span>`:''}</span>`;
    }).join('');
  }
  function pendingItems(c,p,source=data){
    const matches=t=>c?t.caso_id===c.id:t.perfil_id===p.id&&!t.caso_id;
    const items=source.tareas.filter(t=>matches(t)&&t.estado==='pendiente').map(t=>({id:'tarea:'+t.id,at:t.vence_at,label:t.titulo,actor:'Inmobiliaria',action:'tarea',target:t.id,kind:'compromiso'}));
    for(const q of source.pedidos.filter(matches)){
      if(q.estado==='enviado')items.push({id:'pedido:'+q.id,label:(q.tipo==='visita'?'Coordinar visita: ':'')+q.detalle,actor:'Sur',since:q.created_at,kind:'espera',request:q});
      if(q.tipo==='visita'&&q.estado==='coordinada'&&q.fecha_confirmada)items.push({id:'visita:'+q.id,at:q.fecha_confirmada,label:new Date(q.fecha_confirmada)<new Date()?'Visita · resultado pendiente de Sur':'Visita confirmada',actor:'Sur',kind:'compromiso',request:q});
    }
    if(c?.estado==='enviada')items.push({id:'validacion:'+c.id,label:'Validar la consulta',actor:'Sur',since:stateSince(c,'estado',source)?.at,kind:'espera'});
    if(c?.estado==='corregir')items.push({id:'correccion:'+c.id,label:'Corregir: '+(c.motivo||'revisar datos'),actor:'Inmobiliaria',action:'enviar_caso',target:c.id,kind:'correccion'});
    if(c?.seguimiento==='pausa')items.push({id:'pausa:'+c.id,label:c.revisar_at?'Revisar pausa':'Pausa sin revisión acordada',at:c.revisar_at,actor:'Inmobiliaria',action:'seguimiento',target:c.id,kind:c.revisar_at?'compromiso':'falta'});
    if(!items.length&&(!c||c.seguimiento==='activo'))items.push({id:'sinpaso:'+(c?.id||p.id),label:'Sin próximo paso',actor:'Inmobiliaria',kind:'falta'});
    return items.sort((a,b)=>itemRank(a)[0]-itemRank(b)[0]||itemRank(a)[1]-itemRank(b)[1]);
  }
  function itemRank(i,until=Date.now()){return [i.actor!=='Sur'&&i.at&&new Date(i.at).getTime()<until?0:i.kind==='correccion'?1:i.at?2:i.kind==='falta'?3:4,new Date(i.at||i.since||0).getTime()];}
  function pendingHTML(i,compact=false,readOnly=false,until=Date.now(),agenda=false){
    const overdue=i.actor!=='Sur'&&i.at&&new Date(i.at).getTime()<until,icon=overdue?'✕':i.kind==='espera'?'◷':i.kind==='falta'?'!':'○';
    return `<div class="pa-pending ${overdue||i.kind==='falta'?'is-overdue':i.kind==='espera'?'is-waiting':''}"><span aria-hidden="true">${icon}</span><div${agenda?' class="neo-old"':''}><strong>${esc(i.label)}</strong>${!compact?`<small>${esc(i.context||'')}${i.context?' · ':''}${esc(i.actor)} · ${i.at?date(i.at)+(overdue?' · vencido, falta resultado':''):i.kind==='espera'?(i.since?sinceText({at:i.since,known:true},until)+' · ':'')+'sin plazo acordado':'a definir'}</small>`:`<small>${i.at?esc(shortDate(i.at)):esc(i.kind==='espera'?'Espera de Sur · sin plazo':i.actor)}</small>`}</div>${agenda?agendaDetalle(i):''}${!compact&&!readOnly&&i.action?button(i.action,i.kind==='compromiso'&&i.action==='tarea'?'Registrar resultado':'Resolver',i.target):''}</div>`;
  }
  function workRows(){
    return data.perfiles.flatMap(p=>{
      const cases=data.casos.filter(c=>c.perfil_id===p.id),general=data.tareas.some(t=>t.perfil_id===p.id&&!t.caso_id&&t.estado==='pendiente')||data.pedidos.some(q=>q.perfil_id===p.id&&!q.caso_id&&q.estado==='enviado');
      return [...cases.map(c=>({c,p})),...(!cases.length||general?[{p,c:null}]:[])].map(r=>({...r,items:pendingItems(r.c,p)}));
    });
  }
  function matchesSituation(r,key=situation,until=Date.now()){
    const {c,items}=r;
    if(!key)return true;
    if(key==='vencido')return items.some(i=>i.actor!=='Sur'&&i.at&&new Date(i.at).getTime()<until);
    if(key==='espera')return items.some(i=>i.kind==='espera');
    if(key==='sinpaso')return items.some(i=>i.kind==='falta');
    if(key==='pausa')return c?.seguimiento==='pausa';
    return c?.estado===key;
  }
  function workFilter(property=workProperty,source=data){
    const filters=[['','Todas'],['borrador','Sin enviar'],['enviada','Enviada'],['espera','Esperando a Sur'],['corregir','Corregir'],['rechazada','Rechazada'],['aprobada','En CRM'],['pausa','En pausa'],['vencido','Vencido'],['sinpaso','Sin próximo paso']];
    return `<div class="pa-work-filter"><label>Buscar persona o propiedad<input data-search value="${esc(search)}" placeholder="Nombre, contacto o propiedad"></label><label>Propiedad<select data-work-property><option value="">Todas / búsqueda general</option>${[...new Map(source.casos.map(c=>[c.propiedad_id,c.propiedad])).entries()].map(([id,title])=>`<option value="${id}" ${property===id?'selected':''}>${esc(title)}</option>`).join('')}</select></label></div><div class="pa-situations" aria-label="Filtrar por situación">${filters.map(([k,l])=>`<button data-situation="${k}" aria-pressed="${k===situation}">${l}</button>`).join('')}</div>`;
  }
  function workKPIs(){
    const rows=workRows(),unique=new Map(rows.flatMap(r=>r.items).map(i=>[i.id,i]));
    return `<div class="pa-today-kpis">${[['vencido','Vencidas','#e05c5c',[...unique.values()].filter(i=>i.at&&new Date(i.at)<new Date()).length],['corregir','Correcciones','#f29a5a',rows.filter(r=>r.c?.estado==='corregir').length],['espera','Esperando a Sur','#7aaeff',[...unique.values()].filter(i=>i.kind==='espera').length+data.pedidos.filter(q=>q.estado==='enviado'&&!unique.has('pedido:'+q.id)).length],['sinpaso','Sin próximo paso','#aaa',rows.filter(r=>matchesSituation(r,'sinpaso')).length]].map(([k,l,color,n])=>`<button data-situation="${k}" aria-pressed="${situation===k}" style="--metric:${color}"><span>${l}</span><strong>${n}</strong></button>`).join('')}</div>`;
  }
  function rowActions(c,p){
    if(c&&!disponibleParaGestion(c))return button('consulta_leads','Ver historial en Leads',c.id);
    return c?button('nota','Nota',c.id)+button('tarea_crear','Próximo paso',c.id)+button('pedido','Consultar a Sur',c.id)+(['borrador','corregir'].includes(c.estado)&&c.seguimiento!=='finalizado'?button('enviar_caso',c.estado==='corregir'?'Corregir y enviar':'Enviar a Sur',c.id):'')+button('seguimiento',c.seguimiento==='activo'?'Pausar / finalizar':'Revisar seguimiento',c.id)+(c.estado==='aprobada'?button('visita','Solicitar visita',c.id):'')+button('recorrido','Ver recorrido',c.id)+button('caso','Historia',c.id):button('nota_perfil','Nota',p.id)+button('tarea_perfil','Próximo paso',p.id)+button('pedido_perfil','Pedir propiedades',p.id)+button('perfil','Ver búsqueda',p.id);
  }
  function profileCases(p){return data.casos.filter(c=>c.perfil_id===p.id);}
  function profilePending(p){
    const cases=profileCases(p),raw=[...pendingItems(null,p),...cases.flatMap(c=>pendingItems(c,p).map(i=>({...i,context:i.context||c.propiedad})))];
    const items=[...new Map(raw.map(i=>[i.id,i])).values()];
    return items.filter(i=>!(cases.length&&i.id==='sinpaso:'+p.id)).sort((a,b)=>itemRank(a)[0]-itemRank(b)[0]||itemRank(a)[1]-itemRank(b)[1]);
  }
  function phaseLabel(c){
    if(c.estado==='aprobada')return 'En Sur · '+crmLabel(c.estado_crm);
    if(c.estado==='enviada')return 'Sur está validando';
    if(c.estado==='corregir')return 'Te toca corregir';
    if(c.estado==='rechazada')return 'Rechazada por Sur';
    return c.seguimiento==='pausa'?'En pausa tuya':c.seguimiento==='finalizado'?'Seguimiento finalizado':'Lo estás trabajando';
  }
  function phaseSince(c){return stateSince(c,c.estado==='aprobada'?'estado_crm':c.estado==='borrador'?'seguimiento':'estado');}
  function nextLine(i){return i?esc(i.label)+'<small>'+esc(i.actor)+(i.at?' · '+date(i.at):i.kind==='espera'?' · sin plazo confirmado':'')+'</small>':'Sin pendientes';}
  function clientAlerts(profiles=data.perfiles){
    const items=[...new Map(profiles.flatMap(profilePending).map(i=>[i.id,i])).values()],corrections=items.filter(i=>i.kind==='correccion').length,overdue=items.filter(i=>i.actor!=='Sur'&&i.at&&new Date(i.at)<new Date()).length,missing=profiles.filter(p=>!['Rechazadas','Sin actividad'].includes(clientPhase(profileCases(p)))&&profilePending(p).every(i=>i.kind==='falta')).length;
    const parts=[overdue?`${overdue} ${overdue===1?'pendiente vencido':'pendientes vencidos'}`:'',corrections?`${corrections} derivaciones por corregir`:'',missing?(detailProfile?'Sin próximo paso':`${missing} ${missing===1?'cliente sin próximo paso':'clientes sin próximo paso'}`):''].filter(Boolean);
    return parts.length?'<div class="pa-client-alert" role="status">'+parts.map(esc).join(' · ')+'</div>':'';
  }
  function profileList(){
    const phases=['Trabajando','En validación','En Sur','Rechazadas'];
    const summary='<div class="pa-phase-counts">'+phases.map(label=>`<button data-phase="${label}" aria-pressed="${phaseFilter===label}"><strong>${data.perfiles.filter(p=>clientPhase(profileCases(p))===label).length}</strong><span>${label}</span></button>`).join('')+'</div>';
    return '<div class="pa-client-summary">'+summary+clientAlerts()+'</div>'+`${phaseFilter?'<button class="pa-text-link" data-phase="">Ver todos · '+esc(phaseFilter)+' ×</button>':''}`+evolution();
  }
  function relatedRequests(p){const ids=new Set(profileCases(p).map(c=>c.id));return data.pedidos.filter(q=>q.perfil_id===p.id||ids.has(q.caso_id));}

  // Etapa 4B. Resolver la consulta vigente por id. Las letras nunca se guardan en la tarea o el pedido.
  const marcaConsulta=c=>letraConsulta(c?.orden_consulta);
  const tituloConsulta=(c,base='Consulta')=>[base,marcaConsulta(c)].filter(Boolean).join(' ');
  const diaConsulta=c=>c?.created_at&&Number.isFinite(Date.parse(c.created_at))?fechaBandeja(c.created_at):'';
  const casoActual=id=>id&&data.casos.find(c=>c.id===id);
  const etiquetaPedido=p=>{
    const c=casoActual(p.caso_id);
    if(c)return asuntoConsulta(c);
    if(p.caso_id)return 'Gestión · '+(p.propiedad||'');
    if(p.perfil_id)return 'General del cliente';
    return p.propiedad_id?'Propiedad · '+(p.propiedad||''):'Pedido general';
  };
  const asuntoConsulta=c=>[tituloConsulta(c),c.propiedad,diaConsulta(c)].filter(Boolean).join(' · ');
  const resumenConsulta=c=>c?'<p class="sp-contexto">'+esc([c.nombre,asuntoConsulta(c)].filter(Boolean).join(' · '))+'</p>':'';
  const abrirConsulta=c=>{
    const texto=tituloConsulta(c,'Abrir consulta');
    const rotulo=[texto,c.nombre,c.propiedad,diaConsulta(c)].filter(Boolean).join(' · ');
    return '<button type="button" class="pa-button" data-action="trabajar" data-id="'+esc(c.id)+'" aria-label="'+esc(rotulo)+'">'+esc(texto)+'</button>';
  };
  function prepararReferencias(root){

    const select=$('select[name=target], select[name=caso_id]',root);
    if(!select||select.hidden||!select.options.length)return;
    const visita=select.name==='caso_id',agenda=select.hasAttribute('data-proximo-paso');
    const label=select.closest('label');
    const cuerpo=document.createElement('div');cuerpo.className='sp-referencias';
    label.before(cuerpo);cuerpo.append(label);
    if(agenda)label.firstChild.textContent='Cliente o consulta';
    if(!select.options[0].value)select.options[0].text='Elegí una referencia';
    else{
      select.add(new Option(visita?'Elegí una consulta aprobada':'Elegí un cliente o una consulta',''),0);
      select.selectedIndex=0;
    }
    select.required=true;
    const opciones=new Map(),personas=new Map(data.perfiles.map(p=>[p.id,p]));
    const casos=new Map(data.casos.map(c=>[c.id,c]));
    const normal=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
    const nombres=new Set(),repetidos=new Set();
    for(const p of personas.values()){
      const nombre=normal(p.nombre);
      if(nombres.has(nombre))repetidos.add(nombre);
      nombres.add(nombre);
    }
    for(const o of select.options){
      if(!o.value)continue;
      const [tipo,id]=visita?['caso',o.value]:o.value.split(':');
      const c=tipo==='caso'?casos.get(id):null;
      const p=personas.get(c?.perfil_id||(tipo==='perfil'?id:''));
      const titulo=p?.nombre||c?.nombre||o.text;
      const marca=c?tituloConsulta(c):'';
      const cuando=c&&diaConsulta(c)?diaConsulta(c)+(/[T ]\d{2}:\d{2}/.test(c.created_at)?' · '+local(c.created_at).slice(11,16):''):'';
      const via=c?(c.via==='qr'?'QR':c.via==='link'?'Enlace':'Carga manual'):'';
      const detalle=c?c.propiedad:tipo==='perfil'?'General del cliente':tipo==='propiedad'?'Propiedad':'Canal';
      const identificador=p&&repetidos.has(normal(titulo))?(p.email||p.telefono):'';
      const final=visita&&['cerrado','descartado'].includes(c?.estado_crm)?crmLabel(c.estado_crm):'';
      const inmueble=[detalle,identificador].filter(Boolean).join(' · ');
      const subtitulo=[final,inmueble,via].filter(Boolean).join(' · ');
      o.text=[titulo,marca,subtitulo,cuando].filter(Boolean).join(' · ');
      const telefono=p?.telefono?.replace(/\D/g,'')||'';
      const nombreBuscado=normal(titulo);
      const claves=normal([tipo==='propiedad'?titulo.replace(/^Propiedad\s*·\s*/i,''):titulo,c?.propiedad,p?.email,p?.telefono,telefono].filter(Boolean).join(' '));
      const numero=normal(titulo).match(/^cliente\s+0*(\d+)$/)?.[1];
      const marcaNormal=normal(marcaConsulta(c));
      opciones.set(o,{
        prioridad(valor){
          const q=normal(valor);
          return !q||nombreBuscado===q?0:nombreBuscado.startsWith(q)?1:nombreBuscado.split(/\s+/).includes(q)?2:3;
        },
        coincide(valor){
          const q=normal(valor);
          if(!q||q===nombreBuscado)return true;
          const digitos=q.replace(/\D/g,'');
          if(/^[+\d\s().-]+$/.test(q)&&digitos.length>=7)return telefono.includes(digitos);
          // Evitar que «Cliente 12» incluya «Cliente 112», aun si coinciden fechas o teléfonos.
          const cliente=q.match(/\bcliente\s+0*(\d+)\b/);
          if(cliente&&numero!==cliente[1])return false;
          const letra=q.match(/\bconsulta\s+([a-z]{1,2})\b/)||(/\d\s+[a-z]$/.test(q)&&q.match(/\b([a-z])$/));
          if(letra&&letra[1]!==marcaNormal)return false;
          const resto=q.replace(letra?.[0]||'','').replace(cliente?.[0]||'','').trim();
          if(!resto)return true;
          if(/\b(?:manzana|mza?|m|lote|lte?|l)[.\s-]*\d/.test(resto)||/(?:^|\s)\d+[\s/-]+\d+[a-z]?$/.test(resto)){
            return !!c?.lote_id&&pd.buscaUnidad(normal(titulo+' '+marca+' '+detalle),resto);
          }
          return resto.split(/\s+/).every(t=>/^[a-z]$/.test(t)&&c?marcaNormal===t||nombreBuscado.split(/\s+/).includes(t):t.length===2&&/^[a-z]+$/.test(t)?claves.split(/[^a-z0-9]+/).includes(t):claves.includes(t));
        },
        dibujar(el){
          el.replaceChildren();
          const texto=(tag,t)=>{if(!t)return;const x=document.createElement(tag);x.textContent=t;el.append(x);};
          texto('strong',titulo);texto('b',marca);texto('time',cuando);
          if(!final){texto('small',subtitulo);return;}
          const info=document.createElement('small');
          const estado=document.createElement('span');
          estado.className='sp-cierre';
          estado.style.setProperty('--sp-etapa',CRM_VISUAL_STAGES.find(s=>s[0]===c.estado_crm)[2]);
          estado.textContent=final;
          info.append(estado,document.createTextNode(' '+inmueble));
          el.append(info);
        }
      });
    }
    pd.activarBusqueda(select,false,null,opciones);
  }
  const clasePedido=q=>q.tipo==='visita'?'Visita':/^(Material|Zona|Pregunta|Condiciones|Búsqueda de propiedades)(?:\s*·|\n|$)/i.exec(q.detalle||'')?.[1]||'Solicitud';
  const regresoPedido=q=>({
    Material:'Volver al pedido de material',Zona:'Volver al pedido de zona',Pregunta:'Volver a la pregunta',
    Condiciones:'Volver al pedido de condiciones',Visita:'Volver al pedido de visita',
    'Búsqueda de propiedades':'Volver a la búsqueda de propiedades'
  })[clasePedido(q)]||'Volver a la solicitud';
  const visitaCancelada=q=>q.tipo==='visita'&&q.estado==='cancelado';
  const estadoSolicitud=q=>visitaCancelada(q)?'Visita cancelada':({enviado:'Esperando a Sur',respondido:'Respondida',coordinada:'Visita confirmada',realizada:'Visita realizada',declinado:'No coordinada',cancelado:'Cancelada'})[q.estado]||q.estado;
  const enBandeja=(q,modo)=>modo==='todos'||(modo==='pendientes')===['enviado','coordinada'].includes(q.estado);
  const fechaBandeja=d=>d?new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short',year:'numeric',timeZone:'America/Argentina/Salta'}).format(new Date(d)).replaceAll(' de ',' '):'';
  const filaBandeja=q=>{
    const resumen=(q.detalle||'Solicitud').trim().replace(/\s*\n+\s*/g,' · ').replace(/\s+/g,' ');
    const ultimo=q.fecha_confirmada&&q.estado==='coordinada'?'Visita · '+date(q.fecha_confirmada):q.respuesta?(q.autor_respuesta==='Inmobiliaria'?'Vos · ':'Sur · ')+q.respuesta:'';
    const fecha=q.respondido_at||q.updated_at||q.created_at;
    return `<button class="neo-new neo-hilo" type="button" aria-expanded="${!hilosPlegados.has(String(q.id))}" data-neo-hilo="${esc(q.id)}">
     <span class="neo-plegar">Ocultar conversación</span><span class="neo-asunto"><strong>${esc(resumen)}</strong>${ultimo?`<span>${textoAgencia(ultimo,ultimo.startsWith('Vos · ')?(identidadCanal(data,q.canal_id).nombre||'Vos')+' · '+q.respuesta:'')}</span>`:''}</span>
     <span class="neo-estado" data-estado="${esc(q.estado)}">${esc(estadoSolicitud(q))}</span>
     <time datetime="${esc(fecha)}">${esc(fechaBandeja(fecha))}</time>
     <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg></button>`;
  };
  function communicationList(rows){
    const groups=new Map();
    for(const q of [...rows].sort((a,b)=>b.created_at.localeCompare(a.created_at))){
      const c=casoActual(q.caso_id),p=data.perfiles.find(p=>p.id===(c?.perfil_id||q.perfil_id));
      const key=q.caso_id?JSON.stringify([q.canal_id,'caso',q.caso_id]):[p?.id||'',q.propiedad_id||c?.propiedad_id||'',q.canal_id||''].join(':');
      const g=groups.get(key)||{c,label:[p?.nombre||c?.nombre,(c?.propiedad)||q.propiedad||c?.propiedad].filter(Boolean).join(' · ')||'Consulta general',items:[]};
      g.items.push(q);groups.set(key,g);
    }
    const cabecera=g=>g.c
      ?'<div class="sp-hilo-ref"><h2>'+esc(g.label)+'<small>'+esc(diaConsulta(g.c)?'Consulta del '+diaConsulta(g.c):'')+'</small></h2>'+abrirConsulta(g.c)+'</div>'
      :'<h2>'+esc(g.label)+'</h2>';
    return [...groups.values()].map(g=>`<section class="pa-communication-group pa-card">${cabecera(g)}${g.items.map(q=>`<article class="pa-communication-item">${filaBandeja(q)}<header class="neo-old"><span>${esc(estadoSolicitud(q))}</span></header><div class="pa-message"><div class="pa-message-meta"><b class="pa-author">${textoAgencia('Vos',identidadCanal(data,q.canal_id).nombre)}</b><time>${date(q.created_at)}</time></div><p>${esc(q.detalle)}</p></div>${q.respuesta?`<div class="pa-message ${q.autor_respuesta==='Inmobiliaria'?'':'is-sur'}"><div class="pa-message-meta"><b class="pa-author ${q.autor_respuesta==='Inmobiliaria'?'':'is-sur'}">${q.autor_respuesta==='Inmobiliaria'?textoAgencia('Vos',identidadCanal(data,q.canal_id).nombre):'Sur Patagonian'}</b><time>${date(q.respondido_at||q.updated_at)}</time>${q.autor_respuesta==='Sur Patagonian'?insigniaSur('sp-picos-firma'):''}</div><p>${esc(q.respuesta)}</p>${driveLink(q.respuesta)}<button type="button" class="pa-text-link" data-regreso-hilo>← ${regresoPedido(q)}</button></div>`:''}${q.fecha_confirmada?'<p class="pa-visit-date">'+(visitaCancelada(q)?'Fecha anterior · ':'Visita · ')+date(q.fecha_confirmada)+'</p>':''}${q.estado==='enviado'?'<details class="pa-inline-more"><summary>Opciones</summary>'+button('cancelar_pedido','Cancelar solicitud',q.id)+'</details>':''}</article>`).join('')}</section>`).join('')||'<p class="pa-empty">No hay pedidos en esta vista.</p>';
  }
  function actorHistory(p,propertyId,selectedCases){
    const cases=(selectedCases||profileCases(p)).filter(c=>c.perfil_id===p.id&&(!propertyId||c.propiedad_id===propertyId)),ids=new Set(cases.map(c=>c.id));
    const rows=timelineEvents().filter(e=>ids.has(e.caso_id)||!propertyId&&e.perfil_id===p.id&&!e.caso_id).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id));
    const surActions=new Set(['aprobar','rechazar','corregir','contacto_validacion','responder','coordinar','realizar','declinar','estado_crm']);
    return `<ol class="pa-actor-history">${rows.map(e=>{const d=e.detalle||{},c=cases.find(c=>c.id===e.caso_id),sur=e.autor?e.autor==='Sur Patagonian':surActions.has(e.accion),icon=e.accion==='estado_crm'?'↗':e.accion.includes('nota')?'✎':e.accion.includes('tarea')?'✓':['pedido','responder'].includes(e.accion)?'↔':['coordinar','realizar'].includes(e.accion)?'◷':'•';return `<li><div class="pa-history-meta"><b class="pa-author ${sur?'is-sur':''}">${sur?'Sur Patagonian':'Inmobiliaria'}</b><time>${date(e.created_at)}</time>${c?'<span>'+esc(c.propiedad)+'</span>':''}</div><strong><span aria-hidden="true">${icon}</span> ${esc(e.accion==='estado_crm'?'CRM · '+crmLabel(e.estado_nuevo):eventLabels[e.accion]||'Registro')}</strong><p>${esc(e.accion==='estado_crm'?'':(e.accion==='mostrar_propiedad'?(d.propiedad_titulo+' · Mostrada el '+date(d.fecha)+' · '+d.texto):d.texto)||d.resultado||d.respuesta||d.motivo||d.mensaje||d.detalle||d.titulo||d.busqueda||'')}</p>${e.accion==='aprobar'&&c?`<div class="pa-transfer">Traspaso a Sur · ${esc(c.propiedad)} · validado el ${shortDate(e.created_at)}</div>`:''}</li>`;}).join('')||'<li class="pa-empty">Sin registros.</li>'}</ol>`;
  }
  function lastCaseText(c){const e=timelineEvents().filter(e=>e.caso_id===c.id).at(-1);return e?(e.accion==='estado_crm'?'CRM · '+crmLabel(e.estado_nuevo):e.accion==='seguimiento'?shortText(e.detalle?.motivo||({activo:'Retomó el seguimiento',pausa:'Pausó el seguimiento',finalizado:'Finalizó el seguimiento'})[e.detalle?.seguimiento]||'Seguimiento actualizado',65):eventLabels[e.accion]||'Registro')+' · '+shortDate(e.created_at):'';}
  function clientDetail(){
    const p=data.perfiles.find(p=>p.id===detailProfile);if(!p)return '<p class="pa-empty">Cliente no disponible.</p>';
    const cases=profileCases(p),items=profilePending(p),candidate=cases.filter(c=>['borrador','corregir'].includes(c.estado)&&c.seguimiento!=='finalizado');
    return `<button class="pa-text-link" data-action="clients_back">← Leads</button><div class="pa-detail-head"><div><h1>${esc(p.nombre)}</h1><p>${esc([p.telefono,p.email].filter(Boolean).join(' · '))}</p><small>Cliente tuyo desde ${shortDate(p.created_at)}</small></div><strong>${clientPhase(cases)==='Rechazadas'?'Rechazada':clientPhase(cases)}</strong></div>${clientAlerts([p])}<div class="pa-actions pa-client-primary">${candidate.length?button('derive_profile','Derivar a Sur',p.id,true):'<button class="pa-button" disabled>Derivar a Sur</button>'}${button('nota_perfil','Nota',p.id)}${button('pedido_perfil','Pedir a Sur',p.id)}</div>${p.busqueda?'<p class="pa-search-brief">'+esc(p.busqueda)+'</p>':''}<div class="pa-section-title"><h2>Propiedades que le interesaron</h2></div>${evolution({profile:p.id})}<section class="pa-next-card"><h2>Cómo sigue</h2><div class="pa-client-next-actions">${items.map(i=>pendingHTML(i)).join('')}<div class="pa-actions">${button('tarea_perfil','Agregar próximo paso',p.id)}${cases.map(c=>button('seguimiento','Seguimiento · '+esc(c.propiedad),c.id)).join('')}</div></div></section><div class="pa-section-title"><h2>Historial</h2></div>${actorHistory(p)}<details class="pa-context-communication"><summary>Mensajería con Sur de este cliente · ${relatedRequests(p).length}</summary>${communicationList(relatedRequests(p))}</details><details class="pa-inline-more"><summary>Datos del cliente</summary>${button('perfil_editar','Editar contacto y búsqueda',p.id)}</details>`;
  }
  const cartera=()=>carteraAsignada(data,puntosActuales(),channelConsultations);
  const puntoCasa=p=>p&&puntosActuales().find(r=>r.compartir&&r.ficha===p.id&&r.canal_id===p.canal_id&&r.propiedad_id===p.propiedad_id&&r.codigo===p.codigo);
  const volverListado='<button class="pa-text-link" data-action="properties_back">← Propiedades y desarrollos</button>';
  const volverFicha='<button class="pa-text-link" data-action="volver_ficha">← Volver a la ficha</button>';
  const textoCasa=p=>p.titulo+' · '+(p.ciudad||'Patagonia')+'\n'+(p.precio!=null?pd.precioComercial(p)+'\n':'')+'Propiedad de Sur Patagonian. Consultanos para ampliar información.';

  // Releer la relación y el destino antes de entregar material, incluso en pestañas antiguas.
  async function comprobarAsignacion(r){
    const casa=r.tipo==='Propiedad';
    const [vigente,filas]=await Promise.all([window.panelActivoCanal.referenciaVigente(r),api.read(casa?'catalogo':'canales')]);
    const canal=!casa&&filas.find(c=>c.id===r.canal_id&&c.totales_historicos!==null);
    const asignado=casa?filas.find(p=>p.id===r.ficha&&p.canal_id===r.canal_id&&p.referencia_id===r.id&&p.propiedad_id===r.propiedad_id&&p.codigo===r.codigo)
      :r.tipo==='Desarrollo'?canal?.proyectos_canal?.find(d=>d.referencia_id===r.id&&d.directo===true):canal;
    return {vigente,asignado};
  }
  let sesionCerrada=false;
  const descargarPunto=crearDescargaQR({
    enSesion:()=>ready&&!sesionCerrada,
    actuales:puntosActuales,
    verificar:async r=>{
      const {vigente,asignado}=await comprobarAsignacion(r);
      return Boolean(vigente&&asignado);
    },
    descargar:(r,autorizar)=>window.panelActivoCanal.descargarQR(r,autorizar),
    avisar:notify
  });
  async function verificarSalida(r,control,texto=false){
    if(!r?.compartir||!ready||!control?.isConnected)return false;
    const casa=r.tipo==='Propiedad';
    try{
      const {vigente,asignado}=await comprobarAsignacion(r);
      if(!control.isConnected)return false;
      if(texto&&asignado&&(casa?!mismaOferta(data.catalogo.find(p=>p.id===r.ficha),asignado):r.nombre!==asignado.nombre)){
        const aviso='Cambió la información comercial. Actualizá la ficha y revisá el texto antes de copiar.';
        notify(aviso);
        const estado=$('[data-tool-result],.pa-form-error',control);
        if(estado)estado.textContent=aviso;
        return false;
      }
      if(vigente&&asignado&&puntosActuales().some(x=>x.id===r.id&&x.codigo===r.codigo&&x.destino===r.destino&&x.compartir))return true;
      notify('Cambió la asignación. Actualizá la cartera antes de compartir.');
    }catch{notify('No se pudo verificar el enlace. Volvé a intentar.');}
    return false;
  }
  function compartirFicha(grupo,r){
    if(!r)return `<section class="pa-compartir"><div>${grupo.conflicto?'Sur debe revisar la asignación antes de compartir.':'Sin enlace directo vigente para esta ficha.'}</div></section>`;
    const canal=data.canales.find(c=>c.id===r.canal_id)?.nombre||name;
    const desarrollo=r.tipo==='Desarrollo';
    return `<section class="pa-compartir" data-punto="${esc(r.id)}">
      <div class="pa-compartir-info"><h2>${desarrollo?'Enlace y QR del desarrollo':'Enlace y QR de la propiedad'} · ${esc(canal)}</h2>
        <p class="pa-enlace">${esc(enlaceDigital(r.codigo))}</p>
        <div class="pa-publicar-acciones">${button('copiar_punto','Copiar enlace',r.id,true)}
          <button type="button" class="pa-button" data-action="bajar_punto" data-id="${esc(r.id)}" disabled>Descargar QR</button>
          ${desarrollo?button('texto_desarrollo','Texto para publicar',r.id):button('herramienta','Texto para publicar','texto:'+r.ficha)}
          ${button('actividad_punto','Ver en Mi canal',r.id)}
        </div>
        ${desarrollo?`<form data-tool-form="texto" hidden data-ref="${esc(r.id)}">${area('Texto para publicar','texto',grupo.nombre)}<button type="submit" class="pa-button">Copiar texto y enlace</button><p role="status" data-tool-result></p></form>`:''}
        <p role="status" data-estado-material></p>
      </div><canvas id="paFichaQR" width="144" height="144" role="img" aria-label="QR de ${esc(r.nombre)} · ${esc(r.codigo)}"></canvas>
    </section>`;
  }
  async function prepararFicha(){
    const canvas=$('#paFichaQR');
    if(!canvas)return;
    const zona=canvas.closest('[data-punto]');
    const r=puntosActuales().find(x=>x.id===zona.dataset.punto&&x.compartir);
    if(!r)return;
    try{
      await window.panelActivoCanal.prepararQR(r.id,r.codigo,canvas);
      if(canvas.isConnected)$('[data-action="bajar_punto"]',zona).disabled=false;
    }catch{
      canvas.hidden=true;
      if(canvas.isConnected)$('[data-estado-material]',zona).textContent='No se pudo preparar el QR. Podés copiar el enlace.';
    }
  }

  const filaDigital=q=>`<li><strong>${esc(q.nombre||'Consulta digital')}</strong> · ${esc(date(q.fecha||q.created_at))}<p>La atiende Sur · ${esc(crmLabel(q.estado))}</p></li>`;
  // La ficha y la cotización aplican la misma asignación y las mismas zonas de venta.
  async function leerUnidad(l){
    const [vigentes,proyecto,fila,{projectSaleInventory}]=await Promise.all([
      api.read('lotes_asignados',l.canal_id),
      client.from('proyectos_publicos_v1').select('id,slug,tema').eq('id',l.proyecto_id).eq('slug',l.proyecto_slug).eq('estado','activo').maybeSingle(),
      client.from('lotes').select('id,proyecto_id,estado,superficie_m2,precio_usd,frente_agua').eq('id',l.id).eq('proyecto_id',l.proyecto_id).maybeSingle(),
      import('./zonas-venta.mjs')
    ]);
    if(proyecto.error||fila.error)throw Error('Inventario');
    return loteDeCartera(l,vigentes,proyecto.data,fila.data,projectSaleInventory);
  }
  async function verUnidad(id,origen){
    const d=cartera().desarrollos.find(x=>x.key===detailDevelopment),l=d?.lotes.find(u=>u.id===id);
    if(!l||!l.proyecto_id||!l.proyecto_slug)return notify('Actualizá los lotes disponibles.');
    show(nombreUnidad(l),'<div data-ficha-unidad role="status">Verificando disponibilidad…</div>');
    const host=$('[data-ficha-unidad]',modal);
    const actual=()=>modal.open&&host.isConnected&&origen.isConnected&&detailDevelopment===d.key;
    try{
      const [ficha,{appendLotInformation}]=await Promise.all([leerUnidad(l),import('./ficha-lote-recorrido.mjs')]);
      if(!actual())return;
      if(!ficha){host.textContent='La disponibilidad cambió. Volvé a actualizar la cartera.';return;}
      host.textContent='';
      const proyectoLabel=document.createElement('strong');proyectoLabel.textContent=d.nombre;host.append(proyectoLabel);
      appendLotInformation(host,ficha,{});
      if(d.punto?.compartir)host.insertAdjacentHTML('beforeend',button('cotizar_lote','Cotizar lote',id));
      const casos=d.casos.filter(c=>c.lote_id===id);
      if(casos.length)host.insertAdjacentHTML('beforeend','<h3>Consultas en Leads</h3>'+interesadosDesarrollo({...d,casos},data));
      const web=d.digitales.filter(q=>q.lote_id===id);
      if(web.length)host.insertAdjacentHTML('beforeend','<h3>Consultas digitales</h3><ol class="pa-actor-history">'+web.map(filaDigital).join('')+'</ol>');
      if(d.punto)host.insertAdjacentHTML('beforeend','<div class="pa-publicar-acciones" data-pa-action data-pd-share><p>Se comparte el código del desarrollo.</p><canvas hidden id="paLoteQR"></canvas>'+button('copiar_punto','Copiar enlace',d.punto.id)+button('bajar_punto','Descargar QR',d.punto.id)+'</div>');
    }catch{if(actual())host.textContent='No se pudo verificar la ficha del lote. Volvé a intentarlo.';}
  }
  // La cartera y las tres vistas de la ficha conservan los mismos permisos
  // y las mismas acciones que el resto del panel.
  // La ficha conserva su período al volver de Leads. Abrir otro inmueble crea uno nuevo.
  let seleccion=inicioFicha(),graficoFicha=null,fichaVisible=null,focoListado=null,focoFicha=null;
  const periodoActivo=()=>view==='propiedades'?seleccion.recorrido:calendarioGeneral;
  function irAFecha(fecha){
    const periodo=periodoActivo();
    periodo.fecha=fecha;
    if(periodo===calendarioGeneral)calendarDay=fecha;
    journeyScrollDay='';
  }
  const mensajesFicha=new Map();
  // Una sola actualización por cambio de pestaña. Los filtros de lote y
  // fecha no vuelven a solicitar el inventario ni reconstruyen los campos.
  function filtrarLotes(){
    const nombres=new Map(fichaVisible.lotes.map(u=>[u.id,u.etiqueta]));
    let visibles=0;
    for(const el of $$('.pd .unit')){
      el.hidden=!pd.buscaUnidad(fichaVisible.terminos+' '+nombres.get(el.dataset.id),seleccion.lotQ);
      if(!el.hidden)visibles++;
    }
    const aviso=$('.pd [data-sin-unidades]');
    if(aviso)aviso.hidden=visibles>0;
  }
  function dibujarActividad(){
    const pan=$('.pd .digital');
    if(!pan||!fichaVisible)return;
    const diario=$('.diario',pan)?.open??seleccion.diario;
    graficoFicha?.disconnect();
    graficoFicha=pd.montarGrafico(pan,fichaVisible.eventos,seleccion);
    const detalle=$('.diario',pan);
    if(detalle){
      detalle.open=Boolean(diario);
      detalle.ontoggle=()=>{if(detalle.isConnected)seleccion.diario=detalle.open;};
    }
  }
  const claveTexto=r=>JSON.stringify([r.canal_id,r.id,r.codigo,r.propiedad_id||r.slug]);

  function prepararAsignacion(grupo,snapshot){
    const d=!!grupo.lotes;
    const nombre=d?grupo.nombre:grupo.titulo;
    const codigo=grupo.punto;
    const canal=data.canales.length>1?data.canales.find(x=>x.id===grupo.canal_id)?.nombre:'';
    const ciudad=limpiarCampo(d?snapshot.zonas?.get(grupo.slug):grupo.ciudad);
    const tipo=d?'Desarrollo':limpiarCampo(grupo.tipo);
    const actividad=d?grupo:actividadPropiedad(grupo,data,channelConsultations);
    const {casos,digitales}=actividad;
    const lotes=grupo.lotes?.map(l=>({...l,etiqueta:nombreUnidad(l)})).sort((a,b)=>a.etiqueta.localeCompare(b.etiqueta,'es',{numeric:true}));
    const etiqueta=c=>lotes?.find(l=>l.id===c.lote_id)?.etiqueta||
      (c.lote_id?rotuloComercialTerrazas(c.lote_id)||(!c.origen&&c.lote_numero?nombreUnidad(c):'Lote fuera de la oferta'):'');
    const filas=casos.map(c=>pd.filaCartera(c,false,data.perfiles.find(x=>x.id===c.perfil_id&&x.canal_id===c.canal_id)?.nombre||c.nombre,etiqueta(c),phaseLabel(c)))
      .concat(digitales.map(c=>pd.filaCartera(c,true,c.nombre,etiqueta(c),crmLabel(c.estado))))
      .sort((a,b)=>b.tiempo.localeCompare(a.tiempo));
    const rotulo=d?'':rotuloCartera(grupo,actividad);
    const eventos=pd.actividadDigital(codigo,snapshot.entradas.get(codigo?.codigo)||[],snapshot.web.get(codigo?.codigo)||[]);
    const entries=eventos.filter(x=>x[2]==='e').length;
    const price=pd.precioComercial(grupo);
    return {...grupo,lotes,canal,casos,digitales,filas,rotulo,ciudad,tipo,price,name:nombre,count:filas.length,
      totales:rotulo.startsWith('Actualizá')?null:grupo.totales_cartera,
      eventos,entries,via:eventos.length-entries,terminos:[nombre,ciudad,tipo].join(' ')};
  }

  function historialPropiedad(p,actividad){
    const perfiles=new Set(actividad.casos.map(c=>c.perfil_id));
    const manual=data.perfiles.filter(x=>x.canal_id===p.canal_id&&perfiles.has(x.id))
      .map(x=>'<h3>'+button('perfil',esc(x.nombre),x.id)+'</h3>'+actorHistory(x,p.propiedad_id,actividad.casos)).join('');
    const digital=actividad.digitales.map(filaDigital).join('');
    const pedidos=seleccion.source||seleccion.cohort?[]:propertyRequests(p);
    const generales=pedidos.length?'<h3>Pedidos y respuestas de esta propiedad</h3>'+requestList(pedidos):'';
    const historial=manual+(digital?'<h3>Consultas digitales</h3><ol class="pa-actor-history">'+digital+'</ol>':'')+generales;
    if(!actividad.elegidas.length&&!generales)return '';
    const recorrido=actividad.elegidas.length?evolution({property:p.propiedad_id,canal:p.canal_id,actividad}):'';
    return recorrido+
      '<details class="pa-context-communication"><summary>Historial de esta propiedad</summary>'+(historial||'<p>Sin registros.</p>')+'</details>';
  }

  let desmontarFicha=null;
  function fichaComercial(p){
    const r=p.punto;
    fichaVisible=p;
    const marca=data.marca.find(m=>m.id===p.canal_id);
    const agencia=marca?.nombre||data.canales.find(c=>c.id===p.canal_id)?.nombre||name;
    const g=gruposFicha(p).find(g=>g.key===seleccion.grupo);
    const filtrada=g?{...p,filas:g.filas,count:g.filas.length,rotulo:g.filas.length+(g.filas.length===1?' consulta':' consultas'),
      casos:p.casos.filter(c=>g.filas.some(r=>!r.web&&r.id===c.id)),
      digitales:p.digitales.filter(c=>g.filas.some(r=>r.web&&r.id===c.id))}:p;
    const actividad=pd.seleccionConsultas(filtrada,seleccion);
    const cabecera=g?'<div class="spread"><h3>'+esc([g.nombre,g.detalle].filter(Boolean).join(' · '))+'</h3>'+pd.btn('todas','Ver todas')+'</div>':'';
    return `<div class="pd detail trackView">
       ${pd.firmaCartera(agencia,marca?.logo)}
       ${pd.control('properties_back','',pd.icon('back')+'Volver a Propiedades y desarrollos','back')}
       ${fichaVenta(p,agencia,nombreCanalExtra(data,p.canal_id),!r?.compartir?compartirFicha(p,null):'')}
       <section class="pd-interior neo-actividad">
        <div class="spread"><h2>${p.lotes?'Rendimiento del desarrollo':'Actividad digital de la propiedad'}</h2>
        ${r?pd.control('actividad_punto',r.id,pd.icon('chart')+'Ver en Mi canal'+pd.icon('right'),'under'):''}</div>
        ${pd.panelDigital(p,seleccion)}
       </section>
       <section id="neoConsultas" class="pd-interior" tabindex="-1">
        <h2>Consultas sobre ${p.lotes?'el desarrollo':'la propiedad'}</h2>
        ${cabecera}${pd.consultasFicha(filtrada,seleccion,actividad)}
       </section>
      </div>${!p.lotes?historialPropiedad(p,actividad):''}`;
  }
  function abrirGrupo(grupo){
    seleccion.grupo=grupo;seleccion.source='';seleccion.cohort='';seleccion.tab='cases';
    render();
    const lista=$('#neoConsultas');
    lista?.focus({preventScroll:true});lista?.scrollIntoView({block:'start'});
  }
  function fotosFicha(imagenes,n=0,publicar=false){
    const p=fichaVisible,r=p.punto;
    const texto=r?(mensajesFicha.get(claveTexto(r))??(p.lotes?p.nombre:textoCasa(p))):'';
    const galeria=imagenes.length?`<div class="neoFotos">
      <img alt="Foto de ${esc(p.name)}">
      <div><button type="button" class="pa-button" data-anterior aria-label="Foto anterior">←</button><span aria-live="polite"></span>
      <button type="button" class="pa-button" data-proxima aria-label="Foto siguiente">→</button>
      <button type="button" class="pa-button" data-bajar-foto>Descargar foto</button></div></div>`:'';
    show(publicar?'Preparar para Instagram':p.name,galeria+(publicar?
      '<label>Texto para publicar<textarea name="texto" rows="5" maxlength="4000">'+esc(texto)+'</textarea></label><p role="status" data-tool-result></p>':''));
    const form=$('form',modal);
    if(publicar){
      form.dataset.toolForm='texto';form.dataset.ref=r.id;
      $('footer',form).insertAdjacentHTML('beforeend','<button class="pa-primary" type="submit">Copiar texto y enlace</button>');
      form.onsubmit=submitTool;
      $('textarea',form).oninput=e=>mensajesFicha.set(claveTexto(r),e.target.value);
    }
    if(!imagenes.length)return;
    const img=$('.neoFotos img',form);
    function actualizar(i){
      n=(i+imagenes.length)%imagenes.length;
      img.src=imagenes[n];
      $('.neoFotos span',form).textContent=(n+1)+' / '+imagenes.length;
    }
    actualizar(n);
    $('[data-anterior]',form).onclick=()=>actualizar(n-1);
    $('[data-proxima]',form).onclick=()=>actualizar(n+1);
    $('[data-bajar-foto]',form).onclick=async e=>{
      const url=img.src,b=e.currentTarget,pos=n+1;
      b.disabled=true;
      try{
        if(!await verificarSalida(r,form))return;
        const resp=await fetch(url,{credentials:'omit'});
        const archivo=await resp.blob();
        if(!resp.ok||!/^image\/(jpeg|png|webp|avif)$/i.test(archivo.type))throw Error();
        if(!form.isConnected||!modal.open)return;
        const a=document.createElement('a');a.href=URL.createObjectURL(archivo);
        a.download=p.name+'-'+pos+'.'+archivo.type.split('/')[1];a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      }catch{
        if(form.isConnected)$('.pa-form-error',form).innerHTML='<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Abrir foto para guardar</a>';
      }finally{b.disabled=false}
    };
  }
  async function prepararPost(b,imagenes){
    const p=fichaVisible;
    try{
      if(p.lotes){
        const ficha=await leerProyecto('desarrollo-'+p.punto.id);
        if(!ficha)throw Error();
        imagenes=ficha.imagenes;
      }
      if(b.isConnected&&p===fichaVisible)fotosFicha(imagenes,0,true);
    }catch{notify('No se pudieron verificar los materiales. Actualizá la ficha.')}
  }
  async function compartirActual(b){
    const p=fichaVisible,r=p.punto;
    if(!await verificarSalida(r,b)||p!==fichaVisible)return;
    const url=enlaceDigital(r.codigo);
    show('Compartir','<div class="neoCompartir"><h3>'+esc(p.name)+'</h3><canvas width="240" height="240" role="img" aria-label="Código QR"></canvas>'+
      '<label>Enlace de '+esc(data.canales.find(c=>c.id===p.canal_id)?.nombre||name)+'<input readonly value="'+esc(url)+'"></label><div>'+
      '<button class="pa-button" type="button" data-copiar>Copiar enlace</button><button class="pa-button" type="button" data-qr>Descargar QR</button>'+
      (navigator.share?'<button class="pa-button" type="button" data-nativo>Compartir enlace</button>':'')+'</div><p role="status"></p></div>');
    const zona=$('.neoCompartir',modal),campo=$('input',zona),aviso=$('p',zona);
    campo.onclick=()=>campo.select();
    $('[data-qr]',zona).onclick=e=>descargarPunto(r,e.currentTarget);
    $('[data-copiar]',zona).onclick=async()=>{
      if(!await verificarSalida(r,zona))return;
      try{await navigator.clipboard.writeText(url);aviso.textContent='Enlace copiado.'}
      catch{campo.select();aviso.textContent='Enlace seleccionado para copiar.'}
    };
    if(navigator.share)$('[data-nativo]',zona).onclick=async()=>{
      if(!await verificarSalida(r,zona))return;
      try{await navigator.share({title:p.name,url})}catch(e){if(e.name!=='AbortError')aviso.textContent='Podés copiar el enlace.'}
    };
    try{await window.panelActivoCanal.prepararQR(r.id,r.codigo,$('canvas',zona))}
    catch{$('canvas',zona).hidden=true;aviso.textContent='No se pudo preparar el QR.'}
  }

  function propertyScreen(){
    if(!ready)return '<p class="pa-empty">Cargando las asignaciones…</p>';
    const {propiedades,desarrollos}=cartera();
    const {visitas,zonas}=window.panelActivoCanal.puntos();
    // El gráfico atribuye una vez cada consulta web al código de ingreso.
    // El historial reúne caso y contacto sin repetirlos, aunque tengan otro destino.
    function porCodigo(filas){
      const indice=new Map();
      for(const fila of filas){
        if(!fila.canal_ref)continue;
        if(!indice.has(fila.canal_ref))indice.set(fila.canal_ref,[]);
        indice.get(fila.canal_ref).push(fila);
      }
      return indice;
    }
    const snapshot={entradas:porCodigo(visitas),zonas,web:porCodigo(channelConsultations)};
    if(detailProperty||detailDevelopment){
      const elegido=detailDevelopment?desarrollos.find(d=>d.key===detailDevelopment):propiedades.find(p=>p.id===detailProperty);
      if(!elegido)return volverListado+'<p class="pa-empty">Esta asignación cambió. Volvé a la cartera para ver las disponibles.</p>';
      return fichaComercial(prepararAsignacion(elegido,snapshot));
    }
    const grupos=[...desarrollos,...propiedades].map(p=>prepararAsignacion(p,snapshot));
    const marca=data.canales.length===1?data.marca.find(m=>m.id===data.canales[0].id):null;
    const agente=data.canales.length===1?marca?.nombre||data.canales[0].nombre:'';
    return '<div id="catalog">'+pd.listadoCartera(grupos,propertyFilters,agente,opcionesPropiedad,coincidePropiedad,marca?.logo)+'</div>';
  }

  // Leer por tandas y volver a validar cada unidad al abrirla. Nunca usar
  // el número de inventario como etiqueta ni consultar lotes sin asignar.
  async function completarUnidades(p){
    const filas=$$('.pd .unit');
    if(!filas.length||!p.proyecto_id||!p.slug)return;
    const vigente=()=>filas[0].isConnected&&p===fichaVisible;
    try{
      const [proyecto,{projectSaleInventory}]=await Promise.all([
        client.from('proyectos_publicos_v1').select('id,slug,tema').eq('id',p.proyecto_id).eq('slug',p.slug).eq('estado','activo').maybeSingle(),
        import('./zonas-venta.mjs')]);
      if(proyecto.error||!proyecto.data||!vigente())return;
      const asignados=new Map(p.lotes.map(l=>[l.id,l]));
      for(let i=0;i<filas.length&&vigente();i+=60){
        const tramo=filas.slice(i,i+60);
        const {data:unidades,error}=await client.from('lotes').select('id,proyecto_id,estado,superficie_m2,precio_usd,frente_agua').eq('proyecto_id',p.proyecto_id).in('id',tramo.map(b=>b.dataset.id));
        if(!vigente()||error)return;
        for(const el of tramo){
          const id=el.dataset.id;
          const l=loteDeCartera(asignados.get(id),p.lotes,proyecto.data,unidades.find(u=>u.id===id),projectSaleInventory);
          const estado=$('[data-disponibilidad]',el);
          if(!l){estado.textContent='Actualizá la cartera';continue;}
          $('[data-superficie]',el).textContent=l.superficie_m2!=null?Number(l.superficie_m2).toLocaleString('es-AR')+' m²':'—';
          $('[data-importe]',el).textContent=l.precio_usd>0?'USD '+Number(l.precio_usd).toLocaleString('es-AR'):'Precio a consultar';
          const n=Number(el.dataset.consultas);
          estado.textContent='Disponible'+(n?' · '+n+(n===1?' consulta':' consultas'):'');
        }
      }
    }catch{ /* El botón conserva la consulta individual verificada. */ }
  }

  function restaurarAccion(ref){
    if(!ref)return;
    const el=$$('#paWork [data-action]').find(b=>b.dataset.action===ref.action&&b.dataset.id===ref.id&&b.dataset.pdTab===ref.pdTab);
    el?.focus({preventScroll:true});
  }
  function accionCartera(b){
    const [op,k]=b.dataset.pd.split(':');
    if(op==='meaning')return show('Cómo se cuentan las consultas','<p>El total del inmueble reúne consultas manuales y digitales sobre ese inmueble.</p><p>Por tu QR y enlace se cuentan los ingresos y las consultas que generó el código, incluso si la persona preguntó por otro inmueble. Una persona puede ingresar más de una vez.</p>');
    if(op==='refresh'){b.disabled=true;refresh().finally(()=>{b.disabled=false;});return;}
    if(op==='serie'&&fichaVisible){
      seleccion.oculta=seleccion.oculta===k?'':k;
      dibujarActividad();
      $('.pd [data-pd="serie:'+k+'"]')?.focus({preventScroll:true});return;
    }
    if(op==='unfold')propertyFilters.expanded=!propertyFilters.expanded;
    if(op==='clear')propertyFilters=filtrosIniciales();
    if(op==='next'||op==='prev')propertyFilters.page=Math.max(0,propertyFilters.page+(op==='next'?1:-1));
    if(op==='todas')return abrirGrupo('');
    if(op==='tab')seleccion.tab=k;
    if(op==='cohort'){
      elegirMesIngreso(seleccion,k);
      journeyScrollDay='';
    }

    if(op==='ampliar')seleccion.period='all';
    render();
    const siguiente=$$('.pd [data-pd]').find(x=>x.dataset.pd===b.dataset.pd);
    if(op==='next'||op==='prev'||op==='unfold'){
      const destino=$(op==='unfold'?'#pd-group-0':'#pd-group-1');
      destino?.scrollIntoView({block:'start'});
      $('button.name',destino||document)?.focus({preventScroll:true});
    }else if(op==='clear')$('[data-property-search]')?.focus();
    else siguiente?.focus({preventScroll:true});
  }
  function campoCartera(el){
    const key=el.dataset.pdField;
    if(['tipo','ciudad','sort'].includes(key)){propertyFilters[key]=el.value;propertyFilters.page=0;}
    else if(['period','from','to','source','lotQ'].includes(key)){
      if(key==='period'&&el.value==='own'){
        const {a,b}=pd.periodoDigital(fichaVisible.eventos,seleccion);
        seleccion.from=a;seleccion.to=b;
      }
      seleccion[key]=el.value;
      if(key==='lotQ'){filtrarLotes();return;}
      if(key==='from'||key==='to'){dibujarActividad();return;}
    }else return;
    const at=el.selectionStart;
    render();
    const nuevo=$('[data-pd-field="'+key+'"]');
    nuevo?.focus({preventScroll:true});
    if(at!=null)nuevo?.setSelectionRange(at,at);
  }

  function filtrarAgenda(b){
    if(!b)return;
     const group=b.closest('.neo-turnos'),list=group.nextElementSibling;
     turnoAgenda=b.dataset.neoTurno;
     const turno=turnoAgenda;
     for(const node of group.querySelectorAll('button'))node.setAttribute('aria-pressed',String(node===b));
     list.dataset.turno=turno;
     let total=0;
     for(const section of list.querySelectorAll('.neo-dia')){
       const num=Array.from(section.querySelectorAll('[data-neo-actor]')).filter(row=>turno==='todos'||row.dataset.neoActor===turno).length;
       section.classList.toggle('neo-ninguna',!num&&turno!=='todos');
       section.querySelector('.neo-qty').textContent=num;
       total+=num;
     }
     list.querySelector('.neo-vacia').hidden=!!total||turno==='todos';
  }
  function agendaDia(day,n){
    const fecha=new Date(day+'T12:00:00-03:00');
    const texto=fecha.toLocaleDateString('es-AR',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'America/Argentina/Salta'});
    return `<span class="neo-new">${esc(texto.charAt(0).toUpperCase()+texto.slice(1))}<span class="neo-qty">${n}</span>${day<local(new Date(Date.now())).slice(0,10)?'<span class="neo-atraso">Vencidas</span>':''}</span>`;
  }

  function agendaDetalle(i){
    const vencida=i.actor!=='Sur'&&i.at&&new Date(i.at).getTime()<Date.now();
    const quien=i.actor==='Sur'?(i.at?'A cargo de Sur':'Esperando a Sur'):(vencida?'Vencido, falta registrar el resultado':'A cargo de la inmobiliaria');
    const agencia=identidadCanal(data,i.c?.canal_id||i.p?.canal_id||i.request?.canal_id).nombre;
    const rotulo=(i.label||'').trim().replace(/\s*\n+\s*/g,' · ');
    return `<div class="neo-new"><strong>${esc(rotulo)}</strong><small>${i.context?esc(i.context)+' · ':''}${textoAgencia(quien,i.actor!=='Sur'&&!vencida&&agencia?'A cargo de '+agencia:'')}</small></div>`;
  }
  function agendaHora(i){
    if(i.at)return `<time class="neo-new neo-hora" datetime="${esc(i.at)}">${esc(local(i.at).slice(11,16))}</time>`;
    const dia=t=>Date.parse(local(t).slice(0,10));
    const dias=i.since?Math.max(0,(dia(Date.now())-dia(i.since))/86400000):null;
    return `<time class="neo-new neo-espera">${dias===null?'Sin fecha':dias===0?'Hoy':dias===1?'Ayer':'Hace '+dias+' días'}<small>${esc(fechaBandeja(i.since))}</small></time>`;
  }
  function agendaList(){
    const map=new Map();for(const r of workRows())for(const i of r.items)if(i.kind!=='falta')map.set(i.id,{...i,p:i.context?null:r.p,c:i.context?null:r.c});
    for(const q of data.pedidos.filter(q=>q.estado==='enviado'&&!map.has('pedido:'+q.id)))map.set('pedido:'+q.id,{id:'pedido:'+q.id,kind:'espera',label:q.detalle,actor:'Sur',since:q.created_at,request:q});
    const items=[...map.values()].filter(i=>(!workProperty||(i.c?.propiedad_id||i.request?.propiedad_id)===workProperty)&&[i.label,i.p?.nombre,i.c?.propiedad,i.request?.propiedad].join(' ').toLowerCase().includes(search.toLowerCase()));
    const dated=items.filter(i=>i.at).sort((a,b)=>a.at.localeCompare(b.at)),undated=items.filter(i=>!i.at).sort((a,b)=>(a.since||'').localeCompare(b.since||''));
    function row(i){
      const busqueda=i.p&&!i.c&&esBusquedaDePerfil(i.request,i.p.id)&&i.request.canal_id===i.p.canal_id;
      const tarea=busqueda?{...i,label:i.label.replace(/^Búsqueda de propiedades\s*\n/,'').trim()||i.label}:i;
      const destino=i.c?.propiedad||i.request?.propiedad||(busqueda?'Búsqueda de propiedades':i.p?'General del cliente':'Búsqueda general');
      const abrir=i.c?(abrirConsulta(i.c))
        :busqueda?button('abrir_busqueda','Abrir búsqueda',i.request.id)
        :i.p?button('perfil','Abrir cliente',i.p.id):button('herramienta','Ver pedidos','pedidos');
      return `<div class="pa-agenda-item" data-neo-actor="${i.actor==='Sur'?'sur':'agencia'}">${agendaHora(i)}<time class="neo-old">${i.at?esc(local(i.at).slice(11,16)):i.since?daysSince(i.since)+' d':'Sin fecha'}</time>${pendingHTML(tarea,false,false,Date.now(),true)}<div class="neo-destino"><strong>${esc(i.p?.nombre||'Propiedad / pedido general')}</strong><small>${esc([destino,diaConsulta(i.c)].filter(Boolean).join(' · '))}</small></div>${abrir}</div>`;
    }
    return `<div class="pa-toolbar neo-acciones-agenda">${button('agenda_nuevo','Programar próximo paso')+button('herramienta','Solicitar visita','visitas:')}</div><div class="neo-new neo-turnos" role="group" aria-label="Responsable">${[['todos','Todo',items.length],['agencia',textoAgencia('Inmobiliaria',identidadCanal(data).nombre),items.filter(x=>x.actor!=='Sur').length],['sur','Sur Patagonian',items.filter(x=>x.actor==='Sur').length]].map(([v,l,n])=>`<button type="button" data-neo-turno="${v}" aria-pressed="${v==='todos'}">${l}<span class="neo-qty">${n}</span></button>`).join('')}</div><div class="pa-work-list neo-plazos" data-turno="todos">${[...new Set(dated.map(i=>local(i.at).slice(0,10)))].map(day=>`<section class="neo-dia"><h3 class="pa-agenda-day"><span class="neo-old">${esc(day.split('-').reverse().join('/'))}${day<local(new Date(Date.now())).slice(0,10)?' · Vencidas':''}</span>${agendaDia(day,dated.filter(i=>local(i.at).slice(0,10)===day).length)}</h3>${dated.filter(i=>local(i.at).slice(0,10)===day).map(row).join('')}</section>`).join('')||'<p class="pa-empty">Sin compromisos con fecha. Podés programar el próximo paso.</p>'}<section class="neo-dia"><h3 class="pa-agenda-day"><span class="neo-old">Correcciones y esperas sin plazo · ${undated.length}</span><span class="neo-new">Sin fecha acordada<span class="neo-qty">${undated.length}</span></span></h3>${undated.map(row).join('')||'<p class="pa-empty">Sin esperas abiertas.</p>'}</section><p class="neo-new pa-empty neo-vacia" hidden>No hay pendientes para este responsable.</p></div>`;
  }
  function timelineEvents(){
    const cutoffTime=cutoff?new Date(cutoff+'T23:59:59.999-03:00').getTime():Infinity;
    const migrated=new Set(data.historia.filter(h=>h.entidad==='evento').map(h=>h.datos.id));
    const originals=new Map(data.eventos.map(e=>[e.id,e]));
    return [...data.historia.filter(h=>h.entidad==='evento').map(h=>({...h,...h.datos,...originals.get(h.datos.id)})),...data.eventos.filter(e=>!migrated.has(e.id)),...data.crm_historia]
      .filter(e=>new Date(e.created_at).getTime()<=cutoffTime).sort((a,b)=>a.created_at.localeCompare(b.created_at));
  }
  function calendarEntries(source,events){
    return calendarItems(source,events,!!cutoff);
  }
  function filteredEntries(source,events){return calendarEntries(source,events).filter(e=>(!calendarPerson||e.profileId===calendarPerson)&&(!calendarProperty||e.propertyId===calendarProperty)&&(!calendarClass||e.kind===calendarClass));}
  function calendarEntry(e){
    const cohort=monthColor(local(e.origin).slice(0,7));
    return '<button type="button" class="pa-calendar-entry '+(e.kind==='compromiso'?'is-planned':'')+'" style="--cohort:'+cohort+'" data-calendar-item="'+esc(e.id)+'" aria-label="'+esc(date(e.at)+' · '+e.name+' · '+e.property+' · '+e.label)+'"><span>'+esc(e.kind==='compromiso'?'◷ '+e.tag:'✓ Registrado')+' · '+esc(local(e.at).slice(11,16))+'</span><strong>'+esc(e.name)+'</strong><small>'+esc(e.property)+'</small><b>'+esc(e.label)+'</b></button>';
  }
  const dayTime=day=>new Date(day+'T00:00:00-03:00').getTime();
  const recordDate=v=>shortDate(v)+' · '+local(v).slice(11,16);
  function evolution(context={}){
    const {modo:calendarMode,fecha:calendarAnchor}=periodoActivo();
    const contextual=!!(context.profile||context.property);
    const until=cutoff?new Date(cutoff+'T23:59:59.999-03:00').getTime():Date.now();
    const source=cutoff?{...data,...atDate(data.historia,until,data.crm_historia),historia:data.historia.filter(h=>new Date(h.created_at).getTime()<=until),crm_historia:data.crm_historia.filter(h=>new Date(h.created_at).getTime()<=until)}:data;
    const events=timelineEvents(),facts=calendarItems(source,events,true),day=cutoff||local(new Date()).slice(0,10);
    journeyItems=new Map(facts.map(e=>[e.id,e]));
    const elegidos=context.actividad&&new Set(context.actividad.casos.map(c=>c.id));
    const seleccionados=elegidos?source.casos.filter(c=>elegidos.has(c.id)):source.casos;
    const rows=source.perfiles.flatMap(p=>{
      const cases=seleccionados.filter(c=>c.perfil_id===p.id);
      if(context.actividad&&!cases.length)return [];
      const general=!cases.length||source.tareas.some(t=>t.perfil_id===p.id&&!t.caso_id)||source.pedidos.some(q=>q.perfil_id===p.id&&!q.caso_id)||events.some(e=>e.perfil_id===p.id&&!e.caso_id&&['nota_perfil','nota_compartida_perfil'].includes(e.accion));
      return [...cases.map(c=>({c,p})),...(general?[{p,c:null}]:[])].map(r=>({...r,id:r.c?.id||p.id,origin:r.c?.created_at||p.created_at,items:pendingItems(r.c,p,source),tracks:journeyTracks(source,r.c,p,until),facts:facts.filter(e=>r.c?e.caseId===r.c.id:e.profileId===p.id&&!e.caseId)}));
    });
    // Pedidos de propiedad o generales conservan su contexto, sin adjudicarlos a un cliente.
    // Los pedidos propios del inmueble se consultan en su historial y en Material.
    const orphan=contextual?[]:source.pedidos.filter(q=>!q.caso_id&&!q.perfil_id&&!q.propiedad_id);
    for(const key of new Set(orphan.map(q=>q.canal_id+':'+(q.propiedad_id||'general')))){
      const requests=orphan.filter(q=>q.canal_id+':'+(q.propiedad_id||'general')===key),q=requests[0],origin=requests.map(q=>q.created_at).sort()[0],p={id:'propiedad:'+key,nombre:'Pedido de propiedad / general',created_at:origin};
      const items=requests.filter(q=>q.estado==='enviado').map(q=>({id:'pedido:'+q.id,kind:'espera',label:q.detalle,actor:'Sur',since:q.created_at,context:q.propiedad||'Pedido general'}));
      const rf=events.filter(e=>requests.some(q=>q.id===e.pedido_id)).map(e=>({id:'hecho:'+e.id,at:e.created_at,label:eventLabels[e.accion]||e.accion,actor:e.autor,detail:e.detalle?.respuesta||e.detalle?.detalle||e.detalle?.texto||'',name:p.nombre,property:q.propiedad||'Pedido general',kind:'propio'}));
      rf.forEach(e=>journeyItems.set(e.id,e));rows.push({id:p.id,p,c:null,canalId:q.canal_id,property:q.propiedad,propertyId:q.propiedad_id,origin,items,tracks:journeyTracks(source,null,p,until,requests),facts:rf,standalone:true});
    }
    const linked=new Set(source.casos.map(c=>c.contacto_id).filter(Boolean));
    // The channel feed is a current snapshot, not an event history. Omit it at historical cuts.
    if(!cutoff)for(const q of context.actividad?.digitales??channelConsultations.filter(q=>!linked.has(q.id))){
      const p={id:'canal:'+q.id,nombre:q.nombre||'Consulta',created_at:q.fecha||q.created_at};
      rows.push({id:p.id,p,c:null,channel:true,propertyId:q.propiedad_id,sourceLabel:q.origen!=='manual'&&['qr','link'].includes(q.canal_via)?'Canal · '+(q.canal_via==='qr'?'QR':'enlace'):'Consulta de Sur',property:q.propiedad,origin:p.created_at,items:[],facts:[],currentLabel:crmLabel(q.estado),stateColor:CRM_VISUAL_STAGES.find(s=>s[0]===q.estado)?.[2],tracks:{band:[{at:new Date(until).toISOString(),key:'crm:'+q.estado,label:crmLabel(q.estado),known:false}],own:[],waits:[],knownFrom:new Date(until).toISOString()}});
    }
    for(const r of rows.filter(r=>!r.channel)){
      r.closed=r.c&&['Rechazadas','Sin actividad'].includes(clientPhase([r.c]));
      r.currentLabel=r.c?phaseLabel(r.c):r.standalone?'Pedido a Sur':'Notas y tareas del cliente';
      r.since=r.c?stateSince(r.c,r.c.estado==='aprobada'?'estado_crm':r.c.estado==='borrador'?'seguimiento':'estado',source):null;
      r.stateColor=r.c?.estado==='aprobada'?CRM_VISUAL_STAGES.find(s=>s[0]===r.c.estado_crm)?.[2]:'#aeb1b7';
      if(!r.tracks.band.length&&r.c)r.tracks.band.push({at:new Date(until).toISOString(),label:r.currentLabel,known:false});
    }
    const person=context.profile||(!contextual?calendarPerson:''),property=context.property||(!contextual?calendarProperty:'');
    journeyRows=rows.filter(r=>(!context.canal||r.channel||(r.c?.canal_id||r.canalId)===context.canal)&&(!person||r.p.id===person)&&(!property||(r.c?.propiedad_id||r.propertyId||r.property)===property)&&(contextual||((!calendarOrigin||(calendarOrigin==='canal'?r.channel:!r.channel))&&(!phaseFilter||!r.channel&&clientPhase(source.casos.filter(c=>c.perfil_id===r.p.id))===phaseFilter)&&matchesSituation(r,situation,until)&&[r.p.nombre,r.p.email,r.p.telefono,r.p.busqueda,r.c?.propiedad,r.property].join(' ').toLowerCase().includes(search.toLowerCase()))));
    journeyRows.sort((a,b)=>itemRank(a.items[0]||{kind:'fin'},until)[0]-itemRank(b.items[0]||{kind:'fin'},until)[0]||itemRank(a.items[0]||{},until)[1]-itemRank(b.items[0]||{},until)[1]||a.origin.localeCompare(b.origin));
    const properties=[...new Map(rows.filter(r=>r.c?.propiedad_id||r.property).map(r=>[r.c?.propiedad_id||r.propertyId||r.property,r.c?.propiedad||r.property])).entries()];
    const filters=`<div class="pa-recorrido-controls"><div class="pa-bars" role="group" aria-label="Escala temporal">${[['mes','Mes'],['trimestre','Trimestre'],['todo','Todo']].map(([key,title])=>`<button data-calendar-mode="${key}" aria-pressed="${calendarMode===key}" class="${calendarMode===key?'on':''}">${title}</button>`).join('')}</div><input data-search value="${esc(search)}" aria-label="Buscar en el recorrido" placeholder="Buscar cliente o propiedad"><select data-calendar-filter="property" aria-label="Propiedad del recorrido"><option value="">Todas las propiedades</option>${properties.map(([id,title])=>`<option value="${esc(id)}" ${calendarProperty===id?'selected':''}>${esc(title)}</option>`).join('')}</select><select data-calendar-filter="origin" aria-label="Origen de las consultas"><option value="">Todos los orígenes</option><option value="propio" ${calendarOrigin==='propio'?'selected':''}>Cargados por la inmobiliaria</option><option value="canal" ${calendarOrigin==='canal'?'selected':''}>Consultas del canal</option></select>${calendarPerson?'<button class="pa-text-link" data-action="calendar_all">Ver todos los clientes ×</button>':''}<button class="pa-text-link" data-tab="Agenda">Agenda</button></div>`;
    const scaleOnly='<div class="pa-recorrido-controls">'+filters.slice(filters.indexOf('<div class="pa-bars"'),filters.indexOf('<input data-search'))+'</div>';
    const navigation=calendarMode==='todo'?'':`<div class="pa-calendar-nav"><button class="pa-button" data-calendar-move="-1" aria-label="Período anterior">‹</button><button class="pa-button" data-calendar-today>Hoy</button><button class="pa-button" data-calendar-move="1" aria-label="Período siguiente">›</button><label>Ir a fecha<input type="date" data-calendar-jump value="${calendarAnchor}"></label></div>`;
    const width=window.innerWidth<=850?800:Math.max(1150,($('#paWork')?.clientWidth||1200))-408;
    return (contextual?scaleOnly:filters)+navigation+renderRecorrido(journeyRows,{mode:calendarMode,anchor:calendarAnchor,until,cutoff,monthColor,width,title:context.property?'Interesados en esta propiedad':context.profile?'Consultas de este cliente':'Mis consultas',groupClients:!context.profile,collapseClosed:!!context.property})+(contextual?'':`<details class="pa-inline-more"><summary>Consultar otra fecha</summary><label>Corte histórico<input type="date" data-cut value="${esc(cutoff)}" max="${local(new Date()).slice(0,10)}"></label>${cutoff?'<p>Sólo registros conocidos al corte. Las consultas del canal sin historia quedan fuera.</p><button class="pa-button" data-today>Volver a hoy</button>':''}</details>`);
  }
  function journeyPosition(sc){const row=$$('.rr-lane',sc).find(el=>el.offsetTop+el.offsetHeight>sc.scrollTop+54);return row?{id:row.dataset.journeyRow,offset:sc.scrollTop-row.offsetTop}:null;}
  function restoreJourneyPosition(sc,anchor){const row=anchor&&$('[data-journey-row="'+anchor.id+'"]',sc);if(row)sc.scrollTop=row.offsetTop+anchor.offset;}
  function bindJourney(left=null){
    const sc=$('.rr-board');if(!sc)return;
    const visible=window.innerWidth<=850?($('.rr-plot-scroll',sc)?.clientWidth||325):sc.clientWidth-418;
    const initial=periodoActivo().modo==='todo'?0:Math.max(0,Number(sc.dataset.focusX||0)-visible*.65);
    sc.scrollLeft=left??initial;
    const plots=$$('.rr-plot-scroll',sc);
    plots.forEach(plot=>{plot.scrollLeft=left!=null?(mobileJourneyScroll.get(plot.closest('.rr-lane')?.dataset.journeyRow)??left):initial;plot.addEventListener('scroll',()=>{if(window.innerWidth>850)return;plots.forEach(other=>{if(other!==plot&&other.scrollLeft!==plot.scrollLeft)other.scrollLeft=plot.scrollLeft;});},{passive:true});});
    if(left!=null)restoreJourneyPosition(sc,journeyAnchor);
    // No dejar fragmentos de un mes o fecha bajo las columnas fijas.
    const clipAxis=()=>{
      const mobile=window.innerWidth<=850,axes=mobile?$$('.rr-mobile-axis',sc):$$('.rr-axis',sc);
      for(const axis of axes){const frame=(mobile?axis.closest('.rr-plot-scroll'):sc).getBoundingClientRect(),begin=frame.left+(mobile?0:200),end=frame.right-(mobile?0:218);for(const tick of $$('.rr-tick',axis)){const b=tick.getBoundingClientRect();tick.style.visibility=b.left<begin||b.right>end?'hidden':'';}}
    };
    sc.addEventListener('scroll',clipAxis,{passive:true});plots.forEach(p=>p.addEventListener('scroll',clipAxis,{passive:true}));clipAxis();
  }
  function openCalendarItem(id){
    const e=journeyItems.get(id);if(!e)return;
    show(e.name+' · '+e.property,'<p><strong>'+esc(e.label)+'</strong><br>'+date(e.at)+' · '+esc(e.actor)+'</p><p>'+esc(e.detail||'')+'</p><p>'+esc(e.kind==='compromiso'?'Compromiso guardado · no es un hecho realizado.':e.kind==='espera'?(e.end?'Espera terminada el '+date(e.end):'Espera abierta · sin plazo acordado.'):'Hecho según fecha de registro.')+'</p>'+(cutoff?'<p>Corte histórico · sólo lectura.</p>':e.caseId?button('trabajar','Abrir ficha',e.caseId):''));
  }
  const entryKey='sp-panel-entrada-v3:'+uid;
  try {const saved=localStorage.getItem(entryKey);if(views[saved])view=saved;else if(saved==='evolucion')view='cartera';}catch{}
  tab=tabs[view]?.[0]||'';
  const stylesheet=document.createElement('link'); stylesheet.rel='stylesheet'; stylesheet.href='/css/panel-activo.css?v=altas-2812';
  const estilosListos=new Promise(resolve=>{
    stylesheet.onload=()=>resolve(true);
    stylesheet.onerror=()=>resolve(false);
  });
  document.head.append(stylesheet);
  document.body.classList.add('pa-active');
  const nav=document.createElement('aside'); nav.className='pa-sidebar';
  const logo=$('.header-brand img')?.getAttribute('src')||'/assets/logo-surpatagonian-blanco.png';
  nav.innerHTML=`<div class="pa-brand"><img src="${esc(logo)}" alt="Sur Patagonian"><strong>${esc(name)}</strong></div><nav aria-label="Secciones principales">${['cartera','propiedades','canal','agenda','comunicacion','config'].map(k=>`<button data-view="${k}">${views[k][0]}</button>`).join('')}</nav><details class="pa-nav-more"><summary aria-label="Más opciones">⋯</summary><div>${[['herramientas','Material de venta'],['config','Mi perfil'],['guia','Cómo usar el panel']].map(([v,l])=>`<button data-view="${v}">${l}</button>`).join('')}${button('refresh','Actualizar')}<small id="paChannelUpdated" style="color:var(--t3)"></small>${button('logout','Salir')}</div></details>`;
  document.body.append(nav);
  // La navegación fija puede ocupar dos filas o crecer con el tamaño de texto.
  const medirMenu=()=>document.body.style.setProperty('--pa-menu-alto',Math.ceil(nav.getBoundingClientRect().height)+'px');
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(medirMenu).observe(nav);
  medirMenu();
  // En QA la franja puede ocupar dos renglones o incluir el área segura del teléfono.
  const pieQA=$('#sp-staging-badge');
  if(pieQA&&typeof ResizeObserver!=='undefined'){
    const medirPie=()=>document.documentElement.style.setProperty('--pa-alto-aviso-qa',pieQA.offsetHeight+'px');
    new ResizeObserver(medirPie).observe(pieQA,{box:'border-box'});
    medirPie();
  }
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b){
    if(!nav.dataset.ldBound)nav.dataset.elegida=b.dataset.view;
    view=b.dataset.view;detailProfile='';detailProperty='';detailDevelopment='';regresoCartera=false;clientReturn='';calendarPerson='';calendarProperty='';calendarOrigin='';search='';cutoff='';calendarioGeneral.modo='trimestre';nav.querySelector('details').open=false;if(view==='herramientas')tool='';if(view==='config')tool='';tab=tabs[view]?.[0]||'';selectedStage='';selectedConsultation='';requestState='';nav.classList.remove('open');render();resize();window.scrollTo(0,0);
    if(view==='propiedades')retomarPropiedades();
  }else action(e);});
  modal=document.createElement('dialog'); modal.className='pa-dialog'; document.body.append(modal);
  modal.addEventListener('click',e=>{if(e.target.closest('[data-close]'))modal.close();});
  document.addEventListener('click',e=>{if(e.target.closest('#paWork,[data-pa-action]'))action(e);});
  client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==uid){sesionCerrada=true;data={casos:[],tareas:[],pedidos:[],eventos:[],catalogo:[],canales:[],perfiles:[],historia:[],marca:[],crm_historia:[],notas_consulta:[]};modal.close();location.replace('/colaboradores/login.html');}});

  function attach() {
    const main=$('#mainContent');
    [...main.children].forEach(el=>el.dataset.paBlock=classify(el));
    const hero=$('[data-pa-block="hero"]',main);
    if(!hero)return;
    if(!$('#paHeading'))hero.insertAdjacentHTML('afterbegin','<div id="paHeading"></div>');
    if(!$('#paWork'))hero.insertAdjacentHTML('afterend','<section id="paWork" aria-live="polite"></section>');
    $$('[onclick*="abrirDerivar"]').forEach(b=>{b.removeAttribute('onclick');b.textContent='Ir a Leads';b.dataset.action='perfil_crear';b.dataset.paAction='true';});
    window.abrirDerivar=()=>irALeads();
    // Retirar únicamente la acción vieja en este panel QA; servidor también la deniega.
    const legacy=$('[data-pa-block="clientes_anteriores"]');
    if(legacy)legacy.innerHTML=legacy.innerHTML.replace('Oportunidades de comisión vinculadas a tu actividad comercial.','Consultas atribuidas a tu canal.');
    let activity=$('#paDigitalActivity',main);
    if(!activity){activity=document.createElement('details');activity.open=true;activity.id='paDigitalActivity';activity.className='pa-digital pa-card';activity.dataset.paBlock='actividad';activity.innerHTML='<summary>Actividad digital · todos los puntos</summary>';main.append(activity);}
    if(!$('#aporte',main))activity.insertAdjacentHTML('afterend','<section id="aporte" data-pa-block="actividad" class="pa-card" aria-label="Rendimiento de la difusión" hidden></section>');
    const catalog=$('[data-pa-block="propiedades"]',main);if(catalog)$('#paWork').after(catalog);
    activity.ontoggle=resize;
    render();
    restoringView?.();
  }
  function markChannelUpdated(){const el=$('#paChannelUpdated');if(el)el.textContent='Datos del canal actualizados '+new Date().toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Argentina/Salta'});}
  function preserveView(){
    const work=$('#paWork');
    if(work?.dataset.screen)openSections.set(work.dataset.screen,$$('details',work).map(el=>el.open));
    $$('.rr-lane').forEach(el=>mobileJourneyScroll.set(el.dataset.journeyRow,$('.rr-plot-scroll',el)?.scrollLeft||0));
    const sc=$('.rr-board');if(sc)journeyAnchor=journeyPosition(sc);
    restoringJourneyLeft=sc?.scrollLeft??null;
    const legacyOpen=$$('#mainContent > details[id]').map(el=>[el.id,el.open]);
    const foco=document.activeElement;
    const filtrar=foco?.dataset.canalFiltro;
    const boton=foco?.closest('.mc-seguimiento button');
    const izquierda=$('.mc-desplazar')?.scrollLeft;
    const fecha=foco?.matches('#pvEvolDesde,#pvEvolHasta')?foco.id:'';
    const restaurarFoco=()=>{
      if(view!=='canal'||modal.open||document.body.classList.contains('ld-active'))return;
      const carril=$('.mc-desplazar');
      if(carril&&izquierda!=null)carril.scrollLeft=izquierda;
      if(document.activeElement!==document.body&&document.activeElement!==foco)return;
      const control=fecha?document.getElementById(fecha):filtrar?$$('[data-canal-filtro]').find(el=>el.dataset.canalFiltro===filtrar):focoGrafico(boton);
      control?.focus({preventScroll:true});
    };
    const x=window.scrollX,y=window.scrollY;
    restoringView=()=>{for(const [id,open] of legacyOpen){const el=document.getElementById(id);if(el)el.open=open;}restaurarFoco();window.scrollTo({left:x,top:y,behavior:'instant'});};
    return ()=>{restoringView?.();restoringView=null;restoringJourneyLeft=null;};
  }
  let avisoPropiedad;
  function notify(message) {
    const el=$('#paNotice');
    if(!el)return;
    clearTimeout(avisoPropiedad);
    el.textContent=message;
    if(message&&view==='propiedades')avisoPropiedad=setTimeout(()=>{if(el.isConnected)el.textContent='';},5200);
  }
  // Separado de la lectura compartida de Leads y de la composición del PDF.
  async function cotizacionPrivada(canal,accion,datos={}){
    if(sesionCerrada||!qaPanel(client))throw Error('PANEL_NO_AUTORIZADO');
    const {data:resultado,error}=await client.rpc('rpc_panel_cotizacion_qa',{
      p_canal:canal,p_accion:accion,p_datos:{...datos,actor:uid}
    });
    if(sesionCerrada||error||resultado==null)throw Error(error?.message==='PANEL_VERSION_DESACTUALIZADA'?'PANEL_VERSION_CAMBIO':'PANEL_NO_DISPONIBLE');
    return resultado;
  }
  let canalPerfil='';
  function abrirMiPerfil(host){
    montarPerfil(host,{canales:data.canales,marca:data.marca,contactos:contactosPDF,canalActivo:canalPerfil,
      titular:()=>client.rpc("rpc_panel_mi_titular_qa"),cuenta:window.panelActivoCanal?.cuenta?.(),actual:()=>!sesionCerrada&&view==='config',
      elegir:id=>{canalPerfil=id;abrirMiPerfil(host)},
      pdf:async(id,marca,vigente)=>{
        const casa=data.catalogo.find(p=>p.canal_id===id&&puntoCasa(p));
        const d=!casa&&cartera().desarrollos.find(p=>p.canal_id===id&&p.punto?.compartir);
        const p=casa||(d&&await leerProyecto('desarrollo-'+d.punto.id));
        if(!vigente()||!p||!marca?.logo||p.canal_id!==id)throw Error('Ficha no disponible');
        const componer=await prepararVista(p,marca,vigente);
        return {doc:await componer(opcionesPDF(p,null)),titulo:p.titulo||p.nombre};
      }
    });
  }
  let contactosPDF=new Map();
  let vistaFichaPDF=null;
  const contactoPDF=canal=>contactosPDF.get(canal)?.contacto||'';
  const opcionesPDF=(p,previa)=>{
    const opciones=opcionesFichaPDF(p,previa);
    return opciones===previa?opciones:{...opciones,contacto:contactoPDF(p.canal_id)};
  };
  const refresh=createPanelRefresher({
    canRefresh:alVolver=>!document.body.hasAttribute('data-error-panel')&&
      document.visibilityState==='visible'&&!sesionCerrada&&!api.pending()&&
      (alVolver?enPropiedades()&&!editandoFicha():!editing()&&Date.now()-lastInteraction>=120000),
    read:async()=>{
      const recovered=await api.recover();
      const sections=Object.keys(data).filter(s=>s!=='lotes_asignados'), [results,channel]=await Promise.all([Promise.all(sections.map(s=>api.read(s))),ready?window.panelActivoCanal?.read():window.panelActivoCanal?.current()]);
      const snapshot=Object.fromEntries(sections.map((s,i)=>[s,results[i]]));
      const [lotes,contactos]=await Promise.all([
        leerLotesAsignados(api,snapshot.canales),
        Promise.all(snapshot.canales.map(async c=>[c.id,await cotizacionPrivada(c.id,'contacto').catch(()=>null)]))
      ]);
      snapshot.lotes_asignados=lotes;
      return {data:snapshot,channel,recovered,contactos};
    },
    apply:async({data:next,channel,recovered,contactos})=>{
      const x=window.scrollX,y=window.scrollY;
      const previousData=data,previousReady=ready;
      const foco=propertyFocus();
      const contactosPrevios=contactosPDF;
      contactosPDF=new Map(contactos);
      data=next;ready=true;lastUpdated=new Date().toLocaleTimeString('es-AR',{timeZone:'America/Argentina/Salta'});
      try{if(channel)await window.panelActivoCanal.apply(channel);}
      catch(error){contactosPDF=contactosPrevios;data=previousData;ready=previousReady;render({preserveJourney:true});window.scrollTo({left:x,top:y,behavior:'instant'});throw error;}
      render({preserveJourney:true});markChannelUpdated();
      if(foco&&enPropiedades()&&document.activeElement===document.body)foco();
      if(api.pending())notify('Hay una operación sin confirmar. Usá Revisar resultado o reintentá el mismo formulario.');
      else if(recovered)notify(recovered.cancelada?'El intento anterior se cerró sin aplicarse.':'El envío anterior ya estaba guardado; recuperamos su resultado.');
      else notify('');
      // Los details y el desplazamiento del calendario se restauran en render().
      window.scrollTo({left:x,top:y,behavior:'instant'});
    },
    onError:(error,background,alVolver)=>{
      if(alVolver&&enPropiedades()&&!document.hidden){
        notify('No se pudo actualizar. Conservamos los últimos datos. Podés volver a usar Actualizar.');
        return;
      }
      // Un fallo transitorio automático no borra la ficha que se está leyendo.
      if(background)return;
      notify(errorText(error));
    }
  });
  function resize(){requestAnimationFrame(()=>{Object.values(window.Chart?.instances||{}).forEach(c=>{if(c.canvas?.getClientRects().length)c.resize();});});}
  function seccionDeMenu(vista,herramienta){
    if(vista!=='herramientas')return vista;
    return herramienta==='visitas'?'agenda':herramienta==='identidad'?'config':vista;
  }
  function render({preserveJourney=false}={}) {
    printRevision++;
    vistaFichaPDF?.cerrar();vistaFichaPDF=null;
    if(view!=='herramientas'||tool!=='pdf')pdfOptions=null;
    const focoCanal=document.activeElement?.dataset?.canalFiltro;
    const botonCanal=document.activeElement?.closest('.mc-seguimiento button');
    const scrollCanal=$('.mc-desplazar')?.scrollLeft;
    desmontarFicha?.();desmontarFicha=null;
    graficoFicha?.disconnect();graficoFicha=null;fichaVisible=null;
    const previousWork=$('#paWork');if(previousWork?.dataset.screen)openSections.set(previousWork.dataset.screen,$$('details',previousWork).map(el=>el.open));
    observadorMC?.disconnect();
    $$('.rr-lane').forEach(el=>mobileJourneyScroll.set(el.dataset.journeyRow,$('.rr-plot-scroll',el)?.scrollLeft||0));
    const previousJourney=$('.rr-board');if(previousJourney)journeyAnchor=journeyPosition(previousJourney);
    const journeyLeft=(preserveJourney?previousJourney?.scrollLeft:null)??restoringJourneyLeft;
    const main=$('#mainContent'),hero=$('[data-pa-block="hero"]'); if(!hero)return;
    $$('.pa-record').forEach(el=>el.open?expanded.add(el.dataset.record):expanded.delete(el.dataset.record));
    if(forceRecord){expanded.add(forceRecord);forceRecord='';}
    document.body.dataset.paView=view;
    const visible=new Set(['hero']);

    if(view==='canal'&&ready)visible.add('actividad');
    if(view==='comunicacion')visible.add('novedades');
    if(view==='novedades')visible.add('novedades');
    [...main.children].forEach(e=>{if(e.id!=='paWork')e.hidden=!visible.has(e.dataset.paBlock);});
    [...hero.children].forEach(e=>e.hidden=e.id!=='paHeading');
    const detailed=(view==='cartera'&&detailProfile)||(view==='propiedades'&&(detailProperty||detailDevelopment));
    $('#paHeading').innerHTML=detailed||view==='propiedades'||view==='config'?'':`<div class="pa-heading-line">${['canal','agenda','comunicacion'].includes(view)?firmaAgencia(data,views[view][0]):''}<h1>${view==='herramientas'&&tool==='visitas'?'Agenda':view==='herramientas'&&tool==='identidad'?'Mi inmobiliaria':views[view][0]}</h1>${view==='cartera'&&tab==='Situación'?'<button class="pa-button pa-primary" data-pa-action data-action="perfil_crear">Ir a Leads</button>':view==='comunicacion'?'<button class="pa-button pa-primary" data-pa-action data-action="new_request">Nueva solicitud</button>':view==='canal'?'<div class="neo-new neo-saltos">'+(true?'<button type="button" data-hc-grupo="total">Ver clientes</button>':'')+'<button type="button" data-neo-ir=".mc-casos">Ver consultas</button><button type="button" data-neo-ir="#paDigitalActivity">Actividad por fecha</button></div>':''}</div>${views[view][1]?'<p class="pa-section-subtitle">'+esc(views[view][1])+'</p>':''}`;
    const actualMenu=seccionDeMenu(view,tool);
    $$('[data-view]',nav).forEach(b=>{const activo=b.dataset.view===actualMenu;b.classList.toggle('on',activo);b.setAttribute('aria-current',activo?'page':'false');});
    let html='<div id="paNotice" role="status"></div>';
    if(view==='cartera'){
      if(detailProfile)html+=clientDetail();

      else if(tab==='Agenda')html+='<button class="pa-text-link" data-tab="Situación">← Leads</button>'+agendaList();
      else html+=profileList();
    }
    if(regresoCartera&&['canal','herramientas'].includes(view))html+=volverFicha;
    if(regresoCartera&&view==='canal')html+='<p class="pa-section-subtitle">Mi canal usa su propio período. Al volver a la ficha conservás las fechas elegidas.</p>';
    if(view==='herramientas')html+=toolsScreen();
    if(view==='comunicacion')html+=`<div class="pa-tabs">${[['pendientes','Pendientes'],['respondidos','Cerradas'],['todos','Todas']].map(([v,l])=>`<button class="${requestFilter===v?'on':''}" data-request-filter="${v}" aria-pressed="${requestFilter===v}">${l}<span class="neo-new neo-qty" data-pedidos-base="${data.pedidos.filter(q=>enBandeja(q,v)).length}">${data.pedidos.filter(q=>enBandeja(q,v)).length+notasBandeja(v).length}</span></button>`).join('')}</div>`+bandejaNotas(requestFilter)+communicationList(data.pedidos.filter(q=>enBandeja(q,requestFilter)));
    if(view==='agenda')html+=agendaList();
    if(view==='canal'&&ready)html+=renderCanal(resumenCanal(data,channelConsultations),puntosActuales(),filtroCanal,enlaceDigital);
    if(view==='propiedades')html+=propertyScreen();
    if(view==='config')html+='<div id="paPerfilCanal"></div>';
    if(view==='guia')html+='<div class="pa-flow">'+['Registrá al interesado recibido por tus propios medios, incluso sin propiedad.','Agregá propiedades, notas y próximos pasos en su ficha. Guardar no envía a Sur.','Enviá expresamente una consulta. Sur contacta a la persona y confirma ese interés antes de aprobar.','Seguí sus cambios y próximos pasos en Leads y en su ficha.'].map((t,i)=>'<div><small>0'+(i+1)+'</small><strong>'+t+'</strong></div>').join('')+'</div><p class="pa-explainer">Las consultas por el QR o enlace de Sur las atiende Sur. Podés ver su información en Mi canal.</p>'+'<details><summary>Ayuda con un envío</summary>'+button('recover','Verificar último envío')+button('cerrar_intento','Resolver envío pendiente')+'</details>';
    const linked=new Set(data.casos.map(c=>c.contacto_id).filter(Boolean));
    $$('[data-contacto-id]').forEach(row=>row.hidden=linked.has(row.dataset.contactoId));
    $('#paWork').innerHTML=html;
    if(view==='config'&&ready)abrirMiPerfil($('#paPerfilCanal'));
    const screen=[view,detailProfile,detailProperty,detailDevelopment,view==='herramientas'?tool:'',tab,view==='propiedades'?seleccion.tab:''].join(':');$('#paWork').dataset.screen=screen;const openings=openSections.get(screen);if(openings)$$('#paWork details').forEach((el,i)=>{if(i<openings.length)el.open=openings[i];});
    if(view==='herramientas'&&['visitas','pedidos'].includes(tool)){
      prepararReferencias($('#paWork'));
      const ref=$('#paWork [data-tool-form] select[name=caso_id]');
      if(ref)ref.addEventListener('change',()=>ref.dataset.elegida='si');
    }
    if(view==='herramientas'&&tool==='pdf')updatePDFPreview(0);
    if($('#paFichaQR'))prepararFicha();
    const catalogo=$('#paWork #catalog');
    if(catalogo)pd.activarResumenMes(catalogo);
    if(fichaVisible){
      const pan=$('.pd .digital');
      if(pan)dibujarActividad();
      const root=$('.pd .neo-ficha'),p=fichaVisible;
      if(root)desmontarFicha=montarFicha(root,p,{client,s:seleccion,validar:loteDeCartera,abrirGrupo,verUnidad,
        cotizar:(id,b)=>abrirDocumento(true,id,b),compartir:compartirActual,publicar:prepararPost,foto:fotosFicha,
        alternativa:()=>{
          $('#conditions',root).textContent=unidadesDisponibles(p);
          $('#lotes',root).innerHTML=pd.listaUnidades(p,seleccion);
          filtrarLotes();completarUnidades(p);
        }
      });
    }
    activarFiguras();
    if(view==='canal'&&ready){
      pd.activarBusqueda($('#paWork select[data-canal-filtro="codigo"]'),false);
      const label=$('#paWork .mc-selector label');
      if(label?.firstChild?.nodeType===3){
        const rotulo=document.createElement('span');
        rotulo.innerHTML='<span class="r-qr">QR</span> y <span class="r-link">enlaces</span>';
        label.firstChild.replaceWith(rotulo);
      }
      mostrarPunto();
      actividadCanal(filtroCanal.codigo);
      if(scrollCanal!=null)$('.mc-desplazar').scrollLeft=scrollCanal;
      if(!modal.open&&!document.body.classList.contains('ld-active')){
        if(focoCanal)$$('[data-canal-filtro]').find(el=>el.dataset.canalFiltro===focoCanal)?.focus({preventScroll:true});
        if(botonCanal)focoGrafico(botonCanal)?.focus({preventScroll:true});
      }
    }
    if($('.rr-board'))bindJourney(journeyLeft);
    $('#paWork').onkeydown=teclaCanal;
    const seguimiento=$('.mc-seguimiento');
    if(seguimiento){
      const indicar=e=>guiarMes(e.target.closest('.mc-persona'));
      seguimiento.addEventListener('focusin',indicar);
      seguimiento.addEventListener('focusout',()=>guiarMes(null));
      seguimiento.onpointerover=indicar;
      seguimiento.onpointerleave=()=>guiarMes(null);
    }
    $('#paWork').onchange=e=>{
      if(e.target.dataset.pdField&&e.target.dataset.pdField!=='lotQ')return campoCartera(e.target);
      const campo=e.target.dataset.canalFiltro;
      if(view==='canal'&&['mes','etapa','codigo','anio'].includes(campo)){
        const valor=e.target.value;
        if(campo==='codigo'){limpiarCanal();hcEstado.situacion='';}
        if(campo==='anio')filtroCanal.mes='';
        if(campo==='mes'&&valor&&filtroCanal.anio&&filtroCanal.anio!==(valor==='sin_fecha'?valor:valor.slice(0,4)))filtroCanal.anio='';
        Object.assign(filtroCanal,{[campo]:valor,figura:'',pagina:0});
        actualizarCanal(campo);return;
      }
      if(e.target.hasAttribute('data-work-property')){if(view==='evolucion')calendarProperty=e.target.value;else workProperty=e.target.value;render();}
      if(e.target.hasAttribute('data-tool-property')){
        const id=e.target.value;
        const editado=$('[data-tool-form="texto"] textarea[name="texto"]');
        if(tool==='texto'&&editado&&editado.value!==editado.defaultValue&&id!==toolProperty){
          e.target.value=toolProperty;
          const propiedad=e.target.selectedOptions[0]?.textContent;
          confirmarDescarte('¿Cambiar de propiedad?',
            'Se perderá el texto que editaste'+(propiedad?' para '+propiedad:'')+'.','Cambiar',()=>{
              if(!editado.isConnected||sesionCerrada)return;
              proyectoHerramienta=null;toolProperty=id;render();
            },()=>editado.focus());
          return;
        }
        if(tool==='zona'&&id.startsWith('desarrollo-')){
          const selector=e.target;
          selector.value=toolProperty;
          selector.setAttribute('aria-busy','true');
          selector.disabled=true;
          leerProyecto(id,true).then(p=>{
            if(!selector.isConnected||sesionCerrada)return;
            if(!p)throw Error('Sin asignación');
            toolProperty=id;proyectoHerramienta=p;render();
          }).catch(()=>{
            if(!selector.isConnected)return;
            selector.disabled=false;selector.removeAttribute('aria-busy');
            notify('No se pudo verificar la zona del desarrollo.');
          });
        }else{proyectoHerramienta=null;toolProperty=id;render();}
      }
      if(e.target.hasAttribute('data-tool-profile')){toolProfile=e.target.value;render();}
      if(e.target.dataset.filter){propertyFilters[e.target.dataset.filter]=e.target.value;render();}
      if(e.target.hasAttribute('data-cut')){cutoff=e.target.value;if(cutoff){calendarioGeneral.fecha=cutoff;calendarDay=cutoff;journeyScrollDay='';}render();}
      if(e.target.hasAttribute('data-calendar-jump')&&e.target.value){irAFecha(e.target.value);render();}
      if(e.target.dataset.calendarFilter){const key=e.target.dataset.calendarFilter;if(key==='person')calendarPerson=e.target.value;if(key==='property')calendarProperty=e.target.value;if(key==='class')calendarClass=e.target.value;if(key==='origin')calendarOrigin=e.target.value;render();}
      if(e.target.hasAttribute('data-search')){search=e.target.value;render();$('[data-search]')?.focus();}
    };
    $('#paWork').oninput=e=>{
      if(e.target.closest('[data-pdf-options]'))updatePDFPreview();
      if(e.target.dataset.pdField==='lotQ')return campoCartera(e.target);
      if(e.target.matches('[data-pd-share] textarea[name="texto"]')&&fichaVisible?.punto)mensajesFicha.set(claveTexto(fichaVisible.punto),e.target.value);
      if(e.target.hasAttribute('data-property-search')){const at=e.target.selectionStart;propertyFilters.page=0;propertyFilters.q=e.target.value;render();const next=$('[data-property-search]');next?.focus({preventScroll:true});next?.setSelectionRange(at,at);}
      if(e.target.dataset.filter){propertyFilters[e.target.dataset.filter]=e.target.value;render();}
      if(e.target.hasAttribute('data-search')){const input=e.target,start=input.selectionStart,end=input.selectionEnd;search=input.value;render();const next=$('[data-search]');next?.focus();next?.setSelectionRange(start,end);}
    };
    $('#paWork').onsubmit=e=>{if(!e.target.matches('.hc-rango-form'))return submitTool(e);};
    $('#paWork').onclick=e=>{
      if(e.target.closest('[data-regreso-agenda]')){view='agenda';tool='';render();return;}
      const pdButton=e.target.closest('[data-pd]');if(pdButton)return accionCartera(pdButton);
      const ph=e.target.closest('[data-phase]');if(ph){phaseFilter=phaseFilter===ph.dataset.phase?'':ph.dataset.phase;render();return;}
      const sf=e.target.closest('[data-situation]');if(sf){situation=sf.dataset.situation;if(view==='cartera')tab='Situación';render();return;}
      if(e.target.closest('[data-view-perfil],[data-open-tool="identidad"]')){nav.querySelector('[data-view="config"]').click();return;}
      const tf=e.target.closest('[data-open-tool]');if(tf){if(proyectoHerramienta){toolProperty='';proyectoHerramienta=null;}tool=tf.dataset.openTool;render();return;}
      const filtroTurno=e.target.closest('[data-neo-turno]');
      if(filtroTurno){filtrarAgenda(filtroTurno);return;}
      if(e.target.closest('[data-regreso-hilo]')){
        const asunto=e.target.closest('.pa-communication-item').querySelector('[data-neo-hilo]');
        asunto.focus({preventScroll:true});asunto.scrollIntoView({block:'start'});return;
      }
      const hilo=e.target.closest('[data-neo-hilo]');
      if(hilo){
        const key=hilo.dataset.neoHilo;
        if(hilosPlegados.has(key))hilosPlegados.delete(key);else hilosPlegados.add(key);
        hilo.setAttribute('aria-expanded',String(!hilosPlegados.has(key)));
        return;
      }
      const rf=e.target.closest('[data-request-filter]');if(rf){requestFilter=rf.dataset.requestFilter;render();return;}
      const own=e.target.closest('[data-own]');if(own){ownFilter=own.dataset.own;render();return;}
      if(e.target.closest('[data-today],[data-calendar-today]')){cutoff='';irAFecha(pd.hoyAR());render();return;}
      const cm=e.target.closest('[data-calendar-mode]');if(cm){periodoActivo().modo=cm.dataset.calendarMode;journeyScrollDay='';render();return;}
      const move=e.target.closest('[data-calendar-move]');
      if(move){
        const {fecha,modo}=periodoActivo();
        const meses=Number(move.dataset.calendarMove)*(modo==='ano'?12:modo==='trimestre'?3:1);
        irAFecha(new Date(Date.UTC(Number(fecha.slice(0,4)),Number(fecha.slice(5,7))-1+meses,1,12)).toISOString().slice(0,10));
        render();return;
      }
      const day=e.target.closest('[data-calendar-day]');if(day){calendarDay=day.dataset.calendarDay;render();$('.pa-calendar-detail')?.scrollIntoView({block:'nearest',behavior:'smooth'});return;}
      const mark=e.target.closest('[data-recorrido-mark]');if(mark){const m=JSON.parse(mark.dataset.recorridoMark);show(m.label,(m.details||[m]).map(d=>'<p><strong>'+esc(date(d.at))+'</strong> · '+esc(d.actor)+'</p><p style="white-space:pre-line">'+esc(d.detail)+'</p>').join('')+(m.planned?'<p>Compromiso programado.</p>':''));return;}
      const item=e.target.closest('[data-calendar-item]');if(item){openCalendarItem(item.dataset.calendarItem);return;}
      const map=e.target.closest('[data-crm-stage],[data-crm-id],[data-crm-clear]');
      if(map){const cleared=map.hasAttribute('data-crm-clear');selectedStage=map.dataset.crmStage||'';selectedConsultation=map.dataset.crmId||'';render();(cleared?$('[data-crm-stage="todas"]'):selectedConsultation?$('[data-crm-clear]'):$(`[data-crm-stage="${selectedStage}"]`))?.focus();return;}
      const b=e.target.closest('[data-tab],[data-go],[data-group]');if(!b)return;
      if(b.dataset.tab){tab=b.dataset.tab;requestState='';}
      if(b.dataset.go){view=b.dataset.go;tab=tabs[view]?.[0]||'';}
      if(b.dataset.workTab){tab=b.dataset.workTab;requestState=b.dataset.requestState||'';}
      if(b.dataset.workGroup)group=b.dataset.workGroup;
      if(b.dataset.group)group=b.dataset.group;
      render();resize();
    };
    if(!ready)notify('Cargando tus datos…');else notify('');
  }
  function renderPropertyActions() {
    $$('[data-pa-prop]').forEach(card=>{
      const p=data.catalogo.find(p=>(p.referencia_id||p.id)===card.dataset.paRef&&p.propiedad_id===card.dataset.paProp);
      if(!p){card.hidden=true;return;}
      const f=propertyFilters;
      card.hidden=!coincidePropiedad(p,f);
      let area=$('.pa-property-actions',card);if(!area){area=document.createElement('div');area.className='pa-property-actions';area.dataset.paAction='true';$('.slot-full-body',card).append(area);}
      area.innerHTML=`<p>${esc(p.tipo||'Tipo por confirmar')} · ${esc(p.ciudad||'Zona por confirmar')}<br><strong>${esc(pd.precioComercial(p))}</strong></p><div class="pa-actions">${button('herramienta','Ficha PDF','pdf:'+p.id)}${button('herramienta','Fotos y material','material:'+p.id)}${button('herramienta','Texto y enlace','texto:'+p.id)}${button('herramienta','QR','qr:'+p.id)}${button('pedido_propiedad','Consultar a Sur',p.id)}</div><h3>Interesados en esta propiedad</h3>${data.casos.filter(c=>c.propiedad_id===p.propiedad_id).map(c=>'<div class="pa-property-interested"><strong>'+esc(c.nombre)+'</strong><div class="pa-record-axes">'+stateChips(c)+'</div>'+'<div class="pa-property-next">'+(pendingItems(c,data.perfiles.find(p=>p.id===c.perfil_id))[0]?pendingHTML(pendingItems(c,data.perfiles.find(p=>p.id===c.perfil_id))[0],true):'Sin pendientes')+'</div>'+button('trabajar','Trabajar',c.id)+button('recorrido','Ver recorrido',c.id)+'</div>').join('')||'<p>Sin interesados propios registrados.</p>'}`;
    });
  }
  const toolDefs=[
    ['pdf','Ficha PDF con ambos logos','Presentar y compartir'],['material','Fotos y fichas','Presentar y compartir'],['texto','Texto para compartir','Presentar y compartir'],['qr','QR de la propiedad','Presentar y compartir'],
    ['pedidos','Pedidos a Sur','Trabajar con Sur'],['visitas','Solicitar visita','Trabajar con Sur'],['mensajes','Mensajería con Sur','Trabajar con Sur'],
    ['cliente','Cargar cliente y protocolo','Organizar mi trabajo'],['identidad','Mi perfil','Organizar mi trabajo'],['canal','Informe de mi canal','Organizar mi trabajo']
  ];
  let proyectoHerramienta=null,paginaFotos=0;
  function proyectoAsignado(id){
    return cartera().desarrollos.find(d=>d.punto?.compartir&&'desarrollo-'+d.punto.id===id);
  }
  function fichaHerramienta(id){
    if(!id.startsWith('desarrollo-'))return data.catalogo.find(p=>p.id===id);
    const d=proyectoAsignado(id),p=proyectoHerramienta;
    if(p?.id===id&&d?.canal_id===p.canal_id&&d.slug===p.slug&&d.punto.codigo===p.punto.codigo&&
       (!d.proyecto_id||d.proyecto_id===p.proyecto_id))return p;
  }
  async function leerProyecto(id,conZona=false){
    const d=proyectoAsignado(id);
    if(!d||sesionCerrada)return null;
    const {vigente,asignado}=await comprobarAsignacion(d.punto);
    if(!vigente||!asignado||sesionCerrada)return null;
    let consulta=client.from('proyectos_publicos_v1')
      .select('id,nombre,slug,estado,ciudad,hectareas_total,cantidad_lotes,foto_portada,fotos,brochure_url,plano_activo,masterplan_url'+(conZona?',provincia,descripcion_ubicacion,acceso_desc':''))
      .eq('estado','activo').eq('slug',d.slug);
    if(d.proyecto_id)consulta=consulta.eq('id',d.proyecto_id);
    const {data:publicado,error}=await consulta.maybeSingle();
    if(error)throw error;
    if(sesionCerrada||publicado?.nombre!==asignado.nombre)return null;
    const ficha=pd.materialDesarrollo(d,publicado);
    if(!ficha||!conZona)return ficha;
    return {...ficha,provincia:publicado.provincia,ubicacion:publicado.descripcion_ubicacion,acceso:publicado.acceso_desc};
  }
  function recursosProyecto(p){
    const enlace=(url,label)=>'<p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+label+'</a></p>';
    const documentos=(p.folleto?enlace(p.folleto,'Abrir folleto de Sur'):'')+(p.plano?enlace(p.plano,'Abrir plano'):'');
    const grupo=pd.grupoFotos(p.imagenes,paginaFotos);
    const fotos=grupo.fotos.map((url,i)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer"><img src="'+esc(url)+'" alt="Abrir foto '+(grupo.inicio+i+1)+' de '+esc(p.titulo)+'" decoding="async" style="display:block;width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:8px"></a>').join('');
    if(!fotos)return {documentos,fotos:'<p>Sur todavía no publicó fotos de este desarrollo.</p>'};
    const pasos=grupo.paginas<=1?'':'<div class="pa-actions">'+
      (grupo.pagina?button('fotos_pagina','Anteriores',grupo.pagina-1):'')+
      '<span role="status" tabindex="-1" data-fotos-rango>Fotos '+(grupo.inicio+1)+' a '+(grupo.inicio+grupo.fotos.length)+' de '+grupo.total+'</span>'+
      (grupo.pagina+1<grupo.paginas?button('fotos_pagina','Siguientes',grupo.pagina+1):'')+'</div>';
    return {documentos,fotos:pasos+'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px">'+fotos+'</div>'};
  }

  function propertyRequests(p){return data.pedidos.filter(q=>q.propiedad_id===p?.propiedad_id&&q.canal_id===p?.canal_id&&!q.caso_id&&!q.perfil_id);}
  function materialLinks(p){
    return pd.enlacesDrive(pd.pedidosMaterial(data.pedidos,p,'material')
      .filter(q=>q.estado==='respondido').map(q=>q.respuesta).join('\n'));
  }
  function toolState(key){
    const pending=data.pedidos.filter(q=>q.estado==='enviado'),identity=data.marca.filter(m=>m.logo);
    return ({pdf:identity.length?`${data.catalogo.length} propiedades · identidad guardada`:'Logo de la inmobiliaria pendiente',material:`Sin fotos ni fichas en ${data.catalogo.filter(p=>!materialLinks(p).length).length} propiedades`,texto:`${data.catalogo.length} enlaces de propiedades asignadas`,qr:`${data.catalogo.length} códigos existentes`,pedidos:`${pending.filter(q=>q.tipo==='pedido').length} pedidos esperando respuesta`,visitas:`${data.casos.filter(c=>c.estado==='aprobada').length} gestiones aprobadas para visitar`,mensajes:`${$$('.msg-card,#mensajesLista > .mensaje-card,[data-mensaje-id]').length} conversaciones · hilos existentes`,cliente:`${data.perfiles.length} clientes en tu cartera`,identidad:identity.length?'Nombre y logo guardados':'Logo pendiente',canal:`${channelConsultations.length} consultas atribuidas · atiende Sur`})[key];
  }
  function propertyChooser(conZona=false){
    const catalogo=cartera();
    const asignadas=[...catalogo.propiedades];
    if(conZona)for(const d of catalogo.desarrollos){
      if(d.punto?.compartir)asignadas.push({id:'desarrollo-'+d.punto.id,titulo:d.nombre,canal_id:d.canal_id});
    }
    if(!toolProperty&&(!conZona||!asignadas[0]?.id.startsWith('desarrollo-')))toolProperty=asignadas[0]?.id||'';
    const perdida=!asignadas.some(p=>p.id===toolProperty);
    return '<label>'+(conZona?'Propiedad o desarrollo':'Propiedad asignada')+'<select data-tool-property>'+(perdida?'<option value="">Elegí una propiedad</option>':'')+asignadas.map(p=>{
      return `<option value="${esc(p.id)}" ${p.id===toolProperty?'selected':''}>${esc(p.titulo)}${nombreCanalExtra(data,p.canal_id)}</option>`;
    }).join('')+'</select></label>';
  }
  function pdfContent(p,options=pdfOptions){
    return hojaFichaPDF(p,data.marca.find(m=>m.id===p.canal_id) || {nombre:name},options);
  }
  function updatePDFPreview(espera=400){
    const form=$('[data-pdf-options]');if(!form)return;
    const v=Object.fromEntries(new FormData(form));
    const campos={destinatario:v.destinatario||'',mensaje:v.mensaje||'',contacto:v.contacto||'',precio:v.precio==='on'};
    if(vistaFichaPDF&&Object.keys(campos).every(k=>pdfOptions?.[k]===campos[k]))return;
    pdfOptions={...pdfOptions,...campos};
    const seleccion=pdfOptions.galeria??={};
    const panel=$('#paPDFPreview'),p=fichaHerramienta(toolProperty);
    const marca=p&&data.marca.find(m=>m.id===p.canal_id);
    if(!panel||!marca?.logo)return;
    vistaFichaPDF??=crearVistaPDF(panel,()=>!sesionCerrada&&form.isConnected&&toolProperty===p.id,
      async vigente=>{
        const componer=await prepararVista(p,marca,vigente);
        if(vigente())montarGaleria($('.pa-galeria',form),componer.galeria,seleccion,panel,
          cambios=>vistaFichaPDF?.actualizar({...pdfOptions,...seleccion,...cambios},120));
        return componer;
      });
    vistaFichaPDF.actualizar({...pdfOptions,...seleccion},espera);
  }
  function toolsScreen(){
    if(!tool)return '<div class="pa-tools-grid">'+[['pdf','Ficha PDF'],['material','Fotos y fichas'],['texto','Texto para compartir'],['zona','Contexto de zona']].map(([key,title])=>`<button class="pa-tool-tile" data-open-tool="${key}"><strong>${title}</strong><span aria-hidden="true">→</span></button>`).join('')+'</div><div class="pa-view-links"><button data-view-perfil>Mi perfil</button><button data-go="canal">Informe del canal</button></div>';
    if(tool==='zona'){
      const chooser=propertyChooser(true),p=fichaHerramienta(toolProperty);
      const zona=pd.pedidosMaterial(data.pedidos,p,'zona');
      const titulo='<button class="pa-text-link" data-open-tool="">← Material</button><h2>Contexto de zona</h2>'+chooser;
      if(!p)return titulo+'<p role="status">Elegí una propiedad o un desarrollo asignado.</p>';
      const localidad=[p.ciudad,p.provincia?.replaceAll('_',' ')].filter(Boolean).join(', ');
      const info=[...new Set([localidad,p.ubicacion,p.acceso].filter(Boolean))].map(t=>'<p>'+esc(t)+'</p>').join('');
      if(p.esDesarrollo)return titulo+'<div class="pa-zona-localidad">'+(localidad?'<small>Localidad</small>':'')+(info||'<p>Sin información de ubicación publicada.</p>')+'<p role="status">Todavía no hay un informe de zona publicado.</p></div>';
      return titulo+info+
        '<p role="status">'+pd.estadoZona(zona)+'</p>'+button('pedido_propiedad','Pedir información de zona',p.id)+
          (zona.length?requestList(zona):'');
    }
    const def=toolDefs.find(d=>d[0]===tool);if(!def){tool='';return toolsScreen();}
    let left='',right='',instruction='',chooser='';
    if(['pdf','material','texto','qr'].includes(tool)){
      const desarrollo=toolProperty.startsWith('desarrollo-');
      if(!desarrollo)chooser=propertyChooser();
      const p=fichaHerramienta(toolProperty);
      if(desarrollo&&!p)return '<p role="status">Actualizá la ficha para verificar la asignación del desarrollo.</p>';
      if(desarrollo)chooser='<h3>'+esc(p.titulo)+'</h3>';
      if(!p)return `<button class="pa-text-link" data-open-tool="">← Material</button><p class="pa-empty">No tenés propiedades asignadas disponibles. ${button('pedido','Solicitar a Sur')}</p>`;
      if(tool==='pdf'){
        pdfOptions=opcionesPDF(p,pdfOptions);
        instruction='Elegí qué incluir y revisá la ficha antes de guardar como PDF.';
        left=chooser+`<form data-tool-form="pdf" data-pdf-options>${field('Destinatario','destinatario',pdfOptions.destinatario,'text',false)}${area('Mensaje para el cliente','mensaje',pdfOptions.mensaje,false)}${field('Contacto comercial para la ficha','contacto',pdfOptions.contacto,'text',false)}${p.esDesarrollo?'':`<label><input type="checkbox" name="precio" ${pdfOptions.precio?'checked':''}> Incluir precio</label>`}<div class="pa-galeria"></div><div class="pa-actions">${[['abrir','Abrir PDF'],['imprimir','Imprimir']].map(([accion,titulo])=>`<button class="pa-button ${accion==='abrir'?'pa-primary':''}" type="submit" value="${accion}" style="min-height:44px" ${data.marca.some(m=>m.id===p.canal_id&&m.logo)?'':'disabled'}>${titulo}</button>`).join('')}</div></form>`;
        const referencia=p.esDesarrollo?p.punto:puntoCasa(p);
        left+='<div class="pa-compartir-pdf"><p>El QR y el enlace del PDF corresponden al código de '+(p.esDesarrollo?'este desarrollo':'esta propiedad')+'.</p>'+(referencia?button('copiar_punto','Copiar enlace para acompañar el PDF',referencia.id):'<p>Sin enlace directo vigente.</p>')+'</div>';
        right=(data.marca.some(m=>m.id===p.canal_id&&m.logo)?'':'<p role="status">El logo está pendiente. Para completar el perfil, escribí a Sur Patagonia.</p>')+'<div id="paPDFPreview" class="pa-vista-pdf" role="region" aria-label="Vista previa del PDF"></div>';
      }
      if(tool==='material'&&desarrollo){
        const recursos=recursosProyecto(p);
        left=chooser+recursos.documentos+button('pedido_desarrollo','Pedir material',p.id)+
          '<p>Sur responde en Mensajería con Sur.</p>'+button('copiar_punto','Copiar enlace del desarrollo',p.referencia_id);
        right='<div data-galeria-proyecto>'+recursos.fotos+'</div>';
      }
      if(tool==='material'&&!desarrollo){
        const links=materialLinks(p);instruction='Descargá el material provisto por Sur o pedilo para esta propiedad.';
        left=chooser+(links.length?links.map((url,i)=>`<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir material${links.length>1?' '+(i+1):''} de ${esc(p.titulo)}</a></p>`).join(''):'<p>Todavía no hay fotos ni fichas para descargar. Podés pedírselas a Sur.</p>')+button('pedido_material','Pedir material',p.id);
        right='<h3>Pedidos de material</h3>'+requestList(pd.pedidosMaterial(data.pedidos,p,'material'),false);
      }
      if(tool==='texto'){
        const r=puntoCasa(p),url=r&&enlaceDigital(r.codigo),text=textoCasa(p);
        instruction='Prepará el mensaje con el enlace atribuido existente.';
        left=chooser+`<form data-tool-form="texto" data-ref="${esc(r?.id)}">${area('Texto para compartir','texto',text)}<button class="pa-button" type="submit" ${!url?'disabled':''}>Copiar texto y enlace</button><p data-tool-result role="status"></p></form>`;
        right='<h3>Enlace de esta propiedad</h3><p class="pa-url">'+esc(url||'Enlace no disponible')+'</p>';
      }
      if(tool==='qr'){
        const r=puntoCasa(p);
        return `<h2 class="pa-tool-title">${esc(p.titulo)}</h2>${chooser}${compartirFicha(p,r)}<button class="pa-text-link" data-open-tool="">← Material</button>`;
      }
    }
    if(tool==='pedidos'){
      instruction='Elegí el contexto del pedido. La respuesta vuelve a ese cliente o propiedad.';
      left=`<form data-tool-form="pedido"><label>Sobre quién o qué<select name="target" required><option value="">Elegir contexto</option>${data.perfiles.map(p=>`<option value="perfil:${p.id}" ${toolProfile===p.id?'selected':''}>${esc(p.nombre)} · buscar propiedades</option>`).join('')}${data.casos.map(c=>`<option value="caso:${c.id}">${esc(c.nombre)} · ${esc(c.propiedad)}</option>`).join('')}${data.catalogo.map(p=>`<option value="propiedad:${p.id}">Propiedad · ${esc(p.titulo)}</option>`).join('')}</select></label><label>Pedido<select name="clase"><option value="informacion">Información / condiciones / material</option><option value="busqueda">Buscar propiedades para un cliente</option></select></label>${field('Zona · para búsqueda','zona','','text',false)}${field('Tipo de propiedad · para búsqueda','tipo','','text',false)}${field('Presupuesto y moneda · para búsqueda','presupuesto','','text',false)}${area('Qué necesitás','detalle')}<button type="submit" class="pa-button">Enviar pedido a Sur</button><p class="pa-form-error" role="alert"></p></form>`;
      right='<div class="pa-tabs">'+[['pendientes','Pendientes'],['respondidos','Respondidos'],['todos','Todos']].map(([v,l])=>`<button data-request-filter="${v}" class="${requestFilter===v?'on':''}">${l}</button>`).join('')+'</div>'+requestList(data.pedidos.filter(q=>q.tipo==='pedido'&&(requestFilter==='todos'||(requestFilter==='pendientes'?q.estado==='enviado':q.estado==='respondido'))));
    }
    if(tool==='visitas'){
      const approved=data.casos.filter(visitaHabilitada);instruction='Proponé una fecha. La visita queda pendiente hasta que Sur la confirme.';
      left=approved.length?`<form data-tool-form="visita"><label>Gestión aprobada<select name="caso_id">${approved.map(c=>`<option value="${c.id}">${esc(c.nombre)} · ${esc(c.propiedad)}</option>`).join('')}</select></label>${field('Fecha tentativa · Argentina','fecha_tentativa','','datetime-local')}${area('Detalle de la visita','detalle')}<button class="pa-button" type="submit">Solicitar coordinación a Sur</button><p class="pa-form-error" role="alert"></p></form>`:'<p>No hay consultas habilitadas para una visita.</p><button class="pa-button" data-go="cartera">Ir a Leads</button>';
      right=resultadosVisitas();
    }
    if(tool==='cliente'){
      instruction='Guardá el cliente en tu cartera. Enviar una consulta a Sur es un paso separado.';
      left=button('perfil_crear','Ir a Leads')+'<p>Nombre y un teléfono o email. Podés guardarlo sin propiedad elegida.</p>';
      right='<h3>Protocolo de trabajo</h3><ol class="pa-protocol"><li>Cargás al interesado recibido por tus propios medios.</li><li>Guardás su búsqueda, notas y próximos pasos.</li><li>Agregás una propiedad asignada y su consulta concreta.</li><li>Enviás expresamente a Sur. Sur lo contacta y valida ese interés.</li><li>Seguís el trabajo en Leads; Sur actualiza el estado oficial.</li></ol><p>Las consultas por QR o enlace las atiende Sur. No se toman como gestiones propias.</p>';
    }
    if(tool==='mensajes'){
      instruction='Respondé las conversaciones que Sur ya te envió.';left='<button class="pa-button" data-go="novedades">Abrir conversaciones</button><p>Iniciar una conversación general: pendiente.</p>';
      right='<h3>Consultas sobre clientes o propiedades</h3><p>Usá Pedidos a Sur para conservar el contexto y la respuesta.</p><button class="pa-button" data-open-tool="pedidos">Abrir Pedidos a Sur</button>';
    }
    if(tool==='canal'){
      instruction='Leé las consultas atribuidas a tus enlaces y QR. Las atiende Sur.';left='<button class="pa-button" data-go="canal">Abrir informe del canal</button>';
      right='<h3>'+channelConsultations.length+' consultas atribuidas</h3><p>Esta lectura conserva el informe existente. Tus cargas manuales se trabajan en Leads.</p>';
    }
    return `${tool==='visitas'?'<button class="pa-text-link" data-regreso-agenda>← Volver a Agenda</button>':proyectoHerramienta||regresoCartera?'':'<button class="pa-text-link" data-open-tool="">← Material</button>'}<h2 class="pa-tool-title">${def[1]}</h2><div class="pa-tool-layout"><section class="pa-tool-controls">${left}</section>${tool==='identidad'?'<div class="pa-salida">'+button('logout','Cerrar sesión')+'</div>':''}<section class="pa-tool-result">${right}</section></div>`;
  }
  async function submitTool(e){
    const form=e.target.closest('[data-tool-form]');if(!form)return;e.preventDefault();
    const v=Object.fromEntries(new FormData(form)),kind=form.dataset.toolForm,submit=$('[type=submit]',form);submit.disabled=true;
    try{
      if(kind==='pdf'){
        if(form.querySelector('.pg-editando'))return;
        updatePDFPreview(0);
        const abrir=e.submitter?.value==='abrir';
        const ventana=abrir?window.open('','_blank'):null;
        if(abrir&&!ventana){notify('Permití abrir la ficha en otra pestaña o elegí Imprimir.');return;}
        if(ventana){
          ventana.opener=null;
          ventana.document.title=proyectoHerramienta?'Ficha del desarrollo':'Ficha de propiedad';
          ventana.document.body.textContent='Preparando la ficha…';
        }
        const botones=$$('button[type=submit]',form);
        botones.forEach(b=>b.disabled=true);
        let abierto=false;
        try{abierto=await printProperty(toolProperty,form,ventana);}
        finally{
          botones.forEach(b=>b.disabled=false);
          if(ventana&&!abierto&&!ventana.closed)ventana.close();
        }
        return;
      }
      if(kind==='texto'){
        const r=puntosActuales().find(x=>x.compartir&&x.id===form.dataset.ref);
        const resultado=$('[data-tool-result]',form);
        resultado.textContent='';form.querySelector('[data-copia-manual]')?.remove();
        if(!await verificarSalida(r,form,true)){if(!resultado.textContent)resultado.textContent='Actualizá la ficha para comprobar el enlace.';return;}
        let mensaje;
        try{mensaje=publicacionConEnlace(v.texto,enlaceDigital(r.codigo));}
        catch(error){resultado.textContent=error.message;return;}
        try{await navigator.clipboard.writeText(mensaje);}
        catch{
          const area=document.createElement('textarea');
          area.readOnly=true;area.dataset.copiaManual='';area.setAttribute('aria-label','Texto y enlace para copiar');
          area.value=mensaje;form.append(area);area.focus();area.select();
          resultado.textContent='Seleccionamos el texto y el enlace. Elegí Copiar.';return;
        }
        resultado.textContent='Texto y enlace copiados.';return;
      }
      let payload;
      if(kind==='visita'){
        const c=data.casos.find(c=>c.id===v.caso_id&&visitaHabilitada(c));if(!c)throw Error('PANEL_REQUIERE_INGRESO_APROBADO');
        payload={canal_id:c.canal_id,caso_id:c.id,tipo:'visita',detalle:v.detalle,fecha_tentativa:iso(v.fecha_tentativa)};
      }else{
        const [context,id]=(v.target||'').split(':'),entity=(context==='caso'?data.casos:context==='perfil'?data.perfiles:data.catalogo).find(x=>x.id===id);if(!entity)throw Error('PANEL_DATOS_INVALIDOS');
        if(v.clase==='busqueda'&&(context!=='perfil'||![v.zona,v.tipo,v.presupuesto].every(x=>x?.trim())))throw Error('PANEL_BUSQUEDA_REQUERIDA');
        payload={canal_id:entity.canal_id,caso_id:context==='caso'?id:null,perfil_id:context==='perfil'?id:null,propiedad_id:context==='propiedad'?entity.propiedad_id:null,tipo:'pedido',detalle:v.clase==='busqueda'?`Búsqueda de propiedades\nZona: ${v.zona}\nTipo: ${v.tipo}\nPresupuesto: ${v.presupuesto}\nNecesidad: ${v.detalle}`:v.detalle};
      }
      await api.write('pedido',payload);await refresh();notify('Pedido enviado · esperando respuesta de Sur.');
    }catch(error){const target=$('.pa-form-error',form);if(target)target.textContent=error.message==='PANEL_BUSQUEDA_REQUERIDA'?'Elegí el cliente (búsqueda general) y completá zona, tipo y presupuesto.':errorText(error);else notify(errorText(error));}
    finally{submit.disabled=false;}
  }
  const progress=(labels,nums)=>`<div class="pa-progress">${labels.map((l,i)=>`<div><b>${nums[i]}</b><strong>${l}</strong></div>`).join('')}</div>`;
  const caseList=rows=>rows.length?`<div class="pa-list">${rows.map(c=>`<article class="pa-row"><div><strong>${esc(c.nombre)}</strong><p>${esc(c.propiedad)} · ${esc(c.canal_nombre)}</p><small>${c.estado==='aprobada'?'CRM: '+esc(c.estado_crm):esc(c.motivo||ingressLabels[c.estado])}</small></div>${status(c.estado)}${button('caso','Ver ficha',c.id)}</article>`).join('')}</div>`:'<p class="pa-empty">Todavía no agregó propiedades. Su búsqueda ya está guardada.</p>';
  const taskList=rows=>rows.length?rows.map(t=>`<article class="pa-row"><div><strong>${esc(t.titulo)}</strong><p>${esc(t.nombre)} · ${date(t.vence_at)} (Argentina)</p><small>${esc(t.resultado)}</small></div>${status(t.estado)}${t.estado==='pendiente'?button('tarea','Registrar resultado',t.id):''}${t.caso_id?button('caso','Ver gestión',t.caso_id):button('perfil','Ver interesado',t.perfil_id)}</article>`).join(''):'<p class="pa-empty">No hay acciones en este grupo.</p>';
  const driveLink=text=>pd.enlacesDrive(text).map((url,i,urls)=>
    '<p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Abrir material enviado por Sur'+(urls.length>1?' '+(i+1):'')+'</a></p>').join('');
  const resultadosVisitas=()=>'<h3>Solicitudes, turnos y visitas realizadas</h3>'+requestList(data.pedidos.filter(q=>q.tipo==='visita'));
  const fechaAnterior=p=>p.fecha_confirmada?'Fecha anterior · '+date(p.fecha_confirmada):p.fecha_tentativa?'Propuesta cancelada · '+date(p.fecha_tentativa):'';
  const requestList=(rows,mostrarEnlaces=true)=>rows.length?rows.map(p=>`<article class="pa-row"><div><strong>${esc(p.nombre||p.propiedad||p.canal_nombre||'Pedido general')}</strong><small>${esc(etiquetaPedido(p))} · enviado ${date(p.created_at)}</small><p>${esc(p.detalle)}</p><small>${visitaCancelada(p)?fechaAnterior(p):p.fecha_realizada?'Realizada: '+date(p.fecha_realizada):p.fecha_confirmada?'Coordinada: '+date(p.fecha_confirmada):p.fecha_tentativa?'Fecha propuesta: '+date(p.fecha_tentativa):''}</small><p>${p.estado==='cancelado'?'Canceló '+esc(p.autor_respuesta||'')+': ':p.respuesta?'Sur: ':''}${esc(p.respuesta)}</p>${mostrarEnlaces?driveLink(p.respuesta):''}</div>${status(visitaCancelada(p)?'Visita cancelada':p.estado)}${p.estado==='enviado'?button('cancelar_pedido','Cancelar pedido',p.id):''}${p.caso_id?(view==='herramientas'&&['visitas','pedidos'].includes(tool)&&casoActual(p.caso_id)?abrirConsulta(casoActual(p.caso_id)):button('caso','Ver gestión',p.caso_id)):p.perfil_id?button('perfil','Ver interesado',p.perfil_id):''}</article>`).join(''):'<p class="pa-empty">No hay pedidos registrados.</p>';
  const history=rows=>rows.length?`<ol class="pa-history">${[...rows].sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(e=>`<li><strong>${esc(e.autor)} · ${esc(eventLabels[e.accion]||e.accion.replaceAll('_',' '))}</strong><small>${date(e.created_at)}</small><p>${esc((e.detalle.seguimiento?e.detalle.seguimiento+' · ':'')+(e.detalle.texto||e.detalle.resultado||e.detalle.respuesta||e.detalle.motivo||e.detalle.mensaje||e.detalle.detalle||e.detalle.titulo||e.detalle.busqueda||e.detalle.nombre||'Cambio registrado'))}</p></li>`).join('')}</ol>`:'<p class="pa-empty">Sin movimientos todavía.</p>';

  function confirmarDescarte(titulo,aviso,accion,confirmar,volver){
    const dialog=document.createElement('dialog');
    dialog.className='pa-dialog pa-descartar';
    dialog.setAttribute('aria-labelledby','pa-descartar-titulo');
    dialog.setAttribute('aria-describedby','pa-descartar-aviso');
    dialog.innerHTML='<form method="dialog"><header><h2 id="pa-descartar-titulo">'+esc(titulo)+'</h2></header>'+
      '<div class="pa-form-body"><p id="pa-descartar-aviso">'+esc(aviso)+'</p></div>'+
      '<footer><button type="submit" value="descartar">'+esc(accion)+'</button>'+
      '<button type="submit" class="pa-primary" value="seguir" autofocus>Seguir editando</button></footer></form>';
    document.body.append(dialog);
    dialog.addEventListener('close',()=>{
      dialog.remove();
      if(dialog.returnValue==='descartar')confirmar();
      else volver?.();
    },{once:true});
    dialog.showModal();
  }
  function show(title,html,onSubmit,submitLabel='Guardar') {
    modal.innerHTML=`<form><header><h2>${esc(title)}</h2><button type="button" data-close aria-label="Cerrar">×</button></header><div class="pa-form-body">${html}<p class="pa-form-error" role="alert"></p></div><footer><button type="button" data-close>Volver</button>${onSubmit?`<button class="pa-primary" type="submit">${esc(submitLabel)}</button>`:''}</footer></form>`;
    prepararReferencias(modal);
    if(!modal.open)modal.showModal();
    $('form',modal).onsubmit=async e=>{
      e.preventDefault();if(!onSubmit)return;
      const form=e.target,submit=$('[type="submit"]',form);submit.disabled=true;
      try {const result=await onSubmit(Object.fromEntries(new FormData(form)));modal.close();await refresh();if(result?.cancelada)notify('Intento cerrado sin aplicarse. Podés comenzar otro formulario.');else if(result?.continuada)notify('La nota quedó en la consulta existente y Sur ya puede leerla. No se envió una derivación.');else if(result?.operacion_id)notify('Cambio guardado.');}
      catch(error){if(error.message==='PANEL_OPERACION_PREVIA_RECUPERADA'){modal.close();await refresh();notify(errorText(error));}else $('.pa-form-error',form).textContent=errorText(error);}
      finally {submit.disabled=false;}
    };
    modal.onclick=e=>{if(e.target.closest('[data-close]'))modal.close();else action(e);};
  }
  function channelOptions(){return data.canales.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.nombre)+'</option>').join('');}
  function irALeads(){
    modal.close();
    notify('Registrá al interesado en Leads con Cargar cliente.');
    $('#mainContent').dispatchEvent(new CustomEvent('panel-mostrar-leads',{detail:{perfilId:null}}));
  }
  // Conserva la edición de la búsqueda anterior sin crear fichas desde Propiedades.
  function editProfile(p){
    if(!p)return irALeads();
    show('Editar contacto y búsqueda',
      field('Nombre','nombre',p.nombre||'')+field('Email','email',p.email||'','email',false)+
      field('Teléfono','telefono',p.telefono||'','tel',!p.email)+area('Qué busca','busqueda',p.busqueda||'',false),
      async v=>{
        if(!p.email&&!v.telefono.trim())throw Error('PANEL_CONTACTO_REQUERIDO');
        return api.write('perfil_editar',{nombre:v.nombre,email:p.email||'',telefono:v.telefono,busqueda:v.busqueda,canal_id:p.canal_id,id:p.id,version:p.version});
      },'Guardar');
    $('[name=email]',modal).readOnly=true;
    if(!p.email)$('[name=email]',modal).placeholder='Completá el email desde Leads';
  }
  async function openProfile(id){calendarioGeneral.modo='todo';cutoff='';detailProfile=id;view='cartera';tab='Situación';modal.close();render();}
  async function openCase(id){const c=data.casos.find(c=>c.id===id);if(c)await openProfile(c.perfil_id);}
  function openIngress(c) {
    if(!c)return irALeads();
    const p=data.perfiles.find(p=>p.id===c.perfil_id);
    show(c.estado==='corregir'?'Corregir consulta para Sur':'Enviar esta consulta a Sur',
      '<p>'+esc(c.propiedad)+' · '+esc(c.motivo)+'</p>'+field('Nombre','nombre',p?.nombre||c.nombre)+field('Email','email',p?.email||c.email,'email')+field('Teléfono','telefono',p?.telefono||c.telefono,'tel')+area('Consulta concreta sobre esta propiedad','mensaje',c.mensaje)+
      '<p>Sur contactará al interesado para confirmar esta consulta antes de ingresarla al CRM.</p>',
      async v=>{
        const result=await api.write(c.estado==='corregir'?'reenviar':'enviar_borrador',{id:c.id,version:c.version,...v});
        if(result.perfil_id&&result.perfil_id!==c.perfil_id){detailProfile=result.perfil_id;forceRecord=result.caso_id;}
        return result;
      },'Enviar a Sur');
    if(p?.email)$('[name=email]',modal).readOnly=true;
  }
  function newRequest(target='',inicial='Pregunta'){
    const options=[...data.perfiles.map(p=>['perfil:'+p.id,p.nombre]),...data.casos.filter(disponibleParaGestion).map(c=>['caso:'+c.id,c.nombre+' · '+c.propiedad]),...data.catalogo.map(p=>['propiedad:'+p.id,p.titulo]),...data.canales.map(c=>['general:'+c.id,'General · '+c.nombre])];
    show('Nueva solicitud','<label>Referencia<select name="target" required><option value="">Elegir cliente o propiedad</option>'+options.map(([v,l])=>'<option value="'+v+'" '+(v===target?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label><label>Tipo<select name="clase">' + opcionesPedido(inicial) + '</select></label><div data-search-fields hidden>'+field('Zona','zona','','text',false)+field('Tipo de propiedad','tipo','','text',false)+field('Presupuesto y moneda','presupuesto','','text',false)+'</div>'+area('Solicitud','detalle'),v=>{
      const [kind,id]=v.target.split(':'),entity=(kind==='perfil'?data.perfiles:kind==='caso'?data.casos:kind==='propiedad'?data.catalogo:data.canales).find(x=>x.id===id);if(!entity)throw Error('PANEL_DATOS_INVALIDOS');
      if(v.clase==='Búsqueda de propiedades'&&(kind!=='perfil'||![v.zona,v.tipo,v.presupuesto].every(x=>x?.trim())))throw Error('Elegí un cliente y completá zona, tipo y presupuesto.');
      return api.write('pedido',{canal_id:kind==='general'?id:entity.canal_id,perfil_id:kind==='perfil'?id:null,caso_id:kind==='caso'?id:null,propiedad_id:kind==='propiedad'?entity.propiedad_id:null,tipo:'pedido',detalle:v.clase==='Búsqueda de propiedades'?`Búsqueda de propiedades\nZona: ${v.zona}\nTipo: ${v.tipo}\nPresupuesto: ${v.presupuesto}\nNecesidad: ${v.detalle}`:v.clase+' · '+v.detalle});
    },'Enviar');
    $('[name=clase]',modal).onchange=e=>{$('[data-search-fields]',modal).hidden=e.target.value!=='Búsqueda de propiedades';};
  }
  function requestForm(id,type,context='caso') {
    const c=context==='caso'&&data.casos.find(c=>c.id===id);
    const p=context==='perfil'?data.perfiles.find(p=>p.id===id):null,prop=context==='propiedad'?data.catalogo.find(p=>p.id===id):null;
    show(type==='visita'?'Solicitar visita con Sur':'Pedido a Sur',
      (c?(resumenConsulta(c)):p?'<p>'+esc(p.nombre)+' · búsqueda general</p>':prop?'<p>'+esc(prop.titulo)+'</p>':'<label>Inmobiliaria<select name="canal_id" required>'+channelOptions()+'</select></label>')+
      (p?field('Zona que busca','zona','','text',false)+field('Tipo de propiedad','tipo_propiedad','','text',false)+field('Presupuesto y moneda','presupuesto','','text',false):'')+area('Qué necesitás','detalle')+(type==='visita'?field('Fecha tentativa · Argentina','fecha_tentativa','','datetime-local'):''),
      v=>api.write('pedido',{canal_id:c?.canal_id||p?.canal_id||prop?.canal_id||v.canal_id,caso_id:c?.id||null,perfil_id:p?.id||null,propiedad_id:c?.propiedad_id||prop?.propiedad_id||null,tipo:type,detalle:p?`Búsqueda de propiedades\nZona: ${v.zona||'A definir'}\nTipo: ${v.tipo_propiedad||'A definir'}\nPresupuesto: ${v.presupuesto||'A definir'}\nNecesidad: ${v.detalle}`:v.detalle,fecha_tentativa:iso(v.fecha_tentativa)}),'Enviar pedido a Sur');
  }
  // El destinatario, mensaje y contacto son locales al documento.
  function abrirDocumento(cotizar,id,origen){
    const casa=cotizar==='casa',porLote=!!cotizar&&!casa;
    const fija=porLote&&!!id;
    const grupo=porLote?fichaVisible:null;
    if(porLote&&(!grupo?.lotes||!grupo.punto?.compartir||grupo.key!==detailDevelopment))return;
    const clave=porLote?'desarrollo-'+grupo.punto.id:id;
    const d=proyectoAsignado(clave);
    const asignacion=d||data.catalogo.find(x=>x.id===clave);
    if(!asignacion||porLote&&d?.key!==grupo.key||casa&&(d||!puntoCasa(asignacion)))return notify('Actualizá la cartera para verificar la asignación.');
    const m=data.marca.find(x=>x.id===asignacion.canal_id);
    if(!m?.logo)return show('Logo pendiente','<p>Para completar el perfil, escribí a Sur Patagonia.</p>');
    const titulo=casa?'Cotizar propiedad':cotizar?'Cotizar lote':d?'PDF del desarrollo':'PDF de la propiedad';
    const volver=fija?$$('.pd .unit').find(el=>el.dataset.id===id):null;
    const lotes=casa?[{...asignacion,etiqueta:asignacion.titulo}]:grupo?.lotes||[];
    const nombre=d?d.nombre:asignacion.titulo;
    const zona=d?window.panelActivoCanal.puntos().zonas?.get(d.slug):asignacion.ciudad;
    const elegir=porLote&&!fija?'<label>Lote<select name="unidad" aria-label="Lote" required><option value="">Elegí la manzana y el lote</option>'+
      lotes.map(l=>'<option value="'+esc(l.id)+'">'+esc(l.etiqueta)+'</option>').join('')+'</select></label>':'';
    show(titulo,`<div id="prepararPdf">
      <div class="destinoPdf"><strong>${esc(nombre)}</strong><small>${esc(zona||'')}</small></div>
      ${elegir}<div id="detallePdf" aria-live="polite"></div>
      <label>${cotizar?'Nombre y apellido del destinatario':'Destinatario (opcional)'}<input name="destinatario" placeholder="Nombre y apellido" maxlength="95" ${cotizar?'required':''}></label>
      ${d||casa?'':'<label class="checkPrecio"><input type="checkbox" name="precio" checked> Incluir precio</label>'}
      <label>Mensaje para el cliente (se imprime)<textarea name="mensaje" maxlength="1000" rows="3"></textarea></label>
      <label>Contacto comercial (opcional)<input name="contacto" value="${esc(contactoPDF(asignacion.canal_id))}" maxlength="120"></label>
      <div class="avisoPdf">El nombre solo se usa en este PDF.</div>
      <div class="pa-galeria"></div>
      ${cotizar?`<section class="privadoPdf">
        <label>Nota interna de ${esc(m.nombre||name)}<textarea name="nota_interna" maxlength="1000" rows="2" aria-describedby="privacidadPdf"></textarea></label>
        <small id="privacidadPdf">Se guarda al descargar. Solo la ve tu inmobiliaria. No se imprime.</small>
        <div data-notas-lote></div>
      </section>`:''}
      <div role="status" class="resPdf"></div></div>`);
    const form=$('form',modal),f=form.elements,detalle=$('#detallePdf',form),status=$('.resPdf',form);
    form.autocomplete='off';
    const footer=$('footer',form);
    footer.classList.add('accionesPdf');
    footer.insertAdjacentHTML('beforeend','<button class="pa-primary" type="submit">'+pd.icon('download')+'Descargar PDF</button>');
    const submit=$('button[type=submit]',footer);
    if(volver){
      const regresar=$('[data-close]',footer);
      regresar.textContent='Volver al lote';
      regresar.onclick=e=>{e.stopPropagation();if(volver.isConnected)verUnidad(id,volver);else modal.close();};
    }
    const actual=()=>!sesionCerrada&&modal.open&&form.isConnected&&view==='propiedades';
    const seleccionada=()=>casa?lotes[0]:lotes.find(l=>l.id===(fija?id:f.unidad?.value));
    const precio=l=>casa?pd.precioComercial(l):'USD '+Number(l.precio_usd).toLocaleString('es-AR');
    const descripcion=l=>casa?'Precio':l.numero+(l.superficie_m2!=null?' · '+Number(l.superficie_m2).toLocaleString('es-AR')+' m²':'');
    const valido=l=>casa?!!l&&precio(l)!=='Precio a consultar':Number.isFinite(Number(l?.precio_usd))&&Number(l.precio_usd)>0;
    let presupuesto=null,turno=0,ocupado=false;
    const panel=document.createElement('div');
    panel.className='pa-vista-pdf';
    panel.setAttribute('role','region');panel.setAttribute('aria-label','Vista previa del PDF');
    form.append(panel);
    const galerias=new Map(),hostGaleria=$('.pa-galeria',form);
    let vista=null,fotos={};
    const opciones=()=>({...camposPublicosPDF(f,cotizar),...fotos});
    function mostrarDocumento(lote=null){
      const claveFotos=lote?.id||asignacion.id;
      if(!galerias.has(claveFotos))galerias.set(claveFotos,{});
      fotos=galerias.get(claveFotos);
      vista=crearVistaPDF(panel,actual,async vigente=>{
        const p=d?await leerProyecto(clave):asignacion;
        if(!p||!vigente()||p.canal_id!==m.id)throw Error('Ficha no disponible');
        const componer=await prepararVista(p,m,vigente,cotizar,lote);
        if(vigente())montarGaleria(hostGaleria,componer.galeria,fotos,panel,
          cambios=>vista?.actualizar({...opciones(),...cambios},120));
        return componer;
      });
      vista.actualizar(opciones());
    }
    modal.addEventListener('close',()=>vista?.cerrar(),{once:true});
    form.addEventListener('input',e=>{
      if(['destinatario','mensaje','contacto'].includes(e.target.name))
        vista?.actualizar(opciones(),400);
    });
    const notas=$('[data-notas-lote]',form);
    const borradores=new Map(),textosPorLote=new Map(),pendientes=new Set();
    if(cotizar){
      const registrar=()=>{
        const id=seleccionada()?.id;
        if(!id)return;
        const destinatario=f.destinatario.value,mensaje=f.mensaje.value;
        textosPorLote.set(id,{destinatario,mensaje});
        if(destinatario||mensaje||f.nota_interna.value)pendientes.add(id);
        else pendientes.delete(id);
      };
      for(const campo of [f.destinatario,f.mensaje,f.nota_interna])campo.addEventListener('input',registrar);
      const preguntar=salir=>{
        const lote=pendientes.size===1&&lotes.find(l=>pendientes.has(l.id));
        const titulo=lote?'¿Descartar el borrador de '+lote.etiqueta+'?':'¿Descartar los '+pendientes.size+' borradores?';
        confirmarDescarte(titulo,'Si cerrás ahora, se perderán los textos de las cotizaciones que todavía no descargaste.',
          'Descartar',()=>{
            if(!actual())return;
            pendientes.clear();
            salir();
            // «Volver al lote» puede reutilizar el diálogo en vez de cerrarlo.
            if(!modal.open){
              const destino=fija?(volver||origen):origen;
              if(destino?.isConnected)destino.focus();
            }
          });
      };
      form.addEventListener('click',e=>{
        const boton=e.target.closest('[data-close]');
        if(!boton||!pendientes.size)return;
        e.preventDefault();e.stopPropagation();
        preguntar(()=>boton.click());
      },true);
      const cancelar=e=>{
        if(!form.isConnected||!pendientes.size)return;
        e.preventDefault();preguntar(()=>modal.close());
      };
      modal.addEventListener('cancel',cancelar);
      modal.addEventListener('close',()=>modal.removeEventListener('cancel',cancelar),{once:true});
    }
    let intento=null;
    async function historial(unidad,n){
      try{
        const filas=await cotizacionPrivada(asignacion.canal_id,'notas',casa?{propiedad:unidad.propiedad_id}:{lote:unidad.id,proyecto:d.proyecto_id||unidad.proyecto_id});
        if(!actual()||n!==turno)return;
        notas.innerHTML=filas.length?'<h3>Notas de '+(casa?'esta propiedad':'este lote')+'</h3>'+filas.map(r=>'<p><small>'+esc(date(r.creada))+' · '+esc(r.id.slice(0,8).toUpperCase())+'</small><br>'+esc(r.nota)+'</p>').join(''):'';
      }catch{if(actual()&&n===turno)notas.textContent='No se pudieron leer las notas de la cotización.';}
    }
    if(cotizar)f.nota_interna.oninput=()=>borradores.set(seleccionada()?.id,f.nota_interna.value);
    async function actualizar(){
      const n=++turno;
      vista?.cerrar();vista=null;hostGaleria.replaceChildren();hostGaleria.classList.remove('pg-editando');
      status.textContent='';
      if(!cotizar){
        detalle.textContent=d?'Ficha general · '+unidadesDisponibles(d):f.precio.checked?pd.precioComercial(asignacion):'Sin precio';
        mostrarDocumento();
        return;
      }
      const lote=seleccionada();
      presupuesto=null;submit.disabled=true;
      notas.replaceChildren();
      const texto=textosPorLote.get(lote?.id);
      f.destinatario.disabled=f.mensaje.disabled=f.nota_interna.disabled=!lote;
      f.destinatario.value=texto?.destinatario||'';
      f.destinatario.setCustomValidity('');
      f.mensaje.value=texto?.mensaje||'';
      f.nota_interna.value=borradores.get(lote?.id)||'';
      detalle.textContent=lote?'Verificando disponibilidad…':'';
      if(!lote){panel.textContent='Elegí un lote para ver la cotización.';return;}
      try{
        const unidad=casa?lote:await leerUnidad(lote);
        if(!actual()||n!==turno)return;
        if(!unidad){detalle.textContent='El lote ya no está disponible. Actualizá la cartera.';return;}
        historial(lote,n);
        presupuesto=unidad;
        detalle.innerHTML='<span>'+esc(descripcion(unidad))+'</span><b>'+(valido(unidad)?esc(precio(unidad)):'Precio a consultar con Sur')+'</b>';
        submit.disabled=!valido(unidad)||ocupado;
        if(valido(unidad))mostrarDocumento(porLote?unidad:null);
      }catch{if(actual()&&n===turno)detalle.textContent='No se pudo verificar la disponibilidad. Volvé a intentarlo.';}
    }
    form.onchange=e=>{if(['unidad','precio'].includes(e.target.name))actualizar();};
    f.destinatario.oninput=()=>f.destinatario.setCustomValidity('');
    actualizar();
    (f.unidad||f.destinatario).focus();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(ocupado||hostGaleria.classList.contains("pg-editando")||!actual()||cotizar&&!valido(presupuesto))return;
      const destinatario=f.destinatario.value.trim();
      if(cotizar&&!destinatario){f.destinatario.setCustomValidity('Escribí a nombre de quién va la cotización.');f.destinatario.reportValidity();return;}
      const unidad=seleccionada(),previo=presupuesto;
      const opts=opciones();
      const privada=f.nota_interna?.value.trim()||'';
      if(privada&&(!intento||intento.lote!==unidad.id||intento.nota!==privada||intento.destinatario!==destinatario))
        intento={id:crypto.randomUUID(),lote:unidad.id,nota:privada,destinatario};
      ocupado=submit.disabled=true;hostGaleria.inert=true;
      const campos=[...form.querySelectorAll('input,select,textarea')];
      campos.forEach(el=>el.disabled=true);
      status.textContent='Preparando PDF…';
      try{
        const [fichas,marcas,lote]=await Promise.all([d?leerProyecto(clave):api.read('catalogo'),api.read('marca'),porLote?leerUnidad(unidad):null]);
        if(!actual())return;
        const vigente=d?fichas:fichas.find(x=>x.id===clave&&x.canal_id===asignacion.canal_id&&x.propiedad_id===asignacion.propiedad_id);
        const marca=marcas.find(x=>x.id===asignacion.canal_id);
        if(!vigente||vigente.canal_id!==asignacion.canal_id||marca?.logo!==m.logo||marca?.nombre!==m.nombre||
          (d?asignacion.proyecto_id&&asignacion.proyecto_id!==vigente.proyecto_id:
          !mismaOferta(vigente,asignacion)||hojaFichaPDF(vigente,marca)!==hojaFichaPDF(asignacion,m))){
          status.textContent='La ficha cambió. Actualizá la cartera antes de descargar.';return;
        }
        if(porLote&&(!valido(lote)||lote.id!==previo.id||lote.precio_usd!==previo.precio_usd||lote.superficie_m2!==previo.superficie_m2||lote.numero!==previo.numero)){
          await actualizar();
          if(actual())status.textContent='Cambió el lote. Revisá los datos antes de cotizar.';return;
        }
        const qa=location.hostname==='staging.surpatagonian.com';
        const archivo=(qa?'QA-':'')+[nombre,casa?'cotizacion':lote?.numero].filter(Boolean).join('-').replace(/[^a-záéíóúñ0-9]+/gi,'-').replace(/^-+|-+$/g,'')+'.pdf';
        let guardada=false;
        const guardar=privada?async()=>{
          const r=await cotizacionPrivada(asignacion.canal_id,'guardar_nota',{
            ...(casa?{propiedad:vigente.propiedad_id}:{proyecto:vigente.proyecto_id,lote:lote.id}),nota:privada,id:intento.id
          });
          if(r.id!==intento.id)throw Error('PANEL_RESULTADO_INCIERTO');
          guardada=true;
        }:null;
        const ok=await emitirFichaPDF(vigente,marca,opts,actual,form,null,archivo,guardar,cotizar,lote);
        if(!actual())return;
        if(guardada){
          borradores.delete(unidad.id);
          f.nota_interna.value='';
          historial(unidad,++turno);
        }
        if(ok){intento=null;if(cotizar)pendientes.delete(unidad.id);}
        status.textContent=ok?(guardada?'Descarga iniciada. Nota interna guardada.':'Descarga iniciada.'):
          guardada?'Nota guardada. Volvé a descargar el PDF.':privada?'No se pudo confirmar la nota o generar el PDF. Revisá las notas y reintentá.':'No se pudo generar el PDF. Volvé a intentarlo.';
      }catch{if(actual())status.textContent='No se pudo verificar la ficha o generar el PDF. Volvé a intentarlo.';}
      finally{
        ocupado=false;hostGaleria.inert=false;
        campos.forEach(el=>el.disabled=false);
        submit.disabled=cotizar&&!valido(presupuesto);
      }
    };
  }

  async function printProperty(id,form=null,ventana=null){
    const revision=++printRevision;
    const p=fichaHerramienta(id),m=p&&data.marca.find(m=>m.id===p.canal_id);
    if(!p)return;
    const options=opcionesPDF(p,form?pdfOptions:null);
    form?.querySelector('[data-aviso-fotos]')?.remove();
    form?.querySelector('[data-error-marca]')?.remove();
    const abrir=form?.querySelector('[value="abrir"]');
    if(abrir)abrir.textContent='Abrir PDF';
    const actual=()=>!ventana?.closed&&revision===printRevision&&(!form||(form.isConnected&&toolProperty===id&&options===pdfOptions));
    let catalogo,marcas;
    try{[catalogo,marcas]=await Promise.all([p.esDesarrollo?leerProyecto(id):api.read('catalogo'),api.read('marca')]);}
    catch{if(actual())notify('No se pudo verificar la ficha. Volvé a intentar.');return;}
    if(!actual())return;
    const vigente=p.esDesarrollo?catalogo:catalogo.find(r=>r.id===id&&r.canal_id===p.canal_id&&r.propiedad_id===p.propiedad_id);
    const marca=marcas.find(r=>r.id===p.canal_id);
    if(!vigente||vigente.proyecto_id!==p.proyecto_id||hojaFichaPDF(vigente,marca,options)!==pdfContent(p,options)||marca?.logo!==m?.logo){
      if(p.esDesarrollo)proyectoHerramienta=vigente||null;
      await refresh();
      notify('La ficha cambió. Revisá los datos actualizados antes de imprimir.');
      return;
    }
    if(!m?.logo){show('Logo pendiente','<p>Para completar el perfil, escribí a Sur Patagonia.</p>');return;}
    return emitirFichaPDF(vigente,marca,{...options,...options.galeria},actual,form,ventana);
  }

  async function prepararDocumento(p,marca,actual,cotizacion,lote){
    const r=p.esDesarrollo?p.punto:puntoCasa(p);
    if(!r?.compartir||r.id!==p.referencia_id||r.canal_id!==p.canal_id)throw Error('Punto no disponible');
    const [{prepararPDF},PDF,contacto,lotes]=await Promise.all([
      import('./panel-inmobiliaria/pdf.mjs'),cargarPDF(),cotizacionPrivada(p.canal_id,'contacto'),
      p.esDesarrollo?api.read('lotes_asignados',p.canal_id):[]
    ]);
    if(!actual()||sesionCerrada)throw Error('Ficha cerrada');
    const componer=await prepararPDF({PDF,client,p,marca,perfil:contacto.perfil,cotizacion,lote,
      validar:loteDeCartera,lotes,url:propertyLink(r.codigo),avisar:mensaje=>{if(actual())notify(mensaje)}});
    return {componer,r};
  }
  async function prepararVista(p,marca,actual,cotizacion=false,lote=null){
    const {componer,r}=await prepararDocumento(p,marca,actual,cotizacion,lote);
    if(!actual())return;
    const {vigente,asignado}=await comprobarAsignacion(r);
    if(!vigente||!asignado)throw Error('Punto no disponible');
    return componer;
  }
  // La emisión vuelve a verificar la oferta. La nota privada sólo se
  // persiste después de tener el archivo listo y jamás se pasa al generador.
  async function emitirFichaPDF(p,marca,opciones,actual,form,ventana,descarga='',antesDeDescargar=null,cotizacion=false,lote=null){
    const frame=document.createElement('iframe');
    try{
      const {componer,r}=await prepararDocumento(p,marca,actual,cotizacion,lote);
      if(!actual()||sesionCerrada)return;
      const doc=await componer(opciones);
      const archivo=doc.output('blob');
      const {vigente,asignado}=await comprobarAsignacion(r);
      if(!actual()||sesionCerrada)return;
      if(!vigente||!asignado)throw Error('Punto no disponible');
      if(antesDeDescargar)await antesDeDescargar();
      if(!actual()||sesionCerrada)return;
      const url=URL.createObjectURL(archivo);
      if(descarga){
        const link=document.createElement('a');
        link.href=url;link.download=descarga;
        document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }else if(ventana){
        try{ventana.location.replace(url);}
        catch(e){URL.revokeObjectURL(url);throw e;}
        const liberar=setInterval(()=>{
          if(ventana.closed){clearInterval(liberar);URL.revokeObjectURL(url);}
        },3000);
      }else{
        document.querySelector('#paPrintFrame')?.remove();
        frame.id='paPrintFrame';frame.title='Ficha para imprimir';
        frame.style.cssText='position:fixed;width:210mm;height:297mm;left:-10000px';
        frame.onload=()=>{
          if(actual()){frame.contentWindow.focus();frame.contentWindow.print();}
        };
        frame.src=url;document.body.append(frame);
        setTimeout(()=>{frame.remove();URL.revokeObjectURL(url);},180000);
      }
      return true;
    }catch(error){
      frame.remove();
      if(actual()&&!descarga&&form&&error.message==='PANEL_LOGO_SUR'){
        const aviso=document.createElement('p');
        aviso.dataset.errorMarca='';aviso.setAttribute('role','alert');
        aviso.textContent='No se cargó el logo de Sur Patagonian. Conservamos tus datos.';
        form.querySelector('.pa-actions').before(aviso);
        form.querySelector('[value="abrir"]').textContent='Reintentar';
        aviso.scrollIntoView({block:'nearest'});
      }else if(actual()&&!descarga)notify(ventana?'No se pudo abrir el PDF. Volvé a intentar o elegí Imprimir.':'No se pudo imprimir la ficha con todas sus imágenes. Volvé a intentar.');
    }finally{
      if(ventana||descarga||!actual())frame.remove();
    }
  }
  function consultaEnLeads(c,origen,web=false,reabrir=null,notaId=null){
    if(!c?.canal_id||!(web?c.id:c.perfil_id))return notify('Esa consulta ya no está disponible.');
    modal.close();
    const y=window.scrollY,x=window.scrollX,board=$('.rr-board'),left=board?.scrollLeft,top=board?.scrollTop;
    const origenVista=view,menuOrigen=seccionDeMenu(view,tool);
    const desdeLista=origen?.closest('.mc-lista'),scrollCRM=$('.mc-desplazar')?.scrollLeft;
    const volver=async cambios=>{
      $$('[data-view]',nav).forEach(el=>{
        const actual=el.dataset.view===menuOrigen;
        el.classList.toggle('on',actual);el.setAttribute('aria-current',actual?'page':'false');
      });
      const restaurar=()=>{
        const tabla=$('.rr-board');
        if(tabla&&left!=null){tabla.scrollLeft=left;tabla.scrollTop=top;}
        if(scrollCRM!=null&&$('.mc-desplazar'))$('.mc-desplazar').scrollLeft=scrollCRM;
        const zona=desdeLista?'.mc-lista':'.mc-seleccion';
        const foco=origen?.isConnected&&!origen.closest('dialog:not([open])')?origen:origenVista==='canal'
          ?$$('[data-action="mc_lead"]',$(zona)||document).find(b=>b.dataset.id===c.id)
          :notaId?$$('#paWork [data-action="abrir_nota"]').find(b=>b.dataset.id===notaId)
          :$$('#paWork [data-action="consulta_leads"],#paWork [data-action="consulta_web_leads"]').find(b=>b.dataset.id===c.id)
            ||$$('#paWork [data-action="ver_unidad"]').find(b=>b.dataset.id===c.lote_id)
            ||$('#paWork [data-pd="tab:cases"]');
        foco?.focus({preventScroll:true});
        window.scrollTo({top:y,left:x,behavior:'instant'});resize();
      };
      restaurar();
      if(origenVista==='propiedades')retomarPropiedades();
      else if(cambios){await refresh();if(view===origenVista&&!document.body.classList.contains('ld-active'))restaurar();}
      if(reabrir)reabrir();
    };
    $('#mainContent').dispatchEvent(new CustomEvent('panel-consulta-leads',{detail:{
      casoId:c.id,perfilId:c.perfil_id,canalId:c.canal_id,propiedadId:c.propiedad_id,loteId:c.lote_id,
      notaId,busquedaId:c.busquedaId,contactoWeb:web?c.id:null,proyectoSlug:c.proyecto_slug,
      volver,origen:origenVista==='herramientas'&&tool==='visitas'?'historialVisitas':origenVista,avisar:notify
    }}));
  }
  async function action(e) {
    const b=e.target.closest('[data-action]');if(!b)return; const a=b.dataset.action,id=b.dataset.id;
    try {
      if(a==='abrir_nota'){
        const n=notasBandeja('todos').find(n=>n.id===id);
        if(!n)return notify('Esa consulta ya no está disponible.');
        return consultaEnLeads(consultaNota(n),b,!!n.web_id,null,n.id);
      }
      if(a==='nota'&&view==='propiedades')return consultaEnLeads(data.casos.find(c=>c.id===id),b);
      if(view==='agenda'&&a==='abrir_busqueda'){
        const q=data.pedidos.find(p=>p.id===id&&esBusquedaDePerfil(p,p.perfil_id));
        if(!q)return notify('Esa búsqueda ya no está disponible.');
        return consultaEnLeads({perfil_id:q.perfil_id,canal_id:q.canal_id,busquedaId:q.id},b);
      }
      if((['agenda','comunicacion'].includes(view)||view==='herramientas'&&(tool==='visitas'||tool==='pedidos'))&&['trabajar','caso','perfil'].includes(a)){
        if(a==='perfil')return consultaEnLeads({id:null,perfil_id:id,canal_id:data.perfiles.find(p=>p.id===id)?.canal_id},b);
        return consultaEnLeads(data.casos.find(c=>c.id===id),b);
      }
      if(view==='propiedades'&&(a==='actividad_punto'||a==='herramienta'))focoFicha={...b.dataset};
      if(view==='propiedades'&&(a==='consulta_leads'||a==='perfil'||a==='caso')){
        if(a!=='perfil')return consultaEnLeads(data.casos.find(c=>c.id===id),b);
        const p=data.catalogo.find(p=>p.id===detailProperty);
        const casos=data.casos.filter(c=>c.perfil_id===id&&c.propiedad_id===p?.propiedad_id&&c.canal_id===p?.canal_id);
        if(casos.length<=1)return consultaEnLeads(casos[0],b);
        return show('Abrir consulta en Leads',casos.map(c=>button('consulta_leads',date(c.created_at)+' · '+phaseLabel(c)+(c.mensaje?' · '+shortText(c.mensaje):''),c.id)).join(''));
      }
      if(a==='clients_back'){calendarioGeneral.modo='trimestre';cutoff='';calendarPerson='';calendarProperty='';detailProfile='';selectedInterest='';view='cartera';tab='Situación';render();return;}
      if(['copiar_desarrollo','copiar_punto','bajar_punto','actividad_punto','texto_desarrollo'].includes(a)){
        if(!ready||!b.isConnected)return;
        const r=puntosActuales().find(x=>x.id===id&&x.compartir&&['Desarrollo','Propiedad'].includes(x.tipo));
        if(!r)return notify('Actualizá la cartera antes de compartir.');
        if(a==='actividad_punto'){
          fichaY=window.scrollY;regresoCartera=true;
          Object.assign(filtroCanal,inicialCanal,{codigo:r.codigo});
          view='canal';render();window.scrollTo(0,0);return;
        }
        if(a==='texto_desarrollo'){
          const form=$('[data-tool-form]',b.closest('.pa-compartir'));
          form.hidden=!form.hidden;
          if(!form.hidden)$('textarea',form).focus();
          b.setAttribute('aria-expanded',String(!form.hidden));
          return;
        }
        if(a==='bajar_punto')return descargarPunto(r,b);
        b.disabled=true;
        try{
          if(!await verificarSalida(r,b))return;
          if(b.closest('.pd')){
            const url=enlaceDigital(r.codigo);
            try{await navigator.clipboard.writeText(url);notify('Enlace copiado.');}
            catch{show('Copiar enlace','<input readonly aria-label="Enlace" value="'+esc(url)+'">');$('input',modal)?.select();}
          }else window.copiarLink(enlaceDigital(r.codigo),b);
        }finally{b.disabled=false;}
        return;
      }
      if(view==='propiedades'&&a==='consulta_web_leads'){
        const q=fichaVisible?.digitales.find(c=>c.id===id);
        if(!q||q.canal_id&&q.canal_id!==fichaVisible.canal_id)return notify('Esa consulta ya no está disponible.');
        return consultaEnLeads({...q,canal_id:fichaVisible.canal_id},b,true);
      }
      if(view==='propiedades'&&['pdf_cartera','cotizar_lote','cotizar_casa'].includes(a))return abrirDocumento(a==='cotizar_casa'?'casa':a==='cotizar_lote',id,b);
      if(a==='ver_unidad'&&view==='propiedades')return verUnidad(id,b);
      if(a==='desarrollo_open'||a==='property_open'){
        carteraY=window.scrollY;cutoff='';view='propiedades';
        detailProperty=a==='property_open'?id:'';
        detailDevelopment=a==='desarrollo_open'?id:'';
        focoListado={...b.dataset};
        seleccion=inicioFicha();
        seleccion.tab=b.dataset.pdTab||'activity';
        if(seleccion.tab==='lots'&&propertyFilters.q){
          const d=cartera().desarrollos.find(x=>x.key===id);
          if(d&&!pd.buscaUnidad([d.nombre,'Desarrollo',window.panelActivoCanal.puntos().zonas?.get(d.slug)].join(' '),propertyFilters.q))seleccion.lotQ=propertyFilters.q;
        }
        render();
        const destino=seleccion.tab==='cases'?'#neoConsultas':seleccion.tab==='lots'?'#lotes':b.classList.contains('flow')?'.neo-actividad':'';
        if(destino)$(destino)?.scrollIntoView({block:'start'});else window.scrollTo(0,0);
        return;
      }
      if(a==='volver_ficha'||a==='properties_back'){
        view='propiedades';regresoCartera=false;tool='';
        if(a==='properties_back'){detailProperty='';detailDevelopment='';}
        render();restaurarAccion(a==='volver_ficha'?focoFicha:focoListado);window.scrollTo(0,a==='volver_ficha'?fichaY:carteraY);
        if(a==='volver_ficha')retomarPropiedades();
        return;
      }
      if(a==='new_request')return newRequest();
      if(view==='canal'&&a.startsWith('mc_')){
        if(a==='mc_lead')return abrirDesdeCanal(id,b);
        if(a==='mc_limpiar'){hcEstado.situacion='';limpiarCanal();actualizarCanal('mes');return;}
        if(a==='mc_quitar'){
          const f=filtroCanal;
          if(f.figura||f.mes||f.etapa)Object.assign(f,{figura:'',mes:'',etapa:'',pagina:0});
          else if(f.via)Object.assign(f,{via:'',pagina:0});
          else limpiarCanal();
          actualizarCanal('',b);return;
        }
        if(a==='mc_puntos'){
          Object.assign(filtroCanal,inicialCanal);hcEstado.situacion='';actualizarCanal('codigo');
          $('.mc-selector .sp-elegir')?.focus({preventScroll:true});return;
        }
        if(a==='mc_repetir'){animarMes();return;}
        if(['mc_origen','mc_etapa','mc_mes','mc_figura'].includes(a)){seleccionarCanal(a,id,b);return;}
        if(a==='mc_anterior'||a==='mc_siguiente'){
          filtroCanal.pagina=Math.max(0,filtroCanal.pagina+(a==='mc_anterior'?-1:1));actualizarCanal();return;
        }
        const punto=puntosActuales().find(p=>p.codigo===filtroCanal.codigo&&p.compartir);
        if(!punto)return notify('El punto ya no está disponible. Actualizá Mi canal.');
        if(a==='mc_descargar')return descargarPunto(punto,b);
        if(a==='mc_copiar'&&['Desarrollo','Propiedad'].includes(punto.tipo)&&!await verificarSalida(punto,b))return;
        if(a==='mc_copiar')window.copiarLink(enlaceDigital(punto.codigo),b);
        return;
      }
      if(a==='calendar_all'||a==='calendar_profile'){calendarOrigin='';search='';situation='';calendarioGeneral.modo='trimestre';clientReturn=a==='calendar_profile'?id:'';calendarPerson=clientReturn;calendarProperty='';view='cartera';tab='Situación';detailProfile='';cutoff='';render();window.scrollTo(0,0);return;}
      if(a==='calendar_back'){view='cartera';tab='Situación';detailProfile=clientReturn;render();return;}
      if(a==='derive_profile'){const cases=data.casos.filter(c=>c.perfil_id===id&&['borrador','corregir'].includes(c.estado)&&c.seguimiento!=='finalizado');if(cases.length===1)return openIngress(cases[0]);return show('Elegí qué consulta derivar',cases.map(c=>button('enviar_caso',esc(c.propiedad),c.id)).join(''));}
      if(a==='interest_options'){const c=data.casos.find(c=>c.id===id);if(!c)return;return show(c.propiedad,'<p>'+esc(phaseLabel(c))+' · '+esc(sinceText(phaseSince(c)))+'</p>'+(c.motivo?'<p>'+esc(c.motivo)+'</p>':'')+(view==='propiedades'?button('consulta_leads','Abrir consulta en Leads',id):'')+button('tarea_crear','Próximo paso',id)+button('nota','Nota',id)+(c.estado==='aprobada'?button('visita','Solicitar visita',id):['borrador','corregir'].includes(c.estado)&&c.seguimiento!=='finalizado'?button('enviar_caso',c.estado==='corregir'?'Corregir y enviar':'Derivar a Sur',id,true):'')+button('seguimiento','Tu seguimiento',id)+button('pedido','Pedir a Sur',id));}
      if(a==='logout'){await client.auth.signOut();return;}
      if(a==='refresh'){await refresh();return;}
      if(a==='recover'){const r=await api.recover();await refresh();notify(r?.cancelada?'Intento cerrado sin aplicarse.':r?'Operación confirmada y guardada.':api.pending()?'Todavía no hay recibo. Reintentá el mismo formulario; no generes otra solicitud.':'No hay operaciones pendientes.');return;}
      if(a==='cerrar_intento')return show('Resolver el intento pendiente','<p>Se verificará si se guardó. Si todavía no se aplicó, quedará cerrado para poder corregir los datos; aunque llegue tarde, no podrá crear un duplicado.</p>',()=>api.closePending(),'Verificar y resolver');
      if(!ready)return notify('Actualizá la herramienta antes de continuar.');
      if(a==='herramienta'){
        const [key,prop]=id.split(':');
        if(key==='pedidos'){view='comunicacion';requestFilter='todos';modal.close();render();return;}
        let proyecto=null;
        if(prop?.startsWith('desarrollo-')){
          if(!['pdf','material'].includes(key)||b.disabled)return;
          b.disabled=true;
          try{proyecto=await leerProyecto(prop);}
          finally{b.disabled=false;}
          if(!b.isConnected||sesionCerrada)return;
          if(!proyecto)return notify('No se pudo verificar el desarrollo. Actualizá la cartera.');
        }
        if(view==='propiedades'){regresoCartera=true;fichaY=window.scrollY;}
        proyectoHerramienta=proyecto;paginaFotos=0;
        tool=key;toolProperty=prop||toolProperty;view='herramientas';modal.close();render();window.scrollTo(0,0);return;
      }
      if(a==='recorrido'){calendarOrigin='';const c=data.casos.find(c=>c.id===id);if(!c)return;clientReturn=c.perfil_id;calendarPerson=c.perfil_id;calendarProperty=c.propiedad_id;calendarioGeneral.fecha=local(c.created_at).slice(0,10);calendarDay=calendarioGeneral.fecha;journeyScrollDay='';journeyAnchor=null;calendarioGeneral.modo='trimestre';situation='';search='';cutoff='';view='cartera';tab='Situación';detailProfile='';modal.close();render();return;}
      if(a==='trabajar'){calendarioGeneral.modo='todo';cutoff='';detailProfile=data.casos.find(c=>c.id===id)?.perfil_id||data.perfiles.find(p=>p.id===id)?.id||'';forceRecord=id;view='cartera';tab='Situación';situation='';search='';workProperty='';modal.close();render();document.querySelector('[data-record=\"'+id+'\"]')?.scrollIntoView({block:'center'});return;}

      if(a==='entrada')return show('Pantalla de entrada',`<label>Al entrar a tu herramienta<select name="view">${Object.entries(views).map(([k,v])=>`<option value="${k}" ${view===k?'selected':''}>${v[0]}</option>`).join('')}</select></label><p>Esta preferencia se guarda en este navegador.</p>`,v=>{if(views[v.view])localStorage.setItem(entryKey,v.view);},'Guardar preferencia');
      if(a==='agenda_nuevo')return show('Programar próximo paso','<label>Interesado y propiedad<select name="target" data-proximo-paso>'+data.perfiles.map(p=>'<option value="perfil:'+p.id+'">'+esc(p.nombre)+' · búsqueda general</option>'+data.casos.filter(c=>c.perfil_id===p.id&&disponibleParaGestion(c)).map(c=>'<option value="caso:'+c.id+'">'+esc(p.nombre)+' · '+esc(c.propiedad)+'</option>').join('')).join('')+'</select></label>'+field('Acción','titulo')+field('Fecha y hora · Argentina','vence_at','','datetime-local'),v=>{const [kind,id]=v.target.split(':'),entity=(kind==='caso'?data.casos:data.perfiles).find(x=>x.id===id);if(!entity)throw Error('PANEL_DATOS_INVALIDOS');return api.write(kind==='caso'?'tarea_crear':'tarea_perfil',{id,version:entity.version,titulo:v.titulo,vence_at:iso(v.vence_at)});},'Guardar próximo paso');
      if(a==='interesados_propiedad'){const p=data.catalogo.find(p=>p.id===id);if(!p)return;return show('Interesados en '+p.titulo,caseList(data.casos.filter(c=>c.propiedad_id===p.propiedad_id)));}
      if(a==='pdf')return await printProperty(id);
      if(a==='perfil_crear')return irALeads();
      if(a==='perfil_editar')return editProfile(data.perfiles.find(p=>p.id===id));
      if(a==='perfil'){calendarioGeneral.modo='todo';cutoff='';detailProfile=id;view='cartera';tab='Situación';modal.close();render();window.scrollTo(0,0);return;}
      if(a==='enviar_caso')return openIngress(data.casos.find(c=>c.id===id));
      if(a==='pedido_perfil')return newRequest('perfil:'+id);
      if(a==='fotos_pagina'){
        const p=fichaHerramienta(toolProperty),visor=b.closest('[data-galeria-proyecto]');
        if(!visor||!p?.esDesarrollo)return;
        paginaFotos=Number(id);
        visor.innerHTML=recursosProyecto(p).fotos;
        visor.querySelector('[data-fotos-rango]')?.focus({preventScroll:true});
        return;
      }
      if(a==='pedido_desarrollo'){
        const p=fichaHerramienta(id);
        if(!p?.esDesarrollo)return notify('Actualizá la cartera.');
        return show('Pedir material de '+p.titulo,area('Solicitud','detalle'),async v=>{
          const actual=await leerProyecto(id);
          if(!actual||actual.proyecto_id!==p.proyecto_id||actual.canal_id!==p.canal_id||actual.titulo!==p.titulo)throw Error('PANEL_ASIGNACION_NO_VIGENTE');
          // Pedido general de canal. Nunca asociarlo a un comprador, una casa o un lote ficticio.
          return api.write('pedido',{canal_id:p.canal_id,tipo:'pedido',detalle:'Material · Desarrollo '+p.titulo+' ('+p.slug+')\n'+v.detalle});
        },'Enviar');
      }
      if(a==='pedido_material')return newRequest('propiedad:'+id,'Material');
      if(a==='pedido_propiedad')return newRequest('propiedad:'+id,view==='herramientas'&&tool==='zona'?'Zona':'Pregunta');
      if(a==='seguimiento'){
        const c=data.casos.find(c=>c.id===id);
        return show('Tu seguimiento de '+c.propiedad,'<label>Estado<select name="seguimiento">'+['activo','pausa','finalizado'].map(x=>'<option value="'+x+'" '+(x===c.seguimiento?'selected':'')+'>'+({activo:'Activo / reabrir',pausa:'En pausa',finalizado:'Finalizado'})[x]+'</option>').join('')+'</select></label>'+area('Motivo','motivo')+field('Revisar la pausa · Argentina','revisar_at',local(c.revisar_at),'datetime-local',false)+'<p>Este cambio afecta sólo tu trabajo con esta propiedad. El CRM de Sur conserva su estado.</p>',v=>api.write('seguimiento',{id:c.id,version:c.version,...v,revisar_at:iso(v.revisar_at)}));
      }
      if(a==='nota_perfil'||a==='tarea_perfil'){
        const p=data.perfiles.find(p=>p.id===id);
        return show(a==='nota_perfil'?'Nota del cliente':'Próximo paso de la búsqueda',a==='nota_perfil'?area('Nota · Visible para Sur Patagonian','texto'):field('Acción','titulo')+field('Fecha · Argentina','vence_at','','datetime-local'),v=>api.write(a==='nota_perfil'?'nota_compartida_perfil':a,{id:p.id,version:p.version,...v,...(v.vence_at?{vence_at:iso(v.vence_at)}:{})}));
      }
      if(a==='presentar'||a==='materiales'){
        const p=data.catalogo.find(p=>p.id===id);if(!p)return;
        const punto=puntoCasa(p),url=punto&&enlaceDigital(punto.codigo);if(a==='presentar'&&!url)return notify('El enlace existente no está disponible. Actualizá Propiedades.');
        if(a==='materiales')return show('Ficha de '+p.titulo,'<p>'+esc(p.tipo||'')+' · '+esc(p.ciudad||'')+'</p><p>'+esc(pd.precioComercial(p))+'</p><p>Superficie total: '+esc(p.superficie_total??'No informada')+' m² · Cubierta: '+esc(p.superficie_cubierta??'No informada')+' m²</p><p>Dormitorios: '+esc(p.dormitorios??'No informado')+' · Baños: '+esc(p.banos??'No informado')+'</p><p>Materiales y documentación se solicitan a Sur desde esta propiedad.</p>'+requestList(propertyRequests(p))+button('pedido_material','Pedir fotos, ficha o información',id)+button('pdf','Exportar ficha PDF',id)+button('presentar','Texto y enlace',id));
        return show('Texto para presentar la propiedad',area('Texto para compartir','texto',textoCasa(p))+'<p class="pa-url">'+esc(url)+'</p>',async v=>{if(!await verificarSalida(punto,modal,true))throw Error('Punto no disponible');await navigator.clipboard.writeText(publicacionConEnlace(v.texto,url));},'Copiar texto y enlace');
      }
      if(a==='caso'){const c=data.casos.find(c=>c.id===id);if(c){detailProfile=c.perfil_id;view='cartera';tab='Situación';modal.close();render();window.scrollTo(0,0);}return;}
      if(a==='enviar'||a==='reenviar')return openIngress(a==='reenviar'?data.casos.find(c=>c.id===id)||currentCase:null);
      if(a==='pedido')return newRequest(id?'caso:'+id:'');
      if(a==='visita')return requestForm(id,'visita');
      if(a==='nota'||a==='tarea_crear'){
        const c=data.casos.find(c=>c.id===id)||currentCase;
        return show(a==='nota'?'Agregar nota':'Nueva acción',a==='nota'?area('Nota · Visible para Sur Patagonian','texto'):field('Acción','titulo')+field('Fecha y hora · Argentina','vence_at','','datetime-local'),
          v=>api.write(a==='nota'?'nota_compartida':a,{id:c.id,version:c.version,...v,...(v.vence_at?{vence_at:iso(v.vence_at)}:{})}));
      }
      if(a==='tarea') {
        const t=data.tareas.find(t=>t.id===id);
        show(t.titulo,resumenConsulta(casoActual(t.caso_id))+`<label>Qué hiciste<select name="accion"><option value="tarea_completar">La hice</option><option value="tarea_reprogramar">La reprogramo</option><option value="tarea_cancelar">La cancelo</option></select></label>`+area('Resultado o motivo','resultado')+field('Nueva fecha · sólo para reprogramar','vence_at',local(t.vence_at),'datetime-local',false)+'<p role="status" id="paNuevaFecha"></p>',
          v=>api.write(v.accion,{id:t.id,version:t.version,resultado:v.resultado,...(v.accion==='tarea_reprogramar'?{vence_at:iso(v.vence_at)}:{})}));
        const form=modal.querySelector('form'),{accion,vence_at:fecha}=form.elements;
        const aviso=form.querySelector('#paNuevaFecha');
        fecha.setAttribute('aria-describedby',aviso.id);
        const validar=()=>{
          const activa=accion.value==='tarea_reprogramar';
          fecha.disabled=!activa;fecha.required=activa;
          const valor=fecha.value;
          const error=!activa?'':!valor?'Elegí el día y la hora para reprogramar.':
            Date.parse(iso(valor))<=Date.now()?'La fecha sigue vencida. Elegí una fecha futura.':
            valor===local(t.vence_at)?'Elegí una fecha distinta de la actual.':'';
          fecha.setCustomValidity(error);
          fecha.setAttribute('aria-invalid',String(!!error));
          aviso.textContent=error||(activa?'Próxima fecha · '+date(iso(valor)):'');
          aviso.dataset.error=String(!!error);
          return !error;
        };
        accion.onchange=fecha.oninput=fecha.onchange=validar;
        validar();
        form.addEventListener('submit',e=>{
          if(!validar()){e.preventDefault();e.stopImmediatePropagation();fecha.reportValidity();}
        },true);
        return;
      }
      if(a==='cancelar_pedido') {
        const p=data.pedidos.find(p=>p.id===id),c=casoActual(p.caso_id);
        const descripcion=[clasePedido(p),!c&&p.nombre,!c&&p.propiedad,date(p.created_at)].filter(Boolean).join(' · ');
        const inicio=(p.detalle||'').replace(/^(Material|Zona|Pregunta|Condiciones|Búsqueda de propiedades)(?:\s*·\s*|\n)/i,'');
        show('Cancelar solicitud','<p class="sp-contexto pa-solicitud-cancelar">'+esc(descripcion)+'</p>'+resumenConsulta(c)+'<p>'+esc(inicio.slice(0,180))+(inicio.length>180?'…':'')+'</p>'+area('Motivo','respuesta'),
          v=>api.write(a,{id:p.id,version:p.version,respuesta:v.respuesta}),'Cancelar solicitud');
      }
    }catch(error){notify(errorText(error));}
  }
  const editing=()=>modal.open||!!$('#profile dialog[open]')||!!$('#paWork [data-tool-form]:not([hidden]):not(.copynote form),#paWork .copynote[open]')||document.activeElement?.matches('#paWork input,#paWork select:not([data-canal-filtro]),#paWork textarea,#pvEvolDesde,#pvEvolHasta');
  let journeyResize=0;const onJourneyResize=()=>{if(!$('.rr-board')||journeyResize)return;journeyResize=requestAnimationFrame(()=>{journeyResize=0;render();});};window.addEventListener('resize',onJourneyResize);
  let lastInteraction=Date.now();
  const onInteraction=e=>{
    if(e.target===document||e.target?.closest?.('#mainContent,.pa-sidebar,.pa-dialog'))lastInteraction=Date.now();
  };
  const interactionEvents=['pointerdown','keydown','scroll','focusin'];
  interactionEvents.forEach(type=>document.addEventListener(type,onInteraction,{capture:true,passive:true}));
  function enPropiedades(){
    if(document.body.hasAttribute('data-error-panel'))return false;
    const revisandoPedidos=view==='herramientas'&&(tool==='zona'||tool==='material');
    return ready&&!sesionCerrada&&(view==='propiedades'||revisandoPedidos)&&!document.body.classList.contains('ld-active');
  }
  function editandoFicha(){
    return modal.open||!!$('#paWork .copynote[open]')||!!$('#picker')?.shadowRoot?.activeElement?.matches('input,select')||
      document.activeElement?.matches('#paWork input,#paWork textarea,#paWork [contenteditable="true"]');
  }
  function propertyFocus(){
    const el=document.activeElement;
    if(!enPropiedades()||!el?.closest('#paWork'))return null;
    const {pdField,pd,action,id,pdTab}=el.dataset;
    if(action)return ()=>restaurarAccion({action,id,pdTab});
    if(pdField||pd)return ()=>$$('#paWork [data-pd-field],#paWork [data-pd]')
      .find(b=>b.dataset.pdField===pdField&&b.dataset.pd===pd)?.focus({preventScroll:true});
    return null;
  }

  // Si se está escribiendo, reintentar sólo al cerrar o salir del campo.
  let retornoPendiente=false,temporizadorRetorno,ultimaLectura=0,esperaOperacion=false;
  function retomarPropiedades(){
    if(!enPropiedades()||document.hidden)return;
    retornoPendiente=true;esperaOperacion=false;
    reanudarRetorno();
  }
  function reanudarRetorno(){
    if(!retornoPendiente)return;
    clearTimeout(temporizadorRetorno);
    temporizadorRetorno=setTimeout(async()=>{
      if(!enPropiedades()||document.hidden){retornoPendiente=false;return;}
      if(editandoFicha())return;
      if(api.pending()){
        if(!esperaOperacion){esperaOperacion=true;temporizadorRetorno=setTimeout(reanudarRetorno,900);}
        return;
      }
      retornoPendiente=false;ultimaLectura=Date.now();
      const listo=await refresh.alVolver();
      if(listo===false&&enPropiedades()&&!document.hidden){
        retornoPendiente=true;
        if(!editandoFicha()&&!api.pending())reanudarRetorno();
      }
    },Math.max(180,ultimaLectura+1500-Date.now()));
  }
  window.addEventListener('focus',retomarPropiedades);
  document.addEventListener('visibilitychange',retomarPropiedades);
  document.addEventListener('focusout',reanudarRetorno);
  document.addEventListener('toggle',reanudarRetorno,true);
  modal.addEventListener('close',reanudarRetorno);
  const periodic=setInterval(()=>refresh(true),300000);
  window.addEventListener('pagehide',evento=>{
    if(evento.persisted)return;
    clearTimeout(temporizadorRetorno);clearInterval(periodic);
    window.removeEventListener('focus',retomarPropiedades);
    document.removeEventListener('visibilitychange',retomarPropiedades);
    document.removeEventListener('focusout',reanudarRetorno);
    document.removeEventListener('toggle',reanudarRetorno,true);
    modal.removeEventListener('close',reanudarRetorno);
    window.removeEventListener('resize',onJourneyResize);
    interactionEvents.forEach(type=>document.removeEventListener(type,onInteraction,true));
  });
  // Leads volvió a leer las secciones compartidas al guardar. Se mantiene el
  // informe del canal y se descartan las lecturas anteriores que sigan en vuelo.
  function recibirCartera(actor,datos,vivo=false){
    if(uid!==actor||!ready||sesionCerrada)return;
    if(vivo){
      if(Object.keys(datos).every(k=>JSON.stringify(data[k])===JSON.stringify(datos[k])))return;
      // Descartar también una lectura de fondo anterior aplazada por edición.
      refresh.invalidar();
      data=integrarLecturaLeads(data,datos);
      if(document.body.classList.contains('ld-active'))return;
      const visitas=view==='herramientas'&&tool==='visitas';
      if(visitas&&$('#paWork [data-tool-form="visita"]')){
        // Conservar intactos la consulta elegida, la fecha y el borrador.
        const resultado=$('#paWork .pa-tool-result');
        if(resultado)resultado.innerHTML=resultadosVisitas();
        return;
      }
      if(visitas||view==='comunicacion'||view==='agenda'){
        const {scrollX,scrollY}=window,aviso=$('#paNotice')?.textContent;
        render({preserveJourney:true});resize();
        if(aviso)notify(aviso);
        window.scrollTo({left:scrollX,top:scrollY,behavior:'instant'});
      }
      return;
    }
    refresh.invalidar();
    data=integrarLecturaLeads(data,datos);
    if((view==='propiedades'||view==='canal')&&!document.body.classList.contains('ld-active')&&!editing()){
      render({preserveJourney:true});resize();
    }
  }
  return {attach,refresh,setConsultations,preserveView,markChannelUpdated,recibirCartera,estilosListos};
}

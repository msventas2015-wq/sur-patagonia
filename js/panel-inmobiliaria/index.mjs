import {panelAPI,qaPanel,escucharRespuestas} from '../panel-activo-api.mjs?v=respuestas-2812';
import {activarBusqueda,icon} from './propiedades.mjs';
import {diaArgentino,SECCIONES,CAMINO,CRM,TEMPERATURAS,ETAPAS_CONSULTA,fecha,fechaCita,fechaCompleta,lapso,instante,construirTablero,construirFicha,hechosDeFicha,nombreInmobiliaria,coincidencias,comando,tituloLote,destinoCaso,leerLotesAsignados} from './tablero.mjs?v=respuestas-2812';
import {identidadCanal,puntosDeConsultas} from './canal.mjs';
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
const iconoContador=clave=>{
 if(clave==='sur')return insigniaSur('neo-kicon');
 const trazos={
 '':'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1.5c0-3 2.5-4.5 6.5-4.5s6.5 1.5 6.5 4.5V20M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.5.7 3.5 2 3.5 4V20"/>',
 calientes:'<path d="M12 2c.7 5.2-7 7-7 12.5a7 7 0 0 0 14 0c0-4-1.7-7.4-4.3-9 .6 3.1-.7 4.2-1.6 4.6C14.5 6.8 13.5 3.5 12 2Z"/><path d="M12 21.5c-3.2 0-4-3.9 0-8 4 4.1 3.2 8 0 8Z"/>',
 sin_derivar:'<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.8 2.2"/>'};
 return '<svg class="neo-new neo-kicon" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+trazos[clave]+'</svg>';
};
export const escapar=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const esc=escapar;
const button=(label,action,id='',cls='')=>`<button type="button" class="ld-button ${cls}" data-ld="${action}" data-id="${esc(id)}">${label}</button>`;
const options=(rows,value,label,selected)=>rows.map(r=>`<option value="${esc(value(r))}"${value(r)===selected?' selected':''}>${esc(label(r))}</option>`).join('');
// Misma paleta y asignación por propiedad que colaboradores/index.html (§8.2).
const PALETA_PROPIEDADES=['#ff4088','#ccff00','#8820c0','#ff9500','#8e1f63','#7dff36','#ff6830','#00c8ff','#d030c0','#ffd428','#c890f0','#00ffd5','#ff4a5a','#9d4eff','#eaff5c','#b840e0','#00e676','#ff6bd6','#ff3d3d','#14e6e6','#0097a7','#155e5e','#ff6d00','#d4a017','#e574a0'];
// Colores propios de este panel: sin cálidos ni colores próximos a sus conceptos.
const coloresPropiedad=new Map();
const reservados=[...Object.values(CRM).map(s=>s.color),'#6f6b72',...Object.values(TEMPERATURAS).map(t=>t.color),'#d9d4ca','#9aa7b2','#c9a84c','#e8c96a'];
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const distancia=(a,b)=>Math.hypot(...rgb(a).map((v,i)=>v-rgb(b)[i]));
function lab(c){const [r,g,b]=rgb(c).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});const [x,y,z]=[(.4124564*r+.3575761*g+.1804375*b)/.95047,.2126729*r+.7151522*g+.072175*b,(.0193339*r+.119192*g+.9503041*b)/1.08883].map(v=>v>216/24389?Math.cbrt(v):(24389/27*v+16)/116);return [116*y-16,500*(x-y),200*(y-z)];}
const distanciaLab=(a,b)=>Math.hypot(...lab(a).map((v,i)=>v-lab(b)[i]));
function calido(c){const [r,g,b]=rgb(c),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;if(!d)return false;let h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;h=(h*60+360)%360;return h>=15&&h<=85;}
const paletaPanel=PALETA_PROPIEDADES.filter(c=>!calido(c)&&reservados.every(r=>distancia(c,r)>=80&&distanciaLab(c,r)>=30));
export function colorPropiedad(id){
 if(!id)return null;if(coloresPropiedad.has(id))return coloresPropiedad.get(id);
 let h=0x811c9dc5;for(const c of String(id)){h^=c.charCodeAt(0);h=(h*0x01000193)>>>0;}
 const usados=[...coloresPropiedad.values()].filter(Boolean);
 const candidatos=paletaPanel.map((_,i)=>paletaPanel[(h+i)%paletaPanel.length]).filter(c=>usados.every(u=>distancia(c,u)>=80&&distanciaLab(c,u)>=30));
 // Si se agota la paleta distinguible, se informa la falta: nunca se repite un color parecido.
 const color=candidatos[0]||null;coloresPropiedad.set(id,color);return color;
}
function prepararColores(data){[...new Set([...(data.catalogo||[]).map(p=>p.propiedad_id),...(data.casos||[]).map(p=>p.propiedad_id)].filter(Boolean))].sort().forEach(colorPropiedad);}
export function nombrePropiedad(v){return String(v||'Propiedad no informada').split(/(\s+)/).map((w,i)=>/^[\p{L}\p{N}]/u.test(w)&&w===w.toLocaleUpperCase('es-AR')?w.charAt(0).toLocaleUpperCase('es-AR')+w.slice(1).toLocaleLowerCase('es-AR'):w).join('').replace(/\b(De|Del|En|Con|Y|A)\b/g,(w,_,offset)=>offset>0?w.toLowerCase():w);}
const punto=id=>{const color=colorPropiedad(id);return !id?'':color?`<i class="ld-dot" style="background:${color}" aria-hidden="true"></i>`:'<span class="ld-color-missing" title="Color distintivo no disponible">◇</span>';};
const fechaRegistro=v=>instante(v)===null?'Fecha no registrada':new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',day:'numeric',month:'short',year:'numeric'}).format(new Date(v)).replaceAll('.','').replaceAll(' de ',' ');
const fechaHora=v=>instante(v)===null?'Fecha no registrada':new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(v)).replaceAll('.','');
const temperaturaHTML=c=>`<span class="ld-tg" style="background:${TEMPERATURAS[c.temperatura.valor].color}">${TEMPERATURAS[c.temperatura.valor].nombre}</span>`;
const situacion=q=>q.salida||(q.caso.estado==='borrador'?'Cargada':q.caso.estado==='enviada'?'Derivada a Sur':(q.caso.estado==='aprobada'?CRM[q.caso.estado_crm]:q.etapa)?.nombre)||'Estado no informado';
const colorConsulta=q=>q.salida?'#7b7f88':q.caso.estado==='borrador'?'#d9d4ca':q.caso.estado==='enviada'?'#8a8a82':CRM[q.caso.estado_crm]?.color||'#7b7f88';
const pill=(texto,color)=>`<span class="ld-pill" style="color:${color};border:1px solid color-mix(in srgb,${color} 45%,transparent);background:color-mix(in srgb,${color} 11%,transparent)">${esc(texto)}</span>`;
const badge=q=>pill(situacion(q),colorConsulta(q));
function logoMarca(data,id=data.canales?.[0]?.id||data.marca?.[0]?.id){const m=data.marca?.find(m=>m.id===id);return typeof m?.logo==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(m.logo)?m.logo:null;}
function cabecera(data,cargar=false,canalId){return `<header class="ld-idn">${firmaAgencia(data,"Leads",canalId)}${cargar?button('Cargar cliente','cliente','','ld-primary ld-load'):''}</header>`;}
const firmaCRM='<span class="lc-marca-sur"><img class="lc-isotipo" alt="" width="309" height="169" src="/assets/logos/picos-blanco.png"><img class="lc-nombre-sur" alt="Sur Patagonian" width="4429" height="508" src="/assets/logos/logo-horizontal-blanco.png"></span>';
export function renderCamino(q,ahora=Date.now(),detalle=false,nombre='Inmobiliaria',acceso=''){
 const actual=!q.salida?q.etapa?.id:null;
 const etapa=s=>{
  const on=q.recorridas.has(s.id),cur=actual===s.id,date=q.fechas[s.id],label=s.nombre;
  const color=s.id==='inmobiliaria'?'#d9d4ca':s.id==='enviada'?'#8a8a82':s.color;
  const anterior=on&&!cur&&date;
  const ayuda=anterior?' tabindex="0" data-fecha-paso="'+esc(fechaRegistro(date))+'" aria-label="'+esc(label+' · '+fechaRegistro(date))+'"':'';
  const desde=cur?'<br><span class="ld-g">'+(date?'desde '+esc(fecha(date)).replace(' ','&nbsp;'):'Fecha no registrada')+'</span>':'';
  return `<div class="ld-b${cur?' ld-current':''}"${cur?' aria-current="step"':''}${ayuda}><i style="background:${on?(s.id==='inmobiliaria'||s.id==='enviada'?'#d9d4ca':color):'rgba(255,255,255,.1)'}"></i><span${on?' style="color:'+color+(cur?';font-weight:700':'')+'"':''}>${label}${desde}</span></div>`;
 };
 if(q.caso.estado==='rechazada'){
  return `<div class="ld-tr" aria-label="Camino de la consulta">
   <div><div class="ld-lb">Gestión de ${esc(nombre)}</div><div class="ld-bars ld-agency-bars">${CAMINO.slice(0,2).map(etapa).join('')}</div></div>
   <div class="ld-sep" aria-hidden="true"></div>
   <div><div class="ld-lb">${firmaCRM}${acceso}</div><p class="ld-g">Sin ingreso al CRM</p></div>
  </div>`;
 }
 const flujo=q.caso.web?
  `<div class="ld-tr ld-web-pasos" aria-label="Camino de la consulta"><div><div class="ld-lb">${firmaCRM}${acceso}</div><div class="ld-bars ld-sur-bars">${CAMINO.slice(2).map(etapa).join('')}</div></div></div>`:
  `<div class="ld-tr" aria-label="Camino de la consulta"><div><div class="ld-lb">${'Gestión de '}${esc(nombre)}</div><div class="ld-bars ld-agency-bars">${CAMINO.slice(0,2).map(etapa).join('')}</div></div><div class="ld-sep" aria-hidden="true"></div><div><div class="ld-lb">${firmaCRM}${acceso}</div><div class="ld-bars ld-sur-bars">${CAMINO.slice(2).map(etapa).join('')}</div></div></div>`;
 const incompleta=q.caso.estado==='aprobada'&&(!CRM[q.caso.estado_crm]||q.caso.estado_crm==='descartado');
 return `${flujo}${incompleta?badge(q):''}${q.caso.estado==='enviada'?`<p class="ld-wait">${q.entrada?`Esperando aprobación de Sur Patagonian desde ${esc(fecha(q.entrada))} (${esc(lapso(q.entrada,ahora))})`:'Fecha de envío no registrada'}</p>`:''}${q.salida&&q.caso.estado_crm==='descartado'?`<p class="ld-exit">${q.caso.motivo?esc(q.caso.motivo):'Motivo no registrado'}</p>`:''}${!q.salida&&q.caso.estado==='aprobada'&&q.entrada&&ahora-instante(q.entrada)>=30*86400000?`<p class="ld-age">${esc(situacion(q))}, sin avances ${esc(lapso(q.entrada,ahora))}</p>`:''}`;
}
function compromiso(q,ahora,detalle=false){const futuras=q.compromisos.filter(p=>instante(p.fecha_confirmada)>ahora);const rows=detalle?q.compromisos:futuras.slice(0,1);return rows.map(p=>`<div class="ld-comp"><span class="ld-rot">${instante(p.fecha_confirmada)>ahora?'Próxima visita':'Visita confirmada'}</span><span style="color:#f5f3f0;font-weight:600">${esc(fechaHora(p.fecha_confirmada))}</span>${instante(p.fecha_confirmada)<=ahora?'<span class="ld-g">Sin resultado registrado</span>':''}</div>`).join('');}
const estadosDerivacion = {
 enviada:'Pendiente de validación por Sur', corregir:'Sur solicitó una corrección',
 aprobada:'Aprobada por Sur', rechazada:'Rechazada por Sur'
};

const avisoSinLeer='Nota de Sur sin leer';
const puntoSinLeer=mostrar=>mostrar?'<i class="lc-sin-leer" role="img" aria-label="'+avisoSinLeer+'" title="'+avisoSinLeer+'"></i>':'';
const puntoLead=c=>puntoSinLeer(c.consultas.some(q=>q.sinLeer.length));
function estadoNotas(q){
 const n=q.pendientesNota;
 if(n)return '<small class="lc-pendiente">'+(n===1?'Esperando respuesta de Sur':n+' notas esperan respuesta de Sur')+'</small>';
 return q.conRespuesta?'<small class="lc-respondida">Sur respondió</small>':'';
}
function consulta(q,ahora,nombre){
 const {web,estado,motivo,estado_crm}=q.caso;
 const ref=referenciaLead(q);
 const decision=!web&&estadosDerivacion[estado];
 const respuesta=decision&&estado!=='enviada';
 const accion=(estado==='corregir'?'Responder · ':'')+ref+' · '+ingresoConsulta(q.caso);
 const detalle=respuesta&&motivo&&estado_crm!=='descartado'?' · '+esc(motivo):'';
 const aviso=respuesta&&estado!=='aprobada'?`<div class="ld-decision">${esc(decision)}${detalle}</div>`:'';
 const avisos=aviso+(q.pendientesNota?estadoNotas(q):'')+compromiso(q,ahora);
 const etapa=estado_crm==='visita_realizada'?'Visita':situacion(q);
 const idAvisos='ld-avisos-'+esc(q.id);
 const acceso=`<span class="ld-referencia"><time>${esc(ingresoConsulta(q.caso))}</time>${puntoSinLeer(q.sinLeer.length)}${estado==='corregir'?'<span class="ld-link">Responder</span>':''}</span>`;
 return `<section class="ld-q lc-fila ld-resumen-caso" role="button" tabindex="0" data-ld="${respuesta?'respuesta-sur':'abrir-consulta'}" data-id="${esc(q.id)}" aria-label="${esc(accion+' · '+nombrePropiedad(q.propiedad)+' · '+etapa+(q.sinLeer.length?' · '+avisoSinLeer:''))}"${avisos?` aria-describedby="${idAvisos}"`:''}>
   <div class="lc-dupla ${web?'lc-web':'lc-manual'}">
     ${lecturaConsulta(q,false)}
     <div class="lc-crm">
       ${renderCamino(q,ahora,false,nombre,acceso)}
       ${avisos?`<div id="${idAvisos}" style="display:contents">${avisos}</div>`:''}
     </div>
   </div>
 </section>`;
}
function resumenCliente(c,data,ahora,nombre){
 const busquedas=busquedasCliente(data,c.perfil.id).filter(p=>!['cancelado','declinado'].includes(p.estado))
  .sort((a,b)=>instante(b.created_at)-instante(a.created_at));
 const filas=[...c.activas,...c.terminadas].map(q=>consulta(q,ahora,nombre)).join('');
 return `<article class="ld-cd ld-client" data-client="${esc(c.perfil.id)}"><div class="ld-band" style="background:${TEMPERATURAS[c.temperatura.valor].color}"></div><div class="ld-ci"><header class="ld-top"><div class="ld-identidad"><div class="ld-nombre-fila"><button type="button" class="ld-nm ld-client-name" data-ld="abrir" data-id="${esc(c.perfil.id)}" title="Ver ficha del cliente"${c.consultas.some(q=>q.sinLeer.length)?' aria-label="'+esc(c.perfil.nombre||'Nombre no informado')+' · '+avisoSinLeer+'"':''}>${esc(c.perfil.nombre||'Nombre no informado')}${puntoLead(c)}</button>${temperaturaHTML(c)}</div>${puntosDeConsultas(c.consultas.map(q=>({caso:!q.caso.web})),true)}<div class="ld-mt">Registrado el ${esc(fechaRegistro(c.perfil.created_at))}${c.regreso?'<br>Volvió a consultar el '+esc(fecha(c.regreso)):''}</div></div><div class="ld-last"><div class="ld-mt" style="margin:0">Último movimiento</div><b title="${esc(fechaCompleta(c.ultimoMovimiento))}">${c.ultimoMovimiento?esc(lapso(c.ultimoMovimiento,ahora)):'Sin fecha registrada'}</b></div></header><div class="neo-consultas">${filas}
  ${busquedas.length?'<div class="ld-busquedas-resumen"><h3>Búsquedas</h3>'+busquedas.map(busquedaResumen).join('')+'</div>':''}
  ${!filas&&!busquedas.length?'<div class="ld-fin">Sin consultas registradas</div>':''}</div></div></article>`;
}
const estadoBusqueda=p=>({enviado:'Esperando respuesta',respondido:'Respondida',cancelado:'Cancelada',declinado:'Declinada'})[p.estado]||'Estado no informado';
function tituloBusqueda(p){const zona=(p.detalle||'').match(/(?:^|\n)Zona:\s*([^\n]+)/)?.[1];if(zona)return 'Búsqueda en '+zona.trim();return (p.detalle||'').replace(/^Búsqueda de propiedades\s*[:·—-]?\s*/,'').split('\n')[0].split(' · «')[0]||'Búsqueda de propiedades';}
function busquedasCliente(data,id){return (data.pedidos||[]).filter(p=>p.perfil_id===id&&!p.caso_id&&p.tipo==='pedido'&&/^Búsqueda de propiedades/.test(p.detalle||''));}
function detalleBusqueda(p){
 const titulo=tituloBusqueda(p),pedido=(p.detalle||'').replace(/^Búsqueda de propiedades\s*[:·—-]?\s*/,'').trim();
 const resto=pedido===titulo?'':pedido.startsWith(titulo+'\n')?pedido.slice(titulo.length).trim():pedido;
 return resto?'<p class="ld-msg ld-search-detail">'+esc(resto)+'</p>':'';
}
function busquedaResumen(p){return `<section class="ld-q"><header class="ld-qh"><span>${esc(tituloBusqueda(p))}<small>pedida el ${esc(fecha(p.created_at))}</small></span>${pill(estadoBusqueda(p),'#8a8a82')}</header>${p.respuesta?`<div class="ld-comp ld-g">${esc(p.respuesta)}</div>`:''}</section>`;}
// Proyección de lectura. Los comandos siguen trabajando sobre las filas de la API.
// Solo el vínculo con un contacto del mismo canal permite unir web y carga manual.
function conConsultasWeb(data){
 const canal=globalThis.panelActivoCanal;
 if(!canal?.current||!canal.puntos)return data;
 const {contactos=[],traza=[]}=canal.current(),{referencias=[]}=canal.puntos();

 const canales=new Set((data.canales||[]).map(c=>c.id));
 const puntos=new Map(referencias.filter(r=>r.codigo&&canales.has(r.canal_id)).map(r=>[r.codigo,r]));
 const perfiles=[...data.perfiles],casos=[...data.casos];
 const porId=new Map(perfiles.map(p=>[p.id,p]));
 const contactosPorId=new Map(contactos.map(c=>[c.id,c]));
 const fechasEstado=new Map();
 for(const mv of traza||[]){
   const fecha=mv.fecha_evento||mv.fecha_evento_publica;
   if(!mv.contacto_id||!fecha||instante(fecha)===null)continue;
   if(mv.canal_id&&mv.canal_id!==puntos.get(contactosPorId.get(mv.contacto_id)?.canal_ref)?.canal_id)continue;
   const key=mv.contacto_id+'|'+(mv.estado_publico||mv.estado_nuevo);
   if(!fechasEstado.has(key)||instante(fecha)>instante(fechasEstado.get(key)))fechasEstado.set(key,fecha);
 }

 const vinculados=new Set(),personas=new Map(),orden=new Map();
 const clave=(id,persona)=>id+'|'+persona;
 for(const caso of casos){
  if(!caso.contacto_id)continue;
  vinculados.add(clave(caso.canal_id,caso.contacto_id));
  const persona=contactosPorId.get(caso.contacto_id)?.persona_id;
  const perfil=porId.get(caso.perfil_id);
  if(!persona||perfil?.canal_id!==caso.canal_id)continue;
  const k=clave(caso.canal_id,persona);
  personas.set(k,personas.has(k)&&personas.get(k)!==perfil?null:perfil);
 }
 const lotes=new Map((data.lotes_asignados||[]).map(l=>[clave(l.canal_id,l.lote_id),l]));
 for(const c of contactos.slice().sort((a,b)=>instante(a.created_at)-instante(b.created_at)||String(a.id).localeCompare(String(b.id)))){
  const punto=puntos.get(c.canal_ref);
  if(!punto||c.origen!=='web'||!c.id||c.canal_id&&c.canal_id!==punto.canal_id)continue;
  const canal_id=punto.canal_id,k=clave(canal_id,c.id);
  if(vinculados.has(k))continue;
  vinculados.add(k);
  const persona=clave(canal_id,c.persona_id||'contacto:'+c.id);
  let p=personas.get(persona);
  if(!p){
   p={id:'digital:'+persona,canal_id,nombre:c.nombre,created_at:c.created_at||c.fecha,soloWeb:true,identificada:!!c.persona_id||data.canales.find(r=>r.id===canal_id)?.totales_historicos?.sin_correo===0,primeraWeb:true,primeraSinHora:!c.created_at};
   perfiles.push(p);personas.set(persona,p);
  }
  const numero=(orden.get(p.id)||0)+1;
  orden.set(p.id,numero);
  const lote=c.lote_id&&lotes.get(clave(canal_id,c.lote_id));
  const via=['qr','link'].includes(c.canal_via)?c.canal_via:null;
  const codigo=punto.codigo;
  const prefijo=nombreInmobiliaria(data,canal_id)+' → ';
  const origen=punto.nombre?.startsWith(prefijo)?punto.nombre.slice(prefijo.length):punto.nombre;
  casos.push({
   id:'web:'+k,web:true,numero,perfil_id:p.id,canal_id,contacto_id:c.id,
   fechasPublicas:Object.fromEntries(CAMINO.slice(2).map(s=>[s.id,fechasEstado.get(c.id+'|'+s.id)||(s.id==='visita'?fechasEstado.get(c.id+'|visita_realizada'):null)]).filter(([,v])=>v&&instante(v)<=Date.now())),
   created_at:c.created_at||c.fecha,horaRegistrada:!!c.created_at,estado:'aprobada',estado_crm:c.estado,estado_desde:fechasEstado.get(c.id+"|"+c.estado)||(c.estado==="cerrado"?c.fecha_cierre:null),
   mensaje:c.mensaje,via,codigo,punto:origen,
   ruta:via?(globalThis.location?.origin||'')+'/r/'+encodeURIComponent(codigo)+(via==='link'?'?via=link':''):'',
   propiedad_id:c.propiedad_id,lote_id:c.lote_id,proyecto_slug:c.proyecto_slug,
   proyecto_nombre:lote?.proyecto_nombre,manzana:lote?.manzana,lote_numero:lote?.lote_numero,
   propiedad:c.propiedades?.titulo||c.propiedad||punto.nombre||'Consulta general'
  });
 }
 return {...data,perfiles,casos};
}
export function renderTablero(data,state={}){
 data=conConsultasWeb(data);
 prepararColores(data);const ahora=state.ahora??Date.now(),m=construirTablero(data,{...state,ahora}),nombre=nombreInmobiliaria(data);
 const props=[...new Map((data.casos||[]).map(c=>[c.lote_id||c.propiedad_id,c])).values()];
 const opcionPropiedad=c=>{
  const titulo=nombrePropiedad(destinoCaso(c));
  if(!c.lote_id)return titulo;
  const [proyecto,...resto]=titulo.split(' · ');
  return resto.length?resto.join(' · ').replace(/^Manzana /i,'Mz ').replace(/,\s+(?=Lote )/i,' · ')+' · '+proyecto:titulo;
 };
 const filtro=(titulo,contenido)=>`<div><label>${titulo}${contenido}</label></div>`;
 const select=(name,rows,selected)=>`<select class="ld-inp" name="${name}">${options(rows,x=>x[0],x=>x[1],selected||'')}</select>`;
 const etapas=Object.entries(ETAPAS_CONSULTA);
 const filtroEtapa=`<select class="ld-inp" name="etapa">
   <option value="">Todas</option>
   <optgroup label="Fichas sin mail"><option value="provisionales"${state.etapa==='provisionales'?' selected':''}>Provisionales</option></optgroup>
   <optgroup label="Etapa de la consulta">${options(etapas.filter(([id])=>id),x=>x[0],x=>x[1],state.etapa||'')}</optgroup>
 </select>`;
 // La página se calcula después de los filtros y del orden, sin alterar los totales.
 const porPagina=10,total=m.visibles.length,paginas=Math.ceil(total/porPagina);
 const indice=state.ancla?m.visibles.findIndex(c=>c.perfil.id===state.ancla):-1;
 const pagina=Math.max(0,Math.min(paginas-1,indice>=0?Math.floor(indice/porPagina):state.pagina||0));
 const inicio=pagina*porPagina,fin=Math.min(total,inicio+porPagina);
 const filas=m.visibles.slice(inicio,fin);
 const flecha=(avance)=>`<button type="button" data-ld="pagina" data-id="${pagina+avance}" aria-label="${avance>0?'Clientes siguientes':'Clientes anteriores'}"${pagina+avance<0||pagina+avance>=paginas?' disabled':''}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${avance>0?'M9 5l7 7-7 7':'M15 5l-7 7 7 7'}"/></svg></button>`;
 const provisionales=m.visibles.filter(c=>!c.perfil.email&&!c.perfil.soloWeb).length;
 const detalleProvisorias=provisionales?(provisionales===1?'1 provisional':provisionales+' provisionales'):'';
 const cantidadVisible=paginas>1?`${inicio+1}–${fin} de ${total} fichas`:total===1?'1 ficha':total+' fichas';
 const resumenFichas=provisionales===total&&total>0?cantidadVisible+(total===1?' provisional':' provisionales')
   :cantidadVisible+(provisionales?'<small>Incluye '+detalleProvisorias+'</small>':'');
 const pasos=`<nav class="ld-pasos" aria-label="Páginas de clientes">${paginas>1?flecha(-1):''}<span role="status">${resumenFichas}</span>${paginas>1?flecha(1):''}</nav>`;
 const historico=data.canales?.find(c=>c.totales_historicos)?.totales_historicos;
 const identificados=historico?.consultas===data.casos.length&&Number.isSafeInteger(historico.clientes)
   ?historico.clientes:m.clientes.filter(c=>c.perfil.email||c.perfil.identificada).length;
 const bloques=[['','Clientes únicos',identificados,'#14171b','#f5f3f0'],['calientes','Calientes',m.conteosBloques.calientes,'#E24B4A','#fff'],['sur','En Sur Patagonian',m.conteosBloques.sur,'#9aa7b2','#0d1014'],['sin_derivar','Sin derivar',m.conteosBloques.sin_derivar,'#d9d4ca','#0d1014']];
 return `${cabecera(data,true)}<div class="ld-kp" aria-label="Filtrar clientes">${bloques.map(([id,nombre,total,fondo,texto])=>`<button class="ld-k" style="--counter-bg:${fondo};--counter-fg:${texto}" data-ld="bloque" data-id="${id}" aria-pressed="${(state.bloque||'')===id}"><b>${total}</b><span>${nombre}</span>${iconoContador(id)}</button>`).join('')}</div>
 <div class="ld-filt">${filtro('Buscar',`<input class="ld-inp" type="search" name="busqueda" placeholder="Nombre, email o teléfono" value="${esc(state.busqueda||'')}">`)}${filtro('Temperatura',select('grupo',[['','Todas'],['caliente','Calientes'],['nuevo','Nuevos'],['frio','Fríos']],state.grupo))}${filtro('Propiedad',select('propiedad',[['','Todas'],...props.map(c=>[c.lote_id||c.propiedad_id,opcionPropiedad(c)])],state.propiedad))}${filtro('Etapa',filtroEtapa)}${filtro('Ordenar por',select('orden',[['prioridad','Prioridad'],['movimiento','Movimiento más reciente'],['registro-desc','Registro, más nuevos'],['registro-asc','Registro, más antiguos']],state.orden||'prioridad'))}</div>
 ${state.busqueda||state.grupo||state.propiedad||state.etapa||state.bloque?`<div class="ld-filter-reset">${button('Limpiar filtros','limpiar-filtros','','ld-link')}</div>`:''}
 ${`<div class="neo-new neo-lead-head"><span>Clientes de ${esc(nombre)}</span><span>Consultas y seguimiento</span>${pasos}</div>`}<div class="ld-list ld-client-list" data-pagina="${pagina}">${filas.map(c=>resumenCliente(c,data,ahora,nombre)).join('')||'<p class="ld-empty">No hay clientes con estos filtros.</p>'}</div><div class="ld-list-footer">${paginas>1?pasos:''}${button('Actualizar','actualizar','','ld-link')}</div>`;
}
function respuestaNota(n){
 if(!n?.pedir_respuesta)return '';
 if(!n.respondida_at)return '<strong class="lc-pendiente">Esperando respuesta de Sur</strong>';
 return `<div class="lc-respuesta-nota"><strong>Sur Patagonian</strong> <time>${esc(fechaHora(n.respondida_at))}</time><p>${esc(n.respuesta)}</p></div>`;
}
function listaHechos(hechos,nombre,pedidos=[],ahora=Date.now(),notaInicial=null){
 const fechaVisible=h=>instante(h.fechaHecho)!==null?h.fechaHecho:h.created_at;
 const ordenados=hechos.slice().sort((a,b)=>(instante(fechaVisible(b))??-Infinity)-(instante(fechaVisible(a))??-Infinity));
 const item=h=>{const date=fechaVisible(h),titulo=h.propiedadMostrada?'Mostró otra propiedad: '+nombrePropiedad(h.propiedadMostrada):h.notaConsulta?CRM[h.notaConsulta.etapa]?.nombre||({borrador:'Cargada',enviada:'Derivada',corregir:'En corrección',rechazada:'Rechazada'})[h.notaConsulta.etapa]||'Nota':h.esNota?'Nota de '+nombre:h.accion==='realizar'?'Resultado de la visita':h.titulo.replace(/\bSur\b(?! Patagonian)/g,'Sur Patagonian').replace('Seguimiento registrado','Seguimiento');return `<li class="ld-ent" ${h.notaConsulta?.id?`data-id-nota="${esc(h.notaConsulta.id)}" `:''}data-etapa-nota="${esc(h.notaConsulta?.etapa)}"${h.notaConsulta?.pedir_respuesta&&!h.notaConsulta.respondida_at?' data-espera':''}><div class="ld-d1"><time${date?' datetime="'+esc(date)+'"':''}>${date?esc(fechaHora(date)):'Fecha original no registrada'}</time><strong class="ld-who" style="color:${h.autor==='Sur Patagonian'?'#9aa7b2':'#d9d4ca'}">${esc(h.autor==='Sur Patagonian'?'Sur Patagonian':h.autor==='Inmobiliaria'?nombre:h.autor||'Autor no informado')}</strong></div><div><div class="ld-tt${h.esNota?' ld-note-title':''}">${esc(titulo)}${h.privada?'<span class="ld-priv">Privada · Solo la inmobiliaria</span>':''}</div>${h===notaInicial?button('Ver la primera nota','ver-inicial','','ld-link lc-ver-inicial'):h.texto&&!String(h.id).startsWith('crm:')?`<p>${esc(h.texto)}</p>`:''}${respuestaNota(h.notaConsulta)}${h.accion==='coordinar'&&pedidos.some(p=>p.id===h.pedido_id&&p.tipo==='visita'&&p.estado==='coordinada'&&instante(p.fecha_confirmada)<=ahora)?'<p class="ld-g">Sin resultado registrado</p>':''}</div></li>`;};
 return ordenados.length?`<ol class="ld-timeline">${ordenados.slice(0,5).map(item).join('')}</ol>${ordenados.length>5?`<details open class="ld-older"><summary>${ordenados.length===6?'1 hecho anterior':(ordenados.length-5)+' hechos anteriores'}</summary><ol class="ld-timeline">${ordenados.slice(5).map(item).join('')}</ol></details>`:''}`:'<p class="ld-empty">Sin hechos registrados.</p>';
}
export function consultaDeCartera(data,ref){
 const {casoId,perfilId,canalId,propiedadId,loteId}=ref;
 if(!casoId||!perfilId||!canalId||!(propiedadId||loteId))return null;
 if(!data.perfiles.some(p=>p.id===perfilId&&p.canal_id===canalId))return null;
 return data.casos.find(c=>c.id===casoId&&c.perfil_id===perfilId&&c.canal_id===canalId&&
  (c.propiedad_id??null)===(propiedadId??null)&&(c.lote_id??null)===(loteId??null))||null;
}
const referenciaLead=q=>!q.caso.web?'Carga manual':q.caso.via==='link'?'Enlace':q.caso.via==='qr'?'QR':'Vía no registrada';
function ingresoConsulta(c){
 const dia=fechaRegistro(c.created_at);
 if(instante(c.created_at)===null||!(c.web?c.horaRegistrada:/[T ]\d{2}:\d{2}/.test(c.created_at)))return dia;
 return dia+' · '+new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(c.created_at));
}
function marcaOrigen(c,clase){
 const via=c.web?(['qr','link'].includes(c.via)?c.via:'sin-dato'):'manual';
 const texto={qr:'QR',link:'Enlace',manual:'Carga manual'}[via]||'Vía no registrada';
 const conIcono=via!=='sin-dato';
 return `<span class="${clase}" data-via="${via}">${conIcono?via==='manual'?'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l1.1-5.1L16.4 3.6a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L8.1 19.9 3 21ZM14.3 5.7l4 4M12 21h9"/></svg>':icon(via):''}${texto}</span>`;
}
function selectorConsultas(f){
 // El motivo sólo distingue consultas manuales que coinciden en inmueble y día.
 const porDia=new Map(),dia=q=>q.propiedadId+'|'+fechaRegistro(q.caso.created_at);
 for(const q of f.consultas)if(!q.caso.web)porDia.set(dia(q),(porDia.get(dia(q))||0)+1);
 const motivoBreve=q=>{
  if(q.caso.web||porDia.get(dia(q))<2)return '';
  const texto=(q.mensajeOriginal||q.caso.mensaje||'').trim();
  return texto?'<span class="ld-motivo">'+esc(texto)+'</span>':'';
 };
 const filas=f.consultas.slice().sort((a,b)=>instante(b.caso.created_at)-instante(a.caso.created_at));
 const fila=q=>{
  const c=q.caso;
  const rechazada=c.estado==='rechazada';
  const notas=q.notas?'<small>'+q.notas+(q.notas===1?' nota':' notas')+'</small>':'';
  const puntoEntrada=c.web&&(!c.punto||nombrePropiedad(c.punto)!==nombrePropiedad(c.proyecto_nombre||q.propiedad))?'<small>'+esc(c.punto||'Origen no identificado')+'</small>':'';
  const barras=CAMINO.slice(c.web?2:0).map(s=>'<i'+(q.recorridas.has(s.id)?' style="background:'+s.color+'"':'')+'></i>').join('');
  const pendientes=f.pedidos.filter(p=>p.caso_id===c.id&&p.estado==='enviado');
  const aviso=pendientes.length?'<small class="lc-pendiente">'+(pendientes.length===1?'Pendiente de Sur':pendientes.length+' pendientes de Sur')+'</small>':'';
  const respuesta=c.web?'Atiende Sur':({enviada:'En validación',corregir:'Pide corrección',aprobada:'Aprobada',rechazada:c.motivo?'Ver motivo':'—'})[c.estado]||'Sin derivar';
  const fechaAlta=ingresoConsulta(c);
  const color=q.salida||c.estado==='enviada'?'#c4cbd3':colorConsulta(q);
  const consulta=`<button type="button" id="ld-tab-caso-${esc(q.id)}" class="lc-resumen-fila" data-ld="pestana" data-id="caso:${esc(q.id)}">
    <span><time>${esc(fechaAlta)}${puntoSinLeer(q.sinLeer.length)}</time></span>
    <span class="lc-origen">${marcaOrigen(c,'lc-via')}${puntoEntrada}</span>
    <span class="lc-interes"><strong>${colorPropiedad(q.propiedadId)?punto(q.propiedadId):''}${interesConsulta(q)}</strong>${motivoBreve(q)}</span>
    <span class="lc-situacion">${rechazada?'Sin ingreso':`<strong style="color:${color}">${esc(situacion(q))}</strong><span class="lc-avance" aria-hidden="true">${barras}</span>`}</span>
    <span class="lc-respuesta">${rechazada?'Rechazada':esc(respuesta)}</span><span class="lc-estado-notas">${aviso}${estadoNotas(q)}${notas}</span>
    <svg class="lc-flecha" viewBox="0 0 20 20" aria-hidden="true"><path d="m7 5 5 5-5 5"/></svg>
  </button>`;
  return consulta;
 };
 const columnas='<div class="lc-columnas" aria-hidden="true"><span>Ingreso</span><span>Origen</span><span>Consultó por</span><span>Etapa actual</span><span>Derivación</span><span>Pendientes</span></div>';
 return `<section class="lc-resumen" aria-labelledby="lc-consultas-titulo">
  <h2 class="lc-titulo" id="lc-consultas-titulo">Consultas <span>(${filas.length})</span></h2>
  <div class="ld-tabs ld-property-tabs">${columnas}${filas.map(fila).join('')}</div>
 </section>`;
}
function reciboConsulta(q,cliente,nombre,hechos){
 const c=q.caso,decision=estadosDerivacion[c.estado];
 if(!decision)return '';
 const fechaEnvio=v=>instante(v)===null?'Fecha no registrada':esc(fechaRegistro(v))+'<span>'+esc(new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(v)))+'</span>';
 const trazos={aprobada:'m6 12 4 4 8-8',rechazada:'m8 8 8 8m0-8-8 8',enviada:'M12 6v6l4 2',corregir:'M12 6v7m0 4v.1'};
 const ultima=hechos.filter(h=>['enviar','enviar_borrador','reenviar'].includes(h.accion)).sort((a,b)=>instante(b.created_at)-instante(a.created_at))[0];
 const mensaje=ultima?.detalle?.mensaje||c.mensaje;
 return `<section class="lc-recibo" aria-label="Constancia de derivación">
  <header><h3>Constancia de derivación</h3><div class="lc-decision" data-r="${esc(c.estado)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="${trazos[c.estado]}"/></svg>${esc(decision)}</div></header>
  <dl><div class="lc-lector"><dt>Cliente</dt><dd>${esc(cliente||'Nombre no informado')}<span>${esc(referenciaLead(q))}</span></dd></div>
   <div class="lc-lector"><dt>Inmueble</dt><dd>${esc(q.propiedad)}</dd></div>
   <div><dt>Primer envío</dt><dd>${fechaEnvio(q.primerEnvio)}</dd></div>${q.ultimoReenvio?'<div><dt>Último reenvío</dt><dd>'+fechaEnvio(q.ultimoReenvio)+'</dd></div>':''}</dl>
  <div class="lc-mensaje"><small>${q.ultimoReenvio?'Último envío de ':'Mensaje de '}${esc(nombre)}</small>
   <p>${esc(mensaje?.trim()&&mensaje.trim()===q.mensajeOriginal?.trim()?'Se envió el interés original del cliente.':mensaje||'Mensaje no registrado')}</p>
   ${c.motivo?'<small class="lc-sur">'+(c.estado==='rechazada'?'Motivo del rechazo':'Respuesta de Sur Patagonian')+'</small><p>'+esc(c.motivo)+'</p>':''}
  </div>
 </section>`;
}
function historialConsulta(q,hechos,nombre,pedidos,ahora){
 // Conservar cada evento y su fecha. Omitir sólo el texto idéntico ya visible en la constancia.
 const envios=hechos.filter(h=>['enviar','enviar_borrador','reenviar'].includes(h.accion));
 const ultimo=envios.slice().sort((a,b)=>instante(b.created_at)-instante(a.created_at))[0];
 const orden=h=>h.estadoCrm&&!h.accion?4:({aprobar:3,corregir:3,rechazar:3,reenviar:2,enviar:2,enviar_borrador:2,gestion_crear:1})[h.accion]||0;
 const filas=hechos.map(h=>(h===ultimo&&h.texto===h.detalle?.mensaje||h.accion==='gestion_crear'&&h.texto===q.mensajeOriginal||['corregir','rechazar'].includes(h.accion)&&h.texto===q.caso.motivo)?{...h,texto:''}:h).sort((a,b)=>instante(b.created_at)-instante(a.created_at)||orden(b)-orden(a));
 return filas.length?'<div class="lc-movimientos"><h3>Historial de la consulta</h3>'+listaHechos(filas,nombre,pedidos,ahora)+'</div>':'';
}
function lecturaConsulta(q,detalle){
 const c=q.caso;
 const cuando=ingresoConsulta(c);
 const general=q.propiedad==='Consulta general';
 const unidad=c.lote_id&&c.proyecto_nombre&&q.propiedad.startsWith(c.proyecto_nombre+' · ')?q.propiedad.slice(c.proyecto_nombre.length+3):'';
 const titulo=unidad?c.proyecto_nombre:q.propiedad;
 const mismo=c.web&&c.punto&&nombrePropiedad(c.punto)===nombrePropiedad(titulo);
 const enlace=c.web&&(c.ruta||c.codigo);
 const lugar=c.web?mismo&&!unidad?'':c.punto||'Origen no identificado':'';
 const origen=marcaOrigen(c,'ld-via');
 const fuente=lugar?`<span class="ld-publicacion">${esc(lugar)}</span>`:'';
 const destino=`${colorPropiedad(q.propiedadId)?punto(q.propiedadId):''}<span class="ld-inmueble${mismo&&unidad?' lc-lector':''}">${esc(nombrePropiedad(titulo))}</span>${unidad?`<span class="ld-unidad">${esc(unidad.replaceAll(' · ', ', '))}</span>`:''}`;
 const ruta=detalle&&enlace?`<details class="lc-url"><summary>${c.ruta?(c.via==='qr'?'Ver dirección del QR':'Ver enlace'):'Ver referencia'}<svg aria-hidden="true" viewBox="0 0 20 20"><path d="m5 8 5 5 5-5"/></svg></summary><span class="ld-ruta" dir="ltr" tabindex="0">${esc(enlace)}</span>${c.ruta?'<button type="button" data-ld="copiar-origen" class="ld-button" aria-live="polite">Copiar enlace</button>':''}</details>`:'';
 return `<div class="lc-datos" role="group" aria-label="Origen e interés">
   <div class="ld-origen"><span class="lc-palabra">Origen de la consulta</span>${origen}${fuente}</div>
   <div class="ld-interes"><span class="lc-palabra">${general?'Asunto':'Consultó por'}</span><span class="ld-t">${destino}</span></div>
   ${detalle?`<div class="lc-pie"><time class="ld-web-dia">${esc(cuando)}</time>${ruta}</div>`:""}
 </div>`;
}
function interesConsulta(q){
 const c=q.caso;
 const titulo=c.lote_id&&c.proyecto_nombre&&c.lote_numero?c.proyecto_nombre:q.propiedad;
 const unidad=titulo!==q.propiedad&&q.propiedad.startsWith(titulo)?q.propiedad.slice(titulo.length).replace(/^\s*·\s*/,''):'';
 return `<span class="ld-inmueble">${esc(nombrePropiedad(titulo))}</span>${unidad?`<span class="ld-unidad">${esc(unidad)}</span>`:''}`;
}
export function opcionesDomicilio(p){
 const d=p.domicilio;
 const opcion=(id,titulo,datos)=>{
  const lugar=[datos.ciudad,datos.provincia].filter(Boolean).join(', ');
  return `<label><input type="radio" name="opcion" value="${esc(id)}" required>
   <span><small>${titulo}</small><strong>${esc(datos.direccion||lugar||'Sin domicilio')}</strong>${lugar&&datos.direccion?`<span>${esc(lugar)}</span>`:''}</span></label>`;
 };
 return `<fieldset class="ld-elegir-dom"><legend>${esc(p.nombre)}</legend>
  ${opcion('actual','Domicilio actual',d)}
  ${d.alternativas.map(a=>opcion(a.id,'De la ficha incorporada',a)).join('')}
  </fieldset><p>${d.vinculado?'El domicilio elegido será visible para Sur Patagonian.':'Solo la inmobiliaria puede ver estas opciones.'}</p>`;
}
function informacionCliente(p){
 const domicilio=p.domicilio||{};
 const registro=`${esc(fechaRegistro(p.created_at))}${!p.primeraSinHora&&instante(p.created_at)!==null?', '+new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(p.created_at)):''}`;
 const campo=(titulo,valor,clase='')=>`<div class="${clase}"><dt>${titulo}</dt><dd>${valor||'<span class="ld-g" aria-label="Sin informar">—</span>'}</dd></div>`;
 const sobre=String(p.sobre_cliente??p.busqueda??'').trim();
 return `<div class="lc-informacion">
  <section><h3>Contacto</h3><dl>
   ${campo('Teléfono',esc(p.telefono))}
   ${campo('Email',p.soloWeb?'':p.email?esc(p.email):'<span class="ld-g">Provisional</span>')}
  </dl></section>
  <section><h3>Domicilio</h3><dl>
   ${campo('Dirección',esc(domicilio.direccion))}
   ${campo('Ciudad',esc(domicilio.ciudad),'lc-localidad')}
   ${campo('Provincia',esc(domicilio.provincia),'lc-localidad')}
  </dl>${!p.soloWeb&&domicilio.alternativas?.length?button('Elegir domicilio','elegirDomicilio',p.id,'lc-elegir-dom'):''}</section>
  <section><h3>Relación con el cliente</h3><dl>
   ${campo(p.primeraWeb?'Primera consulta':'Registro',registro)}
   ${campo('Cliente desde',p.cliente_desde?esc(fechaRegistro(p.cliente_desde+'T12:00:00-03:00')):'')}
  </dl></section>
 </div>${sobre?'<div class="ld-sobre"><span class="ld-rot">Sobre el cliente</span><span class="ld-g">'+esc(sobre)+'</span></div>':''}`;
}
function formularioNota(p,q,busqueda,derivable,clave='ld-note'){
 const pedido=q?'<label class="lc-pedir"><input type="checkbox" name="pedir_respuesta">Pedir respuesta a Sur Patagonian</label>':'';
 const etapa=q?(q.caso.estado_crm||(q.caso.web?'':q.caso.estado)):'';
 return `<form class="ld-nf" data-note data-etapa="${esc(etapa)}" data-perfil="${esc(p.id)}" data-scope="${esc(q?.id||busqueda?.id||'')}" data-kind="${busqueda?'busqueda':q?'consulta':'general'}"><label class="ld-rot" for="${clave}">${q?'Nueva nota':busqueda?'Nota sobre esta búsqueda':'Nota general del cliente'}</label><textarea class="ld-ta" id="${clave}" name="texto" rows="3" maxlength="4000" required placeholder="Escribir…" aria-describedby="${clave}-access"></textarea>${pedido}<div class="ld-nfp"><span class="ld-visibility" id="${clave}-access">Visible para Sur Patagonian</span><button type="submit" class="ld-button${derivable?'':' ld-primary'}">Guardar nota</button></div><p role="alert"></p></form>`;
}
function notasCliente(f,nombre,ahora){
 const p=f.perfil;
 if(p.soloWeb)return '';
 return `<details class="lc-notas-cliente" data-perfil="${esc(p.id)}" open>
  <summary>Notas e historial del cliente</summary>
  ${formularioNota(p,null,null,false,'ld-note-general')}
  ${listaHechos(hechosDeFicha(f,'general'),nombre,f.pedidos,ahora)}
 </details>`;
}

function mensajeWeb(q){
 const c=q.caso;
 const original=c.mensaje?.trim()||'';
 const proyecto=c.proyecto_nombre;
 const titulo=proyecto||q.propiedad;
 const prefijo='['+titulo+'] ';
 let texto=original.startsWith(prefijo)?original.slice(prefijo.length).trim():original;
 if(proyecto&&c.lote_id&&q.propiedad.startsWith(proyecto+' · ')){
  const cabecera='Consulta por lote '+q.propiedad.slice(proyecto.length+3)+'.';
  if(texto.startsWith(cabecera))texto=texto.slice(cabecera.length).trim();
 }
 return texto||original;
}
// Algunas cargas anteriores sólo tienen la nota compartida del alta. Mantener
// su procedencia y la fecha, sin tomar notas privadas, de perfil o posteriores.
function notaDelAlta(q,hechos){
 const alta=instante(q.caso.created_at),envio=instante(q.primerEnvio);
 if(q.caso.web||alta===null||envio===null)return null;
 return hechos.filter(h=>{
  const fecha=instante(h.created_at);
  return h.accion==='nota_compartida'&&!h.notaConsulta?.es_sur&&!h.privada&&h.caso_id===q.id&&!h.pedido_id&&h.texto?.trim()&&
    fecha!==null&&fecha>=alta&&fecha<envio&&Math.floor(fecha/60000)===Math.floor(alta/60000);
 }).sort((a,b)=>instante(a.created_at)-instante(b.created_at))[0]||null;
}
function detalleDeConsulta(q,f,nombre,ahora){
 const c=q.caso,hechos=hechosDeFicha(f,'caso:'+q.id);
 const inicial=c.web?mensajeWeb(q):(c.interes_inicial||q.mensajeOriginal||(c.estado==='borrador'?c.mensaje:''))?.trim();
 const notaInicial=inicial?null:notaDelAlta(q,hechos);
 const texto=inicial||notaInicial?.texto;
 const original=`<section class="lc-interes-original" tabindex="-1" data-via="${c.web?esc(c.via||'sin-dato'):'manual'}" aria-labelledby="lc-titulo-interes">
  <h3 id="lc-titulo-interes">${c.web?'Consulta':'Interés'} original del cliente</h3>
  ${notaInicial?`<p class="lc-fuente-inicial">Primera nota de ${esc(nombre)} · ${esc(fechaHora(notaInicial.created_at))}</p>`:''}
  ${texto?'<blockquote>'+esc(texto)+'</blockquote>':'<p class="ld-g">Sin registro en esta consulta.</p>'}
 </section>`;
 const derivable=['borrador','corregir'].includes(c.estado);
 const anotaciones=hechos.filter(h=>h.esNota||h.accion==='nota_compartida');
 const historial=hechos.filter(h=>!anotaciones.includes(h));
 const gestionar=derivable?`<div class="ld-derive">${button(c.estado==='corregir'?'Corregir y reenviar':'Derivar a Sur Patagonian','derivar',q.id,'ld-primary')}</div>`:'';
 const recibo=c.web?'':reciboConsulta(q,f.perfil.nombre,nombre,hechos);
 return `<div class="lc-individual">
   ${button('← Volver a las consultas','consultas-cliente',q.id,'ld-link')}
   <h2 id="lc-consulta-titulo" tabindex="-1">${esc(referenciaLead(q))} <span>· ${esc(f.perfil.nombre||'Nombre no informado')}</span></h2>
  </div>
  <section id="ld-consulta-panel" class="ld-blk lc-panel" aria-labelledby="lc-consulta-titulo">
   <div class="lc-dupla ${c.web?'lc-web':'lc-manual'}">${lecturaConsulta(q,true)}
    <div class="lc-crm">${renderCamino(q,ahora,true,nombre)}${compromiso(q,ahora,true)}</div>
   </div>
   ${original}
   ${recibo?'<div class="lc-historia">'+recibo+'</div>':''}
   ${gestionar}
   <section class="lc-historia lc-notas-consulta"><h3>Notas</h3>
    <div class="lc-notas-filtros">
     ${anotaciones.length?`<label>Etapa<select class="ld-inp" aria-label="Filtrar notas por etapa" data-filtro-notas><option value="">Todas</option>${[...new Set(anotaciones.map(h=>h.notaConsulta?.etapa).filter(Boolean))].map(s=>`<option value="${esc(s)}">${esc(CRM[s]?.nombre||({borrador:'Cargada',enviada:'Derivada',corregir:'En corrección',rechazada:'Rechazada'})[s]||s)}</option>`).join('')}</select></label>`:''}
     ${q.pendientesNota?button('Ver nota pendiente ↓','ver-pendiente','','ld-link'):''}
    </div>
    ${formularioNota(f.perfil,q,null,derivable)}
    ${anotaciones.length?listaHechos(anotaciones,nombre,f.pedidos,ahora,notaInicial):''}</section>
   ${historial.length?'<div class="lc-historia">'+historialConsulta(q,historial,nombre,f.pedidos,ahora)+'</div>':''}
  </section>`;
}
export function renderFicha(data,id,ahora=Date.now(),seleccion=null,desdePropiedades=false){
 data=conConsultasWeb(data);
 return htmlFicha(data,id,ahora,seleccion,desdePropiedades,construirFicha(data,id,ahora));
}
function htmlFicha(data,id,ahora,seleccion,desdePropiedades,f){
 prepararColores(data);
 if(!f)return '<p class="ld-empty">Ficha no disponible.</p>';
 const p=f.perfil,nombre=nombreInmobiliaria(data,p.canal_id);
 const q=f.consultas.find(q=>'caso:'+q.id===seleccion);
 const inicio=`<article class="ld-detail lc-ficha" tabindex="-1">${cabecera(data,false,p.canal_id)}`;
 const busqueda=f.busquedas.find(b=>'busqueda:'+b.id===seleccion);
 const volver=button(desdePropiedades==='historialVisitas'?'← Volver al historial de visitas':'← Volver a '+({canal:'Mi canal',agenda:'Agenda',comunicacion:'Mensajería con Sur',herramientas:'Material de venta',propiedades:'Propiedades'}[desdePropiedades]||(desdePropiedades?'Propiedades':'Leads')),'volver','','ld-back ld-link');
 if(q)return inicio+volver+detalleDeConsulta(q,f,nombre,ahora)+'</article>';
 const acciones=p.soloWeb?'':`<div class="ld-acts"><h3>Asignar o buscar</h3>${button('Asignar propiedad','propiedad',id)}${(data.lotes_asignados||[]).some(l=>l.canal_id===p.canal_id)?button('Asignar lote','lote',id):''}${button('Nueva búsqueda','busqueda',id)}</div>`;

 const temp=p.soloWeb?'':`<button type="button" class="lc-temperatura" data-ld="temperatura" data-id="${esc(id)}" title="Cambiar temperatura" aria-label="Cambiar temperatura, actual ${esc(TEMPERATURAS[f.temperatura.valor].nombre)}">${temperaturaHTML(f)}</button>`;
 const editar=p.soloWeb?'':`<div class="lc-acciones-perfil">${!p.email?button('Completar email','editar',id):''}${button('Editar datos','datos',id)}${acciones}</div>`;
 const busquedas=!f.busquedas.length?'':`<section class="lc-busquedas"><h2 class="lc-titulo">Búsquedas <span>(${f.busquedas.length})</span></h2>
   <div class="ld-tabs">${f.busquedas.map(b=>button(esc(tituloBusqueda(b))+'<small>'+esc(fecha(b.created_at))+' · '+esc(estadoBusqueda(b))+'</small>','pestana','busqueda:'+b.id,'ld-tab'+(b===busqueda?' ld-on':''))).join('')}</div>
   ${busqueda?`<div class="lc-historia">${detalleBusqueda(busqueda)}${formularioNota(p,null,busqueda,false,'ld-note-busqueda')}${listaHechos(hechosDeFicha(f,seleccion),nombre,f.pedidos,ahora)}</div>`:''}
 </section>`;
 return inicio+volver+`<header class="ld-ph">
  <div class="ld-person-title"><span class="ld-identidad"><span class="ld-nombre-fila"><span class="ld-nm">${esc(p.nombre||'Nombre no informado')}${puntoLead(f)}</span>${temp}</span>
   <span class="ld-pc" role="img" aria-label="${f.consultas.length} consultas">${Array.from({length:5},(_,i)=>i<f.consultas.length?'<i class="on"></i>':'<i></i>').join('')}${f.consultas.length>5?'+':''}</span>
  </span>${editar}</div>
  ${informacionCliente(p)}
 </header>
 ${f.consultas.length?selectorConsultas(f):''}${busquedas}${notasCliente(f,nombre,ahora)}</article>`;
}
export function pintarMarca(elemento,data,surLogo='/assets/logos/logo-vertical-blanco.png'){
 if(!elemento)return;
 elemento.classList.add('ld-brand');
 if(!elemento.querySelector('img.ld-sidebar-sur'))elemento.innerHTML='<img class="ld-sidebar-sur" src="/assets/logos/logo-vertical-blanco.png" alt="Sur Patagonian · Red Inmobiliaria" width="2882" height="1074">';
}
export async function leerDatos(api){
 const secciones=SECCIONES.filter(s=>s!=='lotes_asignados');
 const valores=await Promise.all(secciones.map(s=>api.read(s)));
 const data=Object.fromEntries(secciones.map((s,i)=>[s,valores[i]]));
 data.lotes_asignados=await leerLotesAsignados(api,data.canales);
 return data;
}
export function errorFormal(e){return ({PANEL_DOMICILIO:'Revisá los datos del domicilio.',PANEL_NOTA_ACTUALIZAR:'La nota no se guardó. Copiá el texto y recargá la página antes de compartirlo con Sur.',PANEL_CLIENTE_DESDE:'Indique una fecha válida hasta hoy.',PANEL_TEMPERATURA:'Seleccione una temperatura disponible.',PANEL_BUSQUEDA_INVALIDA:'La búsqueda ya no está disponible. Se conserva la nota.',PANEL_EMAIL_EXISTENTE:'El email ya está registrado. Vuelva a guardar para recuperar la ficha.',PANEL_EMAIL_FICHA:'El email identifica al cliente. Actualice y abra la ficha correspondiente.',PANEL_EMAIL_INVALIDO:'Ingrese un email válido.',PANEL_LOTE_NO_DISPONIBLE:'El lote ya no está disponible. Actualice la ficha y elija otro lote.',PANEL_LOTE_CAMBIO:'La identificación del lote cambió. Actualice la ficha antes de derivar.',PANEL_LOTES_DESHABILITADOS:'La asignación de lotes está deshabilitada.',PANEL_VERSION_CAMBIO:'La ficha cambió. Se requiere actualizar antes de guardar.',PANEL_GESTION_EXISTENTE:'La propiedad ya está asignada a este cliente.',PANEL_NO_AUTORIZADO:'La sesión no tiene acceso. Se requiere iniciar sesión nuevamente.',PANEL_ASIGNACION_NO_VIGENTE:'La propiedad ya no está asignada a la inmobiliaria.',PANEL_RESULTADO_INCIERTO:'El guardado aún no está confirmado. Se conservan los datos para reintentar la misma operación.',PANEL_OPERACION_PENDIENTE:'Existe una operación pendiente de confirmación. Se requiere revisar su resultado antes de guardar otra.',PANEL_OPERACION_PREVIA_RECUPERADA:'La operación anterior ya estaba guardada. Se requiere actualizar para ver el resultado.'})[e?.message]||(String(e?.message||'').startsWith('PANEL_')?'No se pudo guardar. Se requiere revisar los datos y actualizar.':e?.message||'No se pudo completar la operación.');}
let hojaLista;
function estilos(){if(document.querySelector('[data-ld-css]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href=new URL('../../css/panel-inmobiliaria.css?v=elegir-domicilio-22dic',import.meta.url).href;l.dataset.ldCss='';
 hojaLista=new Promise(resolve=>{l.onload=l.onerror=()=>resolve();});
 document.head.append(l);
}
export function mountPanel(root,{data=null,api=null,now=()=>Date.now(),readOnly=false,onData=null,onConfirmar=null,client=null,uid=null}={}){
 document.documentElement?.classList.add("sp-panel-inmo");estilos();root.classList.add('ld');
 let orden='prioridad';try{const saved=localStorage.getItem('sur-leads-orden');if(['prioridad','movimiento','registro-desc','registro-asc'].includes(saved))orden=saved;}catch{}
 const state={pagina:0,selected:null,busqueda:'',propiedad:'',grupo:'',bloque:'',etapa:'',filtroFicha:null,orden};
 let datos=data,signature=JSON.stringify(data),active=true,loading=null,dialog=null,disposed=false;
 let retornoPropiedades=null;
 const noteAttempts=new WeakMap();let clockSignature='';
 root.innerHTML='<div data-content></div><p class="ld-status" role="status"></p><div data-update></div>';
 const content=root.querySelector('[data-content]'),status=root.querySelector('[role=status]'),update=root.querySelector('[data-update]');
 const clockKey=()=>datos?JSON.stringify(construirTablero(datos,{ahora:now()}).clientes.map(c=>[c.perfil.id,c.temperatura.valor,lapso(c.ultimoMovimiento,now()),...c.consultas.map(q=>[lapso(q.entrada,now()),q.compromisos.map(p=>instante(p.fecha_confirmada)>now())])])):'';
 const editores=()=>[...(content.querySelectorAll?.('[data-note]')||[])];
 const notaPendiente=()=>editores().map(f=>f.elements.texto).find(t=>t.value)||content.querySelector('[data-note] textarea');
 function resultadoNota(form,estado,texto){
  if(!form)return;
  const aviso=form.querySelector('[role=alert]');
  aviso.dataset.resultado=estado;
  aviso.textContent=texto;
 }
 function advertirBorrador(texto){
  const campo=notaPendiente();
  if(campo?.form?.dataset.kind!=='consulta'){status.textContent=texto;return}
  resultadoNota(campo.form,'borrador','Tenés una nota sin guardar.');
  campo.focus({preventScroll:true});campo.form.scrollIntoView({block:'center'});
 }
 root.addEventListener('input',e=>{
  const form=e.target.closest?.('form[data-kind=consulta]');
  if(form&&!form.querySelector('[type=submit]').disabled)resultadoNota(form,'','');
 });
 // Una lectura en vuelo no debe reaparecer si volvemos enseguida al listado.
 const vistas=new Set();
 async function leerNotas(q){
  if(!q?.sinLeer.length||readOnly||!api?.marcarNotasLeidas||!active||disposed||document.hidden)return;
  const c=q.caso,ids=q.sinLeer;
  for(const id of ids)vistas.add(id);
  try{
   await api.marcarNotasLeidas({canal_id:c.canal_id,caso_id:c.web?null:c.id,web_id:c.web?c.contacto_id:null,ids});
  }catch{
   for(const id of ids)vistas.delete(id);
   if(disposed)return;
   if(!state.selected||!state.filtroFicha?.startsWith('caso:'))paint();
   status.textContent='No se pudo guardar la lectura. Volvé a abrir la consulta.';
  }
 }
 const enfocarNota=(id,desplazar)=>{
  const fila=[...content.querySelectorAll('.lc-notas-consulta [data-id-nota]')].find(el=>el.dataset.idNota===id);
  if(!fila)return false;
  const anteriores=fila.closest('details');
  if(anteriores)anteriores.open=true;
  const destino=fila.querySelector('.lc-respuesta-nota')||fila;
  destino.tabIndex=-1;
  destino.focus({preventScroll:true});
  if(desplazar)destino.scrollIntoView({block:'center',behavior:'instant'});
  return true;
 };
 const paint=(apertura=false)=>{
  if(!datos)return;
  onData?.(datos);
  avisos?.actualizar(datos.canales||[]);
  const focoNota=document.activeElement&&content.contains(document.activeElement)&&document.activeElement.closest('.lc-notas-consulta [data-id-nota]')?.dataset.idNota;
  const borradores=editores().map(f=>({...f.dataset,texto:f.elements.texto.value,pedir:f.elements.pedir_respuesta?.checked}));
  const lectura=vistas.size?{...datos,notas_consulta:datos.notas_consulta.map(n=>vistas.has(n.id)?{...n,sin_leer:false}:n)}:datos;
  const ahora=now();
  if(state.selected){
   const data=conConsultasWeb(lectura),f=construirFicha(data,state.selected,ahora);
   content.innerHTML=htmlFicha(data,state.selected,ahora,state.filtroFicha,retornoPropiedades?.origen||!!retornoPropiedades,f);
   if(apertura)leerNotas(f?.consultas.find(q=>'caso:'+q.id===state.filtroFicha));
   else if(focoNota)enfocarNota(focoNota,false);
  }else content.innerHTML=renderTablero(lectura,{...state,ahora});
  clockSignature=clockKey();
  for(const form of editores()){
   const {perfil,scope,kind}=form.dataset;
   const previo=borradores.find(x=>x.perfil===perfil&&x.scope===scope&&x.kind===kind);
   if(previo?.texto)form.elements.texto.value=previo.texto;
   if(previo?.pedir&&form.elements.pedir_respuesta)form.elements.pedir_respuesta.checked=true;
  }
 };
 const syncClock=()=>{if(!active||document.hidden||dialog||!datos||notaPendiente()?.value||content.contains(document.activeElement)&&document.activeElement?.matches('input,select,textarea')||clockKey()===clockSignature)return;const y=window.scrollY;paint();window.scrollTo({top:y,behavior:'instant'});};
 const open=(id,scope=null)=>{
  if(!state.selected){
   const cards=[...content.querySelectorAll('[data-client]')];
   const origen=cards.find(x=>x.dataset.client===id);
   state.regreso={id,top:origen?.getBoundingClientRect().top,y:window.scrollY,foco:document.activeElement?.dataset?.id};
  }
  status.textContent='';state.selected=id;state.filtroFicha=scope;paint(true);
  content.querySelector('article')?.focus({preventScroll:true});root.scrollIntoView({block:'start'});
 };
 function volverAlListado(){
  if(retornoPropiedades){
   const volver=retornoPropiedades;retornoPropiedades=null;
   state.selected=null;state.regreso=null;state.filtroFicha=null;status.textContent='';
   paint();volver();return;
  }
  const pos=state.regreso;
  status.textContent='';state.selected=null;state.filtroFicha='general';state.regreso=null;state.ancla=pos?.id;paint();state.pagina=Number(content.querySelector('[data-pagina]')?.dataset.pagina||0);state.ancla=null;
  if(!pos)return;
  const cards=[...content.querySelectorAll('[data-client]')];
  const origen=cards.find(x=>x.dataset.client===pos.id);
  const acceso=[...(origen?.querySelectorAll('[data-id]')||[])].find(b=>b.dataset.id===pos.foco);
  (acceso||origen?.querySelector('[data-ld=abrir]'))?.focus({preventScroll:true});
  window.scrollTo({top:origen&&Number.isFinite(pos.top)?window.scrollY+origen.getBoundingClientRect().top-pos.top:pos.y,behavior:'instant'});
 }
 // El mismo selector ofrece gestiones anteriores y los destinos nuevos de QA.
 function asignarOContinuar(tipo,id,asignacion=null){
  if(dialog)return;
  const borrador=notaPendiente();
  if(borrador?.value){advertirBorrador('Guardá la nota antes de cambiar de consulta.');return;}
  const perfil=datos.perfiles.find(p=>p.id===state.selected);
  if(!perfil)return;
  const lote=tipo==='lote',clave=lote?'lote_id':'propiedad_id';
  const permitidos=new Set((lote?datos.lotes_asignados:datos.catalogo)?.filter(r=>
   r.canal_id===perfil.canal_id&&(!asignacion||r.referencia_id===asignacion.referenciaId&&r.proyecto_id===asignacion.proyectoId)
  ).map(r=>lote?r.id:r.propiedad_id));
  const previas=datos.casos.filter(c=>c.perfil_id===perfil.id&&c.canal_id===perfil.canal_id&&c[clave]&&permitidos.has(c[clave]));
  form(tipo,id,asignacion);
  const target=dialog,select=target?.querySelector('select[name="'+clave+'"],select[data-item]');
  if(!select)return;
  const fields=select.closest('.ld-fields');
  for(const msg of fields?.querySelectorAll('p')||[]){
   if(/^(Una nueva consulta por una propiedad ya utilizada|No hay otras propiedades asignadas|No quedan lotes asignados)/.test(msg.textContent)&&
    (previas.length||msg.textContent.startsWith('Una nueva consulta')))msg.remove();
  }
  if(!previas.length&&!lote)return;
  const byId=new Map(previas.map(c=>[c[clave],c]));
  if(previas.length){
   for(const opt of [...select.options])if(byId.has(opt.value))opt.remove();
   const group=document.createElement('optgroup');group.label='Ya consultadas';
   group.innerHTML=options(previas,c=>c[clave],c=>destinoCaso(c));
   select.append(group);
  }
  const submit=target.querySelector('[type=submit]'),texto=submit.textContent;
  const nota=target.querySelector('[name=mensaje],[data-interes]');
  const mostrar=()=>{
   const anterior=byId.get(select.value);
   if(!select.disabled)submit.disabled=readOnly||!api||!select.value;
   submit.textContent=anterior?'Abrir consulta':texto;
   if(nota)nota.closest('label').hidden=!!anterior&&!nota.value;
  };
  select.addEventListener('change',mostrar);mostrar();
  if(lote)activarBusqueda(select,true,abierto=>{
   if(abierto)submit.disabled=true;
   else if(!select.disabled&&target.dataset.busy!=='true')mostrar();
  });
  target.addEventListener('submit',e=>{
   const anterior=byId.get(select.value);
   if(!anterior||select.disabled)return;
   e.preventDefault();e.stopImmediatePropagation();
   if(readOnly||!api||target.dataset.busy==='true')return;
   const draft=nota?.value||'';
   close();open(perfil.id,'caso:'+anterior.id);
   const editor=content.querySelector('[data-note] textarea');
   if(draft&&editor){editor.value=draft;editor.focus();}
   else content.querySelector('#lc-consulta-titulo')?.focus({preventScroll:true});
   status.textContent=draft?'Revisá y guardá la nota en la consulta anterior.':'Se abrió la consulta anterior.';
  },true);
 }
 async function actualizarCartera(){
  const actualizado=await refresh(true);
  if(actualizado&&!disposed)onConfirmar?.(datos);
  return actualizado;
 }
 async function refresh(force=false,vivo=false){
  if(!api||disposed)return;
  while(loading){const result=await loading;if((!force&&!vivo)||disposed)return result;}
  loading=(async()=>{
   try{
    let next;
    if(vivo&&datos){
     // No volver a pedir catálogos, lotes, marcas o estadísticas por cada aviso.
     // Una lectura completa o una escritura simultánea tiene prioridad.
     const revision=onConfirmar?.revision?.();
     if(revision===null||api.pending?.())return false;
     const secciones=['perfiles','casos','eventos','historia','crm_historia','pedidos','notas_consulta'];
     const entradas=await Promise.all(secciones.map(async s=>[s,await api.read(s)]));
     if(disposed||!avisos.activo())return false;
     if(revision!==onConfirmar?.revision?.()||api.pending?.())return false;
     const compartido=Object.fromEntries(entradas);
     onConfirmar?.(compartido,true);
     next={...datos,...compartido};
    }else next=await leerDatos(api);
    if(disposed||avisos&&!avisos.activo())return false;
    const nextSignature=JSON.stringify(next);
    if(nextSignature===signature)return true;
    if(!force&&(dialog||api.pending?.()||notaPendiente()?.value||
        content.contains(document.activeElement)&&document.activeElement?.matches('input,select,textarea'))){
     update.innerHTML=button('Datos actualizados disponibles: actualizar','actualizar');
     return true;
    }
    for(const n of next.notas_consulta)if(n.sin_leer===false)vistas.delete(n.id);
    datos=next;signature=nextSignature;paint();update.innerHTML='';return true;
   }catch{
    if(!disposed){
     status.textContent=datos?'No se pudieron actualizar los datos. Se conserva la última lectura.':'No se pudieron cargar los clientes.';
     update.innerHTML=button('Reintentar lectura','actualizar');
    }
    return false;
   }finally{loading=null;}
  })();
  return await loading;
 }
 function close(){if(dialog?.dataset.busy==='true')return;dialog?.close();dialog?.remove();dialog=null;}
 const input=(name,label,value='',type='text',required=false)=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}"${required?' required':''} maxlength="${name==='nombre'?160:254}"></label>`;
 function form(tipo,id,asignacion=null,propuesta=null){
  if(dialog)return;
  const f=state.selected?construirFicha(datos,state.selected,now()):null,p=f?.perfil,c=f?.consultas.find(q=>q.id===id)?.caso;
  if(tipo==='derivar'&&(!c||!['borrador','corregir'].includes(c.estado)))return;
  const canal=p?.canal_id||datos.canales?.[0]?.id;
  const catalog=[...new Map((datos.catalogo||[]).filter(x=>x.canal_id===canal&&!f?.consultas.some(q=>q.propiedadId===x.propiedad_id)).map(x=>[x.propiedad_id,x])).values()];
  const ordenLotes=new Intl.Collator('es-AR',{numeric:true,sensitivity:'base'});
  const lotes=(datos.lotes_asignados||[]).filter(l=>l.canal_id===canal&&(!asignacion||(l.referencia_id===asignacion.referenciaId&&l.proyecto_id===asignacion.proyectoId))&&!f?.consultas.some(q=>q.caso.lote_id===l.id)).sort((a,b)=>ordenLotes.compare(tituloLote(a),tituloLote(b)));
  const campoLote=tipo==='lote'?`<p>Cliente: ${esc(p?.nombre)}</p><label>Lote del desarrollo<select name="lote_id" required><option value="">Elegir lote</option>${options(lotes,l=>l.id,tituloLote)}</select></label>${lotes.length?'<label>Interés del cliente<textarea name="mensaje" rows="3" maxlength="4000"></textarea></label>':'<p>No quedan lotes asignados disponibles para este cliente.</p>'}`:'';
  const manual=f?.temperatura.manual?.detalle;
  const domicilio=tipo==='datos'?{...p.domicilio,...propuesta}:{};
  const revisar=k=>propuesta?.[k]&&p.domicilio?.[k]?`<small>Actual · ${esc(p.domicilio[k])}</small>`:'';
  const direccion=`<fieldset class="ld-domicilio lc-par"><legend>Domicilio</legend>
   ${propuesta?'<small>El email ya existe. Revisá los cambios antes de guardar. La nota queda en borrador.</small>':''}
   <label>Dirección<input name="direccion" maxlength="240" value="${esc(domicilio.direccion)}">${revisar('direccion')}</label>
   <label>Ciudad<input name="ciudad" maxlength="100" value="${esc(domicilio.ciudad)}">${revisar('ciudad')}</label>
   <label>Provincia<input name="provincia" maxlength="100" value="${esc(domicilio.provincia)}">${revisar('provincia')}</label>
   <small>${domicilio.vinculado?'Visible para Sur Patagonian':'Se comparte cuando Sur aprueba la derivación.'}</small>
  </fieldset>`;
  if(tipo==='elegirDomicilio'&&!p?.domicilio?.alternativas?.length)return;
  const fields=tipo==='elegirDomicilio'?opcionesDomicilio(p):tipo==='datos'?`
   ${input('nombre','Nombre',p.nombre,'text',true)}
   <div class="lc-par">
    ${input('telefono','Teléfono',p.telefono||'','tel',!p.email)}
    ${p.email?`<label>Email<input type="email" value="${esc(p.email)}" readonly></label>`:'<p>Ficha provisional. Usá Completar email para identificar al cliente.</p>'}
   </div>
   ${direccion}
   <label>Cliente desde<input name="cliente_desde" type="date" value="${esc(p.cliente_desde)}" max="${diaArgentino(now())}"><small>Desde cuándo conocés al cliente. Se conserva la fecha de registro.</small></label>
   <label>Sobre el cliente · Solo la inmobiliaria<textarea name="sobre_cliente" maxlength="4000" rows="4">${esc(p.sobre_cliente??p.busqueda)}</textarea></label>`
   :tipo==='temperatura'?`<p>${esc(p.nombre)} · ${esc(TEMPERATURAS[f.temperatura.valor].nombre)}${manual?.vence_at?' · Ajuste hasta '+esc(fechaCompleta(manual.vence_at)):''}</p>
    <label>Temperatura<select name="temperatura">${options(['automatica','caliente','frio'],x=>x,x=>x==='automatica'?'Automática':TEMPERATURAS[x].nombre,manual?.temperatura||'automatica')}</select></label>
    <p>El ajuste dura hasta 30 días o hasta el próximo avance comercial. Podés volver al cálculo automático en cualquier momento.</p>
    ${f.temperatura.futura?'<p>Mientras tenga una visita coordinada a futuro, el cliente seguirá caliente.</p>':''}`
   :tipo==='editar'?`<p>Ficha provisional de <strong>${esc(p.nombre)}</strong></p>${input('email','Email','','email',true)}<p>Si el email ya existe en esta inmobiliaria, se incorporarán las consultas y notas a esa ficha.</p>`:tipo==='lote'?campoLote:tipo==='cliente'?`${(datos.canales||[]).length>1?`<label>Inmobiliaria<select name="canal_id">${options(datos.canales,x=>x.id,x=>x.nombre,canal)}</select></label>`:`<input type="hidden" name="canal_id" value="${esc(canal||'')}">`}${input('nombre','Nombre','','text',true)}<div class="lc-par">${input('telefono','Teléfono','','tel')}${input('email','Email','','email')}</div>${direccion}<label>Primera nota (visible para Sur Patagonian)<textarea name="texto" maxlength="4000" rows="4" required></textarea></label>`:tipo==='propiedad'?`<label>Propiedad asignada a la inmobiliaria<select name="propiedad_id" required><option value="">Seleccionar propiedad</option>${options(catalog,x=>x.propiedad_id,x=>nombrePropiedad(x.titulo))}</select></label>${catalog.length?'<label>Interés del cliente<textarea name="mensaje" rows="3" maxlength="4000"></textarea></label>':''}<p>Para retomar una consulta anterior, elija la propiedad en la ficha del cliente.</p>${!catalog.length?'<p>No hay otras propiedades asignadas disponibles.</p>':''}`:tipo==='busqueda'?'<label>Nueva búsqueda<textarea name="texto" maxlength="3900" rows="5" required placeholder="Zona, tipo de propiedad, presupuesto y lo que necesita el cliente"></textarea></label><p>Se registra en el seguimiento y se envía una solicitud de búsqueda a Sur.</p>':`<div class="ld-destino"><strong>${esc(p?.nombre)}</strong><span>Consulta ${esc(f.consultas.find(q=>q.id===id)?.letra||'')} · ${esc(destinoCaso(c))}</span></div>
    ${c?.estado==='corregir'&&c.motivo?`<p><strong>Respuesta de Sur Patagonian</strong> · ${esc(c.motivo)}</p>`:''}<div class="ld-contacto">${input('telefono','Teléfono',p?.telefono||'','tel',true)}${input('email','Email',p?.email||'','email',true)}</div>
    <div class="ld-relato"><label for="ld-relato">¿Qué conversaste con el cliente?</label>
    <small id="ld-guia">Precio, formas de pago, financiación y dudas pendientes.</small>
    <textarea id="ld-relato" aria-describedby="ld-guia" name="mensaje" maxlength="4000" rows="7" required>${esc(c?.mensaje||'')}</textarea></div>
    <p>Sur recibe la consulta y valida el interés antes de incorporarla al CRM.</p>`;
  dialog=document.createElement('dialog');dialog.className='ld ld-dialog'+(['cliente','datos'].includes(tipo)?' lc-form-perfil':tipo==='derivar'?' ld-derivar':tipo==='lote'?' ld-asignar-lote':'');dialog.setAttribute('aria-labelledby','ld-dialog-title');dialog.innerHTML=`<form><header><h2 id="ld-dialog-title">${tipo==='elegirDomicilio'?'Elegir domicilio':tipo==='cliente'?'Cargar cliente':tipo==='datos'?'Editar cliente':tipo==='temperatura'?'Cambiar temperatura':tipo==='editar'?'Completar email':tipo==='lote'?'Asignar lote':tipo==='propiedad'?'Asignar propiedad':tipo==='busqueda'?'Nueva búsqueda':'Derivar a Sur'}</h2>${button(tipo==='elegirDomicilio'?'Más tarde':'Cerrar','cerrar')}</header><div class="ld-fields">${fields}</div><p role="alert"></p><div data-duplicates></div><footer><span>${readOnly?'Vista con datos de QA, sólo lectura':''}</span><button type="submit" class="ld-button ld-primary"${readOnly||tipo==='propiedad'&&!catalog.length||tipo==='lote'&&!lotes.length?' disabled':''}>${tipo==='elegirDomicilio'?'Conservar domicilio':tipo==='derivar'?(c?.estado==='corregir'?'Corregir y reenviar':'Derivar a Sur Patagonian'):tipo==='busqueda'?'Registrar y solicitar a Sur':'Guardar'}</button></footer></form>`;
  document.body.append(dialog);dialog.showModal();const target=dialog,formEl=target.querySelector('form'),err=target.querySelector('[role=alert]'),submit=target.querySelector('[type=submit]');
  if(tipo==='derivar'&&p.email)formEl.elements.email.readOnly=true;
  let frozen=null,frozenCmd=null,finished=false;
  target.addEventListener('click',e=>{if(e.target.closest('[data-ld=cerrar]'))close();});
  target.addEventListener('cancel',e=>{e.preventDefault();close();});
  formEl.addEventListener('submit',async e=>{
   e.preventDefault();if(readOnly||!api||target.dataset.busy==='true'||finished)return;
   target.dataset.busy='true';submit.disabled=true;err.textContent='';
   const values=frozen||Object.fromEntries(new FormData(formEl));let attemptedCmd=null;
   try{
    let recibo;
    if(tipo==='cliente'){
     const cmd=frozenCmd||comando('cliente',values);
     if(!cmd.datos.canal_id)throw Error('No hay una inmobiliaria disponible.');
     if(!cmd.datos.primera_nota)throw Error('La primera nota es obligatoria.');
     if(!frozenCmd){
      const fresh=await leerDatos(api),matches=coincidencias(fresh.perfiles,values);
      if(matches.length>1)throw Error('El email coincide con más de una ficha. Revise la cartera antes de continuar.');
      if(matches.length===1){
       const draft=comando('borrador',values,{perfil:matches[0]});
       datos=fresh;signature=JSON.stringify(datos);finished=true;target.dataset.busy='false';close();
       open(draft.perfilId,'general');
       const note=content.querySelector('[data-note] textarea');
       note.value=draft.texto;
       if(draft.propuesta){
        form('datos',draft.perfilId,null,draft.propuesta);
        dialog?.querySelector('[name="direccion"]')?.focus();
       }else note.focus();
       status.textContent='El email ya está registrado. Revise la nota y elija Guardar nota para agregarla a esta ficha.';
       return;
      }
     }
     attemptedCmd=cmd;recibo=await api.write(cmd.accion,cmd.datos);
    }else{
     const sobreCaso=tipo==='derivar';
     const fresh=await api.read(sobreCaso?'casos':'perfiles');
     const entity=fresh.find(x=>x.id===(sobreCaso?c.id:p.id));
     if(!entity||sobreCaso&&entity.perfil_id!==p.id)throw Error('La ficha ya no está disponible.');
     if(!frozenCmd&&['editar','datos','temperatura','derivar','elegirDomicilio'].includes(tipo)&&entity.version!==(sobreCaso?c:p).version)throw Error('PANEL_VERSION_CAMBIO');
     // No reinterpretar un borrador abierto con la versión recién leída en Sur.
     if(!frozenCmd&&['datos','elegirDomicilio'].includes(tipo)&&(p.domicilio?.version??0)!==(entity.domicilio?.version??0))throw Error('PANEL_VERSION_CAMBIO');
     let payload=values;
     if(tipo==='lote'&&!frozenCmd){
      const elegido=lotes.find(l=>l.id===values.lote_id&&l.canal_id===entity.canal_id);
      const vigentes=elegido?await api.read('lotes_asignados',entity.canal_id):[];
      const lote=vigentes.find(l=>l.id===elegido.id&&l.canal_id===entity.canal_id&&
       l.referencia_id===elegido.referencia_id&&l.proyecto_id===elegido.proyecto_id);
      if(!lote)throw Error('PANEL_LOTE_NO_DISPONIBLE');
      if(tituloLote(lote)!==tituloLote(elegido))throw Error('Cambió la identificación del lote. Actualizá la ficha antes de asignarlo.');
      payload={...values,proyecto_id:lote.proyecto_id,referencia_id:lote.referencia_id};
     }
     const cmd=frozenCmd||comando(tipo,payload,{perfil:sobreCaso?p:entity,caso:sobreCaso?entity:null});
     attemptedCmd=cmd;
     recibo=await api.write(cmd.accion,cmd.datos);
     if(tipo==='busqueda'&&recibo.pedido_id)state.filtroFicha='busqueda:'+recibo.pedido_id;
     if(['propiedad','lote'].includes(tipo)&&(recibo.caso_id||recibo.id))state.filtroFicha='caso:'+(recibo.caso_id||recibo.id);
    }
    finished=true;
    // Hasta que aparezca la búsqueda guardada, no permitir escribir en la pestaña anterior.
    const nuevaBusqueda=tipo==='busqueda';
    if(nuevaBusqueda)submit.textContent='Abriendo búsqueda…';
    else{target.dataset.busy='false';close();}
    const actualizado=await actualizarCartera();
    if(nuevaBusqueda){target.dataset.busy='false';close();}
    if(!actualizado)return;
    if(tipo==='cliente')open(recibo.perfil_id||recibo.id,'general');
    if(tipo==='editar'||tipo==='derivar')open(recibo.perfil_id||p.id,recibo.caso_id?'caso:'+recibo.caso_id:'general');
    status.textContent=recibo.continuada?'La nota quedó en la consulta existente y Sur ya puede leerla. No se envió una derivación.':tipo==='derivar'?'Consulta enviada a Sur. Esperando validación.':tipo==='editar'&&recibo.perfil_id!==p.id?'Ficha incorporada al cliente registrado.':'Guardado.';
   }catch(error){err.textContent=errorFormal(error);if(api.pending?.()){frozen=values;frozenCmd=attemptedCmd;for(const el of formEl.querySelectorAll('input,select,textarea,.sp-elegir'))el.disabled=true;submit.textContent='Reintentar la misma operación';}}
   finally{target.dataset.busy='false';submit.disabled=finished;}
  });
 }
 root.addEventListener('keydown',e=>{
  if((e.key!=='Enter'&&e.key!==' ')||!e.target.matches('.ld-resumen-caso[role="button"]'))return;
  e.preventDefault();
  if(!e.repeat)e.target.click();
 });
 root.addEventListener('click',async e=>{
  const b=e.target.closest('[data-ld]');if(!b)return;const a=b.dataset.ld,id=b.dataset.id;
  if(notaPendiente()?.value&&['editar','datos','temperatura','derivar','actualizar','propiedad','lote','busqueda'].includes(a)){advertirBorrador('Guarde la nota o vacíe el campo antes de continuar.');return;}
  if(api?.pending?.()&&a!=='revisar-pendiente'){status.textContent='Existe un guardado pendiente de confirmación.';update.innerHTML=button('Revisar guardado pendiente','revisar-pendiente');return;}
  if(a==='revisar-pendiente'){try{const receipt=await api.recover();if(receipt){update.innerHTML='';await actualizarCartera();status.textContent='El guardado anterior quedó confirmado.';}else status.textContent='El guardado aún no está confirmado. Se conserva el formulario para reintentar.';}catch(e){status.textContent=errorFormal(e);}return;}
  if(a==='pagina'){
   state.pagina=Number(id);paint();
   const head=content.querySelector('.neo-lead-head');
   head?.scrollIntoView({block:'start'});head?.querySelector('[data-ld="pagina"]:not(:disabled)')?.focus({preventScroll:true});return;
  }
  if(a==='ver-pendiente'){
   const filtro=content.querySelector('[data-filtro-notas]');
   if(filtro){filtro.value='';filtro.dispatchEvent(new Event('change',{bubbles:true}));}
   const fila=content.querySelector('.lc-notas-consulta [data-espera]');
   if(fila){const detalle=fila.closest('details');if(detalle)detalle.open=true;fila.scrollIntoView({block:'center'});fila.tabIndex=-1;fila.focus({preventScroll:true});}
   return;
  }
  if(a==='ver-inicial'){
   const bloque=content.querySelector('.lc-interes-original');
   bloque.focus({preventScroll:true});bloque.scrollIntoView({block:'center'});
  }
  else if(a==='copiar-origen'){
   const ruta=b.closest('.lc-url').querySelector('.ld-ruta');
   try{await navigator.clipboard.writeText(ruta.textContent);b.textContent='Enlace copiado';}
   catch{ruta.focus();b.textContent='Copiá la dirección manualmente';}
  }
  else if(a==='abrir')open(id);
  else if(a==='respuesta-sur'||a==='abrir-consulta'){
   // Soltar una selección de texto no debe abrir la consulta ni leer avisos.
   const seleccion=e.detail>0&&window.getSelection();
   if(seleccion&&!seleccion.isCollapsed&&seleccion.containsNode(b,true))return;
   const perfil=b.closest('[data-client]')?.dataset.client;
   const caso=conConsultasWeb(datos).casos.find(c=>c.id===id&&c.perfil_id===perfil);
   if(caso){open(perfil,'caso:'+id);if(!caso.web&&caso.estado==='corregir')form('derivar',id);}
   else status.textContent='La consulta ya no está disponible. Actualizá el listado.';
  }
  else if(a==='volver'){if(notaPendiente()?.value){advertirBorrador('Guarde la nota o vacíe el campo antes de volver al listado.');return;}volverAlListado();}
  else if(a==='bloque'){state.pagina=0;const anterior=state.bloque;state.bloque=anterior===id?'':id;if(!id||id==='calientes'||anterior==='calientes')state.grupo=state.bloque==='calientes'?'caliente':'';paint();}
  else if(a==='limpiar-filtros'){state.pagina=0;for(const k of ['busqueda','propiedad','grupo','etapa','bloque'])state[k]='';paint();}

  else if(a==='pestana'||a==='consultas-cliente'){
   if(notaPendiente()?.value){advertirBorrador('Guarde la nota o vacíe el campo antes de cambiar de consulta.');return;}
   state.filtroFicha=a==='pestana'?id:null;
   status.textContent='';paint(a==='pestana');
   const destino=a==='consultas-cliente'?[...content.querySelectorAll('.lc-resumen-fila')].find(b=>b.dataset.id==='caso:'+id):content.querySelector('#lc-consulta-titulo,.lc-busquedas .ld-on');
   destino?.focus({preventScroll:true});
   (a==='consultas-cliente'?destino:destino?.closest('.lc-individual,.lc-busquedas'))?.scrollIntoView({block:a==='consultas-cliente'?'center':'start'});
  }
    else if(a==='actualizar'){if(!dialog){if(await actualizarCartera())status.textContent='Lectura actualizada.';}}
  else if(a==='propiedad'||a==='lote')asignarOContinuar(a,id);
  else if(['cliente','editar','datos','temperatura','consulta','derivar','busqueda','elegirDomicilio'].includes(a))form(a,id);
 });
 root.addEventListener('input',e=>{if(e.target.name!=='busqueda')return;const pos=e.target.selectionStart;state.pagina=0;state.busqueda=e.target.value;paint();const input=content.querySelector('[name=busqueda]');input.focus();input.setSelectionRange(pos,pos);});
 root.addEventListener('change',e=>{
  if(!e.target.matches('[data-filtro-notas]'))return;
  const s=e.target.value;
  for(const li of content.querySelectorAll('.lc-notas-consulta .ld-ent'))li.hidden=!!s&&li.dataset.etapaNota!==s;
  const older=content.querySelector('.lc-notas-consulta .ld-older');
  if(older)older.hidden=!older.querySelector('li:not([hidden])');
 });
 root.addEventListener('change',e=>{if(['grupo','propiedad','etapa'].includes(e.target.name)){state.pagina=0;state[e.target.name]=e.target.value;if(e.target.name==='grupo'){if(state.bloque==='calientes')state.bloque='';if(!state.bloque&&state.grupo==='caliente')state.bloque='calientes';}paint();}if(e.target.name==='orden'){state.pagina=0;state.orden=e.target.value;try{localStorage.setItem('sur-leads-orden',state.orden);}catch{}paint();}});
 root.addEventListener('submit',async e=>{
  if(!e.target.matches('[data-note]'))return;e.preventDefault();const f=e.target,submit=f.querySelector('[type=submit]'),error=f.querySelector('[role=alert]');if(submit.disabled)return;
  if(readOnly||!api){error.textContent='Vista con datos de QA, sólo lectura. El guardado se puede probar en la vista ficticia.';return;}
  const {texto}=f.elements;
  const perfilId=f.dataset.perfil;
  const pedir=f.elements.pedir_respuesta;
  const bloquear=valor=>{texto.disabled=valor;if(pedir)pedir.disabled=valor;};
  submit.disabled=true;bloquear(true);
  const enConsulta=f.dataset.kind==='consulta';
  if(enConsulta){status.textContent='';resultadoNota(f,'espera','Guardando nota…')}
  try{
   let cmd=noteAttempts.get(f);
   if(!cmd){
    const fresh=conConsultasWeb(await leerDatos(api)),p=fresh.perfiles.find(p=>p.id===perfilId);
    if(!p||state.selected!==perfilId||!content.contains(f))throw Error('PANEL_VERSION_CAMBIO');
    const c=f.dataset.kind==='consulta'?fresh.casos.find(c=>c.perfil_id===p.id&&c.id===f.dataset.scope):null;
    if(f.dataset.kind==='consulta'&&!c)throw Error('La consulta ya no está disponible. Se conserva la nota.');
    const busqueda=f.dataset.kind==='busqueda'?fresh.pedidos.find(b=>b.id===f.dataset.scope&&b.perfil_id===p.id):null;
    if(f.dataset.kind==='busqueda'&&!busqueda)throw Error('PANEL_BUSQUEDA_INVALIDA');
    if(c&&(state.filtroFicha!=='caso:'+c.id||f.dataset.etapa!==(c.estado_crm||(c.web?'':c.estado))))throw Error('PANEL_VERSION_CAMBIO');
    cmd=comando('nota',{texto:texto.value,pedir_respuesta:!!pedir?.checked},{perfil:p,caso:c,busqueda});noteAttempts.set(f,cmd);
   }
   await api.write(cmd.accion,cmd.datos);
   noteAttempts.delete(f);texto.value='';if(pedir)pedir.checked=false;
   error.textContent='';submit.textContent='Guardar nota';
   if(await actualizarCartera()){
    const mensaje=cmd.datos.pedir_respuesta?'Nota guardada. Se pidió una respuesta a Sur Patagonian.':'Nota guardada. Visible para Sur Patagonian, sin aviso.';
    const actual=editores().find(x=>x.dataset.kind===f.dataset.kind&&x.dataset.perfil===perfilId&&x.dataset.scope===f.dataset.scope);
    if(enConsulta&&actual){
     resultadoNota(actual,cmd.datos.pedir_respuesta?'pedido':'guardada',mensaje);
     actual.querySelector('[role=alert]').scrollIntoView({block:'nearest'});
    }else if(!enConsulta)status.textContent=mensaje;
   }else if(enConsulta&&f.isConnected)resultadoNota(f,'borrador','La nota se guardó. Actualizá la ficha para verla.');
  }catch(e){
   if(enConsulta)resultadoNota(f,'error',errorFormal(e));else error.textContent=errorFormal(e);
   if(api.pending?.())submit.textContent='Reintentar la misma nota';
   else noteAttempts.delete(f);
  }finally{submit.disabled=false;bloquear(noteAttempts.has(f));}
 });
 // El menú sigue disponible mientras llega la primera lectura de Leads.
 let salirDeInicio;
 const otraSeccion=new Promise(resolve=>{salirDeInicio=resolve;});
 const avisos=client?.channel?escucharRespuestas(client,uid,()=>refresh(false,true)):null;
 const primeraLectura=datos?paint():refresh(true);
 const listo=Promise.race([primeraLectura,otraSeccion]);
 const clockTimer=setInterval(syncClock,60000);
 const retomar=()=>{if(active&&!document.hidden&&!dialog&&!api?.pending?.())return refresh();};
 if(api){window.addEventListener('focus',retomar);document.addEventListener('visibilitychange',retomar);}
 const timer=api?setInterval(retomar,300000):null;
 return {root,listo,select:open,async mostrarConsulta(ref,activar,vigente){
  if(notaPendiente()?.value||dialog||api?.pending?.()){
   ref.avisar('Terminá la edición pendiente en Leads antes de cambiar de consulta.');return;
  }
  const ok=await refresh(true);
  if(!vigente()||disposed)return;
  // La ficha digital puede haberse unificado desde que se abrió la cartera.
  // Resolver el perfil sólo desde la lectura autorizada y la consulta exacta.
  const web=ok&&ref.contactoWeb&&conConsultasWeb(datos).casos.find(c=>c.web&&c.contacto_id===ref.contactoWeb&&
    c.canal_id===ref.canalId&&(c.propiedad_id??null)===(ref.propiedadId??null)&&
    (c.lote_id??null)===(ref.loteId??null)&&(c.proyecto_slug??null)===(ref.proyectoSlug??null));
  const perfil=ok&&!ref.contactoWeb&&!ref.casoId&&datos.perfiles.some(p=>p.id===ref.perfilId&&p.canal_id===ref.canalId)
   &&(!ref.busquedaId||busquedasCliente(datos,ref.perfilId).some(p=>p.id===ref.busquedaId));
  if(!ok||!(ref.contactoWeb?web:perfil||consultaDeCartera(datos,ref))){
   ref.avisar(ok?'La consulta ya no está disponible.':'No se pudo verificar la consulta. Volvé a intentar.');return;
  }
  const marca=signature;
  retornoPropiedades=()=>{activar(false);ref.volver(marca!==signature);};
  retornoPropiedades.origen=ref.origen;
  activar(true);status.textContent='';open(web?web.perfil_id:ref.perfilId,perfil?(ref.busquedaId?'busqueda:'+ref.busquedaId:'general'):'caso:'+(web?web.id:ref.casoId));
  if(ref.notaId&&!enfocarNota(ref.notaId,true))status.textContent='La nota ya no está disponible en esta consulta.';
 },async mostrarLeads(perfilId){
  retornoPropiedades=null;
  if(notaPendiente()?.value||dialog){status.textContent='Finalice la edición antes de cambiar de ficha.';return;}
  if(!await refresh(true))return;
  if(perfilId&&datos.perfiles.some(p=>p.id===perfilId)){open(perfilId,'general');return;}
  state.selected=null;paint();
  status.textContent=perfilId?'La ficha ya no está disponible.':'Para registrar al interesado, elegí Cargar cliente.';
  content.querySelector('[data-ld="cliente"]')?.focus();
 },refrescar:()=>refresh(true),setView(){retornoPropiedades=null;if(notaPendiente()?.value){status.textContent='Guarde la nota o vacíe el campo antes de volver al listado.';return;}status.textContent='';state.selected=null;paint();},setActive(v){active=v;if(!v){retornoPropiedades=null;salirDeInicio();}},destroy(){avisos?.cerrar();salirDeInicio();disposed=true;window.removeEventListener('focus',retomar);document.removeEventListener('visibilitychange',retomar);clearInterval(timer);clearInterval(clockTimer);close();}};
}
export const mountReadOnly=(root,data,options={})=>mountPanel(root,{data,now:options.now,readOnly:true,onData:options.onData});
let instance=null;
// El menú ya está visible durante la primera lectura. Sólo cuenta una elección
// explícita anterior al montaje, nunca la clase activa de una vista guardada.
export function iniciarEnLeads(elegida){
 return !['propiedades','canal','comunicacion','agenda','herramientas','config','guia'].includes(elegida);
}

export async function mountInmobiliaria(client,{uid,onConfirmar}={}){
 if(!qaPanel(client))return;
 const main=document.getElementById('mainContent'),nav=document.querySelector('.pa-sidebar');if(!main||!nav)throw Error('Contenedor del panel no disponible.');
 const labels={config:'Mi perfil',agenda:'Agenda',cartera:'Leads',propiedades:'Propiedades',canal:'Mi canal',comunicacion:'Mensajería con Sur'};
 nav.querySelectorAll('[data-view]').forEach(b=>{if(!labels[b.dataset.view]){if(!b.closest('details'))b.remove();}else{const span=b.querySelector('span:last-child');if(span)span.textContent=labels[b.dataset.view];else b.textContent=labels[b.dataset.view];}});
 const iconos={config:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',agenda:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v5m8-5v5M7 14h3m3 0h3M7 17h3"/>',canal:'<path d="M3 3v18h18M8 16v-5m5 5V5m5 11V9"/>',"cartera": "<path d=\"M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75\"/>", "propiedades": "<path d=\"M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z\"/><polyline points=\"9,22 9,12 15,12 15,22\"/>", "comunicacion": "<path d=\"M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z\"/>"};nav.querySelectorAll('[data-view]').forEach(b=>{if(labels[b.dataset.view])b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${iconos[b.dataset.view]}</svg>${labels[b.dataset.view]}`;});
 const entry=nav.querySelector('[data-view="cartera"]');if(!entry)throw Error('Entrada de Leads no disponible.');
 if(instance?.uid!==uid){instance?.view.destroy();instance?.observer.disconnect();instance?.root.remove();instance=null;}
 if(!instance){const root=document.createElement('section');root.id='piRoot';main.append(root);const surLogo=nav.querySelector('.ld-partner-logo')?.getAttribute('src')||nav.querySelector('.pa-brand img')?.getAttribute('src');const view=mountPanel(root,{api:panelAPI(client,uid),client,uid,onConfirmar,onData:datos=>pintarMarca(nav.querySelector('.pa-brand'),datos,surLogo)});const observer=new MutationObserver(()=>{if(instance?.active&&root.hidden)root.hidden=false;});observer.observe(root,{attributes:true,attributeFilter:['hidden']});instance={uid,root,view,observer,active:iniciarEnLeads(nav.dataset.elegida)};
  delete nav.dataset.elegida;
 }
 if(!main.contains(instance.root))main.append(instance.root);
 const mark=()=>nav.querySelectorAll('[data-view]').forEach(b=>{const on=b===entry;b.classList.toggle('on',on);if(b.getAttribute('aria-current')!==(on?'page':'false'))b.setAttribute('aria-current',on?'page':'false');});
 const activate=v=>{instance.active=v;instance.view.setActive(v);document.body.classList.toggle('ld-active',v);if(v){instance.root.hidden=false;nav.classList.remove('open');mark();}};
 if(!nav.dataset.ldBound){nav.dataset.ldBound='true';
  let navegacion=0;
  main.addEventListener('panel-consulta-leads',e=>{
   const turno=++navegacion;
   instance.view.mostrarConsulta(e.detail,activate,()=>turno===navegacion);
  });
  main.addEventListener('panel-mostrar-leads',e=>{navegacion++;activate(true);instance.view.mostrarLeads(e.detail.perfilId);});
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(!b)return;navegacion++;if(b.dataset.view==='cartera'){e.preventDefault();e.stopImmediatePropagation();activate(true);instance.view.setView();instance.view.refrescar();}else activate(false);},true);new MutationObserver(()=>{if(instance?.active)mark();}).observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current']});}
 activate(instance.active);
 if(main.getAttribute('aria-busy')==='true')await Promise.all([hojaLista,instance.view.listo]);
}

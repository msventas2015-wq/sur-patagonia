import {destinoCaso, destinoWeb, CRM, CAMINO, asc} from './tablero.mjs';
import {colorCohorteMes} from '../paleta-cohortes.mjs';
import {letraConsulta} from '../panel-activo-api.mjs';
import {hoyAR} from './propiedades.mjs';
const canalesVisibles=()=>globalThis.panelActivoCanal?.puntos?.()||{referencias:[],visitas:[]};
const referenciaEnLeads=f=>f?.caso||f?.webId||'';
const rotuloEnLeads=f=>f.caso?'Carga manual':f.viaDigital||'';
export const hcEstado={periodo:'all',desde:'',hasta:'',situacion:''};
export function identidadCanal(datos,id){
 const canales=datos.canales||[];
 const canal=id?canales.find(c=>c.id===id):canales.length===1?canales[0]:null;
 const marca=canal&&datos.marca?.find(m=>m.id===canal.id);
 const nombre=marca?.nombre?.trim()||canal?.nombre?.trim()||'';
 const logo=/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(marca?.logo||'')?marca.logo:'';
 return {nombre,logo};
}
export function textoAgencia(anterior,actual){
 if(!actual||actual===anterior)return esc(anterior);
 return `<span class="sp-base">${esc(anterior)}</span><span class="sp-agencia" title="${esc(actual)}" dir="auto">${esc(actual)}</span>`;
}
export function gestionAgencia(nombre){return nombre?'Gestión de '+nombre:'Gestión de la inmobiliaria'}
export function puntosDeConsultas(asuntos,enListado=false){
  const n=asuntos.length;
  const manuales=asuntos.filter(x=>x.caso).length, digitales=n-manuales;
  const titulo=(n===1?'1 consulta':n+' consultas')+' de esta persona';
  const desglose=!digitales?'':!manuales?' · Digital':' · '+manuales+(manuales===1?' manual':' manuales')+' · '+cantidad(digitales,'digital','digitales');
  return `<span class="neo-new ld-pc" role="img" tabindex="${enListado?-1:0}" aria-label="${titulo+desglose}" title="${titulo+desglose}">${Array.from({length:5},(_,i)=>i<n?'<i class="on"></i>':'<i></i>').join('')}${n>5?'<b>+</b>':''}</span>`;
}

const meses=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const zona='America/Argentina/Buenos_Aires';
const fechaAR=new Intl.DateTimeFormat('sv-SE',{timeZone:zona,year:'numeric',month:'2-digit',day:'2-digit'});
const etapas={
  borrador:'Sin derivar',enviada:'En validación',corregir:'Requiere corrección',rechazada:'Rechazada',
  ...Object.fromEntries(Object.entries(CRM).map(([k,v])=>[k,k==='visita'?'Visita coordinada':v.nombre])),
  finalizado:'Finalizada en la inmobiliaria',sin_estado:'Sin estado informado'
};
function etapaCRM(valor){
  const k=({en_contacto:'contactado',en_negociacion:'visita',cerrada:'cerrado',descartada:'descartado'})[valor]||valor;
  return Object.hasOwn(CRM,k)?k:'sin_estado';
}
function origen(fecha){
  const tiempo=fecha?Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(fecha)?fecha+'T12:00:00-03:00':fecha):NaN;
  const dia=Number.isFinite(tiempo)?fechaAR.format(tiempo):'';
  return {tiempo:Number.isFinite(tiempo)?tiempo:0,mes:dia.slice(0,7)||'sin_fecha',dia:dia?dia.split('-').reverse().join('/'):'Sin fecha'};
}

// Una gestión ya aceptada y su contacto de Sur representan una sola consulta.
// Sólo se proyectan campos visibles de esa consulta, nunca notas o mensajes.
const hcTerminada=f=>['cerrado','descartado','rechazada','finalizado'].includes(f.etapa);
const hcDia=t=>t?fechaAR.format(t):'';
const hcFecha=d=>d?Number(d.slice(8))+' '+meses[Number(d.slice(5,7))-1].toLowerCase()+' '+d.slice(0,4):'Sin fecha';
export function hcRango(){
 const hoy=hoyAR(),primero=hoy.slice(0,7)+'-01';
 const dias=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 const anterior=dias(primero,-1);
 const [a,b]={all:['',hoy],today:[hoy,hoy],week:[dias(hoy,-6),hoy],actual:[primero,hoy],month:[dias(hoy,-29),hoy],previous:[anterior.slice(0,7)+'-01',anterior],own:[hcEstado.desde,hcEstado.hasta]}[hcEstado.periodo];
 return {a,b,dentro:d=>!!d&&d>=a&&d<=b};
}
function hcIndice(data,perfiles,filas,contactos){
 const personas=new Map(),porFila=new Map(),casos=new Map(data.casos.map(c=>[c.id,c]));
 const web=new Map(contactos.map(q=>['contacto:'+q.canal_id+'|'+q.id,q]));
  // Identidad web opaca: un contacto vinculado puede identificar un perfil de esta cartera.
  const porPersona=new Map(),puntos=canalesVisibles().referencias;
  for(const c of casos.values()){
    if(!c.contacto_id||!perfiles.has(c.perfil_id))continue;
    const contacto=web.get('contacto:'+c.canal_id+'|'+c.contacto_id);
    if(!contacto?.persona_id)continue;
    const k=c.canal_id+'|'+contacto.persona_id;
    const perfil=perfiles.get(c.perfil_id);
    if(perfil.canal_id===c.canal_id)porPersona.set(k,porPersona.has(k)&&porPersona.get(k)!==perfil?null:perfil);
  }
  const identificar=(email,id,nombre,fecha,telefono,persona='')=>{
    const mail=String(email||'').trim().toLowerCase(),k=mail?'mail:'+mail:persona?'web:'+persona:'sin-correo:'+id;
   let p=personas.get(k);
   if(!p){p={id:personas.size,mail,telefono,nombre:nombre||'Sin nombre',alta:'',consultas:[]};personas.set(k,p)}
   if(fecha&&(!p.alta||fecha<p.alta))p.alta=fecha;
   return p;
 };
 for(const r of perfiles.values())identificar(r.email,r.id,r.nombre,hcDia(origen(r.created_at).tiempo),r.telefono);
 for(const f of filas){
   const c=casos.get(f.caso),r=c?perfiles.get(c.perfil_id):web.get(f.clave);
   const key=!c&&r?.persona_id?r.canal_id+'|'+r.persona_id:'';
   const perfil=c?r:porPersona.get(key);
   const p=identificar(perfil?.email,perfil?.id||f.clave,f.cliente,hcDia(f.tiempo),perfil?.telefono,perfil?'':key);
   if(!perfil){
     // Un contacto histórico puede tener correo en Sur sin exponer ni correo ni persona_id.
     p.digital=true;
     if(key||data.canales?.find(canal=>canal.id===r?.canal_id)?.totales_historicos?.sin_correo===0)p.identificada=true;
   }
   if(!c&&f.codigo&&r){
     f.webId='web:'+r.canal_id+'|'+r.id;
     f.destino=destinoWeb(r,data.lotes_asignados||[]);
   }
   f.crm=c?c.estado==='aprobada':true;
   f.letra=c?letraConsulta(c.orden_consulta):'';
   const ingreso=c?c.created_at:r?.fecha||r?.created_at;
   f.horaIngreso=ingreso&&/[T ]\d{2}:\d{2}/.test(ingreso)&&Number.isFinite(Date.parse(ingreso))
     ?new Date(ingreso).toLocaleTimeString('es-AR',{timeZone:zona,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):'';
   const ref=r?.canal_ref&&puntos.find(v=>v.canal_id===r.canal_id&&v.codigo===r.canal_ref);
   const prefijo=identidadCanal(data,r?.canal_id).nombre+' → ';
   f.punto=ref?.nombre?.startsWith(prefijo)?ref.nombre.slice(prefijo.length):ref?.nombre||r?.canal_ref||'';
   f.viaDigital=!f.codigo?'':r?.canal_via==='qr'?'QR':r?.canal_via==='link'?'Enlace':'Vía no registrada';
   p.consultas.push(f);porFila.set(f.clave,p);
 }
 const todos=[...personas.values()];
 for(const p of todos){
   // Mantener la referencia de Leads incluso al filtrar por fecha o por etapa.
   p.consultas.filter(f=>f.webId).sort((a,b)=>asc(web.get(a.clave),web.get(b.clave)))
     .forEach((f,i)=>{f.numeroWeb=i+1});
   p.consultas.sort((a,b)=>b.tiempo-a.tiempo);
   p.crm=p.consultas.filter(f=>f.crm).length;
 }
 const {a,b,dentro}=hcRango();
 const total=todos.filter(p=>(p.mail||p.identificada)&&(!p.alta||p.alta<=b)).sort((l,r)=>r.alta.localeCompare(l.alta)||l.nombre.localeCompare(r.nombre,'es',{numeric:true}));
 const pendientes=todos.filter(p=>!p.mail&&!p.digital&&p.alta<=b);
 const nuevos=total.filter(p=>dentro(p.alta));
 const vuelven=total.filter(p=>p.alta&&p.alta<a&&p.consultas.some(f=>dentro(hcDia(f.tiempo))));
 const periodo=a?filas.filter(f=>dentro(hcDia(f.tiempo))):filas;
 return {todos,total,pendientes,nuevos,vuelven,porFila,periodo,a,b,desde:total.at(-1)?.alta,eventos:data.eventos||[],historia:data.crm_historia||[]};
}
function hcResumen(modelo,opciones,actividad){
 const h=modelo.hc,{a,b,periodo}=h;
 const ok=modelo.totales&&modelo.totales.clientes===h.todos.filter(p=>p.mail||p.identificada).length;
 const vigentes=periodo.filter(f=>!hcTerminada(f)).length;
 const controles=[['all','Desde el inicio'],...([['today','Hoy'],['week','Últimos 7 días']]),['actual','Este mes'],['month','Últimos 30 días'],['previous','Mes anterior'],['own','Elegir fechas']];
 const cabecera='<div class="hc-cab"><div><h2>'+('Cartera completa')+'</h2><span class="hc-rango">'+(a||h.desde?hcFecha(a||h.desde)+' – ':'Hasta ')+hcFecha(b)+'</span></div>'+
 ('<label class="cv-periodo" for="cvPeriodo">Período</label>')+'<select id="cvPeriodo" data-hc-periodo aria-label="Período de clientes y consultas">'+controles.map(([i,t])=>opcion(i,t,hcEstado.periodo)).join('')+'</select></div>'+
 '<div class="mc-selector">'+control('codigo','QR y enlaces',opciones)+'</div>'+
 '<form class="hc-rango-form" '+(hcEstado.periodo==='own'?'':'hidden')+'><label>Desde<input required type="date" name="desde" min="2000-01-01" max="'+hoyAR()+'" value="'+(a||h.desde||b)+'"></label><label>Hasta<input required type="date" name="hasta" min="2000-01-01" max="'+hoyAR()+'" value="'+b+'"></label><button class="pa-button" type="submit">Aplicar</button><button class="pa-button" type="button" data-hc-reset>Restablecer</button><span role="alert"></span></form>';
 const manuales=periodo.filter(f=>f.caso).length;
 const web=periodo.filter(f=>!f.caso&&f.codigo).length;
 const otras=periodo.length-manuales-web;
 const separador='<span class="hc-separador"> · </span>';
 const desglose=modelo.totales?`<small class="hc-desglose">${cantidad(manuales,'manual','manuales')}${separador}${cantidad(web,'digital','digitales')}${otras?separador+otras+' de Sur':''}</small>`:'';
 if(!ok)return cabecera+'<div class="hc-incompleto">'+(modelo.totales?'<p role="status">'+cantidad(modelo.totales.clientes,'cliente único','clientes únicos')+' · '+cantidad(modelo.totales.provisionales,'ficha provisional','fichas provisionales')+'</p>':'')+'<p role="status">Histórico incompleto. Actualizá el panel para verificar los totales.</p>'+desglose+'</div>'+actividad;
 const medida=(n,t,d,k)=>'<button type="button" data-hc-grupo="'+k+'" class="hc-valor"><strong>'+n+'</strong><span>'+t+' <span aria-hidden="true">›</span><small>'+d+'</small>'+(k==='consultas'?desglose:'')+'</span></button>';
 const aux=h.pendientes.length?cantidad(h.pendientes.length,'provisional','provisionales')+' aparte':'Desde el inicio';
 return cabecera+'<div class="hc-medidas" role="group" aria-label="Cartera completa">'+
 (a?'<button type="button" data-hc-grupo="total" class="hc-acumulado"><span>Acumulado al '+hcFecha(b)+'</span><span><strong>'+h.total.length+'</strong> clientes únicos <span aria-hidden="true">›</span></span>'+(h.pendientes.length?'<small>'+aux+'</small>':'')+'</button>':medida(h.total.length,'Clientes únicos',aux,'total'))+
 (a?medida(h.nuevos.length,'Nuevos','Primer ingreso','nuevos')+medida(h.vuelven.length,'Volvieron','Ya eran clientes','vuelven'):'')+
 medida(periodo.length,'Consultas',a?'En el período':vigentes+' abiertas'+separador+(periodo.length-vigentes)+' finalizadas','consultas')+
 (!a?medida(periodo.filter(f=>f.crm).length,'En el CRM de Sur',cantidad(periodo.filter(f=>f.crm&&hcTerminada(f)).length,'finalizada','finalizadas')+' incluida'+(periodo.filter(f=>f.crm&&hcTerminada(f)).length===1?'':'s'),'crm'):'')+actividad+'</div>';
}
function hcSegmentos(modelo,filtro){
 const fs=filtrarConsultas(modelo.hc.periodo,{codigo:filtro.codigo,mes:filtro.mes}).filter(f=>(!filtro.via||origenFila(f)===filtro.via)&&(!filtro.anio||anioFila(f)===filtro.anio));
 const fin=fs.filter(hcTerminada).length;
 return '<div class="hc-estados" role="group" aria-label="Situación de las consultas">'+[['','Todas',fs.length],['curso','Abiertas',fs.length-fin],['fin','Finalizadas',fin],...(hcEstado.situacion==='crm'?[['crm','En CRM',fs.filter(f=>f.crm).length]]:[])].map(([v,t,n])=>'<button type="button" data-hc-situacion="'+v+'" aria-pressed="'+(hcEstado.situacion===v)+'">'+t+' <b>'+n+'</b></button>').join('')+'</div>';
}
function hcIncluye(f){
 return !hcEstado.situacion||(hcEstado.situacion==='crm'?f.crm:hcTerminada(f)===(hcEstado.situacion==='fin'));
}
function hcBoton(f){
 return '<button class="pa-button" type="button" data-hc-recorrido="'+esc(f.clave)+'">Ver recorrido</button>';
}

// El historial reconstruye únicamente los hitos públicos de cada consulta.
export function hcAbrir(h,{grupo='total',fila='',persona=null,busqueda='',pagina=0,seleccionada='',volverLeads}){
 const dlg=document.createElement('dialog');
 dlg.className='hc-dialogo';
 dlg.setAttribute('aria-labelledby','hc-titulo');
 document.body.append(dlg);
 const rotulos={total:'Clientes únicos',nuevos:'Clientes nuevos',vuelven:'Clientes que volvieron'};
 const desdeLista=!fila;
 const personas=h[grupo];
 let seleccion=h.porFila.get(seleccionada||fila)||(persona!=null?h.todos[persona]:null);
 const cierre='<button type="button" data-hc-cerrar aria-label="Cerrar historial" class="hc-cerrar">×</button>';
 const normalizar=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const verNumero=(n,t)=>'<span><b>'+n+'</b> '+t+'</span>';
 function lista(){
   const q=normalizar(busqueda);
   const datos=p=>[p.nombre,p.mail,p.telefono,...p.consultas.map(f=>f.cliente)];
   const res=personas.filter(p=>datos(p).some(v=>normalizar(v).includes(q)));
   if(q){const exacta=p=>datos(p).some(v=>normalizar(v)===q);res.sort((a,b)=>Number(exacta(b))-Number(exacta(a)))}
   const tam=innerHeight<790?4:innerWidth<=720||innerHeight<990?6:8;
   const max=Math.max(1,Math.ceil(res.length/tam));
   pagina=Math.min(pagina,max-1);
   const filas=res.slice(pagina*tam,pagina*tam+tam).map(p=>`<li><button type="button" data-hc-cliente="${p.id}">
    <span><strong>${esc(p.nombre)}</strong><small>Desde el ${hcFecha(p.alta)}</small></span>
    ${verNumero(p.consultas.length,p.consultas.length===1?'consulta':'consultas')}${verNumero(p.crm,'en CRM')}<span aria-hidden="true">›</span></button></li>`).join('');
   dlg.querySelector('.hc-listado').innerHTML=`<div class="hc-leyenda" role="status">${cantidad(res.length,'cliente')} · Consultas de todo su historial</div>
    ${filas?'<ul>'+filas+'</ul>':'<p>Sin coincidencias. Probá con otro nombre, correo o teléfono.</p>'}
    ${max>1?`<div class="hc-pag"><button type="button" data-hc-pag="-1" ${!pagina?'disabled':''}>Anterior</button><span>${pagina+1} de ${max}</span><button type="button" data-hc-pag="1" ${pagina+1>=max?'disabled':''}>Siguiente</button></div>`:''}`;
 }
 function directorio(){
   dlg.innerHTML=`<header><div><h2 id="hc-titulo">${rotulos[grupo]}</h2>
   <p>${grupo==='total'?'Desde el inicio hasta el '+hcFecha(h.b):hcFecha(h.a)+' – '+hcFecha(h.b)}</p></div>${cierre}</header>
   <input type="search" placeholder="Nombre, correo o teléfono" aria-label="Buscar por nombre, correo o teléfono" value="${esc(busqueda)}">
   <div class="hc-listado"></div>`;
   lista();dlg.scrollTop=0;
   const entrada=dlg.querySelector('input');
   entrada.oninput=()=>{busqueda=entrada.value;pagina=0;lista()};
   (dlg.querySelector('[data-hc-cliente="'+seleccion?.id+'"]')||entrada).focus({preventScroll:true});
 }
 function consulta(f,abierta){
   const referencia=f.horaIngreso;
   const canal=f.caso?'Carga manual':f.codigo?f.viaDigital+(f.punto&&!f.destino?.startsWith(f.punto)?' de '+f.punto:''):'Registro de Sur';
   const hitos=[{t:f.tiempo,texto:f.caso?'Consulta cargada por la inmobiliaria':'Consulta recibida por Sur',por:f.caso&&f.agencia?'Consulta cargada por '+f.agencia:''}];
   if(f.caso){
     const nombres={enviar_borrador:'Derivada a Sur',enviar:'Derivada a Sur',aprobar:'Aprobada · Ingreso al CRM',rechazar:'Rechazada',corregir:'Requiere corrección',contacto_validacion:'Contacto de validación',pedir_correccion:'Corrección solicitada',reenviar:'Reenviada a Sur'};
     for(const e of h.eventos)if(e.caso_id===f.caso){
       const rotulo=e.accion==='seguimiento'?({activo:'Seguimiento retomado',pausa:'Seguimiento en pausa',finalizado:'Finalizada en la inmobiliaria'})[e.detalle?.seguimiento]||'Seguimiento actualizado':Object.hasOwn(nombres,e.accion)?nombres[e.accion]:'';
       if(rotulo)hitos.push({t:origen(e.created_at).tiempo,texto:rotulo});
     }
     for(const e of h.historia)if(e.caso_id===f.caso&&e.estado_nuevo)hitos.push({t:origen(e.created_at).tiempo,texto:tituloEtapa(etapaCRM(e.estado_nuevo))});
   }
   if(f.webId){
     const mov=globalThis.panelActivoCanal?.current?.()?.traza||[],[canal,contacto]=f.webId.slice(4).split('|');
     for(const m of mov){
       if(!m.contacto_id||contacto!==m.contacto_id)continue;
       if(m.canal_id&&m.canal_id!==canal)continue;
       const estado=m.estado_publico||m.estado_nuevo,t=origen(m.fecha_evento||m.fecha_evento_publica).tiempo;
       if(t&&estado&&estado!=='nueva'&&!hitos.some(h=>h.t===t))hitos.push({t,texto:tituloEtapa(etapaCRM(estado))});
     }
   }
   const pasos=hitos.filter(e=>e.t&&e.t<=Date.now()).sort((a,b)=>a.t-b.t);
   const avance=pasos.map((e,i)=>{
     const fecha=hcDia(e.t),mismoDia=i>0&&hcDia(pasos[i-1].t)===fecha;
     const hora=pasos.some(p=>hcDia(p.t)===fecha&&p.t!==e.t)?new Date(e.t).toLocaleTimeString('es-AR',{timeZone:zona,hour:'2-digit',minute:'2-digit'}):'';
     const inicioCRM=((!f.caso&&i===0)||e.texto==='Aprobada · Ingreso al CRM');
     const rotulo=(inicioCRM||i===0)?`<li class="cv-hito${inicioCRM?' cv-hito-sur':''}"><strong>${inicioCRM?'CRM de Sur Patagonian':textoAgencia('Gestión de la inmobiliaria',gestionAgencia(f.agencia))}</strong></li>`:'';
     return `${rotulo}<li><time datetime="${fecha}">${mismoDia&&!inicioCRM?'':hcFecha(fecha)}${hora?'<small>'+hora+'</small>':''}</time><span>${pasos.length>1?'<span class="hc-numero" aria-hidden="true">'+(i+1)+'.</span> ':''}${textoAgencia(e.texto,e.por)}</span></li>`;
   }).join('');
   return `<details data-hc-asunto="${esc(f.clave)}" ${abierta?'open':''}><summary>
    <span><strong>${esc(f.destino||'Consulta general')}</strong><small>${hcFecha(hcDia(f.tiempo))} · ${esc([referencia,canal].filter(Boolean).join(' · '))}</small></span>
    <span class="hc-etapa" style="--hc-color:${colorEtapa(f.etapa)}">${esc(tituloEtapa(f.etapa))}${`<small>${f.crm?(f.caso?'CRM de Sur':'Atiende Sur'):textoAgencia('Inmobiliaria',f.agencia)}</small>`}</span><span class="hc-ind" aria-hidden="true">›</span></summary>
    <div class="hc-eventos"><ol>${avance}${pasos.at(-1)?.texto===tituloEtapa(f.etapa)?'':`<li><span>Estado actual</span><span>${esc(tituloEtapa(f.etapa))}</span></li>`}</ol>
    ${referenciaEnLeads(f)?`<button type="button" data-hc-ir="${esc(referenciaEnLeads(f))}">Abrir en Leads</button>`:'<small>Atiende Sur · Solo se informan el ingreso y la etapa actual.</small>'}</div></details>`;
 }
 function ficha(){
   const p=seleccion;
   dlg.innerHTML=`<header><div>${desdeLista?'<button type="button" data-hc-volver>← Volver al listado</button>':''}
   <h2 id="hc-titulo" tabindex="-1">${esc(p.nombre)}</h2><p>${(p.mail||p.identificada)?'Cliente desde el '+hcFecha(p.alta):'Ficha provisional'}</p></div>${cierre}</header>
   <div class="hc-balance"><strong>${cantidad(p.consultas.length,'consulta')} en total</strong><span>${p.crm} ${p.crm===1?'ingresó':'ingresaron'} al CRM de Sur</span></div>
   <div class="hc-historia">${p.consultas.map(f=>consulta(f,f.clave===(seleccionada||fila||p.consultas[0]?.clave))).join('')||'<p>Todavía no hay consultas.</p>'}</div>`;
   dlg.scrollTop=0;
   dlg.querySelector('h2').focus({preventScroll:true});
   if(fila||seleccionada)dlg.querySelector('details[open]')?.scrollIntoView({block:'nearest'});
 }
 dlg.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-hc-cerrar'))dlg.close();
   if(b.hasAttribute('data-hc-volver')){fila='';seleccionada='';directorio()}
   if(b.dataset.hcPag){pagina+=Number(b.dataset.hcPag);lista();dlg.scrollTop=0;dlg.querySelector('[data-hc-cliente]')?.focus({preventScroll:true})}
   if(b.dataset.hcCliente){seleccion=h.todos[Number(b.dataset.hcCliente)];ficha()}
   if(b.dataset.hcIr){
     const clave=b.closest('details').dataset.hcAsunto;
     dlg.close();
     volverLeads(b.dataset.hcIr,{grupo,fila:desdeLista?'':clave,persona:seleccion.id,busqueda,pagina,seleccionada:clave});
   }
 };
 dlg.onclose=()=>dlg.remove();
 if(seleccion)ficha();else directorio();
 dlg.showModal();
 if(seleccion){dlg.querySelector('h2').focus({preventScroll:true});if(fila||seleccionada)dlg.querySelector('details[open]')?.scrollIntoView({block:'nearest'})}
 else dlg.querySelector('input').focus({preventScroll:true});
}
export function resumenCanal(data,contactos){
  const disponibles=data.canales.filter(c=>c.totales_historicos!==null);
  const canales=new Set(disponibles.map(c=>c.id));
  const perfiles=new Map(data.perfiles.filter(p=>canales.has(p.canal_id)).map(p=>[p.id,p]));
  const filas=[],vinculados=new Set(),vistos=new Set();
  for(const c of data.casos){
    const p=perfiles.get(c.perfil_id);
    if(!c.id||!p||p.canal_id!==c.canal_id||vistos.has(c.id))continue;
    vistos.add(c.id);
    if(c.contacto_id)vinculados.add(c.canal_id+'|'+c.contacto_id);
    const etapa=c.estado==='aprobada'?etapaCRM(c.estado_crm):
      c.estado==='borrador'&&c.seguimiento==='finalizado'?'finalizado':c.estado;
    filas.push({clave:'caso:'+c.id,caso:c.id,agencia:identidadCanal(data,c.canal_id).nombre,cliente:p.nombre||c.nombre,destino:destinoCaso(c),via:'Leads',
      etapa:Object.hasOwn(etapas,etapa)?etapa:'sin_estado',...origen(c.created_at)});
  }
  for(const q of contactos){
    const id=q.canal_id+'|'+q.id;
    if(!q.id||!q.canal_ref||!canales.has(q.canal_id)||vinculados.has(id))continue;
    vinculados.add(id);
    const web=q.origen==='web';
    filas.push({clave:'contacto:'+id,cliente:q.nombre,destino:q.propiedad||'Consulta general',
      codigo:web?q.canal_ref:'',via:web?(q.canal_via==='qr'?'QR':q.canal_via==='link'?'Enlace':'Vía no registrada')+' · '+q.canal_ref:'Registro de Sur',
      etapa:etapaCRM(q.estado),...origen(q.fecha||q.created_at)});
  }
  // La base cuenta correos de toda la cartera, incluidos los perfiles sin consultas.
  const t=disponibles[0]?.totales_historicos;
  const valido=t&&['clientes','provisionales','sin_correo','consultas','perfiles'].every(k=>
    Number.isSafeInteger(t[k])&&t[k]>=0&&disponibles.every(c=>c.totales_historicos?.[k]===t[k]))&&
    t.consultas===filas.length&&t.perfiles===perfiles.size;
  const inmobiliaria=disponibles.length===1?identidadCanal(data,disponibles[0].id).nombre:'';
  return {hc:hcIndice(data,perfiles,filas,contactos),inmobiliaria,filas:filas.sort((a,b)=>b.tiempo-a.tiempo),totales:valido?t:null};
}

export function filtrarConsultas(filas,{mes,etapa,codigo}){
  return filas.filter(f=>(!mes||f.mes===mes)&&(!etapa||f.etapa===etapa)&&(!codigo||f.codigo===codigo));
}

// Cada inmobiliaria difunde un solo código por inmueble. Los históricos siguen siendo medibles.
export function puntosCanal(data,referencias,visitas){
  const canales=new Map(data.canales.filter(c=>c.totales_historicos!==null).map(c=>[c.id,c]));
  const entradas=new Map();
  for(const v of visitas)if(['qr','link'].includes(v.canal_via))
    entradas.set(v.canal_ref,(entradas.get(v.canal_ref)||0)+1);
  const unicas=new Map(referencias.filter(r=>canales.has(r.canal_id)&&r.codigo&&r.id).map(r=>[r.id,r]));
  const puntos=[...unicas.values()].map(r=>{
    const p=data.catalogo.find(p=>p.canal_id===r.canal_id&&p.referencia_id===r.id&&p.codigo===r.codigo&&p.propiedad_id===r.propiedad_id);
    const proyecto=canales.get(r.canal_id).proyectos_canal?.find(x=>x.referencia_id===r.id&&x.directo===true);
    const general=!r.propiedad_id&&new Map([['/','Portada'],['/propiedades','Propiedades'],['/proyectos','Proyectos'],['/servicios','Servicios']]).get(r.destino);
    const casa=p&&r.destino==='/propiedad.html?id='+p.propiedad_id;
    const tipo=casa?'Propiedad':proyecto?'Desarrollo':general||'Punto';
    const nombre=(casa&&p.titulo)||proyecto?.nombre||r.nombre||r.codigo;
    const slug=proyecto&&!r.propiedad_id?String(r.destino||'').match(/^\/(?:proyecto-mini\?slug=)?([a-z0-9][a-z0-9-]*)$/)?.[1]:'';
    const destinoValido=r.propiedad_id?casa:proyecto?(!general&&slug):general;
    const compartir=r.activo===true&&/^[a-z0-9-]{2,80}$/.test(r.codigo)&&Boolean(destinoValido);

    return {id:r.id,codigo:r.codigo,tipo,nombre,compartir,activo:r.activo===true,entradas:entradas.get(r.codigo)||0,
      canal_id:r.canal_id,propiedad_id:casa?p.propiedad_id:null,ficha:casa?p.id:null,slug:slug||'',destino:r.destino,etiqueta:r.nombre};
  });
  // La relación autorizada identifica la casa. La RPC verifica el desarrollo
  // y su destino directo. Las dos rutas públicas del proyecto comparten slug.
  const asignaciones=new Map();
  for(const p of puntos){
    if(!p.compartir||(!p.propiedad_id&&!p.slug))continue;
    const k=JSON.stringify([p.canal_id,p.tipo,p.propiedad_id||p.slug]);
    const anterior=asignaciones.get(k);
    if(!anterior){asignaciones.set(k,p);continue;}
    anterior.compartir=p.compartir=false;
    anterior.conflicto=p.conflicto=true;
  }
  return puntos.sort((a,b)=>Number(b.activo)-Number(a.activo)||a.tipo.localeCompare(b.tipo,'es')||a.nombre.localeCompare(b.nombre,'es'));
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const etiqueta=m=>m==='sin_fecha'?'Sin fecha':meses[Number(m.slice(5))-1]+' '+m.slice(0,4);
const cantidad=(n,unidad,plural=unidad+'s')=>n+' '+(n===1?unidad:plural);
const opcion=(valor,texto,elegido)=>`<option value="${esc(valor)}"${valor===elegido?' selected':''}>${esc(texto)}</option>`;
const control=(nombre,titulo,opciones)=>`<label>${titulo}<select data-canal-filtro="${nombre}">${opciones}</select></label>`;
const item=(n,rotulo,detalle='')=>`<div><strong>${n??'—'}</strong><span>${rotulo}${detalle?`<small>${esc(detalle)}</small>`:''}</span></div>`;

// Una sola proyección para la recta y la lista. La actividad digital mantiene su propio período.
const principales=['borrador','enviada','rechazada','nueva','contactado','visita','visita_realizada','oferta','cerrado','descartado'];
const especiales=['corregir','finalizado','sin_estado'];
const grupos={manual:'Cargas manuales',web:'Consultas digitales',sur:'Registro de Sur'};
const origenFila=f=>f.caso?'manual':f.codigo?'web':'sur';
const anioFila=f=>f.mes==='sin_fecha'?'sin_fecha':f.mes.slice(0,4);
const tituloEtapa=k=>k==='oferta'?'Oferta enviada':etapas[k];
const colorEtapa=k=>CRM[k]?.color||CAMINO.find(s=>s.id===(k==='borrador'?'inmobiliaria':k))?.color||
  (k==='sin_estado'?'#6f6b72':CRM.descartado.color);
const silueta=`<svg viewBox="-5.8 -15 11.6 21.5" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round">
  <circle cy="-12" r="2.4" fill="currentColor" stroke="none"/><path d="M0-8.6V-1L-3.4 5.4M0-1L3.4 5.4M-3.8-5.8H3.8"/></svg>`;
function botonCRM(accion,id,contenido,activo,resto=''){
  return `<button type="button" data-action="mc_${accion}" data-id="${esc(id)}" aria-pressed="${!!activo}" ${resto}>${contenido}</button>`;
}
function graficoCanal(modelo,filtro,filas,anios,elegida){
  const {mes,etapa,via,anio,codigo}=filtro;
  const porEtapa=new Map(),porMes=new Map(),volumen=new Map();
  // Cada eje cuenta el recorte del otro. Las columnas mantienen su posición.
  let totalMes=0,totalEtapa=0;
  // De la más antigua a la más reciente, sin invertir el orden de la lista de QA.
  for(const f of [...filas].reverse()){
    volumen.set(f.etapa,(volumen.get(f.etapa)||0)+1);
    if(!etapa||etapa===f.etapa){
      porMes.set(f.mes,(porMes.get(f.mes)||0)+1);
      totalEtapa++;
    }
    if(mes&&f.mes!==mes)continue;
    totalMes++;
    if(!porEtapa.has(f.etapa))porEtapa.set(f.etapa,[]);
    porEtapa.get(f.etapa).push(f);
  }
  const contador=k=>porEtapa.get(k)?.length||0;
  const estaciones=k=>{
    const items=porEtapa.get(k)||[],n=items.length;
    const figuras=items.map((f,i)=>{
      const titulo=[f.cliente||'Consulta',rotuloEnLeads(f),f.destino,f.dia,tituloEtapa(k)].filter(Boolean).join(' · ');
      const atenuada=(etapa&&k!==etapa)||(elegida&&elegida!==f);
      const separacion=i>0&&f.mes!==items[i-1].mes?' mc-separa':'';
      return botonCRM('figura',f.clave,silueta,elegida===f,
        `data-mes="${f.mes}" tabindex="${(elegida?.etapa===k?elegida===f:i===0)?0:-1}" class="mc-persona${separacion}${atenuada?' mc-tenue':''}" style="--mc-mes:${colorCohorteMes(f.mes)}" title="${esc(titulo)}" aria-label="${esc(titulo)}"`);
    }).join('');
    const rotulo=botonCRM('etapa',k,`<span>${tituloEtapa(k)}</span><b>${n}</b>`,etapa===k,
      `class="mc-rotulo" ${!n&&etapa!==k?'disabled':''}`);
    const flecha='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const paso=(valor,texto)=>`<button type="button" data-cv-paso="${valor}" aria-label="${texto} · ${esc(tituloEtapa(k))}">${flecha}</button>`;
    const verLista=n>60?`<button type="button" data-cv-lista aria-label="Ver ${n} consultas en ${esc(tituloEtapa(k))}">Ver ${n} ↓</button>`:'';
    const paginador=n>4&&principales.includes(k)?`<div class="cv-paso" hidden>${paso(-1,'Figuras anteriores')}<output aria-label="Figuras visibles · ${esc(tituloEtapa(k))}" aria-live="polite" aria-atomic="true"></output>${paso(1,'Figuras siguientes')}</div>`:'';
    return `<div data-mc-etapa="${k}" style="--mc-color:${colorEtapa(k)}">
      ${principales.includes(k)?rotulo:''}${principales.includes(k)||n?`<div class="mc-personas">${figuras}</div>`:''}${principales.includes(k)?'':rotulo}${paginador}${verLista}</div>`;
  };
  const anchuras=[88,84,86,80,94,88,86,78,70,92];
  const columnas=principales.map((k,i)=>Math.max(anchuras[i],(volumen.get(k)||0)*13+16));
  const min=columnas.reduce((s,n)=>s+n,0);
  // Una posición por etapa, incluso sin consultas. Cada figura sigue siendo seleccionable.
  const denso=min>1370;
  // Ampliación bajo demanda. Cada consulta ofrece un área táctil de 44 px.
  const ampliadas=principales.map((k,i)=>Math.max(anchuras[i]+10,Math.min(10,volumen.get(k)||0)*44+(16)));
  const anchosVisibles=columnas.map((n,i)=>n>196?'minmax('+anchuras[i]+'px,'+Math.min(3,Math.sqrt(n/300)+.35).toFixed(2)+'fr)':Math.max(66,anchuras[i]-10)+'px').join(' ');
  const tituloAnio=anio==='sin_fecha'?'Sin fecha':anio;
  const opciones=anios.map(y=>opcion(y,y==='sin_fecha'?'Sin fecha':y,anio)).join('');
  const selector=anios.length>1?`<select data-canal-filtro="anio" aria-label="Año de ingreso">${opcion('','Todos los años',anio)+opciones}</select>`:'';
  const rangos=anio?[anio]:anios;
  function mesBoton(key,titulo){
    const n=porMes.get(key)||0;
    return botonCRM('mes',key,`<span>${titulo}</span><b>${n}</b>`,mes===key,
      `class="${elegida?.mes===key?'mc-notado':''}" style="--mc-mes:${colorCohorteMes(key)}" aria-label="${esc(etiqueta(key))} · ${cantidad(n,'consulta')}" ${!n&&mes!==key?'disabled':''}`);
  }
  const leyenda=rangos.map(y=>y==='sin_fecha'?`<div class="mc-sin-fecha">${mesBoton(y,'Sin fecha')}</div>`:
    `<div class="mc-leyenda">${rangos.length>1?`<strong>${esc(y)}</strong>`:''}<div class="mc-meses">${
      meses.map((m,i)=>mesBoton(y+'-'+String(i+1).padStart(2,'0'),m)).join('')}</div></div>`).join('');
  const universo=modelo.filas.filter(f=>(!codigo||f.codigo===codigo)&&(!anio||anioFila(f)===anio)&&(!mes||mes===f.mes));
  const fuentes=[['','Todas'],...Object.entries(grupos)].map(([v,nombre])=>{
    const n=v?universo.filter(f=>origenFila(f)===v).length:universo.length;
    if(v==='sur'&&!n&&via!=='sur')return '';
    return botonCRM('origen',v,`${!v?('Todos'):nombre} <b>${n}</b>`,(via||'')===v);
  }).join('');

  const otras=especiales.map(estaciones).join('');
  const exhibidas=filas.filter(f=>!mes||mes===f.mes);
  const enSur=exhibidas.filter(f=>f.crm);
  const webDirecta=enSur.filter(f=>origenFila(f)==='web').length;
  const aprobadas=enSur.filter(f=>f.caso).length;
  const registros=enSur.length-webDirecta-aprobadas;
  const pre=exhibidas.length-enSur.length;
  const desgloseSur=[webDirecta?cantidad(webDirecta,'digital','digitales'):'',aprobadas?cantidad(aprobadas,'derivación aprobada','derivaciones aprobadas'):'',registros?cantidad(registros,'registro de Sur','registros de Sur'):''].filter(Boolean).join(' · ');
  const enCartera=filtro.codigo?modelo.filas.find(f=>f.codigo===filtro.codigo)?.punto||modelo.hc.periodo.find(f=>f.codigo===filtro.codigo)?.punto||canalesVisibles().referencias.find(v=>v.codigo===filtro.codigo)?.nombre||filtro.codigo:'';
  const tramo=(lado,total,encabezado,sub)=>`<div class="mc-tramo cv-${lado}"><div><h3>${lado==='previo'?textoAgencia(encabezado,gestionAgencia(modelo.inmobiliaria)):esc(encabezado)}</h3><small>${lado==='previo'&&modelo.inmobiliaria?textoAgencia(modelo.inmobiliaria+' · '+sub,sub):esc(sub)}</small></div><strong>${total}</strong></div>`;
  const altoVolumen=k=>volumen.get(k)||0;
  const pesos=principales.map((k,i)=>{
    const base=[81,79,85,75,87,87,83,76,66,98][i];
    return 'minmax('+base+'px,'+Math.min(4.4,1+Math.sqrt(altoVolumen(k)/7)).toFixed(2)+'fr)';
  });
  const grilla=ar=>[...ar.slice(0,3),'30px',...ar.slice(3)].join(' ');
  const encabezados=()=>tramo('previo',pre,'Gestión de la inmobiliaria',pre?'Sin ingreso al CRM':'Sin consultas en esta selección')+tramo('sur',enSur.length,'CRM de Sur Patagonian',desgloseSur||'Sin ingresos en esta selección');
  const especialesVisibles=especiales.filter(k=>contador(k)||etapa===k);
  const extras=especialesVisibles.length?`<div class="mc-otras">${especialesVisibles.map(k=>`<div class="cv-otros"><small>${k==='sin_estado'?'Estado pendiente de confirmar':textoAgencia('Gestión de la inmobiliaria',gestionAgencia(modelo.inmobiliaria))}</small>${estaciones(k)}</div>`).join('')}</div>`:'';

  const referencia=etapa?tituloEtapa(etapa)+' · '+cantidad(totalEtapa,'consulta'):'El color de cada figura indica el mes de ingreso';
  const titulo=mes?etiqueta(mes)+' · '+cantidad(totalMes,'consulta'):'Consultas por etapa';
  const nombre=modelo.inmobiliaria||'Inmobiliaria';
  const aviso=!modelo.totales?'Datos por verificar. Actualizá el panel.':
    mes?'Distribución por etapa actual':codigo?'Consultas que ingresaron por este punto.':'Cada figura representa una consulta.';

    const ti=mes?etiqueta(mes):anio&&anio!=='sin_fecha'?anio:'';
    const origenPunto=codigo?'Por el QR y enlace de '+enCartera:'';
    const sub=[origenPunto,ti,cantidad(exhibidas.length,'consulta'),'Estado al '+hcFecha(hoyAR())].filter(Boolean).join(' · ');
    const cab=`<div class="mc-encabezado hc-encabezado">
      <div><h2>Consultas por etapa</h2><p aria-live="polite">${esc(modelo.totales?sub:aviso)}</p>
      <button type="button" class="neo-new neo-ampliar" aria-pressed="false" data-neo-ampliar="${denso?'densa':'normal'}">Ampliar figuras</button></div>
      <div class="cv-seg"><span>Estado</span>${hcSegmentos(modelo,filtro)}</div>
      ${codigo?'':`<div class="cv-seg"><span>Origen</span><div class="mc-origen" role="group" aria-label="Origen de las consultas">${fuentes}</div></div>`}
    </div>`;
    return `<section class="mc-crm pa-card" aria-label="Seguimiento de consultas">
      ${cab}
      <div class="cv-saltos" role="group" aria-label="Ir al tramo">
        <button type="button" data-cv-lado="previo">${textoAgencia('Inmobiliaria',modelo.inmobiliaria)} <b>${pre}</b></button>
        <button type="button" data-cv-lado="sur">CRM de Sur <b>${enSur.length}</b></button>
      </div>
      <div class="mc-desplazar" role="region" aria-label="Etapas de las consultas" tabindex="0">
        <div class="mc-recta${denso?' neo-volumen':''}" style="--cv-cols:${grilla(pesos)};--neo-ampliadas:${grilla(ampliadas.map(n=>n+'px'))}">
        ${encabezados()}
        ${principales.map(estaciones).join('')}
        <div class="mc-inicio" aria-hidden="true"><b></b> Al ingresar</div>
        </div>
      </div>
      ${extras}
      ${!exhibidas.length?`<div class="cv-vacio" role="status">Sin consultas para esta selección. <button type="button" class="pa-button" data-cv-todo>Ver todas las consultas</button></div>`:''}
      <div class="mc-referencia"><div><strong>Mes de ingreso${rangos.length===1&&rangos[0]!=='sin_fecha'?' · '+esc(tituloAnio||rangos[0]):''}</strong>${selector}</div>
        <span>${esc(etapa?referencia:'Una figura por consulta · El color indica el mes')}</span></div>${leyenda}
    </section>`;
}

export function renderConsultasCanal(modelo,filtro){
  if(!modelo.hc)modelo={...modelo,hc:hcIndice({casos:[]},new Map(),modelo.filas.map((f,i)=>({...f,clave:f.clave||String(i)})),[])};
  const buscar=(filtro.buscar||'').trim();
  const normal=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  // Usar la letra de Leads cuando nombre, inmueble y fecha no bastan para identificar la consulta.
  const destinoEnCanal=f=>{
    const coincide=f.letra&&modelo.hc?.porFila.get(f.clave)?.consultas.some(otra=>
      otra.clave!==f.clave&&otra.destino===f.destino&&otra.dia===f.dia);
    return coincide?'Consulta '+f.letra+' · '+f.destino:f.destino;
  };
  const nombreConPuntos=f=>{
    const nombre='<strong>'+esc(f.cliente||'Consulta sin nombre')+'</strong>';
    const titular=modelo.hc.porFila.get(f.clave);
    if(!modelo.totales||!titular)return nombre;
    return '<span class="mc-nombre-con-puntos">'+nombre+puntosDeConsultas(titular.consultas)+'</span>';
  };
  const enLista=f=>{
    const persona=modelo.hc.porFila.get(f.clave);
    return [f.cliente,persona?.nombre,persona?.mail,persona?.telefono,f.destino,f.punto,rotuloEnLeads(f),f.viaDigital,f.letra&&'Consulta '+f.letra].some(t=>normal(t).includes(normal(buscar)));
  };
  modelo={...modelo,filas:modelo.hc.periodo.filter(hcIncluye)};
  const {filas}=modelo;
  const punto=filtrarConsultas(filas,{codigo:filtro.codigo});
  const disponibles=punto.filter(f=>!filtro.via||origenFila(f)===filtro.via);
  const anios=[...new Set((modelo.hc.periodo).map(anioFila))].sort().reverse();
  if(filtro.anio&&!anios.includes(filtro.anio))anios.push(filtro.anio);
  const visibles=disponibles.filter(f=>!filtro.anio||anioFila(f)===filtro.anio);
  const mesesFiltro=[...new Set([...disponibles.map(f=>f.mes),...(filtro.mes?[filtro.mes]:[])])].sort().reverse();
  const porEtapa=new Set(disponibles.map(f=>f.etapa));
  const coincidencias=filtrarConsultas(visibles,filtro);
  const elegida=filtro.figura&&coincidencias.find(f=>f.clave===filtro.figura);
  let lista=elegida?[elegida]:coincidencias;
  lista=(buscar?lista.filter(enLista):lista.slice()).sort((a,b)=>b.tiempo-a.tiempo||a.clave.localeCompare(b.clave));
  const activa=filtro.mes||filtro.etapa||filtro.figura||filtro.via||filtro.anio;
  const seleccion=elegida?[elegida.cliente,destinoEnCanal(elegida),elegida.dia,tituloEtapa(elegida.etapa),elegida.caso?'Carga manual':'Atiende Sur']:
    [filtro.via&&grupos[filtro.via],filtro.mes?etiqueta(filtro.mes):filtro.anio==='sin_fecha'?'Sin fecha':filtro.anio,filtro.etapa&&tituloEtapa(filtro.etapa),
      (coincidencias).length?cantidad((coincidencias).length,'consulta'):(modelo.totales?'Sin consultas para esta selección.':'Actualizá para verificar las consultas.')];
  const estado=activa||!visibles.length?`<div class="mc-seleccion"><span role="status">${elegida?nombreConPuntos(elegida)+' '+esc(seleccion.slice(1).filter(Boolean).join(' · ')):esc(seleccion.filter(Boolean).join(' · '))}</span>
    ${elegida?hcBoton(elegida):''}
    ${referenciaEnLeads(elegida)?`<button type="button" class="pa-button" data-action="mc_lead" data-id="${esc(referenciaEnLeads(elegida))}">Abrir en Leads</button>`:''}
    ${filtro.mes&&!filtro.etapa&&!elegida&&lista.length?'<button type="button" class="pa-button mc-repetir" data-action="mc_repetir">'+('Repetir animación')+'</button>':''}
    ${activa?`<button type="button" class="pa-button" data-action="mc_quitar">${filtro.mes||filtro.etapa||filtro.figura?'Quitar selección':filtro.via?'Todos los orígenes':'Todos los años'}</button>`:''}</div>`:'';
  const pagina=Math.min(filtro.pagina||0,Math.max(0,Math.ceil(lista.length/10)-1));
  const resultados=lista.slice(pagina*10,pagina*10+10).map(f=>`<li>
    <div>${nombreConPuntos(f)}<small>${esc(destinoEnCanal(f))}</small></div>
    <div><span style="--mes:${colorCohorteMes(f.mes)}" class="mc-fecha">${esc(f.dia)}</span><small>${esc(f.numeroWeb?[rotuloEnLeads(f),f.horaIngreso,f.codigo].filter(Boolean).join(' · '):f.caso?['Carga manual',f.horaIngreso].filter(Boolean).join(' · '):f.via)}</small></div>
    <div>${`<span class="cv-stage" style="--linea:${colorEtapa(f.etapa)}">${esc(tituloEtapa(f.etapa))}</span>`}<small>${f.crm?(f.caso?'CRM de Sur':'Atiende Sur'):textoAgencia('Inmobiliaria',f.agencia)}</small></div>
    ${'<div class="hc-fila">'+hcBoton(f)}${referenciaEnLeads(f)?`<button type="button" class="pa-button" data-action="mc_lead" data-id="${esc(referenciaEnLeads(f))}">Abrir en Leads</button>`:''}${'</div>'}</li>`).join('');
  return `${graficoCanal(modelo,filtro,visibles,anios,elegida)}${estado}
    <details open class="mc-casos pa-card"><summary aria-live="polite">${filtro.codigo?'Consultas desde este punto':'Lista de consultas'} · ${lista.length}${hcEstado.situacion==='crm'?' · Ingresaron al CRM':''}</summary>
    <div class="mc-filtros">${`<label class="cv-buscar">Buscar en la lista<input type="search" placeholder="Cliente, mail, teléfono o inmueble" data-cv-buscar autocomplete="off" value="${esc(filtro.buscar||'')}"></label>`}${control('mes','Mes de ingreso',opcion('','Todos los meses',filtro.mes)+mesesFiltro.map(m=>opcion(m,etiqueta(m),filtro.mes)).join(''))}
    ${control('etapa','Etapa actual',opcion('','Todas las etapas',filtro.etapa)+Object.entries(etapas).filter(([k])=>porEtapa.has(k)||filtro.etapa===k).map(([k,v])=>opcion(k,tituloEtapa(k),filtro.etapa)).join(''))}
    <button type="button" class="pa-button" data-action="mc_limpiar">Limpiar filtros</button></div>
    ${resultados?`<ul class="mc-lista">${resultados}</ul>`:`<p>${modelo.totales?'Sin consultas para esta selección.':'Actualizá para verificar las consultas.'}</p>`}
    ${lista.length>10?`<div class="mc-acciones"><button type="button" class="pa-button" data-action="mc_anterior" ${pagina?'':'disabled'}>Anterior</button><span>${pagina+1} de ${Math.ceil(lista.length/10)}</span><button type="button" class="pa-button" data-action="mc_siguiente" ${(pagina+1)*10>=lista.length?'disabled':''}>Siguiente</button></div>`:''}
    </details>`;
}

export function renderCanal(modelo,puntos,filtro,enlace){
  if(!modelo.hc)modelo={...modelo,hc:hcIndice({casos:[]},new Map(),modelo.filas.map((f,i)=>({...f,clave:f.clave||String(i)})),[])};
  const {filas,totales:t}=modelo;
  const punto=puntos.find(p=>p.codigo===filtro.codigo);
  const disponibles=filtrarConsultas(filas,{codigo:filtro.codigo});
  const sinPunto=filtro.codigo&&!punto;
  const opciones=opcion('','Todos los puntos',filtro.codigo)+(sinPunto?opcion(filtro.codigo,'Punto ya no disponible',filtro.codigo):'')+
    puntos.map(p=>opcion(p.codigo,`${p.tipo} · ${p.nombre} · ${p.codigo}${p.activo?'':' · Inactivo'}`,filtro.codigo)).join('');
  const entradas=puntos.reduce((n,p)=>n+p.entradas,0);
  const referenciasHC=new Set(puntos.filter(p=>!filtro.codigo||filtro.codigo===p.codigo).map(p=>p.codigo));
  const hcPeriodo=hcRango();
  const aperturasHC=canalesVisibles().visitas.filter(v=>
    referenciasHC.has(v.canal_ref)&&['qr','link'].includes(v.canal_via)&&hcPeriodo.dentro(hcDia(origen(v.created_at).tiempo))).length;

  const activos=puntos.filter(p=>p.activo);
  const inmuebles=activos.filter(p=>p.tipo==='Propiedad'||p.tipo==='Desarrollo').length;
  const generales=activos.filter(p=>['Portada','Propiedades','Proyectos','Servicios'].includes(p.tipo)).length;
  const hayInactivos=puntos.some(p=>!p.activo&&p.entradas>0);
  const detalleEntradas=hayInactivos?'Incluye puntos inactivos':cantidad(activos.length,'punto activo','puntos activos');
  const reparto=!hayInactivos&&inmuebles&&generales&&inmuebles+generales===activos.length
    ?[cantidad(inmuebles,'de inmueble','de inmuebles'),cantidad(generales,'general','generales')]:[];
  const cifras=t?[t.provisionales?cantidad(t.provisionales,'ficha provisional','fichas provisionales'):'',t.sin_correo?cantidad(t.sin_correo,'consulta sin correo','consultas sin correo'):''].filter(Boolean).join(' · '):'Actualizá el panel para verificar los totales.';
  const focoPunto=punto;
  const consultasPunto=focoPunto?filtrarConsultas(modelo.hc.periodo,{codigo:filtro.codigo}).length:0;
  const material=punto?punto.compartir?`<div class="mc-acciones">
      <button type="button" class="pa-button pa-primary" data-action="mc_copiar">Copiar enlace</button>
      <button type="button" class="pa-button" disabled data-action="mc_descargar">Descargar QR</button></div>
      <small class="mc-url">${esc(enlace(punto.codigo))}</small>`:`<p>${punto.conflicto?'Sur debe revisar la asignación antes de compartir.':punto.activo?'Destino pendiente de verificación.':'Punto inactivo. Sólo se conserva el historial.'}</p>`:'';
  const acceso=punto?.activo?'<div id="paPropertyChart"></div>':'';
  const detalle=punto?`<div class="mc-punto${focoPunto?' cv-punto':''}">
    ${punto.compartir?`<canvas id="mcQR" width="144" height="144" aria-label="QR de ${esc(punto.nombre)}"></canvas>`:''}
    <div class="${focoPunto?'cv-ficha':''}">
      ${focoPunto?`<div><h3>${esc(punto.nombre)}</h3><p>Por este QR y enlace</p></div>
      <div class="cv-datos">
        <span><b>${aperturasHC}</b> ${aperturasHC===1?'entrada':'entradas'}</span>
        <span><b>${consultasPunto}</b> ${consultasPunto===1?'consulta':'consultas'}</span>
      </div>
      ${acceso}`:`<h3>${esc(punto.nombre)}</h3><p>${esc(punto.codigo)} · ${cantidad(aperturasHC,'entrada')} · ${cantidad(filtrarConsultas(modelo.hc.periodo,{codigo:filtro.codigo}).length,'consulta')}</p>`}
      ${material}
    </div></div>${focoPunto?'':acceso}`:sinPunto?'<p>Este punto ya no está disponible.</p>':'';
  const actividad=filtro.codigo?'<button type="button" class="cv-restaurar" data-action="mc_puntos">Ver todos los puntos</button>':`<button type="button" class="hc-entradas cv-entradas" data-neo-ir="#paDigitalActivity"><b>${aperturasHC}</b><span>${aperturasHC===1?'Entrada':'Entradas'} <span aria-hidden="true">↓</span><small>${esc(detalleEntradas)}</small>${reparto.length?`<small><span>${esc(reparto[0])},</span> <span>${esc(reparto[1])}</span></small>`:''}</span></button>`;
  return `<section class="mc" aria-label="Historial del canal"><div class="mc-general pa-card">
    <div class="mc-resumen hc-resumen">${hcResumen(modelo,opciones,actividad)}</div>${detalle}
    </div><div class="mc-seguimiento">${renderConsultasCanal(modelo,filtro)}</div></section>`;
}

// Leads: hechos de la RPC, clasificación independiente del estado oficial.
import {letraConsulta} from '../panel-activo-api.mjs';
export const SECCIONES=['perfiles','casos','eventos','historia','crm_historia','pedidos','catalogo','canales','marca','notas_consulta','lotes_asignados'];
export const DIA=86400000,PLAZO=30*DIA;
export const TEMPERATURAS={caliente:{nombre:'Caliente',color:'#E24B4A'},nuevo:{nombre:'Nuevo',color:'#378ADD'},frio:{nombre:'Frío',color:'#888780'}};
export const CAMINO=[{id:'inmobiliaria',nombre:'Cargada',color:'#d9d4ca'},{id:'enviada',nombre:'Derivada a Sur',color:'#8a8a82'},{id:'nueva',nombre:'Nueva',color:'#b39ddb'},{id:'contactado',nombre:'Contactado',color:'#35c6b4'},{id:'visita',nombre:'Visita',color:'#f29a5a'},{id:'oferta',nombre:'Oferta',color:'#3bbf88'},{id:'cerrado',nombre:'Cerrado',color:'#a9dc7a'}];
export const CRM={...Object.fromEntries(CAMINO.slice(2).map(x=>[x.id,x])),visita_realizada:{id:'visita_realizada',nombre:'Visita realizada',color:'#7fd1c6'},descartado:{id:'descartado',nombre:'Descartado',color:'#7b7f88'}};
export function nombreInmobiliaria(data,canalId){
 const id=canalId||data.canales?.[0]?.id||data.marca?.[0]?.id;
 return data.marca?.find(m=>m.id===id)?.nombre||data.canales?.find(c=>c.id===id)?.nombre||'Inmobiliaria sin nombre informado';
}
export async function leerLotesAsignados(api,canales){
 const grupos=await Promise.all(canales.map(c=>api.read('lotes_asignados',c.id)));
 return grupos.flat();
}
export function tituloLote(lote){
 const proyecto=lote.proyecto_nombre||lote.proyecto_slug||'Desarrollo';
 const numero=String(lote.lote_numero??'').trim();
 if(/^(manzana|mza|mz)\b/i.test(numero))return proyecto+' · '+numero;
 const partes=[proyecto];
 if(lote.manzana!=null&&String(lote.manzana).trim())partes.push('Manzana '+lote.manzana);
 partes.push(/^lote\b/i.test(numero)?numero:numero?'Lote '+numero:'Lote sin número informado');
 return partes.join(' · ');
}
// El mismo destino en el historial y en el desglose digital. Un lote sólo
// aporta información si pertenece a la asignación del canal de la consulta.
export function destinoWeb(q,lotes=[],nombrePunto=''){
 const lote=q.lote_id&&lotes.find(l=>l.canal_id===q.canal_id&&l.lote_id===q.lote_id);
 if(lote?.lote_numero!=null)return tituloLote(lote);
 return q.propiedad||nombrePunto||'Consulta general';
}
export function destinoCaso(c){
 if(c.lote_id&&c.lote_numero!=null)return tituloLote(c);
 return c.propiedad||'Propiedad no informada';
}
export const instante=v=>v&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
export const fecha=v=>instante(v)===null?'Fecha no registrada':new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',day:'numeric',month:'short'}).format(new Date(v)).replace('.','');
export const fechaCompleta=v=>instante(v)===null?'Fecha no registrada':new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(v));
export const fechaCita=v=>instante(v)===null?'Fecha no registrada':new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Salta',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(v)).replace('.','');
export function lapso(v,ahora=Date.now()){const t=instante(v);if(t===null)return 'Sin fecha';if(t>ahora)return 'Fecha futura registrada';const dias=(Date.parse(diaArgentino(ahora))-Date.parse(diaArgentino(t)))/DIA;return dias===0?'hoy':dias===1?'ayer':`hace ${dias} días`;}
export const asc=(a,b)=>(instante(a.created_at)??-Infinity)-(instante(b.created_at)??-Infinity)||String(a.id).localeCompare(String(b.id));
export const desc=(a,b)=>asc(b,a);
const mayor=values=>values.filter(x=>instante(x)!==null).sort((a,b)=>instante(b)-instante(a))[0]||null;
export function unirEventos(data){
 const out=new Map((data.eventos||[]).map(e=>[e.id,e]));
 for(const h of data.historia||[])if(h.entidad==='evento'&&!h.inicial&&!out.has(h.entidad_id))out.set(h.entidad_id,{id:h.entidad_id,perfil_id:h.perfil_id,caso_id:h.caso_id,pedido_id:h.pedido_id||h.datos?.detalle?.pedido_id,autor:h.autor,created_at:h.created_at,...h.datos});
 // La lectura de notas usa la clave del evento manual o el contacto web exacto.
 for(const nota of data.notas_consulta||[]){
  if(!nota.id||!nota.canal_id)continue;
  const caso=nota.web_id?'web:'+nota.canal_id+'|'+nota.web_id:nota.caso_id;
  if(!caso)continue;
  const previo=out.get(nota.id);
  if(previo&&(previo.accion!=='nota_compartida'||previo.caso_id!==caso))continue;
  out.set(nota.id,{...previo,id:nota.id,caso_id:caso,perfil_id:nota.perfil_id,accion:'nota_compartida',
   autor:nota.es_sur?'Sur Patagonian':'Inmobiliaria',detalle:{texto:nota.texto},created_at:previo?.created_at||nota.created_at,notaConsulta:nota});
 }
 return [...out.values()];
}
export const visitaFutura=(p,ahora)=>p.tipo==='visita'&&p.estado==='coordinada'&&instante(p.fecha_confirmada)>ahora;
function visitaEnFecha(p,eventos,corte){
 const cambios=eventos.filter(e=>e.pedido_id===p.id&&['coordinar','realizar','declinar','cancelar_pedido'].includes(e.accion)&&instante(e.created_at)<=corte).sort(asc);
 if(p.estado==='cancelado'&&!cambios.some(e=>['declinar','cancelar_pedido'].includes(e.accion)))return false;
 if(cambios.length){const last=cambios.at(-1);return last.accion==='coordinar'&&instante(last.detalle?.fecha)>corte;}
 return visitaFutura(p,corte)&&instante(p.created_at)<=corte;
}
export function calcularTemperatura(perfil,consultas,eventos,crm,pedidos,ahora=Date.now()){
 const hechos=[];
 for(const c of consultas)if(instante(c.created_at)!==null)hechos.push({created_at:c.created_at,id:'alta:'+c.id});
 const byCase=new Map();for(const e of crm){if(!byCase.has(e.caso_id))byCase.set(e.caso_id,[]);byCase.get(e.caso_id).push(e);}
 for(const rows of byCase.values()){
  rows.sort(asc);for(let i=0;i<rows.length;i++){const e=rows[i];if(['cerrado','descartado'].includes(e.estado_nuevo)||(!i&&e.estado_nuevo==='nueva')||(i&&rows[i-1].estado_nuevo===e.estado_nuevo))continue;hechos.push(e);}
 }
 for(const e of eventos)if(['coordinar','realizar'].includes(e.accion)){
  const p=pedidos.find(p=>p.id===e.pedido_id);if(p&&p.estado!=='cancelado')hechos.push(e);
 }
 const validos=hechos.filter(e=>instante(e.created_at)!==null&&instante(e.created_at)<=ahora).sort(asc),ultimo=validos.at(-1);
 const manual=eventos.filter(e=>e.accion==='temperatura_manual'&&instante(e.created_at)<=ahora).sort(asc).at(-1);
 const finManual=manual?instante(manual.detalle?.vence_at)??instante(manual.created_at)+PLAZO:null;
 const valorManual=manual?.detalle?.temperatura;
 const vigente=manual&&['caliente','frio'].includes(valorManual)&&finManual>ahora&&(!ultimo||instante(ultimo.created_at)<=instante(manual.created_at));
 const futuras=pedidos.filter(p=>visitaEnFecha(p,eventos,ahora));
 const valor=futuras.length?'caliente':vigente?valorManual:!consultas.some(c=>instante(c.created_at)<=ahora)&&instante(perfil.created_at)!==null&&ahora-instante(perfil.created_at)<PLAZO?'nuevo':ultimo&&ahora-instante(ultimo.created_at)<PLAZO?'caliente':'frio';
 return {valor,ultimo:ultimo?.created_at||null,manual:vigente?manual:null,futura:futuras.sort((a,b)=>instante(a.fecha_confirmada)-instante(b.fecha_confirmada))[0]||null,hechos:validos};
}
const titulos={perfil_crear:'Cliente registrado',perfil_editar:'Datos actualizados',gestion_crear:'Nueva consulta',nota:'Nota anterior privada',nota_perfil:'Nota anterior privada',nota_compartida:'Nota compartida con Sur',nota_compartida_perfil:'Nota compartida con Sur',enviar_borrador:'Solicitud enviada a Sur',enviar:'Solicitud enviada a Sur',reenviar:'Solicitud reenviada a Sur',aprobar:'Aprobación de Sur',corregir:'Sur solicitó una corrección',rechazar:'Solicitud rechazada por Sur',contacto_validacion:'Validación de Sur',seguimiento:'Seguimiento',pedido:'Solicitud a Sur',responder:'Respuesta de Sur',coordinar:'Visita confirmada',realizar:'Visita realizada',mostrar_propiedad:'Propiedad mostrada por Sur',declinar:'Solicitud declinada',cancelar_pedido:'Solicitud cancelada',temperatura_manual:'Temperatura modificada'};
export function construirModelo(data,ahora=Date.now()){
 const perfiles=[...new Map((data.perfiles||[]).map(p=>[p.id,p])).values()],casos=[...new Map((data.casos||[]).map(c=>[c.id,c])).values()],byCase=new Map(casos.map(c=>[c.id,c]));
 const allEventos=unirEventos(data),allCrm=data.crm_historia||[];
 const clientes=perfiles.map(perfil=>{
  const cc=casos.filter(c=>c.perfil_id===perfil.id),ids=new Set(cc.map(c=>c.id));
  const eventos=allEventos.filter(e=>(e.perfil_id===perfil.id||ids.has(e.caso_id))&&instante(e.created_at)!==null&&instante(e.created_at)<=ahora);
  const crm=allCrm.filter(e=>(e.perfil_id===perfil.id||ids.has(e.caso_id))&&instante(e.created_at)!==null&&instante(e.created_at)<=ahora);
  const pedidos=(data.pedidos||[]).filter(p=>p.perfil_id===perfil.id||ids.has(p.caso_id));
  const temperatura=calcularTemperatura(perfil,cc,eventos,crm,pedidos,ahora);
  let indiceManual=0;
  const consultas=cc.slice().sort(asc).map(c=>{
   const ev=eventos.filter(e=>e.caso_id===c.id),hist=crm.filter(e=>e.caso_id===c.id).sort(asc);
   const salida=c.estado==='corregir'?'Requiere corrección':c.estado==='rechazada'?'Rechazada':c.estado_crm==='descartado'?'Descartado':null;
   const terminada=c.estado==='rechazada'||['cerrado','descartado'].includes(c.estado_crm)||c.seguimiento==='finalizado';
   const state=c.estado_crm==='visita_realizada'?'visita':c.estado_crm;
   const etapa=c.estado==='aprobada'?CAMINO.find(x=>x.id===state):CAMINO[c.estado==='borrador'?0:1];
   let entrada=null;
   if(c.estado==='borrador')entrada=c.created_at;
   else if(c.estado==='aprobada'){
    if(hist.at(-1)?.estado_nuevo===c.estado_crm){let i=hist.length-1;while(i>0&&hist[i-1].estado_nuevo===c.estado_crm)i--;entrada=hist[i].created_at;}
    else if(c.estado_crm==='nueva')entrada=mayor(ev.filter(e=>e.accion==='aprobar').map(e=>e.created_at));
    if(!entrada&&c.web)entrada=c.estado_desde||(c.estado_crm==='nueva'?c.created_at:null);
   }else entrada=mayor(ev.filter(e=>(c.estado==='enviada'?['enviar','enviar_borrador','reenviar']:c.estado==='corregir'?['corregir']:['rechazar']).includes(e.accion)).map(e=>e.created_at));
   const recorridas=new Set([...(!c.web&&instante(c.created_at)!==null?['inmobiliaria']:[]),...hist.map(h=>h.estado_nuevo==='visita_realizada'?'visita':h.estado_nuevo)]);
   if(ev.some(e=>['enviar','enviar_borrador','reenviar','aprobar','corregir','rechazar'].includes(e.accion)))recorridas.add('enviada');
   if(etapa)recorridas.add(etapa.id);
   const fechas=c.web?{...c.fechasPublicas}:{inmobiliaria:c.created_at};
   if(c.web){
    if(!fechas.nueva&&instante(c.created_at)!==null)fechas.nueva=c.created_at;
    for(const paso of CAMINO.slice(2))if(fechas[paso.id])recorridas.add(paso.id);
   }
   const envios=ev.filter(e=>['enviar','enviar_borrador','reenviar'].includes(e.accion)).sort(asc);
   const primerEnvio=envios.find(e=>e.accion!=='reenviar')?.created_at;
   const ultimoReenvio=envios.filter(e=>e.accion==='reenviar').at(-1)?.created_at;
   if(envios.length)fechas.enviada=envios.at(-1).created_at;
   for(const e of hist){const key=e.estado_nuevo==='visita_realizada'?'visita':e.estado_nuevo;if(!fechas[key])fechas[key]=e.created_at;}
   if(etapa&&entrada)fechas[etapa.id]=entrada;
   const original=(data.historia||[]).filter(h=>h.entidad==='caso'&&h.entidad_id===c.id&&!h.inicial).sort(asc).find(h=>instante(h.datos?.created_at)!==null&&Math.abs(instante(h.created_at)-instante(h.datos.created_at))<10000);
   const sinLeer=ev.filter(e=>e.notaConsulta?.es_sur&&e.notaConsulta.sin_leer===true&&
    e.notaConsulta.canal_id===c.canal_id).map(e=>e.id);
   return {id:c.id,caso:c,sinLeer,letra:c.web?`Web ${c.numero}`:marcaDelCaso(c,indiceManual++),pendientesNota:ev.filter(e=>e.notaConsulta?.pedir_respuesta&&!e.notaConsulta.respondida_at).length,conRespuesta:ev.some(e=>e.notaConsulta?.respondida_at),notas:ev.filter(e=>['nota','nota_compartida'].includes(e.accion)).length,primerEnvio,ultimoReenvio,propiedadId:c.lote_id||c.propiedad_id,propiedad:destinoCaso(c),etapa,salida,terminada,activa:!terminada,entrada,recorridas,fechas,mensajeOriginal:c.web?c.mensaje:original?.datos?.mensaje??ev.find(e=>e.accion==='gestion_crear')?.detalle?.mensaje??null,compromisos:pedidos.filter(p=>p.caso_id===c.id&&p.tipo==='visita'&&p.estado==='coordinada').sort((a,b)=>instante(a.fecha_confirmada)-instante(b.fecha_confirmada)),historia:hist};
  }).sort((a,b)=>Number(b.caso.estado==='corregir')-Number(a.caso.estado==='corregir')||desc(a.caso,b.caso));
  let regreso=null;
  for(const c of cc.slice().sort(desc)){
   const t=instante(c.created_at);if(t===null||t>ahora)continue;
   const previas=cc.filter(x=>instante(x.created_at)<t);if(!previas.length)continue;
   if(calcularTemperatura(perfil,previas,eventos,crm,pedidos,t-1).valor==='frio'){regreso=c.created_at;break;}
  }
  return {perfil,consultas,activas:consultas.filter(q=>q.activa),terminadas:consultas.filter(q=>q.terminada),temperatura,regreso,pedidos,correcciones:consultas.filter(q=>q.caso.estado==='corregir'),ultimoMovimiento:mayor([perfil.created_at,...cc.map(c=>c.created_at),...eventos.map(e=>e.created_at),...crm.map(e=>e.created_at)].filter(d=>instante(d)<=ahora))};
 });
 return {clientes,porId:new Map(clientes.map(c=>[c.perfil.id,c])),casos:byCase,conteos:{total:clientes.length,...Object.fromEntries(Object.keys(TEMPERATURAS).map(k=>[k,clientes.filter(c=>c.temperatura.valor===k).length]))}};
}
export const ETAPAS_CONSULTA={'':'Todas',cargada:'Cargada',enviada:'Derivada a Sur',nueva:'Nueva',contactado:'Contactado',visita:'Visita',oferta:'Oferta',cerrado:'Cerrado',corregir:'Requiere corrección',rechazada:'Rechazada',descartado:'Descartado'};
const consultaEnSur=q=>q.activa&&['enviada','aprobada'].includes(q.caso.estado);
const consultaSinDerivar=q=>q.caso.estado==='borrador';
function coincideConsulta(q,state){
 const etapa=q.caso.estado==='borrador'?'cargada':q.caso.estado==='aprobada'?(q.caso.estado_crm==='visita_realizada'?'visita':q.caso.estado_crm):q.caso.estado;
 const bloque=state.bloque==='sur'?consultaEnSur(q):state.bloque==='sin_derivar'?consultaSinDerivar(q):true;
 return bloque&&(!state.etapa||etapa===state.etapa)&&(!state.propiedad||q.propiedadId===state.propiedad);
}
export function construirTablero(data,state={}){
 const m=construirModelo(data,state.ahora??Date.now()),rank={caliente:0,nuevo:1,frio:2};
 const normal=v=>String(v||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
 const texto=normal(state.busqueda).trim();
 const clientes=m.clientes.slice().sort((a,b)=>{
  const movimiento=()=> (instante(b.ultimoMovimiento)??-Infinity)-(instante(a.ultimoMovimiento)??-Infinity);
  if(state.orden==='registro-asc')return (instante(a.perfil.created_at)??Infinity)-(instante(b.perfil.created_at)??Infinity)||a.perfil.id.localeCompare(b.perfil.id);
  if(state.orden==='registro-desc')return (instante(b.perfil.created_at)??-Infinity)-(instante(a.perfil.created_at)??-Infinity)||a.perfil.id.localeCompare(b.perfil.id);
  return (state.orden==='movimiento'?0:rank[a.temperatura.valor]-rank[b.temperatura.valor])||movimiento()||a.perfil.id.localeCompare(b.perfil.id);
 });
 const conteosBloques={total:m.clientes.length,calientes:m.clientes.filter(c=>c.temperatura.valor==='caliente').length,sur:m.clientes.filter(c=>c.consultas.some(consultaEnSur)).length,sin_derivar:m.clientes.filter(c=>c.consultas.some(consultaSinDerivar)).length};
 const provisional=state.etapa==='provisionales';
 const filtros=provisional?{...state,etapa:''}:state;
 const filtraConsultas=Boolean(filtros.propiedad||filtros.etapa||['sur','sin_derivar'].includes(filtros.bloque));
 return {...m,conteosBloques,clientes,visibles:clientes.filter(c=>{
  if(state.bloque==='calientes'&&c.temperatura.valor!=='caliente')return false;
  if(provisional&&(c.perfil.email||c.perfil.soloWeb))return false;
  if(state.grupo&&c.temperatura.valor!==state.grupo)return false;
  if(texto&&![c.perfil.nombre,c.perfil.email,c.perfil.telefono].some(s=>normal(s||'').includes(texto))
    &&!(/^[+()\d .-]+$/.test(texto)&&/\d/.test(texto)&&String(c.perfil.telefono||'').replace(/\D/g,'').includes(texto.replace(/\D/g,''))))return false;
  return !filtraConsultas||c.consultas.some(q=>coincideConsulta(q,filtros));
 })};
}
export function construirFicha(data,id,ahora=Date.now()){
 const modelo=construirModelo(data,ahora),cliente=modelo.porId.get(id);if(!cliente)return null;
 const busquedas=(data.pedidos||[]).filter(p=>p.perfil_id===id&&!p.caso_id&&p.tipo==='pedido'&&/^Búsqueda de propiedades/.test(p.detalle||''));
 const byPedido=new Map(cliente.pedidos.map(p=>[p.id,p])),byBusqueda=new Map(busquedas.map(p=>[p.id,p]));
 const hechos=unirEventos(data).filter(e=>(e.perfil_id===id||modelo.casos.get(e.caso_id)?.perfil_id===id)&&Object.hasOwn(titulos,e.accion)).map(e=>{
  const d=e.detalle||{},pedido=byPedido.get(e.pedido_id),casoId=e.caso_id||pedido?.caso_id||null,c=modelo.casos.get(casoId),otra=e.accion==='mostrar_propiedad';
  const scope=casoId?'caso:'+casoId:byBusqueda.has(e.pedido_id)?'busqueda:'+e.pedido_id:'general';
  const cancelada=pedido?.tipo==='visita'&&pedido.estado==='cancelado'&&['declinar','cancelar_pedido'].includes(e.accion);
  const texto=d.texto||d.respuesta||d.motivo||d.detalle||d.mensaje||(e.accion==='gestion_crear'?cliente.consultas.find(q=>q.id===casoId)?.mensajeOriginal:'')||'';
  return {...e,caso_id:casoId,scope,propiedadId:c?.propiedad_id,propiedad:c?.propiedad|| (scope.startsWith('busqueda:')?'Búsqueda de propiedades':'General del cliente'),propiedadMostrada:otra?d.propiedad_titulo||'Propiedad mostrada no informada':null,titulo:cancelada?'Visita cancelada':titulos[e.accion],texto:e.accion==='temperatura_manual'?d.temperatura==='automatica'?'Cálculo automático restablecido':`${TEMPERATURAS[d.temperatura]?.nombre||'Temperatura no informada'} · vigencia hasta ${fechaCompleta(d.vence_at)}`:texto,fechaHecho:d.fecha||null,privada:['nota','nota_perfil'].includes(e.accion),esNota:['nota','nota_perfil','nota_compartida','nota_compartida_perfil'].includes(e.accion)};
 });
 for(const e of data.crm_historia||[])if((e.perfil_id===id||modelo.casos.get(e.caso_id)?.perfil_id===id)&&e.estado_nuevo){const c=modelo.casos.get(e.caso_id);hechos.push({id:'crm:'+e.id,caso_id:e.caso_id,scope:e.caso_id?'caso:'+e.caso_id:'general',created_at:e.created_at,autor:'Sur Patagonian',estadoCrm:e.estado_nuevo,propiedadId:c?.propiedad_id,propiedad:c?.propiedad||'Consulta no identificada',titulo:CRM[e.estado_nuevo]?.nombre||'Estado no informado',texto:'Cambio registrado en el CRM de Sur'});}
 if(!hechos.some(e=>e.accion==='perfil_crear'))hechos.push({id:'registro:'+id,scope:'general',created_at:cliente.perfil.created_at,autor:'Autor no informado',titulo:'Cliente registrado',texto:'',propiedad:'General del cliente'});
 const resultado=hechos.filter(e=>instante(e.created_at)!==null&&instante(e.created_at)<=ahora).sort(desc);
 if(cliente.perfil.busqueda)resultado.push({id:'busqueda-anterior:'+id,scope:'general',created_at:null,autor:'Autor original no informado',titulo:'Búsqueda registrada anteriormente',texto:cliente.perfil.busqueda,propiedad:'General del cliente'});
 const historiaPorCaso=new Map();
 for(const e of data.crm_historia||[])if(e.estado_nuevo&&modelo.casos.get(e.caso_id)?.perfil_id===id&&instante(e.created_at)!==null&&instante(e.created_at)<=ahora){if(!historiaPorCaso.has(e.caso_id))historiaPorCaso.set(e.caso_id,[]);historiaPorCaso.get(e.caso_id).push(e);}
 for(const rows of historiaPorCaso.values())rows.sort(asc);
 for(const h of resultado)if(h.autor==='Sur Patagonian'){
  const estado=h.estadoCrm||(historiaPorCaso.get(h.caso_id)||[]).filter(e=>instante(e.created_at)<=instante(h.created_at)).at(-1)?.estado_nuevo;
  h.estadoCrm=estado||null;h.colorCrm=CRM[estado]?.color||null;
 }
 return {...cliente,busquedas,hechos:resultado};
}
export function hechosDeFicha(f,scope='general'){
 return f.hechos.filter(h=>h.scope===scope);
}
export const emailClave=v=>String(v||'').trim().toLowerCase();
export function telefonoClave(v){
 const raw=String(v||'').trim();let d=raw.replace(/\D/g,'');if(!d)return '';
 if(d.startsWith('0054'))d=d.slice(4);else if(d.startsWith('54')&&d.length>=12)d=d.slice(2);
 else if(raw.startsWith('+'))return '+'+d;
 if(d.length===11&&d.startsWith('9'))d=d.slice(1);
 if(d.startsWith('0')&&d.length>10)d=d.slice(1);
 if(d.length===12){const local=d.replace(/^(\d{2,4})15(\d{6,8})$/,'$1$2');if(local.length===10)d=local;}
 return d;
}
export function coincidencias(perfiles,{email,canal_id}){
 const mail=emailClave(email);
 return mail?[...new Map(perfiles.filter(p=>p.canal_id===canal_id&&emailClave(p.email)===mail).map(p=>[p.id,p])).values()]:[];
}
function marcaDelCaso(c,indice){
 // La API siempre normaliza el campo, aun si se revirtió la base. Sólo los ejemplos históricos sin contrato usan el orden local.
 return letraConsulta(Object.hasOwn(c,'orden_consulta')?c.orden_consulta:indice+1)||'—';
}
export const diaArgentino=(t=Date.now())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Salta',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
// Sólo un cambio explícito de ficha puede incluir el domicilio. Un formulario
// anterior o de otra acción no debe borrarlo al omitir los campos.
function cambioDomicilio(v,previo={}){
 const domicilio={version:previo.version??0};
 let cambio=false;
 for(const [k,max] of [['direccion',240],['ciudad',100],['provincia',100]]){
  const valor=String(v[k]??previo[k]??'').trim();
  if(valor.length>max||/[\u0000-\u001f\u007f]/.test(valor))throw Error('PANEL_DOMICILIO');
  domicilio[k]=valor;
  if(valor!==(previo[k]||''))cambio=true;
 }
 return cambio?{domicilio}:{};
}
export function comando(tipo,v,{perfil,caso,busqueda}={}){
 const version=r=>{if(!r?.id||!Number.isInteger(r.version))throw Error('Se requiere actualizar la ficha antes de guardar.');return {id:r.id,version:r.version};};
 if(tipo==='cliente'){
  if(!v.nombre?.trim()||!(v.email?.trim()||v.telefono?.trim()))throw Error('Se requiere nombre y al menos un teléfono o email.');
  return {accion:'perfil_crear',datos:{...cambioDomicilio(v),canal_id:v.canal_id,nombre:v.nombre.trim(),telefono:(v.telefono||'').trim(),email:emailClave(v.email),busqueda:(v.busqueda||'').trim(),...(v.texto?.trim()?{primera_nota:v.texto.trim()}:{})}};
 }
 if(tipo==='borrador'){
  if(!perfil?.id||!perfil.email||perfil.canal_id!==v.canal_id||emailClave(perfil.email)!==emailClave(v.email))throw Error('PANEL_VERSION_CAMBIO');
  const propuesta={};
  for(const k of ['direccion','ciudad','provincia']){
   const nuevo=v[k]?.trim();
   if(nuevo&&nuevo!==perfil.domicilio?.[k])propuesta[k]=nuevo;
  }
  return {perfilId:perfil.id,texto:(v.texto||'').trim(),...(Object.keys(propuesta).length?{propuesta}:{})};
 }
 if(tipo==='elegirDomicilio'){
  const d=perfil?.domicilio,opciones=d?.alternativas;
  if(!opciones?.length||!Number.isInteger(d.version)||
    (v.opcion!=='actual'&&!opciones.some(a=>a.id===v.opcion)))throw Error('PANEL_VERSION_CAMBIO');
  return {accion:'elegir_domicilio',datos:{...version(perfil),version_domicilio:d.version,opcion:v.opcion}};
 }
 if(tipo==='datos'){
  const nombre=v.nombre?.trim(),telefono=(v.telefono||'').trim(),desde=v.cliente_desde||null;
  if(!nombre||(!perfil.email&&!telefono))throw Error('Indique el nombre y, si la ficha es provisional, el teléfono.');
  if(v.email!==undefined&&emailClave(v.email)!==emailClave(perfil.email))throw Error('PANEL_EMAIL_FICHA');
  if(desde&&(!/^\d{4}-\d{2}-\d{2}$/.test(desde)||desde>diaArgentino()||!Number.isFinite(Date.parse(desde))||new Date(desde).toISOString().slice(0,10)!==desde))throw Error('PANEL_CLIENTE_DESDE');
  return {accion:'perfil_editar',datos:{...version(perfil),...cambioDomicilio(v,perfil.domicilio||{}),nombre,telefono,email:perfil.email||'',cliente_desde:desde,sobre_cliente:(v.sobre_cliente||'').trim()}};
 }
 if(tipo==='temperatura'){
  if(!['caliente','frio','automatica'].includes(v.temperatura))throw Error('PANEL_TEMPERATURA');
  return {accion:'temperatura_manual',datos:{...version(perfil),temperatura:v.temperatura}};
 }
 if(tipo==='editar'){
  if(perfil?.email)throw Error('PANEL_EMAIL_FICHA');
  const email=emailClave(v.email);
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw Error('PANEL_EMAIL_INVALIDO');
  return {accion:'perfil_editar',datos:{...version(perfil),email}};
 }
 if(tipo==='busqueda'){if(!v.texto?.trim())throw Error('La búsqueda es obligatoria.');return {accion:'pedido',datos:{canal_id:perfil.canal_id,perfil_id:perfil.id,tipo:'pedido',detalle:'Búsqueda de propiedades\n'+v.texto.trim()}};}
 if(tipo==='lote'){
  if(!v.proyecto_id||!v.lote_id||!v.referencia_id||!perfil?.canal_id)throw Error('Seleccione un lote asignado a la inmobiliaria.');
  return {accion:'gestion_crear',datos:{...version(perfil),canal_id:perfil.canal_id,referencia_id:v.referencia_id,proyecto_id:v.proyecto_id,lote_id:v.lote_id,mensaje:(v.mensaje||'').trim()}};
 }
 if(tipo==='propiedad')return {accion:'gestion_crear',datos:{...version(perfil),propiedad_id:v.propiedad_id,mensaje:v.mensaje||''}};
 if(tipo==='nota'){
  if(caso&&(caso.perfil_id!==perfil.id||caso.canal_id&&caso.canal_id!==perfil.canal_id))throw Error('PANEL_VERSION_CAMBIO');
  if(!v.texto?.trim())throw Error('La nota es obligatoria.');
  if(busqueda&&(caso||!busqueda.id||busqueda.perfil_id!==perfil.id||busqueda.canal_id!==perfil.canal_id||busqueda.caso_id||busqueda.propiedad_id||busqueda.lote_id||busqueda.tipo!=='pedido'||!/^Búsqueda de propiedades/.test(busqueda.detalle||'')))throw Error('PANEL_BUSQUEDA_INVALIDA');
  if(v.privada||v.visibilidad==='privada')throw Error('PANEL_NOTA_ACTUALIZAR');
  const texto=v.texto.trim(),pedir_respuesta=v.pedir_respuesta===true;
  if(!caso&&pedir_respuesta)throw Error('Elegí la consulta antes de pedir respuesta.');
  if(caso?.web){
   if(!caso.contacto_id||!caso.canal_id||caso.id!=='web:'+caso.canal_id+'|'+caso.contacto_id)throw Error('PANEL_VERSION_CAMBIO');
   return {accion:'nota_web',datos:{contacto_id:caso.contacto_id,canal_id:caso.canal_id,etapa:caso.estado_crm??null,texto,pedir_respuesta}};
  }
  const alcance=caso&&Object.hasOwn(v,'pedir_respuesta')?{etapa:caso.estado_crm||caso.estado,pedir_respuesta}:{};
  return {accion:caso?'nota_compartida':'nota_compartida_perfil',datos:{...version(caso||perfil),texto,...alcance,...(busqueda?{pedido_id:busqueda.id}:{})}};
 }
 if(tipo==='derivar'){
  if(!caso||!['borrador','corregir'].includes(caso.estado))throw Error('Esta consulta no admite una derivación en su estado actual.');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailClave(v.email))||String(v.telefono||'').trim().length<4)throw Error('Para derivar se requieren teléfono y email válido.');
  if(perfil.email&&emailClave(v.email)!==emailClave(perfil.email))throw Error('PANEL_EMAIL_FICHA');
  if(caso.perfil_id!==perfil.id)throw Error('PANEL_VERSION_CAMBIO');
  return {accion:caso.estado==='corregir'?'reenviar':'enviar_borrador',datos:{...version(caso),nombre:perfil.nombre,email:emailClave(v.email),telefono:v.telefono.trim(),mensaje:v.mensaje||''}};
 }
 throw Error('Acción no disponible.');
}

import {letraConsulta,panelAPI,qaPanel,errorText} from './panel-activo-api.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Salta'}).format(new Date(v)):'Sin fecha';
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
  // Sólo el mensaje anterior y las devoluciones. La derivación vigente ya está en la ficha.
  const historial=eventos.filter(e=>e.caso_id===c.id&&e.perfil_id===c.perfil_id).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
  let actual=true;
  for(const e of historial){
    if(['enviar','enviar_borrador','reenviar'].includes(e.accion)){
      if(actual&&e.detalle?.mensaje?.trim()===c.mensaje?.trim()){actual=false;continue;}
      add(e,'Derivación anterior',e.detalle?.mensaje);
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
  return matches.length?antecedentesCaso(api,matches[0],true,actuales,destino):'';
}

export async function mostrarAntecedentesIngreso(target,api,c) {
  target.textContent='Consultando antecedentes de la inmobiliaria…';
  try {target.innerHTML=await antecedentesCaso(api,c);}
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
export async function abrirAvisoCRM(contactoId,pedidoId){
  const aviso=avisosCRM(contactoId).find(x=>x.id===pedidoId);
  if(!aviso)throw Error('PANEL_VERSION_CAMBIO');
  return installed.abrirAviso(aviso);
}

export async function mountAdmin(client,{uid,reload,referenciaWeb}) {
  if(!qaPanel(client))return;
  if(!installed)installed=createAdmin(client,uid,reload,referenciaWeb);
  installed.attach();await installed.refresh();
}
function createAdmin(client,uid,reload,referenciaWeb) {
  const api=panelAPI(client,uid);let cases=[],requests=[],shared=[],tab='Ingresos',busy=false,lastResult='';
  let apertura=0,loaded=false,recientes=[],anteriores=[],leyendo=false,activo=true;
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/css/panel-activo.css';document.head.append(sheet);
  const dialog=document.createElement('dialog');dialog.className='pa-dialog';document.body.append(dialog);
  const find=s=>document.querySelector(s);
  const note=(message,sticky=false)=>{if(sticky)lastResult=message;const n=find('#paAdminNotice');if(n)n.textContent=message;};
  function attach(){const board=find('#crmBoard');if(!board||find('#paAdmin'))return;board.insertAdjacentHTML('afterbegin','<section class="crm-col pa-admin-col" id="paAdmin"><div class="crm-col-head"><span class="crm-col-title">Inmobiliarias · solicitudes</span><span class="crm-col-count" id="paAdminCount">—</span></div><div id="paAdminContent"></div></section>');render();}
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
    const caso = row.caso_id && cases.find(c=>c.id===row.caso_id);
    if (caso?.lote_id) return caso.propiedad;
    if (row.propiedad) return row.propiedad;
    if (row.caso_id) return caso?.propiedad || 'Consulta vinculada';
    if (row.pedido_id) {
      const pedido=requests.find(p=>p.id===row.pedido_id&&p.perfil_id===row.perfil_id);
      const motivo=pedido?.detalle?.replace(/^Búsqueda de propiedades\s*/,'').trim();
      return motivo?'Búsqueda · '+motivo.slice(0,100)+(motivo.length>100?'…':'')+' · '+date(pedido.created_at):'Búsqueda del cliente';
    }
    if (row.texto) return 'General del cliente';
    if (row.tipo === 'pedido') return row.perfil_id ? 'Pedido sobre el cliente' : 'Pedido general';
    return 'Búsqueda de propiedad';
  }
  function render() {
    if(!find('#paAdminContent'))return;
    const selected=tab==='Notas'?shared:tab==='Clientes'?cases.filter(c=>c.estado==='aprobada'):tab==='Ingresos'?cases.filter(c=>c.estado==='enviada'):requests.filter(p=>p.tipo===(tab==='Visitas'?'visita':'pedido')&&!['realizada','respondido','cancelado','declinado'].includes(p.estado));
    // Las rechazadas no tienen ficha en el tablero. Un único acceso en su primera fila visible.
    const rechazadas=new Map(cases.filter(c=>c.estado==='rechazada'&&!c.contacto_id).map(c=>[c.id,c]));
    const nuevaNota=r=>{
      const c=rechazadas.get(r.caso_id);
      if(!c||c.perfil_id!==r.perfil_id||c.canal_id!==r.canal_id)return '';
      rechazadas.delete(c.id);
      return `<button class="pa-button" type="button" data-nota-sur="${esc(c.id)}">Nueva nota para ${esc(c.canal_nombre)}</button>`;
    };
    const nNotas=shared.filter(pendienteDeNota).length;
    const pendientes=cases.filter(c=>c.estado==='enviada').length+requests.filter(p=>p.estado==='enviado').length+nNotas;
    find('#paAdminCount').textContent=loaded?pendientes+(pendientes===1?' pendiente':' pendientes'):'—';
    find('#paAdminContent').innerHTML=`<div class="pa-tabs">${['Ingresos','Clientes','Notas','Visitas','Pedidos'].map(t=>`<button data-tab="${t}" class="${tab===t?'on':''}"${t==='Notas'&&nNotas?' data-notas-pendientes':''}>${t}${t==='Notas'&&nNotas?' · '+nNotas:''}</button>`).join('')}</div><div class="pa-admin-notice" id="paAdminNotice" role="status"></div><button class="pa-button" data-refresh>Actualizar</button><button class="pa-button" data-recover>Revisar resultado</button><button class="pa-button" data-close-attempt>Resolver intento pendiente</button><div class="crm-col-body">${selected.map(r=>`<article class="pa-row"><strong>${esc((tab==='Notas'?nombreNota(r):r.nombre)||'Pedido sin cliente')}</strong><p>${esc(origen(r))} · ${esc(destinationLabel(r))}</p><p>${esc(r.texto||r.mensaje||r.detalle)}</p><small>${esc(tab==='Notas'?(r.es_sur?'Sur Patagonian · '+fase(r):fase(r)||'Nota'):r.estado)} · ${date(r.created_at)}</small>${tab==='Notas'?estadoNota(r)+nuevaNota(r):''}<div><button class="pa-button" data-id="${r.id}" data-kind="${tab}" ${tab==='Notas'?'hidden':''}>Revisar</button></div></article>`).join('')||'<p class="pa-empty">No hay pendientes de este tipo.</p>'}</div>`;
    find('#paAdminContent').onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;
      try {
        if(b.dataset.tab){tab=b.dataset.tab;render();}
        else if(b.hasAttribute('data-refresh')){lastResult='';await refresh();}
        else if(b.hasAttribute('data-recover')){const r=await api.recover();await refresh();note(r?.cancelada?'Intento cerrado sin aplicarse.':r?'Cambio guardado.':api.pending()?'Sigue sin recibo. Reintentá el mismo formulario.':'Sin operaciones pendientes.');}
        else if(b.hasAttribute('data-close-attempt'))form('Resolver intento pendiente','<p>Se recuperará el resultado si ya se guardó. Si no se aplicó, se cerrará para permitir otro formulario sin duplicar el anterior.</p>',()=>api.closePending());
        else if(b.dataset.notaSur){
          const c=cases.find(x=>x.id===b.dataset.notaSur&&x.estado==='rechazada'&&!x.contacto_id);
          if(!c)throw Error('PANEL_VERSION_CAMBIO');
          form('Nueva nota para '+c.canal_nombre,`<p>${esc(c.nombre)} · ${esc(referenciaVisible(c))}</p>
            <p>${esc(c.propiedad)} · Rechazada</p>
            ${textarea('Nota para '+esc(c.canal_nombre),'texto')}`,
            v=>api.write('nota_sur',{canal_id:c.canal_id,caso_id:c.id,etapa:c.estado,texto:v.texto.trim()}));
          dialog.querySelector('[type=submit]').textContent='Publicar para '+c.canal_nombre;
        }
        else if(b.dataset.responderNota)await responderNota(b.dataset.responderNota);
        else if(b.dataset.id)await open(b.dataset.id,b.dataset.kind);
      }catch(error){note(errorText(error));}
    };
  }
  async function refresh(){if(busy)return;busy=true;loaded=false;try{const recovered=await api.recover();[cases,requests,anteriores,recientes]=await Promise.all([api.read('casos'),api.read('pedidos'),api.read('notas_compartidas'),api.read('notas_consulta')]);const nombres=await nombresDeFichas(recientes);if(!activo)return;nombresWeb=nombres;shared=juntarNotas(anteriores,recientes);loaded=true;render();document.dispatchEvent(new Event('crm-solicitudes-actualizadas'));note(api.pending()?'Hay una operación pendiente de confirmar.':recovered?.cancelada?'El intento anterior se cerró sin aplicarse.':recovered?'El envío anterior ya estaba guardado; recuperamos su resultado.':lastResult||'Datos actualizados.');}catch(error){lastResult='';cases=[];requests=[];shared=[];dialog.close();render();note(errorText(error));}finally{busy=false;}}
  // Refrescar sólo las notas. No cerrar formularios, alterar el borrador privado ni marcar como respondido al consultar.
  async function comprobarNotas(){
    if(!activo||document.hidden||busy||!loaded||leyendo||dialog.open||api.pending()||!find('#paAdmin'))return;
    leyendo=true;
    const base=recientes;
    try{
      const nuevas=await api.read('notas_consulta');
      if(!activo||busy||!loaded||dialog.open||base!==recientes||JSON.stringify(base)===JSON.stringify(nuevas))return;
      const diferentes=nuevas.filter(n=>!base.some(b=>b.id===n.id&&b.respondida_at===n.respondida_at));
      const nuevosPedidos=diferentes.filter(pendienteDeNota);
      const nombres=await nombresDeFichas(nuevas);
      if(!activo||busy||!loaded||dialog.open||base!==recientes)return;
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
  const intervalo=setInterval(comprobarNotas,30000);
  window.addEventListener('focus',comprobarNotas);
  document.addEventListener('visibilitychange',comprobarNotas);
  async function responderNota(id,contactoId){
    if(!loaded||dialog.open)throw Error('PANEL_VERSION_CAMBIO');
    const lista=contactoId?notasEnContacto(shared,cases,contactoId):shared;
    const n=lista.find(x=>x.id===id&&pendienteDeNota(x));
    if(!n)throw Error('PANEL_VERSION_CAMBIO');
    const destino=n.web_id?{contacto_id:n.web_id}:{caso_id:n.caso_id};
    form('Responder a '+n.canal_nombre,`<p>${esc(nombreNota(n))} · ${esc(origen(n))}</p>
      <p>${esc(destinationLabel(n))} · ${esc(fase(n))}</p>
      <p class="pa-pregunta-nota">${esc(n.texto)}</p>${textarea('Respuesta para '+esc(n.canal_nombre),'texto')}`,async v=>{
      const recibo=await api.write('responder_nota',{id:n.id,canal_id:n.canal_id,...destino,texto:v.texto.trim()});
      document.dispatchEvent(new CustomEvent('crm-notas-actualizadas',{detail:[n.contacto_id]}));
      return recibo;
    });
    dialog.querySelector('[type=submit]').textContent='Enviar respuesta';
  }
  function form(title,body,onSubmit){
    dialog.innerHTML=`<form><header><h2>${esc(title)}</h2><button type="button" data-close>×</button></header><div class="pa-form-body">${body}<p class="pa-form-error" role="alert"></p></div><footer><button type="button" data-close>Volver</button><button class="pa-primary" type="submit">Guardar</button></footer></form>`;
    dialog.onclick=e=>{if(e.target.closest('[data-close]'))dialog.close();};if(!dialog.open)dialog.showModal();
    dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('[type=submit]');submit.disabled=true;try{const result=await onSubmit(Object.fromEntries(new FormData(e.target)));dialog.close();await refresh();await reload();if(result?.cancelada)note('Intento cerrado sin aplicarse.',true);else if(result?.operacion_id)note('Cambio guardado.',true);}catch(error){if(error.message==='PANEL_OPERACION_PREVIA_RECUPERADA'){dialog.close();await refresh();note(errorText(error));}else dialog.querySelector('.pa-form-error').textContent=errorText(error);}finally{submit.disabled=false;}};
  }
  async function open(id,kind){
    const turno=++apertura;
    lastResult='';
    if(kind==='Clientes') {
      const c=cases.find(c=>c.id===id);if(!c)throw Error('PANEL_VERSION_CAMBIO');
      const properties=await api.read('propiedades_admin');
      const notes=shared.filter(n=>n.perfil_id===c.perfil_id&&!n.pedido_id&&(!n.caso_id||n.caso_id===c.id));
      form('Registrar propiedad mostrada',`<p>${esc(c.nombre)} · ${esc(referenciaVisible(c))}</p><p>Consulta original: ${esc(c.propiedad)}</p>${notes.length?'<details><summary>Notas compartidas · '+notes.length+'</summary>'+notes.map(n=>'<p>'+esc(n.texto)+'<small> · '+date(n.created_at)+'</small></p>').join('')+'</details>':''}<label>Propiedad mostrada<select name="propiedad_mostrada_id" required><option value="">Elegir propiedad</option>${properties.map(p=>`<option value="${p.id}">${esc(p.titulo)}</option>`).join('')}</select></label>${input('Cuándo se mostró · Argentina','fecha','datetime-local')}${textarea('Qué pasó y cómo sigue · visible para la inmobiliaria','texto')}`,
        v=>api.write('mostrar_propiedad',{id:c.id,version:c.version,...v,fecha:new Date(v.fecha+'-03:00').toISOString()}));
    } else if(kind==='Ingresos') {
      const [rows,identity]=await Promise.all([api.read('casos',id),api.read('identidad',id)]),c=rows[0];
      if(!c||c.version!==identity.version)throw Error('PANEL_VERSION_CAMBIO');
      const matched=(identity.filas||[]).filter(p=>p.coincide_email===true),exact=matched;
      const ambiguous=matched.length>1;
      const previas='<div data-antecedentes aria-live="polite"></div>';
      if(turno!==apertura)return;
      form('Revisar ingreso de '+c.nombre,`<p>${esc(referenciaVisible(c))} · ${esc(c.propiedad)}</p><p>${esc(c.email)} · ${esc(c.telefono)}</p><p>${esc(c.mensaje)}</p>${previas}<h3>Identidad en el CRM</h3>${matched.length?matched.map(p=>`<p>${esc(p.nombre)} · ${esc(p.email)} · ${esc(p.telefono)}</p>`).join(''):'<p>El email todavía no está registrado. Al aprobar se creará la ficha.</p>'}${ambiguous?'<p>Hay más de una persona con el mismo email. Revisar las fichas del CRM antes de aprobar.</p>':''}<label>Decisión<select name="accion"><option value="contacto_validacion">Registrar intento: todavía sin respuesta</option><option value="corregir">Pedir corrección</option><option value="rechazar">Rechazar: niega esta consulta</option>${!ambiguous?'<option value="aprobar">Aprobar e ingresar al CRM</option>':''}</select></label><div data-aprobacion hidden><label><input type="checkbox" name="identidad_revisada">Revisé los datos y ${exact.length?'confirmo vincular a la persona indicada':'confirmo el alta de una persona nueva'}.</label><label><input type="checkbox" name="consulta_confirmada">Contacté a la persona y confirmó esta consulta por ${c.lote_id?'este lote':'esta propiedad'}.</label><label class="pa-interna">Nota interna de Sur · opcional<textarea name="nota_interna" maxlength="2000" placeholder="Lo que acordaste con el cliente"></textarea></label></div><label data-motivo>Resultado del contacto o motivo · visible para la inmobiliaria<textarea name="motivo" maxlength="2000"></textarea></label>`,
        v=>api.write(...decisionIngreso(c,v,exact[0]?.id||null)));
      void mostrarAntecedentesIngreso(dialog.querySelector('[data-antecedentes]'),api,c);
      const decision=dialog.querySelector('[name=accion]'),aprobacion=dialog.querySelector('[data-aprobacion]'),motivo=dialog.querySelector('[data-motivo]');
      decision.onchange=()=>{
        const aprobar=decision.value==='aprobar';
        aprobacion.hidden=!aprobar;
        motivo.hidden=aprobar;
        for(const field of aprobacion.querySelectorAll('input,textarea')){
          field.disabled=!aprobar;
          field.required=aprobar&&field.type==='checkbox';
        }
        const reason=motivo.querySelector('textarea');
        reason.disabled=aprobar;
        reason.required=!aprobar;
        dialog.querySelector('[type=submit]').textContent=aprobar?'Aprobar e ingresar al CRM':'Guardar';
      };
      decision.onchange();
    } else {
      const p=requests.find(p=>p.id===id);if(!p)throw Error('PANEL_VERSION_CAMBIO');
      const actions=p.tipo==='pedido'?[['responder','Responder pedido']]:[
        ...(p.estado==='enviado'?[['coordinar','Confirmar fecha con Sur']]:[]),
        ['realizar',p.estado==='coordinada'?'Registrar visita realizada':'Registrar visita que ya ocurrió sin coordinación previa'],
        ...(p.estado==='coordinada'?[['coordinar','Reprogramar visita']]:[]),
        ['declinar','Declinar o cancelar la visita con un motivo']
      ];
      const etapa=cases.find(c=>c.id===p.caso_id)?.estado_crm;
      const avisoVisita=['cerrado','descartado'].includes(etapa)
        ? 'La consulta figura como '+(etapa==='cerrado'?'cerrada':'descartada')+'. La visita queda registrada y la etapa se conserva.'
        : 'Al confirmar o registrar la visita, el CRM avanza si corresponde. Se conservan las etapas posteriores.';
      form(p.tipo==='pedido'?'Responder pedido':'Gestionar visita',`<p>${esc(p.nombre||'Sin cliente')} · ${esc(origen(p))}</p><p>${esc(destinationLabel(p))}</p><p>${esc(p.detalle)}</p><p>Propuesta: ${date(p.fecha_tentativa)}${p.fecha_confirmada?'<br>Coordinada: '+date(p.fecha_confirmada):''}</p><label>Acción<select name="accion">${actions.map(([a,t])=>`<option value="${a}">${t}</option>`).join('')}</select></label>${p.tipo==='visita'?'<p>'+avisoVisita+'</p>'+input('Fecha y hora · Argentina','fecha','datetime-local'):''}${textarea('Respuesta o resultado para la inmobiliaria','respuesta')}`,
        v=>api.write(v.accion,{id:p.id,version:p.version,respuesta:v.respuesta,...(['coordinar','realizar'].includes(v.accion)?{fecha:new Date(v.fecha+'-03:00').toISOString()}:{}),...(v.accion==='realizar'&&p.estado==='enviado'?{sin_coordinacion:true}:{})}));
      const select=dialog.querySelector('[name=accion]'),when=dialog.querySelector('[name=fecha]');
      if(when){
        select.onchange=()=>{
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
  client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||session?.user?.id&&session.user.id!==uid){apertura++;activo=false;clearInterval(intervalo);window.removeEventListener('focus',comprobarNotas);document.removeEventListener('visibilitychange',comprobarNotas);nombresWeb.clear();recientes=[];anteriores=[];loaded=false;cases=[];requests=[];shared=[];dialog.close();find('#paAdmin')?.remove();}});
  function avisos(contactoId){
    if(!loaded||!contactoId)return [];
    const asociados=cases.filter(c=>c.contacto_id===contactoId&&c.estado==='aprobada');
    const notas=notasEnContacto(shared,cases,contactoId).filter(pendienteDeNota).map(n=>({id:n.id,tipo:'nota'}));
    if(asociados.length!==1)return notas;
    const [c]=asociados;
    return requests.filter(p=>p.caso_id===c.id&&p.estado==='enviado'&&p.canal_id===c.canal_id&&p.perfil_id===c.perfil_id)
      .map(({id,tipo})=>({id,tipo})).concat(notas);
  }
  function notasDeConsulta(contactoId){
    if(!loaded||!contactoId)return;
    return notasEnContacto(shared,cases,contactoId).filter(n=>n.texto?.trim()).length;
  }
  async function publicarNota(datos){
    if(!activo||busy||dialog.open)throw Error('PANEL_VERSION_CAMBIO');
    await api.write('nota_sur',datos);
    await refresh();
  }
  return {attach,refresh,publicarNota,notasDeConsulta,casosListos:()=>loaded?cases:null,avisos,responderNota,
    abrirAviso:p=>p.tipo==='nota'?responderNota(p.id):open(p.id,p.tipo==='visita'?'Visitas':'Pedidos')};

}

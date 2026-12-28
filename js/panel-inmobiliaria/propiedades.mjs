// Proyección de la cartera asignada. Sin altas ni escrituras de CRM.
import {colorCohorteMes} from '../paleta-cohortes.mjs';
import {CRM,CAMINO,destinoWeb} from './tablero.mjs';

// Sólo recursos que la miniweb activa del desarrollo expone. Sin datos del CRM.
export function recursoPublicado(valor,origen=globalThis.location?.origin){
 if(typeof valor!=='string'||valor.length>3000||/[\x00-\x1F\\]/.test(valor))return '';
 const local=/^\/?assets\//.test(valor);
 if(!local&&!/^https:\/\//i.test(valor))return '';
 try{
  const u=local?new URL(valor,origen):new URL(valor);
  if(local&&(u.origin!==origen||!u.pathname.startsWith('/assets/')))return '';
  return u.protocol!=='https:'||u.username||u.password?'':u.href;
 }catch{return '';}
}

export function grupoFotos(imagenes,n){
 const tam=6,total=imagenes.length,paginas=Math.ceil(total/tam);
 const pagina=Math.max(0,Math.min(Number.isInteger(n)?n:0,paginas-1)),inicio=pagina*tam;
 return {pagina,paginas,inicio,total,fotos:imagenes.slice(inicio,inicio+tam)};
}

export function materialDesarrollo(d,p){
 const r=d?.punto;
 if(!r?.compartir||!r.id||r.tipo!=='Desarrollo'||r.canal_id!==d.canal_id||!r.slug||r.slug!==d.slug||
    !p?.id||!p.nombre||p.estado!=='activo'||p.slug!==d.slug||(d.proyecto_id&&d.proyecto_id!==p.id))return null;
 const fotos=[p.foto_portada,...(Array.isArray(p.fotos)?p.fotos:[])];
 const datos=[];
 if(Number(p.hectareas_total)>0)datos.push(Number(p.hectareas_total).toLocaleString('es-AR')+' ha');
 if(Number(p.cantidad_lotes)>0)datos.push(Number(p.cantidad_lotes)===1?'1 lote en total':Number(p.cantidad_lotes)+' lotes en total');
 return {id:'desarrollo-'+r.id,esDesarrollo:true,canal_id:r.canal_id,referencia_id:r.id,
   proyecto_id:p.id,slug:p.slug,punto:r,titulo:p.nombre,ciudad:p.ciudad,datos:datos.join(' · '),
   imagenes:[...new Set(fotos.map(url=>recursoPublicado(url)).filter(Boolean))],
   folleto:recursoPublicado(p.brochure_url),plano:p.plano_activo===false?'':recursoPublicado(p.masterplan_url)};
}


export function precioComercial(p){
 if(!p.moneda||!Number.isFinite(Number(p.precio))||Number(p.precio)<=0)return 'Precio a consultar';
 const mensual=['alquiler','alquiler_temporario','temporario'].includes(p.operacion);
 if(!mensual&&p.operacion!=='venta'&&Object.hasOwn(p,'operacion'))return 'Precio a consultar';
 return p.moneda+' '+new Intl.NumberFormat('es-AR').format(p.precio)+(mensual?' / mes':'');
}

export function enlacesDrive(texto){
 const enlaces=new Set();
 for(let url of String(texto||'').match(/https:\/\/(?:drive|docs)\.google\.com\/[^\s<>"'«»“”‘’\\]+/gi)||[]){
  url=url.replace(/[.,;:!?\]…}]+$/gu,'');
  while(url.endsWith(')')&&url.split(')').length>url.split('(').length)
    url=url.slice(0,-1).replace(/[.,;:!?…]+$/u,'');
  try{
   const u=new URL(url);
   if(u.pathname!=='/'&&['drive.google.com','docs.google.com'].includes(u.hostname))enlaces.add(u.href);
  }catch{ /* La respuesta original permanece en el historial. */ }
 }
 return [...enlaces];
}

// Sólo pedidos de la ficha. Las preguntas sin asunto explícito siguen en el historial general.
export function pedidosMaterial(pedidos,p,tema){
 if(!p?.canal_id||!p.propiedad_id)return [];
 return pedidos.filter(q=>{
  if(q.canal_id!==p.canal_id||q.propiedad_id!==p.propiedad_id||q.caso_id||q.perfil_id||q.lote_id)return false;
  const texto=String(q.detalle||'');
  if(tema==='material')return texto.startsWith('Material · ');
  return tema==='zona'&&(texto.startsWith('Zona · ')||
    /^Pregunta · (?:[^·\n]+ · )?Contexto de zona(?:[.:]|\n|$)/i.test(texto));
 }).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
}

export function estadoZona([ultimo]){
 if(!ultimo)return 'Sin pedidos de información de zona.';
 if(ultimo.estado==='cancelado')return 'Último pedido de zona cancelado.';
 if(ultimo.estado==='respondido')return 'Sur respondió el último pedido de zona.';
 return 'Respuesta de Sur pendiente.';
}


const icons={
 home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z M9 21V12h6v9',
 users:'M17 21v-3a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v3 M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 3.6a4 4 0 0 1 0 7 M21 21v-3a4 4 0 0 0-2.8-3.8',
 calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2 M3 10h18M8 3v4m8-4v4',
 chart:'M3 3v18h18 M8 16v-5m5 5V5m5 11V9',
 mail:'M3 19V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7l-4 4z',
 link:'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.08-7.08l-1.72 1.72 M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.08 7.08l1.72-1.72',
 qr:'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M13 13h3v3h-3v5m8 0h-4m4-8v3h-2v2',
 manual:'M3 21l1.1-5.1L16.4 3.6a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L8.1 19.9 3 21ZM14.3 5.7l4 4M12 21h9',
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',back:'M20 12H4m0 0 7-7m-7 7 7 7',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16M3 12l6-2 6 2 6-2',
 close:'M6 6l12 12M6 18 18 6',info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.4',
 file:'M5 2h9l5 5v15H5z M14 2v6h5M9 12h6M9 16h6',
 photo:'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4 M15 8h.1',download:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
 lots:'M2 10 12 4l10 6-10 6z M2 14l10 6 10-6 M7 7l10 6M7 13l10-6'
};
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>';
const fmt=n=>n.toLocaleString('es-AR'),esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim(),num=(n,s,p=s+'s')=>fmt(n)+' '+(n===1?s:p);
export const btn=(action,html,cl='btn',title='',attrs='')=>'<button type="button" data-pd="'+esc(action)+'" class="'+cl+'" '+(title?'aria-label="'+esc(title)+'" title="'+esc(title)+'" ':'')+attrs+'>'+html+'</button>';
const sel=(id,title,choices,val)=>'<label class="sel '+(val&&val!=='orden'?'active':'')+'"><select data-pd-field="'+id+'" aria-label="'+title+'">'+choices.map(c=>{let [v,t]=Array.isArray(c)?c:[c,c];return '<option value="'+esc(v)+'" '+(v===val?'selected':'')+'>'+esc(t)+'</option>'}).join('')+'</select>'+icon('down')+'</label>';
const months=['ene','feb','mar','abr','may','jun','jul','ago','sept','oct','nov','dic'];
const date=d=>Number(d.slice(8))+' '+months[Number(d.slice(5,7))-1]+' '+d.slice(0,4);
function bits(value){
 return norm(value)
  .replace(/\bm(\d+)l(\d+)\b/g,'manzana $1 lote $2')
  .replace(/\bm[.\s-]*(?=\d)/g,'manzana ')
  .replace(/\b(?:mz|mza|manzana)(?=\d|\b)/g,'manzana ')
  .replace(/\b(?:lt|lte|lote)(?=\d|\b)/g,'lote ')
  .replace(/\blote\s+(?:l\s*-\s*|n[º°.]?\s*)(?=\d)/g,'lote ')
  .replace(/\bl[.\s-]*(?=\d)/g,'lote ')
  .split(/[^a-z0-9]+/).filter(Boolean).map(x=>x.replace(/^0+(?=\d)/,''));
}
export function buscaUnidad(str,query){
 const words=bits(str),terms=bits(query);
 if(/^\d+[a-z]?$/i.test(norm(str)))words.unshift('lote');
 // También «Terrazas 901 26». El prefijo puede incluir el número del proyecto.
 const par=norm(query).match(/(?:^|\s)(\d+)[\s/-]+(\d+[a-z]?)$/);
 const inicioMz=words.indexOf('manzana');
 const conNombreNumerado=par&&terms.length>2&&inicioMz>=terms.length-1&&
   terms.slice(0,-1).every((t,i)=>words[i]===t);
 if(par&&!conNombreNumerado&&inicioMz>=0&&words.includes('lote')&&!terms.includes('lote')){
  const [mz,lt]=terms.splice(-2);
  if(terms.at(-1)!=='manzana')terms.push('manzana');
  terms.push(mz,'lote',lt);
 }
 for(let i=0;i<terms.length;i++){
  const q=terms[i];
  // Un número calificado sólo puede coincidir con ese campo comercial.
  if((q==='manzana'||q==='lote')&&/^(?:\d+[a-z]*|[a-z]\d*)$/.test(terms[i+1]||'')){
   const numero=terms[++i];
   if(!words.some((w,j)=>w===q&&words[j+1]===numero))return false;
  }else if(!words.some(w=>/^\d+$/.test(q)?q===w:w.includes(q)))return false;
 }
 return true;
}
export function filtrarOpciones(opciones,query,lote){
 const partes=norm(query).split(/\s+/);
 return opciones.filter(o=>{
  if(o.disabled)return false;
  if(lote)return o.value&&buscaUnidad(o.text,query);
  const datos=norm(o.text+' '+o.value);
  return partes.every(p=>datos.includes(p));
 });
}

// El select sigue siendo la única fuente del valor enviado y de los permisos.
// Buscar no despacha un cambio. Elegir una fila usa la opción original por índice.
export function activarBusqueda(select,lote,alDesplegar,referencias=null){
 const label=select?.closest('label');
 if(!label||select.disabled||select.hidden||select.options.length<2)return;
 const titulo=label.firstChild.textContent.trim();
 const id=referencias?'sp-ref-'+select.name+'-'+(select.closest('dialog')?'dialogo':'panel'):lote?'ld-elegir-lote':'mc-elegir-punto';
 const hint=referencias?'Buscar cliente, inmueble o lote':lote?'Buscar desarrollo, manzana o lote':'Buscar por nombre o código';
 const opciones=Array.from(select.options);
 const etiquetaPunto=o=>o.text.split(' · ').slice(0,2).join(' · ');
 const nombresPuntos=new Map();
 if(!lote&&!referencias){
  for(const o of opciones){
   const nombre=etiquetaPunto(o);
   if(o.value)nombresPuntos.set(nombre,(nombresPuntos.get(nombre)||0)+1);
  }
 }
 const abrir=document.createElement('button'),panel=document.createElement('div');
 abrir.type='button';abrir.className='sp-elegir';
 abrir.innerHTML='<span></span>'+icon('down');
 abrir.setAttribute('aria-expanded','false');abrir.setAttribute('aria-controls',id);
 panel.className='sp-opciones';panel.id=id;panel.hidden=true;
 panel.innerHTML='<input type="search" role="combobox" aria-expanded="false" aria-autocomplete="list" autocomplete="off" aria-controls="'+id+'-lista" aria-label="'+hint+'" placeholder="'+hint+'"><div role="status"></div><div role="listbox" aria-label="'+esc(titulo)+'" id="'+id+'-lista"></div>';
 const [buscar,estado,lista]=panel.children;
 if(!lote&&!referencias)abrir.dataset.canalFiltro=select.dataset.canalFiltro;
 if(referencias){
  abrir.setAttribute('aria-haspopup','listbox');
  select.addEventListener('invalid',e=>{
   e.preventDefault();
   abrir.setAttribute('aria-invalid','true');
   requestAnimationFrame(()=>{
    if(!abrir.isConnected||!abrir.getClientRects().length||select.value)return;
    abrir.focus();desplegar(true);
    estado.textContent='Elegí una opción para continuar.';
   });
  });
 }
 select.replaceWith(abrir);label.after(panel,select);select.hidden=true;
 const ocupado=()=>select.disabled||select.closest('dialog')?.dataset.busy==='true';
 const reflejar=()=>{
  const actual=select.selectedOptions[0];
  let valor=actual?.text||'';
  if(referencias){
   const ref=referencias.get(actual);
   if(ref)ref.dibujar(abrir.firstElementChild);
   else abrir.firstElementChild.textContent=valor;
   abrir.setAttribute('aria-label',titulo+' · '+valor);
   if(select.value)abrir.removeAttribute('aria-invalid');
   return;
  }
  if(!lote&&select.value)valor=valor.split(' · ').slice(1).filter(x=>x!==select.value).join(' · ')||valor;
  abrir.firstElementChild.textContent=valor;
  if(!lote)abrir.title=valor;
  abrir.setAttribute('aria-label',titulo+' · '+valor);
 };
 let activa=null;
 function marcar(fila){
  activa?.classList.remove('actual');activa=fila;
  if(!fila){buscar.removeAttribute('aria-activedescendant');return;}
  fila.classList.add('actual');buscar.setAttribute('aria-activedescendant',fila.id);
  fila.scrollIntoView({block:'nearest'});
 }
 function filtrar(){
  const filas=referencias?opciones.filter(o=>!o.disabled&&referencias.get(o)?.coincide(buscar.value))
    .sort((a,b)=>(referencias.get(a).prioridad?.(buscar.value)??0)-(referencias.get(b).prioridad?.(buscar.value)??0))
    :filtrarOpciones(opciones,buscar.value,lote);
  marcar(null);lista.replaceChildren();lista.scrollTop=0;
  const total=filas.filter(o=>o.value).length;
  estado.textContent=total?num(total,referencias?'resultado':lote?'lote':'punto'):filas.length?'':'Sin resultados. Probá con otro dato.';
  for(const o of filas){
   const fila=document.createElement('div');
   fila.setAttribute('role','option');fila.setAttribute('aria-selected',String(o.selected));
   fila.dataset.indice=o.index;fila.id=id+'-'+o.index;fila.textContent=o.text;
   if(referencias)referencias.get(o).dibujar(fila);
   else if(!lote&&o.value){
     const t=o.text.split(' · ').filter(x=>x!==o.value);
     fila.textContent=t.slice(1).join(' · ')||t[0];
     const referencia=document.createElement('small');
     // El código sigue disponible al buscarlo y distingue puntos del mismo nombre.
     const termino=buscar.value.trim().toLowerCase();
     const porCodigo=termino&&o.value.toLowerCase().includes(termino);
     const repetido=nombresPuntos.get(etiquetaPunto(o))>1;
     referencia.textContent=porCodigo||repetido?t[0]+' · '+o.value:t[0];
     fila.title=o.value;fila.append(referencia);
   }
   if(o.parentElement.tagName==='OPTGROUP'){
    const grupo=document.createElement('small');grupo.textContent=o.parentElement.label;
    fila.append(grupo);
   }
   lista.append(fila);
  }
 }
 function desplegar(si){
  panel.hidden=!si;abrir.setAttribute('aria-expanded',String(si));buscar.setAttribute('aria-expanded',String(si));
  alDesplegar?.(si);
  if(si){
   if(referencias)buscar.value='';
   filtrar();buscar.focus();buscar.select();
   if(referencias&&select.value)marcar(lista.querySelector('[aria-selected=true]'));
  }
  else{marcar(null);lista.replaceChildren();}
 }
 function elegir(fila){
  if(!fila||ocupado())return;
  select.selectedIndex=Number(fila.dataset.indice);
  buscar.value='';
  desplegar(false);abrir.focus({preventScroll:true});
  select.dispatchEvent(new Event('change',{bubbles:true}));
 }
 abrir.onclick=()=>{if(!ocupado())desplegar(panel.hidden);};
 abrir.onkeydown=e=>{if(e.key==='ArrowDown'&&!ocupado()){e.preventDefault();desplegar(true);}};
 let anterior='';
 if(referencias)buscar.onfocus=()=>{anterior=select.value;};
 buscar.oninput=()=>{
  // No enviar una elección previa si se empezó a buscar otra y no se eligió.
  if(referencias&&select.value){select.value='';reflejar();}
  filtrar();
 };
 buscar.onkeydown=e=>{
  if(e.isComposing||!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.key==='Escape'){
   if(referencias){select.value=anterior;reflejar();}
   desplegar(false);abrir.focus();
  }
  else if(e.key==='Enter')elegir(activa||(referencias&&lista.childElementCount===1?lista.firstElementChild:null));
  else if(e.key==='ArrowDown')marcar(activa?.nextElementSibling||lista.firstElementChild);
  else marcar(activa?.previousElementSibling||lista.lastElementChild);
 };
 lista.onmousedown=e=>e.preventDefault();
 lista.onclick=e=>elegir(e.target.closest('[role=option]'));
 buscar.onblur=e=>{if(e.relatedTarget!==abrir)desplegar(false);};
 abrir.onblur=e=>{if(e.relatedTarget!==buscar&&!panel.hidden)desplegar(false);};
 select.addEventListener('change',reflejar);reflejar();
}
const diaMs=86400000;
const isoDia=t=>new Date(t).toISOString().slice(0,10);
const sumDia=(d,n)=>isoDia(Date.parse(d)+n*diaMs);
const fechaCorta=d=>date(d).slice(0,-5);
const mesCorto=d=>months[+d.slice(5,7)-1]+' '+d.slice(0,4);
const entre=(a,b)=>a===b?date(a):(a.slice(0,4)===b.slice(0,4)?fechaCorta(a):date(a))+' – '+date(b);
const marcaAR=v=>{
 if(!v)return '';
 if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
 const ms=Date.parse(v);
 return Number.isFinite(ms)?new Date(ms-3*3600000).toISOString().slice(0,16):'';
};
export const hoyAR=()=>marcaAR(new Date().toISOString()).slice(0,10);

// Igual que Mi canal, una entrada requiere vía QR/enlace. Una consulta web
// conserva su atribución aunque termine preguntando por un bien distinto.
// Tupla [día local, código, entrada/consulta, vía, hora local, destino].
export function actividadDigital(r,visitas,consultas,{nombrarDestino=false,lotes=[]}={}){
 if(!r?.compartir||!r.codigo||!r.canal_id)return [];
 const eventos=[],vistos=new Set();
 function sumar(x,tipo,destino){
   const fecha=marcaAR(x.created_at);
   if(fecha)eventos.push([fecha.slice(0,10),r.codigo,tipo,x.canal_via,fecha.slice(11),destino]);
 }
 for(const v of visitas){
   if(v.canal_ref!==r.codigo||v.canal_id&&v.canal_id!==r.canal_id||!['link','qr'].includes(v.canal_via))continue;
   sumar(v,'e');
 }
 for(const q of consultas){
   if(q.canal_ref!==r.codigo||q.canal_id!==r.canal_id||q.origen!=='web'||!q.id||vistos.has(q.id))continue;
   vistos.add(q.id);
   const misma=r.propiedad_id?q.propiedad_id===r.propiedad_id:!q.propiedad_id&&r.slug&&q.proyecto_slug===r.slug;
   const este=r.propiedad_id?'por esta propiedad':'por este desarrollo';
   const relativo=misma?este:!q.propiedad_id&&!q.proyecto_slug?'general':'por '+(q.propiedad||'otro inmueble');
   sumar(q,'w',nombrarDestino?destinoWeb(q,lotes,misma?r.nombre:''):relativo);
 }
 return eventos.sort((a,b)=>a[0].localeCompare(b[0]));
}
export function periodoDigital(todos,s,corteDigital=hoyAR()){
 const primero=todos[0]?.[0]||corteDigital,ultimo=todos.at(-1)?.[0];
 const finMes=sumDia(corteDigital.slice(0,7)+'-01',-1);
 const limites={all:[primero,corteDigital],today:[corteDigital,corteDigital],week:[sumDia(corteDigital,-6),corteDigital],
  month:[sumDia(corteDigital,-29),corteDigital],previous:[finMes.slice(0,7)+'-01',finMes],own:[s.from,s.to]};
 const [a,b]=limites[s.period]||limites.all;
 const valido=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&d>='2000-01-01'&&d<=corteDigital&&Number.isFinite(Date.parse(d))&&isoDia(d)===d;
 const error=!valido(a)||!valido(b)?'Elegí dos fechas válidas hasta hoy.':a>b?'La fecha de inicio debe ser anterior o igual al final.':'';
 const ev=error?[]:todos.filter(e=>e[0]>=a&&e[0]<=b);
 return {a,b,ev,error,primero,ultimo};
}
function resumenDigital(ev){
 const ent=ev.filter(z=>z[2]==='e'),qr=ent.filter(z=>z[3]==='qr').length,link=ent.filter(z=>z[3]==='link').length;
 return {e:ent.length,w:ev.length-ent.length,qr,link,otra:ent.length-qr-link}
}
function recortesDigitales(a,b,ev){
 const dias=1+Math.round((Date.parse(b)-Date.parse(a))/diaMs);
 const escala=dias>120?'Mes':dias>45?'Semana':'Día';
 const lista=[];
 if(dias===1&&ev.length&&ev.every(z=>z[4])){
  for(let h=0;h<24;h++){
   const hora=String(h).padStart(2,'0')+':00';
   lista.push({rotulo:hora,fecha:date(a)+' · '+hora,...resumenDigital(ev.filter(z=>Number(z[4].slice(0,2))===h))});
  }
  return {lista,escala:'Hora'};
 }
 for(let d=a;d<=b;){
   const finMes=isoDia(Date.UTC(+d.slice(0,4),+d.slice(5,7),0));
   let fin=escala==='Mes'?finMes:escala==='Semana'?sumDia(d,6):d;
   if(fin>b)fin=b;
   const rotulo=escala==='Mes'?mesCorto(d):fechaCorta(d);
   lista.push({rotulo,fecha:entre(d,fin),...resumenDigital(ev.filter(z=>z[0]>=d&&z[0]<=fin))});
   d=sumDia(fin,1);
 }
 return {lista,escala};
}
function actividadFiltros(s){
 const corteDigital=hoyAR(),primerDia="2000-01-01";
 const periodos=[['today','Hoy'],['week','Últimos 7 días'],['month','Últimos 30 días'],['previous','Mes anterior'],['all','Desde el inicio'],['own','Personalizado']];
 return `<div class="rango">${sel('period','Período',periodos,s.period)}
 ${s.period==='own'?['from','to'].map(id=>`<label>${id==='from'?'Desde':'Hasta'} <span class="fechaCorta"><input type="date" min="${primerDia}" max="${corteDigital}" data-pd-field="${id}" value="${esc(s[id])}"><span aria-hidden="true"></span></span></label>`).join(''):''}</div>`;
}
const desglose=t=>`<span class="viaqr">${t.qr} por QR</span><span class="vialink">${t.link} por enlace</span>${t.otra?`<span class="vianula">${t.otra} sin vía confirmada</span>`:''}`;
const lectura=t=>num(t.e,'ingreso')+' · '+num(t.w,'consulta');
function diario(ev,t,estadisticas){
 const porDia=new Map();
 for(const e of ev){
   if(!porDia.has(e[0]))porDia.set(e[0],[]);
   porDia.get(e[0]).push(e);
 }
 const filas=[...porDia].reverse().map(([d,items])=>({d,...resumenDigital(items)}));
 const incompleto=filas.some(t=>t.otra);
 return `<details class="diario"><summary>Ver días con actividad</summary>${estadisticas?'':`<p class="conversionActual">Consultas por ingreso · ${t.e?(t.w/t.e*100).toLocaleString('es-AR',{maximumFractionDigits:1})+' %':'—'}</p>`}<div class="tablaDias"><table>
 <thead><tr><th>Fecha</th><th>QR</th><th>Enlace</th>${incompleto?'<th>Sin vía</th>':''}<th>Ingresos</th><th>Consultas</th></tr></thead>
 <tbody>${filas.map(t=>`<tr><td>${date(t.d)}</td><td>${t.qr}</td><td>${t.link}</td>${incompleto?`<td>${t.otra}</td>`:''}<td>${t.e}</td><td>${t.w}</td></tr>`).join('')}</tbody></table></div></details>`;
}
export function panelDigital(p,s){
 if(!p.punto)return '<p class="empty">Sin código vigente. El historial de consultas sigue disponible en la ficha.</p>';
 return `<section class="panel digital" aria-label="Actividad digital de ${esc(p.name)}">
 ${s.canal?`<header class="cv-cab-digital">
   <h2>Ingresos por QR y enlace</h2>
   <button type="button" data-cv-fecha><span class="cv-fechas">${icon('calendar')}<span class="rangoTexto"></span></span><span>Cambiar período</span></button>
   ${btn('refresh','Actualizar')}
 </header>`:`<header class="spread"><div><h2>Ingresos por QR y enlace</h2><div class="rangoTexto"></div></div><div class="spread">${actividadFiltros(s)}${btn('refresh','Actualizar')}</div></header>`}
 <div data-pd-result></div></section>`;
}
export function montarGrafico(pan,eventos,s){
 const {a,b,ev,error,ultimo}=periodoDigital(eventos,s);
 const t=resumenDigital(ev),out=pan.querySelector('[data-pd-result]');
 for(const campo of pan.querySelectorAll('.fechaCorta input'))campo.nextElementSibling.textContent=campo.value?date(campo.value):'Elegir fecha';
 pan.querySelector('.rangoTexto').textContent=error?'':entre(a,b);
 if(error){out.innerHTML=`<p class="sinactividad" role="alert">${error}</p>`;return}
 const {lista,escala}=recortesDigitales(a,b,ev);
 const porIntervalo=lista.length===1?'Total del día':({Mes:'Por mes',Semana:'Por semana',Día:'Por día',Hora:'Por hora'})[escala];
 const destinos=new Map();
 for(const r of ev)if(r[2]==='w')destinos.set(r[5],(destinos.get(r[5])||0)+1);
 const miCanal=s.canal;
 // Una pestaña anterior puede cargar este módulo antes de actualizar el panel.
 const estadisticas=miCanal&&typeof s.filaActividad==='function';
 const notasEscala=[];
 if(!miCanal&&ev.length)pan.querySelector('.rangoTexto').textContent+=' · '+porIntervalo;
 const resumen=[...destinos].sort((x,y)=>y[1]-x[1]).map(([texto,n])=>n+' '+(texto==='general'&&n>1?'generales':texto));
 const detalle=t.w?esc(resumen.length===1?resumen[0]:resumen.slice(0,-1).join(', ')+' y '+resumen.at(-1)):'';
 const leyenda=(k,txt)=>btn('serie:'+k,`<i></i>${txt}`,'serie serie-'+k,'',`aria-pressed="${s.oculta!==k}"`);
 
 const desglosado=miCanal&&resumen.length>1;
 const destinosListado=desglosado?`<details class="cv-destinos"><summary>${t.w} consultas en ${destinos.size} destinos</summary><ul>${[...destinos].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es')).map(([texto,n])=>`<li><span>${esc(texto)}</span><b>${n}</b></li>`).join('')}</ul></details>`:'';
 if(miCanal&&ev.length&&escala==='Mes'){
   const inicioParcial=!a.endsWith('-01'),finParcial=!sumDia(b,1).endsWith('-01');
   const aviso=inicioParcial&&finParcial?'Primer y último mes parciales':inicioParcial?'Primer mes parcial':finParcial?'Último mes parcial':'';
   if(aviso)notasEscala.push(aviso);
 }

 const disponibles=miCanal?s.disponibles||[]:[];
 const series=disponibles.filter(g=>s.comparar.has(g.id)).map((g,i)=>{
   const entradas=ev.filter(x=>x[2]==='e'&&g.codigos.has(x[1]));
   const datos=entradas.length?recortesDigitales(a,b,entradas).lista:lista;
   return {...g,llave:'cartera'+i,total:entradas.length,datos:entradas.length?datos.map(x=>x.e):lista.map(()=>0)};
 });
 for(const linea of series)lista.forEach((v,i)=>v[linea.llave]=linea.datos[i]||0);
 const opcionSerie=g=>`<button type="button" class="cv-serie" style="--cv-color:${g.color}" data-cv-serie="${esc(g.id)}" aria-pressed="${s.comparar.has(g.id)}"><span>${esc(g.nombre)}</span></button>`;
 const opciones=disponibles.length>1?estadisticas?'<div id="inmoCompare"></div>':`<details class="cv-comparar"><summary>Comparar ingresos por inmueble${series.length?' · '+series.length+' en el gráfico':''}</summary>
   ${disponibles.length>8?'<input type="search" aria-label="Buscar inmueble para comparar" placeholder="Buscar inmueble">':''}
   <div class="cv-opciones">${disponibles.map(opcionSerie).join('')}</div><p hidden>Sin coincidencias</p></details>`:'';
 const seleccion=!estadisticas&&series.length?`<div class="cv-activos">${series.map(opcionSerie).join('')}</div>`:'';
 const total=estadisticas?s.filaActividad(t,ev,leyenda):`<div class="conteos" role="status"><div><div class="medida"><b>${t.e}</b> ${t.e===1?'ingreso':'ingresos'}</div><div class="vias">${desglose(t)}</div></div>
 <div><div class="medida"><b>${t.w}</b> <span>${t.w===1?'consulta':'consultas'}${miCanal?'':`<span class="textoLargo">${t.w===1?' generada':' generadas'}</span>`}</span></div><div class="aclara">${desglosado?'Por QR y enlace':detalle||(miCanal?'Sin consultas en el período':'Desde este código')}</div></div></div>`;
 if(!ev.length){
  out.innerHTML=`<div class="sinactividad" role="status"><h3>Sin ingresos ni consultas en estas fechas</h3>${ultimo?`<p>Última actividad el ${date(ultimo)}.</p>${btn('ampliar','Ver desde el inicio')}`:''}</div>${estadisticas?opciones:''}`;return
 }
 const coinciden=lista.every(x=>x.e===x.w);
 const conDato=lista.filter(x=>x.e||x.w);
 const unica=Boolean(miCanal&&lista.length>1&&conDato.length===1);
 if(unica)notasEscala.push('Actividad '+(escala==='Día'?'sólo el ':'en ')+(escala==='Semana'?conDato[0].fecha:conDato[0].rotulo));
 const escalaVisible=miCanal?`<div class="cv-escala"><strong>${esc(porIntervalo)}</strong>${notasEscala.map(t=>' <span>'+esc(t)+'</span>').join('')}</div>`:'';
 out.innerHTML=total+escalaVisible+`<div class="chartArea" tabindex="0" role="group" aria-label="Ingresos y consultas por ${escala.toLowerCase()}. Usá las flechas para recorrer las fechas.">
 <svg class="curvas" aria-hidden="true"></svg><div class="lectura" role="status" hidden></div></div>
 ${estadisticas?(coinciden?'<small>Ambas series coinciden</small>':''):`<div class="spread pieGrafico"><div class="series">${leyenda('e','Ingresos')}${leyenda('w','Consultas')}</div><small>${coinciden?'Ambas series coinciden':''}</small></div>`}
 ${seleccion}${opciones}${destinosListado}${diario(ev,t,estadisticas)}`;
 const caja=out.querySelector('.chartArea');caja.serie={lista,escala,oculta:s.oculta,series,unica,estadisticas,extremos:!!miCanal};
 const observer=new ResizeObserver(()=>{if(caja.isConnected)graficar(caja)});
 graficar(caja);observer.observe(caja);
 return observer;
}
function graficar(caja){
 const {lista,escala,oculta,series=[]}=caja.serie,svg=caja.querySelector('svg');
 const W=caja.clientWidth,H=caja.clientHeight,n=lista.length;
 if(W<80||!n)return;
 const izq=30,der=W-29,base=H-31,alto=base-18;
 const max=Math.max(1,...lista.map(v=>Math.max(oculta==='e'?0:v.e,oculta==='w'?0:v.w,...series.map(ln=>v[ln.llave]))));
 const canal=caja.serie.estadisticas;
 let paso,divs,techo;
 if(canal){
   // Escala lineal desde cero. Conservar el margen superior de Evolución sin recortar máximos.
   const unidad=Math.max(1,10**Math.floor(Math.log10(max/6)));
   paso=unidad*[1,2,5,10].find(x=>x*unidad>=max/6);
   divs=Math.max(2,Math.ceil((max-Math.min(.06*max,.28*paso))/paso));
   techo=Math.max(max*1.08,divs*paso);
 }else{
   paso=[1,2,3,4,5,10,15,20,25,50,100].find(v=>v>=max/4)||Math.ceil(max/4);
   divs=Math.max(2,Math.ceil(max/paso));
   techo=divs*paso;
 }
 const toY=v=>base-v*alto/techo,toX=i=>n===1?(izq+der)/2:izq+i*(der-izq)/(n-1);
 const txt=(x,y,v,align='middle')=>`<text x="${x}" y="${y}" text-anchor="${align}">${v}</text>`;
 const linea=(x,y,x2,y2)=>`<path d="M${x} ${y}L${x2} ${y2}" stroke="rgba(255,255,255,${canal ? .05 : .065})" />`;
 const salto=Math.max(1,Math.ceil((n-1)*(escala==='Mes'?78:59)/(der-izq)));
 let html=canal?`<defs><linearGradient id="paRelleno" gradientUnits="userSpaceOnUse" x1="0" y1="${base-alto}" x2="0" y2="${base}"><stop stop-color="#7aaeff" stop-opacity=".72"/><stop offset=".45" stop-color="#7aaeff" stop-opacity=".34"/><stop offset="1" stop-color="#7aaeff" stop-opacity="0"/></linearGradient></defs>`
  :`<defs><linearGradient id="paRelleno" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#7aaeff" stop-opacity=".32"/><stop offset="1" stop-color="#7aaeff" stop-opacity="0"/></linearGradient></defs>`;
 for(let k=0;k<=divs;k++){
  const y=toY(k*paso);html+=linea(izq,y,der,y)+txt(izq-12,y+4,k*paso,'end')
 }
 // En Mi canal, repartir los rótulos entre el primer y el último punto sin juntarlos.
 if(caja.serie.extremos&&n>1){
   const intervalos=Math.max(1,Math.floor((n-1)/salto));
   for(let j=0;j<=intervalos;j++){
     const i=Math.round(j*(n-1)/intervalos);
     html+=txt(toX(i),H-6,lista[i].rotulo);
   }
 }else{
   for(let i=0;i<n;i+=salto)html+=txt(toX(i),H-6,lista[i].rotulo);
 }
 

 // No interpolar un único intervalo con actividad hacia sus vecinos sin datos.
 if(caja.serie.unica){
   const x=toX(lista.findIndex(v=>v.e||v.w));
   html+=`<line class="cv-guia" x1="${x}" x2="${x}" y1="${base-alto}" y2="${base}" stroke="#ffffff54" stroke-dasharray="4 4"/>`;
 }
 // Interpolación cúbica monótona en intervalos equidistantes. Las pendientes
 // se expresan en píxeles por intervalo. En extremos locales y mesetas valen cero.
 function pendientes(ys){
   const delta=ys.slice(1).map((y,i)=>y-ys[i]);
   const m=ys.map((_,i)=>{
     if(!i)return delta[0]||0;
     if(i===ys.length-1)return delta[i-1];
     const a=delta[i-1],b=delta[i];
     return a*b>0?(a+b)/2:0;
   });
   delta.forEach((d,i)=>{
     if(!d){m[i]=m[i+1]=0;return}
     const norma=Math.hypot(m[i]/d,m[i+1]/d);
     if(norma>3){const factor=3/norma;m[i]*=factor;m[i+1]*=factor}
   });
   return m;
 }
 // Cada tramo queda acotado entre dos mediciones consecutivas, incluso cuando una es cero.
 for(const k of ['e',...series.map(x=>x.llave),'w']){
  if(oculta===k)continue;
  const ln=series.find(x=>x.llave===k),azul=k==='e',color=ln?ln.color:azul?'#7aaeff':'#e8c96a';
  let d=`M${toX(0)} ${toY(lista[0][k])}`,encimadas='';
  if(!caja.serie.unica){
  const ys=lista.map(v=>toY(v[k])),m=canal?pendientes(ys):null;
  for(let j=1;j<n;j++){
   const x1=toX(j-1),x2=toX(j),avance=(x2-x1)*(canal?1/3:.34);
   const segmento=canal
     ?` C${x1+avance} ${ys[j-1]+m[j-1]/3},${x2-avance} ${ys[j]-m[j]/3},${x2} ${ys[j]}`
     :` C${x1+avance} ${ys[j-1]},${x2-avance} ${ys[j]},${x2} ${ys[j]}`;
   d+=segmento;
   if(azul&&!oculta&&lista[j].e===lista[j].w&&lista[j-1].e===lista[j-1].w&&(lista[j].e||lista[j-1].e))encimadas+='M'+x1+' '+ys[j-1]+segmento;
  }
  if(azul&&n>1)html+=`<path d="${d} L${der} ${base} L${izq} ${base} Z" fill="url(#paRelleno)"/>`;
  if(encimadas)html+=`<path d="${encimadas}" stroke="#7aaeff" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  html+=`<path d="${d}" stroke="${color}" stroke-width="${ln?1.4:azul?2:1.6}" stroke-dasharray="${ln?.trazo||'none'}" fill="none" stroke-linecap="round"/>`;
  }
  lista.forEach((v,i)=>{
   if(!v[k]&&n!==1)return;
   const junto=v.e===v.w&&!oculta;
   const r=ln?2:azul?(junto?5.6:3.9):3.4;

   if(caja.serie.unica&&!ln){
     const x=toX(i);
     const lado=x>(izq+der)/2?-1:1;
     const texto=v[k]+' '+(azul?(v[k]===1?'ingreso':'ingresos'):(v[k]===1?'consulta':'consultas'));
     const y=toY(v[k])+(Math.abs(toY(v.e)-toY(v.w))<21&&!oculta?(azul?-7:13):4);
     html+=`<text x="${x+lado*12}" y="${y}" style="fill:${color};font-weight:550;font-size:12px" text-anchor="${lado>0?'start':'end'}">${texto}</text>`;
   }
   html+=`<circle cx="${toX(i)}" cy="${toY(v[k])}" r="${r}" fill="${junto&&azul?color:'#161a1f'}" stroke="${color}" stroke-width="2"/>`
  });
 }
 html+=`<line class="cursorDia" y1="8" y2="${base}" stroke="#ffffff5c" stroke-dasharray="4 4" visibility="hidden"/>`;
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=html;
 const tip=caja.querySelector('.lectura'),regla=caja.querySelector('.cursorDia');
 let actual=lista.findIndex(v=>v.e+v.w===Math.max(...lista.map(z=>z.e+z.w)));
 const cerrar=()=>{tip.hidden=true;regla.setAttribute('visibility','hidden')};
 const mostrar=i=>{
  actual=Math.max(0,Math.min(n-1,i));const v=lista[actual],x=toX(actual);
  regla.setAttribute('x1',x);regla.setAttribute('x2',x);regla.setAttribute('visibility','visible');
  if(canal){
    tip.innerHTML=`<strong>${v.fecha}</strong><div>${lectura(v)}</div><div class="vias">${desglose(v)}</div><div class="cmp-lecturas">${series.map(l=>`<span style="--trazo:${l.color}">${esc(l.nombre)}<b>${v[l.llave]}</b></span>`).join('')}</div>`;
    tip.scrollTop=0;tip.hidden=false;tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,x>W*.55?x-tip.offsetWidth:x))+'px'
  }else{
    tip.innerHTML=`<strong>${v.fecha}</strong><div>${lectura(v)}</div><div class="vias">${desglose(v)}</div>${series.map(l=>`<div>${esc(l.nombre)} · ${v[l.llave]}</div>`).join('')}`;
    tip.hidden=false;tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,x>W*.55?x-tip.offsetWidth-10:x+10))+'px'
  }
 };
 caja.onpointerleave=cerrar;caja.onblur=cerrar;caja.onfocus=()=>{if(!caja.matches(':focus-visible'))return;mostrar(actual)};
 caja.onpointermove=caja.onpointerdown=e=>(!canal||!tip.contains(e.target))&&mostrar(n===1?0:Math.round((e.clientX-caja.getBoundingClientRect().left-izq)/(der-izq)*(n-1)));
 caja.onkeydown=e=>{if(canal&&!tip.hidden&&tip.scrollHeight>tip.clientHeight&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();tip.scrollBy(0,e.key==='ArrowDown'?60:-60);return}if(e.key==='Escape')cerrar();if(['ArrowRight','ArrowLeft','End','Home'].includes(e.key)){e.preventDefault();mostrar(e.key==='Home'?0:e.key==='End'?n-1:actual+(e.key==='ArrowLeft'?-1:1))}};
}

export function control(action,id,label,cl='btn',titulo='',attrs=''){
 return btn('',label,cl,titulo,attrs).replace('data-pd=""','data-action="'+action+'" data-id="'+esc(id)+'"');
}
const cohortList=p=>p.filas.map(r=>r.day.slice(0,7)).filter(Boolean).sort();
const nombreMes=new Intl.DateTimeFormat('es-AR',{month:'long',year:'numeric',timeZone:'UTC'});
function monthBars(p){
 const dates=cohortList(p),counts=new Map();
 for(const m of dates)counts.set(m,(counts.get(m)||0)+1);
 const single=dates.length<=12;
 let marks='',tip='',title=[];
 for(const [m,n] of counts){
  const label=nombreMes.format(new Date(m+'-01T00:00:00Z'));
  const color=colorCohorteMes(m);
  title.push(label+' ('+n+')');
  marks+=('<i style="--part:'+(single?1:n)+';background:'+color+'"></i>').repeat(single?n:1);
  tip+='<div><i style="background:'+color+'"></i>'+label+'<strong>'+n+'</strong></div>';
 }
 const html=marks?'<span class="vol'+(single?' single':'')+'" style="--len:'+Math.min(84,Math.max(8,dates.length*7))+'px" aria-hidden="true">'+marks+'</span>':'';
 return {html,tip,title:title.join(', ')};
}
export function activarResumenMes(root){
 const tip=document.createElement('div');
 tip.id='resumenMes';tip.hidden=true;tip.setAttribute('aria-hidden','true');root.append(tip);
 const ocultar=()=>{tip.hidden=true;};
 for(const b of root.querySelectorAll('.volume')){
  const plantilla=b.nextElementSibling;
  if(!plantilla?.matches('template.pd-meses'))continue;
  b.removeAttribute('title');
  const mostrar=()=>{
   if(!matchMedia('(min-width:771px)').matches)return;
   tip.replaceChildren(plantilla.content.cloneNode(true));tip.hidden=false;
   const a=b.getBoundingClientRect();
   tip.style.left=Math.max(12,Math.min(innerWidth-tip.offsetWidth-12,a.x+(a.width-tip.offsetWidth)/2))+'px';
   tip.style.top=(a.y>=tip.offsetHeight+6?a.y-4-tip.offsetHeight:a.bottom+4)+'px';
  };
  b.onpointerenter=mostrar;b.onpointerleave=b.onblur=ocultar;
  b.onfocus=()=>{if(b.matches(':focus-visible'))mostrar();};
  b.onkeydown=e=>{if(e.key==='Escape')ocultar();};
 }
}
const alcance='Tu QR y enlace también pueden generar consultas por otros inmuebles.';
function legendFor(list){
 const years=new Map();
 for(const key of [...new Set(list.flatMap(cohortList))].sort()){
  let y=key.slice(0,4);if(!years.has(y))years.set(y,[]);
  years.get(y).push('<span><i style="background:'+colorCohorteMes(key)+'"></i>'+months[Number(key.slice(5))-1].replace(/^./,c=>c.toUpperCase())+'</span>')
 }
 const leyenda=[...years].map(([y,v])=>'<span class="year">'+y+'</span>'+v.join('')).join('');
 const compacta=[...years].map(([y,v])=>'<div class="sp-par-mes"><span class="year">'+y+'</span>'+v[0]+'</div>'+v.slice(1).join('')).join('');
 return '<div class="sp-lectura">'+(leyenda?'<details class="claveMes" open><summary>Meses de ingreso '+icon('down')+'</summary><div class="legend">'+compacta+'</div></details><div class="legend"><span>Mes de ingreso de las consultas</span>'+leyenda+'</div>':'')+
  '<span class="sp-corte" title="Actividad desde el inicio hasta el '+date(hoyAR())+'">'+icon('calendar')+'<span>Acumulado al '+date(hoyAR())+'</span></span></div>'+(leyenda?'<div class="alcance">'+alcance+'</div>':'');
}
export function firmaCartera(nombre,logo,seccion=''){
 if(!nombre&&!logo&&!seccion)return '';
 return '<div class="sp-firma'+(seccion?'':' sp-compacta')+'">'+(logo?'<span class="sp-placa" data-marca="'+esc(nombre)+'"><img alt="" src="'+esc(logo)+'"></span>':'')+
  '<div class="sp-titular">'+(nombre?'<b dir="auto">'+esc(nombre)+'</b>':'')+(seccion?'<h1 class="sp-seccion">'+esc(seccion)+'</h1>':'')+'</div></div>';
}
export function compartir(p,grande=false){
 const r=p.punto;
 if(!r?.compartir)return '<span class="issue">'+(p.conflicto?'Sur debe revisar la asignación':'Sin enlace directo')+'</span>';
 const copiar=control(!grande&&p.lotes?'copiar_desarrollo':'copiar_punto',r.id,
  icon('link')+'<span data-pd-copy>'+(grande?'Copiar enlace':'<span class="wide">Copiar enlace</span><span class="short">Enlace</span>')+'</span>',
  'btn copy'+(grande?' primary':''),'Copiar enlace de '+p.name);
 return copiar+control('bajar_punto',r.id,icon('qr')+(grande?'Descargar QR':'QR<span class="wide">'+icon('download')+'</span>'),
  'btn qr','Descargar QR de '+p.name,grande?'disabled':'');
}

function row(p,s){
 const d=!!p.lotes,accion=d?'desarrollo_open':'property_open',id=d?p.key:p.id;
 const abrir=(tab,label,cl,title)=>control(accion,id,label,cl,title,'data-pd-tab="'+tab+'"');
 const disponible=p.punto?.compartir;
 const n=d?p.lotes.length:p.totales?.clientes;
 const rotulo=d?num(n,'lote disponible','lotes disponibles'):p.rotulo;
 const asunto=esc(p.name)+(p.canal?'<small>'+esc(p.canal)+'</small>':'');
 const foto=!d&&Array.isArray(p.imagenes)&&p.imagenes.find(v=>typeof v==='string'&&/^https:\/\//.test(v));
 const imagen=foto?'<img loading="lazy" class="thumb" alt="" src="'+esc(foto)+'">':'<span class="parcel">'+icon(d?'lots':'home')+'</span>';
 const matching=p.buscaLote?p.lotes.filter(l=>buscaUnidad(p.terminos+' '+l.etiqueta,s.q)):[];
 const match=matching.length===1?matching[0].etiqueta:num(matching.length,'lote coincidente','lotes coincidentes');
 const nombre=imagen+'<span><b>'+asunto+'</b><small>'+(!d?'<span class="money">'+esc(p.price)+'</span>':'')+
  '<span class="zone">'+esc(p.ciudad||'Sin zona informada')+'</span>'+(matching.length?'<span class="match4">'+esc(match)+'</span>':'')+'</small></span>';
 const bars=monthBars(p);
 const pdf=!d||disponible?control('pdf_cartera',d?'desarrollo-'+p.punto.id:p.id,icon('file')+'PDF','btn pdfAccion','PDF de '+p.name):'';
 const extras=!d&&p.totales?[p.totales.provisionales?num(p.totales.provisionales,'provisional','provisionales'):'',p.totales.sin_correo?p.totales.sin_correo+' sin correo':''].filter(Boolean).join(' · '):'';
 const cantidad=n==null?'<small>Verificar total</small>':n+'<span class="m-only">'+(d?(n===1?'lote disponible':'lotes disponibles'):n===1?'cliente':'clientes')+'</span>'+(extras?'<small>'+extras+'</small>':'');
 const prefijo=d?'data-asignacion-desarrollo data-proyecto-id="'+esc(p.proyecto_id)+'"':'data-asignacion-propiedad';
 const flujo=disponible?abrir('activity','<span class="m-only">Por tu QR y enlace</span><span class="route"><b>'+p.entries+'</b>'+(p.entries===1?'entrada':'entradas')+'</span><span class="route"><b>'+p.via+'</b>'+(p.via===1?'consulta':'consultas')+'</span>','flow',num(p.entries,'entrada')+' y '+num(p.via,'consulta')+' por el QR y el enlace de '+p.name):'<span class="flow sinCodigo">'+(p.conflicto?'Código en revisión':'Sin código disponible')+'</span>';
 return '<article class="row grid" '+prefijo+' data-pd-row>'+
  abrir(p.buscaLote?'lots':'activity',nombre,'name','Ver ficha de '+p.name)+
  '<span class="contextoMovil">'+(d?'Sobre el desarrollo':'Sobre la propiedad')+'</span>'+
  abrir(d?'lots':'cases',cantidad,'metric amount',rotulo+' en '+p.name)+
  abrir('cases','<strong>'+p.count+'</strong>'+bars.html+'<span class="m-only">'+(p.count===1?'consulta':'consultas')+'</span>','metric volume',num(p.count,'consulta')+' sobre '+p.name+(bars.title?'. '+bars.title:''))+
  (bars.tip?'<template class="pd-meses">'+bars.tip+'</template>':'')+
  flujo+'<div class="actions">'+(disponible?'<canvas hidden id="paRapido-'+esc(p.punto.id)+'"></canvas>':'')+
  compartir(p)+pdf+abrir(p.buscaLote?'lots':'activity',icon('right'),'chev','Abrir '+p.name)+'</div></article>';
}
function section(list,k,s){
 const size=k?10:(s.expanded||s.tipo==='Desarrollo'||s.q||s.ciudad?Math.max(3,list.length):3),from=k?Math.min(s.page,Math.max(0,Math.ceil(list.length/size)-1))*size:0, current=list.slice(from,from+size);
 if(!list.length)return '';
 const next=from+current.length;
 const titulo=k?'Propiedades':'Desarrollos',largo=current.length>5?' long':'';
 const expandir=!k&&list.length>3&&s.tipo!=='Desarrollo'&&!s.q&&!s.ciudad?
   btn('unfold',(s.expanded?'Ver solo 3':'Ver los '+list.length)+' '+icon('down'),'under','','aria-expanded="'+s.expanded+'"'):'';
 const pager=top=>k&&list.length>size?'<div class="pager">'+
   btn('prev:'+k,icon('left')+'Anterior','btn','Página anterior de propiedades',from?'':'disabled')+
   '<span>'+(top?(s.page+1)+' / '+Math.ceil(list.length/size):(from+1)+'–'+next+' de '+list.length)+'</span>'+
   btn('next:'+k,'Siguiente'+icon('right'),'btn','Página siguiente de propiedades',next<list.length?'':'disabled')+'</div>':'';
 const ayuda=btn('meaning:'+k,icon('info'),'info','Cómo se cuentan las consultas de '+titulo.toLowerCase(),'aria-describedby="alcance-'+k+'"');
 return '<section id="pd-group-'+k+'" class="group '+(k?'prop':'dev')+largo+'"><div class="gh grid">'+
  '<div class="hbox"><h2>'+titulo+'<small>'+list.length+'</small></h2>'+expandir+pager(true)+'</div>'+
  '<div class="context"><b>Sobre '+(k?'la propiedad':'el desarrollo')+'</b><div><span>'+(k?'Clientes':'Lotes disponibles')+'</span><span>Consultas</span></div></div>'+
  '<div class="source4"><b>Por tu QR y enlace</b><div><span>Entradas</span><span>Consultas</span></div>'+ayuda+
  '<span id="alcance-'+k+'" role="tooltip" class="neo-aclaracion">'+alcance+'</span></div>'+
  '<div class="tools4">Compartir</div></div><div class="panel">'+current.map(p=>row(p,s)).join('')+'</div>'+pager(false)+'</section>';
}
export function listadoCartera(todos,s,nombre,opciones,coincide,logo=''){
 const filtros='<div class="filters"><label class="search">'+icon('search')+'<input type="search" data-property-search aria-label="Buscar inmueble, zona o lote" placeholder="Buscar inmueble, zona o lote" value="'+esc(s.q)+'"></label>'+
 ['tipo','ciudad'].map(k=>'<label class="sel"><select data-pd-field="'+k+'" aria-label="'+(k==='tipo'?'Tipo':'Zona')+'"><option value="">'+(k==='tipo'?'Todos los tipos':'Todas las zonas')+'</option>'+opciones(todos,k,s[k])+(k==='ciudad'&&todos.some(x=>!x.ciudad)?'<option value="?" '+(s.ciudad==='?'?'selected':'')+'>Sin zona informada</option>':'')+'</select>'+icon('down')+'</label>').join('')+
 sel('sort','Ordenar por',[['orden','Ordenar por'],['count','Más consultas'],['entries','Más entradas'],['via','Más consultas por QR y enlace'],['name','Nombre']],s.sort)+'</div>';
 const list=todos.filter(p=>{
   if(s.ciudad==='?'&&p.ciudad)return false;
   if(!coincide(p,{...s,ciudad:s.ciudad==='?'?'':s.ciudad,q:''}))return false;
   if(!s.q||buscaUnidad(p.terminos,s.q))return true;
   p.buscaLote=p.lotes?.some(l=>buscaUnidad(p.terminos+' '+l.etiqueta,s.q));
   return p.buscaLote;
 });
 if(s.sort!=='orden')list.sort((a,b)=>s.sort==='name'?a.name.localeCompare(b.name,'es'):b[s.sort]-a[s.sort]);
 s.page=Math.min(s.page,Math.max(0,Math.ceil(list.filter(x=>!x.lotes).length/10)-1));
 const active=s.ciudad||s.tipo||s.q||s.sort!=='orden';
 return '<div class="pd"><header class="spread hdr">'+firmaCartera(nombre,logo,'Propiedades y desarrollos')+'</header>'+filtros+legendFor(list)+
 (active?'<div class="spread filtering"><span class="muted" role="status">'+num(list.length,'resultado')+'</span>'+btn('clear','Limpiar filtros','under')+'</div>':'')+
 (list.length?section(list.filter(p=>p.lotes),0,s)+section(list.filter(p=>!p.lotes),1,s):'<div class="empty panel">'+(todos.length?'No se encontraron asignaciones con esos filtros.':'Todavía no hay asignaciones.')+'</div>')+'</div>';
}

export function filaCartera(c,web,nombre,unidad,estado){
 const tiempo=marcaAR(web?c.fecha||c.created_at:c.created_at);
 const etapa=web?c.estado:c.estado==='aprobada'?c.estado_crm:c.estado;
 const color=CRM[etapa]?.color||CAMINO[etapa==='enviada'?1:0].color;
 return {id:c.id,nombre,day:tiempo.slice(0,10),tiempo,web,unidad,estado,color,lote:c.lote_id};
}
function historyStrip(rows,s){
 const buckets=[...new Set([...rows.map(r=>r.day.slice(0,7)),s.cohort].filter(Boolean))].sort();
 if(!buckets.length)return '';
 return '<div class="cohorts">'+btn('cohort:all','Todo el historial','month','','aria-pressed="'+!s.cohort+'"')+buckets.map(m=>btn('cohort:'+m,'<i style="background:'+colorCohorteMes(m)+'"></i>'+months[Number(m.slice(5))-1]+' '+m.slice(0,4)+' ('+rows.filter(r=>r.day.startsWith(m)).length+')','month','','aria-pressed="'+(s.cohort===m)+'"')).join('')+'</div>';
}

// Una misma selección por consulta, sin fusionar las de una persona ni cruzar orígenes.
export function seleccionConsultas(p,s){
 const filas=p.filas.filter(r=>!s.source||r.web===(s.source==='web'));
 const elegidas=filas.filter(r=>!s.cohort||r.day.startsWith(s.cohort));
 const manual=new Set(),web=new Set();
 for(const r of elegidas)(r.web?web:manual).add(r.id);
 return {filas,elegidas,casos:p.casos.filter(c=>manual.has(c.id)),digitales:p.digitales.filter(c=>web.has(c.id))};
}

export function consultasFicha(p,s,{filas,elegidas}=seleccionConsultas(p,s)){
 const total=s.cohort||s.source?elegidas.length+' de '+num(p.filas.length,'consulta'):p.lotes?num(p.count,'consulta'):p.rotulo;
 const cabecera='<div class="spread subtools"><div><h3>'+esc(total)+'</h3><small>Desde el inicio · '+num(p.casos.length,'carga manual','cargas manuales')+' y '+num(p.digitales.length,'consulta digital','consultas digitales')+'</small></div>'+
 sel('source','Origen',[['','Todos los orígenes'],['manual','Cargas manuales'],['web','Consultas digitales']],s.source)+'</div>';
 return cabecera+historyStrip(filas,s)+'<div class="panel">'+(elegidas.map(r=>
   '<div class="record"><span><b>'+esc(r.nombre||'Sin nombre')+'</b><small class="arrival"><i style="background:'+colorCohorteMes(r.day.slice(0,7))+'"></i>'+(r.day?date(r.day):'Sin fecha')+'</small></span>'+
   '<span>'+esc(r.unidad||p.name)+'<small class="origin">'+(r.web?'Digital':'Carga manual')+'</small></span>'+
   '<span class="phase" style="--state:'+r.color+'">'+esc(r.estado)+'</span>'+
   (r.web&&!(p.canal_id&&p.digitales.some(q=>q.id===r.id&&q.canal_id===p.canal_id&&q.origen==='web'&&q.canal_ref))?
    '<span class="origin">La atiende Sur</span>':control(r.web?'consulta_web_leads':'consulta_leads',r.id,'Ver en Leads '+icon('right')))+
   '</div>').join('')||'<p class="empty">Sin consultas en esta selección.</p>')+'</div>';
}
export function listaUnidades(p,s){
 const rows=p.lotes;
 return '<div class="spread subtools"><label class="search">'+icon('search')+'<input type="search" data-pd-field="lotQ" placeholder="Manzana o lote" aria-label="Manzana o lote" value="'+esc(s.lotQ)+'"></label><span class="hint">Numeración comercial. Cada lote usa el código del desarrollo.</span></div>'+
 '<div class="panel">'+(rows.map(l=>{
  const n=p.filas.filter(r=>r.lote===l.id).length;
  return control('ver_unidad',l.id,'<b>'+esc(l.etiqueta)+'</b><span data-superficie></span><span data-importe></span><small data-disponibilidad>Verificar disponibilidad</small><span class="chevron">'+icon('right')+'</span>','unit','','data-consultas="'+n+'"');
 }).join(''))+'<p class="empty" data-sin-unidades hidden>No hay lotes disponibles que coincidan.</p></div>';
}

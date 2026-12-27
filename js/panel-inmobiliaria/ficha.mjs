import {planProyecto} from '../financiacion-proyecto.mjs';
// Detalle de una asignación. La difusión y los documentos siguen a cargo del panel.
import {buscaUnidad,control,icon as simbolo,recursoPublicado} from './propiedades.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const fmt=n=>Number(n).toLocaleString('es-AR');
const cant=(n,t,p=t+'s')=>fmt(n)+' '+(Number(n)===1?t:p);
const titulo=s=>String(s||'').replaceAll('_',' ').trim().replace(/\S+/g,t=>t[0].toUpperCase()+t.slice(1).toLowerCase());
const nombrePublico=s=>s===s?.toUpperCase()?titulo(s).replace(/ (En|De|Del|La|Y) /g,t=>t.toLowerCase()):s;
const unir=values=>values.filter(Boolean).join(' · ');
const tag=(s,cl='')=>s?'<p class="'+cl+'">'+esc(s)+'</p>':'';
const nuevo=' target="_blank" rel="noopener noreferrer"';
const symbols={
garden:'M12 21v-7m-6 2a5 5 0 0 1-1-9 7 7 0 0 1 14 0 5 5 0 0 1-2 9H6zm3-6 3 3 4-4',
mountain:'M2 19l8-14 5 8 3-5 5 11H2zm5-9 3 2 3-2',
car:'M4 10l2-5h12l2 5M3 11l2-1h14l2 1v6H3zM5 17v2m14-2v2M6 14h2m8 0h2',
box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M8 4l9 5',
heat:'M6 20c-5-6 5-9 0-16m6 16c-5-6 5-9 0-16m6 16c-5-6 5-9 0-16',
kitchen:'M3 4h18v16H3zM3 9h18M7 6.5h.1m4 0h.1m4 0h.1M7 12h10v5H7z',

share:'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
calc:'M6 2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2V4q0-2 2-2M8 6h8M8 11h.1M12 11h.1M16 11h.1M8 15h.1M12 15h.1M16 15v3M8 18h.1M12 18h.1',
insta:'M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0M17.2 6.8h.12',
users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 3.5a4 4 0 0 1 0 7m5 10.5v-2a4 4 0 0 0-3-3.8',
home:'M3 10l9-7 9 7v10H3zM9 20v-8h6v8',
chart:'M3 3v18h18M8 16v-4m5 4V6m5 10V9',calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 14h1m5 0h1m-7 3h1',
chat:'M3 21V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H7z',
pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
photo:'M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 4M16 8h.25',file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h5',
back:'M20 12H4m7-7-7 7 7 7',arrow:'M4 12h16m-7-7 7 7-7 7',right:'m9 6 6 6-6 6',check:'m4.5 12 5 5 10-11',
search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',close:'M5 5l14 14M5 19 19 5',external:'M7 17 17 7M7 7h10v10',
globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2a17 17 0 0 0 0 20M12 2a17 17 0 0 1 0 20',
orbit:'M8 8C-3 9-1 18 12 18s15-9 4-10m-7 7 3 3-3 3M15 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
expand:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',download:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
chain:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',plus:'M6 12h12m-6-6v12',minus:'M6 12h12'
};

symbols.edit='M16 4l4 4m-2-6 4 4L8 20l-6 2 2-6Z';
const icon=k=>symbols[k]?'<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+symbols[k]+'"/></svg>':simbolo(k).replace('<svg ','<svg class="icon" ');
const btn=(key,ico,text)=>'<button type="button" class="button" data-ficha="'+key+'" id="'+key+'">'+icon(ico)+text+'</button>';
const nombreTipo=p=>({casa:'la casa',galpon:'el galpón',galpón:'el galpón',departamento:'el departamento',local:'el local',terreno:'el terreno',chacra:'la chacra'}[String(p.tipo).toLowerCase()]||'la propiedad');
const via=c=>['qr','link'].includes(c?.canal_via)?c.canal_via:'digital';
const origenes={manual:'Carga manual',qr:'QR',link:'Enlace',digital:'Digital'};
const rotuloCotizar=nombre=>'Cotizar '+nombre.replace(/^Lote\b/i,'lote');
function loteTexto(s){
 const m=String(s||'').match(/Manzana\s+(.+?)\s*[·,–-]?\s*Lote\s+(.+)/i);
 return m?['Lote '+m[2],'Manzana '+m[1]]:[s||'Lote sin identificar',''];
}
export function gruposFicha(p){
 const g=new Map(),asignados=new Map((p.lotes||[]).map(l=>[l.id,l]));
 const medios=new Map(p.digitales.map(c=>[c.id,via(c)]));
 if(!p.lotes)for(const key of ['manual','qr','link'])g.set(key,{key,nombre:origenes[key],filas:[]});
 for(const row of p.filas){
  const key=p.lotes?row.lote||'general':row.web?medios.get(row.id)||'digital':'manual';
  if(!g.has(key)){
   const ref=asignados.get(key),[nombre,mz]=loteTexto(ref?.etiqueta||row.unidad);
   g.set(key,{key,nombre:!p.lotes?origenes[key]:row.lote?nombre:'Consulta general',
    detalle:!row.lote?'Sin lote elegido':unir([mz,!ref&&nombre!=='Lote fuera de la oferta'?'Ya no figura entre los disponibles':'']),filas:[]});
  }
  g.get(key).filas.push(row);
 }
 return p.lotes?[...g.values()].sort((a,b)=>Number(a.key==='general')-Number(b.key==='general')||b.filas.length-a.filas.length||a.nombre.localeCompare(b.nombre,'es',{numeric:true})):[...g.values()];
}
function demanda(p,groups){
 const filas=groups.map((g,i)=>{
  const n=g.filas.length;
  const content=p.lotes?'<span class="case-id"><b>'+esc(g.nombre)+'</b><span>'+esc(g.detalle)+'</span></span><span class="scale" aria-hidden="true"><i style="width:'+100*n/Math.max(1,p.count)+'%"></i></span><span class="case-count"><b>'+n+'</b> '+(n===1?'consulta':'consultas')+'</span>':
   icon(g.key==='qr'?'qr':g.key==='manual'?'edit':'chain')+g.nombre+'<b>'+n+'</b>';
  return '<button type="button" data-grupo="'+i+'" class="'+(p.lotes?'demand-row':'origen')+'" '+(!n?'disabled':'')+'>'+content+icon('right')+'</button>';
 }).join('');
 const extra=!p.lotes&&p.totales?' de '+esc(p.rotulo.split(' · ').slice(0,-1).join(' · ')):' en total';
 return `<section id="lista" class="neo-group" aria-labelledby="casesHead">
 <div class="sectionLead"><div class="summary-title"><h2 id="casesHead">Consultas por ${p.lotes?'lote':nombreTipo(p)}</h2><span class="totalCases"><strong>${p.count}</strong>${extra}</span></div>
 ${btn('allCases','arrow','Ver todas')}</div>
 <div id="${p.lotes?'demand':'origins'}" class="${p.lotes?'demand':''}">${filas||tag('Todavía no hay consultas.')}</div></section>`;
}
export function fichaVenta(p,canal,extra,alternativa){
 const d=!!p.lotes,r=p.punto,ref=d?'desarrollo-'+r?.id:p.id;
 const loc=titulo(p.ciudad)||'Ubicación';
 const pdf=d&&!r?'':control('herramienta','pdf:'+ref,icon('file')+(d?'PDF del desarrollo':'Ficha PDF'),'button');
 const web=d?'/'+encodeURIComponent(p.slug):'/propiedad.html?id='+encodeURIComponent(p.propiedad_id);
 const qr=r?.compartir?`<div class="stamp"><button type="button" data-ficha="share" id="code" aria-label="Ampliar QR de ${esc(canal)}"><canvas id="paFichaQR" role="img" width="144" height="144" aria-label="QR de ${esc(p.name)}"></canvas></button></div>
 <div class="share-now">${btn('share','share','Compartir')}${control('copiar_punto',r.id,icon('chain')+'<span data-pd-copy>Copiar enlace</span>','button copy','','id="copy"')}${control('bajar_punto',r.id,icon('download')+'Descargar QR','button qr','','id="qr" disabled')}</div>`:alternativa;
 return `<div class="neo-ficha ${d?'desarrollo':'individual'}">
  <header id="propiedad" class="head pair">
  <div><h1>${esc(nombrePublico(p.name))}${extra}</h1>
  <p class="address flex"><a href="#ubicacion">${icon('pin')}<span data-localidad>${esc(loc)}</span></a>
   ${!d||p.slug?'<a id="visitWeb" href="'+esc(web)+'"'+nuevo+'>'+icon('globe')+'Ver en web</a>':''}
   <a id="walk" hidden${nuevo}>${icon('orbit')}<span>Visor 360°</span></a></p></div>
  <div class="tools flex">${pdf}${r?.compartir?control(d?'cotizar_lote':'cotizar_casa',d?'':ref,icon('calc')+'<span>'+(d?'Cotizar lote':'Cotizar propiedad')+'</span>','button gold','','id="quote"'):''}</div></header>
  <div id="promotion" data-punto="${esc(r?.id)}" data-pd-share>${qr}
   <div class="media-now">${!d||r?control('herramienta','material:'+ref,icon('photo')+'Fotos y material','button'):''}
    ${r?.compartir?btn('instagram','insta','Para Instagram'):''}</div>
  </div><p data-estado-material role="status"></p>
  <section id="conditions" aria-label="Información comercial">${d?tag('Consultando disponibilidad…'):casaDatos(p)}</section>
  ${d?'<section id="lotes" aria-label="Plano cenital y selector de lotes"><div class="approved-selector-host" data-skin="vidrio" id="picker"></div></section>':'<section id="vivienda" class="casa" aria-label="Fotos y comodidades">'+casaFotos(p)+'</section>'}
  ${demanda(p,gruposFicha(p))}
  <section class="neo-group" id="ubicacion"><div class="block-bar"><h2>Ubicación</h2>
  <a href="${d?'#lotes':'#propiedad'}" class="link">Volver ${d?'al plano':'a la ficha'} ↑</a></div>
  <div class="about-grid"><div class="where"><h3>${esc(nombrePublico(p.name))}</h3><p>${esc(loc)}</p></div></div></section>
 </div>`;
}
const servicios={agua_corriente:'Agua corriente',agua_potable:'Agua potable',agua_vertiente:'Agua de vertiente o pozo',gas_natural:'Gas natural',electricidad:'Electricidad',luz_electrica:'Electricidad',wifi:'Wifi',cloaca:'Red cloacal',pavimento:'Pavimento'};
const ventajas={jardin:['Jardín','garden'],vista_montana:['Vista a la montaña','mountain'],cochera:['Cochera','car'],cocina_equipada:['Cocina equipada','kitchen'],baulera:['Baulera','box'],calefaccion:['Calefacción','heat'],apto_mascotas:['Apto mascotas','check'],aire:['Aire acondicionado','check']};
const lista=v=>Array.isArray(v)?[...new Set(v.filter(s=>typeof s==='string'&&s.trim()))]:[];
const fotos=p=>lista(p.imagenes).map(x=>recursoPublicado(x)).filter(Boolean);
function columna(cl,titulo,valor,mas='',destacar=true){
 return '<div class="'+cl+'"><h2>'+titulo+'</h2>'+tag(valor||'A consultar',valor&&destacar?'metric':'')+tag(mas)+'</div>';
}
function casaDatos(p){
 const alquiler=['alquiler','temporario','alquiler_temporario'].includes(p.operacion);
 const areas=[p.superficie_total>0&&fmt(p.superficie_total)+' m² de terreno',p.superficie_cubierta>0&&fmt(p.superficie_cubierta)+' m² cubiertos'].filter(Boolean);
 const hab=[p.dormitorios!=null&&(Number(p.dormitorios)===0&&p.tipo==='departamento'?'Monoambiente':cant(p.dormitorios,'dormitorio')),p.banos!=null&&cant(p.banos,'baño')].filter(Boolean);
 const amen=lista(p.amenidades),redes=[...new Set(Object.keys(servicios).filter(k=>amen.includes(k)).map(k=>servicios[k]))];
 const linea=arr=>new Intl.ListFormat('es-AR',{type:'conjunction'}).format(arr.map((s,i)=>i?s.toLowerCase():s));
 return columna('sale-top',alquiler?'Alquiler':p.operacion==='venta'?'Precio de venta':'Precio',p.price,alquiler?titulo(p.tipo):p.financiacion===false?'Sin financiación':p.financiacion?'Con financiación':'')+
  columna('sale-price','Superficie',...areas)+columna('finance','Distribución',...hab)+
  columna('services','Servicios',linea(redes.slice(0,2)),linea(redes.slice(2)),false);
}
function casaFotos(p){
 const imgs=fotos(p);
 const foto=i=>'<button type="button" class="home-photo'+(i?'':' large')+'" data-foto="'+i+'" aria-label="Ampliar foto '+(i+1)+' de '+esc(p.name)+'"><img alt="" src="'+esc(imgs[i])+'">'+(i?'':'<span>'+icon('expand')+'</span>')+'</button>';
 const amen=lista(p.amenidades).filter(k=>!Object.hasOwn(servicios,k));
 const items=[...Object.keys(ventajas).filter(k=>amen.includes(k)),...amen.filter(k=>!Object.hasOwn(ventajas,k))];
 const ventajasHtml=items.map(k=>{const [t,i]=Object.hasOwn(ventajas,k)?ventajas[k]:[titulo(k),'check'];return '<li>'+icon(i)+esc(t)+'</li>'}).join('');
 return (imgs.length?foto(0):tag('Sin fotografías publicadas.'))+'<div class="asideRight">'+
  (imgs.length>1?'<div class="smallPics">'+foto(1)+(imgs.length>2?foto(2):'')+'</div>':'')+
  (items.length?'<div class="comfort"><h2>Comodidades</h2><ul>'+ventajasHtml+'</ul></div>':'')+'</div>';
}
function condiciones(lots,project,redes){
 const precios=lots.map(l=>Number(l.precio_usd)).filter(n=>n>0);
 const areas=lots.map(l=>Number(l.superficie_m2)).filter(n=>n>0);
 const rango=(a,unidad)=>!a.length?'':Math.min(...a)===Math.max(...a)?fmt(a[0])+unidad:'De '+fmt(Math.min(...a))+' a '+fmt(Math.max(...a))+unidad;
 const importe=!precios.length?'A consultar':(Math.min(...precios)!==Math.max(...precios)||precios.length<lots.length?'Desde ':'')+'USD '+fmt(Math.min(...precios));
 const plan=String(project.financiacion||'').trim(),partes=planProyecto(plan);
 const finance=partes?'<div class="finance"><h2>Financiación</h2><p>Entrega de <strong>'+esc(partes.entrega)+'</strong></p><p>Saldo de '+esc(partes.saldo)+' en <strong>'+esc(partes.etiqueta+' '+partes.importe)+'</strong></p></div>':columna('finance','Financiación',plan||project.condiciones_venta,'',false);
 return columna('sale-top','Lotes',cant(lots.length,'disponible'),rango(areas,' m²'))+
  columna('sale-price','Precio por lote',importe)+finance+
  columna('services','Servicios',redes.join(' · '),project.cronograma,false);
}
const coordenadas=o=>[o.latitud,o.longitud].every(n=>n!=null&&String(n).trim()&&Number.isFinite(+n))&&Math.abs(o.latitud)<=90&&Math.abs(o.longitud)<=180;
const enlace=(a,url,t)=>{a.hidden=!url;if(url){a.href=url;a.querySelector('span').textContent=t}else a.removeAttribute('href')};
let comarca;
async function zona360(root,o){
 if(!coordenadas(o))return;
 try{
  comarca??=fetch('/assets/recorridos/comarca/datos.json').then(r=>{if(!r.ok)throw Error();return r.json()});
  const {stations}=await comarca;
  const cerca=stations.map(s=>{
   const dx=(o.longitud-s.ll[0])*Math.cos(o.latitud*Math.PI/180),dy=o.latitud-s.ll[1];
   return {id:s.id,d:111*Math.hypot(dx,dy),y:((Math.atan2(dx,dy)*180/Math.PI+360)%360).toFixed(1)};
  }).sort((a,b)=>a.d-b.d)[0];
  if(root.isConnected&&cerca?.d<=10)enlace(root.querySelector('#walk'),'/recorra-la-comarca?'+new URLSearchParams({e:cerca.id,l:'p',y:cerca.y,p:-24,z:34}),'Zona en 360°');
 }catch{comarca=null}
}
async function mapaRegional(link,o,signal){
 try{
  comarca??=fetch('/assets/recorridos/comarca/datos.json').then(r=>{if(!r.ok)throw Error();return r.json()});
  const {roads,places,origen}=await comarca;
  if(signal.aborted||!link.isConnected)return;
  const plano=([x,y])=>[(x-o.longitud)*Math.cos(o.latitud*Math.PI/180)*111195,(o.latitud-y)*111195];
  const [ox,oy]=plano([origen.lon,origen.lat]);
  const escala=Math.min(320/Math.max(3000,Math.abs(ox)),86/Math.max(1200,Math.abs(oy)));
  const punto=ll=>plano(ll).map((v,i)=>Math.round((i?122:380)+(v-(i?oy:ox)/2)*escala));
  const [x,y]=punto([o.longitud,o.latitud]),[sx,sy]=punto([origen.lon,origen.lat]);
  const via=roads.map(r=>r.g.map(punto)).filter(g=>g.some(([x,y])=>x>=-20&&x<780&&y>=-30&&y<268));
  if(!via.length)return;
  const etiquetas=[],nombres=new Set();
  for(const lugar of places){
   const [u,v]=punto(lugar.ll);
   if(u<72||u>680||v<22||v>219||Math.hypot(x-u,y-v)<84||Math.hypot(sx-u,sy-v)<72||nombres.has(lugar.name)||etiquetas.some(t=>Math.abs(u-t.u)<155&&Math.abs(v-t.v)<31))continue;
   // Separar los nombres de los marcadores sin mover las coordenadas originales.
   const vecino=[[sx,sy],[x,y]].find(([mx,my])=>Math.abs(v-my)<50&&Math.abs(u-mx)<176);
   const ancla=vecino&&u>175&&u<585?(u<vecino[0]?'end':'start'):'middle';
   etiquetas.push({u,v,t:lugar.name,ancla});nombres.add(lugar.name);
  }
  link.id='geo';link.style.padding='0';link.style.overflow='hidden';link.setAttribute('aria-label','Abrir el mapa de '+o.name);
  link.innerHTML='<svg viewBox="0 0 760 248" style="width:100%;height:100%;background:#202c31" aria-hidden="true">'+
   via.map(g=>'<polyline points="'+g.map(ll=>ll.join(',')).join(' ')+'" stroke="#768487" stroke-width="2" fill="none"/>').join('')+
   etiquetas.map(({u,v,t,ancla})=>'<text x="'+u+'" y="'+v+'" text-anchor="'+ancla+'" font-size="14" fill="#d7dfe4">'+esc(t)+'</text>').join('')+
   [[sx,sy,'Sur Patagonian','#eeefef'],[x,y,'Inmueble','#ebcc6a']].map(([u,v,t,c])=>'<circle cx="'+u+'" cy="'+v+'" r="8" stroke="#141a20" stroke-width="3" fill="'+c+'"/><text x="'+Math.max(74,Math.min(686,u))+'" y="'+(v<137?v-15:v+24)+'" text-anchor="middle" font-size="16" font-weight="700" fill="'+c+'">'+t+'</text>').join('')+
   '<text x="742" y="237" text-anchor="end" fill="#c5d1d9" font-size="12">© OpenStreetMap</text></svg>';
  // Mantener la escala de lectura en pantallas angostas y los dos puntos en el encuadre.
  const svg=link.querySelector('svg'),rotulos=[...svg.querySelectorAll('text')];
  const encuadrar=()=>{
   const ancho=Math.max(248,Math.min(link.clientWidth,760)),izq=(760-ancho)/2;
   const escala=Math.min(1,(ancho-48)/Math.max(1,Math.abs(x-sx)));
   const centro=u=>380+(u-380)*escala;
   svg.setAttribute('viewBox',izq+' 0 '+ancho+' 248');
   const lineas=svg.querySelectorAll('polyline');
   if(escala<1){
    // Escalar los dos ejes por igual para preservar la geometría.
    lineas.forEach(l=>l.setAttribute('transform','translate(380 122) scale('+escala+') translate(-380 -122)'));
   }else lineas.forEach(l=>l.removeAttribute('transform'));
   const margen=(u,w)=>Math.max(izq+w/2+6,Math.min(760-izq-w/2-6,u));
   const ocupados=[];
   const situar=(e,u,v)=>{
    const w=e.getComputedTextLength(),cx=margen(u,w);
    const libre=y=>y>=17&&y<224&&ocupados.every(a=>Math.abs(y-a.y)>19||Math.abs(cx-a.x)>(w+a.w)/2+6);
    const y=[v,v-24,v+24,v-48,v+48].find(libre)??v;
    e.setAttribute('text-anchor','middle');e.setAttribute('x',cx);e.setAttribute('y',y);
    ocupados.push({x:cx,y,w});
   };
   svg.querySelectorAll('circle').forEach((c,i)=>{
    const cx=centro(i?x:sx),cy=122+((i?y:sy)-122)*escala;
    c.setAttribute('cx',cx);c.setAttribute('cy',cy);
    situar(rotulos[etiquetas.length+i],cx,cy<137?cy-15:cy+24);
    ocupados.push({x:cx,y:cy,w:16});
   });
   etiquetas.forEach(({u,v,ancla},i)=>{
    const e=rotulos[i],delta=e.getComputedTextLength()/2;
    situar(e,centro(u)+(ancla==='end'?-delta:ancla==='start'?delta:0),122+(v-122)*escala);
   });
   rotulos.at(-1).setAttribute('x',750-izq);
  };
  encuadrar();
  const tamano=new ResizeObserver(encuadrar);
  tamano.observe(link);
  signal.addEventListener('abort',()=>tamano.disconnect(),{once:true});
 }catch{comarca=null}
}
function ubicacion(root,o,signal){
 const zona=[titulo(o.ciudad),titulo(o.provincia)].filter(Boolean).join(', ');
 root.querySelector('[data-localidad]').textContent=zona||'Ubicación';
 const where=root.querySelector('.where');
 where.querySelector('p').textContent=unir([o.ubicacion||o.descripcion_ubicacion,zona]);
 if(!coordenadas(o))return;
 const x=(+o.longitud+180)/360*2**23-4934*512,y=(1-Math.asinh(Math.tan(o.latitud*Math.PI/180))/Math.PI)/2*2**23-10297*512;
 const lat=o.latitud,lng=o.longitud;
 const href='https://www.google.com/maps?q='+encodeURIComponent(lat+','+lng);
 if(x>=0&&x<2560&&y>=0&&y<2560){
  const mapa=document.createElement('iframe');
  mapa.title='Ubicación de '+o.name;mapa.id='geo';mapa.loading='lazy';
  // Un ancla dentro del iframe también desplaza la ficha al cargar el mapa.
  mapa.src='/mapa-ubicacion.html?'+new URLSearchParams({lat,lng,nombre:o.name,vista:'panel'});
  where.append(mapa);
 }else{
  // El recorte cartográfico de El Bolsón no cubre las demás localidades.
  const a=document.createElement('a');a.href=href;a.textContent='Ver ubicación en el mapa ↗';a.className='button';a.target='_blank';a.rel='noopener noreferrer';where.append(a);
  mapaRegional(a,o,signal);
 }
}

// Los enlaces de visita conservan el identificador público. El de difusión es siempre el del canal.
export function comodidadesPDF(p){
 return [...new Set(lista(p.amenidades).map(k=>Object.hasOwn(servicios,k)?servicios[k]:Object.hasOwn(ventajas,k)?ventajas[k][0]:titulo(k)))];
}

// Inventario vigente y geometría comunes al selector y al PDF.
export async function datosDesarrollo(client,p,validar){
 let query=client.from('proyectos_publicos_v1').select('id,nombre,slug,tema,latitud,longitud,ciudad,provincia,descripcion,acceso_desc,descripcion_ubicacion,financiacion,condiciones_venta,servicios,cronograma,mapa_imagen_url,mapa_activo,foto_portada,fotos').eq('slug',p.slug).eq('estado','activo');
 if(p.proyecto_id)query=query.eq('id',p.proyecto_id);
 const [{data:project,error},web,engine,links,{projectSaleInventory},{developmentServices}]=await Promise.all([
  query.maybeSingle(),import('../miniweb.mjs?v=panel-2712'),import('../miniweb-selector.mjs?v=panel-2712'),import('../recorrido-enlaces.mjs'),import('../zonas-venta.mjs'),import('../miniweb-blocks.mjs')
 ]);
 if(error||!project||p.proyecto_id&&project.id!==p.proyecto_id||project.slug!==p.slug)throw Error('Proyecto sin verificar');
 const config=web.normalizeMiniweb(web.parseTheme(project.tema).miniweb);
 const redes=developmentServices(config.bloques.find(b=>b.tipo==='servicios'&&b.activo!==false),project).map(k=>web.serviceLabels[k]||k);
 // El plano utiliza el inventario público del desarrollo. La selección y el precio
 // requieren, además, una asignación vigente de esta inmobiliaria.
 const {leerInventarioCompleto}=await import('../lotes-inventario.mjs');
 const {data:inventario,error:errorPlano}=await leerInventarioCompleto(client,project.id,
   'id,proyecto_id,estado,superficie_m2,precio_usd,frente_agua,mapa_x,mapa_y');
 if(errorPlano)throw errorPlano;
 const porId=new Map(inventario.map(fila=>[fila.id,fila]));
 const lots=p.lotes.map(asig=>{
  const fila=porId.get(asig.id);
  const l=validar(asig,p.lotes,project,fila,projectSaleInventory);
  if(!l)throw Error('Cambió el inventario');
  return {...l,mapa_x:fila.mapa_x,mapa_y:fila.mapa_y};
 });
 return {project,web,engine,links,config,redes,inventario,lots};
}

async function cargarSelector(root,p,ctx,signal){
 const {client,s,validar,verUnidad,abrirGrupo,cotizar}=ctx;
 const vigente=()=>!signal.aborted&&root.isConnected;
 const {project,web,engine,links,config,redes,inventario,lots}=await datosDesarrollo(client,p,validar);
 if(!vigente())return;
 ubicacion(root,{...project,name:p.name},signal);
 root.querySelector('#conditions').innerHTML=condiciones(lots,project,redes);
 const picker=root.querySelector('#picker'),walk=root.querySelector('#walk'),webLink=root.querySelector('#visitWeb'),quote=root.querySelector('#quote');
 const availableById=new Map(lots.map(l=>[l.id,l]));
 const urls=l=>({web:l?links.lotReturnUrl(p.slug,links.lotLinkId(config,l.id)):'/'+encodeURIComponent(p.slug),
   tour:links.projectTourUrl(project,config,l?.id)});
 const select=id=>{
  const l=availableById.get(id);
  s.unidad=l?.id||'';
  const href=urls(l);
  webLink.href=href.web;
  const tour=href.tour||urls(null).tour;
  if(tour)enlace(walk,tour,href.tour?'Visor 360°':'360° del desarrollo');
  if(quote){quote.dataset.id=s.unidad;quote.querySelector('span').textContent=l?rotuloCotizar(loteTexto(l.numero)[0]):'Cotizar lote'}
 };
 if(!urls(null).tour)zona360(root,project);
 select(s.unidad);
 if(!lots.length&&quote)quote.disabled=true;
 if(!inventario.length){picker.parentElement.innerHTML=tag('Sin lotes disponibles para esta asignación.');return}
 const plano=inventario.map(({id,estado,mapa_x,mapa_y})=>availableById.get(id)||
   {id,estado,mapa_x,mapa_y});
 const {activeVector,shapeFor,mapUrl,hasMapPhoto,sceneMap}=await web.miniwebLotMap(project,config,plano,lots);
 if(!vigente())return;
 // Sólo se rotulan medidas aproximadas de polígonos rectangulares georreferenciados.
 const features=new Map((config.recorrido?.escena?.features||[]).map(f=>[f.id,f]));
 for(const l of lots){
  const pts=features.get(config.lotes[l.id]?.elementoRecorrido)?.points?.slice();
  if(!Array.isArray(pts)||pts.some(a=>!Array.isArray(a)||Math.abs(a[0]+71)>5||Math.abs(a[1]+42)>5))continue;
  if(pts.length===5&&pts[0][0]===pts[4][0]&&pts[0][1]===pts[4][1])pts.pop();
  if(pts.length!==4)continue;
  const longitudes=pts.map(([x,y],i)=>{const [a,b]=pts[(i+1)%4];return Math.hypot((a-x)*Math.cos(y*Math.PI/180),b-y)*111195});
  const [a,b,c,d]=longitudes;
  if(Math.abs(a-c)<.04*a&&Math.abs(b-d)<.04*b&&Math.abs(a*b-l.superficie_m2)<.04*l.superficie_m2)
   l.dims=[(a+c)/2,(b+d)/2].sort((x,y)=>x-y).map(n=>fmt(Math.round(n*10)/10)).join(' × ');
 }
 const groups=gruposFicha(p);
 const cartera={
  asignado:id=>availableById.has(id),
  get buscar(){return s.lotQ},set buscar(v){s.lotQ=v},get orden(){return s.orden},set orden(v){s.orden=v},
  total:id=>groups.find(g=>g.key===id)?.filas.length||0,
  coincide:(l,q)=>!q||buscaUnidad(p.terminos+' '+l.numero,q),abrir:abrirGrupo
 };
 const initialPlanBounds=activeVector&&sceneMap?size=>{
  const layout=web.vectorViewportLayout({...size,bounds:hasMapPhoto?{left:0,top:0,right:1,bottom:1}:sceneMap.bounds});
  return layout?(hasMapPhoto?web.vectorPhotoInitialBounds(sceneMap.shapes,layout):web.vectorInitialBounds(sceneMap.shapes,layout)):null;
 }:null;
 const selector=engine.mountSelector(picker,{project,config,lots:plano,shapeFor,mapUrl,mapHasPhoto:hasMapPhoto,allowPins:!activeVector,
  initialPlanBounds,safeUrl:web.safeUrl,cartera,onSelect:select,
  onConsult:id=>{if(availableById.has(id)&&p.punto?.compartir&&vigente())cotizar(id,picker.shadowRoot.querySelector('.card [data-action="consult"]')||quote)},
  onTour:id=>{const href=web.safeUrl(config.lotes[id]?.tour360);if(href)window.open(href,'_blank','noopener,noreferrer')},
  onPanoramas:async id=>{
   const [{mediaList},{openMediaViewer}]=await Promise.all([import('../recorrido-medios.mjs'),import('../recorrido-visor-medios.mjs')]);
   if(vigente())openMediaViewer(mediaList(config,id).filter(m=>m.tipo==='panorama'));
  }
 });
 signal.addEventListener('abort',()=>selector.destroy(),{once:true});
 presentarFichaSelector(root,project,{signal,availableById,urls,permiteCotizar:p.punto?.compartir,verUnidad});
 if(s.unidad)selector.update(config,s.unidad);
}
async function cargarCasa(root,p,client,signal){
 const {data,error}=await client.from('propiedades').select('id,ciudad,provincia,ubicacion,latitud,longitud,amenidades,financiacion,superficie_total,superficie_cubierta,dormitorios,banos,imagenes').eq('id',p.propiedad_id).eq('activa',true).maybeSingle();
 if(!root.isConnected)return;
 if(error||!data||data.id!==p.propiedad_id)throw Error('Ficha no verificada');
 const o={...p,...data,imagenes:data.imagenes?.length?data.imagenes:p.imagenes};
 root.querySelector('#conditions').innerHTML=casaDatos(o);
 const galeria=root.querySelector('#vivienda');
 galeria.innerHTML=casaFotos(o);
 // Ajustar el encuadre a la orientación del material sin editar los originales.
 const fotosVisibles=[...galeria.querySelectorAll('.home-photo img')];
 const orientar=()=>{
  if(signal.aborted||!galeria.isConnected)return;
  const verticales=fotosVisibles.filter(img=>img.naturalHeight>img.naturalWidth);
  for(const img of verticales)img.parentElement.classList.add('vertical');
  galeria.classList.toggle('verticales',verticales.length>0&&verticales.length===fotosVisibles.length);
 };
 for(const img of fotosVisibles)if(!img.complete)img.addEventListener('load',orientar,{once:true,signal});
 orientar();
 ubicacion(root,o,signal);zona360(root,o);
 return fotos(o);
}
export function montarFicha(root,p,ctx){
 const controller=new AbortController(),{signal}=controller;
 const grupos=gruposFicha(p);
 let imagenes=fotos(p);
 root.addEventListener('click',e=>{
  const b=e.target.closest('button,a');if(!b)return;
  if(b.matches('a[href^="#"]')){
   const destino=root.querySelector(b.getAttribute('href'));if(destino){e.preventDefault();destino.scrollIntoView({block:'start'})}
  }
  if(b.dataset.foto!=null)ctx.foto(imagenes,Number(b.dataset.foto));
  if(b.dataset.grupo!=null)ctx.abrirGrupo(grupos[Number(b.dataset.grupo)].key);
  if(b.dataset.ficha==='allCases')ctx.abrirGrupo('');
  if(b.dataset.ficha==='share')ctx.compartir(b);
  if(b.dataset.ficha==='instagram')ctx.publicar(b,imagenes);
 },{signal});
 const carga=p.lotes?cargarSelector(root,p,ctx,signal):cargarCasa(root,p,ctx.client,signal).then(f=>{if(f)imagenes=f});
 carga.catch(()=>{
  if(signal.aborted||!root.isConnected)return;
  root.querySelector('[data-estado-material]').textContent='No se pudo comprobar toda la información. Actualizá la ficha.';
  if(p.lotes)ctx.alternativa();
 });
 return ()=>controller.abort();
}
function presentarFichaSelector(root,project,{signal,availableById,urls,permiteCotizar,verUnidad}){
  const observe=(callback,target,options)=>{const observer=new MutationObserver(callback);observer.observe(target,options);signal?.addEventListener('abort',()=>observer.disconnect(),{once:true});return observer};
  const selector = root.querySelector('.approved-selector-host')?.shadowRoot;
  if (selector) {
    const card = selector.querySelector('.card');
    const selectorStyle = document.createElement('style');
    selectorStyle.textContent = `
      :host([data-detail-open]) .sel .card.show {visibility:hidden!important;pointer-events:none}
      .sel .chips [hidden] {display:none!important}
      .sel .card.show .top {display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px 10px}
      .sel .card.show .top .x {position:static;grid-column:1;grid-row:1;justify-self:start;width:44px;height:44px}
      .sel .card .top .st {grid-column:2;grid-row:1;justify-self:end}
      .sel .card .st[data-available]{background:none;border:0;padding:0;color:#34d17f;font-size:20px;font-weight:800;letter-spacing:-.025em;text-transform:uppercase}
      .sel .card .st[data-available] i{display:none}
      .sel .card .acts .card-finance{grid-column:1/-1;margin:0;font-size:16px;font-weight:650}
      .sel .card .top .lot-name {grid-column:1;grid-row:2;min-width:0;margin:0;
        font-size:16px;font-weight:600;line-height:1.24;letter-spacing:-.02em}
      .sel .card .top .lot-area {grid-column:2;grid-row:2;text-align:right;
        font-size:16px;font-weight:600;line-height:1.24;white-space:nowrap}
      .sel .card .top .lot-zone {grid-column:1/-1;grid-row:3;width:max-content;margin:0}
      .sel .card .sale-metrics {display:flex;align-items:baseline;justify-content:space-between;gap:8px;
        flex-wrap:wrap;margin:14px 0 8px}
      .sel .card .sale-price {font-size:clamp(32px,3vw,40px);font-weight:750;letter-spacing:-.035em}
      .sel .card .sale-unit {font-size:14px}
      .sel .card .acts {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));min-width:0}
      .sel .card .acts [data-action="consult"] {grid-column:1/-1;min-height:50px;font-weight:700;font-size:19px}
      .sel .card .acts .reservation-note {grid-column:1/-1;font:inherit;font-size:14px;
        line-height:1.4;margin:0 0 4px;color:inherit}
      /* Caja y jerarquía aprobadas para las fichas del plano fotográfico. */
      .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show {
        --sheet-pad:32px;--sheet-height:469px;--sheet-secondary:50px;
        box-sizing:border-box;height:min(var(--sheet-height),calc(100% - 72px));max-height:none;
        width:min(480px,calc(100% - var(--list-width,0px) - 130px));padding:var(--sheet-pad);
        border:1px solid rgba(255,255,255,.12);border-radius:18px;
        background:rgba(14,19,17,.55);box-shadow:none;backdrop-filter:blur(26px) saturate(1.1);
        color:var(--ink);font:400 15px/1.4 Inter,system-ui,sans-serif;overflow:auto
      }
      .sel[data-estados=regla] .card.show .top {row-gap:14px;padding-bottom:24px;border-bottom:1px solid #ffffff24}
      .sel[data-estados=regla] .card.show .top .lot-name,
      .sel[data-estados=regla] .card.show .top .lot-area {font-size:clamp(17px,1.25vw,18px);font-weight:600}
      .sel[data-estados=regla] .card.show .top .st[data-available],
      .sel[data-estados=regla] .card.show:has([data-action="available"]) .top .st {
        color:#34d17f;font-size:clamp(22px,1.67vw,24px);font-weight:600;letter-spacing:-.025em;
        text-transform:uppercase;background:transparent;border:0;padding:0
      }
      .sel[data-estados=regla] .card.show:has([data-action="available"]) .top .st {color:#dc403c}
      .sel[data-estados=regla] .card.show:has([data-action="available"]) .st i {display:none}
      .sel[data-estados=regla] .card.show .sale-metrics {
        justify-content:space-between;flex-wrap:wrap;gap:8px;margin:24px 0 8px;padding:0;border:0
      }
      .sel[data-estados=regla] .card.show .sale-price {
        font-size:36px;font-weight:600;letter-spacing:-.035em;font-variant-numeric:tabular-nums
      }
      .sel[data-estados=regla] .card.show .sale-unit {font-size:15px;font-weight:400}
      .sel[data-estados=regla] .card.show .card-finance {margin:0 0 28px;font-size:15px;font-weight:400;line-height:1.4}
      .sel[data-estados=regla] .card.show .acts {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
      .sel[data-estados=regla] .card.show .acts .btn {
        min-width:0;min-height:48px;height:var(--sheet-secondary,50px);justify-content:center;
        padding:0 16px;border-radius:10px;font:600 15px/1.2 Inter,system-ui,sans-serif;letter-spacing:0
      }
      .sel[data-estados=regla] .card.show .acts .btn.go {
        min-height:56px;height:56px;grid-column:1/-1;font-size:clamp(15px,4vw,16px);
        background:var(--pal-accion,var(--accent));border-color:var(--pal-accion,var(--accent));color:var(--pal-textoAccion,var(--accent-ink))
      }
      .sel[data-estados=regla] .card.show .acts [data-action="consult"] > :not(span) {display:none}
      .sel[data-estados=regla] .card.show .acts .btn:not(.go) {background:transparent;color:#ecedee;border:1px solid #ecedee99}
      .sel[data-estados=regla] .card.show .acts .btn:not(.go):hover {background:rgba(255,255,255,.1)}
      .sel[data-estados=regla] .card.show .acts [data-action="compare"] {display:none}
      .sel[data-estados=regla] .card.show .acts:not(:has([data-action="brochure"])) .btn:not([data-action]) {grid-column:1/-1}
      .sel[data-estados=regla] .card.show:has([data-action="available"]) {display:flex;flex-direction:column}
      .sel[data-estados=regla] .card.show:has([data-action="available"]) .acts {margin-top:auto;padding-bottom:calc(var(--sheet-secondary,50px) + 12px)}
      @media(max-width:900px) {
        .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show {
          --sheet-pad:18px;--sheet-height:450px;--sheet-secondary:48px;
          width:calc(100% - 24px);height:var(--sheet-height);max-height:none
        }
        .sel[data-estados=regla].photo-plan:is(:fullscreen,.tour-expanded):not([data-list-only=true]) .card.show {
          max-height:calc(100% - var(--selector-clear,24px))
        }
      }
      @media(max-width:365px) {
        .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show {--sheet-pad:12px;--sheet-height:474px}
        .sel[data-estados=regla] .card.show .acts .btn {padding-inline:6px}
      }
      @media(max-width:700px) {
        .sel[data-estados=regla] .card.show .top {grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 8px;padding-bottom:16px}
        .sel[data-estados=regla] .card.show .top .st {grid-column:2/-1}
        .sel[data-estados=regla] .card.show .top .lot-name {grid-column:1/4;font-size:14px}
        .sel[data-estados=regla] .card.show .top .lot-area {grid-column:4;font-size:14px}
        .sel[data-estados=regla] .card.show .top .st[data-available],
        .sel[data-estados=regla] .card.show:has([data-action="available"]) .top .st {font-size:18px}
        .sel[data-estados=regla] .card.show .sale-metrics {margin-top:16px}
        .sel[data-estados=regla] .card.show .sale-price {flex:0 0 auto;font-size:clamp(28px,8vw,32px);line-height:1.2}
        .sel[data-estados=regla] .card.show .sale-unit {flex:0 0 auto;font-size:13px;white-space:nowrap}
        .sel[data-estados=regla] .card.show .card-finance {font-size:14px;margin-bottom:20px}
        .sel[data-estados=regla] .card.show .acts .btn {font-size:14px;padding-inline:8px}
        .sel[data-estados=regla] .card.show .acts .btn.go {font-size:14px}
      }
      .sel[data-estados=regla] .card .solo-lectores {position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;
        clip-path:inset(50%);white-space:nowrap}
      @media (max-width:900px) {
        .sel.photo-plan:not([data-list-only=true]) .card.show {max-height:calc(100% - var(--selector-clear,24px))}
        .sel.photo-plan .card.show .acts {display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
      }
      @media (max-width:365px) {
        .sel.photo-plan .card.show {padding:12px}
        .sel .card .acts .btn {min-width:0}
      }
    `;
    selectorStyle.textContent+=`
:host{--body:Inter,system-ui,sans-serif;--pal-accion:#e8c96a;--pal-textoAccion:#15130a}
.sel{font-family:Inter,system-ui,sans-serif}
.sel .side header{flex-wrap:wrap}
.sel .side header .find{display:block;grid-column:1/-1;order:5;flex:1 1 100%;width:100%;min-width:0;min-height:44px;margin:4px 0 0;border-radius:9px;background:rgb(8 12 16 / .38);border:1px solid rgb(255 255 255 / .24);color:#faf9f6;padding:8px 14px;font:500 15px/1.35 Inter,system-ui,sans-serif;box-sizing:border-box;color-scheme:dark}
.sel .side header .find::placeholder{color:#c0c8d0}
.sel .side header .find:focus-visible,.sel .card .acts .btn:focus-visible{outline:2px solid #ebcf7d;outline-offset:2px}
.sel[data-estados=regla].photo-plan .card.show .acts a.btn:not([data-action]){grid-column:auto!important;min-height:44px;padding:8px 6px;text-decoration:none;font-size:clamp(13px,1vw,15px);white-space:nowrap;background:#282f34;border:1px solid transparent}
.sel[data-estados=regla].photo-plan .card.show .acts a.btn:not([data-action]):hover{background:#39424a}
.sel[data-estados=regla].photo-plan .card.show .acts .btn.go{color:#101213;background:#e8c96a;border:0}
.sel[data-estados=regla].photo-plan .card.show .acts .btn.go:hover{background:#f4da87}
.sel[data-estados=regla].photo-plan .card.show{background:rgba(16,22,26,.94);border-radius:16px}
.sel[data-estados=regla].photo-plan .card.show .card-finance{white-space:normal;line-height:1.5}
.sel[data-estados=regla].photo-plan .card.show .top .lot-area{line-height:1.45;white-space:normal}
@media(min-width:901px){
 .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show{--sheet-pad:22px;--sheet-secondary:46px;max-height:calc(100% - 32px);height:auto;bottom:16px;padding:var(--sheet-pad);overflow:auto}
 .sel[data-estados=regla].photo-plan .card.show .sale-metrics{margin:14px 0 6px}
 .sel[data-estados=regla].photo-plan .card.show .acts{margin-top:18px}
}
@media(max-width:900px){
 .sel[data-estados=regla].photo-plan .card.show .acts{gap:10px}
 .sel[data-estados=regla].photo-plan .card.show .acts .btn.go{min-height:46px;height:48px}
 .sel .side header .find{font-size:16px}
}


.sel .side header .find{margin-top:0}
.sel .card .lot-dims{display:block;font:500 14px/1.45 Inter,system-ui,sans-serif;color:#ced8df}
.sel[data-estados=regla].photo-plan .card.show .top .lot-name{white-space:normal;text-wrap:balance}
.sel[data-estados=regla].photo-plan .card.show .top .lot-area{text-align:right}
.sel[data-estados=regla].photo-plan .card.show .top .lot-name,.sel[data-estados=regla].photo-plan .card.show .top .lot-area{font-size:16px}
.sel .side .list .row .t b{line-height:1.3}
.sel .side .list .row{scroll-margin:6px}
.sel[data-mobile-sheet].mobile-list-open .side header .list-close{display:none}
.sel[data-mobile-sheet].photo-plan .card.show .top .lot-name{font-size:15px;align-self:center}
.sel[data-mobile-sheet].photo-plan .card.show .top .lot-area{font-size:14px}
@media(min-width:901px){
 .sel[data-list-filters].photo-plan .side header{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.16fr) 44px;gap:10px;padding:13px 16px}
 .sel[data-list-filters].photo-plan .side header .count{grid-area:1/1}
 .sel[data-list-filters].photo-plan .side header .order{grid-area:1/2;width:100%;min-width:0;padding-left:9px}
 .sel[data-list-filters].photo-plan .side header .list-hide{grid-area:1/3;height:44px}
 .sel[data-list-filters].photo-plan .side header .f-state{grid-area:2/1;width:100%;min-width:0}
 .sel[data-list-filters].photo-plan .side header .f-zone{grid-area:2/2/3/4;width:100%;min-width:0}
 .sel[data-list-filters].photo-plan .side header .find{grid-area:3/1/4/4}
 .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show{
  left:80px;right:auto;bottom:12px;max-height:calc(100% - 24px);width:clamp(324px,28vw,410px);padding:18px 20px;
  row-gap:0;align-content:start;background:rgba(15,20,24,.9);box-shadow:0 14px 36px rgb(0 0 0 / .23)
 }
 .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show[data-align=right]{left:auto;right:calc(var(--list-width,380px) + 14px)}
 .sel[data-estados=regla].photo-plan .card.show .top{padding-bottom:14px;row-gap:8px}
 .sel[data-estados=regla].photo-plan .card.show .top .lot-name{align-self:center}
 .sel[data-estados=regla].photo-plan .card.show .top .st[data-available]{font-size:18px}
 .sel[data-estados=regla].photo-plan .card.show .sale-price{font-size:29px}
 .sel[data-estados=regla].photo-plan .card.show .sale-metrics{margin:12px 0 6px}
 .sel[data-estados=regla].photo-plan .card.show .card-finance{margin-bottom:0;font-size:14px}
 .sel[data-estados=regla].photo-plan .card.show .acts{margin:18px 0 0;gap:10px}
 .sel[data-estados=regla].photo-plan .card.show .acts .btn.go{height:48px;min-height:48px}
 .sel[data-estados=regla].photo-plan .card.show .acts a.btn{height:44px}
 .sel[data-estados=regla].photo-plan .zoom{left:14px}
}
@media(min-width:901px) and (max-width:1220px){
 .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show{width:320px;left:68px;padding:14px 16px}
 .sel[data-estados=regla].photo-plan .card.show .top .lot-name{font-size:15px}
}

.sel .side header .order{font-size:13px}.sel .card.show .card-finance{text-wrap:balance}.sel[data-mobile-sheet].photo-plan.mobile-list-open>.zoom{display:flex!important;visibility:visible!important;opacity:1!important}.sel[data-mobile-sheet].photo-plan.mobile-list-open>.zoom button{pointer-events:auto}.sel[data-mobile-sheet] .side header .list-close{display:none!important}
.sel .neo-entry{position:relative;display:block}
@media(max-width:700px){
 :host([data-compact=true]:not([data-list-only=true]):not([data-mobile-sheet])){min-height:672px!important}
}
/* En los planos de inventario simple, mostrar las tres referencias sin desplazar la franja. */
@media(max-width:445px){
 .sel:not([data-estados=regla]) .head>.chips{gap:2px;justify-content:space-between}
 .sel:not([data-estados=regla]) .head>.chips :is(.chip,.leg){
  font-size:13px;gap:5px;padding-inline:6px;margin:0;white-space:nowrap
 }
}
@media(max-width:365px){
 .sel:not([data-estados=regla]) .head{left:7px;right:7px}
 .sel:not([data-estados=regla]) .head>.chips :is(.chip,.leg){font-size:12px;gap:3px;padding-inline:3px}
 .sel:not([data-estados=regla]):not([data-list-only=true]) .list-tab{right:7px;max-width:calc(100% - 210px);padding-inline:5px;font-size:13px}
 .sel:not([data-estados=regla]):not([data-list-only=true]) .zoom{left:7px}
 .sel:not([data-estados=regla]) .card.show .acts .btn:not(.go){font-size:13px;white-space:normal;text-align:center;justify-content:center;padding-inline:4px}
}
@media(max-width:900px){
 .sel:not([data-estados=regla]):not([data-list-only=true]) .card.show{
  grid-template-rows:auto auto auto;max-height:calc(100% - 86px);overflow-y:auto;
 }
 .sel .card.show .top button.lot-name{min-height:44px}
}
.sel .neo-entry .row{width:100%}
.sel .neo-entry [data-requests]{position:absolute;right:8px;bottom:2px;min-height:32px;background:transparent;border:none;color:#badaff;cursor:pointer;font-size:13px;font-weight:630;padding:1px 8px;border-radius:7px;line-height:1.45;display:inline-flex;align-items:center;gap:5px}
.sel .neo-entry [data-requests] span{font-size:19px;line-height:1}
.sel .neo-entry [data-requests]:hover,.sel .neo-entry [data-requests]:focus-visible{background:#35526e;color:white}
.sel .neo-entry:has([data-requests]) button.row{padding-bottom:34px!important;min-height:89px!important;height:auto!important}
.sel .neo-entry:has(.row[aria-current="true"]) [data-requests]{color:#184a79}
.sel .neo-entry:has(.row[aria-current="true"]) [data-requests]:hover{background:#d5eaff}
.sel .neo-entry:has(.row.from-map){border-radius:10px;box-shadow:0 0 0 2px #efcd68 inset}
.sel .neo-entry .row.from-map{background:#463e22!important;box-shadow:inset 0 0 0 2px #f2cf66!important;color:white!important}
.sel .neo-entry .row.from-map span,.sel .neo-entry .row.from-map b{color:white!important}
.sel.show-preview .card.show{visibility:hidden!important;pointer-events:none!important}
.sel .map .lot.from-list{fill:#ffda5d!important;fill-opacity:.81!important;stroke:#fff2ad!important;stroke-width:3.7px!important;opacity:1!important}
.sel .pointer-tag{position:absolute;z-index:90;background:#f5d575;color:#17140c;border-radius:7px;transform:translateX(-50%);padding:5px 12px;font:700 14px/1.45 Inter,system-ui,sans-serif;white-space:nowrap;box-shadow:0 3px 12px #14130973;pointer-events:none}
.sel .pointer-tag[hidden]{display:none!important}
@media(max-width:900px){.sel .neo-entry [data-requests]{min-height:44px;bottom:0}.sel .neo-entry:has([data-requests]) button.row{padding-bottom:44px!important}}


:host([data-skin=vidrio]){--neo-surface:rgba(21,27,35,.69);--neo-glass:rgba(19,26,36,.73);--neo-bar:rgba(33,42,53,.96);--neo-filter:blur(18px) saturate(.42)}
:host([data-skin=vidrio]) .sel.photo-plan>.list-backdrop::after{
 content:"";position:absolute;inset:0;background:var(--neo-surface)!important;backdrop-filter:var(--neo-filter)!important;-webkit-backdrop-filter:var(--neo-filter)!important
}
:host([data-skin=vidrio]) .sel.photo-plan>.list-backdrop::before{filter:blur(9px) saturate(.48)!important}
:host([data-skin=vidrio]) .sel[data-estados=regla].photo-plan:not([data-list-only=true]) .card.show,
:host([data-skin=vidrio]) .sel:not([data-mobile-sheet]) .zoom.glass,
:host([data-skin=vidrio]) .sel:not([data-mobile-sheet]) .list-tab.glass{
 background:var(--neo-glass)!important;backdrop-filter:var(--neo-filter)!important;-webkit-backdrop-filter:var(--neo-filter)!important
}
:host([data-skin=vidrio]) .sel.photo-plan .side header :is(input,select){background-color:rgba(11,16,22,.52)!important}
:host([data-skin=vidrio]) .selector-layout>.state-legend{background:var(--neo-bar)}
.sel[data-mobile-sheet][data-estados=regla] .state-legend i[data-state=vendido]{background:#101614;border-color:rgba(255,255,255,.85)}
:host([data-skin=vidrio]) .sel[data-mobile-sheet].photo-plan .card.show{background:transparent!important}

@media(min-width:901px) and (max-width:1099px){
 :host([data-skin=vidrio]) .sel .side{background:var(--neo-glass)!important;backdrop-filter:var(--neo-filter)!important}
}


`;
    selector.append(selectorStyle);
    const chips = selector.querySelector('.chips');
    function showRelevantFilters() {
      chips.querySelectorAll('button[data-state]').forEach(button => {
        const count = Number(button.querySelector('b')?.textContent);
        button.hidden = Boolean(button.dataset.state) && count === 0;
      });
    }
    observe(showRelevantFilters,chips,{childList:true});
    showRelevantFilters();
    function improveSelection() {
      const action = card?.querySelector('[data-action="consult"]');
      const top = card?.querySelector('.top');
      if (!top || top.querySelector('.lot-name')) return;
      const identity = top.querySelector('h3').parentElement;
      const name = document.createElement('h3');
      name.className = 'lot-name';
      const rule = selector.querySelector('.sel')?.dataset.estados === 'regla';
      const block = identity.querySelector('h3').textContent, lotName = identity.querySelector('.big').textContent;
      name.textContent = (rule ? [lotName, block] : [block, lotName]).join(' · ');
      const zone = identity.querySelector('.zone-tag');
      if (zone) { zone.classList.add('lot-zone'); top.append(zone); }
      identity.replaceWith(name);
      const facts = card.querySelector('.kv');
      const sold = !!card.querySelector('[data-action="available"]');
      const values = [...facts.querySelectorAll('dd')].map(value => value.textContent);
      const [price, area, unit] = sold ? ['', values[0], ''] : values;
      const surface = document.createElement('strong');
      surface.className = 'lot-area';
      surface.textContent = area;
      surface.setAttribute('aria-label','Superficie: ' + area);
      top.append(surface);
      if (sold) { facts.remove(); return; }
      const metrics = document.createElement('div');
      metrics.className = 'sale-metrics';
      const amount = document.createElement('strong'), perMetre = document.createElement('span');
      amount.className = 'sale-price'; amount.textContent = price;
      amount.setAttribute('aria-label','Precio del lote: ' + price);
      perMetre.className = 'sale-unit'; perMetre.textContent = unit && unit !== '—' ? unit + ' / m²' : '';
      metrics.append(amount, perMetre); facts.replaceWith(metrics);
      if (!action || card.querySelector('.st')?.textContent.trim() !== 'Disponible') return;
      const availability = card.querySelector('.st');
      availability.dataset.available='';
      action.dataset.propuesta = 'cotizacion';
      action.querySelector('span').textContent = rotuloCotizar(lotName);
      const note = document.createElement('p');
      note.className = 'reservation-note';
      note.id = 'selector-reservation-note';
      note.textContent = 'Prepará el PDF con los datos del lote seleccionado.';
      action.setAttribute('aria-describedby', note.id);
      const financing = document.createElement('p');
      financing.className = 'card-finance';
      financing.style.overflowWrap='anywhere';
      financing.textContent = (rule && planProyecto(project.financiacion)?.resumen) || project.financiacion || '';
      financing.textContent=financing.textContent.replace(/USD /g,'USD\u00a0');
      if (rule) { note.classList.add('solo-lectores'); metrics.after(financing); action.after(note); }
      else action.after(financing,note);
      const lot=availableById.get(card.dataset.selectedId);
      if(!permiteCotizar){action.disabled=true;action.querySelector('span').textContent='Cotización no disponible'}
      if(!financing.textContent)financing.remove();
      if(!lot)return;
      if(lot.dims){
 const sizes=document.createElement('span');sizes.className='lot-dims';sizes.textContent='≈ '+lot.dims+' m';surface.append(sizes);
 }
      const mapLink=document.createElement('a');
      mapLink.className='btn';mapLink.textContent='Ver en el mapa ↗';
      mapLink.title='Ver este lote en el mapa de la web';
      mapLink.setAttribute('aria-label','Ver '+lot.numero+' en el mapa de la web');
      const tourLink=card.querySelector('[data-project-lot-tour]')||document.createElement('a');
      tourLink.className='btn';tourLink.textContent='Vista 360° ↗';
      tourLink.setAttribute('aria-label','Ver '+lot.numero+' en 360°');
      for(const link of [mapLink,tourLink]){link.target='_blank';link.rel='noopener noreferrer'}
      const links=urls(lot);mapLink.href=links.web;tourLink.href=links.tour;
      const detalle=document.createElement('button');
      detalle.type='button';detalle.className='lot-name';detalle.textContent=name.textContent+'\u00a0›';
      detalle.setAttribute('aria-label','Ficha del lote · '+name.textContent);
      detalle.style.cssText='background:none;border:none;text-align:left;color:inherit;cursor:pointer;padding:0';
      detalle.onclick=()=>verUnidad(lot.id,detalle);
      name.replaceWith(detalle);
      const acts=card.querySelector('.acts');
      acts.append(mapLink);
      if(links.tour)acts.append(tourLink);


    }
    if (card) {
      observe(improveSelection,card,{childList:true});
      improveSelection();
    }

}}



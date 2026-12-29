// Administración · Informe pasivo. El titular agrupa comercios y cada referencia pertenece a un comercio.
 async function leerHistorial(db,tabla,columnas,campo,valores) {
   const rows=[]
   for(let i=0;i<valores.length;i+=80){
     const grupo=valores.slice(i,i+80)
     let offset=0, total
     do {
       const {data,error,count}=await db.from(tabla)
         .select(columnas,offset===0?{count:'exact'}:{})
         .in(campo,grupo).order('id').range(offset,offset+499)
       if(error)throw new Error(`No se pudo leer ${tabla}. ${error.message}`)
       if(offset===0)total=count
       if(!data.length){
         if(total>offset)throw new Error(`Lectura incompleta de ${tabla}. Volvé a cargar el informe.`)
         break
       }
       rows.push(...data)
       offset+=data.length
     }while(total==null?offset%500===0:offset<total)
   }
   return rows
 }

 // Solo páginas con una apertura comprobada. No reclasificar por fecha, nombre o proximidad.
 async function leerOrigenes(db,visitas){
   const ids=visitas.filter(v=>v.canal_via===null).map(v=>v.id)
   const origenes=new Map()
   for(let i=0;i<ids.length;i+=400){
     const lote=ids.slice(i,i+400)
     const {data,error}=await db.rpc('rpc_admin_navegacion_pasiva_v1',{p_visitas:lote})
     if(error||!data||typeof data!=='object'||Array.isArray(data))
       throw new Error('No se pudo verificar el origen de las visitas. Volvé a cargar el informe.')
     const pedidos=new Set(lote)
     for(const [id,via] of Object.entries(data)){
       if(!pedidos.has(id)||(via!=='qr'&&via!=='link'))
         throw new Error('No se pudo validar la actividad del canal.')
       origenes.set(id,via)
     }
   }
   return origenes
 }

 // Día de calendario argentino representado como entero, independiente del dispositivo.
 function calendario(zona){
   const formato=new Intl.DateTimeFormat('en-CA',{
     timeZone:zona,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'
   })
   return valor=>{
     const partes=formato.formatToParts(new Date(valor))
     const {year,month,day,hour}=Object.fromEntries(partes.filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]))
     return {date:Date.UTC(year,month-1,day)/86400000,hour}
   }
 }

 export async function mostrarInformePasivo({supabase,canal,canales,consultaDigital,esPrincipal,esc,estados,zona,fechaHora,hayPlano}) {
   const clean=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
   // En algunas fichas, ciudad contiene la dirección completa, incluida la provincia.
   function direccion(c){
     const lugar=String(c.ciudad||'').trim(), provincia=String(c.provincia||'').trim()
     if(!provincia||clean(lugar.split(',').at(-1))===clean(provincia))return lugar
     return [lugar,provincia].filter(Boolean).join(', ')
   }
   const nice=(n,w,p=w+'s')=>`${n} ${n===1?w:p}`
   const mark=c=>`<i class="channelDot" aria-hidden="true" style="--channel:${c.color}"></i>`
   const local=calendario(zona)
   const alta=row=>row.created_at?local(row.created_at).date:null
   const titulo=c=>c.rotulo||c.nombre||c.codigo||'Canal sin nombre'
   // La paleta canónica ya la carga Administración antes de abrir el informe.
   const paleta=window.SPCanalColors
   function color(c){
     const hex=paleta?.colorCanalDesdeIndex?.(c.color_index??-1)
     return /^#[0-9a-f]{6}$/i.test(hex)?hex:'#8a8a82'
   }
   // Mantener el catálogo pasivo de Administración. Nunca asociar por correo, dirección o nombre.
   const catalogo=new Map(canales.map(c=>[c.id,c]))
   const vinculos=await leerHistorial(supabase,'canales','id,user_id','id',[...catalogo.keys()])
   const porId=new Map(vinculos.map(row=>[row.id,row.user_id]))
   const grupos=new Map()
   for(const c of catalogo.values()){
     const user=porId.get(c.id)
     const key=user?'titular:'+user:'canal:'+c.id
     if(!grupos.has(key))grupos.set(key,{user,list:[]})
     grupos.get(key).list.push({...c,color:color(c),name:esc(titulo(c))})
   }
   const directorio=[...grupos.values()]
   // El código distingue los homónimos incluso en los selectores nativos sin color.
   const repeticiones=new Map()
   for(const c of catalogo.values()){
     const key=clean(titulo(c))
     repeticiones.set(key,(repeticiones.get(key)||0)+1)
   }
   for(const {list} of directorio){
     list.sort((a,b)=>titulo(a).localeCompare(titulo(b),'es')||String(a.codigo).localeCompare(String(b.codigo),'es'))
     for(const c of list){
       if(repeticiones.get(clean(titulo(c)))>1&&c.codigo){
         c.rotulo=titulo(c)+' · '+c.codigo
         c.name=esc(c.rotulo)
       }
     }
   }
   const actual=directorio.find(g=>g.list.some(c=>c.id===canal.id))
   if(actual&&(actual.user||null)!==(canal.user_id||null))throw new Error('Cambió la titularidad. Volvé a abrir el informe.')
   const business=actual?.list||[{...canal,color:color(canal),name:esc(titulo(canal))}]
   const idsLocales=business.map(c=>c.id)
   // La misma fuente de nombres que Administración → Canales, sólo para titulares agrupados.
   const titulares=directorio.filter(g=>g.list.length>1).map(g=>g.user)
   const rotulos=new Map()
   for(let i=0;i<titulares.length;i+=80){
     const {data,error}=await supabase.rpc('admin_listar_usuarios_2f').select('id,nombre_completo').in('id',titulares.slice(i,i+80))
     if(!error)for(const u of data||[])if(u.nombre_completo?.trim())rotulos.set(u.id,u.nombre_completo.trim())
   }
   for(const g of directorio){
     const titular=rotulos.get(g.user)
     g.nombre=g.list.length===1?titulo(g.list[0]):!titular?'Comercios del titular':
       /^comercios?\b/i.test(titular)?titular:'Comercios de '+titular
   }
   const nombre=actual?.nombre||titulo(canal)
   const [detalles,referencias]=await Promise.all([
     business.length>1?leerHistorial(supabase,'canales','id,user_id,activo,created_at,latitud,longitud','id',idsLocales):[canal],
     leerHistorial(supabase,'referencias','id,canal_id,codigo,punto_tipo,punto_ubicacion,punto_orden,created_at,activo','canal_id',idsLocales)
   ])
   for(const c of business){
     const d=detalles.find(row=>row.id===c.id)
     if(!d||business.length>1&&(!d.activo||d.user_id!==canal.user_id))throw new Error('Cambió la lista de comercios. Volvé a abrir el informe.')
     c.since=alta(d)
     const pair=[d.latitud,d.longitud]
     c.geo=pair.every((n,i)=>n!=null&&String(n).trim()!==''&&Math.abs(Number(n))<=(i?180:90))?pair.map(Number):null
     c.addr=esc(direccion(c)||'Localidad sin informar')+(c.geo?'':' · Sin coordenadas registradas')
     const propios=referencias.filter(r=>r.canal_id===c.id).sort((x,y)=>Number(esPrincipal(x))-Number(esPrincipal(y)) ||
       (x.punto_orden??Infinity)-(y.punto_orden??Infinity)||String(x.codigo).localeCompare(String(y.codigo),'es'))
     const labels=propios.map(r=>String(r.punto_ubicacion||(esPrincipal(r)?'Punto principal':r.codigo)||'Sin ubicación'))
     c.slots=propios.map((ref,i)=>{
       const label=labels[i]
       const raw=labels.indexOf(label)===labels.lastIndexOf(label)?label:label+' · '+ref.codigo
       return {c,ref,raw,name:esc(raw)}
     })
   }
   const codigos=referencias.map(r=>r.codigo).filter(Boolean)
   if(new Set(codigos).size!==codigos.length)throw new Error('No se puede atribuir una referencia a un único punto.')
   const [visitas,contactos]=await Promise.all([
     leerHistorial(supabase,'visitas','id,canal_ref,canal_via,created_at','canal_ref',codigos),
     leerHistorial(supabase,'contactos','id,nombre,canal_ref,canal_via,origen,created_at,estado,propiedad_id','canal_ref',codigos)
   ])
   const origenes=await leerOrigenes(supabase,visitas)
   const consultas=contactos.filter(consultaDigital)
   const ids=[...new Set(consultas.map(row=>row.propiedad_id).filter(Boolean))]
   const propiedades=await leerHistorial(supabase,'propiedades','id,titulo','id',ids)
   const titulos=new Map(propiedades.map(row=>[row.id,row.titulo]))
   const filtros=new URLSearchParams(location.search)
   const solicitado=filtros.get('comercio')
   let scope=business.length>1&&idsLocales.includes(solicitado)?solicitado:'all'
   let subset,slots,refs,indices,nombres,names,data,ultimo,compare=false
   const mapsLink=c=>c.geo?`<a class="geoLink" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=${c.geo.join(',')}">Abrir en Google Maps ${ic('arrow')}</a>`:''
   const atribucion='<a class="attr" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>'
   const host=document.createElement('div')
   host.id='informePasivo'
   host.hidden=true
   const root=host.attachShadow({mode:'open'})
   const $=q=>root.querySelector(q), $$=q=>Array.from(root.querySelectorAll(q))
   const css=document.createElement('link')
   css.rel='stylesheet'
   css.href=new URL('../css/informe-canal-pasivo.css?v=20261229-titular-3',import.meta.url).href
   const listo=new Promise((resolve,reject)=>{
     css.onload=resolve
     css.onerror=()=>reject(new Error('No se pudo abrir el diseño del informe. Volvé a cargar la página.'))
   })
   root.innerHTML=`<div id="app">
<div class="page">
<div class="mobile"><img src="../assets/logos/logo-horizontal-blanco.png" alt="Sur Patagonian"><span class="eyebrow">Informe de canal</span><button class="primary mobileExport" data-action="export" title="Descargar CSV de esta sección"><i data-ico="download"></i>Exportar</button></div>
<div class="headBar">
 <div class="pathTop"><a class="localBack" href="canales.html"><i data-ico="arrow" class="flip"></i>Canales</a><span class="sep"></span><span>Informe de canal</span></div>
 <div class="actions"><button class="primary" data-action="export" title="Descargar CSV de esta sección"><i data-ico="download"></i>Exportar</button></div>
</div>
<header class="profile">
 <div class="identity">
  <div class="who"><h1 id="company" tabindex="-1">${esc(nombre)}</h1><span class="tag">${business.length>1?'Canales pasivos':'Canal pasivo'}${canal.activo?'':' · Inactivo'}</span></div>
  <p id="ownerFacts"></p><ul id="businessNames" aria-label="Canales del titular"></ul>
 </div>
 <div class="locator" hidden>
  <div class="mapSurface">
   <div id="miniMapa" class="mapCanvas" aria-hidden="true"></div>
   <button id="plan" aria-label="Ampliar el mapa de ${esc(nombre)}" aria-haspopup="dialog">
    <span class="expandMap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5 M15 4h5v5 M20 15v5h-5 M4 15v5h5"/></svg></span>
   </button>
   <span class="mapError" hidden>Mapa no disponible</span>
  </div>
  <div class="mapStrip"></div>
 </div>
 <div id="chooser">
  <label for="findChannel">Cambiar de canal</label>
  <div class="chooserInput">
   <svg class="look" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
   <input id="findChannel" type="text" role="combobox" aria-controls="channelList" aria-expanded="false" aria-haspopup="listbox" aria-autocomplete="list" placeholder="Titular, local o dirección" autocomplete="off" spellcheck="false">
   <button id="clear" type="button" hidden aria-label="Limpiar búsqueda"><i data-ico="close"></i></button>
   <button id="toggle" aria-label="Mostrar canales" type="button" aria-controls="channelList" aria-expanded="false" tabindex="-1"><i data-ico="down"></i></button>
  </div>
  <div id="choices" hidden>
   <div class="chooserCaption"><span>Canales pasivos</span><span id="howMany" aria-live="polite"></span></div>
   <div id="channelList" role="listbox" aria-label="Canales pasivos"></div>
   <div id="noMatch" hidden>Sin coincidencias.<button class="link" type="button" id="restoreList">Ver todos</button></div>
  </div>
 </div>
</header>
<div class="tabs" role="tablist" aria-label="Secciones del informe"></div>
<div class="period"><div id="quick" class="group" role="group" aria-label="Período del informe"></div><label class="picker" id="scopeBox" hidden><select id="scope" aria-label="Comercio del informe"></select><i data-ico="down"></i></label><button id="dates" class="outlined" data-action="dates" aria-haspopup="dialog"><i data-ico="calendar"></i><span></span><i data-ico="down" class="chev"></i></button></div>
<div id="contextLine" hidden></div><div class="sro" role="status" id="status"></div>
<section id="view" role="tabpanel" tabindex="0"></section>
<footer class="foot"><span id="codigo"></span><span>Horarios de Argentina · UTC−3</span></footer>
</div>
<dialog id="dialog" aria-labelledby="dialogName"><div class="spread"><h2 id="dialogName"></h2><button class="close" data-action="close" aria-label="Cerrar"><i data-ico="close"></i></button></div><div id="content"></div></dialog>
</div>`
   root.prepend(css)
   const main=document.querySelector('.admin-main')
   main.append(host)
   await listo

   const paths={
    calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4',pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1116 0Zm-5 0a3 3 0 11-6 0 3 3 0 116 0Z',
    link:'M10 13a5 5 0 007.6.6l3-3a5 5 0 00-7.1-7l-1.7 1.7M14 11a5 5 0 00-7.6-.6l-3 3a5 5 0 007.1 7l1.7-1.7',
    qr:'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM14 14h3v3h4m-7 4v-2m7-5v-1m-2 8h2',msg:'M4 4h16q2 0 2 2v10q0 2-2 2H8l-6 4V6q0-2 2-2ZM7 9h10M7 13h7',
    chart:'M3 3v18h18M6 16l5-6 4 3 6-8',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',clock:'M21.5 12a9.5 9.5 0 11-19 0 9.5 9.5 0 1119 0ZM12 6v6l4 2',next:'m9 5 7 7-7 7',arrow:'M4 12h16m-6-6 6 6-6 6',down:'m5 9 7 7 7-7',download:'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',close:'M5 5l14 14M19 5 5 19',info:'M22 12a10 10 0 11-20 0 10 10 0 1120 0ZM12 11v5m0-9v.5',table:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11'}
   const ic=(name,cl='')=>`<svg class="ic ${cl}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${paths[name]}"/></svg>`
   $$('[data-ico]').forEach(e=>e.outerHTML=ic(e.dataset.ico,e.className))
   const dot=c=>`<i class="d" style="--color:var(--${c})"></i>`
   const days=86400000, num=d=>Date.parse(d+'T00:00:00Z')/days, iso=n=>new Date(n*days).toISOString().slice(0,10)
   const pct=(a,b)=>b?Math.round(100*a/b)+'%':'—', plural=(n,word)=>`${n} ${word}${n===1?'':'s'}`,hour=h=>String(h).padStart(2,'0')+':00',hoursText=h=>hour(h)+' – '+hour(h+1)
   const months='ene feb mar abr may jun jul ago sep oct nov dic'.split(' ')
   const month=n=>new Date(n*days).getUTCMonth(), day=n=>new Date(n*days).getUTCDate()
   const year=n=>new Date(n*days).getUTCFullYear(), monthKey=n=>year(n)*12+month(n)
   const label=n=>`${day(n)} ${months[month(n)]}`,dayText=n=>`${label(n)} ${year(n)}`
   function span(a,b){
    if(a===b)return dayText(a)
    if(year(a)!==year(b))return `${dayText(a)} – ${dayText(b)}`
    return `${month(a)===month(b)?day(a):label(a)} – ${dayText(b)}`
   }
   const tabs=['Resumen','Puntos QR','Horarios','Consultas'],icons=['grid','qr','clock','msg']
   const end=local(Date.now()).date
   const byDate=new Map()
   const fechasPorRegistro=new WeakMap()
   function momento(row){
     if(!fechasPorRegistro.has(row))fechasPorRegistro.set(row,local(row.created_at))
     return fechasPorRegistro.get(row)
   }
   const activeDay=x=>x.porQR||x.porEnlace
   function agregar(row,esConsulta){
     const id=indices.get(row.canal_ref)
     if(id===undefined||!row.created_at)return
     const via=row.canal_via===null?origenes.get(row.id):row.canal_via
     if(!esConsulta&&via!=='qr'&&via!=='link')return
     const {date,hour}=momento(row)
     if(date>end)return
     if(!byDate.has(date))byDate.set(date,{date,qr:slots.map(()=>[]),l:0,porQR:0,porEnlace:0,consultas:[],parts:new Map()})
     const dia=byDate.get(date),shop=slots[id].c
     if(!dia.parts.has(shop))dia.parts.set(shop,{q:0,l:0,porQR:0,porEnlace:0,c:0,cl:0})
     const part=dia.parts.get(shop)
     if(esConsulta){
       dia.consultas.push(row);part.c++
       if(row.canal_via==='link')part.cl++
       return
     }
     // La actividad lleva la fecha de la página y el origen de su ingreso.
     // Los horarios, los escaneos y la conversión miden solo aperturas reales.
     const origen=via==='qr'?'porQR':'porEnlace'
     dia[origen]++;part[origen]++
     if(row.canal_via==='qr'){dia.qr[id].push(hour);part.q++}
     else if(row.canal_via==='link'){dia.l++;part.l++}
   }
   function setup(){
     subset=business.filter(c=>scope==='all'||scope===c.id)
     slots=subset.flatMap(c=>c.slots)
     refs=slots.map(p=>p.ref)
     indices=new Map(refs.map((r,i)=>[r.codigo,i]).filter(([codigo])=>codigo))
     nombres=slots.map(p=>subset.length>1?titulo(p.c)+' · '+p.raw:p.raw)
     names=nombres.map(n=>esc(n))
     byDate.clear()
     visitas.forEach(row=>agregar(row,false))
     consultas.forEach(row=>agregar(row,true))
     data=[...byDate.values()].sort((x,y)=>x.date-y.date)
     ultimo=data.filter(activeDay).at(-1)
   }
   // Compartir el período del titular aun al elegir un local que abrió más tarde.
   let start=end
   for(const c of business)start=Math.min(start,c.since??end)
   for(const list of [referencias,visitas,consultas]){
     for(const row of list)if(row.created_at)start=Math.min(start,momento(row).date)
   }
   setup()
   const sum=(list,f)=>list.reduce((s,x)=>s+f(x),0)
   function stats(a,b){
    const r=[]
    for(let i=a;i<=b;i++)if(byDate.has(i))r.push(byDate.get(i))
    const p=names.map((_,i)=>sum(r,x=>x.qr[i].length))
    const q=sum(p,n=>n), l=sum(r,x=>x.l)
    const casos=r.flatMap(x=>x.consultas),cp=names.map(()=>0)
    let cl=0
    for(const row of casos){
      if(row.canal_via==='qr')cp[indices.get(row.canal_ref)]++
      else cl++
    }
    const parts=subset.map(shop=>{
      const total=k=>sum(r,x=>x.parts.get(shop)?.[k]||0)
      const porQR=total('porQR'),porEnlace=total('porEnlace')
      return {shop,q:total('q'),l:total('l'),porQR,porEnlace,t:porQR+porEnlace,c:total('c'),cl:total('cl')}
    })
    const porQR=sum(r,x=>x.porQR),porEnlace=sum(r,x=>x.porEnlace)
    return {a,b,r,p,q,l,ingresos:q+l,porQR,porEnlace,t:porQR+porEnlace,casos,c:casos.length,cp,cl,parts}
   }
   const modoInicial=(a,b)=>monthKey(b)-monthKey(a)>=2?30:b-a>=60?7:1
   let a=start,b=end,tab=0,point=-1,mode=modoInicial(a,b),chosen=null,visible=[true,true],s,series=[]
   // Al cambiar de canal, «Todo» pasa a cubrir el historial propio del nuevo canal.
   tab=Math.max(0,tabs.indexOf(filtros.get('seccion')))
   const desde=num(filtros.get('desde')), hasta=num(filtros.get('hasta'))
   if(Number.isInteger(desde)&&Number.isInteger(hasta)&&desde<=hasta&&hasta<=end){
     if(hasta>=start){
       a=Math.max(start,desde)
       b=hasta
       mode=modoInicial(a,b)
     }
     if(desde<start){
       const aviso=document.createElement('p')
       aviso.className='caption'
       aviso.textContent=hasta<start?'El período elegido es anterior al alta de este canal. Se muestra todo su historial.':'El período se ajustó al inicio del historial de este canal.'
       $('.period').after(aviso)
       aviso.id='ajusteFechas'
     }
   }
   const dayLabel=n=>year(start)===year(end)?label(n):dayText(n)
   const groups=[[0,'Todo'],[90,'90 días'],[30,'30 días'],[7,'7 días'],[1,'Hoy']]
   const btn=(act,title,cl='',val='',attrs='')=>`<button class="${cl}" data-action="${act}" data-val="${val}" ${attrs}>${title}</button>`
   $('.tabs').innerHTML=tabs.map((t,i)=>btn('tab',ic(icons[i])+t,'',i,`role="tab" aria-controls="view" id="tab${i}"`)).join('')
   $('#quick').innerHTML=groups.map(([i,t])=>btn('range',t,'',i)).join('')
   const note=t=>`<div class="note">${ic('info')}<span>${t}</span></div>`,go=(i,txt)=>btn('tab',txt+' '+ic('arrow'),'link arrow',i)
   const card=(t,cls='')=>`<section class="card ${cls}">${t}</section>`
   const track=(n,d,c='qr')=>`<div class="track" aria-hidden="true"><i style="--bar:var(--${c});width:${d?100*n/d:0}%"></i></div>`
   const zero=(ico,title,desc,reset=true)=>`<div class="empty">${ic(ico)}<h2>${title}</h2><p>${desc}</p>${reset&&(a!==start||b!==end)?btn('range','Ver todo el historial','secondary',0):''}</div>`
   const last=i=>s.r.filter(r=>r.qr[i].length).at(-1)?.date
   const more=(title,inside)=>card(`<details><summary>${title}${ic('down')}</summary>${inside}</details>`,'expand')
   const explanation=()=>more('Cómo se cuentan las interacciones',"<p class=\"explain\">Cada ingreso y las páginas vistas a partir de él se suman al QR o al enlace de origen. La conversión se calcula sobre los ingresos.</p>")
   function build(){
    series=[]
    for(let i=a;i<=b;){
      const to=Math.min(b,mode===30?Date.UTC(year(i),month(i)+1,0)/days:mode===7?i+6-(new Date(i*days).getUTCDay()+6)%7:i)
      series.push(stats(i,to));i=to+1
    }
   }

   const lastActive=()=>s.r.filter(activeDay).at(-1)

   const displayPct=(n,d)=>d?(100*n/d).toLocaleString('es-AR',{maximumFractionDigits:1})+'%':'—'
   const totalCount=(i)=>s.r.filter(r=>r.qr[i].length).length


   function factBlock(){
    const line=(n,c,k)=>`<div class="via">${dot(c)}<span>${k}</span><b>${n}</b><small>${pct(n,s.t)}</small></div>`
    return `<section class="fact"><h2>Interacciones</h2><div class="bignum">${s.t}</div><div class="mix" aria-hidden="true"><i style="width:${s.t?s.porQR*100/s.t:0}%"></i><i style="width:${s.t?s.porEnlace*100/s.t:0}%"></i></div>
    ${line(s.porQR,'qr','Por QR')}${line(s.porEnlace,'link','Por enlace')}
    <button class="outcome" data-action="tab" data-val="3">${ic('msg')}<span>Consultas web</span><b>${s.c}</b>${ic('next')}</button></section>`
   }
   function hoursFor(i){
    const h=Array(24).fill(0)
    s.r.forEach(v=>(i===-1?v.qr.flat():v.qr[i]).forEach(t=>h[t]++))
    return h
   }
   function peakOverview(){
    const h=hoursFor(-1),max=Math.max(...h),hi=h.map((n,i)=>n===max?i:-1).filter(i=>i>=0)
    return card(`<div class="spread"><h2>${hi.length===1?'Hora con más escaneos':'Horas con más escaneos'}</h2>${btn('hours',ic('arrow'),'roundlink',-1,'aria-label="Ver horarios de todos los puntos"')}</div>${s.q?`<div class="spread peakhigh"><div><div class="peakname">${hi.length===1?hoursText(hi[0]):hi.map(v=>v+' h').join(' · ')}</div><small>${max} de ${plural(s.q,'escaneo')}${hi.length>1?' por hora pico':''}</small></div><div class="minigraph" aria-hidden="true">${h.map((v,i)=>`<i style="height:${Math.max(3,v/max*100)}%;background:${v===max?'#82e5a6':v?'#52be7d9e':'#ffffff33'}"></i>`).join('')}</div></div>`:'<p class="explain">Sin lecturas físicas en este período.</p>'}`,'atglance')
   }
   function breakdown(){
    if(subset.length===1)return ''
    return `<section class="breakdown"><div class="distrib"><h3>Por comercio</h3><span>${dot('qr')} QR</span><span>${dot('link')} Enlace</span><span>Interacciones</span><span>Consultas</span><span></span></div>`+
    s.parts.map(({shop:c,porQR:q,porEnlace:l,t,c:count})=>`<button class="distrib" data-action="local" data-ref="${c.id}" aria-label="Ver solo ${c.name}, ${nice(t,'interacción','interacciones')} y ${nice(count,'consulta')}"><span>${mark(c)}${c.name}</span><span>${q}</span><span>${l}</span><strong>${t}</strong><span><span class="mobText">${q} por QR · ${l} por enlace · </span>${count}<span class="mobText"> ${count===1?'consulta':'consultas'}</span></span>${ic('next')}</button>`).join('')+'</section>'
   }
   function pointsOverview(){
    return card(`<div class="spread"><h2>Escaneos por punto QR</h2>${btn('tab',ic('arrow'),'roundlink',1,'aria-label="Comparar puntos QR"')}</div>`+
      slots.map(({c,name},i)=>`<button class="place" data-action="hours" data-val="${i}" aria-label="Ver horarios de ${names[i]}, ${nice(s.p[i],'escaneo')}"><span>${name}${subset.length>1?`<small>${mark(c)}${c.name}</small>`:''}</span><span class="track" aria-hidden="true"><i style="width:${s.q?100*s.p[i]/s.q:0}%"></i></span><b>${s.p[i]}</b><small>${pct(s.p[i],s.q)}</small></button>`).join(''),'atglance')
   }
   function summaryPage(){
    build()
    const periodOpts=[[1,'Diaria'],[7,'Semanal'],[30,'Mensual']].filter(([i])=>i===1||i===7&&b-a>=7||i===30&&monthKey(a)!==monthKey(b))
    const head=`<div class="title"><h2>Evolución</h2>${periodOpts.length>1?`<label class="picker"><select id="interval" aria-label="Agrupar actividad">${periodOpts.map(([i,t])=>`<option value="${i}" ${mode===i?'selected':''}>${t}</option>`).join('')}</select>${ic('down')}</label>`:''}</div>`
    const compareBtn=subset.length>1?btn('compare',ic('chart')+(compare?'Ver total':'Comparar comercios'),'compareBtn','','aria-pressed="'+compare+'"'):''
    const legend=compare?subset.map((c,i)=>`<span class="swatch pat${i%3}" style="--channel:${c.color}">${c.name}</span>`).join(''):['Interacciones','Consultas'].map((x,i)=>btn('series',dot(i?'gold':'blue')+x,'',i,`aria-pressed="${visible[i]}"`)).join('')
    const plot=s.t||s.c?`${head}<div class="plot" tabindex="0" role="group" aria-label="Evolución ${compare?'de interacciones por comercio':'del período'}. Usá las flechas para recorrer fechas. Enter abre un mes o semana."><svg class="graph" aria-hidden="true"></svg><i class="guide" hidden></i><div class="tip" aria-live="polite" hidden></div></div>
    <div class="legend${compare?' comparing':''}">${legend}${compareBtn}${btn('table',ic('table')+'<span>Ver tabla</span>','data','','aria-label="Ver tabla de evolución"')}</div>`:zero('chart','Sin actividad en estas fechas',subset.every(c=>c.since!=null&&b<c.since)?'Este comercio todavía no estaba dado de alta.':ultimo?`La última interacción del historial fue el ${dayText(ultimo.date)}.`:'Probá con un período más amplio.')
    const active=s.r.filter(x=>activeDay(x)||x.consultas.length).reverse()
    const base=card(`<div class="overview">${factBlock()}<section class="chartcard">${plot}</section></div>`+
    (lastActive()?`<div class="plotfoot"><span>${ic('calendar')}Última interacción <b>${dayText(lastActive().date)}</b></span>${mode!==1?`<small>${mode===30?'Tocá un mes':'Tocá una semana'} para ver los días.</small>`:''}</div>`:'')+breakdown(),'prime')
    const recent=active.length?more('Actividad por fecha',`<div class="tablewrap"><table class="dateLog"><thead><tr><th>Fecha</th><th>QR</th><th>Enlace</th><th>Total</th><th>Consultas</th></tr></thead><tbody>${active.map(x=>`<tr><td>${dayLabel(x.date)}</td><td>${x.porQR}</td><td>${x.porEnlace}</td><td><b>${x.porQR+x.porEnlace}</b></td><td>${x.consultas.length}</td></tr>`).join('')}</tbody></table></div>`):''
    return base+(s.q?`<div class="equal">${pointsOverview()}${peakOverview()}</div>`:'')+recent+explanation()
   }
   function pointsPage(){
    const topTime=i=>{
      const h=hoursFor(i),max=Math.max(...h)
      return max?h.map((n,t)=>n===max?t+' h':'').filter(Boolean).join(' · '):'—'
    }
    const perShop=s.parts.map(({shop:c,q})=>{
      const own=slots.map((p,i)=>({...p,slot:i})).filter(p=>p.c===c)
      return `<section class="storeGroup"><div class="storeHead">${mark(c)}<div><h3>${c.name}</h3><small>${c.addr}${c.since==null?'':' · Alta '+dayText(c.since)}</small></div><b>${b<c.since?'Sin alta en el período':nice(q,'escaneo')}</b></div>
      ${own.length?'':'<p class="explain">Sin puntos QR registrados.</p>'}${own.map(({name,slot:i})=>`<div class="ptrow"><div class="ptTitle"><b>${name}</b><span>${q?displayPct(s.p[i],q)+' del local':'Sin lecturas'}</span>${track(s.p[i],q)}</div>
      ${[['Escaneos',b<c.since?'—':s.p[i]],['Última lectura',last(i)?dayLabel(last(i)):'—'],['Días con lecturas',b<c.since?'—':totalCount(i)],['Hora pico',topTime(i)],['Consultas',b<c.since?'—':s.cp[i]],['Conversión',displayPct(s.cp[i],s.p[i])]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}
      ${btn('hours','Horarios'+ic('next'),'link',i,`aria-label="Ver horarios de ${names[i]}"`)}</div>`).join('')}</section>`
    }).join('')
    return card(`<div class="spread"><h2>Puntos QR</h2><span class="muted">${nice(s.q,'escaneo')} · ${nice(slots.length,'punto')}</span></div>${perShop}`,'pointsGrid')+
    more('Ubicaciones y alta de los puntos',subset.map(c=>{
      const plano=c.id===canal.id&&hayPlano?' · Plano del local cargado':''
      const puntos=slots.map((p,i)=>{
        if(p.c!==c)return ''
        const ref=p.ref,inicio=alta(ref)
        const altaPunto=inicio==null?'Alta sin fecha':'Alta el '+dayText(inicio)
        const info=[esPrincipal(ref)?'Principal':ref.punto_tipo,ref.codigo,ref.activo===false?'Inactivo':''].filter(Boolean).map(esc).join(' · ')
        const periodo=inicio!=null&&inicio<=end-29?nice(stats(inicio,inicio+29).p[i],'escaneo')+' en sus primeros 30 días':''
        return `<div class="line"><div><h3>${p.name}</h3><p class="pointcode">${info}</p><p class="pointcode">${altaPunto}</p></div><p>${periodo}</p></div>`
      }).join('')
      return `<div class="placeAddress">${mark(c)}<div><b>${c.name}</b><small>${c.addr}${plano}</small></div>${mapsLink(c)}</div>${puntos}`
    }).join('')+`<p class="explain">Titular · ${esc(rotulos.get(canal.user_id)||(canal.user_id?canal.email||'Sin nombre registrado':'Sin titular'))}</p>`)
   }

   const bands=[['Madrugada',0,6],['Mañana',6,12],['Tarde',12,19],['Noche',19,24]],week=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo']
   function clockData(){
    let hours=Array(24).fill(0),days=Array(7).fill(0),dates=Array.from({length:24},()=>[])
    for(const row of s.r){
     for(const t of point<0?row.qr.flat():row.qr[point]){
       hours[t]++
       days[(new Date(row.date*86400000).getUTCDay()+6)%7]++
       dates[t].push(row.date)
     }
    }
    const max=Math.max(...hours),total=sum(hours,n=>n),peak=hours.map((n,i)=>n===max?i:-1).filter(i=>i>=0)
    return {hours,days,dates,max,total,peak}
   }

   function hoursPage(){
    const {hours,days,max,total,peak}=clockData()
    if(!names.length)return card(zero('clock','Sin puntos QR','Este canal todavía no tiene puntos registrados.',false))
   const filter=`<div class="selbox"><div><h2>Horarios de escaneo</h2><p class="caption">Hora de Argentina · ${nice(total,'lectura')} en el período</p>${point>=0&&subset.length>1?`<p class="activePlace">${mark(slots[point].c)}${slots[point].c.name}</p>`:''}</div>
    <label id="selectPoint" class="picker ${point>=0?'active':''}"><select aria-label="Punto QR para los horarios" id="pointSelect"><option value="-1">Todos los puntos QR</option>${names.map((n,i)=>`<option value="${i}" ${point===i?'selected':''}>${n}</option>`).join('')}</select>${ic('down')}</label></div>`
    if(!total)return filter+card(zero('clock','Sin escaneos en estas fechas',`${point===-1?'El canal':names[point]} no registró lecturas en el período.`)+(s.q?btn('point','Mostrar todos los puntos','secondary',-1):''))
    if(chosen===null)chosen=peak[0]
    const parts=bands.map(([name,x,y],i)=>{
      const n=sum(hours.slice(x,y),j=>j)
      return btn('part',`<span>${name}<small>${x} a ${y} h</small></span><span class="track"><i style="width:${100*n/total}%"></i></span><b>${n}</b><small>${pct(n,total)}</small>`,'part',i,`aria-pressed="${chosen>=x&&chosen<y}"`)
    }).join('')
    const night=bands.find(([_,x,y])=>chosen>=x&&chosen<y)
    const items=hours.map((v,i)=>i>=night[1]&&i<night[2]?btn('hour',`<span>${hoursText(i)}</span><span class="track"><i style="width:${100*v/max}%"></i></span><b>${v}</b>`,'perHour',i,`aria-pressed="${chosen===i}"`):'').join('')
    const daily=week.map((name,i)=>`<div class="band"><span>${name}</span>${track(days[i],Math.max(...days))}<span>${days[i]}</span></div>`).join('')
    return filter+`<div class="equal">${card(`<h3>${peak.length===1?'Hora pico':'Horas pico'}</h3><p class="pic">${peak.length===1?hoursText(peak[0]):peak.map(x=>x+' h').join(' · ')}</p><p class="muted">${max} de ${plural(total,'escaneo')}${peak.length>1?' en cada hora pico':''}</p><div class="parts"><h3>Franja horaria</h3>${parts}</div>`,'hourpick')}${card(`<h2>${night[0]}</h2><p class="caption">Elegí una hora para ver las fechas.</p><div class="perlist">${items}</div><div id="selectedhour" class="selectedhour" aria-live="polite"></div>`,'hourpick')}</div>`+
    more('Escaneos por día de la semana',`<div class="barlist">${daily}</div>`)+(total<15?note('Con pocas lecturas, un escaneo puede cambiar la hora pico.'):'')
   }
   function hourDetail(){
    const {dates,hours}=clockData(),conteo=new Map()
    for(const d of dates[chosen])conteo.set(d,(conteo.get(d)||0)+1)
    const byDay=[...conteo].map(([d,n])=>dayLabel(d)+' ('+n+')')
    $('#selectedhour').innerHTML=`<b>${plural(hours[chosen],'escaneo')}</b><span>${byDay.join(' · ')}</span>`
    $$('[data-action=hour]').forEach(e=>e.setAttribute('aria-pressed',+e.dataset.val===chosen))
   }
   function resultados(){
     return s.parts.flatMap(({shop:c,l,cl})=>[
       ...slots.flatMap((p,i)=>p.c===c?[[nombres[i],s.p[i],s.cp[i]]]:[]),
       [subset.length>1?titulo(c)+' · Enlace':'Enlace',l,cl]
     ])
   }
   function consultPage(){
    const row=(nm,t,n)=>`<tr><td>${nm}</td><td>${t}</td><td>${n}</td><td>${displayPct(n,t)}</td></tr>`
    const per=s.parts.map(({shop:c,l,cl})=>`<tr class="merchant"><th colspan="4">${mark(c)}${c.name}</th></tr>`+slots.map((p,i)=>p.c===c?row(dot('qr')+' '+p.name,s.p[i],s.cp[i]):'').join('')+row(dot('link')+' Enlace',l,cl)).join('')
    const detalle=s.c?s.casos.slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).map(row=>{
      const p=slots[indices.get(row.canal_ref)]
      const origen=mark(p.c)+p.c.name+' · '+(row.canal_via==='qr'?'QR · '+p.name:'Enlace')
      const etapa=estados[row.estado]?.label||row.estado||'Sin etapa'
      return `<div class="line caso"><div><h3>${esc(row.nombre||'Sin nombre')}</h3><p>${esc(titulos.get(row.propiedad_id)||'Sin propiedad indicada')}</p><small>${dot(row.canal_via)} ${origen}</small></div><div><b>${esc(etapa)}</b><p>${esc(fechaHora(row.created_at))} · ${year(local(row.created_at).date)}</p></div></div>`
    }).join(''):`<p class="explain">Cuando hay consultas, Administración ve la fecha, el cliente, la propiedad, la vía de ingreso, el punto QR cuando corresponde y la etapa del CRM. El comercio ve estadísticas anónimas.</p>`
    const explicacion=!s.ingresos?'La conversión se calcula cuando hay ingresos por QR o enlace.':s.c?'Cada consulta web se atribuye al QR o enlace registrado al recibirla.':'No se registraron consultas web atribuidas al canal en este período.'
    return card(`<h2>Consultas web</h2><div class="flow"><div><strong>${s.ingresos}</strong> ${s.ingresos===1?"Ingreso":"Ingresos"}</div>${ic('arrow')}<div><strong style="color:var(--gold)">${s.c}</strong> ${s.c===1?"Consulta":"Consultas"}</div>${ic('arrow')}<div><strong>${displayPct(s.c,s.ingresos)}</strong> Conversión</div></div>
    <p class="explain">${explicacion}</p>
    ${a!==start||b!==end?btn('range','Ver todo el historial','link',0):''}`,'querybox')+
   card(`<h2>Origen de las consultas</h2><div class="tablewrap"><table><thead><tr><th>Origen</th><th>Ingresos</th><th>Consultas</th><th>Conversión</th></tr></thead><tbody>${per}</tbody><tfoot>${row('Total',s.ingresos,s.c)}</tfoot></table></div>`)+
    more('Información de cada consulta',detalle)+explanation()
   }

   function activityTable(){
    const report='<th>QR</th><th>Enlace</th>'
    const cells=d=>`<td>${d.porQR}</td><td>${d.porEnlace}</td><td>${d.t}</td><td>${d.c}</td>`
    if(compare){
      const group=(v,title)=>`<tbody><tr class="periodRow"><th scope="rowgroup" colspan="3">${title}</th></tr>`+v.parts.map(p=>`<tr><td>${mark(p.shop)}${p.shop.name}</td><td>${p.t}</td><td>${p.c}</td></tr>`).join('')+'</tbody>'
      const rows=group(s,'Período completo')+(series.length>1?series.map(v=>group(v,span(v.a,v.b))).join(''):'')
      modal('Actividad por comercio',`<p class="caption">${esc(nombre)} · ${span(a,b)}</p><div class="seriesTable"><table><thead><tr><th>Comercio</th><th>Interacciones</th><th>Consultas</th></tr></thead>${rows}<tfoot><tr><td>Total</td><td>${s.t}</td><td>${s.c}</td></tr></tfoot></table></div>`)
      return
    }
    modal('Actividad por fecha',`<p class="caption">${subset.length===1?subset[0].name:esc(nombre)} · ${span(a,b)}</p><div class="seriesTable"><table><thead><tr><th>Fecha</th>${report}<th>Total</th><th>Consultas</th></tr></thead><tbody>${series.map(v=>`<tr><td>${span(v.a,v.b)}</td>${cells(v)}</tr>`).join('')}</tbody><tfoot><tr><td>Total</td>${cells(s)}</tr></tfoot></table></div>`)
   }
   function graphLines(series,x,y,base,step,mode){
    const len=series.length
    const sets=compare?subset.map((shop,i)=>({key:d=>d.parts[i].t,color:shop.color,style:['','7 4','2 4'][i%3],name:shop.name})):[
     {key:d=>d.t,color:'#7aaeff',name:'Interacciones',area:true},
     {key:d=>d.c,color:'#e8c96a',name:'Consultas',thin:true}
    ].filter((item,i)=>visible[i])
    const shapes=sets.map((item,index)=>{
      let d='',dots='',tags=''
      for(let i=0;i<len;i++){
        const value=item.key(series[i]),px=x(i),py=y(value)
        if(i===0)d=`M${px} ${py}`
        else d+=` C${x(i-1)+step*.38} ${y(item.key(series[i-1]))} ${px-step*.38} ${py} ${px} ${py}`
        if((value||len===1)&&(step>6||mode===1))dots+=`<circle cx="${px}" cy="${py}" r="${len===1?4:3.4}" fill="${item.color}" stroke="#11151a" stroke-width="1.3"/>`
        if((mode===30&&step>Math.max(40,String(value).length*10+18)||len===1)&&(!index||value>0)&&sets.length<=2){
          const offset=index&&Math.abs(y(sets[0].key(series[i]))-py)<29?(i===len-1?-1:1)*Math.min(step*.36,23):0
          tags+=`<text class="valueText" style="fill:${item.color}" x="${px+offset}" y="${py-10}" text-anchor="middle">${value}</text>`
        }
      }
      return (item.area?`<path fill="url(#area)" d="${d} L${x(len-1)} ${base} H${x(0)}Z"/>`:'')+`<path d="${d}" fill="none" stroke="${item.color}" stroke-width="${item.thin?1.6:2.15}" stroke-dasharray="${item.style||'none'}" stroke-linecap="round"/>${dots}${tags}`
    }).join('')
    return {shapes,sets}
   }
   function draw(){
    const el=$('.plot')
    if(!el)return
    const svg=el.querySelector('svg'),w=el.clientWidth,h=el.clientHeight
    if(w<10)return
    const len=series.length, variosAnios=year(a)!==year(b)
    const max=Math.max(1,...series.map(x=>compare?Math.max(...x.parts.map(p=>p.t)):Math.max(visible[0]?x.t:0,visible[1]?x.c:0)))
    const stepBase=10**Math.floor(Math.log10(max/5))
    const dy=Math.max(1,[1,2,3,5,10].map(n=>n*stepBase).find(n=>n>=max/5))
    const limit=Math.max(2,Math.ceil(max/dy))*dy
    const pad=Math.max(18,10+String(max).length*4)
    const l=pad+8+String(limit).length*8,r=w-pad,base=h-32,top=26,step=(r-l)/Math.max(1,len-1)
    const x=i=>len===1?(r+l)/2:l+i*step,y=n=>base-(base-top)*n/limit
    let grid='',labels=''
    for(let n=0;n<=limit;n+=dy)grid+=`<path d="M${l} ${y(n)}H${r}" stroke="#ffffff12"/><text text-anchor="end" x="${l-pad}" y="${y(n)+4}">${n}</text>`
    const gap=(mode===30?43:75)+(variosAnios?32:0)
    const ticks=Math.min(len,Math.max(2,1+Math.floor((r-l)/gap)))
    for(let t=0;t<ticks;t++){
      const i=Math.round((len-1)*t/Math.max(1,ticks-1)),px=x(i),inicio=series[i].a
      const txt=(mode===30?months[month(inicio)].toUpperCase():label(inicio))+(variosAnios?' '+String(year(inicio)).slice(-2):'')
      const anchor=len===1||mode===30&&!variosAnios?'middle':!t?'start':t===ticks-1?'end':'middle'
      labels+=`<path d="M${px} ${top}V${base}" stroke="#ffffff09"/><text x="${px}" text-anchor="${anchor}" y="${base+21}">${txt}</text>`
    }
   const {sets,shapes}=graphLines(series,x,y,base,step,mode)
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`)
    svg.innerHTML=`<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7aaeff" stop-opacity=".32"/><stop offset="1" stop-color="#7aaeff" stop-opacity=".015"/></linearGradient></defs>${grid}${labels}${shapes}`
    const tip=el.querySelector('.tip'),guide=el.querySelector('.guide');let index=0
    const hide=()=>{tip.hidden=guide.hidden=true}
    hide()
    const show=i=>{
      index=Math.max(0,Math.min(len-1,i))
      const v=series[index],px=x(index);guide.hidden=tip.hidden=false;guide.style.left=px+'px'
   tip.innerHTML=`<b>${span(v.a,v.b)}</b>${sets.map(k=>`<div><span>${k.name}</span><strong>${k.key(v)}</strong></div>`).join('')}${!compare&&visible[0]?`<div>QR · ${v.porQR} &nbsp; Enlace · ${v.porEnlace}</div>`:''}`
      tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,px>w/2?px-tip.offsetWidth-9:px+9))+'px'
    }
    const hit=e=>show(Math.round((e.clientX-el.getBoundingClientRect().left-l)/step))
    const openPoint=i=>{
       if(mode===1)return
       const item=series[Math.max(0,Math.min(len-1,i))]
       if(!item)return
       changeRange(item.a,item.b);$('#dates').focus({preventScroll:true})
    }
    el.onclick=e=>{if(mode!==1)openPoint(Math.round((e.clientX-el.getBoundingClientRect().left-l)/step));else hit(e)}
    el.onpointermove=hit;el.onpointerdown=hit;el.onpointerleave=e=>{if(e.pointerType==='mouse')hide()};el.onblur=hide
    el.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();show(e.key==='Home'?0:e.key==='End'?len-1:index+(e.key==='ArrowLeft'?-1:1))}if(e.key==='Enter'){e.preventDefault();openPoint(index)}if(e.key==='Escape')hide()}
   }



   const observer=new ResizeObserver(draw)
   function render(){
    s=stats(a,b)
    $('#scopeBox').classList.toggle('active',scope!=='all')
    $('#contextLine').hidden=scope==='all'
    $('#contextLine').innerHTML=scope==='all'?'':`<b>${mark(subset[0])}${subset[0].name}</b>${btn('all',ic('arrow')+'Ver todos los comercios','link')}`
    const index=$('#tab'+tab)
    $$('.tabs button').forEach((e,i)=>{e.setAttribute('aria-selected',i===tab);e.tabIndex=i===tab?0:-1})
    $$('#quick button').forEach(e=>{const n=+e.dataset.val;e.setAttribute('aria-pressed',b===end&&a===(n?end-n+1:start)&&(!n||a!==start))})
    $('#dates span').textContent=span(a,b);$('#dates').setAttribute('aria-label','Elegir fechas · '+span(a,b))
    $('#view').setAttribute('aria-labelledby',index.id)
    observer.disconnect()
    $('#view').innerHTML=[summaryPage,pointsPage,hoursPage,consultPage][tab]()
    if($('.plot')){draw();observer.observe($('.plot'))}
    if($('#selectedhour'))hourDetail()
    $('#status').textContent=tabs[tab]+' · '+span(a,b)+' · '+s.t+(s.t===1?' interacción y ':' interacciones y ')+plural(s.c,'consulta')
   }
   function aplicarFiltrosEnURL(url){
    const params=url.searchParams
    if(tab)params.set('seccion',tabs[tab])
    else params.delete('seccion')
    if(a!==start||b!==end){
      params.set('desde',iso(a))
      params.set('hasta',iso(b))
    }else{
      params.delete('desde')
      params.delete('hasta')
    }
   }
   function guardarFiltros(){
    const url=new URL(location.href)
    aplicarFiltrosEnURL(url)
    if(scope==='all')url.searchParams.delete('comercio')
    else url.searchParams.set('comercio',scope)
    if(url.href!==location.href)history.replaceState(history.state,'',url)
   }
   function viewTab(i,move=true){
    tab=i
    render()
    guardarFiltros()
    if(move&&$('.tabs').getBoundingClientRect().top<0)$('.tabs').scrollIntoView({block:'start'})
   }
   function changeRange(x,y){
    $("#ajusteFechas")?.remove()
    a=x;b=y;mode=modoInicial(a,b);chosen=null;visible=[true,true]
    render()
    guardarFiltros()
    if($('.period').getBoundingClientRect().top<0)$('.tabs').scrollIntoView({block:'start'})
   }
   function setScope(id){
     if(id!=='all'&&!idsLocales.includes(id))return
     scope=id;point=-1;chosen=null;visible=[true,true];compare=false
     setup();syncHeader();render();guardarFiltros()
   }
   $('#scope').onchange=e=>setScope(e.target.value)
   const dialog=$('#dialog')
   function modal(title,content){
    $('#dialogName').textContent=title;$('#content').innerHTML=content;dialog.showModal()
   }
   let liberarMapa
   function syncHeader(){
     const region=new Set(business.map(c=>String(c.provincia||'').trim()).filter(Boolean))
     $('#ownerFacts').textContent=[nice(business.length,'comercio'),nice(referencias.length,'punto QR','puntos QR'),region.size===1?[...region][0]:''].filter(Boolean).join(' · ')
   $('#businessNames').innerHTML=business.length===1?`<li class="singleChannel">${mark(business[0])}${business[0].addr}</li>`:business.map(c=>`<li><button data-action="local" data-ref="${c.id}" style="--channel:${c.color}" aria-pressed="${scope===c.id}" title="${scope===c.id?'Ver todos los comercios':'Ver solo '+c.name}">${mark(c)}<span><b>${c.name}</b><small>${c.addr}</small></span>${ic('next')}</button></li>`).join('')
    $('#scopeBox').hidden=business.length===1
    $('#scope').innerHTML=`<option value="all">Todos los comercios</option>`+business.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')
    $('#scope').value=scope
     $('#codigo').textContent=subset.length===1?subset[0].codigo||'':nombre
     liberarMapa?.()
     const conMapa=subset.filter(c=>c.geo)
     $('.locator').hidden=!conMapa.length
     $('.profile').classList.toggle('sinMapa',!conMapa.length)
     if(conMapa.length)liberarMapa=iniciarMapa(conMapa)
   }

   // La ubicación se conserva. Si coincide, el marcador lleva los colores de todos los locales.
   function iniciarMapa(lugares){
     const hoja=document.querySelector('link[rel="stylesheet"][href*="/leaflet@"]')
     const mini=$('#miniMapa'),abrir=$('#plan')
     const ubicaciones=new Map()
     for(const c of lugares){
       const clave=c.geo.join(',')
       if(!ubicaciones.has(clave))ubicaciones.set(clave,[])
       ubicaciones.get(clave).push(c)
     }
     const compartida=ubicaciones.size===1&&lugares.length>1
     const detalle=(compartida?'<p class="caption">Los comercios comparten la misma ubicación registrada.</p>':'')+
       subset.map(c=>`<div class="placeAddress">${mark(c)}<div><b>${c.name}</b><small>${c.addr}</small></div>${mapsLink(c)}</div>`).join('')
     const strip=$('.locator .mapStrip')
     strip.innerHTML=atribucion+(subset.length===1?mapsLink(subset[0]):btn('mapa','Ver ubicaciones '+ic('arrow'),'geoLink'))
     abrir.setAttribute('aria-label','Ampliar mapa de '+lugares.map(titulo).join(' y '))
     abrir.hidden=false;mini.hidden=false;$('.mapError').hidden=true
     let desmontar,cancelado=false
     function errorMini(){
       if(cancelado)return
       mini.hidden=true
       $('.mapError').hidden=false
       abrir.onclick=()=>modal(nombre,detalle)
     }
     if(!window.L||!hoja){errorMini();return}
     const lib=window.L
     function montar(el,grande){
       const mapa=lib.map(el,{
         attributionControl:false,zoomControl:false,dragging:grande,scrollWheelZoom:grande,
         doubleClickZoom:grande,touchZoom:grande,keyboard:grande,boxZoom:grande,tapHold:false
       })
       function encuadrar(){
         if(ubicaciones.size===1)mapa.setView(lugares[0].geo,16,{animate:false})
         else mapa.fitBounds(lugares.map(c=>c.geo),{paddingTopLeft:[26,45],paddingBottomRight:[35,14],maxZoom:17,animate:false})
       }
       encuadrar()
       if(grande)lib.control.zoom({zoomInTitle:'Acercar',zoomOutTitle:'Alejar'}).addTo(mapa)
       const calles=lib.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19})
       let visibles=0
       calles.on('tileload',()=>{visibles++})
       calles.once('load',()=>{
         if(cancelado||visibles||!el.isConnected)return
         if(grande){
           el.hidden=true
           $('#sinCalles').hidden=false
         }else errorMini()
       })
       calles.addTo(mapa)
       for(const [i,locales] of [...ubicaciones.values()].entries()){
         const c=locales[0],id='pin-'+el.id+'-'+i
         const colores=locales.map((local,j)=>{
           const hi=(j+1)/locales.length
           const separador=Math.min(.025,.15/locales.length)
           return `<stop offset="${j/locales.length}" stop-color="${local.color}"/><stop offset="${hi-separador}" stop-color="${local.color}"/>`+
             (hi<1?`<stop offset="${hi-separador}" stop-color="#fff"/><stop offset="${hi}" stop-color="#fff"/>`:'')
         }).join('')
         const gradiente=locales.length>1?`<defs><linearGradient id="${id}">${colores}</linearGradient></defs>`:''
         const relleno=gradiente?'url(#'+id+')':c.color
         const etiqueta=locales.map(titulo).join(' y ')
         const pin=lib.divIcon({
           className:'pinCanal',iconSize:[30,40],iconAnchor:[15,39],
           html:`<svg viewBox="0 0 30 40" width="30" height="40" aria-hidden="true">${gradiente}<path d="M15 39C12 34 1 24 1 15a14 14 0 1 1 28 0c0 9-11 19-14 24Z" fill="${relleno}" stroke="#fff" stroke-width="1.8"/><circle cx="15" cy="15" r="5.25" fill="#16191d"/></svg>`
         })
         const marker=lib.marker(c.geo,{icon:pin,interactive:grande,keyboard:grande,title:etiqueta}).addTo(mapa)
         if(grande)marker.bindTooltip(esc(etiqueta),{direction:'top',offset:[0,-39]})
       }
       const resize=new ResizeObserver(()=>{mapa.invalidateSize({pan:true,animate:false});if(!grande)encuadrar()})
       resize.observe(el)
       return ()=>{resize.disconnect();mapa.remove()}
     }
     abrir.onclick=()=>{
       modal(nombre,`<div id="mapaGrande" class="mapCanvas" role="region" aria-label="Mapa de ${esc(nombre)}"></div>
         <p id="sinCalles" class="caption" hidden>No se pudo cargar el mapa.</p>
         <div class="mapStrip">${atribucion}</div>${detalle}`)
       const quitar=montar($('#mapaGrande'),true)
       dialog.addEventListener('close',quitar,{once:true})
     }
     const local=hoja.cloneNode()
     local.onload=()=>{if(!cancelado)desmontar=montar(mini,false)}
     local.onerror=errorMini
     root.prepend(local)
     return ()=>{cancelado=true;desmontar?.();local.remove()}
   }

   // La lista ya pasó el filtro de catálogo de Administración.
   function iniciarSelector(){
     const field=$('#findChannel'),popup=$('#choices'),list=$('#channelList'),toggle=$('#toggle')
     const opciones=directorio.map(g=>({
       ...g,id:g.list[0].id,actual:g===actual,
       busqueda:clean([g.nombre,rotulos.get(g.user),...g.list.flatMap(c=>[titulo(c),direccion(c),c.codigo])].join(' '))
     })).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'))
     let matches=[],highlight=-1
     function bindChannel(i){
       const destino=opciones[i]
       closeChooser()
       if(!destino)return
       if(destino.actual){if(scope!=='all')setScope('all');return}
       const url=new URL(location.pathname,location.origin)
       url.searchParams.set('id',destino.id)
       aplicarFiltrosEnURL(url)
       location.assign(url)
     }
     function rowHTML(i){
       const {list,nombre,actual}=opciones[i],c=list[0]
       const detalle=list.length===1?mark(c)+esc(direccion(c)||c.codigo):list.map(shop=>`<span class="lookupShop">${mark(shop)}${shop.name}</span>`).join('')
       return `<div class="optionRow" role="option" aria-selected="${actual}" id="opt${i}" data-channel="${i}">
         <span><strong>${esc(nombre)}</strong><small>${detalle}</small></span>${actual?'<em>Actual</em>':list.length>1?'<em>'+nice(list.length,'local','locales')+'</em>':''}
       </div>`
     }
     function updateList(){
       const words=clean(field.value).split(/\s+/)
       matches=opciones.map((_,i)=>i).filter(i=>words.every(w=>opciones[i].busqueda.includes(w)))
      list.innerHTML=matches.map(i=>rowHTML(i)).join('')
      list.scrollTop=0
      $('#noMatch').hidden=!!matches.length
      $('#howMany').textContent=matches.length+' de '+opciones.length
      $('#clear').hidden=!field.value
      highlight=-1
      field.removeAttribute('aria-activedescendant')
     }
     function openChooser(){
      if(!popup.hidden)return
      popup.hidden=false
      field.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true')
      toggle.setAttribute('aria-label','Ocultar canales');updateList()
      if(innerHeight-field.getBoundingClientRect().bottom<280)$('#chooser').scrollIntoView({block:'start'})
     }
     function closeChooser(){
      popup.hidden=true
      field.value='';$('#clear').hidden=true
      field.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false')
      toggle.setAttribute('aria-label','Mostrar canales')
      field.removeAttribute('aria-activedescendant')
     }
     window.visualViewport?.addEventListener('resize',()=>{
      if(popup.hidden||root.activeElement!==field||window.visualViewport.scale>1)return
      const bottom=visualViewport.offsetTop+visualViewport.height
      if(bottom-field.getBoundingClientRect().bottom<220)$('#chooser').scrollIntoView({block:'start'})
     })
     function resetSearch(){field.value='';field.focus({preventScroll:true});openChooser();updateList()}
     $('#restoreList').onclick=$('#clear').onclick=resetSearch
     field.onfocus=field.onclick=openChooser
     field.oninput=()=>{if(popup.hidden)openChooser();else updateList()}
     toggle.onmousedown=e=>e.preventDefault()
     toggle.onclick=()=>{if(popup.hidden){field.focus({preventScroll:true});openChooser()}else closeChooser()}
     $('.chooserInput').onclick=e=>{if(!e.target.closest('button')){field.focus();openChooser()}}
     field.onkeydown=e=>{
      if(e.isComposing)return
      if(e.key==='Escape'){closeChooser();return}
      if(e.key==='Enter'){
        if(popup.hidden){openChooser();return}
        if(matches.length&&(highlight>=0||field.value.trim()))bindChannel(matches[Math.max(0,highlight)])
        return
      }
      if(!['ArrowUp','ArrowDown'].includes(e.key))return
      e.preventDefault();openChooser()
      const n=matches.length
      if(!n)return
      highlight=highlight<0?(e.key==='ArrowDown'?0:n-1):(highlight+(e.key==='ArrowDown'?1:-1)+n)%n
      list.querySelector('.hot')?.classList.remove('hot')
      const opt=list.children[highlight]
      opt.classList.add('hot');field.setAttribute('aria-activedescendant',opt.id)
      opt.scrollIntoView({block:'nearest'})
     }
     list.onmousedown=e=>e.preventDefault()
     list.onclick=e=>{const item=e.target.closest('[data-channel]');if(item){bindChannel(+item.dataset.channel);field.blur()}}
     document.addEventListener('pointerdown',e=>{if(!popup.hidden&&!e.composedPath().includes($('#chooser')))closeChooser()})
     document.addEventListener('focusin',e=>{if(!popup.hidden&&!e.composedPath().includes($('#chooser')))closeChooser()})
   }

   const mesesLargos='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ')
   function mostrarFechas(){
    for(const el of $$('#formDates input')) {
       const d=num(el.value)
       el.previousElementSibling.textContent=Number.isFinite(d)?day(d)+' de '+mesesLargos[month(d)]+' de '+year(d):'Elegir fecha'
    }
   }
   function fechas(){
    const input=(id,label,n)=>`<label>${label}<span class="datebox"><span aria-hidden="true"></span><input lang="es-AR" type="date" id="${id}" min="${iso(start)}" max="${iso(end)}" value="${iso(n)}" required>${ic("calendar")}</span></label>`
    modal('Elegir fechas',`<p class="caption">Historial disponible · ${span(start,end)}</p>
    <form id="formDates" novalidate><div class="calendar">${Array.from({length:Math.min(12,1+monthKey(end)-monthKey(start))},(_,i)=>monthKey(end)-i).reverse().map(m=>btn('month',months[m%12].toUpperCase()+(year(start)===year(end)?'':' '+String(Math.floor(m/12)).slice(-2)),'',m,'type="button"')).join('')}</div>${input('from','Desde',a)}${input('until','Hasta',b)}<div id="problem" role="alert" hidden></div><div class="spread">${btn('close','Cancelar','link','','type="button"')}<button class="primary" type="submit">Aplicar fechas</button></div></form>`)
    mostrarFechas()
    $('#formDates').oninput=mostrarFechas
    $('#formDates').onsubmit=e=>{
     e.preventDefault();const x=num($('#from').value),y=num($('#until').value)
     const msg=!Number.isFinite(x+y)?'Completá ambas fechas.':x>y?'La fecha de inicio debe ser anterior o igual al final.':x<start||y>end?`Elegí fechas dentro del período ${span(start,end)}.`:''
     if(msg){$('#problem').hidden=false;$('#problem').textContent=msg;return}
     dialog.close();changeRange(x,y)
    }
   }
   function download(){
    const title=['actividad','puntos','horarios','consultas'][tab],begin=[[nombre,tabs[tab]],['Comercio',subset.length===1?titulo(subset[0]):'Todos'],['Desde',iso(a)],['Hasta',iso(b)],['Corte',iso(end)],[]]
    let rows
    if(tab===0)rows=[['Desde','Hasta','Por QR','Por enlace','Interacciones','Consultas'],...series.map(t=>[iso(t.a),iso(t.b),t.porQR,t.porEnlace,t.t,t.c])]
    if(tab===0&&subset.length>1)rows.push([],['Comercio','Desde','Hasta','Por QR','Por enlace','Interacciones','Consultas'],
      ...series.flatMap(v=>v.parts.map(p=>[titulo(p.shop),iso(v.a),iso(v.b),p.porQR,p.porEnlace,p.t,p.c])))
    if(tab===1)rows=[['Ubicación','Escaneos','Participación','Última lectura','Consultas'],...nombres.map((name,i)=>[name,s.p[i],displayPct(s.p[i],s.q),last(i)?iso(last(i)):'',s.cp[i]])]
    if(tab===2)rows=[['Punto','Hora de Argentina','Escaneos'],...clockData().hours.map((n,i)=>[nombres[point]||'Todos',hour(i),n])]
    if(tab===3)rows=[['Origen','Ingresos','Consultas','Conversión'],...resultados().map(([n,x,y])=>[n,x,y,displayPct(y,x)]),['Total',s.ingresos,s.c,displayPct(s.c,s.ingresos)]]
   function csv(value){
      const cell=String(value??'')
      const safe=/^\s*[=+@-]/.test(cell)?"'"+cell:cell
      return '"'+safe.replaceAll('"','""')+'"'
    }
    const file=new Blob(['\uFEFF'+begin.concat(rows).map(r=>r.map(csv).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(file);link.download=`${String(subset.length===1?subset[0].codigo||'canal':'comercios').replace(/[^a-zA-Z0-9_-]/g,'-')}-${title}-${iso(a)}-${iso(b)}.csv`
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),2500)
   }
   $('.tabs').onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','End','Home'].includes(e.key))return
    e.preventDefault()
    viewTab(e.key==='Home'?0:e.key==='End'?3:(tab+(e.key==='ArrowRight'?1:3))%4)
    $('#tab'+tab).focus()
   }
   root.addEventListener('change',e=>{if(e.target.id==='interval'){mode=+e.target.value;render();$('#interval')?.focus({preventScroll:true})}})
   root.addEventListener('change',e=>{
     if(e.target.id==='pointSelect'){
       point=Number(e.target.value);chosen=null;render();$('#pointSelect')?.focus({preventScroll:true})
     }
   })
   root.addEventListener('pointerdown',e=>{if($('.plot')&&!e.target.closest('.plot')){$('.guide').hidden=true;$('.tip').hidden=true}})
   root.addEventListener('click',e=>{
    const hit=e.target.closest('button[data-action]');if(!hit)return
    const v=+hit.dataset.val
    switch(hit.dataset.action){
   case 'compare': compare=!compare;render();$('.compareBtn')?.focus({preventScroll:true});break
    case 'local': {
      const near=hit.closest('#view')
      setScope(scope===hit.dataset.ref?'all':hit.dataset.ref)
      if(near)$('.period').scrollIntoView({block:'start'})
      $('#scope').focus({preventScroll:true});break
    }
    case 'all':setScope('all');$('#scope').focus({preventScroll:true});break
    case 'tab': viewTab(v);if(!hit.closest('.tabs'))$('#tab'+tab).focus({preventScroll:true});break
    case 'range': changeRange(v?Math.max(start,end-v+1):start,end);break
    case 'hours': point=v;chosen=null;viewTab(2);$('#tab2').focus({preventScroll:true});break
    case 'point': point=v;chosen=null;render();$('#pointSelect')?.focus({preventScroll:true});break
    case 'hour': chosen=v;hourDetail();break
    case 'part': {
       const [,lo,hi]=bands[v],h=clockData().hours
       chosen=lo+h.slice(lo,hi).indexOf(Math.max(...h.slice(lo,hi)))
       render()
       const elem=$('.perHour[aria-pressed=true]')
       elem?.focus({preventScroll:true})
       if(elem&&elem.getBoundingClientRect().bottom>innerHeight)elem.closest('.hourpick').scrollIntoView({block:'nearest'})
       break
    }

    case 'series':
      visible[v]=!visible[v];if(!visible.some(Boolean))visible[1-v]=true
      $$('[data-action=series]').forEach((el,i)=>el.setAttribute('aria-pressed',visible[i]))
      draw();break
    case 'mapa':$('#plan')?.click();break
    case 'dates':fechas();break
    case 'month':
      $('#from').value=iso(Math.max(start,Date.UTC(Math.floor(v/12),v%12,1)/days))
      $('#until').value=iso(Math.min(end,Date.UTC(Math.floor(v/12),v%12+1,0)/days))
      mostrarFechas();$('#problem').hidden=true;break
    case 'table':activityTable();break
    case 'close':dialog.close();break
    case 'export':download();break
    }
   })
   dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}})
   render()
   main.style.padding='0'
   document.getElementById('loadingView').hidden=true
   host.hidden=false
   iniciarSelector()
   syncHeader()
   document.title=document.title.replace('Informe de canal',()=>nombre+' · Informe de canal')


}

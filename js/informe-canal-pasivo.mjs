// Administración · Informe de un canal pasivo. Lecturas limitadas a sus referencias.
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
   const referencias=await leerHistorial(supabase,'referencias',
     'id,canal_id,codigo,punto_tipo,punto_ubicacion,punto_orden,created_at,activo','canal_id',[canal.id])
   const refs=referencias.slice().sort((x,y)=>Number(esPrincipal(x))-Number(esPrincipal(y)) ||
     (x.punto_orden??Infinity)-(y.punto_orden??Infinity) || String(x.codigo).localeCompare(String(y.codigo),'es'))
   const indices=new Map(refs.map((r,i)=>[r.codigo,i]).filter(([codigo])=>codigo))
   const codigos=[...indices.keys()]
   const [visitas,contactos]=await Promise.all([
     leerHistorial(supabase,'visitas','id,canal_ref,canal_via,created_at','canal_ref',codigos),
     leerHistorial(supabase,'contactos','id,nombre,canal_ref,canal_via,origen,created_at,estado,propiedad_id','canal_ref',codigos)
   ])
   const consultas=contactos.filter(consultaDigital)
   const ids=[...new Set(consultas.map(row=>row.propiedad_id).filter(Boolean))]
   const propiedades=await leerHistorial(supabase,'propiedades','id,titulo','id',ids)
   const titulos=new Map(propiedades.map(row=>[row.id,row.titulo]))
   const nombres=refs.map(r=>String(r.punto_ubicacion|| (esPrincipal(r)?'Punto principal':r.codigo) || 'Sin ubicación'))
   const names=nombres.map((name,i)=>esc(nombres.indexOf(name)!==nombres.lastIndexOf(name)?`${name} · ${refs[i].codigo}`:name))
   const clean=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
   // En algunas fichas, ciudad contiene la dirección completa, incluida la provincia.
   function direccion(c){
     const lugar=String(c.ciudad||'').trim(), provincia=String(c.provincia||'').trim()
     if(!provincia||clean(lugar.split(',').at(-1))===clean(provincia))return lugar
     return [lugar,provincia].filter(Boolean).join(', ')
   }
   const ubicacion=esc(direccion(canal))
   const coords=[canal.latitud,canal.longitud]
   const coordenadas=coords.every((n,i)=>n!=null && String(n).trim()!=='' && Math.abs(Number(n))<=(i?180:90))
     ? coords.map(Number) : null
   const pieMapa=coordenadas?`<div class="mapStrip">
     <a class="attr" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
     <a class="geoLink" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=${coordenadas.join(',')}">Abrir en Google Maps
     <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></a>
   </div>`:''
   const nombre=canal.nombre||canal.codigo||'Canal sin nombre'
   const host=document.createElement('div')
   host.id='informePasivo'
   host.hidden=true
   const root=host.attachShadow({mode:'open'})
   const $=q=>root.querySelector(q), $$=q=>Array.from(root.querySelectorAll(q))
   const css=document.createElement('link')
   css.rel='stylesheet'
   css.href=new URL('../css/informe-canal-pasivo.css?v=20261229-ubicacion',import.meta.url).href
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
<header class="profile${coordenadas?'':' sinMapa'}">
 <div class="identity">
  <div class="who"><h1>${esc(nombre)}</h1><span class="tag">Canal pasivo${canal.activo?'':' · Inactivo'}</span></div>
  <p class="where"><i data-ico="pin"></i><span>${ubicacion||'Localidad sin informar'}${coordenadas?'':' · Sin coordenadas registradas'}</span></p>
 </div>
 ${coordenadas?`<div class="locator">
  <div class="mapSurface">
   <div id="miniMapa" class="mapCanvas" aria-hidden="true"></div>
   <button id="plan" aria-label="Ampliar el mapa de ${esc(nombre)}" aria-haspopup="dialog">
    <span class="expandMap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5 M15 4h5v5 M20 15v5h-5 M4 15v5h5"/></svg></span>
   </button>
   <span class="mapError" hidden>Mapa no disponible</span>
  </div>
  ${pieMapa}
 </div>`:''}
 <div id="chooser">
  <label for="findChannel">Cambiar de canal</label>
  <div class="chooserInput">
   <svg class="look" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
   <input id="findChannel" type="text" role="combobox" aria-controls="channelList" aria-expanded="false" aria-haspopup="listbox" aria-autocomplete="list" placeholder="Buscar por nombre o ubicación" autocomplete="off" spellcheck="false">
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
<div class="period"><div id="quick" class="group" role="group" aria-label="Período del informe"></div><button id="dates" class="outlined" data-action="dates" aria-haspopup="dialog"><i data-ico="calendar"></i><span></span><i data-ico="down" class="chev"></i></button></div>
<div class="sro" role="status" id="status"></div>
<section id="view" role="tabpanel" tabindex="0"></section>
<footer class="foot"><span>${esc(canal.codigo)}</span><span>Horarios de Argentina · UTC−3</span></footer>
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
   const local=calendario(zona)
   const end=local(Date.now()).date
   const alta=row=>row.created_at?local(row.created_at).date:null
   const byDate=new Map()
   function agregar(row,esConsulta){
    const id=indices.get(row.canal_ref)
    if(id===undefined||!row.created_at)return
    const {date,hour}=local(row.created_at)
    if(date>end)return
    if(!byDate.has(date))byDate.set(date,{date,qr:names.map(()=>[]),l:0,u:0,consultas:[]})
    const dia=byDate.get(date)
    if(esConsulta)dia.consultas.push(row)
    else if(row.canal_via==='qr')dia.qr[id].push(hour)
    else if(row.canal_via==='link')dia.l++
    else dia.u++
   }
   visitas.forEach(row=>agregar(row,false))
   consultas.forEach(row=>agregar(row,true))
   const data=[...byDate.values()].sort((x,y)=>x.date-y.date)
   const start=Math.min(end,alta(canal)??end,data[0]?.date??end,...refs.map(r=>alta(r)??end))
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
    return {a,b,r,p,q,l,t:q+l,u:sum(r,x=>x.u),casos,c:casos.length,cp,cl}
   }
   const modoInicial=(a,b)=>monthKey(b)-monthKey(a)>=2?30:b-a>=60?7:1
   let a=start,b=end,tab=0,point=-1,mode=modoInicial(a,b),chosen=null,visible=[true,true],s,series=[]
   // Al cambiar de canal, «Todo» pasa a cubrir el historial propio del nuevo canal.
   const filtros=new URLSearchParams(location.search)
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
   const activeDay=x=>x.l||x.qr.some(list=>list.length)
   const ultimo=data.filter(activeDay).at(-1)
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
   const explanation=()=>more('Cómo se cuentan las interacciones',`<p class="explain">Cada escaneo físico y cada clic en un enlace cuentan como una interacción. Una persona puede entrar más de una vez. La conversión divide las consultas web por estas interacciones.</p>${note(`<b>${plural(s.u,'registro')} sin vía identificada</b> en el período. Se muestran aparte y quedan fuera del total y de los porcentajes.`)}`)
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
    return `<section class="fact"><h2>Interacciones</h2><div class="bignum">${s.t}</div><div class="mix" aria-hidden="true"><i style="width:${s.t?s.q*100/s.t:0}%"></i><i style="width:${s.t?s.l*100/s.t:0}%"></i></div>
    ${line(s.q,'qr','Escaneos QR')}${line(s.l,'link',s.l===1?'Clic en enlace':'Clics en enlace')}
    <button class="outcome" data-action="tab" data-val="3">${ic('msg')}<span>Consultas web</span><b>${s.c}</b>${ic('next')}</button></section>`
   }
   function pointsOverview(){
    const sequence=names.map((_,i)=>i).sort((i,j)=>s.p[j]-s.p[i])
    return card(`<div class="spread"><h2>Escaneos por ubicación</h2>${btn('tab',ic('arrow'),'roundlink',1,'aria-label="Comparar puntos QR"')}</div>`+
      sequence.map(i=>`<button class="place" data-action="hours" data-val="${i}" aria-label="Ver horarios de ${names[i]}, ${plural(s.p[i],'escaneo')}"><span>${names[i]}</span><span class="track" aria-hidden="true"><i style="width:${s.q?100*s.p[i]/s.q:0}%"></i></span><b>${s.p[i]}</b><small>${pct(s.p[i],s.q)}</small></button>`).join(''),'atglance')
   }
   function peakOverview(){
    const h=hoursFor(-1),max=Math.max(...h),hi=h.map((n,i)=>n===max?i:-1).filter(i=>i>=0)
    return card(`<div class="spread"><h2>${hi.length===1?'Hora con más escaneos':'Horas con más escaneos'}</h2>${btn('hours',ic('arrow'),'roundlink',-1,'aria-label="Ver horarios de todos los puntos"')}</div>${s.q?`<div class="spread peakhigh"><div><div class="peakname">${hi.length===1?hoursText(hi[0]):hi.map(v=>v+' h').join(' · ')}</div><small>${max} de ${plural(s.q,'escaneo')}${hi.length>1?' por hora pico':''}</small></div><div class="minigraph" aria-hidden="true">${h.map((v,i)=>`<i style="height:${Math.max(3,v/max*100)}%;background:${v===max?'#82e5a6':v?'#52be7d9e':'#ffffff33'}"></i>`).join('')}</div></div>`:'<p class="explain">Sin lecturas físicas en este período.</p>'}`,'atglance')
   }
   function summaryPage(){
    build()
    const periodOpts=[[1,'Diaria'],[7,'Semanal'],[30,'Mensual']].filter(([i])=>i===1||i===7&&b-a>=7||i===30&&monthKey(a)!==monthKey(b))
    const plot=s.t||s.c?`<div class="title"><h2>Evolución</h2>${periodOpts.length>1?`<label class="picker"><select id="interval" aria-label="Agrupar actividad">${periodOpts.map(([i,t])=>`<option value="${i}" ${mode===i?'selected':''}>${t}</option>`).join('')}</select>${ic('down')}</label>`:''}</div>
    <div class="plot" tabindex="0" role="group" aria-label="Evolución. Usá las flechas para recorrer fechas. Enter abre un mes o semana."><svg class="graph" aria-hidden="true"></svg><i class="guide" hidden></i><div class="tip" aria-live="polite" hidden></div></div>
    <div class="legend">${['Interacciones','Consultas'].map((x,i)=>btn('series',dot(i?'gold':'blue')+x,'',i,`aria-pressed="${visible[i]}"`)).join('')}${btn('table',ic('table')+'<span>Ver tabla</span>','data','','aria-label="Ver tabla de evolución"')}</div>`:zero('chart','Sin interacciones en estas fechas',ultimo?`El último ingreso identificado del historial fue el ${dayText(ultimo.date)}.`:'Todavía no hay ingresos por QR o enlace.')
    const active=s.r.filter(activeDay).reverse()
    const base=card(`<div class="overview">${factBlock()}<section class="chartcard">${plot}</section></div>`+
    (s.t?`<div class="plotfoot"><span>${ic('calendar')}Último ingreso <b>${dayText(lastActive().date)}</b></span>${mode!==1?`<small>${mode===30?'Tocá un mes':'De lunes a domingo · Tocá una semana'} para ver los días.</small>`:''}</div>`:''),'prime')
    const recent=active.length?more('Actividad por fecha',`<div class="tablewrap"><table class="dateLog"><thead><tr><th>Fecha</th>${names.map(n=>`<th>${n}</th>`).join('')}<th>Enlaces</th><th>Total</th></tr></thead><tbody>${active.map(x=>`<tr><td>${dayLabel(x.date)}</td>${x.qr.map(lista=>`<td>${lista.length}</td>`).join('')}<td>${x.l}</td><td><b>${x.qr.flat().length+x.l}</b></td></tr>`).join('')}</tbody></table></div>`):''
    return base+(s.q?`<div class="equal">${pointsOverview()}${peakOverview()}</div>`:'')+recent+explanation()
   }
   function hoursFor(i){
    const h=Array(24).fill(0)
    s.r.forEach(v=>(i===-1?v.qr.flat():v.qr[i]).forEach(t=>h[t]++))
    return h
   }
   function pointsPage(){
    if(!refs.length)return card(zero("qr","Sin puntos QR","Este canal todavía no tiene puntos registrados.",false))
    const row=(t,fn,cls='')=>`<tr class="${cls}"><th scope="row">${t}</th>${names.map((_,i)=>`<td>${fn(i)}</td>`).join('')}</tr>`
    const topTime=i=>{
       const h=hoursFor(i),max=Math.max(...h)
       return max?h.map((n,t)=>n===max?t+' h':'').filter(Boolean).join(' · '):'—'
    }
    return card(`<h2>Comparación de puntos QR</h2><p class="caption">Solo lecturas físicas · ${plural(s.q,'escaneo')} en el período</p>
    <div class="tablewrap"><table class="compare" ${names.length>2?`style="min-width:${150+names.length*144}px"`:""}><thead><tr><th scope="col">Ubicación</th>${names.map(n=>`<th scope="col">${n}</th>`).join('')}</tr></thead>
    <tbody>${row('Escaneos',i=>`<strong>${s.p[i]}</strong>${track(s.p[i],s.q)}`,'major')}${row('Del total de QR',i=>displayPct(s.p[i],s.q))}
    ${row('Última lectura',i=>last(i)?dayLabel(last(i)):'—')}${row('Días con lecturas',i=>totalCount(i))}
    ${row('Hora pico',topTime)}${row('Consultas web',i=>s.cp[i])}${row('Conversión',i=>displayPct(s.cp[i],s.p[i]))}</tbody>
    <tfoot><tr><th></th>${names.map((name,i)=>`<td>${btn('hours','Horarios'+ic('next'),'link',i,`aria-label="Ver horarios de ${name}"`)}</td>`).join('')}</tr></tfoot></table></div>
    ${s.q||a===start&&b===end?'':btn('range','Ver todo el historial','secondary',0)}`,'pointsGrid')+

   more('Ubicaciones y alta de los puntos',`<p class="explain">${[ubicacion,hayPlano?'Plano del local cargado':'Sin plano del local',coordenadas?btn('mapa','Ver ubicación','link','','aria-haspopup="dialog"'):''].filter(Boolean).join(' · ')}</p>`+
    names.map((name,i)=>{
       const ref=refs[i],inicio=alta(ref)
       const altaPunto=inicio==null?'Alta sin fecha':`Alta el ${dayText(inicio)}`
       const info=[esPrincipal(ref)?'Principal':ref.punto_tipo,ref.codigo,ref.activo===false?'Inactivo':''].filter(Boolean).map(esc).join(' · ')
       const periodo=inicio!=null&&inicio<=end-29?`${plural(stats(inicio,inicio+29).p[i],'escaneo')} en sus primeros 30 días`:''
       return `<div class="line"><div><h3>${name}</h3><p class="pointcode">${info}</p><p class="pointcode">${altaPunto}</p></div><p>${periodo}</p></div>`
    }).join('')+`<p class="explain">Titular · ${canal.user_id&&canal.email?esc(canal.email):'Sin titular'}</p>`)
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
    const filter=`<div class="selbox"><div><h2>Horarios de escaneo</h2><p class="caption">Hora de Argentina · ${plural(total,'lectura')} en el período</p></div><div class="group" role="group" aria-label="Ubicación del QR">${[names.length===2?'Ambos':'Todos',...names].map((x,i)=>btn('point',x,'',i-1,`aria-pressed="${i-1===point}"`)).join('')}</div></div>`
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
   function resultados(puntos){
    return [...puntos.map((n,i)=>[n,s.p[i],s.cp[i],'qr']),['Enlace',s.l,s.cl,'link']]
   }
   function consultPage(){
    const detalle=s.c?s.casos.slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).map(row=>{
      const origen=row.canal_via==='qr'?`QR · ${names[indices.get(row.canal_ref)]}`:'Enlace'
      const etapa=estados[row.estado]?.label||row.estado||'Sin etapa'
      return `<div class="line caso"><div><h3>${esc(row.nombre||'Sin nombre')}</h3><p>${esc(titulos.get(row.propiedad_id)||'Sin propiedad indicada')}</p><small>${dot(row.canal_via)} ${origen}</small></div><div><b>${esc(etapa)}</b><p>${esc(fechaHora(row.created_at))} · ${year(local(row.created_at).date)}</p></div></div>`
    }).join(''):`<p class="explain">Cuando hay consultas, Administración ve la fecha, el cliente, la propiedad, la vía de ingreso, el punto QR cuando corresponde y la etapa del CRM. El comercio ve estadísticas anónimas.</p>`
    const explicacion=!s.t?'La conversión se calcula cuando hay ingresos por QR o enlace.':s.c?'Cada consulta web se atribuye al QR o enlace registrado al recibirla.':'No se registraron consultas web atribuidas al canal en este período.'
    return card(`<h2>Consultas web</h2><div class="flow"><div><strong>${s.t}</strong> ${s.t===1?"Interacción":"Interacciones"}</div>${ic('arrow')}<div><strong style="color:var(--gold)">${s.c}</strong> ${s.c===1?"Consulta":"Consultas"}</div>${ic('arrow')}<div><strong>${displayPct(s.c,s.t)}</strong> Conversión</div></div>
    <p class="explain">${explicacion}</p>
    ${a!==start||b!==end?btn('range','Ver todo el historial','link',0):''}`,'querybox')+
    card(`<h2>Resultado por origen</h2><div class="tablewrap"><table><thead><tr><th>Origen</th><th>Ingresos</th><th>Consultas</th><th>Conversión</th></tr></thead><tbody>${resultados(names).map(([n,x,y,c])=>`<tr><td>${dot(c)} ${n}</td><td>${x}</td><td>${y}</td><td>${displayPct(y,x)}</td></tr>`).join('')}</tbody></table></div>`)+
    more('Información de cada consulta',detalle)+explanation()
   }

   function draw(){
    const el=$('.plot')
    if(!el)return
    const svg=el.querySelector('svg'),w=el.clientWidth,h=el.clientHeight
    if(w<10)return
    const len=series.length, variosAnios=year(a)!==year(b)
    const max=Math.max(1,...series.map(x=>Math.max(visible[0]?x.t:0,visible[1]?x.c:0)))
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
    function linea(key,color,anotar){
      let curve='',dots='',tags=''
      series.forEach((v,i)=>{
        const valor=v[key],px=x(i),py=y(valor)
        if(anotar&&(len===1||mode===30&&step>String(max).length*9+10)&&!(visible[1]&&key==='t'&&v.c>v.t&&y(v.t)-y(v.c)<23))tags+=`<text class="valueText" x="${px}" y="${py-11}" text-anchor="middle">${valor}</text>`
        curve+=i?` C${x(i-1)+step*.39} ${y(series[i-1][key])} ${px-step*.39} ${py} ${px} ${py}`:`M${px} ${py}`
        if((valor||len===1)&&step>=7)dots+=`<circle cx="${px}" cy="${py}" r="${len===1?4:3.1}" fill="${color}" stroke="#10151c" stroke-width="1.6"/>`
      })
      const area=key==='t'?`<path fill="url(#area)" d="${curve} L${x(len-1)} ${base} H${x(0)}Z"/>`:''
      return `${area}<path d="${curve}" fill="none" stroke="${color}" stroke-width="${key==='t'?2.15:1.8}" stroke-linecap="round"/>${dots}${tags}`
    }
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`)
    svg.innerHTML=`<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7aaeff" stop-opacity=".32"/><stop offset="1" stop-color="#7aaeff" stop-opacity=".015"/></linearGradient></defs>${grid}${labels}${visible[0]?linea('t','#7aaeff',true):''}${visible[1]?linea('c','#e8c96a',!visible[0]):''}`
    const tip=el.querySelector('.tip'),guide=el.querySelector('.guide');let index=0
    const hide=()=>{tip.hidden=guide.hidden=true}
    hide()
    const show=i=>{
      index=Math.max(0,Math.min(len-1,i))
      const v=series[index],px=x(index);guide.hidden=tip.hidden=false;guide.style.left=px+'px'
      tip.style.left=Math.max(0,Math.min(w-176,px>w/2?px-187:px+11))+'px'
      tip.innerHTML=`<b>${span(v.a,v.b)}</b>${visible[0]?`<div>${dot('blue')}Interacciones<strong>${v.t}</strong></div><div><span>QR · ${v.q} &nbsp; Enlaces · ${v.l}</span></div>`:''}${visible[1]?`<div>${dot('gold')}Consultas<strong>${v.c}</strong></div>`:''}`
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
   const dialog=$('#dialog')
   function modal(title,content){
    $('#dialogName').textContent=title;$('#content').innerHTML=content;dialog.showModal()
   }
   // Leaflet necesita su propia hoja dentro del árbol de estilos del informe.
   function iniciarMapa(){
     const hoja=document.querySelector('link[rel="stylesheet"][href*="/leaflet@"]')
     const mini=$('#miniMapa'), abrir=$('#plan')
     function errorMini(){
       abrir.hidden=true
       abrir.onclick=()=>modal(nombre,`<p class="caption">Mapa no disponible. ${ubicacion}</p>${pieMapa}`)
       mini.hidden=true
       $('.mapError').hidden=false
     }
     if(!window.L||!hoja){errorMini();return}
     const lib=window.L
     const pin=lib.divIcon({
       className:'pinCanal',iconSize:[30,40],iconAnchor:[15,39],
       html:'<svg viewBox="0 0 30 40" width="30" height="40" aria-hidden="true"><path d="M15 39C12 34 1 24 1 15a14 14 0 1 1 28 0c0 9-11 19-14 24Z" fill="#ebc961" stroke="#fff4cb" stroke-width="1.8"/><circle cx="15" cy="15" r="5.25" fill="#2d291c"/></svg>'
     })
     function montar(el,grande){
       const mapa=lib.map(el,{
         attributionControl:false,zoomControl:false,dragging:grande,scrollWheelZoom:grande,
         doubleClickZoom:grande,touchZoom:grande,keyboard:grande,boxZoom:grande,
         tapHold:false
       }).setView(coordenadas,16)
       if(grande)lib.control.zoom({zoomInTitle:'Acercar',zoomOutTitle:'Alejar'}).addTo(mapa)
       const calles=lib.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19})
       let visibles=0
       calles.on('tileload',()=>{visibles++})
       calles.once('load',()=>{
         if(visibles||!el.isConnected)return
         if(grande){
           el.hidden=true
           $('#sinCalles').hidden=false
         }else errorMini()
       })
       calles.addTo(mapa)
       lib.marker(coordenadas,{icon:pin,interactive:false,keyboard:false}).addTo(mapa)
       const resize=new ResizeObserver(()=>mapa.invalidateSize({pan:true,animate:false}))
       resize.observe(el)
       return ()=>{resize.disconnect();mapa.remove()}
     }
     abrir.onclick=()=>{
       modal(nombre,`<div id="mapaGrande" class="mapCanvas" role="region" aria-label="Mapa de ${esc(nombre)}"></div>
         <p id="sinCalles" class="caption" hidden>No se pudo cargar el mapa.</p>
         <p class="caption">${ubicacion}</p>${pieMapa}`)
       const quitar=montar($('#mapaGrande'),true)
       dialog.addEventListener('close',quitar,{once:true})
     }
     const local=hoja.cloneNode()
     local.onload=()=>montar(mini,false)
     local.onerror=errorMini
     root.prepend(local)
   }

   // La lista ya pasó el filtro de catálogo de Administración.
   function iniciarSelector(){
     const field=$('#findChannel'),popup=$('#choices'),list=$('#channelList'),toggle=$('#toggle')
     const opciones=canales.map(c=>{
       const nombre=c.nombre||c.codigo||'Canal sin nombre'
       const lugar=direccion(c)
       return {id:c.id,nombre,lugar,codigo:c.codigo,busqueda:clean([nombre,lugar,c.codigo].join(' '))}
     })
     let matches=[],highlight=-1
     function bindChannel(i){
       const destino=opciones[i]
       closeChooser()
       if(!destino||destino.id===canal.id)return
       const url=new URL(location.pathname,location.origin)
       url.searchParams.set('id',destino.id)
       aplicarFiltrosEnURL(url)
       location.assign(url)
     }
     function rowHTML(i){
       const c=opciones[i],actual=c.id===canal.id
       const detalle=[c.lugar,c.codigo!==c.nombre?c.codigo:null].filter(Boolean).join(' · ')
       return `<div class="optionRow" role="option" aria-selected="${actual}" id="opt${i}" data-channel="${i}">
         <span><strong>${esc(c.nombre)}</strong><small>${esc(detalle)}</small></span>${actual?'<em>Actual</em>':''}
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
    const title=['actividad','puntos','horarios','consultas'][tab],begin=[[nombre,tabs[tab]],['Desde',iso(a)],['Hasta',iso(b)],['Corte',iso(end)],[]]
    let rows
    if(tab===0)rows=[['Desde','Hasta','Escaneos QR','Clics en enlace','Interacciones','Consultas','Sin vía (excluidos)'],...series.map(t=>[iso(t.a),iso(t.b),t.q,t.l,t.t,t.c,t.u])]
    if(tab===1)rows=[['Ubicación','Escaneos','Participación','Última lectura','Consultas'],...nombres.map((name,i)=>[name,s.p[i],displayPct(s.p[i],s.q),last(i)?iso(last(i)):'',s.cp[i]])]
    if(tab===2)rows=[['Punto','Hora de Argentina','Escaneos'],...clockData().hours.map((n,i)=>[nombres[point]||'Todos',hour(i),n])]
    if(tab===3)rows=[['Origen','Ingresos','Consultas','Conversión'],...resultados(nombres).map(([n,x,y])=>[n,x,y,displayPct(y,x)]),['Total',s.t,s.c,displayPct(s.c,s.t)]]
   function csv(value){
      const cell=String(value??'')
      const safe=/^\s*[=+@-]/.test(cell)?"'"+cell:cell
      return '"'+safe.replaceAll('"','""')+'"'
    }
    const file=new Blob(['\uFEFF'+begin.concat(rows).map(r=>r.map(csv).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(file);link.download=`${String(canal.codigo||'canal').replace(/[^a-zA-Z0-9_-]/g,'-')}-${title}-${iso(a)}-${iso(b)}.csv`
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),2500)
   }
   $('.tabs').onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','End','Home'].includes(e.key))return
    e.preventDefault()
    viewTab(e.key==='Home'?0:e.key==='End'?3:(tab+(e.key==='ArrowRight'?1:3))%4)
    $('#tab'+tab).focus()
   }
   root.addEventListener('change',e=>{if(e.target.id==='interval'){mode=+e.target.value;render();$('#interval')?.focus({preventScroll:true})}})
   root.addEventListener('pointerdown',e=>{if($('.plot')&&!e.target.closest('.plot')){$('.guide').hidden=true;$('.tip').hidden=true}})
   root.addEventListener('click',e=>{
    const hit=e.target.closest('button[data-action]');if(!hit)return
    const v=+hit.dataset.val
    switch(hit.dataset.action){
    case 'tab': viewTab(v);if(!hit.closest('.tabs'))$('#tab'+tab).focus({preventScroll:true});break
    case 'range': changeRange(v?Math.max(start,end-v+1):start,end);break
    case 'hours': point=v;chosen=null;viewTab(2);$('#tab2').focus({preventScroll:true});break
    case 'point': point=v;chosen=null;render();$('[data-action=point][aria-pressed=true]').focus({preventScroll:true});break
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
    case 'table':modal('Actividad por fecha',`<p class="caption">${span(a,b)}</p><table><thead><tr><th>Fecha</th><th>QR</th><th>Enlaces</th><th>Total</th><th>Consultas</th></tr></thead><tbody>${series.map(v=>`<tr><td>${span(v.a,v.b)}</td><td>${v.q}</td><td>${v.l}</td><td>${v.t}</td><td>${v.c}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td>${s.q}</td><td>${s.l}</td><td>${s.t}</td><td>${s.c}</td></tr></tfoot></table>`);break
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
   if(coordenadas)iniciarMapa()
   document.title=document.title.replace('Informe de canal',()=>nombre+' · Informe de canal')


}

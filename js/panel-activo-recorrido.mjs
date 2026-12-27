// El mismo recorrido para cargas propias y consultas atribuidas. Sólo presentación.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=v=>new Date(v).getTime();
const day=v=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Salta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(v));
const fmt=v=>new Intl.DateTimeFormat('es-AR',{day:'numeric',month:'short',timeZone:'America/Argentina/Salta'}).format(new Date(v)).replace('.','');
const stamp=v=>new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Salta'}).format(new Date(v));
const month=v=>new Intl.DateTimeFormat('es-AR',{month:'short',year:'numeric',timeZone:'America/Argentina/Salta'}).format(new Date(v));
const atMonth=(y,m)=>new Date(Date.UTC(y,m,1,3)).getTime();
const crm={nueva:'Nueva',contactado:'Contactado',visita:'Visita coordinada',visita_realizada:'Visita realizada',oferta:'Oferta enviada',cerrado:'Cerrado',descartado:'Descartado'};
const colors={nueva:'#b39ddb',contactado:'#35c6b4',visita:'#f29a5a',visita_realizada:'#7fd1c6',oferta:'#3bbf88',cerrado:'#a9dc7a',descartado:'#7b7f88'};
const ingress={borrador:'Lo estás trabajando',enviada:'Sur está validando',corregir:'Te toca corregir',rechazada:'Rechazada por Sur',aprobada:'Ingresó al CRM'};
const initial=(s,row)=>s===row.tracks.band?.[0]&&s?.known&&Math.abs(time(s.at)-time(row.origin))<1000;
const label=s=>s.label?.startsWith('Al ingresar al CRM:')?'Sur validó · '+(crm[s.key?.slice(4)]||s.label):s.key?.startsWith('crm:')?(crm[s.key.slice(4)]||s.label):s.key?.startsWith('ingreso:')?(ingress[s.key.slice(8)]||s.label):s.label;
const color=s=>colors[s.key?.replace('crm:','')]||'#aeb1b7';

export function recorridoPeriod(rows,mode,anchor,until){
  const y=Number(anchor.slice(0,4)),m=Number(anchor.slice(5,7))-1;
  if(mode==='mes')return {start:atMonth(y,m),end:atMonth(y,m+1)};
  if(mode==='trimestre')return {start:atMonth(y,Math.floor(m/3)*3),end:atMonth(y,Math.floor(m/3)*3+3)};
  if(mode==='ano')return {start:atMonth(y,0),end:atMonth(y+1,0)};
  const origins=rows.map(r=>time(r.origin)).filter(Number.isFinite);
  const startDay=day(Math.min(until,...origins));
  const future=rows.flatMap(r=>r.items.filter(i=>i.at).map(i=>time(i.at))).filter(Number.isFinite);
  const last=day(Math.max(until,...future));
  return {start:atMonth(Number(startDay.slice(0,4)),Number(startDay.slice(5,7))-1),end:atMonth(Number(last.slice(0,4)),Number(last.slice(5,7)))};
}

export function recorridoMarks(row,start,end,until){
  const band=row.tracks.band||[],points=[];
  const previous=band.filter(s=>time(s.at)<start).at(-1);
  if(previous&&!previous.terminal)points.push({...previous,position:start,detail:(previous.known?'Desde ':'Conocido desde ')+fmt(previous.at),label:label(previous),color:color(previous)});
  for(const s of band)if(time(s.at)>=start&&time(s.at)<end&&time(s.at)<=until){
    if(initial(s,row))continue;
    points.push({...s,label:label(s),color:color(s),detail:s.detail||(s.known?'':'Conocido al ')+fmt(s.at)});
  }
  const stateActions=new Set(['estado_crm','enviar','enviar_borrador','reenviar','aprobar','rechazar','corregir','gestion_crear','perfil_crear','seguimiento','identidad_guardar','perfil_editar','tarea_crear','tarea_perfil','tarea_reprogramar','tarea_cancelar']);
  for(const fact of row.facts||[])if(!stateActions.has(fact.action)&&time(fact.at)>=start&&time(fact.at)<end&&time(fact.at)<=until)points.push({...fact,label:fact.label,detail:fact.detail||fmt(fact.at)+' · '+fact.actor+(fact.recordedAt&&day(fact.recordedAt)!==day(fact.at)?' · registrado '+fmt(fact.recordedAt):''),event:true});
  for(const [index,own] of (row.tracks.own||[]).entries())if((own.value!=='activo'||index>0)&&time(own.at)>=start&&time(own.at)<end)points.push({...own,label:own.value==='pausa'?'Pausa de la inmobiliaria':own.value==='activo'?'Retomó el seguimiento':'Seguimiento propio finalizado',detail:own.detail||fmt(own.at),event:true});
  for(const i of row.items.filter(i=>i.at))if(time(i.at)>=start&&time(i.at)<end)points.push({at:i.at,label:i.label,detail:stamp(i.at)+' · '+i.actor,actor:i.actor,event:true,planned:true,overdue:time(i.at)<until&&i.actor!=='Sur',awaitingSur:time(i.at)<until&&i.actor==='Sur'});
  return points.sort((a,b)=>(a.position??time(a.at))-(b.position??time(b.at)));
}


// Unidades reales de calendario: nunca se desplaza un rótulo fuera de su fecha.
export function recorridoColumns(start,end,mode){
  const columns=[];
  for(let at=start;at<end;){
    const d=day(at),weekday=new Date(at).getUTCDay();
    const next=mode==='ano'?atMonth(Number(d.slice(0,4)),Number(d.slice(5,7))):mode==='mes'?at+86400000:at+(weekday===1?7:(8-weekday)%7)*86400000;
    const finish=Math.min(end,next);
    columns.push({start:at,end:finish,label:mode==='ano'?month(at):mode==='mes'?new Intl.DateTimeFormat('es-AR',{weekday:'short',day:'numeric',timeZone:'America/Argentina/Salta'}).format(new Date(at)):fmt(at)+' — '+fmt(finish-1)});
    at=finish;
  }
  return columns;
}
const hour=v=>new Intl.DateTimeFormat('es-AR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'America/Argentina/Salta'}).format(new Date(v));
function stateNow(row,until){
  const since=row.since,days=since?Math.max(0,Math.floor((until-time(since.at))/86400000)):0;
  return `<div class="rr-current"><span class="rr-caption">Estado ${row.cutoff?'al corte':'actual'}</span><strong class="rr-state" style="--state:${row.stateColor||'#aeb1b7'}"><i></i>${esc(row.currentLabel||'Preparando búsqueda')}</strong><small>${since?`${since.known?'Desde':'Conocido desde'} ${esc(fmt(since.at))} · ${days} ${days===1?'día':'días'}`:row.channel?'Fecha del cambio no disponible':''}</small></div>`;
}
function next(row,until,cutoff,includeState=true){
  const items=row.items.filter(i=>!cutoff||!i.at||time(i.at)<=until);
  return `<aside class="rr-next">${includeState?stateNow({...row,cutoff},until):''}<span class="rr-caption">Qué sigue${cutoff?' al corte':''}</span>${items.map(i=>`<div class="rr-pending ${i.kind==='espera'?'rr-wait':''}"><strong class="${i.at&&time(i.at)<until&&i.actor!=='Sur'?'rr-late':''}">${esc(i.label)}</strong><small>${esc(i.actor)}${i.at?' · '+esc(stamp(i.at))+(time(i.at)<until?(i.actor==='Sur'?' · pendiente de registro de Sur':' · falta resultado'):''):i.kind==='espera'?(i.since?' · desde '+esc(fmt(i.since)):'')+' · sin plazo':''}</small>${i.context?'<small>'+esc(i.context)+'</small>':''}</div>`).join('')||`<small>${row.channel?'Atiende Sur · próximo paso no informado':'Sin pendientes registrados'}</small>`}</aside>`;
}
function identity(row){
  return `<header class="rr-identity">${row.channel||row.standalone?'<h3>'+esc(row.p.nombre)+'</h3>':`<button class="rr-person" data-action="perfil" data-id="${esc(row.p.id)}">${esc(row.p.nombre)} <span aria-hidden="true">›</span></button>`}<p>${esc(row.c?.propiedad||row.property||'Búsqueda general')}</p><span class="rr-meta">Alta ${esc(fmt(row.origin))}</span><span class="rr-owner">${row.channel?esc(row.sourceLabel||'Consulta de Sur')+' · atiende Sur':row.c?.estado==='aprobada'?'La atiende Sur':row.c?.estado==='enviada'?'Sur está validando':'La atiende la inmobiliaria'}</span>${row.channel?'<small>Sin historial de cambios</small>':''}</header>`;
}
function ribbon(row,col,until){
  const known=row.tracks.knownFrom?time(row.tracks.knownFrom):until,last=row.tracks.band?.at(-1);
  const begin=Math.max(col.start,time(row.origin)),finish=Math.min(col.end,until,last?.terminal?time(last.at):until);
  if(finish<=begin)return '';
  const percent=v=>(v-col.start)/(col.end-col.start)*100;
  const unknownEnd=Math.min(finish,known),solidBegin=Math.max(begin,known);
  return (begin<unknownEnd?`<span class="rr-ribbon is-unknown" style="left:${percent(begin)}%;width:${percent(unknownEnd)-percent(begin)}%"></span>`:'')+(!row.channel&&finish>solidBegin?`<span class="rr-ribbon" style="left:${percent(solidBegin)}%;width:${percent(finish)-percent(solidBegin)}%"></span>`:'');
}
function marksFor(row,start,end,until){
  const marks=recorridoMarks(row,start,end,until);
  const first=row.tracks.band?.[0];
  if(time(row.origin)>=start&&time(row.origin)<end&&time(row.origin)<=until)marks.unshift({at:row.origin,label:initial(first,row)?'Alta · '+label(first):'Consulta recibida',color:initial(first,row)?color(first):'#aeb1b7',arrival:true});
  return marks;
}

// Carriles continuos: el anclaje temporal nunca se desplaza para acomodar texto.
export function recorridoLayout(marks,start,end,width){
  const inset=18,labelWidth=176,usable=Math.max(100,width-labelWidth-inset*2);
  const x=at=>inset+Math.max(0,Math.min(1,(at-start)/(end-start)))*usable;
  const occupied=[],placed=[];
  for(const m of marks){
    const left=x(m.position??time(m.at));
    const lines=Math.max(1,Math.ceil(m.label.length/20));
    const height=32+lines*17+(m.transfer?18:0)+(m.event&&m.actor?18:0)+(m.recordedAt&&day(m.recordedAt)!==day(m.at)?18:0),gap=8;
    let top=58;
    for(;;){const hit=occupied.find(b=>left<b.right+gap&&left+labelWidth+gap>b.left&&top<b.bottom+gap&&top+height+gap>b.top);if(!hit)break;top=hit.bottom+gap;}
    const box={...m,left,top,width:labelWidth,height};placed.push(box);occupied.push({left,right:left+labelWidth,top,bottom:top+height});
  }
  return {marks:placed,height:Math.max(144,...placed.map(m=>m.top+m.height+20)),x};
}
function displayMarks(row,start,end,until){
  const raw=marksFor(row,start,end,until),counts=new Map(),out=[];
  for(const m of raw){
    if(!m.event||m.planned){out.push({...m,transfer:m.label?.startsWith('Sur validó')});continue;}
    const key=[day(m.at),m.label,m.actor||'Inmobiliaria',m.recordedAt?day(m.recordedAt):''].join('|');
    if(!counts.has(key)){const group={...m,count:0,details:[]};counts.set(key,group);out.push(group);}
    counts.get(key).count++;counts.get(key).details.push({at:m.at,detail:m.detail||'',actor:m.actor||''});
  }
  return out.sort((a,b)=>(a.position??time(a.at))-(b.position??time(b.at))).map(m=>({...m,label:m.count>1?m.count+' × '+m.label:m.label}));
}
function plot(row,start,end,until,width){
  const laid=recorridoLayout(displayMarks(row,start,end,until),start,end,width),x=laid.x;
  const last=row.tracks.band?.at(-1),finish=Math.min(until,last?.terminal?time(last.at):until),begin=Math.max(start,time(row.origin)),known=time(row.tracks.knownFrom||until),endKnown=Math.min(finish,end);
  const band=(a,b,unknown=false)=>b>a?`<span class="rr-band ${unknown?'is-unknown':''}" style="left:${x(a)}px;width:${x(b)-x(a)}px"></span>`:'';
  const ribbons=band(begin,Math.min(endKnown,known),true)+(!row.channel?band(Math.max(begin,known),endKnown):'');
  const content=laid.marks.map(m=>{
    const symbol=m.planned?'○':m.event?'◆':'●',state=m.color||'#aeb1b7';
    const description=m.position!=null?m.detail:m.known===false?'Conocido al '+fmt(m.at):fmt(m.at)+' · '+hour(m.at);
    const payload=esc(JSON.stringify({label:m.label,at:m.at,detail:m.detail||'',actor:m.actor||'',planned:!!m.planned,details:m.count>1?m.details:undefined}));
    return `<span class="rr-stem ${m.transfer?'is-transfer':''}" style="left:${m.left}px;height:${m.top-35}px"></span><span class="rr-dot ${m.event?'is-event':''}" style="left:${m.left}px;--state:${m.arrival?'var(--cohort)':state}"></span><button class="rr-mark ${m.event?'is-fact':''} ${m.planned?'is-planned':''}" data-recorrido-mark="${payload}" data-mark-at="${esc(m.at)}" style="left:${m.left}px;top:${m.top}px;width:${m.width}px;--state:${state}"><span class="rr-tag"><i aria-hidden="true">${symbol}</i>${esc(m.label)}</span><time>${esc(description)}</time>${m.transfer?'<small>Traspaso · atiende Sur</small>':''}${m.event&&m.actor?'<small>'+esc(m.actor)+'</small>':''}${m.recordedAt&&day(m.recordedAt)!==day(m.at)?'<small>Registrado '+esc(fmt(m.recordedAt))+'</small>':''}</button>`;
  }).join('');
  return `<div class="rr-plot" style="height:${laid.height}px">${until>=start&&until<end?'<span class="rr-now-line" style="left:'+x(until)+'px"></span>':''}${ribbons}${content}</div>`;
}
export function renderRecorrido(rows,{mode='trimestre',anchor,until=Date.now(),cutoff='',monthColor,width=800,title='Consultas en el tiempo',groupClients=true,collapseClosed=false}){
  if(cutoff)rows=rows.map(r=>({...r,items:r.items.filter(i=>!i.at||time(i.at)<=until)}));
  const {start,end}=recorridoPeriod(rows,mode,anchor,until),plotWidth=mode==='todo'?Math.max(740,width):Math.max(740,(end-start)/86400000*(mode==='mes'?80:24)+212),x=recorridoLayout([],start,end,plotWidth).x;
  const ticks=recorridoColumns(start,end,mode==='mes'?'trimestre':'ano');
  const axis=ticks.map(c=>`<span class="rr-tick" style="left:${x(c.start)}px">${esc(mode==='mes'?fmt(c.start):month(c.start))}</span>`).join('')+(until>=start&&until<end?`<span class="rr-today" style="left:${x(until)}px">${cutoff?'Corte':'Hoy'} · ${esc(fmt(until))}</span>`:'');
  const cohorts=[...new Set(rows.map(r=>day(r.origin).slice(0,7)))].sort(),groups=new Map();
  for(const r of rows){const key=r.p.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
  const person=r=>r.channel||r.standalone?`<strong>${esc(r.p.nombre)}</strong>`:`<button class="rr-person" data-action="perfil" data-id="${esc(r.p.id)}">${esc(r.p.nombre)} <span aria-hidden="true">›</span></button>`;
  return `<section class="rr-panel"><header class="rr-section-head"><h2>${esc(title)}</h2><span>${esc(fmt(start))} ${new Date(start).getFullYear()} — ${esc(fmt(end-1))} ${new Date(end-1).getFullYear()}</span></header><div class="rr-legend"><b>Mes de ingreso</b>${cohorts.map(m=>`<span style="--cohort:${monthColor(m)}"><i></i>${esc(month(m+'-15T12:00:00-03:00'))}</span>`).join('')}<span class="rr-key">● Estado · ◆ Hecho · ○ Compromiso</span></div><div class="rr-board" tabindex="0" role="region" aria-label="Consultas y cambios en el tiempo" data-focus-x="${mode==='todo'?0:x(time(anchor+'T12:00:00-03:00'))}" style="--plot-width:${plotWidth}px"><div class="rr-board-inner"><div class="rr-board-head"><span class="rr-left-head">Consulta · estado actual</span><div class="rr-axis">${axis}</div><span class="rr-right-head">Qué sigue</span></div>${[...groups.values()].map(group=>`${collapseClosed&&group.every(r=>r.closed)?'<details class="rr-closed-group"><summary>'+esc(group[0].p.nombre)+' · Rechazada / sin actividad</summary>':''}${groupClients?'<header class="rr-client-group">'+person(group[0])+'</header>':''}${group.map(r=>`<article class="rr-lane" data-journey-row="${esc(r.id)}" style="--cohort:${monthColor(day(r.origin).slice(0,7))}"><header class="rr-identity">${!groupClients?person(r):''}<p>${esc(r.c?.propiedad||r.property||'Búsqueda general')}</p><span class="rr-meta">Ingresó ${esc(fmt(r.origin))}</span><span class="rr-owner">${r.channel?esc(r.sourceLabel||'Canal')+' · atiende Sur':r.c?.estado==='aprobada'?'La atiende Sur':r.c?.estado==='enviada'?'Sur está validando':'La atiende la inmobiliaria'}</span>${stateNow({...r,cutoff},until)}${r.channel?'<small>Sin historial de cambios</small>':r.c?'<button class="rr-manage" data-action="interest_options" data-id="'+esc(r.c.id)+'">Gestionar</button>':''}</header><div class="rr-plot-scroll" tabindex="0" role="region" aria-label="Recorrido de ${esc(r.p.nombre)}"><div class="rr-mobile-axis">${axis}</div>${plot(r,start,end,until,plotWidth)}</div>${next(r,until,cutoff,false)}</article>`).join('')}${collapseClosed&&group.every(r=>r.closed)?'</details>':''}`).join('')||'<p class="rr-empty">No hay consultas con esta selección.</p>'}</div></div></section>`;
}

// El PDF se arma en el dispositivo. No se cargan destinatarios ni notas en servicios externos.
import {datosDesarrollo,comodidadesPDF} from './ficha.mjs';
import {precioComercial,recursoPublicado} from './propiedades.mjs';
import {LOT_PLAN_KEY} from '../miniweb-design.mjs';
import '../gpdf-fuentes.js';
import {qrDocumento} from '../qr-asignado.mjs';
import {planProyecto,descripcionProyecto} from '../financiacion-proyecto.mjs';
import {sur as profesionalSur} from '../pdf-sur.mjs';

const L=55, R=540.28, W=R-L, C=(L+R)/2;
const tinta='#181A1C', gris='#515860', blanco='#FFFFFF', oro='#816121';
const fmt=n=>Number(n).toLocaleString('es-AR',{maximumFractionDigits:2});
const area=n=>Number(n)>0?fmt(n)+' m²':'—';
const numero=l=>l.numero.match(/\bLote\s+([^·]+)/i)?.[1].trim()||l.numero;
const manzana=l=>l.numero.match(/\bManzana\s+([^·]+)/i)?.[1].trim()||'—';
const unidad=l=>'Lote '+numero(l)+(manzana(l)==='—'?'':'  ·  Manzana '+manzana(l));
const ubicacion=o=>[o.ubicacion||o.acceso_desc,o.ciudad,o.provincia].filter(Boolean).join(', ');
const claro=s=>String(s??'').replace(/\s+/g,' ').trim();

// Extracto de la ficha publicada. La superficie se informa en los
// atributos y los precios y las cuotas en sus respectivos bloques.
export function extracto(texto,max,propiedad=false){
 const frases=String(texto??'').split(/(?<=[.!?])\s+|\n+/).map(claro).filter(frase=>{
  if(!frase||/\b(?:USD|ARS)\b|\$\s*\d|\b\d+\s+cuotas?\b/i.test(frase))return false;
  if(/^(recorra|elija|haga clic|consultanos|contactanos)\b/i.test(frase))return false;
  if(propiedad)return !/\d\s*m(?:²|2\b)|\bconstruid[oa]s?\s+en\s+\d{4}\b/i.test(frase);
  return !(/\d+\s+(?:lotes?|parcelas?)\b/i.test(frase)&&/(?:\bm²|\bm2\b|esta etapa)/i.test(frase));
 });
 // Reservar lugar para la condición del inmueble aun cuando esté al final de la descripción.
 let estado=propiedad&&frases.find(f=>/\b(?:pendientes?|por completar|a terminar|a refaccionar)\b/i.test(f)&&f.length<=max);
 const salida=[];
 for(const raw of frases){
  const frase=propiedad?raw:raw.replace(/\bloteo(s?)\b/gi,(_,plural)=>'desarrollo'+plural);
  if(frase===estado)estado=null;
  if([...salida,frase].join(' ').length>max-(estado?estado.length+1:0)){
   if(estado)continue;
   if(salida.length)break;
   const fragmento=frase.slice(0,max-1).replace(/\s+\S*$/,'').replace(/[,;:]$/,'');
   return fragmento+'…';
  }
  salida.push(frase);
 }
 return salida.join(' ');
}

function lugarDesarrollo(o,presentacion){
 // El párrafo editorial puede incluir otro nombre comercial y cantidades
 // históricas. Si no hay una ubicación específica, tomar sólo la indicación
 // geográfica de ese texto o, en su defecto, la localidad publicada.
 if(o.descripcion_ubicacion||o.acceso_desc)return extracto(o.descripcion_ubicacion,265)||ubicacion(o);
 const referencia=claro(presentacion).match(/\bubicad[oa]\s+((?:sobre|en|a)\s+.+?)(?=[.!?](?:\s|$)|$)/i)?.[1];
 if(!referencia)return ubicacion(o);
 return extracto(referencia.charAt(0).toUpperCase()+referencia.slice(1)+'.',265)||ubicacion(o);
}

async function imagen(src){
 if(!src)return null;
 const img=new Image();
 img.crossOrigin='anonymous';
 img.referrerPolicy='no-referrer';
 img.src=src;
 await img.decode();
 return img;
}
function lienzo(w,h){
 const canvas=document.createElement('canvas');
 canvas.width=Math.round(w*3);canvas.height=Math.round(h*3);
 const g=canvas.getContext('2d');
 g.scale(canvas.width/w,canvas.height/h);
 g.fillStyle=blanco;g.fillRect(0,0,w,h);
 return g;
}
function foto(doc,img,x,y,w,h,entera=false){
 if(!img)return;
 const g=lienzo(w,h);
 const escala=(entera?Math.min:Math.max)(w/img.naturalWidth,h/img.naturalHeight);
 const a=escala*img.naturalWidth,b=escala*img.naturalHeight;
 g.drawImage(img,(w-a)/2,(h-b)/2,a,b);
 doc.addImage(g.canvas.toDataURL('image/jpeg',.92),'JPEG',x,y,w,h);
}
function qr(doc,url,desarrollo,tx){
 // Un mismo punto. El símbolo impreso se escanea sin parámetro y el vínculo
 // sobre el símbolo y su rótulo es un ingreso por enlace.
 const {modules,enlace,margen}=qrDocumento(url,location.origin);
 const n=modules.size, lado=112/(n+2*margen),x=R-105,y=489;
 doc.setFillColor('#000000');
 for(let i=0;i<n;i++){
  for(let j=0;j<n;j++){
   if(!modules.get(i,j))continue;
   let fin=j+1;
   while(fin<n&&modules.get(i,fin))fin++;
   doc.rect(x+(j+margen)*lado,y+(i+margen)*lado,(fin-j)*lado+.03,lado+.03,'F');
   j=fin-1;
  }
 }
 tx(x+56,610,desarrollo?'Ver desarrollo':'Ver propiedad',10.25,true,tinta,'center');
 doc.link(x,y,112,128,{url:enlace});
}

async function datos(client,p,lote,validar,lotes){
 if(!p.esDesarrollo){
  const {data,error}=await client.from('propiedades').select('id,ciudad,provincia,ubicacion,amenidades,superficie_total,superficie_cubierta,dormitorios,banos,imagenes,descripcion,antiguedad,condicion,operacion,codigo_publico,tipo,precio,moneda,titulo').eq('id',p.propiedad_id).eq('activa',true).maybeSingle();
  if(error||!data||data.id!==p.propiedad_id||Number(data.precio)!==Number(p.precio)||data.moneda!==p.moneda||data.operacion!==p.operacion&&p.operacion!=null)throw Error('Propiedad no vigente');
  return {info:data,urls:data.imagenes?.length?data.imagenes:p.imagenes};
 }
 const vigentes=lotes.filter(l=>l.canal_id===p.canal_id&&l.proyecto_id===p.proyecto_id&&l.proyecto_slug===p.slug);
 const {project,config,web,lots,inventario,redes,engine}=await datosDesarrollo(client,{...p,lotes:vigentes},validar);
 if(lote&&!lots.some(l=>l.id===lote.id&&l.numero===lote.numero&&l.precio_usd===lote.precio_usd&&l.superficie_m2===lote.superficie_m2))throw Error('Lote no vigente');
 const disponibles=new Map(lots.map(l=>[l.id,l]));
 const plano=inventario.map(({id,estado,mapa_x,mapa_y})=>disponibles.get(id)||{id,estado,mapa_x,mapa_y});
 const {mapUrl,activeVector,shapeFor}=await web.miniwebLotMap(project,config,plano,lots);
 const rows=engine.selectorRows(plano,shapeFor,{allowPins:!activeVector});
 const fotoPlano=mapUrl?await imagen(mapUrl):null;
 lots.sort((a,b)=>numero(a).localeCompare(numero(b),'es',{numeric:true})||manzana(a).localeCompare(manzana(b),'es',{numeric:true}));
 const presentacion=config.bloques.find(b=>b.tipo==='foto-texto'&&b.activo!==false)?.contenido?.texto;
 const accesos=(Array.isArray(project.servicios)?project.servicios:[]).filter(k=>k.startsWith('calles_')&&!redes.includes(web.serviceLabels[k])).map(k=>k==='calles_ripio'?'Calles de ripio':web.serviceLabels[k]).filter(Boolean);
 const urls=[project.foto_portada,...(Array.isArray(project.fotos)?project.fotos:[])];
 return {info:project,urls,redes,lots,presentacion,accesos,plan:{rows,fotoPlano,disponibles}};
}

// Encuadre del plano común al selector y al listado. Ninguna parcela ajena a
// la cartera recibe número, precio ni el color de disponible.
function dibujarPlano(doc,plan,lote,tx,top=155,alto=321,compacto=false){
 const {rows,fotoPlano:img,disponibles}=plan;
 const formas=rows.filter(r=>r.points||r.pin);
 const y=lote?top:184,h=lote?321:252,escala=lote?alto/h:1;
 const anchoPlano=W*escala,izquierda=C-anchoPlano/2;
 if(!formas.length&&!img)return false;
 const g=lienzo(W,h);
 const ratio=img?img.naturalWidth/img.naturalHeight:843/1500;
 const puntos=formas.flatMap(r=>r.points||[r.pin]);
 const xs=puntos.map(p=>p[0]),ys=puntos.map(p=>p[1]);
 const x1=Math.min(...xs),x2=Math.max(...xs),y1=Math.min(...ys),y2=Math.max(...ys);
 let w=W,b=h,x=0,t=0;
 if(lote||!formas.length){
  b=Math.min(h,W/ratio);w=b*ratio;x=(W-w)/2;t=(h-b)/2;
 }else{
  b=Math.min((W-22)/(Math.max(.01,x2-x1)*ratio),(h-18)/Math.max(.01,y2-y1),Math.max(W/ratio,h)*1.65);
  w=ratio*b;
  const centro=(size,a,u,v)=>Math.max(10-u*a,Math.min(size-10-v*a,(size-a)/2));
  x=centro(W,w,x1,x2);t=centro(h,b,y1,y2);
 }
 if(img)g.drawImage(img,x,t,w,b);
 else{g.fillStyle='#626C67';g.fillRect(0,0,W,h)}
 const estado=r=>r.id===lote?.id?'seleccionado':disponibles.has(r.id)?'disponible':
  ['vendido','reservado'].includes(r.lot.estado)?r.lot.estado:'no_a_la_venta';
 const keys=['no_a_la_venta','vendido','reservado','disponible','seleccionado'];
 const rotulos=[];
 let marca;
 for(const r of formas.sort((a,b)=>keys.indexOf(estado(a))-keys.indexOf(estado(b)))){
  const key=estado(r),pts=(r.points||[r.pin]).map(([u,v])=>[x+u*w,t+v*b]);
  const centro=i=>pts.reduce((a,p)=>a+p[i],0)/pts.length;
  const cx=centro(0),cy=centro(1);
  g.beginPath();
  if(r.points){pts.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath()}
  else g.arc(cx,cy,5,0,2*Math.PI);
  g.fillStyle=key==='disponible'&&!lote?'#047846':LOT_PLAN_KEY[key].color;
  g.globalAlpha=key==='seleccionado' ? .46:key==='no_a_la_venta'?0:key==='vendido' ? .72:lote ? .65 : .94;
  g.fill();g.globalAlpha=1;
  g.strokeStyle=key==='seleccionado'?'#a5cde9':blanco;
  g.lineWidth=key==='seleccionado'?1.35:.84;g.stroke();
  if(key==='seleccionado')marca=[cx,Math.min(...pts.map(p=>p[1]))];
  if(!lote&&key==='disponible'){
   const ancho=Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0]));
   if(ancho>=12)rotulos.push([cx,cy,numero(r.lot),ancho]);
  }
 }
 doc.addImage(g.canvas.toDataURL('image/jpeg',.94),'JPEG',izquierda,y,anchoPlano,h*escala);
 for(const [xx,yy,num,ancho] of rotulos)tx(L+xx,y+yy+2.4,num,7.15,true,blanco,'center',ancho-1);
 if(marca){
  const [xx,yy]=marca,px=izquierda+xx*escala,py=y+(yy-2)*escala;
  doc.setFillColor('#a5cde9').setDrawColor(blanco).setLineWidth(1);
  doc.lines([[40,0],[0,22],[-15,0],[-5,7],[-5,-7],[-15,0],[0,-22]],px-20,py-29,[1,1],'FD',true);
  tx(px,py-14,numero(lote),11,true,tinta,'center',36);
 }
 const leyenda=keys.reverse().filter(k=>k==='seleccionado'?marca:k!=='reservado'||formas.some(r=>estado(r)===k));
 const size=leyenda.length>4?8.6:lote?11:9.4;
 const largos=leyenda.map(k=>doc.setFont('Montserrat','normal').setFontSize(size).getTextWidth(LOT_PLAN_KEY[k].label)+15);
 const total=largos.reduce((a,n)=>a+n,0),gap=Math.min(32,(W-total)/(largos.length-1));
 let xx=C-(total+gap*(largos.length-1))/2;
 const yy=lote?y+alto+(compacto?24:34):457;
 leyenda.forEach((k,i)=>{
  const color=k==='disponible'&&!lote?'#047846':LOT_PLAN_KEY[k].color;
  doc.setFillColor(color).setDrawColor(k==='no_a_la_venta'?'#686D70':color).setLineWidth(.7).rect(xx,yy-7,7,7,'FD');
  tx(xx+14,yy,LOT_PLAN_KEY[k].label,size,false,gris);xx+=largos[i]+gap;
 });
 return true;
}

function errorGaleria(mensaje){
 return Object.assign(new Error(mensaje),{name:'ErrorGaleriaPDF'});
}

export async function generarPDF(datos){
 const componer=await prepararPDF(datos);
 return componer(datos.opciones);
}

// La vista previa puede recomponer el texto sin pedir de nuevo el plano y las fotos
// por cada tecla. Al emitir se vuelven a leer los datos de la oferta.
export async function prepararPDF({PDF,client,p,marca,perfil={},cotizacion,lote,validar,lotes,url,avisar}){
 const [fuente,sur,aliado]=await Promise.all([
  datos(client,p,lote,validar,lotes),imagen('/assets/logos/logo-vertical-negro.png'),
  imagen(marca.logo)
 ]);
 const urls=[...new Set((fuente.urls||[]).map(v=>recursoPublicado(v)).filter(Boolean))];
 // Conservar el orden editorial por identidad de la foto aunque el panel
 // cambie de portada. Si la imagen ya no forma parte de la ficha, no se usa.
 const portada=fuente.info.codigo_publico==='NR-ZG9KP'?urls.findIndex(u=>new URL(u).pathname.split('/').pop().startsWith('1779943802644_')):-1;
 if(portada>0)urls.unshift(...urls.splice(portada,1));
 const originales=urls.slice(1);
 // El catálogo pertenece a esta lectura. Al emitir, se contrasta de nuevo
 // cada identidad elegida con las fotos publicadas del mismo inmueble.
 const cache=new Map();
 function cargar(u){
  if(!cache.has(u))cache.set(u,imagen(u).catch(()=>{cache.delete(u);return null}));
  return cache.get(u);
 }
 const base=await Promise.all(urls.slice(0,5).map(cargar));
 const portadaFija=base[0];
 const iniciales=originales.slice(0,4).filter((u,i)=>base[i+1]);
 if(base.some(img=>!img))avisar('No se pudieron incluir todas las fotos publicadas.');
 async function componer(opciones={}){
  const ids=opciones.fotos??iniciales;
  if(!Array.isArray(ids)||ids.length>8||new Set(ids).size!==ids.length||
     ids.some(id=>!originales.includes(id))||(!ids.length&&opciones.fotos))
    throw errorGaleria('Revisá las fotos de la galería. La oferta pudo haber cambiado.');
  const fotos=[portadaFija];
  for(const u of ids){
   const foto=await cargar(u);
   if(!foto)throw errorGaleria('No se pudo cargar una foto elegida. Revisá la galería.');
   fotos.push(foto);
  }
  for(const u of cache.keys())if(u!==urls[0]&&!ids.includes(u))cache.delete(u);
  return componerPDF({PDF,p,marca,perfil,opciones,cotizacion,lote,url,fuente,fotos,sur,aliado});
 }
 componer.galeria={originales,iniciales};
 return componer;
}

// La observación se mide antes de dibujar. Conservar los saltos escritos
// y evitar que el último renglón abra una hoja por sí solo.
function distribuir(lineas,capacidad,continuacion){
 if(lineas.length<=capacidad)return {inicio:lineas,resto:[],hojas:[]};
 const propuestas=[];
 for(let n=Math.min(capacidad,lineas.length-3);n>=3;n--){
  const inicio=lineas.slice(0,n),resto=lineas.slice(n);
  while(inicio.at(-1)==='')inicio.pop();
  while(resto[0]==='')resto.shift();
  if(inicio.filter(Boolean).length<3||resto.filter(Boolean).length<3||!continuacion(resto.length))continue;
  propuestas.push({inicio,resto,hojas:[],peso:inicio.length+(/[.!?…]$/.test(inicio.at(-1))?10:0)});
 }
 if(propuestas.length)return propuestas.sort((a,b)=>b.peso-a.peso)[0];
 if(continuacion(lineas.length))return {inicio:[],resto:lineas,hojas:[]};
 // Si la nota requiere hojas propias, repartirla completa en bloques parejos.
 const hojas=[],pendientes=lineas.slice();
 while(pendientes.length){
  const cantidad=Math.ceil(pendientes.length/38);
  let n=Math.ceil(pendientes.length/cantidad);
  if(cantidad>1){
   for(let k=n;k>=n-3;k--){
    if(/[.!?…]$/.test(pendientes[k-1])&&pendientes.length-k<=38*(cantidad-1)){n=k;break}
   }
  }
  const hoja=pendientes.splice(0,n);
  while(hoja.at(-1)==='')hoja.pop();
  while(pendientes[0]==='')pendientes.shift();
  if(hoja.length)hojas.push(hoja);
 }
 return {inicio:[],resto:[],hojas};
}

function nombreComercial(s){
 const valor=claro(s);
 if(valor!==valor.toUpperCase())return valor;
 return valor.toLocaleLowerCase('es').replace(/\p{L}+/gu,(palabra,i)=>
  i&&/^(de|del|la|en|con|y|al)$/.test(palabra)?palabra:palabra[0].toUpperCase()+palabra.slice(1));
}

function iconoServicio(doc,x,y,nombre){
 const trazo=(...puntos)=>{
  const [inicio,...resto]=puntos;
  let [a,b]=inicio;
  doc.lines(resto.map(v=>{
   const paso=v.map((n,i)=>n-(i%2?b:a));
   [a,b]=v.slice(-2);
   return paso;
  }),x+inicio[0]*.85,y+inicio[1]*.85,[.85,.85],'S');
 };
 doc.setDrawColor('#805E1B').setLineWidth(1.4);
 if(/electricidad|energía/i.test(nombre))trazo([14,1],[3,14],[10.8,14],[9.7,23],[21,9.3],[13.2,9.3],[14,1]);
 else if(/agua/i.test(nombre))trazo([12,1.7],[10,6,4.5,9,4.5,14.5],[4.5,24.5,19.5,24.5,19.5,14.5],[19.5,9,14,6,12,1.7]);
 else if(/gas/i.test(nombre)){
  trazo([11,1],[13,7,5,8,5,15],[5,24.5,20,24.5,20,14.5],[20,11,18,8,17.3,7.8],[17,10,16,10,15,11],[16,6.8,13.5,3,11,1]);
  trazo([10,21],[8.5,18,10,16,12.8,13.5],[13.2,16,17,18,15,21]);
 }else if(/cloaca/i.test(nombre)){
  trazo([3,5],[9,5],[14,5,17,8,17,13],[17,19]);trazo([3,12],[8,12],[9.5,12,10,12.5,10,14],[10,19]);
  trazo([3,3],[3,14]);trazo([8,19],[19,19]);trazo([7,22],[20,22]);
 }else if(/fibra/i.test(nombre)){
  for(const v of [3,12,21])doc.circle(x+v*.85,y+3.4,1.74,'S');
  trazo([3,6],[3,11,9,10,9,16],[9,22]);trazo([12,6],[12,22]);trazo([21,6],[21,11,15,10,15,16],[15,22]);
 }else if(/calle|ripio|pavimento/i.test(nombre)){
  trazo([3,21],[8,3]);trazo([21,21],[16,3]);
  for(const v of [3,10,18])trazo([12,v],[12,v+3]);
 }else trazo([3,12],[9,18],[21,5]);
}

export function componerPDF({PDF,p,marca,perfil,opciones,cotizacion,lote,url,fuente,fotos,sur,aliado}){
 const {info:o,redes=[],lots=[],plan}=fuente;
 const desarrollo=!!p.esDesarrollo;
 const doc=new PDF({unit:'pt',format:'a4',compress:true,putOnlyUsedFonts:true,precision:4});
 for(const [key,peso] of [['montR','normal'],['montSB','bold']]){
  const nombre=key+'.ttf';
  doc.addFileToVFS(nombre,window.GPDF_FUENTES[key]);
  doc.addFont(nombre,'Montserrat',peso);
 }
 const nombreFicha=claro((desarrollo?o.nombre:o.titulo)||p.titulo);
 const ciudad=/^el bols[oó]n$/i.test(o.ciudad)?'El Bolsón':o.ciudad;
 const tipo=cotizacion?'Cotización de '+(lote?'lote':'propiedad'):desarrollo?'Desarrollo':'Ficha de propiedad';
 doc.setProperties({title:(cotizacion?tipo+' · ':'')+nombreFicha+(lote?' · '+unidad(lote):''),author:'Sur Patagonian · '+marca.nombre,subject:tipo});
 function texto(x,y,s,z=11,b=false,color=tinta,alinear='left',max=W,espacio=0){
  const val=String(s??'').trim();
  if(!val)return;
  doc.setFont('Montserrat',b?'bold':'normal').setFontSize(z).setTextColor(color);
  const ancho=doc.getTextWidth(val)+espacio*(val.length-1);
  if(ancho>max){const f=max/ancho;doc.setFontSize(z*f);espacio*=f}
  // Posicionar desde la izquierda evita aplicar dos veces el espaciado en jsPDF.
  const ajuste=alinear==='right'?1:alinear==='center' ? .5:0;
  doc.text(val,x-ajuste*Math.min(ancho,max),y,{align:'left',charSpace:espacio});
 }
 const etiqueta=(x,y,s,a='left',color=gris,z=8.7,g=1.65,w=W)=>texto(x,y,s.toUpperCase(),z,true,color,a,w,g);
 const titulo=(y,s,x=L,a='left')=>etiqueta(x,y,s,a,tinta,10,1.85);
 const linea=y=>doc.setDrawColor(tinta).setLineWidth(.83).line(L,y,R,y);
 const caja=(x,y,w,h,c)=>doc.setFillColor(c).rect(x,y,w,h,'F');
 const pagina=()=>doc.addPage();
 const dividir=(s,w,z,b=false)=>doc.setFont('Montserrat',b?'bold':'normal').setFontSize(z).splitTextToSize(String(s||''),w);

 const escribir=(lineas,y,z=10.75,paso=17,x=L,b=false)=>lineas.forEach((s,i)=>texto(x,y+i*paso,s,z,b));
 const envolver=(s,w=W,z=10.75,b=false)=>claro(s)?dividir(claro(s),w,z,b):[];
 const mensaje=[];
 for(const fila of String(opciones.mensaje||'').trim().split(/\r?\n/)){
  if(claro(fila))mensaje.push(...envolver(fila));
  else if(mensaje.at(-1))mensaje.push('');
 }
 const cliente=envolver(opciones.destinatario,268,12.4,true);
 const contacto=opciones.contacto?.trim()||perfil.responsable;
 const nombreLargo=envolver(contacto,351,16.8,true);
 const elevar=Math.max(0,nombreLargo.length-1)*20;
 const direccion=nombreComercial(o.ubicacion||o.acceso_desc);
 const operacion=claro(o.operacion).replaceAll('_',' ').replace(/^./,s=>s.toUpperCase());
 const importe=lote?'USD '+fmt(lote.precio_usd):precioComercial(o);
 const condicion=desarrollo?claro(o.financiacion||o.condiciones_venta):'';
 const cuotas=planProyecto(condicion);
 const detallePlan=cuotas?[]:envolver(condicion);
 const altoPlan=cuotas?51:detallePlan.length?27+17*(detallePlan.length-1):0;
 const lugar=desarrollo?envolver(lugarDesarrollo(o,fuente.presentacion),W,12.5):[];
 const servicios=[...new Set([...redes,...(fuente.accesos||[])].map(s=>s==='Luz'?'Electricidad':s))];
 const filas=[];
 for(let i=0;i<servicios.length;i+=3){
  const items=servicios.slice(i,i+3).map(s=>({s,lineas:envolver(s,116,12.25)}));
  filas.push({items,extra:16*(Math.max(...items.map(it=>it.lineas.length))-1)});
 }
 const altoLugar=lugar.length?19*(lugar.length-1):0;
 const extraServicios=filas.reduce((n,f)=>n+f.extra,0);
 const ejes=[L,C,R],alinear=['left','center','right'];
 function galeria(y,inicio){
  const lista=fotos.slice(inicio,inicio+8);
  if(!lista.length)return;
  const encuadrar=(img,x,t,w,h)=>foto(doc,img,x,t,w,h,/galp[oó]n/i.test(o.tipo));
  const limite=Math.min(467,479-elevar),alto=limite-y;
  const n=lista.length;
  if(n===4&&!opciones.destacada&&alto>=139) {
    const ancho=(W-7)/2, proporcion=desarrollo?319/588:368/664;
    const h=Math.min((alto-7)/2,ancho*proporcion),w=cotizacion?ancho:Math.min(ancho,h/proporcion);
    lista.forEach((img,i)=>encuadrar(img,L+(ancho-w)+i%2*(w+7),y+Math.floor(i/2)*(h+7),w,h));
    return;
  }
  if(alto<=0)throw errorGaleria('Acortá el mensaje para que entren las fotos.');
  // Si la nota ocupa casi todo el espacio disponible, usar una tira.
  if(alto<110){
   const gap=5,w=(W-(n-1)*gap)/n;
   lista.forEach((img,i)=>encuadrar(img,L+i*(w+gap),y,w,alto));
   return;
  }
  const gap=6;
  // Los marcos comparten bordes. Cada foto se encuadra desde su centro.
  function tira(a,x,top,w,h){
    const b=(w-gap*(a.length-1))/a.length;
    a.forEach((img,i)=>encuadrar(img,x+i*(b+gap),top,b,h));
  }
  if(n===1){encuadrar(lista[0],L,y,W,Math.min(alto,291));return}
  if(n===2){
   const factor=opciones.destacada ? .61 : .5,primera=(W-gap)*factor;
   const h=Math.min(alto,184);
   encuadrar(lista[0],L,y,primera,h);
   encuadrar(lista[1],L+primera+gap,y,W-gap-primera,h);return;
  }
  if(n<=5){
   if(n===4&&!opciones.destacada){
    const h=(alto-gap)/2;tira(lista.slice(0,2),L,y,W,h);tira(lista.slice(2),L,y+h+gap,W,h);return;
   }
   const columnas=n===5?2:1,filas=(n-1)/columnas;
   const h=Math.min(alto,n===5?205:245),w=W*(n===5?.495:n===3?.64:.68);
   const hh=(h-gap*(filas-1))/filas;
   encuadrar(lista[0],L,y,w,h);
   for(let i=0;i<filas;i++)tira(lista.slice(1+i*columnas,1+(i+1)*columnas),L+w+gap,y+i*(hh+gap),W-w-gap,hh);
   return;
  }
  if(n===8&&!opciones.destacada&&alto>=222){
    const a=(Math.min(316,alto)-gap*2)/3.27;
    tira(lista.slice(0,2),L,y,W,a*1.27);
    tira(lista.slice(2,5),L,y+a*1.27+gap,W,a);
    tira(lista.slice(5),L,y+a*2.27+gap*2,W,a);return;
  }
  if(opciones.destacada||n===7){
   const topCount=n===8?4:3;
   const h=Math.min(alto,n===6?258:n===7?236:205);
   const topH=(h-gap)*(n===7?.575:.545),bottomH=h-gap-topH;
   const wide=(W-(topCount-1)*gap)*(topCount===3?.45:.37);
   encuadrar(lista[0],L,y,wide,topH);
   tira(lista.slice(1,topCount),L+wide+gap,y,W-wide-gap,topH);
   tira(lista.slice(topCount),L,y+topH+gap,W,bottomH);return;
  }
  const m=n/2,h=Math.min((alto-gap)/2,(W-gap*(m-1))/m*.78);
  tira(lista.slice(0,m),L,y,W,h);
  tira(lista.slice(m),L,y+h+gap,W,h);
 }
 function cierre(){
  qr(doc,url,desarrollo,texto);
  etiqueta(L,502-elevar,'Contacto comercial','left',oro,9.2,1.35);
  escribir(nombreLargo,531-elevar,16.8,20,L,true);
  const profesional=contacto===perfil.responsable?'Responsable profesional':perfil.responsable;
  if(profesional&&perfil.matricula)texto(L,551,profesional+' · Matrícula '+perfil.matricula,10.4,false,gris,'left',355);
  texto(L,575,[perfil.direccion,perfil.ciudad,perfil.provincia].filter(Boolean).join(', '),10.8,false,tinta,'left',355);
  if(perfil.whatsapp)texto(L,593,'WhatsApp '+perfil.whatsapp,10.8,true,tinta,'left',355);
  texto(L,611,perfil.correo,10.8,false,tinta,'left',355);
  linea(644);
  texto(L,676,marca.nombre+' · Representante autorizado de Sur Patagonian',12,true);
  const {sede,nombre:martillera,cargo,matricula,folio,tomo}=profesionalSur;
  const legal=envolver('La operación se formaliza en '+sede+', a través de Sur Patagonian y con la intervención de la '+cargo.toLocaleLowerCase('es')+' '+martillera+'.',W,10.7);
  escribir(legal,701,10.7);
  texto(L,722+(legal.length-1)*17,'Matrícula '+matricula+' · Folio '+folio+', tomo '+tomo,9.6,false,gris);
  if(cotizacion){
   const validez='Cotización válida por ';
   doc.setFont('Montserrat','normal').setFontSize(10.7).setTextColor(tinta);
   doc.text(validez,L,769,{charSpace:0});
   texto(L+doc.getTextWidth(validez),769,'10 días hábiles.',10.7,true);
  }
  texto(L,805,'Sumate a nuestra red',11.4,true,oro);
  // El dominio impreso no reemplaza el vínculo de la asignación.
  texto(R,805,'www.'+new URL(url).hostname.replace(/^(staging|www)[.]/,''),11.4,true,tinta,'right');
 }
 function condiciones(y){
  if(!condicion)return;
  titulo(y,'Financiación');
  if(!cuotas){escribir(detallePlan,y+27);return}
  [cuotas.entrega,cuotas.saldo,cuotas.importe].forEach((v,i)=>{
   texto(ejes[i],y+29,['Entrega inicial','Saldo financiado',cuotas.etiqueta][i],11,false,gris,alinear[i],152);
   texto(ejes[i],y+51,v,15,true,tinta,alinear[i],152);
  });
 }
 function atributos(y){
  const stats=[['Dormitorios',o.dormitorios],['Baños',o.banos],['Sup. cubierta',area(o.superficie_cubierta)],['Sup. total',area(o.superficie_total)]].filter(([,v])=>v!=null&&v!=='—');
  stats.forEach(([s,v],i)=>{
   const x=stats.length===4?L+W*[0,.355,.659,1][i]:L+W*i/Math.max(1,stats.length-1);
   const a=i===0?'left':i===stats.length-1?'right':'center';
   etiqueta(x,y,s,a,gris,8.45,1.25,110);texto(x,y+24,v,17,true,tinta,a,110);
  });
 }
 function ubicacionServicios(y,compacto=false){
  if(lugar.length){
   titulo(y,'Ubicación');escribir(lugar,y+(compacto?24:29),12.5,19);
   y+=(compacto?58:91)+altoLugar;
  }
  if(!filas.length)return;
  titulo(y,'Servicios e infraestructura');
  y+=compacto?33:42;
  for(const fila of filas){
   fila.items.forEach(({s,lineas},i)=>{
    const x=L+170*i;
    iconoServicio(doc,x,y-15,s);
    escribir(lineas,y,12.25,16,x+28);
   });
   y+=(compacto?34:41)+fila.extra;
  }
 }
 function alturaZona(compacto){
  const detalle=lugar.length?(compacto?24:29)+altoLugar:0;
  if(!filas.length)return detalle;
  return (lugar.length?detalle+(compacto?34:62):0)+(compacto?33:42)+(filas.length-1)*(compacto?34:41)+extraServicios;
 }

 const rotulo=cotizacion?'Observaciones de la cotización':'Mensaje para el cliente';
 function notas(lineas,y,continuar=false){
  if(!lineas.length)return;
  titulo(y-27,continuar?'Continuación de las observaciones':rotulo);
  escribir(lineas,y);
 }
 function anexos(partes,para=[]){
  partes.hojas.forEach((lineas,i)=>{
   pagina();
   texto(L,78,nombreFicha,20,true,tinta,'left',285);
   texto(R,78,lote?unidad(lote):tipo,12,true,tinta,'right',190);
   linea(104);
   if(!i)escribir(para,133,11);
   const inicio=139+(i?0:para.length*17);
   titulo(inicio,i?'Continuación de las observaciones':rotulo);
   escribir(lineas,inicio+31,10.75,Math.min(20,(789-inicio-31)/Math.max(1,lineas.length-1)));
  });
 }
 function espacioPlano(n){
  const compacto=n>0||572+alturaZona(false)>789;
  let top=n?119+(n-1)*17:63;
  const margen=compacto?56:96;
  if(n)top-=Math.min(12,Math.max(0,top+48+margen+alturaZona(true)+270-789));
  const y=compacto?top+48:155;
  const alto=Math.min(321,789-y-margen-alturaZona(compacto));
  return {top,y,alto,compacto,margen};
 }
 function cotizar(){
  const extra=Math.max(0,cliente.length-1)*16;
  const ajuste=lote?68:65;
  const planAparte=lote&&608+extra+altoPlan-48>789;
  const base=lote?608+extra+(condicion&&!planAparte?altoPlan+78:27):680+extra;
  const capacidad=planAparte?0:Math.max(0,1+Math.floor((789-base+ajuste)/17));
  const partes=distribuir(mensaje,capacidad,n=>lote?espacioPlano(n).alto>=260:205+(n-1)*17<=Math.min(315,345-elevar));
  const quitar=partes.inicio.length?Math.max(0,base+17*(partes.inicio.length-1)-789):0;
  const proporcion=quitar/ajuste;
  const y=(lote?435:395)-(lote?12:14)*proporcion;
  etiqueta(L,y,'Destinatario');etiqueta(R,y,'Fecha de emisión','right');
  escribir(cliente,y+21,12.4,16,L,true);
  texto(R,y+21,new Intl.DateTimeFormat('es-AR',{dateStyle:'long',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date()),11.6,false,tinta,'right',207);
  const fila=(lote?504:464)+extra-(lote?30:32)*proporcion;
  titulo(fila,'Unidad:');
  titulo(fila,lote||operacion==='Venta'?'Valor de venta:':'Precio de '+operacion+':',R,'right');
  texto(L,fila+33,lote?'Lote '+numero(lote):nombreComercial(o.tipo||p.tipo||'Propiedad').replaceAll('_',' ').replace(/^./,s=>s.toUpperCase()),28,true,tinta,'left',230);
  texto(R,fila+33,importe,28,true,tinta,'right',245);
  const detalle=lote?'Superficie de '+area(lote.superficie_m2)+(manzana(lote)==='—'?'':'  ·  Manzana '+manzana(lote)):direccion;
  texto(L,fila+56,detalle,11,false,gris);
  if(lote){
   if(planAparte)planExtenso();
   else condiciones(Math.min(608+extra-48*proporcion,789-altoPlan));
  }else atributos(578+extra-50*proporcion);
  notas(partes.inicio,base-quitar);
  anexos(partes);
  return partes;
 }
 function planExtenso(){
  // Solo para condiciones libres que por sí solas exceden la portada.
  const pendientes=detallePlan.slice();
  while(pendientes.length){
   pagina();titulo(65,'Financiación');
   escribir(pendientes.splice(0,Math.ceil(pendientes.length/Math.ceil(pendientes.length/40))),94);
  }
 }
 function plano(partes){
  pagina();
  const {top,y,alto,compacto,margen}=espacioPlano(partes.resto.length);
  const altoReal=Math.max(260,alto);
  if(partes.resto.length)notas(partes.resto,87-Math.min(8,119+(partes.resto.length-1)*17-top),!!partes.inicio.length);
  titulo(top,'Plano del desarrollo');
  texto(L,top+(compacto?26:42),unidad(lote),14,true,tinta,'left',compacto?255:340);
  const medidas=area(lote.superficie_m2)+(lote.superficie_m2>0?'  ·  USD '+fmt(Math.round(lote.precio_usd/lote.superficie_m2))+' por m²':'');
  texto(compacto?R:L,top+(compacto?26:64),medidas,11.6,false,gris,compacto?'right':'left',compacto?220:W);
  const estadoY=top+(compacto?0:42);
  texto(R,estadoY,'DISPONIBLE',12,true,'#255F40','right',165,.8);
  const inicio=R-doc.getTextWidth('DISPONIBLE')-8;
  doc.setFillColor('#369963').circle(inicio-12,estadoY-4.5,3.45,'F');
  if(!dibujarPlano(doc,plan,lote,texto,y,altoReal,compacto)){
   const ancho=W*altoReal/321;
   foto(doc,fotos[1],C-ancho/2,y,ancho,altoReal);
  }
  if(alto<260){pagina();ubicacionServicios(65)}
  else ubicacionServicios(y+alto+margen,compacto);
 }

 // Las fichas admiten destinatario y mensaje opcionales. El bloque puede
 // ocupar el comienzo de la hoja siguiente, antes de las fotos.
 function personalizar(y){
  const para=envolver(opciones.destinatario?'Para '+opciones.destinatario:'',W,11);
  const alto=para.length*17+(para.length&&mensaje.length?26:0);
  const disponible=Math.min(467,479-elevar)-(desarrollo?139:180);
  const normal=n=>alto+40+n*17;
  // Tomar el espacio del margen superior para no mover la galería ni cambiar de hoja.
  const inicioCompacto=34,separacionTitulo=42;
  const compacto=(n,conNombre=para.length>0)=>inicioCompacto+(conNombre?para.length*15+18:0)
   +23+(n-1)*14+separacionTitulo-(desarrollo?80:65);
  const cabe=n=>normal(n)+110<=disponible||compacto(n)+64<=disponible+(desarrollo?0:26);
  const base=y+alto+(mensaje.length?27:0);
  const capacidad=Math.max(0,1+Math.floor((789-base)/17));
  const partes=distribuir(mensaje,capacidad,cabe);
  const difiere=para.length&&(y+alto>789||mensaje.length&&!partes.inicio.length);
  function escribirBloque(inicio,lineas,conNombre,continuar){
   if(conNombre)escribir(para,inicio,11);
   notas(lineas,inicio+(conNombre?alto:0)+27,continuar);
  }
  escribirBloque(y,partes.inicio,!difiere,false);
  anexos(partes,difiere?para:[]);
  return ()=>{
   if(!partes.resto.length&&!(difiere&&!mensaje.length))return 0;
   const n=partes.resto.length;
   if(n&&normal(n)+215>disponible){
    let y=inicioCompacto;
    if(difiere){escribir(para,y,11,15);y+=para.length*15+18}
    titulo(y,partes.inicio.length?'Continuación del mensaje':rotulo);
    escribir(partes.resto,y+23,10.75,14);
    return compacto(n,difiere);
   }
   escribirBloque(n&&!desarrollo?53:58,partes.resto,difiere,!!partes.inicio.length);
   return (difiere?alto:0)+(n?27+17*n:0)+13;
  };
 }
 function fichaCasa(){
  titulo(389,'Operación:');texto(L,422,operacion,28,true,tinta,'left',222);
  if(opciones.precio){
   titulo(389,'Precio:',R,'right');
   texto(R,422,importe,28,true,tinta,'right',251);
  }
  atributos(476);
  const descripcion=envolver(extracto(o.descripcion,365,true),W,11);
  const items=comodidadesPDF(o).map(v=>v==='Wifi'?'Wi-Fi':v==='Apto mascotas'?'Apto para mascotas':v);
  const orden=['Gas natural','Electricidad','Agua corriente','Wi-Fi','Cocina equipada','Calefacción','Cochera','Baulera','Jardín','Vista a la montaña','Apto para mascotas'];
  items.sort((a,b)=>(orden.includes(a)?orden.indexOf(a):99)-(orden.includes(b)?orden.indexOf(b):99));
  const filas=Math.ceil(items.length/3);
  const espacio=Math.max(0,(descripcion.length-1)*18+28+Math.max(filas-1,0)*21+584+54-789);
  let y=557-Math.min(28,espacio);
  if(descripcion.length){
   titulo(y,'La propiedad');escribir(descripcion,y+27,11,18);
   y+=27+(descripcion.length-1)*18+Math.max(33,54-espacio);
  }
  if(items.length){
   const paso=filas<2?21:Math.min(21,(789-y-28)/(filas-1));
   if(paso<15){pagina();y=65}
   const altura=paso<15?21:paso;
   titulo(y,'Comodidades');
   items.forEach((s,i)=>{
    const x=L+Math.floor(i/filas)*170,base=y+28+i%filas*altura;
    caja(x,base-5.6,3.8,3.8,'#B58D39');texto(x+12,base,s,10.75,false,tinta,'left',133);
   });
   y+=28+(filas-1)*altura+42;
  }
  return personalizar(y);
 }
 function fichaTecnica(extra){
  const reducir=!cotizacion&&extra+254>Math.min(467,479-elevar);
  const inicio=65+extra;
  texto(L,inicio,'Ficha técnica',20,true);
  [['Referencia',o.codigo_publico],['Antigüedad',o.antiguedad],['Estado',o.condicion]].filter(a=>a[1]).forEach(([s,v],i)=>{
   etiqueta(L+i*170,inicio+(reducir?27:34),s);texto(L+i*170,inicio+(reducir?46:55),v,12,true,tinta,'left',145);
  });
  if(!cotizacion)texto(L,inicio+(reducir?69:88),[direccion,ciudad,o.provincia].filter(Boolean).join(', '),11.4);
  galeria(inicio+(reducir?89:cotizacion&&extra?90:115),1);
 }
 function fichaDesarrollo(){
  const precios=lots.map(l=>Number(l.precio_usd)).filter(n=>n>0),areas=lots.map(l=>Number(l.superficie_m2)).filter(n=>n>0);
  const rango=areas.length?(Math.min(...areas)!==Math.max(...areas)?fmt(Math.min(...areas))+' a ':'')+area(Math.max(...areas)):'—';
  const desde=precios.length!==lots.length||new Set(precios).size>1;
  const precio=precios.length?(desde?'Desde ':'')+'USD '+fmt(Math.min(...precios)):'A consultar';
  const resumen=extracto(descripcionProyecto(o),220)||extracto(o.descripcion_ubicacion||fuente.presentacion,220)||ubicacion(o);
  const prefijo=nombreFicha+' es un desarrollo en '+[ciudad,o.provincia].filter(Boolean).join(', ')+', ';
  const frase=resumen.startsWith(prefijo)?resumen.slice(prefijo.length):resumen;
  const datos=claro(p.datos).split(' · ');
  const magnitudes=datos.length===2?'El desarrollo abarca '+datos[0]+' y cuenta con '+datos[1]+'.':datos[0];
  const intro=[...envolver(frase.charAt(0).toUpperCase()+frase.slice(1),W,11.5),...envolver(magnitudes,W,11.5)];
  const ajuste=Math.min(16,Math.max(0,intro.length-2)*8);
  titulo(508-ajuste,'El desarrollo');
  escribir(intro,535-ajuste,11.5,20);
  const y=Math.max(616-ajuste,535-ajuste+(intro.length-1)*20+36);
  [[lots.length+(lots.length===1?' lote':' lotes'),'Disponibles'],[rango,'Superficie por lote'],[precio,'Precio por lote']].forEach(([v,s],i)=>{
   etiqueta(ejes[i],y,s,alinear[i],gris,8.7,1.4,159);
   texto(ejes[i],y+29,v,19,true,tinta,alinear[i],155);
  });
  const proximo=Math.max(y+64,Math.min(y+96,789-altoPlan));
  if(condicion&&proximo+altoPlan>789)planExtenso();
  else condiciones(proximo);
  const antesGaleria=personalizar(condicion?proximo+altoPlan+44:y+78);
  const compactar=alturaZona(false)>217;
  const altura=alturaZona(compactar);
  // Balancear el inventario entre las hojas para no dejar un solo lote aparte.
  const cantidad=Math.max(1,Math.ceil(lots.length/14));
  const porHoja=Math.ceil(lots.length/cantidad);
  for(let n=0;n<cantidad;n++){
   pagina();texto(L,65,'Lotes disponibles',20,true);
   texto(R,64,lots.length===1?'1 unidad':lots.length+' unidades',12,false,gris,'right');
   const cols=[L+14,C,R-14];
   ['Lote','Manzana','Superficie'].forEach((s,j)=>etiqueta(cols[j],109,s,alinear[j]));
   linea(123);
   const grupo=lots.slice(n*porHoja,(n+1)*porHoja);
   const paso=grupo.length?Math.max(22,Math.min(29,(789-166-altura)/grupo.length)):29;
   grupo.forEach((l,j)=>{
    const top=123+paso*j;
    if(!(j%2))caja(L,top+.2,W,paso-.4,'#F6F5F1');
    [numero(l),manzana(l),area(l.superficie_m2)].forEach((s,k)=>texto(cols[k],top+paso/2+4.5,s,k?11.45:11.8,!k,tinta,alinear[k],140));
   });
   const fin=123+grupo.length*paso;
   linea(fin);
   if(n===cantidad-1){
    if(fin+43+altura>789){pagina();ubicacionServicios(65)}
    else ubicacionServicios(fin+43,compactar);
   }
  }
  return antesGaleria;
 }
 foto(doc,aliado,L,26,110,60,true);
 foto(doc,sur,R-144,11.6,144,88.8,true);
 linea(105);
 const clase=(cotizacion?tipo:desarrollo?'Ficha de desarrollo':tipo).toUpperCase();
 doc.setFont('Montserrat','bold').setFontSize(10);
 const espacioTitulo=W-20-doc.getTextWidth(clase)-(clase.length-1)*1.4;
 texto(L,143,desarrollo?nombreFicha:nombreComercial(nombreFicha),25,true,tinta,'left',espacioTitulo);
 etiqueta(R,142,clase,'right','#805E1B',10,1.4);
 etiqueta(L,164,[ciudad,o.provincia].filter(Boolean).join(' · '),'left',gris,8.2,2.45);
 const planoPortada=desarrollo&&!cotizacion&&dibujarPlano(doc,plan,null,texto);
 if(!planoPortada)foto(doc,fotos[0],L,184,W,lote?211:desarrollo?252:165.6,/galp[oó]n/i.test(o.tipo));
 let extra=0;
 if(cotizacion){
  const partes=cotizar();
  if(lote){plano(partes);pagina()}
  else{
   pagina();
   if(partes.resto.length){
    notas(partes.resto,76,!!partes.inicio.length);
    extra=50+(partes.resto.length-1)*17;
   }
  }
 }else{
  const continuar=desarrollo?fichaDesarrollo():fichaCasa();
  pagina();extra=continuar();
 }
 if(!desarrollo)fichaTecnica(extra);
 else{
  texto(L,80+extra,'Galería del desarrollo',20,true);
  const calle=claro(fuente.presentacion).match(/\bubicad[oa]\s+(?:sobre|en)\s+la\s+calle\s+([^,.\n]+)/i)?.[1];
  const direccion=o.acceso_desc||!calle?o:{...o,acceso_desc:'Calle '+calle};
  texto(L,106+extra,ubicacion(direccion),11,false,gris);
  galeria(139+extra,1);
 }
 cierre();
 return doc;
}

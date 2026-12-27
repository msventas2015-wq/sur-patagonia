// PDF.js 5.6.205, distribuido con el panel. Sólo se leen los bytes producidos
// por el exportador en esta pestaña. También funciona sin visor PDF nativo.
export async function lector(){
 const pdf=await import('../vendor/pdfjs.mjs');
 pdf.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdfjs.worker.mjs',import.meta.url).href;
 return pdf;
}

async function pagina(p,n,total,ancho){
 const hoja=document.createElement('div'),canvas=document.createElement('canvas');
 const viewport=p.getViewport({scale:ancho/p.getViewport({scale:1}).width});
 canvas.width=Math.ceil(viewport.width);
 canvas.height=Math.ceil(viewport.height);
 canvas.setAttribute('role','img');
 canvas.setAttribute('aria-label','Página '+n+' de '+total);
 hoja.append(canvas);
 const [,anotaciones,texto]=await Promise.all([
  p.render({canvasContext:canvas.getContext('2d'),viewport}).promise,
  p.getAnnotations(),p.getTextContent()
 ]);
 canvas.setAttribute('aria-description',texto.items.map(t=>t.str).join(' '));
 for(const a of anotaciones){
  if(a.subtype!=='Link'||!a.url)continue;
  const url=new URL(a.url,location.href);
  if(url.origin!==location.origin||!url.pathname.startsWith('/r/'))continue;
  const [x,y,u,v]=viewport.convertToViewportRectangle(a.rect);
  const enlace=document.createElement('a');
  enlace.href=url.href;enlace.target='_blank';enlace.rel='noopener noreferrer';
  enlace.setAttribute('aria-label','Abrir el enlace del QR');
  Object.assign(enlace.style,{
   left:100*Math.min(x,u)/viewport.width+'%',top:100*Math.min(y,v)/viewport.height+'%',
   width:100*Math.abs(x-u)/viewport.width+'%',height:100*Math.abs(y-v)/viewport.height+'%'
  });
  hoja.append(enlace);
 }
 return hoja;
}

// Una instancia por ficha o unidad. Al cambiar de lote se descartan tanto
// las páginas visibles como cualquier respuesta pendiente de la anterior.
export function crearVistaPDF(panel,actual,preparar){
 let turno=0,timer,recursos,tarea,cerrada=false;
 const vigente=()=>!cerrada&&panel.isConnected&&actual();
 function aviso(texto){
  const p=document.createElement('p');
  p.setAttribute('role','status');p.textContent=texto;panel.replaceChildren(p);
 }
 function cancelar(){
  ++turno;clearTimeout(timer);
  if(tarea){tarea.destroy().catch(()=>{});tarea=null}
 }
 function cerrar(){
  cerrada=true;cancelar();recursos=null;
  panel.replaceChildren();panel.removeAttribute('aria-busy');panel.inert=false;
 }
 function actualizar(opciones,espera=0){
  if(!vigente())return;
  cancelar();
  if(opciones.fotos?.length===0){
   aviso('Elegí al menos una foto para ver el PDF.');
   panel.inert=false;panel.setAttribute('aria-busy','false');return;
  }
  const n=turno,activo=()=>n===turno&&vigente();
  if(!panel.querySelector('canvas'))aviso('Preparando vista previa…');
  panel.setAttribute('aria-busy','true');panel.inert=true;
  timer=setTimeout(async()=>{
   if(!activo())return;
   let carga;
   try{
    // Sólo volver a montar el selector si falló la lectura inicial.
    // Un fallo de composición conserva las fotos y el editor abiertos.
    if(!recursos){
     const lectura=Promise.resolve(preparar(vigente));
     recursos=lectura;
     lectura.catch(()=>{if(recursos===lectura)recursos=null});
    }
    const [pdf,componer]=await Promise.all([lector(),recursos]);
    if(!activo())return;
    const documento=await componer(opciones);
    if(!activo())return;
    const data=documento.output('arraybuffer');
    carga=tarea=pdf.getDocument({data,isEvalSupported:false,useWasm:false,enableXfa:false});
    const doc=await carga.promise;
    const ancho=Math.min(1600,Math.max(800,panel.clientWidth*2));
    const hojas=document.createDocumentFragment();
    for(let i=1;i<=doc.numPages;i++){
     if(!activo())return;
     const hoja=await doc.getPage(i);
     hojas.append(await pagina(hoja,i,doc.numPages,ancho));
     hoja.cleanup();
    }
    if(activo()){
     panel.replaceChildren(hojas);
     if(opciones.verGaleria)panel.scrollTop=panel.scrollHeight;
    }
   }catch(error){
    if(activo())aviso(error?.name==='ErrorGaleriaPDF'?error.message:'No se pudo preparar la vista previa. Volvé a abrir la ficha para reintentar.')
   }finally{
    if(carga&&tarea===carga){tarea=null;carga.destroy().catch(()=>{})}
    if(activo()){panel.setAttribute('aria-busy','false');panel.inert=false}
   }
  },espera);
 }
 return {actualizar,cerrar};
}

// El estado vive en la ficha o en el borrador del lote, nunca en el catálogo.
export function montarGaleria(host, catalogo, opciones, panel, previsualizar){
 const {originales,iniciales}=catalogo;
 if(!host?.isConnected)return;
 host.classList.remove('pg-editando');
 const retirar=opciones.fotos?.some(u=>!originales.includes(u));
 if(retirar){
  const previas=opciones.fotos;
  const disponibles=previas.filter(u=>originales.includes(u));
  opciones.destacada=!!opciones.destacada&&disponibles.length>1&&disponibles[0]===previas[0];
  if(disponibles.length)opciones.fotos=disponibles;
  else delete opciones.fotos;
 }
 if(!originales.length){
  host.textContent='Sin fotos adicionales para la galería.';
  return;
 }
 const inicial=opciones.fotos??iniciales;
 let orden=[...inicial],destacada=opciones.destacada?orden[0]:null;
 const buscar=s=>host.querySelector(s);
 host.innerHTML=`
  <div class="pg-resumen">
   <div class="pg-fila"><h3>Galería del PDF</h3><button type="button" class="pa-button" data-elegir>Elegir fotos</button></div>
   <div class="pg-tira"></div>
  </div>
  <section class="pg-editor" aria-label="Galería del PDF" hidden>
   <div class="pg-fila"><h3>Galería del PDF</h3><strong aria-live="polite"></strong></div>
   <p>Elegí hasta 8 fotos en el orden en que querés mostrarlas. La portada queda fija.</p>
   <div class="pg-fotos" role="group" aria-label="Fotos del inmueble"></div>
   <label class="pg-fila">Foto destacada<select aria-label="Foto destacada"></select></label>
   <p role="status" hidden></p>
   <button type="button" class="pa-button" data-ver>Ver en el PDF</button>
   <div class="pg-fila pg-fin"><button type="button" data-reset>Restablecer</button>
    <button type="button" data-cancelar>Cancelar</button><button type="button" class="pa-button pa-primary" data-fin>Listo</button>
   </div>
  </section>`;
 const resumen=buscar('.pg-resumen'), editor=buscar('.pg-editor'), elegir=buscar('[data-elegir]'),
  fotos=buscar('.pg-fotos'),select=buscar('select'),fin=buscar('[data-fin]'),aviso=buscar('[role=status]');
 const mensaje=t=>{aviso.textContent=t;aviso.hidden=!t};
 const salida=()=>({fotos:destacada?[destacada,...orden.filter(u=>u!==destacada)]:orden.slice(),destacada:!!destacada});
 function miniatura(u){
  const img=new Image();img.loading='lazy';img.alt='';img.referrerPolicy='no-referrer';img.src=u;return img;
 }
 function resumir(){
  buscar('.pg-tira').replaceChildren(...(opciones.fotos??iniciales).map((u,i)=>{
   const img=miniatura(u);img.alt='Foto '+(i+1);return img;
  }));
 }
 function editar(activa){
  resumen.hidden=activa;editor.hidden=!activa;
  host.classList.toggle('pg-editando',activa);
  if(!activa){resumir();elegir.focus({preventScroll:true})}
 }
 function pintar(){
  const n=orden.length;
  buscar('strong').textContent=n+' de 8';
  fin.disabled=!n;buscar('[data-ver]').disabled=!n;
  mensaje(n?'':'Elegí al menos una foto para la galería.');
  Array.from(fotos.children).forEach((btn,i)=>{
   const pos=orden.indexOf(originales[i]),marca=destacada===originales[i];
   btn.setAttribute('aria-pressed',String(pos>=0));
   btn.setAttribute('aria-label','Foto '+(i+1)+(pos>=0?', posición '+(pos+1):'')+(marca?', destacada':''));
   btn.querySelector('span').textContent=pos<0?'+':String(pos+1);
   btn.querySelector('b').hidden=!marca;
  });
  select.replaceChildren(new Option('Automática',''));
  orden.forEach((u,i)=>select.add(new Option('Foto '+(i+1),String(i))));
  select.value=destacada?String(orden.indexOf(destacada)):'';
  select.disabled=n<2;
  if(n)previsualizar({...salida(),verGaleria:true});
  else previsualizar({fotos:[],verGaleria:true});
 }
 function preparar(){
  if(fotos.childElementCount)return;
  originales.forEach(u=>{
   const btn=document.createElement('button');btn.type='button';
   btn.innerHTML='<span></span><b hidden aria-hidden="true">★</b>';
   const img=miniatura(u);
   img.onerror=()=>{btn.classList.add('pg-falla');img.alt='Sin imagen'};
   btn.prepend(img);
   btn.onclick=()=>{
    const i=orden.indexOf(u);
    if(i<0&&orden.length===8)return mensaje('Ya elegiste 8 fotos. Quitá una para sumar otra.');
    if(i<0)orden.push(u);else orden.splice(i,1);
    if(!orden.includes(destacada)||orden.length<2)destacada=null;
    pintar();
   };
   fotos.append(btn);
  });
 }
 elegir.onclick=()=>{
  orden=[...(opciones.fotos??iniciales)];destacada=opciones.destacada?orden[0]:null;
  preparar();editar(true);pintar();fotos.scrollTop=0;
  fotos.firstElementChild.focus({preventScroll:true});
  editor.scrollIntoView({block:'nearest'});
 };
 select.onchange=()=>{destacada=select.value===''?null:orden[Number(select.value)];pintar()};
 buscar('[data-reset]').onclick=()=>{orden=iniciales.slice();destacada=null;pintar()};
 buscar('[data-cancelar]').onclick=()=>{editar(false);previsualizar({})};
 fin.onclick=()=>{if(!orden.length)return;Object.assign(opciones,salida());editar(false);previsualizar({verGaleria:true})};
 const ver=buscar('[data-ver]');
 ver.onclick=()=>{
  const saltar=()=>{
   if(!host.isConnected||editor.hidden||!panel.lastElementChild)return;
   const hoja=panel.lastElementChild;
   if(!hoja.querySelector('canvas'))return;
   let volver=panel.querySelector('.pg-regreso');
   if(!volver){
    volver=document.createElement('button');volver.type='button';volver.className='pa-button pg-regreso';
    volver.textContent='Volver a las fotos';
    volver.onclick=()=>{editor.scrollIntoView({block:'center'});ver.focus({preventScroll:true})};
    hoja.before(volver);
   }
   volver.scrollIntoView({block:'start'});volver.focus({preventScroll:true});
  };
  if(panel.getAttribute('aria-busy')!=='true')return saltar();
  const observer=new MutationObserver(()=>{if(panel.getAttribute('aria-busy')!=='true'){observer.disconnect();saltar()}});
  observer.observe(panel,{attributes:true,attributeFilter:['aria-busy']});
 };
 resumir();
 if(retirar){
  const avisoFotos=document.createElement('p');
  avisoFotos.setAttribute('role','status');
  avisoFotos.textContent='Cambió la oferta de fotos. Revisá la selección antes de descargar.';
  resumen.prepend(avisoFotos);
  fin.addEventListener('click',()=>avisoFotos.remove(),{once:true});
  previsualizar({});
 }
}

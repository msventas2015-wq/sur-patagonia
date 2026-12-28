import {lector} from './vista-pdf.mjs';
import {enlazar} from '../qr-asignado.mjs';

const iconos={
 waProfile:'M20.8 11.5a8.8 8.8 0 0 1-13 7.8L3 20.7l1.4-4.6a8.8 8.8 0 1 1 16.4-4.6ZM8.7 7.7l1.1 2.4-1 1.2a7.4 7.4 0 0 0 3.9 3.6l1.1-1.2 2.4 1.1c.4.5-.2 2.4-2 2.3-3.3-.2-7.4-4.2-7.5-7.3-.1-1.5 1.4-2.8 2-2.1Z',
 phoneProfile:'M6.2 3h2.6l2 5-2.2 2.1a15 15 0 0 0 5.3 5.4l2.2-2.2 4.9 2.1v2.7a3 3 0 0 1-3 2.9C10.1 20 4 14 3 6.2A3 3 0 0 1 6.2 3Z',
 mapProfile:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 mailProfile:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 7l9 6 9-6',
 webProfile:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2a16 16 0 0 0 0 20 16 16 0 0 0 0-20Z',
 zoomProfile:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6M7 10h6M10 7v6',
 closeProfile:'M6 6l12 12M18 6 6 18',
 chat:'M5 4h14q2 0 2 2v10q0 2-2 2H8l-5 4V6q0-2 2-2Z',
 file:'M5 2h9l5 5v15H5z M13 2v6h6M9 12h6m-6 4h5',
 lock:'M7 10V7a5 5 0 1 1 10 0v3M6 10h12q2 0 2 2v8q0 1-2 1H6q-2 0-2-2v-7q0-2 2-2M12 14v3'
};
const plantilla=` <section id="profile" aria-labelledby="pfTitle">
  <header class="pfHero">
   <img id="pfLogo" alt="" hidden>
   <div class="pfBrand">
    <h1 id="pfTitle">Mi perfil</h1>
    <h2 id="pfName"></h2>
    <p id="pfType"></p>
   </div>
   <select id="pfCanal" aria-label="Elegir canal" hidden></select>
  </header>
  <section class="pfProfessional" aria-labelledby="pfPro">
   <div class="pfPerson">
    <h2 id="pfPro">Responsable profesional</h2>
    <p id="pfAgent"></p>
   </div>
   <dl class="pfLicense">
    <div><dt>Matrícula</dt><dd id="pfNumber"></dd></div>
    <div><dt>Colegio profesional</dt><dd id="pfCollege"></dd></div>
   </dl>
  </section>
  <div class="pfPublic">
   <section aria-labelledby="pfContact">
    <h2 id="pfContact">Contacto comercial</h2>
    <p id="pfContactName" hidden></p>
    <dl class="pfDetails">
     <div><dt><i data-i="waProfile"></i>WhatsApp</dt><dd id="pfWa"></dd></div>
     <div><dt><i data-i="mailProfile"></i>Correo comercial</dt><dd id="pfMail"></dd></div>
    </dl>
    <button id="pfSee" type="button" class="outline" aria-haspopup="dialog"><i data-i="file"></i>Ver contacto en el PDF</button>
   </section>
   <section aria-labelledby="pfOffice">
    <h2 id="pfOffice">Sede de la inmobiliaria</h2>
    <div class="pfLocation"><i data-i="mapProfile"></i><div><p id="pfStreet"></p><p id="pfLocal"></p></div></div>
    <dl class="pfLand">
     <div><dt><i data-i="phoneProfile"></i><span>Teléfono</span></dt><dd id="pfPhone"></dd></div>
     <div><dt><i data-i="webProfile"></i><span>Sitio web</span></dt><dd id="pfSite"></dd></div>
    </dl>
   </section>
  <section class="pfChannel" aria-labelledby="pfChannelTitle">
   <h2 id="pfChannelTitle">QR general del canal</h2>
   <p hidden id="pfEmpty" role="status"></p>
   <button type="button" id="pfQrShow" aria-label="Ampliar QR general del canal" aria-haspopup="dialog" disabled>
    <canvas id="pfQr" width="144" height="144" role="img" aria-label="QR general del canal"></canvas>
   </button>
   <div class="pfChannelTools">
    <button type="button" id="pfDownload" class="pfAction" disabled>Descargar QR</button>
    <button type="button" id="pfCopy" class="pfAction" disabled><span aria-live="polite">Copiar enlace</span></button>
   </div>
   <div id="pfChannelLink" dir="ltr"></div>
   <p role="status" id="pfChannelMessage" hidden></p>
  </section>
  <dialog id="pfQrDialog" aria-labelledby="pfQrTitle">
   <header><h2 id="pfQrTitle">QR general del canal</h2><button type="button" id="pfQrClose" class="icon" aria-label="Cerrar QR ampliado"><i data-i="closeProfile"></i></button></header>
   <canvas id="pfQrBig" width="900" height="900" role="img" aria-label="QR general"></canvas>
  </dialog>
  </div>
  <section class="pfAccess" aria-labelledby="pfAccessHead">
   <h2 id="pfAccessHead"><i data-i="lock"></i>Acceso al panel</h2>
   <dl>
    <div><dt>Titular de la cuenta</dt><dd><span id="pfTitular"></span></dd></div>
    <div><dt>Correo de acceso </dt><dd><span id="pfEmail"></span></dd></div>
    <div><dt>Tipo de acceso</dt><dd>Colaborador activo</dd></div>
   </dl>
  </section>
  <p class="pfNotice"><i data-i="chat"></i><span>Para cambios en el perfil, escribir a <strong>Sur Patagonia</strong>.</span></p>
  <dialog id="pfPreview" aria-labelledby="pfPreviewTitle">
   <header><div><h2 id="pfPreviewTitle">Contacto en el PDF</h2><p id="pfSource"></p></div>
   <button type="button" class="icon" id="pfClose" aria-label="Cerrar vista del contacto"><i data-i="closeProfile"></i></button></header>
   <div id="pfRender" role="status"></div>
   <footer id="pfTools" hidden><button type="button" id="pfZoom" aria-controls="pfRender" aria-pressed="false"><i data-i="zoomProfile"></i><span>Ampliar</span></button></footer>
  </dialog>
 </section>`.replace(/<i data-i="(\w+)"><\/i>/g,(_,k)=>
 '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+iconos[k]+'"/></svg>');

export function montarPerfil(contenedor,{canales,marca,contactos,canalActivo,cuenta,titular,pdf,elegir,actual}){
 const c=canales.find(x=>x.id===canalActivo)||canales[0];
 if(!c){contenedor.textContent='No hay un canal activo disponible.';return}
 contenedor.innerHTML=plantilla;
 const get=id=>contenedor.querySelector('#pf'+id);
 const raiz=contenedor.firstElementChild;
 const vigente=()=>raiz.isConnected&&actual();
 const texto=(id,v)=>get(id).textContent=v||'Sin informar';
 const selector=get('Canal');
 for(const x of canales)selector.add(new Option(x.nombre,x.id));
 selector.value=c.id;selector.hidden=canales.length<2;
 selector.onchange=()=>elegir(selector.value);
 const m=marca.find(x=>x.id===c.id), ficha=contactos.get(c.id),p=ficha?.perfil||{};
 if(m?.logo){get('Logo').src=m.logo;get('Logo').hidden=false}
 texto('Name',p.razonSocial||m?.nombre||c.nombre);
 texto('Type',p.tipo||c.tipo);
 if(p.tipo==='Vendedor particular'){
  texto('Office','Dirección comercial');
  texto('Pro','Responsable');
 }
 texto('Agent',p.responsable);
 texto('Number',p.matricula);
 texto('College',p.colegio);
 if(p.tipo==='Vendedor particular'&&!p.matricula&&!p.colegio)raiz.querySelector('.pfLicense').remove();
 texto('Wa',p.whatsapp);
 texto('Mail',p.correo);
 texto('Street',p.direccion);
 texto('Local',[[p.ciudad,p.cp&&'('+p.cp+')'].filter(Boolean).join(' '),p.provincia].filter(Boolean).join(', '));
 texto('Phone',p.telefono);
 texto('Site',p.web);
 if(ficha?.contacto&&ficha.contacto!==p.responsable){texto('ContactName',ficha.contacto);get('ContactName').hidden=false}
 texto('Titular',ficha?.titular||cuenta?.nombre);
 if(titular)Promise.resolve(titular()).then(({data,error})=>{
  if(vigente())texto('Titular',error?'No disponible':data);
 }).catch(()=>{if(vigente())texto('Titular','No disponible')});
 texto('Email',cuenta?.correo);
 if(!ficha)texto('Type','No se pudieron leer los datos del perfil. Actualizá el panel.');
 const preview=get('Preview'),render=get('Render'),zoom=get('Zoom');
 get('Close').onclick=()=>preview.close();
 zoom.onclick=()=>{
  const grande=render.classList.toggle('pfLarge');
  zoom.setAttribute('aria-pressed',String(grande));
  zoom.querySelector('span').textContent=grande?'Reducir':'Ampliar';
 };
 let paso=0;
 preview.onclose=()=>{paso++;render.replaceChildren()};
 get('See').onclick=async()=>{
  const turno=++paso;
  const corresponde=()=>turno===paso&&vigente()&&preview.open;
  get('Tools').hidden=true;get('Source').textContent='';
  render.classList.remove('pfLarge');zoom.setAttribute('aria-pressed','false');zoom.querySelector('span').textContent='Ampliar';
  render.textContent='Preparando el contacto…';preview.showModal();
  let tarea;
  try{
   const [{doc,titulo},motor]=await Promise.all([pdf(c.id,m,corresponde),lector()]);
   if(!corresponde())return;
   tarea=motor.getDocument({data:doc.output('arraybuffer'),isEvalSupported:false,useWasm:false,enableXfa:false});
   const documento=await tarea.promise,ultima=await documento.getPage(documento.numPages);
   const canvas=document.createElement('canvas'),scale=3;
   canvas.width=542*scale;canvas.height=181*scale;
   canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Contacto comercial en la ficha de '+titulo);
   const viewport=ultima.getViewport({scale,offsetX:-30*scale,offsetY:-460*scale});
   await ultima.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
   if(corresponde()){render.replaceChildren(canvas);texto('Source',titulo);get('Tools').hidden=false}
  }catch{if(corresponde())render.textContent='No se pudo obtener una ficha con el contacto de este canal.'}
  finally{if(tarea)await tarea.destroy().catch(()=>{})}
 };
 const api=window.panelActivoCanal;
 const qr=get('QrShow'),bajar=get('Download'),copiar=get('Copy'),link=get('ChannelLink');
 const disponible=mostrar=>{qr.hidden=link.hidden=raiz.querySelector('.pfChannelTools').hidden=!mostrar;get('Empty').hidden=mostrar};
 disponible(false);
 const r=api?.principal(c.id);
 function falta(){
  disponible(false);link.replaceChildren();texto('Empty','Sin QR general activo para este canal.');
 }
 if(!r){falta();return}
 const destino=enlazar(r.url);
 const validar=async()=>vigente()&&await api.principalVigente(r)&&vigente();
 const informar=msg=>{get('ChannelMessage').textContent=msg;get('ChannelMessage').hidden=!msg};
 texto('Empty','Verificando el QR general…');
 async function mostrar(){
  if(!await validar())return falta();
  await api.prepararQR(r.id,r.codigo,get('Qr'),900);
  if(!vigente())return;
  const origen=new URL(destino).origin;
  const ruta=document.createElement('span');ruta.textContent=destino.slice(origen.length);
  link.replaceChildren(origen,document.createElement('wbr'),ruta);
  qr.disabled=bajar.disabled=copiar.disabled=false;disponible(true);
 }
 mostrar().catch(()=>texto('Empty','No se pudo verificar el QR. Actualizá el panel.'));
 get('QrClose').onclick=()=>get('QrDialog').close();
 qr.onclick=async()=>{
  try{
   if(!await validar())return falta();
   get('QrBig').getContext('2d').drawImage(get('Qr'),0,0,900,900);
   get('QrDialog').showModal();
  }catch{informar('No se pudo ampliar el QR.')}
 };
 bajar.onclick=async()=>{
  bajar.disabled=true;informar('');
  try{
   if(!await api.descargarQR(r,validar))informar('No se pudo descargar el QR. Actualizá el panel.');
  }catch{informar('No se pudo descargar el QR. Volvé a intentar.')}
  finally{bajar.disabled=false}
 };
 let timer;
 copiar.onclick=async()=>{
  informar('');
  try{
   if(!await validar())return falta();
   await navigator.clipboard.writeText(destino);
   const label=copiar.querySelector('span');
   label.textContent='¡Copiado!';clearTimeout(timer);
   timer=setTimeout(()=>label.textContent='Copiar enlace',1800);
  }catch{informar('No se pudo copiar automáticamente. Copiá el enlace que figura debajo del QR.')}
 };
}

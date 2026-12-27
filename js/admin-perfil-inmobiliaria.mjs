// Edición institucional separada del guardado de canal y del usuario de acceso.
export async function montarPerfilAdmin(supabase,canal){
 const host=document.getElementById('secPerfilAgencia');
 const api=cambios=>supabase.rpc('rpc_panel_perfil_admin_qa',{p_canal:canal.id,p_cambios:cambios});
 const {data,error}=await api(null);
 if(error||!data||data.usuario!==canal.user_id)return;
 host.hidden=false;
 document.getElementById('navPerfilAgencia').style.display='';
 const form=host.querySelector('form');
 const estado=host.querySelector('[role=status]');
 const boton=form.querySelector('[type=submit]');
 const logo=host.querySelector('img');
 const archivo=host.querySelector('[type=file]');
 const campos=[
  ['Nombre comercial','nombre'],['Razón social','razonSocial'],['Actividad','tipo'],
  ['Responsable profesional','responsable'],['Matrícula','matricula'],['Colegio profesional','colegio'],
  ['Contacto comercial','contacto'],['WhatsApp','whatsapp'],['Correo comercial','correo'],['Teléfono','telefono'],
  ['Dirección','direccion'],['Localidad','ciudad'],['Provincia','provincia'],['Código postal','cp'],['Sitio web','web']
 ];
 for(const [etiqueta,key] of campos){
  const label=document.createElement('label'),input=document.createElement('input');
  label.className='nc-field';label.innerHTML='<span class="admin-label"></span>';
  input.name=key;input.className='admin-input';
  input.required=['nombre','responsable','contacto'].includes(key);
  label.firstChild.textContent=etiqueta+(input.required?' *':'');
  input.maxLength=key==='contacto'?120:key==='nombre'?160:180;
  if(key==='correo')input.type='email';
  input.value=(['nombre','contacto'].includes(key)?data[key]:data.perfil[key])||'';
  label.append(input);form.querySelector('.nc-grid').append(label);
 }
 let imagen=data.logo,revision=0;
 function mostrar(){
  logo.hidden=!imagen;
  if(imagen)logo.src=imagen;
  archivo.required=!imagen;
 }
 mostrar();
 form.addEventListener('input',()=>{estado.textContent='Hay cambios de perfil sin guardar.'});
 archivo.onchange=async()=>{
  const n=++revision,file=archivo.files[0];
  imagen=data.logo;mostrar();boton.disabled=false;
  if(!file)return;
  boton.disabled=true;
  try{
   if(!['image/jpeg','image/png'].includes(file.type)||file.size>5000000)throw Error();
   const bmp=await createImageBitmap(file);
   try{
    if(n!==revision)return;
    const canvas=document.createElement('canvas');
    const s=Math.min(1,360/bmp.width,190/bmp.height);
    canvas.width=Math.max(1,Math.round(bmp.width*s));canvas.height=Math.max(1,Math.round(bmp.height*s));
    const g=canvas.getContext('2d');
    for(let i=0;i<5;i++){
     g.drawImage(bmp,0,0,canvas.width,canvas.height);
     const valor=canvas.toDataURL('image/png');
     if(valor.length<=100000){imagen=valor;mostrar();return}
     canvas.width=Math.ceil(canvas.width*.85);canvas.height=Math.ceil(canvas.height*.85);
    }
    throw Error();
   }finally{bmp.close()}
  }catch{
   if(n===revision){archivo.value='';estado.textContent='Elegí un logo PNG o JPG de hasta 5 MB.'}
  }finally{if(n===revision)boton.disabled=false}
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  if(boton.disabled||!imagen)return;
  if(document.getElementById('userId').value!==canal.user_id||document.getElementById('sinTitular').checked){
   estado.textContent='Cambió el titular. Guardá el canal y volvé a abrirlo antes de editar el perfil.';return;
  }
  const {nombre,contacto,...perfil}=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,String(v).trim()]));
  boton.disabled=true;form.inert=true;estado.textContent='Guardando perfil…';
  try{
   const {data:guardado,error}=await api({usuario:data.usuario,version:data.version,nombre,contacto,perfil,...(imagen!==data.logo?{logo:imagen}:{})});
   if(error||!guardado?.version)throw Error();
   data.version=guardado.version;data.logo=imagen;archivo.value='';
   estado.textContent='Perfil guardado. Se usará en las próximas fichas y cotizaciones.';
  }catch{estado.textContent='No se guardó el perfil. Volvé a abrir el canal para revisar la versión vigente.'}
  finally{boton.disabled=false;form.inert=false}
 };
}

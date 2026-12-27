// Administración, descarga PNG y PDF usan la referencia provista por Sur.
// Dibujar un símbolo no crea una referencia ni registra una visita.
import motor from './vendor/qrcode.mjs';

const opciones={errorCorrectionLevel:'H',margin:4};
export const urlQR=(origen,codigo)=>origen+'/r/'+codigo;
export const enlazar=url=>url+'?via=link';
export default {
 toCanvas(canvas,url,config){
  return motor.toCanvas(canvas,url,{...opciones,...config});
 }
};

export function qrDocumento(url,origen){
 const base=new URL(url);
 if(base.origin!==origen || !/^\/r\/[\w-]+$/.test(base.pathname) ||
    url!==origen+base.pathname)throw Error('Punto incorrecto');
 const {modules}=motor.create(url,opciones);
 return {modules,enlace:enlazar(url),margen:opciones.margin};
}

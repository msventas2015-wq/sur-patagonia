// La condición vigente procede del proyecto. El formato de columnas es
// opcional: ante otro texto se muestra completo, sin deducir importes.
export function planProyecto(valor){
 const texto=String(valor??'').trim().replace(/\s+/g,' ');
 const partes=texto.match(/^Entrega de (USD [\d.,]*\d) y saldo de (USD [\d.,]*\d) en ([1-9]\d*) (cuotas?(?: fijas?)? de) (USD [\d.,]*\d)\.?$/i);
 if(!partes)return null;
 const [,entrega,saldo,cantidad,tipo,importe]=partes;
 const etiqueta=cantidad+' '+tipo;
 return {entrega,saldo,cantidad,importe,etiqueta,
  resumen:'Entrega '+entrega+' + '+cantidad+(cantidad==='1'?' cuota de ':' cuotas de ')+importe,
  columnas:[[entrega,'Entrega inicial'],[importe,etiqueta],[saldo,'Saldo financiado']]};
}

export function columnasProyecto(proyecto,contenido){
 const plan=planProyecto(proyecto.financiacion);
 // La presentación de Terrazas guardaba una copia de las cuotas en su diseño.
 // Al editar o retirar el plan no puede reaparecer el anterior.
 if(proyecto.slug==='terrazas-del-piltri')return plan?.columnas||[];
 return [1,2,3].map(n=>[String(contenido['planValor'+n]||'').trim(),String(contenido['planEtiqueta'+n]||'').trim()]).filter(([valor])=>valor);
}

// La descripción antigua puede repetir una oferta. No tocar la ficha en la
// base ni mezclar esas cifras con la condición comercial que está vigente.
export function descripcionProyecto(proyecto){
 const texto=String(proyecto.descripcion||'');
 if(proyecto.slug!=='terrazas-del-piltri')return texto;
 return texto.split(/(?<=[.!?])\s+|\n+/).filter(frase=>
  !/\b\d+\s+cuotas?\b|\b(?:entrega|saldo|cuotas?|cada lote)\b.*(?:USD|\$)/i.test(frase)
 ).join(' ').trim();
}

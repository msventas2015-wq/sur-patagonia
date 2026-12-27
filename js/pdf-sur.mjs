// El folleto público y los documentos de la red comparten la misma identidad.
import {identidadFolleto} from './brochure-proyecto.mjs?v=panel-2712';
const [nombre,cargo] = identidadFolleto.nombre.split(' · ');
const datos = /^Mat\. (.+?) · F°(\d+) T°(\w+) · (.+), Argentina$/.exec(identidadFolleto.matricula);
if (!nombre || !cargo || !datos) throw new Error('identidad_folleto_invalida');
const [,matricula,folio,tomo,sede] = datos;
export const sur = Object.freeze({nombre,cargo,matricula,folio:Number(folio),tomo,sede});
export const datosProfesionales = Object.freeze({
  LEGAL_NOMBRE:identidadFolleto.nombre, LEGAL_MAT:identidadFolleto.matricula
});

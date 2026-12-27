// Paleta de cohortes aprobada 21-sep-2026: 24 meses consecutivos sin repetir color.
// El color depende del año-mes real, no de cuántos meses devolvió un filtro.
export const COHORT_PALETTE_24 = Object.freeze([
  '#fe4b81', '#b7ed26', '#af5afa', '#fe9d20', '#16c8f1', '#ed45ba',
  '#62eb42', '#ff7146', '#6195ff', '#db48e5', '#f1d43d', '#25d9b3',
  '#45b8ff', '#e650a4', '#84ee37', '#a85dec', '#ffda44', '#31d6c4',
  '#ff5378', '#7b69f5', '#e98323', '#4be283', '#e65363', '#ae71f2'
]);
export const COHORT_COLOR_NEUTRAL = '#8a8a82';
export function colorCohorteMes(mesKey) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(mesKey || ''));
  if (!match) return COHORT_COLOR_NEUTRAL;
  const numeroMes = (Number(match[1]) - 2026) * 12 + Number(match[2]) - 1;
  const indice = ((numeroMes % COHORT_PALETTE_24.length) + COHORT_PALETTE_24.length) % COHORT_PALETTE_24.length;
  return COHORT_PALETTE_24[indice];
}

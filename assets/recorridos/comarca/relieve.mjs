// Copernicus GLO-90, descarga AWS (2021), teselas S42 a S44, W072 y W073.
// https://copernicus-dem-30m.s3.amazonaws.com/readme.html
// Muestras WGS84 cada 3 segundos de arco, altitudes de superficie sobre EGM2008
// redondeadas al metro. El radar puede incluir vegetación y edificios.
export const creditoRelieve = 'produced using Copernicus WorldDEM™-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. Los organismos responsables del programa Copernicus, por ley o por delegación, no asumen responsabilidad alguna por el uso de Copernicus WorldDEM™-90.';

async function cargarGrilla(archivo) {
  const response = await fetch(new URL(archivo, import.meta.url));
  if (!response.ok) throw new Error('No se pudo cargar el relieve de la comarca');
  const grid = new DataView(await response.arrayBuffer());
  const headerSize = 20;
  if (grid.byteLength < headerSize || grid.getUint32(0) !== 0x524c4331) {
    throw new Error('Archivo de relieve inválido');
  }
  const width = grid.getUint16(4, true);
  const height = grid.getUint16(6, true);
  const west = grid.getInt32(8, true);
  const north = grid.getInt32(12, true);
  const scale = grid.getUint32(16, true);
  if (width < 2 || height < 2 || !scale || grid.byteLength !== headerSize + width * height * 2) {
    throw new Error('Grilla de relieve incompleta');
  }
  const sample = (column, row) => grid.getInt16(headerSize + (row * width + column) * 2, true);

  return function terreno(longitud, latitud) {
    if (!Number.isFinite(longitud) || !Number.isFinite(latitud)) return null;
    const x = longitud * scale - west;
    const y = north - latitud * scale;
    if (x < 0 || y < 0 || x > width - 1 || y > height - 1) return null;
    const col = Math.min(Math.floor(x), width - 2);
    const row = Math.min(Math.floor(y), height - 2);
    const dx = x - col, dy = y - row;
    const nw = sample(col, row), ne = sample(col + 1, row);
    const sw = sample(col, row + 1), se = sample(col + 1, row + 1);
    if ([nw, ne, sw, se].includes(-32768)) return null;
    const top = nw + dx * (ne - nw);
    const bottom = sw + dx * (se - sw);
    return top + dy * (bottom - top);
  };
}

// El área histórica se usa primero, incluso en el solapamiento con Epuyén.
// Cada recorte adicional cubre el radio de 25 km de sus cámaras.
export async function cargarRelieve() {
  const principal = await cargarGrilla('./relieve.bin');
  const regiones = [
    { archivo: './relieve-epuyen.bin', oeste: -71.67, este: -71.03, sur: -42.46, norte: -41.99 },
    { archivo: './relieve-futaleufu.bin', oeste: -72.18, este: -71.53, sur: -43.45, norte: -42.97 },
  ];
  function terreno(lon, lat) {
    const altura = principal(lon, lat);
    if (altura !== null) return altura;
    for (const region of regiones) {
      const regional = region.grilla?.(lon, lat);
      if (regional != null) return regional;
    }
    return null;
  }
  terreno.preparar = async filas => {
    const necesarias = regiones.filter(region => !region.grilla && filas.some(fila => {
      const lon = Number(fila.longitud), lat = Number(fila.latitud);
      return lon >= region.oeste && lon <= region.este && lat >= region.sur && lat <= region.norte
        && principal(lon, lat) === null;
    }));
    await Promise.all(necesarias.map(region => {
      if (!region.carga) {
        region.carga = cargarGrilla(region.archivo).then(grilla => { region.grilla = grilla; })
          .finally(() => { region.carga = null; });
      }
      return region.carga;
    }));
  };
  return terreno;
}

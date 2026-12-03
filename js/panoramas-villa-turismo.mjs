const villaTurismo = '24fc8d36-54b3-4011-9531-03216ea2bca2'
const carpetaTour = '/storage/v1/object/public/tour360/' + villaTurismo + '/'
const exteriorFicha = '/storage/v1/object/public/imagenes/propiedades/360/1782097054257_terreno-ruta40-bolson-8.webp'

// Cada derivada corresponde a una foto concreta. Si cambia la foto en la
// ficha, el visor usa su URL nueva hasta que tenga su propia versión liviana.
const fotos = new Map([
  [carpetaTour + '1782055177944.jpg', '16303f15635f'],
  [carpetaTour + '1782055082260.jpg', 'aa2ad75c7602'],
  [carpetaTour + '1782055236462.jpg', '3820971e5d3e'],
  [carpetaTour + '1782056087546.jpg', 'e365a5f44779'],
  [carpetaTour + '1782056155259.jpg', '383878f3244a'],
  [carpetaTour + '1782056190396.jpg', 'a8cb6a689b11'],
  [carpetaTour + '1782056228197.jpg', '37b773566940'],
  [carpetaTour + '1782056322141.jpg', 'aa2ad75c7602'],
  // La foto suelta y la escena exterior muestran la misma toma del jardín.
  [exteriorFicha, '37b773566940'],
])

export function panoramaParaFicha(id, url) {
  if (id !== villaTurismo || !url) return url
  let ruta
  try { ruta = new URL(url, location.href).pathname } catch { return url }
  const foto = fotos.get(ruta)
  if (!foto) return url
  const ancho = matchMedia('(max-width: 760px), (pointer: coarse)').matches || navigator.connection?.saveData ? 3072 : 4096
  return '/assets/recorridos/casa-villa-turismo/' + foto + '-' + ancho + '.webp'
}

export function alMostrarVisor(id, bloqueId, esDestinoDirecto, iniciar) {
  const bloque = document.getElementById(bloqueId)
  bloque.style.display = 'block'
  if (id !== villaTurismo || esDestinoDirecto || !('IntersectionObserver' in window)) {
    iniciar()
    return
  }
  const observer = new IntersectionObserver(entradas => {
    if (entradas.some(entrada => entrada.isIntersecting)) {
      observer.disconnect()
      iniciar()
    }
  })
  observer.observe(bloque)
}

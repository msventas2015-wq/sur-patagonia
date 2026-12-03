import { mountPanorama } from './recorrido-visor-medios.mjs?v=20261202-paseo'
import { panoramaParaFicha } from './panoramas-villa-turismo.mjs'

const rad = Math.PI / 180

function boton(texto, clase) {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = clase
  el.setAttribute('aria-label', texto)
  el.title = texto
  return el
}

// Conserva las coordenadas de los puntos que se colocaron en el editor.
function proyectar(puntos, { yaw, pitch, fov, width, height }) {
  const escala = height / (2 * fov)
  for (const { el, az, elev } of puntos) {
    const frente = Math.cos(elev) * Math.cos(az - yaw)
    const vertical = Math.sin(elev)
    const profundidad = vertical * Math.sin(pitch) + frente * Math.cos(pitch)
    const x = width / 2 + escala * Math.cos(elev) * Math.sin(az - yaw) / profundidad
    const y = height / 2 - escala * (vertical * Math.cos(pitch) - frente * Math.sin(pitch)) / profundidad
    el.hidden = profundidad <= 0 || x < 0 || x > width || y < 0 || y > height
    if (!el.hidden) {
      el.style.left = x + 'px'
      el.style.top = y + 'px'
    }
  }
}

export function crearTourInmersivo(raiz, escenas, propiedadId, { pantallaCompleta = true } = {}) {
  const porId = new Map(escenas.map(escena => [escena.id, escena]))
  const sala = document.createElement('div')
  sala.className = 'tour-paseo'
  const marcas = document.createElement('div')
  marcas.className = 'tour-puntos'
  const titulo = document.createElement('div')
  titulo.className = 'tour-ambiente'
  titulo.setAttribute('aria-live', 'polite')
  const estado = document.createElement('div')
  estado.className = 'tour-estado'
  estado.setAttribute('role', 'status')
  const reintentar = boton('Reintentar', 'tour-reintentar')
  reintentar.textContent = 'Reintentar'
  reintentar.hidden = true
  sala.append(marcas, titulo, estado, reintentar)
  raiz.replaceChildren(sala)

  let actual, medio, visor, fotoPendiente, compatible, puntos = [], turno = 0, destruido = false
  function salirDePantalla() {
    sala.classList.remove('tour-ampliado')
    document.removeEventListener('keydown', escape)
  }
  function escape(e) { if (e.key === 'Escape') salirDePantalla() }
  if (pantallaCompleta) {
    const ampliar = boton('Pantalla completa', 'tour-ampliar')
    ampliar.textContent = '⛶'
    ampliar.onclick = () => {
      if (document.fullscreenElement === sala) document.exitFullscreen()
      else if (sala.classList.contains('tour-ampliado')) salirDePantalla()
      else if (sala.requestFullscreen) sala.requestFullscreen().catch(ampliarLocal)
      else ampliarLocal()
    }
    function ampliarLocal() {
      sala.classList.add('tour-ampliado')
      document.addEventListener('keydown', escape)
    }
    sala.append(ampliar)
  }

  function actualizarPuntos(escena) {
    puntos = (escena.hotspots || []).map(h => {
      const destino = porId.get(h.destino_id)
      const nombre = h.etiqueta || destino?.nombre || 'Información'
      const el = boton(nombre, 'tour-punto')
      const etiqueta = document.createElement('span')
      etiqueta.textContent = nombre
      el.append(etiqueta)
      el.onclick = () => destino ? abrir(destino, h) : el.focus()
      return { el, az: h.yaw * rad, elev: h.pitch * rad }
    })
    marcas.replaceChildren(...puntos.map(p => p.el))
  }

  // Los tours antiguos también admitían imágenes parciales. Mantienen el visor
  // de compatibilidad si la foto o el dispositivo no admiten el paseo esférico.
  function usarCompatible(primera) {
    const scenes = {}
    for (const escena of escenas) {
      scenes[escena.id] = {
        type: 'equirectangular', title: escena.nombre, panorama: panoramaParaFicha(propiedadId, escena.imagen_url),
        hotSpots: (escena.hotspots || []).map(h => ({
          pitch: h.pitch, yaw: h.yaw, text: h.etiqueta || '→',
          type: porId.has(h.destino_id) ? 'scene' : 'info', sceneId: h.destino_id
        }))
      }
    }
    visor?.()
    visor = null
    salirDePantalla()
    const contenedor = document.createElement('div')
    contenedor.className = 'tour-compatible'
    raiz.replaceChildren(contenedor)
    compatible = window.pannellum.viewer(contenedor, { default: {
      firstScene: primera.id, autoLoad: true, compass: false, hfov: 100,
      sceneFadeDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 620,
      showFullscreenCtrl: pantallaCompleta, escapeHTML: true
    }, scenes })
  }

  async function abrir(escena, punto) {
    const solicitud = ++turno
    if (fotoPendiente) fotoPendiente.removeAttribute('src')
    estado.removeAttribute('data-panorama-state')
    estado.textContent = ''
    reintentar.hidden = true
    const foto = new Image()
    foto.crossOrigin = 'anonymous'
    foto.fetchPriority = 'high'
    fotoPendiente = foto
    foto.src = panoramaParaFicha(propiedadId, escena.imagen_url)
    try {
      await foto.decode()
      if (destruido || solicitud !== turno) return
      if (Math.abs(foto.naturalWidth / foto.naturalHeight - 2) > .02) {
        usarCompatible(escena)
        return
      }
      // En interiores no hay coordenadas GPS. Los puntos de ida y vuelta
      // determinan la dirección del paso y la orientación del nuevo ambiente.
      const rumbo = (medio?.pose.heading || 0) + Number(punto?.yaw || 0)
      const vuelta = actual && (escena.hotspots || []).find(h => h.destino_id === actual.id)
      const heading = vuelta ? rumbo + 180 - Number(vuelta.yaw) : rumbo
      const siguiente = {
        url: foto.src, paseo: true, pose: { heading, height: 1 },
        pasoLocal: [.8 * Math.sin(rumbo * rad), .8 * Math.cos(rumbo * rad)],
        orientacion: 0, pitch: 0, fov: Math.tan(50 * rad) * sala.clientHeight / Math.max(1, sala.clientWidth)
      }
      actualizarPuntos(escena)
      const vista = camara => proyectar(puntos, camara)
      visor = mountPanorama(sala, siguiente, estado, vista, null, { prepared: foto, reuse: visor, focusOnReady: false })
      if (!visor.setStation) {
        usarCompatible(escena)
        return
      }
      actual = escena
      medio = siguiente
      sala.dataset.escena = escena.id
      titulo.textContent = escena.nombre || ''
      if (punto) sala.querySelector('canvas')?.focus({ preventScroll: true })
    } catch {
      if (destruido || solicitud !== turno) return
      estado.dataset.panoramaState = 'error'
      estado.textContent = 'No se pudo abrir este ambiente.'
      reintentar.hidden = false
      reintentar.onclick = () => abrir(escena, punto)
    } finally {
      if (solicitud === turno) fotoPendiente = null
    }
  }

  abrir(escenas[0])
  return { destroy() {
    destruido = true
    turno++
    if (fotoPendiente) fotoPendiente.removeAttribute('src')
    salirDePantalla()
    compatible?.destroy()
    visor?.()
    raiz.replaceChildren()
  } }
}

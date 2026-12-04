const RAD = Math.PI / 180;
const azar = (min, max) => min + Math.random() * (max - min);
const limitar = (valor, min, max) => Math.max(min, Math.min(max, valor));
const mezclar = (a, pesoA, b, pesoB) => a.map((v, i) => v * pesoA + b[i] * pesoB);
const direccion = (yaw, pitch) => [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
function suavizar(valor, min, max) {
  const t = limitar((valor - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
}

// El perfil está medido en la textura original, antes de aplicar la corrección de cámara.
function alturaSobreCresta(viewer, perfil, yaw, pitch) {
  const pano = viewer.state.textureData.panoData;
  const { textureX, textureY } = viewer.dataHelper.sphericalCoordsToTextureCoords({ yaw, pitch });
  const azimut = ((textureX / pano.fullWidth * 360) % 360 + 360) % 360;
  const i = Math.floor(azimut);
  const cresta = perfil[i] + (perfil[(i + 1) % 360] - perfil[i]) * (azimut - i);
  return (cresta - textureY / pano.fullHeight) * 180;
}

function crearSatelite(viewer, perfil) {
  const pos = viewer.getPosition();
  const ancho = viewer.state.hFov * RAD, alto = viewer.state.vFov * RAD;
  for (let intento = 0; intento < 24; intento++) {
    const cerca = Math.random() < .78;
    const yaw = cerca ? pos.yaw + azar(-.55, .55) * ancho : azar(0, 2 * Math.PI);
    const piso = (11 - alturaSobreCresta(viewer, perfil, yaw, 0)) * RAD;
    const inferior = cerca ? Math.max(piso, pos.pitch - alto / 2 + .04) : piso;
    const superior = cerca ? Math.min(74 * RAD, pos.pitch + alto / 2 + .1) : Math.min(85 * RAD, piso + 45 * RAD);
    if (inferior >= superior) continue;
    const pitch = azar(inferior, superior);
    const este = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const arriba = [-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), -Math.sin(pitch) * Math.cos(yaw)];
    const pendiente = azar(-28, 28) * RAD;
    const sentido = Math.random() < .5 ? 1 : -1;
    const velocidad = .6 * Math.pow(3.6, Math.random());
    return {
      origen: direccion(yaw, pitch),
      tangente: mezclar(este, sentido * Math.cos(pendiente), arriba, Math.sin(pendiente)),
      velocidad: velocidad * RAD, vida: limitar(azar(18, 34) / velocidad, 9, 30),
      edad: 0, brillo: .3 + .7 * Math.pow(Math.random(), 1.7),
    };
  }
  return null;
}

function dibujar(ctx, viewer, perfil, mira, satelite) {
  const { edad, vida, brillo } = satelite;
  const giro = satelite.velocidad * edad;
  const p = mezclar(satelite.origen, Math.cos(giro), satelite.tangente, Math.sin(giro));
  if (p[0] * mira[0] + p[1] * mira[1] + p[2] * mira[2] < .2) return;
  const yaw = Math.atan2(p[0], p[2]), pitch = Math.asin(limitar(p[1], -1, 1));
  const altura = alturaSobreCresta(viewer, perfil, yaw, pitch);
  const alfa = brillo * suavizar(edad, 0, 1.6) * (1 - suavizar(edad, vida - 2.6, vida)) * suavizar(altura, 4, 10);
  if (alfa < .01) return;
  // Proyectar con la cámara conserva el movimiento subpíxel al girar.
  const proy = viewer.dataHelper.sphericalCoordsToVector3({ yaw, pitch }).project(viewer.renderer.camera);
  const { width, height } = viewer.state.size;
  const x = (proy.x + 1) * width / 2, y = (1 - proy.y) * height / 2;
  function punto(radio, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radio, 0, Math.PI * 2);
    ctx.fill();
  }
  punto(2.4 + brillo, 'rgba(255,246,230,' + alfa * .2 + ')');
  punto(.95 + .4 * brillo, 'rgba(255,248,236,' + alfa + ')');
}

export function instalarSatelites(viewer, estacionActual) {
  const stage = document.getElementById('stage');
  const lienzo = document.createElement('canvas');
  const ctx = lienzo.getContext('2d');
  if (!ctx) return;
  lienzo.className = 'cielo-satelites';
  lienzo.setAttribute('aria-hidden', 'true');
  lienzo.hidden = true;
  document.getElementById('pano').after(lienzo);

  const reducir = matchMedia('(prefers-reduced-motion: reduce)');
  let enVista = true, perfiles, carga, animacion, estacion;
  let satelites = [], reloj = 0, siguiente = 1.2, anterior = 0;
  function detener() {
    cancelAnimationFrame(animacion);
    animacion = 0;
    lienzo.hidden = true;
    reloj = 0;
    siguiente = 1.2;
    anterior = 0;
    satelites = [];
  }
  function cuadro(t) {
    const perfil = perfiles[estacion];
    if (estacionActual()?.id !== estacion || !viewer.state.textureData?.panoData) {
      detener();
      actualizar();
      return;
    }
    const dt = anterior ? Math.min(.1, (t - anterior) / 1000) : 0;
    anterior = t;
    reloj += dt;
    const { width, height } = viewer.state.size;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (lienzo.width !== w || lienzo.height !== h) {
      lienzo.width = w;
      lienzo.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    satelites = satelites.filter(s => (s.edad += dt) < s.vida);
    if (reloj >= siguiente && satelites.length < 2) {
      const nuevo = crearSatelite(viewer, perfil);
      if (nuevo) satelites.push(nuevo);
      siguiente = reloj + azar(6, 12);
    }
    const pos = viewer.getPosition(), mira = direccion(pos.yaw, pos.pitch);
    for (const satelite of satelites) dibujar(ctx, viewer, perfil, mira, satelite);
    animacion = requestAnimationFrame(cuadro);
  }
  function actualizar() {
    if (document.hidden || !enVista || reducir.matches || !document.body.classList.contains('blue') ||
        stage.classList.contains('moving') || !viewer.state.textureData?.panoData) {
      detener();
      return;
    }
    if (!perfiles) {
      if (!carga) {
        carga = fetch(new URL('./horizontes.json?v=6', import.meta.url))
          .then(r => { if (!r.ok) throw Error('horizontes'); return r.json(); })
          .then(datos => { perfiles = datos; actualizar(); })
          .catch(() => { carga = null; });
      }
      return;
    }
    const id = estacionActual()?.id;
    if (id !== estacion) detener();
    estacion = id;
    if (perfiles[id]?.length !== 360 || animacion) return;
    lienzo.hidden = false;
    animacion = requestAnimationFrame(cuadro);
  }
  const cambios = new MutationObserver(actualizar);
  for (const nodo of [stage, document.body]) cambios.observe(nodo, { attributes: true, attributeFilter: ['class'] });
  const visible = new IntersectionObserver(([entrada]) => { enVista = entrada.isIntersecting; actualizar(); });
  visible.observe(stage);
  document.addEventListener('visibilitychange', actualizar);
  reducir.addEventListener('change', actualizar);
  viewer.addEventListener('panorama-loaded', actualizar);
  window.addEventListener('pagehide', detener);
  window.addEventListener('pageshow', actualizar);
  actualizar();
}

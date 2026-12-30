// Portada compartida por Inicio y Propiedades.
// Capturas de vistaInicial con solo los marcadores originales de la casa y la chacra de Villa Turismo.
const portadaURL = nombre => new URL(nombre, import.meta.url).href;
const rutaVisor = new URL(import.meta.url).pathname.startsWith('/maqueta/')
  ? '/visor/recorra-la-comarca' : '/recorra-la-comarca';
const vistaInicial = '?e=v19&y=153.8&p=7.8&z=0&l=p&h=1&paisaje=0';
const pantallaDeTelefono = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 520px)');
const root = document.getElementById('recorrido-inicio');
if (root) montarRecorrido(root);

function montarRecorrido(section) {
  if (section.classList.contains('comarca-integrada')) return;
  section.classList.add('comarca-integrada');
  section.setAttribute('aria-labelledby', 'comarca-titulo');
  section.innerHTML = `
    <div class="comarca-encabezado">
      <div class="eyebrow">Nuestra sección 360°</div>
      <h2 id="comarca-titulo" class="section-title">Recorra la <em>ciudad</em></h2>
    </div>
    <div class="comarca-portada">
      <button type="button" class="comarca-entrar" aria-expanded="false" aria-controls="comarca-visor" aria-labelledby="comarca-pregunta comarca-invitacion" aria-description="Vista aérea con dos propiedades en Villa Turismo, una casa y una chacra.">
        <picture>
          <source media="(max-width: 720px)" width="1000" height="900" srcset="${portadaURL('comarca-portada-360-movil.jpg?v=2')}">
          <img src="${portadaURL('comarca-portada-360.jpg?v=2')}" width="1920" height="933"
            alt="Vista desde Terrazas del Piltriquitrón en Hora azul. La Vía Láctea sobre el valle de El Bolsón." loading="lazy" decoding="async">
        </picture>
        <span class="comarca-accion comarca-marco">
          <img class="marco-picos" src="/assets/logos/picos-blanco.png" width="309" height="169" alt="">
          <span class="marco-pregunta" id="comarca-pregunta">¿Ya conocías la Comarca <strong>desde el aire?</strong></span>
          <span class="marco-llamada">
            <span id="comarca-invitacion">Hacé clic y explorala</span>
            <span class="comarca-flecha" aria-hidden="true"></span>
          </span>
        </span>
      </button>
    </div>
    <div class="comarca-abierta" id="comarca-visor" hidden>
      <div class="comarca-barra">
        <button type="button" class="comarca-cerrar">
          <span class="comarca-flecha" aria-hidden="true"></span> Cerrar recorrido
        </button>
        <span class="comarca-ayuda">
          <span class="comarca-ayuda-rueda">Usá la rueda para seguir bajando</span>
          <span class="comarca-ayuda-tactil">Deslizá hacia arriba para seguir bajando</span>
        </span>
      </div>
      <div class="comarca-escena">
        <img class="comarca-marca" src="/logovertical.webp" width="1600" height="596"
          loading="eager" decoding="async" alt="" aria-hidden="true">
        <div class="comarca-demora" hidden>
          <span role="status">La panorámica está tardando en cargar.</span>
          <button type="button">Reintentar</button>
        </div>
      </div>
    </div>`;
  const openButton = section.querySelector('.comarca-entrar');
  const closeButton = section.querySelector('.comarca-cerrar');
  const container = section.querySelector('.comarca-abierta');
  const escena = section.querySelector('.comarca-escena');
  const marca = escena.querySelector('.comarca-marca');
  const enPropiedades = /(?:^|\/)propiedades(?:\.html)?\/?$/i.test(location.pathname);
  new IntersectionObserver(([entrada]) => {
    container.toggleAttribute('data-en-pantalla', entrada.isIntersecting);
  }).observe(container);
  const mostrarMarca = () => marca.classList.add('comarca-marca-lista');
  marca.decode().then(mostrarMarca, () => {});
  let frame;
  let origen;
  let fondoInerte = [];
  let scrollDePortada;
  let finEspera;
  let avisoEspera;
  let observador;
  const demora = escena.querySelector('.comarca-demora');
  const cancelarEspera = () => {
    clearTimeout(finEspera);
    clearTimeout(avisoEspera);
    observador?.disconnect();
    demora.hidden = true;
  };
  demora.querySelector('button').addEventListener('click', () => {
    if (!frame) return;
    cancelarEspera();
    closeButton.focus({ preventScroll: true });
    avisarSiDemora();
    frame.src = frame.src;
  });
  function avisarSiDemora() {
    avisoEspera = setTimeout(() => { demora.hidden = false; }, 12000);
  }

  function ampliarEnVentana() {
    origen = { x: window.scrollX, y: window.scrollY };
    const viewport = document.querySelector('meta[name="viewport"]');
    if (pantallaDeTelefono.matches && viewport && !viewport.content.includes('viewport-fit=')) {
      origen.viewport = viewport.content;
      viewport.content += ', viewport-fit=cover';
    }
    const pagina = document.documentElement;
    pagina.style.setProperty('--comarca-pagina-x', `-${origen.x}px`);
    pagina.style.setProperty('--comarca-pagina-y', `-${origen.y}px`);
    pagina.classList.add('comarca-explorando');
    container.setAttribute('data-ampliada', '');
    container.setAttribute('role', 'dialog');
    container.setAttribute('aria-label', 'Recorrido por la Comarca Andina');
    if (typeof container.showPopover === 'function') {
      container.setAttribute('popover', 'manual');
      container.showPopover();
    }
  }

  function soltarVentana() {
    const volverA = origen;
    if (!volverA) return;
    if (container.hasAttribute('popover')) {
      container.hidePopover();
      container.removeAttribute('popover');
    }
    fondoInerte.forEach(elemento => { elemento.inert = false; });
    fondoInerte = [];
    container.removeAttribute('aria-modal');
    container.removeAttribute('data-ampliada');
    container.removeAttribute('role');
    container.removeAttribute('aria-label');
    const pagina = document.documentElement;
    pagina.classList.remove('comarca-explorando');
    pagina.style.removeProperty('--comarca-pagina-x');
    pagina.style.removeProperty('--comarca-pagina-y');
    if (volverA.viewport !== undefined) document.querySelector('meta[name="viewport"]').content = volverA.viewport;
    origen = undefined;
    return volverA;
  }

  function aislarRecorrido() {
    container.setAttribute('aria-modal', 'true');
    for (let nodo = container; nodo !== document.body; nodo = nodo.parentElement) {
      for (const hermano of nodo.parentElement.children) {
        if (hermano === nodo || !(hermano instanceof HTMLElement) || hermano.inert ||
            hermano.id === 'sp-staging-badge' || hermano.matches('script, style, link')) continue;
        hermano.inert = true;
        fondoInerte.push(hermano);
      }
    }
  }

  // La foto de portada crece hasta el tamaño del visor desde el lugar que ocupa.
  // En la página, el desplazamiento acompaña para que el visor termine entero en pantalla.
  const DURACION_APERTURA = 1650;
  let cuadroApertura;
  function soltarCrecimiento() {
    cancelAnimationFrame(cuadroApertura);
    container.removeAttribute('data-creciendo');
    for (const nombre of ['avance', 'foto-alto', 'portada-arriba', 'portada-abajo']) {
      container.style.removeProperty('--comarca-' + nombre);
    }
  }
  function crecerDesdePortada(caja, ampliado, alTerminar) {
    soltarCrecimiento();
    const partida = window.scrollY;
    const margen = parseFloat(getComputedStyle(container).scrollMarginTop) || 0;
    const tope = document.scrollingElement.scrollHeight - window.innerHeight;
    const llegada = ampliado ? partida : Math.max(0, Math.min(tope, partida + caja.top - margen));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (!ampliado) window.scrollTo({ top: llegada, behavior: 'instant' });
      requestAnimationFrame(() => requestAnimationFrame(alTerminar));
      return;
    }
    const estilo = container.style;
    // Cada borde avanza en píxeles enteros y en un solo sentido.
    const subir = llegada - partida;
    const bajar = ampliado ? 0 : escena.offsetHeight - caja.height - subir;
    container.setAttribute('data-creciendo', '');
    const inicio = performance.now();
    let acompanar = !ampliado;
    let ultimoScroll = partida;
    const paso = ahora => {
      const t = Math.min(1, Math.max(0, (ahora - inicio) / DURACION_APERTURA));
      const avance = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      if (ampliado) {
        // Safari puede cambiar el área visible al aplicar viewport-fit=cover:
        // la portada y el alto disponible se miden en cada cuadro.
        const portada = openButton.getBoundingClientRect();
        estilo.setProperty('--comarca-portada-arriba', portada.top + 'px');
        estilo.setProperty('--comarca-portada-abajo', (container.clientHeight - portada.bottom) + 'px');
        estilo.setProperty('--comarca-avance', avance.toFixed(4));
      } else {
        // Si la persona mueve la página mientras abre, manda su gesto.
        if (acompanar && Math.abs(window.scrollY - ultimoScroll) > 2) acompanar = false;
        const arriba = Math.round(subir * avance);
        estilo.setProperty('--comarca-foto-alto', (caja.height + arriba + Math.round(bajar * avance)) + 'px');
        if (acompanar) {
          window.scrollTo({ top: t < 1 ? partida + arriba : llegada, behavior: 'instant' });
          ultimoScroll = window.scrollY;
        }
      }
      if (t < 1) cuadroApertura = requestAnimationFrame(paso);
      else { soltarCrecimiento(); alTerminar(); }
    };
    paso(inicio);
  }

  // Al salir, el visor se desvanece sobre la foto y la foto vuelve al tamaño y al
  // lugar de la portada: el recorrido inverso de la apertura, más breve.
  const DURACION_CIERRE = 750;
  let cerrando = false;
  let cuadroCierre;
  let finCierre;
  function encogerHaciaPortada() {
    const ampliado = container.hasAttribute('data-ampliada');
    const estilo = container.style;
    const partida = window.scrollY;
    const llegada = scrollDePortada ? scrollDePortada.y : partida;
    const altoPortada = openButton.getBoundingClientRect().height;
    const subir = partida - llegada;
    const bajar = ampliado ? 0 : escena.offsetHeight - altoPortada - subir;
    // Si la persona se alejó de la sección no hay recorrido que mostrar.
    if (!ampliado && Math.abs(subir) > window.innerHeight) { terminarCierre(); return; }
    cerrando = true;
    container.setAttribute('data-cerrando', '');
    container.setAttribute('data-creciendo', '');
    const inicio = performance.now();
    let ultimoScroll = partida;
    const paso = ahora => {
      const t = Math.min(1, Math.max(0, (ahora - inicio) / DURACION_CIERRE));
      const avance = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      if (ampliado) {
        const portada = openButton.getBoundingClientRect();
        estilo.setProperty('--comarca-portada-arriba', portada.top + 'px');
        estilo.setProperty('--comarca-portada-abajo', (container.clientHeight - portada.bottom) + 'px');
        estilo.setProperty('--comarca-avance', (1 - avance).toFixed(4));
      } else {
        // Si la persona mueve la página mientras cierra, manda su gesto.
        if (Math.abs(window.scrollY - ultimoScroll) > 2) { terminarCierre(); return; }
        const arriba = Math.round(subir * avance);
        estilo.setProperty('--comarca-foto-alto', (altoPortada + subir - arriba + bajar - Math.round(bajar * avance)) + 'px');
        window.scrollTo({ top: partida - arriba, behavior: 'instant' });
        ultimoScroll = window.scrollY;
      }
      if (t < 1) { cuadroCierre = requestAnimationFrame(paso); return; }
      container.setAttribute('data-cerrando', 'fin');
      finCierre = setTimeout(terminarCierre, 230);
    };
    paso(inicio);
  }

  function close() {
    if (!frame || cerrando) return;
    cancelarEspera();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || container.hasAttribute('data-creciendo')) {
      terminarCierre();
      return;
    }
    encogerHaciaPortada();
  }
  function terminarCierre() {
    if (!frame) return;
    cerrando = false;
    cancelAnimationFrame(cuadroCierre);
    clearTimeout(finCierre);
    container.removeAttribute('data-cerrando');
    soltarCrecimiento();
    frame.remove();
    frame = null;
    const volverA = soltarVentana() || scrollDePortada;
    scrollDePortada = undefined;
    container.classList.remove('comarca-cargada');
    container.hidden = true;
    delete container.dataset.apertura;
    openButton.inert = false;
    openButton.setAttribute('aria-expanded', 'false');
    section.setAttribute('aria-labelledby', 'comarca-titulo');
    section.removeAttribute('aria-label');
    openButton.focus({ preventScroll: true });
    if (volverA) window.scrollTo({ left: volverA.x, top: volverA.y, behavior: 'instant' });
  }
  openButton.addEventListener('click', event => {
    if (frame) return;
    const abrirAmpliado = pantallaDeTelefono.matches;
    const modo = abrirAmpliado ? 'ventana' : 'pagina';
    const entradaPorTeclado = event.detail === 0;
    const inicioEntrada = performance.now();
    const cajaPortada = openButton.getBoundingClientRect();
    container.dataset.apertura = modo;
    scrollDePortada = { x: scrollX, y: scrollY };
    container.hidden = false;
    if (abrirAmpliado) ampliarEnVentana();
    openButton.inert = true;
    frame = document.createElement('iframe');
    frame.title = 'Buscador de propiedades en 360° de la Comarca Andina';
    frame.allow = "fullscreen 'self'; gyroscope 'self'; accelerometer 'self'";
    const marcoAlAbrir = frame;
    frame.dataset.apertura = modo;
    frame.addEventListener('comarca-volver', close);
    if (abrirAmpliado) aislarRecorrido();
    if (!abrirAmpliado) {
      frame.addEventListener('comarca-vista-ampliada', event => {
        if (event.currentTarget !== frame || typeof event.detail !== 'boolean') return;
        event.preventDefault();
        if (event.detail && !origen) {
          ampliarEnVentana();
          aislarRecorrido();
          container.classList.add('comarca-cargada');
        } else if (!event.detail && origen) {
          const volverA = soltarVentana();
          window.scrollTo({ left: volverA.x, top: volverA.y, behavior: 'instant' });
        }
      });
    }
    frame.addEventListener('load', () => {
      if (frame !== marcoAlAbrir) return;
      const doc = frame.contentDocument;
      if (!doc?.getElementById('pano')) return;
      const nombre = doc.getElementById('hereName');
      const mostrarCuandoListe = () => {
        if (!nombre?.textContent.trim()) return;
        cancelarEspera();
        const pausa = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2620;
        finEspera = setTimeout(() => {
          if (frame !== marcoAlAbrir) return;
          frame.classList.add('comarca-lista');
          if (doc.querySelector('.home-link')) {
            if (entradaPorTeclado && document.activeElement === closeButton) {
              doc.querySelector('.home-link').focus({ preventScroll: true });
            }
            container.classList.add('comarca-cargada');
          }
        }, Math.max(0, pausa - (performance.now() - inicioEntrada)));
      };
      if (nombre) {
        observador = new MutationObserver(mostrarCuandoListe);
        observador.observe(nombre, { childList: true, subtree: true, characterData: true });
        mostrarCuandoListe();
      }
      const salir = doc.querySelector('.top .home-link');
      if (salir) {
        salir.setAttribute('aria-label', 'Cerrar recorrido y volver a ' + (enPropiedades ? 'Propiedades' : 'Inicio'));
        salir.title = salir.getAttribute('aria-label');
        const texto = doc.createElement('span');
        texto.className = 'comarca-volver';
        texto.textContent = 'Volver a la página';
        salir.prepend(texto);
        salir.addEventListener('click', event => {
          event.preventDefault();
          close();
        });
      }
      if (abrirAmpliado) conectarToqueDeFondo(frame, close);
      else conectarGestos(frame);
      frame.contentWindow.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || doc.fullscreenElement || (!abrirAmpliado && container.hasAttribute('data-ampliada')) ||
            doc.querySelector('.stage.clean,.pop:not([hidden]),.sheet:not([hidden])')) return;
        close();
      });
    });
    escena.prepend(frame);
    // Cargar bajo la foto de portada y revelar al primer panorama renderizado.
    const cargarVisor = () => {
      if (frame !== marcoAlAbrir) return;
      const vista = new URLSearchParams(vistaInicial);
      if (abrirAmpliado && frame.clientHeight > frame.clientWidth) {
        // Desde v19 Álamos está a 195,8°. En retrato conservar el punto
        // dentro del campo de 90° vertical, con espacio para el rombo.
        const medioCampo = Math.atan2(frame.clientWidth / 2 - 28, frame.clientHeight / 2);
        const rumbo = Math.max(Number(vista.get('y')), 195.8 - medioCampo * 180 / Math.PI);
        vista.set('y', rumbo.toFixed(1));
      }
      marcoAlAbrir.src = rutaVisor + '?' + vista;
    };
    avisarSiDemora();
    // El arranque del visor ocupa el hilo principal: empieza cuando la foto terminó de crecer.
    crecerDesdePortada(cajaPortada, abrirAmpliado, cargarVisor);
    openButton.setAttribute('aria-expanded', 'true');
    section.removeAttribute('aria-labelledby');
    section.setAttribute('aria-label', 'Recorrido por la Comarca Andina');
    if (!abrirAmpliado || entradaPorTeclado) closeButton.focus({ preventScroll: true });
  });
  closeButton.addEventListener('click', close);
  document.addEventListener('keydown', event => {
    if (frame && event.key === 'Escape' && (origen || container.contains(event.target))) close();
  });
}

// Terrazas sale al tocar el fondo libre. Un arrastre, una pinza o un toque en
// una marca pertenece al visor. Consumir el final del toque antes de cerrar
// evita activar la portada que aparece debajo.
function conectarToqueDeFondo(frame, close) {
  const doc = frame.contentDocument;
  doc.documentElement.style.overscrollBehavior = 'none';
  doc.body.style.overscrollBehavior = 'none';
  doc.getElementById('pano').style.touchAction = 'none';
  const sobreFondo = target => target.closest?.('#pano') &&
    !target.closest('.psv-marker, button, a, [role="button"]') &&
    !doc.querySelector('.stage:not(.clean) :is(.pop:not([hidden]), .sheet:not([hidden]), #filters:not([hidden]) #filtersBody:not([hidden]))');
  let inicio;
  doc.addEventListener('pointerdown', event => {
    inicio = event.isPrimary && event.button === 0 && sobreFondo(event.target)
      ? { x: event.clientX, y: event.clientY, tiempo: event.timeStamp } : null;
  }, true);
  doc.addEventListener('pointermove', event => {
    if (inicio && Math.hypot(event.clientX - inicio.x, event.clientY - inicio.y) > 5) inicio = null;
  }, true);
  doc.addEventListener('pointercancel', () => { inicio = null; }, true);
  function terminar(event, punto) {
    const toque = inicio;
    inicio = null;
    if (!toque || event.timeStamp - toque.tiempo > 500 || !sobreFondo(event.target) ||
        Math.hypot(punto.clientX - toque.x, punto.clientY - toque.y) > 5) return;
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }
  doc.addEventListener('touchend', event => {
    if (!event.touches.length && event.changedTouches.length === 1) terminar(event, event.changedTouches[0]);
  }, { capture: true, passive: false });
  doc.addEventListener('click', event => terminar(event, event), true);
}

function conectarGestos(frame) {
  const inner = frame.contentWindow;
  const doc = frame.contentDocument;
  // Las fichas y los controles retienen la rueda y el gesto táctil del visitante.
  const ampliado = () => Boolean(doc.fullscreenElement) || frame.closest('.comarca-abierta').hasAttribute('data-ampliada');
  const esPaisaje = element => !ampliado() && Boolean(element.closest?.('#pano')) && !element.closest('.pop, .filters, .sheet');
  const scroll = dy => window.scrollBy({ top: dy, behavior: 'instant' });
  inner.addEventListener('wheel', event => {
    if (!esPaisaje(event.target) || event.ctrlKey || event.metaKey || !event.deltaY) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    scroll(event.deltaY * unit);
  }, { capture: true, passive: false });

  let gesto;
  inner.addEventListener('touchstart', event => {
    const touch = event.touches[0];
    gesto = event.touches.length === 1 && esPaisaje(event.target)
      ? { x: touch.clientX, y: touch.clientY, screenAnterior: touch.screenY, eje: '' } : null;
  }, { capture: true, passive: true });
  inner.addEventListener('touchmove', event => {
    if (!gesto || event.touches.length !== 1) return;
    const { clientX, clientY } = event.touches[0];
    if (!gesto.eje) {
      const dx = Math.abs(clientX - gesto.x), dy = Math.abs(clientY - gesto.y);
      if (Math.max(dx, dy) < 7) return;
      gesto.eje = dy > dx ? 'y' : 'x';
    }
    if (gesto.eje !== 'y') return;
    event.stopImmediatePropagation();
    if (event.cancelable) event.preventDefault();
    // El marco mismo se mueve al bajar por el documento. screenY permanece
    // relativo al teléfono y evita realimentar el desplazamiento de la página.
    const y = event.touches[0].screenY;
    scroll(gesto.screenAnterior - y);
    gesto.screenAnterior = y;
  }, { capture: true, passive: false });
  const terminar = () => { gesto = null; };
  inner.addEventListener('touchend', terminar, { capture: true, passive: true });
  inner.addEventListener('touchcancel', terminar, { capture: true, passive: true });

  inner.addEventListener('keydown', event => {
    if (ampliado()) return;
    if (['PageDown', 'PageUp'].includes(event.key) &&
        (event.target === doc.body || event.target === doc.documentElement || esPaisaje(event.target))) {
      event.preventDefault();
      scroll((event.key === 'PageDown' ? 1 : -1) * window.innerHeight * .85);
    }
  });
}

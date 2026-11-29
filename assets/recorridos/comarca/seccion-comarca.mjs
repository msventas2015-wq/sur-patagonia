// Portada compartida por Inicio y Propiedades.
const portadaURL = nombre => new URL(nombre, import.meta.url).href;
const rutaVisor = new URL(import.meta.url).pathname.startsWith('/maqueta/')
  ? '/visor/recorra-la-comarca' : '/recorra-la-comarca';
const vistaInicial = '?e=v19&y=153.8&p=7.8&z=0&l=p&h=1&paisaje=0';
const pantallaDeTelefono = matchMedia('(max-width: 720px), (pointer: coarse) and (max-height: 520px)');
const root = document.getElementById('recorrido-inicio');
if (root) montarRecorrido(root);

function montarRecorrido(section) {
  if (section.classList.contains('comarca-integrada')) return;
  section.classList.add('comarca-integrada');
  section.setAttribute('aria-labelledby', 'comarca-titulo');
  section.innerHTML = `
    <div class="comarca-portada">
      <div class="comarca-encabezado">
        <div class="eyebrow">Nuestra sección 360°</div>
        <h2 id="comarca-titulo" class="section-title">Recorra la <em>ciudad</em></h2>
      </div>
      <button type="button" class="comarca-entrar" aria-expanded="false" aria-controls="comarca-visor" aria-label="Explorar en 360°" aria-describedby="comarca-vista">
        <picture>
          <source media="(max-width: 720px)" width="1000" height="900" srcset="${portadaURL('comarca-portada-360-movil.jpg')}">
          <img src="${portadaURL('comarca-portada-360.jpg')}" width="1920" height="933"
            alt="Vista desde Terrazas del Piltriquitrón en Hora azul. La Vía Láctea sobre el valle de El Bolsón." loading="lazy" decoding="async">
        </picture>
        <span class="comarca-alamos" id="comarca-vista">
          <span class="comarca-rotulo"><img src="/assets/logos/picos-blanco.png" alt="" width="36" height="22">
          <span><small>Desarrollo</small><strong>Álamos Productivo</strong></span></span>
        </span>
        <span class="comarca-accion">Explorar en 360° <span class="comarca-flecha" aria-hidden="true"></span></span>
      </button>
      <small class="comarca-credito">Vía Láctea adaptada de <a href="https://www.eso.org/public/images/eso0932a/">ESO/S. Brunier</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>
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
      </div>
    </div>`;
  const portada = section.querySelector('.comarca-portada');
  const openButton = section.querySelector('.comarca-entrar');
  const closeButton = section.querySelector('.comarca-cerrar');
  const container = section.querySelector('.comarca-abierta');
  const escena = section.querySelector('.comarca-escena');
  const marca = escena.querySelector('.comarca-marca');
  const mostrarMarca = () => marca.classList.add('comarca-marca-lista');
  marca.decode().then(mostrarMarca, () => {});
  let frame;
  let origen;

  function ampliarEnTelefono() {
    origen = { x: window.scrollX, y: window.scrollY };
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

  function close() {
    if (!frame) return;
    frame.remove();
    frame = null;
    const volverA = origen;
    if (volverA) {
      if (container.hasAttribute('popover')) {
        container.hidePopover();
        container.removeAttribute('popover');
      }
      container.removeAttribute('data-ampliada');
      container.removeAttribute('role');
      container.removeAttribute('aria-label');
      const pagina = document.documentElement;
      pagina.classList.remove('comarca-explorando');
      pagina.style.removeProperty('--comarca-pagina-x');
      pagina.style.removeProperty('--comarca-pagina-y');
      origen = undefined;
    }
    container.classList.remove('comarca-cargada');
    container.hidden = true;
    portada.hidden = false;
    openButton.setAttribute('aria-expanded', 'false');
    section.setAttribute('aria-labelledby', 'comarca-titulo');
    section.removeAttribute('aria-label');
    openButton.focus({ preventScroll: true });
    if (volverA) window.scrollTo({ left: volverA.x, top: volverA.y, behavior: 'instant' });
  }
  openButton.addEventListener('click', event => {
    if (frame) return;
    const telefono = pantallaDeTelefono.matches;
    const entradaPorTeclado = event.detail === 0;
    container.hidden = false;
    if (telefono) ampliarEnTelefono();
    else portada.hidden = true;
    frame = document.createElement('iframe');
    frame.title = 'Buscador de propiedades en 360° de la Comarca Andina';
    frame.allow = "fullscreen 'self'; gyroscope 'self'; accelerometer 'self'";
    frame.addEventListener('load', () => {
      const doc = frame?.contentDocument;
      if (!doc?.getElementById('pano')) return;
      frame.classList.add('comarca-lista');
      if (telefono) {
        const salir = doc.querySelector('.top .home-link');
        if (salir) {
          const destino = location.pathname.includes('propiedades') ? 'Propiedades' : 'Inicio';
          salir.setAttribute('aria-label', 'Cerrar recorrido y volver a ' + destino);
          salir.title = salir.getAttribute('aria-label');
          salir.addEventListener('click', event => {
            event.preventDefault();
            close();
          });
          if (entradaPorTeclado && document.activeElement === closeButton) salir.focus({ preventScroll: true });
          container.classList.add('comarca-cargada');
        }
        conectarToqueDeFondo(frame, close);
      } else {
        for (const marca of doc.querySelectorAll('.top .home-link, .top .sep')) marca.style.display = 'none';
        conectarGestos(frame);
      }
      frame.contentWindow.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || doc.fullscreenElement ||
            doc.querySelector('.stage.clean,.pop:not([hidden]),.sheet:not([hidden])')) return;
        close();
      });
    });
    escena.prepend(frame);
    // Darle a la panorámica de portada y a la marca el primer pintado.
    // El visor arranca al terminar la expansión, incluso si el logo falla.
    const marcoAlAbrir = frame;
    const cargarVisor = () => {
      if (frame !== marcoAlAbrir) return;
      const vista = new URLSearchParams(vistaInicial);
      if (telefono && frame.clientHeight > frame.clientWidth) {
        // Desde v19 Álamos está a 195,8°. En retrato conservar el punto
        // dentro del campo de 90° vertical, con espacio para el rombo.
        const medioCampo = Math.atan2(frame.clientWidth / 2 - 28, frame.clientHeight / 2);
        const rumbo = Math.max(Number(vista.get('y')), 195.8 - medioCampo * 180 / Math.PI);
        vista.set('y', rumbo.toFixed(1));
      }
      marcoAlAbrir.src = rutaVisor + '?' + vista;
    };
    const apertura = escena.getAnimations().find(animacion => animacion.animationName === 'comarca-abrir');
    if (apertura) apertura.finished.then(cargarVisor, cargarVisor);
    else requestAnimationFrame(() => requestAnimationFrame(cargarVisor));
    openButton.setAttribute('aria-expanded', 'true');
    section.removeAttribute('aria-labelledby');
    section.setAttribute('aria-label', 'Recorrido por la Comarca Andina');
    if (!telefono || entradaPorTeclado) closeButton.focus({ preventScroll: true });
    if (telefono) return;
    const limiteSuperior = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
    const caja = section.getBoundingClientRect();
    if (caja.top < limiteSuperior - 4 || caja.bottom > window.innerHeight) {
      section.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  });
  closeButton.addEventListener('click', close);
  container.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
  });
}

// Terrazas sale al tocar el fondo libre. Un arrastre, una pinza o un toque en
// una marca pertenece al visor. Consumir el final del toque antes de cerrar
// evita activar la portada que aparece debajo.
function conectarToqueDeFondo(frame, close) {
  const doc = frame.contentDocument;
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
  const esPaisaje = element => !doc.fullscreenElement && Boolean(element.closest?.('#pano')) && !element.closest('.pop, .filters, .sheet');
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
    if (doc.fullscreenElement) return;
    if (['PageDown', 'PageUp'].includes(event.key) &&
        (event.target === doc.body || event.target === doc.documentElement || esPaisaje(event.target))) {
      event.preventDefault();
      scroll((event.key === 'PageDown' ? 1 : -1) * window.innerHeight * .85);
    }
  });
}

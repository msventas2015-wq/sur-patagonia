const mobile = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 520px)');

// La botonera móvil ya está en el HTML. Distribuir los controles de escritorio
// al leer la página, independientemente de la descarga del visor y la panorámica.
function ubicarControles() {
  const tools = document.querySelector('.view-tools');
  const gyro = document.getElementById('gyroBtn');
  const blue = document.getElementById('blueBtn');
  const clean = document.getElementById('cleanBtn');
  const office = document.getElementById('officeBtn');
  const instagram = document.getElementById('turismoInstagram');
  if (mobile.matches) {
    tools.append(gyro, blue, clean, office, instagram);
  } else {
    document.querySelector('.top-right').append(blue);
    document.querySelector('.dock').append(gyro);
    gyro.hidden = gyro.disabled;
    document.getElementById('destBtn').after(office, instagram, clean);
  }
}
ubicarControles();
mobile.addEventListener('change', ubicarControles);

export function instalarControlesMoviles({ viewer, markers, stations, moveTo, current, estacionAnterior, gyroscope = viewer.getPlugin('gyroscope') }) {
  const hint = document.getElementById('hint');
  const stage = document.getElementById('stage');
  const cleanButton = document.getElementById('cleanBtn');
  const fullscreenButton = document.getElementById('fullscreenBtn');
  const fullscreenNotice = document.getElementById('fullscreenAviso');
  const enVentana = window.frameElement?.dataset.apertura === 'ventana';
  let avisoTimer;
  let cambiandoPantalla = false;
  const isFullscreen = () => document.fullscreenElement === document.documentElement;
  function setClean(active) {
    stage.classList.toggle('clean-from-panel', active && !!stage.querySelector('.sheet:not([hidden]), .pop:not([hidden])'));
    stage.classList.toggle('clean', active);
    cleanButton.setAttribute('aria-pressed', String(active));
    const action = mobile.matches
      ? (active ? 'Volver al recorrido' : 'Pantalla limpia')
      : (active ? 'Mostrar información' : 'Ocultar información');
    cleanButton.title = action;
    cleanButton.setAttribute('aria-label', action);
  }
  function restoreInfo() {
    setClean(false);
    cleanButton.focus({ preventScroll: true });
  }
  cleanButton.addEventListener('click', () => {
    if (stage.classList.contains('clean')) restoreInfo();
    else setClean(true);
  });

  function syncFullscreen() {
    const ampliada = stage.hasAttribute('data-vista-ampliada');
    const active = enVentana || ampliada || isFullscreen();
    fullscreenButton.hidden = mobile.matches;
    fullscreenButton.setAttribute('aria-pressed', String(active));
    fullscreenButton.title = enVentana ? 'Cerrar recorrido y volver a la página' : ampliada ? 'Salir de la vista ampliada' : active ? 'Salir de pantalla completa' : 'Pantalla completa';
    fullscreenButton.setAttribute('aria-label', fullscreenButton.title);
  }
  function avisarPantalla(texto) {
    clearTimeout(avisoTimer);
    fullscreenNotice.textContent = texto;
    if (texto) avisoTimer = setTimeout(() => { fullscreenNotice.textContent = ''; }, 4000);
  }
  function ampliarPestana(active) {
    if (window !== window.top) {
      // La página anfitriona acepta el evento sólo en el iframe que abrió.
      const evento = new CustomEvent('comarca-vista-ampliada', { cancelable: true, detail: active });
      if (!window.frameElement || window.frameElement.dispatchEvent(evento)) {
        avisarPantalla('Esta página no permite ampliar el recorrido.');
        return;
      }
    }
    stage.toggleAttribute('data-vista-ampliada', active);
    syncFullscreen();
    avisarPantalla(active ? 'Vista ampliada en esta pestaña.' : '');
    fullscreenButton.focus({ preventScroll: true });
  }
  fullscreenButton.addEventListener('click', async () => {
    if (enVentana) {
      window.frameElement.dispatchEvent(new Event('comarca-volver'));
      return;
    }
    if (cambiandoPantalla) return;
    avisarPantalla('');
    if (stage.hasAttribute('data-vista-ampliada')) return ampliarPestana(false);
    cambiandoPantalla = true;
    try {
      if (isFullscreen()) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
      else ampliarPestana(true);
    } catch {
      if (isFullscreen()) avisarPantalla('Usá Escape para salir de pantalla completa.');
      else if (stage.isConnected && !mobile.matches) ampliarPestana(true);
    } finally {
      cambiandoPantalla = false;
    }
  });
  document.addEventListener('fullscreenchange', syncFullscreen);
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (stage.classList.contains('clean')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      restoreInfo();
    } else if (stage.hasAttribute('data-vista-ampliada') && !stage.querySelector('.sheet:not([hidden]), .pop:not([hidden])')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      ampliarPestana(false);
    } else if (isFullscreen() && !stage.querySelector('.sheet:not([hidden]), .pop:not([hidden])')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      document.exitFullscreen().catch(syncFullscreen);
      fullscreenButton.focus({ preventScroll: true });
    }
  }, true);
  const fullName = document.getElementById('hereName');
  const locationName = document.getElementById('locationName');
  const updateName = () => {
    const [place, view] = fullName.textContent.split(' · ');
    locationName.textContent = place.trim();
    if (view) {
      const description = document.createElement('span');
      description.className = 'view-description';
      description.textContent = ' – ' + view.trim().toLocaleLowerCase('es-AR');
      locationName.append(description);
    }
  };
  updateName();
  new MutationObserver(updateName).observe(fullName, { childList: true, characterData: true, subtree: true });
  const panorama = document.getElementById('pano');
  const travel = document.getElementById('travelBtn');
  const destinationName = document.getElementById('travelName');
  const destinations = new Map(stations.map(station => [station.id, station]));
  let selected = null;
  let candidate = null;
  let settleTimer;
  let pressedId = null;
  let travelling = false;
  const encastre = instalarEncastre({ travel, stations, current, estacionAnterior, moveTo, stage });
  function selectArrow(marker) {
    if (selected === marker) return;
    selected?.domElement?.classList.remove('travel-target');
    selected = marker;
    selected?.domElement.classList.add('travel-target');
    const name = selected ? destinations.get(selected.data.id).name : '';
    destinationName.textContent = name;
    travel.setAttribute('aria-disabled', String(!selected));
    travel.setAttribute('aria-label', name ? 'Avanzar a ' + name : 'Girá hacia una flecha para avanzar');
  }
  function alignedArrow() {
    if (travelling || stage.classList.contains('moving') || !travel.getClientRects().length) {
      encastre.seguir(null);
      return null;
    }
    const { width, height } = viewer.state.size;
    const tolerance = Math.min(26, width * .06);
    const alcance = Math.min(170, width * .30);
    let cercano = null;
    let closest = null, closestOffset = Infinity, previousOffset = Infinity;
    for (const marker of markers.getMarkers()) {
      if (marker.data?.kind !== 'station' || !marker.state.visible) continue;
      const ring = marker.domElement.querySelector('.ring').getBoundingClientRect();
      const x = ring.left + ring.width / 2;
      const y = ring.top + ring.height / 2;
      if (!ring.width || y < 0 || y > height) continue;
      const offset = Math.abs(x - width / 2);
      if (offset > alcance || !panorama.contains(document.elementFromPoint(x, y))) continue;
      if (cercano === null || offset < Math.abs(cercano)) cercano = x - width / 2;
      if (marker === selected) previousOffset = offset;
      if (offset <= tolerance && offset < closestOffset) {
        closest = marker;
        closestOffset = offset;
      }
    }
    encastre.seguir(cercano === null ? null : cercano / alcance);
    // Retener la flecha ante pequeños temblores, pero dejar elegir otra más centrada.
    if (selected && previousOffset <= tolerance + 7 && previousOffset <= closestOffset + 4) return selected;
    return closest;
  }
  function matchDirection() {
    const next = alignedArrow();
    if (next === candidate) return;
    candidate = next;
    clearTimeout(settleTimer);
    selectArrow(null);
    if (candidate) {
      // Un rumbo estable se puede elegir incluso con las pequeñas oscilaciones del teléfono.
      settleTimer = setTimeout(() => {
        if (candidate === alignedArrow()) selectArrow(candidate);
        else matchDirection();
      }, 140);
    }
  }
  viewer.addEventListener('render', matchDirection);
  new MutationObserver(matchDirection).observe(stage, { attributes: true, attributeFilter: ['class'] });
  const panels = new MutationObserver(matchDirection);
  for (const id of ['dest', 'pop', 'filters', 'filtersBody']) {
    panels.observe(document.getElementById(id), { attributes: true, attributeFilter: ['hidden'] });
  }
  travel.addEventListener('pointerdown', () => {
    matchDirection();
    pressedId = selected?.data.id;
  });
  travel.addEventListener('pointercancel', () => { pressedId = null; });
  travel.addEventListener('click', async event => {
    matchDirection();
    const id = selected?.data.id;
    const sameTarget = !event.detail || pressedId === id;
    pressedId = null;
    if (!id || !sameTarget) return;
    travelling = true;
    matchDirection();
    try {
      await moveTo(destinations.get(id));
    } finally {
      setTimeout(() => { travelling = false; matchDirection(); }, 280);
    }
  });

  const gyro = document.getElementById('gyroBtn');
  const touchPointer = matchMedia('(pointer: coarse)');
  const gyroLabel = gyro.getAttribute('aria-label');
  let hasSensor = false;
  function updateGyro() {
    const available = hasSensor && touchPointer.matches;
    gyro.hidden = !mobile.matches && !available;
    gyro.disabled = !available;
    gyro.title = available ? gyroLabel : 'Giroscopio no disponible en este dispositivo';
    gyro.setAttribute('aria-label', gyro.title);
  }
  gyroscope.isSupported().then(supported => {
    hasSensor = supported;
    updateGyro();
  }).catch(() => {});
  touchPointer.addEventListener('change', updateGyro);
  gyro.onclick = async () => {
    try {
      await gyroscope.toggle();
    } catch {
      // El visitante puede denegar el acceso al sensor del teléfono.
    }
    gyro.setAttribute('aria-pressed', String(gyroscope.isEnabled()));
  };

  const filters = document.getElementById('filters');
  const filtersHead = document.getElementById('filtersHead');
  const filtersBody = document.getElementById('filtersBody');
  const filterTitle = filtersHead.querySelector('span');
  const count = document.getElementById('count');
  const desktopTitle = filterTitle.textContent;
  let desktopExpanded = true;
  function updateFilterTitle() {
    filterTitle.textContent = mobile.matches
      ? (filtersBody.hidden ? 'Abrir filtro' : 'Cerrar filtro')
      : desktopTitle;
  }
  function expandFilter(open) {
    filtersHead.setAttribute('aria-expanded', String(open));
    filtersBody.hidden = !open;
  }
  new MutationObserver(updateFilterTitle).observe(filtersBody, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => {
    if (mobile.matches && filters.hidden) expandFilter(false);
  }).observe(filters, { attributes: true, attributeFilter: ['hidden'] });
  function layout() {
    if (mobile.matches) {
      if (stage.hasAttribute('data-vista-ampliada')) ampliarPestana(false);
      filtersBody.prepend(count);
      expandFilter(false);
    } else {
      if (count.parentElement === filtersBody) {
        filtersHead.insertBefore(count, filtersHead.querySelector('svg'));
        expandFilter(desktopExpanded);
      }
    }
    hint.textContent = 'Girá hasta que encaje la flecha. Tocala para avanzar.';
    updateFilterTitle();
    updateGyro();
    syncFullscreen();
    setClean(stage.classList.contains('clean'));
    matchDirection();
  }
  layout();
  mobile.addEventListener('change', () => {
    if (mobile.matches) desktopExpanded = !filtersBody.hidden;
    layout();
  });
  viewer.addEventListener('ready', () => {
    setTimeout(() => hint.classList.add('gone'), 3000);
  }, { once: true });
}

function instalarEncastre({ travel, stations, current, estacionAnterior, moveTo, stage }) {
  document.body.classList.add('con-encastre');

  const control = travel.parentElement;
  control.setAttribute('role', 'group');
  control.setAttribute('aria-label', 'Navegar entre panorámicas');
  travel.innerHTML = `
    <svg class="encastre-flecha" viewBox="0 0 52 42" aria-hidden="true">
      <defs><path id="pieza-interior" d="M11 27.7 26 12.2 41 27.7 37 31.8 26 20.5 15 31.8Z"/></defs>
      <path class="encastre-molde" d="M2 28.5 26 4 50 28.5 41 37.5 26 22 11 37.5Z"/>
      <use class="encastre-hueco" href="#pieza-interior"/>
      <use class="encastre-pieza" href="#pieza-interior"/>
    </svg>`;
  const aviso = document.createElement('span');
  aviso.className = 'encastre-aviso';
  aviso.setAttribute('role', 'status');
  control.append(aviso);

  function lateral(paso) {
    const nombre = paso < 0 ? 'Vista anterior' : 'Vista siguiente';
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'encastre-lateral';
    boton.innerHTML = `<svg viewBox="0 0 20 24" aria-hidden="true"><path d="${paso < 0 ? 'm13 5-7 7 7 7' : 'm7 5 7 7-7 7'}"/></svg>`;
    boton.addEventListener('click', async () => {
      const destino = destinoLateral(paso);
      if (!destino || viajando || stage.classList.contains('moving')) return;
      viajando = true;
      aviso.textContent = '';
      actualizarLaterales();
      try {
        await moveTo(destino, null, paso < 0);
      } catch {
        aviso.textContent = 'No se pudo abrir la vista. Volvé a intentarlo.';
      } finally {
        viajando = false;
        actualizarLaterales();
      }
    });
    if (paso < 0) travel.before(boton);
    else travel.after(boton);
    return { boton, nombre, paso };
  }
  let viajando = false;
  const laterales = [lateral(-1), lateral(1)];
  function destinoLateral(paso) {
    if (paso < 0) return estacionAnterior();
    const indice = stations.findIndex(s => s.id === current().id);
    return stations[(indice + 1) % stations.length];
  }
  let ultimaVista, ultimoBloqueo;
  function actualizarLaterales() {
    const id = current().id;
    const bloqueo = viajando || stage.classList.contains('moving') || stations.length < 2;
    if (id === ultimaVista && bloqueo === ultimoBloqueo) return;
    ultimaVista = id;
    ultimoBloqueo = bloqueo;
    for (const { boton, nombre, paso } of laterales) {
      const destino = destinoLateral(paso);
      boton.title = destino ? nombre + ' · ' + destino.name : nombre;
      boton.setAttribute('aria-label', boton.title);
      boton.disabled = !destino;
      boton.setAttribute('aria-disabled', String(!destino || bloqueo));
    }
  }
  actualizarLaterales();
  let ultimoPaso;
  return {
    seguir(proporcion) {
      actualizarLaterales();
      // Cuantizar a una fracción de píxel evita escrituras durante un rumbo estable.
      const paso = proporcion === null ? null : Math.round(proporcion * 64);
      if (paso === ultimoPaso) return;
      ultimoPaso = paso;
      travel.toggleAttribute('data-cerca', paso !== null);
      if (paso === null) return;
      const distancia = paso / 64;
      travel.style.setProperty('--pieza-x', (distancia * 27).toFixed(1) + 'px');
      travel.style.setProperty('--pieza-y', (-5 - Math.abs(distancia) * 8).toFixed(1) + 'px');
      travel.style.setProperty('--pieza-giro', (distancia * 15).toFixed(1) + 'deg');
    }
  };
}

export function instalarControlesMoviles({ viewer, markers, stations, moveTo, gyroscope = viewer.getPlugin('gyroscope') }) {
  const mobile = matchMedia('(max-width: 720px)');
  const hint = document.getElementById('hint');
  const stage = document.getElementById('stage');
  const cleanButton = document.getElementById('cleanBtn');
  let requestedFullscreen = false;
  function setClean(active) {
    stage.classList.toggle('clean-from-panel', active && !!stage.querySelector('.sheet:not([hidden]), .pop:not([hidden])'));
    stage.classList.toggle('clean', active);
    cleanButton.setAttribute('aria-pressed', String(active));
    const action = active ? 'Volver al recorrido' : mobile.matches ? 'Pantalla limpia' : 'Ver en pantalla completa';
    cleanButton.title = action;
    cleanButton.setAttribute('aria-label', action);
  }
  function exitClean() {
    setClean(false);
    if (requestedFullscreen && document.fullscreenElement === document.documentElement) {
      document.exitFullscreen().catch(() => {});
    }
    cleanButton.focus({ preventScroll: true });
  }
  cleanButton.addEventListener('click', () => {
    if (stage.classList.contains('clean')) return exitClean();
    setClean(true);
    if (!mobile.matches && document.fullscreenEnabled && !document.fullscreenElement) {
      requestedFullscreen = true;
      document.documentElement.requestFullscreen().catch(() => { requestedFullscreen = false; });
    }
  });
  document.addEventListener('fullscreenchange', () => {
    if (requestedFullscreen && !document.fullscreenElement) {
      requestedFullscreen = false;
      exitClean();
    }
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && stage.classList.contains('clean')) {
      event.stopImmediatePropagation();
      exitClean();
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
      return null;
    }
    const { width, height } = viewer.state.size;
    const tolerance = Math.min(26, width * .06);
    let closest = null, closestOffset = Infinity, previousOffset = Infinity;
    for (const marker of markers.getMarkers()) {
      if (marker.data?.kind !== 'station' || !marker.state.visible) continue;
      const ring = marker.domElement.querySelector('.ring').getBoundingClientRect();
      const x = ring.left + ring.width / 2;
      const y = ring.top + ring.height / 2;
      if (!ring.width || y < 0 || y > height) continue;
      const offset = Math.abs(x - width / 2);
      if (offset > tolerance + 7 || !panorama.contains(document.elementFromPoint(x, y))) continue;
      if (marker === selected) previousOffset = offset;
      if (offset <= tolerance && offset < closestOffset) {
        closest = marker;
        closestOffset = offset;
      }
    }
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

  const blue = document.getElementById('blueBtn');
  const gyro = document.getElementById('gyroBtn');
  const tools = stage.querySelector('.view-tools');
  const desktopBlue = blue.parentElement;
  const desktopGyro = gyro.parentElement;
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
      tools.prepend(gyro, blue);
      tools.append(cleanButton);
      filtersBody.prepend(count);
      expandFilter(false);
      hint.textContent = 'Girá hasta alinear una flecha y tocá abajo para avanzar.';
    } else {
      desktopBlue.append(blue);
      desktopGyro.append(gyro);
      if (count.parentElement === filtersBody) {
        filtersHead.insertBefore(count, filtersHead.querySelector('svg'));
        expandFilter(desktopExpanded);
      }
      document.getElementById('destBtn').after(cleanButton);
      hint.textContent = 'Girá hacia un destino y hacé clic en la flecha de abajo para avanzar.';
    }
    updateFilterTitle();
    updateGyro();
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

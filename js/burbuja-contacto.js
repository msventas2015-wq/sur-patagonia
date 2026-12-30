// ═══════════════════════════════════════════════════════════════════════════
// BURBUJA DE CONTACTO — Sur Patagonian
// Acceso rápido al formulario propio desde cualquier punto de la página.
// Un solo archivo para todas las páginas públicas: inyecta CSS + botón + panel.
// El envío pasa por la puerta comercial segura. El navegador no decide la
// atribución: el servidor la vincula, cuando corresponde, con el ingreso QR.
// Uso: <script type="module" src="js/burbuja-contacto.js"></script> antes de </body>.
// ═══════════════════════════════════════════════════════════════════════════
import { enviarContactoSeguro } from './config.js'

if (!window.__SP_BURBUJA__) {
  window.__SP_BURBUJA__ = true

  const CSS = `
  /* El acceso sigue en pantalla al desplazarse. El pie y el foco de teclado
     tienen espacio para quedar por encima, incluso con la barra de iOS. */
  html:has(#bcHost) { scroll-padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)); }
  #bcHost { min-height: calc(88px + env(safe-area-inset-bottom, 0px)); }
  .bc-btn {
    position: fixed; z-index: 950; right: max(24px, env(safe-area-inset-right, 0px));
    bottom: calc(20px + env(safe-area-inset-bottom, 0px));
    display: inline-flex; align-items: center; justify-content: center; gap: 12px;
    box-sizing: border-box; min-height: 58px; padding: 10px 27px 10px 23px;
    max-width: calc(100% - 28px); border: 1px solid rgba(255, 238, 187, .56); border-radius: 100px;
    background: rgba(232, 201, 122, .86); color: #080808; cursor: pointer;
    -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
    box-shadow: 0 5px 22px rgba(0,0,0,.35), 0 0 0 1px rgba(8,8,8,.26);
    font: 600 1.025rem/1.2 'Montserrat', sans-serif; letter-spacing: .01em;
    text-transform: none; text-align: center; transition: background-color .2s;
  }
  .bc-btn svg { width: 26px; height: 26px; flex: none; stroke-width: 1.8; }
  .bc-btn:hover, .bc-btn:focus-visible { background-color: var(--gold-light, #e8c97a); }
  .bc-btn:focus-visible, .bc-cerrar:focus-visible { outline: 2px solid #e8c97a; outline-offset: 3px; }
  body.bc-abierto .bc-btn, body.menuOpen .bc-btn, html.comarca-explorando .bc-btn,
  body:has(#navLinks.open, dialog[open], .modal-galeria.abierto, .tour360-wrap.foto-ampliada) .bc-btn {
    visibility: hidden; pointer-events: none;
  }
  @media (max-width: 760px) {
    body:not(.bc-abierto):not(:has(#navLinks.open,dialog[open],.modal-galeria.abierto)) #bcHost::before {
      content: ''; position: fixed; z-index: 949; inset: auto 0 0; pointer-events: none;
      height: calc(84px + env(safe-area-inset-bottom, 0px));
      background: linear-gradient(transparent, rgba(8,8,8,.8) 38%, rgba(8,8,8,.95));
    }
    .bc-btn {
      inset: auto 0 calc(12px + env(safe-area-inset-bottom, 0px)); margin-inline: auto;
      width: fit-content; min-height: 52px; padding-inline: 20px 23px; gap: 10px; font-size: .96rem;
    }
    .bc-btn svg { width: 23px; height: 23px; }
  }
  #bcPanel { box-sizing: border-box; overscroll-behavior: contain; z-index: 1011; }
  #bcFondo { z-index: 1010; }
  #bcPanel[inert], body:not(.bc-abierto) #bcFondo { visibility: hidden; }
  .bc-fondo { position: fixed; inset: 0; z-index: 960; background: rgba(8,8,8,0.72); opacity: 0; pointer-events: none; transition: opacity 0.3s; }
  .bc-panel { position: fixed; z-index: 970; left: 0; right: 0; bottom: 0; max-height: calc(100dvh - 4rem); overflow-y: auto; background: var(--surface, #111111); border-top: 1px solid var(--stroke, #2a2a2e);
    padding: 1.6rem 1.5rem calc(1.6rem + env(safe-area-inset-bottom, 0px)); transform: translateY(105%); transition: transform 0.4s cubic-bezier(0.25,0.46,0.45,0.94); color: var(--text, #f0ede8); font-family: 'Montserrat', sans-serif; }
  body.bc-abierto .bc-fondo { opacity: 1; pointer-events: all; }
  body.bc-abierto .bc-panel { transform: translateY(0); }
  body.bc-abierto { overflow: hidden; }
  .bc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 1.4rem; }
  .bc-eyebrow { display: flex; align-items: center; gap: 1rem; font-size: 0.65rem; font-weight: 500; letter-spacing: 0.25em; text-transform: uppercase; color: var(--gold, #c9a84c); margin-bottom: 0.7rem; }
  .bc-eyebrow::before { content: ''; display: block; width: 30px; height: 1px; background: var(--gold, #c9a84c); }
  .bc-titulo { font-family: 'Montserrat', sans-serif; font-size: 1.55rem; font-weight: 200; line-height: 1.1; letter-spacing: -0.02em; color: var(--text, #f0ede8); margin: 0; }
  .bc-titulo em { font-style: normal; font-weight: 700; color: var(--text, #f0ede8); }
  .bc-cerrar { min-height: 44px; min-width: 44px; background: none; border: none; color: var(--text, #f0ede8); font-size: 1.3rem; line-height: 1; padding: 0.4rem; margin: -0.4rem -0.4rem 0 0; cursor: pointer; opacity: 0.7; }
  .bc-cerrar:hover { opacity: 1; }
  .bc-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; margin-bottom: 0.8rem; }
  .bc-row.bc-full { grid-template-columns: 1fr; }
  .bc-group { display: flex; flex-direction: column; gap: 0.35rem; }
  .bc-group label { font-size: 0.68rem; font-weight: 600; letter-spacing: 0.15em; text-transform: uppercase; color: var(--text, #f0ede8); }
  .bc-group input, .bc-group textarea { background: rgba(255,255,255,0.03); border: 1px solid var(--stroke, #2a2a2e); color: var(--text, #f0ede8); padding: 0.8rem 1rem; font-family: 'Montserrat', sans-serif; font-size: 16px; font-weight: 300; outline: none; transition: border-color 0.2s; resize: vertical; width: 100%; box-sizing: border-box; border-radius: 0; -webkit-appearance: none; }
  .bc-group input:focus, .bc-group textarea:focus { border-color: var(--gold, #c9a84c); }
  .bc-submit { width: 100%; margin-top: 0.4rem; background: var(--gold, #c9a84c); color: var(--bg, #080808); padding: 0.95rem; font-family: 'Montserrat', sans-serif; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; border: none; cursor: pointer; transition: background 0.3s; }
  .bc-submit:hover { background: var(--gold-light, #e8c97a); }
  .bc-submit:disabled { opacity: 0.7; cursor: default; }
  .bc-nota { font-size: 0.72rem; color: var(--muted, #777); margin: 0.9rem 0 0; line-height: 1.6; }
  .bc-alerta { padding: 0.8rem 1rem; margin-bottom: 0.9rem; font-size: 0.8rem; }
  .bc-alerta-ok { background: rgba(39,174,96,0.08); border-left: 3px solid #27ae60; color: #27ae60; }
  .bc-alerta-err { background: rgba(192,57,43,0.08); border-left: 3px solid #c0392b; color: #c0392b; }
  @media (min-width: 900px) {
    .bc-panel { left: auto; right: 1.25rem; bottom: 24px; width: 420px; max-height: calc(100dvh - 48px); border: 1px solid var(--stroke, #2a2a2e); padding: 1.8rem 1.8rem 1.6rem; transform: translateY(16px); opacity: 0; pointer-events: none; transition: transform 0.3s, opacity 0.3s; }
    body.bc-abierto .bc-panel { transform: translateY(0); opacity: 1; pointer-events: all; }
    .bc-fondo { background: rgba(8,8,8,0.35); }
  }
  @media (max-width: 899px) {
    .bc-row { grid-template-columns: 1fr; }
  }
  `

  const HTML = `
  <button class="bc-btn" id="bcBtn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="bcPanel">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18v14H3z"/><path d="M3 7l9 6 9-6"/></svg>
    <span>Hacenos tu consulta</span>
  </button>
  <div class="bc-fondo" id="bcFondo"></div>
  <div class="bc-panel" id="bcPanel" inert role="dialog" aria-modal="true" aria-labelledby="bcTitulo">
    <div class="bc-head">
      <div>
        <div class="bc-eyebrow">Hacenos tu consulta</div>
        <h3 class="bc-titulo" id="bcTitulo">Estamos <em>para ayudarte</em></h3>
      </div>
      <button class="bc-cerrar" id="bcCerrar" type="button" aria-label="Cerrar">✕</button>
    </div>
    <div id="bcAlerta" role="status"></div>
    <form id="bcForm" novalidate="false">
      <div class="bc-row">
        <div class="bc-group"><label for="bcNombre">Nombre</label><input type="text" id="bcNombre" placeholder="Tu nombre" required autocomplete="name" /></div>
        <div class="bc-group"><label for="bcEmail">Email</label><input type="email" id="bcEmail" placeholder="tu@email.com" required autocomplete="email" /></div>
      </div>
      <div class="bc-row bc-full">
        <div class="bc-group"><label for="bcTelefono">Teléfono</label><input type="tel" id="bcTelefono" placeholder="+54 9 ..." autocomplete="tel" /></div>
      </div>
      <div class="bc-row bc-full">
        <div class="bc-group"><label for="bcMensaje">Mensaje</label><textarea id="bcMensaje" rows="4" placeholder="¿En qué te podemos ayudar?" required></textarea></div>
      </div>
      <button type="submit" class="bc-submit">Enviar mensaje</button>
    </form>
    <p class="bc-nota">Te respondemos a la brevedad. También podés escribirnos a contacto@surpatagonian.com</p>
  </div>`

  const style = document.createElement('style')
  style.id = 'bcStyle'
  style.textContent = CSS
  document.head.appendChild(style)
  const host = document.createElement('div')
  host.id = 'bcHost'
  host.innerHTML = HTML
  document.body.appendChild(host)

  const btn = document.getElementById('bcBtn')
  const panel = document.getElementById('bcPanel')
  const fondo = document.getElementById('bcFondo')
  const cerrar = document.getElementById('bcCerrar')
  const form = document.getElementById('bcForm')
  const alerta = document.getElementById('bcAlerta')

  const abrir = () => {
    panel.inert = false
    document.body.classList.add('bc-abierto')
    btn.setAttribute('aria-expanded', 'true')
    document.getElementById('bcNombre').focus({ preventScroll: true })
  }
  const cerrarPanel = () => {
    if (!document.body.classList.contains('bc-abierto')) return
    document.body.classList.remove('bc-abierto')
    panel.inert = true
    btn.setAttribute('aria-expanded', 'false')
    btn.focus({ preventScroll: true })
  }
  btn.addEventListener('click', () => document.body.classList.contains('bc-abierto') ? cerrarPanel() : abrir())
  fondo.addEventListener('click', cerrarPanel)
  cerrar.addEventListener('click', cerrarPanel)
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarPanel() })

  panel.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return
    const campos = panel.querySelectorAll('button:enabled, input:enabled, textarea:enabled')
    const primero = campos[0], ultimo = campos[campos.length - 1]
    if (e.target !== (e.shiftKey ? primero : ultimo)) return
    e.preventDefault()
    ;(e.shiftKey ? ultimo : primero).focus()
  })

  // Cursor personalizado del sitio (si la página lo tiene)
  const cur = document.getElementById('cursor') || document.getElementById('cur')
  if (cur) {
    ;[btn, cerrar, form.querySelector('.bc-submit')].forEach(el => {
      el.addEventListener('mouseenter', () => cur.classList.add('big'))
      el.addEventListener('mouseleave', () => cur.classList.remove('big'))
    })
  }

  // Contexto: en propiedad.html?id=... el mensaje queda ligado a la propiedad (columna existente en `contactos`)
  const esPropiedad = /(^|\/)propiedad\.html$/i.test(location.pathname)
  const propiedadId = esPropiedad ? (new URLSearchParams(location.search).get('id') || null) : null

  form.addEventListener('submit', async function (e) {
    e.preventDefault()
    const submit = this.querySelector('.bc-submit')
    submit.textContent = 'Enviando...'
    submit.disabled = true
    try {
      await enviarContactoSeguro({
        nombre: document.getElementById('bcNombre').value.trim(),
        email: document.getElementById('bcEmail').value.trim(),
        telefono: document.getElementById('bcTelefono').value.trim(),
        mensaje: document.getElementById('bcMensaje').value.trim(),
        propiedad_id: propiedadId,
        fuente: propiedadId ? 'propiedad_form' : 'burbuja_global'
      })
      alerta.innerHTML = '<div class="bc-alerta bc-alerta-ok">¡Mensaje enviado! Te respondemos a la brevedad.</div>'
      this.reset()
    } catch (err) {
      console.warn('[burbuja contacto] error insert contactos', err)
      alerta.innerHTML = '<div class="bc-alerta bc-alerta-err">Error al enviar. Escribinos a contacto@surpatagonian.com</div>'
    } finally {
      submit.textContent = 'Enviar mensaje'
      submit.disabled = false
    }
  })
}

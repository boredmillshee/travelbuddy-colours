/* =====================================================================
   TravelBuddy · capa «wow3» (tarea 20). Se carga DESPUÉS de main.js, wow.js y wow2.js.
   Animación al introducir el número de vuelo, con el lenguaje de la tarjeta de embarque:
   1. Al escribir, cada carácter de #flightNo gira a su ficha de panel de salidas (≈ 160 ms).
      El <input> real sigue en su sitio, encima de las fichas: escribir, borrar, pegar, flechas,
      seleccionar, autocompletar y el lector de pantalla funcionan como siempre. Las fichas
      son una capa aria-hidden alineada carácter a carácter con el texto (transparente) del input.
   2. Al encontrar el vuelo: una ranura de impresora «busca» el código y la tarjeta de embarque
      sale impresa por ella (≈ 1,56 s). La tarjeta y sus datos están en el DOM desde el primer
      instante (solo se recorta y desplaza con transform/clip-path); main.js no espera a nada.
   3. Vuelo no encontrado: las fichas pasan a rojo y hacen un «no» corto; el mensaje es el de main.js.
      En todos los modos, el input lleva aria-invalid mientras hay error y aria-describedby -> #flightErr.
   - No modifica main.js ni las capas anteriores: envuelve loadFlight, clearFlight y restoreFlight
     (después de ellas) y go, y escucha input/submit/foco/cerrar sesión SIN impedir los manejadores de main.js.
   - Modo sencillo: campo normal. Con prefers-reduced-motion: fichas visibles, pero sin animar nada.
   - Todos los listeners se registran UNA vez; los temporizadores y animaciones se cancelan antes
     de crear otros, así que registrar → quitar → registrar no acumula nada. La impresión se cancela
     al quitar el vuelo, cambiar de página, cerrar sesión o pasar a un modo sin animación.
   ===================================================================== */
(function () {
  'use strict';
  const d = document, root = d.documentElement;
  const input = d.getElementById('flightNo'), form = d.getElementById('flightForm');
  const errBox = d.getElementById('flightErr'), search = d.getElementById('flightSearch');
  if (!input || !form || !errBox || input.closest('.fno')) return;   // sin campo, o capa ya puesta

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => reducedMotion.matches || root.dataset.acc === 'sencillo';
  const canAnimate = 'animate' in Element.prototype;
  const DIGITS = '0123456789', LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const randomLike = c => { const p = /\d/.test(c) ? DIGITS : LETTERS; return p[Math.random() * p.length | 0]; };
  /* ejemplo que se ve en las fichas en blanco: el código del placeholder («Ej.: TB1234» -> TB1234) */
  const EXAMPLE = ((input.placeholder || '').match(/[A-Z]{2}\s?\d{2,4}/) || ['TB1234'])[0].replace(/\s/g, '');
  const MIN_SLOTS = Math.max(6, EXAMPLE.length);

  /* ---------- Marcado ---------- */
  const el = (tag, cls, attrs) => { const e = d.createElement(tag); if (cls) e.className = cls; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const wrap = el('span', 'fno');
  const board = el('span', 'fno-board', { 'aria-hidden': 'true' });
  const track = el('span', 'fno-track');
  const caretEl = el('span', 'fno-caret');
  const probe = el('span', 'fno-probe', { 'aria-hidden': 'true' });
  board.append(track);
  track.append(caretEl);
  input.before(wrap);
  wrap.append(board, input, probe);               // mover el nodo conserva sus manejadores (oninput de main.js)

  function makeTile(cls) {
    const t = el('span', 'fno-t' + (cls ? ' ' + cls : ''));
    t.innerHTML = '<span class="ch"></span><i></i>';
    t._ch = t.firstChild; t._leaf = t.lastChild; t._t = 0;
    return t;
  }
  /* Un paso de giro: la hoja superior, con el carácter anterior, se pliega sobre el nuevo (técnica de wow.js) */
  function flipStep(t, c, ms) {
    t._leaf.dataset.c = t._ch.textContent;
    t._ch.textContent = c;
    if (canAnimate && ms) t._leaf.animate(
      [{ transform: 'rotateX(0deg)', opacity: 1, filter: 'brightness(1)' }, { transform: 'rotateX(-90deg)', opacity: 1, filter: 'brightness(.55)' }],
      { duration: ms, easing: 'ease-in' });
  }
  /* Recorre seq (caracteres intermedios + final) con un único temporizador encadenado por ficha */
  function runFlip(t, seq, delay, step, timers) {
    clearTimeout(t._t);
    let k = 0;
    const tick = () => {
      if (!t.isConnected) return;
      flipStep(t, seq[k], step - 10);
      if (++k < seq.length) { t._t = setTimeout(tick, step); if (timers) timers.push(t._t); }
    };
    t._t = setTimeout(tick, delay);
    if (timers) timers.push(t._t);
  }
  const show = c => c === ' ' ? ' ' : c.toUpperCase();      // espacio duro: la ficha vacía conserva su alto

  /* ---------- 1. Campo como fichas ---------- */
  let tiles = [], shown = '';
  const pitch = () => probe.getBoundingClientRect().width || 0;
  function slotsThatFit() {
    const p = pitch();
    if (!p) return MIN_SLOTS;
    const cs = getComputedStyle(input);
    const w = input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return Math.max(1, Math.floor((w + 1) / p));
  }
  function render(animate) {
    const v = input.value, n = Math.max(v.length, Math.min(MIN_SLOTS, slotsThatFit()));
    while (tiles.length < n) { const t = makeTile(); t.style.setProperty('--i', tiles.length); track.insertBefore(t, caretEl); tiles.push(t); }
    while (tiles.length > n) { const t = tiles.pop(); clearTimeout(t._t); t.remove(); }
    let changed = 0;
    tiles.forEach((t, i) => {
      if (i < v.length) {
        const was = shown[i], now = v[i];
        t.classList.remove('is-ghost');
        if (was === undefined || was.toUpperCase() !== now.toUpperCase() || t._ch.textContent === '' ) {
          if (animate && !calm()) {
            /* un carácter intermedio y el bueno: ≈ 85 + 75 ms por ficha; si cambian varias (pegar,
               borrar en medio) entran en cascada, con el retraso acotado para que nada pase de ~0,4 s */
            t._ch.textContent = was === undefined ? ' ' : show(was);
            runFlip(t, [randomLike(now.toUpperCase()), show(now)], Math.min(changed * 32, 220), 85);
          } else { clearTimeout(t._t); t._ch.textContent = show(now); }
          changed++;
        }
      } else {
        clearTimeout(t._t);
        t.classList.add('is-ghost');
        t._ch.textContent = v.length ? ' ' : (EXAMPLE[i] || ' ');
      }
    });
    shown = v;
    paintCaret(true);
  }

  let caretAt = -1;
  function paintCaret(moved) {
    const focused = d.activeElement === input;
    const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? s;
    track.style.transform = input.scrollLeft ? `translateX(${-input.scrollLeft}px)` : '';
    caretEl.hidden = !(focused && s === e);
    tiles.forEach((t, i) => t.classList.toggle('is-sel', focused && s !== e && i >= s && i < e));
    if (s !== caretAt || moved) {
      caretAt = s;
      caretEl.style.setProperty('--i', s);
      /* al moverse, el cursor se ve fijo un momento y luego parpadea (como el nativo) */
      caretEl.style.animation = 'none'; void caretEl.offsetWidth; caretEl.style.animation = '';
    }
  }
  let raf = 0;
  const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paintCaret(false); }); };

  /* ---------- 3. Error: vuelo no encontrado ---------- */
  /* aria-describedby -> #flightErr (sin perder otras referencias que pudiera tener) */
  const described = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  if (!described.includes(errBox.id)) input.setAttribute('aria-describedby', described.concat(errBox.id).join(' '));
  /* las fichas pintan el texto encima de un input transparente: el subrayado del corrector se vería suelto */
  input.spellcheck = false;
  let shake = null;
  function clearErr() {
    input.removeAttribute('aria-invalid');
    wrap.classList.remove('is-err'); if (shake) { shake.cancel(); shake = null; }
  }
  function fail() {
    clearErr();
    input.setAttribute('aria-invalid', 'true');     // en todos los modos, también en sencillo y movimiento reducido
    if (calm()) return;
    wrap.classList.add('is-err');
    if (canAnimate) shake = board.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' },
       { transform: 'translateX(-3px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }],
      { duration: 340, easing: 'ease-out' });
  }

  /* ---------- 2. Buscar e imprimir ---------- */
  const SEARCH_NORMAL = 520, FEED = 800, TEAR = 240;  // total 1,56 s (≤ 1,8 s, con margen)
  const SEARCH_HECHO = 260;                           // vuelo real ya buscado: solo el tiempo de ver el código
  let job = null;
  function cancelPrint() {
    if (!job) return;
    job.timers.forEach(clearTimeout);
    job.anims.forEach(a => a.cancel());
    cancelAnimationFrame(job.raf);
    job.slot.remove();
    job.host.classList.remove('w3-printing');
    job = null;
  }
  /* yaBuscado: vuelo real recién buscado en Aviationstack (vuelosreales.js). La espera ya la vio la persona con
     el botón «Buscando…», así que la ranura no vuelve a «buscar»: dice «Vuelo encontrado» y la fase previa es más corta */
  function print(code, yaBuscado) {
    cancelPrint();
    const SEARCH = yaBuscado ? SEARCH_HECHO : SEARCH_NORMAL;
    const card = d.querySelector('#ficha .bp'), host = form.closest('[data-page]');
    if (!card || !host || !canAnimate || !card.getClientRects().length) return;
    host.classList.add('w3-printing');
    const hr = host.getBoundingClientRect(), cr = card.getBoundingClientRect();
    const slot = el('div', 'w3-slot', { 'aria-hidden': 'true' });
    const out = (parseFloat(getComputedStyle(root).fontSize) || 16) * .55;     // la ranura sobresale un poco de la tarjeta
    slot.style.cssText = `top:${cr.top - hr.top}px;left:${cr.left - hr.left - out}px;width:${cr.width + 2 * out}px`;
    const codeBox = el('span', 'w3-code'), say = el('span', 'w3-say');
    say.textContent = yaBuscado ? 'Vuelo encontrado' : 'Buscando tu vuelo…';
    slot.append(codeBox, say);
    host.append(slot);
    job = { slot, host, timers: [], anims: [], raf: 0 };
    /* Si algo cambia la maquetación durante la impresión (un aviso que se añade encima, fuentes, otra capa),
       la ranura sigue al borde superior de la tarjeta. Se mide #ficha (sin transform), no la tarjeta animada. */
    const ficha = card.parentElement, dy = cr.top - ficha.getBoundingClientRect().top;
    let lastTop = cr.top - hr.top;
    const follow = () => {
      if (!job || job.slot !== slot) return;
      const top = ficha.getBoundingClientRect().top + dy - host.getBoundingClientRect().top;
      if (Math.abs(top - lastTop) > .5) { lastTop = top; slot.style.top = top + 'px'; }
      job.raf = requestAnimationFrame(follow);
    };
    job.raf = requestAnimationFrame(follow);
    /* el código, ya normalizado («tb 1234» -> TB1234), baraja letras y cifras y se detiene en el suyo */
    [...code].forEach((c, k) => {
      const t = makeTile(); t._ch.textContent = c; codeBox.append(t);
      const n = 3 + Math.ceil(k / 2), seq = [];
      for (let j = 0; j < n; j++) seq.push(randomLike(c));
      seq.push(c);
      runFlip(t, seq, Math.min(k * 30, 150), 55, job.timers);
    });
    const Hs = slot.offsetHeight, H = cr.height, side = '-3rem -4rem -3rem';
    /* el papel sale hacia abajo por la ranura: se ve solo lo que queda por debajo de ella */
    job.anims.push(card.animate(
      [{ transform: `translateY(${Hs - H}px)`, clipPath: `inset(${H}px ${side})` },
       { transform: 'translateY(0)', clipPath: `inset(${Hs}px ${side})` }],
      { duration: FEED, delay: SEARCH, easing: 'cubic-bezier(.32,.08,.24,1)', fill: 'both' }));
    /* se corta: la ranura se retira y deja ver la franja de la tarjeta */
    job.anims.push(card.animate(
      [{ clipPath: `inset(${Hs}px ${side})` }, { clipPath: `inset(-1rem ${side})` }],
      { duration: TEAR, delay: SEARCH + FEED, easing: 'ease-out', fill: 'forwards' }));
    job.anims.push(slot.animate(
      [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-8px)' }],
      { duration: TEAR, delay: SEARCH + FEED, easing: 'ease-in', fill: 'forwards' }));
    job.timers.push(setTimeout(() => { say.textContent = 'Imprimiendo…'; }, SEARCH));
    job.timers.push(setTimeout(cancelPrint, SEARCH + FEED + TEAR + 30));
  }

  /* ---------- Eventos (una sola vez) ---------- */
  input.addEventListener('input', () => { clearErr(); render(true); });
  input.addEventListener('focus', () => render(false));
  input.addEventListener('blur', () => paintCaret(false));
  ['select', 'keyup', 'keydown', 'pointerup', 'pointerdown', 'scroll'].forEach(t => input.addEventListener(t, soon));
  d.addEventListener('selectionchange', () => { if (d.activeElement === input) soon(); });
  /* main.js asignó form.onsubmit antes que esto: este listener corre DESPUÉS y no lo impide.
     Si main.js dejó un mensaje de error y el buscador sigue a la vista, es «no encontrado» (o vacío). */
  form.addEventListener('submit', () => { if (errBox.textContent.trim() && !search.hidden) fail(); });
  if ('ResizeObserver' in window) new ResizeObserver(() => render(false)).observe(wrap);
  /* pasar a modo sin animación a mitad de la impresión: se corta y la tarjeta queda en su sitio */
  const toCalm = () => { if (calm()) cancelPrint(); render(false); };
  reducedMotion.addEventListener && reducedMotion.addEventListener('change', toCalm);
  new MutationObserver(toCalm).observe(root, { attributes: true, attributeFilter: ['data-acc'] });
  /* cerrar sesión (también lo usan «borrar cuenta» y «borrar datos» con .click()): nada sigue vivo */
  const logout = d.getElementById('logout');
  if (logout) logout.addEventListener('click', cancelPrint);

  /* ---------- Enganche a main.js (después de su trabajo y del de wow.js) ---------- */
  const after = (name, fn) => {
    const original = window[name];
    if (typeof original !== 'function') return;
    window[name] = function () {
      const r = original.apply(this, arguments);
      try { fn.apply(this, arguments); } catch (e) { console.error('[wow3]', e); }
      return r;
    };
  };
  after('loadFlight', (code, fresh) => {
    const yaBuscado = form.dataset.rfBuscado === code; delete form.dataset.rfBuscado;   // marca de un solo uso
    clearErr(); render(false); if (fresh && !calm()) print(code, yaBuscado);
  });
  after('clearFlight', () => { cancelPrint(); clearErr(); render(false); });
  after('restoreFlight', () => { cancelPrint(); clearErr(); render(false); });
  after('go', p => { if (p !== 'viaje') cancelPrint(); });     // salir de Mi viaje a mitad de la impresión

  render(false);
})();

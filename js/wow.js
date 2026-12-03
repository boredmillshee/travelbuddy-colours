/* =====================================================================
   TravelBuddy · capa «wow» (tarea 15). Se carga DESPUÉS de main.js.
   - Pinta la tarjeta de embarque en Inicio (#nextF) y en Mi viaje (#ficha),
     la tarjeta fantasma del héroe sin vuelo, el split-flap y la cuenta atrás.
   - No cambia la lógica ni modifica main.js: envuelve sus funciones globales
     renderHome, loadFlight, drawTimeline y go (pinta DESPUÉS de que ellas
     hagan su trabajo) y solo LEE su estado: user, stage, curCode y FLIGHTS.
   - Todo va dentro de una IIFE: main.js ya declara $, $$ y s como const globales.
   Quitar el <script> de este archivo devuelve Inicio y Mi viaje a como estaban.
   ===================================================================== */
(function () {
  'use strict';
  const d = document, root = d.documentElement;
  const q = (sel, r = d) => r.querySelector(sel);
  const qa = (sel, r = d) => [...r.querySelectorAll(sel)];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  /* «calma»: sin split-flap ni segundos (movimiento reducido o modo sencillo) */
  const calm = () => reducedMotion.matches || root.dataset.acc === 'sencillo';
  const h = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const iata = s => (String(s).match(/\(([A-Z]{3})\)/) || ['', ''])[1];   // 'Madrid (MAD)' -> 'MAD'
  const city = s => String(s).replace(/\s*\(.*$/, '');                    // 'Madrid (MAD)' -> 'Madrid'
  const minus = (hm, m) => {                                              // '10:30' - 40 min -> '09:50'
    const [a, b] = hm.split(':').map(Number), t = (a * 60 + b - m + 1440) % 1440;
    return pad(t / 60 | 0) + ':' + pad(t % 60);
  };
  const boarding = f => minus(f.dep, 40);                                 // dato calculado de demo
  const PLANE_AT = [.04, .12, .2, .55, .96];                              // avión en la ruta según la fase (STAGES de main.js)
  const PLANE = '<svg class="bp-plane" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-flight"/></svg>';
  const statusOf = f => /^en hora/i.test(f.status) ? 'ok' : 'warn';
  /* evita cortes feos: «A320-» / «200» o «≈» / «1.050 km» (sigue pudiendo partir entre palabras) */
  const nobreak = s => h(s).replace(/≈ /g, '≈\u00a0').replace(/\S+-\S+|≈\u00a0\S+( km)?/g, m => `<span class="bp-nw">${m}</span>`);

  /* Estado de main.js: son let/const globales de script, se leen por su nombre (no cuelgan de window) */
  const curUser = () => (typeof user !== 'undefined' && user) || null;
  const curStage = () => (typeof stage === 'number' ? stage : null);

  /* ---------- Plantillas ---------- */
  const routeHTML = (f, p) => `<p class="bp-route"><span class="sr">De ${h(f.from)} a ${h(f.to)}. Duración ${h(f.dur)}.</span>`
    + `<span class="bp-c" aria-hidden="true"><span class="bp-code">${iata(f.from)}</span><span class="bp-city">${h(city(f.from))}</span></span>`
    + `<span class="bp-line" aria-hidden="true" style="--p:${p}">${PLANE}<span class="bp-dur adv">${h(f.dur)}</span></span>`
    + `<span class="bp-c" aria-hidden="true"><span class="bp-code">${iata(f.to)}</span><span class="bp-city">${h(city(f.to))}</span></span></p>`;
  const dataHTML = f => `<dl class="bp-data"><dt>Puerta</dt><dd data-flap>${h(f.gate)}</dd><dt>Salida</dt><dd data-flap>${h(f.dep)}</dd>`
    + `<dt>Embarque</dt><dd>${boarding(f)}</dd><dt>Terminal</dt><dd>${h(f.terminal)}</dd></dl>`;
  /* El número que cambia cada segundo y la etiqueta «Sale en» son aria-hidden (nunca aria-live). Para el lector:
     sr = 'min'    -> texto que se actualiza solo al cambiar el minuto (Inicio, fuera de regiones vivas);
     sr = 'static' -> texto fijo (Mi viaje está dentro de #flightOut, que es aria-live="polite"). */
  const clockHTML = (f, sr) => `<p class="bp-count"><span class="bp-k" aria-hidden="true">Sale en</span>`
    + `<span class="bp-clock" data-dep="${h(f.dep)}"${f.real && f.real.depUTC ? ` data-ts="${+f.real.depUTC}" data-arr="${+f.real.arrUTC || 0}"${f.real.cancelado ? ' data-cancel="1"' : ''}` : ''} aria-hidden="true">${h(f.dep)}</span>`
    + `<span class="sr" data-clock-sr="${sr}">Sale a las ${h(f.dep)}.</span></p>`;

  const homePass = (code, f) => `<section class="bp" aria-labelledby="bpHome">`
    + `<header class="bp-band"><h2 class="bp-t" id="bpHome">Tu próximo vuelo <strong>${h(code)}</strong></h2><span class="bp-st" data-bp-st="${statusOf(f)}">${h(f.status)}</span></header>`
    + `<section class="bp-main">${routeHTML(f, PLANE_AT[0])}${dataHTML(f)}</section>`
    + `<footer class="bp-stub">${clockHTML(f, 'min')}<button class="btn sm" data-go="mapa" type="button">Ir a mi puerta</button></footer></section>`;

  const tripPass = (code, f, st, name) => `<section class="bp bp--lg" aria-labelledby="bpTrip">`
    + `<header class="bp-band"><h2 class="bp-t" id="bpTrip">${h(f.airline)} <strong>${h(code)}</strong></h2><span class="bp-st" data-bp-st="${statusOf(f)}">${h(f.status)}</span></header>`
    + `<section class="bp-main">${routeHTML(f, PLANE_AT[st] ?? PLANE_AT[0])}${dataHTML(f)}`
    + `<dl class="bp-data bp-data--sub"><dt>Llegada</dt><dd>${h(f.arr)}</dd><dt>Avión</dt><dd>${nobreak(f.plane)}</dd><dt class="advx">Distancia</dt><dd class="advx">${nobreak(f.km)}</dd></dl></section>`
    + `<footer class="bp-stub"><p class="bp-pax"><span class="bp-k">Nombre</span><span class="bp-name">${h(name)}</span></p>${clockHTML(f, 'static')}<span class="bp-code128" aria-hidden="true"></span></footer></section>`;

  /* Tarjeta en blanco del héroe sin vuelo. Es decorativa: va dentro de .hero-img (role="img" con su aria-label)
     y además se oculta entera al lector (aria-hidden), para que no lea «Sin registrar», «– –»… No tiene acciones:
     los botones del héroe están fuera, en .hero-t. */
  const GHOST = `<section class="bp bp--ghost" aria-hidden="true">`
    + `<header class="bp-band"><span class="bp-t">Tu próximo vuelo</span><span class="bp-st">Sin registrar</span></header>`
    + `<section class="bp-main"><p class="bp-route"><span class="bp-c"><span class="bp-code">– – –</span><span class="bp-city">Origen</span></span>`
    + `<span class="bp-line" style="--p:.04">${PLANE}</span><span class="bp-c"><span class="bp-code">– – –</span><span class="bp-city">Destino</span></span></p>`
    + `<dl class="bp-data"><dt>Puerta</dt><dd data-flap>   </dd><dt>Salida</dt><dd data-flap>  :  </dd><dt>Embarque</dt><dd>– –</dd><dt>Terminal</dt><dd>– –</dd></dl></section>`
    + `<footer class="bp-stub"><p>Escribe tu número de vuelo en Mi viaje y esta tarjeta se rellena sola.</p></footer></section>`;

  /* ---------- Split-flap ---------- */
  /* Convierte el texto de un [data-flap] en fichas; el texto real queda en .sr para el lector de pantalla */
  function tiles(el) {
    const t = el.textContent;
    el.innerHTML = (t.trim() ? `<span class="sr">${h(t.trim())}</span>` : '') + '<span class="flaps" aria-hidden="true">'
      + [...t].map(c => c === ':' ? '<span class="flap flap--sep">:</span>'
        : `<span class="flap"><span class="ch">${c === ' ' ? '&nbsp;' : h(c)}</span><i></i></span>`).join('') + '</span>';
  }
  const POOL = { digits: '0123456789', letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' }, STEP = 70;
  /* Una sola pasada: cada ficha baraja unos caracteres de su tipo y se detiene en el suyo (≈1,4 s en total) */
  function spin(scope) {
    qa('.flap:not(.flap--sep)', scope).forEach((tile, k) => {
      const ch = q('.ch', tile), leaf = q('i', tile), goal = ch.textContent;
      const pool = /\d/.test(goal) ? POOL.digits : POOL.letters, steps = 4 + Math.round(k * 1.5);
      let n = 0;
      ch.textContent = ' ';
      setTimeout(function tick() {
        if (!tile.isConnected) return;               // la tarjeta se volvió a pintar: no seguir con fichas sueltas
        leaf.dataset.c = ch.textContent; n++;
        ch.textContent = n >= steps ? goal : pool[Math.random() * pool.length | 0];
        if (leaf.animate) leaf.animate(
          [{ transform: 'rotateX(0deg)', opacity: 1, filter: 'brightness(1)' }, { transform: 'rotateX(-90deg)', opacity: 1, filter: 'brightness(.5)' }],
          { duration: STEP - 8, easing: 'ease-in' });
        if (n < steps) setTimeout(tick, STEP);
      }, k * 90);
    });
  }

  /* ---------- Cuenta atrás ----------
     Un único intervalo para todos los relojes VISIBLES. Se detiene solo en cuanto no queda ninguno a la vista
     (otra pantalla, vuelo quitado, sesión cerrada) y se reanuda al volver a pintar o al navegar (ver go). */
  let clockTimer = null;
  const visible = el => el.getClientRects().length > 0;
  function nextDep(hm) {                             // la demo no tiene fecha: la próxima vez que llegue esa hora (hoy o mañana)
    const [a, b] = hm.split(':').map(Number), t = new Date();
    t.setHours(a, b, 0, 0);
    if (t <= Date.now()) t.setDate(t.getDate() + 1);
    return t;
  }
  function paintClocks() {
    const clocks = qa('.bp-clock[data-dep]').filter(visible);
    clocks.forEach(c => {
      /* Vuelo real: fecha y hora exactas (UTC). Si ya ha salido, en vez de cuenta atrás se dice su estado */
      const ts = +c.dataset.ts || 0, arr = +c.dataset.arr || 0, k = q('.bp-k', c.parentNode), sr0 = q('[data-clock-sr]', c.parentNode);
      if (ts && (c.dataset.cancel || ts <= Date.now())) {
        const est = c.dataset.cancel ? 'Cancelado' : arr && Date.now() >= arr ? 'Aterrizado' : 'En vuelo';
        if (k && k.textContent !== 'Estado') k.textContent = 'Estado';
        if (c.innerHTML !== est) c.innerHTML = est;
        if (sr0) { const t = c.dataset.cancel ? 'Tu vuelo está cancelado.' : `Tu vuelo ya ha salido. Estado: ${est.toLowerCase()}.`; if (sr0.textContent !== t) sr0.textContent = t; }
        return;
      }
      if (k && k.textContent !== 'Sale en') k.textContent = 'Sale en';
      const s = Math.max(0, Math.floor(((ts || nextDep(c.dataset.dep)) - Date.now()) / 1000)), H = s / 3600 | 0, M = (s % 3600) / 60 | 0;
      const txt = (H ? `${H} h ${pad(M)} min` : `${M} min`) + (calm() ? '' : ` <small>${pad(s % 60)} s</small>`);
      if (c.innerHTML !== txt) c.innerHTML = txt;
      const sr = q('[data-clock-sr="min"]', c.parentNode);
      if (sr) {
        const t = `Sale a las ${c.dataset.dep}. Faltan ${H ? H + ' h y ' : ''}${M} min.`;
        if (sr.textContent !== t) sr.textContent = t;
      }
    });
    if (!clocks.length) stopClocks();
    return clocks.length;
  }
  function stopClocks() { clearInterval(clockTimer); clockTimer = null; }
  function startClocks() { if (paintClocks() && !clockTimer) clockTimer = setInterval(paintClocks, 1000); }

  /* ---------- Pintado ---------- */
  let flapped = '';                                  // usuario y vuelo cuya tarjeta de Inicio ya giró en esta carga de página
  function ghost() {                                 // una vez: el marcado del héroe no lo vuelve a escribir main.js
    const box = q('#heroBox .hero-img');
    if (!box || box.dataset.wow) return;
    box.dataset.wow = '1';
    box.setAttribute('aria-label', 'Tarjeta de embarque en blanco: se rellena cuando registras tu vuelo.');
    box.innerHTML = GHOST;
    qa('[data-flap]', box).forEach(tiles);
    const g = q('#heroBox [data-go=guia]'), v = q('#heroBox [data-go=viaje]');   // textos que dicen lo que hacen
    if (g) g.textContent = 'Explorar la guía';
    if (v) v.textContent = 'Registrar mi vuelo';
    /* «Registrar mi vuelo» pasa a ser el primero también en el DOM (no con CSS order), para que el orden
       del foco con Tab coincida con el visual. Mover el nodo conserva su onclick de main.js. */
    if (g && v && g.parentNode === v.parentNode) g.before(v);
  }
  function home() {
    ghost();
    const u = curUser(), f = u && u.flight && FLIGHTS[u.flight], box = q('#nextF');
    if (!f || !box) return;
    box.innerHTML = homePass(u.flight, f);
    qa('[data-flap]', box).forEach(tiles);
    const key = u.email + '|' + u.flight;
    if (!calm() && flapped !== key) spin(box);
    flapped = key;
    startClocks();
  }
  function trip(code, fresh) {
    const f = FLIGHTS[code], box = q('#ficha');
    if (!f || !box) return;
    box.innerHTML = tripPass(code, f, curStage() ?? f.stage, (curUser() || {}).name || '');
    qa('[data-flap]', box).forEach(tiles);
    if (fresh) { flapped = ''; if (!calm()) spin(box); }   // al registrar: gira aquí y, la próxima vez, en Inicio
    startClocks();
  }
  function track() {
    const line = q('#ficha .bp-line'), st = curStage();
    if (line && st !== null) line.style.setProperty('--p', PLANE_AT[st] ?? PLANE_AT[0]);
    qa('#timeline li').forEach(li => li.classList.contains('now') ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current'));
  }

  /* ---------- Enganche a main.js (sin modificarlo) ----------
     Son declaraciones "function" de un script clásico: viven en window y main.js las llama por su nombre,
     así que sus llamadas internas también pasan por la versión envuelta. Si wow.js falla, main.js sigue igual. */
  const wrap = (name, after) => {
    const original = window[name];
    if (typeof original !== 'function') return;
    window[name] = function () {
      const r = original.apply(this, arguments);
      try { after.apply(this, arguments); } catch (e) { console.error('[wow]', e); }
      return r;
    };
  };
  wrap('renderHome', home);
  wrap('loadFlight', trip);
  wrap('drawTimeline', track);
  wrap('go', startClocks);                           // reanuda la cuenta atrás al volver a Inicio o a Mi viaje

  /* main.js ya pudo pintar (sesión recuperada en showDash) antes de que cargara este archivo */
  const u = curUser();
  if (u && u.flight && FLIGHTS[u.flight] && typeof curCode !== 'undefined') { trip(curCode, false); track(); }
  if (u) home(); else ghost();
})();

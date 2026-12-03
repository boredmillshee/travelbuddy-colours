/* TravelBuddy · capa «llegada» (llegada.js + css/llegada.css)
   (Además, con un vuelo real EN VUELO, el Mapa cambia «Embarque en» por la hora de llegada.)
   SOLO cuando un vuelo REAL ya ha aterrizado (hora de llegada pasada, no cancelado):
   - Inicio: la tarjeta cambia Puerta/Salida/Embarque/Terminal por Cinta de equipaje/Llegada/Terminal/Hora local.
   - Mapa (tarjeta de arriba y vista a pantalla completa): la cinta de equipaje y la llegada en lugar de
     la puerta y el «Embarque en», más una tarjeta «Ya estás en…» con qué hacer al llegar.
   - Modo sencillo: lo mismo, con frases.
   Los vuelos de demostración y los que aún no han aterrizado se ven exactamente igual que antes.
   No modifica las demás capas: envuelve renderHome, drawMapa, drawImm, loadFlight y go, y repinta
   cada 30 s por si el vuelo aterriza con la app abierta. Quitar su <script> y su <link> lo deja como estaba. */
(function () {
  'use strict';
  if (window.__tbLlegada) return; window.__tbLlegada = true;
  const d = document, q = (s, r) => (r || d).querySelector(s);
  const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const vuelo = () => { try { return typeof curF === 'function' ? curF() : null; } catch (e) { return null; } };
  const codigo = () => { try { return typeof curCode !== 'undefined' ? curCode : ''; } catch (e) { return ''; } };
  /* Aterrizado = vuelo real, no cancelado/desviado y con la hora de llegada ya pasada (o la API dice «landed») */
  function aterrizado(f) {
    const r = f && f.real; if (!r || r.cancelado || r.st === 'diverted' || r.st === 'incident') return false;
    return (r.arrUTC && Date.now() >= r.arrUTC) || /^aterrizado/i.test(f.status || '');
  }
  const ciudad = f => String(f.to || '').replace(/\s*\([A-Z]{3}\)\s*$/, '');
  const hora = (ts, tz) => { try { return new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: tz || undefined }); } catch (e) { return ''; } };
  const datos = f => {
    const r = f.real, tz = r.tzLlegada || '';
    const mio = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })();
    return {
      cinta: r.cinta || '', terminal: r.llegadaTerminal || '', puerta: r.puertaLlegada || '',
      llego: r.arrUTC ? hora(r.arrUTC, tz) : (f.arr || ''),
      local: tz ? hora(Date.now(), tz) : '', otraHora: !!(tz && mio && tz !== mio && hora(Date.now(), tz) !== hora(Date.now(), mio))
    };
  };
  /* Fichas del panel de salidas, como las de wow.js (el texto real queda para el lector de pantalla) */
  const fichas = t => (t ? `<span class="sr">${h(t)}</span>` : '') + '<span class="flaps" aria-hidden="true">'
    + [...String(t)].map(c => c === ':' ? '<span class="flap flap--sep">:</span>' : `<span class="flap"><span class="ch">${c === ' ' ? '&nbsp;' : h(c)}</span><i></i></span>`).join('') + '</span>';

  const PASOS = (f, x) => [
    ['🧳', x.cinta ? `Sigue los carteles de «Recogida de equipajes» (<i lang="en">Baggage claim</i>) hasta la <b>cinta ${h(x.cinta)}</b>.`
      : 'Sigue los carteles de «Recogida de equipajes» (<i lang="en">Baggage claim</i>). Tu cinta aparecerá en las pantallas de la sala.'],
    ['🛂', 'Si vienes de fuera del espacio Schengen, antes de las cintas pasarás el control de pasaportes: tenlo a mano.'],
    ['❓', 'Si tu maleta no sale o llega dañada, ve al mostrador de equipajes de tu aerolínea <b>antes de salir</b> de la sala y pide el parte (PIR).'],
    ['📱', 'Quita el modo avión y avisa a tu familia de que ya has llegado.']
  ];

  /* ---------- Inicio ---------- */
  function inicio(f, x) {
    const box = q('#nextF'); if (!box) return;
    const dl = q('.bp-main > .bp-data:not(.bp-data--sub)', box); if (!dl) return;
    const cuarto = x.otraHora ? ['Hora local', x.local] : ['Puerta de llegada', x.puerta || '–'];
    const html = `<dt>Cinta de equipaje</dt><dd data-ll-flap>${fichas(x.cinta)}</dd><dt>Llegada</dt><dd data-ll-flap>${fichas(x.llego)}</dd>`
      + `<dt>Terminal</dt><dd>${h(x.terminal || '–')}</dd><dt>${cuarto[0]}</dt><dd>${h(cuarto[1])}</dd>`;
    if (dl.dataset.ll !== html) { dl.innerHTML = html; dl.dataset.ll = html; }
    const t = q('#bpHome', box); if (t && !t.dataset.ll) { t.innerHTML = `Ya estás en ${h(ciudad(f))} <strong>${h(codigo())}</strong>`; t.dataset.ll = '1'; }
    const b = q('.bp-stub [data-go=mapa]', box); if (b && b.textContent !== 'Qué hacer al llegar') b.textContent = 'Qué hacer al llegar';
  }

  /* ---------- Mapa ---------- */
  function mapa(f, x) {
    const info = q('#info'); if (!info) return;
    const html = `<div data-llm><small>Cinta de equipaje</small><b class="${x.cinta ? '' : 'll-na'}">${x.cinta ? h(x.cinta) : 'Aún sin asignar'}</b></div>`
      + `<div><small>Llegaste a las</small><b>${h(x.llego || '–')}</b></div>`
      + `<div><small>Terminal de llegada</small><b>${h(x.terminal || '–')}</b></div>`
      + (x.otraHora ? `<div><small>Hora en ${h(ciudad(f))}</small><b>${h(x.local)}</b></div>` : `<div><small>Puerta de llegada</small><b>${h(x.puerta || '–')}</b></div>`);
    if (info.dataset.ll !== html || !q('[data-llm]', info)) { info.innerHTML = html; info.dataset.ll = html; }
    info.classList.add('ll-info');
    /* Tarjeta «Ya estás en…» con los pasos al llegar */
    let c = q('#llCard');
    if (!c) { c = d.createElement('section'); c.id = 'llCard'; c.className = 'll-card'; c.setAttribute('aria-labelledby', 'llT'); }
    if (c.nextElementSibling !== info && info.parentNode) info.after(c);
    const body = `<h3 id="llT">Ya estás en ${h(ciudad(f))}</h3><p class="muted sm">Tu vuelo ${h(codigo())} aterrizó a las ${h(x.llego)}. Esto es lo que te queda:</p>`
      + `<ul class="ll-pasos">${PASOS(f, x).map(([i, t]) => `<li><span aria-hidden="true">${i}</span><span>${t}</span></li>`).join('')}</ul>`;
    if (c.dataset.ll !== body) { c.innerHTML = body; c.dataset.ll = body; }
    c.hidden = false;
    /* Cartel del final del recorrido (capa mapa.js): ya no hay embarque */
    const sp = q('.mp-sign.mp-done .mp-st span'); if (sp && sp.textContent !== 'Tu vuelo ya ha aterrizado') sp.textContent = 'Tu vuelo ya ha aterrizado';
    /* Vista a pantalla completa */
    const g = q('#igate');
    if (g) {
      const gh = `<span class="gl" data-llm>🧳 Tu cinta de equipaje</span><b>${x.cinta ? h(x.cinta) : '–'}</b><span>${x.cinta ? `Llegaste a las ${h(x.llego)}` : 'Aún sin asignar: mira las pantallas'}</span>`;
      if (g.dataset.ll !== gh || !q('[data-llm]', g)) { g.innerHTML = gh; g.dataset.ll = gh; }
    }
    /* Modo sencillo */
    const sm = q('#sM1');
    if (sm) {
      const t = x.cinta ? `Recoge tu maleta en la cinta ${x.cinta}` : 'Tu cinta de equipaje aún no está asignada';
      if (sm.textContent !== t) {
        sm.textContent = t;
        const p = sm.nextElementSibling;
        if (p && p.tagName === 'P') p.textContent = x.cinta ? `Tu vuelo ya ha aterrizado${x.terminal ? ` en la terminal ${x.terminal}` : ''}.` : 'Tu vuelo ya ha aterrizado. Mira las pantallas de la sala de llegadas.';
      }
    }
  }
  function limpiar() {
    const c = q('#llCard'); if (c) c.hidden = true;
    const i = q('#info'); if (i) { i.classList.remove('ll-info'); delete i.dataset.ll; }
    const g = q('#igate'); if (g) delete g.dataset.ll;
  }

  /* ---------- Modo sencillo: «Seguir mi viaje» ---------- */
  function sencillo(x) {
    const box = q('#sViaje'); if (!box) return;
    box.querySelectorAll('.s-filas > div').forEach(r => {
      const dt = q('dt', r), dd = q('dd', r); if (!dt || !dd) return;
      if (dt.textContent === 'Puerta') { dt.textContent = 'Cinta de equipaje'; dd.textContent = x.cinta || 'Aún sin asignar'; }
      else if (dt.textContent === 'Embarque') { dt.textContent = 'Llegaste a las'; dd.textContent = x.llego || '–'; }
    });
  }

  /* ---------- En vuelo: el embarque ya pasó → en el Mapa, la hora de llegada en vez de «Embarque en» ---------- */
  function volando(f) {
    const r = f && f.real; if (!r || r.cancelado || !r.depUTC) return false;
    return Date.now() >= r.depUTC && !aterrizado(f);
  }
  function mapaVolando(f) {
    const r = f.real, llega = r.arrUTC ? hora(r.arrUTC, r.tzLlegada || '') : (f.arr || '');
    const cdx = q('#info #cd');
    if (cdx && cdx.parentNode) cdx.parentNode.innerHTML = `<small>Llega a las</small><b>${h(llega || '–')}</b>`;
    /* Distancia y tiempo andando ya no pintan nada en el aire: «Relájate» y un acceso a los tips (mismo tamaño) */
    const info = q('#info'), ds = info ? info.children : [];
    if (ds[2] && !q('[data-llv]', ds[2])) ds[2].innerHTML = '<small data-llv>Ahora</small><b>Relájate</b>';
    if (ds[3] && !q('[data-llv]', ds[3])) ds[3].innerHTML = '<small data-llv>Mientras vuelas</small><b><button type="button" class="ll-lnk" data-ll-tips>Ver tips</button></b>';
    const g = q('#igate');
    if (g && !q('[data-llv]', g)) { const sp = g.lastElementChild; if (sp && sp.tagName === 'SPAN') { sp.textContent = `✈ En vuelo · llega a las ${llega || '–'}`; sp.setAttribute('data-llv', ''); } }
    const sp = q('.mp-sign.mp-done .mp-st span'); if (sp && sp.textContent !== 'Tu vuelo ya ha despegado') sp.textContent = 'Tu vuelo ya ha despegado';
  }

  /* «Ver tips»: abre la Guía y baja hasta «Tips de TravelBuddy» */
  d.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-ll-tips]'); if (!b) return;
    if (typeof go === 'function') go('guia');
    setTimeout(() => {
      const c = q('#tChips'), t = c && c.previousElementSibling && c.previousElementSibling.previousElementSibling;
      const dest = t && t.tagName === 'H3' ? t : c; if (!dest) return;
      dest.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      if (dest.tagName === 'H3') { dest.tabIndex = -1; dest.focus({ preventScroll: true }); }
    }, 60);
  });

  let antes = null;
  function aplicar() {
    const f = vuelo(), si = aterrizado(f);
    try {
      if (si) { const x = datos(f); inicio(f, x); mapa(f, x); sencillo(x); }
      else { limpiar(); if (volando(f)) mapaVolando(f); }
    } catch (e) { console.error('[llegada]', e); }
    return si;
  }
  const wrap = name => {
    const o = window[name]; if (typeof o !== 'function') return;
    window[name] = function () { const r = o.apply(this, arguments); aplicar(); return r; };
  };
  ['renderHome', 'drawMapa', 'drawImm', 'loadFlight', 'go', 'clearFlight'].forEach(wrap);

  /* Si aterriza con la app abierta: se repinta Inicio o el Mapa (lo que esté a la vista) */
  setInterval(() => {
    const f = vuelo(), si = aterrizado(f) ? 'a' : volando(f) ? 'v' : '';
    if (antes !== null && si !== antes) {
      try {
        const vis = p => { const s = q(`[data-page=${p}]`); return s && !s.hidden; };
        if (vis('home') && typeof renderHome === 'function') renderHome();
        if (vis('mapa') && typeof drawMapa === 'function') drawMapa();
      } catch (e) {}
    }
    if (si === 'a') aplicar();                             /* la hora local va cambiando */
    antes = si;
  }, 30000);
  const estado = () => { const f = vuelo(); return aterrizado(f) ? 'a' : volando(f) ? 'v' : ''; };
  d.addEventListener('DOMContentLoaded', () => { aplicar(); antes = estado(); });
  aplicar(); antes = estado();
})();

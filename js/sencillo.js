/* =====================================================================
   TravelBuddy · capa «sencillo» (tarea 21). Se carga la ÚLTIMA, después de
   main.js, wow.js y wow2.js. Va con css/sencillo.css.
   Idea: en modo sencillo no se agranda lo de siempre: se enseña MENOS.
   - Cada pantalla tiene un bloque propio en lectura fácil (clase .s-only),
     pintado aquí con los MISMOS datos globales de main.js (user, curCode,
     stage, wi, FLIGHTS, GL, WP…). Solo los LEE.
   - Los bloques decorados de main/wow/wow2 NO se reescriben: se ocultan con
     CSS en sencillo y siguen vivos debajo. Así, al volver a normal, no hay
     nada que restaurar: se ven exactamente como en la tarea 17.
   - Las acciones pasan por la lógica de siempre: setWp(), go(), ask(),
     clearFlight(), y las casillas de la lista hacen clic en la casilla
     original de #gCheck (data-k), que es la que guarda.
   - Envuelve funciones globales de main.js (go, renderHome, renderGuia,
     drawMapa, drawTimeline, loadFlight, clearFlight, restoreFlight,
     paintTitle, openTut, answer, drawItin). En modo normal/avanzado las
     envolturas solo llaman a la original.
   - Cambio de modo en caliente: escucha el atributo data-acc de <html>.
   Quitar el <script> de este archivo y el <link> de css/sencillo.css
   devuelve la app a la tarea 17.
   ===================================================================== */
(function () {
  'use strict';
  /* Si este archivo se cargara dos veces, no se envuelve otra vez (cada pantalla se pintaría dos veces) */
  if (window.tbSencillo) return;
  window.tbSencillo = true;
  const d = document, root = d.documentElement;
  const q = (s, r = d) => r.querySelector(s), qa = (s, r = d) => [...r.querySelectorAll(s)];
  const S = () => root.dataset.acc === 'sencillo';
  const h = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const U = () => (typeof user !== 'undefined' && user) || null;
  const has = () => { const u = U(); return !!(u && u.flight && FLIGHTS[u.flight]); };
  const F = () => (typeof curF === 'function' ? curF() : FLIGHTS.TB1234);

  /* ---------- Lectura fácil: fechas, horas, lugares ---------- */
  const city = s => String(s).replace(/\s*\(.*$/, '');                        // 'París (CDG)' -> 'París'
  const term = t => 'terminal ' + String(t).replace(/^T/i, '');               // 'T4' -> 'terminal 4'
  const toMin = hm => { const [a, b] = hm.split(':').map(Number); return a * 60 + b; };
  const hm = m => { m = (m + 1440) % 1440; return (m / 60 | 0) + ':' + String(m % 60).padStart(2, '0'); };
  const part = m => { const H = ((m + 1440) % 1440) / 60 | 0; return H < 6 ? 'de la madrugada' : H < 12 ? 'de la mañana' : H < 14 ? 'del mediodía' : H < 21 ? 'de la tarde' : 'de la noche'; };
  const hora = m => `${hm(m)} ${part(m)}`;                                    // 615 -> '10:15 de la mañana'
  const durTxt = s => String(s).replace(/(\d),5 h$/, '$1 horas y media').replace(/^1 h$/, '1 hora').replace(/ h$/, ' horas').replace(/ min$/, ' minutos');
  /* Hora de salida ya calculada (no obliga a sumar un retraso) */
  function salida(f) {
    const r = /retraso de (\d+)/i.exec(f.status), late = r ? +r[1] : 0;
    return { late, dep: toMin(f.dep) + late, ok: /^en hora/i.test(f.status) };
  }
  function frases(f) {
    const s = salida(f), c = city(f.to);
    /* Vuelo real que ya ha salido, ha llegado o está cancelado */
    if (/^en vuelo/i.test(f.status)) return [`Tu vuelo a ${c} ya ha salido.`, 'Ahora está volando.'];
    if (/^aterrizado/i.test(f.status)) return [`Tu vuelo a ${c} ya ha llegado.`, 'Ha aterrizado.'];
    if (/^cancelado/i.test(f.status)) return [`Tu vuelo a ${c} está cancelado.`, 'Habla con tu aerolínea.'];
    return s.late
      ? [`Tu vuelo a ${c} sale más tarde.`, `Ahora sale a las ${hora(s.dep)}.`]
      : [`Tu vuelo a ${c} sale a las ${hora(s.dep)}.`, s.ok ? 'El vuelo va a su hora.' : `Estado del vuelo: ${f.status}.`];
  }

  /* Textos de la lista «Antes de salir» en lectura fácil (mismo orden que GL de main.js) */
  const GRUPO = { 'Documentación': 'Tus documentos', 'Equipaje': 'Tu maleta', 'Digital': 'Tu móvil' };
  const ITEM = ['Lleva tu DNI o tu pasaporte. Mira que no esté caducado.', 'Mira qué papeles pide el país al que vas.', 'Te conviene un seguro de viaje.',
    'Pesa tu maleta. Mira que no pese más de lo permitido.', 'Pon los líquidos en botes de 100 mililitros o menos. Mételos en una bolsa transparente.',
    'Lleva las baterías y el cargador portátil en la maleta de mano.', 'Guarda tu tarjeta de embarque en el móvil o en papel.', 'Avisa a tu familia: puede seguir tu viaje en Mi viaje.'];
  /* Lo que hay que tener a mano en cada punto del Mapa (mismo orden que WP), una frase por línea */
  const DOC = [['Ten a mano tu DNI o tu pasaporte.', 'Ten a mano tu tarjeta de embarque.'],
    ['Para dejar tu maleta, enseña tu DNI o tu pasaporte.', 'Mira cuánto puede pesar tu maleta.'],
    ['Ten a mano tu tarjeta de embarque y tu DNI.', 'Saca la bolsa de líquidos.', 'Saca el ordenador portátil de la mochila.'],
    ['Ya has pasado el control.', 'Aquí hay baños, comida y tiendas.'],
    ['Esta es tu puerta.', 'Ten a mano tu tarjeta de embarque.']];
  const FASE = ['Ya está en el aeropuerto. Está dejando la maleta.', 'Está pasando el control de seguridad.', 'Está subiendo al avión.', 'Está volando. Todo va bien.', 'Ha llegado. Todo ha ido bien.'];

  /* ---------- Piezas que se añaden una vez (ocultas fuera de sencillo) ---------- */
  const el = (tag, attrs, html) => { const e = d.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (html != null) e.innerHTML = html; return e; };
  const after = (ref, node) => ref && ref.after(node);
  const MORE_ICO = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>';
  const CUBE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2 3 7v10l9 5 9-5V7l-9-5zm0 2.3L18.7 8 12 11.7 5.3 8 12 4.3zM5 9.7l6 3.3v6.6l-6-3.3V9.7zm8 9.9V13l6-3.3v6.6l-6 3.3z"/></svg>';
  /* Tarea 24: botón grande para ver el aeropuerto en 3D (Inicio, Mapa y «Más») */
  const btn3d = (txt, cls) => `<button type="button" class="btn ${cls || 'outline'} s-3d" data-vista="3d">${CUBE}<span>${txt || 'Ver el aeropuerto en 3D'}</span></button>`;
  const toggle = (id, ctl, txt) => `<button type="button" class="btn outline s-more" id="${id}" aria-expanded="false" aria-controls="${ctl}" data-more="${txt}">Ver más: ${txt}</button>`;

  function build() {
    if (q('#sHome')) return;
    /* Cabecera: botón de Configuración con texto y aviso del modo */
    const cfg = q('#cfgBtn'); if (cfg) cfg.append(el('span', { class: 's-only s-lbl' }, 'Configuración'));
    after(q('#hola'), el('p', { class: 's-only s-modo' }, 'Estás en el modo sencillo. Para ver la app completa, ve a Configuración.'));
    /* Menú: «Más» reúne Social, Perfil y Configuración */
    const nav = q('.side nav');
    if (nav) { const b = el('button', { type: 'button', class: 's-only', 'data-go': 'mas' }, `<span class="nv">${MORE_ICO}</span><span class="nl">Más</span>`); b.onclick = () => go('mas'); nav.append(b); }
    /* Página «Más» */
    const cfgSec = q('[data-page=config]');
    const mas = el('section', { 'data-page': 'mas', hidden: '' }, `<p class="s-lead">Aquí tienes el resto de la app.</p>
      <ul class="s-menu">
        <li><button type="button" class="s-opt" data-vista="3d">${CUBE}<span><b>Ver el aeropuerto en 3D</b><small>Mira el aeropuerto por dentro, como si caminaras.</small></span></button></li>
        <li><button type="button" class="s-opt" data-go="social"><svg class="ic" aria-hidden="true"><use href="#i-groups"/></svg><span><b>Social</b><small>Preguntas y respuestas de otros viajeros.</small></span></button></li>
        <li><button type="button" class="s-opt" data-go="perfil"><svg class="ic" aria-hidden="true"><use href="#i-person"/></svg><span><b>Perfil</b><small>Tus datos, tus países y tus logros. Aquí cierras la sesión.</small></span></button></li>
        <li><button type="button" class="s-opt" data-go="config"><svg class="ic" aria-hidden="true"><use href="#i-settings"/></svg><span><b>Configuración</b><small>Cambia el modo, el color de la pantalla y Buddy.</small></span></button></li>
        <li><button type="button" class="s-opt" data-s="tut"><svg class="ic" aria-hidden="true"><use href="#i-explore"/></svg><span><b>Ver el tutorial</b><small>Te explica la app paso a paso.</small></span></button></li>
      </ul>`);
    after(cfgSec, mas);
    q('[data-s=tut]', mas).onclick = () => openTut();
    /* Inicio */
    after(q('[data-page=home] .hint'), el('div', { id: 'sHome', class: 's-only' }));
    /* Mi viaje: pasos del buscador, resumen, seguimiento y «Ver más» */
    const fs = q('#flightSearch h3');
    after(fs, el('ol', { class: 's-only s-pasos' }, '<li><b>Paso 1 de 2.</b> Escribe el número de tu vuelo. Lo ves en tu billete. Por ejemplo: TB1234.</li><li><b>Paso 2 de 2.</b> Pulsa el botón <b>Buscar</b>.</li>'));
    const form = q('#flightForm'); if (form) form.before(el('label', { for: 'flightNo', class: 's-only s-lab' }, 'Número de tu vuelo'));
    const fo = q('#flightOut');
    if (fo) {
      const tl = q('#timeline'); if (tl) tl.closest('.panel').classList.add('s-x');   // el seguimiento original: lo sustituye #sTrack
      after(q(':scope > article.panel', fo), el('div', { id: 'sViaje', class: 's-only', 'aria-live': 'off' }));
      const c2 = q(':scope > .cards2', fo); if (c2) c2.before(el('div', { class: 's-only s-morew' }, toggle('sMasViaje', 'sItin', 'tu plan de visitas')));
      const it = q('#itin'); if (it) { const p = it.closest('.panel'); p.id = p.id || 'sItin'; p.classList.add('s-vm'); }
      after(q('#sViaje'), el('p', { class: 'sr s-only', id: 'sFaseLive', 'aria-live': 'polite' }));
    }
    /* Mapa: resumen y camino; el plano 3D y el buscador van en «Ver más» */
    after(q('[data-page=mapa] .hint'), el('div', { id: 'sMapa', class: 's-only' }));
    const seg = q('[data-page=mapa] .seg'); if (seg) seg.before(el('div', { class: 's-only s-morew' }, toggle('sMasMapa', 'v2d', 'buscar en el aeropuerto')));
    /* Guía: lista guiada; aeropuerto, hotel, ciudad y consejos en «Ver más» */
    const gc = q('#gCheck'); if (gc) gc.parentNode.classList.add('s-x');           // lista y aeropuerto originales: los sustituyen #sGuia y #sGuiaMas
    const gr = q('#gReq'); if (gr) gr.parentNode.classList.add('s-vm');            // reglamentos: en «Ver más»
    const gh = q('[data-page=guia] .hint');
    after(gh, el('div', { id: 'sGuia', class: 's-only' }));
    after(q('#sGuia'), el('div', { class: 's-only s-morew' }, toggle('sMasGuia', 'sGuiaMas', 'aeropuerto, hotel, ciudad y consejos')));
    after(q('#sMasGuia').parentNode, el('div', { id: 'sGuiaMas', class: 's-only' }));
    /* Social: el formulario se abre con un botón */
    const foro = q('[data-sp=foro]');
    if (foro) { foro.prepend(el('div', { class: 's-only' }, '<p class="s-lead">Aquí lees las preguntas de otros viajeros. También puedes hacer tu pregunta.</p>'
      + '<button type="button" class="btn s-main" id="sAsk" aria-expanded="false" aria-controls="postForm">Escribir una pregunta</button>')); }
    /* Perfil: lo principal arriba; título, mapa y logros en «Ver más» */
    after(q('[data-page=perfil] .hint'), el('p', { class: 's-only s-lead' }, 'Aquí ves tus datos. Aquí también cierras la sesión.'));
    ['#world3', '#myPosts'].forEach(s => { const n = q(s); if (n) n.closest('article').classList.add('s-vm'); });   // en «Ver más»
    const lo = q('#logout'); if (lo) lo.closest('article').classList.add('s-acts');
    after(q('[data-page=perfil] .prof'), el('div', { class: 's-only s-morew' }, toggle('sMasPerfil', 'rankCard', 'tu título, tus países y tus logros')));
    /* Configuración */
    after(q('[data-page=config] .hint'), el('p', { class: 's-only s-lead' }, 'Aquí eliges cómo ves la app. Para ver la app completa, elige <b>Modo normal</b>.'));
    /* Buddy: 4 preguntas con palabras comunes */
    const cc = q('#cchips');
    if (cc) after(cc, el('div', { class: 's-only s-chips', id: 'sChips' }, ['¿Cuál es mi puerta?', '¿Qué líquidos puedo llevar?', '¿Puedo llevar un cargador portátil?', '¿Qué ver en mi destino?']
      .map(t => `<button type="button" class="fcb">${t}</button>`).join('')));
    const sc = q('#sChips'); if (sc) sc.onclick = e => { const b = e.target.closest('button'); if (b) ask(b.textContent); };

    /* «Ver más»: abre y cierra con texto que dice lo que hace */
    d.addEventListener('click', e => {
      const b = e.target.closest('.s-more'); if (!b) return;
      const open = b.getAttribute('aria-expanded') !== 'true', sec = b.closest('[data-page]');
      b.setAttribute('aria-expanded', open); b.textContent = (open ? 'Ver menos: ' : 'Ver más: ') + b.dataset.more;
      if (sec) sec.classList.toggle('s-open', open);
    });
    /* Botones 3D / 2D (Inicio, Mapa, «Más») */
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-vista]'); if (!b || !S()) return;
      b.dataset.vista === '3d' ? open3d() : close3d();
    });
    /* Vista 📱 en PC: botón fuera del marco del teléfono para volver a la vista de PC (para presentar) */
    const pc = el('button', { type: 'button', class: 's-only s-pcbtn', id: 'sPcBtn' }, '🖥 Volver a la vista de PC');
    pc.onclick = () => { const v = q('#viewBtn'); if (v) v.click(); };
    d.body.append(pc);
    q('#sAsk').onclick = e => {
      const sec = q('[data-page=social]'), open = !sec.classList.contains('s-ask');
      sec.classList.toggle('s-ask', open); e.currentTarget.setAttribute('aria-expanded', open);
      e.currentTarget.textContent = open ? 'Cerrar la pregunta' : 'Escribir una pregunta';
      if (open) q('#pT').focus();
    };
    /* Interacciones de los bloques propios */
    q('#sMapa').onclick = e => {
      const b = e.target.closest('[data-s],[data-i]'); if (!b) return;
      if (b.dataset.i !== undefined) setWp(+b.dataset.i); else if (b.dataset.s === 'next') setWp(wi + 1); else if (b.dataset.s === 'prev') setWp(wi - 1);
    };
    q('#sGuia').onchange = e => {
      const k = e.target.dataset.sk; if (k === undefined) return;
      const o = q(`#gCheck input[data-k="${k}"]`);
      if (o) o.click(); else paintGuia();                           // la casilla original guarda (main.js)
    };
    q('#sGuia').addEventListener('submit', e => { e.preventDefault(); ckSubmit(e.target, () => q('#sGuia .ck-in')); });
    q('#sGuia').onclick = e => {
      const del = e.target.closest('[data-del]');
      if (del) return ckDel(del.dataset.del, id => (id && q(`#sGuia input[data-sk="${id}"]`)) || q('#sGuia .ck-in'));
      const b = e.target.closest('[data-g]'); if (!b) return;
      grp = +b.dataset.g; paintGuia(); const t = q('#sGuia legend'); if (t) { t.tabIndex = -1; t.focus(); }
    };
  }

  /* ---------- Vista 3D: siempre a mano ---------- */
  const is3d = () => { const v = q('#v3d'); return !!(v && !v.hidden); };
  function open3d() {
    if (typeof curPage !== 'undefined' && curPage !== 'mapa') go('mapa');
    if (typeof showView === 'function') showView(false);
    const v = q('#v3d'), vp = q('#vp');
    if (v) v.scrollIntoView({ block: 'start' });
    if (vp) vp.focus({ preventScroll: true });
  }
  function close3d() {
    if (typeof showView === 'function') showView(true);
    const b = q('#sMapa [data-vista]'); if (b) b.focus({ preventScroll: true });
  }

  /* ---------- Pintado de cada pantalla (solo en sencillo) ---------- */
  function paintHome() {
    const box = q('#sHome'); if (!box || !S() || !U()) return;
    if (!has()) {
      box.innerHTML = `<section class="s-card" aria-labelledby="sH1"><h2 id="sH1">Todavía no tienes un vuelo</h2>
        <p>Escribe el número de tu vuelo.</p><p>Así ves a qué hora sale y cuál es tu puerta.</p>
        <div class="s-acc"><button type="button" class="btn s-main" data-go="viaje">Escribir mi vuelo</button>${btn3d()}</div></section>${otras()}`;
      return;
    }
    const f = FLIGHTS[U().flight], [a, b] = frases(f);
    box.innerHTML = `<section class="s-card" aria-labelledby="sH1"><h2 id="sH1">Tu vuelo</h2>
      <p class="s-big">${h(a)}</p><p>${h(b)}</p>
      <dl class="s-datos"><div><dt>Terminal</dt><dd>${h(String(f.terminal).replace(/^T/i, ''))}</dd></div><div><dt>Puerta</dt><dd>${h(f.gate)}</dd></div></dl>
      <div class="s-acc"><button type="button" class="btn s-main" data-go="mapa">Ir a mi puerta</button>${btn3d()}</div></section>${otras()}`;
  }
  /* Inicio: otras cosas útiles, con texto (antes solo se llegaba por el menú o por «Más») */
  const otras = () => `<h2 class="s-h2" id="sH2">Otras cosas que puedes hacer</h2>
      <ul class="s-menu" aria-labelledby="sH2">
        <li><button type="button" class="s-opt" data-go="guia"><svg class="ic" aria-hidden="true"><use href="#i-pin"/></svg><span><b>Preparar mi viaje</b><small>La lista de cosas para llevar.</small></span></button></li>
        <li><button type="button" class="s-opt" data-go="viaje"><svg class="ic" aria-hidden="true"><use href="#i-flight"/></svg><span><b>Seguir mi viaje</b><small>Dónde está tu vuelo y el mensaje para tu familia.</small></span></button></li>
        <li><button type="button" class="s-opt" data-go="social"><svg class="ic" aria-hidden="true"><use href="#i-groups"/></svg><span><b>Preguntas de otros viajeros</b><small>Lee sus consejos o haz tu pregunta.</small></span></button></li>
      </ul>`;

  function paintViaje() {
    const box = q('#sViaje'); if (!box || !S() || !U()) return;
    if (!has()) { box.innerHTML = ''; return; }
    const f = F(), code = typeof curCode !== 'undefined' ? curCode : U().flight, s = salida(f), [a, b] = frases(f);
    box.innerHTML = `<section class="s-card" aria-labelledby="sV1"><h2 id="sV1">Tu vuelo ${h(code)}</h2>
      <p class="s-big">${h(a)}</p><p>${h(b)}</p>
      <dl class="s-filas">
        <div><dt>Sale de</dt><dd>${h(city(f.from))}</dd></div>
        <div><dt>Llega a</dt><dd>${h(city(f.to))}, a las ${h(hora(toMin(f.arr) + s.late))}</dd></div>
        <div><dt>Terminal</dt><dd>${h(String(f.terminal).replace(/^T/i, ''))}</dd></div>
        <div><dt>Puerta</dt><dd>${h(f.gate)}</dd></div>
        <div><dt>Embarque</dt><dd>Empieza a las ${h(hora(s.dep - 40))}</dd></div>
      </dl></section>
      <section class="s-card" aria-labelledby="sV2" id="sTrack"></section>`;
    paintTrack();
  }
  let lastFase = null;
  function paintTrack() {
    const box = q('#sTrack'); if (!box || !S() || typeof stage !== 'number') return;
    const st = stage;
    box.innerHTML = `<h2 id="sV2">Dónde está tu viaje ahora</h2>
      <p class="s-big">Ahora: ${h(STAGES[st])}.</p>
      <ol class="s-fases">${STAGES.map((x, i) => `<li class="${i < st ? 'hecho' : i === st ? 'ahora' : ''}"${i === st ? ' aria-current="step"' : ''}><span>${h(x)}</span><b>${i < st ? '✓ Hecho' : i === st ? 'Ahora' : 'Falta'}</b></li>`).join('')}</ol>
      <p class="s-fam"><b>Mensaje para tu familia:</b> ${h(FASE[st] || '')}</p>`;
    const live = q('#sFaseLive');
    if (live && lastFase !== null && lastFase !== st) live.textContent = `Tu viaje ahora: ${STAGES[st]}.`;
    lastFase = st;
  }

  function paintMapa() {
    const box = q('#sMapa'); if (!box || !S() || !U() || typeof wi !== 'number') return;
    const a = d.activeElement, keep = a && box.contains(a) ? (a.dataset.s ? `[data-s="${a.dataset.s}"]` : a.dataset.i !== undefined ? `[data-i="${a.dataset.i}"]` : a.dataset.vista ? '[data-vista]' : null) : null;
    const f = F(), last = WP.length - 1, dist = WP[last].m - WP[wi].m, min = Math.ceil(dist / 80), nx = wi < last ? wn(wi + 1) : null;
    const top = has()
      ? `<h2 id="sM1">${f.gate ? `Tu puerta es la ${h(f.gate)}` : 'Tu puerta aún no está asignada'}</h2><p>Está en la ${h(term(f.terminal))}.</p>`
      : `<h2 id="sM1">Aeropuerto de prueba</h2><p>Escribe tu vuelo en <b>Mi viaje</b>. Así ves tu puerta de verdad.</p>`;
    box.innerHTML = `<section class="s-card" aria-labelledby="sM1">${top}
      <p class="s-big">Ahora estás en: ${h(wn(wi))}.</p>
      <ul class="s-doc">${(DOC[wi] || [WP[wi].doc]).map(x => `<li>${h(x)}</li>`).join('')}</ul>
      <p>${nx ? `Siguiente paso: <b>${h(nx)}</b>.` : '<b>Has llegado a tu puerta.</b>'} ${dist ? `Te quedan unos ${min} minutos andando hasta tu puerta.` : ''}</p>
      <div class="s-acc">${nx ? `<button type="button" class="btn s-main" data-s="next">Siguiente: ${h(nx)}</button>` : ''}${wi ? `<button type="button" class="btn outline" data-s="prev">Volver al paso anterior</button>` : ''}</div></section>
      <section class="s-card s-3dcard" aria-labelledby="sM3"><h2 id="sM3">${is3d() ? 'Estás viendo el aeropuerto en 3D' : 'El aeropuerto en 3D'}</h2>
        <p>${is3d() ? 'Para avanzar, pulsa «Avanzar». Para volver al plano, pulsa el botón.' : 'Mira el aeropuerto por dentro, como si caminaras.'}</p>
        <div class="s-acc">${is3d() ? '<button type="button" class="btn outline s-3d" data-vista="2d"><span>Volver al plano 2D</span></button>' : btn3d()}</div></section>
      <h2 class="s-h2">Tu camino hasta la puerta</h2>
      <ol class="s-camino">${WP.map((w, i) => `<li><button type="button" data-i="${i}"${i === wi ? ' aria-current="step"' : ''}><span>${i + 1}. ${h(wn(i))}</span>${i === wi ? '<b>Estás aquí</b>' : i < wi ? '<small>Hecho</small>' : ''}</button></li>`).join('')}</ol>
      <h2 class="s-h2">${is3d() ? 'El aeropuerto en 3D' : 'Plano del aeropuerto'}</h2>`;
    if (keep) { const n = q(keep, box) || q('[data-s=prev]', box) || q('#sM1', box); if (n) { if (n.id === 'sM1') n.tabIndex = -1; n.focus({ preventScroll: true }); } }
  }

  let grp = 0;
  /* Tarea 25: último paso «Tus cosas» con los elementos propios (user.customChecks); k = id 'c…', on = done */
  const groups = () => { let n = 0; const u = U(), G = GL.map(([g, , its]) => ({ g, items: its.map(t => ({ k: n++, t, on: u.checked.includes(n - 1) })) }));
    G.push({ g: 'Tus cosas', own: true, items: (u.customChecks || []).map(x => ({ k: x.id, t: x.text, on: !!x.done })) }); return G; };
  const firstOpen = () => { const G = groups(), i = G.findIndex(x => x.items.some(it => !it.on)); return i < 0 ? G.length - 1 : i; };
  function paintGuia(focusK) {
    const box = q('#sGuia'); if (!box || !S() || !U()) return;
    const u = U(), G = groups(), tot = G.reduce((n, x) => n + x.items.length, 0), done = G.reduce((n, x) => n + x.items.filter(it => it.on).length, 0), left = tot - done;
    grp = Math.max(0, Math.min(G.length - 1, grp));
    const cur = G[grp], gd = x => x.items.filter(it => it.on).length;
    const f = F(), trip = has() ? `<p>Tu vuelo a ${h(city(f.to))} sale a las ${h(hora(salida(f).dep))}.</p>` : '<p>Todavía no has escrito tu vuelo. Puedes preparar la lista igual.</p>';
    box.innerHTML = `<section class="s-card" aria-labelledby="sG1"><h2 id="sG1">Antes de salir</h2>${trip}
      <p class="s-big">${left ? `Te ${left === 1 ? 'falta 1 cosa' : `faltan ${left} cosas`} por preparar.` : 'Ya lo tienes todo preparado.'}</p>
      <ol class="s-grupos" aria-label="Partes de la lista">${G.map((x, i) => { const n = gd(x), all = n === x.items.length; return `<li${i === grp ? ' aria-current="step"' : ''}><span>${h(GRUPO[x.g] || x.g)}</span><b>${i === grp ? 'Ahora' : x.own && !x.items.length ? 'Si quieres' : all ? '✓ Hecho' : `${n} de ${x.items.length}`}</b></li>`; }).join('')}</ol>
      <fieldset class="s-lista"><legend>Paso ${grp + 1} de ${G.length}. ${h(GRUPO[cur.g] || cur.g)}</legend>
      <p class="s-nota">${cur.own ? 'Aquí puedes apuntar otras cosas que quieras llevar. Márcalas cuando las tengas.' : 'Marca cada cosa cuando la tengas. Se guarda sola.'}</p>
      ${cur.items.map(it => `<div class="s-row"><label class="s-check${it.on ? ' on' : ''}"><input type="checkbox" data-sk="${h(it.k)}"${it.on ? ' checked' : ''}><span>${h(cur.own ? it.t : ITEM[it.k] || it.t)}</span></label>${cur.own ? `<button type="button" class="btn outline s-del ck-del" data-del="${h(it.k)}" aria-label="Quitar «${h(it.t)}»">Quitar</button>` : ''}</div>`).join('')}
      ${cur.items.length && gd(cur) === cur.items.length ? `<p class="s-ok"><b>✓ Hecho.</b> ${grp < G.length - 1 ? 'Pulsa Siguiente.' : left ? 'Te faltan cosas en otros pasos.' : 'Has terminado la lista.'}</p>` : ''}
      ${cur.own && typeof ckForm === 'function' ? ckForm('sCk', 'Escribe otra cosa que quieras llevar') : ''}</fieldset>
      <div class="s-acc">${grp < G.length - 1 ? `<button type="button" class="btn s-main" data-g="${grp + 1}">Siguiente: ${h(GRUPO[G[grp + 1].g] || G[grp + 1].g)}</button>` : ''}${grp ? `<button type="button" class="btn outline" data-g="${grp - 1}">Anterior: ${h(GRUPO[G[grp - 1].g] || G[grp - 1].g)}</button>` : ''}</div></section>`;
    if (focusK !== undefined && focusK !== null) { const i = q(`[data-sk="${focusK}"]`, box); if (i) i.focus({ preventScroll: true }); }
    paintGuiaMas();
  }
  function paintGuiaMas() {
    const box = q('#sGuiaMas'); if (!box || !S()) return;
    const f = F(), c = f.country, gate = has() ? (f.gate ? ` Tu puerta es la ${h(f.gate)}.` : ' Tu puerta aún no está asignada.') : '';
    const AIR = ['Llega al aeropuerto 2 horas antes si vuelas por Europa. Llega 3 horas antes si vas más lejos.', 'Deja tu maleta en el mostrador de tu compañía aérea.',
      'Pasa el control de seguridad. Saca los líquidos y el ordenador portátil.', 'Ve a tu puerta. Llega 40 minutos antes de la salida.' + gate];
    box.innerHTML = `<section class="s-card" aria-labelledby="sG2"><h2 id="sG2">En el aeropuerto</h2><ol class="s-num">${AIR.map(x => `<li>${x}</li>`).join('')}</ol>
      <button type="button" class="btn outline" data-go="mapa">Ver el camino en el mapa</button></section>`
      + (has() ? `<section class="s-card" aria-labelledby="sG3"><h2 id="sG3">Cómo llegar a tu hotel</h2><ul class="s-ul">${HOTEL[c].map(([, t, x]) => `<li><b>${h(t)}.</b> ${h(x)}</li>`).join('')}</ul></section>`
        + `<section class="s-card" aria-labelledby="sG4"><h2 id="sG4">Qué visitar en ${h(city(f.to))}</h2><ul class="s-ul">${ITIN[c].filter(x => x[2] === 'Sitio').slice(0, 4).map(x => `<li><b>${h(x[1])}.</b> ${h(x[4])} Tiempo de visita: ${h(durTxt(x[3]))}.</li>`).join('')}</ul></section>`
        : `<section class="s-card"><h2>Tu hotel y tu ciudad</h2><p>Escribe tu vuelo en <b>Mi viaje</b>. Así ves cómo llegar a tu hotel y qué visitar.</p></section>`);
  }

  function paintNav(p) {
    const on = S() && ['social', 'perfil', 'config', 'mas'].includes(p);
    qa('.side nav button').forEach(b => {
      const cur = S() && (b.dataset.go === p || (b.dataset.go === 'mas' && on));
      if (b.dataset.go === 'mas') b.classList.toggle('on', on);
      cur ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    });
  }
  function paintAll() {
    if (!S() || !U()) return;
    paintHome(); paintViaje(); paintMapa(); paintGuia();
  }

  /* ---------- Enganche a main.js / wow.js / wow2.js ---------- */
  const wrap = (name, fn) => {
    const o = window[name]; if (typeof o !== 'function') return;
    window[name] = function () { const r = o.apply(this, arguments); try { fn.apply(this, arguments); } catch (e) { console.error('[sencillo]', e); } return r; };
  };
  let prevPage = null;
  wrap('go', p => {
    paintNav(p);
    /* En la pantalla de Configuración sobra el botón «Configuración» de la cabecera (y en 360 px cortaba el título) */
    document.body.classList.toggle('s-en-config', p === 'config');
    if (!S()) { prevPage = p; return; }
    if (p === 'guia' && prevPage !== 'guia') { grp = firstOpen(); paintGuia(); }
    if (p === 'viaje') paintViaje();
    if (p !== prevPage) { scrollTo(0, 0); const m = q('.main'); if (m) m.scrollTop = 0; }
    prevPage = p;
  });
  wrap('renderHome', paintHome);
  wrap('renderGuia', k => paintGuia(k));
  wrap('drawMapa', paintMapa);
  wrap('showView', () => { const mp = q('[data-page=mapa]'); if (mp) mp.classList.toggle('s-3don', is3d()); const k = d.activeElement && d.activeElement.closest('#sMapa [data-vista]'); paintMapa(); if (k && !is3d()) { const b = q('#sMapa [data-vista]'); if (b) b.focus({ preventScroll: true }); } });
  wrap('drawTimeline', paintTrack);
  wrap('loadFlight', () => { paintViaje(); paintHome(); });
  wrap('clearFlight', () => { paintViaje(); paintHome(); });
  wrap('restoreFlight', () => { lastFase = null; paintViaje(); });
  /* Título de la cabecera: el nombre de la pantalla, sin emoji */
  wrap('paintTitle', () => {
    const u = U(), t = q('#hola'); if (!S() || !u || !t) return;
    const mv = d.body.classList.contains('mview');
    t.textContent = curPage === 'home' ? (mv ? 'Inicio' : `Hola, ${u.name}`) : (curPage === 'mas' ? 'Más' : TITLES[curPage] || '');
  });
  /* Itinerario (en «Ver más»): sin MAYÚSCULAS SOSTENIDAS */
  wrap('drawItin', () => { if (S()) qa('#itin .itb').forEach(b => { b.textContent = b.textContent.charAt(0) + b.textContent.slice(1).toLowerCase(); }); });

  /* Tutorial: mismos pasos que el menú sencillo, en lectura fácil */
  const TUT_S = [
    ['[data-go=home]', 'home', 'Inicio', 'Aquí ves tu vuelo: a qué hora sale, la terminal y la puerta.'],
    ['[data-go=guia]', 'guia', 'Guía', 'Aquí preparas tu viaje. Marca cada cosa de la lista cuando la tengas.'],
    ['[data-go=viaje]', 'viaje', 'Mi viaje', 'Aquí ves tu vuelo. Escribe su número. Te decimos la hora, la terminal y la puerta.'],
    ['[data-go=mapa]', 'mapa', 'Mapa', 'Aquí ves el camino hasta tu puerta, paso a paso. También puedes ver el aeropuerto en 3D.'],
    ['[data-go=mas]', 'mas', 'Más', 'Aquí está el resto de la app: las preguntas de otros viajeros, tu perfil y la configuración.'],
    ['#chatfab', 'home', 'Buddy', 'Buddy contesta tus preguntas sobre el viaje. Pulsa este botón cuando lo necesites.'],
    ['#cfgBtn', 'config', 'Configuración', 'Aquí cambias el modo. Para ver la app completa, elige Modo normal.']];
  wrap('openTut', () => {
    if (!S()) return;
    TS = TUT_S.filter(x => x[0] !== '#chatfab' || chatOn); ti = 0; drawTut();
  });

  /* Buddy: respuestas sin emojis; la de «mi puerta», en lectura fácil.
     Solo se cambia cuando main.js ha elegido su respuesta del vuelo (misma puntuación de palabras clave):
     «¿Puedo llevar líquidos en mi vuelo?» sigue respondiendo sobre líquidos. */
  const EMO = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
  const ans = window.answer;
  const kbVuelo = typeof KB !== 'undefined' ? (KB.find(x => x[0].includes('mi puerta')) || [])[1] : null;
  if (typeof ans === 'function') window.answer = function (raw) {
    let r = ans.apply(this, arguments);
    if (!S()) return r;
    if (has() && typeof kbVuelo === 'function' && r === kbVuelo(nz(raw) + ' ')) {
      const f = FLIGHTS[U().flight];
      r = frases(f).map(h).join(' ') + ` Sale de la ${h(term(f.terminal))}${f.gate ? `, puerta <b>${h(f.gate)}</b>` : ' (la puerta aún no está asignada)'}. Para ver el camino, pulsa <b>Mapa</b>.`;
    }
    return r.replace(EMO, '').replace(/\s+$/, '');
  };
  const msgs = q('#cmsgs');
  if (msgs) new MutationObserver(ms => {
    if (!S()) return;
    ms.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType !== 1 || !n.classList.contains('b')) return;
      const w = d.createTreeWalker(n, NodeFilter.SHOW_TEXT); let x;
      while ((x = w.nextNode())) if (EMO.test(x.nodeValue)) { EMO.lastIndex = 0; x.nodeValue = x.nodeValue.replace(EMO, '').replace(/\s+$/, ''); }
      EMO.lastIndex = 0;
    }));
  }).observe(msgs, { childList: true });

  /* Avisar antes de quitar el vuelo (pauta 16). Solo en sencillo: en normal sigue el clic directo de main.js. */
  d.addEventListener('click', async e => {
    if (!S() || !e.target.closest('#rmFlight')) return;
    e.stopPropagation(); e.preventDefault();
    const no = q('#cfmNo'), old = no.textContent; no.textContent = 'No, volver';
    const ok = await confirmBox('¿Quieres quitar tu vuelo?', `Vas a quitar tu vuelo ${curCode}. Para verlo otra vez, tendrás que escribir su número.`, 'Sí, quitar');
    no.textContent = old;
    if (ok) { clearFlight(); q('#flightNo').focus(); } else q('#rmFlight').focus();
  }, true);
  /* Número de vuelo: vale «tb 1234», «TB-1234» o «tb1234» (pauta 15). Corre antes del onsubmit de main.js. */
  d.addEventListener('submit', e => {
    if (!S() || e.target.id !== 'flightForm') return;
    const i = q('#flightNo'); i.value = i.value.replace(/[^a-z0-9]/gi, '').toUpperCase();
  }, true);

  /* Errores: qué hacer, no qué ha fallado (pauta 15). Solo se reescriben en sencillo; al volver a normal, se reponen. */
  const ERR = {
    'Escribe un correo válido, como nombre@correo.com.': 'Escribe tu correo completo. Por ejemplo: nombre@correo.com.',
    'La contraseña necesita al menos 8 caracteres.': 'Escribe una contraseña de 8 letras o números como mínimo.',
    'Las contraseñas no coinciden.': 'Escribe la misma contraseña en las dos casillas.',
    'Este correo ya tiene cuenta. Inicia sesión.': 'Ya tienes una cuenta con este correo. Pulsa Iniciar sesión.',
    'Correo o contraseña incorrectos. Revisa los datos o regístrate.': 'El correo o la contraseña no están bien. Revísalos. Si no tienes cuenta, pulsa Registrarme.',
    'Escribe tu número de vuelo, por ejemplo TB1234.': 'Escribe el número de tu vuelo. Por ejemplo: TB1234.',
    'Escribe un título y tu pregunta antes de publicar.': 'Escribe un título y tu pregunta. Después pulsa Publicar.'
  };
  function plainErr(n) {
    const t = n.textContent; if (!t || n.dataset.sTxt === t) return;
    let r = ERR[t];
    const m = /^No encontramos el vuelo "(.*)"\./.exec(t);
    if (m) r = `No encontramos el vuelo ${m[1]}. Revisa el número en tu billete. Para probar la app, escribe TB1234.`;
    if (r) { n.dataset.sOrig = t; n.dataset.sTxt = r; n.textContent = r; }
  }
  const errObs = new MutationObserver(ms => { if (S()) ms.forEach(m => { const n = m.target.nodeType === 1 ? m.target : m.target.parentNode; if (n) plainErr(n); }); });
  qa('#auth .err, #flightErr, #pErr').forEach(n => errObs.observe(n, { childList: true, characterData: true, subtree: true }));
  /* Etiqueta con abreviatura del Acceso: «Contraseña (mín. 8)» */
  const passLab = q('#formReg input[name=pass]'), passTxt = passLab && passLab.parentNode.firstChild;
  const PASS_N = passTxt ? passTxt.nodeValue : '', PASS_S = 'Contraseña (8 letras o números como mínimo)';

  /* ---------- Cambio de modo en caliente ---------- */
  function onMode() {
    const s = S();
    if (passTxt) passTxt.nodeValue = s ? PASS_S : PASS_N;
    if (!s) qa('[data-s-orig]').forEach(n => { if (n.textContent === n.dataset.sTxt) n.textContent = n.dataset.sOrig; delete n.dataset.sOrig; delete n.dataset.sTxt; });
    else qa('#auth .err, #flightErr, #pErr').forEach(plainErr);
    if (!U()) return;
    if (!s && typeof curPage !== 'undefined' && curPage === 'mas') go('home');
    if (s) {
      const mundo = q('[data-sp=mundo]'); if (mundo && !mundo.hidden) { const t = q('[data-st=foro]'); if (t) t.click(); }
      lastFase = null; paintAll();
    }
    if (typeof drawItin === 'function') drawItin();
    paintTitle(); paintNav(typeof curPage !== 'undefined' ? curPage : 'home');
    if (typeof tut !== 'undefined' && !tut.hidden) openTut();
  }
  let lastAcc = root.dataset.acc;
  new MutationObserver(() => { if (root.dataset.acc !== lastAcc) { lastAcc = root.dataset.acc; onMode(); } }).observe(root, { attributes: true, attributeFilter: ['data-acc'] });

  /* ---------- Arranque ---------- */
  build();
  if (passTxt && S()) passTxt.nodeValue = PASS_S;
  /* main.js pudo pintar ya (sesión recuperada) antes de cargar este archivo */
  if (U() && S()) { prevPage = curPage; if (curPage === 'guia') grp = firstOpen(); paintAll(); paintTitle(); paintNav(curPage); }
})();

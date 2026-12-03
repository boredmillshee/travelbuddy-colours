/* TravelBuddy demo · todo simulado en el navegador (localStorage). */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
/* Móvil real: se usa la versión móvil por defecto y sin marco */
const isMobile = matchMedia('(max-width: 600px)').matches || /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
if (isMobile) document.body.classList.add('real');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
async function hash(t) { // Hash simple, solo para la demo
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { return btoa(t); }
}

/* ---- Tema ---- */
const themeBtn = $('#themeBtn');
const paintTheme = () => themeBtn.setAttribute('aria-label', document.documentElement.dataset.theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
themeBtn.onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('tb_theme', t); } catch (e) {} paintTheme(); };
paintTheme();

/* ---- Navegación (con animación al entrar en cada página) ---- */
let user = null;
const TITLES = { home: 'Inicio', guia: 'Guía', viaje: 'Mi viaje', mapa: 'Mapa', social: 'Social', perfil: 'Perfil', config: 'Configuración' };
let curPage = 'home';
function paintTitle() { const mv = document.body.classList.contains('mview'); $('#hola').textContent = mv && curPage !== 'home' ? TITLES[curPage] : `Hola, ${user.name} 👋`; }
function go(p) {
  curPage = p; if (user) paintTitle();
  $$('[data-page]').forEach(x => { const on = x.dataset.page === p; x.hidden = !on; x.classList.remove('in'); if (on) { void x.offsetWidth; x.classList.add('in'); } });
  $$('.side nav button').forEach(b => b.classList.toggle('on', b.dataset.go === p));
  if (p === 'social' || p === 'perfil') renderSocial(); if (p === 'mapa') renderMapa(); if (p === 'guia') renderGuia(); if (p === 'home') renderHome(); if (p === 'config') renderConfig(); else if (comOK) { comOK = false; viewU = null; }
}
$$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));

/* ---- Registro / login ---- */
const users = () => store.get('tb_users', {});
let pubT, comOK = false, viewU = null, pubU = null;
const save = () => { const u = users(); u[user.email] = user; store.set('tb_users', u); clearTimeout(pubT); pubT = setTimeout(publishProfile, 700); };
const norm = u => Object.assign({ visited: [], flight: null, flights: 0, checks: 0, checked: [], customChecks: [], favs: [], posts: [], steps: [] }, u);
const setErr = (f, n, m) => { const e = $(`[data-for=${n}]`, f); if (e) e.textContent = m || ''; };
$('#tabReg').onclick = () => tab(true); $('#tabLog').onclick = () => tab(false);
function tab(reg) {
  $('#tabReg').setAttribute('aria-selected', reg); $('#tabLog').setAttribute('aria-selected', !reg);
  $('#tabReg').tabIndex = reg ? 0 : -1; $('#tabLog').tabIndex = reg ? -1 : 0; $('#formReg').hidden = !reg; $('#formLog').hidden = reg;
}
$('#formReg').onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f)); let ok = true;
  const chk = (n, bad, m) => { setErr(f, n, bad ? m : ''); if (bad) ok = false; };
  chk('name', !d.name.trim(), 'Escribe tu nombre.');
  chk('email', !/^\S+@\S+\.\S+$/.test(d.email), 'Escribe un correo válido, como nombre@correo.com.');
  chk('pass', d.pass.length < 8, 'La contraseña necesita al menos 8 caracteres.');
  chk('pass2', d.pass !== d.pass2, 'Las contraseñas no coinciden.');
  if (ok && users()[d.email.toLowerCase()]) { setErr(f, 'email', 'Este correo ya tiene cuenta. Inicia sesión.'); ok = false; }
  if (!ok) { const first = $('.err:not(:empty)', f); first && first.previousElementSibling.querySelector('input').focus(); return; }
  const key = d.email.toLowerCase(); user = norm({ name: d.name.trim(), email: key, h: await hash(d.pass), tutorial: false });
  save(); store.set('tb_session', key); showDash();
};
$('#formLog').onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f)), u = users()[d.email.toLowerCase()];
  if (!u || u.h !== await hash(d.pass)) return setErr(f, 'login', 'Correo o contraseña incorrectos. Revisa los datos o regístrate.');
  setErr(f, 'login', ''); store.set('tb_session', u.email); user = norm(u); showDash();
};
$('#logout').onclick = () => { document.body.classList.remove('mview'); store.set('tb_session', null); user = null; $('#shell').hidden = true; $('#auth').hidden = false; };
function showDash() {
  if (!user.uid) { user.uid = rid(); save(); }
  setMview(isMobile || store.get('tb_mview', false));
  $('#auth').hidden = true; $('#shell').hidden = false; restoreFlight(); go('home'); refreshForum(true);
  paintTitle(); $('#avatar').textContent = user.name.trim().slice(0, 2).toUpperCase();
  $('#perfInfo').textContent = `${user.email}`; $('#perfName').textContent = user.name; $('#avL').textContent = user.name.trim().slice(0, 2).toUpperCase(); if (!user.tutorial) openTut();
}

/* ---- Tutorial: ilumina cada opción mientras la explica ---- */
const TUT = [
  ['[data-go=home]', 'home', 'Inicio', 'Tu punto de partida: aquí verás tu próximo vuelo cuando lo registres, y accesos rápidos a todo lo que ofrece TravelBuddy.'],
  ['[data-go=guia]', 'guia', 'Guía', 'Qué preparar antes de salir, cómo moverte por el aeropuerto, llegar al hotel y los tips de TravelBuddy.'],
  ['[data-go=viaje]', 'viaje', 'Mi viaje', 'Escribe tu número de vuelo y verás los datos del vuelo, los detalles de la aeronave, el itinerario con sitios y actividades y el seguimiento para tu familia.'],
  ['[data-go=mapa]', 'mapa', 'Mapa', 'El plano del aeropuerto en 2D y una vista 3D interior: te guía hasta tu puerta y te avisa de la documentación que necesitas en cada trámite.'],
  ['[data-go=social]', 'social', 'Social', 'Pregunta en el foro y lee las respuestas de otros viajeros.'],
  ['[data-go=perfil]', 'perfil', 'Perfil', 'Tu título de viajero, tu mapamundi y tus logros. Cuantos más completes, más alto será tu título en el foro.'],
  ['#chatfab', 'home', 'Buddy, tu asistente', '¡Hola! Soy Buddy 👋 Respondo preguntas sobre el reglamento, recomendaciones de viaje y los lugares a los que vas. Pulsa este botón cuando me necesites.'],
  ['#cfgBtn', 'config', 'Configuración', 'Aquí eliges el modo de accesibilidad (sencillo, normal o avanzado), activas o desactivas a Buddy y cambias el tema y la vista.']
];
let TS = TUT;
const tut = $('#tut'); let ti = 0;
function openTut() { ti = 0; TS = TUT.filter(x => x[0] !== '#chatfab' || chatOn); tut.hidden = false; drawTut(); }
function drawTut() {
  $$('.spot').forEach(x => x.classList.remove('spot'));
  const [sel, pg, t, p] = TS[ti]; go(pg); const el = $(sel); el.classList.add('spot');
  $('#tutT').textContent = t; $('#tutP').textContent = p; $('#tutProg').textContent = `Paso ${ti + 1} de ${TS.length}`;
  $('#tutPrev').disabled = !ti; $('#tutNext').textContent = ti === TS.length - 1 ? 'Empezar' : 'Siguiente';
  const r = el.getBoundingClientRect(), w = tut.offsetWidth, mv = document.body.classList.contains('mview');
  if (innerWidth > 860 && !mv) {
    if (sel === '#cfgBtn') { tut.style.left = Math.max(12, r.right - w) + 'px'; tut.style.top = r.bottom + 16 + 'px'; }
    else if (sel === '#chatfab') { tut.style.left = Math.max(12, r.right - w) + 'px'; tut.style.top = Math.max(12, r.top - tut.offsetHeight - 16) + 'px'; }
    else { tut.style.left = r.right + 20 + 'px'; tut.style.top = Math.max(12, r.top - 10) + 'px'; }
    tut.style.bottom = 'auto';
  } else {
    tut.style.left = mv ? '.75rem' : '1rem';
    if (mv && r.top > innerHeight / 2) { tut.style.top = document.body.classList.contains('real') ? '4rem' : '5.4rem'; tut.style.bottom = 'auto'; } else { tut.style.top = 'auto'; tut.style.bottom = mv ? '6.6rem' : '1rem'; }
  }
  tut.focus({ preventScroll: true });
}
function endTut() { $$('.spot').forEach(x => x.classList.remove('spot')); tut.hidden = true; if (user) { user.tutorial = true; save(); } go('home'); }
$('#tutNext').onclick = () => ti < TS.length - 1 ? (ti++, drawTut()) : endTut();
$('#tutPrev').onclick = () => { ti--; drawTut(); };
$('#tutSkip').onclick = endTut; $('#tutAgain').onclick = openTut;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !tut.hidden) endTut(); });

/* ---- Vuelo, aeronave e itinerario ---- */
const STAGES = ['Facturación', 'Control de seguridad', 'Embarque', 'En vuelo', 'Aterrizaje'];
const FAMILY = ['Ya está en el aeropuerto y facturando.', 'Está pasando el control de seguridad.', 'Está embarcando. Puerta abierta.', 'Está en el aire. Todo en orden.', 'Ha aterrizado sano y salvo.'];
let timer, stage, curCode = 'TB1234', itin = [];
const curF = () => FLIGHTS[curCode];
function loadFlight(code, fresh) {
  const f = FLIGHTS[code]; clearInterval(timer);
  $('#flightErr').textContent = ''; curCode = code; stage = f.stage; $('#flightOut').hidden = false; $('#flightSearch').hidden = true; $('#flightNo').value = code; builtFor = '';
  if (fresh) { user.flights++; user.flight = code; save(); }
  $('#ficha').innerHTML = [['Vuelo', code], ['Aerolínea', f.airline], ['Origen', f.from], ['Destino', f.to], ['Salida', f.dep], ['Llegada', f.arr], ['Terminal', f.terminal], ['Puerta', f.gate], ['Avión', f.plane], ['Estado', f.status]].map(([k, v]) => `<div><b>${k}</b>${v}</div>`).join('') + [['Duración', f.dur], ['Distancia', f.km]].map(([k, v]) => `<div class="advx"><b>${k}</b>${v}</div>`).join('');
  $('#det').hidden = true; $('#detBtn').setAttribute('aria-expanded', 'false'); itin = []; drawItin(); drawTimeline();
  timer = setInterval(() => { if (stage < STAGES.length - 1) { stage++; drawTimeline(); } else { clearInterval(timer); toggleC(f.country, true); } }, 4000);
}
function clearFlight() {
  clearInterval(timer); user.flight = null; save(); curCode = 'TB1234'; builtFor = ''; itin = [];
  $('#flightOut').hidden = true; $('#flightSearch').hidden = false; $('#flightNo').value = ''; $('#flightErr').textContent = '';
}
function restoreFlight() {
  clearInterval(timer); builtFor = ''; itin = [];
  if (user.flight && FLIGHTS[user.flight]) loadFlight(user.flight, false);
  else { curCode = 'TB1234'; $('#flightOut').hidden = true; $('#flightSearch').hidden = false; $('#flightNo').value = ''; $('#flightErr').textContent = ''; }
}
$('#flightForm').onsubmit = e => {
  e.preventDefault(); const code = $('#flightNo').value.replace(/\s/g, '').toUpperCase();
  if (!code) { if (user.flight) clearFlight(); else $('#flightErr').textContent = 'Escribe tu número de vuelo, por ejemplo TB1234.'; return; }
  if (!FLIGHTS[code]) { $('#flightErr').textContent = `No encontramos el vuelo "${$('#flightNo').value}". Prueba con ${Object.keys(FLIGHTS).join(' o ')}.`; return; }
  loadFlight(code, true);
};
$('#flightNo').oninput = e => { if (!e.target.value.trim() && user.flight) clearFlight(); };
$('#rmFlight').onclick = () => { clearFlight(); $('#flightNo').focus(); };
$('#detBtn').onclick = () => {
  const d = $('#det'), open = d.hidden; d.hidden = !open; $('#detBtn').setAttribute('aria-expanded', open);
  d.innerHTML = curF().pd.map(([k, v]) => `<div><b>${k}</b>${v}</div>`).join('');
};
function drawTimeline() {
  $('#timeline').innerHTML = STAGES.map((s, i) => `<li class="${i < stage ? 'done' : i === stage ? 'now' : ''}">${s}</li>`).join('');
  $('#family').textContent = `Mensaje para tu familia: ${FAMILY[stage]}`;
}
function drawItin() {
  $('#itin').innerHTML = ['Mañana', 'Tarde', 'Noche'].map(b => {
    const l = itin.filter(i => i[0] === b);
    return l.length ? `<div class="itb">${b.toUpperCase()}</div>` + l.map(i => `<div class="it"><span class="tp">${i[2]}</span><b>${esc(i[1])}</b><small>${i[3] ? 'Duración: ' + i[3] + ' · ' : ''}${i[4]}</small></div>`).join('') : '';
  }).join('') || '<p class="muted sm">Aún no hay actividades. Genera un plan con IA o añade las tuyas.</p>';
}
$('#aiBtn').onclick = () => {
  const b = $('#aiBtn'); b.disabled = true; b.textContent = 'Preparando tu plan…';
  setTimeout(() => { itin = [...itin.filter(i => i[2] === 'Tuyo'), ...ITIN[curF().country]]; drawItin(); b.disabled = false; b.textContent = 'Generar con IA (simulado)'; }, 1200);
};
$('#itinForm').onsubmit = e => { e.preventDefault(); const v = $('#itinIn').value.trim(); if (v) { itin.push([$('#itinB').value, v, 'Tuyo', '', 'Añadida por ti.']); drawItin(); } $('#itinIn').value = ''; };

/* ---- Mapa del aeropuerto: 2D y 3D ---- */
const WP = [
  { n: 'Entrada principal', m: 0, sv: ['Información', 'Taxis y metro', 'Cajeros'], ns: 'Ten a mano tu DNI y tu tarjeta de embarque', doc: 'Ten a mano tu DNI o pasaporte y tu tarjeta de embarque.' },
  { n: 'Facturación', m: 120, sv: ['Mostradores', 'Consigna', 'Atención al cliente'], ns: 'Prepara tu pasaporte o DNI para facturar', doc: 'Para facturar necesitas DNI o pasaporte y tu reserva. Revisa el peso máximo de tu maleta.' },
  { n: 'Control de seguridad', m: 260, sv: ['Filtro rápido', 'Asistencia a familias'], ns: 'Líquidos en bolsa y portátil fuera de la mochila', doc: 'Prepara tarjeta de embarque y DNI. Líquidos en bolsa transparente (máx. 100 ml) y portátil fuera de la mochila.' },
  { n: 'Zona comercial', m: 420, sv: ['Restaurantes', 'Tiendas', 'Baños', 'Farmacia', 'Salas VIP'], ns: 'Aún hay tiempo: come, compra o descansa', doc: 'Ya has pasado el control. Aquí tienes baños, comida y tiendas antes de embarcar.' },
  { n: 'Puerta {g}', m: 640, sv: ['Baños', 'Asientos con enchufe', 'Fuente de agua'], ns: 'Prepara tu pasaporte para el embarque', doc: 'Tu puerta. El embarque empieza unos 40 minutos antes de la salida.' }
];
const ZS = [350, 800, 1250, 1700, 2150], L = 2500;
let wi = 0, yaw = 0, cd = 45 * 60, builtFor = '', cdT;
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const wn = i => { const g = curF().gate; return g ? WP[i].n.replace('{g}', g) : WP[i].n.replace(/Puerta \{g\}/, 'Tu puerta').replace('{g}', ''); };
function build3d() {
  /* Pasillo en tramos de 300 px: los planos muy largos que cruzan la cámara se dibujan mal */
  const T = 300, O = 'transform-origin:0 0;', n = (L + 500) / T; let h = '';
  for (let k = 0; k < n; k++) {
    const z = 500 - k * T;
    const c = ` data-c="${z - T}"`;   /* data-c: z más lejana del elemento; sirve para ocultarlo cuando queda detrás de la cámara (cull3d) */
    h += `<div class="fl"${c} style="left:-200px;top:100px;width:400px;height:${T}px;${O}transform:translateZ(${z}px) rotateX(-90deg)"></div>`
      + `<div class="ce"${c} style="left:-200px;top:-120px;width:400px;height:${T}px;${O}transform:translateZ(${z}px) rotateX(-90deg)"></div>`
      + `<div class="wl"${c} style="left:-200px;top:-120px;width:${T}px;height:220px;${O}transform:translateZ(${z}px) rotateY(90deg)"></div>`
      + `<div class="wr"${c} style="left:${200 - T}px;top:-120px;width:${T}px;height:220px;transform-origin:100% 0;transform:translateZ(${z}px) rotateY(-90deg)"></div>`;
  }
  h += `<div class="rt" style="left:-34px;top:99px;width:68px;height:2150px;${O}transform:translateZ(-100px) rotateX(-90deg)"></div>`;
  for (let z = 250; z < 2150; z += 150) h += `<div class="ar" data-c="${-z - 44}" style="left:-22px;top:98px;width:44px;height:44px;${O}transform:translateZ(${-z}px) rotateX(-90deg)"><i></i></div>`;
  h += `<div class="ew" style="left:-200px;top:-120px;width:400px;height:220px;transform:translateZ(-${L}px)">EMBARQUE</div>`;
  h += WP.map((w, i) => `<div class="bd" data-c="${-ZS[i] - 100}" style="left:-100px;top:-90px;transform:translate3d(-197px,0,${-ZS[i]}px) rotateY(90deg)"><b>${esc(wn(i))}</b>${w.sv.map(esc).join('<br>')}</div>`).join('');
  h += WP.map((w, i) => `<div class="sg" data-c="${-ZS[i]}" style="left:-120px;top:-100px;width:240px;height:46px;transform:translateZ(-${ZS[i]}px)">${esc(wn(i))}${i === 4 ? ' ↑' : ''}</div>`).join('');
  h += `<div class="pin3" style="left:-17px;top:-175px;transform:translateZ(-${ZS[4]}px)">✈</div>`;
  $('#world').innerHTML = h; builtFor = curCode;
}
/* Rendimiento (encargo 02/12, punto 8): lo que queda entero detrás de la cámara (a más de 20 px) sale de la composición 3D;
   con el giro máximo (±55°) y el campo de visión (<35°) nunca se ve lo que está detrás.
   Lo que vuelve a quedar delante se muestra ya; lo que se queda atrás, al terminar el movimiento (1,4 s). */
let cullT;
function cull3d() {
  const lim = 320 - ZS[wi], all = $$('#world>[data-c]');
  all.forEach(n => { if (+n.dataset.c <= lim) n.classList.remove('cull'); });
  clearTimeout(cullT); cullT = setTimeout(() => all.forEach(n => n.classList.toggle('cull', +n.dataset.c > lim)), 1500);
}
function setWp(i, silent) {
  wi = Math.max(0, Math.min(WP.length - 1, i));
  $('#world').style.transform = `translateZ(520px) rotateY(${yaw}deg) translateZ(${ZS[wi] - 300}px)`; cull3d();
  if (!silent && !user.steps.includes(wi)) { user.steps.push(wi); save(); }
  drawMapa();
}
function drawMapa() {
  const f = curF(), d = WP[4].m - WP[wi].m, t = Math.ceil(d / 80);
  $('#info').innerHTML = `<div><small>Tu puerta</small><b>${[f.gate, f.terminal].filter(Boolean).join(' · ')}</b></div><div><small>Embarque en</small><b id="cd">${fmt(cd)}</b></div><div><small>Distancia a tu puerta</small><b>${d} m</b></div><div><small>Andando</small><b>${d ? t + ' min' : '¡Has llegado!'}</b></div>`;
  const nx = WP[wi + 1];
  $('#notes').innerHTML = (user.flight ? '' : '<div class="note next"><b>Aeropuerto de demostración.</b> Registra tu vuelo en <b>Mi viaje</b> para ver tu puerta real.</div>') + `<div class="note"><b>📄 Documentación ahora (${esc(wn(wi))}):</b> ${WP[wi].doc}</div>` + (nx ? `<div class="note next"><b>Siguiente: ${esc(wn(wi + 1))}.</b> ${nx.doc}</div>` : '');
  $('#hud').innerHTML = `<b>${esc(wn(wi))}</b> · Servicios: ${WP[wi].sv.join(', ')}. Gira a la izquierda para ver los carteles.`;
  $('#steps').innerHTML = WP.map((w, i) => `<li><button data-i="${i}" ${i === wi ? 'aria-current="step"' : ''}><span>${i + 1}. ${esc(wn(i))}</span><span class="muted">${WP[4].m - w.m} m a la puerta</span></button></li>`).join('');
  drawPlan(); drawImm();
}
const phone = $('.phone');
let zoom = 1, flt = 'Todo', q = '';
const cat = x => /Baños/.test(x) ? 'Baños' : /Restaur/.test(x) ? 'Comida' : /Tiendas|Farmacia/.test(x) ? 'Tiendas' : /VIP/.test(x) ? 'VIP' : 'Info';
const CC = { Baños: '#bde3f2', Comida: '#fcd9a8', Tiendas: '#e6cdf2', VIP: '#f5e1a4', Info: '#cfe8cd' };
function drawPlan() {
  const Y = i => 470 - i * 104, g = Y(wi), d = WP[4].m - WP[wi].m, t = Math.ceil(d / 80);
  const on = x => (flt === 'Todo' || cat(x) === flt) && (!q || x.toLowerCase().includes(q));
  let h = `<rect x="-200" y="-200" width="800" height="1000" fill="var(--mbg)"/><rect x="36" y="14" width="258" height="494" rx="18" fill="var(--mbld)" stroke="var(--mline)" stroke-width="2"/><rect x="150" y="14" width="30" height="494" fill="var(--mroad)"/>`;
  WP.forEach((w, i) => { const it = w.sv.slice(0, 4), two = it.length > 2; it.forEach((x, k) => { const lit = on(x), xx = k % 2 ? 186 : 48, rh = two ? 24 : 52, ry = Y(i) - 26 + (k >> 1) * 28, hl = lit && (flt !== 'Todo' || q); h += `<g data-i="${i}" style="cursor:pointer;opacity:${lit ? 1 : .3}"><rect x="${xx}" y="${ry}" width="96" height="${rh}" rx="8" fill="${CC[cat(x)]}" stroke="${hl ? 'var(--route)' : 'var(--mline)'}" stroke-width="${hl ? 3 : 1}"/><text x="${xx + 48}" y="${ry + rh / 2 + 3.5}" text-anchor="middle" style="font-size:${two ? 9 : 10}px;font-weight:600;fill:#2b2b2b">${esc(x.length > 15 ? x.slice(0, 14) + '…' : x)}</text></g>`; }); });
  h += `<line x1="165" y1="${Y(0)}" x2="165" y2="${g}" stroke="var(--mline)" stroke-width="5" stroke-dasharray="2 8" stroke-linecap="round"/><line x1="165" y1="${g}" x2="165" y2="${Y(4)}" stroke="#fff" stroke-width="11" stroke-linecap="round"/><line x1="165" y1="${g}" x2="165" y2="${Y(4)}" stroke="var(--route)" stroke-width="7" stroke-linecap="round"/>`;
  WP.forEach((w, i) => { h += `<g data-i="${i}" style="cursor:pointer"><circle cx="165" cy="${Y(i)}" r="6" fill="#fff" stroke="var(--mline)" stroke-width="2"/><text class="mt" x="165" y="${Y(i) - 34}" text-anchor="middle" style="font-size:11px;font-weight:700">${esc(wn(i))}</text></g>`; });
  h += `<g transform="translate(165 ${Y(4) - 6})"><path d="M0 0C-4-8-11-13-11-20A11 11 0 1 1 11-20C11-13 4-8 0 0Z" fill="#ea4335" stroke="#fff" stroke-width="1.5"/><circle cy="-20" r="4" fill="#fff"/></g>`;
  h += `<circle cx="165" cy="${g}" r="9" fill="var(--route)" opacity=".25" style="animation:ping 1.6s ease-out infinite"/><circle cx="165" cy="${g}" r="8" fill="var(--route)" stroke="#fff" stroke-width="3"/>`;
  $('#plan').innerHTML = h;
  const r = $('#plan').getBoundingClientRect(), full = phone.classList.contains('full'), w = 330 / zoom * (full ? 1.15 : 1), hh = r.width ? w * r.height / r.width : 430 / zoom;
  const vx = w >= 330 ? (330 - w) / 2 : Math.max(0, Math.min(330 - w, 165 - w / 2)), vy = hh >= 522 ? (522 - hh) / 2 : Math.max(0, Math.min(522 - hh, g - hh / (full ? 1.8 : 2)));
  $('#plan').setAttribute('viewBox', `${vx} ${vy} ${w} ${hh}`);
  $('#chips').innerHTML = ['Todo', 'Baños', 'Comida', 'Tiendas', 'VIP', 'Info'].map(c => `<button type="button" aria-pressed="${c === flt}">${c}</button>`).join('');
  $('#sheet').innerHTML = `<div><b>${esc(wn(wi))}</b><span>${d ? d + ' m · ' + t + ' min andando' : 'Has llegado a tu puerta'}</span></div><button class="btn sm" id="go3d" type="button">Ver en 3D</button>`;
}
function renderMapa() {
  if (builtFor !== curCode) { build3d(); wi = 0; }
  setWp(wi, true);
  if (!cdT) cdT = setInterval(() => { cd = Math.max(0, cd - 1); const e = $('#cd'); if (e) e.textContent = fmt(cd); }, 1000);
}
const look = d => { yaw = Math.max(-55, Math.min(55, yaw + d)); setWp(wi, true); };
$('#tf').onclick = () => setWp(wi + 1); $('#tb').onclick = () => setWp(wi - 1);
$('#tl').onclick = () => look(-35); $('#tr').onclick = () => look(35);
$('#steps').onclick = $('#plan').onclick = e => { const b = e.target.closest('[data-i]'); if (b) setWp(+b.dataset.i); };
$('#vp').onkeydown = e => { const k = { ArrowUp: () => setWp(wi + 1), ArrowDown: () => setWp(wi - 1), ArrowLeft: () => look(-35), ArrowRight: () => look(35) }[e.key]; if (k) { e.preventDefault(); k(); } };
let dragX = null; const W3 = $('#world');
$('#vp').onpointerdown = e => { dragX = e.clientX; W3.style.transition = 'none'; };
addEventListener('pointermove', e => { if (dragX === null) return; yaw = Math.max(-55, Math.min(55, yaw - (e.clientX - dragX) * .25)); dragX = e.clientX; W3.style.transform = `translateZ(520px) rotateY(${yaw}deg) translateZ(${ZS[wi] - 300}px)`; });
addEventListener('pointerup', () => { if (dragX !== null) { dragX = null; W3.style.transition = ''; } });
function showView(is2) {
  $('#v2d').hidden = !is2; $('#v3d').hidden = is2;
  [['b2d', is2], ['b3d', !is2]].forEach(([i, on]) => { $('#' + i).setAttribute('aria-pressed', on); $('#' + i).classList.toggle('outline', !on); });
}
$('#b2d').onclick = () => showView(true); $('#b3d').onclick = () => showView(false);
$('#sheet').onclick = e => { if (e.target.closest('#go3d')) showView(false); };
$('#zin').onclick = () => { zoom = Math.min(2.5, zoom + .5); drawPlan(); }; $('#zout').onclick = () => { zoom = Math.max(1, zoom - .5); drawPlan(); };
$('#chips').onclick = e => { const b = e.target.closest('button'); if (b) { flt = b.textContent; drawPlan(); drawImm(); } };
$('#msearch').oninput = e => { q = e.target.value.trim().toLowerCase(); drawPlan(); };
$('#fwd').onclick = () => setWp(wi + 1); $('#cmp').onclick = () => { yaw = 0; setWp(wi, true); };
$$('#fwd,#cmp').forEach(b => b.onpointerdown = e => e.stopPropagation());
function setFull(on, btn) {
  phone.classList.toggle('full', on); document.body.classList.toggle('pfull', on); document.body.style.overflow = on ? 'hidden' : '';
  drawMapa(); (on ? $('#iback') : (btn || $('.exp'))).focus();
}
$$('.exp').forEach(b => b.onclick = () => setFull(!phone.classList.contains('full'), b));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && phone.classList.contains('full')) setFull(false); });

/* ---- Social: logros, foro y mapamundi ---- */
$$('[data-st]').forEach(b => b.onclick = () => { $$('[data-st]').forEach(x => x.setAttribute('aria-selected', x === b)); $$('[data-sp]').forEach(p => p.hidden = p.dataset.sp !== b.dataset.st); });
const ACH = [
  ['✈', 'Primer despegue', 'Sigue 1 vuelo en Mi viaje', () => user.flights, 1],
  ['🧳', 'Viajero frecuente', 'Sigue 3 vuelos', () => user.flights, 3],
  ['🗺️', 'Primer sello', 'Colorea 1 país en tu mapa', () => user.visited.length, 1],
  ['🌍', 'Coleccionista de sellos', 'Colorea 5 países', () => user.visited.length, 5],
  ['🌐', 'Trotamundos', 'Colorea 10 países', () => user.visited.length, 10],
  ['💬', 'Voz de la comunidad', 'Publica 3 preguntas en el foro', () => myPosts().length, 3],
  ['✅', 'Listo para volar', 'Marca los 4 puntos de la guía de viaje', () => user.checks, 4],
  ['🧭', 'Explorador del aeropuerto', 'Visita los 5 puntos del mapa', () => user.steps.length, 5]
];
function renderSocial() {
  const st = ACH.map(a => [a, Math.min(a[3](), a[4])]), done = st.filter(([a, v]) => v >= a[4]).length;
  const cards = st.map(([a, v]) => { const ok = v >= a[4], p = v / a[4] * 100; return `<article class="ac ${ok ? 'ok' : 'lock'}"><span class="ic" aria-hidden="true">${ok ? a[0] : '🔒'}</span><h4>${a[1]}</h4><span class="badge">${ok ? 'Desbloqueado' : 'Bloqueado'}</span><p class="muted sm">${a[2]}</p><div class="bar-i" role="progressbar" aria-label="${a[1]}" aria-valuemin="0" aria-valuemax="${a[4]}" aria-valuenow="${v}"><i style="width:${p}%"></i></div><small>${ok ? '¡Conseguido!' : `${v} de ${a[4]} · te ${a[4] - v === 1 ? 'falta 1' : 'faltan ' + (a[4] - v)}`}</small></article>`; }).join('');
  $('#achP').innerHTML = cards; renderRank(done);
  const stat = (n, l) => `<div><b>${n}</b>${l}</div>`;
  $('#perfStats').innerHTML = stat(user.visited.length + '/' + Object.keys(CO).length, 'países visitados') + stat(user.flights, 'vuelos seguidos') + stat(done + '/' + ACH.length, 'logros') + stat(myPosts().length, 'preguntas en el foro');
  $('#socStats').innerHTML = stat(rankFor(done)[1] + ' ' + rankFor(done)[2], 'tu título') + stat(user.visited.length, 'países visitados') + stat(myPosts().length, 'preguntas en el foro');
  $('#myPosts').innerHTML = myPosts().slice(0, 3).map(p => `<div class="it"><b>${esc(p.t)}</b><small>${esc(p.b)}</small></div>`).join('') || '<p class="muted">Aún no has participado. Haz tu primera pregunta en el foro.</p>';
  drawForum(); drawCommunity(); drawWorld(); if (pubU) drawPub();
}
const FORUM = [
  ['Lucía M.', '¿Con cuánta antelación llego al aeropuerto?', 'Voy a Roma en vuelo corto y es la primera vez que viajo sola.', 'Aeropuerto', 'hace 2 días', [['Carlos R.', 'Yo llego unas 2 horas antes en vuelos europeos y 3 en intercontinentales. Más vale esperar que correr.', 1], ['Marta S.', 'Mira también la hora de cierre de facturación de tu aerolínea: suele ser entre 40 y 60 minutos antes.']]],
  ['Jorge P.', '¿Necesito pasaporte para ir a Reino Unido?', 'Salgo de España en diciembre y solo tengo DNI.', 'Documentación', 'hace 3 días', [['Ana T.', 'Sí, necesitas pasaporte en vigor. Comprueba también en la web oficial del gobierno británico si hace falta autorización electrónica.', 1]]],
  ['Elena V.', 'Mi hija de 12 años viaja sola, ¿cómo la sigo?', 'La aerolínea ofrece acompañamiento y quiero estar tranquila.', 'Familia', 'hace 4 días', [['David L.', 'Contrata el servicio de menor no acompañado de la aerolínea y usa el seguimiento familiar de TravelBuddy para ver cada fase.', 1], ['Sofía G.', 'Avisa a la aerolínea de quién la recoge y deja tu teléfono a mano.']]],
  ['Pablo N.', '¿Qué ver en París en un solo día?', 'Llego a las 12:35 y salgo al día siguiente.', 'Destinos', 'hace 5 días', [['Irene C.', 'Torre Eiffel por la tarde, paseo por el Sena y cena en Le Marais. Montmartre mejor al día siguiente.', 1], ['Hugo F.', 'Reserva las entradas antes de ir, te ahorras mucha cola.']]],
  ['Nerea B.', '¿Puedo llevar un powerbank en cabina?', 'Viajo con Buddy Air y no quiero problemas en el control.', 'Equipaje', 'hace 1 semana', [['Raúl A.', 'En cabina sí, en bodega no. Las baterías de litio suelen tener límite de 100 Wh sin permiso; consulta a tu aerolínea.', 1]]],
  ['Clara D.', '¿Cómo llego del aeropuerto de Lisboa al centro?', 'Aterrizo por la tarde y voy con maleta.', 'Destinos', 'hace 1 semana', [['Tomás R.', 'El metro conecta el aeropuerto con el centro en unos 20 minutos y es lo más cómodo con equipaje.', 1]]]
];
/* ---- Foro: compartido en línea (Firebase) o local ---- */
const CFG = window.TB_CONFIG || {};
const FB = (() => { let u = String(CFG.firebaseUrl || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { return new URL(u).origin; } catch (e) { return ''; } })();
let ferr = '';
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const av = n => String(n).split(' ').map(x => x[0] || '').join('').slice(0, 2).toUpperCase();
function setPath(o, path, val) {
  const k = path.split('/'), last = k.pop(), st = [o];
  k.forEach(x => { o[x] = o[x] || {}; o = o[x]; st.push(o); });
  if (val === null) { delete o[last]; for (let i = k.length; i > 0; i--) if (!Object.keys(st[i]).length) delete st[i - 1][k[i - 1]]; } else o[last] = val;
}
const F = {
  async load() { if (FB) { const r = await fetch(FB + '/forum.json'); if (!r.ok) throw new Error(r.status); return (await r.json()) || {}; } return store.get('tb_forum', {}); },
  async put(p, v) {
    if (FB) { const r = await fetch(`${FB}/forum/${p}.json`, v === null ? { method: 'DELETE' } : { method: 'PUT', body: JSON.stringify(v) }); if (!r.ok) throw new Error(r.status); }
    else { const d = store.get('tb_forum', {}); setPath(d, p, v); store.set('tb_forum', d); }
  },
  async clear() { if (FB) { const r = await fetch(FB + '/forum.json', { method: 'DELETE' }); if (!r.ok) throw new Error(r.status); } else store.set('tb_forum', {}); }
};
let FD = { posts: {}, replies: {}, profiles: {}, reset: 0 }, fsig = '', fok = true, openRp = null, fcat = 'Todas';
const myPosts = () => Object.entries(FD.posts).filter(([, p]) => user && p.uid === user.uid && !p.del).map(([id, p]) => ({ id, ...p })).sort((x, y) => y.ts - x.ts);
const ago = ts => { const m = Math.max(0, Math.round((Date.now() - ts) / 60000)); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
function paintStat() {
  const e = $('#fstat'); e.className = 'fstat ' + (!fok ? 'bad' : FB ? 'ok' : 'loc');
  e.textContent = !fok ? '🔴 No se pudo conectar con el foro compartido. ' + ferr : FB ? '🟢 Foro compartido en línea: lo que escriban otras personas aparece aquí.' : CFG.firebaseUrl ? '🟡 Foro local: la dirección de js/config.js no es válida.' : '🟡 Foro local: solo se ve en este dispositivo. Si ya pegaste tu dirección de Firebase en js/config.js, comprueba que subiste ese archivo y el index.html nuevo, y recarga con Ctrl+F5.';
}
const doneIdx = () => ACH.map((x, i) => Math.min(x[3](), x[4]) >= x[4] ? i : -1).filter(i => i >= 0);
let psig = '';
async function publishProfile(force) {
  if (!user || !user.uid || !fok) return;
  const pr = { n: user.name, ts: Date.now(), dc: doneCount(), v: user.visited, f: user.flights, a: doneIdx(), p: myPosts().length }, sg = JSON.stringify({ ...pr, ts: 0 });
  if (sg === psig && !force) return; psig = sg;
  try { await F.put('profiles/' + user.uid, pr); } catch (e) { psig = ''; }
}
/* Reinicio de la demo: borra todas las cuentas de los dispositivos conectados */
function checkReset() {
  const seen = store.get('tb_reset', null);
  if (seen === null) { store.set('tb_reset', FD.reset); return; }
  if (FD.reset > seen) {
    store.set('tb_reset', FD.reset);
    if (user || Object.keys(users()).length) {
      store.set('tb_users', {}); if (user) $('#logout').click();
      const n = $('#authNote'); n.hidden = false; n.textContent = 'La demo se ha reiniciado: tu cuenta se ha borrado. Puedes registrarte de nuevo.';
    }
  }
}
async function refreshForum(force) {
  try { const d = await F.load(); fok = true; const sg = JSON.stringify(d); if (sg === fsig && !force) { paintStat(); return; } fsig = sg; FD = { posts: d.posts || {}, replies: d.replies || {}, profiles: d.profiles || {}, reset: d.reset || 0 }; checkReset(); }
  catch (e) { fok = false; const m = String(e && e.message || e); ferr = /^(401|403)$/.test(m) ? 'Las reglas de Firebase no permiten leer: publica las reglas abiertas (pestaña Reglas).' : m === '404' ? 'No se encuentra la base de datos: revisa la dirección de js/config.js.' : /^\d+$/.test(m) ? 'Firebase respondió con el error ' + m + '.' : 'No se puede acceder a ' + FB + '. Revisa que la dirección esté bien copiada y sea la de Realtime Database.'; }
  paintStat();
  if (fok && user) { if (!FD.profiles[user.uid]) publishProfile(true); if (!$('#shell').hidden && !$$('#forum textarea').some(t => t.value.trim())) renderSocial(); }
}
const nameLink = (a, uid) => uid && FD.profiles[uid] ? `<button type="button" class="lnk ulnk" data-u="${esc(uid)}">${esc(a)}</button>` : esc(a);
function drawForum() {
  const seeds = FORUM.map(([a, t, b, tag, w, r], i) => ({ id: 's' + i, a, t, b, tag, w, ttl: ttl(RANKS[AT[a] || 0]), base: r.map(([n, x, best]) => ({ a: n, x, best, ttl: ttl(RANKS[AT[n] || 0]) })) }));
  const mine = Object.entries(FD.posts).map(([id, p]) => ({ id, a: p.a, uid: p.uid, t: p.t, b: p.b, tag: p.tag || 'Otros', w: ago(p.ts), ts: p.ts, del: p.del, ttl: ttl(rankFor(p.dc || 0)), base: [] })).sort((x, y) => y.ts - x.ts);
  const all = [...mine, ...seeds], tags = ['Todas', ...new Set(all.map(p => p.tag))];
  if (!tags.includes(fcat)) fcat = 'Todas';
  $('#fchips').innerHTML = tags.map(t => `<button type="button" aria-pressed="${t === fcat}">${esc(t)}</button>`).join('');
  $('#forum').innerHTML = all.filter(p => fcat === 'Todas' || p.tag === fcat).map(p => {
    const extra = Object.entries(FD.replies[p.id] || {}).sort((x, y) => x[1].ts - y[1].ts).map(([id, r]) => ({ id, a: r.a, uid: r.uid, x: r.x, del: r.del, ttl: ttl(rankFor(r.dc || 0)) })), reps = [...p.base, ...extra], own = user && p.uid === user.uid;
    return `<article class="post${own ? ' mine' : ''}"><div class="who"><span class="av">${esc(av(p.a))}</span><span>${nameLink(p.a, p.uid)}${p.ttl} · ${esc(p.w)} · <b>${esc(p.tag)}</b> · ${reps.length} ${reps.length === 1 ? 'respuesta' : 'respuestas'}</span>${own && !p.del ? `<button type="button" class="delb" data-del="${p.id}" aria-label="Eliminar mi post: ${esc(p.t)}" title="Eliminar mi post">🗑</button>` : ''}</div>`
      + (p.del ? '<p class="gone">Este post ha sido eliminado</p>' : `<h4>${esc(p.t)}</h4><p>${esc(p.b)}</p>`)
      + `<div class="rp">${reps.map(r => `<div><div class="who"><span class="av">${esc(av(r.a))}</span><span>${nameLink(r.a, r.uid)}${r.ttl} ${r.best ? '<span class="ok2">✓ Mejor respuesta</span>' : ''}</span>${user && r.uid === user.uid && !r.del ? `<button type="button" class="delb" data-delr="${p.id}|${r.id}" aria-label="Eliminar mi respuesta" title="Eliminar mi respuesta">🗑</button>` : ''}</div>${r.del ? '<p class="gone">Esta respuesta ha sido eliminada</p>' : `<p>${esc(r.x)}</p>`}</div>`).join('')}</div>`
      + `<button type="button" class="lnk" data-rp="${p.id}" aria-expanded="${openRp === p.id}">💬 Responder</button>`
      + (openRp === p.id ? `<form class="rpf" data-rf="${p.id}"><label for="rt-${p.id}" class="sr">Tu respuesta</label><textarea id="rt-${p.id}" rows="2" maxlength="300" placeholder="Escribe tu respuesta"></textarea><small class="err" role="alert"></small><div class="row"><button class="btn sm" type="submit">Enviar respuesta</button><button class="btn sm outline" type="button" data-rc>Cancelar</button></div></form>` : '') + '</article>';
  }).join('');
}
$('#fchips').onclick = e => { const b = e.target.closest('button'); if (b) { fcat = b.textContent; drawForum(); } };
/* Confirmación accesible (sustituye a confirm()) */
const cfm = $('#cfm');
function confirmBox(title, text, ok) {
  return new Promise(res => {
    $('#cfmT').textContent = title; $('#cfmP').textContent = text; $('#cfmYes').textContent = ok; let v = false;
    $('#cfmYes').onclick = () => { v = true; cfm.close(); }; $('#cfmNo').onclick = () => cfm.close(); cfm.onclose = () => res(v);
    cfm.showModal(); $('#cfmNo').focus();
  });
}
async function deletePost(id) {
  const p = FD.posts[id]; if (!p || p.uid !== user.uid) return;
  const has = Object.keys(FD.replies[id] || {}).length > 0;
  /* con respuestas: queda como «eliminado»; sin respuestas: desaparece */
  try { await F.put('posts/' + id, has ? { a: p.a, uid: p.uid, tag: p.tag, ts: p.ts, dc: p.dc, del: true, t: '', b: '' } : null); await refreshForum(true); } catch (e) { $('#pErr').textContent = 'No se pudo eliminar. Inténtalo de nuevo.'; }
}
async function deleteReply(pid, id) {
  const r = (FD.replies[pid] || {})[id]; if (!r || r.uid !== user.uid) return;
  try { await F.put(`replies/${pid}/${id}`, { a: r.a, uid: r.uid, ts: r.ts, dc: r.dc, del: true, x: '' }); await refreshForum(true); } catch (e) { $('#pErr').textContent = 'No se pudo eliminar. Inténtalo de nuevo.'; }
}
$('#forum').onclick = async e => {
  const d = e.target.closest('[data-del]'), dr = e.target.closest('[data-delr]'), r = e.target.closest('[data-rp]'), c = e.target.closest('[data-rc]'), u = e.target.closest('[data-u]');
  if (u) openPub(u.dataset.u);
  else if (r) { openRp = openRp === r.dataset.rp ? null : r.dataset.rp; drawForum(); const t = $('#forum textarea'); if (t) t.focus(); }
  else if (c) { openRp = null; drawForum(); }
  else if (dr) { if (await confirmBox('¿Eliminar tu respuesta?', 'Esta acción no se puede deshacer. Quedará como «Esta respuesta ha sido eliminada».', 'Eliminar')) { const [pid, id] = dr.dataset.delr.split('|'); await deleteReply(pid, id); } }
  else if (d && await confirmBox('¿Eliminar este post?', 'Esta acción no se puede deshacer. Si ya tiene respuestas, se quedará como «Este post ha sido eliminado».', 'Eliminar')) await deletePost(d.dataset.del);
};
$('#forum').onsubmit = async e => {
  e.preventDefault(); const f = e.target.closest('[data-rf]'); if (!f) return;
  const ta = $('textarea', f), x = ta.value.trim(), er = $('.err', f);
  if (!x) { er.textContent = 'Escribe tu respuesta antes de enviar.'; return; }
  try { await F.put(`replies/${f.dataset.rf}/${rid()}`, { a: user.name, uid: user.uid, x, ts: Date.now(), dc: doneCount() }); ta.value = ''; openRp = null; await refreshForum(true); }
  catch (er2) { er.textContent = 'No se pudo enviar. Revisa la conexión e inténtalo otra vez.'; }
};
$('#postForm').onsubmit = async e => {
  e.preventDefault(); const t = $('#pT').value.trim(), b = $('#pB').value.trim();
  if (!t || !b) { $('#pErr').textContent = 'Escribe un título y tu pregunta antes de publicar.'; return; }
  try { await F.put('posts/' + rid(), { a: user.name, uid: user.uid, t, b, tag: $('#pC').value, ts: Date.now(), dc: doneCount() }); $('#pErr').textContent = ''; $('#pT').value = $('#pB').value = ''; await refreshForum(true); }
  catch (er) { $('#pErr').textContent = 'No se pudo publicar. Revisa la conexión e inténtalo otra vez.'; }
};
/* ---- Comunidad: perfiles públicos ---- */
function openProfile(uid) { viewU = uid; drawCommunity(); const b = $('#comBox button'); if (b) b.focus(); }
const profHTML = (p, back) => {
  const vis = Object.values(p.v || {}), ids = Object.values(p.a || {}), r = rankFor(p.dc || 0);
  return `<button type="button" class="btn sm outline" data-back>${back}</button>
      <article class="panel prof" style="margin-top:.8rem"><span class="avL" aria-hidden="true">${esc(av(p.n))}</span><div><h3>${esc(p.n)}</h3><span class="badge">Perfil público</span> ${ttl(r)}</div></article>
      <div class="stats"><div><b>${vis.length}/${Object.keys(CO).length}</b>países visitados</div><div><b>${p.f || 0}</b>vuelos seguidos</div><div><b>${ids.length}/${ACH.length}</b>logros</div><div><b>${p.p || 0}</b>preguntas en el foro</div></div>
      <article class="panel"><h3>Mapamundi de ${esc(p.n)}</h3><svg viewBox="0 8 360 142" class="wmap" role="img" aria-label="Mapamundi de ${esc(p.n)}: ${vis.length} países visitados">${mapSvg(vis, false)}</svg><p class="muted sm">${vis.length ? 'Países visitados: ' + vis.map(esc).join(', ') : 'Aún no ha visitado ningún país.'}</p></article>
      <h3 class="sub">Logros</h3><div class="achs">${ACH.map((a, i) => { const ok = ids.includes(i); return `<article class="ac ${ok ? 'ok' : 'lock'}"><span class="ic" aria-hidden="true">${ok ? a[0] : '🔒'}</span><h4>${a[1]}</h4><span class="badge">${ok ? 'Desbloqueado' : 'Bloqueado'}</span><p class="muted sm">${a[2]}</p></article>`; }).join('')}</div>`;
};
function drawPub() {
  const box = $('#pubBox'), p = FD.profiles[pubU];
  box.innerHTML = p ? profHTML(p, '‹ Volver al foro') : '<button type="button" class="btn sm outline" data-back>‹ Volver al foro</button><p class="muted">Este perfil ya no está disponible.</p>';
}
function openPub(uid) {
  if (user && uid === user.uid) { go('perfil'); return; }
  pubU = uid; drawPub(); $$('[data-st]').forEach(x => x.setAttribute('aria-selected', 'false')); $$('[data-sp]').forEach(p => p.hidden = p.dataset.sp !== 'pub');
  $('#pubBox').scrollIntoView({ block: 'start' }); const b = $('#pubBox button'); if (b) b.focus();
}
$('#pubBox').onclick = e => { if (e.target.closest('[data-back]')) { pubU = null; $('[data-st=foro]').click(); } };
function drawCommunity() {
  const P = FD.profiles, box = $('#comBox'); box.hidden = !comOK; if (!comOK) { box.innerHTML = ''; return; }
  if (viewU && P[viewU]) {
    box.innerHTML = profHTML(P[viewU], '‹ Volver a la comunidad');
    return;
  }
  viewU = null;
  const L = Object.entries(P).sort((x, y) => (y[1].dc || 0) - (x[1].dc || 0) || (y[1].ts || 0) - (x[1].ts || 0));
  box.innerHTML = `<article class="panel"><h3>Comunidad TravelBuddy</h3><p class="muted sm">Las personas que están probando la demo. Pulsa una para ver su perfil, su mapamundi y sus logros. ${FB ? '' : 'Ahora mismo solo ves las de este dispositivo.'} <button type="button" class="btn sm outline" data-hide>Ocultar</button></p></article>`
    + (L.length ? `<div class="comg">${L.map(([id, p]) => `<button type="button" class="com" data-u="${esc(id)}"><span class="av">${esc(av(p.n))}</span><span><b>${esc(p.n)}${user && id === user.uid ? ' (tú)' : ''}</b><small>${ttl(rankFor(p.dc || 0))}<br>${Object.values(p.v || {}).length} países · ${Object.values(p.a || {}).length} logros</small></span></button>`).join('')}</div>` : '<p class="muted">Todavía no hay perfiles. Aparecerán aquí en cuanto alguien se registre.</p>');
}
$('#comBox').onclick = e => { const u = e.target.closest('[data-u]'), b = e.target.closest('[data-back]'), hd = e.target.closest('[data-hide]'); if (hd) { comOK = false; viewU = null; drawCommunity(); } else if (u) openProfile(u.dataset.u); else if (b) { viewU = null; drawCommunity(); } };
setInterval(() => { if (user && !document.hidden) refreshForum(); }, FB ? 5000 : 15000);
addEventListener('storage', ev => { if (ev.key === 'tb_forum' && user) refreshForum(); });
/* Mis datos y herramientas de demostración (Configuración) */
$('#delAcc').onclick = async () => {
  if (!await confirmBox('¿Eliminar tu cuenta?', 'Se borrarán tu cuenta y tus datos de este dispositivo (vuelo, logros, mapa) y tu perfil público. Tus posts del foro sin respuestas se borrarán y los que tengan respuestas quedarán como «eliminado». No se puede deshacer.', 'Eliminar mi cuenta')) return;
  await refreshForum(true); for (const p of myPosts()) await deletePost(p.id);
  for (const [pid, rs] of Object.entries(FD.replies)) for (const [id, r] of Object.entries(rs)) if (r.uid === user.uid && !r.del) await deleteReply(pid, id);
  const uid = user.uid, u = users(); delete u[user.email]; store.set('tb_users', u); $('#logout').click();
  try { await F.put('profiles/' + uid, null); } catch (e) {}
};
$('#wipeAll').onclick = async () => {
  if (!await confirmBox('¿Borrar todos los datos de este dispositivo?', 'Se eliminarán todas las cuentas y datos guardados en este navegador. No afecta al foro compartido en línea. No se puede deshacer.', 'Borrar todo')) return;
  try { Object.keys(localStorage).filter(k => k.startsWith('tb_')).forEach(k => localStorage.removeItem(k)); } catch (e) {} location.reload();
};
$('#admCom').onclick = async () => {
  const need = CFG.adminCode || '', er = $('#admErr');
  if (need && $('#admCode').value !== need) { er.textContent = 'Código incorrecto.'; return; }
  er.textContent = ''; await refreshForum(true); comOK = true; viewU = null; drawCommunity(); const b = $('#comBox button'); if (b) b.focus();
};
$('#clearForum').onclick = async () => {
  const need = CFG.adminCode || '', er = $('#admErr');
  if (need && $('#admCode').value !== need) { er.textContent = 'Código incorrecto.'; return; }
  er.textContent = '';
  if (!await confirmBox('¿Limpiar la demo?', FB ? 'Se borrarán TODOS los posts, respuestas y perfiles públicos, y las cuentas de todas las demás personas se eliminarán de sus dispositivos. Tu cuenta se conserva. Los posts de ejemplo se mantienen.' : 'Se borrarán todos los posts, respuestas y perfiles públicos de este dispositivo. Los posts de ejemplo se mantienen.', 'Limpiar todo')) return;
  try { const t = Date.now(); store.set('tb_reset', t); await F.clear(); await F.put('reset', t); $('#admCode').value = ''; psig = ''; await refreshForum(true); er.textContent = 'Demo limpia ✔'; } catch (e) { er.textContent = 'No se pudo limpiar. Revisa la conexión.'; }
};

/* Mapamundi simplificado: [longitud, latitud]. Se dibuja en blanco y negro y se colorea al visitar. */
const LAND = [
  [[-168,66],[-140,70],[-95,72],[-80,68],[-62,60],[-55,50],[-67,44],[-76,35],[-81,25],[-90,29],[-97,26],[-105,22],[-95,16],[-84,10],[-78,8],[-90,14],[-105,20],[-110,30],[-117,32],[-124,40],[-125,49],[-135,58],[-150,60],[-165,60]],
  [[-78,8],[-60,10],[-50,0],[-35,-6],[-40,-22],[-48,-27],[-58,-38],[-66,-46],[-68,-55],[-74,-50],[-73,-38],[-71,-18],[-81,-6],[-80,0]],
  [[-9,37],[-9,43],[-2,48],[-5,50],[5,53],[10,57],[5,62],[15,69],[30,71],[60,69],[80,73],[110,77],[140,72],[170,69],[180,65],[160,60],[155,50],[140,52],[135,43],[128,38],[122,40],[122,30],[110,20],[105,10],[100,2],[98,15],[90,22],[80,15],[72,20],[66,25],[57,26],[56,24],[59,22],[52,16],[43,13],[35,28],[34,31],[36,36],[27,37],[26,41],[20,40],[14,45],[8,44],[3,43],[-2,37]],
  [[-17,21],[-10,30],[-6,36],[10,37],[20,32],[32,31],[35,28],[43,12],[51,12],[40,-2],[40,-15],[35,-25],[27,-34],[18,-34],[12,-18],[9,-2],[9,4],[-8,4],[-17,14]],
  [[114,-22],[122,-18],[131,-12],[142,-11],[146,-19],[153,-27],[150,-37],[141,-38],[131,-31],[115,-34]],
  [[-55,60],[-45,60],[-20,70],[-20,82],[-60,82],[-70,76]]
];
const CO = {
  'España': [[-9,43],[-2,43.5],[3,42],[0,39],[-2,36.5],[-6,36],[-9,37],[-9,41]],
  'Francia': [[-4.5,48.5],[2,51],[8,49],[7.5,44],[3,42.5],[-1.5,43.5],[-1.5,46]],
  'Portugal': [[-9.5,42],[-7,42],[-7,37],[-9,37]],
  'Italia': [[7,44],[13,46.5],[14,43],[18,40],[16,38],[12,41.5],[9,44]],
  'Alemania': [[6,51],[7,53.5],[14,54],[15,51],[13,48],[8,47.5]],
  'Reino Unido': [[-5,50],[1,51],[2,53],[-2,56],[-3,58],[-6,57],[-3,54]],
  'Marruecos': [[-13,28],[-9,35.8],[-2,35],[-2,32],[-8.5,27.5]],
  'Japón': [[130,31],[135,34],[141,38],[142,44],[140,42],[138,37],[132,34]],
  'México': [[-117,32],[-106,31.5],[-97,26],[-97,20],[-90,21],[-87,21],[-91,17],[-92,14.5],[-105,19],[-110,24],[-114,30]],
  'Canadá': [[-141,69],[-95,72],[-80,68],[-62,60],[-55,50],[-67,45],[-83,46],[-95,49],[-123,49],[-130,55],[-141,60]],
  'Estados Unidos': [[-125,49],[-95,49],[-83,46],[-67,45],[-76,35],[-81,25],[-90,29],[-97,26],[-106,31.5],[-117,32],[-124,40]],
  'Brasil': [[-60,5],[-50,0],[-35,-6],[-40,-22],[-48,-27],[-54,-34],[-58,-30],[-58,-17],[-70,-10],[-73,-5]]
};
const pts = a => a.map(([lo, la]) => `${lo + 180},${90 - la}`).join(' ');
const mapSvg = (vis, click) => LAND.map(p => `<polygon class="land" points="${pts(p)}"/>`).join('') + Object.entries(CO).map(([n, p]) => `<polygon class="c ${vis.includes(n) ? 'on' : ''}" ${click ? `data-c="${n}"` : ''} points="${pts(p)}"><title>${n}</title></polygon>`).join('');
function drawWorld() {
  const svg = mapSvg(user.visited, true);
  const btn = Object.keys(CO).map(n => `<button type="button" data-c="${n}" aria-pressed="${user.visited.includes(n)}">${n}</button>`).join('');
  ['world2', 'world3'].forEach(id => $('#' + id).innerHTML = svg); ['myMap', 'myMap2'].forEach(id => $('#' + id).innerHTML = btn);
}
function toggleC(n, only) {
  const i = user.visited.indexOf(n); if (only && i >= 0) return;
  i >= 0 ? user.visited.splice(i, 1) : user.visited.push(n); save(); renderSocial();
}
$('#world2').onclick = $('#world3').onclick = $('#myMap').onclick = $('#myMap2').onclick = e => { const c = e.target.closest('[data-c]'); if (c) toggleC(c.dataset.c); };


/* ---- Vista inmersiva dentro del móvil ---- */
const ICON = { Tiendas: '🛍', Comida: '🍴', Baños: '🚻', VIP: '🛋', Info: 'ℹ️' };
const SVC = [['Tiendas', 'Tiendas'], ['Restaurantes', 'Comida'], ['Salas VIP', 'VIP'], ['Baños', 'Baños'], ['Información', 'Info']];
let noteOff = -1, vz = 1;
function drawImm() {
  const f = curF(), d = WP[4].m - WP[wi].m, t = Math.ceil(d / 80), py = 88 - WP[wi].m / 640 * 74;
  $('#inote').innerHTML = noteOff === wi ? '' : `<span class="ni">🛂</span><span>${WP[wi].ns}</span><button type="button" aria-label="Cerrar aviso">✕</button>`;
  $('#igate').innerHTML = `<span class="gl">✈ Tu puerta de embarque</span><b>${f.gate}</b><span>🚶 ${d ? t + ' min (' + d + ' m)' : '¡Has llegado!'}</span>`;
  $('#imini').innerHTML = `<svg viewBox="0 0 80 100" width="100%" height="100%"><rect width="80" height="100" fill="#ece8e0"/><rect x="8" y="8" width="26" height="22" fill="#d9d3c6"/><rect x="46" y="38" width="26" height="30" fill="#d9d3c6"/><rect x="10" y="62" width="22" height="28" fill="#d9d3c6"/><line x1="40" y1="88" x2="40" y2="14" style="stroke:var(--pin,#8b1e3f)" stroke-width="3"/><circle cx="40" cy="12" r="7" style="fill:var(--pin,#8b1e3f)"/><text x="40" y="15" text-anchor="middle" font-size="9" fill="#fff">✈</text><circle cx="40" cy="${py}" r="6" fill="#1a73e8" stroke="#fff" stroke-width="2"/></svg>`;
  $('#isv').innerHTML = SVC.map(([n, c]) => `<button type="button" data-c="${c}" aria-pressed="${flt === c}"><i>${ICON[c]}</i>${n}</button>`).join('');
  let ps = '';
  if (flt === 'Todo') ps = WP[wi].sv.slice(0, 2).map((x, k) => `<button type="button" class="pill ${k ? 'r' : 'l'}" data-c="${cat(x)}">${ICON[cat(x)]} ${esc(x)} ›</button>`).join('');
  else { let b = null; WP.forEach((w, j) => { if (w.sv.some(x => cat(x) === flt)) { const dd = Math.abs(w.m - WP[wi].m); if (!b || dd < b[1]) b = [j, dd]; } }); if (b) ps = `<button type="button" class="pill l" data-j="${b[0]}">${ICON[flt]} ${flt} · ${b[1] ? b[1] + ' m ' + (WP[b[0]].m > WP[wi].m ? '↑' : '↓') : 'aquí'} ›</button>`; }
  $('#ipills').innerHTML = ps;
}
$('#iback').onclick = () => setFull(false);
$('#inote').onclick = e => { if (e.target.closest('button')) { noteOff = wi; drawImm(); } };
$('#isv').onclick = e => { const b = e.target.closest('button'); if (b) { flt = flt === b.dataset.c ? 'Todo' : b.dataset.c; drawPlan(); drawImm(); } };
$('#ipills').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.j) setWp(+b.dataset.j); else { flt = b.dataset.c; drawPlan(); drawImm(); } };
$('#iloc').onclick = () => { if (!$('#v2d').hidden) { zoom = 1; drawPlan(); } else { yaw = 0; setWp(wi, true); } };
const zm = d => { if (!$('#v2d').hidden) { zoom = Math.max(1, Math.min(2.5, zoom + d * 2)); drawPlan(); } else { vz = Math.max(.8, Math.min(1.6, vz + d)); $('#vp').style.setProperty('--vz', vz); } };
$('#izin').onclick = () => zm(.2); $('#izout').onclick = () => zm(-.2);
$$('.itab button').forEach(b => b.onclick = () => { setFull(false); go(b.dataset.t); });

/* ---- Guía de viaje ---- */
const GL = [['Documentación', '🪪', ['DNI o pasaporte en vigor', 'Requisitos de entrada del destino', 'Seguro de viaje (recomendado)']], ['Equipaje', '🧳', ['Maleta dentro del peso permitido', 'Líquidos en bolsa transparente (máx. 100 ml)', 'Baterías y powerbank en cabina']], ['Digital', '📱', ['Tarjeta de embarque descargada', 'Seguimiento familiar activado']]];
/* Tarea 25 · Elementos propios de «Antes de salir»: user.customChecks = [{ id: 'c…', text, done }].
   Campo nuevo; checked (índices de GL) no cambia. Se guardan con save() como lo demás y cuentan en el progreso (prep). */
const CK_MAX = 12, CK_LEN = 60, GL_N = GL.reduce((n, g) => n + g[2].length, 0);
const prep = () => { const c = user.customChecks || [], tot = GL_N + c.length, done = user.checked.length + c.filter(x => x.done).length; return { tot, done, pct: Math.round(done / tot * 100) }; };
function addCheck(v) {
  const t = String(v || '').replace(/\s+/g, ' ').trim().slice(0, CK_LEN), L = user.customChecks || (user.customChecks = []), lo = t.toLowerCase();
  if (!t) return { err: 'Escribe algo para añadirlo a tu lista.' };
  if (L.length >= CK_MAX) return { err: `Ya tienes ${CK_MAX} cosas propias. Quita alguna para añadir otra.` };
  if (L.some(x => x.text.toLowerCase() === lo) || GL.some(g => g[2].some(x => x.toLowerCase() === lo))) return { err: 'Eso ya está en tu lista.' };
  const id = 'c' + Date.now().toString(36) + L.length; L.push({ id, text: t, done: false }); save(); return { id, text: t };
}
function delCheck(id) { const L = user.customChecks || [], i = L.findIndex(x => x.id === id); if (i < 0) return null; const [x] = L.splice(i, 1); save(); return { text: x.text, next: (L[i] || L[i - 1] || {}).id }; }
function ckSay(t) {
  let l = $('#ckLive'); if (!l) { l = document.createElement('p'); l.id = 'ckLive'; l.className = 'sr'; l.setAttribute('aria-live', 'polite'); l.setAttribute('aria-atomic', 'true'); $('[data-page="guia"]').append(l); }
  clearTimeout(ckSay.t); l.textContent = ''; ckSay.t = setTimeout(() => { l.textContent = t; }, 80);
}
/* Formulario «Añadir algo a tu lista» (lo usan main.js, wow2.js y sencillo.js; p = prefijo de ids) */
function ckForm(p, lbl) {
  const n = (user.customChecks || []).length, left = CK_MAX - n;
  return `<form class="ck-add" novalidate><label class="ck-lbl" for="${p}In">${lbl || 'Añadir algo a tu lista'}</label><div class="ck-row"><input id="${p}In" class="ck-in" type="text" maxlength="${CK_LEN}" autocomplete="off" enterkeyhint="done" aria-describedby="${p}Hint ${p}Err"><button type="submit" class="btn sm ck-go">Añadir</button></div>`
    + `<p class="muted sm ck-hint" id="${p}Hint">${left ? `Hasta ${CK_LEN} caracteres. Puedes añadir ${left === 1 ? '1 cosa más' : left + ' cosas más'}.` : `Has llegado al máximo de ${CK_MAX}. Quita alguna para añadir otra.`}</p><p class="err ck-err" id="${p}Err"></p></form>`;
}
/* Añadir y quitar con el mismo comportamiento en todos los modos: el foco vuelve al campo / va a un sitio lógico, y se anuncia */
function ckSubmit(form, findIn) {
  const inp = $('.ck-in', form), r = addCheck(inp.value);
  if (r.err) { $('.ck-err', form).textContent = r.err; inp.setAttribute('aria-invalid', 'true'); inp.focus(); ckSay(r.err); return; }
  renderGuia(); const ni = findIn(); if (ni) ni.focus(); ckSay(`Añadido: ${r.text}.`);
}
function ckDel(id, findNext) {
  const r = delCheck(id); if (!r) return; renderGuia(); const el = findNext(r.next); if (el) el.focus();
  const p = prep(); ckSay(`Quitado: ${r.text}.` + (p.done === p.tot ? ' ¡Todo listo para volar!' : ''));
}
const GA = [['🕑', 'Llega con tiempo', 'Unas 2 h antes en vuelos europeos y 3 h en intercontinentales.'], ['🧳', 'Facturación', 'Deja tu maleta o haz el check-in online y ve directo a seguridad.'], ['🛂', 'Control de seguridad', 'Líquidos en bolsa y portátil fuera de la mochila.'], ['✈️', 'Embarque', 'Estate en tu puerta unos 40 minutos antes de la salida.']];
const HOTEL = {
  Francia: [['🚆', 'Tren RER B', 'Conecta el aeropuerto con el centro en unos 35 min.'], ['🚕', 'Taxi o VTC', 'Directo a tu hotel; el tiempo depende del tráfico.'], ['🚌', 'Autobús', 'Opción económica con paradas en la ciudad.']],
  Portugal: [['🚇', 'Metro (línea roja)', 'Directo al centro en unos 20 min.'], ['🚕', 'Taxi o VTC', 'El aeropuerto está muy cerca del centro.'], ['🚌', 'Aerobús', 'Autobús aeropuerto–centro con paradas céntricas.']]
};
const FACTS = { Francia: [['Moneda', 'Euro'], ['Idioma', 'Francés'], ['Enchufe', 'Tipo C/E'], ['Hora', 'Igual que España']], Portugal: [['Moneda', 'Euro'], ['Idioma', 'Portugués'], ['Enchufe', 'Tipo C/F'], ['Hora', '1 h menos que España']] };
const REQ = [['Documentación de viaje', 'Lleva DNI o pasaporte en vigor. Comprueba en la web oficial del destino si hacen falta visados o autorizaciones.'], ['Equipaje de mano', 'Revisa medidas y peso de tu aerolínea. Los líquidos, en envases de máx. 100 ml dentro de una bolsa transparente.'], ['Baterías y powerbank', 'Van siempre en cabina, nunca en bodega. Consulta el límite de tu aerolínea.'], ['Menores y personas mayores', 'Si viaja un menor solo, contrata el servicio de la aerolínea y activa el seguimiento familiar.']];
function renderGuia(focusK) {
  const has = !!user.flight, EMPTY = '<article class="panel gcard"><b>Registra tu vuelo</b><p class="muted sm">Añádelo en <b>Mi viaje</b> para ver aquí la información de tu destino.</p></article>', f = curF(), city = f.to.split(' ')[0], c = f.country, { tot, done, pct } = prep(), C = user.customChecks || [];
  $('#gHero').innerHTML = `<div class="ring" style="--p:${pct}"><b>${pct}%</b></div><div><small class="kicker">${has ? 'TU PRÓXIMO VIAJE · ' + curCode : 'TU VIAJE'}</small><h3>${has ? city : 'Sin vuelo registrado'}</h3><p class="muted">${has ? f.from + ' → ' + f.to + ' · Salida ' + f.dep : 'Registra tu vuelo en Mi viaje para ver tu destino.'}</p><p>${done < tot ? `Te faltan <b>${tot - done}</b> puntos por preparar.` : '¡Todo listo para volar!'}</p><div class="row"><button class="btn sm" data-go="mapa">Ver el aeropuerto</button><button class="btn sm outline" data-go="viaje">${has ? 'Mi viaje' : 'Registrar vuelo'}</button></div></div>`;
  let n = 0;
  $('#gCheck').innerHTML = `<h3>Antes de salir</h3><div class="bar-i" role="progressbar" aria-label="Preparación del viaje" aria-valuemin="0" aria-valuemax="${tot}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div><p class="muted sm">${done} de ${tot} completados</p>` + GL.map(([g, ic, its]) => `<h4 class="gt">${ic} ${g}</h4><ul class="check">${its.map(t => { const i = n++; return `<li><label><input type="checkbox" data-k="${i}" ${user.checked.includes(i) ? 'checked' : ''}> ${t}</label></li>`; }).join('')}</ul>`).join('')
    + `<h4 class="gt">✍️ Tus cosas</h4>` + (C.length ? `<ul class="check">${C.map(x => `<li class="ck-own"><label><input type="checkbox" data-k="${esc(x.id)}" ${x.done ? 'checked' : ''}> ${esc(x.text)}</label><button type="button" class="ck-del" data-del="${esc(x.id)}" aria-label="Quitar «${esc(x.text)}»">✕</button></li>`).join('')}</ul>` : '') + ckForm('ck');
  $('#gAir').innerHTML = `<h3>En el aeropuerto</h3><ol class="gsteps">${GA.map(([i, t, d]) => `<li><span class="gi" aria-hidden="true">${i}</span><div><b>${t}</b><p class="muted sm">${d}</p></div></li>`).join('')}</ol><button class="btn sm" data-go="mapa">Recorrerlo en el mapa 3D</button>`;
  $('#gHotel').innerHTML = !has ? EMPTY : HOTEL[c].map(([i, t, d]) => `<article class="panel gcard"><span class="gi" aria-hidden="true">${i}</span><b>${t}</b><p class="muted sm">${d}</p></article>`).join('');
  $('#gCity').innerHTML = !has ? EMPTY : ITIN[c].filter(x => x[2] === 'Sitio').slice(0, 4).map(x => `<article class="panel gcard"><span class="tp">${x[0]}</span><b>${x[1]}</b><p class="muted sm">${x[3]} · ${x[4]}</p></article>`).join('');
  $('#gFacts').innerHTML = !has ? '<h3>Tu destino en 4 datos</h3><p class="muted sm">Registra tu vuelo en <b>Mi viaje</b> para verlo.</p>' : `<h3>${city} en 4 datos</h3><div class="ficha">${FACTS[c].map(([k, v]) => `<div><b>${k}</b>${v}</div>`).join('')}</div>`;
  $('#gReq').innerHTML = `<h3>Reglamentos y requisitos</h3>` + REQ.map(([t, d]) => `<details><summary>${t}</summary><p class="muted sm">${d}</p></details>`).join('');
  renderTips();
  if (focusK !== undefined) { const el = $(`#gCheck [data-k="${focusK}"]`); el && el.focus(); }
}
$('#gCheck').onchange = e => { if (e.target.type !== 'checkbox' || e.target.dataset.k === undefined) return;   // el campo de texto de «Añadir» no es un punto
  if (e.target.dataset.k[0] === 'c') { const x = (user.customChecks || []).find(c => c.id === e.target.dataset.k); if (x) { x.done = e.target.checked; save(); } return renderGuia(e.target.dataset.k); }
  const k = +e.target.dataset.k, i = user.checked.indexOf(k); i >= 0 ? user.checked.splice(i, 1) : user.checked.push(k); user.checks = user.checked.length; save(); renderGuia(k); };
$('#gCheck').addEventListener('submit', e => { e.preventDefault(); ckSubmit(e.target, () => $('#gCheck .ck-in')); });
$('#gCheck').addEventListener('click', e => { const b = e.target.closest('[data-del]'); if (b) ckDel(b.dataset.del, id => (id && $(`#gCheck input[data-k="${id}"]`)) || $('#gCheck .ck-in')); });
$('#main').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !b.closest('.side')) go(b.dataset.go); });


/* ---- Panel de servicios plegable y botón de retroceso ---- */
function setMin(m) { phone.classList.toggle('min', m); const b = $('#ihandle'); b.setAttribute('aria-expanded', !m); b.setAttribute('aria-label', m ? 'Mostrar servicios cerca de ti' : 'Ocultar servicios cerca de ti'); }
let hy = null, hdrag = false;
$('#ihandle').onpointerdown = e => { hy = e.clientY; hdrag = false; e.currentTarget.setPointerCapture(e.pointerId); };
$('#ihandle').onpointerup = e => { if (hy === null) return; const dy = e.clientY - hy; hy = null; if (Math.abs(dy) > 20) { hdrag = true; setMin(dy > 0); } };
$('#ihandle').onclick = () => { if (hdrag) { hdrag = false; return; } setMin(!phone.classList.contains('min')); };
$('#bck').onclick = () => setWp(wi - 1); $('#bck').onpointerdown = e => e.stopPropagation();

/* ---- Tips de TravelBuddy (contenido verificado a 01/12/2026) ----
   Formato: [id, tipo, categoría, emoji, título, descripción, extra, fuente]
   tipo 'v' = vídeo (extra = duración 'm:ss') · tipo 't' = texto (extra = 3 viñetas).
   fuente (opcional) = ['Nombre', 'https://…']. Ids fijos: los favoritos se guardan por id. */
const TIPS = [
  ['t1', 't', 'Documentación', '🪪', 'Lleva copias de tus documentos', 'Haz una foto o copia de tu documentación y guárdala aparte del original. Si lo pierdes, te ahorrará trámites.', ['DNI o pasaporte, y visados', 'Billetes y seguro de viaje', 'Tarjeta sanitaria y carné'], ['Aena', 'https://www.aena.es/es/pasajeros/equipajes-controles/equipaje-mano.html']],
  ['seguridad', 'v', 'Aeropuerto', '🛂', 'Pasa el control de seguridad sin estrés', 'Qué dejar en la bandeja, cómo presentar líquidos y aparatos, y qué ropa elegir.', '1:30', ['Aena', 'https://www.aena.es/es/pasajeros/equipajes-controles/control-seguridad.html']],
  ['t2', 't', 'Equipaje', '🧳', 'Pesa tu maleta en casa', 'Medidas, peso y bultos dependen de tu aerolínea y tu tarifa. Compruébalo y evita pagar en el mostrador.', ['Mira tu reserva o tu aerolínea', 'Deja 1 kg de margen', 'Mide también la maleta de mano'], ['Aena', 'https://www.aena.es/es/pasajeros/equipajes-controles/equipaje-mano.html']],
  ['t6', 't', 'Salud', '🩺', 'Muévete en vuelos de más de 4 horas', 'Estar sentado y quieto más de 4 horas duplica el riesgo de trombos, aunque sigue siendo bajo. Moverte ayuda.', ['Mueve tobillos y piernas', 'Evita la ropa ajustada', '¿Dudas? Consulta a tu médico'], ['OMS', 'https://www.who.int/news/item/29-06-2007-study-results-released-on-travel-and-blood-clots']],
  ['t11', 't', 'Dinero', '💶', 'Retraso o cancelación: hasta 600 €', 'En vuelos de la UE: 250, 400 o 600 € según distancia, salvo causas extraordinarias como el mal tiempo.', ['Retraso de 3 h o más al llegar', 'Te cancelan a menos de 14 días', 'Guarda recibos: comida, hotel'], ['Tu Europa (UE)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_es.htm']],
  ['maleta', 'v', 'Equipaje', '🧳', 'La maleta de mano perfecta', 'Medicinas, documentos y objetos de valor, siempre contigo. Y cómo organizarla.', '2:10', ['Aena', 'https://www.aena.es/es/pasajeros/equipajes-controles/equipaje-mano.html']],
  ['t3', 't', 'Aeropuerto', '🛂', 'Tu puerta puede cambiar: revísala', 'En aeropuertos como Madrid-Barajas no se anuncian puertas ni cambios por megafonía. Mira las pantallas.', ['Mírala al pasar el control', 'Y otra vez antes de embarcar', 'Ten el DNI o pasaporte a mano'], ['Aena Madrid-Barajas', 'https://www.aena.es/es/adolfo-suarez-madrid-barajas/servicios-del-aeropuerto/categorias-y-terminales/zona-de-salidas.html']],
  ['t4', 't', 'Familia', '👪', 'Viaja con mayores: asistencia gratis', 'Si tú o un familiar tenéis movilidad reducida, también por la edad, el aeropuerto os acompaña gratis.', ['Pídela al menos 48 h antes', 'Al reservar o en la app Aena', 'Activa el seguimiento familiar'], ['Seguridad Aérea (AESA)', 'https://www.seguridadaerea.gob.es/es/ambitos/derechos-de-los-pasajeros/otros-contenidos-de-interes/personas-con-movilidad-reducida-pmr']],
  ['t7', 't', 'Equipaje', '🧳', 'Líquidos en cabina: la norma de 100 ml', 'Sigue vigente. Con escáneres nuevos, como en la T4 de Madrid, no los sacas, pero el límite se mantiene.', ['Envases de 100 ml como máximo', 'Bolsa transparente de 1 litro', 'Medicinas exentas, con receta'], ['Aena', 'https://www.aena.es/es/pasajeros/equipajes-controles/equipaje-mano/que-esta-permitido.html']],
  ['hotel', 'v', 'Destino', '🌍', 'Tu primer día: del aeropuerto al hotel', 'Cómo moverte, pagar y conectarte al llegar, sin sustos en la factura del móvil.', '1:45', ['Comisión Europea', 'https://digital-strategy.ec.europa.eu/es/faqs/roaming-questions-answers']],
  ['t9', 't', 'Documentación', '🪪', '¿Vas a Reino Unido? Pasaporte y ETA', 'Con DNI no entras. Necesitas pasaporte y una autorización electrónica (ETA) aprobada, también los niños.', ['Pídela solo en gov.uk o su app', 'Tasa oficial: 20 libras', 'Mínimo 3 días laborables antes'], ['Asuntos Exteriores', 'https://www.exteriores.gob.es/es/ServiciosAlCiudadano/Paginas/Detalle-recomendaciones-de-viaje.aspx?trc=Reino%2BUnido']],
  ['t8', 't', 'Equipaje', '🧳', 'Powerbank: nuevas normas desde 2026', 'Desde el 27 de marzo de 2026 hay reglas nuevas. No puedes cargarlos durante el vuelo.', ['Máximo 2 por persona', 'En cabina, nunca facturados', 'Más de 100 Wh: según aerolínea'], ['Aviación Civil UK', 'https://caa.co.uk/commercial-industry/airlines/dangerous-goods/changes-to-rules-on-the-carriage-of-lithium-cellsbatteries-and-power-banks']],
  ['t10', 't', 'Salud', '🩺', 'Pide la Tarjeta Sanitaria Europea', 'Gratis. Sanidad pública en UE, Noruega, Islandia, Liechtenstein, Suiza y Reino Unido. No sustituye al seguro.', ['Llega a casa en unos 5 días', 'Suele valer 2 años: revísala', '¿Sales ya? Pide el provisional'], ['Seguridad Social', 'https://revista.seg-social.es/-/como-obtener-la-tarjeta-sanitaria-europea']],
  ['t5', 't', 'Destino', '🌍', 'Descarga todo y revisa tus datos', 'Ten billetes y mapas sin conexión. En la UE usas datos como en casa; fuera y en el avión puede salir caro.', ['Billete y mapas, sin conexión', 'UE: como en casa hasta 2032', 'Reino Unido: según tu operador'], ['Comisión Europea', 'https://digital-strategy.ec.europa.eu/es/faqs/roaming-questions-answers']],
  ['t12', 't', 'Familia', '👪', 'Menor que viaja sin sus padres', 'Un menor español residente en España que sale sin sus padres o tutores necesita su autorización.', ['En Policía o Guardia Civil', 'Vale 90 días desde su emisión', 'El menor no tiene que ir'], ['Guardia Civil', 'https://web.guardiacivil.es/export/sites/guardiaCivil/documentos/pdfs/2024/FAQ_autorizacion_viaje_menores.pdf']]
];
let tcat = 'Todos';
function renderTips() {
  const cats = ['Todos', 'Guardados', ...new Set(TIPS.map(t => t[2]))];
  $('#tChips').innerHTML = cats.map(c => `<button type="button" aria-pressed="${c === tcat}">${c}${c === 'Guardados' ? ' (' + user.favs.length + ')' : ''}</button>`).join('');
  const l = TIPS.filter(t => tcat === 'Todos' || (tcat === 'Guardados' ? user.favs.includes(t[0]) : t[2] === tcat));
  $('#gTips').innerHTML = l.map(([id, ty, c, ic, t, d, x, f]) => { const fv = user.favs.includes(id); return `<article class="panel tcard">${ty === 'v' ? `<div class="vcard" data-id="${id}"><button type="button" class="vplay" data-v="${id}" aria-label="Reproducir vídeo: ${t}">▶</button><span class="vdur">${x}</span></div>` : ''}<span class="tp">${ic} ${c}</span><b>${t}</b><p class="muted sm">${d}</p>${ty === 't' ? `<ul class="tl">${x.map(i => `<li>${i}</li>`).join('')}</ul>` : ''}${f ? `<p class="muted sm tsrc">Fuente: <a href="${esc(f[1])}" target="_blank" rel="noopener" aria-label="Fuente: ${esc(f[0])} (se abre en una pestaña nueva)">${esc(f[0])} <span aria-hidden="true">↗</span></a></p>` : ''}<button type="button" class="favb" data-f="${id}" aria-pressed="${fv}">${fv ? '♥ Guardado' : '♡ Guardar'}</button></article>`; }).join('') || '<p class="muted">Aún no has guardado ningún tip.</p>';
}
$('#tChips').onclick = e => { const b = e.target.closest('button'); if (b) { tcat = b.textContent.replace(/ \(\d+\)$/, ''); renderTips(); } };
$('#gTips').onclick = e => {
  const f = e.target.closest('[data-f]'), v = e.target.closest('[data-v]');
  if (f) { const i = user.favs.indexOf(f.dataset.f); i >= 0 ? user.favs.splice(i, 1) : user.favs.push(f.dataset.f); save(); renderTips(); const nb = $(`[data-f="${f.dataset.f}"]`); (nb || $('#tChips [aria-pressed=true]') || $('#tChips button')).focus(); }
  if (v) { const card = v.closest('.vcard'), id = v.dataset.v, vid = document.createElement('video'); vid.controls = true; vid.autoplay = true; vid.src = `assets/videos/${id}.mp4`;
    vid.onerror = () => { card.innerHTML = '<p class="vmiss">Vídeo disponible próximamente.</p>'; };
    card.innerHTML = ''; card.append(vid); }
};


/* ---- Vista móvil de toda la aplicación ---- */
function setMview(on) {
  document.body.classList.toggle('mview', on); store.set('tb_mview', on);
  const b = $('#viewBtn'); b.textContent = on ? '🖥' : '📱'; b.setAttribute('aria-pressed', on);
  const l = on ? 'Cambiar a vista de PC' : 'Cambiar a vista de móvil'; b.setAttribute('aria-label', l); b.title = l;
  if (!$('[data-page=mapa]').hidden) drawMapa();
  if (!tut.hidden) drawTut();
  if (user) paintTitle();
}
$('#viewBtn').onclick = () => setMview(!document.body.classList.contains('mview'));

/* ---- Buddy, el asistente de viaje (respuestas predefinidas) ---- */
const nz = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const CITY = {
  Francia: t => /llegar|hotel|metro|tren|taxi|transporte|centro|rer/.test(t) ? 'Desde el aeropuerto <b>Charles de Gaulle (CDG)</b>, el <b>tren RER B</b> te lleva al centro en unos 35 min. También hay taxi/VTC y autobuses. El tren es la opción más previsible.' : /comer|comida|restaur|cena|desayun/.test(t) ? 'Prueba los bistrós de <b>Le Marais</b> y desayuna croissant y baguette en una panadería. Reserva mesa en fin de semana: muchas cocinas cierran pronto.' : /consejo|tip|cuidado|robo|carterista|ahorr|entrada|reserv|enchufe|moneda/.test(t) ? 'Reserva con antelación la <b>Torre Eiffel</b> y el <b>Louvre</b>, cuida tus pertenencias en zonas turísticas y transporte, y lleva calzado cómodo. Moneda: euro. Enchufe: tipo C/E.' : 'En París no te pierdas la <b>Torre Eiffel</b> (reserva y ve temprano), el <b>Louvre</b> (entrada con hora fija), un <b>crucero por el Sena</b> al atardecer, <b>Montmartre y Sacré-Cœur</b> y una cena en <b>Le Marais</b>. Tienes el plan completo en <b>Mi viaje → Generar con IA</b>.',
  Portugal: t => /llegar|hotel|metro|tren|taxi|transporte|centro|aerobus/.test(t) ? 'El <b>metro (línea roja)</b> conecta el aeropuerto con el centro en unos 20 min. También hay taxi/VTC y el Aerobús. Con maleta, el metro es lo más cómodo.' : /comer|comida|restaur|cena|desayun|pasteis/.test(t) ? 'Prueba los <b>pastéis de Belém</b>, el <b>Time Out Market</b> y el marisco en Baixa o Alfama. Para cenar con fado, reserva con antelación.' : /consejo|tip|cuidado|robo|carterista|ahorr|entrada|reserv|enchufe|moneda/.test(t) ? 'Lleva calzado cómodo (hay muchas cuestas), cuida tus pertenencias en el tranvía 28 y evita las horas punta. Moneda: euro. Enchufe: tipo C/F. Hora: 1 h menos que en España.' : 'En Lisboa: <b>Torre de Belém</b> y Jerónimos, <b>Alfama</b> y el castillo de São Jorge, un paseo en el <b>tranvía 28</b>, el atardecer en el <b>Miradouro da Senhora do Monte</b> y una cena con fado. El plan completo está en <b>Mi viaje → Generar con IA</b>.'
};
const KB = [
  [['liquid', '100 ml', '100ml', 'botella', 'perfume', 'champu', 'gel ', 'crema', 'agua'], 'Los líquidos, geles y cremas de cabina deben ir en envases de <b>máx. 100 ml</b>, dentro de <b>una bolsa transparente</b> reutilizable de 1 litro, y sacarla de la mochila en el control. Lo que compras después del control (duty free) va en bolsa sellada. 💧'],
  [['equipaje de mano', 'cabina', 'mochila', 'maleta de mano', 'medidas', '55x40', 'bulto'], 'Las medidas y el peso del equipaje de cabina <b>dependen de tu aerolínea</b>. Con frecuencia son unos 55×40×20 cm y entre 8 y 10 kg, pero compruébalo en tu reserva. Algunas tarifas básicas solo incluyen un objeto pequeño bajo el asiento. 🧳'],
  [['facturar', 'facturada', 'bodega', '23 kg', '20 kg', 'peso', 'kilos', 'sobrepeso', 'pesar'], 'El equipaje facturado suele tener un límite de entre <b>20 y 23 kg</b> según la tarifa. Pésalo en casa y deja 1 kg de margen: pagar el exceso en el mostrador sale caro. ⚖️'],
  [['bateria', 'powerbank', 'power bank', 'cargador portatil', 'litio'], 'Las baterías externas (<b>powerbank</b>) van siempre en <b>cabina</b>, nunca en bodega. Hasta 100 Wh no necesitas permiso; entre 100 y 160 Wh requieren aprobación de la aerolínea. 🔋'],
  [['documento', 'pasaporte', 'dni', 'visado', 'visa ', 'vigencia', 'caducidad', 'requisitos de entrada', 'eta'], 'Lleva <b>DNI o pasaporte en vigor</b>. Dentro del espacio Schengen suele bastar el DNI, pero en otros destinos (como Reino Unido) hace falta pasaporte, y algunos exigen vigencia mínima, visado o autorización electrónica. Confírmalo en la web oficial del destino. 🪪'],
  [['menor', 'nino', 'nina', 'hijo', 'hija', 'autorizacion de los padres', 'no acompanado'], 'Si viaja un <b>menor solo</b>, contrata el servicio de menor no acompañado de la aerolínea y consulta si hace falta autorización de los padres según el destino. Activa el <b>seguimiento familiar</b> de TravelBuddy para ver cada fase del viaje. 👧'],
  [['abuel', 'mayor', 'movilidad', 'silla de ruedas', 'asistencia', 'discapacidad', 'pmr'], 'Las personas con movilidad reducida pueden pedir <b>asistencia gratuita en el aeropuerto</b>. Conviene solicitarla a la aerolínea con al menos 48 horas de antelación. Con el <b>seguimiento familiar</b>, sus familiares verán cada fase. 🤝'],
  [['mascota', 'perro', 'gato', 'animal'], 'Las condiciones para viajar con mascotas <b>dependen de la aerolínea y del destino</b> (transportín, peso, microchip, cartilla sanitaria). Consúltalo con tiempo, porque las plazas suelen ser limitadas. 🐾'],
  [['cuanto antes', 'antelacion', 'que hora llegar', 'cierre', 'cuando llegar', 'llegar al aeropuerto', 'horas antes', 'a que hora'], 'Recomendamos llegar <b>unas 2 horas antes</b> en vuelos europeos y <b>3 horas</b> en intercontinentales. La mayoría cierra la facturación entre 40 y 60 minutos antes y el embarque empieza unos 40 minutos antes. 🕑'],
  [['retraso', 'cancel', 'compensacion', 'perdi el vuelo', 'perdido', 'reclam'], 'Si tu vuelo se retrasa o se cancela, habla con la aerolínea: en la UE tienes derecho a asistencia y, según el caso, a una compensación. Guarda tu tarjeta de embarque y tu reserva para reclamar. 📄'],
  [['seguridad', 'control', 'portatil', 'escaner', 'cinturon', 'zapatos'], 'En el control de seguridad prepara la <b>tarjeta de embarque</b>, saca la bolsa de líquidos y los dispositivos grandes (portátil, tablet) si te lo piden, y vacía los bolsillos. Con ropa sin metal irás más rápido. 🛂'],
  [['prohibido', 'permitido', 'puedo llevar', 'cuchillo', 'tijera', 'arma', 'alcohol', 'comida'], 'En cabina no puedes llevar objetos cortantes grandes, armas ni más de 100 ml por envase de líquidos. La comida sólida suele estar permitida, pero revisa las normas del destino (algunos países restringen productos frescos). 🚫'],
  [['mi puerta', 'mi vuelo', 'mi terminal', 'mi embarque', 'mi avion', 'a que hora sale', 'cual es mi'], () => { if (!user.flight) return 'Aún no has registrado ningún vuelo. Escribe tu número en <b>Mi viaje</b> (por ejemplo TB1234) y te diré tu puerta y tu terminal. ✈️'; const f = curF(); return `Tu vuelo <b>${curCode}</b> (${f.from} → ${f.to}) sale a las <b>${f.dep}</b> desde la <b>terminal ${f.terminal}</b>${f.gate ? `, puerta <b>${f.gate}</b>` : ' (la puerta aún no está asignada)'}. Míralo en el <b>Mapa</b> para ver cuánto tardas en llegar. ✈️`; }],
  [['mi destino', 'donde voy', 'a donde voy', 'mi ciudad'], t => user.flight ? CITY[curF().country](t) : 'Aún no sé a dónde viajas: registra tu vuelo en <b>Mi viaje</b>. Mientras tanto, puedo hablarte de <b>París</b> o <b>Lisboa</b>.'],
  [['travelbuddy', 'la app', 'aplicacion', 'seguimiento familiar', 'mapa 3d', 'logros', 'itinerario', 'como funciona', 'que puedes hacer', 'que haces'], 'TravelBuddy te acompaña antes, durante y después del viaje: <b>guías</b>, datos de tu <b>vuelo y avión</b>, <b>itinerario</b> con o sin IA, <b>mapa 2D y 3D</b> del aeropuerto, <b>seguimiento familiar</b>, foro y logros. 🌍'],
  [['paris', 'francia', 'eiffel', 'louvre', 'cdg', 'charles de gaulle'], CITY.Francia],
  [['lisboa', 'portugal', 'belem', 'alfama'], CITY.Portugal],
  [['consejo', 'recomendacion', 'tips', 'trucos', 'ahorrar', 'seguro de viaje', 'carterista', 'robo', 'que llevar', 'que meto'], 'Mis consejos: haz <b>copias digitales</b> de tu documentación, descarga billetes y mapas sin conexión, contrata un <b>seguro de viaje</b>, avisa a tu banco si viajas fuera y no dejes tus objetos de valor a la vista. Tienes más en <b>Guía → Tips de TravelBuddy</b>. 💡'],
  [['hotel', 'alojamiento', 'taxi', 'transporte', 'centro'], t => user.flight ? CITY[curF().country]('llegar ' + t) : 'Registra tu vuelo en <b>Mi viaje</b> y te diré cómo llegar al hotel; o pregúntame por <b>París</b> o <b>Lisboa</b>.'],
  [['reglamento', 'normas', 'reglas', 'que necesito', 'requisitos'], 'Puedo ayudarte con: <b>líquidos</b>, <b>equipaje de mano y facturado</b>, <b>baterías</b>, <b>documentación</b>, <b>menores</b>, <b>personas mayores</b>, <b>mascotas</b> y <b>seguridad</b>. ¿Sobre cuál quieres saber? 📋'],
  [['hola', 'buenas', 'hey', 'buenos dias', 'buenas tardes', 'buenas noches'], '¡Hola! 👋 ¿En qué puedo ayudarte con tu viaje?'],
  [['gracias', 'genial', 'perfecto', 'vale'], '¡De nada! Si necesitas algo más, aquí estoy. ✈️']
];
const NOSE = 'Todavía no tengo esa respuesta 🤔. Prueba a preguntarme por <b>normas</b> (líquidos, equipaje, baterías, documentación), por <b>destinos</b> (París o Lisboa) o por <b>consejos de viaje</b>. Para normas oficiales, consulta a tu aerolínea.';
function answer(raw) {
  const t = nz(raw) + ' '; let best = null, bs = 0;
  KB.forEach(([k, a]) => { const sc = k.filter(w => t.includes(w)).length; if (sc > bs) { bs = sc; best = a; } });
  return best ? (typeof best === 'function' ? best(t) : best) : NOSE;
}
const chat = $('#chat'), msgs = $('#cmsgs');
const say = (who, html) => { const d = document.createElement('div'); d.className = 'cm ' + who; d.innerHTML = html; msgs.append(d); msgs.scrollTop = msgs.scrollHeight; return d; };
function ask(text) {
  text = text.trim(); if (!text) return; say('u', esc(text));
  const t = say('b t', 'Buddy está escribiendo…');
  setTimeout(() => { t.remove(); say('b', answer(text)); }, 450 + Math.random() * 350);
}
$('#cchips').innerHTML = ['¿Qué líquidos puedo llevar?', '¿Puedo llevar un powerbank?', '¿Qué ver en mi destino?', '¿Cuál es mi puerta?', 'Viajo con un menor', 'Consejos para viajar'].map(c => `<button type="button" class="fcb">${c}</button>`).join('');
$('#cchips').onclick = e => { const b = e.target.closest('button'); if (b) ask(b.textContent); };
$('#cform').onsubmit = e => { e.preventDefault(); ask($('#cin').value); $('#cin').value = ''; };
function setChat(on) {
  chat.hidden = !on; $('#chatfab').setAttribute('aria-expanded', on); $('#chatfab').hidden = on || !chatOn;
  if (on) { if (!msgs.children.length) say('b', `¡Hola, ${esc(user.name)}! Soy <b>Buddy</b>, tu asistente de viaje. Pregúntame por el reglamento, por recomendaciones o por los sitios que vas a visitar. ✈️`); $('#cin').focus(); } else $('#chatfab').focus();
}
$('#chatfab').onclick = () => setChat(true); $('#chatx').onclick = () => setChat(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !chat.hidden) setChat(false); });


/* ---- Títulos de viajero (según los logros completados) ---- */
const RANKS = [[0, '🌱', 'Viajero novato'], [2, '🧭', 'Explorador'], [4, '🎒', 'Viajero curtido'], [6, '🌍', 'Trotamundos'], [8, '🏆', 'Leyenda TravelBuddy']];
const AT = { 'Lucía M.': 0, 'Carlos R.': 3, 'Marta S.': 1, 'Jorge P.': 2, 'Ana T.': 4, 'Elena V.': 1, 'David L.': 3, 'Sofía G.': 2, 'Pablo N.': 0, 'Irene C.': 1, 'Hugo F.': 0, 'Nerea B.': 2, 'Raúl A.': 3, 'Clara D.': 1, 'Tomás R.': 2 };
const rankFor = n => RANKS.filter(r => n >= r[0]).pop();
const ttl = r => `<span class="ttl">${r[1]} ${r[2]}</span>`;
const doneCount = () => ACH.filter(a => Math.min(a[3](), a[4]) >= a[4]).length;
function renderRank(done) {
  const r = rankFor(done), nx = RANKS.find(x => x[0] > done);
  $('#perfTitle').innerHTML = ttl(r);
  $('#rankCard').innerHTML = `<h3>Tu título de viajero</h3><p class="rank">${r[1]} <b>${r[2]}</b></p>` + (nx ? `<p class="muted sm">Desbloqueas <b>${nx[1]} ${nx[2]}</b> al completar ${nx[0]} logros (te ${nx[0] - done === 1 ? 'falta 1' : 'faltan ' + (nx[0] - done)}).</p><div class="bar-i" role="progressbar" aria-label="Progreso hacia el siguiente título" aria-valuemin="0" aria-valuemax="${nx[0]}" aria-valuenow="${done}"><i style="width:${(done - r[0]) / (nx[0] - r[0]) * 100}%"></i></div>` : '<p class="muted sm">¡Has alcanzado el título máximo!</p>') + `<div class="ranks">${RANKS.map(x => `<span class="${done >= x[0] ? 'on' : ''}">${done >= x[0] ? x[1] : '🔒'} ${x[2]} · ${x[0]}</span>`).join('')}</div><p class="muted sm">Tu título aparece junto a tu nombre en el foro.</p>`;
}

/* ---- Inicio: próximo vuelo ---- */
let banOff = false;
function renderHome() {
  const has = !!user.flight; $('#heroBox').hidden = has; $('#nextF').hidden = !has;
  if (has) { const f = FLIGHTS[user.flight];
    $('#nextF').innerHTML = `<span class="gi" aria-hidden="true"><svg class="ic"><use href="#i-flight"/></svg></span><div><small class="muted">TU PRÓXIMO VUELO · ${user.flight}</small><b>${f.from} → ${f.to}</b><span class="muted sm">${f.dep} · Terminal ${f.terminal}${f.gate ? ' · Puerta ' + f.gate : ''} · ${f.status}</span><div class="fstats"><span><small>Puerta</small><b>${f.gate}</b></span><span><small>Terminal</small><b>${f.terminal}</b></span><span><small>Sale</small><b>${f.dep}</b></span></div></div><button class="btn sm" data-go="mapa" type="button">Ir a mi puerta</button>`; }
  const { tot, done, pct } = prep(), tip = TIPS[new Date().getDate() % TIPS.length], dn = doneCount(), rk = rankFor(dn);
  $('#mobTop').innerHTML = `<p class="mgreet">Hola, <b>${esc(user.name)}</b> 👋<span>${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</span></p>` + (banOff ? '' : `<div class="mban"><span class="mi"><svg class="ic" aria-hidden="true"><use href="#i-bell"/></svg></span><button type="button" class="go" data-go="${has ? 'guia' : 'viaje'}">${has ? 'Prepara tu pasaporte o DNI para el embarque' : 'Registra tu vuelo para recibir avisos de tu viaje'}</button><button type="button" class="x" aria-label="Cerrar aviso">✕</button></div>`);
  $('#mobSvc').innerHTML = `<div class="msh"><b>Servicios cerca de ti</b><button type="button" class="lnk" data-go="mapa">Ver mapa ›</button></div><div class="isv">${SVC.map(([n, c]) => `<button type="button" data-c="${c}"><i>${ICON[c]}</i>${n}</button>`).join('')}</div>`;
  $('#mobBot').innerHTML = `<article class="panel mprep"><div class="ring" style="--p:${pct}"><b>${pct}%</b></div><div><b>Tu preparación</b><p class="muted sm">${done} de ${tot} puntos listos${done < tot ? '' : ' · ¡todo listo!'}</p><button class="btn sm" data-go="guia" type="button">${done < tot ? 'Continuar' : 'Ver la guía'}</button></div></article><article class="panel mtip"><span class="tp">${tip[3]} Tip del día · ${tip[2]}</span><b>${tip[4]}</b><p class="muted sm">${tip[5]}</p><button class="lnk" data-go="guia" type="button">Ver más tips ›</button></article><button class="mrank" data-go="perfil" type="button"><span>${rk[1]} ${rk[2]}</span><small>${dn}/${ACH.length} logros ›</small></button>`;
}
$('#mobTop').onclick = e => { if (e.target.closest('.x')) { banOff = true; renderHome(); } };
$('#mobSvc').onclick = e => { const b = e.target.closest('.isv button'); if (b) { flt = b.dataset.c; go('mapa'); showView(true); } };

/* ---- Campana de notificaciones (vista móvil) ---- */
function renderNotifs() {
  const L = [], { tot, done } = prep();
  if (user.flight) { const f = FLIGHTS[user.flight]; L.push(['✈️', `Tu vuelo ${user.flight} sale a las ${f.dep}${f.gate ? ' · puerta ' + f.gate : ' · puerta por asignar'}`, 'mapa']); L.push(['ℹ️', `Estado del vuelo: ${f.status}`, 'viaje']); }
  else L.push(['✈️', 'Registra tu vuelo en Mi viaje para recibir avisos de tu puerta', 'viaje']);
  if (done < tot) L.push(['📋', `Te ${tot - done === 1 ? 'falta 1 punto' : 'faltan ' + (tot - done) + ' puntos'} por preparar en la Guía`, 'guia']);
  L.push(['💬', 'Pregunta a Buddy sobre normas y recomendaciones', 'chat']);
  $('#notif').innerHTML = '<b>Notificaciones</b>' + L.map(([i, t, g]) => `<button type="button" data-g="${g}"><span>${i}</span>${t}</button>`).join('');
}
function setNotif(on) { $('#notif').hidden = !on; $('#bellBtn').setAttribute('aria-expanded', on); if (on) renderNotifs(); }
$('#bellBtn').onclick = () => setNotif($('#notif').hidden);
$('#notif').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; setNotif(false); if (b.dataset.g === 'chat') { if (chatOn) setChat(true); } else go(b.dataset.g); };
document.addEventListener('click', e => { if (!$('#notif').hidden && !e.target.closest('#notif,#bellBtn')) setNotif(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#notif').hidden) { setNotif(false); $('#bellBtn').focus(); } });

/* ---- Configuración: accesibilidad, chatbot, tema y vista ---- */
let acc = store.get('tb_acc', 'normal'), chatOn = store.get('tb_chat', true);
const MODES = [['sencillo', 'Modo sencillo', 'Textos grandes, más contraste, menos opciones y pasos guiados en cada pantalla.'], ['normal', 'Modo normal', 'La experiencia estándar de TravelBuddy.'], ['avanzado', 'Modo avanzado', 'Más datos del vuelo (duración y distancia), atajos de teclado y toda la información disponible.']];
['#detBtn', '#det', '#itinForm', '#fchips', '#tChips', '#socStats', '#perfStats', '#gFacts', '.mapui .chips'].forEach(q => $$(q).forEach(e => e.classList.add('adv')));
const applyAcc = () => { document.documentElement.dataset.acc = acc; };
const applyChat = () => { if (!chatOn) chat.hidden = true; $('#chatfab').hidden = !chatOn || !chat.hidden; };
function renderConfig() {
  $('#accRg').innerHTML = MODES.map(([k, t, d]) => `<button type="button" class="rad" role="radio" aria-checked="${acc === k}" data-m="${k}"><span class="dot"></span><span><b>${t}</b> ${acc === k ? '<span class="badge">Activo</span>' : ''}<br><small class="muted">${d}</small></span></button>`).join('');
  $('#chatSw').setAttribute('aria-checked', chatOn); $('#chatSt').textContent = chatOn ? 'Activado: verás el botón 💬 en una esquina.' : 'Desactivado: Buddy no aparecerá.';
  $('#cfgTheme').textContent = document.documentElement.dataset.theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
  $('#cfgView').textContent = document.body.classList.contains('mview') ? 'Cambiar a vista de PC' : 'Cambiar a vista móvil';
}
$('#accRg').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; acc = b.dataset.m; store.set('tb_acc', acc); applyAcc(); renderConfig(); $(`[data-m="${acc}"]`).focus(); };
$('#chatSw').onclick = () => { chatOn = !chatOn; store.set('tb_chat', chatOn); applyChat(); renderConfig(); };
$('#cfgTheme').onclick = () => { themeBtn.click(); renderConfig(); };
$('#cfgView').onclick = () => { $('#viewBtn').click(); renderConfig(); };
document.addEventListener('keydown', e => {
  if (acc !== 'avanzado' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#shell').hidden) return;
  const k = e.key.toLowerCase(), pg = ['home', 'guia', 'viaje', 'mapa', 'social', 'perfil'];
  if (/^[1-6]$/.test(k)) go(pg[k - 1]); else if (k === 'o') go('config'); else if (k === 'c' && chatOn) setChat(chat.hidden); else if (k === 't') themeBtn.click(); else if (k === 'm') $('#viewBtn').click();
});
applyAcc(); applyChat();

/* ---- Arranque: recuperar sesión ---- */
const s = store.get('tb_session', null); if (s && users()[s]) { user = norm(users()[s]); showDash(); }

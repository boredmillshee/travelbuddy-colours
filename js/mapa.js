/* =====================================================================
   TravelBuddy · capa «mapa» (encargo 02/12 tarde, puntos 3 y 8).
   Vista normal del mapa (sin pantalla completa) con calma y jerarquía:
   tarjeta con tu puerta → cartel «Siguiente» → plano → lo demás recogido.
   Solo AÑADE nodos (clase .mp) y envuelve drawMapa; no mueve nada salvo
   #info delante de #notes. La pantalla completa no se toca.
   En modo sencillo los nodos .mp se ocultan por CSS (otra capa lo gestiona).
   Quitar su <script> y el <link> de css/mapa.css deja el mapa como antes.
   ===================================================================== */
(() => {
  const $ = s => document.querySelector(s);
  const sec = $('[data-page=mapa]'), info = $('#info'), notes = $('#notes'), v2d = $('#v2d');
  if (!sec || !info || !notes || typeof drawMapa !== 'function') return;
  const mk = (tag, cls, html) => { const n = document.createElement(tag); n.className = cls; if (html) n.innerHTML = html; return n; };
  const set = (n, t) => { if (n.textContent !== t) n.textContent = t; };   // sin reescribir si no cambia (lector y foco)

  /* 1. La tarjeta (#info) va primero */
  notes.before(info);

  /* 2. Cartel «Siguiente» (señalética de aeropuerto) y documentación recogida */
  const sign = mk('div', 'mp mp-sign', `<span class="mp-arr" aria-hidden="true">↑</span>
    <p class="mp-st" role="status" aria-live="polite"><small></small><b></b><span></span></p>
    <button type="button" class="mp-go">Avanzar</button>`);
  const demo = mk('p', 'mp mp-demo', 'Aeropuerto de demostración. Registra tu vuelo en <button type="button" class="lnk" data-go="viaje">Mi viaje</button> para ver tu puerta real.');
  const doc = mk('details', 'mp mp-doc', '<summary><span aria-hidden="true">📄</span> <b></b></summary><div></div>');
  info.after(sign, demo, doc);
  sign.querySelector('.mp-go').onclick = () => setWp(wi + 1);

  /* 3. «Tu recorrido»: una línea de 5 puntos; la lista completa, al desplegar */
  const steps = $('#steps'), h3 = steps && steps.previousElementSibling;
  const route = mk('button', 'mp mp-route', '<span class="mp-dots" aria-hidden="true"></span><b></b><em aria-hidden="true">⌄</em>');
  route.type = 'button'; route.setAttribute('aria-expanded', 'false'); route.setAttribute('aria-controls', 'steps');
  if (h3) h3.before(route);
  route.onclick = () => { const on = !sec.classList.contains('mp-steps'); sec.classList.toggle('mp-steps', on); route.setAttribute('aria-expanded', on); };

  /* 4. Plano 2D: buscador y filtros recogidos tras «Buscar» */
  const find = mk('button', 'mp mp-find', '<span aria-hidden="true">🔍</span> Buscar');
  find.type = 'button'; find.setAttribute('aria-expanded', 'false'); find.setAttribute('aria-controls', 'msearch');
  v2d.prepend(find);
  const openFind = on => { v2d.classList.toggle('mp-find-on', on); find.setAttribute('aria-expanded', on); };
  find.onclick = () => { const on = !v2d.classList.contains('mp-find-on'); openFind(on); if (on) $('#msearch').focus(); };
  $('#msearch').addEventListener('keydown', e => { if (e.key === 'Escape' && !e.target.value) { openFind(false); find.focus(); } });

  /* 5. Al salir de pantalla completa con Esc, el foco vuelve a un botón visible */
  const phone = $('.phone');
  new MutationObserver(() => {
    if (phone.classList.contains('full')) return;
    const a = document.activeElement;
    if (a && a.classList.contains('exp') && !a.offsetParent) { const e = [...document.querySelectorAll('.exp')].find(b => b.offsetParent); if (e) e.focus(); }
  }).observe(phone, { attributes: true, attributeFilter: ['class'] });

  function paint() {
    const f = curF(), nx = WP[wi + 1], d = nx ? nx.m - WP[wi].m : 0, st = sign.querySelector('.mp-st');
    sign.classList.toggle('mp-done', !nx);
    set(sign.querySelector('.mp-arr'), nx ? '↑' : '✓');
    set(st.querySelector('small'), nx ? 'Siguiente' : 'Has llegado');
    set(st.querySelector('b'), nx ? wn(wi + 1) : (f.gate ? `Puerta ${f.gate}` : 'Tu puerta'));
    set(st.querySelector('span'), nx ? `${d} m · ${Math.max(1, Math.ceil(d / 80))} min` : 'El embarque empieza unos 40 min antes');
    const go = sign.querySelector('.mp-go'); go.hidden = !nx; if (nx) go.setAttribute('aria-label', `Avanzar a ${wn(wi + 1)}`);
    demo.hidden = !!(typeof user !== 'undefined' && user && user.flight);
    set(doc.querySelector('summary b'), `Qué tener a mano en ${wn(wi)}`);
    const body = `<p>${WP[wi].doc}</p>` + (nx ? `<p><b>En ${esc(wn(wi + 1))}:</b> ${nx.doc}</p>` : '');
    const box = doc.querySelector('div'); if (box.innerHTML !== body) box.innerHTML = body;
    route.querySelector('.mp-dots').innerHTML = WP.map((_, i) => `<i class="${i < wi ? 'ok' : i === wi ? 'now' : ''}"></i>`).join('');
    set(route.querySelector('b'), `Tu recorrido · ${wi + 1} de ${WP.length}`);
    if (typeof q !== 'undefined' && (q || flt !== 'Todo')) openFind(true);   // con búsqueda o filtro activo, a la vista
  }
  const base = drawMapa;
  window.drawMapa = function () { const r = base.apply(this, arguments); try { paint(); } catch (e) { console.error('[mapa]', e); } return r; };
})();

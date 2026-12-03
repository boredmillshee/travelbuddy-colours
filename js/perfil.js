/* =====================================================================
   TravelBuddy · capa «perfil» (tarea 29). Se carga después de social.js y antes de ajustes.js.
   Idea: la cabecera del Perfil es la TARJETA DE VIAJERO FRECUENTE del club TravelBuddy; su color
   cambia con el título (nivel). Logros = pegatinas de maleta; mapamundi = mapa de rutas desde Madrid.
   Solo añade clases y adornos decorativos (aria-hidden). No mueve ni cambia nodos que use la lógica:
   quitar su <link> y su <script> devuelve el Perfil a como estaba. En modo sencillo, perfil.css no aplica.
   ===================================================================== */
(() => {
  const d = document, q = (s, r = d) => r.querySelector(s);
  const sec = q('[data-page=perfil]'), prof = sec && q('.prof', sec);
  if (!sec || !prof) return;
  sec.classList.add('pf');
  const tag = (sel, c) => { const n = q(sel, sec); const a = n && n.closest('article'); if (a) a.classList.add(c); };
  tag('#world3', 'pf-map'); tag('#myPosts', 'pf-posts'); tag('#tutAgain', 'pf-acts');

  /* Adornos de la tarjeta: marca, ruta de fondo, número de socio y nivel en puntos (no se leen) */
  const deco = (cls, html) => { const e = d.createElement('div'); e.className = 'pf-deco ' + cls; e.setAttribute('aria-hidden', 'true'); e.innerHTML = html; return e; };
  prof.prepend(deco('pf-top', '<span class="pf-brand">TravelBuddy<small>Club de viajeros</small></span>'));
  prof.prepend(deco('pf-art', '<svg viewBox="0 0 300 160" preserveAspectRatio="xMaxYMax meet"><path d="M10 150 Q 150 -10 290 70" /><circle cx="10" cy="150" r="4"/><circle cx="290" cy="70" r="4"/></svg>'));
  const foot = deco('pf-foot', '<span class="pf-no"></span><span class="pf-pips"><i></i><i></i><i></i><i></i><i></i></span>');
  prof.append(foot);

  const num = uid => { let h = 2166136261; for (const ch of String(uid || 'tb')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const s = String(h).padStart(10, '0').slice(-10); return `TB ${s.slice(0, 4)} ${s.slice(4, 8)} ${s.slice(8)}`; };
  function paint(done) {
    if (typeof RANKS === 'undefined' || typeof user === 'undefined' || !user) return;
    const t = RANKS.filter(r => done >= r[0]).length - 1;
    prof.dataset.tier = t;
    foot.querySelectorAll('.pf-pips i').forEach((i, k) => i.classList.toggle('on', k <= t));
    q('.pf-no', foot).textContent = num(user.uid);
  }
  if (typeof renderRank === 'function') {
    const r0 = renderRank;
    renderRank = function (done) { r0.apply(this, arguments); paint(done); };
  }

  /* Mapa de rutas: arcos desde Madrid hasta cada país visitado (solo dibujo; los datos no cambian) */
  const HUB = [-3.7, 40.4], P = ([lo, la]) => [lo + 180, 90 - la];
  function routes() {
    const svg = d.getElementById('world3');
    if (!svg || typeof CO === 'undefined' || !user) return;
    const [hx, hy] = P(HUB); let g = '';
    for (const n of user.visited) {
      const pts = CO[n]; if (!pts) continue;
      const [x, y] = P(pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]));
      const dist = Math.hypot(x - hx, y - hy); if (dist < 4) continue;          // España: es el origen
      const lift = Math.min(Math.max(dist * .4, 5), 30), mx = (hx + x) / 2, my = (hy + y) / 2 - lift;
      g += `<path class="pf-rt" d="M${hx.toFixed(1)} ${hy.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}"/><circle class="pf-end" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.5"/>`;
    }
    svg.insertAdjacentHTML('beforeend', `<g class="pf-routes" aria-hidden="true">${g}<circle class="pf-hub" cx="${hx}" cy="${hy}" r="2.2"/><text class="pf-hubt" x="${hx - 3}" y="${hy + 7}">MAD</text></g>`);
  }
  if (typeof drawWorld === 'function') {
    const w0 = drawWorld;
    drawWorld = function () { w0.apply(this, arguments); routes(); };
  }

  /* Si el Perfil ya se pintó antes de cargar esta capa */
  if (typeof user !== 'undefined' && user && typeof doneCount === 'function') { paint(doneCount()); routes(); }
})();

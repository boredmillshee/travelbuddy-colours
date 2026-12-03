/* =====================================================================
   TravelBuddy · capa «visor3d» (encargo 02/12 noche, punto 2).
   Visor 3D en primera persona, estilo Street View, del interior de la
   terminal. Sustituye el contenido de #v3d (antes ~70 elementos CSS 3D)
   por UN canvas WebGL 1 escrito a mano, sin librerías.
   - Datos: los mismos de main.js (WP, wi, wn, curF, curCode). El recorrido
     avanza SOLO con setWp(): aquí se envuelve para animar la cámara, así
     el botón Avanzar, la distancia, los minutos, los avisos, la cuenta
     atrás y el modo sencillo siguen exactamente igual.
   - Rendimiento: ~5.000 triángulos, 1 textura (atlas 1024² RGB565 hecho
     en un <canvas> al iniciar), 4 llamadas de dibujo (+4 mínimas para las flechas), DPR ≤ 2 y antialias también en móvil
     y 1 si la GPU va por software. La preparación se reparte en varios
     fotogramas para no bloquear la página al abrir el 3D.
     Se dibuja SOLO si algo se mueve (nada de bucle con la vista quieta),
     se para si la pestaña o el 3D no se ven y libera la GPU 3 s después
     de salir del 3D.
   - Sin WebGL (o si falla), se usa el visor anterior (build3d original).
   Quitar su <script> y el <link> de css/visor3d.css deja el 3D de antes.
   ===================================================================== */
(() => {
  'use strict';
  const d = document, root = d.documentElement, $ = s => d.querySelector(s);
  const vp = $('#vp'), v3d = $('#v3d'), sec = $('[data-page=mapa]');
  if (!vp || !v3d || !sec || !window.WebGLRenderingContext || typeof setWp !== 'function' || typeof build3d !== 'function' || typeof WP === 'undefined') return;

  /* ---------- 0. Escena (metros) ---------- */
  const K = 0.3, GY = -3, EYE = 1.65, HW = 14, CH = 10, ZIN = 9, ZEND = -206, LAST = WP.length - 1;
  const SZ = WP.map(w => -w.m * K);                   // z de cada punto del recorrido (mismos datos y orden que el plano 2D)
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const MOB = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const instant = () => root.dataset.acc === 'sencillo' || RM.matches;   // sencillo y movimiento reducido: sin transiciones
  const C = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
  const DEG = Math.PI / 180;

  /* Colores de marca de la terminal: salen de la paleta elegida (css/colores.css). Sin paleta (clásico) valen los de siempre. */
  let BR1 = '#5d0000', BR2 = '#7a1f2e', BR3 = '#5d1520', NV1 = '#223052', NV2 = '#2b3a5c', NV3 = '#1b2440';
  const CVAR = n => getComputedStyle(root).getPropertyValue(n).trim();
  const loadBC = () => { BR1 = CVAR('--v-b1') || '#5d0000'; BR2 = CVAR('--v-b2') || '#7a1f2e'; BR3 = CVAR('--v-b3') || '#5d1520'; NV1 = CVAR('--v-n1') || '#223052'; NV2 = CVAR('--v-n2') || '#2b3a5c'; NV3 = CVAR('--v-n3') || '#1b2440'; };
  const PAL = () => {
    loadBC();
    const p = PAL0(), s0 = CVAR('--v-sky0'), s1 = CVAR('--v-sky1'), s2 = CVAR('--v-sky2'), fg = CVAR('--v-fog'), hl = CVAR('--v-hill');
    if (s0 && s1 && s2) p.sky = [s0, s1, s2];
    if (fg) p.fog = fg;
    if (hl) p.hill = hl;
    const rt = CVAR('--v-route'); if (rt) p.route = rt;
    return p;
  };
  const PAL0 = () => root.dataset.theme === 'dark' ? {
    sky: ['#39405a', '#1a2340', '#0a1128'], fog: '#1b2235', fogMax: .6, fogS: 45, fogE: 650, out: .36, tint: [.78, .88, 1.15], inK: .86,
    floor: '#8d857a', refl: '#ffe8c2', reflK: .8, win: '#2c3a5c', glass: '#2e3a58', glassA: .3, lamp: '#fff1d6', sky2: '#56709c',
    apron: '#7d7c78', grass: '#56603f', runway: '#3c3f45', road: '#55585e', hill: '#2c3550', route: '#c24a68'
  } : {
    sky: ['#e8eef1', '#bcd6ea', '#7eaedb'], fog: '#dde4e8', fogMax: .5, fogS: 60, fogE: 760, out: 1, tint: [1, 1, 1], inK: 1,
    floor: '#d8d0c3', refl: '#ffffff', reflK: .55, win: '#d6e7f2', glass: '#b7cfd9', glassA: .16, lamp: '#fffdf4', sky2: '#eaf4fb',
    apron: '#b5b2ab', grass: '#97a56f', runway: '#5c5f65', road: '#7f8288', hill: '#9fb2c3', route: BR2
  };

  /* ---------- 1. Geometría low-poly (luz horneada por cara) ---------- */
  let P, XF = null, WT = [0, 0];
  const LD = (v => { const l = Math.hypot(...v); return v.map(x => x / l); })([.45, .8, .3]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const xf = p => XF ? [p[0] * XF[0] + p[2] * XF[1] + XF[2], p[1] + XF[3], -p[0] * XF[1] + p[2] * XF[0] + XF[4]] : p;
  const xn = n => XF ? [n[0] * XF[0] + n[2] * XF[1], n[1], -n[0] * XF[1] + n[2] * XF[0]] : n;
  const M0 = () => ({ v: [], i: [], n: 0 });

  function shade(col, n, o) {
    if (o.e) return col;
    let k = o.k || (.6 + .3 * Math.max(0, dot(n, LD)) + .1 * n[1]);
    if (o.out) return col.map((c, i) => c * k * P.out * P.tint[i]);
    k *= P.inK; return col.map(c => c * k);
  }
  /* Una cara (3 o 4 puntos, a-b-c-d en sentido antihorario visto desde delante: abajo-izq., abajo-der., arriba-der., arriba-izq.) */
  function face(g, pts, col, o = {}) {
    const q = pts.map(xf);
    let n = o.n ? xn(o.n) : nrm(cross(sub(q[1], q[0]), sub(q[q.length - 1], q[0])));
    if (o.c) { const cc = xf(o.c), m = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length, a[2] + p[2] / q.length], [0, 0, 0]); if (dot(n, sub(m, cc)) < 0) n = n.map(x => -x); }
    const c = shade(typeof col === 'string' ? C(col) : col, n, o), fk = o.fog === undefined ? 1 : o.fog;
    const uv = o.uv ? [[o.uv[0], o.uv[3]], [o.uv[2], o.uv[3]], [o.uv[2], o.uv[1]], [o.uv[0], o.uv[1]]] : null, b = g.n;
    q.forEach((p, i) => {
      const cv = o.vc ? o.vc[i] : c, ao = (o.e || o.out || o.k) ? 1 : .8 + .2 * Math.min(1, Math.max(0, p[1]) / 1.4);   // contacto con el suelo algo más oscuro
      g.v.push(p[0], p[1], p[2], cv[0] * ao, cv[1] * ao, cv[2] * ao, fk, uv ? uv[i][0] : WT[0], uv ? uv[i][1] : WT[1]); g.n++;
    });
    g.i.push(b, b + 1, b + 2); if (q.length === 4) g.i.push(b, b + 2, b + 3);
  }
  /* Caja: caras X/x (+x/−x), Y/y, Z/z. o.skip omite caras; o.uv / o.cols / o.ef (emisivas) por cara */
  function box(g, x0, y0, z0, x1, y1, z1, col, o = {}) {
    const sk = o.skip || '', cs = o.cols || {}, uv = o.uv || {}, ef = o.ef || '';
    const F = {
      Z: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], z: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
      X: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]], x: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
      Y: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], y: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]]
    };
    for (const k in F) if (!sk.includes(k)) face(g, F[k].slice(0, 4), cs[k] || col, { ...o, n: F[k][4], uv: uv[k], e: o.e || ef.includes(k) });
  }
  function cyl(g, cx, cz, r, y0, y1, n, col, o = {}) {
    for (let k = 0; k < n; k++) {
      const a0 = (k + .5) / n * 2 * Math.PI, a1 = (k + 1.5) / n * 2 * Math.PI;
      const p0 = [cx + Math.sin(a0) * r, y0, cz + Math.cos(a0) * r], p1 = [cx + Math.sin(a1) * r, y0, cz + Math.cos(a1) * r];
      face(g, [p0, p1, [p1[0], y1, p1[2]], [p0[0], y1, p0[2]]], col, { ...o, c: [cx, (y0 + y1) / 2, cz] });
      if (o.top) face(g, [[p0[0], y1, p0[2]], [p1[0], y1, p1[2]], [cx, y1, cz]], o.top, { ...o, n: [0, 1, 0] });
    }
  }
  const ring = (cx, cy, z, r, n, k) => { const a = (k - .5) / n * 2 * Math.PI; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]; };
  function tube(g, cx, cy, z0, z1, r0, r1, n, col, o = {}) {
    for (let k = 0; k < n; k++) face(g, [ring(cx, cy, z0, r0, n, k), ring(cx, cy, z0, r0, n, k + 1), ring(cx, cy, z1, r1, n, k + 1), ring(cx, cy, z1, r1, n, k)], typeof col === 'function' ? col(k) : col, { ...o, c: [cx, cy, (z0 + z1) / 2] });
  }
  function cone(g, cx, cy, z, r, tip, n, col, o = {}) {
    for (let k = 0; k < n; k++) face(g, [ring(cx, cy, z, r, n, k), ring(cx, cy, z, r, n, k + 1), tip], typeof col === 'function' ? col(k) : col, { ...o, c: [cx, cy, z] });
  }
  function bush(g, x, y, z, r, col) {
    const T = [x, y + r, z], B = [x, y - r * .7, z], S = [[x + r, y, z], [x, y, z - r], [x - r, y, z], [x, y, z + r]];
    for (let k = 0; k < 4; k++) { const a = S[k], b = S[(k + 1) % 4]; face(g, [a, b, T], col, { c: [x, y, z] }); face(g, [b, a, B], col, { c: [x, y, z] }); }
  }
  /* Avión de pasillo único (tipo A320, 37 m) con el morro en (x, z) y rumbo th; la plataforma está 3 m por debajo de la sala */
  function plane(g, x, z, th, fin) {
    XF = [Math.cos(th), Math.sin(th), x, GY, z];
    const o = { out: 1 }, cy = 3.6, R = 2, n = 8, W = '#f3f3f1', B = '#c4c8cd', DK = '#27304a';
    const col = k => (k >= 5 ? B : W);                                  // panza gris
    tube(g, 0, cy, 4, 30, R, R, n, col, o);
    tube(g, 0, cy, 4, 1.5, R, 1.3, n, k => (k >= 1 && k <= 3 ? DK : col(k)), o);   // cabina: parabrisas oscuro
    cone(g, 0, cy, 1.5, 1.3, [0, cy - .4, 0], n, col, o);
    cone(g, 0, cy, 30, R, [0, cy + 1.3, 37.5], n, col, o);
    for (const s of [-1, 1]) {
      const wx = s * (R * .93 + .03);
      face(g, [[wx, cy + .35, 6], [wx, cy + .35, 28], [wx, cy + .62, 28], [wx, cy + .62, 6]], DK, { ...o, n: [s, 0, 0] });   // ventanillas
      face(g, [[s * 2, cy - 1, 12], [s * 17.5, cy - .2, 19.5], [s * 17.5, cy - .2, 21.5], [s * 2, cy - 1, 19]], '#e2e4e7', { ...o, n: [0, 1, 0] });
      face(g, [[s * 17.5, cy - .2, 19.5], [s * 17.5, cy - .2, 21.5], [s * 17.5, cy + 1.6, 21.9]], fin, o);
      face(g, [[s * 1, cy + .7, 31], [s * 6.5, cy + 1, 35], [s * 6.5, cy + 1, 36.4], [s * 1, cy + .7, 35.5]], '#e2e4e7', { ...o, n: [0, 1, 0] });
      tube(g, s * 5.8, cy - 1.9, 10.5, 14.5, 1.05, .9, 6, '#dfe1e4', o);
      cone(g, s * 5.8, cy - 1.9, 10.5, 1.05, [s * 5.8, cy - 1.9, 10.7], 6, '#2a2e35', o);
      box(g, s * 2.4 - .2, 0, 16.5, s * 2.4 + .2, cy - R + .2, 17.3, '#30343a', { ...o, skip: 'yY' });
    }
    face(g, [[0, cy + 1.5, 29], [0, cy + 1.8, 36.8], [0, cy + 8.3, 37.9], [0, cy + 8.3, 35]], fin, { ...o, n: [1, 0, 0] });
    box(g, -.2, 0, 3.6, .2, cy - R + .2, 4.2, '#30343a', { ...o, skip: 'yY' });
    XF = null;
  }
  function person(g, x, z, col, bag) {
    box(g, x - .17, 0, z - .1, x + .17, .86, z + .1, '#3a3e48', { skip: 'yY' });
    box(g, x - .23, .86, z - .13, x + .23, 1.46, z + .13, col, { skip: 'y' });
    box(g, x - .1, 1.5, z - .11, x + .1, 1.74, z + .11, '#c49878', { skip: 'y' });
    if (bag) box(g, x + .3, 0, z - .22, x + .66, .62, z + .04, bag, { skip: 'y' });
  }

  /* ---------- 2. Atlas de texturas (carteles con texto real) ---------- */
  function atlas() {
    loadBC();
    const S = 1024, cv = d.createElement('canvas'); cv.width = cv.height = S;
    const x = cv.getContext('2d'), A = {}, f = curF(), PD = 2, shelves = [];
    const FF = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", "DejaVu Sans", sans-serif';
    /* Hueco W×H (con 2 px de margen del mismo color); estantes con «primer hueco libre». Ocupa ~960 de 1024 px de alto */
    const cell = (W, H, bg, draw) => {
      let s = shelves.find(t => t.h >= H && t.x + W <= S);
      if (!s) { const y = shelves.reduce((a, t) => a + t.h, 0); s = { y, h: H, x: 0 }; shelves.push(s); }
      const X = s.x + PD, Y = s.y + PD, w = W - PD * 2, h = H - PD * 2; s.x += W;
      x.fillStyle = bg; x.fillRect(X - PD, Y - PD, W, H);
      x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, w, h); x.clip(); draw(w, h); x.restore();
      return [X / S, Y / S, (X + w) / S, (Y + h) / S];
    };
    const txt = (t, X, Y, maxW, px, col, al = 'left', wgt = 700) => {
      let s = px; x.font = `${wgt} ${s}px ${FF}`;
      while (s > 8 && x.measureText(t).width > maxW) { s--; x.font = `${wgt} ${s}px ${FF}`; }
      x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(t, X, Y);
    };
    const ico = (k, X, Y, s, c, bg) => {
      x.save(); x.translate(X, Y); x.scale(s / 100, s / 100); x.fillStyle = c; x.strokeStyle = c; x.lineWidth = 10; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
      const head = (hx, hy, r) => { x.moveTo(hx + r, hy); x.arc(hx, hy, r, 0, 7); };
      switch (k) {
        case 'up': x.moveTo(0, -46); x.lineTo(40, -4); x.lineTo(14, -4); x.lineTo(14, 46); x.lineTo(-14, 46); x.lineTo(-14, -4); x.lineTo(-40, -4); x.closePath(); x.fill(); break;
        case 'plane': x.moveTo(0, -48); x.quadraticCurveTo(8, -42, 8, -20); x.lineTo(47, 6); x.lineTo(47, 17); x.lineTo(8, 5); x.lineTo(6, 30); x.lineTo(19, 40); x.lineTo(19, 48); x.lineTo(0, 42);
          x.lineTo(-19, 48); x.lineTo(-19, 40); x.lineTo(-6, 30); x.lineTo(-8, 5); x.lineTo(-47, 17); x.lineTo(-47, 6); x.lineTo(-8, -20); x.quadraticCurveTo(-8, -42, 0, -48); x.fill(); break;
        case 'case': x.fillRect(-36, -16, 72, 54); x.fillRect(-16, -34, 32, 8); x.fillRect(-16, -34, 8, 20); x.fillRect(8, -34, 8, 20); break;
        case 'scan': x.lineWidth = 9; x.moveTo(-38, 46); x.lineTo(-38, -14); x.arc(0, -14, 38, Math.PI, 0); x.lineTo(38, 46); x.stroke(); x.beginPath(); head(0, -14, 10); x.fill(); x.fillRect(-11, 0, 22, 28); x.fillRect(-11, 26, 9, 20); x.fillRect(2, 26, 9, 20); break;
        case 'bag': x.moveTo(-32, -12); x.lineTo(32, -12); x.lineTo(38, 46); x.lineTo(-38, 46); x.closePath(); x.fill(); x.beginPath(); x.lineWidth = 8; x.arc(0, -12, 17, Math.PI, 0); x.stroke(); break;
        case 'food': x.lineWidth = 8; x.moveTo(-20, -44); x.lineTo(-20, 44); x.moveTo(-33, -44); x.lineTo(-33, -16); x.quadraticCurveTo(-33, -4, -20, -4); x.moveTo(-7, -44); x.lineTo(-7, -16); x.quadraticCurveTo(-7, -4, -20, -4);
          x.moveTo(24, 44); x.lineTo(24, -44); x.quadraticCurveTo(40, -28, 36, 4); x.lineTo(24, 4); x.stroke(); break;
        case 'cross': x.fillRect(-15, -44, 30, 88); x.fillRect(-44, -15, 88, 30); break;
        case 'wc': head(-24, -34, 10); x.fill(); x.fillRect(-35, -20, 22, 36); x.fillRect(-34, 14, 8, 32); x.fillRect(-22, 14, 8, 32); x.beginPath(); head(24, -34, 10); x.fill();
          x.beginPath(); x.moveTo(24, -22); x.lineTo(42, 20); x.lineTo(6, 20); x.closePath(); x.fill(); x.fillRect(14, 18, 7, 28); x.fillRect(27, 18, 7, 28); x.fillRect(-2, -46, 4, 92); break;
        case 'star': for (let i = 0; i < 10; i++) { const r = i % 2 ? 20 : 46, a = i * Math.PI / 5 - Math.PI / 2; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill(); break;
        case 'info': x.lineWidth = 9; x.arc(0, 0, 42, 0, 7); x.stroke(); x.fillRect(-7, -6, 14, 34); x.beginPath(); head(0, -22, 8); x.fill(); break;
        case 'car': x.moveTo(-44, 22); x.lineTo(-44, -2); x.lineTo(-26, -6); x.lineTo(-14, -26); x.lineTo(16, -26); x.lineTo(28, -6); x.lineTo(44, -2); x.lineTo(44, 22); x.closePath(); x.fill();
          x.fillStyle = bg; x.beginPath(); head(-24, 22, 11); head(24, 22, 11); x.fill(); break;
        case 'euro': x.font = `700 92px ${FF}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('€', 0, 4); break;
        case 'help': x.font = `700 70px ${FF}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', 0, 4); x.lineWidth = 8; x.beginPath(); x.arc(0, 0, 42, 0, 7); x.stroke(); break;
        case 'lock': x.lineWidth = 8; x.strokeRect(-34, -40, 68, 82); x.beginPath(); x.moveTo(0, -40); x.lineTo(0, 42); x.moveTo(-34, 0); x.lineTo(34, 0); x.stroke(); break;
        case 'fast': x.moveTo(10, -46); x.lineTo(-30, 8); x.lineTo(-2, 8); x.lineTo(-10, 46); x.lineTo(30, -8); x.lineTo(2, -8); x.closePath(); x.fill(); break;
        case 'family': head(-26, -30, 10); head(10, -30, 10); head(34, -6, 8); x.fill(); x.fillRect(-36, -16, 20, 62); x.fillRect(0, -16, 20, 62); x.fillRect(27, 6, 14, 40); break;
        case 'seat': x.fillRect(-28, -40, 14, 70); x.fillRect(-28, 10, 56, 14); x.fillRect(20, 10, 8, 36); x.fillRect(-28, 24, 8, 22); break;
        case 'drop': x.moveTo(0, -46); x.bezierCurveTo(30, -6, 34, 10, 34, 18); x.arc(0, 18, 34, 0, Math.PI); x.bezierCurveTo(-34, 10, -30, -6, 0, -46); x.fill(); break;
        default: x.arc(0, 0, 18, 0, 7); x.fill();
      }
      x.restore();
    };
    const icoOf = s => /Informa/.test(s) ? 'info' : /Taxi/.test(s) ? 'car' : /Cajero/.test(s) ? 'euro' : /Mostrador/.test(s) ? 'case' : /Consigna/.test(s) ? 'lock' : /Atenci/.test(s) ? 'help'
      : /Filtro/.test(s) ? 'fast' : /familia/i.test(s) ? 'family' : /Restaur/.test(s) ? 'food' : /Tienda/.test(s) ? 'bag' : /Baño/.test(s) ? 'wc' : /Farmacia/.test(s) ? 'cross'
        : /VIP/.test(s) ? 'star' : /Asiento/.test(s) ? 'seat' : /Fuente/.test(s) ? 'drop' : '';
    const NAVY = NV3, YEL = '#ffc72c', city = f.to.replace(/\s*\(.*$/, ''), code = typeof curCode === 'string' ? curCode : '';
    const gm = /^([A-Z]+)(\d+)$/.exec(f.gate), g10 = gm ? Math.floor(+gm[2] / 10) * 10 : 0;
    const range = gm ? `${gm[1]}${g10}–${gm[1]}${g10 + 9}` : f.gate;
    const dist = i => WP[LAST].m - WP[i].m;

    /* Orden: altos primero (empaquetado en estantes) */
    A.fids = cell(512, 256, '#0d0f13', (w, h) => {
      x.fillStyle = YEL; x.fillRect(0, 0, w, 42); ico('plane', 26, 21, 26, '#111'); txt('Salidas', 48, 22, 200, 26, '#111');
      txt(`Terminal ${f.terminal.replace(/^T/i, '')}`, w - 14, 22, 160, 18, '#111', 'right', 600);
      const cols = [12, 82, 262, 352, 418]; ['Hora', 'Destino', 'Vuelo', 'Puerta', 'Estado'].forEach((t, i) => txt(t, cols[i], 56, 90, 13, '#9aa3b5', 'left', 600));
      const n = gm ? +gm[2] : 0, L = gm ? gm[1] : '';
      /* Filas de ambiente (decorado); la fila resaltada es TU vuelo, con los datos reales de flights.js */
      const rows = [['09:55', 'Ámsterdam (AMS)', 'TB5120', L + (n - 2), 'Cerrado'], ['10:10', 'Lisboa (LIS)', 'TB2027', L + (n + 2), 'Embarque'], [f.dep, f.to, code, f.gate, f.status, 1],
        ['11:05', 'Roma (FCO)', 'TB4410', L + (n + 4), 'En hora'], ['11:20', 'Londres (LHR)', 'TB2210', L + (n - 4), 'En hora'], ['11:45', 'Berlín (BER)', 'TB3307', L + (n + 7), 'En hora']];
      rows.forEach((r, i) => {
        const y = 70 + i * 30;
        x.fillStyle = r[5] ? '#24365f' : i % 2 ? '#13161c' : '#0d0f13'; x.fillRect(0, y, w, 30);
        if (r[5]) { x.fillStyle = YEL; x.fillRect(0, y, 6, 30); }
        txt(r[0], cols[0], y + 15, 66, 19, '#ffe39a'); txt(r[1], cols[1], y + 15, 172, 18, '#fff', 'left', 600); txt(r[2], cols[2], y + 15, 86, 16, '#c8cfdc', 'left', 600);
        txt(r[3], cols[3] + 26, y + 15, 60, 19, YEL, 'center'); txt(r[4], cols[4], y + 15, 90, 15, /Retraso|Cerrado/.test(r[4]) ? '#ffb27a' : '#8ff0a4', 'left', 600);
      });
    });
    A.tot = WP.map((wp, i) => cell(128, 256, NAVY, (w, h) => {
      x.fillStyle = YEL; x.fillRect(0, 0, w, 62);
      x.fillStyle = '#111'; x.beginPath(); x.arc(18, 18, 12, 0, 7); x.fill(); txt(String(i + 1), 18, 19, 20, 16, YEL, 'center');
      const nm = wn(i).split(' '), l1 = nm.length > 2 ? nm.slice(0, 2).join(' ') : nm[0], l2 = nm.length > 2 ? nm.slice(2).join(' ') : nm.slice(1).join(' ');
      txt(l1, 36, l2 ? 18 : 20, 88, 17, '#111'); if (l2) txt(l2, 8, 44, 112, 17, '#111');
      wp.sv.slice(0, 5).forEach((s, k) => { const y = 84 + k * 30; ico(icoOf(s), 18, y, 20, '#fff', NAVY); txt(s, 34, y + 1, 88, 14, '#fff', 'left', 600); });
      x.fillStyle = '#2b3760'; x.fillRect(0, h - 34, w, 34); ico('plane', 16, h - 17, 18, YEL); txt(dist(i) ? `${f.gate} · ${dist(i)} m` : `${f.gate} · aquí`, 30, h - 16, 92, 15, YEL);
    }));
    A.gate = cell(256, 128, '#121316', (w, h) => {
      txt(f.gate, 12, 66, 150, 92, YEL, 'left', 800); ico('plane', 200, 30, 30, '#fff');
      txt('Puerta', 200, 66, 96, 18, '#fff', 'center'); txt(city, 200, 94, 100, 17, '#d7dbe4', 'center', 600);
    });
    A.desk = cell(256, 128, '#16203a', (w, h) => {
      txt(f.airline, 12, 18, 232, 15, '#c8cfdc', 'left', 600); txt(code, 12, 48, 140, 28, '#fff'); txt(f.gate, w - 12, 48, 90, 30, YEL, 'right', 800);
      txt(city, 12, 82, 232, 24, '#fff', 'left', 600); txt(`Salida ${f.dep} · ${f.status}`, 12, 110, 232, 15, '#8ff0a4', 'left', 600);
    });
    A.stand = cell(256, 128, '#fbf8f1', (w, h) => {
      x.fillStyle = NAVY; x.fillRect(0, 0, w, 34); ico('scan', 20, 17, 24, YEL); txt('Antes del control', 38, 18, 210, 18, '#fff');
      ['Líquidos en bolsa · máx. 100 ml', 'Portátil fuera de la mochila', 'Tarjeta de embarque y DNI'].forEach((t, k) => { x.fillStyle = BR2; x.fillRect(12, 50 + k * 26, 7, 7); txt(t, 26, 54 + k * 26, 222, 15, NV3, 'left', 600); });
    });
    A.info = cell(256, 64, NAVY, (w, h) => { ico('info', 32, 32, 40, YEL); txt(WP[0].sv[0], 62, 33, 186, 28, '#fff'); });
    const dir = (ic, t, r) => cell(512, 64, NAVY, (w, h) => {
      ico('up', 30, 32, 40, YEL); x.fillStyle = '#ffffff22'; x.fillRect(58, 10, 2, 44); ico(ic, 84, 32, 36, '#fff', NAVY);
      x.font = `600 18px ${FF}`; const rw = r ? Math.min(150, x.measureText(r).width) + 18 : 0;
      txt(t, 112, 33, w - 124 - rw, 30, YEL); if (r) txt(r, w - 12, 33, 150, 18, '#fff', 'right', 600);
    });
    A.dir = [dir('case', wn(1), WP[1].sv[0] + ' 1–12'), dir('scan', wn(2), ''), dir('bag', wn(3), `Puertas ${gm ? gm[1] : f.gate}`), dir('plane', `Puertas ${range}`, `Tu puerta: ${f.gate}`)];
    A.sec = cell(512, 64, YEL, (w, h) => { ico('scan', 34, 32, 44, '#111'); txt(wn(2), 66, 33, 300, 32, '#111'); txt(WP[2].sv[0], w - 14, 33, 130, 18, '#111', 'right', 600); });
    A.ent = cell(512, 64, NAVY, (w, h) => { ico('car', 34, 32, 40, '#fff', NAVY); txt('Salida', 66, 33, 120, 30, YEL); txt(`${WP[0].sv[1]} · ${WP[0].sv[2]}`, w - 14, 33, 300, 20, '#fff', 'right', 600); });
    const SH = { Restaurantes: [BR2, '#fff3e0'], Tiendas: ['#f3ead8', BR1], 'Baños': ['#1f5aa6', '#fff'], Farmacia: ['#ffffff', '#16703c'], 'Salas VIP': ['#17181c', '#d9b56a'] };
    A.shop = WP[3].sv.map(s => { const [bg, fg] = SH[s] || [NAVY, '#fff']; return cell(384, 64, bg, (w, h) => { ico(icoOf(s), 36, 32, 40, fg, bg); txt(s, 70, 33, w - 84, 32, fg); }); });
    A.cnt = Array.from({ length: 12 }, (_, i) => cell(128, 64, '#16203a', (w, h) => {
      ico('plane', 14, 14, 16, '#c8cfdc'); txt(f.airline, 26, 14, 96, 11, '#c8cfdc', 'left', 600); txt(String(i + 1), w - 12, 42, 70, 34, YEL, 'right', 800); txt('Facturación', 8, 44, 56, 10, '#fff', 'left', 600);
    }));
    A.ad = cell(512, 64, BR1, (w, h) => { x.fillStyle = BR2; x.fillRect(0, 0, 8, h); txt('TravelBuddy', 24, 33, 230, 34, '#fff6e6', 'left', 800); txt('Tu viaje, más sencillo', w - 16, 34, 220, 20, '#f3d9a8', 'right', 600); });
    A.white = cell(16, 16, '#ffffff', () => {});
    WT = [(A.white[0] + A.white[2]) / 2, (A.white[1] + A.white[3]) / 2];
    return { cv, A };
  }

  /* ---------- 3. La terminal ---------- */
  function scene(A) {
    P = PAL();
    const bg = M0(), g = M0(), gs = M0(), OUT = { out: 1 }, f = curF();
    /* Cielo: degradado sin niebla */
    const sk = P.sky.map(C), hz = C(P.fog), cz = -100, RG = [[-70, 1300, hz], [25, 1300, sk[0]], [300, 1100, sk[1]], [800, 450, sk[2]]];
    const rp = (r, k) => { const a = k / 16 * Math.PI * 2; return [Math.cos(a) * RG[r][1], RG[r][0], cz + Math.sin(a) * RG[r][1]]; };
    for (let r = 0; r < 3; r++) for (let k = 0; k < 16; k++) face(bg, [rp(r, k), rp(r, k + 1), rp(r + 1, k + 1), rp(r + 1, k)], '#fff', { e: 1, fog: 0, vc: [RG[r][2], RG[r][2], RG[r + 1][2], RG[r + 1][2]] });
    for (let k = 0; k < 16; k++) face(bg, [rp(3, k), rp(3, k + 1), [0, 1000, cz]], '#fff', { e: 1, fog: 0, vc: [sk[2], sk[2], sk[2]] });
    /* Suelo exterior, por capas (se pinta sin profundidad, de atrás adelante) */
    const gq = (x0, z0, x1, z1, y, col) => face(bg, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], col, { ...OUT, n: [0, 1, 0] });
    for (let k = 0; k < 36; k++) {        // sierra lejana
      const a0 = k / 36 * Math.PI * 2, a1 = (k + 1) / 36 * Math.PI * 2, am = (a0 + a1) / 2, R = 1150, hgt = 18 + 34 * Math.abs(Math.sin(k * 1.7) * Math.cos(k * .6));
      face(bg, [[Math.cos(a0) * R, GY, cz + Math.sin(a0) * R], [Math.cos(a1) * R, GY, cz + Math.sin(a1) * R], [Math.cos(am) * R, hgt, cz + Math.sin(am) * R]], P.hill, { ...OUT, k: .9 });
    }
    gq(-1400, 1400, 1400, -1400, GY, P.grass);
    gq(-420, 320, 150, -340, GY, P.apron);
    gq(205, 1400, 250, -1400, GY, P.runway);
    for (let z = 600; z > -900; z -= 60) gq(226.6, z, 228.4, z - 30, GY, '#f1f1ee');
    gq(119.8, 320, 120.2, -340, GY, '#e3b52b');
    for (const pz of [-30, -95, -160]) gq(HW, pz + .15, 70, pz - .15, GY, '#e3b52b');
    gq(-70, -224.35, 60, -224.65, GY, '#e3b52b');
    gq(-220, 170, 220, ZIN, -.12, P.road); gq(-220, ZIN + 3.4, 220, ZIN + 3, -.1, '#e9e5dc');
    for (let x = -200; x < 200; x += 9) gq(x, ZIN + 10.1, x + 4, ZIN + 9.9, -.1, '#f1f1ee');

    /* Envolvente: pared izquierda, techo con vigas, lucernarios y luces lineales, columnas */
    for (let z = ZIN, k = 0; z > ZEND; z -= 6, k++) face(g, [[-HW, 0, Math.max(ZEND, z - 6)], [-HW, 0, z], [-HW, CH, z], [-HW, CH, Math.max(ZEND, z - 6)]], k % 2 ? '#e8e0cf' : '#ede6d8', { n: [1, 0, 0] });
    face(g, [[-HW + .02, 0, ZEND], [-HW + .02, 0, ZIN], [-HW + .02, 1.1, ZIN], [-HW + .02, 1.1, ZEND]], '#c9bea9', { n: [1, 0, 0] });
    face(g, [[-HW, CH, ZIN], [HW, CH, ZIN], [HW, CH, ZEND], [-HW, CH, ZEND]], '#f4f1ea', { n: [0, -1, 0], k: .8 });
    for (let zc = 3; zc > ZEND + 2; zc -= 12) {
      box(g, -HW, 9.2, zc - .3, HW, CH, zc + .3, '#e3ded3', { skip: 'xXY', k: .74 });
      for (const s of [-1, 1]) cyl(g, s * 11, zc, .42, 0, 9.2, 8, '#efece6');
      if (zc - 10 > ZEND) {
        face(g, [[-3.2, CH - .02, zc - 2], [3.2, CH - .02, zc - 2], [3.2, CH - .02, zc - 10], [-3.2, CH - .02, zc - 10]], P.sky2, { e: 1 });
        for (const bz of [zc - 4.6, zc - 7.4]) face(g, [[-3.2, CH - .05, bz + .07], [3.2, CH - .05, bz + .07], [3.2, CH - .05, bz - .07], [-3.2, CH - .05, bz - .07]], '#c9ccd1', { k: .72 });
      }
    }
    for (const lx of [-10, -5, 5, 10]) face(g, [[lx - .11, 9.1, ZIN], [lx + .11, 9.1, ZIN], [lx + .11, 9.1, ZEND], [lx - .11, 9.1, ZEND]], P.lamp, { e: 1 });

    /* Cristalera derecha (a pista), con montantes, travesaños y peto */
    face(gs, [[HW, 0, ZIN], [HW, 0, ZEND], [HW, CH, ZEND], [HW, CH, ZIN]], P.glass, { e: 1 });
    for (let z = ZIN - 3; z > ZEND; z -= 3) box(g, HW - .14, .45, z - .06, HW, CH, z + .06, '#59626e', { skip: 'XyYz' });
    for (const ty of [3.4, 6.8]) box(g, HW - .12, ty - .05, ZEND, HW, ty + .05, ZIN, '#59626e', { skip: 'XZz' });
    box(g, HW - .5, 0, ZEND, HW, .45, ZIN, '#4b525c', { skip: 'XZzy' });
    face(g, [[HW + .02, GY, ZIN], [HW + .02, GY, ZEND], [HW + .02, 0, ZEND], [HW + .02, 0, ZIN]], '#6e737a', { ...OUT, n: [1, 0, 0] });
    face(g, [[HW, CH, ZIN], [HW + 5, CH - .3, ZIN], [HW + 5, CH - .3, ZEND - 5], [HW, CH, ZEND - 5]], '#d6d2ca', { ...OUT, n: [0, -1, 0], k: .7 });
    /* Fachada del fondo (puerta de embarque): cristal hasta el techo */
    face(gs, [[-HW, 0, ZEND], [HW, 0, ZEND], [HW, CH, ZEND], [-HW, CH, ZEND]], P.glass, { e: 1 });
    for (let x = -HW + 3.5; x < HW; x += 3.5) box(g, x - .06, .45, ZEND, x + .06, CH, ZEND + .14, '#59626e', { skip: 'zyYX' });
    for (const ty of [3.4, 6.8]) box(g, -HW, ty - .05, ZEND, HW, ty + .05, ZEND + .12, '#59626e', { skip: 'zxX' });
    box(g, -HW, 0, ZEND, HW, .45, ZEND + .5, '#4b525c', { skip: 'zxXy' });
    face(g, [[-HW, GY, ZEND - .02], [HW, GY, ZEND - .02], [HW, 0, ZEND - .02], [-HW, 0, ZEND - .02]], '#6e737a', { ...OUT, n: [0, 0, -1] });
    face(g, [[-HW, CH, ZEND], [HW, CH, ZEND], [HW, CH - .3, ZEND - 5], [-HW, CH - .3, ZEND - 5]], '#d6d2ca', { ...OUT, n: [0, -1, 0], k: .7 });
    /* Entrada (detrás del punto 1): cristal, puertas y cartel de salida */
    face(gs, [[HW, 0, ZIN], [-HW, 0, ZIN], [-HW, CH, ZIN], [HW, CH, ZIN]], P.glass, { e: 1 });
    for (let x = -HW + 3.5; x < HW; x += 3.5) if (Math.abs(x) > 3.3) box(g, x - .06, 0, ZIN - .14, x + .06, CH, ZIN, '#59626e', { skip: 'ZyYX' });
    box(g, -3.3, 0, ZIN - .3, -3, 3.3, ZIN, '#3b3f46', { skip: 'Zy' }); box(g, 3, 0, ZIN - .3, 3.3, 3.3, ZIN, '#3b3f46', { skip: 'Zy' });
    box(g, -3.3, 3.05, ZIN - .3, 3.3, 3.3, ZIN, '#3b3f46', { skip: 'Zx X' }); box(g, -.04, 0, ZIN - .1, .04, 3.05, ZIN, '#3b3f46', { skip: 'ZyY' });
    box(g, -3.6, 3.65, ZIN - .4, 3.6, 4.55, ZIN - .2, NV3, { uv: { z: A.ent }, cols: { z: '#ffffff' }, ef: 'z', skip: 'Z' });
    face(g, [[-24, 6, ZIN], [24, 6, ZIN], [24, 6, ZIN + 14], [-24, 6, ZIN + 14]], '#e3dfd6', { ...OUT, n: [0, -1, 0], k: .7 });
    for (const s of [-1, 1]) { cyl(g, s * 12, ZIN + 12, .35, -.1, 6, 6, '#cfcbc3', OUT); bush(g, s * 20, 2.6, ZIN + 22, 2.4, '#5f7a4c'); box(g, s * 20 - .15, -.1, ZIN + 21.85, s * 20 + .15, 1.4, ZIN + 22.15, '#6b5442', { ...OUT, skip: 'yY' }); bush(g, s * 34, 3, ZIN + 30, 2.8, '#5a7448'); }
    box(g, -220, GY, 169, 220, 1.4, 171, '#7c8b66', { ...OUT, skip: 'yZxX' });

    /* Piezas comunes */
    const sign = (x, y, z, w, h, uv) => {
      box(g, x - w / 2, y - h / 2, z - .1, x + w / 2, y + h / 2, z + .1, NV3, { uv: { Z: uv }, cols: { Z: '#ffffff' }, ef: 'Z' });
      for (const s of [-1, 1]) box(g, x + s * (w / 2 - .5) - .025, y + h / 2, z - .025, x + s * (w / 2 - .5) + .025, 9.2, z + .025, '#8d929a', { skip: 'yY' });
    };
    const totem = (x, z, uv) => {
      box(g, x - .6, .12, z - .12, x + .6, 2.52, z + .12, NV3, { uv: { Z: uv }, cols: { Z: '#ffffff' }, ef: 'Z', skip: 'y' });
      box(g, x - .7, 0, z - .25, x + .7, .12, z + .25, '#3a3f48', { skip: 'y' });
    };
    const screen = (x, y, z, w, uv) => box(g, x - w / 2, y, z - .12, x + w / 2, y + w / 2, z + .12, '#15171c', { uv: { Z: uv }, cols: { Z: '#ffffff' }, ef: 'Z' });
    const scrX = (x, y0, y1, za, zb, uv, s) => face(g, s > 0 ? [[x, y0, za], [x, y0, zb], [x, y1, zb], [x, y1, za]] : [[x, y0, zb], [x, y0, za], [x, y1, za], [x, y1, zb]], '#ffffff', { e: 1, uv, n: [s, 0, 0] });
    const planter = (x, z) => { box(g, x - .6, 0, z - .6, x + .6, .55, z + .6, '#6b5442', { skip: 'y' }); bush(g, x, 1.25, z, .75, '#5f7f4a'); bush(g, x + .2, 1.8, z - .1, .5, '#6f8f55'); };
    const PPL = [BR2, '#2f4a6d', '#6b7d5a', '#c49a3a', '#4a4a52', '#a85a3a'];
    for (const z of [-26, -72, -168]) scrX(-HW + .03, 5.2, 6.1, z + 3.6, z - 3.6, A.ad, 1);   // cajas de luz de marca

    /* Punto 1 · Entrada principal: panel de salidas, información, cartel a facturación */
    totem(-4.5, SZ[0] - 5.5, A.tot[0]);
    screen(5.2, 1.7, -11, 4.4, A.fids);
    for (const s of [-1, 1]) box(g, 5.2 + s * 1.6 - .06, 0, -11.06, 5.2 + s * 1.6 + .06, 1.7, -10.94, '#8d929a', { skip: 'yY' });
    box(g, 6, 0, -20.6, 10.5, 1.1, -19.4, '#f2ece0', { cols: { Z: BR2, Y: '#c9a67a' }, skip: 'y' });
    sign(8.25, 3.4, -20, 2.4, .6, A.info); person(g, 8.2, -21, '#2f4a6d');
    sign(0, 5.2, SZ[0] - 9, 7, .875, A.dir[0]);
    planter(-9, -2); planter(9, -2);
    person(g, 2.6, -15, PPL[3], NV2); person(g, -2.4, -25, PPL[1], BR2);

    /* Punto 2 · Facturación: dos islas de mostradores con pantallas, cintas y colas */
    for (const s of [-1, 1]) {
      box(g, s > 0 ? 10.1 : -10.4, 0, -63.6, s > 0 ? 10.4 : -10.1, 3.3, -39.2, NV2, { skip: 'y' + (s > 0 ? 'X' : 'x') });
      for (let j = 0; j < 6; j++) {
        const z0 = -39.6 - j * 4, z1 = z0 - 2.6, zc = (z0 + z1) / 2;
        box(g, s > 0 ? 7.6 : -8.6, 0, z1, s > 0 ? 8.6 : -7.6, 1.05, z0, '#f2ece0', { cols: { Y: '#b98a5a' }, skip: 'y' });
        box(g, s > 0 ? 8.6 : -9.8, 0, z1 + .2, s > 0 ? 9.8 : -8.6, .45, z0 - .2, '#3a3d42', { skip: 'y' });
        scrX(s * 10.08, 2.0, 2.72, zc + .72, zc - .72, A.cnt[s < 0 ? j : j + 6], -s);
        if (j % 2 === 0) box(g, s * 9.25 - .23, .86, zc - .13, s * 9.25 + .23, 1.46, zc + .13, '#2f4a6d', { skip: 'y' }), box(g, s * 9.25 - .1, 1.5, zc - .11, s * 9.25 + .1, 1.74, zc + .11, '#c49878', { skip: 'y' });
      }
      for (let k = 0; k < 8; k++) {
        const z = -40 - k * 3.3; box(g, s * 5.6 - .03, 0, z - .03, s * 5.6 + .03, 1.0, z + .03, '#a3a9b1', { skip: 'yY' });
        if (k < 7) face(g, [[s * 5.6, .84, z], [s * 5.6, .84, z - 3.3], [s * 5.6, .93, z - 3.3], [s * 5.6, .93, z]], NV2, { n: [-s, 0, 0] });
      }
    }
    totem(-4.5, SZ[1] - 5.5, A.tot[1]);
    sign(0, 5.2, SZ[1] - 9, 7, .875, A.dir[1]);
    person(g, -6.8, -44, PPL[0], NV2); person(g, -6.6, -47.5, PPL[2]); person(g, 6.7, -50, PPL[4], '#c49a3a'); person(g, 3, -58, PPL[5], '#2f4a6d');

    /* Punto 3 · Control de seguridad: arcos detectores, escáneres de rayos X y mampara */
    sign(0, 4.6, -86.5, 10, 1.25, A.sec);
    totem(-4.2, SZ[2] - 4.5, A.tot[2]);
    box(g, 4.6 - .05, 0, -82.55, 4.6 + .05, 1.0, -82.45, '#8d929a', { skip: 'yY' });
    box(g, 3.9, 1.0, -82.6, 5.3, 1.7, -82.4, '#fbf8f1', { uv: { Z: A.stand }, cols: { Z: '#ffffff' }, ef: 'Z' });
    for (let ax = -10; ax <= 10; ax += 5) {
      for (const s of [-1, 1]) box(g, ax + s * .62 - (s > 0 ? .17 : 0), 0, -89.3, ax + s * .62 + (s < 0 ? .17 : 0), 2.25, -88.7, '#c9ccd2', { skip: 'y' });
      box(g, ax - .62, 2.25, -89.3, ax + .62, 2.5, -88.7, '#c9ccd2', { skip: 'y' });
      face(g, [[ax - .2, 2.3, -88.68], [ax + .2, 2.3, -88.68], [ax + .2, 2.44, -88.68], [ax - .2, 2.44, -88.68]], '#3fbf6a', { e: 1 });
      box(g, ax - 3.3, 0, -90, ax - 1.5, 1.35, -87.6, '#d8dade', { skip: 'y' });
      face(g, [[ax - 3, .84, -87.57], [ax - 1.8, .84, -87.57], [ax - 1.8, 1.24, -87.57], [ax - 3, 1.24, -87.57]], '#1e2228', { n: [0, 0, 1] });
      box(g, ax - 3.1, 0, -87.6, ax - 1.7, .82, -83.6, '#9aa0a8', { cols: { Y: '#4a4f57' }, skip: 'y' });
      box(g, ax - 3.1, 0, -92, ax - 1.7, .82, -90, '#9aa0a8', { cols: { Y: '#4a4f57' }, skip: 'y' });
      box(g, ax - 2.75, .82, -85.6, ax - 2.05, .95, -85, '#5a6070', { skip: 'y' });
    }
    for (const [a, b] of [[-HW, -10.7], [-9.3, -5.7], [-4.3, -.7], [.7, 4.3], [5.7, 9.3], [10.7, HW]]) {
      face(gs, [[a, 0, -92.5], [b, 0, -92.5], [b, 2.4, -92.5], [a, 2.4, -92.5]], P.glass, { e: 1 });
      box(g, a, 2.4, -92.56, b, 2.48, -92.44, '#59626e', { skip: 'xXy' });
    }
    sign(0, 5.2, SZ[2] - 16, 7, .875, A.dir[2]);
    person(g, -.9, -84.2, PPL[1], BR2); person(g, 5.6, -86, PPL[3]);

    /* Punto 4 · Zona comercial: escaparates iluminados a la izquierda */
    WP[3].sv.forEach((s, k) => {
      const z0 = -112 - k * 6.6, z1 = z0 - 6.2, zc = (z0 + z1) / 2, wc = /Baño/.test(s);
      box(g, -12.7, 3.1, z1, -12.5, 4.3, z0, wc ? '#1f5aa6' : k % 2 ? NV2 : BR3, { skip: 'xy' });
      scrX(-12.48, 3.4, 4.0, zc + 1.8, zc - 1.8, A.shop[k], 1);
      for (const zz of [z0, z1]) box(g, -12.75, 0, zz - .08, -12.45, 3.1, zz + .08, '#3b3f46', { skip: 'xyY' });
      face(g, [[-13.95, 0, z1], [-13.95, 0, z0], [-13.95, 3.1, z0], [-13.95, 3.1, z1]], wc ? '#dfe8ec' : '#f4ddb4', { e: 1 });
      if (!wc) {
        face(gs, [[-12.6, 0, z0], [-12.6, 0, z1], [-12.6, 3.1, z1], [-12.6, 3.1, z0]], P.glass, { e: 1 });
        box(g, -13.9, 0, z1 + .6, -13.4, 1.9, z0 - .6, k % 2 ? '#e9e4da' : '#8a5a3c', { skip: 'yx' });
        box(g, -13.1, 0, zc - 1, -12.8, .9, zc + 1, '#c9a67a', { skip: 'y' });
      }
    });
    totem(-4.5, SZ[3] - 5.5, A.tot[3]);
    planter(6, -121); planter(6, -139);
    screen(7, 3.6, -141, 3.6, A.fids);
    for (const s of [-1, 1]) box(g, 7 + s * 1.3 - .025, 5.4, -141.025, 7 + s * 1.3 + .025, 9.2, -140.975, '#8d929a', { skip: 'yY' });
    sign(0, 5.2, SZ[3] - 9, 7, .875, A.dir[3]);
    person(g, -9.5, -120, PPL[5], NV2); person(g, -8.8, -133, PPL[0]); person(g, 3.4, -146, PPL[2], BR2);

    /* Punto 5 · Tu puerta: mostrador, pantalla, cartel con tu número y asientos frente a la cristalera */
    box(g, -10.5, 0, -200, -6.5, 1.1, -199, '#f2ece0', { cols: { Z: BR2, Y: '#c9a67a' }, skip: 'y' });
    box(g, -8.55, 1.1, -200.45, -8.45, 2.3, -200.35, '#8d929a', { skip: 'yY' });
    box(g, -9.6, 2.3, -200.5, -7.4, 3.4, -200.3, '#15171c', { uv: { Z: A.desk }, cols: { Z: '#ffffff' }, ef: 'Z' });
    sign(-8.5, 4.7, -199.6, 2.4, 1.2, A.gate);
    person(g, -8.4, -200.6, BR2);
    totem(-3.6, SZ[4] - 5.5, A.tot[4]);
    for (const [zc, dir] of [[-196.4, 1], [-197.6, -1], [-201.6, 1]]) {
      box(g, 1.3, .22, zc - .05, 8.9, .3, zc + .05, '#9aa0a8', { skip: 'xXy' });
      for (let k = 0; k < 12; k++) {
        const x0 = 1.4 + k * .63;
        box(g, x0, .42, zc - .25, x0 + .55, .5, zc + .25, '#2d3b5e', { skip: 'y' });
        box(g, x0, .5, dir > 0 ? zc + .19 : zc - .26, x0 + .55, .98, dir > 0 ? zc + .26 : zc - .19, '#2d3b5e', { skip: 'y' });
      }
    }
    planter(-12.4, -203.4); planter(12.4, -203.4);
    person(g, -4.2, -203.6, PPL[4], '#c49a3a'); person(g, 11, -199, PPL[1]);

    /* Fuera: aviones, pasarelas, vehículos, torre y hangares */
    plane(g, -14, -224.5, Math.PI / 2, BR2);                 // tu avión, de perfil frente a la cristalera de la puerta
    box(g, -11.3, -.7, -222.6, -8.7, 2.3, ZEND, '#a3a9b0', { ...OUT, skip: 'Z', cols: { y: '#7d838b' } });
    box(g, -10.3, GY, -216, -9.7, -.7, -215.4, '#6e737a', { ...OUT, skip: 'yY' });
    [[-30, BR2], [-95, NV1], [-160, BR2]].forEach(([pz, fin]) => {
      plane(g, 22, pz, Math.PI / 2, fin);
      box(g, HW, -.7, pz + 1.9, 25.2, 2.3, pz + 4.6, '#a3a9b0', { ...OUT, skip: 'x', cols: { y: '#7d838b' } });
      box(g, 21, GY, pz + 2.9, 21.6, -.7, pz + 3.5, '#6e737a', { ...OUT, skip: 'yY' });
    });
    plane(g, 120, -40, Math.PI, '#4a6b8a');
    box(g, -20, GY, -229.5, -18.2, GY + 1.2, -226.5, '#e0b12a', { ...OUT, skip: 'y' });
    box(g, 2, GY, -216, 10, GY + 2.4, -213.6, '#f1f1ee', { ...OUT, skip: 'y' }); box(g, 10.2, GY, -216, 12.2, GY + 1.8, -213.6, BR2, { ...OUT, skip: 'y' });
    box(g, 15, GY, -221.5, 21, GY + 1, -220.1, '#4b525c', { ...OUT, skip: 'y' });
    face(g, [[15, GY + 1, -221.6], [15, GY + 1, -220], [19.5, GY + 3, -220], [19.5, GY + 3, -221.6]], '#30343a', OUT);
    cyl(g, 160, -330, 3.2, GY, 44, 6, '#d9d6cf', OUT); cyl(g, 160, -330, 7, 44, 50, 8, '#2a3247', OUT); cyl(g, 160, -330, 8, 50, 51.2, 8, '#cfcbc3', { ...OUT, top: '#cfcbc3' });
    box(g, 300, GY, -60, 360, 22, 20, '#d4d1ca', { ...OUT, cols: { x: '#a9a59c' }, skip: 'y' }); box(g, 300, GY, -170, 350, 18, -90, '#cfccc4', { ...OUT, cols: { x: '#a29e95' }, skip: 'y' });
    return { bg, g, gs, tris: (bg.i.length + g.i.length + gs.i.length) / 3 + 2 };
  }

  /* ---------- 4. WebGL ---------- */
  const HP = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  const VS = `attribute vec3 aP;attribute vec4 aC;attribute vec2 aT;uniform mat4 uM;uniform vec3 uE;varying vec4 vC;varying vec2 vT;varying vec3 vD;
void main(){vC=aC;vT=aT;vD=(aP-uE)*.01;gl_Position=uM*vec4(aP,1.);}`;
  const FS = `${HP}uniform sampler2D uT;uniform vec3 uFC;uniform vec4 uFog;uniform float uA;varying vec4 vC;varying vec2 vT;varying vec3 vD;
void main(){vec3 c=vC.rgb*texture2D(uT,vT).rgb;float f=clamp((length(vD)*100.-uFog.x)/(uFog.y-uFog.x),0.,1.)*uFog.z*vC.a;gl_FragColor=vec4(mix(c,uFC,f),uA);}`;
  /* Suelo pulido: baldosas + reflejo analítico de las luces lineales, lucernarios y cristaleras + ruta burdeos */
  const VF = `attribute vec3 aP;uniform mat4 uM;uniform vec3 uE;varying vec3 vW;varying vec3 vD;void main(){vW=aP;vD=(aP-uE)*.01;gl_Position=uM*vec4(aP,1.);}`;
  const FF = `${HP}varying vec3 vW;varying vec3 vD;uniform vec3 uBase,uRefl,uWin,uFC,uRC;uniform vec4 uFog;uniform vec2 uRoute;uniform float uRK;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float ln(float x,float c,float w){return 1.-smoothstep(0.,w,abs(x-c));}
void main(){float dist=length(vD)*100.;vec3 v=vD*100./max(dist,.001);
vec2 tp=vW.xz/1.5,ti=floor(tp),tf=fract(tp);float ed=min(min(tf.x,1.-tf.x),min(tf.y,1.-tf.y));
float gr=(1.-smoothstep(0.,.012+dist*.0018,ed))*(1.-smoothstep(8.,40.,dist));
vec3 col=uBase*(.97+.06*hs(ti))*(1.-.16*gr);col*=.86+.14*smoothstep(13.9,11.,abs(vW.x));
float ry=max(-v.y,.03);float s=9.1/ry;vec2 h=vW.xz+v.xz*s;float bw=.18+s*.03;
float L=(ln(h.x,-10.,bw)+ln(h.x,-5.,bw)+ln(h.x,5.,bw)+ln(h.x,10.,bw))*step(h.y,9.)*step(-206.,h.y)/(1.+s*.015);
float s2=10./ry;vec2 h2=vW.xz+v.xz*s2;float bw2=.3+s2*.03;float mz=fract((3.-h2.y)/12.);
float sk=(1.-smoothstep(3.2-bw2,3.2+bw2,abs(h2.x)))*smoothstep(.1,.2,mz)*(1.-smoothstep(.8,.9,mz))*step(h2.y,9.)*step(-206.,h2.y);
float win=0.;if(v.x>.01){float s3=(14.-vW.x)/v.x;float hy=ry*s3;float hz=vW.z+v.z*s3;win=step(.45,hy)*step(hy,9.8)*step(hz,9.)*step(-206.,hz)/(1.+s3*.04);}
if(v.z<-.01){float s4=(vW.z+206.)/-v.z;float hy4=ry*s4;win+=step(hy4,9.8)*step(abs(vW.x+v.x*s4),14.)/(1.+s4*.04);}
float fr=.05+.95*pow(1.-ry,5.);col+=(uRefl*(L*.8+sk*.35)+uWin*win*.55)*(.3+.7*fr)*uRK;
if(vW.z<uRoute.x&&vW.z>uRoute.y){float ax=abs(vW.x);float aw=.02+dist*.004;float c=fract((vW.z-1.1*ax)/1.6);
float m=(1.-smoothstep(.42,.42+aw,ax))*smoothstep(0.,aw,c)*(1.-smoothstep(.5-aw,.5,c));col=mix(col,uRC,m*.75);}
float fz=clamp((dist-uFog.x)/(uFog.y-uFog.x),0.,1.)*uFog.z;gl_FragColor=vec4(mix(col,uFC,fz),1.);}`;
  const VC = `attribute vec2 aP;uniform mat4 uM;uniform vec4 uX;uniform float uS,uY;void main(){vec2 p=aP*uS;p=vec2(p.x*uX.x-p.y*uX.y,p.x*uX.y+p.y*uX.x)+uX.zw;gl_Position=uM*vec4(p.x,uY,p.y,1.);}`;
  const FC = 'precision mediump float;uniform vec4 uCol;void main(){gl_FragColor=uCol;}';
  /* Flecha del suelo estilo Street View (punta hacia −z) */
  const CHEV = [0, -.62, .8, .12, 0, -.2, .8, .12, .8, .5, 0, -.2, 0, -.62, 0, -.2, -.8, .12, 0, -.2, -.8, .5, -.8, .12];

  let stage = 0, cv = null, gl = null, R = null, on = true, raf = 0, relT = 0, lost = 0, dirtyAtlas = true, dirtyGeo = true;
  let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0, camZ = SZ[typeof wi === 'number' ? wi : 0], tr = null, bump = 0, zoomK = 1, hv = 0, lastT = 0, lastFy = 1, lastAsp = 1;
  const stats = { frames: 0, ms: [], tris: 0 };

  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader');
      gl.attachShader(p, sh); gl.deleteShader(sh);
    }
    ['aP', 'aC', 'aT'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link');
    const u = {}, nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < nU; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  const buf = (data, idx) => { const b = gl.createBuffer(), t = idx ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER; gl.bindBuffer(t, b); gl.bufferData(t, data, gl.STATIC_DRAW); return b; };
  const mesh = m => ({ vb: buf(new Float32Array(m.v)), ib: buf(new Uint16Array(m.i), 1), n: m.i.length });
  const freeMesh = m => { if (m) { gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); } };

  function newCanvas() { const c = d.createElement('canvas'); c.className = 'v3-cv'; c.setAttribute('aria-hidden', 'true'); return c; }
  function setup() {
    const base = { alpha: false, depth: true, stencil: false, antialias: true,   /* también en móvil: las GPU móviles hacen el MSAA casi gratis y sin él los bordes se ven dentados */ premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' };
    let c = newCanvas(), x = null, low = false;
    try { x = c.getContext('webgl', { ...base, failIfMajorPerformanceCaveat: true }); } catch (e) { x = null; }
    if (!x) { c = newCanvas(); low = true; try { x = c.getContext('webgl', { ...base, antialias: false }) || c.getContext('experimental-webgl', { ...base, antialias: false }); } catch (e) { x = null; } }
    if (!x) return false;
    if (!low) { try { const ri = x.getExtension('WEBGL_debug_renderer_info'); low = !!ri && /SwiftShader|llvmpipe|Software/i.test(x.getParameter(ri.UNMASKED_RENDERER_WEBGL)); } catch (e) { /* nada */ } }
    cv = c; gl = x; cv.low = low; R = {}; stage = 0;    // low: GPU por software (lista negra, SwiftShader): DPR 1
    cv.addEventListener('webglcontextlost', onLost);
    cv.style.visibility = 'hidden'; vp.prepend(cv); dirtyAtlas = dirtyGeo = true;   // se enseña con el primer fotograma
    return true;
  }
  /* Preparación en varios fotogramas (shaders → atlas → textura → geometría): ninguna tarea larga de golpe */
  function prepare() {
    if (stage === 0) {
      R.main = prog(VS, FS); R.floor = prog(VF, FF); R.flat = prog(VC, FC);
      R.fl = { vb: buf(new Float32Array([-HW, 0, ZIN, HW, 0, ZIN, HW, 0, ZEND, -HW, 0, ZEND])), ib: buf(new Uint16Array([0, 1, 2, 0, 2, 3]), 1), n: 6 };
      R.ch = buf(new Float32Array(CHEV)); stage = 1; return true;
    }
    if (dirtyAtlas && !R.atl) { R.atl = atlas(); return true; }
    if (dirtyAtlas) { upload(); return true; }
    if (dirtyGeo) { geo(); return !R.shown; }
    return false;
  }
  function onLost(e) {
    e.preventDefault(); if (!gl || cv.dying) return;
    lost++; drop(); if (lost > 2) return fallback();
    setTimeout(sync, 50);              // nuevo canvas y contexto en el siguiente intento
  }
  function drop() {                    // olvida el contexto sin tocar la GPU (perdido o a punto de liberarse)
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (cv) { cv.removeEventListener('webglcontextlost', onLost); cv.remove(); }
    cv = gl = R = null;
  }
  function teardown() {                // liberar recursos al salir del 3D
    if (!gl) return;
    try {
      if (!gl.isContextLost()) {
        ['main', 'floor', 'flat'].forEach(k => R[k] && gl.deleteProgram(R[k].p));
        ['bg', 'op', 'gs', 'fl'].forEach(k => freeMesh(R[k])); if (R.ch) gl.deleteBuffer(R.ch); if (R.tex) gl.deleteTexture(R.tex);
        cv.dying = true; const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
      }
    } catch (e) { /* nada */ }
    drop();
  }
  function upload() {
      const { cv: ac, A } = R.atl; R.A = A; R.atl = null;
      if (R.tex) gl.deleteTexture(R.tex);
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, ac);   // 2 bytes/píxel: 2 MB (+ mipmaps)
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = !cv.low && gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      R.tex = t; dirtyAtlas = false; dirtyGeo = true; ac.width = ac.height = 1;   // suelta la memoria del canvas del atlas
  }
  function geo() {
      const s = scene(R.A); ['bg', 'op', 'gs'].forEach(k => freeMesh(R[k]));
      R.bg = mesh(s.bg); R.op = mesh(s.g); R.gs = mesh(s.gs); stats.tris = s.tris; dirtyGeo = false;
  }

  /* ---------- 5. Cámara y dibujo (solo bajo demanda) ---------- */
  function camBasis() {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    return { f: [sy * cp, sp, -cy * cp], r: [cy, 0, sy], u: [-sy * sp, cp, cy * sp] };
  }
  function matrix(asp, fy) {
    const { f, r, u } = camBasis(), e = [0, EYE, camZ], t = 1 / Math.tan(fy / 2), n = .5, fa = 3200, nf = 1 / (n - fa);
    const V = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1];
    const Pm = [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0], o = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += Pm[k * 4 + j] * V[i * 4 + k]; o[i * 4 + j] = s; }
    return o;
  }
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, cv.low ? 1 : 2);   // DPR limitado a 2 (a 1,5 los bordes se veían dentados en móviles reales)
    const w = Math.round(vp.clientWidth * dpr), h = Math.round(vp.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return w && h;
  }
  function draw() {
    const t0 = performance.now(), w = cv.width, h = cv.height, asp = w / h;
    let fy = 2 * Math.atan(Math.tan(39 * DEG) / asp); fy = clamp(fy, 50 * DEG, 96 * DEG);
    fy = 2 * Math.atan(Math.tan(fy / 2) / zoomK * (1 - bump)); lastFy = fy; lastAsp = asp;
    const M = matrix(asp, fy), E = [0, EYE, camZ], fc = C(P.fog), fog = [P.fogS, P.fogE, P.fogMax, 0];
    gl.viewport(0, 0, w, h); gl.clearColor(fc[0], fc[1], fc[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const m = R.main; gl.useProgram(m.p);
    gl.uniformMatrix4fv(m.u.uM, false, M); gl.uniform3fv(m.u.uE, E); gl.uniform4fv(m.u.uFog, fog); gl.uniform3fv(m.u.uFC, fc); gl.uniform1f(m.u.uA, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tex); gl.uniform1i(m.u.uT, 0);
    gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); gl.enableVertexAttribArray(0);
    const dm = o => { gl.bindBuffer(gl.ARRAY_BUFFER, o.vb); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 12); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 28); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.ib); gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_SHORT, 0); };
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND); dm(R.bg);          // cielo y suelo exterior: por capas
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); dm(R.op);                                     // terminal y aviones
    gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
    const fl = R.floor; gl.useProgram(fl.p);                                                     // suelo pulido
    gl.uniformMatrix4fv(fl.u.uM, false, M); gl.uniform3fv(fl.u.uE, E); gl.uniform4fv(fl.u.uFog, fog); gl.uniform3fv(fl.u.uFC, fc);
    gl.uniform3fv(fl.u.uBase, C(P.floor)); gl.uniform3fv(fl.u.uRefl, C(P.refl)); gl.uniform3fv(fl.u.uWin, C(P.win)); gl.uniform1f(fl.u.uRK, P.reflK);
    gl.uniform2f(fl.u.uRoute, camZ - 1.2, wi < LAST || camZ > SZ[LAST] + 1 ? SZ[LAST] - 1 : 99); gl.uniform3fv(fl.u.uRC, C(P.route));
    gl.bindBuffer(gl.ARRAY_BUFFER, R.fl.vb); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, R.fl.ib); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(m.p); gl.uniform1f(m.u.uA, P.glassA); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); dm(R.gs);   // cristal
    gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2);
    if (!tr) {                                                                                   // flechas del suelo
      const c = R.flat; gl.useProgram(c.p); gl.uniformMatrix4fv(c.u.uM, false, M);
      gl.bindBuffer(gl.ARRAY_BUFFER, R.ch); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      for (const [dir, ok] of [[1, wi < LAST], [-1, wi > 0]]) {
        if (!ok) continue;
        const rot = dir > 0 ? 0 : Math.PI, hot = hv === dir;
        gl.uniform4f(c.u.uX, Math.cos(rot), Math.sin(rot), 0, camZ - dir * 5);
        gl.uniform1f(c.u.uS, hot ? 1.22 : 1.14); gl.uniform1f(c.u.uY, .012); gl.uniform4f(c.u.uCol, 0, 0, 0, .25); gl.drawArrays(gl.TRIANGLES, 0, 12);
        gl.uniform1f(c.u.uS, hot ? 1.08 : 1); gl.uniform1f(c.u.uY, .025); gl.uniform4f(c.u.uCol, 1, 1, 1, hot ? 1 : .88); gl.drawArrays(gl.TRIANGLES, 0, 12);
      }
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
    stats.frames++; stats.ms.push(performance.now() - t0); if (stats.ms.length > 400) stats.ms.shift();
  }
  function step(now) {
    const dt = Math.min(64, now - (lastT || now)); lastT = now; let more = false;
    if (tr) {
      const k = Math.min(1, (now - tr.t0) / tr.dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camZ = tr.z0 + (tr.z1 - tr.z0) * e; bump = Math.sin(k * Math.PI) * .1;
      if (k >= 1) { tr = null; bump = 0; camZ = SZ[wi]; say(); } else more = true;
    }
    const a = 1 - Math.exp(-dt / 70);
    if (Math.abs(tYaw - yaw) > 1e-3) { yaw += (tYaw - yaw) * a; if (Math.abs(tYaw - yaw) <= 1e-3) yaw = tYaw; else more = true; }
    if (Math.abs(tPitch - pitch) > 1e-3) { pitch += (tPitch - pitch) * a; if (Math.abs(tPitch - pitch) <= 1e-3) pitch = tPitch; else more = true; }
    return more;
  }
  const active = () => on && !!gl && !v3d.hidden && !sec.hidden && !d.hidden;
  function frame(now) {
    raf = 0; if (!active()) return;
    try { if (stage === 0 || dirtyAtlas || dirtyGeo) { if (prepare()) { req(); return; } } } catch (e) { return fallback(); }
    const more = step(now);
    if (size()) { draw(); if (!R.shown) { R.shown = 1; cv.style.visibility = ''; } }
    if (more) req(); else lastT = 0;
  }
  function req() { if (!raf && active()) raf = requestAnimationFrame(frame); }

  /* ---------- 6. Recorrido sincronizado con main.js ---------- */
  function moveTo(from) {
    const z1 = SZ[wi];
    if (from !== wi && active() && !instant() && Math.abs(camZ - z1) > .01) tr = { z0: camZ, z1, t0: performance.now(), dur: clamp(420 + Math.abs(z1 - camZ) * 5, 450, 820) };
    else { tr = null; bump = 0; camZ = z1; say(); }
    hv = 0; vp.classList.remove('v3-hot'); paint(); req();
  }
  const turn = deg => { tYaw += deg * DEG; if (instant()) yaw = tYaw; req(); say(); };
  const center = () => { const a = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI; tYaw = a; tPitch = 0; if (instant()) { yaw = a; pitch = 0; } req(); say(); };

  /* ---------- 7. Textos: dónde estás y qué tienes delante ---------- */
  const chip = d.createElement('div'); chip.className = 'v3-where'; chip.setAttribute('aria-hidden', 'true'); chip.innerHTML = '<b></b><small></small>';
  const desc = d.createElement('p'); desc.className = 'v3-desc'; desc.id = 'v3desc'; desc.setAttribute('aria-live', 'polite');
  function describe() {
    const f = curF(), dist = WP[LAST].m - WP[wi].m, a = ((yaw / DEG) % 360 + 540) % 360 - 180;
    let fr;
    if (Math.abs(a) <= 45) fr = wi < LAST ? `Delante: ${lc(wn(wi + 1))}` : `Delante: la cristalera y tu avión, junto a tu puerta${f.gate ? ' ' + f.gate : ''}`;
    else if (a > 45 && a < 135) fr = 'Delante: la cristalera, con la pista y los aviones';
    else if (a < -45 && a > -135) fr = `Delante: el cartel de servicios (${WP[wi].sv.map(lc).join(', ')})`;
    else fr = wi > 0 ? `Delante: el camino de vuelta a ${lc(wn(wi - 1))}` : 'Delante: la salida a la calle (taxis y metro)';
    return `${fr}. ` + (dist ? `Tu puerta${f.gate ? ' ' + f.gate : ''} está a ${dist} m (${Math.ceil(dist / 80)} min andando).` : `Has llegado a tu puerta${f.gate ? ' ' + f.gate : ''}.`) + ` Estás en: ${wn(wi)}, paso ${wi + 1} de ${WP.length}.`;
  }
  let sayT = 0;
  function say() { clearTimeout(sayT); sayT = setTimeout(() => { if (!on || tr) return; const t = describe(); if (desc.textContent !== t) desc.textContent = t; }, instant() ? 0 : 450); }
  function paint() {
    if (!on) return;
    const b = chip.querySelector('b'), s = chip.querySelector('small'), t = wn(wi), n = `${wi + 1} de ${WP.length}`;
    if (b.textContent !== t) b.textContent = t; if (s.textContent !== n) s.textContent = n;
  }
  /* Controles con texto completo en modo sencillo */
  const LBL = { tl: ['⟲ Mirar izq.', 'Mirar a la izquierda'], tr: ['Mirar der. ⟳', 'Mirar a la derecha'], tf: ['▲ Avanzar', 'Avanzar'], tb: ['▼ Retroceder', 'Volver atrás'] };
  function labels() {
    const s = on && root.dataset.acc === 'sencillo' ? 1 : 0;
    for (const id in LBL) { const b = d.getElementById(id); if (b && b.textContent !== LBL[id][s]) b.textContent = LBL[id][s]; }
  }

  /* ---------- 8. Entrada: arrastrar, teclado, flechas del suelo ---------- */
  function pick(px, py) {
    if (!cv) return 0;
    const rc = cv.getBoundingClientRect(), nx = (px - rc.left) / rc.width * 2 - 1, ny = 1 - (py - rc.top) / rc.height * 2;
    const ty = Math.tan(lastFy / 2), tx = ty * lastAsp, { f, r, u } = camBasis();
    const dv = [0, 1, 2].map(i => f[i] + r[i] * nx * tx + u[i] * ny * ty);
    if (dv[1] > -1e-3) return 0;
    const t = -EYE / dv[1], hx = dv[0] * t, hz = camZ + dv[2] * t;
    if (wi < LAST && Math.hypot(hx, hz - (camZ - 5)) < 1.3) return 1;
    if (wi > 0 && Math.hypot(hx, hz - (camZ + 5)) < 1.3) return -1;
    return 0;
  }
  let drag = null;
  vp.addEventListener('pointerdown', e => {
    if (!on || !cv || e.target !== cv || e.button > 0) return;
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (_) { /* nada */ }
    vp.classList.add('v3-drag');
  });
  vp.addEventListener('pointermove', e => {
    if (!on || !cv) return;
    if (drag && e.pointerId === drag.id) {
      const k = 2 * Math.atan(Math.tan(lastFy / 2) * lastAsp) / (cv.clientWidth || 1);   // la escena sigue al dedo
      yaw -= (e.clientX - drag.x) * k; pitch = clamp(pitch + (e.clientY - drag.y) * k, -.45, .35); tYaw = yaw; tPitch = pitch;
      drag.x = e.clientX; drag.y = e.clientY; req();
    } else if (e.pointerType === 'mouse' && e.target === cv) {
      const h = pick(e.clientX, e.clientY); if (h !== hv) { hv = h; vp.classList.toggle('v3-hot', !!h); req(); }
    }
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const click = e.type === 'pointerup' && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 7;
    drag = null; vp.classList.remove('v3-drag');
    if (click) { const h = pick(e.clientX, e.clientY); if (h) setWp(wi + h); } else say();
  };
  vp.addEventListener('pointerup', endDrag); vp.addEventListener('pointercancel', endDrag);
  vp.addEventListener('pointerleave', () => { if (hv && !drag) { hv = 0; vp.classList.remove('v3-hot'); req(); } });

  const keys = e => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') turn(k === 'ArrowLeft' ? -30 : 30);
    else if (k === 'ArrowUp') setWp(wi + 1);
    else if (k === 'ArrowDown') setWp(wi - 1);
    else if (k === 'PageUp' || k === 'PageDown') { tPitch = clamp(tPitch + (k === 'PageUp' ? .17 : -.17), -.45, .35); if (instant()) pitch = tPitch; req(); }
    else if (k === 'Home') center();
    else return;
    e.preventDefault();
  };

  /* ---------- 9. Enganche con main.js (envolturas; el visor anterior queda de reserva) ---------- */
  const IDS = ['tl', 'tr', 'cmp', 'iloc'], old = { down: vp.onpointerdown, key: vp.onkeydown, label: vp.getAttribute('aria-label'), clicks: {} };
  IDS.forEach(id => { const b = d.getElementById(id); if (b) old.clicks[id] = b.onclick; });
  const ob3 = build3d, osw = setWp;
  window.build3d = function () {
    if (!on) return ob3.apply(this, arguments);
    const w = $('#world'); if (w) w.textContent = '';
    builtFor = curCode; dirtyAtlas = true; req();      // la puerta o el vuelo pueden haber cambiado: se rehacen carteles
  };
  window.setWp = function () { const from = wi, r = osw.apply(this, arguments); if (on) moveTo(from); return r; };

  function attach() {
    vp.classList.add('v3-on'); vp.onpointerdown = null; vp.onkeydown = keys;
    vp.setAttribute('aria-label', 'Vista 3D del interior de la terminal, estilo Street View. Arrastra o usa las flechas izquierda y derecha para mirar alrededor; flecha arriba para avanzar y abajo para volver.');
    vp.setAttribute('aria-describedby', 'v3desc');
    const set = (id, fn) => { const b = d.getElementById(id); if (b) b.onclick = fn; };
    set('tl', () => turn(-45)); set('tr', () => turn(45)); set('cmp', center);
    set('iloc', e => { if (!v3d.hidden) center(); else if (old.clicks.iloc) old.clicks.iloc.call(d.getElementById('iloc'), e); });
    vp.append(chip, desc);
    const w = $('#world'); if (w) w.textContent = '';
    if (typeof builtFor !== 'undefined') builtFor = curCode;
  }
  function fallback() {                // sin WebGL: visor anterior, sin errores
    if (!on) return;
    on = false; teardown(); vp.classList.remove('v3-on', 'v3-hot', 'v3-drag'); chip.remove(); desc.remove();
    vp.onpointerdown = old.down; vp.onkeydown = old.key; if (old.label) vp.setAttribute('aria-label', old.label); vp.removeAttribute('aria-describedby');
    IDS.forEach(id => { const b = d.getElementById(id); if (b) b.onclick = old.clicks[id]; });
    labels(); builtFor = '';
    try { if (!sec.hidden) renderMapa(); } catch (e) { /* nada */ }
  }
  function sync() {
    if (!on) return;
    if (!v3d.hidden && !sec.hidden) {
      clearTimeout(relT); relT = 0;
      if (!gl && !setup()) return fallback();
      if (!tr) camZ = SZ[wi];
      paint(); say(); req();
    } else {
      if (raf) { cancelAnimationFrame(raf); raf = 0; } tr = null; bump = 0; lastT = 0;
      if (gl && !relT) relT = setTimeout(() => { relT = 0; if (v3d.hidden || sec.hidden) teardown(); }, 3000);
    }
  }

  attach(); labels(); paint();
  new MutationObserver(sync).observe(v3d, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(sync).observe(sec, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(ms => {
    for (const m of ms) { if (m.attributeName === 'data-palette') { dirtyAtlas = dirtyGeo = true; req(); } if (m.attributeName === 'data-theme') { dirtyGeo = true; req(); } if (m.attributeName === 'data-acc') { labels(); say(); } }
  }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-acc', 'data-palette'] });
  d.addEventListener('visibilitychange', () => { if (d.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } lastT = 0; } else req(); });
  if (window.ResizeObserver) new ResizeObserver(() => req()).observe(vp);
  for (const id of ['izin', 'izout']) { const b = d.getElementById(id); if (b) b.addEventListener('click', () => { if (on && !v3d.hidden && typeof vz === 'number') { zoomK = vz; req(); } }); }
  sync();

  /* Para las pruebas de rendimiento (solo lectura) */
  window.tbVisor3d = { get on() { return on && !!gl; }, get frames() { return stats.frames; }, get ms() { return stats.ms.slice(); }, get tris() { return stats.tris; }, get low() { return !!(cv && cv.low); } };
})();

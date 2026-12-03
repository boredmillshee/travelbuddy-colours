/* =====================================================================
   TravelBuddy · capa «social» (tarea 23). Se carga después de wow3.js y antes de sencillo.js.
   No cambia main.js: envuelve drawForum, drawPub, drawCommunity, showDash y F.put.
   Quitar este <script> (y el <link> de css/social.css) deja la app como estaba.
   1) Foro como postales: la categoría pasa a un sello.  2) Foto de perfil (user.photo, 128×128 JPEG).
   3) Al entrar (registro o login correctos), el billete de acceso se corta por la línea perforada.
   ===================================================================== */
(() => {
  'use strict';
  if (typeof drawForum !== 'function' || typeof showDash !== 'function') return;
  const q = (s, r = document) => r.querySelector(s), qa = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = () => document.documentElement.dataset.acc === 'sencillo' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ICO = { Aeropuerto: '🛫', 'Documentación': '🛂', Equipaje: '🧳', Destinos: '🗺️', Familia: '👨‍👧', Otros: '✉️' };
  const stamp = cat => { const s = document.createElement('span'); s.className = 'tb-stamp';
    s.innerHTML = `<span><i aria-hidden="true">${ICO[cat] || '✉️'}</i><span class="sr">Categoría: </span>${esc(cat)}</span>`; return s; };

  /* ---------- Fotos: utilidades ---------- */
  const MAX = 5 * 1024 * 1024, cache = new Map();
  const loadImg = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  function toJpeg(img, size, budget) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, side = Math.min(w, h);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, size, size);  /* PNG con transparencia: fondo blanco */
    x.imageSmoothingQuality = 'high'; x.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
    let qv = .8, d = c.toDataURL('image/jpeg', qv);
    while (budget && d.length * .75 > budget && qv > .3) { qv -= .1; d = c.toDataURL('image/jpeg', qv); }
    return d;
  }
  /* Miniatura (48 px para el foro, ≤ 4 KB; 96 px para el perfil público) a partir de user.photo */
  async function thumb(src, size) {
    const k = size + '|' + src; if (cache.has(k)) return cache.get(k);
    const d = toJpeg(await loadImg(src), size, size <= 48 ? 4096 : 6144); cache.set(k, d); return d;
  }
  const paintAv = (el, src) => {
    if (!el) return;
    el.classList.toggle('tb-ph', !!src);
    el.style.background = src ? `url("${src}") center/cover no-repeat` : '';
  };
  /* Foto de otra persona: su perfil público manda (refleja cambios); si no hay perfil, la del mensaje */
  const photoFor = (uid, ph) => {
    if (user && uid && uid === user.uid) return user.photo || null;
    const p = uid && FD.profiles[uid]; return p ? p.ph || null : ph || null;
  };

  /* Publicar y responder llevan la miniatura (envolviendo F.put; el flujo de main.js no cambia) */
  const put0 = F.put;
  F.put = async function (p, v) {
    try {
      if (user && user.photo && v && typeof v === 'object' && !v.del) {
        if (/^(posts|replies)\//.test(p) && v.uid === user.uid) v = { ...v, ph: await thumb(user.photo, 48) };
        else if (p === 'profiles/' + user.uid) v = { ...v, ph: await thumb(user.photo, 96) };
      }
    } catch (e) { /* sin miniatura: se publica igual */ }
    return put0.call(this, p, v);
  };

  /* ---------- 1. Foro: postales con sello y fotos ---------- */
  const draw0 = drawForum;
  drawForum = function () {
    draw0.apply(this, arguments);
    qa('#forum > article.post').forEach(art => {
      const rp = q('[data-rp]', art), id = rp && rp.dataset.rp, meta = q(':scope > .who > span:not(.av)', art), b = meta && q(':scope > b', meta);
      if (b) {  /* la categoría sale de la línea de datos y pasa al sello */
        const prev = b.previousSibling; if (prev && prev.nodeType === 3) prev.textContent = prev.textContent.replace(/\s·\s$/, '');
        const st = stamp(b.textContent); b.remove(); q(':scope > .who', art).after(st); art.classList.add('tb-st');
      }
      if (!id) return;
      const seed = /^s\d+$/.test(id), post = seed ? null : FD.posts[id];
      if (post) paintAv(q(':scope > .who .av', art), photoFor(post.uid, post.ph));
      const base = seed ? (FORUM[+id.slice(1)] || [, , , , , []])[5].length : 0;
      const extra = Object.entries(FD.replies[id] || {}).sort((x, y) => x[1].ts - y[1].ts);
      qa(':scope > .rp > div', art).forEach((d, i) => { const r = i >= base && extra[i - base]; if (r) paintAv(q('.av', d), photoFor(r[1].uid, r[1].ph)); });
    });
  };
  /* Hueco del sello en «Haz una pregunta» */
  const pC = q('#pC'), form = q('#postForm');
  if (pC && form) {
    const slot = stamp(pC.value); slot.classList.add('tb-slot'); slot.setAttribute('aria-hidden', 'true'); q('.sr', slot).remove(); form.prepend(slot);
    pC.addEventListener('change', () => { q('span', slot).innerHTML = `<i>${ICO[pC.value] || '✉️'}</i>${esc(pC.value)}`; q('i', slot).setAttribute('aria-hidden', 'true'); });
  }

  /* ---------- 2. Foto de perfil ---------- */
  /* La foto se pone pulsando el círculo del avatar en Perfil. Si ya hay foto, el círculo abre un menú pequeño
     con «Cambiar foto» y «Quitar foto». */
  const prof = q('[data-page=perfil] .prof > div');
  const avL = q('#avL');
  let msg, inp, menu;
  if (prof && avL) {
    const box = document.createElement('div'); box.className = 'tb-phctl';
    box.innerHTML = '<input type="file" id="tbPhIn" class="sr" accept="image/*" tabindex="-1" aria-hidden="true">'
      + '<div class="tb-phmenu" id="tbPhMenu" role="menu" aria-label="Foto de perfil" hidden>'
      + '<button type="button" role="menuitem" data-ph="cambiar">Cambiar foto</button>'
      + '<button type="button" role="menuitem" data-ph="quitar">Quitar foto</button></div>'
      + '<small id="tbPhMsg" class="muted sm" role="status"></small>';
    prof.append(box); inp = q('#tbPhIn'); msg = q('#tbPhMsg'); menu = q('#tbPhMenu');
    /* El círculo pasa a ser un botón accesible */
    avL.removeAttribute('aria-hidden'); avL.setAttribute('role', 'button'); avL.tabIndex = 0; avL.classList.add('tb-avbtn');
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('bad', !!bad); };
    const closeMenu = (focusAv) => { if (menu.hidden) return; menu.hidden = true; avL.setAttribute('aria-expanded', 'false'); if (focusAv) avL.focus(); };
    const openMenu = () => { menu.hidden = false; avL.setAttribute('aria-expanded', 'true'); menu.querySelector('button').focus(); };
    const onAv = () => { if (!user) return; if (user.photo) { menu.hidden ? openMenu() : closeMenu(true); } else inp.click(); };
    avL.addEventListener('click', onAv);
    avL.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAv(); } });
    menu.addEventListener('click', e => {
      const b = e.target.closest('[data-ph]'); if (!b || !user) return;
      closeMenu(false);
      if (b.dataset.ph === 'cambiar') { inp.click(); return; }
      delete user.photo; save(); paintMine(); publishProfile(true); drawForum(); say('Foto quitada. Vuelven a verse tus iniciales.'); avL.focus();
    });
    menu.addEventListener('keydown', e => {
      const items = [...menu.querySelectorAll('button')], i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
      else if (e.key === 'Tab') closeMenu(false);
    });
    document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target) && e.target !== avL) closeMenu(false); });
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; inp.value = ''; if (!f || !user) return;
      if (!/^image\//.test(f.type)) return say('Ese archivo no es una imagen. Elige una foto (JPG, PNG o WebP).', true);
      if (f.size > MAX) return say(`La foto pesa ${(f.size / 1048576).toFixed(1).replace('.', ',')} MB. Elige una de 5 MB como máximo.`, true);
      say('Preparando la foto…');
      const url = URL.createObjectURL(f);
      try { user.photo = toJpeg(await loadImg(url), 128); }
      catch (e) { return say('No se ha podido leer esa imagen. Prueba con otra foto (JPG o PNG).', true); }
      finally { URL.revokeObjectURL(url); }
      save(); paintMine(); publishProfile(true); drawForum(); say('Foto guardada. Ya se ve en tu perfil y en el foro.');
    });
  }
  function paintMine() {
    const src = user && user.photo || null;
    paintAv(q('#avatar'), src); paintAv(q('#avL'), src);
    if (avL) {
      avL.setAttribute('aria-label', src ? 'Tu foto de perfil. Pulsa para cambiarla o quitarla' : 'Poner foto de perfil');
      if (src) avL.setAttribute('aria-haspopup', 'menu'); else { avL.removeAttribute('aria-haspopup'); avL.removeAttribute('aria-expanded'); if (menu) menu.hidden = true; }
    }
  }
  /* Perfiles públicos (desde el foro y desde «Ver personas registradas») */
  const pub0 = drawPub, com0 = drawCommunity;
  drawPub = function () { pub0.apply(this, arguments); const p = FD.profiles[pubU]; if (p) paintAv(q('#pubBox .avL'), photoFor(pubU, p.ph)); };
  drawCommunity = function () {
    com0.apply(this, arguments);
    if (viewU && FD.profiles[viewU]) paintAv(q('#comBox .avL'), photoFor(viewU, FD.profiles[viewU].ph));
    qa('#comBox .com[data-u]').forEach(b => { const p = FD.profiles[b.dataset.u]; if (p) paintAv(q('.av', b), photoFor(b.dataset.u, p.ph)); });
  };

  /* ---------- 3. Acceso: el billete se corta por la línea perforada ---------- */
  const dash0 = showDash;
  showDash = function () {
    const auth = q('#auth'), fromAuth = auth && !auth.hidden && !calm();
    let ov = null;
    if (fromAuth) { try { ov = ticket(auth); } catch (e) { ov = null; } }
    const r = dash0.apply(this, arguments);
    paintMine();
    if (ov) cut(ov);
    return r;
  };
  /* Copia visual del billete justo antes de que main.js oculte el acceso */
  function ticket(auth) {
    const box = q('.authbox', auth); if (!box) return null;
    const ar = auth.getBoundingClientRect(), br = box.getBoundingClientRect();
    let y = parseFloat(getComputedStyle(box, '::before').top);
    if (!(y > 0) || getComputedStyle(box, '::before').content === 'none') { const b = q('.brand', box); y = b ? b.offsetTop + b.offsetHeight + 8 : br.height * .25; }
    const ov = auth.cloneNode(true); ov.removeAttribute('id'); ov.hidden = false; ov.classList.add('tb-cut'); ov.setAttribute('aria-hidden', 'true'); ov.inert = true;
    qa('[id]', ov).forEach(n => n.removeAttribute('id')); qa('[name]', ov).forEach(n => n.removeAttribute('name'));
    const oi = qa('input', box); qa('.authbox input', ov).forEach((n, i) => { if (oi[i]) n.value = oi[i].value; });
    ov.style.top = ar.top + 'px'; ov.style.height = ar.height + 'px';
    const a = q('.authbox', ov), b = a.cloneNode(true);
    const W = br.width, H = br.height, t = 9, amp = 3.5, zig = [];   /* borde rasgado en zigzag, común a las dos piezas */
    for (let x = 0, k = 0; x <= W + t; x += t / 2, k++) zig.push([Math.min(x, W), y + (k % 2 ? amp : -amp)]);
    const P = pts => 'polygon(' + pts.map(([x, yy]) => `${x.toFixed(1)}px ${yy.toFixed(1)}px`).join(',') + ')';
    [a, b].forEach(n => Object.assign(n.style, { left: br.left + 'px', top: (br.top - ar.top) + 'px', width: W + 'px', height: H + 'px', maxWidth: 'none' }));
    a.style.clipPath = P([[0, 0], [W, 0], ...zig.slice().reverse()]);           /* talón: la parte de arriba, con la marca */
    b.style.clipPath = P([...zig, [W, H], [0, H]]);                            /* el billete: el resto */
    a.classList.add('tb-stub'); a.after(b); document.body.append(ov);
    return ov;
  }
  function cut(ov) {
    const [stub, body] = qa('.authbox', ov), T = 1100, O = 'cubic-bezier(.2,.7,.3,1)', I = 'cubic-bezier(.55,0,.8,.3)';
    const done = () => ov.remove(); setTimeout(done, 1500);
    try {
      /* tensión (0–15 %) → el talón se rasga y se separa (15–42 %) → se va y aparece la app (42–100 %) */
      stub.style.transformOrigin = '100% 100%';
      stub.animate([{ transform: 'none', easing: O }, { transform: 'translate(0,-3px) rotate(-.6deg)', offset: .15, easing: O },
        { transform: 'translate(28px,-36px) rotate(7deg)', offset: .42, easing: I }, { transform: 'translate(240px,-85vh) rotate(28deg)' }], { duration: T, fill: 'forwards' });
      body.animate([{ transform: 'none', easing: O }, { transform: 'translateY(2px)', offset: .15, easing: O },
        { transform: 'translateY(10px) rotate(-.8deg)', offset: .42, easing: I }, { transform: 'translateY(24vh) rotate(-2deg)', opacity: 0 }], { duration: T, fill: 'forwards' });
      ov.animate([{ opacity: 1 }, { opacity: 1, offset: .45, easing: 'ease-in-out' }, { opacity: 0 }], { duration: T, fill: 'forwards' }).onfinish = done;
    } catch (e) { done(); }
  }

  /* main.js pudo recuperar la sesión antes de que cargara este archivo */
  paintMine(); if (user && !q('#shell').hidden) drawForum();
  /* «Mi mundo» solo en Perfil: en Social se quitan la pestaña y la barra de pestañas (queda solo el foro) */
  const tabMundo = q('[data-st=mundo]'); if (tabMundo) { tabMundo.hidden = true; const bar = tabMundo.closest('.stabs'); if (bar) bar.hidden = true; }
  const hintSoc = q('[data-page=social] .hint'); if (hintSoc) hintSoc.textContent = 'Haz una pregunta en el foro o lee las respuestas de otros viajeros.';
})();

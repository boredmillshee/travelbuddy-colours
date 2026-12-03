/* =====================================================================
   TravelBuddy · capa «colores» (carpeta «prueba color»). Va con css/colores.css.
   Selector de colores de la app en Configuración: tres círculos (clásico, sky, matcha).
   - La elección se guarda en este dispositivo (localStorage, clave tb_palette).
   - Se aplica con <html data-palette="…">; el pequeño script del <head> de index.html lo pone
     antes de pintar para que no haya parpadeo.
   - No toca ninguna otra parte de la app: quitar este <script>, el <link> de colores.css y el
     <article id="palPanel"> de index.html deja todo como el clásico.
   ===================================================================== */
(function () {
  'use strict';
  const root = document.documentElement;
  const KEY = 'tb_palette';
  const PALS = [
    { id: 'clasico', name: 'Clásico', desc: 'Burdeos y crema', meta: '#5d0000' },
    { id: 'sky', name: 'Sky', desc: 'Azules claros', meta: '#2a7bbd' },
    { id: 'matcha', name: 'Matcha', desc: 'Marrones cozy y verdes pastel', meta: '#5a7345' }
  ];
  const ids = PALS.map(p => p.id);
  const get = () => { let v = null; try { v = localStorage.getItem(KEY); } catch (e) { /* sin almacenamiento */ } return ids.includes(v) ? v : 'clasico'; };
  let cur = get();

  const rg = document.getElementById('palRg');
  const st = document.getElementById('palSt');
  const metaTheme = document.querySelector('meta[name=theme-color]');

  function paint() {
    const p = PALS.find(x => x.id === cur) || PALS[0];
    root.dataset.palette = p.id;
    if (metaTheme) metaTheme.setAttribute('content', p.meta);
    if (!rg) return;
    rg.innerHTML = PALS.map(x =>
      `<button type="button" class="pal" role="radio" aria-checked="${x.id === cur}" tabindex="${x.id === cur ? 0 : -1}" data-p="${x.id}" aria-label="${x.name}: ${x.desc}">` +
      `<span class="pal-dot" data-p="${x.id}" aria-hidden="true"></span><span>${x.name}</span><small>${x.desc}</small></button>`
    ).join('');
    if (st) st.textContent = 'Activo: ' + p.name + ' (' + p.desc.toLowerCase() + ').';
  }

  function set(id, focus) {
    if (!ids.includes(id)) return;
    cur = id;
    try { localStorage.setItem(KEY, id); } catch (e) { /* sin almacenamiento */ }
    paint();
    if (focus) { const b = rg && rg.querySelector('[data-p="' + id + '"]'); if (b) b.focus(); }
  }

  if (rg) {
    rg.addEventListener('click', e => { const b = e.target.closest('.pal'); if (b) set(b.dataset.p, true); });
    rg.addEventListener('keydown', e => {
      const k = e.key, i = ids.indexOf(cur);
      if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); set(ids[(i + 1) % ids.length], true); }
      else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); set(ids[(i + ids.length - 1) % ids.length], true); }
    });
  }
  paint();
})();

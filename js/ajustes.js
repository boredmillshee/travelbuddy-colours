/* =====================================================================
   TravelBuddy · capa «ajustes» (tarea 24). Va con css/ajustes.css.
   Tutorial: main.js pinta cada paso en drawTut() y desactiva «Anterior»
   (#tutPrev.disabled = !ti) en el primer paso. Aquí se observa ese atributo y,
   cuando está desactivado, el botón se oculta del todo ([hidden]): ni se ve ni
   lo anuncia el lector de pantalla. No toca main.js; vale en sencillo, normal y avanzado.
   ===================================================================== */
(function () {
  'use strict';
  const prev = document.getElementById('tutPrev');
  if (!prev) return;
  const sync = () => {
    const off = prev.disabled;
    if (prev.hidden !== off) prev.hidden = off;
    /* si el foco estaba en «Anterior» al volver al paso 1, se pasa a «Siguiente» */
    if (off && document.activeElement === prev) { const n = document.getElementById('tutNext'); if (n) n.focus(); }
  };
  new MutationObserver(sync).observe(prev, { attributes: true, attributeFilter: ['disabled'] });
  sync();
})();

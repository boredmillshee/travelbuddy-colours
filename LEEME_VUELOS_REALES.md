# TravelBuddy · VISTA PREVIA Pruebas — Vuelos reales

Esta carpeta es una copia de prueba. La versión buena (VISTA_PREVIA_completa) no se ha tocado.

## Qué añade
- En **Mi viaje** puedes escribir un número de vuelo **real** (por ejemplo IB3166, VY1234, FR5432) y aparecen sus datos reales:
  aerolínea, origen y destino, horas, terminal, puerta, estado y retraso, modelo y matrícula del avión, terminal y cinta de equipaje de llegada.
- Lo que el servicio no da lo completa la app: duración, distancia, ciudad y país, ficha técnica típica del modelo de avión
  y, para destinos nuevos, datos generales de la Guía (moneda, idioma, enchufe, hora y cómo llegar al centro).
- Wi-Fi y enchufes: ningún servicio gratuito lo da → «Consulta con tu aerolínea».
- Si no hay clave, se acaban las búsquedas o no hay internet, todo sigue funcionando con los vuelos de demostración TB1234 y TB2026.

## Cómo activarlo (5 minutos, gratis)
1. Crea una cuenta gratuita en https://aviationstack.com (plan Free: 100 búsquedas al mes, sin tarjeta).
2. Copia tu «API Access Key» del panel de Aviationstack.
3. Abre la app → Configuración (⚙) → «Vuelos reales» → pega la clave → «Guardar clave».
4. Ve a Mi viaje y busca un vuelo real de hoy o de los próximos días.

## Modo presentación: vuelos reales para TODOS (sin que cada persona ponga clave)
1. Guarda tu clave como en el paso 3 de arriba.
2. En Configuración → Vuelos reales → «Para la presentación (administrador)», escribe el código de administrador
   (el mismo que el de «Limpiar demo») y pulsa **Activar para todos**.
3. Desde ese momento, cualquiera que abra la web puede buscar vuelos reales.
   - **Solo para mí**: los demás dejan de usarla; tú la sigues usando con tu clave.
   - **Desactivar para todos**: vuelve a como antes.
- Las 100 búsquedas del mes se comparten entre todos. Para ahorrar, si alguien busca un vuelo, durante 15 minutos
  los demás lo ven sin gastar otra búsqueda.
- La clave compartida se guarda (algo camuflada) en la base de datos del foro, en un apartado aparte que «Limpiar demo»
  no borra. Quien tenga acceso técnico a la base de datos podría leerla: **desactívala al terminar la presentación**
  y, si quieres más tranquilidad, genera una clave nueva en tu panel de Aviationstack.

## Importante
- La clave se guarda SOLO en tu navegador. No la pongas nunca en el código ni la subas a GitHub.
- Cada búsqueda nueva gasta 1 de tus 100 búsquedas del mes. Repetir la misma búsqueda en 15 minutos no gasta.
- Para quitar esta función: borra la línea `js/vuelosreales.js` y la de `css/vuelosreales.css` de index.html.

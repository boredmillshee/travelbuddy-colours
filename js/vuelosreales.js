/* TravelBuddy · Vuelos reales (prueba) — capa vuelosreales.js
   Busca vuelos reales en Aviationstack (plan gratuito: 100 peticiones al mes, con HTTPS y CORS) cuando el número
   escrito en Mi viaje no es uno de los vuelos de demostración. Si no hay clave, se agotan las búsquedas o falla la red,
   la app sigue funcionando con los vuelos de demostración (TB1234, TB2026).
   - La clave se guarda SOLO en este navegador (localStorage 'tb_avs_key'); nunca va en el código ni en Firebase.
   - Cada búsqueda gasta 1 petición. Se guarda en caché 15 min para no gastar de más, y el último vuelo se recuerda
     para que al recargar la página siga apareciendo.
   - Lo que la API no da (duración, distancia, ciudad/país, ficha técnica del modelo de avión) lo completa esta capa
     con tablas locales; lo que nadie da (wifi, enchufes) se indica como «consulta con tu aerolínea».
   Se carga justo después de flights.js y antes de main.js. Quitar su línea de index.html deja la app como estaba. */
(function () {
  'use strict';
  if (window.__tbVuelosReales) return; window.__tbVuelosReales = true;

  const API = 'https://api.aviationstack.com/v1/flights';
  const K_KEY = 'tb_avs_key', K_CACHE = 'tb_rf_cache', K_USO = 'tb_avs_uso';
  const TTL = 15 * 60 * 1000, LIMITE = 100;
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
               set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* almacenamiento lleno o bloqueado */ } },
               del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
  const jget = (k, d) => { try { return JSON.parse(ls.get(k)) || d; } catch (e) { return d; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Tablas locales ---------- */
  /* Aeropuertos: IATA → [ciudad, país (como en la app), lat, lon] */
  const AP = {
    MAD: ['Madrid', 'España', 40.49, -3.57], BCN: ['Barcelona', 'España', 41.30, 2.08], AGP: ['Málaga', 'España', 36.67, -4.50],
    PMI: ['Palma de Mallorca', 'España', 39.55, 2.74], ALC: ['Alicante', 'España', 38.28, -0.56], VLC: ['Valencia', 'España', 39.49, -0.48],
    SVQ: ['Sevilla', 'España', 37.42, -5.90], BIO: ['Bilbao', 'España', 43.30, -2.91], LPA: ['Gran Canaria', 'España', 27.93, -15.39],
    TFN: ['Tenerife Norte', 'España', 28.48, -16.34], TFS: ['Tenerife Sur', 'España', 28.04, -16.57], IBZ: ['Ibiza', 'España', 38.87, 1.37],
    MAH: ['Menorca', 'España', 39.86, 4.22], ACE: ['Lanzarote', 'España', 28.95, -13.61], FUE: ['Fuerteventura', 'España', 28.45, -13.86],
    SCQ: ['Santiago de Compostela', 'España', 42.90, -8.42], OVD: ['Asturias', 'España', 43.56, -6.03], GRX: ['Granada', 'España', 37.19, -3.78],
    XRY: ['Jerez', 'España', 36.74, -6.06], ZAZ: ['Zaragoza', 'España', 41.67, -1.04], VGO: ['Vigo', 'España', 42.23, -8.63],
    SDR: ['Santander', 'España', 43.43, -3.82], LCG: ['A Coruña', 'España', 43.30, -8.38], REU: ['Reus', 'España', 41.15, 1.17],
    GRO: ['Girona', 'España', 41.90, 2.76], MJV: ['Murcia', 'España', 37.80, -1.13], RMU: ['Murcia', 'España', 37.80, -1.13],
    CDG: ['París', 'Francia', 49.01, 2.55], ORY: ['París', 'Francia', 48.72, 2.38], NCE: ['Niza', 'Francia', 43.66, 7.22],
    LYS: ['Lyon', 'Francia', 45.73, 5.08], MRS: ['Marsella', 'Francia', 43.44, 5.22], TLS: ['Toulouse', 'Francia', 43.63, 1.37],
    BOD: ['Burdeos', 'Francia', 44.83, -0.72], NTE: ['Nantes', 'Francia', 47.15, -1.61],
    LIS: ['Lisboa', 'Portugal', 38.77, -9.13], OPO: ['Oporto', 'Portugal', 41.24, -8.68], FAO: ['Faro', 'Portugal', 37.01, -7.97],
    FNC: ['Funchal', 'Portugal', 32.70, -16.77],
    FCO: ['Roma', 'Italia', 41.80, 12.25], CIA: ['Roma', 'Italia', 41.80, 12.59], MXP: ['Milán', 'Italia', 45.63, 8.72],
    LIN: ['Milán', 'Italia', 45.45, 9.28], BGY: ['Bérgamo', 'Italia', 45.67, 9.70], VCE: ['Venecia', 'Italia', 45.51, 12.35],
    NAP: ['Nápoles', 'Italia', 40.88, 14.29], BLQ: ['Bolonia', 'Italia', 44.53, 11.29], FLR: ['Florencia', 'Italia', 43.81, 11.20],
    PSA: ['Pisa', 'Italia', 43.68, 10.39], CTA: ['Catania', 'Italia', 37.47, 15.07], PMO: ['Palermo', 'Italia', 38.18, 13.10],
    LHR: ['Londres', 'Reino Unido', 51.47, -0.45], LGW: ['Londres', 'Reino Unido', 51.15, -0.18], STN: ['Londres', 'Reino Unido', 51.89, 0.26],
    LTN: ['Londres', 'Reino Unido', 51.87, -0.37], LCY: ['Londres', 'Reino Unido', 51.50, 0.05], MAN: ['Mánchester', 'Reino Unido', 53.35, -2.28],
    EDI: ['Edimburgo', 'Reino Unido', 55.95, -3.37], BHX: ['Birmingham', 'Reino Unido', 52.45, -1.75], BRS: ['Bristol', 'Reino Unido', 51.38, -2.72],
    DUB: ['Dublín', 'Irlanda', 53.42, -6.27], AMS: ['Ámsterdam', 'Países Bajos', 52.31, 4.76], EIN: ['Eindhoven', 'Países Bajos', 51.45, 5.37],
    BRU: ['Bruselas', 'Bélgica', 50.90, 4.48], CRL: ['Charleroi', 'Bélgica', 50.46, 4.45],
    FRA: ['Fráncfort', 'Alemania', 50.04, 8.56], MUC: ['Múnich', 'Alemania', 48.35, 11.79], BER: ['Berlín', 'Alemania', 52.37, 13.52],
    DUS: ['Düsseldorf', 'Alemania', 51.29, 6.77], HAM: ['Hamburgo', 'Alemania', 53.63, 9.99], CGN: ['Colonia', 'Alemania', 50.87, 7.14],
    STR: ['Stuttgart', 'Alemania', 48.69, 9.22],
    ZRH: ['Zúrich', 'Suiza', 47.46, 8.55], GVA: ['Ginebra', 'Suiza', 46.24, 6.11], BSL: ['Basilea', 'Suiza', 47.59, 7.53],
    VIE: ['Viena', 'Austria', 48.11, 16.57], PRG: ['Praga', 'Chequia', 50.10, 14.26], BUD: ['Budapest', 'Hungría', 47.44, 19.26],
    WAW: ['Varsovia', 'Polonia', 52.17, 20.97], KRK: ['Cracovia', 'Polonia', 50.08, 19.78], CPH: ['Copenhague', 'Dinamarca', 55.62, 12.65],
    ARN: ['Estocolmo', 'Suecia', 59.65, 17.92], OSL: ['Oslo', 'Noruega', 60.19, 11.10], HEL: ['Helsinki', 'Finlandia', 60.32, 24.96],
    ATH: ['Atenas', 'Grecia', 37.94, 23.94], IST: ['Estambul', 'Turquía', 41.26, 28.74], SAW: ['Estambul', 'Turquía', 40.90, 29.31],
    RAK: ['Marrakech', 'Marruecos', 31.61, -8.04], CMN: ['Casablanca', 'Marruecos', 33.37, -7.59], TNG: ['Tánger', 'Marruecos', 35.73, -5.92],
    AGA: ['Agadir', 'Marruecos', 30.33, -9.41], FEZ: ['Fez', 'Marruecos', 33.93, -4.98],
    JFK: ['Nueva York', 'Estados Unidos', 40.64, -73.78], EWR: ['Nueva York', 'Estados Unidos', 40.69, -74.17], MIA: ['Miami', 'Estados Unidos', 25.79, -80.29],
    LAX: ['Los Ángeles', 'Estados Unidos', 33.94, -118.41], ORD: ['Chicago', 'Estados Unidos', 41.98, -87.90], BOS: ['Boston', 'Estados Unidos', 42.36, -71.01],
    SFO: ['San Francisco', 'Estados Unidos', 37.62, -122.38], IAD: ['Washington', 'Estados Unidos', 38.95, -77.46], ATL: ['Atlanta', 'Estados Unidos', 33.64, -84.43],
    YYZ: ['Toronto', 'Canadá', 43.68, -79.63], YUL: ['Montreal', 'Canadá', 45.47, -73.74], YVR: ['Vancouver', 'Canadá', 49.19, -123.18],
    MEX: ['Ciudad de México', 'México', 19.44, -99.07], CUN: ['Cancún', 'México', 21.04, -86.87],
    GRU: ['São Paulo', 'Brasil', -23.44, -46.47], GIG: ['Río de Janeiro', 'Brasil', -22.81, -43.25],
    EZE: ['Buenos Aires', 'Argentina', -34.82, -58.54], BOG: ['Bogotá', 'Colombia', 4.70, -74.15], LIM: ['Lima', 'Perú', -12.02, -77.11],
    SCL: ['Santiago de Chile', 'Chile', -33.39, -70.79], NRT: ['Tokio', 'Japón', 35.77, 140.39], HND: ['Tokio', 'Japón', 35.55, 139.78],
    DXB: ['Dubái', 'Emiratos Árabes Unidos', 25.25, 55.36], DOH: ['Doha', 'Catar', 25.27, 51.61]
  };
  /* Datos del destino (como FACTS de la app): moneda, idioma, enchufe y hora respecto a la España peninsular */
  const PAIS = {
    'España': [['Moneda', 'Euro'], ['Idioma', 'Español'], ['Enchufe', 'Tipo C/F'], ['Hora', 'Igual (Canarias, 1 h menos)']],
    'Italia': [['Moneda', 'Euro'], ['Idioma', 'Italiano'], ['Enchufe', 'Tipo C/F/L'], ['Hora', 'Igual que España']],
    'Alemania': [['Moneda', 'Euro'], ['Idioma', 'Alemán'], ['Enchufe', 'Tipo C/F'], ['Hora', 'Igual que España']],
    'Reino Unido': [['Moneda', 'Libra esterlina'], ['Idioma', 'Inglés'], ['Enchufe', 'Tipo G'], ['Hora', '1 h menos']],
    'Irlanda': [['Moneda', 'Euro'], ['Idioma', 'Inglés e irlandés'], ['Enchufe', 'Tipo G'], ['Hora', '1 h menos']],
    'Países Bajos': [['Moneda', 'Euro'], ['Idioma', 'Neerlandés'], ['Enchufe', 'Tipo C/F'], ['Hora', 'Igual que España']],
    'Bélgica': [['Moneda', 'Euro'], ['Idioma', 'Neerlandés, francés y alemán'], ['Enchufe', 'Tipo C/E'], ['Hora', 'Igual que España']],
    'Suiza': [['Moneda', 'Franco suizo'], ['Idioma', 'Alemán, francés e italiano'], ['Enchufe', 'Tipo C/J'], ['Hora', 'Igual que España']],
    'Austria': [['Moneda', 'Euro'], ['Idioma', 'Alemán'], ['Enchufe', 'Tipo C/F'], ['Hora', 'Igual que España']],
    'Chequia': [['Moneda', 'Corona checa'], ['Idioma', 'Checo'], ['Enchufe', 'Tipo C/E'], ['Hora', 'Igual que España']],
    'Hungría': [['Moneda', 'Forinto'], ['Idioma', 'Húngaro'], ['Enchufe', 'Tipo C/F'], ['Hora', 'Igual que España']],
    'Polonia': [['Moneda', 'Esloti'], ['Idioma', 'Polaco'], ['Enchufe', 'Tipo C/E'], ['Hora', 'Igual que España']],
    'Dinamarca': [['Moneda', 'Corona danesa'], ['Idioma', 'Danés'], ['Enchufe', 'Tipo C/E/F/K'], ['Hora', 'Igual que España']],
    'Suecia': [['Moneda', 'Corona sueca'], ['Idioma', 'Sueco'], ['Enchufe', 'Tipo C/F'], ['Hora', 'Igual que España']],
    'Noruega': [['Moneda', 'Corona noruega'], ['Idioma', 'Noruego'], ['Enchufe', 'Tipo C/F'], ['Hora', 'Igual que España']],
    'Finlandia': [['Moneda', 'Euro'], ['Idioma', 'Finés y sueco'], ['Enchufe', 'Tipo C/F'], ['Hora', '1 h más']],
    'Grecia': [['Moneda', 'Euro'], ['Idioma', 'Griego'], ['Enchufe', 'Tipo C/F'], ['Hora', '1 h más']],
    'Turquía': [['Moneda', 'Lira turca'], ['Idioma', 'Turco'], ['Enchufe', 'Tipo C/F'], ['Hora', '1–2 h más según la época']],
    'Marruecos': [['Moneda', 'Dírham marroquí'], ['Idioma', 'Árabe y amazig (también francés)'], ['Enchufe', 'Tipo C/E'], ['Hora', 'Igual o 1 h menos según la época']],
    'Estados Unidos': [['Moneda', 'Dólar estadounidense'], ['Idioma', 'Inglés'], ['Enchufe', 'Tipo A/B'], ['Hora', 'Entre 6 y 9 h menos']],
    'Canadá': [['Moneda', 'Dólar canadiense'], ['Idioma', 'Inglés y francés'], ['Enchufe', 'Tipo A/B'], ['Hora', 'Entre 6 y 9 h menos']],
    'México': [['Moneda', 'Peso mexicano'], ['Idioma', 'Español'], ['Enchufe', 'Tipo A/B'], ['Hora', '7–8 h menos (Ciudad de México)']],
    'Brasil': [['Moneda', 'Real brasileño'], ['Idioma', 'Portugués'], ['Enchufe', 'Tipo C/N'], ['Hora', '4–5 h menos']],
    'Argentina': [['Moneda', 'Peso argentino'], ['Idioma', 'Español'], ['Enchufe', 'Tipo C/I'], ['Hora', '4–5 h menos']],
    'Colombia': [['Moneda', 'Peso colombiano'], ['Idioma', 'Español'], ['Enchufe', 'Tipo A/B'], ['Hora', '6–7 h menos']],
    'Perú': [['Moneda', 'Sol'], ['Idioma', 'Español'], ['Enchufe', 'Tipo A/C'], ['Hora', '6–7 h menos']],
    'Chile': [['Moneda', 'Peso chileno'], ['Idioma', 'Español'], ['Enchufe', 'Tipo C/L'], ['Hora', '4–5 h menos según la época']],
    'Japón': [['Moneda', 'Yen'], ['Idioma', 'Japonés'], ['Enchufe', 'Tipo A/B'], ['Hora', '7–8 h más']],
    'Emiratos Árabes Unidos': [['Moneda', 'Dírham de los EAU'], ['Idioma', 'Árabe (mucho inglés)'], ['Enchufe', 'Tipo G'], ['Hora', '2–3 h más']],
    'Catar': [['Moneda', 'Riyal catarí'], ['Idioma', 'Árabe (mucho inglés)'], ['Enchufe', 'Tipo G'], ['Hora', '1–2 h más']]
  };
  /* Ficha técnica típica por modelo (códigos IATA/ICAO de tipo). Valores aproximados del fabricante: cada aerolínea
     configura sus asientos, por eso la capacidad se da como rango. */
  const T = (n, cap, mot, vel, alc, lon, env, asi) => ({ n, pd: [['Capacidad', cap], ['Motores', mot], ['Velocidad de crucero', vel], ['Alcance', alc], ['Longitud', lon], ['Envergadura', env], ['Asientos', asi]] });
  const AV = {
    A319: T('Airbus A319', '124–156 pasajeros', '2 × CFM56-5B o IAE V2500', '≈ 828 km/h', '≈ 6.850 km', '33,8 m', '35,8 m', '3-3 en una cabina'),
    A320: T('Airbus A320', '150–180 pasajeros', '2 × CFM56-5B o IAE V2500', '≈ 828 km/h', '≈ 6.150 km', '37,6 m', '35,8 m', '3-3 en una cabina'),
    A20N: T('Airbus A320neo', '165–194 pasajeros', '2 × CFM LEAP-1A o PW1100G', '≈ 833 km/h', '≈ 6.300 km', '37,6 m', '35,8 m', '3-3 en una cabina'),
    '32N': 'A20N', '320': 'A320', '319': 'A319', '321': 'A321', '32Q': 'A21N',
    A321: T('Airbus A321', '185–230 pasajeros', '2 × CFM56-5B o IAE V2500', '≈ 828 km/h', '≈ 5.950 km', '44,5 m', '35,8 m', '3-3 en una cabina'),
    A21N: T('Airbus A321neo', '180–244 pasajeros', '2 × CFM LEAP-1A o PW1100G', '≈ 833 km/h', '≈ 7.400 km', '44,5 m', '35,8 m', '3-3 en una cabina'),
    A332: T('Airbus A330-200', '246–300 pasajeros', '2 × RR Trent 700, GE CF6 o PW4000', '≈ 871 km/h', '≈ 13.450 km', '58,8 m', '60,3 m', '2-4-2 en dos pasillos'),
    A333: T('Airbus A330-300', '250–300 pasajeros', '2 × RR Trent 700, GE CF6 o PW4000', '≈ 871 km/h', '≈ 11.750 km', '63,7 m', '60,3 m', '2-4-2 en dos pasillos'),
    A339: T('Airbus A330-900neo', '260–300 pasajeros', '2 × RR Trent 7000', '≈ 871 km/h', '≈ 13.300 km', '63,7 m', '64 m', '2-4-2 en dos pasillos'),
    '332': 'A332', '333': 'A333', '339': 'A339', '359': 'A359', '351': 'A35K',
    A359: T('Airbus A350-900', '300–350 pasajeros', '2 × RR Trent XWB', '≈ 903 km/h', '≈ 15.000 km', '66,8 m', '64,8 m', '3-3-3 en dos pasillos'),
    A35K: T('Airbus A350-1000', '350–410 pasajeros', '2 × RR Trent XWB-97', '≈ 903 km/h', '≈ 16.100 km', '73,8 m', '64,8 m', '3-3-3 en dos pasillos'),
    BCS3: T('Airbus A220-300', '120–160 pasajeros', '2 × PW1500G', '≈ 829 km/h', '≈ 6.300 km', '38,7 m', '35,1 m', '2-3 en una cabina'), '223': 'BCS3',
    B738: T('Boeing 737-800', '162–189 pasajeros', '2 × CFM56-7B', '≈ 842 km/h', '≈ 5.400 km', '39,5 m', '35,8 m', '3-3 en una cabina'),
    B38M: T('Boeing 737 MAX 8', '162–210 pasajeros', '2 × CFM LEAP-1B', '≈ 839 km/h', '≈ 6.570 km', '39,5 m', '35,9 m', '3-3 en una cabina'),
    B739: T('Boeing 737-900', '178–220 pasajeros', '2 × CFM56-7B', '≈ 842 km/h', '≈ 5.000 km', '42,1 m', '35,8 m', '3-3 en una cabina'),
    '738': 'B738', '73H': 'B738', '7M8': 'B38M', '739': 'B739', '763': 'B763', '772': 'B772', '77W': 'B77W', '788': 'B788', '789': 'B789',
    B763: T('Boeing 767-300', '218–269 pasajeros', '2 × GE CF6 o PW4000', '≈ 851 km/h', '≈ 11.000 km', '54,9 m', '47,6 m', '2-3-2 en dos pasillos'),
    B772: T('Boeing 777-200', '305–440 pasajeros', '2 × GE90, PW4000 o RR Trent 800', '≈ 905 km/h', '≈ 9.700–13.000 km', '63,7 m', '60,9 m', '3-3-3 o 3-4-3 en dos pasillos'),
    B77W: T('Boeing 777-300ER', '365–396 pasajeros', '2 × GE90-115B', '≈ 905 km/h', '≈ 13.650 km', '73,9 m', '64,8 m', '3-4-3 en dos pasillos'),
    B788: T('Boeing 787-8', '242 pasajeros aprox.', '2 × GEnx o RR Trent 1000', '≈ 903 km/h', '≈ 13.500 km', '56,7 m', '60,1 m', '3-3-3 en dos pasillos'),
    B789: T('Boeing 787-9', '290 pasajeros aprox.', '2 × GEnx o RR Trent 1000', '≈ 903 km/h', '≈ 14.000 km', '62,8 m', '60,1 m', '3-3-3 en dos pasillos'),
    E190: T('Embraer 190', '96–114 pasajeros', '2 × GE CF34-10E', '≈ 829 km/h', '≈ 4.500 km', '36,2 m', '28,7 m', '2-2 en una cabina'),
    E195: T('Embraer 195', '100–124 pasajeros', '2 × GE CF34-10E', '≈ 829 km/h', '≈ 4.200 km', '38,7 m', '28,7 m', '2-2 en una cabina'),
    E295: T('Embraer 195-E2', '120–146 pasajeros', '2 × PW1900G', '≈ 833 km/h', '≈ 4.800 km', '41,5 m', '35,1 m', '2-2 en una cabina'),
    E90: 'E190', E95: 'E195', '290': 'E295',
    AT76: T('ATR 72-600', '68–78 pasajeros', '2 turbohélices PW127M', '≈ 510 km/h', '≈ 1.500 km', '27,2 m', '27,1 m', '2-2 en una cabina'), AT7: 'AT76', ATR: 'AT76',
    CRJ9: T('Bombardier CRJ900', '76–90 pasajeros', '2 × GE CF34-8C5', '≈ 830 km/h', '≈ 2.900 km', '36,2 m', '24,9 m', '2-2 en una cabina'), CR9: 'CRJ9'
  };
  const avion = c => { let v = AV[(c || '').toUpperCase()]; if (typeof v === 'string') v = AV[v]; return v || null; };

  /* ---------- Utilidades de tiempo y distancia ---------- */
  const hhmm = iso => (iso && /T(\d{2}:\d{2})/.exec(iso) || [])[1] || '';
  /* Aviationstack da la hora local del aeropuerto aunque la marque como «+00:00»: se convierte a UTC con su zona horaria */
  function aUTC(iso, tz) {
    const m = iso && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso); if (!m) return NaN;
    const guess = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
    if (!tz) return guess;
    try {
      const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(new Date(guess)).reduce((o, x) => (o[x.type] = x.value, o), {});
      const asLocal = Date.UTC(+p.year, p.month - 1, +p.day, +p.hour % 24, +p.minute);
      return guess - (asLocal - guess);
    } catch (e) { return guess; }
  }
  const dur = min => !isFinite(min) || min <= 0 ? '' : (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`);
  function km(a, b) {
    if (!a || !b) return '';
    const R = 6371, r = x => x * Math.PI / 180, dLa = r(b[2] - a[2]), dLo = r(b[3] - a[3]);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[2])) * Math.cos(r(b[2])) * Math.sin(dLo / 2) ** 2;
    const d = 2 * R * Math.asin(Math.sqrt(h));
    return '≈ ' + (Math.round(d / 50) * 50).toLocaleString('es-ES') + ' km';
  }
  const apTxt = (o, ap) => ap ? `${ap[0]} (${o.iata})` : `${o.airport || o.iata} (${o.iata})`;

  /* Estado según la hora real (el plan gratuito tarda en actualizar el estado o deja vuelos viejos como «activos») */
  function alDia(f) {
    const r = f && f.real; if (!r || !r.depUTC) return f;
    if (r.st === 'cancelled' || r.st === 'diverted' || r.st === 'incident' || r.cancelado) return f;
    const ahora = Date.now(), salio = ahora >= r.depUTC, llego = r.arrUTC ? ahora >= r.arrUTC : false;
    const ret = +r.retraso || 0;
    if (llego) f.status = 'Aterrizado';
    else if (salio) f.status = ret > 0 ? `En vuelo · salió con ${ret} min de retraso` : 'En vuelo';
    else if (r.statusAntes) f.status = r.statusAntes;
    const falta = (r.depUTC - ahora) / 60000;
    f.stage = llego ? 4 : salio ? 3 : falta <= 30 ? 2 : falta <= 60 ? 1 : 0;
    return f;
  }

  /* ---------- Conversión de la respuesta a un vuelo de TravelBuddy ---------- */
  function convertir(code, v) {
    const d = v.departure || {}, a = v.arrival || {}, apD = AP[d.iata], apA = AP[a.iata];
    const ac = v.aircraft || {}, tipo = avion(ac.iata) || avion(ac.icao);
    const sD = aUTC(d.scheduled, d.timezone), sA = aUTC(a.scheduled, a.timezone);
    const retraso = +d.delay || 0;
    /* Hora estimada: la del servicio si es distinta de la programada; si no, programada + retraso */
    const eD = (d.estimated && d.estimated !== d.scheduled) ? aUTC(d.estimated, d.timezone) : sD + retraso * 60000;
    const sale = (d.estimated && d.estimated !== d.scheduled) ? hhmm(d.estimated)
      : (isFinite(sD) ? new Date(eD).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: d.timezone || 'UTC' }) : '');
    /* Llegada al día siguiente aunque la fecha no lo refleje: se suma un día */
    let minutos = Math.round((sA - sD) / 60000); if (isFinite(minutos) && minutos <= 0) minutos += 1440;
    const st = v.flight_status;
    let status = 'En hora';
    if (st === 'cancelled') status = 'Cancelado';
    else if (st === 'diverted') status = 'Desviado';
    else if (st === 'incident') status = 'Incidencia: consulta con tu aerolínea';
    else if (st === 'landed') status = 'Aterrizado';
    else if (st === 'active') status = retraso > 0 ? `En vuelo · salió con ${retraso} min de retraso` : 'En vuelo';
    else if (retraso > 0) status = `Retraso de ${retraso} min (sale a las ${sale || hhmm(d.scheduled)})`;
    /* Llegada en UTC (estimada si la hay; si no, programada; y si «llega antes de salir», es al día siguiente) */
    let aU = (a.estimated && a.estimated !== a.scheduled) ? aUTC(a.estimated, a.timezone) : sA;
    if (isFinite(aU) && isFinite(sD) && aU <= sD) aU += 86400000;
    if (isFinite(aU) && isFinite(eD) && aU <= eD) aU = eD + (isFinite(minutos) ? minutos * 60000 : 0);
    /* El plan gratuito a veces tarda en cambiar el estado: si por la hora ya ha salido o llegado, manda la hora */
    const statusAntes = status;
    const ahora = Date.now(), salio = (isFinite(eD) && ahora >= eD) || (!isFinite(eD) && (st === 'active' || st === 'landed'));
    const llego = (salio && isFinite(aU) && ahora >= aU) || (!isFinite(aU) && st === 'landed');
    if (st !== 'cancelled' && st !== 'diverted' && st !== 'incident') {
      if (llego) status = 'Aterrizado';
      else if (salio) status = retraso > 0 ? `En vuelo · salió con ${retraso} min de retraso` : 'En vuelo';
    }
    const falta = (eD - ahora) / 60000;
    const stage = llego ? 4 : salio ? 3 : !isFinite(falta) ? 0 : falta <= 30 ? 2 : falta <= 60 ? 1 : 0;
    const pais = apA ? apA[1] : (a.airport ? '' : '');
    const pd = [['Matrícula', ac.registration || 'No disponible todavía'], ['Modelo', tipo ? tipo.n : (ac.iata || ac.icao || 'No disponible todavía')]]
      .concat(tipo ? tipo.pd : [['Ficha técnica', 'Sin datos de este modelo']])
      .concat([['Wi-Fi', 'Consulta con tu aerolínea'], ['Enchufes', 'Consulta con tu aerolínea'], ['Fuente', v._avHabitual ? 'Aviationstack: modelo habitual de este vuelo (el avión exacto se confirma cerca de la salida)' : 'Aviationstack (datos reales) y ficha típica del modelo']]);
    return {
      airline: (v.airline && v.airline.name) || 'Aerolínea', from: apTxt(d, apD), to: apTxt(a, apA),
      dep: hhmm(d.scheduled) || '—', arr: hhmm(a.scheduled) || '—',
      terminal: d.terminal ? (/^T/i.test(d.terminal) ? d.terminal : 'T' + d.terminal) : 'Pendiente',
      gate: d.gate || '',   /* sin puerta asignada todavía: en blanco (no rompe las fichas de la tarjeta) */ plane: tipo ? tipo.n : (ac.iata || ac.icao || 'Por confirmar'),
      status, stage, country: pais || (apA ? apA[1] : a.iata || 'tu destino'),
      dur: dur(minutos) || '—', km: km(apD, apA) || '—', pd,
      real: { fuente: 'Aviationstack', at: Date.now(), depUTC: isFinite(eD) ? eD : 0, arrUTC: isFinite(aU) ? aU : 0, cancelado: st === 'cancelled', st, retraso, statusAntes: /^(aterrizado|en vuelo)/i.test(statusAntes) ? 'En hora' : statusAntes, fecha: v.flight_date || '', llegadaTerminal: a.terminal || '', tzLlegada: a.timezone || '', cinta: a.baggage || '', puertaLlegada: a.gate || '' }
    };
  }

  /* El destino puede no tener datos propios en la app (hotel, ciudad, 4 datos): se completan con información general,
     sin inventar sitios concretos. Se llama cuando main.js ya está cargado. */
  function asegurarPais(f) {
    const c = f.country, ciudad = (f.to || '').replace(/\s*\([^)]*\)\s*$/, '') || 'tu destino';
    try {
      if (typeof HOTEL !== 'undefined' && !HOTEL[c]) HOTEL[c] = [
        ['🚆', 'Tren o metro', 'Muchos aeropuertos tienen conexión directa con el centro: sigue los carteles de tren o metro.'],
        ['🚕', 'Taxi oficial', 'Usa la parada oficial del aeropuerto y pregunta el precio aproximado antes de subir.'],
        ['🚌', 'Autobús del aeropuerto', 'Suele ser la opción más económica; compra el billete en la máquina o al conductor.']];
      if (typeof FACTS !== 'undefined' && !FACTS[c]) FACTS[c] = PAIS[c] || [['Moneda', 'Consúltala antes de viajar'], ['Idioma', 'Consúltalo antes de viajar'], ['Enchufe', 'Lleva un adaptador universal'], ['Hora', 'Mira la diferencia horaria']];
      if (typeof ITIN !== 'undefined' && !ITIN[c]) ITIN[c] = [
        ['Mañana', `Oficina de turismo de ${ciudad}`, 'Sitio', '30 min', 'Pide un plano y pregunta por lo imprescindible de la ciudad.'],
        ['Mañana', `Centro histórico de ${ciudad}`, 'Sitio', '2 h', 'Recórrelo a pie: es la mejor forma de orientarte el primer día.'],
        ['Tarde', 'El museo más visitado de la ciudad', 'Sitio', '2 h', 'Mira en su web oficial si hay que reservar entrada.'],
        ['Tarde', 'Un mercado local', 'Comida', '1 h', 'Buen sitio para probar la comida típica a buen precio.'],
        ['Noche', 'Un mirador de la ciudad', 'Sitio', '1 h', 'Ve al atardecer para ver la ciudad iluminada.'],
        ['Noche', 'Cena en un barrio con ambiente', 'Comida', '2 h', 'Pregunta en tu alojamiento por zonas seguras y recomendadas.']];
    } catch (e) { /* main.js aún no está: se volverá a intentar al cargar */ }
  }

  /* ---------- Caché, uso y clave ---------- */
  /* Clave compartida (modo presentación): la activa el administrador en Configuración y se guarda en la base de datos
     del foro, en «tbconfig» (fuera de «forum», así «Limpiar demo» no la borra). Cualquiera con acceso a la base de datos
     podría leerla: úsalo solo mientras dure la presentación y luego desactívalo (y, si quieres, regenera la clave). */
  const CFGW = window.TB_CONFIG || {}, FBU = (CFGW.firebaseUrl || '').replace(/\/$/, '');
  let compartida = '', compartidaAt = 0;
  const cod = k => btoa(k.split('').reverse().join('')), decod = k => { try { return atob(k).split('').reverse().join(''); } catch (e) { return ''; } };
  async function fbGet(path) { if (!FBU) return null; const r = await fetch(`${FBU}/tbconfig/${path}.json`, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); }
  async function fbPut(path, v) { if (!FBU) throw new Error('sinfb'); const r = await fetch(`${FBU}/tbconfig/${path}.json`, v === null ? { method: 'DELETE' } : { method: 'PUT', body: JSON.stringify(v) }); if (!r.ok) throw new Error(r.status); }
  async function cargarCompartida(forzar) {
    if (!FBU || (!forzar && Date.now() - compartidaAt < 60000)) return compartida;
    try { const c = await fbGet('avs'); compartida = c && c.on && c.k ? decod(c.k) : ''; } catch (e) { /* sin conexión: se mantiene lo último */ }
    compartidaAt = Date.now(); return compartida;
  }
  const propia = () => (ls.get(K_KEY) || '').trim();
  const clave = () => propia() || compartida;
  const mes = () => new Date().toISOString().slice(0, 7);
  const uso = () => { const u = jget(K_USO, {}); return u.m === mes() ? u.n : 0; };
  let usoComun = null;
  const sumarUso = () => {
    ls.set(K_USO, JSON.stringify({ m: mes(), n: uso() + 1 }));
    if (!propia() && compartida && FBU) fbGet('avsuso').then(u => { const n = (u && u.m === mes() ? u.n : 0) + 1; usoComun = n; return fbPut('avsuso', { m: mes(), n }); }).then(pintarUso).catch(() => {});
  };
  const cache = () => jget(K_CACHE, {});
  function guardar(code, f) { const c = cache(); c[code] = f; const ks = Object.keys(c).sort((x, y) => (c[y].real.at || 0) - (c[x].real.at || 0)); ks.slice(8).forEach(k => delete c[k]); ls.set(K_CACHE, JSON.stringify(c)); }

  /* Al arrancar, los vuelos reales guardados vuelven a FLIGHTS para que main.js los restaure al recargar */
  Object.entries(cache()).forEach(([k, f]) => { if (typeof FLIGHTS !== 'undefined' && !FLIGHTS[k] && f && f.real) FLIGHTS[k] = alDia(f); });

  /* ---------- Búsqueda ---------- */
  async function buscar(code) {
    const key = clave(); if (!key) return { error: 'sinclave' };
    /* Caché compartida: si alguien buscó este vuelo hace menos de 15 min, se reutiliza y no se gasta otra búsqueda */
    try { const c = await fbGet('rfcache/' + code); if (c && c.real && Date.now() - c.real.at < TTL) return { f: alDia(c), compartido: true }; } catch (e) {}
    const p = new URLSearchParams({ access_key: key, limit: '10' });
    p.set(/^[A-Z]{3}\d{1,4}[A-Z]?$/.test(code) ? 'flight_icao' : 'flight_iata', code);
    let r, j;
    try { r = await fetch(`${API}?${p}`, { cache: 'no-store' }); j = await r.json(); }
    catch (e) { return { error: 'red' }; }
    sumarUso();
    if (j && j.error) return { error: j.error.code || 'api', msg: j.error.message };
    const lista = (j && j.data) || []; if (!lista.length) return { error: 'noencontrado' };
    /* De los resultados (varios días y códigos compartidos) se elige por la HORA, no por el estado:
       el plan gratuito deja vuelos de días anteriores como «activos». Orden: el que está volando ahora,
       luego el próximo en salir y, si no hay, el último que salió. */
    const prop = lista.filter(v => String((v.flight || {}).iata || '').toUpperCase() === code || String((v.flight || {}).icao || '').toUpperCase() === code);
    const base = prop.length ? prop : lista;
    const ahora = Date.now();
    const ven = base.map(v => { const f = convertir(code, v); return { v, d: f.real.depUTC, a: f.real.arrUTC || f.real.depUTC + 3 * 3600e3 }; }).filter(x => x.d);
    const elegido = ((ven.find(x => x.d <= ahora && ahora < x.a))
      || ven.filter(x => x.d > ahora).sort((x, y) => x.d - y.d)[0]
      || ven.sort((x, y) => y.d - x.d)[0] || { v: base[0] }).v;
    /* El plan gratuito casi nunca trae el avión de los vuelos que aún no han salido: se usa el modelo
       que lleva este mismo vuelo otros días (sin matrícula, que cambia cada día) */
    let usado = elegido;
    if (!(elegido.aircraft && (elegido.aircraft.iata || elegido.aircraft.icao))) {
      const otro = base.concat(lista).map(v => v.aircraft).find(x => x && (x.iata || x.icao));
      if (otro) usado = Object.assign({}, elegido, { aircraft: { iata: otro.iata, icao: otro.icao, registration: null }, _avHabitual: true });
    }
    const f = convertir(code, usado);
    if (FBU) fbPut('rfcache/' + code, f).catch(() => {});
    return { f };
  }
  const MSG = {
    sinclave: c => `No encontramos el vuelo "${c}" entre los de demostración. Los vuelos reales no están activados ahora mismo: prueba con TB1234 o TB2026.`,
    noencontrado: c => `No encontramos el vuelo "${c}" en los datos reales. Revisa el número (por ejemplo IB3166) o prueba con TB1234.`,
    red: () => 'No hay conexión con el servicio de vuelos. Revisa tu internet o prueba con TB1234.',
    usage_limit_reached: () => 'Se han acabado las búsquedas gratuitas de este mes. Mientras tanto puedes usar TB1234 o TB2026.',
    invalid_access_key: () => 'La clave de vuelos reales no es válida. Revísala en Configuración → Vuelos reales.',
    missing_access_key: () => 'Falta la clave de vuelos reales. Añádela en Configuración → Vuelos reales.',
    https_access_restricted: () => 'Tu plan de Aviationstack no permite HTTPS. Revisa tu cuenta o usa TB1234.',
    function_access_restricted: () => 'Tu plan de Aviationstack no permite esta búsqueda. Prueba con TB1234.',
    rate_limit_reached: () => 'Demasiadas búsquedas seguidas. Espera un momento y vuelve a intentarlo.'
  };

  /* Intercepta el envío del formulario ANTES que main.js solo cuando el vuelo no existe en FLIGHTS */
  let ocupado = false;
  document.addEventListener('submit', async e => {
    const form = e.target; if (!form || form.id !== 'flightForm') return;
    const inp = document.getElementById('flightNo'), err = document.getElementById('flightErr');
    const code = (inp.value || '').replace(/\s/g, '').toUpperCase();
    const viejo = FLIGHTS[code] && FLIGHTS[code].real && Date.now() - FLIGHTS[code].real.at >= TTL;
    if (!code || (FLIGHTS[code] && !viejo)) { if (FLIGHTS[code]) alDia(FLIGHTS[code]); return; }   /* demo o real reciente: main.js sigue igual */
    e.preventDefault(); e.stopImmediatePropagation();
    if (ocupado) return;
    const c = cache()[code];
    if (c && Date.now() - c.real.at < TTL) { FLIGHTS[code] = alDia(c); asegurarPais(c); form.requestSubmit(); return; }
    if (!clave()) await cargarCompartida(true);
    if (!clave()) { err.textContent = MSG.sinclave(inp.value.trim()); inp.setAttribute('aria-invalid', 'true'); return; }
    ocupado = true; const btn = form.querySelector('button[type=submit], button:not([type])');
    if (btn) { btn.disabled = true; btn.dataset.rfTxt = btn.textContent; btn.textContent = 'Buscando…'; }
    err.textContent = 'Buscando tu vuelo en los datos reales…';
    const res = await buscar(code);
    ocupado = false; if (btn) { btn.disabled = false; btn.textContent = btn.dataset.rfTxt || btn.textContent; }
    if (res.error && viejo) { alDia(FLIGHTS[code]); err.textContent = ''; form.requestSubmit(); return; }
    if (res.error) { err.textContent = (MSG[res.error] || (() => `No se ha podido consultar el vuelo (${res.msg || res.error}). Prueba con TB1234.`))(inp.value.trim()); inp.setAttribute('aria-invalid', 'true'); pintarUso(); return; }
    FLIGHTS[code] = alDia(res.f); guardar(code, res.f); asegurarPais(res.f); err.textContent = '';
    /* La búsqueda ya se ha hecho (y se ha esperado): la impresión de wow3.js no repite «Buscando tu vuelo…» */
    form.dataset.rfBuscado = code;
    pintarUso(); form.requestSubmit();
  }, true);

  /* ---------- Interfaz: aviso de datos reales en Mi viaje y panel en Configuración ---------- */
  /* fx (opcional): el vuelo que se va a cargar. Se usa para poner el aviso ANTES de pintar la tarjeta (ver loadFlight) */
  function avisoReal(fx) {
    const out = document.getElementById('flightOut'); if (!out || typeof curF !== 'function') return;
    let n = document.getElementById('rfNota'); const f = fx || curF();
    if (!f || !f.real) { if (n) n.remove(); return; }
    if (!n) { n = document.createElement('p'); n.id = 'rfNota'; n.className = 'muted sm rf-nota'; out.prepend(n); }
    const t = new Date(f.real.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const extra = [f.real.llegadaTerminal && `llegas a la terminal ${esc(f.real.llegadaTerminal)}`, f.real.cinta && `cinta de equipaje ${esc(f.real.cinta)}`].filter(Boolean).join(' · ');
    n.innerHTML = `<span class="rf-dot" aria-hidden="true"></span>Datos reales de Aviationstack · actualizados a las ${t}${f.real.fecha ? ' · vuelo del ' + esc(f.real.fecha.split('-').reverse().join('/')) : ''}${extra ? '<br>' + extra.charAt(0).toUpperCase() + extra.slice(1) : ''}`;
  }
  function pintarUso() {
    const u = document.getElementById('rfUso'), e = document.getElementById('rfEstado');
    if (u) u.textContent = propia() ? `Usas tu propia clave. Búsquedas usadas este mes en este navegador: ${uso()} de ${LIMITE} (aprox.).`
      : compartida ? `Vuelos reales activados para todos con la clave compartida.${usoComun != null ? ` Búsquedas del mes (entre todos): ${usoComun} de ${LIMITE} (aprox.).` : ''}`
      : 'Sin clave: solo funcionan los vuelos de demostración (TB1234 y TB2026).';
    if (e) e.textContent = !FBU ? 'El modo para todos necesita la base de datos del foro (firebaseUrl en config.js).' : compartida ? 'Estado: activados para todos los usuarios.' : 'Estado: solo para quien tenga su propia clave.';
  }
  function panel() {
    const sec = document.querySelector('[data-page=config]'); if (!sec || document.getElementById('rfPanel')) return;
    const a = document.createElement('article'); a.className = 'panel'; a.id = 'rfPanel';
    a.innerHTML = `<h3>Vuelos reales</h3>
      <p class="muted sm">Con una clave gratuita de <a href="https://aviationstack.com/" target="_blank" rel="noopener">Aviationstack</a> puedes buscar vuelos reales (por ejemplo IB3166) en Mi viaje. La clave se guarda solo en este navegador. Sin clave, la app usa los vuelos de demostración.</p>
      <label class="rf-lbl" for="rfKey">Tu clave de Aviationstack</label>
      <div class="row rf-row"><input id="rfKey" type="password" autocomplete="off" spellcheck="false" placeholder="Pega aquí tu clave" aria-describedby="rfUso rfMsg">
      <button class="btn sm" id="rfSave" type="button">Guardar clave</button><button class="btn sm outline" id="rfDel" type="button">Borrar clave</button></div>
      <p class="muted sm" id="rfUso"></p><p class="muted sm" id="rfMsg" role="status"></p>
      <details class="rf-adm"><summary>Para la presentación (administrador)</summary>
        <p class="muted sm">Con el código de administrador puedes activar los vuelos reales para todas las personas que abran la web, usando la clave guardada en este navegador. Recuerda desactivarlo al terminar.</p>
        <label class="rf-lbl" for="rfAdm">Código de administrador</label>
        <div class="row rf-row"><input id="rfAdm" type="password" autocomplete="off" spellcheck="false" placeholder="Código de administrador" aria-describedby="rfEstado rfAdmMsg"></div>
        <div class="row rf-row rf-btns"><button class="btn sm" id="rfAll" type="button">Activar para todos</button>
          <button class="btn sm outline" id="rfMine" type="button">Solo para mí</button>
          <button class="btn sm outline" id="rfOff" type="button">Desactivar para todos</button></div>
        <p class="muted sm" id="rfEstado"></p><p class="muted sm" id="rfAdmMsg" role="status"></p>
      </details>`;
    sec.appendChild(a);
    const inp = a.querySelector('#rfKey'), msg = a.querySelector('#rfMsg');
    inp.value = clave() ? '••••••••' + clave().slice(-4) : '';
    inp.addEventListener('focus', () => { if (/^•/.test(inp.value)) inp.value = ''; });
    a.querySelector('#rfSave').onclick = () => {
      const v = inp.value.trim(); if (!v || /^•/.test(v)) { msg.textContent = 'Pega tu clave antes de guardar.'; inp.focus(); return; }
      if (!/^[A-Za-z0-9]{16,64}$/.test(v)) { msg.textContent = 'Esa clave no parece válida: deberían ser solo letras y números.'; inp.focus(); return; }
      ls.set(K_KEY, v); inp.value = '••••••••' + v.slice(-4); msg.textContent = 'Clave guardada. Ya puedes buscar vuelos reales en Mi viaje.'; pintarUso();
    };
    a.querySelector('#rfDel').onclick = () => { ls.del(K_KEY); inp.value = ''; msg.textContent = compartida ? 'Clave borrada. Se usará la clave compartida.' : 'Clave borrada. Se usarán los vuelos de demostración.'; pintarUso(); };
    const adm = a.querySelector('#rfAdm'), am = a.querySelector('#rfAdmMsg');
    const okAdm = () => { const need = CFGW.adminCode || ''; if (!need || adm.value === need) return true; am.textContent = 'Código incorrecto.'; adm.focus(); return false; };
    const hecho = t => { am.textContent = t; adm.value = ''; pintarUso(); };
    a.querySelector('#rfAll').onclick = async () => {
      if (!okAdm()) return;
      if (!propia()) { am.textContent = 'Primero guarda tu clave de Aviationstack arriba: es la que se compartirá.'; inp.focus(); return; }
      try { await fbPut('avs', { on: true, k: cod(propia()), ts: Date.now() }); await cargarCompartida(true); hecho('Activado: cualquiera que abra la web puede buscar vuelos reales.'); }
      catch (e) { am.textContent = 'No se ha podido activar. Revisa la conexión.'; }
    };
    a.querySelector('#rfMine').onclick = async () => {
      if (!okAdm()) return;
      try { await fbPut('avs', null); await cargarCompartida(true); hecho(propia() ? 'Listo: solo tú (con tu clave en este navegador) puedes buscar vuelos reales.' : 'Listo: los demás ya no la usan. Guarda tu clave arriba para usarla tú.'); }
      catch (e) { am.textContent = 'No se ha podido cambiar. Revisa la conexión.'; }
    };
    a.querySelector('#rfOff').onclick = async () => {
      if (!okAdm()) return;
      try { await fbPut('avs', null); await fbPut('rfcache', null).catch(() => {}); await cargarCompartida(true); hecho('Desactivado para todos. Quien no tenga su propia clave verá solo los vuelos de demostración.'); }
      catch (e) { am.textContent = 'No se ha podido desactivar. Revisa la conexión.'; }
    };
    pintarUso();
  }

  document.addEventListener('DOMContentLoaded', () => {
    cargarCompartida(true).then(() => { pintarUso(); if (compartida && FBU) fbGet('avsuso').then(u => { usoComun = u && u.m === mes() ? u.n : 0; pintarUso(); }).catch(() => {}); });
    Object.values(FLIGHTS).forEach(f => { if (f && f.real) asegurarPais(f); });
    panel();
    if (typeof window.loadFlight === 'function') {
      const orig = window.loadFlight;
      window.loadFlight = function (code) {
        const f = FLIGHTS[code]; if (f && f.real) { asegurarPais(f); alDia(f); }
        /* El aviso «Datos reales…» va ENCIMA de la tarjeta: se pone antes de cargar el vuelo para que la animación
           de imprimir (wow3.js, que mide dónde está la tarjeta) no la vea bajar de golpe al aparecer el aviso */
        if (f && f.real) avisoReal(f);
        const r = orig.apply(this, arguments);
        /* Vuelo real: el seguimiento se queda en la fase real (en la demo avanza solo cada 4 s para enseñarlo) */
        if (f && f.real) {
          try { clearInterval(timer); } catch (e) {}
          /* «Embarque en» del Mapa: con la hora real (salida − 40 min); en la demo es una cuenta fija de 45 min */
          if (f.real.depUTC) { try { cd = Math.max(0, Math.round((f.real.depUTC - 40 * 60000 - Date.now()) / 1000)); } catch (e) {} }
        }
        avisoReal(); return r;
      };
    }
    if (typeof window.clearFlight === 'function') { const oc = window.clearFlight; window.clearFlight = function () { const r = oc.apply(this, arguments); avisoReal(); return r; }; }
    avisoReal();
    /* Cada 30 s: si el vuelo real cambia de estado (sale o aterriza), se actualizan las etiquetas de estado */
    setInterval(() => {
      if (typeof curF !== 'function') return; const f = curF(); if (!f || !f.real) return;
      const antes = f.status; alDia(f); if (f.status === antes) return;
      document.querySelectorAll('.bp-st').forEach(e => { if (e.textContent !== antes) return; e.textContent = f.status; e.dataset.bpSt = /^en hora/i.test(f.status) ? 'ok' : 'warn'; });
    }, 30000);
  });
})();

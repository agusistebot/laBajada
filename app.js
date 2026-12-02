/**
 * Pega aquí la URL de implementación de tu Google Apps Script (solo se usa para ENVIAR excusas):
 * Ejemplo: 'https://script.google.com/macros/s/AKfycbx.../exec'
 */
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxBJGdsPl_xLlVLUzCbjB7oFDrpQ48HmOp4gs_eaQmewhGaLlaDGxh8vHdS2ej81NJZ/exec';


// Excusas aprobadas: este archivo lo actualiza el Apps Script en el repo después de cada revisión.
const EXCUSAS_URL = 'excusas.json';

// Largo máximo de la excusa (igual que maxlength en index.html y LARGO_MAX en Codigo.gs)
const MAX_LARGO_EXCUSA = 140;

const NOTE_COLORS = ['#FFC567', '#FC7DA8', '#1B88CA', '#FE5A48', '#009A5D'];
const NOTE_ROTATIONS = [-2.6, 2.1, -1.8, 2.8, -2.2, 1.6];
const PENDING_STORAGE_KEY = 'bajada2026_excusas_pendientes';
const PENDING_LEGEND = '*Este mensaje está pendiente de publicarse, de momento solo puedes verlo tu.';
// La IA revisa 4 veces por día. Si pasado este tiempo la excusa no apareció publicada,
// es porque fue rechazada: se deja de mostrar como "pendiente".
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Excusas iniciales de respaldo (se muestran si aún no conectaste APPS_SCRIPT_URL)
const DEMO_EXCUSES = [
  'Hola Jefesito, No voy a poder ir hoy porque mi pez "Arnoldo" se enfermó, tiene fiebre.',
  'Hago home office, le dije a mi jefe que se había ido la luz en todo el barrio... Que lastima...',
  'Justo Justo.. Cuando Sanata anunció la bajada me empecé a sentir mal y me tuve que ir a mi casa... cof cof..',
  'Le dije a mi jefe que un vecino me avisó que se había roto un caño en casa y me fuí corriendo...',
  'Sin, excusas, yo me pedí licencia para asegurarme estar allí a primera hora.',
  'Más o menos calculé la fecha de la bajada y pedí el día diciendo que iba acompañar a mi abuela al doctor... QUE SEA EL 9 DE NOVIEMBRE 😭🙏'
];

const formLoadedAt = Date.now();

const notesScroll = document.getElementById('notesScroll');
const notesGrid = document.getElementById('notesGrid');
const formPanel = document.getElementById('formPanel');
const formCard = document.getElementById('formCard');
const hatTrigger = document.getElementById('hatTrigger');
const drawerBackdrop = document.getElementById('drawerBackdrop');
const excuseForm = document.getElementById('excuseForm');
const formFeedback = document.getElementById('formFeedback');
const submitBtn = document.getElementById('submitBtn');
const excusaOrigin = document.getElementById('excusaOrigin');

const flightMaskPath = document.getElementById('flightMaskPath');
const flightTrailVis = document.getElementById('flightTrailVis');
const foldingSheet = document.getElementById('foldingSheet');
const foldingText = document.getElementById('foldingText');
const paperPlane = document.getElementById('paperPlane');

let colorCounter = 0;

/* =========================================================
   1. CARGA Y RENDERIZADO DE PAPELITOS
   ========================================================= */
function obtenerEstiloNota(index) {
  return {
    bg: NOTE_COLORS[index % NOTE_COLORS.length],
    rot: `${NOTE_ROTATIONS[index % NOTE_ROTATIONS.length]}deg`
  };
}

function crearElementoNota(texto, { pendiente = false, oculto = false, indice = null } = {}) {
  const idx = indice !== null ? indice : colorCounter++;
  const estilo = obtenerEstiloNota(idx);

  const article = document.createElement('article');
  article.className = 'sticky-note';
  if (pendiente) article.classList.add('is-pending');
  if (oculto) article.classList.add('is-hidden-slot');

  article.style.setProperty('--note-bg', estilo.bg);
  article.style.setProperty('--note-rot', estilo.rot);

  const p = document.createElement('p');
  p.className = 'sticky-note__text';
  p.textContent = texto;
  article.appendChild(p);

  if (pendiente) {
    const note = document.createElement('span');
    note.className = 'sticky-note__pending';
    note.textContent = PENDING_LEGEND;
    article.appendChild(note);
  }

  return article;
}

// Misma normalización que hace el servidor (junta espacios y saltos de línea),
// para poder reconocer la excusa propia cuando ya fue publicada.
function normalizarTexto(texto) {
  return String(texto || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function leerPendientesLocales() {
  try {
    const items = JSON.parse(localStorage.getItem(PENDING_STORAGE_KEY) || '[]');
    return Array.isArray(items) ? items.filter(item => item && typeof item.texto === 'string') : [];
  } catch {
    return [];
  }
}

function escribirPendientesLocales(items) {
  try {
    localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Navegación privada o almacenamiento lleno: simplemente no se recuerda el pendiente.
  }
}

function guardarPendienteLocal(texto) {
  const actuales = leerPendientesLocales();
  actuales.unshift({ texto, fecha: Date.now() });
  escribirPendientesLocales(actuales.slice(0, 10));
}

function eliminarPendienteLocal(texto) {
  const filtrados = leerPendientesLocales().filter(item => item.texto !== texto);
  escribirPendientesLocales(filtrados);
}

function sincronizarPendientesConAprobadas(textosAprobados) {
  const setAprobados = new Set(textosAprobados.map(normalizarTexto));
  const ahora = Date.now();
  const filtrados = leerPendientesLocales().filter(
    item =>
      !setAprobados.has(normalizarTexto(item.texto)) &&
      ahora - (Number(item.fecha) || 0) < PENDING_MAX_AGE_MS
  );
  escribirPendientesLocales(filtrados);
  return filtrados;
}

async function cargarExcusas() {
  let aprobadas = [];

  try {
    // El parámetro cambia cada 5 minutos para que el navegador no muestre una versión vieja del archivo.
    const version = Math.floor(Date.now() / (5 * 60 * 1000));
    const res = await fetch(`${EXCUSAS_URL}?v=${version}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.excusas)) {
        aprobadas = data.excusas.filter(texto => typeof texto === 'string' && texto.trim());
      }
    }
  } catch (err) {
    console.error('Error al obtener excusas aprobadas:', err);
  }

  if (aprobadas.length === 0 && !APPS_SCRIPT_URL) {
    aprobadas = [...DEMO_EXCUSES];
  }

  const pendientes = sincronizarPendientesConAprobadas(aprobadas);

  notesGrid.innerHTML = '';
  colorCounter = 0;

  pendientes.forEach(item => {
    notesGrid.appendChild(crearElementoNota(item.texto, { pendiente: true }));
  });

  // Las aprobadas se dibujan por tandas: primero las más nuevas y el resto a medida que se baja
  notasPorDibujar = aprobadas.slice();
  dibujarSiguienteTanda();
}

/* El muro puede tener cientos de excusas. Para que cargue rápido (sobre todo en el celular)
   se dibujan NOTAS_POR_TANDA papelitos y, cuando la persona se acerca al final, la tanda siguiente. */
const NOTAS_POR_TANDA = 60;
let notasPorDibujar = [];

const finDelMuro = document.createElement('div');
finDelMuro.setAttribute('aria-hidden', 'true');
notesScroll.appendChild(finDelMuro);

const observadorMuro = 'IntersectionObserver' in window
  ? new IntersectionObserver(entradas => {
      if (entradas.some(e => e.isIntersecting)) dibujarSiguienteTanda();
    }, { root: notesScroll, rootMargin: '0px 0px 900px 0px' })
  : null;

function dibujarSiguienteTanda() {
  // Navegadores muy viejos: se dibuja todo de una
  const cantidad = observadorMuro ? NOTAS_POR_TANDA : notasPorDibujar.length;
  const tanda = notasPorDibujar.splice(0, cantidad);
  const fragmento = document.createDocumentFragment();
  tanda.forEach(texto => fragmento.appendChild(crearElementoNota(texto, { pendiente: false })));
  notesGrid.appendChild(fragmento);

  if (!observadorMuro) return;
  // Se vuelve a observar el final: si todavía está a la vista (pantallas altas), se dibuja otra tanda
  observadorMuro.unobserve(finDelMuro);
  if (notasPorDibujar.length > 0) observadorMuro.observe(finDelMuro);
}

function mostrarFeedback(mensaje) {
  if (!mensaje) {
    formFeedback.hidden = true;
    formFeedback.textContent = '';
    return;
  }
  formFeedback.textContent = mensaje;
  formFeedback.hidden = false;
}

/* =========================================================
   2. COMPORTAMIENTO MOBILE: CLIC EN GORRA + SCROLL / SWIPE
   ========================================================= */
const esMobile = () => window.matchMedia('(max-width: 991px)').matches;

function abrirFormularioMobile() {
  if (!esMobile()) return;
  formPanel.classList.add('is-open');
  drawerBackdrop.classList.add('is-visible');
  hatTrigger.setAttribute('aria-expanded', 'true');
}

function cerrarFormularioMobile() {
  if (!esMobile()) return;
  formPanel.classList.remove('is-open');
  drawerBackdrop.classList.remove('is-visible');
  hatTrigger.setAttribute('aria-expanded', 'false');
}

hatTrigger.addEventListener('click', () => {
  if (!esMobile()) return;
  const abierto = formPanel.classList.contains('is-open');
  abierto ? cerrarFormularioMobile() : abrirFormularioMobile();
});

drawerBackdrop.addEventListener('click', cerrarFormularioMobile);

let touchStartY = 0;
let panelStartOpen = false;

formPanel.addEventListener('touchstart', e => {
  if (!esMobile()) return;
  touchStartY = e.touches[0].clientY;
  panelStartOpen = formPanel.classList.contains('is-open');
}, { passive: true });

formPanel.addEventListener('touchend', e => {
  if (!esMobile()) return;
  const touchEndY = e.changedTouches[0].clientY;
  const deltaY = touchEndY - touchStartY;

  if (!panelStartOpen && deltaY < -35) {
    abrirFormularioMobile();
  } else if (panelStartOpen && deltaY > 45 && formCard.scrollTop <= 0) {
    cerrarFormularioMobile();
  }
}, { passive: true });

let wallTouchStartY = 0;

notesScroll.addEventListener('touchstart', e => {
  if (!esMobile()) return;
  wallTouchStartY = e.touches[0].clientY;
}, { passive: true });

notesScroll.addEventListener('touchend', e => {
  if (!esMobile()) return;
  const deltaY = e.changedTouches[0].clientY - wallTouchStartY;
  const enElFondo =
    notesScroll.scrollTop + notesScroll.clientHeight >= notesScroll.scrollHeight - 18;

  if (!formPanel.classList.contains('is-open') && enElFondo && deltaY < -45) {
    abrirFormularioMobile();
  }
}, { passive: true });

window.addEventListener('wheel', e => {
  if (!esMobile()) return;
  if (formPanel.classList.contains('is-open') && e.deltaY < -30 && formCard.scrollTop <= 0) {
    cerrarFormularioMobile();
  } else if (!formPanel.classList.contains('is-open')) {
    const enElFondo =
      notesScroll.scrollTop + notesScroll.clientHeight >= notesScroll.scrollHeight - 10;
    if (enElFondo && e.deltaY > 35) {
      abrirFormularioMobile();
    }
  }
}, { passive: true });

/* =========================================================
   3. ANIMACIÓN: PLEGADO -> AVIÓN CON ESTELA -> PAPELITO
   ========================================================= */
function esperar(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function puntoBezierCuadratico(p0, p1, p2, t) {
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
    y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y
  };
}

function tangenteBezierCuadratico(p0, p1, p2, t) {
  return {
    dx: 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
    dy: 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y)
  };
}

async function animarAvionHastaMuro(textoExcusa, slotDestino) {
  const rectOrigen = excusaOrigin.getBoundingClientRect();
  const startPoint = {
    x: rectOrigen.left + rectOrigen.width / 2,
    y: rectOrigen.top + rectOrigen.height / 2
  };

  if (esMobile()) {
    cerrarFormularioMobile();
  }

  notesScroll.scrollTo({ top: 0, behavior: 'smooth' });

  foldingText.textContent = textoExcusa.slice(0, 60);
  foldingSheet.classList.remove('is-folding');
  foldingSheet.style.left = `${startPoint.x - 110}px`;
  foldingSheet.style.top = `${startPoint.y - 65}px`;
  foldingSheet.style.opacity = '1';

  void foldingSheet.offsetWidth;
  foldingSheet.classList.add('is-folding');

  await esperar(460);
  foldingSheet.style.opacity = '0';

  const rectDestino = slotDestino.getBoundingClientRect();
  const endPoint = {
    x: rectDestino.left + rectDestino.width / 2,
    y: rectDestino.top + rectDestino.height / 2
  };

  const arcoAltura = Math.max(120, Math.hypot(endPoint.x - startPoint.x, endPoint.y - startPoint.y) * 0.36);
  const controlPoint = {
    x: (startPoint.x + endPoint.x) / 2,
    y: Math.min(startPoint.y, endPoint.y) - arcoAltura
  };

  const dPath = `M ${startPoint.x} ${startPoint.y} Q ${controlPoint.x} ${controlPoint.y} ${endPoint.x} ${endPoint.y}`;
  flightMaskPath.setAttribute('d', dPath);
  flightTrailVis.setAttribute('d', dPath);
  flightTrailVis.style.opacity = '1';

  const largoTotal = flightMaskPath.getTotalLength();
  flightMaskPath.style.strokeDasharray = `${largoTotal}`;
  flightMaskPath.style.strokeDashoffset = `${largoTotal}`;

  paperPlane.style.opacity = '1';

  const duracionVuelo = 960;
  await new Promise(resolve => {
    const inicio = performance.now();

    function frame(ahora) {
      const progresoLineal = Math.min(1, (ahora - inicio) / duracionVuelo);
      const t = progresoLineal < 0.5
        ? 4 * progresoLineal * progresoLineal * progresoLineal
        : 1 - Math.pow(-2 * progresoLineal + 2, 3) / 2;

      const pos = puntoBezierCuadratico(startPoint, controlPoint, endPoint, t);
      const tan = tangenteBezierCuadratico(startPoint, controlPoint, endPoint, t);
      const anguloDeg = (Math.atan2(tan.dy, tan.dx) * 180) / Math.PI;
      const flipY = Math.abs(anguloDeg) > 90 ? -1 : 1;
      const escala = 1 - 0.15 * Math.sin(t * Math.PI);

      paperPlane.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${anguloDeg}deg) scale(${escala}, ${escala * flipY})`;
      flightMaskPath.style.strokeDashoffset = `${largoTotal * (1 - t)}`;

      if (progresoLineal < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }

    requestAnimationFrame(frame);
  });

  paperPlane.style.opacity = '0';
  slotDestino.classList.remove('is-hidden-slot');
  slotDestino.classList.add('pop-in');

  flightTrailVis.style.transition = 'opacity 0.45s ease';
  flightTrailVis.style.opacity = '0';
  setTimeout(() => {
    flightTrailVis.style.transition = '';
    foldingSheet.classList.remove('is-folding');
  }, 500);
}

/* =========================================================
   4. ENVÍO DEL FORMULARIO CON VALIDACIÓN Y SEGURIDAD
   ========================================================= */
excuseForm.addEventListener('submit', async e => {
  e.preventDefault();
  mostrarFeedback('');

  const turnstileInput = excuseForm.querySelector('[name="cf-turnstile-response"]');

  const payload = {
    nombre: excuseForm.nombre.value.trim(),
    telefono: excuseForm.telefono.value.trim(),
    mail: excuseForm.mail.value.trim(),
    excusa: excuseForm.excusa.value.trim(),
    honeypot: document.getElementById('websiteTrap')?.value || '',
    elapsedMs: Date.now() - formLoadedAt,
    turnstileToken: turnstileInput ? turnstileInput.value : ''
  };

  const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.mail);
  const digitosTel = payload.telefono.replace(/\D/g, '');

  if (!payload.nombre || digitosTel.length < 7 || !emailValido || payload.excusa.length < 5) {
    mostrarFeedback('Por favor revisá que tu nombre, teléfono, mail y excusa estén completos.');
    return;
  }

  if (payload.excusa.length > MAX_LARGO_EXCUSA) {
    mostrarFeedback(`Tu excusa puede tener hasta ${MAX_LARGO_EXCUSA} caracteres (tiene ${payload.excusa.length}).`);
    return;
  }

  submitBtn.disabled = true;
  const textoOriginalBoton = submitBtn.textContent;
  submitBtn.textContent = '¡Volando...!';

  const nuevaNota = crearElementoNota(payload.excusa, {
    pendiente: true,
    oculto: true
  });
  notesGrid.prepend(nuevaNota);
  guardarPendienteLocal(payload.excusa);

  // text/plain evita el "preflight" CORS, que Apps Script no soporta.
  const envioPromesa = APPS_SCRIPT_URL
    ? fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      })
        .then(res => res.json())
        .catch(err => {
          // Antes esto se tomaba como éxito: el usuario creía que participaba y la excusa
          // nunca llegaba a la planilla. Ahora se le avisa para que vuelva a intentar.
          console.error('Error enviando a Google Sheets:', err);
          return {
            ok: false,
            error: 'No pudimos enviar tu excusa. Revisá tu conexión e intentá de nuevo.'
          };
        })
    : Promise.resolve({ ok: true });

  await animarAvionHastaMuro(payload.excusa, nuevaNota);
  const resultadoServidor = await envioPromesa;

  if (!resultadoServidor || resultadoServidor.ok !== true) {
    nuevaNota.remove();
    eliminarPendienteLocal(payload.excusa);
    mostrarFeedback((resultadoServidor && resultadoServidor.error) || 'No se pudo registrar tu excusa.');
    if (esMobile()) abrirFormularioMobile();
  } else {
    excuseForm.reset();
  }

  // El token de Turnstile sirve para un solo envío: se renueva siempre, salió bien o mal.
  if (window.turnstile) {
    window.turnstile.reset();
  }

  submitBtn.disabled = false;
  submitBtn.textContent = textoOriginalBoton;
});

cargarExcusas();
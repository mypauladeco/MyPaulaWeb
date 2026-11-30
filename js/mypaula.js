/* Mypaula: animaciones al desplazar, vídeo de portada y calendario de disponibilidad. */

/* ---------- 1. CONFIGURACIÓN DEL CALENDARIO ----------
   En GitHub, el proceso .github/workflows/web.yml lee cada hora el Google Calendar de Diana
   y guarda los días ocupados en ocupados.json; la web los lee de ahí. Sin ese archivo (y sin
   clave de API) no se marca ningún día como ocupado: todos se consultan por WhatsApp. */
const CALENDARIO = {
  calendarId: 'mypaula7@gmail.com',   // calendario principal de Diana (público: solo ocupado/libre)
  apiKey: '',       // clave de la API de Google Calendar (solo lectura)
};
const MESES_A_LA_VISTA = 12;
// Antelación mínima: 15 días para decoraciones; 5 días para regalos y alquiler de material
const MARGEN_DECORACION = 15;
const MARGEN_PEQUENO = 5;
const EVENTOS_PEQUENOS = ['un regalo personalizado', 'alquilar material'];
const diasDeMargen = ev => EVENTOS_PEQUENOS.includes(ev) ? MARGEN_PEQUENO : MARGEN_DECORACION;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 2. ANIMACIONES AL DESPLAZAR ---------- */
function reveal() {
  const els = [...document.querySelectorAll('[data-rv]')];
  // cascada: los hijos de un grupo entran uno detrás de otro
  document.querySelectorAll('[data-rv-group]').forEach(g => {
    const step = +g.dataset.rvGroup || 90;
    [...g.querySelectorAll('[data-rv]')].forEach((el, i) => el.style.setProperty('--rv-d', `${i * step}ms`));
  });
  if (reduce || !('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('is-in')); return; }
  // si el elemento lleva una foto, espera a que esté cargada para que no aparezca un recuadro vacío
  const listo = el => {
    const img = el.matches('img') ? el : el.querySelector('img');
    if (!img || img.complete) return Promise.resolve();
    img.loading = 'eager';
    return new Promise(r => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); setTimeout(r, 2500); });
  };
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); listo(e.target).then(() => e.target.classList.add('is-in')); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  els.forEach(el => io.observe(el));
  // las fotos de las galerías empiezan a descargarse antes de llegar a ellas
  const pre = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    pre.unobserve(e.target);
    [...e.target.querySelectorAll('img[loading="lazy"]')].slice(0, 12).forEach(i => { i.loading = 'eager'; });
  }), { rootMargin: '900px 0px' });
  document.querySelectorAll('[data-rail]').forEach(r => pre.observe(r));
}

/* ---------- 3. VÍDEO DE PORTADA (con botón de pausa) ---------- */
function heroVideo() {
  const v = document.querySelector('[data-hero-video]');
  const b = document.querySelector('[data-video-toggle]');
  if (!v || !b) return;
  if (reduce) { v.removeAttribute('autoplay'); v.pause(); }
  const sync = () => {
    const playing = !v.paused;
    b.setAttribute('aria-label', playing ? 'Pausar el vídeo' : 'Reproducir el vídeo');
    b.dataset.state = playing ? 'playing' : 'paused';
  };
  v.addEventListener('playing', () => { b.hidden = false; sync(); });
  v.addEventListener('pause', sync);
  b.addEventListener('click', () => { v.paused ? v.play().catch(() => {}) : v.pause(); });
  // el vídeo vertical de eventos: solo se reproduce cuando está a la vista
  document.querySelectorAll('[data-inview-video]').forEach(vid => {
    if (reduce || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(([e]) => { e.isIntersecting ? vid.play().catch(() => {}) : vid.pause(); }, { threshold: 0.3 }).observe(vid);
  });
}

/* ---------- 4. CALENDARIO DE DISPONIBILIDAD ---------- */
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function diasOcupados(desde, hasta) {
  // 1) Días ocupados que GitHub guarda cada hora a partir del calendario de Diana
  try {
    const r = await fetch('ocupados.json', { cache: 'no-cache' });
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.dias)) return { conectado: true, set: new Set(j.dias) };
    }
  } catch (e) { /* sin archivo: se prueba la API o todo queda consultable */ }
  // 2) Alternativa: leerlo directamente de Google con una clave de la API
  if (CALENDARIO.calendarId && CALENDARIO.apiKey) {
    try {
      const r = await fetch(`https://www.googleapis.com/calendar/v3/freeBusy?key=${encodeURIComponent(CALENDARIO.apiKey)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeMin: desde.toISOString(), timeMax: hasta.toISOString(), timeZone: 'Europe/Madrid', items: [{ id: CALENDARIO.calendarId }] }),
      });
      const j = await r.json();
      const busy = j.calendars?.[CALENDARIO.calendarId]?.busy;
      if (Array.isArray(busy)) {
        const set = new Set();
        busy.forEach(({ start, end }) => {
          const d = new Date(start); d.setHours(0, 0, 0, 0);
          const fin = new Date(end);
          while (d < fin) { set.add(key(d)); d.setDate(d.getDate() + 1); }
        });
        return { conectado: true, set };
      }
    } catch (e) { /* sin conexión: todos los días se consultan */ }
  }
  return { conectado: false, set: new Set() };
}

async function calendario() {
  const root = document.querySelector('[data-cal]');
  if (!root) return;
  const grid = root.querySelector('[data-cal-grid]');
  const title = root.querySelector('[data-cal-title]');
  const prev = root.querySelector('[data-cal-prev]');
  const next = root.querySelector('[data-cal-next]');
  const chosen = document.querySelector('[data-cal-chosen]');
  const waBase = root.dataset.wa;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + MESES_A_LA_VISTA, 1);
  let mes = 0;
  let evento = 'un evento';
  grid.setAttribute('aria-busy', 'true');
  const { conectado, set: ocupados } = await diasOcupados(inicio, fin);
  grid.removeAttribute('aria-busy');
  root.dataset.conectado = String(conectado);
  document.querySelectorAll('[data-cal-legend]').forEach(l => { l.hidden = !conectado; });

  // tipo de evento: botones del calendario y enlaces "Consultar fecha" de la lista
  const chips = [...document.querySelectorAll('[data-evento-chip]')];
  const elegir = txt => {
    const antes = diasDeMargen(evento);
    evento = txt;
    chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.eventoChip === txt)));
    if (diasDeMargen(txt) !== antes) { mes = Math.max(mes, mesDelPrimerDia()); pinta(); }   // cambia la antelación: se vuelve a dibujar
  };
  // el primer mes que tiene algún día que se pueda pedir
  const mesDelPrimerDia = () => {
    const p = new Date(hoy); p.setDate(hoy.getDate() + diasDeMargen(evento));
    return (p.getFullYear() - inicio.getFullYear()) * 12 + p.getMonth() - inicio.getMonth();
  };
  chips.forEach(c => c.addEventListener('click', () => elegir(c.dataset.eventoChip)));
  // al llegar desde "Ver fechas" o el menú: el botón del evento y el calendario se iluminan un momento
  const destacar = () => {
    const chip = chips.find(c => c.dataset.eventoChip === evento);
    [chip, root].forEach(el => { if (!el) return; el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash'); });
  };
  [chips[0]?.parentElement, root].forEach(el => el?.addEventListener('animationend', e => e.target.classList.remove('is-flash')));
  document.querySelectorAll('[data-evento]').forEach(a => a.addEventListener('click', () => {
    elegir(a.dataset.evento);
    const sec = document.getElementById('disponibilidad');
    if (!sec || !('IntersectionObserver' in window)) { destacar(); return; }
    // espera a que el calendario esté a la vista (el salto es suave) y entonces lo destaca
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && e.intersectionRatio > .5) { io.disconnect(); setTimeout(destacar, 120); } }, { threshold: [.5, .75] });
    io.observe(root);
    setTimeout(() => io.disconnect(), 4000);
  }));

  const pinta = () => {
    const m = new Date(inicio.getFullYear(), inicio.getMonth() + mes, 1);
    title.textContent = `${MESES[m.getMonth()]} ${m.getFullYear()}`;
    prev.disabled = mes === 0;
    next.disabled = mes === MESES_A_LA_VISTA - 1;
    grid.innerHTML = '';
    const primerDia = new Date(hoy); primerDia.setDate(hoy.getDate() + diasDeMargen(evento));
    const hueco = (m.getDay() + 6) % 7;            // la semana empieza en lunes
    for (let i = 0; i < hueco; i++) grid.append(Object.assign(document.createElement('span'), { className: 'cal__pad' }));
    const diasMes = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let n = 1; n <= diasMes; n++) {
      const d = new Date(m.getFullYear(), m.getMonth(), n);
      const pasado = d < hoy;
      const pronto = !pasado && d < primerDia;
      const ocupado = ocupados.has(key(d));
      const nombre = `${DIAS[(d.getDay() + 6) % 7]} ${n} de ${MESES[d.getMonth()]}`;
      let el;
      if (pasado || pronto || ocupado) {
        el = document.createElement('span');
        el.className = 'cal__day ' + (pasado || pronto ? 'is-past' : 'is-busy');
        el.setAttribute('aria-label', `${nombre}, ${pasado ? 'ya pasado' : pronto ? 'sin antelación suficiente' : 'ocupado'}`);
      } else {
        el = document.createElement('a');
        el.className = 'cal__day ' + (conectado ? 'is-free' : 'is-open');
        el.setAttribute('aria-label', `${nombre}: ${conectado ? 'libre, ' : ''}preguntar a Diana por WhatsApp`);
        el.addEventListener('click', () => {
          el.href = `${waBase}?text=${encodeURIComponent(`Hola Diana, ¿tienes libre el ${nombre} de ${d.getFullYear()} para ${evento}?`)}`;
        });
        el.href = `${waBase}?text=${encodeURIComponent(`Hola Diana, ¿tienes libre el ${nombre} de ${d.getFullYear()} para ${evento}?`)}`;
        el.target = '_blank'; el.rel = 'noopener';
      }
      if (+d === +hoy) el.classList.add('is-today');
      el.style.setProperty('--i', n);
      el.textContent = n;
      grid.append(el);
    }
    grid.classList.remove('is-drawn'); void grid.offsetWidth; grid.classList.add('is-drawn');
  };
  prev.addEventListener('click', () => { if (mes > 0) { mes--; pinta(); } });
  next.addEventListener('click', () => { if (mes < MESES_A_LA_VISTA - 1) { mes++; pinta(); } });
  mes = mesDelPrimerDia();
  pinta();
  if (chosen) chosen.hidden = false;
}

/* ---------- 5. EFECTO 3D DE LA DECORACIÓN ---------- */
function decoracion3d() {
  const el = document.querySelector('[data-d3]');
  if (!el) return;
  if (reduce || !('IntersectionObserver' in window)) { el.classList.add('is-in'); return; }
  new IntersectionObserver(([e], io) => { if (e.isIntersecting) { el.classList.add('is-in', 'is-entering'); setTimeout(() => el.classList.remove('is-entering'), 1400); io.disconnect(); } }, { threshold: 0.25 }).observe(el);
  const set = (x, y) => { el.style.setProperty('--mx', x.toFixed(3)); el.style.setProperty('--my', y.toFixed(3)); };
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  let raf = 0;
  if (fine) {
    // con ratón: la decoración sigue al puntero por toda la sección
    const zone = el.closest('section, .closing__cta') || el;
    zone.addEventListener('pointermove', ev => {
      const r = el.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * 2 - 1;
      const y = ((ev.clientY - r.top) / r.height) * 2 - 1;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))));
    });
    zone.addEventListener('pointerleave', () => set(0, 0));
  } else {
    // en el móvil: gira un poco según se desplaza la página
    const onScroll = () => {
      const r = el.getBoundingClientRect();
      const p = (r.top + r.height / 2) / innerHeight;   // 1 abajo, 0 arriba
      set(Math.max(-1, Math.min(1, (0.5 - p) * 2.2)), Math.max(-1, Math.min(1, (0.5 - p) * 1.2)));
    };
    addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(onScroll); }, { passive: true });
    onScroll();
  }
}

/* ---------- 6. GALERÍAS DESLIZABLES ---------- */
function galerias() {
  document.querySelectorAll('[data-rail]').forEach(rail => {
    const nav = document.querySelector(`[data-rail-nav="${rail.id}"]`);
    const prev = nav?.querySelector('[data-rail-prev]');
    const next = nav?.querySelector('[data-rail-next]');
    const step = () => { const it = rail.querySelector('.rail__item'); const gap = parseFloat(getComputedStyle(rail).columnGap) || 0; return it ? (it.offsetWidth + gap) * Math.max(1, Math.floor(rail.clientWidth / (it.offsetWidth + gap))) : rail.clientWidth; };
    const sync = () => {
      if (!prev) return;
      prev.disabled = rail.scrollLeft < 16;
      next.disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 16;
    };
    prev?.addEventListener('click', () => rail.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }));
    next?.addEventListener('click', () => rail.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }));
    rail.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    addEventListener('resize', sync);
    sync();
    // teclado: flechas izquierda y derecha cuando la fila tiene el foco
    rail.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); rail.scrollBy({ left: step() }); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); rail.scrollBy({ left: -step() }); }
    });
    // ratón: arrastrar para deslizar (un clic sin arrastrar sigue abriendo WhatsApp)
    let down = false, x0 = 0, s0 = 0, moved = false;
    rail.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; moved = false; x0 = e.clientX; s0 = rail.scrollLeft; });
    addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) > 6) { moved = true; rail.classList.add('is-dragging'); }
      if (moved) rail.scrollLeft = s0 - dx;
    });
    addEventListener('pointerup', () => {
      if (!down) return; down = false;
      if (moved) {
        rail.classList.remove('is-dragging');
        const w = step() / Math.max(1, Math.floor(rail.clientWidth / (rail.querySelector('.rail__item').offsetWidth || 1)));
        rail.scrollTo({ left: Math.round(rail.scrollLeft / w) * w, behavior: 'smooth' });
      }
    });
    rail.addEventListener('click', e => { if (moved) { e.preventDefault(); moved = false; } }, true);
  });
}

/* ---------- 7. LA FIRMA SE ESCRIBE SOLA ----------
   Espera a que la imagen esté descargada, la pestaña visible y el título en pantalla. */
async function firma() {
  const h1 = document.querySelector('.hero h1');
  const img = h1?.querySelector('.h1-firma');
  if (!img) return;
  try { if (!img.complete) await new Promise(r => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); }); await img.decode?.(); } catch (e) {}
  if (document.visibilityState !== 'visible') await new Promise(r => document.addEventListener('visibilitychange', function f() { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', f); r(); } }));
  if ('IntersectionObserver' in window) await new Promise(r => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); r(); } }, { threshold: .6 }); io.observe(img); });
  setTimeout(() => h1.classList.add('is-writing'), 350);
}

/* ---------- 8. WHATSAPP EN ORDENADOR ----------
   En el móvil los enlaces abren WhatsApp directamente. En un ordenador se abre una ventana con
   un código QR (el mismo chat y mensaje, para abrirlo en el móvil), un botón para abrir WhatsApp
   en el ordenador y el número para copiar. */
function whatsappEscritorio() {
  const dlg = document.getElementById('wa-dlg');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  const esOrdenador = () => !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) && (matchMedia('(pointer: fine)').matches || matchMedia('(any-pointer: fine)').matches);
  const qrBox = dlg.querySelector('[data-wa-qr]');
  const msg = dlg.querySelector('[data-wa-msg]');
  const open = dlg.querySelector('[data-wa-open]');
  const copy = dlg.querySelector('[data-wa-copy]');
  const pinta = href => {
    open.href = href;
    let texto = '';
    try { texto = new URL(href).searchParams.get('text') || ''; } catch (e) {}
    msg.textContent = texto ? `«${texto}»` : '';
    qrBox.innerHTML = '';
    if (window.qrcode) {
      const q = window.qrcode(0, 'M'); q.addData(href); q.make();
      qrBox.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      qrBox.querySelector('svg')?.setAttribute('aria-hidden', 'true');
    }
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="https://wa.me/"]');
    if (!a || dlg.contains(a) || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !esOrdenador()) return;
    e.preventDefault();
    pinta(a.href);
    copy.textContent = 'Copiar';
    dlg.showModal();
  });
  // clic fuera de la ventana: se cierra
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('603825276'); copy.textContent = '¡Copiado!'; }
    catch (e) { copy.textContent = '603 825 276'; }
  });
}

window.__mpReady = true;
whatsappEscritorio();
reveal();
firma();
heroVideo();
galerias();
decoracion3d();
calendario();

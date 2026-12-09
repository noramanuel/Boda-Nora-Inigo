// Libro con scroll: el scroll de la página controla el giro 3D de las hojas.
const mqMobile = { matches: false, addEventListener(){} };  // siempre doble página (también en móvil)
const scroller = document.getElementById('scroller');
const bookEl = document.getElementById('book');
const hint = document.getElementById('hint');
const srcPages = [...document.querySelectorAll('#src > .pg')];
const NP = srcPages.length;               // 24 (0 = portada, última = contraportada)

let leaves = [];                          // {el, front, back, shF, shB}
let L = 0, mobile = false, perUnit = 0, maxP = 0;
const PORTRAIT = matchMedia('(max-aspect-ratio: 1/1) and (max-width: 700px)');
let pan = 0, panF = 0, lastPg = -1;
function applyPan() {
  const st = document.getElementById('sticky'), bk = document.getElementById('book');
  if (!PORTRAIT.matches) { st.style.setProperty('--pan', '0px'); return; }
  const m = Math.max(0, (bk.offsetWidth - innerWidth) / 2 + 6);
  pan = Math.max(-m, Math.min(m, pan));
  st.style.setProperty('--pan', (pan * panF).toFixed(1) + 'px');
}
(function () {   // arrastrar a los lados para ver la otra página
  const st = document.getElementById('sticky'); let x0 = null, p0 = 0;
  st.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || !PORTRAIT.matches) return; x0 = e.clientX; p0 = pan; });
  addEventListener('pointermove', e => { if (x0 === null) return; pan = p0 + (e.clientX - x0); applyPan(); });
  addEventListener('pointerup', () => { x0 = null; }); addEventListener('pointercancel', () => { x0 = null; });
})();
let lastP = -1, ticking = false, boardR, boardL, baseEl;
const BASE_SRC = document.body.dataset.base || 'libro_base.webp';

const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t) * 0.55 + t * 0.45; // suave, casi lineal
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function face(pageIdx, cls, side) {
  const f = document.createElement('div');
  f.className = 'face ' + cls;
  if (pageIdx != null && srcPages[pageIdx]) {
    const c = srcPages[pageIdx].cloneNode(true);
    if (side) c.classList.add(side);
    f.appendChild(c);
  } else {
    const c = document.createElement('section'); c.className = 'pg back'; f.appendChild(c);
  }
  const sh = document.createElement('div'); sh.className = 'sh'; f.appendChild(sh);
  return f;
}

function build() {
  mobile = mqMobile.matches;
  document.body.classList.toggle('mobile', mobile);
  bookEl.innerHTML = '';
  leaves = [];
  baseEl = document.createElement('img'); baseEl.className = 'basebook'; baseEl.alt = ''; baseEl.src = BASE_SRC; bookEl.appendChild(baseEl);
  boardR = boardL = { style: {} };

  if (mobile) {
    // Una página por hoja: se pasa girando sobre el borde izquierdo.
    L = NP;
    // Base: la contraportada queda siempre debajo.
    for (let i = 0; i < L; i++) {
      const el = document.createElement('div'); el.className = 'leaf';
      const fr = face(i, 'fr', i === 0 ? '' : 'r');
      const bk = face(null, 'bk');
      el.append(fr, bk); bookEl.appendChild(el);
      if (i === 0) fr.classList.add('cv');
      leaves.push({ el, fr, bk, shF: fr.querySelector('.sh'), shB: bk.querySelector('.sh') });
    }
    maxP = NP - 1;
  } else {
    // Doble página: hoja i = (frente: página 2i, dorso: página 2i+1)
    L = Math.ceil(NP / 2);
    for (let i = 0; i < L; i++) {
      const el = document.createElement('div'); el.className = 'leaf';
      const fr = face(2 * i, 'fr', i === 0 ? '' : 'r');
      const bk = face(2 * i + 1 < NP ? 2 * i + 1 : null, 'bk', 'l');
      el.append(fr, bk); bookEl.appendChild(el);
      if (i === 0) fr.classList.add('cv');
      leaves.push({ el, fr, bk, shF: fr.querySelector('.sh'), shB: bk.querySelector('.sh') });
    }
    maxP = L - 1;   // la última hoja queda abierta: el libro termina en "Gracias"
  }
  perUnit = innerHeight * 0.75;
  scroller.style.height = innerHeight + maxP * perUnit + 'px';
  lastP = -1;
  fitBoxes();
  update();
  bindUi();
}

// Ajusta el tamaño del texto para que no pise los castillos (zona baja de la página)
function fitBoxes() {
  bookEl.querySelectorAll('.box').forEach(b => {
    b.style.setProperty('--k', 1);
    const H = b.clientHeight; if (!H) return;
    const kids = [...b.children].filter(c => !c.matches('.rule, .rings, .rings2'));
    const last = kids[kids.length - 1]; if (!last) return;
    const limit = H * (((mobile ? b.dataset.limitM : b.dataset.limit)) ? +(mobile ? b.dataset.limitM : b.dataset.limit) : (b.classList.contains('center') ? 0.58 : 0.47));
    let k = 1;
    for (let i = 0; i < 14; i++) {
      const bottom = last.offsetTop + last.offsetHeight;
      if (bottom <= limit || k <= 0.5) break;
      k *= 0.94; b.style.setProperty('--k', k.toFixed(3));
    }
  });
}

function progress() {
  const y = scrollY - scroller.offsetTop;
  return clamp(y / perUnit, 0, maxP);
}

function update() {
  ticking = false;
  const p = progress();
  if (p === lastP) return; lastP = p;

  leaves.forEach((lf, i) => {
    const t = ease(clamp(p - i, 0, 1));
    const ang = -180 * t;
    // Profundidad explícita (Safari/iOS ignora z-index dentro de preserve-3d y mezcla las hojas)
    const flipped = ang < -90;
    const mid = Math.abs(ang + 90) < 85 ? 6 : 0;
    const z = (flipped ? i : (L - i)) * 0.6 + mid;
    lf.el.style.transform = `translateZ(${z}px) rotateY(${ang}deg)`;
    lf.el.style.zIndex = flipped ? i : L - i;
    const closed = p < 0.002 && i > 0;
    const far = i < Math.floor(p) - 1 || i > Math.ceil(p) + 1;
    lf.el.style.visibility = (closed || far || (mobile && t > 0.985)) ? 'hidden' : 'visible';
    lf.fr.style.visibility = ang > -90 ? 'inherit' : 'hidden';
    lf.bk.style.visibility = ang <= -90 ? 'inherit' : 'hidden';
    const s = Math.sin(clamp(p - i, 0, 1) * Math.PI) * 0.55;
    lf.fr.style.pointerEvents = ang > -90 ? 'auto' : 'none';
    lf.bk.style.pointerEvents = ang <= -90 ? 'auto' : 'none';
    lf.shF.style.opacity = ang > -90 ? s : 0;
    lf.shB.style.opacity = ang <= -90 ? s : 0;
  });

  if (mobile) {
    const pw1 = leaves[0].el.offsetWidth, op = ease(clamp(p, 0, 1));
    bookEl.style.transform = `translateX(${0.109 * pw1 * (1 - op)}px)`;
    boardR.style.opacity = op;
  } else {
    const pw = leaves[0].el.offsetWidth;
    const open = ease(clamp(p, 0, 1));
    const close = ease(clamp(p - (L - 1), 0, 1));
    const shift = -0.391 * (1 - open) + 0.5 * close;
    baseEl.style.opacity = open * (1 - close);
    // La portada cerrada se amplía para ocupar la pantalla y se reduce al abrir el libro
    const ph = leaves[0].el.offsetHeight;
    const S = (PORTRAIT.matches && getComputedStyle(bookEl).rotate !== 'none') ? 1 : clamp(Math.min(0.9 * innerWidth / (1.22 * pw), 0.74 * innerHeight / ph), 1, 2.2);
    const sc = 1 + (S - 1) * (1 - open) * (1 - close);
    bookEl.style.transform = `scale(${sc.toFixed(4)}) translateX(${shift * pw}px)`;
    document.getElementById('sticky').style.setProperty('--navy', ((sc - 1) * ph / 2 + (sc > 1.01 ? 12 : 0)).toFixed(1) + 'px');
    boardL.style.opacity = open;
    boardR.style.opacity = 1 - close;
    panF = open * (1 - close);
    document.getElementById('sticky').style.setProperty('--sp', (0.56 + 0.44 * panF).toFixed(3));
    const pgN = Math.round(p); if (pgN !== lastPg) { lastPg = pgN; pan = 1e5; }  // al cambiar de página, empieza por la izquierda
    applyPan();
  }
  if (mobile) { const st = document.getElementById('sticky'); st.style.setProperty('--navtop', (bookEl.getBoundingClientRect().bottom - st.getBoundingClientRect().top + 26) + 'px'); }
  hint.style.opacity = scrollY > 40 ? 0 : 0.75;
  const pv = document.getElementById('prev'), nx = document.getElementById('next');
  if (pv && nx) { pv.classList.toggle('off', p < 0.02); nx.classList.toggle('off', p > maxP - 0.02); }
}


function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }

// Ir a una página concreta (índice del libro)
function goToPage(pageIdx) {
  const p = mobile ? pageIdx : Math.floor((pageIdx - 1) / 2) + 1;
  scrollTo({ top: scroller.offsetTop + clamp(p, 0, maxP) * perUnit + 1, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// Mobile: la página n del libro se ve con p = n. Desktop: spread k con p = k+1.
function bindUi() {
  bookEl.querySelectorAll('[data-go]').forEach(el => {
    el.onclick = () => {
      let n = +el.dataset.go;
      goToPage(n);
    };
  });
  bookEl.querySelectorAll('[data-video]').forEach(el => el.onclick = openVideo);
  startCountdown();
}

const vo = document.getElementById('vo'), vv = document.getElementById('vv');
const vmsg = document.getElementById('vmsg');
vv.addEventListener('error', () => { vv.style.display = 'none'; vmsg.style.display = 'block'; });
function openVideo() { vo.classList.add('open'); vv.play().catch(() => {}); }
function closeVideo() { vv.pause(); vo.classList.remove('open'); }
document.getElementById('vx').onclick = closeVideo;
vo.addEventListener('click', e => { if (e.target === vo) closeVideo(); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeVideo();
  if (vo.classList.contains('open')) return;
  const step = innerHeight * 0.75;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); snap(1); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); snap(-1); }
});
function snap(dir) {
  const target = (dir > 0 ? Math.floor(lastP + 0.05) + 1 : Math.ceil(lastP - 0.05) - 1);
  scrollTo({ top: scroller.offsetTop + clamp(target, 0, maxP) * perUnit + 1, behavior: 'smooth' });
}

// Cuenta atrás
function startCountdown() {
  const target = new Date('2027-09-04T12:00:00+02:00');
  bookEl.querySelectorAll('#countdown').forEach(el => {
    const d = Math.ceil((target - new Date()) / 864e5);
    el.textContent = d > 0 ? `Faltan ${d} días` : d === 0 ? '¡Es hoy!' : '¡Gracias por acompañarnos!';
  });
}

// Al soltar el scroll, acerca la hoja al punto de reposo más cercano (libro nunca queda a medio girar)
let snapT;
addEventListener('scroll', () => {
  onScroll();
  clearTimeout(snapT);
  snapT = setTimeout(() => {
    if (vo.classList.contains('open')) return;
    const p = progress(), r = Math.round(p);
    if (Math.abs(p - r) > 0.02 && Math.abs(p - r) < 0.5 && 'ontouchstart' in window === false) {
      scrollTo({ top: scroller.offsetTop + r * perUnit + 1, behavior: 'smooth' });
    }
  }, 160);
}, { passive: true });

let rt;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const keep = lastP / maxP; build(); scrollTo(0, scroller.offsetTop + keep * maxP * perUnit); }, 150); });
mqMobile.addEventListener?.('change', () => build());
build();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBoxes);
addEventListener('load', fitBoxes);

// Aviso de girar el móvil: se muestra al abrir en vertical; se oculta al girar o al pulsar "Continuar".
(() => {
  const rot = document.getElementById('rot'); if (!rot) return;
  let dismissed = false;
  const portrait = matchMedia('(max-aspect-ratio: 1/1) and (max-width: 700px)');
  const sync = () => rot.classList.toggle('show', portrait.matches && !dismissed);
  document.getElementById('rotx')?.addEventListener('click', () => { dismissed = true; sync(); });
  portrait.addEventListener?.('change', () => { if (!portrait.matches) dismissed = false; sync(); });
  sync();
})();

document.getElementById('prev')?.addEventListener('click', () => snap(-1));
document.getElementById('next')?.addEventListener('click', () => snap(1));

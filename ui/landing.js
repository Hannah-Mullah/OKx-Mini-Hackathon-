/* ---------- QR code → sign-up page ----------
   Set SIGNUP_URL to your hosted sign-up page before the demo, e.g.
   'https://stokvel-vault.netlify.app/signup.html'. Left empty, it uses this
   page's own address, which works once hosted but NOT on localhost: a phone
   can't open your laptop's localhost. */
const SIGNUP_URL = '';

(() => {
  const show = (url) => {
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname);

  document.querySelectorAll('[data-signup-link]').forEach((a) => { a.href = url; });
  document.querySelectorAll('[data-qr-text]').forEach((p) => {
    p.textContent = isLocal ? `${url} (localhost — set SIGNUP_URL in landing.js so phones can open it)` : url;
  });

  const slots = document.querySelectorAll('[data-qr]');
  if (!window.qrcode) {
    // Library didn't load: show the link as text instead of a broken code.
    slots.forEach((s) => s.closest('a')?.classList.add('qr-missing'));
    return;
  }
  const qr = window.qrcode(0, 'M'); // type 0 = smallest size that fits; M = 15% error correction
  qr.addData(url);
  qr.make();
  const svg = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  slots.forEach((s) => { s.innerHTML = svg; });
  };

  const here = new URL('signin.html', location.href);
  if (SIGNUP_URL) return show(SIGNUP_URL);
  if (!/^(localhost|127\.0\.0\.1)$/.test(here.hostname)) return show(here.href);
  // On localhost, ask the platform server for the address phones can reach.
  fetch('/api/info').then((r) => r.json())
    .then(({ baseUrl }) => show(`${baseUrl}/signin.html`))
    .catch(() => show(here.href));
})();

(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Menu ---------- */
  const toggle = document.querySelector('.menu-toggle');
  const menu = document.getElementById('site-menu');
  const label = toggle.querySelector('.sr-only');

  const focusables = () => [toggle, ...menu.querySelectorAll('a')];

  function openMenu() {
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add('is-open'));
    document.body.classList.add('menu-open');
    toggle.setAttribute('aria-expanded', 'true');
    label.textContent = 'Close menu';
    menu.querySelector('a').focus();
  }

  function closeMenu({ returnFocus = true } = {}) {
    menu.classList.remove('is-open');
    document.body.classList.remove('menu-open');
    toggle.setAttribute('aria-expanded', 'false');
    label.textContent = 'Open menu';
    setTimeout(() => { if (!menu.classList.contains('is-open')) menu.hidden = true; }, reduceMotion ? 0 : 300);
    if (returnFocus) toggle.focus();
  }

  toggle.addEventListener('click', () => {
    toggle.getAttribute('aria-expanded') === 'true' ? closeMenu() : openMenu();
  });
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeMenu({ returnFocus: false });
  });
  document.addEventListener('keydown', (e) => {
    if (toggle.getAttribute('aria-expanded') !== 'true') return;
    if (e.key === 'Escape') { closeMenu(); return; }
    if (e.key === 'Tab') {
      const items = focusables();
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- FAQ: one open at a time ---------- */
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach((item) => {
    item.addEventListener('toggle', () => {
      if (item.open) faqItems.forEach((o) => { if (o !== item) o.open = false; });
    });
  });

  /* ---------- Header colour: light background detection ---------- */
  const header = document.querySelector('.site-header');
  const darkSections = [...document.querySelectorAll('[data-dark]')];

  /* ---------- Reveal on scroll ---------- */
  const revealEls = document.querySelectorAll('.case-card, .cause, .fix-steps li, .round-step, .scale-grid li, .faq-item, .products .h-100, .scale .h-100, .insight .h-100, .faq-section .h-72');
  revealEls.forEach((el) => el.classList.add('reveal'));
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.15 });
    revealEls.forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 80}ms`; io.observe(el); });
  } else {
    revealEls.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------- Image-sequence player ----------
     <canvas data-seq="path/frame-{i}.webp" data-frames="N" data-pad="3">
     Draws the frame matching its nearest [data-progress] ancestor's --p (0..1).
     Stays hidden (fallback art shows) unless the first and last frames load. */
  const sequences = [...document.querySelectorAll('canvas[data-seq]')].map((canvas) => {
    const count = Number(canvas.dataset.frames) || 1;
    const pad = Number(canvas.dataset.pad) || 0;
    const url = (i) => canvas.dataset.seq.replace('{i}', String(i).padStart(pad, '0'));
    const frames = new Array(count);
    const seq = { canvas, ctx: canvas.getContext('2d'), frames, count, current: -1, ready: false,
                  host: canvas.closest('[data-progress]') };
    const load = (i) => new Promise((res) => {
      const img = new Image();
      img.onload = () => { frames[i] = img; res(true); };
      img.onerror = () => res(false);
      img.src = url(i + 1);
    });
    // Load the two ends first; only switch from fallback art if both exist.
    Promise.all([load(0), load(count - 1)]).then(([a, b]) => {
      if (!a || !b) return;
      seq.ready = true;
      canvas.hidden = false;
      canvas.parentElement.classList.add('seq-ready');
      for (let i = 1; i < count - 1; i++) load(i);
      onScroll();
    });
    return seq;
  });

  function drawSequence(seq, p) {
    if (!seq.ready) return;
    let i = Math.round(p * (seq.count - 1));
    // Use the nearest loaded frame while the rest stream in.
    while (i > 0 && !seq.frames[i]) i--;
    if (i === seq.current || !seq.frames[i]) return;
    seq.current = i;
    const { ctx, canvas } = seq;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(seq.frames[i], 0, 0, canvas.width, canvas.height);
  }

  /* ---------- Scroll-linked work (one rAF per frame) ---------- */
  const stories = [...document.querySelectorAll('[data-story]')];
  const progressEls = [...document.querySelectorAll('[data-progress]')];
  const floatCard = document.querySelector('.float-card');
  const footer = document.querySelector('.site-footer');
  let ticking = false;

  function update() {
    ticking = false;
    const vh = window.innerHeight;

    // Header turns dark-on-light once it is over a light section.
    const headerMid = header.offsetHeight / 2;
    const overDark = darkSections.some((s) => {
      const r = s.getBoundingClientRect();
      return r.top <= headerMid && r.bottom >= headerMid;
    });
    header.classList.toggle('on-light', !overDark);

    // Hide the floating card over the footer.
    floatCard.classList.toggle('is-hidden', footer.getBoundingClientRect().top < vh - 40);

    if (reduceMotion) {
      sequences.forEach((s) => drawSequence(s, 0.5));
      return;
    }

    // Non-pinned progress: 0 when the element's top enters the bottom of the
    // viewport, 1 when its bottom leaves the top.
    progressEls.forEach((el) => {
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      el.style.setProperty('--p', p.toFixed(3));
      el._p = p;
    });
    sequences.forEach((s) => drawSequence(s, s.host ? s.host._p ?? 0.5 : 0.5));

    // Story progress: 0 when section top hits viewport top, 1 when it has scrolled through.
    stories.forEach((s) => {
      const r = s.getBoundingClientRect();
      const range = r.height - vh;
      const p = Math.min(1, Math.max(0, -r.top / range));
      s.style.setProperty('--p', p.toFixed(3));
    });
  }

  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();

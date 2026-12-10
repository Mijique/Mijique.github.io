(() => {
  const nav = document.querySelector('.nav');
  const toggle = document.querySelector('.nav__toggle');
  const menu = document.getElementById('mobile-menu');

  // Sticky nav border once scrolled
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Mobile menu
  const setMenu = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.hidden = !open;
  };
  toggle.addEventListener('click', () => setMenu(menu.hidden));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { setMenu(false); toggle.focus(); }
  });
  window.matchMedia('(min-width: 1101px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

  // Malaysia local time
  const timeEl = document.getElementById('local-time');
  const fmt = new Intl.DateTimeFormat('en-MY', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kuala_Lumpur' });
  const tick = () => { timeEl.textContent = fmt.format(new Date()); };
  tick();
  setInterval(tick, 30_000);

  document.getElementById('year').textContent = new Date().getFullYear();

  // Back to top: the #top header is sticky, so a plain anchor jump goes nowhere.
  // Scroll the window to 0 instead, then move focus to the top of the page.
  document.querySelectorAll('a[href="#top"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      history.replaceState(null, '', location.pathname + location.search);
      document.querySelector('.status-pill')?.focus({ preventScroll: true });
    });
  });

  // Projects: dropdown rows (only one open at a time)
  const pjTriggers = [...document.querySelectorAll('.pj__trigger')];
  // Simplified list: show 5 projects, the rest scroll inside the list.
  // While a project is open the list is shown in full (no inner scrollbar).
  const pjList = document.querySelector('.pj-list');
  const PJ_VISIBLE = 5;
  const capped = pjList && pjList.children.length > PJ_VISIBLE;
  const jump = (y) => window.scrollTo({ top: y, behavior: 'instant' });
  const markMore = () => {
    if (!capped) return;
    const more = !pjList.classList.contains('is-expanded')
      && pjList.scrollTop + pjList.clientHeight < pjList.scrollHeight - 4;
    pjList.classList.toggle('has-more', more);
  };
  const fitList = () => {
    if (!capped) return;
    const rows = [...pjList.children];
    const anyOpen = rows.some((r) => r.classList.contains('is-open'));
    pjList.classList.toggle('is-expanded', anyOpen);
    if (!anyOpen) {
      const rowH = rows[0].querySelector('.pj__heading').offsetHeight + 1; // + row border
      pjList.style.setProperty('--pj-max', `${PJ_VISIBLE * rowH + 1}px`);
    }
    markMore();
  };
  // run a layout change without the given row moving on screen
  const steady = (row, change) => {
    const before = row.getBoundingClientRect().top;
    change();
    const drift = row.getBoundingClientRect().top - before;
    if (Math.abs(drift) > 0.5) jump(window.scrollY + drift);
  };
  if (capped) {
    pjList.classList.add('is-capped');
    fitList();
    pjList.addEventListener('scroll', markMore, { passive: true });
    window.addEventListener('resize', fitList);
    // Desktop: the list only takes the wheel once the Projects section has
    // docked under the nav. Until then the wheel keeps scrolling the page.
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const section = pjList.closest('section');
      let tick = 0;
      const park = () => {
        tick = 0;
        const dock = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
        pjList.classList.toggle('is-parked', section.getBoundingClientRect().top > dock + 32);
      };
      const queue = () => { if (!tick) tick = requestAnimationFrame(park); };
      window.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', queue);
      park();
    }
  }
  // jump a slider back to slide 1 (only when it is rendered; hidden ones wait for their tab)
  const rewind = (track) => {
    if (!track.dataset.reset || !track.offsetParent) return;
    delete track.dataset.reset;
    track.scrollTo({ left: 0, behavior: 'instant' });
    track.dispatchEvent(new Event('scroll'));
  };
  const setProject = (btn, open) => {
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    btn.setAttribute('aria-expanded', String(open));
    btn.closest('.pj').classList.toggle('is-open', open);
    panel.inert = !open;
    // start loading this project's slider images as soon as it opens
    if (open) {
      panel.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
      resetMedia(panel);
    }
  };
  // every time a project opens, show its default view: first gallery tab, slide 1
  const resetMedia = (panel) => {
    panel.querySelectorAll('.slider__track').forEach((track) => { track.dataset.reset = '1'; });
    panel.querySelectorAll('.xp').forEach((xp) => {
      const first = xp.querySelector('[role="tab"]');
      if (first && first.getAttribute('aria-selected') !== 'true') first.click();
    });
    panel.querySelectorAll('.slider__track').forEach(rewind);
  };
  let pin = 0, recap = 0;
  // where the page and the 5-row list were scrolled before a project opened,
  // so closing it brings the visitor back to that same view
  let saved = null;
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // smooth page scroll that the visitor can interrupt with the wheel or a touch
  const glideTo = (target) => {
    const startY = window.scrollY;
    const maxY = document.documentElement.scrollHeight - window.innerHeight;
    const dist = Math.max(0, Math.min(target, maxY)) - startY;
    if (Math.abs(dist) < 2) return;
    if (reduceMotion()) { jump(startY + dist); return; }
    const dur = Math.min(900, Math.max(450, Math.abs(dist) * 0.9));
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const stop = () => cancelAnimationFrame(pin);
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    const t0 = performance.now();
    const glide = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      jump(startY + dist * ease(t));
      if (t < 1) pin = requestAnimationFrame(glide);
      else {
        window.removeEventListener('wheel', stop);
        window.removeEventListener('touchstart', stop);
      }
    };
    pin = requestAnimationFrame(glide);
  };
  pjTriggers.forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      const row = btn.closest('.pj');
      cancelAnimationFrame(pin);
      clearTimeout(recap);

      if (!open && capped) {
        // Go back to the 5-row list at once (the card folds away inside it),
        // with the list scrolled as it was, then glide the page back to the
        // view from before the project opened: the fade and the
        // "Scroll for more projects" hint come back together with the list.
        setProject(btn, false);
        const back = saved;
        saved = null;
        steady(row, () => {
          fitList();
          const headH = row.querySelector('.pj__heading').offsetHeight;
          pjList.scrollTop = back ? back.listTop
            : Math.max(0, row.offsetTop + headH - pjList.clientHeight);
          markMore();
        });
        if (back) glideTo(back.pageY);
        return;
      }

      if (!open) {
        setProject(btn, false);
        // keep the tapped row where it is while its card folds away
        // (otherwise the browser's scroll anchoring can pull the page around)
        const anchor = row.getBoundingClientRect().top;
        const until = performance.now() + 600;
        const hold = () => {
          const drift = row.getBoundingClientRect().top - anchor;
          if (Math.abs(drift) > 0.5) jump(window.scrollY + drift);
          if (performance.now() < until) pin = requestAnimationFrame(hold);
        };
        pin = requestAnimationFrame(hold);
        // after the card has folded away, go back to the 5-row scroll list
        recap = setTimeout(() => steady(row, () => {
          fitList();
          if (!capped) return;
          const bottom = row.offsetTop + row.offsetHeight;
          if (bottom > pjList.clientHeight) pjList.scrollTop = bottom - pjList.clientHeight;
        }), 580);
        return;
      }

      // Projects above close in one step and the list drops its inner scroll,
      // while the page shifts so the tapped row does not move on screen.
      // Then a single smooth scroll takes over.
      if (capped && !pjList.classList.contains('is-expanded')) {
        saved = { pageY: window.scrollY, listTop: pjList.scrollTop };
      }
      const frozen = [];
      steady(row, () => {
        pjTriggers.forEach((other) => {
          if (other === btn || other.getAttribute('aria-expanded') !== 'true') return;
          if (other.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING) {
            const panel = document.getElementById(other.getAttribute('aria-controls'));
            panel.style.transition = 'none';
            frozen.push(panel);
          }
          setProject(other, false);
        });
        setProject(btn, true);
        fitList();
      });
      frozen.forEach((panel) => { panel.offsetHeight; panel.style.transition = ''; });

      // Glide the page so the opened project sits just under the sticky nav.
      const offset = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 76) + 16;
      glideTo(window.scrollY + row.getBoundingClientRect().top - offset);
    });
  });

  // "My role" collapsible rows
  document.querySelectorAll('.role__toggle').forEach((btn) => {
    const role = btn.closest('.role');
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      role.classList.toggle('is-open', open);
      panel.inert = !open;
    });
  });

  // Project image sliders (native scroll-snap; buttons, dots and keys drive it)
  document.querySelectorAll('.slider').forEach((slider) => {
    const track = slider.querySelector('.slider__track');
    const slides = [...track.children];
    const dots = [...slider.querySelectorAll('.slider__dot')];
    const prev = slider.querySelector('.slider__btn--prev');
    const next = slider.querySelector('.slider__btn--next');
    const countEl = slider.querySelector('.slider__count span');
    let index = 0;

    const goTo = (i) => {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: i * track.clientWidth });
    };
    const update = () => {
      const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      if (i === index && countEl.textContent === String(i + 1)) return;
      index = i;
      dots.forEach((d, n) => (n === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
      slides.forEach((s, n) => s.toggleAttribute('inert', n !== i));
      prev.disabled = i === 0;
      next.disabled = i === slides.length - 1;
      countEl.textContent = String(i + 1);
    };

    prev.addEventListener('click', () => goTo(index - 1));
    next.addEventListener('click', () => goTo(index + 1));
    dots.forEach((d, n) => d.addEventListener('click', () => goTo(n)));
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(index + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(index - 1); }
    });
    let raf = 0;
    track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', () => goTo(index));
    index = -1; update();
  });

  // Experience: folder tabs, each with its own photo slider
  document.querySelectorAll('.xp').forEach((xp) => {
    const tabs = [...xp.querySelectorAll('[role="tab"]')];
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        panel.hidden = !on;
        if (on) {
          panel.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
          // the slider was hidden, so re-sync its dots/count with its scroll position
          const track = panel.querySelector('.slider__track');
          if (track) { rewind(track); track.dispatchEvent(new Event('scroll')); }
        }
      });
      if (focus) tab.focus();
      // keep the chosen tab visible inside the tab strip (without scrolling the page)
      const strip = tab.parentElement;
      const l = tab.offsetLeft - strip.offsetLeft;
      if (l < strip.scrollLeft || l + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
        strip.scrollTo({ left: l - 16, behavior: 'smooth' });
      }
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(tabs[(to + tabs.length) % tabs.length], true);
      });
    });
  });

  // Experience: cover cards open a photo gallery pop-up
  const xg = document.getElementById('xp-gallery');
  if (xg && typeof xg.showModal === 'function') {
    const img = xg.querySelector('.xg__img');
    const strip = xg.querySelector('.xg__strip');
    const countEl = xg.querySelector('.xg__count');
    const prev = xg.querySelector('.xg__nav--prev');
    const next = xg.querySelector('.xg__nav--next');
    const field = (sel) => xg.querySelector(sel);
    let photos = [], cur = 0, opener = null, swap = 0;

    const show = (i, instant) => {
      i = Math.max(0, Math.min(photos.length - 1, i));
      cur = i;
      const [src, w, h, alt] = photos[i];
      clearTimeout(swap);
      const apply = () => { img.src = src; img.width = w; img.height = h; img.alt = alt; img.classList.remove('is-swap'); };
      if (instant) apply(); else { img.classList.add('is-swap'); swap = setTimeout(apply, 160); }
      countEl.textContent = `${String(i + 1).padStart(2, '0')} / ${String(photos.length).padStart(2, '0')}`;
      prev.disabled = i === 0;
      next.disabled = i === photos.length - 1;
      [...strip.children].forEach((t, n) => (n === i ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
      const t = strip.children[i];
      if (t) strip.scrollTo({ left: t.offsetLeft - strip.clientWidth / 2 + t.offsetWidth / 2, behavior: instant ? 'instant' : 'smooth' });
      // warm the next photo so arrows feel instant
      if (photos[i + 1]) { const pre = new Image(); pre.src = photos[i + 1][0]; }
    };

    document.querySelectorAll('.xc__card').forEach((card) => {
      card.addEventListener('click', () => {
        photos = JSON.parse(card.dataset.photos);
        const d = card.parentElement.querySelector('.xc__detail');
        field('.xg__kind').textContent = d.querySelector('.xc__d-kind').textContent;
        field('.xg__title').textContent = d.querySelector('.xc__d-title').textContent;
        field('.xg__org').textContent = d.querySelector('.xc__d-org').textContent;
        field('.xg__text').textContent = d.querySelector('.xc__d-text').textContent;
        strip.replaceChildren(...photos.map(([src, , , alt], n) => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'xg__thumb'; b.setAttribute('aria-label', `Photo ${n + 1}: ${alt}`);
          const t = document.createElement('img'); t.src = src; t.alt = ''; t.loading = 'lazy'; t.decoding = 'async';
          b.append(t); b.addEventListener('click', () => show(n));
          return b;
        }));
        xg.classList.toggle('is-single', photos.length === 1);
        opener = card;
        xg.showModal();
        show(0, true);
      });
    });

    prev.addEventListener('click', () => show(cur - 1));
    next.addEventListener('click', () => show(cur + 1));
    xg.querySelector('.xg__close').addEventListener('click', () => xg.close());
    xg.addEventListener('click', (e) => { if (e.target === xg) xg.close(); }); // backdrop
    xg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
    });
    xg.addEventListener('close', () => { img.removeAttribute('src'); opener?.focus({ preventScroll: true }); });
    img.addEventListener('contextmenu', (e) => e.preventDefault());

    // swipe on touch screens
    let x0 = null;
    const stage = xg.querySelector('.xg__stage');
    stage.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') x0 = e.clientX; });
    stage.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
    });
    stage.addEventListener('pointercancel', () => { x0 = null; });
  }

  // In-page viewer for project PDFs and posters (PDF.js is loaded only when first needed)
  const viewer = document.getElementById('viewer');
  if (viewer && typeof viewer.showModal === 'function') {
    const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    const titleEl = viewer.querySelector('.viewer__title');
    const pagesEl = viewer.querySelector('.viewer__pages');
    const statusEl = viewer.querySelector('.viewer__status');
    const canvas = viewer.querySelector('.viewer__canvas');
    const img = viewer.querySelector('.viewer__img');
    const stage = viewer.querySelector('.viewer__stage');
    const scroller = viewer.querySelector('.viewer__scroll');
    const prevBtn = viewer.querySelector('.viewer__nav--prev');
    const nextBtn = viewer.querySelector('.viewer__nav--next');
    const pager = viewer.querySelector('.viewer__pager');
    const pageInput = viewer.querySelector('.viewer__page');
    const totalEl = viewer.querySelector('.viewer__total');
    const gridBtn = viewer.querySelector('.viewer__grid-toggle');
    const grid = viewer.querySelector('.viewer__grid');
    const dlLink = viewer.querySelector('.viewer__download');
    // render with headroom over the screen's pixel density (2x–3x) so pages stay
    // sharp on high-density screens and when pinch-zoomed on a phone
    const sharpness = () => Math.min(Math.max((window.devicePixelRatio || 1) * 1.5, 2), 3);
    let pdf = null, page = 1, token = 0, renderTask = null, opener = null;
    let pdfjsReady = null;

    const loadPdfJs = () => pdfjsReady ??= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = PDFJS + 'pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; resolve(window.pdfjsLib); };
      s.onerror = () => { pdfjsReady = null; reject(new Error('PDF.js failed to load')); };
      document.head.appendChild(s);
    });

    const showStatus = (html) => { statusEl.innerHTML = html; statusEl.hidden = false; };
    const setNav = (show) => {
      prevBtn.hidden = nextBtn.hidden = !show || !grid.hidden;
      pager.hidden = gridBtn.hidden = !show;
      if (!pdf) return;
      prevBtn.disabled = page <= 1;
      nextBtn.disabled = page >= pdf.numPages;
      pagesEl.textContent = `Page ${page} of ${pdf.numPages}`;
      if (document.activeElement !== pageInput) pageInput.value = page;
      totalEl.textContent = `/ ${pdf.numPages}`;
      pageInput.setAttribute('aria-label', `Page number, 1 to ${pdf.numPages}`);
      grid.querySelectorAll('.viewer__thumb').forEach((t, i) => {
        if (i + 1 === page) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
      });
    };

    const renderPage = async () => {
      if (!pdf) return;
      const my = ++token;
      canvas.classList.add('is-busy');
      renderTask?.cancel();
      const p = await pdf.getPage(page);
      if (my !== token) return;
      const base = p.getViewport({ scale: 1 });
      // Portrait pages (reports, resume) fit the width so the text is readable
      // and the page scrolls; landscape pages (slides, posters) fit whole.
      const tall = base.height > base.width;
      scroller.classList.toggle('is-tall', tall); // set first: it reserves the scrollbar
      const pad = window.innerWidth <= 560 ? 24 : 144;
      const availW = scroller.clientWidth - pad;
      const availH = scroller.clientHeight - (window.innerWidth <= 560 ? 100 : 40);
      const fit = Math.max(0.1, tall
        ? Math.min(availW, 760) / base.width
        : Math.min(availW / base.width, availH / base.height));
      const dpr = sharpness();
      const vp = p.getViewport({ scale: fit * dpr });
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      canvas.style.width = `${Math.floor(vp.width / dpr)}px`;
      canvas.style.height = `${Math.floor(vp.height / dpr)}px`;
      renderTask = p.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
      try { await renderTask.promise; } catch { return; }
      if (my !== token) return;
      statusEl.hidden = true;
      canvas.hidden = false;
      canvas.classList.remove('is-busy');
      setNav(pdf.numPages > 1);
    };

    const goTo = (n) => {
      if (!pdf) return;
      n = Math.max(1, Math.min(pdf.numPages, Math.round(n) || page));
      if (n !== page) { page = n; scroller.scrollTop = 0; renderPage(); } else setNav(pdf.numPages > 1);
    };
    const go = (d) => { if (pdf) goTo(page + d); };

    // "All pages" grid: thumbnails render lazily as they scroll into view, one at a time
    let thumbObs = null, thumbQueue = [], thumbBusy = false, gridFor = null;
    const pumpThumbs = async () => {
      if (thumbBusy) return;
      const job = thumbQueue.shift();
      if (!job) return;
      thumbBusy = true;
      const { doc, n, cv } = job;
      try {
        if (doc === pdf) {
          const p = await doc.getPage(n);
          const w = cv.parentElement.clientWidth || 140;
          const dpr = sharpness();
          const vp = p.getViewport({ scale: (w * dpr) / p.getViewport({ scale: 1 }).width });
          cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
          await p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          cv.classList.add('is-ready');
        }
      } catch { /* document closed mid-render */ }
      thumbBusy = false;
      pumpThumbs();
    };
    const resetGrid = () => {
      thumbObs?.disconnect(); thumbObs = null; thumbQueue = []; gridFor = null;
      grid.replaceChildren(); grid.hidden = true;
      gridBtn.setAttribute('aria-expanded', 'false');
      gridBtn.setAttribute('aria-label', 'Show all pages');
    };
    const buildGrid = async () => {
      if (gridFor === pdf) return;
      const doc = pdf; gridFor = doc;
      const first = await doc.getPage(1);
      if (doc !== pdf) return;
      const v = first.getViewport({ scale: 1 });
      grid.style.setProperty('--thumb-ar', `${v.width} / ${v.height}`);
      thumbObs = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          thumbObs.unobserve(en.target);
          thumbQueue.push({ doc, n: +en.target.dataset.page, cv: en.target.querySelector('canvas') });
        });
        thumbQueue.sort((a, b) => Math.abs(a.n - page) - Math.abs(b.n - page));
        pumpThumbs();
      }, { root: grid, rootMargin: '200px 0px' });
      const frag = document.createDocumentFragment();
      for (let n = 1; n <= doc.numPages; n++) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'viewer__thumb'; b.dataset.page = n;
        b.setAttribute('aria-label', `Go to page ${n}`);
        b.innerHTML = `<span class="viewer__thumb-box"><canvas></canvas></span><span class="viewer__thumb-num">${n}</span>`;
        frag.appendChild(b);
        thumbObs.observe(b);
      }
      grid.appendChild(frag);
    };
    const showGrid = async (on) => {
      if (!pdf) return;
      if (on) await buildGrid();
      grid.hidden = !on;
      gridBtn.setAttribute('aria-expanded', String(on));
      gridBtn.setAttribute('aria-label', on ? 'Back to page view' : 'Show all pages');
      setNav(pdf.numPages > 1);
      if (on) {
        const cur = grid.querySelector(`[data-page="${page}"]`);
        cur?.scrollIntoView({ block: 'center' });
        cur?.focus({ preventScroll: true });
      }
    };
    gridBtn.addEventListener('click', () => showGrid(grid.hidden));
    grid.addEventListener('click', (e) => {
      const t = e.target.closest('.viewer__thumb');
      if (!t) return;
      goTo(+t.dataset.page);
      showGrid(false);
      gridBtn.focus();
    });

    // type a page number, then Enter (or leave the box) to jump
    pageInput.addEventListener('focus', () => pageInput.select());
    pageInput.addEventListener('input', () => { pageInput.value = pageInput.value.replace(/\D/g, '').slice(0, 4); });
    pageInput.addEventListener('change', () => goTo(parseInt(pageInput.value, 10)));
    pageInput.addEventListener('keydown', (e) => {
      e.stopPropagation(); // arrow keys edit the box, not turn pages
      if (e.key === 'Enter') { e.preventDefault(); goTo(parseInt(pageInput.value, 10)); pageInput.select(); }
      if (e.key === 'Escape') { e.preventDefault(); pageInput.value = page; pageInput.blur(); }
    });

    const open = async (url, title, kind, download) => {
      token++; renderTask?.cancel(); resetGrid(); pdf?.destroy(); pdf = null; page = 1;
      scroller.scrollTop = 0;
      // only files marked data-download (the resume) can be saved; the rest stay view-only
      dlLink.hidden = !download;
      if (download) { dlLink.href = url; dlLink.setAttribute('download', download); } else dlLink.removeAttribute('download');
      titleEl.textContent = title;
      pagesEl.textContent = '';
      canvas.hidden = true; img.hidden = true; img.removeAttribute('src');
      setNav(false);
      showStatus('Loading…');
      viewer.showModal();

      if (kind === 'image') {
        img.alt = title;
        img.onload = () => { statusEl.hidden = true; img.hidden = false; };
        img.onerror = () => showStatus("Couldn't load this file.");
        img.src = url;
        return;
      }
      const my = token;
      try {
        const lib = await loadPdfJs();
        showStatus('Loading document…');
        const doc = await lib.getDocument(url).promise;
        if (my !== token) { doc.destroy(); return; }
        pdf = doc;
        await renderPage();
      } catch (err) {
        if (my !== token) return;
        showStatus("Couldn't show this document right now.");
      }
    };

    const close = () => viewer.open && viewer.close();
    viewer.addEventListener('close', () => {
      if (viewer.open) return; // already reopened with another file before this event arrived
      token++; renderTask?.cancel(); resetGrid(); pdf?.destroy(); pdf = null;
      opener?.focus();
    });
    // Esc closes the page grid first, then the viewer
    viewer.addEventListener('cancel', (e) => {
      if (!grid.hidden) { e.preventDefault(); showGrid(false); gridBtn.focus(); }
    });
    viewer.querySelector('.viewer__close').addEventListener('click', close);
    // view-only: no right-click "Save image as" / drag-out of the rendered pages
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    stage.addEventListener('dragstart', (e) => e.preventDefault());
    viewer.addEventListener('click', (e) => { if (e.target === viewer) close(); }); // click on backdrop
    prevBtn.addEventListener('click', () => go(-1));
    nextBtn.addEventListener('click', () => go(1));
    viewer.addEventListener('keydown', (e) => {
      if (!grid.hidden) return; // the grid scrolls normally
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
      if (e.key === 'Home') { e.preventDefault(); goTo(1); }
      if (e.key === 'End' && pdf) { e.preventDefault(); goTo(pdf.numPages); }
    });
    // swipe between pages on touch screens
    let sx = null;
    stage.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && grid.hidden) sx = e.clientX; });
    stage.addEventListener('pointerup', (e) => {
      if (sx === null) return;
      const dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
    });
    let rz = 0;
    window.addEventListener('resize', () => { if (!viewer.open || !pdf) return; clearTimeout(rz); rz = setTimeout(renderPage, 150); });

    document.querySelectorAll('a[data-viewer]').forEach((a) => {
      a.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
        e.preventDefault();
        opener = a;
        open(a.dataset.src || a.getAttribute('href'), a.dataset.title || a.textContent.trim(), a.dataset.viewer, a.dataset.download);
      });
    });
  }

  // Portrait: colour spotlight follows the pointer (mouse hover, or finger drag on touch)
  const portrait = document.querySelector('.hero__portrait');
  if (portrait) {
    let frame = 0;
    const move = (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = portrait.getBoundingClientRect();
        portrait.style.setProperty('--spot-x', `${e.clientX - r.left}px`);
        portrait.style.setProperty('--spot-y', `${e.clientY - r.top}px`);
      });
    };
    portrait.addEventListener('pointerenter', (e) => { move(e); portrait.classList.add('is-spot'); });
    portrait.addEventListener('pointerdown', (e) => { move(e); portrait.classList.add('is-spot'); });
    portrait.addEventListener('pointermove', move);
    portrait.addEventListener('pointerleave', () => portrait.classList.remove('is-spot'));
    portrait.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') portrait.classList.remove('is-spot'); });
    portrait.addEventListener('pointercancel', () => portrait.classList.remove('is-spot'));
  }

  // Achievements on touch screens (no hover): a photo turns colour while it
  // crosses the middle of the screen, then fades back to grey as it scrolls past
  const shots = [...document.querySelectorAll('.shot')];
  if (shots.length && window.matchMedia('(hover: none)').matches) {
    let tick = 0;
    const light = () => {
      tick = 0;
      const mid = window.innerHeight / 2;
      shots.forEach((s) => {
        const r = s.getBoundingClientRect();
        s.classList.toggle('is-lit', r.top <= mid && r.bottom >= mid);
      });
    };
    const queue = () => { if (!tick) tick = requestAnimationFrame(light); };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    light();
  }

  // Scroll reveal
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    items.forEach((el) => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const siblings = [...entry.target.parentElement.children].filter((n) => n.classList.contains('reveal'));
        const el = entry.target;
        // stagger siblings that enter together (cards, photos, skill groups)
        el.style.transitionDelay = `${Math.min(siblings.indexOf(el), 4) * 110}ms`;
        el.classList.add('is-in');
        // clear the delay once settled so later hover/transform changes stay instant
        setTimeout(() => { el.style.transitionDelay = ''; }, 1800);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    items.forEach((el) => io.observe(el));
  }

  // Highlight current section in nav
  const links = [...document.querySelectorAll('.nav__links a')];
  const sections = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      links.forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === `#${entry.target.id}`));
      links.forEach((a) => a.hasAttribute('aria-current') && a.setAttribute('aria-current', 'true'));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((s) => spy.observe(s));
})();

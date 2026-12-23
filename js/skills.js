// "Technical skills": one lily per group, one leaf per skill. The flowers grow out of the ground when
// they come into view, then stay. The text lives in <template id="skills-template"> in index.html.
(() => {
  const template = document.getElementById('skills-template');
  if (!template) return;

  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WIDE = 1100;        // six flowers in one row from this width, then three, then two
  const LAST = 140;         // images/lily/000.webp (bud) to 140.webp (fully open)
  const SOFT = new Set([6, 7, 8, 10, 37, 38, 39, 40, 41, 42, 87, 88]); // blurry in-betweens, see journey.js
  const CUT = { x: .583, y: .8 }; // where the photo's own stem is cut, as a share of the picture
  const POINTS = 28;        // points along a stem
  const GROW = 3400, PER_SKILL = 90, STAGGER = 200; // ms

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  const root = template.content.firstElementChild.cloneNode(true);
  const field = root.querySelector('.gd-field');

  const plants = [...root.querySelectorAll('.gd-plant')].map(el => {
    el.insertAdjacentHTML('afterbegin', '<div class="gd-grow" aria-hidden="true"><svg></svg><canvas></canvas></div>');
    const canvas = el.querySelector('canvas');
    return {
      el, canvas, ctx: canvas.getContext('2d'), svg: el.querySelector('svg'), title: el.querySelector('h3'),
      items: [...el.querySelectorAll('li')], open: +el.dataset.bloom, flip: false,
      start: 0, done: REDUCED, frame: -1,
    };
  });

  // ---------- Flower pictures (the same files as the journey, so usually already downloaded) ----------
  const frames = new Map(); // number -> ImageBitmap
  let loading = null;
  function load() {
    return loading ||= (async () => {
      // js/rerouter.js fakes navigator.connection, so read the browser's own value
      const own = Object.getOwnPropertyDescriptor(Navigator.prototype, 'connection');
      const connection = own && own.get.call(navigator);
      const gap = connection && connection.saveData ? 6 : 2;
      const order = [...new Set([0, ...plants.map(p => p.open)])];
      if (!REDUCED) for (const g of [16, 8, 4, 2]) if (g >= gap) for (let n = 0; n <= LAST; n += g) if (!SOFT.has(n) && !order.includes(n)) order.push(n);
      const next = async () => {
        while (order.length) {
          const n = order.shift();
          try {
            const res = await fetch(`/images/lily/${String(n).padStart(3, '0')}.webp`);
            if (!res.ok) continue;
            frames.set(n, await createImageBitmap(await res.blob(), { resizeWidth: 520, resizeQuality: 'high' }));
            if (plants.every(p => p.done)) { draw(); tidy(); }
          } catch (e) { /* a neighbouring picture covers for it */ }
        }
      };
      await Promise.all([next(), next(), next(), next(), next(), next()]);
    })();
  }
  // Once everything has grown, only the final pictures are needed
  function tidy() {
    const keep = new Set(plants.map(p => p.open));
    for (const [n, bmp] of frames) if (!keep.has(n)) { bmp.close(); frames.delete(n); }
  }
  function nearest(n) {
    let best = -1;
    for (const k of frames.keys()) if (best < 0 || Math.abs(k - n) < Math.abs(best - n)) best = k;
    return best;
  }

  // ---------- Layout ----------
  const leafHalf = (x, y, tx, ty, w) => {
    const a = Math.atan2(ty - y, tx - x), l = Math.hypot(tx - x, ty - y), c = Math.cos(a), s = Math.sin(a), b = .05 * l * Math.sign(tx - x);
    const p = (u, v) => `${(x + u * c - v * s).toFixed(1)} ${(y + u * s + v * c).toFixed(1)}`;
    return `<path d="M${p(0, 0)}C${p(l * .25, -w)} ${p(l * .7, -w * .9)} ${p(l, 0)}C${p(l * .65, b)} ${p(l * .3, b)} ${p(0, 0)}Z" fill="url(#gd-light)"/>`
      + `<path d="M${p(0, 0)}C${p(l * .3, b)} ${p(l * .65, b)} ${p(l, 0)}C${p(l * .7, w * .9)} ${p(l * .25, w * .8)} ${p(0, 0)}Z" fill="url(#gd-dark)"/>`;
  };
  const textBox = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };

  let laidOut = '';
  function layout() {
    const W = root.clientWidth, vh = innerHeight;
    if (!W) return;
    const cols = W >= WIDE ? 6 : W >= 640 ? 3 : 2;
    const key = `${W}|${cols === 6 ? vh : ''}`;
    if (key === laidOut) return;
    laidOut = key;

    const wide = cols === 6, most = Math.max(...plants.map(p => p.items.length));
    const pad = wide ? Math.max(W * .04, (W - 1560) / 2) : W < 640 ? 16 : 28;
    const stage = clamp(vh, 680, 1010);
    const size = wide ? Math.min(W * .168, stage * .27, 262) : cols === 3 ? clamp(W * .25, 170, 230) : clamp(W * .37, 118, 210);
    const pitch = wide ? clamp((stage - 160 - size * .86) / (most + .75), 38, 54) : cols === 3 ? 46 : 42;
    let text = wide ? Math.min(clamp(W * .0155, 17, 24), pitch * .46) : cols === 3 ? 19 : clamp(W * .047, 15, 19);
    let reach = wide ? clamp(W * .036, 40, 56) : W < 640 ? clamp(W * .087, 27, 38) : 44;
    root.style.setProperty('--gd-pad', `${pad}px`);
    plants.forEach((p, i) => { p.flip = cols === 2 ? i % 2 === 0 : p.el.hasAttribute('data-flip'); }); // leaning inwards on phones

    const measure = () => {
      for (const p of plants) {
        p.size = size * (+p.el.dataset.scale || 1);
        p.title.style.fontSize = `${wide ? clamp(text * 1.32, 22, 32) : text * 1.28}px`;
        p.title.style.maxWidth = '5.8em';
        let up = 0;
        p.rows = p.items.map(li => {
          li.style.fontSize = `${text}px`;
          li.style.maxWidth = W < 360 ? '5.7em' : W < 640 ? '6.6em' : '8em';
          const h = pitch + li.offsetHeight - text * 1.2;
          up += h;
          return { li, up: up - pitch * .38 }; // height of the first text line above the ground
        });
        p.tall = up + pitch * .75;
        p.textWidth = Math.max(...p.items.map(li => textBox(li).width), textBox(p.title).width - reach - 8);
      }
    };
    // Room a flower takes: its own left side, then the leaf, then its longest name
    const left = (p, i) => (i ? reach * .8 + 6 : Math.max(reach * .8 + 6, p.size * (p.flip ? .47 : .57) - pad * .6));
    const need = row => row.reduce((sum, p, i) => sum + left(p, i) + reach + 4 + p.textWidth, 0);
    const rowsOf = () => plants.reduce((all, p, i) => (i % cols ? all.at(-1).push(p) : all.push([p]), all), []);
    const room = W - pad - (wide ? 24 : 12);
    for (let i = 0; i < 9; i++) {
      measure();
      if (rowsOf().every(row => need(row) <= room)) break;
      text = Math.max(text * (W < 640 ? .985 : .975), 15); reach *= W < 640 ? .92 : .95; // too tight: a little smaller, then look again
    }

    // Every flower gets the room it needs, and the rest is shared out
    field.querySelectorAll('.gd-ground').forEach(g => g.remove());
    let y = wide ? 0 : pitch * .6;
    for (const row of rowsOf()) {
      const spare = Math.max(0, room - need(row)) / row.length;
      const ground = wide ? stage - 118 : y + Math.max(...row.map(p => p.tall + p.size * CUT.y)) + 8;
      let x = pad;
      row.forEach((p, i) => {
        x += left(p, i);
        p.ground = ground;
        place(p, x, reach, pitch, text);
        x += reach + 4 + p.textWidth + spare;
      });
      field.insertAdjacentHTML('afterbegin', `<div class="gd-ground" style="top:${ground}px"></div>`);
      y = ground + (wide ? 118 : 104);
    }
    field.style.height = `${wide ? stage + 30 : y + 30}px`;
    draw();
  }

  function place(p, x, reach, pitch, text) {
    const H = p.tall, box = { left: x - reach, width: reach * 2 + p.textWidth };
    Object.assign(p.el.style, { left: `${box.left}px`, top: `${p.ground - H}px`, width: `${box.width}px`, height: `${H}px` });
    p.title.style.left = `${reach - 6}px`;

    // The stem sways a little on its way up. up = height above the ground.
    p.stemX = up => reach + 6 * Math.sin(Math.max(0, up) / H * 3.8 + x) - 6 * Math.sin(x);
    let d = 'M';
    for (let i = 0; i <= POINTS; i++) d += `${i ? 'L' : ''}${p.stemX(H * i / POINTS).toFixed(1)} ${(H - H * i / POINTS).toFixed(1)}`;
    let leaves = '';
    const at = [];
    const leaf = (up, tx, tup, w) => {
      const sx = p.stemX(up);
      at.push({ up, x: sx, y: H - up });
      leaves += `<g>${leafHalf(sx, H - up, tx, H - tup, w)}</g>`;
    };
    const nameX = reach * 2 + 4;
    p.rows.forEach((row, i) => {
      leaf(row.up - pitch * .26, nameX - 9, row.up + 1, 8);
      if (i % 2 === 0) leaf(row.up + pitch * .18, p.stemX(row.up) - reach * .76, row.up + pitch * .46, 8.5);
      row.li.style.left = `${nameX}px`;
      row.li.style.top = `${H - row.up - text * .6}px`;
    });
    p.svg.innerHTML = `${leaves}<path d="${d}" pathLength="1" stroke="#2c4218" stroke-width="7"/><path d="${d}" pathLength="1" stroke="#6d8b3a" stroke-width="3" transform="translate(-1 0)"/>`;
    p.stems = [...p.svg.querySelectorAll(':scope > path')];
    p.leaves = [...p.svg.querySelectorAll('g')].map((el, i) => ({ el, ...at[i] }));

    const dpr = Math.min(devicePixelRatio || 1, 2);
    p.canvas.width = Math.round(p.size * dpr);
    p.canvas.height = Math.round(p.size * (CUT.y + .02) * dpr);
    p.canvas.style.width = `${p.size}px`;
    p.canvas.style.transformOrigin = `${CUT.x * p.size}px ${CUT.y * p.size}px`;
    p.frame = -1;
  }

  // ---------- Drawing one flower at growth t (0 = under the ground, 1 = open) ----------
  function drawPlant(p, t) {
    const H = p.tall, head = p.size * CUT.y;
    const tip = lerp(-head * .75, H, smooth(0, .8, t)); // height of the stem's end above the ground
    const r = clamp(tip / H);
    p.stems.forEach(s => { s.style.strokeDasharray = r >= 1 ? 'none' : `${r} 2`; s.style.visibility = r > 0 ? '' : 'hidden'; });
    for (const l of p.leaves) {
      const k = smooth(0, Math.min(H * .16 + 40, H - l.up), tip - l.up);
      l.el.setAttribute('transform', `translate(${l.x} ${l.y}) scale(${k.toFixed(3)}) translate(${-l.x} ${-l.y})`);
    }
    for (const row of p.rows) {
      const k = smooth(4, Math.min(H * .16 + 30, H - row.up), tip - row.up);
      row.li.style.opacity = k.toFixed(3);
      row.li.style.transform = k < 1 ? `translate(${((1 - k) * -10).toFixed(1)}px, ${((1 - k) * 8).toFixed(1)}px)` : '';
    }

    const scale = lerp(.62, 1, smooth(.05, .9, t));
    p.canvas.style.transform = `translate(${(p.stemX(tip) - CUT.x * p.size).toFixed(2)}px, ${(H - tip - head).toFixed(2)}px) scale(${p.flip ? -scale : scale}, ${scale})`;
    const frame = nearest(p.open * smooth(.42, 1, t));
    if (frame >= 0 && frame !== p.frame) {
      p.frame = frame;
      const w = p.canvas.width;
      p.ctx.clearRect(0, 0, w, p.canvas.height);
      p.ctx.imageSmoothingQuality = 'high';
      p.ctx.drawImage(frames.get(frame), 0, 0, w, w);
    }
  }
  function draw() {
    if (!laidOut) return;
    const now = performance.now();
    for (const p of plants) {
      const t = p.done ? 1 : p.start ? clamp((now - p.start) / (GROW + PER_SKILL * p.items.length)) : 0;
      if (t === 1) p.done = true;
      drawPlant(p, t);
    }
  }

  // ---------- Growing when a row comes into view ----------
  let raf = 0;
  function tick() {
    raf = 0;
    draw();
    if (plants.some(p => p.start && !p.done)) raf = requestAnimationFrame(tick);
    else if (plants.every(p => p.done)) { tidy(); removeEventListener('scroll', check); }
  }
  function check() {
    if (!laidOut || !root.isConnected) return;
    const top = field.getBoundingClientRect().top;
    if (top < innerHeight * 2.5 && top > -innerHeight * 3) load();
    if (!frames.has(0)) { if (loading) setTimeout(check, 120); return; } // wait for the bud
    let queue = 0;
    for (const p of plants) {
      if (p.start || p.done) continue;
      if (top + p.ground < innerHeight + 60) p.start = performance.now() + STAGGER * queue++;
    }
    if (queue && !raf) raf = requestAnimationFrame(tick);
  }

  // ---------- Focus ----------
  const focus = p => {
    root.classList.toggle('has-focus', !!p);
    plants.forEach(q => q.el.classList.toggle('is-focus', q === p));
  };
  let tapped = null, mouse = null;
  plants.forEach(p => {
    // Only when the mouse itself moves: scrolling the garden under a resting mouse must not dim it
    p.el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      if (mouse && (mouse.x !== e.clientX || mouse.y !== e.clientY)) focus(p);
      mouse = { x: e.clientX, y: e.clientY };
    });
    p.el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') focus(null); });
    p.el.addEventListener('click', e => { if (e.pointerType !== 'mouse') focus(tapped = tapped === p ? null : p); });
  });

  // ---------- Mounting ----------
  // React owns #skills and may rebuild it, so the same element is put back whenever it goes missing.
  function mount() {
    const old = document.querySelector('#skills .skills-container');
    if (!old || root.parentNode === old.closest('#skills')) return;
    document.documentElement.classList.add('gd-on');
    old.closest('#skills').prepend(root);
    layout();
    check();
  }
  mount();
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
  new ResizeObserver(() => { layout(); check(); }).observe(root);
  addEventListener('resize', layout);
  addEventListener('scroll', check, { passive: true });
  document.fonts?.ready.then(() => { laidOut = ''; layout(); check(); });
})();

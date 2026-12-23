// "My journey": a vine grows down the section as you scroll, one milestone at each bend, while the
// lily opens. The text lives in <template id="journey-template"> in index.html, styles in css/journey.css.
(() => {
  const template = document.getElementById('journey-template');
  if (!template) return;

  const NARROW = 1100;           // below this screen width: one column, flower under the text
  // images/lily/000.webp (bud) to 140.webp (open). Fast petal movements have more frames, so each
  // number says how far the bloom is (0 to 1000) at that frame.
  const BLOOM_AT = [
    0, 6, 13, 20, 30, 40, 45, 47, 48, 49, 53, 56, 65, 73, 81, 87, 95, 104, 113, 123, 133, 141, 149, 156, 165,
    174, 179, 189, 196, 202, 213, 218, 223, 230, 236, 242, 247, 254, 255, 256, 257, 257, 260, 267, 273, 280,
    287, 295, 302, 308, 320, 325, 330, 336, 347, 353, 359, 365, 376, 382, 387, 393, 404, 410, 416, 421, 432,
    438, 444, 449, 460, 465, 470, 475, 486, 491, 496, 502, 512, 517, 522, 527, 537, 543, 549, 554, 559, 567,
    571, 576, 580, 589, 593, 597, 601, 609, 613, 617, 620, 628, 631, 635, 639, 646, 649, 656, 666, 672, 682,
    688, 697, 703, 712, 718, 726, 732, 740, 745, 753, 763, 771, 780, 791, 803, 814, 826, 839, 852, 865, 878,
    891, 904, 917, 930, 942, 954, 966, 977, 988, 998, 1000,
  ];
  const FRAMES = BLOOM_AT.length;
  // In-betweens generated to smooth three jumps in the video: fine in motion, too soft to stop on
  const SOFT = new Set([6, 7, 8, 10, 37, 38, 39, 40, 41, 42, 87, 88]);
  const FRAME_SIZE = 720;
  const STEP = 3;                // px between points along the vine
  const TIP = 90;                // the last 90 points taper to the growing tip
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EMBEDDED = window.top !== window.self; // this site inside its own project card
  const SVG = 'http://www.w3.org/2000/svg';

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
  const GREEN = [122, 150, 72], AMBER = [214, 150, 74], RED = [232, 78, 48];
  const vineColor = t => (t < .5 ? mix(GREEN, AMBER, t * 2) : mix(AMBER, RED, t * 2 - 1));

  const root = template.content.firstElementChild.cloneNode(true);
  const $ = (sel, el = root) => el.querySelector(sel);
  const $$ = (sel, el = root) => [...el.querySelectorAll(sel)];
  const intro = $('.jr-intro'), title = $('.jr-title'), stage = $('.jr-stage'), canvas = $('canvas');
  const backSvg = $('.jr-back svg'), frontSvg = $('.jr-front svg');
  const steps = $$('.jr-step'), ctx = canvas.getContext('2d');

  // Headline, word by word
  $('h2', intro).innerHTML = $('h2', intro).textContent.trim().split(/\s+/)
    .map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(' ');
  // "Still blooming", letter by letter
  const end = $('.jr-end');
  end.setAttribute('aria-label', end.textContent.trim());
  end.innerHTML = end.textContent.trim().split(/\s+/)
    .map(w => [...w].map(c => `<span aria-hidden="true"><i>${c}</i></span>`).join('')).join(' <br>');
  const letters = $$('i', end);

  const stars = steps.map(() => {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('viewBox', '-50 -50 100 100');
    s.setAttribute('class', 'jr-star');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = [0, 60, 120].map(a => `<path d="M-9 -46 L9 -46 L4.5 0 L9 46 L-9 46 L-4.5 0Z" transform="rotate(${a})"/>`).join('');
    $('.jr-front').insertBefore(s, steps[0]);
    return s;
  });

  // ---------- Flower frames ----------
  // Compressed files are kept, but only the frames around the current one stay decoded.
  const lily = (() => {
    const blobs = [], bitmaps = new Map(), decoding = new Set();
    let started = false, want = 0;

    async function fetchFrame(n) {
      if (blobs[n]) return;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(`/images/lily/${String(n).padStart(3, '0')}.webp`);
          if (!res.ok) throw new Error(res.status);
          blobs[n] = await res.blob();
          keepNear();
          return;
        } catch (e) { /* once more, then its neighbours cover for it */ }
      }
    }

    // Coarse to fine, so the whole bloom works early and then gets smoother
    async function load() {
      if (started) return;
      started = true;
      // js/rerouter.js replaces navigator.connection with a fake that always asks to save data,
      // so read the browser's own value.
      const own = Object.getOwnPropertyDescriptor(Navigator.prototype, 'connection');
      const connection = own && own.get.call(navigator);
      const saveData = connection && connection.saveData;
      const order = EMBEDDED ? [0] : [0, FRAMES - 1];
      if (!EMBEDDED) for (let gap = 16; gap >= (saveData ? 2 : 1); gap /= 2) {
        for (let n = 0; n < FRAMES; n += gap) if (!order.includes(n)) order.push(n);
      }
      const next = async () => { while (order.length) await fetchFrame(order.shift()); };
      await Promise.all([next(), next(), next(), next(), next(), next()]);
    }

    const below = n => { for (let i = Math.floor(n); i >= 0; i--) if (blobs[i]) return i; return -1; };
    const above = n => { for (let i = Math.ceil(n); i < FRAMES; i++) if (blobs[i]) return i; return -1; };

    function decode(n) {
      if (n < 0 || bitmaps.has(n) || decoding.has(n)) return;
      decoding.add(n);
      createImageBitmap(blobs[n]).then(bmp => {
        bitmaps.set(n, bmp);
        requestDraw();
      }).catch(() => { blobs[n] = undefined; }).finally(() => decoding.delete(n));
    }

    function keepNear() {
      for (let n = Math.max(0, Math.floor(want) - 6); n <= Math.min(FRAMES - 1, Math.ceil(want) + 8); n++) if (blobs[n]) decode(n);
      decode(below(want)); decode(above(want));
      if (bitmaps.size > 34) {
        for (const [n, bmp] of bitmaps) if (Math.abs(n - want) > 14 && n !== below(want) && n !== above(want)) { bmp.close(); bitmaps.delete(n); }
      }
    }

    // Neighbouring frames get a short blend. Frames further apart (still loading, or data saver)
    // switch at once, because blending them would show every petal twice.
    const blend = (t, gap) => (gap === 1 ? smooth(.3, .7, t) : Math.round(t));

    // The two decoded frames around position n, and how far between them it is
    function at(n) {
      want = n;
      keepNear();
      let a = -1, b = -1;
      for (const k of bitmaps.keys()) {
        if (k <= n && k > a) a = k;
        if (k >= n && (b < 0 || k < b)) b = k;
      }
      if (a < 0) a = b;
      if (b < 0) b = a;
      return a < 0 ? null : { a, b, imgA: bitmaps.get(a), imgB: bitmaps.get(b), t: b > a ? blend((n - a) / (b - a), b - a) : 0 };
    }
    return { load, at };
  })();

  // ---------- Layout ----------
  let L = null; // everything measured for the current screen size

  function layout() {
    const width = root.clientWidth, vh = stage.clientHeight;
    if (!width || !vh) return false;
    const narrow = innerWidth < NARROW;
    const cx = width / 2;
    const bend = narrow ? cx - 26 : clamp(width * .22, 0, 460);
    const xl = cx - bend, xr = cx + bend;
    const textWidth = narrow ? Math.min(width - 102, 420) : Math.min(322, xl - 70);
    const gap = narrow ? 600 : 560;
    const css = (k, v) => root.style.setProperty(k, v);
    css('--jr-tw', `${textWidth}px`);
    css('--jr-step-font', `${narrow ? Math.min(36, textWidth * .132) : Math.min(43, textWidth * .1335)}px`);
    css('--jr-end-font', `${narrow ? Math.min(width * .171, 150) : Math.min(width * .113, 250)}px`);

    // "My journey" sits under the intro, however many lines the headline takes
    const introEnd = intro.offsetTop + intro.offsetHeight;
    const titleTop = narrow ? Math.max(736, introEnd + 90) : Math.max(578, introEnd + 90);
    css('--jr-title', `${titleTop}px`);
    const start = narrow ? [26, titleTop + 64 + title.offsetHeight - 40] : [34, titleTop + 112];
    const y0 = start[1] + (narrow ? 330 : 390);
    const count = steps.length;
    const stepY = i => y0 + i * gap;
    const isLeft = i => (i % 2 === 0) === narrow; // wide screens start on the right, narrow ones on the left
    const stepX = i => (isLeft(i) ? xl : xr);

    const travel = stepY(count - 1) + 330;     // scroll distance until the flower takes over
    const hold = REDUCED ? 0 : 900;            // extra scroll for the final bloom
    css('--jr-world', `${travel + vh}px`);
    css('--jr-stick', `${-travel}px`);
    css('--jr-h', `${travel + vh + hold}px`);

    const flower = narrow ? Math.min(width * 1.07, vh * .49, 620) : Math.min(vh * .74, width * .43);
    const flowerEnd = narrow ? flower * 1.03 : Math.min(vh * .95, width * .55);

    // On small phones the bud starts lower, clear of the intro text, and rises as you scroll
    const lower = narrow ? Math.max(0, introEnd + 28 - (vh - flower)) : 0;

    steps.forEach((el, i) => {
      const x = narrow ? (isLeft(i) ? xl + 38 : xr - 38 - textWidth) : (isLeft(i) ? xl - 50 - textWidth : xr + 50);
      el.style.left = `${x}px`;
      el.style.top = `${stepY(i) - (narrow ? 18 : 24)}px`;
      stars[i].style.left = `${stepX(i)}px`;
      stars[i].style.top = `${stepY(i)}px`;
    });

    // Vine: one Bezier curve per bend
    const curves = [];
    let p = start;
    const to = (c1, c2, q) => { curves.push([p, c1, c2, q]); p = q; };
    {
      const q = [stepX(0), stepY(0)], d = q[1] - p[1];
      if (narrow) to([p[0] + Math.min(900, width * 1.12), p[1] + d * .2], [q[0], q[1] - d * .62], q);
      else to([p[0] + width * .307, p[1] + 8], [q[0], q[1] - d * .75], q);
    }
    const k = narrow ? .92 : .66;
    for (let i = 1; i < count; i++) {
      const q = [stepX(i), stepY(i)], d = q[1] - p[1];
      to([p[0], p[1] + d * k], [q[0], q[1] - d * k], q);
    }
    { // last sweep: around the flower and down into its stem
      const left = isLeft(count - 1);
      const q = [cx + (left ? 1 : -1) * (narrow ? cx * .626 : bend * 1.2), travel + vh * .62], d = q[1] - p[1];
      const foot = [cx + .145 * flowerEnd, travel + vh + 6];
      to([p[0], p[1] + d * .6], [q[0], q[1] - d * .35], q);
      to([q[0], q[1] + vh * .3], [foot[0] + (left ? 1 : -1) * (narrow ? 40 : 150), foot[1] - 20], foot);
    }

    // Evenly spaced points along the whole vine
    const raw = [], owner = [];
    curves.forEach(([a, b, c, d], n) => {
      for (let i = 0; i < 400; i++) {
        const t = i / 400, u = 1 - t;
        raw.push([0, 1].map(j => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * d[j]));
        owner.push(n);
      }
    });
    const dist = [0];
    for (let i = 1; i < raw.length; i++) dist.push(dist[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const pts = [], seg = [];
    for (let s = 0, j = 0; s < dist[dist.length - 1]; s += STEP) {
      while (dist[j + 1] < s) j++;
      const f = (s - dist[j]) / (dist[j + 1] - dist[j] || 1);
      pts.push([lerp(raw[j][0], raw[j + 1][0], f), lerp(raw[j][1], raw[j + 1][1], f)]);
      seg.push(owner[j]);
    }

    // How far the vine has grown when its tip should be at height y; softened so it glides round bends
    const reach = [];
    for (let y = 0, j = 0; y <= travel + vh * 1.1; y += 4) {
      while (j < pts.length - 1 && pts[j][1] < y) j++;
      reach.push(j);
    }
    const kernel = Array.from({ length: 49 }, (_, i) => Math.exp(-((i - 24) ** 2) / 162));
    const total = kernel.reduce((a, b) => a + b);
    const tipAt = reach.map((_, i) => kernel.reduce((a, w, n) => a + w * reach[clamp(i + n - 24, 0, reach.length - 1)], 0) / total);

    L = { width, vh, narrow, cx, travel, hold, flower, flowerEnd, lower, start, stepY, pts, seg, tipAt, base: narrow ? 3.2 : 4.4,
      nodes: steps.map((_, i) => pts.findIndex(q => q[1] >= stepY(i))) };
    buildVine(curves.length);
    sizeCanvas();
    return true;
  }

  function sizeCanvas() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = L.width, h = Math.ceil(Math.max(L.flower, L.flowerEnd));
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    L.canvasH = h;
    lastFlower = '';
  }

  // ---------- Vine ----------
  let parts = [], leaves = [], tips = [], road = null;
  const pathOf = list => 'M' + list.map(q => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L');
  function add(svg, tag, attrs) {
    const el = document.createElementNS(SVG, tag);
    for (const name in attrs) el.setAttribute(name, attrs[name]);
    svg.appendChild(el);
    return el;
  }

  function buildVine(count) {
    const { pts, seg, narrow, cx, base, start, travel, vh, nodes } = L;
    const stops = [0, .25, .5, .75, 1].map(t => `<stop offset="${t}" stop-color="rgb(${vineColor(t)})"/>`).join('');
    const defs = id => `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${start[1]}" y2="${travel + vh}">${stops}</linearGradient>
      <linearGradient id="${id}-shade" gradientUnits="userSpaceOnUse" x1="${cx - 300}" x2="${cx + 300}" y1="0" y2="0"><stop offset="0" stop-color="#020407" stop-opacity="0"/><stop offset=".2" stop-color="#020407" stop-opacity=".45"/><stop offset=".8" stop-color="#020407" stop-opacity=".45"/><stop offset="1" stop-color="#020407" stop-opacity="0"/></linearGradient></defs>`;
    backSvg.innerHTML = defs('jr-vine-a');
    frontSvg.innerHTML = defs('jr-vine-b');

    // On wide screens every second sweep passes in front of the flower
    const inFront = n => !narrow && n >= 2 && n < steps.length && n % 2 === 0;
    road = add(backSvg, 'path', { d: pathOf(pts.filter((_, i) => i % 3 === 0)), stroke: '#d9d9c8', 'stroke-width': 1.8, 'stroke-dasharray': '.1 9', opacity: .34 });
    parts = [];
    for (let n = 0; n < count; n++) {
      const from = seg.indexOf(n), last = seg.lastIndexOf(n);
      const points = pts.slice(from, Math.min(pts.length, last + 2));
      const front = inFront(n), svg = front ? frontSvg : backSvg, d = pathOf(points);
      const paths = [];
      if (front) paths.push(add(svg, 'path', { d, stroke: 'url(#jr-vine-b-shade)', 'stroke-width': base * 2.1, transform: 'translate(1 4)', 'stroke-linecap': 'butt' }));
      paths.push(add(svg, 'path', { d, stroke: `url(#jr-vine-${front ? 'b' : 'a'})`, 'stroke-width': base }));
      parts.push({ from, length: points.length - 1, front, paths, key: '' });
    }
    tips = [backSvg, frontSvg].map((svg, i) => add(svg, 'path', { fill: `url(#jr-vine-${i ? 'b' : 'a'})` }));

    leaves = [];
    const gap = narrow ? 62 : 70;
    for (let i = 40, n = 0; i < pts.length - 90; i += gap + ((n * 37) % 23), n++) {
      if (nodes.some(at => Math.abs(at - i) < 16)) continue;
      const z = (narrow ? 17 : 25) + ((n * 53) % 12), side = n % 2 ? 1 : -1;
      const a = pts[i], b = pts[Math.min(pts.length - 1, i + 3)], rgb = vineColor(clamp((a[1] - start[1]) / (travel + vh - start[1])));
      const g = add(inFront(seg[i]) ? frontSvg : backSvg, 'g', { stroke: `rgb(${rgb})`, 'stroke-width': 1.3, visibility: 'hidden' });
      const f = v => (v * z).toFixed(1);
      add(g, 'path', { fill: `rgb(${mix([2, 4, 7], rgb, .28)})`, d: `M0 0C${f(.35)} ${f(-.42)} ${f(.8)} ${f(-.3)} ${f(1.25)} 0C${f(.8)} ${f(.3)} ${f(.35)} ${f(.36)} 0 0` });
      add(g, 'path', { 'stroke-width': .8, d: `M0 0H${f(1.05)}` + [.35, .6, .82].map(v => `M${f(v)} 0L${f(v + .17)} ${f(-.17)}M${f(v)} 0L${f(v + .17)} ${f(.16)}`).join('') });
      leaves.push({ i, g, side, x: a[0].toFixed(1), y: a[1].toFixed(1), angle: Math.atan2(b[1] - a[1], b[0] - a[0]), key: -1 });
    }
  }

  function drawVine(tip, tail) {
    const bodyEnd = Math.max(0, tip - TIP);
    for (const part of parts) {
      const a = clamp(tail - part.from, 0, part.length), b = clamp(bodyEnd - part.from, 0, part.length);
      const key = b > a ? `${a.toFixed(1)}|${b.toFixed(1)}` : 'none';
      if (key === part.key) continue;
      part.key = key;
      for (const path of part.paths) {
        if (b <= a) { path.setAttribute('visibility', 'hidden'); continue; }
        path.setAttribute('visibility', 'visible');
        path.setAttribute('stroke-dasharray', a > 0 ? `0 ${a * STEP} ${(b - a) * STEP} 99999` : `${b * STEP} 99999`);
      }
    }
    // Growing tip: a thin tapered shape after the body
    const { pts, seg, base } = L;
    const shapes = [[], []];
    const from = Math.max(0, Math.floor(bodyEnd), Math.ceil(tail)), to = Math.min(pts.length - 1, Math.ceil(tip));
    for (let i = from; i <= to; i++) {
      const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      const dx = q[0] - o[0], dy = q[1] - o[1], m = Math.hypot(dx, dy) || 1;
      const half = base / 2 * Math.pow(clamp((tip - i) / TIP), .6);
      const layer = parts[seg[i]].front ? 1 : 0, run = shapes[layer];
      const other = shapes[1 - layer];
      const point = [p[0] - dy / m * half, p[1] + dx / m * half, p[0] + dy / m * half, p[1] - dx / m * half];
      if (!run.length && other.length) other.push(point); // meet at the change of layer
      run.push(point);
    }
    tips.forEach((path, n) => {
      const run = shapes[n];
      path.setAttribute('d', run.length < 2 ? '' : pathOf([...run.map(r => [r[0], r[1]]), ...run.map(r => [r[2], r[3]]).reverse()]) + 'Z');
    });
    for (const leaf of leaves) {
      const grow = smooth(0, 70, tip - leaf.i - 14) * (tail > 0 ? smooth(0, 40, leaf.i - tail) : 1);
      const key = Math.round(grow * 200);
      if (key === leaf.key) continue;
      leaf.key = key;
      leaf.g.setAttribute('visibility', key ? 'visible' : 'hidden');
      if (key) leaf.g.setAttribute('transform', `translate(${leaf.x} ${leaf.y}) rotate(${((leaf.angle + leaf.side * lerp(.15, .85, grow)) * 180 / Math.PI).toFixed(1)}) scale(${grow.toFixed(3)})`);
    }
  }

  // ---------- Flower ----------
  let lastFlower = '';
  function frameAt(bloom) {
    const b = bloom * 1000;
    let n = 0;
    while (n < FRAMES - 2 && BLOOM_AT[n + 1] <= b) n++;
    return n + clamp((b - BLOOM_AT[n]) / (BLOOM_AT[n + 1] - BLOOM_AT[n] || 1));
  }
  function restAt(n) {
    const near = Math.round(n);
    for (let d = 0; ; d++) {
      if (near - d >= 0 && !SOFT.has(near - d)) return near - d;
      if (near + d < FRAMES && !SOFT.has(near + d)) return near + d;
    }
  }
  function drawFlower(bloom, x, size, lower) {
    const n = frameAt(bloom);
    const f = lily.at(settle ? lerp(n, restAt(n), settle) : n);
    if (!f) return;
    const key = `${f.a}|${f.b}|${f.t.toFixed(2)}|${x.toFixed(1)}|${size.toFixed(1)}|${lower.toFixed(1)}`;
    if (key === lastFlower) return;
    lastFlower = key;
    const left = x - size / 2, top = L.canvasH - size + lower;
    ctx.clearRect(0, 0, L.width, L.canvasH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - f.t;
    ctx.drawImage(f.imgA, 0, 0, FRAME_SIZE, FRAME_SIZE, left, top, size, size);
    if (f.t > 0) {
      ctx.globalCompositeOperation = 'lighter'; // a true cross-fade, without a dip in the middle
      ctx.globalAlpha = f.t;
      ctx.drawImage(f.imgB, 0, 0, FRAME_SIZE, FRAME_SIZE, left, top, size, size);
    }
  }

  // ---------- Every scroll step ----------
  // When scrolling pauses between two flower frames, ease onto the nearest sharp one.
  let settle = 0, settleTimer = 0;
  function onScroll() {
    settle = 0;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(function ease() {
      settle = Math.min(1, settle + .08);
      requestDraw();
      if (settle < 1) settleTimer = setTimeout(ease, 16);
    }, 140);
    requestDraw();
  }

  let queued = false;
  function requestDraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  }

  function draw() {
    if (!L || !root.isConnected) return;
    const { vh, narrow, travel, hold, cx, width, tipAt, pts, stepY } = L;
    const box = root.getBoundingClientRect();
    if (box.top < vh * 2.5 && box.bottom > -vh * 1.5) lily.load();
    if (box.top > vh * 1.2 || box.bottom < -vh * .2) return;

    const raw = -box.top, at = clamp(raw, 0, travel + hold);
    const ending = hold ? clamp((at - travel) / hold) : smooth(travel - 160, travel, at);

    // The tip is always at the same height on screen, and runs ahead at the end to reach the stem
    const ahead = lerp(narrow ? .42 : .6, 1.02, smooth(travel - 420, travel + 120, at));
    const tipY = (raw < 0 ? 0 : Math.min(at, travel) + vh * ahead) + (raw < 0 ? vh * ahead * smooth(-vh * .35, 0, raw) : 0);
    const f = clamp(tipY / 4, 0, tipAt.length - 2), n = Math.floor(f);
    const tip = REDUCED ? pts.length - 1 : Math.min(pts.length - 1, lerp(tipAt[n], tipAt[n + 1], f - n));
    const tail = hold ? smooth(.12, .62, ending) * (pts.length - 1) : 0;
    drawVine(tip, tail);
    road.setAttribute('opacity', (.34 * (1 - smooth(0, .12, hold ? ending : 0))).toFixed(3));

    const bloom = REDUCED ? 1 : Math.pow(clamp((at - vh * .25) / (travel + hold * .55 - vh * .25)), narrow ? 1.25 : 1.09);
    const size = lerp(L.flower, L.flowerEnd, smooth(travel - 300, travel + Math.max(1, hold * .6), at));
    drawFlower(bloom, lerp(narrow ? cx : cx + width * .125, cx, smooth(40, vh * .75, at)), size, L.lower * (1 - smooth(0, L.lower * 2.2 + 1, at)));

    steps.forEach((el, i) => {
      const past = REDUCED ? 999 : tipY - stepY(i), y = stepY(i) - raw;
      const enter = smooth(-24, 80, past);
      let alpha = enter * smooth(-170, -20, y + (narrow ? 80 : 60));
      if (narrow) alpha *= 1 - smooth(vh * .5, vh * .6, y + (el.querySelector('img') ? 90 : 20)); // clear of the flower
      el.style.opacity = alpha.toFixed(3);
      el.style.transform = enter < 1 ? `translateY(${((1 - enter) * 26).toFixed(1)}px)` : 'none';
      el.classList.toggle('is-on', alpha > .5);
      const shot = el.querySelector('img');
      if (shot) shot.style.clipPath = `inset(0 0 ${((1 - smooth(0, 125, past)) * 100).toFixed(1)}% 0 round 10px)`;
      stars[i].style.transform = `scale(${smooth(-20, 40, past).toFixed(3)}) rotate(${REDUCED ? 0 : ((at - stepY(i)) * .12).toFixed(1)}deg)`;
      if (narrow) stars[i].style.opacity = (1 - smooth(vh * .52, vh * .62, y)).toFixed(3);
      else stars[i].style.opacity = 1;
    });
    title.style.opacity = narrow ? (1 - smooth(vh * .5, vh * .62, L.start[1] - raw)).toFixed(3) : 1;

    letters.forEach((el, i) => {
      if (REDUCED) { el.style.transform = 'none'; el.style.opacity = ending; return; }
      const t = 1 - Math.pow(1 - clamp((ending - .34 - i * .018) / .22), 4);
      el.style.transform = `translateY(${((1 - t) * 108).toFixed(1)}%)`;
    });
  }

  // ---------- Links from a milestone to its project card ----------
  // On window, in the capture phase: the site's own "#projects" link handler sits on document.
  addEventListener('click', e => {
    const link = e.target.closest && e.target.closest('#journey a[data-project]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const shot = document.querySelector(`.project-card img.live-shot[data-site="${link.dataset.project}"]`);
    const card = shot && shot.closest('.project-card');
    if (!card) return;
    e.preventDefault();
    e.stopPropagation();
    if (window.lenis && typeof window.lenis.scrollTo === 'function') window.lenis.scrollTo(card, { offset: -130, duration: 1.4 });
    else card.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
  }, true);

  // ---------- Mounting ----------
  // React owns #about and may rebuild it, so the same element is put back whenever it goes missing.
  let measured = '';
  function mount() {
    const about = document.getElementById('about');
    if (!about || root.parentNode === about) return;
    about.appendChild(root);
    document.documentElement.classList.add('jr-on');
    measure();
  }
  function measure(force) {
    const size = `${root.clientWidth}x${stage.clientHeight}`;
    if (!force && size === measured) { requestDraw(); return; }
    if (layout()) { measured = size; requestDraw(); }
  }

  mount();
  new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => measure());
  addEventListener('load', () => measure());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => measure(true));
  new IntersectionObserver((entries, io) => entries.forEach(en => {
    if (en.isIntersecting) { intro.classList.add('is-in'); io.disconnect(); }
  }), { threshold: .3 }).observe(intro);
})();

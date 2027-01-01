/*
  <latent-pixel>: hover a patch of video and see the same patch in the VAE latent.

    <latent-pixel></latent-pixel>
    <script src="assets/latent-pixel/latent-pixel.js"></script>

  Optional attributes
    clip    soccerball (default) | breakdance-flare | car-turn | rollerblade | flamingo | motorbike
    vae     h3 (default) | wan21 | wan22

  No dependencies, no build step. Styles live in a shadow root and use the page's colors
  (--t1, --a, ...). The caption and the sources are in the page, so they can be edited there.
  Data files are loaded from data/ next to this script, and only when the figure is close to
  the viewport.
*/
(() => {
  if (customElements.get("latent-pixel")) return;

  const here = document.currentScript?.src ?? "";
  const DATA = new URL("data/", /^(https?|file):/.test(here) ? here : document.baseURI).href;   // data/ sits next to this script
  const CLIPS = {
    soccerball: "Soccer ball", "breakdance-flare": "Breakdance", "car-turn": "Car",
    rollerblade: "Rollerblader", flamingo: "Flamingo", motorbike: "Motorbike",
  };
  const VAES = { h3: "VDN-H3", wan21: "Wan2.1", wan22: "Wan2.2 / MAGI-2" };   // VDN-H3 uses the MiniMax-H3 VAE
  const VIEWS = { heat: "Heat map", top: "Top 10%" };

  const ROWS = 30, COLS = 52, N = ROWS * COLS;   // one patch is 16x16 px of the 480x832 encoder input
  const W = 624, H = 360, Q = W / COLS;          // one frame in the sprite sheet; one patch is Q px there
  const FIRST = 5, LAST = 32, START = 15;        // frames on the slider, counted from 0
  const HOT = [255, 149, 46];                    // the orange of the edit walkthroughs

  const CSS = `
:host { all: initial; display: block; width: 100%; container-type: inline-size; color-scheme: light;
  font-family: inherit; font-size: 13px; line-height: 1.4; color: var(--ink); -webkit-text-size-adjust: 100%;
  --ink: var(--t1, #1d1d1f); --soft: var(--t2, #515154); --faint: var(--t3, #6e6e73); --plane: var(--s1, #f5f5f7);
  --accent: var(--a, #bf5700); --accent-dark: var(--a2, #a34a00); --tint: var(--aw, #fbf2eb); --hot: rgb(${HOT}) }
:host([hidden]) { display: none }
* { box-sizing: border-box; min-width: 0 }
p, figure { margin: 0 }
canvas { display: block; width: 100% }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }
.touch { display: none }
@media (hover: none) { .fine { display: none } .touch { display: inline } }

button { font: inherit; border: 0; padding: 0; background: none; color: var(--soft); cursor: pointer }
.bar, .tool { display: grid; grid-template-columns: minmax(0, 2.1fr) minmax(250px, 1fr); gap: 0 24px; align-items: start }
.bar { margin-bottom: 14px }
.set { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 3px }
.set > span { grid-column: 1 / -1; margin-bottom: 2px; color: var(--faint) }
.set button { min-height: 38px; padding: 4px 2px; font-weight: 500; line-height: 1.15; background: var(--plane); border-radius: 5px }
.set button:hover { color: var(--accent-dark); background: var(--tint) }
.set button[aria-pressed=true] { background: var(--accent); color: #fff; font-weight: 600 }
#clip { --n: 6 }
#vae { --n: 3 }

.quad { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 8px; border-radius: 8px; touch-action: pan-y pinch-zoom }
figcaption { margin-bottom: 5px; font-weight: 500; color: var(--soft) }
.pane { position: relative }
.quad canvas { aspect-ratio: ${W} / ${H}; border-radius: 8px; background: var(--ink); cursor: crosshair }

#ghost { position: absolute; left: 0; top: 0; z-index: 1; pointer-events: none; transition: opacity .25s }
#ghost.gone { opacity: 0 }
#ghost svg { position: absolute; left: -3px; top: -2px; width: 26px; height: 26px }
#ghost i { display: none; position: absolute; left: -19px; top: -19px; width: 38px; height: 38px; border: 3px solid #fff; border-radius: 50%; background: #ffffff55 }
#ghost b { position: absolute; left: 21px; top: 18px; white-space: nowrap; padding: 3px 9px; border-radius: 4px; background: var(--accent); color: #fff; font-weight: 600 }
#ghost.left b { left: auto; right: 10px }
#ghost.up b { top: auto; bottom: 22px }
@media (hover: none) { #ghost svg { display: none } #ghost i { display: block } }

.time { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 6px 11px; align-items: center; margin-top: 9px }
#play { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--accent); color: #fff }
#play:hover { background: var(--accent-dark) }
#play svg { width: 17px; height: 17px; fill: currentColor }
input { width: 100%; height: 32px; margin: 0; accent-color: var(--accent); cursor: ew-resize }
.now { width: 158px; text-align: right; font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap }
#load:not(:empty) + #when { display: none }
.under { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 20px }
#view { --n: 2; width: 172px }
#view button { min-height: 30px }
.key { display: flex; gap: 8px; align-items: center; color: var(--soft) }
.key i { width: 96px; height: 8px; border-radius: 4px; background: linear-gradient(90deg, #2a2a28, var(--hot)) }

.pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 16px; margin-bottom: 16px; font-weight: 500; color: var(--soft) }
.crops { display: grid; grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1fr); gap: 3px; align-items: center; text-align: center; margin: 5px 0 6px }
.crops canvas { aspect-ratio: 1; border-radius: 4px; background: var(--ink) }
.value { font-weight: 400; color: var(--faint); font-variant-numeric: tabular-nums }
.value strong { font-size: 18px; font-weight: 600; color: var(--ink) }
.value span { display: block }
.r { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 11px; align-items: center; margin-bottom: 10px; line-height: 1.35; color: var(--soft) }
.r strong { font-size: 34px; line-height: 1; font-weight: 600; letter-spacing: -.5px; color: var(--ink); font-variant-numeric: tabular-nums }
#dots { height: 208px; cursor: crosshair }
#more { margin-top: 6px; min-height: 4.5em; font-size: 12.5px; line-height: 1.5; color: var(--faint) }   /* three lines, so the page never moves while the clip plays */

@container (max-width: 800px) {
  .set button, .pair { font-size: 12px }
}
@container (max-width: 680px) {
  .set button, .pair { font-size: inherit }
  #more { min-height: 3em }
  .bar, .tool { grid-template-columns: minmax(0, 1fr); gap: 14px 0 }
  .bar { gap: 8px 0 }
}
@container (max-width: 520px) {
  #clip { --n: 3 }
  .quad { gap: 10px 5px }
  .quad canvas { border-radius: 6px }
}
`;

  const ARROW = `<path d="M5 3l14.5 11.2-6.6.9 3.8 7-3 1.6-3.8-7L5 21.3z" fill="#141413" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`;
  const HTML = `<style>${CSS}</style>
<div class="bar">
  <div class="set" id="clip" role="group" aria-label="Clip"><span>Clip</span></div>
  <div class="set" id="vae" role="group" aria-label="Video VAE"><span>VAE</span></div>
</div>
<div class="tool">
  <div>
    <div class="quad" id="quad" tabindex="0" role="group" aria-label="Four linked panels. Use the arrow keys to move the selected patch.">
      <figure><figcaption>Video</figcaption><div class="pane"><canvas id="video" width="${W}" height="${H}"></canvas>
        <div id="ghost" class="gone" aria-hidden="true"><svg viewBox="0 0 24 24">${ARROW}</svg><i></i><b><span class="fine">Hover</span><span class="touch">Tap</span> any patch</b></div></div></figure>
      <figure><figcaption>Latent (PCA colors)</figcaption><canvas id="latent" width="${W}" height="${H}"></canvas></figure>
      <figure><figcaption>Pixel change</figcaption><canvas id="dpixel" width="${W}" height="${H}"></canvas></figure>
      <figure><figcaption>Latent change</figcaption><canvas id="dlatent" width="${W}" height="${H}"></canvas></figure>
    </div>
    <div class="time">
      <button id="play"></button>
      <input id="t" type="range" min="${FIRST}" max="${LAST}" step="1" aria-label="Video frame">
      <div class="now"><span id="load" role="status"></span><span id="when"></span></div>
      <div class="under"><div class="set" id="view" role="group" aria-label="Change maps"></div><span class="key">Small change<i></i>Large</span></div>
    </div>
  </div>
  <aside>
    <div class="pair">
      <div>Pixels in this patch
        <div class="crops"><canvas id="p0" width="168" height="168"></canvas>→<canvas id="p1" width="168" height="168"></canvas></div>
        <div class="value"><strong id="pv"></strong> / 255<span id="pq"></span></div></div>
      <div>Latent in this patch
        <div class="crops"><canvas id="l0" width="168" height="168"></canvas>→<canvas id="l1" width="168" height="168"></canvas></div>
        <div class="value"><strong id="lv"></strong> SD<span id="lq"></span></div></div>
    </div>
    <div class="r"><strong id="r">–</strong><span>correlation (r) between pixel and latent change over the 1,560 patches in view</span></div>
    <canvas id="dots" role="img" aria-label="Scatter plot. Each dot is one patch: pixel change across, latent change up."></canvas>
    <p id="more"></p>
  </aside>
</div>`;

  /* ---------- numbers ---------- */
  const quantile = (a, q) => { const s = Float32Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  function pearson(x, y) {
    const n = x.length; let a = 0, b = 0, c = 0, d = 0, e = 0;
    for (let i = 0; i < n; i++) { a += x[i]; b += y[i]; c += x[i] * x[i]; d += y[i] * y[i]; e += x[i] * y[i]; }
    return (n * e - a * b) / Math.sqrt((n * c - a * a) * (n * d - b * b));
  }
  const top10 = a => { const q = quantile(a, .9); return a.map(v => v > q); };
  const percentile = (a, v) => {
    const n = Math.floor(100 * a.filter(x => x < v).length / N), teen = n > 10 && n < 14;
    return n + (teen ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th") + " percentile";
  };

  /* ---------- data ---------- */
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const script = src => new Promise((ok, no) => document.head.append(Object.assign(document.createElement("script"), { src, onload: ok, onerror: no })));
  async function download(url, onBytes) {
    if (location.protocol === "file:") return image(url);      // opened from disk: fetch is not allowed there
    const res = await fetch(url); if (!res.ok) throw Error(`${url}: ${res.status}`);
    const parts = [], reader = res.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); onBytes(value.length); }
    return image(URL.createObjectURL(new Blob(parts)));
  }
  const cache = {};
  async function load(clip, onBytes) {
    if (cache[clip]) return cache[clip];
    const [, video, ...sprites] = await Promise.all([script(`${DATA}${clip}.js`), download(`${DATA}${clip}.webp`, onBytes),
      ...Object.keys(VAES).map(v => download(`${DATA}${clip}-${v}.png`, onBytes))]);
    const out = { video, vae: {} };
    Object.keys(VAES).forEach((v, i) => {
      const steps = window.LATENT_PIXEL[clip].filter(s => s.vae === v)
        .map(s => ({ ...s, pixel: s.pixel.map(x => x / 10), latent: s.latent.map(x => x / 1000) }));
      // Steps that touch a single-frame latent (the start of a MiniMax-H3 segment) can be viewed but are left out of clip statistics.
      const full = steps.filter(s => s.cur[0] < s.cur[1] && s.prev[0] < s.prev[1]);
      const p = full.flatMap(s => s.pixel), l = full.flatMap(s => s.latent), scale = a => ({ lo: quantile(a, .1), hi: quantile(a, .99), max: quantile(a, .998) });
      out.vae[v] = { sprite: sprites[i], steps, r: pearson(p, l), pixel: scale(p), latent: scale(l) };
    });
    return cache[clip] = out;
  }

  /* ---------- one figure ---------- */
  function mount(host) {
    const root = host.attachShadow({ mode: "open" }); root.innerHTML = HTML;
    const $ = id => root.getElementById(id), ctx = id => $(id).getContext("2d");
    const start = (name, map) => host.getAttribute(name) in map ? host.getAttribute(name) : Object.keys(map)[0];
    const state = { clip: start("clip", CLIPS), vae: start("vae", VAES), view: "heat", t: START, patch: -1 };
    const PANELS = ["video", "latent", "dpixel", "dlatent"], g = Object.fromEntries([...PANELS, "p0", "p1", "l0", "l1"].map(id => [id, ctx(id)]));
    const tiny = Object.assign(document.createElement("canvas"), { width: COLS, height: ROWS }), tinyCtx = tiny.getContext("2d");
    let data = null, points = [];
    const vae = () => data.vae[state.vae];
    const step = () => vae().steps.find(s => s.cur[0] <= state.t && state.t <= s.cur[1]);

    /* painting: (x, y, w, h) is a region of the frame, drawn to (0, 0, dw, dh) */
    function paintVideo(c, t, x = 0, y = 0, w = W, h = H, dw = W, dh = H) {
      c.imageSmoothingEnabled = true; c.drawImage(data.video, t % 6 * W + x, Math.floor(t / 6) * H + y, w, h, 0, 0, dw, dh);
    }
    function paintLatent(c, k, x = 0, y = 0, w = W, h = H, dw = W, dh = H) {
      const s = vae().sprite, n = s.height / H; c.imageSmoothingEnabled = false;
      c.drawImage(s, k * W * n + x * n, y * n, w * n, h * n, 0, 0, dw, dh);
    }
    function paintChange(c, values, { lo, hi }) {
      c.globalCompositeOperation = "saturation"; c.fillStyle = "#000"; c.fillRect(0, 0, W, H);          // grey
      c.globalCompositeOperation = "multiply"; c.fillStyle = "#6a6a6a"; c.fillRect(0, 0, W, H);          // darker
      c.globalCompositeOperation = "source-over";
      const px = tinyCtx.createImageData(COLS, ROWS), hot = state.view === "top" ? top10(values) : null;
      values.forEach((v, i) => px.data.set([...HOT, hot ? (hot[i] ? 235 : 0) : 245 * Math.max(0, Math.min(1, (v - lo) / (hi - lo)))], i * 4));
      tinyCtx.putImageData(px, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(tiny, 0, 0, W, H);
    }
    function box(c, x, y, s) {
      c.lineWidth = 5; c.strokeStyle = "#000"; c.strokeRect(x, y, s, s); c.lineWidth = 2.5; c.strokeStyle = "#fff"; c.strokeRect(x, y, s, s);
    }
    function paintMark(c, patch) {
      const x = patch % COLS * Q, y = Math.floor(patch / COLS) * Q; c.fillStyle = "rgba(255,255,255,.4)";
      c.fillRect(0, y + Q / 2 - .5, W, 1); c.fillRect(x + Q / 2 - .5, 0, 1, H); box(c, x - 4, y - 4, Q + 8);
    }
    function paintCrop(c, paint, patch) {                                                                // 7x7 patches around the selected one
      const s = 7 * Q, z = 168 / s, x = patch % COLS * Q - 3 * Q, y = Math.floor(patch / COLS) * Q - 3 * Q;
      const cx = Math.max(0, x), cy = Math.max(0, y), w = Math.min(W, x + s) - cx, h = Math.min(H, y + s) - cy;
      c.fillStyle = "#111"; c.fillRect(0, 0, 168, 168);
      c.save(); c.translate((cx - x) * z, (cy - y) * z); paint(c, cx, cy, w, h, w * z, h * z); c.restore(); box(c, 72, 72, 24);
    }

    function draw() {
      if (!data) return;
      const v = vae(), s = step(), p = state.patch;
      paintVideo(g.video, state.t); paintLatent(g.latent, s.k);
      paintVideo(g.dpixel, state.t); paintChange(g.dpixel, s.pixel, v.pixel);
      paintLatent(g.dlatent, s.k); paintChange(g.dlatent, s.latent, v.latent);
      if (p >= 0) {
        for (const id of PANELS) paintMark(g[id], p);
        const before = Math.min(s.prev[0] + state.t - s.cur[0], s.prev[1]);
        paintCrop(g.p0, (c, ...a) => paintVideo(c, before, ...a), p); paintCrop(g.p1, (c, ...a) => paintVideo(c, state.t, ...a), p);
        paintCrop(g.l0, (c, ...a) => paintLatent(c, s.k - 1, ...a), p); paintCrop(g.l1, (c, ...a) => paintLatent(c, s.k, ...a), p);
        $("pv").textContent = s.pixel[p].toFixed(1); $("pq").textContent = percentile(s.pixel, s.pixel[p]);
        $("lv").textContent = s.latent[p].toFixed(2); $("lq").textContent = percentile(s.latent, s.latent[p]);
      }
      const frames = ([a, b]) => a === b ? `${a + 1}` : `${a + 1}–${b + 1}`, edge = s.cur[0] === s.cur[1] || s.prev[0] === s.prev[1];
      $("t").value = state.t; $("t").setAttribute("aria-valuetext", `Frame ${state.t + 1}`);
      $("when").textContent = `Frame${s.cur[0] === s.cur[1] ? "" : "s"} ${frames(s.cur)} vs ${frames(s.prev)}`;
      $("r").textContent = pearson(s.pixel, s.latent).toFixed(2);
      const a = top10(s.pixel), b = top10(s.latent), both = Math.round(100 * a.filter((x, i) => x && b[i]).length / a.filter(Boolean).length);
      $("more").textContent = `Over the whole clip, r = ${v.r.toFixed(2)}. ` + (edge ? "VDN-H3 encodes every 17 frames separately; this step is at a segment boundary." : state.view === "top" ? `The two top-10% sets share ${both}% of their patches.` : "Each dot is one patch; pick one to find it in the video.");
      drawDots(s, v);
    }

    function drawDots(s, v) {
      const el = $("dots"), w = el.clientWidth, h = el.clientHeight, z = devicePixelRatio || 1; if (!w) return;
      if (el.width !== Math.round(w * z) || el.height !== Math.round(h * z)) { el.width = Math.round(w * z); el.height = Math.round(h * z); }
      const c = el.getContext("2d"), L = 38, B = 40, T = 26, look = getComputedStyle(host);
      const X = x => L + Math.min(1, x / v.pixel.max) * (w - L - 8), Y = y => h - B - Math.min(1, y / v.latent.max) * (h - B - T);
      const tick = m => { const e = 10 ** Math.floor(Math.log10(m / 3)); return [1, 2, 5, 10].map(k => k * e).find(k => m / k <= 4.5); };
      const tx = tick(v.pixel.max), ty = tick(v.latent.max);
      c.setTransform(z, 0, 0, z, 0, 0); c.clearRect(0, 0, w, h); c.font = `12px ${look.fontFamily}`; c.fillStyle = c.strokeStyle = look.color;
      c.globalAlpha = .16; for (let y = 0; y <= v.latent.max; y += ty) { c.beginPath(); c.moveTo(L, Y(y) + .5); c.lineTo(w - 8, Y(y) + .5); c.stroke(); }
      c.globalAlpha = .72; c.textAlign = "right"; for (let y = ty; y <= v.latent.max; y += ty) c.fillText(+y.toFixed(2), L - 6, Y(y) + 4);
      c.textAlign = "center"; for (let x = 0; x <= v.pixel.max; x += tx) c.fillText(+x.toFixed(1), X(x), h - B + 16);
      c.fillText("Pixel change (0–255)", L + (w - L) / 2, h - 4); c.textAlign = "left"; c.fillText("Latent change (SD)", 0, 13);
      c.globalAlpha = .3; points = s.pixel.map((x, i) => [X(x), Y(s.latent[i])]);
      for (const [x, y] of points) { c.beginPath(); c.arc(x, y, 2.3, 0, 7); c.fill(); }
      c.globalAlpha = 1; if (state.patch < 0) return;
      const [x, y] = points[state.patch]; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fillStyle = `rgb(${HOT})`; c.fill(); c.lineWidth = 2; c.strokeStyle = "#141413"; c.stroke();
    }

    /* ---------- tour: until the reader takes over, a pointer visits a few patches, so it is plain that the panels respond ---------- */
    const GLIDE = 1000, REST = 1200, tour = { stops: [], i: 0, since: 0, running: false, over: false, visible: false };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function pointAt(x, y) {                                                                             // x, y in patches
      const pane = $("video"), el = $("ghost"), left = x / COLS * pane.clientWidth, top = y / ROWS * pane.clientHeight;
      el.style.transform = `translate(${left}px, ${top}px)`;
      el.className = (x > COLS / 2 && left > el.lastElementChild.offsetWidth + 14 ? "left " : "") + (top + 54 > pane.clientHeight ? "up" : ""); select(Math.floor(y) * COLS + Math.floor(x));
    }
    function planTour() {
      const s = step(), score = s.pixel.map((p, i) => p / vae().pixel.max + s.latent[i] / vae().latent.max), at = i => [i % COLS + .5, Math.floor(i / COLS) + .5];
      const far = (i, j, d) => Math.hypot(i % COLS - j % COLS, Math.floor(i / COLS) - Math.floor(j / COLS)) >= d;
      const order = score.map((_, i) => i).filter(i => i % COLS > 2 && i % COLS < COLS - 3 && i >= 2 * COLS && i < N - 2 * COLS).sort((a, b) => score[b] - score[a]);
      const busy = order[0], calm = order.slice(-400).find(i => far(i, busy, 9) && !far(i, busy, 18)) ?? order.at(-1), next = order.slice(0, 160).find(i => far(i, busy, 7) && far(i, calm, 7));
      tour.stops = [busy, calm, ...(next === undefined ? [] : [next])].map(at); state.patch = busy;
    }
    function run() {
      if (tour.over || !tour.visible || !tour.stops.length || tour.running) return;
      pointAt(...tour.stops[tour.i]); if (still) return;
      tour.running = true; tour.since = performance.now(); requestAnimationFrame(glide);
    }
    function glide(now) {
      if (tour.over || !tour.visible) { tour.running = false; return; }
      const [ax, ay] = tour.stops[tour.i], [bx, by] = tour.stops[(tour.i + 1) % tour.stops.length], u = Math.max(0, Math.min(1, (now - tour.since - REST) / GLIDE)), e = u * u * (3 - 2 * u);
      pointAt(ax + (bx - ax) * e, ay + (by - ay) * e);
      if (u === 1) { tour.i = (tour.i + 1) % tour.stops.length; tour.since = now; }
      requestAnimationFrame(glide);
    }
    function takeOver() { if (!tour.over) { tour.over = true; $("ghost").className = "gone"; } }

    /* ---------- input ---------- */
    function select(p) { if (p !== state.patch) { state.patch = p; draw(); } }
    for (const type of ["pointermove", "pointerdown"]) {
      for (const id of PANELS) $(id).addEventListener(type, e => {
        takeOver(); const b = $(id).getBoundingClientRect(), at = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
        select(at((e.clientY - b.top) / b.height, ROWS) * COLS + at((e.clientX - b.left) / b.width, COLS));
      });
      $("dots").addEventListener(type, e => {
        const b = $("dots").getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = -1, d = 900;
        points.forEach(([px, py], i) => { const q = (px - x) ** 2 + (py - y) ** 2; if (q < d) { d = q; best = i; } });
        if (best >= 0) { takeOver(); select(best); }
      });
    }
    $("quad").addEventListener("keydown", e => {
      const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.key]; if (!d) return;
      e.preventDefault(); takeOver(); const p = state.patch + d;
      if (p >= 0 && p < N && (Math.abs(d) > 1 || Math.floor(p / COLS) === Math.floor(state.patch / COLS))) select(p);
    });
    $("t").addEventListener("input", e => { takeOver(); state.t = +e.target.value; draw(); });
    let timer = 0;
    function play(on) {
      clearInterval(timer); timer = on ? setInterval(() => { state.t = state.t >= LAST ? FIRST : state.t + 1; draw(); }, 110) : 0;
      $("play").innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${on ? "M5 4h5v16H5zm9 0h5v16h-5z" : "M6 3l15 9-15 9Z"}"/></svg>`;
      $("play").title = on ? "Pause" : "Play"; $("play").setAttribute("aria-label", $("play").title);
    }
    $("play").addEventListener("click", () => { takeOver(); play(!timer); });
    function choices(id, map, onChange) {
      $(id).insertAdjacentHTML("beforeend", Object.entries(map).map(([k, name]) => `<button data-k="${k}" aria-pressed="${state[id] === k}">${name}</button>`).join(""));
      $(id).addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return; takeOver(); state[id] = b.dataset.k;
        for (const x of $(id).querySelectorAll("button")) x.setAttribute("aria-pressed", x === b); onChange();
      });
    }

    let request = 0;
    async function show() {
      const mine = ++request; let bytes = 0; $("load").textContent = cache[state.clip] ? "" : "Loading…";
      try {
        const d = await load(state.clip, n => { bytes += n; if (mine === request) $("load").textContent = `Loading… ${(bytes / 1e6).toFixed(1)} MB`; });
        if (mine !== request) return;
        data = d; $("load").textContent = ""; planTour(); draw(); run();
      } catch { if (mine === request) $("load").textContent = "Clip did not load."; }
    }
    choices("clip", CLIPS, show); choices("vae", VAES, draw); choices("view", VIEWS, draw); play(false); $("t").value = state.t;

    new ResizeObserver(() => { draw(); if (!tour.over && tour.stops.length && !tour.running && tour.visible) pointAt(...tour.stops[tour.i]); }).observe($("dots"));
    new IntersectionObserver(seen => { tour.visible = seen.at(-1).isIntersecting; run(); }, { threshold: .4 }).observe($("quad"));   // several records can arrive at once: the last one is current
    const near = new IntersectionObserver(seen => { if (seen.some(e => e.isIntersecting)) { near.disconnect(); show(); } }, { rootMargin: "900px" }); near.observe(host);
  }

  customElements.define("latent-pixel", class extends HTMLElement { connectedCallback() { if (!this.shadowRoot) mount(this); } });
})();

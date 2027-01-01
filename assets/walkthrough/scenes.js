// Each scene draws at an absolute position in [0,1]. Seeking never depends on the
// previous frame. All compositing uses drawImage/paths, including on a file: URL.
async function walkthroughScenes(canvas, id) {
  const toy = id === 'toy-flow', box = id === 'box-flow';
  const root = box ? 'assets/walkthrough/box/' : 'assets/method/' + (toy ? 'case/' : 'rain/');
  const files = box
    ? ['source.jpg', 'final.jpg', 'tint.jpg', 'visor.jpg', 'repair.jpg',
       'man.png', 'box.png', 'face.png', 'robot.png', 'region.png', 'guard.png']
    : toy ? ['toy_orig.jpg', 'toy_final.jpg', 'prev_toy.jpg', 'trex.png']
          : ['take.jpg', 'edit.jpg', 'pca.png', 'sam.png', 'changes_nohold.jpg', 'changes_edit.jpg',
             ...[2,3,4,5,6,7].map(i => `pred_edit_${i}.jpg`)];
  const pictures = {};
  await Promise.all(files.map(async name => {
    const img = new Image();
    img.src = (name === 'trex.png' ? 'assets/walkthrough/' : root) + name;
    await img.decode();
    pictures[name] = img;
  }));

  const [cols, rows] = toy ? [84, 48] : [60, 34];
  const w = canvas.width = cols * 16, h = canvas.height = rows * 16;
  const ctx = canvas.getContext('2d');
  const src = pictures[files[0]], result = pictures[files[1]];
  const orange = '#ff952e', ink = '#191a1d';
  const accent = getComputedStyle(canvas).getPropertyValue('--a').trim();
  const clamp = x => Math.max(0, Math.min(x, 1));
  function ramp(t, from, to) {
    const u = clamp((t - from) / (to - from));
    return u * u * (3 - 2 * u);
  }
  function scoped(fn) {
    ctx.save();
    fn();
    ctx.restore();
  }
  function rect(x, y, width, height) {
    const p = new Path2D();
    p.rect(x, y, width, height);
    return p;
  }
  const frame = rect(0, 0, w, h);
  function paint(path, color, opacity = 1) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.globalAlpha = 1;
  }
  function line(path, color = orange, width = 4) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
  function image(pic, opacity = 1) {
    ctx.globalAlpha = opacity;
    ctx.drawImage(pic, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  function clip(path, fn) {
    scoped(() => { ctx.clip(path); fn(); });
  }
  function shifted(dx, fn) {
    scoped(() => { ctx.translate(dx, 0); fn(); });
  }
  function tag(text, x, y, color = ink) {
    const size = Math.round(w / 35);
    ctx.font = `600 ${size}px -apple-system, BlinkMacSystemFont, Arial, sans-serif`;
    const width = ctx.measureText(text).width + size;
    x = Math.max(4, Math.min(w - width - 4, x));
    y = Math.max(4, Math.min(h - size * 1.55 - 4, y));
    const box = new Path2D();
    box.roundRect(x, y, width, size * 1.55, 6);
    paint(box, color, .94);
    ctx.fillStyle = 'white';
    ctx.fillText(text, x + size / 2, y + size * 1.1);
  }
  function arrow(x, y, destX, destY) {
    scoped(() => {
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(destY - y, destX - x));
      const length = Math.hypot(destX - x, destY - y);
      const path = new Path2D(`M0 0 H${length} m-16 -11 l16 11 -16 11`);
      line(path, ink, 9);
      line(path, 'white', 4);
    });
  }
  function grid(alpha) {
    ctx.globalAlpha = alpha;
    line(lattice, '#fff', 1);
    ctx.globalAlpha = 1;
  }
  const lattice = new Path2D();
  for (let x = 16; x < w; x += 16) { lattice.moveTo(x, 0); lattice.lineTo(x, h); }
  for (let y = 16; y < h; y += 16) { lattice.moveTo(0, y); lattice.lineTo(w, y); }

  function reveal(pic, progress) {
    const x = w * progress;
    clip(rect(0, 0, x, h), () => image(pic));
    if (x > 0 && x < w) paint(rect(x - 2, 0, 4, h), 'white');
  }
  // Compose from alpha without pixel reads, which are blocked for file: URLs.
  function masked(mask, fill, extra) {
    const layer = document.createElement('canvas');
    layer.width = w;
    layer.height = h;
    const g = layer.getContext('2d');
    if (mask.width === cols) g.imageSmoothingEnabled = false; // One cell covers exactly 16 × 16 pixels.
    g.drawImage(mask, 0, 0, w, h);
    if (extra) g.drawImage(extra, 0, 0, w, h);
    if (mask === pictures['sam.png']) { // The original overlay's alpha is 150/255.
      g.globalCompositeOperation = 'lighter';
      g.drawImage(mask, 0, 0, w, h);
    }
    g.globalCompositeOperation = 'source-in';
    if (typeof fill === 'string') { g.fillStyle = fill; g.fillRect(0, 0, w, h); }
    else g.drawImage(fill, 0, 0, w, h);
    return layer;
  }

  if (box) return layerChain();
  function layerChain() {
    const silver = pictures['tint.jpg'], dark = pictures['visor.jpg'], repaired = pictures['repair.jpg'];
    const blue = '#599eff', navy = '#204e8c';
    const man = masked(pictures['man.png'], orange), carton = masked(pictures['box.png'], blue);
    const face = masked(pictures['face.png'], orange);
    const bodyCells = masked(pictures['region.png'], orange), heldCells = masked(pictures['guard.png'], blue);
    const robot = masked(pictures['man.png'], repaired, pictures['robot.png']);
    const originalBox = masked(pictures['box.png'], src);

    function layers(t) {
      const edit = ramp(t, .04, .4), keep = ramp(t, .41, .78);
      image(src);
      paint(frame, ink, .17 * edit);
      image(man, .58 * edit);
      image(carton, .56 * keep);
      if (edit > .4) tag('Edit · man', 20, 20, accent);
      if (keep > .4) tag('Keep · box', 750, 20, navy);
      return keep ? 'Two tracks · the fingers stay with the man' : 'Frame 104 · man on the stairs';
    }
    function tint(t) {
      const y = h * ramp(t, .06, .86);
      image(src);
      clip(rect(0, 0, w, y), () => image(silver));
      clip(rect(0, y, w, 14), () => image(man, .88));
      return 'Draft 1 · silver over the original shading';
    }
    function visor(t) {
      // Zoom about the top edge: the face on the silver draft is just above the box.
      const zoom = 1 + 1.4 * ramp(t, .03, .27) * (1 - ramp(t, .7, .94));
      const sweep = ramp(t, .32, .68);
      scoped(() => {
        ctx.translate(w/2, 0);
        ctx.scale(zoom, zoom);
        ctx.translate(-w/2, 0);
        image(silver);
        image(face, .5 * ramp(t, .14, .31));
        clip(rect(0, 0, w, h/zoom * sweep), () => image(dark));
      });
      return sweep < .5 ? 'Face mask on the silver draft' : 'Draft 2 · dark visor over silver';
    }
    function guard(t) {
      // These are the two recorded inputs to repair, before dilation and feathering.
      const show = ramp(t, 0, .22), keep = ramp(t, .49, .84);
      image(dark);
      paint(frame, ink, .38 * show);
      const y = Math.round(rows * ramp(t, .08, .5)) * 16;
      clip(rect(0, 0, w, y), () => image(bodyCells, .72));
      image(heldCells, .88 * keep);
      grid(.3 * show);
      if (show > .5) tag('Body region', 20, 20, accent);
      if (keep > .4) tag('Box guard', 750, 20, navy);
      return keep ? 'Repair inputs · blue overrides orange' :
        'Latent frame 31 · 16 × 16 pixels per cell';
    }
    function repair(t) {
      // Two matching crops, not intermediate denoising predictions.
      const slide = ramp(t, .04, .62);
      const x = w * (1 - slide/2);
      shifted((x-w)/2, () => image(dark));
      clip(rect(x, 0, w-x, h), () => shifted(x-w/4, () => image(repaired)));
      if (slide) paint(rect(x-2, 0, 4, h), 'white');
      tag('Draft', 20, 20);
      if (slide > .5) tag('Repair', x+20, 20, accent);
      return 'Visor draft → repair after 4 model passes';
    }
    function stack(t) {
      paint(frame, ink);
      grid(.09);
      // Start with three cropped layers. Remove the crops as each returns to frame coordinates.
      function layer(pic, center, focus, end) {
        const join = ramp(t, .28, end);
        const scale = .56 + .44 * join;
        const x = (center - .56 * focus) * (1 - join);
        const left = (center - 152) * (1 - join);
        clip(rect(left, 0, 304 + (w-304)*join, h), () => {
          ctx.translate(x, (1-scale)*h/2);
          ctx.scale(scale, scale);
          image(pic);
        });
      }
      layer(src, 160, 590, .56);
      layer(robot, 480, 609, .71);
      layer(originalBox, 800, 702, .86);
      if (t < .32) {
        tag('Original', 20, 42);
        tag('Repair', 340, 42, accent);
        tag('Keep box', 660, 42, navy);
      }
      // The cutouts explain precedence; only the saved composite has the actual edge treatment.
      image(result, ramp(t, .86, .93));
      return t < .71 ? 'Layer diagram · place the repair over the man' :
        t < .93 ? 'Layer diagram · restore the original box' : 'Saved composite · frame 104';
    }
    function compare(t) {
      image(result);
      reveal(src, 1 - t);
      if (t > .2 && t < .8) {
        tag('Original', 20, 20);
        tag('Edited', 790, 20, accent);
      }
      return t === 1 ? 'Final composite · drag right to see the original' :
        'Frame 104 · drag across the hand and the tape';
    }
    return {layers, tint, visor, guard, repair, stack, compare};
  }

  const data = editMasks;
  function cells(encoded) {
    const bytes = atob(encoded), path = new Path2D();
    for (let i = 0; i < cols * rows; i++) {
      if (bytes.charCodeAt(i >> 3) & (128 >> (i % 8))) path.rect(i % cols * 16, Math.floor(i / cols) * 16, 16, 16);
    }
    return path;
  }
  const subject = cells(toy ? data.trex : data.subject);
  const region = cells(toy ? data.room : data.region);
  const pooled = !toy && cells(data.pooled);
  const finalToy = toy && cells(data.toy);
  const heat = atob(data.attention);
  const mask = pictures[toy ? 'trex.png' : 'sam.png'];
  const silhouette = masked(mask, orange), lifted = masked(mask, src);
  function drawBox(bounds, progress, label, labelY, color = orange, labelX = bounds[0]) {
    const [x, y, right, bottom] = bounds;
    scoped(() => {
      const length = 2 * (right - x + bottom - y);
      ctx.setLineDash([length, length]);
      ctx.lineDashOffset = (1 - progress) * length;
      line(rect(x, y, right - x, bottom - y), color, w / 210);
    });
    if (progress > .25) tag(label, labelX, labelY, color === orange ? accent : ink);
  }
  function cutout(t) {
    const lift = ramp(t, .34, .58);
    const split = ramp(t, .56, .84);
    image(src);
    paint(frame, ink, lift);
    grid(.1 * lift);
    if (split) {
      paint(rect(w/2, 0, w/2, h), '#ececee', split);
      shifted(-w*.27*split, () => image(silhouette, split));
    }
    if (lift) shifted(w*(toy ? .25 : .22)*split, () => image(lifted));
    clip(rect(0, 0, w, h * ramp(t, 0, .38)), () => image(silhouette, .58 * (1 - lift)));
    if (split > .85) {
      tag('SAM mask', 16, 16, accent);
      tag('Cutout', w/2+16, 16);
    }
    return lift < .5 ? 'Box prompts → selected pixels' :
      toy ? 'Tracked pixels · road and car excluded' : 'Woman and umbrella · 17.91% of the frame';
  }

  function locate(t) {
    image(src);
    paint(frame, ink, .17);
    data.boxes.forEach(([x, y, right, bottom, score], i) => {
      drawBox([x*w, y*h, right*w, bottom*h], ramp(t, .01 + i*.32, .36 + i*.32),
        `${i ? 'umbrella' : 'woman'}  ${score.toFixed(3)}`, y*h - 45, i ? 'white' : orange);
    });
    return 'Grounding DINO · frame 59 · “woman. umbrella.”';
  }
  function pool(t) {
    image(src);
    paint(frame, ink, .4);
    const zoom = ramp(t, .04, .23) * (1 - ramp(t, .55, .7));
    const grow = ramp(t, .72, .91);
    image(silhouette, .55 * (1 - ramp(t, .45, .72)));
    paint(subject, 'white', .65 * grow);
    clip(rect(0, 0, w, h * ramp(t, .45, .73)), () => paint(pooled, orange, .95));
    grid(.32);
    if (zoom > 0) scoped(() => {
      // Two adjacent tiles along the umbrella rim. The mask contains 23 and 211 pixels.
      const x = 19*16, y = 14*16;
      line(rect(x, y, 32, 16), 'white', 3);
      ctx.globalAlpha = zoom;
      const wire = new Path2D(`M${x+32} ${y} L610 164 M${x+32} ${y+16} L610 308`);
      line(wire, 'white', 2);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, x, y, 32, 16, 610, 164, 288, 144);
      ctx.drawImage(silhouette, x, y, 32, 16, 610, 164, 288, 144);
      line(rect(610, 164, 144, 144), 'white', 3);
      line(rect(754, 164, 144, 144), 'white', 3);
      if (zoom > .6) {
        tag('9%  out', 610, 318);
        tag('82%  in', 754, 318, accent);
      }
    });
    return t < .56 ? 'Two adjacent 16 × 16 tiles · threshold 20%' :
      grow < .4 ? '60 × 34 latent grid · 399 cells meet the threshold' : '515 cells selected, including the white border';
  }
  function attention(t) {
    image(src);
    paint(frame, ink, .6);
    const scan = ramp(t, 0, .56);
    for (let i = 0; i < heat.length * scan; i++) {
      const v = heat.charCodeAt(i) / 100;
      paint(rect(i % 30 * 32, Math.floor(i / 30) * 32, 32, 32), v > .68 ? '#ffe4a3' : orange, Math.sqrt(v));
    }
    if (t > .56) line(rect(w / 2, 0, 1, h), 'white', 2);
    tag('“young woman”', 20, 20);
    return 'Step 2 · attention on the 30 × 17 token grid';
  }
  function move(t) {
    const dx = -Math.round(16 * ramp(t, .15, .76)) * 16;
    image(src);
    paint(frame, ink, .22);
    paint(subject, ink);
    shifted(dx, () => {
      clip(subject, () => {
        image(src);
        image(pictures['pca.png'], .23);
      });
      line(subject, orange, 1);
    });
    grid(.14);
    const x = 28 * 16 + dx, y = 19 * 16;
    line(rect(x, y, 16, 16), 'white', 4);
    tag('−1.53', x - 37, y + 28, accent);
    if (dx < -48) arrow(28 * 16, y + 8, x + 25, y + 8);
    return `Row 19 · column 28 → ${x/16} · shift ${dx/16}`;
  }
  const pca = pictures['pca.png'];
  function gap() {
    image(pca);
    paint(frame, ink, .18);
    paint(subject, ink);
    grid(.16);
  }
  function match(t) {
    gap();
    // Zoom the same two 7 × 7 patches used by the illustrative nearest-neighbor lookup.
    const [q, donor] = data.rings[0].find(([i]) => i === 26*60+37);
    const left = 124, right = 570, side = 7*38;
    for (const [i, x, name] of [[q, left, 'Edge'], [donor, right, 'Donor']]) {
      const cx = i % cols * 16, cy = Math.floor(i / cols) * 16;
      const wire = new Path2D(`M${cx+8} ${cy+8} L${x+side/2} ${side+74}`);
      line(wire, 'white', 2);
      line(rect(cx-2, cy-2, 20, 20), 'white', 3);
      paint(rect(x-6, 68, side+12, side+12), ink);
      clip(rect(x, 74, side, side), () => {
        ctx.translate(x, 74);
        ctx.scale(38/16, 38/16);
        ctx.translate(48-cx, 48-cy);
        ctx.imageSmoothingEnabled = false;
        gap();
      });
      line(rect(x+76, 150, 114, 114), 'white', 3);
      line(rect(x+114, 188, 38, 38), orange, 4);
      if (t > .25) line(rect(x, 74, side, side), orange, 4);
      tag(name, x, 18);
    }
    if (t > .36) arrow(right-22, 207, left+side+22, 207);
    if (t > .47) {
      const x = right + 114 - (right-left) * ramp(t, .47, .84);
      ctx.drawImage(pca, donor%cols*16, Math.floor(donor/cols)*16, 16, 16, x, 188, 38, 38);
      line(rect(x, 188, 38, 38), 'white', 4);
    }
    return t < .47 ? 'kNN illustration · 3 × 3 in white, 7 × 7 in orange' : 'kNN illustration · copy the donor into the edge cell';
  }
  // Follow one actual match from the projection per ring, alongside the parallel writes.
  const examples = data.rings.map(ring => ring.find(([to, from]) =>
    to%60 >= 30 && from%60 - to%60 >= 12) || ring[0]);
  function fill(t) {
    gap();
    const phase = clamp((t - .05) / .8) * data.rings.length;
    let filled = 0;
    for (const [r, ring] of data.rings.entries()) {
      if (r >= phase) break;
      const p = ramp(phase-r, .56, .97);
      for (const [to, from] of ring) {
        const x = to%cols*16, y = Math.floor(to/cols)*16;
        ctx.drawImage(pca, from%cols*16, Math.floor(from/cols)*16, 16, 16, x, y, 16, 16);
        if (p < 1) {
          paint(rect(x, y, 16, 16), ink, 1-p);
          paint(rect(x+1, y+1, 14, 14), orange, 1-p);
        }
      }
      if (p >= .5) filled += ring.length;
    }
    if (phase > 0 && phase < examples.length) {
      const [to, from] = examples[Math.floor(phase)];
      const sx = from%cols*16, sy = Math.floor(from/cols)*16;
      const dx = to%cols*16, dy = Math.floor(to/cols)*16;
      const p = ramp(phase%1, .08, .72);
      arrow(sx+8, sy+8, dx+8, dy+8);
      const x = sx + (dx-sx)*p, y = sy + (dy-sy)*p;
      ctx.drawImage(pca, sx, sy, 16, 16, x-4, y-4, 24, 24);
      line(rect(x-4, y-4, 24, 24), 'white', 3);
    }
    const n = Math.min(data.rings.length, 1+Math.floor(phase));
    tag(`Ring ${n} / ${data.rings.length}`, 20, 20);
    if (t > .85) shifted(-256, () => clip(subject, () => image(src, ramp(t, .85, .97))));
    return t < .9 ? `kNN illustration · ${filled} / 515 background cells filled` : 'Moved cells take priority · 424 filled cells remain visible';
  }
  function showRegion(t) {
    const join = ramp(t, .12, .42), soften = ramp(t, .48, .76);
    image(src);
    paint(frame, ink, .78);
    clip(region, () => image(src, soften));
    paint(subject, orange, .7 - .4*soften);
    shifted(-256, () => paint(subject, '#ffe1b7', join * (.74 - .48*soften)));
    clip(region, () => grid(.35));
    if (soften > .7) {
      tag('Keep', w-126, 20);
      tag('Redraw', 24, 20, accent);
    }
    return soften > .5 ? 'Redraw the bright area · keep the dark area' :
      join > .5 ? 'Both positions · 939 cells at step 2' : 'Original position · 515 cells';
  }
  function denoise(t) {
    const k = Math.min(6, Math.floor(t * 7));
    image(k === 6 ? result : pictures[`pred_edit_${k+2}.jpg`]);
    tag(k === 6 ? 'Decoded' : `Step ${k+2}`, 20, 20, accent);
    return k === 6 ? 'Final frame · the parked car is visible' : `VDN-H3 · prediction ${k+1} of 6`;
  }
  function check(t) {
    image(pictures['changes_nohold.jpg']);
    reveal(pictures['changes_edit.jpg'], ramp(t, .17, .44));
    reveal(result, ramp(t, .64, .88));
    if (t < .64) tag(t < .3 ? 'Before restoring the background' : 'Background restored', 20, 20);
    return t < .64 ? 'Change map · watch the signs on the right' : 'Final frame · one woman in 31 / 31 samples';
  }

  function track(t) {
    image(src);
    drawBox(data.trexBounds, ramp(t, .02, .54), 'Tracked bounds', 24, orange, 24);
    if (t > .38) tag('Protect car', w-330, h*.7, accent);
    image(silhouette, .42 * ramp(t, .54, .87));
    return 'SAM 3.1 · tracked dinosaur at frame 399';
  }
  function project(t) {
    image(src);
    paint(frame, ink, .43);
    image(silhouette, .52);
    grid(.23);
    const end = Math.round(rows * ramp(t, 0, .8)) * 16;
    clip(rect(0, 0, w, end), () => {
      paint(subject, orange, .86);
      line(subject, ink, 1.5);
    });
    if (end < h) paint(rect(0, end, w, 4), 'white');
    return 'Latent frame 117 · 645 of 4,032 cells selected';
  }
  function room(t) {
    image(src);
    paint(frame, ink, .78);
    const grow = ramp(t, .18, .48) * 32;
    const bounds = rect(31*16-grow, 0, 22*16+2*grow, 42*16+grow);
    clip(bounds, () => image(src));
    const expand = ramp(t, .5, .82);
    clip(region, () => image(src, expand));
    paint(subject, orange, .64);
    line(subject, ink, 1);
    line(bounds, 'white', 4);
    if (expand) clip(region, () => grid(.4*expand));
    return t < .5 ? 'Tight box → 32 px margin' : 'Neighboring frames included · 1,364 cells to redraw';
  }
  function guide(t) {
    image(src);
    paint(frame, ink, .65);
    clip(region, () => {
      image(src);
      const y = h * ramp(t, 0, .59);
      clip(rect(0, 0, w, y), () => paint(subject, 'rgb(115,217,38)'));
      grid(.25);
      const sheet = pictures['prev_toy.jpg'];
      ctx.globalAlpha = ramp(t, .64, .89);
      ctx.drawImage(sheet, sheet.width/2, 0, sheet.width/2, sheet.height/6, 0, 0, w, h);
    });
    return t < .66 ? 'Flat color guide · silhouette only' : 'First prediction inside the redraw box';
  }
  function redraw(t) {
    const k = Math.min(5, Math.floor(t * 6));
    const sheet = pictures['prev_toy.jpg'], sw = sheet.width/2, sh = sheet.height/6;
    // Crop around the same coordinates in both columns of the prediction sheet.
    for (let i = 0; i < 2; i++) {
      ctx.drawImage(sheet, sw*(i+.24), sh*k, sw*.5, sh, w*i/2, 0, w/2, h);
      tag(i ? 'Toy' : 'Source', w*i/2+16, 16, i ? accent : ink);
    }
    paint(rect(w/2-2, 0, 4, h), 'white');
    return k === 5 ? 'Decoded · matching crops' : `Step ${k+1} · source and replacement predictions`;
  }
  function compareToy(t) {
    image(result);
    const a = ramp(t, .13, .8);
    reveal(src, 1 - a);
    if (t < .13) paint(subject, orange, .4);
    if (t > .8) paint(finalToy, orange, .38 * (1 - ramp(t, .8, .94)));
    return a === 1 ? 'Finished toy · 704 cells in its new outline' : 'Frame 399 · original on the left, toy on the right';
  }
  return {locate, cutout, pool, attention, move, match, fill, region:showRegion, denoise, check,
          track, cells:project, room, guide, redraw, result:compareToy};
}

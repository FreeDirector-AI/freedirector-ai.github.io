(() => {
  const figure = document.getElementById('model-results');
  const plot = figure.querySelector('.plot');
  const table = figure.querySelector('table');
  const [models, efforts] = table.tHead.rows;
  const colors = [
    ['#ed791a', '#b84d00'], ['#8866c9', '#6946a6'], ['#09978a', '#007468']
  ];
  const videos = [...table.tBodies[0].rows].map(({cells}, i) => ({
    name: cells[0].textContent, stroke: colors[i][0], ink: colors[i][1],
    scores: [...cells].slice(1).map(cell => cell.textContent)
  }));
  const groups = [...models.cells].slice(1);
  const tiers = groups.flatMap((group, i) => Array.from({length: group.colSpan}, (_, j) => ({
    group, index: j, gap: i
  })));
  const rad = Math.PI / 180;
  const home = [-17, 43];
  let [turn, tilt] = home;
  let drag;

  function draw() {
    const w = Math.max(328, plot.clientWidth);
    const phone = w < 760;
    const font = phone ? (w < 350 ? 12 : 13) : (w < 865 ? 12.5 : 14);
    const scene = document.createElementNS(plot.namespaceURI, 'g');
    scene.setAttribute('aria-hidden', 'true');
    scene.setAttribute('font-size', font);
    function add(tag, attributes, parent = scene) {
      const node = document.createElementNS(plot.namespaceURI, tag);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      parent.append(node);
      return node;
    }
    function line(points, stroke = '#dce2e9', width = 1, opacity = 1) {
      return add('polyline', {points: points.join(' '), stroke, 'stroke-width': width, opacity, fill: 'none'});
    }
    function label([x, y], text, fill = '#515154', weight = 400, anchor = 'middle', size = font) {
      add('text', {x, y, fill, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor, dy: '.35em'}).textContent = text;
    }

    // On phones the ridges run down the page. Project height to the left
    // as well as up, so the score still changes the silhouette of each line.
    const yaw = turn * rad * (phone ? Math.min(.4, (w - 260) / 500) : 1);
    const pitch = tilt * rad;
    const left = phone ? (w < 470 ? 68 : 128) : (w < 865 ? 160 : 180);
    const right = phone ? 43 : 60;
    const top = phone ? 94 : 24, height = phone ? 620 : 440;
    const width = phone ? 450 : 660, depth = phone ? 900 : 340;
    const rise = phone ? 47 : 235, lean = phone ? 62 : 0;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const scaleX = (w - left - right) / (width * c + depth * Math.abs(s) + lean);
    const scaleY = height / ((width * Math.abs(s) + depth * c) * Math.sin(pitch) + rise * Math.cos(pitch));
    function project(x, y, z = 0) {
      const back = s * (s < 0 ? x - width : x) + c * y;
      return [
        left + scaleX * (c * x - s * (s > 0 ? y - depth : y) + lean * (1 - z / 100)),
        top + scaleY * (back * Math.sin(pitch) + rise * (1 - z / 100) * Math.cos(pitch))
      ];
    }
    // Transpose the two categorical axes on phones instead of shrinking the labels.
    const slots = tiers.map(({gap}, i) => i + gap * (phone ? .85 : .3));
    function point(i, j, score) {
      const a = slots[i] / slots.at(-1), b = j / (videos.length - 1);
      return phone ? project(b * width, a * depth, score) : project(a * width, b * depth, score);
    }
    const last = tiers.length - 1, front = videos.length - 1;
    const floor = [point(0, 0), point(0, front), point(last, front), point(last, 0)];
    add('polygon', {points: floor.join(' '), fill: '#f7f9fc'});
    tiers.forEach((_, i) => line([point(i, 0), point(i, front)], '#d8e1eb'));
    videos.forEach((_, j) => line([point(0, j), point(last, j)], '#cbd6e3'));
    if (!phone) {
      const [x, y] = point(0, front);
      label([x - 45, y + 18], 'Reasoning', '#6e6e73', 400, 'end');
      label([x - 45, y + 59], 'LLM', '#6e6e73', 400, 'end');
      line([point(last, 0), point(last, 0, 100)]);
      for (const score of [0, 50, 100]) {
        const [x, y] = point(last, 0, score);
        line([point(0, 0, score), [x, y], [w - right + 24, y]]).setAttribute('stroke-dasharray', '4 4');
        label([w - 4, y], score, '#6e6e73', 400, 'end');
      }
    }
    tiers.forEach(({group, index}, i) => {
      const [x, y] = phone ? point(i, 0, 50) : point(i, front);
      const effort = efforts.cells[i + 1].textContent;
      if (phone) {
        label([point(i, 0, 100)[0] - 10, y], effort, '#515154', 400, 'end');
        if (!index) {
          const name = group.textContent;
          const lines = w >= 470 ? [name] : name.replace(/^(Qwen4-|Kimi |GPT-6.3 )/, '$1\n').split('\n');
          lines.forEach((part, n) => label([3, y - 37 - 15 * (lines.length - n - 1)], part, '#1d1d1f', 600, 'start'));
        }
      } else {
        label([x, y + 18], effort, '#515154', 400, 'middle', font - 1);
        if (!index) {
          const [end, bottom] = point(i + group.colSpan - 1, front);
          line([[x - 12, y + 34], [end + 12, bottom + 34]], '#b8c1ce');
          label([(x + end) / 2, (y + bottom) / 2 + 59], group.textContent, '#1d1d1f', 600);
        }
      }
    });

    // A single translucent ridge follows every measured point, including
    // the transitions between LLMs. Fade toward its own projected baseline.
    const defs = add('defs', {});
    const [x0, y0] = point(0, 0);
    const [x1, y1] = point(last, 0);
    const [highX, highY] = point(0, 0, 100);
    const nx = y1 - y0, ny = x0 - x1;
    const normal = ((highX - x0) * nx + (highY - y0) * ny) / (nx * nx + ny * ny);
    videos.forEach(({name, stroke, ink, scores}, j) => {
      const dots = scores.map((score, i) => point(i, j, score));
      const base = point(0, j);
      const id = `model-ridge-${j}`;
      const fade = add('linearGradient', {
        id, gradientUnits: 'userSpaceOnUse', x1: base[0], y1: base[1],
        x2: base[0] + normal * nx, y2: base[1] + normal * ny
      }, defs);
      add('stop', {offset: 0, 'stop-color': stroke, 'stop-opacity': .025}, fade);
      add('stop', {offset: 1, 'stop-color': stroke, 'stop-opacity': .32}, fade);
      add('polygon', {points: [...dots, point(last, j), base].join(' '), fill: `url(#${id})`});
      if (phone) {
        const x = point(0, j, 50)[0] + 16;
        const split = name.indexOf(' ');
        label([x, 17], name.slice(0, split), ink, 600, 'middle', font - 1);
        label([x, 34], name.slice(split + 1), ink, 600, 'middle', font - 1);
      } else {
        const [x, y] = dots[0];
        const end = Math.min(x, point(0, Math.min(j + 1, front))[0]) - 28;
        label([end, y], name, ink, 600, 'end');
        line([[end + 8, y], dots[0]], stroke, 1.5);
      }
      dots.forEach((dot, i) => line([dot, point(i, j)], stroke, 1, .32));
      line(dots, stroke, phone ? 2.4 : 3).setAttribute('class', 'ridge');
      dots.forEach(([x, y], i) => {
        add('circle', {cx: x, cy: y, r: phone ? 4.5 : 5.5, fill: stroke, stroke: 'white', 'stroke-width': 1.8});
        if (phone) label([x + 8, y], scores[i], ink, 600, 'start');
        else label([x, y - 16], scores[i], ink, 600);
      });
    });
    plot.setAttribute('viewBox', `0 0 ${w} ${top + height + (phone ? 8 : 74)}`);
    plot.replaceChildren(scene);
  }

  function rotate(x, y) {
    const nextTurn = Math.max(-32, Math.min(32, x));
    const nextTilt = Math.max(35, Math.min(63, y));
    if (turn === nextTurn && tilt === nextTilt) return;
    turn = nextTurn;
    tilt = nextTilt;
    draw();
  }
  plot.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    plot.setPointerCapture(e.pointerId);
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, pending: e.pointerType === 'touch'};
  });
  plot.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.pending) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      drag.pending = false;
    }
    // Consume even the motion beyond the limits so reversal is immediate.
    drag.x = e.clientX;
    drag.y = e.clientY;
    rotate(turn + dx * .32, tilt + dy * .22);
  });
  plot.addEventListener('lostpointercapture', e => { if (drag?.id === e.pointerId) drag = null; });
  plot.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case 'ArrowLeft': rotate(turn - 5, tilt); break;
      case 'ArrowRight': rotate(turn + 5, tilt); break;
      case 'ArrowUp': rotate(turn, tilt - 3); break;
      case 'ArrowDown': rotate(turn, tilt + 3); break;
      case 'Home': rotate(...home); break;
      default: return;
    }
    e.preventDefault();
  });
  const reset = figure.querySelector('button');
  reset.addEventListener('click', () => rotate(...home));
  // A quick swipe can suppress the next synthesized click on touchscreens.
  reset.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch' && e.isPrimary) rotate(...home);
  });
  new ResizeObserver(draw).observe(figure.querySelector('.plot-head'));
  draw();
})();

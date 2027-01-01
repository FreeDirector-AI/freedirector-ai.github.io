(() => {
  const figure = document.getElementById('model-results');
  const table = figure.querySelector('table');
  const controls = figure.querySelector('.plot-head');
  const buttons = controls.querySelectorAll('button');
  const scale = figure.querySelector('.scale');
  const plot = figure.querySelector('.plot');
  const scroller = plot.parentElement;

  // Each table body is one LLM. Keep the rows in reading order across groups.
  const points = [];
  const groups = [...table.tBodies].map(body => {
    const start = points.length;
    for (const row of body.rows) {
      const [fraction, quality] = row.querySelectorAll('td');
      const [count, total] = fraction.textContent.split('/').map(Number);
      const success = 100 * count / total;
      fraction.append(` (${success.toFixed(1)}%)`);
      points.push({
        effort: row.querySelector('[scope=row]').textContent,
        success, quality: Number(quality.textContent)
      });
    }
    return {name: body.querySelector('[scope=rowgroup]').textContent, start, end: points.length};
  });

  function add(parent, tag, attrs, text) {
    const node = document.createElementNS(plot.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text != null) node.textContent = text;
    parent.append(node);
  }

  const top = 30, base = 250;
  const y = score => base - (base - top) * score / 100;
  const ticks = [0, 20, 40, 60, 80, 100];
  for (const svg of [scale, plot]) svg.setAttribute('height', base + 64);

  const minStep = 64;
  const minGroup = minStep * Math.max(...groups.map(g => g.end - g.start));

  function draw() {
    const selected = controls.querySelector('[aria-pressed=true]');
    const metric = selected.dataset.metric;
    const percent = metric === 'success';
    scroller.setAttribute('aria-label', `${selected.textContent} by LLM and reasoning effort`);
    scale.replaceChildren();
    ticks.forEach(t => add(scale, 'text', {x: 66, y: y(t) + 4}, percent ? `${t}%` : t));
    add(scale, 'text', {x: 66, y: base + 21}, 'Reasoning');
    add(scale, 'text', {x: 66, y: base + 53}, 'LLM');

    // Space points evenly when they fit. On narrow screens use whole LLM
    // columns so neither end of the scroll area cuts through a group name.
    const room = scroller.clientWidth;
    const fits = room >= minStep * points.length;
    const across = Math.max(1, Math.floor(room / minGroup));
    const column = Math.max(minGroup, room / across);
    const width = fits ? room : Math.round(column * groups.length);
    const x = [];
    plot.setAttribute('width', width);
    plot.replaceChildren();
    scroller.tabIndex = width > room ? 0 : -1;
    controls.querySelector('span').hidden = width <= room;

    for (const tick of ticks) {
      add(plot, 'line', {x1: 0, x2: width, y1: y(tick), y2: y(tick), stroke: tick ? 'var(--b)' : 'var(--b2)'});
    }
    groups.forEach(({name, start, end}, i) => {
      const left = fits ? room * start / points.length : column * i;
      const right = fits ? room * end / points.length : column * (i + 1);
      const step = (right - left) / (end - start);
      for (let j = start; j < end; j++) x.push(left + (j - start + .5) * step);
      if (start) add(plot, 'line', {x1: left, x2: left, y1: top, y2: base, stroke: 'var(--b2)', 'stroke-dasharray': '3 5'});
      add(plot, 'line', {x1: left + 6, x2: right - 6, y1: base + 32, y2: base + 32, stroke: 'var(--b2)'});
      add(plot, 'text', {x: (left + right) / 2, y: base + 53, class: 'group'}, name);
    });
    add(plot, 'polyline', {
      points: points.map((point, i) => `${x[i]},${y(point[metric])}`).join(' '),
      fill: 'none', stroke: 'var(--a)', 'stroke-width': 2, 'stroke-linejoin': 'round'
    });
    points.forEach((point, i) => {
      const score = point[metric];
      add(plot, 'circle', {cx: x[i], cy: y(score), r: 5, fill: 'var(--a)', stroke: 'var(--bg)', 'stroke-width': 1.5});
      add(plot, 'text', {x: x[i], y: y(score) - 15, class: 'score'}, percent ? `${score.toFixed(1)}%` : score.toFixed(2));
      add(plot, 'text', {x: x[i], y: base + 21}, point.effort);
    });
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
      draw();
    });
  }
  controls.hidden = false;
  figure.querySelector('.chart').hidden = false;
  draw();
  figure.querySelector('.scores').classList.add('sr');
  new ResizeObserver(draw).observe(scroller);
})();

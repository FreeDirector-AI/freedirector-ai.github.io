// Share the same navigation and wraparound for manual and automatic advances.
function setupShotGallery(card, changeShot) {
  const gallery = card.closest('.gallery');
  const media = card.querySelector('.cmp-media');
  const takes = [...gallery.querySelectorAll('.takes a')];
  const controls = gallery.querySelector('.film-tools');
  const [previous, next] = controls.querySelectorAll('button');
  controls.hidden = false;
  let at = 0;

  if (document.fullscreenEnabled && card.requestFullscreen) {
    const expand = document.createElement('button');
    expand.type = 'button';
    expand.className = 'expand pp';
    expand.setAttribute('aria-label', 'Full screen');
    expand.innerHTML = '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/></svg>';
    card.querySelector('.bar').append(expand);
    expand.addEventListener('click', () => {
      if (document.fullscreenElement === card) document.exitFullscreen();
      else card.requestFullscreen().catch(() => {});
    });
    document.addEventListener('fullscreenchange', () => {
      expand.setAttribute('aria-label', document.fullscreenElement === card ? 'Exit full screen' : 'Full screen');
    });
  }

  const number = n => String(n).padStart(2, '0');
  const counter = controls.querySelector('span');
  const count = () => { counter.textContent = `${number(at+1)} / ${number(takes.length)}`; };
  count();
  function select(index) {
    takes[at].removeAttribute('aria-current');
    at = (index + takes.length) % takes.length;
    const take = takes[at];
    take.setAttribute('aria-current', 'true');
    count();
    card.querySelector('h3').textContent = take.title;
    changeShot(take);
  }
  takes.forEach((take, i) => take.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    select(i);
  }));
  const advance = () => select(at + 1);
  previous.addEventListener('click', () => select(at - 1));
  next.addEventListener('click', advance);
  gallery.addEventListener('keydown', e => {
    if (e.target.matches('input') || e.altKey || e.ctrlKey || e.metaKey) return;
    const index = {ArrowLeft:at-1, ArrowRight:at+1, Home:0, End:takes.length-1}[e.key];
    if (index == null) return;
    e.preventDefault();
    select(index);
    if (takes.includes(e.target)) takes[at].focus({preventScroll:true});
  });
  let touch;
  // In Before / after, a swipe moves the divider instead of changing the shot.
  media.addEventListener('touchstart', e => {
    touch = card.dataset.mode !== 'slide' && e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  media.addEventListener('touchmove', e => {
    if (!touch || !e.cancelable) return;
    const p = e.touches[0];
    if (Math.abs(p.clientX - touch.clientX) > Math.abs(p.clientY - touch.clientY)) e.preventDefault();
  }, {passive:false});
  media.addEventListener('touchend', e => {
    if (!touch) return;
    const end = e.changedTouches[0], dx = end.clientX - touch.clientX;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - touch.clientY)) select(at - Math.sign(dx));
  }, {passive:true});
  return advance;
}

// [frame, x, y, width, height] in the Seedance pane at a height of 540.
function positionBox(box, points, frame) {
  const end = points.findIndex(p => p[0] >= frame);
  if (end < 0 || frame < points[0][0]) {
    box.setAttribute('visibility', 'hidden');
    return;
  }
  const a = points[Math.max(0, end - 1)], b = points[end];
  const t = end ? (frame - a[0]) / (b[0] - a[0]) : 0;
  const lerp = i => a[i] + (b[i] - a[i]) * t;
  const left = Math.max(4, lerp(1)), top = lerp(2);
  const right = Math.min(box.ownerSVGElement.viewBox.baseVal.width - 4, lerp(1) + lerp(3));
  box.removeAttribute('visibility');
  box.setAttribute('transform', `translate(${left} ${top})`);
  const rect = box.querySelector('rect');
  rect.setAttribute('width', right - left);
  rect.setAttribute('height', Math.min(536 - top, lerp(4)));
  const limit = box.ownerSVGElement.viewBox.baseVal.width - 22;
  box.querySelector('g').setAttribute('transform', `translate(${Math.min(right, limit) - left} 0)`);
}

// The first gallery stores a second row of differences. Failure clips have
// just one row: FreeDirector, final Seedance attempt, original.
document.querySelectorAll('#comparison .gallery').forEach(gallery => {
  gallery.prepend(document.getElementById('comparison-player').content.cloneNode(true));
  const card = gallery.querySelector('.ex');
  const media = card.querySelector('.tri');
  const video = card.querySelector('video');
  const first = gallery.querySelector('.takes [aria-current]');
  const note = gallery.querySelector('[data-replay]');
  const freeze = gallery.querySelector('[data-freeze]');
  const markers = gallery.querySelector('.mk');
  const replay = note && setupCostReplay(note);
  let fps = 24, run, lap = 0, showTotals = false;
  if (replay) {
    media.querySelector('figure').remove();
    media.querySelector('[data-score="seedance"]').remove();
    media.querySelector('.reva .cap').textContent = 'FreeDirector';
    media.querySelector('.comparison-frame').append(markers);
    card.querySelector('[data-view="changes"]').textContent = 'Original on left';
    note.hidden = false;
    card.append(note);
  }
  const panes = [...card.querySelectorAll('canvas')].map(c => c.getContext('2d'));
  card.querySelector('h3').textContent = first.title;
  const press = card.querySelector('.bar .pp');
  const scrub = card.querySelector('.scrub');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let visible = false, playing = !reduced.matches, scrubbing = false;

  function mark(frame) {
    scrub.value = frame;
    scrub.style.setProperty('--p', 100 * scrub.value / scrub.max + '%');
  }
  function paint(index = Math.floor(video.currentTime * fps)) {
    if (video.readyState < 2 || video.currentSrc !== video.src) return;
    media.classList.remove('loading');
    const w = video.videoWidth / 3, h = video.videoHeight / (replay ? 1 : 2);
    const alternate = card.dataset.mode === 'changes';
    const y = alternate && !replay ? h : 0;
    panes.forEach((ctx, i) => {
      const col = replay && alternate && i === 0 ? 2 : i;
      ctx.drawImage(video, col*w, y, w, h, 0, 0, ctx.canvas.width, ctx.canvas.height);
    });
    if (replay) {
      positionBox(markers.firstElementChild, run.track, index);
      // Use the media clock for pause, scrub and background-tab handling.
      // Finish the clocks partway through pass two, then hold the figures.
      const progress = (lap + video.currentTime / video.duration) / 1.3;
      replay.paint(showTotals ? 1 : progress);
    }
    if (!scrubbing) mark(index);
  }
  if (video.requestVideoFrameCallback) {
    function frame(_, metadata) {
      paint(Math.round(metadata.mediaTime * fps));
      video.requestVideoFrameCallback(frame);
    }
    video.requestVideoFrameCallback(frame);
  } else {
    video.addEventListener('timeupdate', () => paint());
  }
  video.addEventListener('loadedmetadata', () => {
    if (replay) {
      const w = video.videoWidth / 3, h = video.videoHeight;
      panes.forEach(({canvas}) => { canvas.width = w; canvas.height = h; });
      markers.setAttribute('viewBox', `0 0 ${540 * w / h} 540`);
      replay.totals.disabled = false;
      if (showTotals) video.currentTime = (run.frame + .5) / fps;
    }
    scrub.max = Math.round(video.duration * fps) - 1;
    scrub.disabled = false;
    if (freeze) freeze.disabled = false;
  });
  video.addEventListener('loadeddata', () => paint());
  video.addEventListener('seeked', () => paint());

  function sync() {
    card.classList.toggle('paused', !playing);
    press.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' comparison');
    if (!visible || document.hidden || !playing || scrubbing) return video.pause();
    video.play().catch(e => {
      if (e.name === 'NotAllowedError') { playing = false; sync(); }
    });
  }
  press.addEventListener('click', () => {
    // Play from a paused finding without winding the finished clocks back.
    if (showTotals) lap = 1;
    playing = !playing;
    sync();
  });
  scrub.addEventListener('input', () => {
    scrubbing = true;
    sync();
    mark(scrub.value);
    // Seek inside the frame, not on a boundary that can round down.
    video.currentTime = (scrub.valueAsNumber + .5) / fps;
  });
  for (const type of ['change', 'pointercancel', 'blur']) {
    scrub.addEventListener(type, () => { if (scrubbing) { scrubbing = false; sync(); } });
  }
  const views = card.querySelectorAll('[data-view]');
  function setView(mode) {
    card.dataset.mode = mode;
    views.forEach(b => b.setAttribute('aria-pressed', b.dataset.view === mode));
    if (replay) {
      const name = mode === 'edits' ? 'FreeDirector' : 'Original';
      media.querySelector('.reva .cap').textContent = name;
      panes[0].canvas.setAttribute('aria-label', name + ' video');
    }
  }
  views.forEach(button => button.addEventListener('click', () => {
    setView(button.dataset.view);
    paint();
  }));
  function showSummary() {
    playing = false;
    showTotals = true;
    sync();
    replay.paint(1);
  }
  freeze?.addEventListener('click', () => {
    showSummary();
    setView('edits');
    mark(run.frame);
    video.currentTime = (run.frame + .5) / fps;
  });
  replay?.totals.addEventListener('click', () => {
    if (!note.querySelector('.cost-race').classList.contains('finished')) return showSummary();
    lap = 0;
    showTotals = false;
    playing = true;
    replay.paint(0);
    video.currentTime = 0;
    sync();
  });

  function describe(take) {
    const model = card.querySelector('[data-model-label]');
    if (replay) {
      run = editRuns[take.dataset.track];
      fps = run.fps;
      lap = 0;
      showTotals = !playing;
      replay.load(run);
      replay.paint(playing ? 0 : 1);
      replay.totals.disabled = true;
      model.textContent = 'Seedance 2.6';
      media.querySelector('.comparison-frame canvas').setAttribute('aria-label', 'Seedance 2.6 final attempt');
      note.querySelector('[data-source]').textContent = run.source;
      note.querySelector('[data-observation]').textContent = take.dataset.note;
      freeze.disabled = true;
      card.querySelectorAll('.map-note').forEach(el => { el.hidden = true; });
      return;
    }
    const masked = Boolean(take.dataset.freeDirector && take.dataset.seedance);
    model.textContent = take.dataset.model;
    media.querySelector('.comparison-frame canvas').setAttribute('aria-label', `${take.dataset.model} result`);
    card.querySelectorAll('[data-mask]').forEach(el => { el.hidden = !masked; });
    card.querySelector('[data-full-frame]').hidden = masked;
    card.querySelectorAll('[data-score]').forEach(label => {
      label.hidden = !masked;
      label.textContent = masked ? take.dataset[label.dataset.score] + ' dB' : '';
    });
  }
  describe(first);
  function select(take) {
    setView('edits');
    describe(take);
    scrub.disabled = true;
    mark(0);
    media.classList.add('loading');
    video.preload = 'auto';
    video.src = take.href;
    sync();
  }
  const advance = setupShotGallery(card, select);
  // Replay the difference map or hold the cost summary over the final video.
  video.addEventListener('ended', () => {
    if (!video.ended || scrubbing || !playing) return;
    if (replay) {
      if (lap === 1) return advance();
      lap = 1;
    } else {
      if (card.dataset.mode === 'changes') return advance();
      setView('changes');
    }
    video.currentTime = 0;
    mark(0);
    sync();
  });
  new IntersectionObserver(entries => {
    visible = entries.at(-1).intersectionRatio >= .25;
    if (visible && !video.src) select(first);
    else sync();
  }, {rootMargin:'-48px 0px 0px', threshold:.25}).observe(media);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    if (replay) return showSummary();
    playing = false;
    sync();
  });
});
